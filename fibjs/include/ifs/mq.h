/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"

namespace fibjs {

class Message_base;
class HttpHandler_base;
class Handler_base;
class Chain_base;
class Routing_base;

class mq_base : public object_base {
    DECLARE_CLASS(mq_base);

public:
    using Union_invoke_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // mq_base
    static result_t nullHandler(obj_ptr<Handler_base>& retVal);
    static result_t invoke(Union_invoke_hdlr hdlr, object_base* v, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<mq_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_nullHandler(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_invoke(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATIC2(mq_base, invoke, Union_invoke_hdlr, object_base*);
};
}

#include "ifs/Message.h"
#include "ifs/HttpHandler.h"
#include "ifs/Handler.h"
#include "ifs/Chain.h"
#include "ifs/Routing.h"

namespace fibjs {
inline ClassInfo& mq_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "nullHandler", s_static_nullHandler, true, ClassData::ASYNC_SYNC },
        { "invoke", s_static_invoke, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Message", Message_base::class_info },
        { "HttpHandler", HttpHandler_base::class_info },
        { "Handler", Handler_base::class_info },
        { "Chain", Chain_base::class_info },
        { "Routing", Routing_base::class_info }
    };

    static ClassData s_cd = {
        "mq", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void mq_base::s_static_nullHandler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Handler_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = nullHandler(vr);

    METHOD_RETURN();
}

inline void mq_base::s_static_invoke(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("mq.invoke");

    METHOD_OVER_NAMED(2, 2, "v");

    ARG(Union_invoke_hdlr, 0);
    ARG_NAMED(obj_ptr<object_base>, 1, "v");

    if (!cb.IsEmpty())
        hr = acb_invoke(v0, v1.get(), cb, args);
    else
        hr = ac_invoke(v0, v1.get());

    ASYNC_METHOD_VOID();
}
}
