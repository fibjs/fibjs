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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;

class FSWatcher_base : public EventEmitter_base {
    DECLARE_CLASS(FSWatcher_base);
    EVENT_SUPPORT();

public:
    // FSWatcher_base
    virtual result_t close() = 0;
    virtual result_t ref(obj_ptr<FSWatcher_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<FSWatcher_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<FSWatcher_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_onchange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onchange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onchangeonly(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onchangeonly(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onrenameonly(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onrenameonly(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "FSWatcher.inl.h"
