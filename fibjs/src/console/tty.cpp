#include "ifs/console.h"
#include "ifs/tty.h"
#include "AsyncUV.h"
#include "TTYStream.h"
#include "console.h"

#ifdef _WIN32
#include <io.h>
#endif

namespace fibjs {

DECLARE_MODULE(tty);

result_t tty_base::isatty(Union_isatty_fd fd, bool& retVal)
{
    int32_t _fd;

    if (std::holds_alternative<obj_ptr<FileHandle_base>>(fd)) {
        result_t hr = std::get<obj_ptr<FileHandle_base>>(fd)->get_fd(_fd);
        if (hr.failed())
            return hr;
    } else
        _fd = std::get<int32_t>(fd);

#ifndef _WIN32
    if (_fd < 0)
        return result_t::invalid_call();

    int32_t hr = ::isatty(_fd);
#else
    if (_fd == -2) {
        retVal = true;
        return result_t();
    }

    if (_fd < 0)
        return result_t::invalid_call();

    int32_t hr = _isatty(_fd);
    if (hr == FALSE && _lseek(_fd, 0, SEEK_CUR) < 0)
        hr = TRUE;
#endif
    if (hr < 0)
        return result_t::from_system(LastError());

    retVal = !!hr;
    return result_t();
}

result_t TTYInputStream_base::_new(Union_TTYInputStream_fd fd, v8::Local<v8::Object> opts, obj_ptr<TTYInputStream_base>& retVal,
    v8::Local<v8::Object> This)
{
    int32_t _fd;

    if (std::holds_alternative<obj_ptr<FileHandle_base>>(fd)) {
        result_t hr = std::get<obj_ptr<FileHandle_base>>(fd)->get_fd(_fd);
        if (hr.failed())
            return hr;
    } else
        _fd = std::get<int32_t>(fd);

    bool _tty;
    result_t hr = tty_base::isatty(_fd, _tty);
    if (hr.failed())
        return hr;

    if (!_tty)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("fd %d is not a TTY.", _fd).with_result(result_t::invalid_arg());

    retVal = new TTYInputStream(_fd);
    return result_t();
}

result_t TTYInputStream::get_isRaw(bool& retVal)
{
    retVal = m_isRaw;
    return result_t();
}

result_t TTYInputStream::setRawMode(bool isRawMode, obj_ptr<TTYInputStream_base>& retVal)
{
    uv_call([&] {
        return uv_tty_set_mode(&this->m_tty, isRawMode ? UV_TTY_MODE_RAW : UV_TTY_MODE_NORMAL);
    });
    m_isRaw = isRawMode;

    retVal = this;

    return result_t();
}

result_t TTYOutputStream_base::_new(Union_TTYOutputStream_fd fd, v8::Local<v8::Object> opts, obj_ptr<TTYOutputStream_base>& retVal,
    v8::Local<v8::Object> This)
{
    int32_t _fd;

    if (std::holds_alternative<obj_ptr<FileHandle_base>>(fd)) {
        result_t hr = std::get<obj_ptr<FileHandle_base>>(fd)->get_fd(_fd);
        if (hr.failed())
            return hr;
    } else
        _fd = std::get<int32_t>(fd);

    bool _tty;
    result_t hr = tty_base::isatty(_fd, _tty);
    if (hr.failed())
        return hr;

    if (!_tty)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("fd %d is not a TTY.", _fd).with_result(result_t::invalid_arg());

    retVal = new TTYOutputStream(_fd);
    return result_t();
}

const char* TTYOutputStream::kClearToLineBeginning = "\x1b[1K";
const char* TTYOutputStream::kClearToLineEnd = "\x1b[0K";
const char* TTYOutputStream::kClearLine = "\x1b[2K";
const char* TTYOutputStream::kClearScreenDown = "\x1b[0J";

result_t TTYOutputStream::clearLine(int32_t dir)
{
    switch (dir) {
    case -1:
        outLog(console_base::C_PRINT, kClearToLineBeginning);
        break;
    case 1:
        outLog(console_base::C_PRINT, kClearToLineEnd);
        break;
    case 0:
        outLog(console_base::C_PRINT, kClearLine);
        break;
    default:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("clearLine: invalid direction %d, expected -1, 0, or 1.", dir).with_result(result_t::invalid_arg());
    }

    return result_t();
}

result_t TTYOutputStream::clearScreenDown()
{
    outLog(console_base::C_PRINT, kClearScreenDown);

    return result_t();
}

result_t TTYOutputStream::cursorTo(int32_t x, int32_t y, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (x < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("cursorTo: x must be non-negative, received %d.", x).with_result(result_t::out_of_range());

    char numStr[64];

    if (y >= 0)
        snprintf(numStr, sizeof(numStr), "\x1b[%lld;%lldH", (long long)y + 1, (long long)x + 1);
    else
        snprintf(numStr, sizeof(numStr), "\x1b[%lldG", (long long)x + 1);

    outLog(console_base::C_PRINT, numStr);

    return result_t();
}

result_t TTYOutputStream::moveCursor(int32_t dx, int32_t dy, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    char numStr[64];
    char* data = numStr;

    if (dx < 0)
        data += snprintf(data, sizeof(numStr) / 2, "\x1b[%lldD", -(long long)dx);
    else if (dx > 0)
        data += snprintf(data, sizeof(numStr) / 2, "\x1b[%lldC", (long long)dx);

    if (dy < 0)
        data += snprintf(data, sizeof(numStr) / 2, "\x1b[%lldA", -(long long)dy);
    else if (dy > 0)
        data += snprintf(data, sizeof(numStr) / 2, "\x1b[%lldB", (long long)dy);

    outLog(console_base::C_PRINT, numStr);

    return result_t();
}

result_t TTYOutputStream::getWindowSize(std::vector<double>& retVal)
{
    int32_t width, height;
    uv_tty_get_winsize(&m_tty, &width, &height);

    retVal.push_back(width);
    retVal.push_back(height);

    return result_t();
}

result_t TTYOutputStream::get_columns(int32_t& retVal)
{
    int32_t height;
    uv_tty_get_winsize(&m_tty, &retVal, &height);

    return result_t();
}

result_t TTYOutputStream::get_rows(int32_t& retVal)
{
    int32_t width;
    uv_tty_get_winsize(&m_tty, &width, &retVal);

    return result_t();
}

TTYOutputStream::TTYOutputStream(int32_t fd)
    : UVStream_tmpl<TTYOutputStream_base>(fd)
{
    uv_call([&] {
        uv_tty_init(s_uv_loop, &m_tty, fd, 0);
        uv_stream_set_blocking(&m_stream, 1);

        uv_signal_init(s_uv_loop, &m_sigwinch);
        m_sigwinch.data = this;
        return uv_signal_start(&m_sigwinch, on_sigwinch, SIGWINCH);
    });
}

TTYOutputStream::~TTYOutputStream()
{
    cancelEventScope();

    uv_call([&] {
        uv_signal_stop(&m_sigwinch);
        return 0;
    });
}

void TTYOutputStream::ensureEventScope()
{
    obj_ptr<EventScope> current = m_scope.load();
    if (current && !current->closed())
        return;

    obj_ptr<EventScope> scope = EventScope::start(this);
    if (scope)
        m_scope = scope;
}

void TTYOutputStream::postEvent(exlib::string ev)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed()) {
        scope->post(std::move(ev));
        return;
    }

    post(std::move(ev));
}

void TTYOutputStream::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void TTYOutputStream::on_sigwinch(uv_signal_t* handle, int signum)
{
    TTYOutputStream* pThis = (TTYOutputStream*)handle->data;
    if (!pThis)
        return;

    Isolate* isolate = pThis->get_holder();
    if (!isolate || isolate->is_stopping() || isolate->is_terminating()) {
        // The owning isolate is being torn down (a worker isolate can be
        // stopped while its stdout/stderr stream is still registered on the
        // shared uv loop).  Nobody can receive the resize event anymore, so
        // stop watching instead of posting into a dead isolate.
        uv_signal_stop(handle);
        return;
    }

    // Emit 'resize' event
    pThis->postEvent("resize");
}

}