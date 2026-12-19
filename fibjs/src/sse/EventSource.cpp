/*
 * EventSource.cpp
 *
 *  Created on: Dec 31, 2024
 */

#include "object.h"
#include "EventSource.h"
#include "HttpClient.h"
#include "EventInfo.h"
#include "EventClasses.h"
#include "EventScope.h"
#include "MessageEvent.h"
#include "BufferedStream.h"
#include "Buffer.h"
#include "ifs/console.h"

namespace fibjs {

// 操作型 hold token：统一管理一次 EventSource 读取操作（= 一个 ref 事务）对 isolate 的持有。
//
// 引用语义（重要）：
//   - isolate_ref() 在事务开始时（构造）获取，代表“本事务未结束，isolate 不能 idle”
//   - isolate_unref() 只在事务真正结束时（token 析构，即 AsyncEventSource 销毁）释放
//   - stop() 只负责中断事务，**不得**自行 unref：
//     否则会在读状态机仍在跑的时候就把 isolate 放回可 idle 状态，
//     导致 isolate 带着未结束的事务进入收尾。
class EventSourceHoldToken : public object_base {
public:
    EventSourceHoldToken(Isolate* isolate)
    {
        holder(isolate);
        isolate_ref();
    }

    // 在 JS 线程上登记读循环正在使用的 BufferedStream
    void setStream(BufferedStream_base* stm)
    {
        m_lock.lock();
        m_stream = stm;
        m_lock.unlock();
    }

    void clearStream()
    {
        m_lock.lock();
        m_stream.Release();
        m_lock.unlock();
    }

    // isolate 终止时由 stopHoldingObjects() 调用：
    // 只中断事务，让事务自己走完结束流程。
    virtual result_t stop()
    {
        obj_ptr<BufferedStream_base> stm;

        m_lock.lock();
        stm = m_stream;
        m_stream.Release();
        m_lock.unlock();

        // 关闭读者正在使用的 BufferedStream（不是传输层）。
        // 这会同步驱动读状态机收尾：readLine() 以 EOF 返回，
        // 状态机跑完后 AsyncState::post() 会 delete this，
        // 进而释放本 token 并在此处之外完成 isolate_unref()。
        if (stm)
            stm->cc_close(holder());

        return result_t();
    }

    ~EventSourceHoldToken()
    {
        // 事务结束的唯一释放点
        isolate_unref();
    }

private:
    exlib::spinlock m_lock;
    obj_ptr<BufferedStream_base> m_stream;
};

class AsyncEventSource : public AsyncState {
public:
    AsyncEventSource(HttpClient* hc, EventSource* es, exlib::string url)
        : AsyncState(NULL)
        , m_hc(hc)
        , m_es(es)
        , m_url(url)
    {
        m_isolate = es->holder();
        m_token = new EventSourceHoldToken(m_isolate);

        m_scope = EventScope::start(es);

        init(open);
    }

    ~AsyncEventSource()
    {
        // 事务结束时先 finish scope：已入队事件仍按 FIFO 投递，wrapper root
        // 在最后一个事件派发完成后才释放；isolate_unref() 由 ~EventSourceHoldToken() 完成。
        finishEventScope();
        m_token->clearStream();
        m_token.Release();
    }

    bool hasEventScope() const
    {
        return m_scope != nullptr;
    }

    result_t postEvent(exlib::string ev, obj_ptr<object_base> event)
    {
        if (!event)
            return result_t::invalid_arg();

        obj_ptr<EventScope> scope = m_scope;
        if (!scope || scope->closed())
            return result_t::invalid_call();

        return scope->post(std::move(ev), Variant(event));
    }

    void finishEventScope()
    {
        obj_ptr<EventScope> scope = m_scope;
        if (scope && !scope->closed())
            scope->finish();
    }

public:
    ON_STATE(AsyncEventSource, open)
    {
        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return next();

        obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)m_ctx[0].object();
        o->keepAlive = true;

        return m_hc->requestSync(o.get(), m_response, next(opened));
    }

