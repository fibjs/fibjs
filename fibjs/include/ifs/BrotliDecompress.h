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
class BrotliOptions;

class BrotliDecompress_base : public ZlibCodec_base {
    DECLARE_CLASS(BrotliDecompress_base);

public:
    // BrotliDecompress_base
    static result_t _new(BrotliOptions* opts, obj_ptr<BrotliDecompress_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<BrotliDecompress_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/BrotliOptions.h"
#include "BrotliDecompress.inl.h"
