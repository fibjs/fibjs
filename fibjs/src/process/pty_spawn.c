/*
 * pty_spawn.c
 *
 *  Created on: May 27, 2021
 *      Author: lion
 */

#ifndef _WIN32

#include <sys/wait.h>
#include <sys/ioctl.h>
#include <termios.h>
#if defined(__APPLE__)
#include <util.h>
#else
#include <pty.h>
#endif

#include <stdlib.h>
#include <unistd.h>

#if defined(__APPLE__) && !defined(TARGET_OS_IPHONE)
#include <crt_externs.h>
#define environ (*_NSGetEnviron())
#else
#include <grp.h>
extern char** environ;
#endif

#include "uv/src/uv-common.h"
#include <exlib/include/ex_assert.h>

#if defined(UV_HAVE_KQUEUE)
#include <sys/event.h>
#endif

#if defined(_AIX) || defined(__APPLE__) || defined(__DragonFly__) || defined(__FreeBSD__) || defined(__FreeBSD_kernel__) || defined(__linux__) || defined(__OpenBSD__) || defined(__NetBSD__)
#define uv__cloexec uv__cloexec_ioctl
#define uv__nonblock uv__nonblock_ioctl
#else
#define uv__cloexec uv__cloexec_fcntl
#define uv__nonblock uv__nonblock_fcntl
#endif

#define SAVE_ERRNO(block)         \
    do {                          \
        int _saved_errno = errno; \
        do {                      \
            block;                \
        } while (0);              \
        errno = _saved_errno;     \
    } while (0)

int uv__cloexec_ioctl(int fd, int set);
int uv__nonblock_ioctl(int fd, int set);
int uv__nonblock_fcntl(int fd, int set);
int uv__close(int fd); /* preserves errno */
int uv__close_nocheckstdio(int fd);
int uv__make_pipe(int fds[2], int flags);

/* uv/src/unix/internal.h. It cannot be included here because it expects the
 * uv/src directory on the include path, so mirror the two declarations that
 * are needed to hand pty children to libuv's own child reaper. */
void uv__wait_children(uv_loop_t* loop);
#define UV__LOOP_REAP_CHILDREN 0x2

int uv__cloexec_fcntl(int fd, int set)
{
    int flags;
    int r;

    do
        r = fcntl(fd, F_GETFD);
    while (r == -1 && errno == EINTR);

    if (r == -1)
        return UV__ERR(errno);

    /* Bail out now if already set/clear. */
    if (!!(r & FD_CLOEXEC) == !!set)
        return 0;

    if (set)
        flags = r | FD_CLOEXEC;
    else
        flags = r & ~FD_CLOEXEC;

    do
        r = fcntl(fd, F_SETFD, flags);
    while (r == -1 && errno == EINTR);

    if (r)
        return UV__ERR(errno);

    return 0;
}

#if !defined(UV_HAVE_KQUEUE)

/* On SIGCHLD platforms uv__process_init() initializes loop->child_watcher,
 * so pty_spawn() can drive the reaping from a SIGCHLD watcher. kqueue
 * platforms have no such watcher (uv 1.53 zeroes child_watcher there) and
 * reap children through EVFILT_PROC instead; they never use this callback. */
static void uv__chld(uv_signal_t* handle, int signum)
{
    ex_assert(signum == SIGCHLD);
    uv__wait_children(handle->loop);
}

#endif

static void uv__write_int(int fd, int val)
{
    ssize_t n;

    do
        n = write(fd, &val, sizeof(val));
    while (n == -1 && errno == EINTR);

    if (n == -1 && errno == EPIPE)
        return; /* parent process has quit */

    ex_assert(n == sizeof(val));
}