    ON_STATE(AsyncEventSource, opened)
    {
        obj_ptr<HttpResponse_base> response = m_response;
        m_es->m_response = response;

        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return next();

        if (!response)
            return next(close_body);

        int32_t status;
        response->get_status(status);
        if (status != 200)
            return next(close_body);

        exlib::string contentType;
        firstHeaderValue(response, "Content-Type", contentType);
        if (qstricmp(contentType.c_str(), "text/event-stream", 17))
            return next(close_body);

        obj_ptr<Stream_base> stm;
        response->get_body(stm);

        m_sse_stm = new BufferedStream(stm);
        m_sse_stm->set_EOL("\n");
        m_token->setStream(m_sse_stm);

        m_es->m_readyState = sse_base::C_OPEN;
        obj_ptr<DOMEvent> openEv = new DOMEvent("open", false, false, false);
        openEv->set_target(m_es);
        postEvent("open", openEv);

        return m_sse_stm->readLine(4096, strLine, next(read_message));
    }

    ON_STATE(AsyncEventSource, close_body)
    {
        // Error path: close the BodyStream to release the TCP connection.
        obj_ptr<HttpResponse_base> response = m_es->m_response.load();
        if (response) {
            obj_ptr<Stream_base> stm;
            response->get_body(stm);
            if (stm)
                return stm->close(next(read_body_done));
        }
        return next(read_body_done);
    }

    ON_STATE(AsyncEventSource, read_body_done)
    {
        obj_ptr<HttpResponse_base> response = m_es->m_response.load();
        if (!response)
            return next();

        int32_t status;
        response->get_status(status);
        if (status != 200) {
            exlib::string statusMessage;
            response->get_statusMessage(statusMessage);
            m_es->m_readyState = sse_base::C_CLOSED;
            exlib::string msg = "Invalid status: " + statusMessage;
            obj_ptr<ErrorEvent> ev = new ErrorEvent("error", false, false, false,
                msg, "", 0, 0);
            ev->enable_auto_error(status);
            ev->set_target(m_es);
            ev->add_extra("code", status);
            ev->add_extra("reason", msg);
            postEvent("error", ev);
            return next();
        }

        exlib::string contentType;
        firstHeaderValue(response, "Content-Type", contentType);
        m_es->m_readyState = sse_base::C_CLOSED;
        exlib::string msg = "Invalid Content-Type: " + contentType;
        obj_ptr<ErrorEvent> ev = new ErrorEvent("error", false, false, false,
            msg, "", 0, 0);
        ev->enable_auto_error(0);
        ev->set_target(m_es);
        ev->add_extra("code", 0);
        ev->add_extra("reason", msg);
        postEvent("error", ev);
        return next();
    }

    ON_STATE(AsyncEventSource, read_message)
    {
        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return next();

        if (strLine.empty()) {
            if (m_line_count == 0) {
                m_es->m_readyState = sse_base::C_CLOSED;
                m_token->clearStream();
                obj_ptr<DOMEvent> ev = new DOMEvent("close", false, false, false);
                ev->set_target(m_es);
                postEvent("close", ev);
                return next();
            } else {
                obj_ptr<MessageEvent> ev = new MessageEvent(event, false, false, false, data);
                ev->set_target(m_es);
                if (!id.empty())
                    ev->add_extra("id", id);
                ev->add_extra("retry", retry);
                postEvent(event, ev);

                id.clear();
                event = "message";
                data.clear();
                retry.clear();
                m_line_count = 0;
            }
        } else {
            const char* p = strLine.c_str();
            exlib::string name, value;
            if (*p != ':') {
                const char* q = strchr(p, ':');
                if (q) {
                    name = exlib::string(p, q - p);
                    p = q + 1;
                    while (*p == ' ')
                        p++;

                    value = exlib::string(p, strLine.length() - (p - strLine.c_str()));
                } else
                    name = strLine;

                if (!qstricmp(name.c_str(), "id"))
                    id = value;
                else if (!qstricmp(name.c_str(), "event"))
                    event = value;
                else if (!qstricmp(name.c_str(), "data")) {
                    if (!data.empty())
                        data += "\n";
                    data += value;
                } else if (!qstricmp(name.c_str(), "retry"))
                    retry = value;
            }

            m_line_count++;

            strLine.clear();
        }

        return m_sse_stm->readLine(4096, strLine, next(read_message));
    }

