/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "MessageChannel.h"


namespace fibjs {
inline ClassInfo& MessageChannel_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "port1", s_get_port1, block_set, false },
        { "port2", s_get_port2, block_set, false }
    };

    static ClassData s_cd = {
        "MessageChannel", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void MessageChannel_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void MessageChannel_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MessageChannel_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t MessageChannel_base::load(v8::Local<v8::Value> v, obj_ptr<MessageChannel_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void MessageChannel_base::s_get_port1(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MessagePort_base> vr;

    METHOD_INSTANCE(MessageChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_port1(vr);

    METHOD_RETURN();
}

inline void MessageChannel_base::s_get_port2(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MessagePort_base> vr;

    METHOD_INSTANCE(MessageChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_port2(vr);

    METHOD_RETURN();
}

}
