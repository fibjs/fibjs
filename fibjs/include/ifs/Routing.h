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
#include "Routing.inl.h"
