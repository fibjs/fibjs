/*
 * EventSource.cpp
 *
 *  Created on: Dec 31, 2024
 */

#include "object.h"
#include "EventSource.h"
#include "HttpClient.h"
#include "EventClasses.h"
#include "EventScope.h"
#include "MessageEvent.h"
#include "HttpMessage.h"
#include "BufferedStream.h"
#include "Buffer.h"
#include "Headers.h"
#include "Fiber.h"
#include "utils.h"
#include <string.h>
#include <memory>
#include <vector>

namespace fibjs {

namespace {

const int64_t kDefaultSseMaxLineSize = 1024 * 1024;
const int64_t kDefaultSseMaxEventSize = 64 * 1024 * 1024;
const size_t kMaxSseFrameSize = 64 * 1024 * 1024;
const int32_t kMaxPendingSseEvents = 1024;

result_t sse_limit_error(const char* code, const char* msg)
{
    return result_t::make(CALL_E_OVERFLOW)
        .with_type_name(errtype::kRangeError)
        .with_code(code)
        .with_message(msg);
}

struct SseParsedEvent {
    exlib::string event;
    exlib::string data;
    exlib::string id;
    bool hasId = false;
    exlib::string retry;
    exlib::string lastEventId;
};

// One-shot idle wake shared with EventScope::on_idle. The armed flag keeps at
// most one callback registered; the shared_ptr lets a pending callback outlive
// AsyncEventSource safely.
struct SseBackpressureWake {
    exlib::Semaphore sem;
    std::atomic<bool> armed { false };
};

// Incremental WHATWG event-stream parser. Supports LF, CRLF and CR line endings,
// ignores a leading UTF-8 BOM, and keeps EOF distinct from a blank separator line.
class SseParser {
public:
    SseParser()
        : m_maxLineSize(kDefaultSseMaxLineSize)
        , m_maxEventSize(kDefaultSseMaxEventSize)
    {
    }

    void setLimits(int64_t maxLineSize, int64_t maxEventSize)
    {
        m_maxLineSize = maxLineSize;
        m_maxEventSize = maxEventSize;
    }

