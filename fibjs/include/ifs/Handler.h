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

class Handler_base : public object_base {
    DECLARE_CLASS(Handler_base);

public:
    using Union_Handler_hdlrs = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>;
    using Union_invoke_ret = std::variant<obj_ptr<Handler_base>, std::nullptr_t>;

public:
    // Handler_base
    static result_t _new(std::vector<Union_Handler_hdlrs> hdlrs, obj_ptr<Handler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(HandlerMap& map, obj_ptr<Handler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(v8::Local<v8::Function> hdlr, obj_ptr<Handler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string hdlr, obj_ptr<Handler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t isRouting(bool& retVal) = 0;
    virtual result_t invoke(object_base* v, Union_invoke_ret& retVal, AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Handler_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isRouting(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_invoke(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Handler_base, invoke, object_base*, Union_invoke_ret);
};
}

namespace fibjs {
inline ClassInfo& Handler_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "isRouting", s_isRouting, false, ClassData::ASYNC_SYNC },
        { "invoke", s_invoke, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData s_cd = {
        "Handler", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Handler_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Handler_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Handler_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlrs");

    ARG_NAMED(std::vector<Union_Handler_hdlrs>, 0, "hdlrs");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG_NAMED(v8::Local<v8::Function>, 0, "hdlr");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG_NAMED(exlib::string, 0, "hdlr");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Handler_base::load(v8::Local<v8::Value> v, obj_ptr<Handler_base>& retVal)
{
    obj_ptr<Handler_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlrs");

    ARG_NAMED(std::vector<Union_Handler_hdlrs>, 0, "hdlrs");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG_NAMED(v8::Local<v8::Function>, 0, "hdlr");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG_NAMED(exlib::string, 0, "hdlr");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void Handler_base::s_isRouting(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Handler_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->isRouting(vr);

    METHOD_RETURN();
}

inline void Handler_base::s_invoke(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_invoke_ret vr;

    ASYNC_METHOD_INSTANCE(Handler_base);
    ASYNC_METHOD_ENTER("Handler.invoke");

    METHOD_OVER_NAMED(1, 1, "v");

    ARG_NAMED(obj_ptr<object_base>, 0, "v");

    if (!cb.IsEmpty())
        hr = pInst->acb_invoke(v0.get(), cb, args);
    else
        hr = pInst->ac_invoke(v0.get(), vr);

    ASYNC_METHOD_RETURN();
}
}
