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

class SeekableStream_base;

class HttpUploadData_base : public object_base {
    DECLARE_CLASS(HttpUploadData_base);

public:
    // HttpUploadData_base
    virtual result_t get_fileName(exlib::string& retVal) = 0;
    virtual result_t get_contentType(exlib::string& retVal) = 0;
    virtual result_t get_contentTransferEncoding(exlib::string& retVal) = 0;
    virtual result_t get_body(obj_ptr<SeekableStream_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpUploadData_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_fileName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_contentType(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_contentTransferEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_body(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/SeekableStream.h"
#include "HttpUploadData.inl.h"