    result_t feed(const char* data, size_t len, std::vector<SseParsedEvent>& out)
    {
        static const unsigned char bom[3] = { 0xEF, 0xBB, 0xBF };

        for (size_t i = 0; i < len; i++) {
            unsigned char c = (unsigned char)data[i];

            if (m_atStart) {
                if (c == bom[m_bomPos]) {
                    if (++m_bomPos == 3) {
                        m_atStart = false;
                        m_bomPos = 0;
                    }
                    continue;
                }

                m_atStart = false;
                int32_t matched = m_bomPos;
                m_bomPos = 0;
                for (int32_t j = 0; j < matched; j++) {
                    result_t hr = processByte((char)bom[j], out);
                    if (hr.failed())
                        return hr;
                }
            }

            result_t hr = processByte((char)c, out);
            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    void finish()
    {
        // An event that was not terminated by a blank line is discarded.
        m_line.clear();
        resetGroup();
        m_pendingCR = false;
        m_atStart = false;
        m_bomPos = 0;
    }

private:
    result_t processByte(char c, std::vector<SseParsedEvent>& out)
    {
        if (m_pendingCR) {
            m_pendingCR = false;
            if (c == '\n')
                return result_t();
        }

        if (c == '\r') {
            m_pendingCR = true;
            return endLine(out);
        }

        if (c == '\n')
            return endLine(out);

        if (m_maxLineSize > 0 && (int64_t)m_line.length() + 1 > m_maxLineSize)
            return sse_limit_error("ERR_SSE_LINE_TOO_LARGE", "EventSource: SSE line exceeds maxLineSize.");

        m_line.push_back(c);
        return result_t();
    }

    result_t endLine(std::vector<SseParsedEvent>& out)
    {
        if (m_line.empty()) {
            if (m_hasData)
                dispatch(out);
            resetGroup();
            return result_t();
        }

        if (m_line[0] != ':') {
            const char* p = m_line.c_str();
            const char* colon = strchr(p, ':');
            exlib::string name, value;

            if (colon) {
                name.assign(p, (size_t)(colon - p));
                const char* v = colon + 1;
                if (*v == ' ')
                    v++;
                value.assign(v, (size_t)(p + m_line.length() - v));
            } else
                name = m_line;

            if (name == "data") {
                if (m_maxEventSize > 0) {
                    size_t add = value.length() + 1;
                    if ((int64_t)m_data.length() > m_maxEventSize
                        || add > (size_t)(m_maxEventSize - (int64_t)m_data.length()))
                        return sse_limit_error("ERR_SSE_EVENT_TOO_LARGE", "EventSource: SSE event exceeds maxEventSize.");
                }
                m_hasData = true;
                m_data.append(value);
                m_data.push_back('\n');
            } else if (name == "event") {
                m_event = value;
            } else if (name == "id") {
                if (!memchr(value.c_str(), '\0', value.length())) {
                    m_lastEventId = value;
                    m_groupId = value;
                    m_groupHasId = !value.empty();
                }
            } else if (name == "retry") {
                if (isDigits(value))
                    m_retry = value;
            }
        }

        m_line.clear();
        return result_t();
    }

    void dispatch(std::vector<SseParsedEvent>& out)
    {
        SseParsedEvent ev;

        if (m_event.empty())
            ev.event = "message";
        else
            ev.event = std::move(m_event);

        if (!m_data.empty() && m_data[m_data.length() - 1] == '\n')
            m_data.resize(m_data.length() - 1);
        ev.data = std::move(m_data);

        if (m_groupHasId) {
            ev.id = std::move(m_groupId);
            ev.hasId = true;
        }
        ev.retry = std::move(m_retry);
        ev.lastEventId = m_lastEventId;

        out.push_back(std::move(ev));
    }

    void resetGroup()
    {
        m_data.clear();
        m_hasData = false;
        m_event.clear();
        m_groupId.clear();
        m_groupHasId = false;
        m_retry.clear();
    }

    static bool isDigits(const exlib::string& s)
    {
        if (s.empty())
            return false;
        for (size_t i = 0; i < s.length(); i++)
            if (s[i] < '0' || s[i] > '9')
                return false;
        return true;
    }

private:
    int64_t m_maxLineSize;
    int64_t m_maxEventSize;
    exlib::string m_line;
    exlib::string m_data;
    exlib::string m_event;
    exlib::string m_groupId;
    exlib::string m_retry;
    exlib::string m_lastEventId;
    bool m_hasData = false;
    bool m_groupHasId = false;
    bool m_pendingCR = false;
    bool m_atStart = true;
    int32_t m_bomPos = 0;
};

static bool isEventStreamContentType(const exlib::string& contentType)
{
    size_t semi = contentType.find(';');
    exlib::string media = (semi == exlib::string::npos) ? contentType : contentType.substr(0, semi);

    size_t begin = 0, end = media.length();
    while (begin < end && (media[begin] == ' ' || media[begin] == '\t'))
        begin++;
    while (end > begin && (media[end - 1] == ' ' || media[end - 1] == '\t'))
        end--;

    if (end - begin != 17)
        return false;

    exlib::string trimmed = media.substr(begin, end - begin);
    return !qstricmp(trimmed.c_str(), "text/event-stream");
}

}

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
        // 这会同步驱动读状态机收尾：readBuffer() 以 EOF 返回，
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
    AsyncEventSource(HttpClient* hc, EventSource* es)
        : AsyncState(NULL)
        , m_hc(hc)
        , m_es(es)
    {
        Isolate* isolate = es->holder();
        m_token = new EventSourceHoldToken(isolate);

        m_scope = EventScope::start(es);
        es->setScope(m_scope);
        m_scopeIdle = std::make_shared<SseBackpressureWake>();

        init(open);
    }