    virtual result_t error(result_t v)
    {
        // 用户主动 close() 时（readyState 已置 CLOSED），关闭 socket 会让正在 readLine
        // 的读循环以错误收尾 —— 那不是连接故障，不该报 error 事件，否则"正常关闭"
        // 在 JS 侧看起来像一次网络错误。只有服务端/网络侧真的断了才报。
        if (m_es->m_readyState.load() != sse_base::C_CLOSED) {
            obj_ptr<ErrorEvent> ev = new ErrorEvent("error", false, false, false,
                "Connection error", "", 0, 0);
            ev->enable_auto_error(0);
            ev->set_target(m_es);
            ev->add_extra("code", 0);
            ev->add_extra("reason", "Connection error");
            postEvent("error", ev);
        }
        return v;
    }

private:
    obj_ptr<HttpClient> m_hc;
    obj_ptr<EventSource> m_es;
    obj_ptr<EventScope> m_scope;
    obj_ptr<HttpResponse_base> m_response;
    obj_ptr<EventSourceHoldToken> m_token;
    exlib::string m_url;
    Isolate* m_isolate;
    obj_ptr<BufferedStream_base> m_sse_stm;
    exlib::string strLine;
    int32_t m_line_count = 0;
    exlib::string id;
    exlib::string event = "message";
    exlib::string data;
    exlib::string retry;
};

result_t EventSource_base::_new(exlib::string url, HttpRequestOptions* options,
    obj_ptr<EventSource_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<EventSource> es = new EventSource();
    es->wrap(This);

    retVal = es;

    Isolate* isolate = es->holder();
    obj_ptr<HttpClient_base> hc = isolate->m_httpclient;
    if (options->httpClient.has_value())
        hc = options->httpClient.value();

    AsyncEventSource* ac = new AsyncEventSource(hc.As<HttpClient>(), es, url);
    if (!ac->hasEventScope()) {
        delete ac;
        return result_t::invalid_call();
    }

    // Default to POST when a request body is implied by body/json/pack options,
    // mirroring the behaviour of http.post(). The caller can still override with
    // an explicit method option (e.g. method:'GET').
    exlib::string default_method = "GET";
    if ((options->body.has_value() && !(*options->body)->IsNullOrUndefined())
        || (options->json.has_value() && !(*options->json)->IsUndefined())
        || (options->pack.has_value() && !(*options->pack)->IsUndefined()))
        default_method = "POST";

    AsyncHandle h_ac(ac);
    result_t hr = hc.As<HttpClient>()->get_request_opts(default_method, url, options, h_ac);
    if (!hr.is_nosync())
        return hr;

    obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)ac->m_ctx[0].object();
    es->m_url = o->u->href();

    ac->apost(result_t());

    return result_t();
}

// 对端已经消失（客户端断开、进程被终止、网络中断）时，终止分块 "0\r\n\r\n" 已经没有
// 接收方。写入是唯一能发现这一点的方式，而 close() 无论如何都必须完成：连接已经结束，
// 调用方也无法从一次失败的 close 中恢复。若把这类错误当成失败上报，关闭一个已死的
// sender 会同时让调用方抛异常、并让仍然挂着的请求以错误收尾（Windows 上表现为
// ERROR_NETNAME_DELETED(64) -> ECONNRESET）。
static bool is_connection_gone(result_t hr)
{
    if (hr.ok())
        return false;

    // socket 层可能回投 libuv 错误码，也可能回投原始系统 errno（Windows 上不是同一套
    // 取值），两种都接受。
    if (hr.is(UV_ECONNRESET) || hr.is(UV_EPIPE) || hr.is(UV_ENOTCONN) || hr.is(UV_ECONNABORTED))
        return true;

    switch (uv_translate_sys_error(-hr.code())) {
    case UV_ECONNRESET:
    case UV_EPIPE:
    case UV_ENOTCONN:
    case UV_ECONNABORTED:
        return true;
    }

    return false;
}

