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

class Iterator_base : public object_base {
    DECLARE_CLASS(Iterator_base);

public:
    class NextType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("value"), GetReturnValue(isolate, value)).Check();
            retVal->Set(context, isolate->NewStringLiteral("done"), GetReturnValue(isolate, done)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, value));
            args.push_back(GetReturnValue(isolate, done));
        }

    public:
        Variant value;
        bool done;
    };
    class ReturnType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("done"), GetReturnValue(isolate, done)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, done));
        }

    public:
        bool done;
    };

public:
    // Iterator_base
    virtual result_t symbol_iterator(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t symbol_asyncIterator(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t next(obj_ptr<NextType>& retVal, AsyncHandle ac) = 0;
    virtual result_t _return(v8::Local<v8::Value> value, obj_ptr<ReturnType>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Iterator_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_symbol_asyncIterator(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_next(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__return(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(Iterator_base, next, obj_ptr<NextType>);
};
}
#include "Iterator.inl.h"