    void setLimits(int64_t maxLineSize, int64_t maxEventSize)
    {
        m_parser.setLimits(maxLineSize, maxEventSize);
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

    static void ensureDefaultHeader(Headers* headers, const char* name, const char* value)
    {
        bool has = false;
        headers->has(name, has);
        if (!has)
            headers->set_pair(name, value);
    }

    static void prepareRequestHeaders(HttpRequest::Options* o)
    {
        if (!o)
            return;

        obj_ptr<Headers> headers;
        if (o->headers)
            headers = static_cast<Headers*>((Headers_base*)o->headers.get())->clone_snapshot();
        else
            headers = new Headers();

        ensureDefaultHeader(headers, "Accept", "text/event-stream");
        ensureDefaultHeader(headers, "Cache-Control", "no-cache");
        ensureDefaultHeader(headers, "Accept-Encoding", "identity");
        o->headers = headers;
    }

    void emitErrorEvent(int32_t code, const exlib::string& reason)
    {
        obj_ptr<ErrorEvent> ev = new ErrorEvent("error", false, false, false,
            reason, "", 0, 0);
        ev->enable_auto_error(code);
        ev->set_target(m_es);
        ev->add_extra("code", code);
        ev->add_extra("reason", reason);
        postEvent("error", ev);
    }

    void postMessage(const SseParsedEvent& pe)
    {
        obj_ptr<MessageEvent> ev = new MessageEvent(pe.event, false, false, false, pe.data);
        ev->set_last_event_id(pe.lastEventId);
        ev->set_target(m_es);
        if (pe.hasId)
            ev->add_extra("id", pe.id);
        ev->add_extra("retry", pe.retry);
        postEvent(pe.event, ev);
    }

    bool scopeStopped() const
    {
        if (!m_scope)
            return false;
        return m_scope->closed() || m_scope->cancelled();
    }

    // Stop reading / posting while too many events wait for the JS consumer.
    // on_idle wakes us once the queue drains; the bounded timeout only guards
    // against a cancelled/isolate-stop scope whose pending posted jobs never
    // reach idle.
    void waitScopeCapacity()
    {
        std::shared_ptr<SseBackpressureWake> wake = m_scopeIdle;
        while (m_scope && !scopeStopped()
            && m_scope->pending() >= kMaxPendingSseEvents
            && m_es->m_readyState.load() != sse_base::C_CLOSED) {
            if (!wake->armed.exchange(true)) {
                m_scope->on_idle([wake]() {
                    wake->armed.store(false);
                    wake->sem.post(1);
                });
            }
            wake->sem.wait(20);
            while (wake->sem.trywait())
                ;
        }
    }

    result_t closeResponseBodyThen(result_t (*next_state)(AsyncState*, result_t))
    {
        obj_ptr<HttpResponse_base> response = m_es->m_response.load();
        if (response) {
            obj_ptr<Stream_base> stm;
            if (response->get_body(stm).ok() && stm)
                return stm->close(next(next_state));
        }
        return next(next_state);
    }

public:
    ON_STATE(AsyncEventSource, open)
    {
        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return next();

        obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)m_ctx[0].object();
        prepareRequestHeaders(o.get());

        return m_hc->requestSync(o.get(), m_response, next(opened));
    }

    ON_STATE(AsyncEventSource, opened)
    {
        obj_ptr<HttpResponse_base> response = m_response;
        m_es->m_response = response;

        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return closeResponseBodyThen(read_body_done);

        if (!response) {
            m_es->m_readyState = sse_base::C_CLOSED;
            emitErrorEvent(0, "Connection error");
            return next();
        }

        int32_t status;
        response->get_status(status);
        if (status != 200) {
            exlib::string statusMessage;
            response->get_statusMessage(statusMessage);
            m_es->m_readyState = sse_base::C_CLOSED;
            emitErrorEvent(status, "Invalid status: " + statusMessage);
            return closeResponseBodyThen(read_body_done);
        }

        exlib::string contentType;
        firstHeaderValue(response, "Content-Type", contentType);
        if (!isEventStreamContentType(contentType)) {
            m_es->m_readyState = sse_base::C_CLOSED;
            emitErrorEvent(0, "Invalid Content-Type: " + contentType);
            return closeResponseBodyThen(read_body_done);
        }

        obj_ptr<Stream_base> stm;
        if (response->get_body(stm).failed() || !stm) {
            m_es->m_readyState = sse_base::C_CLOSED;
            emitErrorEvent(0, "Connection error");
            return next();
        }

        m_sse_stm = new BufferedStream(stm);
        m_token->setStream(m_sse_stm);

        int32_t expected = sse_base::C_CONNECTING;
        if (!m_es->m_readyState.compare_exchange_strong(expected, sse_base::C_OPEN)) {
            // close() raced with response arrival: release the body without events.
            return closeResponseBodyThen(read_body_done);
        }

        obj_ptr<DOMEvent> openEv = new DOMEvent("open", false, false, false);
        openEv->set_target(m_es);
        postEvent("open", openEv);

        return next(read_stream);
    }

