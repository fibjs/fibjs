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
#include "ifs/ZlibCodec.h"

namespace fibjs {

class ZlibCodec_base;
class ZstdOptions;

class ZstdCompress_base : public ZlibCodec_base {
    DECLARE_CLASS(ZstdCompress_base);

public:
    // ZstdCompress_base
    static result_t _new(ZstdOptions* opts, obj_ptr<ZstdCompress_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ZstdCompress_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/ZstdOptions.h"
#include "ZstdCompress.inl.h"
