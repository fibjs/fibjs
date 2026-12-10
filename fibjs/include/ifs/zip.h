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

class ZipFile_base;
class Buffer_base;
class SeekableStream_base;

class zip_base : public object_base {
    DECLARE_CLASS(zip_base);

public:
    using Union_open_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<SeekableStream_base>, exlib::string>;

public:
    // zip_base
    static result_t isZipFile(exlib::string filename, bool& retVal, AsyncHandle ac);
    static result_t open(Union_open_data data, exlib::string mod, exlib::string codec, obj_ptr<ZipFile_base>& retVal, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<zip_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_isZipFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_open(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(zip_base, isZipFile, exlib::string, bool);
    ASYNC_STATICVALUE4(zip_base, open, Union_open_data, exlib::string, exlib::string, obj_ptr<ZipFile_base>);
};
}

#include "ifs/ZipFile.h"
#include "ifs/Buffer.h"
#include "ifs/SeekableStream.h"
#include "zip.inl.h"