    ON_STATE(AsyncEventSource, read_body_done)
    {
        return next();
    }

    ON_STATE(AsyncEventSource, read_stream)
    {
        if (m_es->m_readyState.load() == sse_base::C_CLOSED || scopeStopped())
            return next();

        waitScopeCapacity();
        if (m_es->m_readyState.load() == sse_base::C_CLOSED || scopeStopped())
            return next();

        m_buf.Release();
        return m_sse_stm->readBuffer(-1, m_buf, next(process_stream));
    }

    ON_STATE(AsyncEventSource, process_stream)
    {
        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return next();

        if (n.failed())
            return n;

        if (n.is_return_null()) {
            if (m_es->m_readyState.load() == sse_base::C_CLOSED)
                return next();

            m_parser.finish();
            m_es->m_readyState = sse_base::C_CLOSED;
            m_token->clearStream();
            obj_ptr<DOMEvent> ev = new DOMEvent("close", false, false, false);
            ev->set_target(m_es);
            postEvent("close", ev);
            return next();
        }

        obj_ptr<Buffer_base> buf = m_buf;
        m_buf.Release();
        if (buf) {
            Buffer* raw = Buffer::Cast(buf);
            exlib::string chunk((const char*)raw->data(), raw->length());
            std::vector<SseParsedEvent> events;

            result_t hr = m_parser.feed(chunk.c_str(), chunk.length(), events);
            if (hr.failed())
                return hr;

            for (size_t i = 0; i < events.size(); i++) {
                waitScopeCapacity();

                if (m_es->m_readyState.load() == sse_base::C_CLOSED || scopeStopped())
                    return next();
                postMessage(events[i]);
            }
        }

        return next(read_stream);
    }

    ON_STATE(AsyncEventSource, close_after_error)
    {
        obj_ptr<BufferedStream_base> stm = m_sse_stm;
        m_sse_stm.Release();
        if (stm)
            return stm->close(next());

        obj_ptr<HttpResponse_base> response = m_es->m_response.load();
        if (response) {
            obj_ptr<Stream_base> body;
            if (response->get_body(body).ok() && body)
                return body->close(next());
        }
        return next();
    }

