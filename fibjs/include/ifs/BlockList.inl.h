/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "BlockList.h"


namespace fibjs {
inline ClassInfo& BlockList_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "addAddress", s_addAddress, false, ClassData::ASYNC_SYNC },
        { "addRange", s_addRange, false, ClassData::ASYNC_SYNC },
        { "addSubnet", s_addSubnet, false, ClassData::ASYNC_SYNC },
        { "check", s_check, false, ClassData::ASYNC_SYNC },
        { "isBlockList", s_static_isBlockList, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "rules", s_get_rules, block_set, false }
    };

    static ClassData s_cd = {
        "BlockList", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void BlockList_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void BlockList_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<BlockList_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t BlockList_base::load(v8::Local<v8::Value> v, obj_ptr<BlockList_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void BlockList_base::s_addAddress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(BlockList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "address");

    ARG_NAMED(exlib::string, 0, "address");
    OPT_ARG_NAMED(exlib::string, 1, "ipv4", "type");

    hr = pInst->addAddress(v0, v1);

    METHOD_VOID();
}

inline void BlockList_base::s_addRange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(BlockList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "end");

    ARG_NAMED(exlib::string, 0, "start");
    ARG_NAMED(exlib::string, 1, "end");
    OPT_ARG_NAMED(exlib::string, 2, "ipv4", "type");

    hr = pInst->addRange(v0, v1, v2);

    METHOD_VOID();
}

inline void BlockList_base::s_addSubnet(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(BlockList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "prefix");

    ARG_NAMED(exlib::string, 0, "net");
    ARG_NAMED(int32_t, 1, "prefix");
    OPT_ARG_NAMED(exlib::string, 2, "ipv4", "type");

    hr = pInst->addSubnet(v0, v1, v2);

    METHOD_VOID();
}

inline void BlockList_base::s_check(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(BlockList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "address");

    ARG_NAMED(exlib::string, 0, "address");
    OPT_ARG_NAMED(exlib::string, 1, "ipv4", "type");

    hr = pInst->check(v0, v1, vr);

    METHOD_RETURN();
}

inline void BlockList_base::s_get_rules(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(BlockList_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rules(vr);

    METHOD_RETURN();
}

inline void BlockList_base::s_static_isBlockList(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "value");

    ARG_NAMED(v8::Local<v8::Value>, 0, "value");

    hr = isBlockList(v0, vr);

    METHOD_RETURN();
}

}
