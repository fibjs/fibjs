/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "CryptoKey.h"


namespace fibjs {
inline ClassInfo& CryptoKey_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "type", s_get_type, block_set, false },
        { "algorithm", s_get_algorithm, block_set, false },
        { "extractable", s_get_extractable, block_set, false },
        { "usages", s_get_usages, block_set, false }
    };

    static ClassData s_cd = {
        "CryptoKey", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void CryptoKey_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(CryptoKey_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void CryptoKey_base::s_get_algorithm(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<AlgorithmType> vr;

    METHOD_INSTANCE(CryptoKey_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_algorithm(vr);

    METHOD_RETURN();
}

inline void CryptoKey_base::s_get_extractable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(CryptoKey_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_extractable(vr);

    METHOD_RETURN();
}

inline void CryptoKey_base::s_get_usages(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(CryptoKey_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_usages(vr);

    METHOD_RETURN();
}

}
