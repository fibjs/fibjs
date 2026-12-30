/*
 * FileStream.cpp
 *
 *  Created on: Apr 7, 2012
 *      Author: lion
 */

#ifndef _WIN32
#define _FILE_OFFSET_BITS 64
#endif

#include "object.h"
#include "errhelp.h"

#include "ifs/io.h"
#include "ifs/fs.h"
#include "file_path.h"
#include "FileStream.h"
#include "Buffer.h"
#include "v8_api.h"

#ifdef _WIN32
#define pclose _pclose
#endif

namespace fibjs {

FileStream::~FileStream()
{
    if (m_fd != -1)
        async([fd = m_fd]() {
            ::_close(fd);
        });
}

// The descriptor is already released: every method on a closed stream reports
// the same thing, and EBADF is what Node reports for a file descriptor that is
// no longer open. A local helper keeps the message and the code in one place,
// so the fifteen call sites cannot drift apart.
static result_t file_closed()
{
    return errhelp::closed("EBADF", "FileStream: file is closed.");
}

result_t file_not_open()
{
    return errhelp::closed("EBADF", "FileStream: file is not open.");
}

static result_t file_too_large()
{
    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("FileStream: file is too large.");
}

static result_t read_fd_all(int fd, const exlib::string& name, char* buf, int64_t total, int64_t& actual)
{
    int64_t remaining = total;

    while (remaining > 0) {
        int64_t n = (int64_t)::_read(fd, buf, (size_t)(remaining > STREAM_BUFF_SIZE ? STREAM_BUFF_SIZE : remaining));
        if (n < 0)
            return ReadError("read", name);
        if (n == 0)
            break;

        remaining -= n;
        buf += n;
    }

    actual = total - remaining;
    return result_t();
}

// Drives a file open through the standard AsyncState continuation protocol.
// The open itself goes through fs_base::openFile, which already implements
// path normalization, zip mount resolution, the FileSystem switch and the
// platform open details (flags, directory check, FD_CLOEXEC, error payloads).
// The stream returned by the synchronous factory rejects file operations until
// this machine publishes the result; events are then posted through the
// regular stream pipeline (EventScope / AsyncEmitter).
class asyncOpenFile : public AsyncState {
public:
    asyncOpenFile(FileStream* file, Isolate* isolate, exlib::string fname,
        exlib::string flags, int64_t start, object_base* target)
        : AsyncState(NULL)
        , m_file(file)
        , m_target(target)
        , m_fname(std::move(fname))
        , m_flags(std::move(flags))
        , m_start(start)
        , m_isolate(isolate)
    {
        init(open);
    }

    ~asyncOpenFile()
    {
        if (m_activityHeld) {
            m_isolate->activity_end();
            m_isolate->Unref();
        }
    }

    virtual Isolate* isolate() override
    {
        return m_isolate;
    }

    void start()
    {
        m_isolate->activity_begin();
        m_isolate->Ref();
        m_activityHeld = true;
        apost(result_t());
    }

    ON_STATE(asyncOpenFile, open)
    {
        return fs_base::openFile(m_fname, m_flags, m_opened, next(opened));
    }

    ON_STATE(asyncOpenFile, opened)
    {
        result_t hr = m_error;
        m_error = result_t();
        int32_t fd = -1;

        if (hr.ok()) {
            if (m_start > 0)
                hr = m_opened->seek(m_start, SEEK_SET);

            if (hr.ok()) {
                FileStream_base* fileBase = FileStream_base::getInstance(m_opened);
                if (fileBase) {
                    FileStream* opened = static_cast<FileStream*>(fileBase);
                    fd = opened->m_fd;
                    opened->m_fd = -1;
                    m_file->name = opened->name;
                } else {
                    // A mounted zip entry comes back as an in-memory stream;
                    // keep it as the stream's backing store so the synchronous
                    // factory can still return a FileStream.
                    m_file->m_inner = m_opened;
                    m_opened.Release();
                    if (normalize_file_path_like(m_fname, m_file->name).failed())
                        m_file->name = m_fname;
                }
            } else
                m_opened->cc_close();
        } else
            hr = as_directory_open_error(hr, m_fname, m_flags);

        if (m_isolate->is_stopping()) {
            if (fd != -1)
                ::_close(fd);
            if (AsyncStreamBase* base = m_target ? dynamic_cast<AsyncStreamBase*>(m_target.get()) : nullptr)
                base->cancelBackgroundOpenPhase();
        } else
            m_file->completeOpen(m_target, hr, fd);

        return next();
    }

