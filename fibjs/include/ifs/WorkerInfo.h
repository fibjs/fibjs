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
#include <boost/preprocessor.hpp>

namespace fibjs {

class WorkerInfo : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("threadId"), GetReturnValue(isolate, threadId)).Check();
        retVal->Set(context, isolate->NewStringLiteral("parentThreadId"), GetReturnValue(isolate, parentThreadId)).Check();
        retVal->Set(context, isolate->NewStringLiteral("script"), GetReturnValue(isolate, script)).Check();
        retVal->Set(context, isolate->NewStringLiteral("age"), GetReturnValue(isolate, age)).Check();
        retVal->Set(context, isolate->NewStringLiteral("state"), GetReturnValue(isolate, state)).Check();
        retVal->Set(context, isolate->NewStringLiteral("disposeBlocked"), GetReturnValue(isolate, disposeBlocked)).Check();
        retVal->Set(context, isolate->NewStringLiteral("activity"), GetReturnValue(isolate, activity)).Check();
        retVal->Set(context, isolate->NewStringLiteral("resources"), GetReturnValue(isolate, resources)).Check();
        retVal->Set(context, isolate->NewStringLiteral("waiters"), GetReturnValue(isolate, waiters)).Check();
        retVal->Set(context, isolate->NewStringLiteral("referenced"), GetReturnValue(isolate, referenced)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, threadId));
        args.push_back(GetReturnValue(isolate, parentThreadId));
        args.push_back(GetReturnValue(isolate, script));
        args.push_back(GetReturnValue(isolate, age));
        args.push_back(GetReturnValue(isolate, state));
        args.push_back(GetReturnValue(isolate, disposeBlocked));
        args.push_back(GetReturnValue(isolate, activity));
        args.push_back(GetReturnValue(isolate, resources));
        args.push_back(GetReturnValue(isolate, waiters));
        args.push_back(GetReturnValue(isolate, referenced));
    }

public:

public:
    int32_t threadId{};
    int32_t parentThreadId{};
    exlib::string script{};
    double age{};
    exlib::string state{};
    exlib::string disposeBlocked{};
    int32_t activity{};
    int32_t resources{};
    int32_t waiters{};
    bool referenced{};
};
}
