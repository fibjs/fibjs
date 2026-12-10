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
#include "mq.inl.h"