    virtual result_t error(result_t v) override
    {
        m_error = v;
        return result_t();
    }

private:
    obj_ptr<FileStream> m_file;
    obj_ptr<object_base> m_target;
    obj_ptr<SeekableStream_base> m_opened;
    exlib::string m_fname;
    exlib::string m_flags;
    int64_t m_start;
    result_t m_error;
    Isolate* m_isolate;
    bool m_activityHeld = false;
};

result_t FileStream::checkOpen()
{
    int32_t st = m_openState.load(std::memory_order_acquire);

    if (st == kOpenPending)
        return file_not_open();

    if (st == kOpenFailed)
        return m_openError;

    if (st != kOpenDone || (m_fd == -1 && !m_inner))
        return file_closed();

    if (!m_openAvailable.load(std::memory_order_acquire))
        return file_not_open();

    return result_t();
}

void FileStream::startBackgroundOpen(Isolate* isolate, exlib::string fname,
    exlib::string flags, int64_t start, object_base* target)
{
    if (isolate) {
        holder(isolate);
        if (target && target != this)
            target->holder(isolate);
    }

    m_openError = result_t();
    m_openAvailable.store(false, std::memory_order_release);
    m_openState.store(kOpenPending, std::memory_order_release);

    AsyncStreamBase* targetBase = target ? dynamic_cast<AsyncStreamBase*>(target) : nullptr;
    if (targetBase)
        targetBase->beginBackgroundOpen();

    asyncOpenFile* open = new asyncOpenFile(this, isolate, std::move(fname),
        std::move(flags), start, target);
    open->start();
}

void FileStream::completeOpen(object_base* target, result_t hr, int32_t fd)
{
    if (hr.ok() && fd == -1 && !m_inner)
        hr = result_t::invalid_call();

    if (hr.ok()) {
        m_fd = fd;
        m_openError = result_t();
        m_openState.store(kOpenDone, std::memory_order_release);
    } else {
        if (fd != -1)
            ::_close(fd);
        fd = -1;
        m_fd = -1;
        m_inner.Release();
        m_openError = hr;
        m_openState.store(kOpenFailed, std::memory_order_release);
    }

    AsyncStreamBase* base = target ? dynamic_cast<AsyncStreamBase*>(target) : nullptr;
    if (base && !base->completeBackgroundOpen(hr, fd)) {
        if (hr.ok()) {
            if (fd != -1)
                ::_close(fd);
            m_fd = -1;
            m_inner.Release();
            m_openError = result_t::abort();
            m_openState.store(kOpenFailed, std::memory_order_release);
        }
    }
}

#ifndef _WIN32
// A read-only directory descriptor is valid on POSIX (fstat/futimes work on it,
// as Node permits), but its contents cannot be read. The whole-file reads below
// take their allocation size from lseek(SEEK_END), and that value is
// meaningless for a directory: filesystems disagree (0, EINVAL, or an offset
// unrelated to the byte length). On 32-bit a bogus offset truncated into a
// plausible large length, so the allocation aborted with std::bad_alloc (or
// faulted while the buffer was touched) instead of reporting EISDIR. Detect
// the directory before sizing; the error is the one read(2) would have
// produced.
static result_t check_read_dir(int32_t fd, const exlib::string& name)
{
    struct stat64 st;

    if (fstat64(fd, &st) < 0)
        return LastError("fstat", name);

    if (!S_ISDIR(st.st_mode))
        return result_t();

    return result_t::from_system(UV_EISDIR).with_syscall("read").with_path(name);
}
#endif

// A zero-length size probe (lseek END) cannot tell an empty regular file from
// one that grew after the probe: only read(2) does, and it returns the byte so
// nothing is lost on that race. The result is CALL_RETURN_NULL when there is
// nothing to read. (A directory never reaches this probe: check_read_dir()
// reports it as EISDIR before any size is trusted.)
static result_t read_zero_size_probe(int32_t fd, const exlib::string& name, char& c)
{
    int32_t n = (int32_t)::_read(fd, &c, 1);

    if (n < 0)
        return ReadError("read", name);

    if (n == 0)
        return result_t::return_null();

    return result_t();
}

result_t FileStream::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->readBuffer(bytes, retVal, std::move(ac));

