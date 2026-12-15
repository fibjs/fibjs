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

class EventEmitterOptions;
class EventListenerOptions;
class EventIteratorOptions;

class EventEmitter_base : public object_base {
    DECLARE_CLASS(EventEmitter_base);

public:
    using Union_addEventListener_options = std::variant<obj_ptr<EventListenerOptions>, bool>;
    using Union_removeEventListener_options = std::variant<obj_ptr<EventListenerOptions>, bool>;
    using Union_eventNames_ret = std::variant<exlib::string, int64_t>;

public:
    // EventEmitter_base
    static result_t _new(EventEmitterOptions* options, obj_ptr<EventEmitter_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t get_defaultMaxListeners(int32_t& retVal);
    static result_t set_defaultMaxListeners(int32_t newVal);
    virtual result_t on(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t on(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t addListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t addListener(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t addEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, Union_addEventListener_options options, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t prependListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t prependListener(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t once(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t once(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t prependOnceListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t prependOnceListener(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t off(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t off(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t off(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t removeListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t removeListener(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t removeListener(EventMap& map, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t removeEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, Union_removeEventListener_options options, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t removeAllListeners(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t removeAllListeners(v8::Local<v8::Array> evs, v8::Local<v8::Object>& retVal) = 0;
    virtual result_t setMaxListeners(int32_t n, v8::Local<v8::Value> event, obj_ptr<EventEmitter_base>& retVal) = 0;
    virtual result_t getMaxListeners(v8::Local<v8::Value> event, int32_t& retVal) = 0;
    virtual result_t listeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal) = 0;
    virtual result_t rawListeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal) = 0;
    virtual result_t listenerCount(v8::Local<v8::Value> ev, int32_t& retVal) = 0;
    virtual result_t listenerCount(v8::Local<v8::Value> o, v8::Local<v8::Value> ev, int32_t& retVal) = 0;
    virtual result_t eventNames(std::vector<Union_eventNames_ret>& retVal) = 0;
    virtual result_t emit(v8::Local<v8::Value> ev, OptArgs args, bool& retVal) = 0;
    static result_t addAbortListener(EventEmitter_base* signal, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    static result_t once(EventEmitter_base* emitter, v8::Local<v8::Value> ev, EventIteratorOptions* options, v8::Local<v8::Promise>& retVal);
    static result_t on(EventEmitter_base* emitter, v8::Local<v8::Value> ev, EventIteratorOptions* options, v8::Local<v8::Object>& retVal);

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<EventEmitter_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_on(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addEventListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_prependListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_once(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_prependOnceListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_off(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeEventListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeAllListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rawListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listenerCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_eventNames(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_emit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_addAbortListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_once(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_on(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/EventEmitterOptions.h"
#include "ifs/EventListenerOptions.h"
#include "ifs/EventIteratorOptions.h"
#include "EventEmitter.inl.h"
