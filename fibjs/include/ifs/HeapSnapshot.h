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

class HeapGraphNode_base;

class HeapSnapshot_base : public object_base {
    DECLARE_CLASS(HeapSnapshot_base);

public:
    class DiffType_before : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("nodes"), GetReturnValue(isolate, nodes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("time"), GetReturnValue(isolate, time)).Check();
            retVal->Set(context, isolate->NewStringLiteral("size_bytes"), GetReturnValue(isolate, size_bytes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("size"), GetReturnValue(isolate, size)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, nodes));
            args.push_back(GetReturnValue(isolate, time));
            args.push_back(GetReturnValue(isolate, size_bytes));
            args.push_back(GetReturnValue(isolate, size));
        }

    public:
        int32_t nodes;
        date_t time;
        int32_t size_bytes;
        exlib::string size;
    };
    class DiffType_after : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("nodes"), GetReturnValue(isolate, nodes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("time"), GetReturnValue(isolate, time)).Check();
            retVal->Set(context, isolate->NewStringLiteral("size_bytes"), GetReturnValue(isolate, size_bytes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("size"), GetReturnValue(isolate, size)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, nodes));
            args.push_back(GetReturnValue(isolate, time));
            args.push_back(GetReturnValue(isolate, size_bytes));
            args.push_back(GetReturnValue(isolate, size));
        }

    public:
        int32_t nodes;
        date_t time;
        int32_t size_bytes;
        exlib::string size;
    };
    class DiffType_change : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("size_bytes"), GetReturnValue(isolate, size_bytes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("size"), GetReturnValue(isolate, size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("freed_nodes"), GetReturnValue(isolate, freed_nodes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("allocated_nodes"), GetReturnValue(isolate, allocated_nodes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("details"), GetReturnValue(isolate, details)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, size_bytes));
            args.push_back(GetReturnValue(isolate, size));
            args.push_back(GetReturnValue(isolate, freed_nodes));
            args.push_back(GetReturnValue(isolate, allocated_nodes));
            args.push_back(GetReturnValue(isolate, details));
        }

    public:
        int32_t size_bytes;
        exlib::string size;
        int32_t freed_nodes;
        int32_t allocated_nodes;
        Variant details;
    };
    class DiffType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("before"), GetReturnValue(isolate, before)).Check();
            retVal->Set(context, isolate->NewStringLiteral("after"), GetReturnValue(isolate, after)).Check();
            retVal->Set(context, isolate->NewStringLiteral("change"), GetReturnValue(isolate, change)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, before));
            args.push_back(GetReturnValue(isolate, after));
            args.push_back(GetReturnValue(isolate, change));
        }

    public:
        obj_ptr<DiffType_before> before;
        obj_ptr<DiffType_after> after;
        obj_ptr<DiffType_change> change;
    };

public:
    // HeapSnapshot_base
    virtual result_t diff(HeapSnapshot_base* before, obj_ptr<DiffType>& retVal) = 0;
    virtual result_t getNodeById(int32_t id, obj_ptr<HeapGraphNode_base>& retVal) = 0;
    virtual result_t save(exlib::string fname, AsyncHandle ac) = 0;
    virtual result_t get_time(date_t& retVal) = 0;
    virtual result_t get_root(obj_ptr<HeapGraphNode_base>& retVal) = 0;
    virtual result_t get_nodes(std::vector<obj_ptr<HeapGraphNode_base>>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<HeapSnapshot_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_diff(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getNodeById(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_save(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_time(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_root(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nodes(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER1(HeapSnapshot_base, save, exlib::string);
};
}

#include "ifs/HeapGraphNode.h"
#include "HeapSnapshot.inl.h"