    exlib::string strBuf;
    bool probe_empty = false;

    if (bytes < 0) {
#ifndef _WIN32
        result_t dir_hr = check_read_dir(m_fd, name);
        if (dir_hr.failed())
            return dir_hr;
#endif

        int64_t p = _lseeki64(m_fd, 0, SEEK_CUR);
        if (p < 0)
            return LastError("lseek", name);

        int64_t sz = _lseeki64(m_fd, 0, SEEK_END);
        if (sz < 0)
            return LastError("lseek", name);

        if (_lseeki64(m_fd, p, SEEK_SET) < 0)
            return LastError("lseek", name);

        sz -= p;

        if (sz > STREAM_BUFF_SIZE)
            sz = STREAM_BUFF_SIZE;

        bytes = (int32_t)sz;
        probe_empty = (bytes == 0);
    }

    if (bytes > 0) {
        strBuf.resize(bytes);
        int32_t sz = bytes;
        char* p = strBuf.data();

        while (sz) {
            int32_t n = (int32_t)::_read(m_fd, p, sz > STREAM_BUFF_SIZE ? STREAM_BUFF_SIZE : sz);
            if (n < 0)
                return ReadError("read", name);
            if (n == 0)
                break;

            sz -= n;
            p += n;
        }

        strBuf.resize(bytes - sz);
    } else if (probe_empty) {
        char c;
        result_t hr = read_zero_size_probe(m_fd, name, c);
        if (hr.failed())
            return hr;

        if (!hr.is_return_null())
            strBuf.assign(&c, 1);
    }

    if (strBuf.length() == 0)
        return result_t::return_null();

    retVal = new Buffer(strBuf.c_str(), strBuf.length());

    return result_t();
}

result_t FileStream::readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->readAll(retVal, std::move(ac));

#ifndef _WIN32
    result_t dir_hr = check_read_dir(m_fd, name);
    if (dir_hr.failed())
        return dir_hr;
#endif

    int64_t p = _lseeki64(m_fd, 0, SEEK_CUR);
    if (p < 0)
        return LastError("lseek", name);

    int64_t sz = _lseeki64(m_fd, 0, SEEK_END);
    if (sz < 0)
        return LastError("lseek", name);

    if (_lseeki64(m_fd, p, SEEK_SET) < 0)
        return LastError("lseek", name);

    sz -= p;

    if (sz <= 0) {
        char c;
        result_t hr = read_zero_size_probe(m_fd, name, c);
        if (hr.failed() || hr.is_return_null())
            return hr;

        retVal = new Buffer(&c, 1);
        return result_t();
    }

    if (sz > (int64_t)v8::ArrayBuffer::kMaxByteLength)
        return file_too_large();

    // Allocate Buffer directly and read into it to avoid extra copy
    std::shared_ptr<v8::BackingStore> store;
    try {
        store = NewBackingStore((size_t)sz);
    } catch (const std::exception&) {
        return file_too_large();
    }

    int64_t actualBytes;
    result_t hr = read_fd_all(m_fd, name, (char*)store->Data(), sz, actualBytes);
    if (hr.failed())
        return hr;
    if (actualBytes == 0)
        return result_t::return_null();

    retVal = new Buffer(store, 0, (size_t)actualBytes);

    return result_t();
}

result_t FileStream::readAllText(exlib::string& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner) {
        obj_ptr<Buffer_base> buf;
        result_t hr = m_inner->readAll(buf, AsyncHandle());
        if (hr.failed())
            return hr;
        if (!buf) {
            retVal.clear();
            return result_t();
        }
        Buffer* pBuf = Buffer::Cast(buf);
        retVal.assign((const char*)pBuf->data(), pBuf->length());
        return result_t();
    }

#ifndef _WIN32
    result_t dir_hr = check_read_dir(m_fd, name);
    if (dir_hr.failed())
        return dir_hr;
