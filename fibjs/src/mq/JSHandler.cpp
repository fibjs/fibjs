/*
 * JSHandler.cpp
 *
 *  Created on: Aug 25, 2012
 *      Author: lion
 */

#include "object.h"
#include "JSHandler.h"
#include "ifs/Message.h"
#include "Message.h"
#include "AsyncWaitHandler.h"
#include "ifs/HttpRequest.h"
#include "HttpRequest.h"

namespace fibjs {

static void _done(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ((AsyncWaitHandler*)Handler_base::getInstance(args.Data()))->end();
    args.GetReturnValue().SetUndefined();
}

// The parameters a message carries are usually absent (a plain HTTP request has
// none) and get_params() materializes an empty NArray on every call, so the
// count decides whether the array is built at all.
static void message_params(HttpRequest_base* httpReq, Message_base* msg,
    obj_ptr<NArray>& params, int32_t& len)
{
    int32_t n = -1;

    if (httpReq != NULL)
        n = static_cast<HttpRequest*>(httpReq)->params_count();
    else if (Message* m = dynamic_cast<Message*>(msg))
        n = m->params_count();

    if (n != 0) {
        msg->get_params(params);
        len = params->length();
    }
}

JSHandler::JSHandler(v8::Local<v8::Value> proc, bool async)
    : m_async(async)
{
    // Store the function on our wrapper object under a private key that the
    // isolate interns once: the reference stays in the V8 heap (so the GC sees
    // it, unlike a C++ Global), and each invoke only performs the lookup.
    Isolate* isolate = holder();
    wrap(isolate)->SetPrivate(isolate->context(), isolate->handler_key(), proc).IsJust();
}

result_t JSHandler::isRouting(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t JSHandler::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    if (ac.isAsync())
        return result_t::noasync();

    v8::Local<v8::Object> o = v->wrap();
    Isolate* isolate = holder();
    v8::Local<v8::Value> a = o;

    // If the message is an HttpRequest, inject res = req.response as extra arg.
    // HttpRequest is a Message, so the request test also settles the Message
    // lookup: a request costs one class-info walk instead of two.
    obj_ptr<HttpRequest_base> httpReq = HttpRequest_base::getInstance(v);
    obj_ptr<Message_base> msg;
    v8::Local<v8::Value> resArg;

    if (httpReq != NULL) {
        obj_ptr<HttpResponse_base> httpResp;

        msg = httpReq;
        httpReq->get_response(httpResp);
        if (httpResp != NULL)
            resArg = httpResp->wrap();
    } else
        msg = Message_base::getInstance(v);
    bool hasRes = !resArg.IsEmpty();

    // The target function lives on our own wrapper under the isolate's
    // interned private key (see the constructor); both dispatch shapes start
    // from this lookup.
    v8::Local<v8::Value> hdlr = JSValue(wrap(isolate)->GetPrivate(isolate->context(), isolate->handler_key()));

    if (m_async) {
        if (IsEmpty(hdlr))
            return result_t::return_null();

        obj_ptr<Handler_base> wait = new AsyncWaitHandler();
        retVal = wait;
        JSFunction proc = hdlr.As<v8::Function>();

        obj_ptr<NArray> params;
        std::vector<v8::Local<v8::Value>> heap_argv;
        int32_t len = 0, i;

        if (msg != NULL)
            message_params(httpReq, msg.get(), params, len);

        // argv layout: [req, ...params, res(if HttpRequest), done]
        int32_t extra = hasRes ? 1 : 0;
        int32_t argc = len + 2 + extra;
        v8::Local<v8::Value> stack_argv[8];
        v8::Local<v8::Value>* argv = stack_argv;

        if (argc > (int32_t)(sizeof(stack_argv) / sizeof(stack_argv[0]))) {
            heap_argv.resize(argc);
            argv = heap_argv.data();
        }
        argv[0] = a;
        for (i = 0; i < len; i++) {
            Variant v;
            params->_indexed_getter(i, v);
            argv[i + 1] = v;
        }
        if (hasRes)
            argv[len + 1] = resArg;
        argv[len + 1 + extra] = isolate->NewFunction("done", _done, wait->wrap());
        if (argv[len + 1 + extra].IsEmpty())
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_message("function alloc error.");

        proc.Call(v8::Undefined(isolate->m_isolate), argc, argv);
        return result_t();
    }

    if (IsEmpty(hdlr) || !hdlr->IsFunction()) {
        retVal = nullptr;
        return result_t::return_null();
    }

    JSFunction func = hdlr.As<v8::Function>();
    obj_ptr<NArray> params;
    std::vector<v8::Local<v8::Value>> heap_argv;
    int32_t len = 0, i;

    if (msg != NULL)
        message_params(httpReq, msg.get(), params, len);

    // argv layout: [req, ...params, res(if HttpRequest)]
    int32_t extra = hasRes ? 1 : 0;
    int32_t argc = len + 1 + extra;
    v8::Local<v8::Value> stack_argv[8];
    v8::Local<v8::Value>* pargv = stack_argv;

    if (argc > (int32_t)(sizeof(stack_argv) / sizeof(stack_argv[0]))) {
        heap_argv.resize(argc);
        pargv = heap_argv.data();
    }

    pargv[0] = a;

    for (i = 0; i < len; i++) {
        Variant v;
        params->_indexed_getter(i, v);
        pargv[i + 1] = v;
    }
    if (hasRes)
        pargv[len + 1] = resArg;

    {
        TryCatch try_catch;
        func.Call(v8::Undefined(isolate->m_isolate), argc, pargv);
        if (try_catch.HasCaught()) {
            v8::Local<v8::StackTrace> stackTrace = v8::StackTrace::CurrentStackTrace(
                isolate->m_isolate, 1, v8::StackTrace::kScriptId);
            if (stackTrace->GetFrameCount() > 0) {
                try_catch.ReThrow();
                return result_t(CALL_E_JAVASCRIPT);
            } else
                return result_t::make(CALL_E_INVALID_DATA).with_message(GetException(try_catch, result_t(), false, true)).with_func(__func__);
        }
    }

    // A JavaScript handler consumes the message; its return value is ignored.
    // Clear the output slot in case the caller reuses it.
    retVal = nullptr;
    return result_t::return_null();
}

} /* namespace fibjs */
