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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include "ifs/Message.h"

namespace fibjs {

class Message_base;
class Headers_base;
class Stream_base;
class FormData_base;

class HttpMessage_base : public Message_base {
    DECLARE_CLASS(HttpMessage_base);

public:
    using Union_allHeader_ret = std::variant<std::vector<exlib::string>, HeaderMap>;
    using Union_appendHeader_values = std::variant<exlib::string, double, date_t>;
    using Union_appendHeader_value = std::variant<exlib::string, double, date_t>;
    using Union_setHeader_values = std::variant<exlib::string, double, date_t>;
    using Union_setHeader_value = std::variant<exlib::string, double, date_t>;

public:
    // HttpMessage_base
    static result_t _new(obj_ptr<HttpMessage_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_protocol(exlib::string& retVal) = 0;
    virtual result_t set_protocol(exlib::string newVal) = 0;
    virtual result_t get_headers(obj_ptr<Headers_base>& retVal) = 0;
    virtual result_t get_keepAlive(bool& retVal) = 0;
    virtual result_t set_keepAlive(bool newVal) = 0;
    virtual result_t get_upgrade(bool& retVal) = 0;
    virtual result_t set_upgrade(bool newVal) = 0;
    virtual result_t get_maxHeadersCount(int32_t& retVal) = 0;
    virtual result_t set_maxHeadersCount(int32_t newVal) = 0;
    virtual result_t get_maxHeaderSize(int32_t& retVal) = 0;
    virtual result_t set_maxHeaderSize(int32_t newVal) = 0;
    virtual result_t get_maxChunkSize(int32_t& retVal) = 0;
    virtual result_t set_maxChunkSize(int32_t newVal) = 0;
    virtual result_t get_maxBodySize(int32_t& retVal) = 0;
    virtual result_t set_maxBodySize(int32_t newVal) = 0;
    virtual result_t get_socket(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t hasHeader(exlib::string name, bool& retVal) = 0;
    virtual result_t firstHeader(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t allHeader(exlib::string name, Union_allHeader_ret& retVal) = 0;
    virtual result_t appendHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t appendHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t appendHeader(exlib::string name, std::vector<Union_appendHeader_values>& values, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t appendHeader(exlib::string name, Union_appendHeader_value value, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t setHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t setHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t setHeader(exlib::string name, std::vector<Union_setHeader_values>& values, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t setHeader(exlib::string name, Union_setHeader_value value, obj_ptr<HttpMessage_base>& retVal) = 0;
    virtual result_t removeHeader(exlib::string name) = 0;
    virtual result_t getHeader(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t getHeaders(HeaderMap& retVal) = 0;
    virtual result_t get_headersSent(bool& retVal) = 0;
    virtual result_t get_trailers(obj_ptr<Headers_base>& retVal) = 0;
    virtual result_t addTrailers(HeaderMap& headers) = 0;
    virtual result_t formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpMessage_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_headers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_upgrade(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_upgrade(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hasHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_firstHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_allHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_appendHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getHeader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getHeaders(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_headersSent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_trailers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addTrailers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_formData(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(HttpMessage_base, formData, obj_ptr<FormData_base>);
};
}

#include "ifs/Headers.h"
#include "ifs/Stream.h"
#include "ifs/FormData.h"
#include "HttpMessage.inl.h"
