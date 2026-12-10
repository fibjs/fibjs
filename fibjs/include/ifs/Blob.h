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

class BlobOptions;
class Buffer_base;

class Blob_base : public object_base {
    DECLARE_CLASS(Blob_base);

public:
    using Union_Blob_blobData = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // Blob_base
    static result_t _new(v8::Local<v8::Array> blobParts, BlobOptions* options, obj_ptr<Blob_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_Blob_blobData blobData, BlobOptions* options, obj_ptr<Blob_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t get_size(int32_t& retVal) = 0;
    virtual result_t slice(int32_t start, int32_t end, exlib::string contentType, obj_ptr<Blob_base>& retVal) = 0;
    virtual result_t text(exlib::string& retVal, AsyncHandle ac) = 0;
    virtual result_t arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac) = 0;
    virtual result_t bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Blob_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_slice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_text(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_arrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_bytes(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(Blob_base, text, exlib::string);
    ASYNC_MEMBERVALUE1(Blob_base, arrayBuffer, std::shared_ptr<v8::BackingStore>);
    ASYNC_MEMBERVALUE1(Blob_base, bytes, obj_ptr<Buffer_base>);
};
}

#include "ifs/BlobOptions.h"
#include "ifs/Buffer.h"
#include "Blob.inl.h"
