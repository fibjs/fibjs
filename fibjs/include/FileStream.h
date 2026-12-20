#pragma once

#include "ifs/FileStream.h"
#include "ifs/FileHandle.h"
#include "Stat.h"
#include "utf8.h"
#include "Buffer.h"
#include "AsyncStream.h"

#include <fcntl.h>
#include <atomic>

#ifndef _WIN32
#include <sys/ioctl.h>
#endif

#define MAX_PATH_LENGTH 4096

#ifndef F_OK
#define F_OK 0
#endif

#ifndef W_OK
#define W_OK 4
#endif

#ifndef R_OK
#define R_OK 2
#endif

#ifndef X_OK
#define X_OK 1
#endif

namespace fibjs {

// Translate a platform-specific directory open failure to Node's EISDIR
// contract. Shared with the stream factories in fs.cpp.
result_t as_directory_open_error(result_t hr, const exlib::string& fname,
    const exlib::string& flag);

result_t file_not_open();

class asyncOpenFile;

class FileStream : public AsyncStream<FileStream_base> {
public:
    friend class asyncOpenFile;

    enum OpenState {
        kOpenIdle = 0,
        kOpenPending,
        kOpenDone,
        kOpenFailed
    };

    FileStream()
        : m_fd(-1)
    {
    }

    FileStream(int32_t fd)
        : m_fd(fd)
    {
        m_openAvailable.store(true, std::memory_order_release);
        m_openState.store(kOpenDone, std::memory_order_release);
    }

    ~FileStream();

    virtual bool allowEventScope() override
    {
        return m_fd != -1 || m_inner != nullptr || isOpenPending();
    }

    virtual bool isOpenReady(int32_t& fd) override
    {
        if (m_openState.load(std::memory_order_acquire) != kOpenDone
            || (m_fd == -1 && !m_inner))
            return false;
        fd = m_fd;
        return true;
    }

    virtual void onOpenEventPosted() override
    {
        markOpenAvailable();
    }

    void markOpenAvailable()
    {
        m_openAvailable.store(true, std::memory_order_release);
    }

    // Start opening the file asynchronously and return immediately. The open
    // request runs through fs_base::openFile in an AsyncState machine. Until
    // it completes, the stream rejects all file operations; its result and
    // events are posted through target's AsyncStream pipeline.
    void startBackgroundOpen(Isolate* isolate, exlib::string fname,
        exlib::string flags, int64_t start, object_base* target);

    // Publish the background open result and notify the target stream.
    void completeOpen(object_base* target, result_t hr, int32_t fd);

    // Reject operations before the file has been opened.
    result_t checkOpen();

public:
    // Stream_base
    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac);
    virtual result_t flush(AsyncHandle ac);
    virtual result_t close(AsyncHandle ac);

public:
    // SeekableStream_base
    virtual result_t seek(int64_t offset, int32_t whence);
    virtual result_t tell(int64_t& retVal);
    virtual result_t rewind();
    virtual result_t size(int64_t& retVal);
    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t truncate(int64_t bytes, AsyncHandle ac);
    virtual result_t eof(bool& retVal);
    virtual result_t stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac);

public:
    // Fast path for reading text files directly to string
    result_t readAllText(exlib::string& retVal);

public:
    // File_base
    virtual result_t get_name(exlib::string& retVal);
    virtual result_t get_fd(int32_t& retVal);
    virtual result_t chmod(int32_t mode, AsyncHandle ac);

public:
    result_t open(exlib::string fname, exlib::string flags, int32_t mode = 0666);
    result_t close();
    // diag_buffer_len < 0 means "no buffer summary": the failing layer adds it
    // only for a caller that holds the Buffer (Write below passes its length
    // down; there is no upper-layer merge).
    result_t Write(const char* p, int32_t sz, int64_t diag_buffer_len = -1);

    result_t Write(exlib::string data)
    {
        return Write(data.c_str(), (int32_t)data.length());
    }

    result_t Write(Buffer_base* data)
    {
        obj_ptr<Buffer> buf = Buffer::Cast(data);
        int32_t len = (int32_t)buf->length();

        // The buffer summary travels with the write: only a real I/O failure
        // carries it, and it is built into the value at the failing layer.
        return Write((const char*)buf->data(), len, len);
    }

protected:
    exlib::string name;
    int32_t m_fd;
    obj_ptr<SeekableStream_base> m_inner;
    std::atomic<int32_t> m_openState { kOpenIdle };
    std::atomic<bool> m_openAvailable { false };
    result_t m_openError;
};

#ifndef _WIN32
// POSIX open(2) accepts O_RDONLY on directories: the fd works with
// fstat/futimes, while read/write fail with EISDIR in the kernel. Node does the
// same, so only opens that request write access are rejected here.
inline result_t check_open_dir(int32_t& fd, int32_t flags, const exlib::string& fname)
{
    struct stat64 st;
    fstat64(fd, &st);

    if (S_IFDIR & st.st_mode) {
        if ((flags & O_ACCMODE) != O_RDONLY) {
            ::_close(fd);
            fd = -1;
            return result_t::from_system(UV_EISDIR).with_syscall("open").with_path(fname);
        }
    }

    return result_t();
}
#endif