static void uv__process_child_init(const uv_process_options_t* options,
    int stdio_count,
    int (*pipes)[2],
    int error_fd)
{
    sigset_t set;
    int close_fd;
    int use_fd;
    int err;
    int fd;
    int n;

    if (options->flags & UV_PROCESS_DETACHED)
        setsid();

    for (fd = 0; fd < stdio_count; fd++) {
        close_fd = pipes[fd][0];
        use_fd = pipes[fd][1];

        if (fd == use_fd)
            uv__cloexec_fcntl(use_fd, 0);
        else
            fd = dup2(use_fd, fd);

        if (fd == -1) {
            uv__write_int(error_fd, UV__ERR(errno));
            _exit(127);
        }

        if (fd <= 2)
            uv__nonblock_fcntl(fd, 0);

        if (close_fd >= stdio_count)
            uv__close(close_fd);
    }

    for (fd = 0; fd < stdio_count; fd++) {
        use_fd = pipes[fd][1];

        if (use_fd >= stdio_count)
            uv__close(use_fd);
    }

    if (options->cwd != NULL && chdir(options->cwd)) {
        uv__write_int(error_fd, UV__ERR(errno));
        _exit(127);
    }

    if (options->flags & (UV_PROCESS_SETUID | UV_PROCESS_SETGID)) {
        /* When dropping privileges from root, the `setgroups` call will
         * remove any extraneous groups. If we don't call this, then
         * even though our uid has dropped, we may still have groups
         * that enable us to do super-user things. This will fail if we
         * aren't root, so don't bother checking the return value, this
         * is just done as an optimistic privilege dropping function.
         */
        SAVE_ERRNO(setgroups(0, NULL));
    }

    if ((options->flags & UV_PROCESS_SETGID) && setgid(options->gid)) {
        uv__write_int(error_fd, UV__ERR(errno));
        _exit(127);
    }

    if ((options->flags & UV_PROCESS_SETUID) && setuid(options->uid)) {
        uv__write_int(error_fd, UV__ERR(errno));
        _exit(127);
    }

    if (options->env != NULL) {
        environ = options->env;
    }

    /* Reset signal disposition.  Use a hard-coded limit because NSIG
     * is not fixed on Linux: it's either 32, 34 or 64, depending on
     * whether RT signals are enabled.  We are not allowed to touch
     * RT signal handlers, glibc uses them internally.
     */
    for (n = 1; n < 32; n += 1) {
        if (n == SIGKILL || n == SIGSTOP)
            continue; /* Can't be changed. */

#if defined(__HAIKU__)
        if (n == SIGKILLTHR)
            continue; /* Can't be changed. */
#endif

        if (SIG_ERR != signal(n, SIG_DFL))
            continue;

        uv__write_int(error_fd, UV__ERR(errno));
        _exit(127);
    }

    /* Reset signal mask. */
    sigemptyset(&set);
    err = pthread_sigmask(SIG_SETMASK, &set, NULL);

    if (err != 0) {
        uv__write_int(error_fd, UV__ERR(err));
        _exit(127);
    }

    execvp(options->file, options->args);
    uv__write_int(error_fd, UV__ERR(errno));
    _exit(127);
}

static int pty_resize_fd(int fd, int cols, int rows)
{
    struct winsize winsize;

    if (fd < 0 || cols <= 0 || rows <= 0)
        return -1;

    winsize.ws_col = cols;
    winsize.ws_row = rows;
    winsize.ws_xpixel = 0;
    winsize.ws_ypixel = 0;

    return ioctl(fd, TIOCSWINSZ, &winsize);
}

int pty_resize(void* pty_data, int cols, int rows)
{
    // On POSIX systems, resize is handled directly in ChildProcess::resize
    // This function is kept for interface compatibility
    (void)pty_data;
    (void)cols;
    (void)rows;
    return 0;
}

void pty_cleanup(void* pty_data)
{
    // On POSIX systems, no special cleanup is needed for PTY
    (void)pty_data;
}

