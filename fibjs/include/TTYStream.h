/**
 * @author richardo2016@gmail.com
 * @email richardo2016
 * @create date 2021-04-10 02:16:35
 * @modify date 2021-04-10 02:16:35
 *
 * @desc tty about stream implementation
 */

#pragma once

#include "ifs/TTYInputStream.h"
#include "ifs/TTYOutputStream.h"
#include "ifs/process.h"
#include "ifs/tty.h"
#include "UVStream.h"
#include "AsyncUV.h"
#include "EventScope.h"

namespace fibjs {

#ifndef _WIN32
#define _fileno fileno
#endif

inline bool _is_ctx_atty(int32_t fd)
{
    bool is_tty;

    tty_base::isatty(fd, is_tty);

    return is_tty;
}

class TTYInputStream : public UVStream_tmpl<TTYInputStream_base> {
public:
    TTYInputStream(int32_t fd)
        : UVStream_tmpl<TTYInputStream_base>(fd)
        , m_isRaw(false)
    {
        uv_call([&] {
            uv_tty_init(s_uv_loop, &m_tty, fd, 0);
            return uv_stream_set_blocking(&m_stream, 1);
        });
    }

public:
    // TTYInputStream_base
    virtual result_t get_isTTY(bool& retVal)
    {
        retVal = true;

        return result_t();
    }
    virtual result_t get_readable(bool& retVal)
    {
        retVal = true;

        return result_t();
    }
    virtual result_t get_isRaw(bool& retVal);
    virtual result_t setRawMode(bool isRawMode, obj_ptr<TTYInputStream_base>& retVal);

public:
    bool m_isRaw;
};

class TTYOutputStream : public UVStream_tmpl<TTYOutputStream_base> {
public:
    TTYOutputStream(int32_t fd);
    ~TTYOutputStream();

public:
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func) override
    {
        result_t hr = AsyncStream<TTYOutputStream_base>::onEventChange(type, ev, func);
        if (hr.failed())
            return hr;

        if (ev == "resize") {
            if (type == "newListener")
                ensureEventScope();
            else if (type == "removeListener") {
                int32_t count = 0;
                Isolate* isolate = holder();
                if (isolate && listenerCount(isolate->NewString("resize"), count).ok() && count == 0)
                    cancelEventScope();
            }
        }

        return result_t();
    }

public:
    // TTYOutputStream_base
    virtual result_t get_isTTY(bool& retVal)
    {
        retVal = true;

        return result_t();
    }
    virtual result_t get_columns(int32_t& retVal);
    virtual result_t get_rows(int32_t& retVal);
    virtual result_t clearLine(int32_t dir);
    virtual result_t clearScreenDown();
    virtual result_t cursorTo(int32_t x, int32_t y, AsyncHandle ac);
    virtual result_t moveCursor(int32_t dx, int32_t dy, AsyncHandle ac);
    virtual result_t getWindowSize(std::vector<double>& retVal);

public:
    static const char* kClearToLineBeginning;
    static const char* kClearToLineEnd;
    static const char* kClearLine;
    static const char* kClearScreenDown;

private:
    void ensureEventScope();
    void postEvent(exlib::string ev);
    void cancelEventScope();

    static void on_sigwinch(uv_signal_t* handle, int signum);
    uv_signal_t m_sigwinch;
    shared_ptr<EventScope> m_scope;
};

} /* namespace fibjs */