// 一次性票据：包装 sse.upgrade 交出的「票」（AsyncState 的 continuation）。
// 票指向的机器在 post_ 结尾 delete this —— 所以「回投有且只有一次」是硬约束：
// 第二次回投就是对已释放对象的虚调用（Windows worker 套件 core dump 的成因）。
// 认领（xchg）之后的重复/迟到回投一律 no-op，于是任意回投路径组合都安全：
// close() 的 done、error()、~EventSource()，以及将来任何收尾入口。
class EventSource::Ticket : public AsyncEvent {
public:
    Ticket(AsyncHandle target)
        : AsyncEvent(target.isolate())
        , m_target(std::move(target))
    {
        setAsync();
    }

public:
    // 认领后转发。票据自身由持有它的 AsyncHandle 拥有：投递后由 handle 释放，
    // 未投递则在 handle 弃置时释放 —— 所以这里不再自删，也不再需要 apost
    // （需要跨上下文投递时由外层 handle 的池任务完成，见 §2.6）。
    virtual result_t post(result_t v) override
    {
        if (m_claimed.xchg(1) == 0)
            m_target.post(v);
        return result_t();
    }

    virtual Isolate* isolate() override
    {
        return m_target.isolate();
    }

private:
    AsyncHandle m_target; /* 票据目标，只在首次送达时使用 */
    exlib::atomic m_claimed { 0 };
};

void EventSource::setTicket(AsyncHandle target)
{
    // 票据是本对象为一次请求创建的：owned handle 拥有它，投递后（或未投递
    // 弃置时）由 handle 释放；目标（机器的 continuation）随票据按 borrowed 处理。
    m_ac = AsyncHandle::adopt(new Ticket(std::move(target)));
}

EventSource::~EventSource()
{
    // 对象被回收时票据还挂着：收掉它，避免请求永远 pending（对齐 ~WebSocket）。
    //
    // 这里必须用 apost 而不是 post：本析构函数是在 V8 弱回调里内联执行的
    // （object.h: WeakCallback -> clear_handle -> Delete()），而 post 会把整条
    // 续体就地跑起来（可能分配对象、进 JS 回调）；apost 只把事件丢进
    // AsyncEvent::async -> s_acPool（纯队列，不触碰 V8），留到下一轮 JS 线程执行。
    if (m_ac)
        m_ac.apost(result_t::return_null()); // owned: 池任务投递，投递后由 handle 释放票据
}

result_t EventSource::close(AsyncHandle ac)
{
    class asyncClose : public AsyncState {
    public:
        asyncClose(Stream_base* pStream, AsyncHandle ac, AsyncHandle& ac_req)
            : AsyncState(ac)
            , m_stream(pStream)
            , m_ac_req(std::move(ac_req))
        {
            init(send);
        }
        // 票据由本状态机持有（owned handle）：投递时释放；机器未投递就结束时
        // 由 handle 成员析构释放——不再需要手工 delete。

    public:
        ON_STATE(asyncClose, send)
        {
            m_buf = new Buffer("0\r\n\r\n", 5);
            return m_stream->writeBuffer(m_buf, next(done));
        }

        ON_STATE(asyncClose, done)
        {
            m_ac_req.post(result_t::return_null());
            return next();
        }

        virtual result_t error(result_t v)
        {
            // 对端已消失时终止分块写不出去，但关闭本身已经完成：按成功收尾，让
            // close() 正常返回、挂着的请求正常收尾（见 is_connection_gone）。
            //
            // 这里可以放心地「先投递 + 返回非负」（AsyncState::post_ 会把非负返回值
            // 当作继续，于是 done 再投一次）：票据是一次性的，重复回投是 no-op。
            // 正确性由 EventSource::Ticket 的认领语义保证，不依赖本函数的返回值约定。
            if (is_connection_gone(v))
                v = result_t::return_null();

            m_ac_req.post(v);
            return v;
        }

    private:
        obj_ptr<Stream_base> m_stream;
        AsyncHandle m_ac_req;
        obj_ptr<Buffer> m_buf;
    };

    if (ac.isSync())
        return result_t::nosync();

    int32_t expected = m_readyState.load();
    for (;;) {
        if (expected == sse_base::C_OPEN) {
            if (!m_readyState.compare_exchange_weak(expected, sse_base::C_CLOSED))
                continue;

            obj_ptr<HttpResponse_base> response = m_response.load();
            if (response) {
                obj_ptr<Stream_base> stm;
                response->get_stream(stm);
                return stm->close(std::move(ac));
            }
            return result_t();
        }
        if (expected == sse_base::C_SENDER) {
            if (!m_readyState.compare_exchange_weak(expected, sse_base::C_CLOSED))
                continue;

            // 票据交给 close 状态机消费（一次性），本对象不再持有。认领语义见
            // EventSource::Ticket：重复/迟到的回投都是 no-op。
            (new asyncClose(m_stream, std::move(ac), m_ac))->apost(result_t());
            return result_t::pending();
        }
        return result_t();
    }
}