inline result_t file_open(exlib::string fname, exlib::string flags, int32_t mode, int32_t& fd)
{
#ifdef _WIN32
    int32_t _flags = _O_BINARY;
#else
    int32_t _flags = 0;
#endif

    if (flags == "r")
        _flags |= O_RDONLY;
    else if (flags == "r+")
        _flags |= O_RDWR;
    else if (flags == "w")
        _flags |= O_TRUNC | O_CREAT | O_WRONLY;
    else if (flags == "wx" || flags == "xw")
        _flags |= O_TRUNC | O_CREAT | O_WRONLY | O_EXCL;
    else if (flags == "w+")
        _flags |= O_TRUNC | O_CREAT | O_RDWR;
    else if (flags == "wx+" || flags == "xw+")
        _flags |= O_TRUNC | O_CREAT | O_RDWR | O_EXCL;
    else if (flags == "a")
        _flags |= O_APPEND | O_CREAT | O_WRONLY;
    else if (flags == "ax" || flags == "xa")
        _flags |= O_APPEND | O_CREAT | O_WRONLY | O_EXCL;
    else if (flags == "a+")
        _flags |= O_APPEND | O_CREAT | O_RDWR;
    else if (flags == "ax+" || flags == "xa+")
        _flags |= O_APPEND | O_CREAT | O_RDWR | O_EXCL;
    else if (flags == "as" || flags == "sa")
        _flags |= O_APPEND | O_CREAT | O_WRONLY
#ifdef O_SYNC
        | O_SYNC
#endif
        ;
    else if (flags == "as+" || flags == "sa+")
        _flags |= O_APPEND | O_CREAT | O_RDWR
#ifdef O_SYNC
        | O_SYNC
#endif
        ;
    else if (flags == "rs" || flags == "sr")
        _flags |= O_RDONLY
#ifdef O_SYNC
        | O_SYNC
#endif
        ;
    else if (flags == "rs+" || flags == "sr+")
        _flags |= O_RDWR
#ifdef O_SYNC
        | O_SYNC
#endif
        ;
    else {
        // A flag outside the set above is an argument error, and saying so is
        // the whole diagnosis: the caller passed an option value the API does
        // not define. The bare invalid_arg() this replaces reached JS as
        // "[20004] Invalid argument." -- no option name, no value, no code.
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("The argument 'flag' is invalid. Received '%s'",
                flags.c_str());
    }

#ifdef _WIN32
    fd = _wopen(UTF8_W(fname), _flags, _S_IREAD | _S_IWRITE);
#else
    fd = ::open(fname.c_str(), _flags, mode);
#endif
    if (fd < 0) {
        int32_t err = LastError();

#ifdef _WIN32
        // Node.js compatibility: opening a directory as a file reports EISDIR.
        // CreateFileW refuses a directory with ERROR_ACCESS_DENIED, so the path
        // itself has to tell whether that is what happened; any other failure
        // (an existing directory with 'wx' is EEXIST) keeps its own error.
        // err is in libuv's domain (LastError translates it), so it is compared
        // against UV_EACCES rather than the raw Win32 constant.
        if (err == UV_EACCES) {
            DWORD attrs = GetFileAttributesW(UTF8_W(fname));
            if (attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_DIRECTORY))
                return result_t::from_system(UV_EISDIR).with_syscall("open").with_path(fname);
        }
#endif

        // the single construction point of an open failure: syscall, path and
        // flags are all known right here (R-4 本层构建)
        if (err < 0 && err > CALL_E_MAX)
            return result_t::from_system(err).with_syscall("open").with_path(fname).arg("flags", flags);

        return result_t(err);
    }

#ifndef _WIN32
    result_t hr = check_open_dir(fd, _flags, fname);
    if (hr.failed())
        return hr;

    if (::fcntl(fd, F_SETFD, FD_CLOEXEC))
        return LastError("fcntl", fname);
#endif
    return result_t();
}

