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

class StringDecoder_base;

class string_decoder_base : public object_base {
    DECLARE_CLASS(string_decoder_base);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<string_decoder_base>& retVal)
    { return result_t::type_mismatch(); }
};
}

#include "ifs/StringDecoder.h"
#include "string_decoder.inl.h"
