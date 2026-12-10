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

class Buffer_base;

class StreamReader_base : public object_base {
    DECLARE_CLASS(StreamReader_base);

public:
    class ReadType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("done"), GetReturnValue(isolate, done)).Check();
            retVal->Set(context, isolate->NewStringLiteral("value"), GetReturnValue(isolate, value)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, done));
            args.push_back(GetReturnValue(isolate, value));
        }

    public:
        bool done;
        obj_ptr<Buffer_base> value;
    };

public:
    // StreamReader_base
    virtual result_t read(obj_ptr<ReadType>& retVal, AsyncHandle ac) = 0;
    virtual result_t releaseLock() = 0;
    virtual result_t cancel(exlib::string reason, AsyncHandle ac) = 0;
    virtual result_t get_closed(v8::Local<v8::Promise>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<StreamReader_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_releaseLock(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_cancel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_closed(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(StreamReader_base, read, obj_ptr<ReadType>);
    ASYNC_MEMBER1(StreamReader_base, cancel, exlib::string);
};
}

#include "ifs/Buffer.h"
#include "StreamReader.inl.h"
