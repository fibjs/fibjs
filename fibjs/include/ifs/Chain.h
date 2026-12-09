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
#include "ifs/Handler.h"

namespace fibjs {

class Handler_base;

class Chain_base : public Handler_base {
    DECLARE_CLASS(Chain_base);

public:
    using Union_Chain_hdlrs = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>;
    using Union_append_hdlrs = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>;
    using Union_append_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // Chain_base
    static result_t _new(std::vector<Union_Chain_hdlrs> hdlrs, obj_ptr<Chain_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t append(std::vector<Union_append_hdlrs> hdlrs) = 0;
    virtual result_t append(Union_append_hdlr hdlr) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Chain_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

namespace fibjs {
inline ClassInfo& Chain_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "append", s_append, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Chain", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &Handler_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Chain_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Chain_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Chain_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlrs");

    ARG_NAMED(std::vector<Union_Chain_hdlrs>, 0, "hdlrs");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Chain_base::load(v8::Local<v8::Value> v, obj_ptr<Chain_base>& retVal)
{
    obj_ptr<Chain_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlrs");

    ARG_NAMED(std::vector<Union_Chain_hdlrs>, 0, "hdlrs");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void Chain_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Chain_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlrs");

    ARG_NAMED(std::vector<Union_append_hdlrs>, 0, "hdlrs");

    hr = pInst->append(v0);

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG(Union_append_hdlr, 0);

    hr = pInst->append(v0);

    METHOD_VOID();
}
}