#endif

    int64_t p = _lseeki64(m_fd, 0, SEEK_CUR);
    if (p < 0)
        return LastError("lseek", name);

    int64_t sz = _lseeki64(m_fd, 0, SEEK_END);
    if (sz < 0)
        return LastError("lseek", name);

    if (_lseeki64(m_fd, p, SEEK_SET) < 0)
        return LastError("lseek", name);

    sz -= p;

    if (sz <= 0) {
        char c;
        result_t hr = read_zero_size_probe(m_fd, name, c);
        if (hr.failed())
            return hr;

        if (hr.is_return_null()) {
            retVal.clear();
            return result_t();
        }

        retVal.assign(&c, 1);
        return result_t();
    }

    if ((uint64_t)sz > (uint64_t)SIZE_MAX)
        return file_too_large();

    // Allocate string buffer directly and read into it
    try {
        retVal.resize((size_t)sz);
    } catch (const std::exception&) {
        return file_too_large();
    }

    int64_t actualBytes;
    result_t hr = read_fd_all(m_fd, name, retVal.data(), sz, actualBytes);
    if (hr.failed())
        return hr;

    retVal.resize((size_t)actualBytes);

    return result_t();
}

result_t FileStream::Write(const char* p, int64_t sz, int64_t diag_buffer_len)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return result_t::invalid_call();

    while (sz > 0) {
        size_t chunk = (size_t)(sz > STREAM_BUFF_SIZE ? STREAM_BUFF_SIZE : sz);
        int64_t n = (int64_t)::_write(m_fd, p, chunk);
        if (n < 0) {
            int32_t err = LastError();

            if (err < 0 && err > CALL_E_MAX) {
                // The failing layer builds the complete value: the write
                // context plus the buffer summary its caller handed down.
                result_t::builder b = result_t::from_system(err).with_syscall("write").with_path(name).arg("length", sz);

                if (diag_buffer_len >= 0)
                    b = std::move(b).arg_buffer("buffer", diag_buffer_len);

                return result_t(std::move(b));
            }

            return result_t(err);
        }
        if (n == 0)
            return result_t::make(CALL_E_INTERNAL).with_message("write: zero bytes written");

        sz -= n;
        p += n;
    }

    return result_t();
}

result_t FileStream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return Write(data);
}

result_t FileStream::open(exlib::string fname, exlib::string flags, int32_t mode)
{
    close();

    m_inner.Release();
    m_openError = result_t();
    m_openAvailable.store(false, std::memory_order_release);
    m_openState.store(kOpenIdle, std::memory_order_release);

    result_t hr = normalize_file_path_like(fname, name);
    if (hr.failed()) {
        m_openError = hr;
        m_openState.store(kOpenFailed, std::memory_order_release);
        return hr;
    }

    int32_t fd = -1;
    hr = file_open(name, flags, mode, fd);
    if (hr.failed()) {
        m_fd = -1;
        m_openError = hr;
        m_openState.store(kOpenFailed, std::memory_order_release);
        return hr;
    }

    m_fd = fd;
    m_openAvailable.store(true, std::memory_order_release);
    m_openState.store(kOpenDone, std::memory_order_release);
    return result_t();
}

result_t FileStream::get_name(exlib::string& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    retVal = name;
    return result_t();
}

result_t FileStream::get_fd(int32_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->get_fd(retVal);

    retVal = m_fd;
    return result_t();
}

result_t FileStream::stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->stat(retVal, std::move(ac));

    return fs_base::stat(name, retVal, std::move(ac));
}

result_t FileStream::size(int64_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->size(retVal);

    int64_t p = _lseeki64(m_fd, 0, SEEK_CUR);
    if (p < 0)
        return LastError("lseek", name);

    int64_t sz = _lseeki64(m_fd, 0, SEEK_END);
    if (sz < 0)
        return LastError("lseek", name);

    if (_lseeki64(m_fd, p, SEEK_SET) < 0)
        return LastError("lseek", name);

    retVal = sz;
    return result_t();
}

result_t FileStream::eof(bool& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->eof(retVal);

    int64_t p = _lseeki64(m_fd, 0, SEEK_CUR);
    if (p < 0)
        return LastError("lseek", name);

    int64_t sz = _lseeki64(m_fd, 0, SEEK_END);
    if (sz < 0)
        return LastError("lseek", name);

    if (_lseeki64(m_fd, p, SEEK_SET) < 0)
        return LastError("lseek", name);

    retVal = sz == p;

    return result_t();
}