    virtual result_t error(result_t v)
    {
        if (m_es->m_readyState.load() == sse_base::C_CLOSED)
            return next();

        m_es->m_readyState = sse_base::C_CLOSED;
        exlib::string msg = getResultMessage(v);
        if (msg.empty())
            msg = "Connection error";
        emitErrorEvent(0, msg);
        m_token->clearStream();

        next(close_after_error);
        return result_t();
    }

private:
    obj_ptr<HttpClient> m_hc;
    obj_ptr<EventSource> m_es;
    obj_ptr<EventScope> m_scope;
    std::shared_ptr<SseBackpressureWake> m_scopeIdle;
    obj_ptr<HttpResponse_base> m_response;
    obj_ptr<EventSourceHoldToken> m_token;
    obj_ptr<BufferedStream_base> m_sse_stm;
    obj_ptr<Buffer_base> m_buf;
    SseParser m_parser;
};

result_t EventSource_base::_new(exlib::string url, HttpRequestOptions* options,
    obj_ptr<EventSource_base>& retVal, v8::Local<v8::Object> This)
{
    int64_t maxLineSize = kDefaultSseMaxLineSize;
    int64_t maxEventSize = kDefaultSseMaxEventSize;

    if (options) {
        if (options->maxLineSize.has_value()) {
            int32_t v = options->maxLineSize.value();
            if (v < 0)
                return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource: maxLineSize must not be negative.");
            maxLineSize = v;
        }
        if (options->maxEventSize.has_value()) {
            int32_t v = options->maxEventSize.value();
            if (v < 0)
                return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource: maxEventSize must not be negative.");
            maxEventSize = v;
        }
    }

    obj_ptr<EventSource> es = new EventSource();
    es->wrap(This);

    retVal = es;

    Isolate* isolate = es->holder();
    obj_ptr<HttpClient_base> hc = isolate->m_httpclient;
    if (options && options->httpClient.has_value())
        hc = options->httpClient.value();

    AsyncEventSource* ac = new AsyncEventSource(hc.As<HttpClient>(), es);
    if (!ac->hasEventScope()) {
        delete ac;
        return result_t::invalid_call();
    }
    ac->setLimits(maxLineSize, maxEventSize);

    // Default to POST when a request body is implied by body/json/pack options,
    // mirroring the behaviour of http.post(). The caller can still override with
    // an explicit method option (e.g. method:'GET').
    exlib::string default_method = "GET";
    if (options
        && ((options->body.has_value() && !(*options->body)->IsNullOrUndefined())
            || (options->json.has_value() && !(*options->json)->IsUndefined())
            || (options->pack.has_value() && !(*options->pack)->IsUndefined())))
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
    if (hr.is(UV_ECONNRESET) || hr.is(UV_EPIPE) || hr.is(UV_ENOTCONN) || hr.is(UV_ECONNABORTED)
        || hr.is(CALL_E_CLOSED) || hr.is(CALL_E_CLOSED_SOCKET))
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
    // 对象被回收时票据还挂着：写出终止块并收票，避免请求永远 pending。
    // 析构可能在 V8 弱回调中执行，只把工作投递到池，不在此处运行续体。
    if (m_ac) {
        obj_ptr<Stream_base> stream = m_stream;
        auto ticket = std::make_shared<AsyncHandle>(std::move(m_ac));
        async([stream, ticket]() {
            if (stream) {
                obj_ptr<Buffer> end = new Buffer("0\r\n\r\n", 5);
                stream->cc_writeBuffer(end.get());
            }
            ticket->post(result_t::return_null());
        });
    }
}

void EventSource::enqueueSend(obj_ptr<Buffer> buf, AsyncHandle ac)
{
    {
        std::lock_guard<exlib::spinlock> guard(m_sendLock);
        SenderOp op;
        op.buf = std::move(buf);
        op.ac = std::move(ac);
        m_sendQueue.push_back(std::move(op));
    }
    scheduleWriter();
}

void EventSource::scheduleWriter()
{
    {
        std::lock_guard<exlib::spinlock> guard(m_sendLock);
        if (m_writerRunning || m_sendQueue.empty())
            return;
        m_writerRunning = true;
    }

    obj_ptr<EventSource> self = this;
    async([self]() {
        self->runWriter();
    });
}

void EventSource::runWriter()
{
    for (;;) {
        SenderOp op;
        {
            std::lock_guard<exlib::spinlock> guard(m_sendLock);
            if (m_sendQueue.empty()) {
                m_writerRunning = false;
                return;
            }
            op = std::move(m_sendQueue.front());
            m_sendQueue.pop_front();
        }

        if (op.isClose) {
            result_t hr;
            if (m_stream) {
                obj_ptr<Buffer> end = new Buffer("0\r\n\r\n", 5);
                hr = m_stream->cc_writeBuffer(end.get());
            }

            result_t close_hr = hr;
            bool gone = is_connection_gone(hr);
            if (gone)
                close_hr = result_t();

            result_t ticket_hr = result_t::return_null();
            if (hr.failed() && !gone)
                ticket_hr = hr;

            if (op.ticket)
                op.ticket.post(ticket_hr);
            if (op.ac)
                op.ac.post(close_hr);
        } else {
            result_t hr = m_stream
                ? m_stream->cc_writeBuffer(op.buf.get())
                : result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_CLOSED").with_message("EventSource.send: stream is closed.");
            if (op.ac)
                op.ac.post(hr);
        }
    }
}

result_t EventSource::close(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    int32_t expected = m_readyState.load();
    for (;;) {
        if (expected == sse_base::C_CONNECTING || expected == sse_base::C_OPEN) {
            if (!m_readyState.compare_exchange_weak(expected, sse_base::C_CLOSED))
                continue;

            if (m_scope)
                m_scope->cancel();

            if (expected == sse_base::C_CONNECTING)
                return result_t();

            obj_ptr<HttpResponse_base> response = m_response.load();
            if (response) {
                obj_ptr<Stream_base> stm;
                if (response->get_body(stm).ok() && stm)
                    return stm->close(std::move(ac));
            }
            return result_t();
        }

        if (expected == sse_base::C_SENDER) {
            bool enqueued = false;
            {
                std::lock_guard<exlib::spinlock> guard(m_sendLock);
                expected = m_readyState.load();
                if (expected == sse_base::C_SENDER) {
                    m_readyState.store(sse_base::C_CLOSED);
                    SenderOp op;
                    op.isClose = true;
                    op.ac = std::move(ac);
                    op.ticket = std::move(m_ac);
                    m_sendQueue.push_back(std::move(op));
                    enqueued = true;
                }
            }

            if (enqueued) {
                scheduleWriter();
                return result_t::pending();
            }
            continue;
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
    if (!opts)
        return result_t::invalid_arg();

    auto validateField = [](const char* name, const exlib::string& value) -> result_t {
        for (size_t i = 0; i < value.length(); i++) {
            char c = value[i];
            if (c == '\r' || c == '\n' || c == '\0')
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_INVALID_ARG_VALUE")
                    .with_message(exlib::string("EventSource.send: ") + name + " must not contain CR, LF or NUL.");
        }
        return result_t();
    };

    if (opts->id.has_value()) {
        result_t hr = validateField("id", *opts->id);
        if (hr.failed())
            return hr;
    }
    if (opts->event.has_value()) {
        result_t hr = validateField("event", *opts->event);
        if (hr.failed())
            return hr;
    }

    char retry_str[32];
    int32_t retry_len = 0;
    if (opts->retry.has_value()) {
        if (*opts->retry < 0)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("EventSource.send: retry must be a positive integer.");
        retry_len = snprintf(retry_str, sizeof(retry_str), "%d", *opts->retry);
    }

    // Count data lines and copied bytes, normalizing CRLF/CR/LF to LF lines.
    const size_t len = data.length();
    size_t lines = 0;
    size_t copied = 0;
    size_t scan = 0;
    for (;;) {
        size_t start = scan;
        while (scan < len && data[scan] != '\r' && data[scan] != '\n')
            scan++;
        lines++;
        copied += scan - start;
        if (scan >= len)
            break;
        if (data[scan] == '\r' && scan + 1 < len && data[scan + 1] == '\n')
            scan += 2;
        else
            scan++;
    }

    size_t max_size = kMaxSseFrameSize;
    size_t body_size = 0;
    auto addBody = [&](size_t n) -> bool {
        if (n > max_size || body_size > max_size - n)
            return false;
        body_size += n;
        return true;
    };

    if (copied > max_size
        || lines > (max_size - copied) / 7
        || !addBody(copied)
        || !addBody(lines * 7)
        || !addBody(1))
        return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource.send: frame is too large.");

    if (opts->id.has_value() && !addBody(opts->id->length() + 5))
        return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource.send: frame is too large.");
    if (opts->event.has_value() && !addBody(opts->event->length() + 8))
        return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource.send: frame is too large.");
    if (opts->retry.has_value() && !addBody((size_t)retry_len + 8))
        return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource.send: frame is too large.");

    char chunk_size_str[32];
    int32_t chunk_size_len = snprintf(chunk_size_str, sizeof(chunk_size_str), "%zx", body_size);
    size_t total_size = (size_t)chunk_size_len + 2 + body_size + 2;
    if (total_size > (size_t)INT32_MAX)
        return sse_limit_error("ERR_OUT_OF_RANGE", "EventSource.send: frame is too large.");

    obj_ptr<Buffer> buf = new Buffer(nullptr, (int32_t)total_size);
    uint8_t* pBuf = buf->data();
    size_t pos = 0;

    memcpy(pBuf + pos, chunk_size_str, chunk_size_len);
    pos += chunk_size_len;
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

    scan = 0;
    for (;;) {
        size_t start = scan;
        while (scan < len && data[scan] != '\r' && data[scan] != '\n')
            scan++;
        memcpy(pBuf + pos, "data: ", 6);
        pos += 6;
        size_t n = scan - start;
        if (n > 0) {
            memcpy(pBuf + pos, data.c_str() + start, n);
            pos += n;
        }
        pBuf[pos++] = '\n';

        if (scan >= len)
            break;
        if (data[scan] == '\r' && scan + 1 < len && data[scan + 1] == '\n')
            scan += 2;
        else
            scan++;
    }

    pBuf[pos++] = '\n';
    pBuf[pos++] = '\r';
    pBuf[pos++] = '\n';

    // Report the bytes queued to the underlying chunked stream, including framing.
    retVal = (int32_t)pos;

    enqueueSend(buf, std::move(ac));
    return result_t::pending();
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
