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

namespace fibjs {

class AsymmetricKeyDetails;
class Buffer_base;
class KeyEncodingOptions;

class KeyObject_base : public object_base {
    DECLARE_CLASS(KeyObject_base);

public:
    using Union_export_ret = std::variant<obj_ptr<Buffer_base>, exlib::string, StringMap>;

public:
    // KeyObject_base
    virtual result_t get_asymmetricKeyDetails(obj_ptr<AsymmetricKeyDetails>& retVal) = 0;
    virtual result_t get_asymmetricKeyType(exlib::string& retVal) = 0;
    virtual result_t get_symmetricKeySize(int32_t& retVal) = 0;
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t _export(KeyEncodingOptions* options, Union_export_ret& retVal) = 0;
    virtual result_t equals(KeyObject_base* otherKey, bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<KeyObject_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_asymmetricKeyDetails(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_asymmetricKeyType(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_symmetricKeySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__export(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_equals(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/AsymmetricKeyDetails.h"
#include "ifs/Buffer.h"
#include "ifs/KeyEncodingOptions.h"
#include "KeyObject.inl.h"
