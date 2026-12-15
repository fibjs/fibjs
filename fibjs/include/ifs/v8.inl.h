/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "v8.h"


namespace fibjs {
inline ClassInfo& v8_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "getHeapCodeStatistics", s_static_getHeapCodeStatistics, true, ClassData::ASYNC_SYNC },
        { "getHeapSpaceStatistics", s_static_getHeapSpaceStatistics, true, ClassData::ASYNC_SYNC },
        { "getHeapStatistics", s_static_getHeapStatistics, true, ClassData::ASYNC_SYNC },
        { "saveSnapshot", s_static_saveSnapshot, true, ClassData::ASYNC_SYNC },
        { "loadSnapshot", s_static_loadSnapshot, true, ClassData::ASYNC_SYNC },
        { "takeSnapshot", s_static_takeSnapshot, true, ClassData::ASYNC_SYNC },
        { "diff", s_static_diff, true, ClassData::ASYNC_SYNC },
        { "start", s_static_start, true, ClassData::ASYNC_SYNC },
        { "serialize", s_static_serialize, true, ClassData::ASYNC_SYNC },
        { "deserialize", s_static_deserialize, true, ClassData::ASYNC_SYNC },
        { "setFlagsFromString", s_static_setFlagsFromString, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassConst s_const[] = {
        { "Node_Hidden", ClassData::CONST_Integer, { .intValue = C_Node_Hidden } },
        { "Node_Array", ClassData::CONST_Integer, { .intValue = C_Node_Array } },
        { "Node_String", ClassData::CONST_Integer, { .intValue = C_Node_String } },
        { "Node_Object", ClassData::CONST_Integer, { .intValue = C_Node_Object } },
        { "Node_Code", ClassData::CONST_Integer, { .intValue = C_Node_Code } },
        { "Node_Closure", ClassData::CONST_Integer, { .intValue = C_Node_Closure } },
        { "Node_RegExp", ClassData::CONST_Integer, { .intValue = C_Node_RegExp } },
        { "Node_HeapNumber", ClassData::CONST_Integer, { .intValue = C_Node_HeapNumber } },
        { "Node_Native", ClassData::CONST_Integer, { .intValue = C_Node_Native } },
        { "Node_Synthetic", ClassData::CONST_Integer, { .intValue = C_Node_Synthetic } },
        { "Node_ConsString", ClassData::CONST_Integer, { .intValue = C_Node_ConsString } },
        { "Node_SlicedString", ClassData::CONST_Integer, { .intValue = C_Node_SlicedString } },
        { "Node_Symbol", ClassData::CONST_Integer, { .intValue = C_Node_Symbol } },
        { "Node_SimdValue", ClassData::CONST_Integer, { .intValue = C_Node_SimdValue } },
        { "Edge_ContextVariable", ClassData::CONST_Integer, { .intValue = C_Edge_ContextVariable } },
        { "Edge_Element", ClassData::CONST_Integer, { .intValue = C_Edge_Element } },
        { "Edge_Property", ClassData::CONST_Integer, { .intValue = C_Edge_Property } },
        { "Edge_Internal", ClassData::CONST_Integer, { .intValue = C_Edge_Internal } },
        { "Edge_Hidden", ClassData::CONST_Integer, { .intValue = C_Edge_Hidden } },
        { "Edge_Shortcut", ClassData::CONST_Integer, { .intValue = C_Edge_Shortcut } },
        { "Edge_Weak", ClassData::CONST_Integer, { .intValue = C_Edge_Weak } }
    };

    static ClassData s_cd = {
        "v8", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void v8_base::s_static_getHeapCodeStatistics(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GetHeapCodeStatisticsType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getHeapCodeStatistics(vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_getHeapSpaceStatistics(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<GetHeapSpaceStatisticsType>> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getHeapSpaceStatistics(vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_getHeapStatistics(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GetHeapStatisticsType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getHeapStatistics(vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_saveSnapshot(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fname");

    ARG_NAMED(exlib::string, 0, "fname");

    hr = saveSnapshot(v0);

    METHOD_VOID();
}

inline void v8_base::s_static_loadSnapshot(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HeapSnapshot_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fname");

    ARG_NAMED(exlib::string, 0, "fname");

    hr = loadSnapshot(v0, vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_takeSnapshot(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HeapSnapshot_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = takeSnapshot(vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_diff(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DiffType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "test");

    ARG_NAMED(v8::Local<v8::Function>, 0, "test");

    hr = diff(v0, vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_start(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Timer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "fname");

    ARG_NAMED(exlib::string, 0, "fname");
    OPT_ARG_NAMED(int32_t, 1, 60000, "time");
    OPT_ARG_NAMED(int32_t, 2, 100, "interval");

    hr = start(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_serialize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "value");

    ARG_NAMED(v8::Local<v8::Value>, 0, "value");

    hr = serialize(v0, vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_deserialize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_deserialize_data, 0);

    hr = deserialize(v0, vr);

    METHOD_RETURN();
}

inline void v8_base::s_static_setFlagsFromString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "flags");

    ARG_NAMED(exlib::string, 0, "flags");

    hr = setFlagsFromString(v0);

    METHOD_VOID();
}

}
