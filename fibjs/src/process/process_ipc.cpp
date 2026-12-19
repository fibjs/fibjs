/*
 * process_ipc.cpp
 *
 *  Created on: Apr 6, 2022
 *      Author: lion
 */

#include "object.h"
#include "ifs/json.h"
#include "ifs/process.h"
#include "ifs/base64.h"
#include "Fiber.h"
#include "Buffer.h"
#include "ChildProcess.h"
#include "EventEmitter.h"
#include "errhelp.h"
#include "BufferedStream.h"

namespace fibjs {

namespace {

static result_t ipc_encode_advanced(v8::Local<v8::Value> msg, exlib::string& out)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    v8::ValueSerializer serializer(isolate->m_isolate);
    serializer.WriteHeader();
    v8::Maybe<bool> ok = serializer.WriteValue(context, msg);
    if (ok.IsNothing() || !ok.FromJust())
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("Could not serialize message.");

    std::pair<uint8_t*, size_t> buf = serializer.Release();
    obj_ptr<Buffer> data = new Buffer((const char*)buf.first, buf.second);
    free(buf.first);

    base64_base::encode(data, false, out);
    exlib::string prefixed("~");
    prefixed.append(out);
    out = std::move(prefixed);
    return result_t();
}

static result_t ipc_decode_advanced(const exlib::string& line, v8::Local<v8::Value>& out)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (line.empty() || line[0] != '~')
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_IPC_CHANNEL_CLOSED")
            .with_message("Invalid IPC message.");

    obj_ptr<Buffer_base> data;
    result_t hr = base64_base::decode(line.substr(1), data);
    if (hr.failed())
        return hr;

    exlib::string bytes;
    data->toString(bytes);

    v8::ValueDeserializer deserializer(isolate->m_isolate,
        (const uint8_t*)bytes.c_str(), bytes.length());
    v8::Maybe<bool> headerResult = deserializer.ReadHeader(context);
    if (headerResult.IsNothing() || !headerResult.FromJust())
        return result_t(CALL_E_JAVASCRIPT);

    v8::MaybeLocal<v8::Value> result = deserializer.ReadValue(context);
    if (result.IsEmpty())
        return result_t(CALL_E_JAVASCRIPT);

    out = result.ToLocalChecked();
    return result_t();
}

class ProcessIpcHoldToken : public object_base {
public:
    // has_reader：本 token 是否伴随一条 IPC 读循环（= 一个未结束的事务）。
    //   true  —— 结束策略在 ~asyncRead()（读循环真正结束）处释放；
    //   false —— 只是一条 listener pin（m_ipc_mode == 1 路径），pin 即事务，由 stop()/on_removeListener 释放。
    ProcessIpcHoldToken(Isolate* isolate, Stream_base* channel, bool has_reader)
        : m_channel(channel)
        , m_has_reader(has_reader)
    {
        holder(isolate);
        isolate_ref();
    }

    // isolate 终止时的中断：只关闭 channel 唤醒读循环，不做无条件 unref。
    // 由 Isolate::m_processIpcHolder 持有，析构发生在 isolate 拆除期，因此不加析构 unref。
    virtual result_t stop()
    {
        if (m_channel)
            m_channel->cc_close(holder());

        // 没有读循环时没有别的事务结束策略，在此结束这条 pin
        if (!m_has_reader)
            isolate_unref();

        return result_t();
    }

private:
    obj_ptr<Stream_base> m_channel;
    bool m_has_reader;
};

} // namespace

ChildProcess::Ipc::Ipc(Isolate* _isolate, v8::Local<v8::Object> _o, Stream_base* stream, bool advanced, std::function<bool(Stream_base*)> releaseChannel, std::function<void()> onDisconnect)
    : m_isolate(_isolate)
    , m_o(_isolate->m_isolate, _o)
    , m_stream(stream)
    , m_advanced(advanced)
    , m_releaseChannel(std::move(releaseChannel))
    , m_onDisconnect(std::move(onDisconnect))
{
    class EventMessage {
    public:
        EventMessage(Ipc* _ipc, exlib::string data)
            : m_ipc(_ipc)
            , m_data(data)
        {
        }

    public:
        result_t emit()
        {
            JSFiber::EnterJsScope s;
            Isolate* isolate = m_ipc->m_isolate;
            v8::Local<v8::Object> o = m_ipc->m_o.Get(isolate->m_isolate);
            v8::Local<v8::Value> v;

            result_t hr = m_ipc->m_advanced
                ? ipc_decode_advanced(m_data, v)
                : json_base::decode(m_data, v);

            delete this;

            if (hr.failed())
                return hr;

            post_js_object(isolate, o, "message", &v, 1);

            return result_t();
        }

    public:
        Ipc* m_ipc;
        exlib::string m_data;
    };

    class asyncRead : public AsyncState {
    public:
        asyncRead(Ipc* pThis)
            : AsyncState(NULL)
            , m_this(pThis)
        {
            m_bs = new BufferedStream(pThis->m_stream);
            m_bs->set_EOL("\n");
            init(read);
        }

        ~asyncRead()
        {
            m_this->m_isolate->sync([ipc = m_this]() {
                JSFiber::EnterJsScope s;

                ipc->release_channel();

                if (ipc->m_isolate->m_processIpcHolder) {
                    ipc->m_isolate->m_processIpcHolder->isolate_unref();
                    ipc->m_isolate->m_processIpcHolder.Release();
                    ipc->m_isolate->m_ipc_mode = 0;
                }

                delete ipc;

            });
        }

    public:
        ON_STATE(asyncRead, read)
        {
            m_line.clear();
            return m_bs->readLine(-1, m_line, next(event));
        }

        ON_STATE(asyncRead, event)
        {
            if (n.is_return_null()) {
                m_this->m_stream->post("close");
                return next();
            }

            m_this->m_isolate->sync([msg = new EventMessage(m_this, m_line)]() {
                msg->emit();
            });

            return next(read);
        }

    private:
        Ipc* m_this;
        obj_ptr<BufferedStream> m_bs;
        exlib::string m_line;
    };

    (new asyncRead(this))->apost(result_t());
}

