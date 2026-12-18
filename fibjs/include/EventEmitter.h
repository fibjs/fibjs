/*
 * EventEmitter.h
 *
 *  Created on: Apr 8, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/EventEmitter.h"
#include "Fiber.h"
#include "ifs/coroutine.h"
#include "QuickArray.h"
#include <functional>

namespace fibjs {

// Raise/report an invariant error for an async post that carries VT_JSValue.
bool validate_native_event_args(const Variant* args, int32_t argCount);

// Post an async event to a JS-only object target (no object_base wrapper);
// used for internal module objects such as process.warning.
result_t post_js_object(Isolate* isolate, v8::Local<v8::Object> target,
    exlib::string ev, Variant* args, int32_t argCount);
result_t post_js_object(Isolate* isolate, v8::Local<v8::Object> target,
    exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount);

// Synchronously dispatch an event on a JS-only object target.
result_t emit_js_object(Isolate* isolate, v8::Local<v8::Object> target,
    exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount, bool& retVal);

class JSTrigger {
public:
    JSTrigger(v8::Isolate* _iso, v8::Local<v8::Object> _o)
        : isolate(_iso)
        , o(_o)
    {
        initEv();
    }

    JSTrigger(object_base* _o)
        : isolate(_o->holder()->m_isolate)
        , o(_o->wrap())
    {
        initEv();
    }

    JSTrigger(const v8::FunctionCallbackInfo<v8::Value>& args)
        : isolate(args.GetIsolate())
        , o(args.This())
    {
        initEv();
    }

private:
    v8::Local<v8::String> NewString(exlib::string str)
    {
        return fibjs::NewString(isolate, str);
    }

    void initEv();

public:
    v8::Local<v8::Value> GetPrivate(exlib::string key)
    {
        return JSValue(events->Get(context, NewString(key)));
    }

    // Symbol-aware overload: pass the key directly (string or Symbol)
    v8::Local<v8::Value> GetPrivate(v8::Local<v8::Value> key)
    {
        return JSValue(events->Get(context, key));
    }

    void SetPrivate(exlib::string key, v8::Local<v8::Value> value)
    {
        events->Set(context, NewString(key), value).IsJust();
    }

    // Symbol-aware overload
    void SetPrivate(v8::Local<v8::Value> key, v8::Local<v8::Value> value)
    {
        events->Set(context, key, value).IsJust();
    }

    void DeletePrivate(exlib::string key)
    {
        events->Delete(context, NewString(key)).IsJust();
    }

    // Symbol-aware overload
    void DeletePrivate(v8::Local<v8::Value> key)
    {
        events->Delete(context, key).IsJust();
    }

    v8::Local<v8::Array> GetHiddenList(v8::Local<v8::Value> k, bool create = false);

    // Convenience overload for internal C++ callers using string literals
    v8::Local<v8::Array> GetHiddenList(exlib::string k, bool create = false)
    {
        return GetHiddenList(static_cast<v8::Local<v8::Value>>(NewString(k)), create);
    }

    result_t onEventChange(exlib::string type, v8::Local<v8::Value> ev, v8::Local<v8::Function> func);
    result_t putFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, v8::Local<v8::Value> ev);

    // String overload for internal C++ callers
    result_t putFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, exlib::string ev)
    {
        return putFunction(esa, func, static_cast<v8::Local<v8::Value>>(NewString(ev)));
    }

    result_t prependPutFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, v8::Local<v8::Value> ev);
    void spliceOne(v8::Local<v8::Array> esa, int32_t index);
    result_t removeFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, v8::Local<v8::Value> ev);
    result_t _map(EventMap& m,
        result_t (JSTrigger::*fn)(v8::Local<v8::Value>, v8::Local<v8::Function>, v8::Local<v8::Object>&),
        v8::Local<v8::Object>& retVal);

    result_t on(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
    {
        putFunction(GetHiddenList(ev, true), func, ev);
        retVal = o;
        return result_t();
    }

    // String overload for internal C++ callers
    result_t on(exlib::string ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
    {
        return on(static_cast<v8::Local<v8::Value>>(NewString(ev)), func, retVal);
    }

    result_t on(EventMap& map, v8::Local<v8::Object>& retVal)
    {
        return _map(map, &JSTrigger::on, retVal);
    }

    result_t prependListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
    {
        prependPutFunction(GetHiddenList(ev, true), func, ev);
        retVal = o;
        return result_t();
    }

    result_t prependListener(EventMap& map, v8::Local<v8::Object>& retVal)
    {
        return _map(map, &JSTrigger::prependListener, retVal);
    }

    static void _onceWrap(const v8::FunctionCallbackInfo<v8::Value>& args);
    result_t once(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);

    result_t once(EventMap& map, v8::Local<v8::Object>& retVal)
    {
        return _map(map, &JSTrigger::once, retVal);
    }

    result_t addEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func,
        v8::Local<v8::Object> options, v8::Local<v8::Object>& retVal);
    result_t prependOnceListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);

    result_t prependOnceListener(EventMap& map, v8::Local<v8::Object>& retVal)
    {
        return _map(map, &JSTrigger::prependOnceListener, retVal);
    }

    result_t off(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    result_t off(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal);

    // String overloads for internal C++ callers
    result_t off(exlib::string ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
    {
        return off(static_cast<v8::Local<v8::Value>>(NewString(ev)), func, retVal);
    }
    result_t off(exlib::string ev, v8::Local<v8::Object>& retVal)
    {
        return off(static_cast<v8::Local<v8::Value>>(NewString(ev)), retVal);
    }

    result_t off(EventMap& map, v8::Local<v8::Object>& retVal)
    {
        return _map(map, &JSTrigger::off, retVal);
    }

    result_t removeEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func,
        v8::Local<v8::Object> options, v8::Local<v8::Object>& retVal)
    {
        return off(ev, func, retVal);
    }

    result_t removeAllListeners(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal)
    {
        return off(ev, retVal);
    }

    result_t removeAllListeners(v8::Local<v8::Array> evs, v8::Local<v8::Object>& retVal);

    // `event` is the optional Node argument: it scopes the limit to one event
    // name instead of the emitter as a whole.
    result_t setMaxListeners(int32_t n, v8::Local<v8::Value> event);
    result_t setMaxListeners(int32_t n)
    {
        return setMaxListeners(n, v8::Local<v8::Value>());
    }
    result_t getMaxListeners(v8::Local<v8::Value> event, int32_t& retVal);
    result_t getMaxListeners(int32_t& retVal)
    {
        return getMaxListeners(v8::Local<v8::Value>(), retVal);
    }
    // the limit that applies to one event name, falling back to the emitter-wide
    // value and then to defaultMaxListeners
    int32_t maxListenersFor(v8::Local<v8::Value> ev);
    // emits MaxListenersExceededWarning once per event name when the listener
    // count goes past the limit
    void checkMaxListeners(v8::Local<v8::Value> ev, v8::Local<v8::Array> esa);
    static result_t set_defaultMaxListeners(int32_t newVal);
    static result_t get_defaultMaxListeners(int32_t& retVal);
    result_t listeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal);
    result_t rawListeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal);
    result_t listenerCount(v8::Local<v8::Value> ev, int32_t& retVal);

    // String overload for internal C++ callers
    result_t listenerCount(exlib::string ev, int32_t& retVal)
    {
        return listenerCount(static_cast<v8::Local<v8::Value>>(NewString(ev)), retVal);
    }
    result_t fireTrigger(v8::Local<v8::Array> esa, v8::Local<v8::Value>* args, int32_t argCount,
        QuickArray<obj_ptr<Fiber_base>>& evs, v8::Local<v8::Function>& ff);
    result_t dispatch(exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount, bool& retVal);

    class AsyncEmitter {
    public:
        AsyncEmitter(Isolate* isolate, v8::Local<v8::Object> o)
            : m_isolate(isolate)
            , m_o(isolate->m_isolate, o)
        {
        }

        AsyncEmitter(Isolate* isolate, object_base* obj)
            : m_isolate(isolate)
            , m_obj(obj)
        {
        }

    public:
        void finish_self()
        {
            std::function<void()> on_done = std::move(m_onDone);
            m_cancelled = nullptr;
            if (on_done)
                on_done();
            delete this;
        }

        result_t emitter_func()
        {
            JSFiber::EnterJsScope s;
            size_t i, sz;
            bool r;

            if (m_isolate->is_terminating() || m_isolate->m_isolate->IsExecutionTerminating()
                || (m_cancelled && m_cancelled())
                || (m_obj && !m_obj->canEmit(m_ev))) {
                finish_self();
                return result_t();
            }

            v8::Local<v8::Object> target;
            if (!m_obj) {
                target = m_o.Get(m_isolate->m_isolate);
                if (target.IsEmpty()) {
                    finish_self();
                    return result_t();
                }
                m_obj = object_base::getInstance(target);
            }

            if (m_is_error && m_only_if_listened) {
                int32_t count = 0;
                result_t hr;
                if (m_obj)
                    hr = m_obj->listenerCount(m_isolate->NewString(m_ev), count);
                else
                    hr = JSTrigger(m_isolate->m_isolate, target).listenerCount(m_ev, count);

                if (hr.failed() || count == 0) {
                    finish_self();
                    return result_t();
                }
            }

            std::vector<v8::Local<v8::Value>> argv;

            if (m_is_error) {
                if (m_before) {
                    m_before(m_obj);
                    if (m_isolate->is_terminating() || m_isolate->m_isolate->IsExecutionTerminating()
                        || (m_cancelled && m_cancelled())) {
                        finish_self();
                        return result_t();
                    }
                }
                argv.push_back(FillError(m_error));
            } else {
                sz = m_variant_args.size();
                if (sz) {
                    argv.resize(sz);
                    for (i = 0; i < sz; i++)
                        argv[i] = m_variant_args[i];
                } else {
                    sz = m_value_args.size();
                    if (sz) {
                        argv.resize(sz);
                        for (i = 0; i < sz; i++)
                            argv[i] = m_value_args[i].Get(m_isolate->m_isolate);
                    }
                }
            }

            if (m_obj) {
                JSTrigger(m_obj).dispatch(m_ev, argv.data(), (int32_t)argv.size(), r);
            } else if (!target.IsEmpty()) {
                JSTrigger(m_isolate->m_isolate, target).dispatch(m_ev, argv.data(), (int32_t)argv.size(), r);
            }

            finish_self();

            return result_t();
        }

        result_t emit(exlib::string ev, Variant* args, int32_t argCount,
            std::function<void()> on_done = nullptr,
            std::function<bool()> cancelled = nullptr)
        {
            if (!validate_native_event_args(args, argCount)) {
                delete this;
                return result_t::invalid_arg();
            }

            if (!m_isolate || !m_isolate->m_isolate
                || m_isolate->is_stopping() || m_isolate->is_terminating()) {
                delete this;
                return result_t::invalid_call();
            }

            m_ev = std::move(ev);
            m_onDone = std::move(on_done);
            m_cancelled = std::move(cancelled);
            m_variant_args.resize(argCount);

            for (int32_t i = 0; i < argCount; i++)
                m_variant_args[i] = args[i];

            if (!schedule()) {
                delete this;
                return result_t::invalid_call();
            }
            return result_t();
        }

        result_t emit(exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount)
        {
            if (!m_isolate || !m_isolate->m_isolate || Isolate::safe_current() != m_isolate) {
                ex_assert(m_isolate && m_isolate->m_isolate && Isolate::safe_current() == m_isolate);
                ex_report(m_isolate && m_isolate->m_isolate && Isolate::safe_current() == m_isolate,
                    "JS Value async event must be emitted on the owning JS thread");
                delete this;
                return result_t::invalid_call();
            }

            if (argCount < 0 || (argCount > 0 && !args)) {
                ex_assert(false);
                ex_report(false, "invalid async event arguments");
                delete this;
                return result_t::invalid_arg();
            }

            m_ev = std::move(ev);
            m_value_args.resize(argCount);

            for (int32_t i = 0; i < argCount; i++)
                m_value_args[i].Reset(m_isolate->m_isolate, args[i]);

            if (!schedule()) {
                delete this;
                return result_t::invalid_call();
            }
            return result_t();
        }

        // Post an 'error' event whose Error object is constructed with
        // FillError(err) on the owning JS thread when the queued task runs.
        // This keeps the result_t payload native-safe across threads and
        // avoids a hand-rolled isolate->sync + FillError + synchronous emit
        // round-trip at every native/uv error site.
        void post_error(result_t err, bool only_if_listened = false)
        {
            post_error(err, std::function<void(object_base*)>(), only_if_listened);
        }

        result_t post_error(result_t err, std::function<void(object_base*)> before,
            bool only_if_listened = false,
            std::function<void()> on_done = nullptr,
            std::function<bool()> cancelled = nullptr)
        {
            if (!m_isolate || !m_isolate->m_isolate
                || m_isolate->is_stopping() || m_isolate->is_terminating()) {
                delete this;
                return result_t::invalid_call();
            }

            m_ev = "error";
            m_is_error = true;
            m_error = err;
            m_only_if_listened = only_if_listened;
            m_before = std::move(before);
            m_onDone = std::move(on_done);
            m_cancelled = std::move(cancelled);

            if (!schedule()) {
                delete this;
                return result_t::invalid_call();
            }
            return result_t();
        }

    private:
        bool schedule()
        {
            pin_wrapper();
            return m_isolate->sync([this]() {
                emitter_func();
            });
        }

        // Events emitted by a native object are delivered asynchronously through
        // the isolate job queue.  Listeners live on the object's JS wrapper (the
        // private event table), while a native object only keeps its wrapper
        // weakly, so a GC between emitting and delivery collected the wrapper and
        // silently dropped every listener.  Root the wrapper while the event is
        // pending; only the owning JS thread may touch a V8 handle.
        void pin_wrapper()
        {
            if (!m_o.IsEmpty() || !m_obj || !m_obj->hasJSHandle())
                return;

            Isolate* isolate = m_obj->get_holder();
            if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
                return;

            v8::Local<v8::Object> target = m_obj->wrap(isolate);
            if (!target.IsEmpty())
                m_o.Reset(isolate->m_isolate, target);
        }

    public:
        Isolate* m_isolate;
        v8::Global<v8::Object> m_o;
        obj_ptr<object_base> m_obj;
        exlib::string m_ev;
        std::vector<Variant> m_variant_args;
        std::vector<v8::Global<v8::Value>> m_value_args;
        bool m_is_error = false;
        bool m_only_if_listened = false;
        result_t m_error;
        std::function<void(object_base*)> m_before;
        std::function<void()> m_onDone;
        std::function<bool()> m_cancelled;
    };

    result_t emit(v8::Local<v8::Value> ev, OptArgs args, bool& retVal);

    result_t eventNames(std::vector<std::variant<exlib::string, int64_t>>& retVal)
    {
        v8::Local<v8::Array> names = JSArray(events->GetOwnPropertyNames(context));
        int32_t n = names->Length();

        retVal.reserve(n);

        for (int32_t i = 0; i < n; i++) {
            v8::Local<v8::Value> key = JSValue(names->Get(context, i));

            // an index key (`on(1, fn)`) comes back as a number, every other
            // name as its string form (see the IDL `(String|Long)[]`)
            if (!key.IsEmpty() && key->IsNumber())
                retVal.push_back((int64_t)key.As<v8::Number>()->Value());
            else if (!key.IsEmpty() && key->IsString())
                retVal.push_back(ToString(isolate, key));
        }

        return result_t();
    }

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_on(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addEventListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_prependListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_once(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_prependOnceListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_off(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeEventListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeAllListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rawListeners(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listenerCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_emit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_eventNames(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _once_event_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _once_error_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static v8::Local<v8::Value> _make_abort_error(Isolate* _isolate);
    static void _once_abort_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_event_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_cleanup(Isolate* _isolate, v8::Local<v8::Object> _data);
    static void _on_error_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_close_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _disposeAbortListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addAbortListener(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _add_signal_listener(Isolate* _isolate, v8::Local<v8::Object> sigObj,
        v8::Local<v8::Function> cb);
    static void s_once_static(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_next_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_return_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_throw_cb(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_on_static(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void _on_error_cb_invoke(Isolate* _isolate, v8::Local<v8::Object> _data,
        v8::Local<v8::Value> err);

public:
    v8::Isolate* isolate;
    v8::Local<v8::Context> context;
    v8::Local<v8::Object> o;
    v8::Local<v8::Object> events;
};

class EventEmitter : public EventEmitter_base {
    EVENT_SUPPORT();
};
}
