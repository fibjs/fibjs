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

class Routing_base : public Handler_base {
    DECLARE_CLASS(Routing_base);

public:
    using Union_append_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_host_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_all_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_get_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_post_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_del_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_put_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_patch_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_find_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // Routing_base
    static result_t _new(HandlerMap& map, obj_ptr<Routing_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string method, HandlerMap& map, obj_ptr<Routing_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t append(Routing_base* route, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t append(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t append(exlib::string pattern, Union_append_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t append(exlib::string method, exlib::string pattern, Union_append_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t _host(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t _host(exlib::string pattern, Union_host_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t all(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t all(exlib::string pattern, Union_all_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t get(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t get(exlib::string pattern, Union_get_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t post(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t post(exlib::string pattern, Union_post_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t del(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t del(exlib::string pattern, Union_del_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t put(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t put(exlib::string pattern, Union_put_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t patch(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t patch(exlib::string pattern, Union_patch_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t find(HandlerMap& map, obj_ptr<Routing_base>& retVal) = 0;
    virtual result_t find(exlib::string pattern, Union_find_hdlr hdlr, obj_ptr<Routing_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Routing_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__host(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_all(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_post(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_del(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_put(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_patch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_find(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

namespace fibjs {
inline ClassInfo& Routing_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "append", s_append, false, ClassData::ASYNC_SYNC },
        { "host", s__host, false, ClassData::ASYNC_SYNC },
        { "all", s_all, false, ClassData::ASYNC_SYNC },
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "post", s_post, false, ClassData::ASYNC_SYNC },
        { "del", s_del, false, ClassData::ASYNC_SYNC },
        { "put", s_put, false, ClassData::ASYNC_SYNC },
        { "patch", s_patch, false, ClassData::ASYNC_SYNC },
        { "find", s_find, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Routing", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &Handler_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Routing_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Routing_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(HandlerMap, 0, HandlerMap(), "map");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "map");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(HandlerMap, 1, "map");

    hr = _new(v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Routing_base::load(v8::Local<v8::Value> v, obj_ptr<Routing_base>& retVal)
{
    obj_ptr<Routing_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(HandlerMap, 0, HandlerMap(), "map");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void Routing_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "route");

    ARG_NAMED(obj_ptr<Routing_base>, 0, "route");

    hr = pInst->append(v0.get(), vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->append(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_append_hdlr, 1);

    hr = pInst->append(v0, v1, vr);

    METHOD_OVER_NAMED(3, 3, "hdlr");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "pattern");
    ARG(Union_append_hdlr, 2);

    hr = pInst->append(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Routing_base::s__host(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->_host(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_host_hdlr, 1);

    hr = pInst->_host(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_all(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->all(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_all_hdlr, 1);

    hr = pInst->all(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->get(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_get_hdlr, 1);

    hr = pInst->get(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_post(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->post(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_post_hdlr, 1);

    hr = pInst->post(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_del(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->del(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_del_hdlr, 1);

    hr = pInst->del(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_put(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->put(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_put_hdlr, 1);

    hr = pInst->put(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_patch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->patch(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_patch_hdlr, 1);

    hr = pInst->patch(v0, v1, vr);

    METHOD_RETURN();
}

inline void Routing_base::s_find(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Routing_base> vr;

    METHOD_INSTANCE(Routing_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HandlerMap, 0, "map");

    hr = pInst->find(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG(Union_find_hdlr, 1);

    hr = pInst->find(v0, v1, vr);

    METHOD_RETURN();
}
}
