/**
 * @author gmxyb
 * @email gmxyb@163.com
 * @create date 2020-08-24 17:49:40
 * @modify date 2020-08-24 17:49:40
 * @desc File Range R/W strem
 */

#pragma once

#include "ifs/fs.h"
#include "ifs/io.h"
#include "ifs/RangeStream.h"
#include "Stat.h"
#include "AsyncStream.h"

namespace fibjs {

enum class range_parse_result {
    ok,
    invalid,
    unsupported,
    unsatisfiable
};

// Parses one byte-range-spec, i.e. the part after the "bytes=" unit. `begin` is
// inclusive and `end` is exclusive. With clamp_end a last-byte position past the
// stream size is clamped to the end (HTTP server semantics); otherwise it is
// reported as unsatisfiable.
range_parse_result parse_range(const exlib::string& range, int64_t size,
    bool clamp_end, int64_t& begin, int64_t& end);

class FileStream;

class RangeStream : public AsyncStream<RangeStream_base> {
public:
    RangeStream(SeekableStream_base* stream, int64_t begin, int64_t end);
    RangeStream(Stream_base* stream, int64_t end);

private:
    int64_t get_c_pos();
    int64_t valid_end();
    int64_t valid_start();
    FileStream* fileStream(obj_ptr<SeekableStream_base>& hold);
    result_t checkOpen();

public:
    // Stream_base
    virtual bool isOpenReady(int32_t& fd) override;
    virtual void onOpenEventPosted() override;
    virtual result_t get_fd(int32_t& retVal);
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
    // RangeStream_base
    virtual result_t get_rangeBegin(int64_t& retVal);
    virtual result_t get_rangeEnd(int64_t& retVal);

public:
    // Abort a pending read (used by HTTP/2 request-body abort).
    void cancelPendingRead();

private:
    shared_ptr<SeekableStream_base> m_stream; // seekable mode
    shared_ptr<Stream_base> m_raw_stream; // non-seekable mode
    bool m_seekable; // mode flag
    int64_t b_pos; // begin position
    int64_t real_pos; // real position
    int64_t e_pos; // end position
};
}
