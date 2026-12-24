#if defined(__GLIBC__) && defined(FIBJS_GLIBC_BASELINE) && FIBJS_GLIBC_BASELINE < 215
#error "fibjs requires a glibc baseline of at least 2.15"
#endif

// Linux release baseline: glibc 2.15 (see
// vender/build_tools/cmake/glibc_baseline.cmake). Keep shims here only for APIs
// introduced after that baseline; symbols already present in 2.15 must not be
// wrapped just to support older systems.
namespace fibjs {

void init_sym()
{
}
}

#if defined(NDEBUG) && defined(linux)

#include <features.h>

#ifdef __GLIBC__

#include "glibc_config.h"

#include <string.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdint.h>
#include <pthread.h>
#include <time.h>
#include <errno.h>
#include <sys/syscall.h>
#include <stdlib.h>

extern "C" {

// GLIBC_2.16
void* aligned_alloc(size_t alignment, size_t size)
{
    void* ptr = nullptr;
    if (posix_memalign(&ptr, alignment, size) != 0)
        return nullptr;
    return ptr;
}

// GLIBC_2.17
#ifdef GLIB_C_TIME
__asm__(".symver _clock_gettime,clock_gettime@GLIBC_" GLIB_C_TIME);
int _clock_gettime(__clockid_t clk_id, struct timespec* tp);
int clock_gettime(__clockid_t clk_id, struct timespec* tp)
#ifdef __THROW
    __THROW
#endif
{
    return _clock_gettime(clk_id, tp);
}

__asm__(".symver _clock_getres,clock_getres@GLIBC_" GLIB_C_TIME);
int _clock_getres(__clockid_t clk_id, struct timespec* tp);
int clock_getres(__clockid_t clk_id, struct timespec* tp)
#ifdef __THROW
    __THROW
#endif
{
    return _clock_getres(clk_id, tp);
}
#endif

// GLIBC_2.17
char* getenv(const char* name);
char* secure_getenv(const char* name)
{
    return getenv(name);
}

// GLIBC_2.18
int __cxa_thread_atexit_impl(void (*dtor)(void*), void* obj, void* dso_symbol)
{
    return 0;
}

long syscall(long number, ...);

// GLIBC_2.25
void explicit_bzero(void* s, size_t n)
{
    volatile unsigned char* p = (volatile unsigned char*)s;
    while (n--)
        *p++ = 0;
}

ssize_t getrandom(void* buffer, size_t length, unsigned int flags)
{
    return syscall(SYS_getrandom, buffer, length, flags);
}

int getentropy(void* buf, size_t length)
{
    char* buffer = (char*)buf;
    if (length > 256)
        return EIO;

    char* end = buffer + length;
    while (buffer < end) {
        ssize_t bytes = getrandom(buffer, end - buffer, 0);
        if (bytes < 0) {
            if (errno == EINTR)
                continue;
            else
                return -1;
        }
        if (bytes == 0)
            return EIO;
        buffer += bytes;
    }
    return 0;
}

// GLIBC_2.27
#ifndef MFD_CLOEXEC
#define MFD_CLOEXEC 0x0001U
#endif
int memfd_create(const char* name, unsigned int flags)
{
    return syscall(SYS_memfd_create, name, flags);
}

// GLIBC_2.28
#ifdef GLIB_C_FCNTL
__asm__(".symver _fcntl,fcntl@GLIBC_" GLIB_C_FCNTL);
int _fcntl(int fd, int cmd, ...);
int fcntl64(int fd, int cmd, ...)
{
    int result;
    va_list va;

    va_start(va, cmd);
    result = _fcntl(fd, cmd, va_arg(va, void*));
    va_end(va);

    return result;
}

int fcntl(int fd, int cmd, ...)
{
    int result;
    va_list va;

    va_start(va, cmd);
    result = _fcntl(fd, cmd, va_arg(va, void*));
    va_end(va);

    return result;
}
#endif

// GLIBC_2.29
#ifdef GLIB_C_MATH
__asm__(".symver _exp,exp@GLIBC_" GLIB_C_MATH);
double _exp(double x);
double exp(double x)
{
    return _exp(x);
}

// exp2(x) = 2^x = e^(x * ln(2)), avoid glibc version dependency
#define M_LN2 0.693147180559945309417232121458176568
double exp2(double x)
{
    return _exp(x * M_LN2);
}

__asm__(".symver _expf,expf@GLIBC_" GLIB_C_MATH);
float _expf(float x);
float expf(float x)
{
    return _expf(x);
}

__asm__(".symver _log,log@GLIBC_" GLIB_C_MATH);
double _log(double x);
double log(double x)
{
    return _log(x);
}

__asm__(".symver _logf,logf@GLIBC_" GLIB_C_MATH);
float _logf(float x);
float logf(float x)
{
    return _logf(x);
}

__asm__(".symver _pow,pow@GLIBC_" GLIB_C_MATH);
double _pow(double x, double y);
double pow(double x, double y)
{
    return _pow(x, y);
}

__asm__(".symver _powf,powf@GLIBC_" GLIB_C_MATH);
float _powf(float x, float y);
float powf(float x, float y)
{
    return _powf(x, y);
}
#endif

#ifdef GLIB_C_MATH2
__asm__(".symver _log2,log2@GLIBC_" GLIB_C_MATH2);
double _log2(double x);
double log2(double x)
{
    return _log2(x);
}
#endif

// GLIBC_2.30
int pthread_cond_clockwait(pthread_cond_t* cond, pthread_mutex_t* mutex,
    clockid_t clock, const struct timespec* abstime)
{
    if (clock == CLOCK_REALTIME)
        return pthread_cond_timedwait(cond, mutex, abstime);

    if (clock != CLOCK_MONOTONIC)
        return EINVAL;

    // pthread_cond_timedwait always interprets abstime as CLOCK_REALTIME.
    // Convert the caller's CLOCK_MONOTONIC deadline by preserving the remaining
    // duration and rebasing it on the current CLOCK_REALTIME time.  Passing the
    // relative duration directly makes the 1970-epoch realtime deadline already
    // expired, so every timed wait spins with immediate ETIMEDOUT.
    struct timespec now_mono, now_real;
    if (clock_gettime(CLOCK_MONOTONIC, &now_mono) != 0)
        return errno;
    if (clock_gettime(CLOCK_REALTIME, &now_real) != 0)
        return errno;

    int64_t sec = (int64_t)abstime->tv_sec - (int64_t)now_mono.tv_sec;
    int64_t nsec = (int64_t)abstime->tv_nsec - (int64_t)now_mono.tv_nsec;
    if (nsec < 0) {
        nsec += 1000000000;
        sec--;
    }
    if (sec < 0 || (sec == 0 && nsec <= 0))
        return ETIMEDOUT;

    // Clamp absurdly far deadlines before adding to CLOCK_REALTIME.
    if (sec > 100000000LL)
        sec = 100000000LL;

    struct timespec abs_timeout;
    int64_t real_sec = (int64_t)now_real.tv_sec + sec;
    int64_t real_nsec = (int64_t)now_real.tv_nsec + nsec;
    if (real_nsec >= 1000000000) {
        real_nsec -= 1000000000;
        real_sec++;
    }

    abs_timeout.tv_sec = (time_t)real_sec;
    abs_timeout.tv_nsec = (long)real_nsec;
    return pthread_cond_timedwait(cond, mutex, &abs_timeout);
}

}

#endif // __GLIBC__
#endif // NDEBUG && linux