int pty_spawn(uv_loop_t* loop, uv_process_t* process, const uv_process_options_t* options, int* stdinfd, int* stdoutfd, int cols, int rows, void** pty_data)
{
    int signal_pipe[2] = { -1, -1 };
    int pipes_storage[8][2];
    int (*pipes)[2];
    int stdio_count;
    ssize_t r;
    pid_t pid;
    int err;
    int exec_errorno;
    int i;
    int status;
    int masterfd;

    *pty_data = NULL;

    uv__handle_init(loop, (uv_handle_t*)process, UV_PROCESS);
    uv__queue_init(&process->queue);

    stdio_count = options->stdio_count;
    if (stdio_count < 3)
        stdio_count = 3;

    err = UV_ENOMEM;
    pipes = pipes_storage;

    for (i = 0; i < stdio_count; i++) {
        pipes[i][0] = -1;
        pipes[i][1] = i;
    }

    err = uv__make_pipe(signal_pipe, 0);
    if (err)
        return err;

#if !defined(UV_HAVE_KQUEUE)
    uv_signal_start(&loop->child_watcher, uv__chld, SIGCHLD);
#endif

    /* Acquire write lock to prevent opening new fds in worker threads */
    uv_rwlock_wrlock(&loop->cloexec_lock);

    pid = forkpty(&masterfd, NULL, NULL, NULL);

    if (pid == -1) {
        err = UV__ERR(errno);
        uv_rwlock_wrunlock(&loop->cloexec_lock);
        uv__close(signal_pipe[0]);
        uv__close(signal_pipe[1]);
        return err;
    }

    if (pid == 0) {
        uv__process_child_init(options, stdio_count, pipes, signal_pipe[1]);
        abort();
    }

    /* Create separate fds for stdin (write) and stdout (read) */
    /* Both point to the same PTY master, but will be used differently */
    *stdinfd = dup(masterfd); // For writing to child's stdin
    *stdoutfd = dup(masterfd); // For reading from child's stdout

    if (*stdinfd == -1 || *stdoutfd == -1) {
        err = UV__ERR(errno);
        if (*stdinfd != -1)
            uv__close(*stdinfd);
        if (*stdoutfd != -1)
            uv__close(*stdoutfd);
        uv__close(masterfd);
        uv_rwlock_wrunlock(&loop->cloexec_lock);
        uv__close(signal_pipe[0]);
        uv__close(signal_pipe[1]);
        return err;
    }

    /* Set initial terminal size if specified */
    if (cols > 0 && rows > 0) {
        pty_resize_fd(masterfd, cols, rows);
    }

    /* Close the original masterfd as we now have separate fds */
    uv__close(masterfd);

    /* Release lock in parent process */
    uv_rwlock_wrunlock(&loop->cloexec_lock);
    uv__close(signal_pipe[1]);

    process->status = 0;
    exec_errorno = 0;
    do
        r = read(signal_pipe[0], &exec_errorno, sizeof(exec_errorno));
    while (r == -1 && errno == EINTR);

    if (r == 0)
        ; /* okay, EOF */
    else if (r == sizeof(exec_errorno)) {
        do
            err = waitpid(pid, &status, 0); /* okay, read errorno */
        while (err == -1 && errno == EINTR);
        ex_assert(err == pid);
    } else if (r == -1 && errno == EPIPE) {
        do
            err = waitpid(pid, &status, 0); /* okay, got EPIPE */
        while (err == -1 && errno == EINTR);
        ex_assert(err == pid);
    } else
        abort();

    uv__close_nocheckstdio(signal_pipe[0]);

    /* Only activate this handle if exec() happened successfully */
    if (exec_errorno == 0) {
#if defined(UV_HAVE_KQUEUE)
        struct kevent event;

        /* uv__process_init() does not set up a SIGCHLD watcher here, children
         * are reaped through EVFILT_PROC. Register the pty child exactly like
         * uv_spawn() does, otherwise waitpid() is never called for it and
         * join() blocks forever. */
        EV_SET(&event, pid, EVFILT_PROC, EV_ADD | EV_ONESHOT, NOTE_EXIT, 0, 0);
        if (kevent(loop->backend_fd, &event, 1, NULL, 0, NULL)) {
            if (errno != ESRCH)
                abort();
            /* Process already exited. Call waitpid on the next loop iteration. */
            process->flags |= UV_HANDLE_REAP;
            loop->flags |= UV__LOOP_REAP_CHILDREN;
        }
        /* This keeps uv__io_poll() from bailing out while the child event is
         * outstanding; uv__wait_children() decrements it after waitpid(). */
        loop->nfds++;
#endif

        uv__queue_insert_tail(&loop->process_handles, &process->queue);
        uv__handle_start(process);
    }

    process->pid = pid;
    process->exit_cb = options->exit_cb;

    return exec_errorno;
}

#endif