result_t FileStream::seek(int64_t offset, int32_t whence)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->seek(offset, whence);

    if (_lseeki64(m_fd, offset, whence) < 0)
        return LastError("lseek", name);

    return result_t();
}

result_t FileStream::tell(int64_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->tell(retVal);

    retVal = _lseeki64(m_fd, 0, SEEK_CUR);
    if (retVal < 0)
        return LastError("lseek", name);

    return result_t();
}

result_t FileStream::rewind()
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->rewind();

    if (_lseeki64(m_fd, 0, SEEK_SET) < 0)
        return LastError("lseek", name);

    return result_t();
}

result_t FileStream::flush(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->flush(std::move(ac));

    return result_t();
}

result_t FileStream::close()
{
    int32_t st = m_openState.load(std::memory_order_acquire);

    if (st == kOpenPending)
        return file_not_open();

    if (st == kOpenIdle)
        return file_closed();

    if (st == kOpenFailed)
        return result_t();

    if (!m_openAvailable.load(std::memory_order_acquire))
        return file_not_open();

    if (m_inner) {
        m_inner.Release();
        return result_t();
    }

    int32_t fd = m_fd;
    m_fd = -1;

    if (fd != -1)
        ::_close(fd);

    return result_t();
}

result_t FileStream::close(AsyncHandle ac)
{
    // end the liveness a ref() asked for on the stream close, not in close()
    // above: open() starts by closing whatever descriptor the object may still
    // hold, and that reset must not turn a fresh stream into "closed forever"
    // (it would make every later ref() a no-op).
    releaseKeepAlive();

    int32_t st = m_openState.load(std::memory_order_acquire);

    if (st == kOpenPending
        || (st == kOpenDone && !m_openAvailable.load(std::memory_order_acquire)))
        return file_not_open();

    if (st == kOpenIdle)
        return file_closed();

    if (st == kOpenFailed)
        return result_t();

    if (ac.isSync() && (m_inner || m_fd != -1))
        return result_t::nosync();

    return close();
}

result_t FileStream::truncate(int64_t bytes, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return m_inner->truncate(bytes, std::move(ac));

    if (ftruncate64(m_fd, bytes) < 0)
        return LastError("ftruncate", name);

    return result_t();
}

result_t FileStream::chmod(int32_t mode, AsyncHandle ac)
{
#ifdef _WIN32
    return result_t::invalid_call();
#else
    if (ac.isSync())
        return result_t::nosync();

    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_inner)
        return result_t::invalid_call();

    if (::fchmod(m_fd, mode))
        return LastError("fchmod", name);

    return result_t();
#endif
}

// The Node.js class form: `new fs.ReadStream(path[, options])` and
// `new fs.WriteStream(path[, options])` reach this constructor through the
// fs.ReadStream / fs.WriteStream aliases. Unlike createReadStream, which reports
// an open failure through an 'error' event, the constructor throws: a caller
// that builds the object itself has no place to listen yet.
result_t FileStream_base::_new(exlib::string path, Options_FileStream_FileStream_options* options,
    obj_ptr<FileStream_base>& retVal, v8::Local<v8::Object> This)
{
    exlib::string flags = options ? options->flags.value_or("r") : "r";
    int64_t start = options ? options->start.value_or(-1) : -1;

    // A bounded range needs the RangeStream that createReadStream builds when
    // `end` is set; this class is the whole file, so the option cannot be
    // honoured here and is reported instead of silently reading past it.
    int64_t end = options ? options->end.value_or(-1) : -1;
    if (end >= 0)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("The \"options.end\" property is not supported by fs.ReadStream; use fs.createReadStream(path, { start, end }) for a bounded range");

    obj_ptr<FileStream> stm = new FileStream();

    result_t hr = stm->open(path, flags);
    if (hr.failed())
        return hr;

    if (start > 0) {
        hr = stm->seek(start, SEEK_SET);
        if (hr.failed()) {
            stm->close();
            return hr;
        }
    }

    retVal = stm;
    return result_t();
}
}