// file_open overload accepting integer flags (fibjs portable constants, macOS/BSD values).
// Translates to native OS flags before calling open(2).
inline result_t file_open(exlib::string fname, int32_t flags, int32_t mode, int32_t& fd)
{
#ifdef _WIN32
    int32_t _flags = _O_BINARY | (flags & 3);
#else
    int32_t _flags = flags & 3;
#endif
    if (flags & 8)       _flags |= O_APPEND;    // fibjs O_APPEND    = 8
    if (flags & 512)     _flags |= O_CREAT;     // fibjs O_CREAT     = 512
    if (flags & 1024)    _flags |= O_TRUNC;     // fibjs O_TRUNC     = 1024
    if (flags & 2048)    _flags |= O_EXCL;      // fibjs O_EXCL      = 2048
#ifdef O_NONBLOCK
    if (flags & 4)       _flags |= O_NONBLOCK;  // fibjs O_NONBLOCK  = 4
#endif
#ifdef O_SYNC
    if (flags & 128)     _flags |= O_SYNC;      // fibjs O_SYNC      = 128
#endif
#ifdef O_DSYNC
    if (flags & 4194304) _flags |= O_DSYNC;     // fibjs O_DSYNC     = 4194304
#endif
#ifdef O_NOCTTY
    if (flags & 131072)  _flags |= O_NOCTTY;    // fibjs O_NOCTTY    = 131072
#endif
#ifdef O_DIRECTORY
    if (flags & 1048576) _flags |= O_DIRECTORY; // fibjs O_DIRECTORY = 1048576
#endif
#ifdef O_NOFOLLOW
    if (flags & 256)     _flags |= O_NOFOLLOW;  // fibjs O_NOFOLLOW  = 256
#endif
#ifdef O_SYMLINK
    if (flags & 2097152) _flags |= O_SYMLINK;   // fibjs O_SYMLINK   = 2097152
#endif

#ifdef _WIN32
    fd = _wopen(UTF8_W(fname), _flags, _S_IREAD | _S_IWRITE);
#else
    fd = ::open(fname.c_str(), _flags, mode);
#endif
    if (fd < 0) {
        int32_t err = LastError();

#ifdef _WIN32
        // Node.js compatibility: opening a directory as a file reports EISDIR.
        // CreateFileW refuses a directory with ERROR_ACCESS_DENIED, so the path
        // itself has to tell whether that is what happened; any other failure
        // (an existing directory with 'wx' is EEXIST) keeps its own error.
        // err is in libuv's domain (LastError translates it), so it is compared
        // against UV_EACCES rather than the raw Win32 constant.
        if (err == UV_EACCES) {
            DWORD attrs = GetFileAttributesW(UTF8_W(fname));
            if (attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_DIRECTORY))
                return result_t::from_system(UV_EISDIR).with_syscall("open").with_path(fname);
        }
#endif

        // the single construction point of an open failure: syscall, path and
        // flags are all known right here (R-4 本层构建)
        if (err < 0 && err > CALL_E_MAX)
            return result_t::from_system(err).with_syscall("open").with_path(fname).arg("flags", flags);

        return result_t(err);
    }

#ifndef _WIN32
    result_t hr = check_open_dir(fd, _flags, fname);
    if (hr.failed())
        return hr;

    if (::fcntl(fd, F_SETFD, FD_CLOEXEC))
        return LastError("fcntl", fname);
#endif
    return result_t();
}

class FileHandle : public FileHandle_base {
public:
    FileHandle(int32_t fd)
        : m_fd(fd)
    {
    }

public:
    // FileHandle_base
    virtual result_t get_fd(int32_t& retVal);
    virtual result_t chmod(int32_t mode, AsyncHandle ac);
    virtual result_t stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    virtual result_t read(Buffer_base* buffer, int32_t offset, int32_t length, int32_t position, obj_ptr<ReadType>& retVal, AsyncHandle ac);
    virtual result_t read(FileHandleReadOptions* options, obj_ptr<ReadType>& retVal, AsyncHandle ac);
    virtual result_t write(Buffer_base* buffer, int32_t offset, int32_t length, int32_t position, obj_ptr<WriteType>& retVal, AsyncHandle ac);
    virtual result_t write(exlib::string string, int32_t position, exlib::string encoding, obj_ptr<WriteType>& retVal, AsyncHandle ac);
    virtual result_t readFile(FileHandleReadFileOptions* options, Union_readFile_ret& retVal, AsyncHandle ac);
    virtual result_t readFile(exlib::string options, Union_readFile_ret& retVal, AsyncHandle ac);
    virtual result_t writeFile(Union_writeFile_data data, FileHandleWriteFileOptions* opt, int32_t& retVal, AsyncHandle ac);
    virtual result_t writeFile(Union_writeFile_data data, exlib::string opt, int32_t& retVal, AsyncHandle ac);
    virtual result_t utimes(Union_utimes_atime atime, Union_utimes_mtime mtime, AsyncHandle ac);
    virtual result_t chown(int32_t uid, int32_t gid, AsyncHandle ac);
    virtual result_t sync(AsyncHandle ac);
    virtual result_t datasync(AsyncHandle ac);
    virtual result_t truncate(int32_t len, AsyncHandle ac);
    virtual result_t appendFile(Union_appendFile_data data, int32_t& retVal, AsyncHandle ac);
    virtual result_t close(AsyncHandle ac);

private:
    result_t read_file(exlib::string encoding, Union_readFile_ret& retVal, AsyncHandle ac);
    result_t write_file(Union_writeFile_data data, exlib::string encoding, int32_t& retVal, AsyncHandle ac);
    int32_t m_fd;
};

} // namespace fibjs