result_t EventSource::send(exlib::string data, SendOptions* options, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (m_readyState.load() != sse_base::C_SENDER) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("EventSource.send: can only be called when readyState is sse.SENDER");
    }

    // The async call re-invokes this function with the same converted argument
    // slots, so the sync phase's `options` is the object seen here; no ctxv
    // handoff is needed for a native options record.
    SendOptions* opts = options;

    std::vector<int32_t> breakLinePos;
    breakLinePos.reserve(data.length() + 1);
    breakLinePos.push_back(-1); // Start position marker
    const char* p = data.c_str();
    for (int32_t i = 0; i < data.length(); ++i) {
        if (p[i] == '\n') {
            breakLinePos.push_back(i);
        }
    }

    int32_t buf_size = breakLinePos.size() * 6 + data.length() + 2; // "data: \n" for each line and appending "\n"

    if (opts->id.has_value())
        buf_size += opts->id->length() + 5; // "id: \n"

    if (opts->event.has_value())
        buf_size += opts->event->length() + 8; // "event: \n"

    char retry_str[32];
    int32_t retry_len = 0;
    if (opts->retry.has_value()) {
        if (*opts->retry < 0)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("EventSource.send: retry must be a positive integer.");
        retry_len = snprintf(retry_str, sizeof(retry_str), "%d", *opts->retry);
        buf_size += retry_len + 8; // "retry: \n"
    }

    char chunded_size_str[32];
    int32_t chunded_size_len = snprintf(chunded_size_str, sizeof(chunded_size_str), "%x", buf_size);
    buf_size += chunded_size_len + 4; // "data: \r\n" + "\r\n"

    obj_ptr<Buffer> buf = new Buffer(nullptr, buf_size);
    uint8_t* pBuf = buf->data();
    int32_t pos = 0;

    memcpy(pBuf, chunded_size_str, chunded_size_len);
    pos += chunded_size_len;
    pBuf[pos++] = '\r';
    pBuf[pos++] = '\n';

    if (opts->id.has_value()) {
        memcpy(pBuf + pos, "id: ", 4);
        pos += 4;
        memcpy(pBuf + pos, opts->id->c_str(), opts->id->length());
        pos += opts->id->length();
        pBuf[pos++] = '\n';
    }

    if (opts->event.has_value()) {
        memcpy(pBuf + pos, "event: ", 7);
        pos += 7;
        memcpy(pBuf + pos, opts->event->c_str(), opts->event->length());
        pos += opts->event->length();
        pBuf[pos++] = '\n';
    }

    if (opts->retry.has_value()) {
        memcpy(pBuf + pos, "retry: ", 7);
        pos += 7;
        memcpy(pBuf + pos, retry_str, retry_len);
        pos += retry_len;
        pBuf[pos++] = '\n';
    }

    for (int32_t i = 1; i <= breakLinePos.size(); ++i) {
        memcpy(pBuf + pos, "data: ", 6);
        pos += 6;
        int32_t start = breakLinePos[i - 1] + 1;
        int32_t end = (i == breakLinePos.size()) ? data.length() : breakLinePos[i];
        int32_t len = end - start;
        if (len > 0) {
            memcpy(pBuf + pos, data.c_str() + start, len);
            pos += len;
        }
        pBuf[pos++] = '\n';
    }
    pBuf[pos++] = '\n';

    pBuf[pos++] = '\r';
    pBuf[pos++] = '\n';

    // the frame is written whole by the stream, so the encoder reports what it built
    retVal = pos;

    return m_stream->writeBuffer(buf, std::move(ac));
}

result_t EventSource::get_readyState(int32_t& retVal)
{
    retVal = m_readyState.load();
    return result_t();
}

result_t EventSource::get_url(exlib::string& retVal)
{
    retVal = m_url;
    return result_t();
}

result_t EventSource::get_withCredentials(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t EventSource::get_response(obj_ptr<HttpResponse_base>& retVal)
{
    retVal = m_response.load();
    if (!retVal)
        return result_t::return_null();

    return result_t();
}

}
