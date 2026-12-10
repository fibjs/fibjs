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
#include "ifs/HttpCollection.h"

namespace fibjs {

class HttpCollection_base;
class Buffer_base;
class Blob_base;

class FormData_base : public HttpCollection_base {
    DECLARE_CLASS(FormData_base);

public:
    using Union_FormData_init = std::variant<ValueMap, obj_ptr<FormData_base>, exlib::string>;
    using Union_FormData_init_load = std::variant<ValueMap, exlib::string>;
    static result_t _new(Union_FormData_init_load init, obj_ptr<FormData_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>())
    {
        return std::visit([&](auto&& v) -> result_t { return _new(Union_FormData_init(v), retVal, This); }, init);
    }

public:
    using HttpCollection_base::append;
    using HttpCollection_base::set;

public:
    // FormData_base
    static result_t _new(obj_ptr<FormData_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Buffer_base* init, exlib::string boundary, obj_ptr<FormData_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Blob_base* init, exlib::string boundary, obj_ptr<FormData_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_FormData_init init, obj_ptr<FormData_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t append(exlib::string name, Blob_base* value) = 0;
    virtual result_t append(exlib::string name, Variant value, exlib::string filename) = 0;
    virtual result_t set(exlib::string name, Blob_base* value) = 0;
    virtual result_t set(exlib::string name, Variant value, exlib::string filename) = 0;
    virtual result_t encode(exlib::string type, obj_ptr<Blob_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<FormData_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_encode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/Blob.h"
#include "FormData.inl.h"