result_t ChildProcess::Ipc::send(Stream_base* stream, v8::Local<v8::Value> msg, bool advanced)
{
    exlib::string s;
    result_t hr = advanced
        ? ipc_encode_advanced(msg, s)
        : json_base::encode(msg, s);
    if (hr.failed())
        return hr;

    s.append(1, '\n');
    obj_ptr<Buffer> data = new Buffer(s.c_str(), s.length());
    result_t wr = stream->ac_writeBuffer(data);
    if (wr.failed())
        // A write failure on the IPC pipe means the channel is gone (the peer
        // exited or closed its end). Report it like a closed channel instead
        // of leaking the raw pipe/uv error code to callers.
        return errhelp::closed("ERR_IPC_CHANNEL_CLOSED", "Channel closed");
    return wr;
}

void ChildProcess::Ipc::release_channel()
{
    bool released = m_releaseChannel && m_releaseChannel(m_stream.get());

    if (released) {
        if (m_onDisconnect) {
            m_onDisconnect();
        } else {
            v8::Local<v8::Object> o = m_o.Get(m_isolate->m_isolate);
            bool r;

            emit_js_object(m_isolate, o, "disconnect", NULL, 0, r);
        }
    }
}

result_t ChildProcess::Ipc::sync_delete(Ipc* pThis)
{
    JSFiber::EnterJsScope s;

    pThis->release_channel();
    delete pThis;
    return result_t();
}

static void on_newListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    v8::String::Utf8Value ev(isolate->m_isolate, args[0]);

    if (!qstrcmp("message", *ev)) {
        if (!isolate->m_channel)
            isolate->m_ipc_mode = 0;
        else if (isolate->m_ipc_mode == 0) {
            Stream_base* channel = isolate->m_channel;
            auto releaseChannel = [isolate](Stream_base* expected) -> bool {
                if (!isolate->m_channel || isolate->m_channel.get() != expected)
                    return false;
                isolate->m_channel.Release();
                return true;
            };
            new ChildProcess::Ipc(isolate, args.This(), channel, isolate->m_ipc_serialization != 0, releaseChannel);
            // 伴随读循环：释放交给 ~asyncRead()
            isolate->m_processIpcHolder = new ProcessIpcHoldToken(isolate, isolate->m_channel, true);
            isolate->m_ipc_mode = 2;
        } else if (isolate->m_ipc_mode == 1) {
            if (!isolate->m_processIpcHolder)
                // 无读循环，只是 listener pin：由 stop()/on_removeListener 释放
                isolate->m_processIpcHolder = new ProcessIpcHoldToken(isolate, isolate->m_channel, false);
            isolate->m_ipc_mode = 2;
        }
    }
}

static void on_removeListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    v8::String::Utf8Value ev(isolate->m_isolate, args[0]);

    if (!qstrcmp("message", *ev)) {
        JSTrigger t(isolate->m_isolate, args.This());
        std::vector<v8::Local<v8::Function>> a;

        t.listeners(fibjs::NewString(isolate->m_isolate, "message"), a);
        if (a.empty()) {
            if (!isolate->m_channel)
                isolate->m_ipc_mode = 0;
            else {
                if (isolate->m_processIpcHolder) {
                    isolate->m_processIpcHolder->isolate_unref();
                    isolate->m_processIpcHolder.Release();
                }
                isolate->m_ipc_mode = 1;
            }
        }
    }
}

void init_process_ipc(Isolate* isolate)
{
    char buffer[16];
    size_t sz = sizeof(buffer);

    if (isolate->m_id == 1 && !uv_os_getenv("NODE_CHANNEL_FD", buffer, &sz)) {
        JSTrigger t(isolate->m_isolate, process_base::class_info().getModule(isolate));
        v8::Local<v8::Object> r;

        int fd = atoi(buffer);
        if (fd >= 0) {
            isolate->m_channel = new UVStream(fd, 1);
            if (fd < 3)
                isolate->set_stdio(fd, isolate->m_channel);
        }

        char ser[32];
        size_t ser_sz = sizeof(ser);
        if (!uv_os_getenv("FIBJS_IPC_SERIALIZATION", ser, &ser_sz)) {
            if (!qstrcmp(ser, "advanced"))
                isolate->m_ipc_serialization = 1;
        }

        t.on("removeListener", isolate->NewFunction("on_removeListener", on_removeListener), r);
        t.on("newListener", isolate->NewFunction("on_newListener", on_newListener), r);
    }
}

}
