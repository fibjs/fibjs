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
    virtual result_t addEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, EventListenerOptions* options, v8::Local<v8::Object>& retVal) = 0;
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
    virtual result_t removeEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, EventListenerOptions* options, v8::Local<v8::Object>& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& EventEmitter_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "on", s_on, false, ClassData::ASYNC_SYNC },
        { "addListener", s_addListener, false, ClassData::ASYNC_SYNC },
        { "addEventListener", s_addEventListener, false, ClassData::ASYNC_SYNC },
        { "prependListener", s_prependListener, false, ClassData::ASYNC_SYNC },
        { "once", s_once, false, ClassData::ASYNC_SYNC },
        { "prependOnceListener", s_prependOnceListener, false, ClassData::ASYNC_SYNC },
        { "off", s_off, false, ClassData::ASYNC_SYNC },
        { "removeListener", s_removeListener, false, ClassData::ASYNC_SYNC },
        { "removeEventListener", s_removeEventListener, false, ClassData::ASYNC_SYNC },
        { "removeAllListeners", s_removeAllListeners, false, ClassData::ASYNC_SYNC },
        { "setMaxListeners", s_setMaxListeners, false, ClassData::ASYNC_SYNC },
        { "getMaxListeners", s_getMaxListeners, false, ClassData::ASYNC_SYNC },
        { "listeners", s_listeners, false, ClassData::ASYNC_SYNC },
        { "rawListeners", s_rawListeners, false, ClassData::ASYNC_SYNC },
        { "listenerCount", s_listenerCount, false, ClassData::ASYNC_SYNC },
        { "eventNames", s_eventNames, false, ClassData::ASYNC_SYNC },
        { "emit", s_emit, false, ClassData::ASYNC_SYNC },
        { "addAbortListener", s_static_addAbortListener, true, ClassData::ASYNC_SYNC },
        { "once", s_static_once, true, ClassData::ASYNC_SYNC },
        { "on", s_static_on, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "EventEmitter", EventEmitter_base::class_info }
    };

    static ClassData::ClassProperty s_property[] = {
        { "defaultMaxListeners", s_static_get_defaultMaxListeners, s_static_set_defaultMaxListeners, true }
    };

    static ClassData s_cd = {
        "EventEmitter", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void EventEmitter_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void EventEmitter_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<EventEmitter_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<EventEmitterOptions>, 0, new EventEmitterOptions(), "options");

    hr = _new((EventEmitterOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t EventEmitter_base::load(v8::Local<v8::Value> v, obj_ptr<EventEmitter_base>& retVal)
{
    obj_ptr<EventEmitter_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<EventEmitterOptions>, 0, new EventEmitterOptions(), "options");

    hr = _new((EventEmitterOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

inline void EventEmitter_base::s_static_get_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_defaultMaxListeners(vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_static_set_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "defaultMaxListeners");

    hr = set_defaultMaxListeners(v0);

    METHOD_VOID();
}

inline void EventEmitter_base::s_on(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->on(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->on(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_addListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->addListener(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->addListener(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_addEventListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");
    OPT_ARG_NAMED(obj_ptr<EventListenerOptions>, 2, new EventListenerOptions(), "options");

    hr = pInst->addEventListener(v0, v1, (EventListenerOptions*)v2, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_prependListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->prependListener(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->prependListener(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_once(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->once(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->once(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_prependOnceListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->prependOnceListener(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->prependOnceListener(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_off(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->off(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");

    hr = pInst->off(v0, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->off(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_removeListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->removeListener(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");

    hr = pInst->removeListener(v0, vr);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->removeListener(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_removeEventListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "func");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");
    OPT_ARG_NAMED(obj_ptr<EventListenerOptions>, 2, new EventListenerOptions(), "options");

    hr = pInst->removeEventListener(v0, v1, (EventListenerOptions*)v2, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_removeAllListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");

    hr = pInst->removeAllListeners(v0, vr);

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Array>, 0, v8::Array::New(isolate->m_isolate), "evs");

    hr = pInst->removeAllListeners(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_setMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<EventEmitter_base> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "n");

    ARG_NAMED(int32_t, 0, "n");
    OPT_ARG_NAMED(v8::Local<v8::Value>, 1, v8::Undefined(isolate->m_isolate), "event");

    hr = pInst->setMaxListeners(v0, v1, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_getMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "event");

    hr = pInst->getMaxListeners(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_listeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<v8::Local<v8::Function>> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");

    hr = pInst->listeners(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_rawListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<v8::Local<v8::Function>> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");

    hr = pInst->rawListeners(v0, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_listenerCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");

    hr = pInst->listenerCount(v0, vr);

    METHOD_OVER_NAMED(2, 2, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "o");
    ARG_NAMED(v8::Local<v8::Value>, 1, "ev");

    hr = pInst->listenerCount(v0, v1, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_eventNames(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<Union_eventNames_ret> vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->eventNames(vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_emit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(EventEmitter_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 1, "ev");

    ARG_NAMED(v8::Local<v8::Value>, 0, "ev");
    ARG_LIST(1);

    hr = pInst->emit(v0, v1, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_static_addAbortListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(obj_ptr<EventEmitter_base>, 0, "signal");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = addAbortListener(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_static_once(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Promise> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "ev");

    ARG_NAMED(obj_ptr<EventEmitter_base>, 0, "emitter");
    ARG_NAMED(v8::Local<v8::Value>, 1, "ev");
    OPT_ARG_NAMED(obj_ptr<EventIteratorOptions>, 2, new EventIteratorOptions(), "options");

    hr = once(v0.get(), v1, (EventIteratorOptions*)v2, vr);

    METHOD_RETURN();
}

inline void EventEmitter_base::s_static_on(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "ev");

    ARG_NAMED(obj_ptr<EventEmitter_base>, 0, "emitter");
    ARG_NAMED(v8::Local<v8::Value>, 1, "ev");
    OPT_ARG_NAMED(obj_ptr<EventIteratorOptions>, 2, new EventIteratorOptions(), "options");

    hr = on(v0.get(), v1, (EventIteratorOptions*)v2, vr);

    METHOD_RETURN();
}
}
