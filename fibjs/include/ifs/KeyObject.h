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
    using Union_get_asymmetricKeyDetails_ret = std::variant<obj_ptr<AsymmetricKeyDetails>, std::monostate>;
    using Union_get_asymmetricKeyType_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_symmetricKeySize_ret = std::variant<int32_t, std::monostate>;
    using Union_export_ret = std::variant<obj_ptr<Buffer_base>, exlib::string, StringMap>;

public:
    // KeyObject_base
    virtual result_t get_asymmetricKeyDetails(Union_get_asymmetricKeyDetails_ret& retVal) = 0;
    virtual result_t get_asymmetricKeyType(Union_get_asymmetricKeyType_ret& retVal) = 0;
    virtual result_t get_symmetricKeySize(Union_get_symmetricKeySize_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& KeyObject_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "export", s__export, false, ClassData::ASYNC_SYNC },
        { "equals", s_equals, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "asymmetricKeyDetails", s_get_asymmetricKeyDetails, block_set, false },
        { "asymmetricKeyType", s_get_asymmetricKeyType, block_set, false },
        { "symmetricKeySize", s_get_symmetricKeySize, block_set, false },
        { "type", s_get_type, block_set, false }
    };

    static ClassData s_cd = {
        "KeyObject", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void KeyObject_base::s_get_asymmetricKeyDetails(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_asymmetricKeyDetails_ret vr;

    METHOD_INSTANCE(KeyObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_asymmetricKeyDetails(vr);

    METHOD_RETURN();
}

inline void KeyObject_base::s_get_asymmetricKeyType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_asymmetricKeyType_ret vr;

    METHOD_INSTANCE(KeyObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_asymmetricKeyType(vr);

    METHOD_RETURN();
}

inline void KeyObject_base::s_get_symmetricKeySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_symmetricKeySize_ret vr;

    METHOD_INSTANCE(KeyObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_symmetricKeySize(vr);

    METHOD_RETURN();
}

inline void KeyObject_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(KeyObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void KeyObject_base::s__export(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_export_ret vr;

    METHOD_INSTANCE(KeyObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<KeyEncodingOptions>, 0, new KeyEncodingOptions(), "options");

    hr = pInst->_export((KeyEncodingOptions*)v0, vr);

    METHOD_RETURN();
}

inline void KeyObject_base::s_equals(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(KeyObject_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "otherKey");

    ARG_NAMED(obj_ptr<KeyObject_base>, 0, "otherKey");

    hr = pInst->equals(v0.get(), vr);

    METHOD_RETURN();
}
}
