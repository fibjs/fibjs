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

class base32_base;
class base64_base;
class base58_base;
class hex_base;
class multibase_base;
class Buffer_base;
class json_base;
class msgpack_base;

class encoding_base : public object_base {
    DECLARE_CLASS(encoding_base);

public:
    using Union_encode_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // encoding_base
    static result_t isEncoding(exlib::string codec, bool& retVal);
    static result_t encode(Union_encode_data data, exlib::string codec, exlib::string& retVal);
    static result_t decode(exlib::string str, exlib::string codec, obj_ptr<Buffer_base>& retVal);
    static result_t jsstr(exlib::string str, bool json, exlib::string& retVal);
    static result_t encodeURI(exlib::string url, exlib::string& retVal);
    static result_t encodeURIComponent(exlib::string url, bool formEncoded, exlib::string& retVal);
    static result_t decodeURI(exlib::string url, exlib::string& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<encoding_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_isEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_jsstr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encodeURI(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encodeURIComponent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decodeURI(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/base32.h"
#include "ifs/base64.h"
#include "ifs/base58.h"
#include "ifs/hex.h"
#include "ifs/multibase.h"
#include "ifs/Buffer.h"
#include "ifs/json.h"
#include "ifs/msgpack.h"
#include "encoding.inl.h"
