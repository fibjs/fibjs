/*
 * Event.cpp
 *
 *  Created on: Apr 8, 2012
 *      Author: lion
 */

#include "object.h"
#include "Fiber.h"
#include "EventEmitter.h"
#include "EventInfo.h"
#include "ifs/coroutine.h"
#include "ifs/process.h"
#include "QuickArray.h"
#include "../util/util.h"
#include <vector>

namespace fibjs {

// Validate native async event arguments. VT_JSValue keeps a raw v8::Local and
// must never enter an asynchronous post; treating it as an error rather than
// silently dropping it catches JS-value mismatch at the call site.
bool validate_native_event_args(const Variant* args, int32_t argCount)
{
    if (argCount < 0 || (argCount > 0 && !args)) {
        ex_assert(false);
        ex_report(false, "invalid async event arguments");
        return false;
    }

    for (int32_t i = 0; i < argCount; i++) {
        if (args[i].type() == Variant::VT_JSValue) {
            ex_assert(args[i].type() != Variant::VT_JSValue);
            ex_report(false, "Variant VT_JSValue cannot be posted asynchronously");
            return false;
        }
    }

    return true;
}

result_t post_js_object(Isolate* isolate, v8::Local<v8::Object> target,
    exlib::string ev, Variant* args, int32_t argCount)
{
    if (!isolate || !isolate->m_isolate || target.IsEmpty() || isolate->is_terminating())
        return result_t();

    if (Isolate::safe_current() != isolate) {
        ex_assert(isolate && Isolate::safe_current() == isolate);
        ex_report(false, "JS Value async event must be emitted on the owning JS thread");
        return result_t::invalid_call();
    }

    if (!validate_native_event_args(args, argCount))
        return result_t::invalid_arg();

    (new JSTrigger::AsyncEmitter(isolate, target))->emit(ev, args, argCount);
    return result_t();
}

result_t post_js_object(Isolate* isolate, v8::Local<v8::Object> target,
    exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount)
{
    if (!isolate || !isolate->m_isolate || target.IsEmpty() || isolate->is_terminating())
        return result_t();

    if (Isolate::safe_current() != isolate) {
        ex_assert(isolate && Isolate::safe_current() == isolate);
        ex_report(false, "JS Value async event must be emitted on the owning JS thread");
        return result_t::invalid_call();
    }

    if (argCount < 0 || (argCount > 0 && !args)) {
        ex_assert(false);
        ex_report(false, "invalid async event arguments");
        return result_t::invalid_arg();
    }

    (new JSTrigger::AsyncEmitter(isolate, target))->emit(ev, args, argCount);
    return result_t();
}

result_t emit_js_object(Isolate* isolate, v8::Local<v8::Object> target,
    exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount, bool& retVal)
{
    retVal = false;
    if (!isolate || !isolate->m_isolate || target.IsEmpty() || isolate->is_terminating())
        return result_t();

    if (Isolate::safe_current() != isolate) {
        ex_assert(isolate && Isolate::safe_current() == isolate);
        ex_report(false, "sync event must be emitted on the owning JS thread");
        return result_t::invalid_call();
    }

    return JSTrigger(isolate->m_isolate, target).dispatch(ev, args, argCount, retVal);
}

// Shared by every AsyncStream: the stream 'connect' event is delivered through
// the standard pipeline (EventInfo + post), so it is queued on the isolate job
// queue together with the other stream events and can never overtake them.
void emit_connect_event(object_base* obj)
{
    (new EventInfo(obj, "connect"))->emit();
}

result_t emit_event_object(obj_ptr<object_base> target, exlib::string type,
    obj_ptr<object_base> event)
{
    if (!target || !event)
        return result_t::invalid_arg();

    return target->post(type, Variant(event));
}

result_t EventEmitter_base::_new(EventEmitterOptions* options, obj_ptr<EventEmitter_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new EventEmitter();
    return result_t();
}

result_t EventEmitter_base::get_defaultMaxListeners(int32_t& retVal)
{
    return result_t();
}

result_t EventEmitter_base::set_defaultMaxListeners(int32_t newVal)
{
    return result_t();
}

result_t object_base::on(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).on(ev, func, retVal);
}

result_t object_base::on(EventMap& map, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).on(map, retVal);
}

result_t object_base::addEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, EventListenerOptionsUnion options, v8::Local<v8::Object>& retVal)
{
    bool once = false;
    if (auto* opt = std::get_if<obj_ptr<EventListenerOptions>>(&options))
        once = *opt && (*opt)->once.value_or(false);
    return once ? JSTrigger(this).once(ev, func, retVal) : JSTrigger(this).on(ev, func, retVal);
}

result_t object_base::prependListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).prependListener(ev, func, retVal);
}

result_t object_base::prependListener(EventMap& map, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).prependListener(map, retVal);
}

result_t object_base::once(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).once(ev, func, retVal);
}

result_t object_base::once(EventMap& map, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).once(map, retVal);
}

result_t object_base::prependOnceListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).prependOnceListener(ev, func, retVal);
}

result_t object_base::prependOnceListener(EventMap& map, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).prependOnceListener(map, retVal);
}

result_t object_base::off(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).off(ev, func, retVal);
}

result_t object_base::off(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).off(ev, retVal);
}

result_t object_base::off(EventMap& map, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).off(map, retVal);
}

result_t object_base::removeEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func,
    EventListenerOptionsUnion options, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).off(ev, func, retVal);
}

result_t object_base::removeAllListeners(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).removeAllListeners(ev, retVal);
}

result_t object_base::removeAllListeners(v8::Local<v8::Array> evs, v8::Local<v8::Object>& retVal)
{
    return JSTrigger(this).removeAllListeners(evs, retVal);
}

result_t object_base::setMaxListeners(int32_t n, v8::Local<v8::Value> event, obj_ptr<EventEmitter_base>& retVal)
{
    // the IDL setter returns the emitter it was called on. Every object that
    // reaches this method through EVENT_SUPPORT() is an EventEmitter, so the
    // downcast is what getInstance() would do after its class check.
    result_t hr = JSTrigger(this).setMaxListeners(n, event);
    if (hr.failed())
        return hr;

    retVal = static_cast<EventEmitter_base*>(this);
    return result_t();
}

result_t object_base::getMaxListeners(v8::Local<v8::Value> event, int32_t& retVal)
{
    return JSTrigger(this).getMaxListeners(event, retVal);
}

result_t object_base::setListener(exlib::string ev, v8::Local<v8::Function> func)
{
    result_t hr;
    JSTrigger e(this);
    v8::Local<v8::Object> r;
    v8::Local<v8::Value> evVal = fibjs::NewString(e.isolate, ev);

    hr = e.off(evVal, r);
    if (hr.failed())
        return hr;

    return e.on(evVal, func, r);
}

result_t object_base::getListener(exlib::string ev, v8::Local<v8::Function>& func)
{
    result_t hr;
    JSTrigger e(this);
    std::vector<v8::Local<v8::Function>> r;

    hr = listeners(fibjs::NewString(e.isolate, ev), r);
    if (hr.failed())
        return hr;

    if (r.empty())
        return result_t::return_null();

    func = r[0];
    return result_t();
}

result_t object_base::listeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal)
{
    return JSTrigger(this).listeners(ev, retVal);
}

result_t object_base::rawListeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal)
{
    return JSTrigger(this).rawListeners(ev, retVal);
}

result_t object_base::emit(exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount, bool& retVal)
{
    return JSTrigger(this).dispatch(ev, args, argCount, retVal);
}

result_t object_base::post(exlib::string ev, Variant arg)
{
    return post(ev, &arg, 1);
}

result_t object_base::post(exlib::string ev, Variant* args, int32_t argCount)
{
    if (!validate_native_event_args(args, argCount))
        return result_t::invalid_arg();

    Isolate* isolate = get_holder();
    // A worker isolate emits 'exit' before its teardown finishes; a native
    // callback (e.g. SIGWINCH from the shared uv loop) can post while the
    // isolate is already stopping.  Scheduling on a stopping isolate fails and
    // drops this AsyncEmitter's reference on the calling thread, which may run
    // the target destructor on the uv loop thread.  Drop the event instead.
    if (isolate && isolate->m_isolate && !isolate->is_stopping()
        && !isolate->is_terminating()) {
        (new JSTrigger::AsyncEmitter(isolate, this))->emit(ev, args, argCount);
    }

    return result_t();
}

result_t object_base::post(exlib::string ev, Variant* args, int32_t argCount,
    std::function<void()> on_done, std::function<bool()> cancelled)
{
    if (!validate_native_event_args(args, argCount))
        return result_t::invalid_arg();

    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate
        || isolate->is_stopping() || isolate->is_terminating())
        return result_t::invalid_call();

    return (new JSTrigger::AsyncEmitter(isolate, this))->emit(std::move(ev),
        args, argCount, std::move(on_done), std::move(cancelled));
}

result_t object_base::post_js(exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount)
{
    if (argCount < 0 || (argCount > 0 && !args))
        return result_t::invalid_arg();

    Isolate* isolate = get_holder();
    if (!isolate || isolate->is_terminating())
        return result_t();

    if (!isolate->m_isolate || Isolate::safe_current() != isolate) {
        ex_assert(isolate->m_isolate && Isolate::safe_current() == isolate);
        ex_report(false, "JS Value async event must be emitted on the owning JS thread");
        return result_t::invalid_call();
    }

    (new JSTrigger::AsyncEmitter(isolate, this))->emit(ev, args, argCount);
    return result_t();
}

result_t object_base::post_error(result_t err, bool only_if_listened)
{
    return post_error(err, std::function<void(object_base*)>(), only_if_listened);
}

result_t object_base::post_error(result_t err, std::function<void(object_base*)> before,
    bool only_if_listened)
{
    Isolate* isolate = get_holder();
    if (isolate && isolate->m_isolate && !isolate->is_stopping()
        && !isolate->is_terminating())
        (new JSTrigger::AsyncEmitter(isolate, this))->post_error(err, std::move(before), only_if_listened);
    return result_t();
}

result_t object_base::post_error(result_t err, std::function<void(object_base*)> before,
    bool only_if_listened, std::function<void()> on_done,
    std::function<bool()> cancelled)
{
    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate
        || isolate->is_stopping() || isolate->is_terminating())
        return result_t::invalid_call();

    return (new JSTrigger::AsyncEmitter(isolate, this))->post_error(err,
        std::move(before), only_if_listened, std::move(on_done),
        std::move(cancelled));
}

result_t object_base::emit(v8::Local<v8::Value> ev, OptArgs args, bool& retVal)
{
    // onEventEmit only accepts string event names; Symbol events skip it
    if (!ev->IsSymbol()) {
        exlib::string evStr;
        GetArgumentValue(holder(), ev, evStr, true);
        onEventEmit(evStr);
    }
    return JSTrigger(this).emit(ev, args, retVal);
}

result_t object_base::listenerCount(v8::Local<v8::Value> ev, int32_t& retVal)
{
    return JSTrigger(this).listenerCount(ev, retVal);
}

result_t object_base::listenerCount(v8::Local<v8::Value> o, v8::Local<v8::Value> ev, int32_t& retVal)
{
    Isolate* isolate = holder();
    v8::Local<v8::Object> o1 = o->ToObject(isolate->context()).FromMaybe(v8::Local<v8::Object>());
    if (o1.IsEmpty())
        return result_t::type_mismatch();

    return JSTrigger(isolate->m_isolate, o1).listenerCount(ev, retVal);
}

result_t object_base::eventNames(std::vector<std::variant<exlib::string, int64_t>>& retVal)
{
    return JSTrigger(this).eventNames(retVal);
}

// Static stubs required by IDL-generated code; actual implementations are in JSTrigger
// and registered via events.cpp override.
result_t EventEmitter_base::on(EventEmitter_base* emitter, v8::Local<v8::Value> ev, EventIteratorOptions* options, v8::Local<v8::Object>& retVal)
{
    return result_t::invalid_call();
}

result_t EventEmitter_base::once(EventEmitter_base* emitter, v8::Local<v8::Value> ev, EventIteratorOptions* options, v8::Local<v8::Promise>& retVal)
{
    return result_t::invalid_call();
}

result_t EventEmitter_base::addAbortListener(EventEmitter_base* signal, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    return result_t::invalid_call();
}

void JSTrigger::initEv()
{
    // NOTE: o may live in another context (sandbox/vm); prefer its own.
    if (!o->GetCreationContext().ToLocal(&context))
        context = Isolate::current(isolate)->context();

    JSValue obj = o->GetPrivate(context, v8::Private::ForApi(isolate, NewString("_ev")));
    if (obj->IsUndefined() || obj->IsNull()) {
        events = v8::Object::New(isolate);
        o->SetPrivate(context, v8::Private::ForApi(isolate, NewString("_ev")), events);
    } else {
        events = v8::Local<v8::Object>::Cast(obj);
    }
}

v8::Local<v8::Array> JSTrigger::GetHiddenList(v8::Local<v8::Value> k, bool create)
{
    v8::Local<v8::Value> es = GetPrivate(k);
    v8::Local<v8::Array> esa;

    if (es->IsUndefined()) {
        if (create) {
            esa = v8::Array::New(isolate);
            SetPrivate(k, esa);
        }
    } else
        esa = v8::Local<v8::Array>::Cast(es);

    return esa;
}

result_t JSTrigger::onEventChange(exlib::string type, v8::Local<v8::Value> ev, v8::Local<v8::Function> func)
{
    v8::Local<v8::Value> _args[3];
    bool b;

    // pass ev as-is so Symbol event names are preserved for newListener/removeListener
    _args[0] = ev;

    _args[1] = JSValue(func->Get(context, NewString("_func")));
    if (_args[1]->IsUndefined())
        _args[1] = func;
    else
        func = v8::Local<v8::Function>::Cast(_args[1]);

    obj_ptr<object_base> pThis = object_base::getInstance(o);
    if (pThis) {
        // internal C++ hook only receives string event names
        if (!ev->IsSymbol()) {
            exlib::string evStr;
            GetArgumentValue(Isolate::current(isolate), ev, evStr, true);
            pThis->onEventChange(type, evStr, func);
        }
    }

    return dispatch(type, _args, 2, b);
}

void JSTrigger::checkMaxListeners(v8::Local<v8::Value> ev, v8::Local<v8::Array> esa)
{
    int32_t limit = maxListenersFor(ev);
    // 0 disables the warning, as in Node.
    if (limit <= 0)
        return;

    int32_t count = esa->Length();
    if (count <= limit)
        return;

    // Once per event name: the marker lives on the emitter, keyed by the name.
    v8::Local<v8::Private> key = v8::Private::ForApi(isolate, NewString("_warnedMaxListeners"));
    v8::Local<v8::Value> warned = o->GetPrivate(context, key).FromMaybe(v8::Local<v8::Value>());
    v8::Local<v8::Object> seen;
    if (warned.IsEmpty() || !warned->IsObject()) {
        seen = v8::Object::New(isolate);
        o->SetPrivate(context, key, seen).IsJust();
    } else
        seen = warned.As<v8::Object>();

    v8::Local<v8::Value> marker = seen->Get(context, ev).FromMaybe(v8::Local<v8::Value>());
    if (!marker.IsEmpty() && marker->BooleanValue(isolate))
        return;
    seen->Set(context, ev, v8::True(isolate)).IsJust();

    // Report through the same warning channel the rest of the runtime uses.
    process_base::emitWarning(
        fibjs::NewString(isolate, "Possible EventEmitter memory leak detected. " + std::to_string(count)
                                           + " listeners added. Use emitter.setMaxListeners() to increase limit"),
        "MaxListenersExceededWarning", "");
}

result_t JSTrigger::putFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, v8::Local<v8::Value> ev)
{
    result_t hr;
    hr = onEventChange("newListener", ev, func);
    if (hr.failed())
        return hr;

    int32_t len = esa->Length();
    esa->Set(context, len, func).IsJust();
    checkMaxListeners(ev, esa);
    return result_t();
}

result_t JSTrigger::prependPutFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, v8::Local<v8::Value> ev)
{
    result_t hr;
    hr = onEventChange("newListener", ev, func);
    if (hr.failed())
        return hr;

    int32_t len = esa->Length();
    int32_t i;

    for (i = len; i > 0; i--)
        esa->Set(context, i, esa->Get(context, i - 1).FromMaybe(v8::Local<v8::Value>())).IsJust();

    esa->Set(context, 0, func).IsJust();
    return result_t();
}

void JSTrigger::spliceOne(v8::Local<v8::Array> esa, int32_t index)
{
    int32_t i;
    int32_t len = esa->Length();
    for (i = index; i < len - 1; i++)
        esa->Set(context, i, esa->Get(context, i + 1).FromMaybe(v8::Local<v8::Value>())).IsJust();
    esa->Delete(context, len - 1).IsJust();
    esa->Set(context, NewString("length"),
           v8::Integer::New(isolate, len - 1))
        .IsJust();
}

result_t JSTrigger::removeFunction(v8::Local<v8::Array> esa, v8::Local<v8::Function> func, v8::Local<v8::Value> ev)
{
    if (esa.IsEmpty())
        return result_t();

    int32_t len = esa->Length();
    int32_t i;

    for (i = len - 1; i >= 0; i--) {
        JSValue v = esa->Get(context, i);
        bool match = v->Equals(isolate->GetCurrentContext(), func).FromMaybe(false);

        // Also check once-wrapped functions via _func property
        if (!match && v->IsFunction()) {
            v8::Local<v8::Function> f = v8::Local<v8::Function>::Cast(v);
            v8::Local<v8::Value> origFunc = JSValue(f->Get(context, NewString("_func")));
            if (!origFunc.IsEmpty() && origFunc->IsFunction())
                match = origFunc->Equals(isolate->GetCurrentContext(), func).FromMaybe(false);
        }

        if (match) {
            spliceOne(esa, i);
            result_t hr;
            hr = onEventChange("removeListener", ev, func);
            if (hr.failed())
                return hr;
            return result_t();
        }
    }

    return result_t();
}

result_t JSTrigger::_map(EventMap& m,
    result_t (JSTrigger::*fn)(v8::Local<v8::Value>, v8::Local<v8::Function>, v8::Local<v8::Object>&),
    v8::Local<v8::Object>& retVal)
{
    for (auto& item : m) {
        v8::Local<v8::Value> k = NewString(item.first);
        (this->*fn)(k, item.second, retVal);
    }

    retVal = o;
    return result_t();
}

void JSTrigger::_onceWrap(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    v8::Local<v8::Object> _data = v8::Local<v8::Object>::Cast(args.Data());
    v8::Local<v8::Context> context = isolate->context();

    v8::Local<v8::Function> func = v8::Local<v8::Function>::Cast(JSValue(_data->Get(context, isolate->NewString("_func"))));
    // retrieve ev as-is (may be Symbol or String)
    v8::Local<v8::Value> ev = JSValue(_data->Get(context, isolate->NewString("_ev")));
    v8::Local<v8::Function> _wrap = v8::Local<v8::Function>::Cast(JSValue(_data->Get(context, isolate->NewString("_wrap"))));

    std::vector<v8::Local<v8::Value>> _args;
    int32_t len = args.Length();
    _args.resize(len);

    for (int32_t i = 0; i < len; i++)
        _args[i] = args[i];

    v8::Local<v8::Object> vr;
    JSTrigger t(args);
    t.off(ev, _wrap, vr);

    if (!func.IsEmpty() && !_wrap.IsEmpty())
        func->Call(context, args.This(), (int32_t)_args.size(), _args.data()).IsEmpty();
}

result_t JSTrigger::once(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    Isolate* _isolate = Isolate::current(func);
    v8::Local<v8::Object> _data = v8::Object::New(isolate);
    _data->Set(context, NewString("_func"), func).IsJust();
    // store ev as-is so Symbol keys survive the round-trip in _onceWrap
    _data->Set(context, NewString("_ev"), ev).IsJust();

    v8::Local<v8::Function> wrap = _isolate->NewFunction("_onceWrap", _onceWrap, _data);
    if (wrap.IsEmpty())
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INTERNAL").with_message("function alloc error.");

    wrap->Set(context, NewString("_func"), func).IsJust();
    _data->Set(context, NewString("_wrap"), wrap).IsJust();

    putFunction(GetHiddenList(ev, true), wrap, ev);

    retVal = o;
    return result_t();
}


result_t JSTrigger::addEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object> options, v8::Local<v8::Object>& retVal)
{
    bool _once = false;
    result_t hr = GetConfigValue(options, "once", _once, true);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    return _once ? once(ev, func, retVal) : on(ev, func, retVal);
}

result_t JSTrigger::prependOnceListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    Isolate* _isolate = Isolate::current(func);
    v8::Local<v8::Object> _data = v8::Object::New(isolate);
    _data->Set(context, NewString("_func"), func).IsJust();
    // store ev as-is so Symbol keys survive the round-trip in _onceWrap
    _data->Set(context, NewString("_ev"), ev).IsJust();

    v8::Local<v8::Function> wrap = _isolate->NewFunction("_onceWrap", _onceWrap, _data);
    if (wrap.IsEmpty())
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INTERNAL").with_message("function alloc error.");

    _data->Set(context, NewString("_wrap"), wrap).IsJust();

    prependPutFunction(GetHiddenList(ev, true), wrap, ev);

    retVal = o;
    return result_t();
}

result_t JSTrigger::off(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal)
{
    v8::Local<v8::Array> esa = GetHiddenList(ev);

    if (!esa.IsEmpty()) {
        removeFunction(esa, func, ev);

        int32_t len = esa->Length();

        if (len == 0)
            DeletePrivate(ev);
    }

    retVal = o;
    return result_t();
}

result_t JSTrigger::off(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal)
{
    v8::Local<v8::Array> esa = GetHiddenList(ev);

    if (!esa.IsEmpty())
        while (true) {
            int32_t len = esa->Length();

            if (len == 0) {
                DeletePrivate(ev);
                break;
            }

            JSValue v = esa->Get(context, len - 1);
            v8::Local<v8::Function> func = v8::Local<v8::Function>::Cast(v);

            removeFunction(esa, func, ev);
        }

    retVal = o;
    return result_t();
}

result_t JSTrigger::removeAllListeners(v8::Local<v8::Array> evs, v8::Local<v8::Object>& retVal)
{
    int32_t len = evs->Length();
    int32_t i;
    result_t hr;

    if (len == 0) {
        // Collect all string-keyed listeners (Symbol keys are not enumerable here)
        v8::Local<v8::Array> strKeys = events->GetPropertyNames(context).FromMaybe(v8::Local<v8::Array>());
        int32_t strLen = strKeys.IsEmpty() ? 0 : strKeys->Length();

        for (i = 0; i < strLen; i++) {
            JSValue v = strKeys->Get(context, i);
            hr = off(v, retVal);
            if (hr.failed())
                return hr;
        }
    } else {
        for (i = 0; i < len; i++) {
            // Pass raw value (string or Symbol) directly to off()
            JSValue v = evs->Get(context, i);
            hr = off(v, retVal);
            if (hr.failed())
                return hr;
        }
    }

    retVal = o;
    return result_t();
}

result_t JSTrigger::setMaxListeners(int32_t n, v8::Local<v8::Value> event)
{
    // Node rejects a negative limit instead of ignoring it.
    if (n < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError)
            .with_code("ERR_OUT_OF_RANGE")
            .with_message("The value of \"n\" is out of range. It must be >= 0. Received " + std::to_string(n));

    // The limit is emitter-wide: Node's second argument selects nothing, it only
    // carries the name for diagnostics, and getMaxListeners(eventName) answers the
    // same value for every name.
    o->SetPrivate(context, v8::Private::ForApi(isolate, NewString("_maxListeners")), v8::Integer::New(isolate, n));
    return result_t();
}

result_t JSTrigger::getMaxListeners(v8::Local<v8::Value> event, int32_t& retVal)
{
    Isolate* _isolate = Isolate::current(isolate);
    JSValue maxListeners = o->GetPrivate(context, v8::Private::ForApi(isolate, NewString("_maxListeners")));
    if (maxListeners->IsUndefined() || maxListeners->IsNull()) {
        retVal = _isolate->m_defaultMaxListeners;
    } else {
        GetArgumentValue(_isolate, maxListeners, retVal, true);
    }
    return result_t();
}

int32_t JSTrigger::maxListenersFor(v8::Local<v8::Value> ev)
{
    int32_t n;
    if (getMaxListeners(ev, n).failed())
        n = Isolate::current(isolate)->m_defaultMaxListeners;
    return n;
}

result_t JSTrigger::set_defaultMaxListeners(int32_t newVal)
{
    if (newVal < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("\"defaultMaxListeners\" must be a positive number");

    Isolate* isolate = Isolate::current();
    isolate->m_defaultMaxListeners = newVal;
    return result_t();
}

result_t JSTrigger::get_defaultMaxListeners(int32_t& retVal)
{
    Isolate* isolate = Isolate::current();
    retVal = isolate->m_defaultMaxListeners;
    return result_t();
}

result_t JSTrigger::listeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal)
{
    v8::Local<v8::Array> esa = GetHiddenList(ev);
    if (esa.IsEmpty())
        return result_t();

    int32_t len = esa->Length();
    retVal.reserve(len);

    for (int32_t i = 0; i < len; i++) {
        v8::Local<v8::Value> v = JSValue(esa->Get(context, i));
        if (v.IsEmpty() || !v->IsFunction())
            continue;

        // a once() wrapper reports the function it wraps (see rawListeners for
        // the wrapper itself)
        v8::Local<v8::Function> func = v.As<v8::Function>();
        v8::Local<v8::Value> origFunc = JSValue(func->Get(context, NewString("_func")));

        retVal.push_back(!origFunc.IsEmpty() && origFunc->IsFunction()
                ? origFunc.As<v8::Function>()
                : func);
    }

    return result_t();
}

result_t JSTrigger::rawListeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal)
{
    v8::Local<v8::Array> esa = GetHiddenList(ev);
    if (esa.IsEmpty())
        return result_t();

    int32_t len = esa->Length();
    retVal.reserve(len);

    for (int32_t i = 0; i < len; i++) {
        v8::Local<v8::Value> v = JSValue(esa->Get(context, i));
        if (!v.IsEmpty() && v->IsFunction())
            retVal.push_back(v.As<v8::Function>());
    }

    return result_t();
}

result_t JSTrigger::listenerCount(v8::Local<v8::Value> ev, int32_t& retVal)
{
    int32_t n = 0;

    v8::Local<v8::Array> esa = GetHiddenList(ev);
    if (!esa.IsEmpty()) {
        n = esa->Length();
    }

    retVal = n;
    return result_t();
}

result_t JSTrigger::fireTrigger(v8::Local<v8::Array> esa, v8::Local<v8::Value>* args, int32_t argCount,
    QuickArray<obj_ptr<Fiber_base>>& evs, v8::Local<v8::Function>& ff)
{
    if (esa.IsEmpty())
        return result_t();

    int32_t len = esa->Length();
    int32_t i;
    result_t hr;

    for (i = 0; i < len; i++) {
        JSValue func = esa->Get(context, i);
        if (func->IsFunction()) {
            if (ff.IsEmpty())
                ff = v8::Local<v8::Function>::Cast(func);
            else {
                obj_ptr<Fiber_base> f;
                hr = JSFiber::New(o, v8::Local<v8::Function>::Cast(func), args, argCount, f);
                if (hr.failed())
                    return hr;
                evs.append(f);
            }
        }
    }

    return result_t();
}

result_t JSTrigger::dispatch(exlib::string ev, v8::Local<v8::Value>* args,
    int32_t argCount, bool& retVal)
{
    result_t hr;
    retVal = false;
    QuickArray<obj_ptr<Fiber_base>> evs;
    v8::Local<v8::Function> ff;
    exlib::string msg;

    obj_ptr<object_base> _obj = object_base::getInstance(o);
    if (_obj) {
        _obj->onEventEmit(ev);

        Isolate* holder = _obj->get_holder();
        if (holder && holder->is_terminating())
            return result_t();
    }

    // Use NewString to convert to v8::Value so GetHiddenList (Value overload) works
    hr = fireTrigger(GetHiddenList(NewString(ev)), args, argCount, evs, ff);
    if (hr.failed())
        return hr;

    if (ev == "error" && ff.IsEmpty()) {
        Isolate* current_isolate = Isolate::current(isolate);
        if (current_isolate && current_isolate->is_terminating())
            return result_t();

        if (argCount > 0 && !args[0].IsEmpty() && args[0]->IsNativeError()) {
            isolate->ThrowException(args[0]);
        } else {
            exlib::string errMsg = "Unhandled error.";
            if (argCount > 0 && !args[0].IsEmpty()) {
                errMsg += " (";
                // use json_format for objects to show their content
                if (args[0]->IsObject() && !args[0]->IsFunction()) {
                    errMsg += json_format(Isolate::current(isolate), args[0]);
                } else {
                    errMsg += ToString(isolate, args[0]);
                }
                errMsg += ")";
            }
            isolate->ThrowException(v8::Exception::Error(NewString(errMsg)));
        }
        return result_t(CALL_E_JAVASCRIPT);
    }

    if (!ff.IsEmpty()) {
        JSValue r = ff->Call(context, o, argCount, args);
        retVal = true;
        if (r.IsEmpty())
            hr = result_t(CALL_E_JAVASCRIPT);
    }

    if (evs.size() > 0) {
        int32_t i;
        for (i = 0; i < (int32_t)evs.size(); i++) {
            evs[i]->join();
            msg = ((JSFiber*)(Fiber_base*)evs[i])->m_message;
        }

        retVal = true;
    }

    if (hr.failed())
        return hr;

    return !msg.empty() ? result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message(msg) : result_t();
}

result_t JSTrigger::emit(v8::Local<v8::Value> ev, OptArgs args, bool& retVal)
{
    std::vector<v8::Local<v8::Value>> datas;
    args.GetData(datas);

    obj_ptr<object_base> _obj = object_base::getInstance(o);
    if (_obj) {
        Isolate* holder = _obj->get_holder();
        if (holder && holder->is_terminating()) {
            retVal = false;
            return result_t();
        }
    }

    if (ev->IsSymbol()) {
        // Symbol events: fire listeners directly, no "error" special handling
        retVal = false;
        QuickArray<obj_ptr<Fiber_base>> evs;
        v8::Local<v8::Function> ff;
        exlib::string msg;
        result_t hr;

        hr = fireTrigger(GetHiddenList(ev), datas.data(), (int32_t)datas.size(), evs, ff);
        if (hr.failed())
            return hr;

        if (!ff.IsEmpty()) {
            JSValue r = ff->Call(context, o, (int32_t)datas.size(), datas.data());
            retVal = true;
            if (r.IsEmpty())
                hr = result_t(CALL_E_JAVASCRIPT);
        }

        if (evs.size() > 0) {
            int32_t i;
            for (i = 0; i < (int32_t)evs.size(); i++) {
                evs[i]->join();
                msg = ((JSFiber*)(Fiber_base*)evs[i])->m_message;
            }
            retVal = true;
        }

        if (hr.failed())
            return hr;
        return !msg.empty() ? result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message(msg) : result_t();
    }

    // String path: convert to exlib::string and use dispatch (handles "error" etc.)
    exlib::string evStr;
    GetArgumentValue(Isolate::current(isolate), ev, evStr, true);
    return dispatch(evStr, datas.data(), (int32_t)datas.size(), retVal);
}

void JSTrigger::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    if (args.IsConstructCall()) {
        if (EventEmitter_base::class_info().init_isolate(Isolate::current(args)))
            return;
        EventEmitter_base::__new(args);
    } else {
        v8::Local<v8::Object> o = args.This();

        if (!o.IsEmpty())
            EventEmitter_base::class_info().Attach(Isolate::current(args), o);
    }
}

void JSTrigger::s_on(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    // static events.on(emitter, event[, options]) => AsyncIterator
    if (args.Length() >= 2
        && args[0]->IsObject() && !args[0]->IsFunction()
        && args[1]->IsString()) {
        s_on_static(args);
        return;
    }

    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);

    hr = JSTrigger(args).on(v0, v1, vr);

    METHOD_OVER(1, 1);

    ARG(EventMap, 0);

    hr = JSTrigger(args).on(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_addEventListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(3, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);
    v8::Local<v8::Object> v2 = v8::Object::New(isolate->m_isolate);
    if (args.Length() > 2 && !args[2]->IsUndefined() && !args[2]->IsNull()
        && !args[2]->IsBoolean()) {
        hr = GetArgumentValue(isolate, args[2], v2, true);
        if (hr.failed())
            break;
    }

    hr = JSTrigger(args).addEventListener(v0, v1, v2, vr);

    METHOD_RETURN();
}

void JSTrigger::s_prependListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);

    hr = JSTrigger(args).prependListener(v0, v1, vr);

    METHOD_OVER(1, 1);

    ARG(EventMap, 0);

    hr = JSTrigger(args).prependListener(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_once(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    // static events.once(emitter, event[, options]) => Promise
    if (args.Length() >= 2
        && args[0]->IsObject() && !args[0]->IsFunction()
        && args[1]->IsString()) {
        s_once_static(args);
        return;
    }

    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);

    hr = JSTrigger(args).once(v0, v1, vr);

    METHOD_OVER(1, 1);

    ARG(EventMap, 0);

    hr = JSTrigger(args).once(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_prependOnceListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);

    hr = JSTrigger(args).prependOnceListener(v0, v1, vr);

    METHOD_OVER(1, 1);

    ARG(EventMap, 0);

    hr = JSTrigger(args).prependOnceListener(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_off(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);

    hr = JSTrigger(args).off(v0, v1, vr);

    METHOD_OVER(1, 1);

    ARG(EventMap, 0);

    hr = JSTrigger(args).off(v0, vr);

    METHOD_OVER(1, 1);

    ARG(v8::Local<v8::Value>, 0);

    hr = JSTrigger(args).off(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_removeEventListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(3, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Function>, 1);
    v8::Local<v8::Object> v2 = v8::Object::New(isolate->m_isolate);
    if (args.Length() > 2 && !args[2]->IsUndefined() && !args[2]->IsNull()
        && !args[2]->IsBoolean()) {
        hr = GetArgumentValue(isolate, args[2], v2, true);
        if (hr.failed())
            break;
    }

    hr = JSTrigger(args).removeEventListener(v0, v1, v2, vr);

    METHOD_RETURN();
}

void JSTrigger::s_removeAllListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG(v8::Local<v8::Array>, 0);

    hr = JSTrigger(args).removeAllListeners(v0, vr);

    METHOD_OVER(1, 1);

    ARG(v8::Local<v8::Value>, 0);

    hr = JSTrigger(args).removeAllListeners(v0, vr);

    METHOD_OVER(0, 0);

    hr = JSTrigger(args).removeAllListeners(v8::Array::New(isolate->m_isolate), vr);

    METHOD_RETURN();
}

void JSTrigger::s_setMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(2, 1);

    ARG(int32_t, 0);
    OPT_ARG(v8::Local<v8::Value>, 1, v8::Local<v8::Value>());

    // Reject a negative limit here rather than in the helper: this entry is the
    // one events.cpp installs, and METHOD_RETURN would drop a plain helper error.
    if (v0 < 0) {
        ThrowResult(result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError)
                        .with_code("ERR_OUT_OF_RANGE")
                        .with_message("The value of \"n\" is out of range. It must be >= 0. Received " + std::to_string(v0)));
        return;
    }

    hr = JSTrigger(args).setMaxListeners(v0, v1);

    // the trigger table is what the JS surface of EventEmitter and of every
    // native emitter is built from (events.cpp replaces the class method table),
    // so the chaining return lives here: the emitter itself
    CHECK_ARGUMENT();
    args.GetReturnValue().Set(args.This());
}

void JSTrigger::s_getMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG(v8::Local<v8::Value>, 0, v8::Local<v8::Value>());

    hr = JSTrigger(args).getMaxListeners(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_get_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_defaultMaxListeners(vr);

    METHOD_RETURN();
}

void JSTrigger::s_set_defaultMaxListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG(int32_t, 0);

    hr = set_defaultMaxListeners(v0);

    METHOD_VOID();
}

void JSTrigger::s_listeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<v8::Local<v8::Function>> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG(v8::Local<v8::Value>, 0);

    hr = JSTrigger(args).listeners(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_rawListeners(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<v8::Local<v8::Function>> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG(v8::Local<v8::Value>, 0);

    hr = JSTrigger(args).rawListeners(v0, vr);

    METHOD_RETURN();
}

void JSTrigger::s_listenerCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG(v8::Local<v8::Value>, 0);

    hr = JSTrigger(args).listenerCount(v0, vr);

    METHOD_OVER(2, 2);

    ARG(v8::Local<v8::Value>, 0);
    ARG(v8::Local<v8::Value>, 1);

    v8::Isolate* isolate = args.GetIsolate();
    v8::Local<v8::Object> o = v0->ToObject(isolate->GetCurrentContext()).FromMaybe(v8::Local<v8::Object>());
    if (o.IsEmpty()) {
        hr = result_t::type_mismatch();
        break;
    }

    hr = JSTrigger(isolate, o).listenerCount(v1, vr);

    METHOD_RETURN();
}

void JSTrigger::s_emit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(-1, 1);

    ARG(v8::Local<v8::Value>, 0);
    ARG_LIST(1);

    hr = JSTrigger(args).emit(v0, v1, vr);

    METHOD_RETURN();
}

void JSTrigger::s_eventNames(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<std::variant<exlib::string, int64_t>> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = JSTrigger(args).eventNames(vr);

    METHOD_RETURN();
}

// ---- events.once() helpers ----

static bool helper_should_stop(Isolate* isolate)
{
    return !isolate || isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating();
}

static bool helper_get_data(const v8::FunctionCallbackInfo<v8::Value>& args,
    Isolate*& isolate, v8::Local<v8::Object>& data, v8::Local<v8::Context>& context)
{
    isolate = Isolate::current(args);
    if (helper_should_stop(isolate))
        return false;

    v8::Local<v8::Value> raw = args.Data();
    if (raw.IsEmpty() || !raw->IsObject())
        return false;

    data = raw.As<v8::Object>();
    context = isolate->context();
    return true;
}

static v8::Local<v8::Value> helper_get_prop(Isolate* isolate, v8::Local<v8::Object> data,
    v8::Local<v8::Context> context, const char* key)
{
    if (helper_should_stop(isolate))
        return v8::Local<v8::Value>();

    return JSValue(data->Get(context, isolate->NewString(key)));
}

static bool helper_get_resolver(Isolate* isolate, v8::Local<v8::Object> data,
    v8::Local<v8::Context> context, v8::Local<v8::Promise::Resolver>& resolver)
{
    v8::Local<v8::Value> value = helper_get_prop(isolate, data, context, "resolver");
    if (value.IsEmpty())
        return false;

    resolver = value.As<v8::Promise::Resolver>();
    return !resolver.IsEmpty();
}

static bool helper_new_resolver(Isolate* isolate, v8::Local<v8::Context> context,
    v8::Local<v8::Promise::Resolver>& resolver)
{
    if (helper_should_stop(isolate))
        return false;

    resolver = v8::Promise::Resolver::New(context).FromMaybe(v8::Local<v8::Promise::Resolver>());
    return !resolver.IsEmpty();
}

static bool helper_get_array(Isolate* isolate, v8::Local<v8::Object> data,
    v8::Local<v8::Context> context, const char* key, v8::Local<v8::Array>& array)
{
    v8::Local<v8::Value> value = helper_get_prop(isolate, data, context, key);
    if (value.IsEmpty() || !value->IsArray())
        return false;

    array = value.As<v8::Array>();
    return true;
}

static bool helper_get_function(Isolate* isolate, v8::Local<v8::Object> data,
    v8::Local<v8::Context> context, const char* key, v8::Local<v8::Function>& fn)
{
    v8::Local<v8::Value> value = helper_get_prop(isolate, data, context, key);
    if (value.IsEmpty() || !value->IsFunction())
        return false;

    fn = value.As<v8::Function>();
    return true;
}

static bool helper_get_object(Isolate* isolate, v8::Local<v8::Object> data,
    v8::Local<v8::Context> context, const char* key, v8::Local<v8::Object>& object)
{
    v8::Local<v8::Value> value = helper_get_prop(isolate, data, context, key);
    if (value.IsEmpty() || !value->IsObject())
        return false;

    object = value.As<v8::Object>();
    return true;
}

static void helper_resolve_pending_promise(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    if (helper_should_stop(isolate))
        return;

    v8::Local<v8::Value> data = args.Data();
    if (data.IsEmpty())
        return;

    v8::Local<v8::Promise::Resolver> resolver = data.As<v8::Promise::Resolver>();
    if (resolver.IsEmpty())
        return;

    resolver->Resolve(isolate->context(), args[0]).IsJust();
}

static void helper_reject_pending_promise(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    if (helper_should_stop(isolate))
        return;

    v8::Local<v8::Value> data = args.Data();
    if (data.IsEmpty())
        return;

    v8::Local<v8::Promise::Resolver> resolver = data.As<v8::Promise::Resolver>();
    if (resolver.IsEmpty())
        return;

    resolver->Reject(isolate->context(), args[0]).IsJust();
}

static void helper_reject_dead_iterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate;
    v8::Local<v8::Object> data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, isolate, data, context))
        return;

    v8::Local<v8::Value> err = helper_get_prop(isolate, data, context, "error");
    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_new_resolver(isolate, context, resolver))
        return;

    resolver->Reject(context, err.IsEmpty() ? v8::Undefined(isolate->m_isolate).As<v8::Value>() : err).IsJust();
    args.GetReturnValue().Set(resolver->GetPromise());
}

static void helper_return_dead_iterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    if (helper_should_stop(isolate))
        return;

    v8::Local<v8::Object> done = v8::Object::New(isolate->m_isolate);
    done->Set(isolate->context(), isolate->NewString("value"), v8::Undefined(isolate->m_isolate)).IsJust();
    done->Set(isolate->context(), isolate->NewString("done"), v8::True(isolate->m_isolate)).IsJust();

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_new_resolver(isolate, isolate->context(), resolver))
        return;

    resolver->Resolve(isolate->context(), done).IsJust();
    args.GetReturnValue().Set(resolver->GetPromise());
}

void JSTrigger::_once_event_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_get_resolver(_isolate, _data, context, resolver))
        return;

    // Remove error listener if present
    v8::Local<v8::Function> errLis;
    v8::Local<v8::Object> emitter;
    if (helper_get_function(_isolate, _data, context, "errorListener", errLis)
        && helper_get_object(_isolate, _data, context, "emitter", emitter)) {
        v8::Local<v8::Object> retVal;
        JSTrigger(_isolate->m_isolate, emitter).off(_isolate->NewString("error"), errLis, retVal);
    }

    // Resolve with args array
    v8::Local<v8::Array> result = v8::Array::New(_isolate->m_isolate, args.Length());
    for (int32_t i = 0; i < args.Length(); i++)
        result->Set(context, i, args[i]).IsJust();

    resolver->Resolve(context, result).IsJust();
}

void JSTrigger::_once_error_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_get_resolver(_isolate, _data, context, resolver))
        return;

    // Remove event listener
    v8::Local<v8::Function> evLis;
    v8::Local<v8::Object> emitter;
    v8::Local<v8::Value> evName = helper_get_prop(_isolate, _data, context, "event");

    if (!evName.IsEmpty() && helper_get_function(_isolate, _data, context, "eventListener", evLis)
        && helper_get_object(_isolate, _data, context, "emitter", emitter)) {
        v8::Local<v8::Object> retVal;
        JSTrigger(_isolate->m_isolate, emitter).off(evName, evLis, retVal);
    }

    v8::Local<v8::Value> err = args.Length() > 0
        ? args[0]
        : v8::Undefined(_isolate->m_isolate).As<v8::Value>();
    resolver->Reject(context, err).IsJust();
}

v8::Local<v8::Value> JSTrigger::_make_abort_error(Isolate* _isolate)
{
    v8::Local<v8::Context> context = _isolate->context();
    v8::Local<v8::Value> err = v8::Exception::Error(_isolate->NewString("The operation was aborted"));
    err.As<v8::Object>()->Set(context, _isolate->NewString("name"), _isolate->NewString("AbortError")).IsJust();
    err.As<v8::Object>()->Set(context, _isolate->NewString("code"), _isolate->NewString("ABORT_ERR")).IsJust();
    return err;
}

void JSTrigger::_once_abort_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_get_resolver(_isolate, _data, context, resolver))
        return;

    v8::Local<v8::Object> emitter;
    v8::Local<v8::Value> evName = helper_get_prop(_isolate, _data, context, "event");

    if (!evName.IsEmpty() && helper_get_object(_isolate, _data, context, "emitter", emitter)) {
        JSTrigger t(_isolate->m_isolate, emitter);
        v8::Local<v8::Object> retVal;

        v8::Local<v8::Function> evLis;
        if (helper_get_function(_isolate, _data, context, "eventListener", evLis))
            t.off(evName, evLis, retVal);

        v8::Local<v8::Function> errLis;
        if (helper_get_function(_isolate, _data, context, "errorListener", errLis))
            t.off(_isolate->NewString("error"), errLis, retVal);
    }

    resolver->Reject(context, _make_abort_error(_isolate)).IsJust();
}

// ---- events.on() helpers ----
// State keys on data object: emitter, event, unconsumedEvents (Array), unconsumedPromises (Array),
//   error, finished (Boolean), closeEvents (Array)

void JSTrigger::_on_event_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Array> unconsumedPromises;
    v8::Local<v8::Array> unconsumedEvents;
    if (!helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises)
        || !helper_get_array(_isolate, _data, context, "unconsumedEvents", unconsumedEvents))
        return;

    // Check if kFirstEventParam is set - yield first arg directly instead of args array
    v8::Local<v8::Value> firstEventParam = JSValue(_data->Get(context, _isolate->NewString("firstEventParam")));
    bool useFirstParam = !firstEventParam.IsEmpty() && firstEventParam->IsTrue();

    // Build value: either args[0] (if firstEventParam) or args array
    v8::Local<v8::Value> value;
    if (useFirstParam && args.Length() > 0) {
        value = args[0];
    } else {
        v8::Local<v8::Array> argsArr = v8::Array::New(_isolate->m_isolate, args.Length());
        for (int32_t i = 0; i < args.Length(); i++)
            argsArr->Set(context, i, args[i]).IsJust();
        value = argsArr;
    }

    uint32_t pLen = unconsumedPromises->Length();
    if (pLen > 0) {
        // Shift first promise
        v8::Local<v8::Object> p = JSValue(unconsumedPromises->Get(context, 0)).As<v8::Object>();
        for (uint32_t i = 0; i < pLen - 1; i++)
            unconsumedPromises->Set(context, i, JSValue(unconsumedPromises->Get(context, i + 1))).IsJust();
        unconsumedPromises->Delete(context, pLen - 1).IsJust();
        unconsumedPromises->Set(context, _isolate->NewString("length"),
                              v8::Integer::New(_isolate->m_isolate, pLen - 1))
            .IsJust();

        // Create { value, done: false }
        v8::Local<v8::Object> iterResult = v8::Object::New(_isolate->m_isolate);
        iterResult->Set(context, _isolate->NewString("value"), value).IsJust();
        iterResult->Set(context, _isolate->NewString("done"), v8::False(_isolate->m_isolate)).IsJust();

        v8::Local<v8::Function> resolve = JSValue(p->Get(context, _isolate->NewString("resolve"))).As<v8::Function>();
        v8::Local<v8::Value> argv[] = { iterResult };
        resolve->Call(context, v8::Undefined(_isolate->m_isolate), 1, argv).IsEmpty();
    } else {
        // Push to unconsumedEvents
        uint32_t eLen = unconsumedEvents->Length();
        unconsumedEvents->Set(context, eLen, value).IsJust();
    }
}

void JSTrigger::_on_cleanup(Isolate* _isolate, v8::Local<v8::Object> _data)
{
    if (helper_should_stop(_isolate) || _data.IsEmpty())
        return;

    v8::Local<v8::Context> context = _isolate->context();
    v8::Local<v8::Object> emitter;
    if (!helper_get_object(_isolate, _data, context, "emitter", emitter))
        return;

    v8::Local<v8::Object> retVal;
    JSTrigger t(_isolate->m_isolate, emitter);

    v8::Local<v8::Function> evHandler;
    // Use evName directly as v8::Value to support Symbol event names
    v8::Local<v8::Value> evName = helper_get_prop(_isolate, _data, context, "event");

    if (!evName.IsEmpty() && helper_get_function(_isolate, _data, context, "eventHandler", evHandler))
        t.off(evName, evHandler, retVal);

    v8::Local<v8::Function> errHandler;
    if (helper_get_function(_isolate, _data, context, "errorHandler", errHandler))
        t.off(_isolate->NewString("error"), errHandler, retVal);

    v8::Local<v8::Array> closeArr;
    if (helper_get_array(_isolate, _data, context, "closeEvents", closeArr)) {
        v8::Local<v8::Function> closeHandler;
        if (helper_get_function(_isolate, _data, context, "closeHandler", closeHandler)) {
            for (uint32_t i = 0; i < closeArr->Length(); i++) {
                v8::Local<v8::Value> cev = JSValue(closeArr->Get(context, i));
                if (!cev.IsEmpty())
                    t.off(cev, closeHandler, retVal);
            }
        }
    }
}

void JSTrigger::_on_error_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Value> err = args.Length() > 0
        ? args[0]
        : v8::Undefined(_isolate->m_isolate).As<v8::Value>();

    _data->Set(context, _isolate->NewString("error"), err).IsJust();

    v8::Local<v8::Array> unconsumedPromises;
    if (!helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises))
        return;
    uint32_t pLen = unconsumedPromises->Length();
    if (pLen > 0) {
        v8::Local<v8::Object> p = JSValue(unconsumedPromises->Get(context, 0)).As<v8::Object>();
        for (uint32_t i = 0; i < pLen - 1; i++)
            unconsumedPromises->Set(context, i, JSValue(unconsumedPromises->Get(context, i + 1))).IsJust();
        unconsumedPromises->Delete(context, pLen - 1).IsJust();
        unconsumedPromises->Set(context, _isolate->NewString("length"),
                              v8::Integer::New(_isolate->m_isolate, pLen - 1))
            .IsJust();

        v8::Local<v8::Function> reject = JSValue(p->Get(context, _isolate->NewString("reject"))).As<v8::Function>();
        v8::Local<v8::Value> argv[] = { err };
        reject->Call(context, v8::Undefined(_isolate->m_isolate), 1, argv).IsEmpty();
    }

    _on_cleanup(_isolate, _data);
}

void JSTrigger::_on_close_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    _data->Set(context, _isolate->NewString("finished"), v8::True(_isolate->m_isolate)).IsJust();

    v8::Local<v8::Array> unconsumedPromises;
    if (!helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises))
        return;
    uint32_t pLen = unconsumedPromises->Length();
    if (pLen > 0) {
        v8::Local<v8::Object> p = JSValue(unconsumedPromises->Get(context, 0)).As<v8::Object>();
        for (uint32_t i = 0; i < pLen - 1; i++)
            unconsumedPromises->Set(context, i, JSValue(unconsumedPromises->Get(context, i + 1))).IsJust();
        unconsumedPromises->Delete(context, pLen - 1).IsJust();
        unconsumedPromises->Set(context, _isolate->NewString("length"),
                              v8::Integer::New(_isolate->m_isolate, pLen - 1))
            .IsJust();

        v8::Local<v8::Object> doneResult = v8::Object::New(_isolate->m_isolate);
        doneResult->Set(context, _isolate->NewString("value"), v8::Undefined(_isolate->m_isolate)).IsJust();
        doneResult->Set(context, _isolate->NewString("done"), v8::True(_isolate->m_isolate)).IsJust();

        v8::Local<v8::Function> resolve = JSValue(p->Get(context, _isolate->NewString("resolve"))).As<v8::Function>();
        v8::Local<v8::Value> argv[] = { doneResult };
        resolve->Call(context, v8::Undefined(_isolate->m_isolate), 1, argv).IsEmpty();
    }

    _on_cleanup(_isolate, _data);
}

// ---- events.addAbortListener helpers ----

void JSTrigger::_disposeAbortListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Object> sig;
    v8::Local<v8::Function> lis;
    if (helper_get_object(_isolate, _data, context, "signal", sig)
        && helper_get_function(_isolate, _data, context, "listener", lis)) {
        v8::Local<v8::Object> retVal;
        JSTrigger(args.GetIsolate(), sig).off(_isolate->NewString("abort"), lis, retVal);
    }
}

void JSTrigger::s_addAbortListener(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate = Isolate::current(args);
    v8::Local<v8::Context> context = _isolate->context();

    if (args.Length() < 2) {
        ThrowResult(result_t(CALL_E_BADPARAMCOUNT));
        return;
    }

    if (!args[0]->IsObject()) {
        ThrowResult(result_t::type_mismatch());
        return;
    }

    if (!args[1]->IsFunction()) {
        ThrowResult(result_t::type_mismatch());
        return;
    }

    v8::Local<v8::Object> signal = args[0].As<v8::Object>();
    v8::Local<v8::Function> listener = args[1].As<v8::Function>();
    v8::Local<v8::Object> retVal;

    // Check signal.aborted
    v8::Local<v8::Value> aborted = JSValue(signal->Get(context, _isolate->NewString("aborted")));

    if (!aborted.IsEmpty() && aborted->IsTrue()) {
        // If already aborted, call listener synchronously
        listener->Call(context, v8::Undefined(_isolate->m_isolate), 0, nullptr).IsEmpty();
    } else {
        // signal.once('abort', listener)
        JSTrigger(_isolate->m_isolate, signal).once(_isolate->NewString("abort"), listener, retVal);
    }

    // Create disposable: { [Symbol.dispose]() { signal.off('abort', listener) } }
    v8::Local<v8::Object> _data = v8::Object::New(_isolate->m_isolate);
    _data->Set(context, _isolate->NewString("signal"), signal).IsJust();
    _data->Set(context, _isolate->NewString("listener"), listener).IsJust();

    v8::Local<v8::Function> disposeFn = _isolate->NewFunction("_disposeAbortListener",
        _disposeAbortListener, _data);

    v8::Local<v8::Object> result = v8::Object::New(_isolate->m_isolate);
    result->SetPrototype(context, v8::Null(_isolate->m_isolate)).FromMaybe(false);
    result->Set(context, v8::Symbol::GetDispose(_isolate->m_isolate), disposeFn).FromMaybe(false);

    args.GetReturnValue().Set(result);
}

void JSTrigger::_add_signal_listener(Isolate* _isolate, v8::Local<v8::Object> sigObj,
    v8::Local<v8::Function> cb)
{
    v8::Local<v8::Context> context = _isolate->context();
    v8::Local<v8::Value> addEvFn = JSValue(sigObj->Get(context, _isolate->NewString("addEventListener")));
    if (!addEvFn.IsEmpty() && addEvFn->IsFunction()) {
        v8::Local<v8::Object> opts = v8::Object::New(_isolate->m_isolate);
        opts->Set(context, _isolate->NewString("once"), v8::True(_isolate->m_isolate)).IsJust();
        v8::Local<v8::Value> argv[3] = { _isolate->NewString("abort"), cb, opts };
        addEvFn.As<v8::Function>()->Call(context, sigObj, 3, argv).IsEmpty();
    }
}

void JSTrigger::s_once_static(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate = Isolate::current(args);
    v8::Local<v8::Context> context = _isolate->context();

    if (args.Length() < 2) {
        ThrowResult(result_t(CALL_E_BADPARAMCOUNT));
        return;
    }
    if (!args[0]->IsObject()) {
        ThrowResult(result_t::type_mismatch());
        return;
    }

    v8::Local<v8::Object> emitter = args[0].As<v8::Object>();
    exlib::string event;
    result_t hr = GetArgumentValue(_isolate, args[1], event, true);
    if (hr.failed()) {
        ThrowResult(hr);
        return;
    }

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_new_resolver(_isolate, context, resolver)) {
        ThrowResult(result_t(CALL_E_INTERNAL));
        return;
    }

    // Shared data for event callback
    v8::Local<v8::Object> evData = v8::Object::New(_isolate->m_isolate);
    evData->Set(context, _isolate->NewString("resolver"), resolver).IsJust();
    evData->Set(context, _isolate->NewString("emitter"), emitter).IsJust();
    evData->Set(context, _isolate->NewString("event"), _isolate->NewString(event)).IsJust();

    v8::Local<v8::Function> eventListener = _isolate->NewFunction("_once_event_cb", _once_event_cb, evData);

    // error listener (unless event IS 'error')
    v8::Local<v8::Function> errorListener;
    if (event != "error") {
        v8::Local<v8::Object> errData = v8::Object::New(_isolate->m_isolate);
        errData->Set(context, _isolate->NewString("resolver"), resolver).IsJust();
        errData->Set(context, _isolate->NewString("emitter"), emitter).IsJust();
        errData->Set(context, _isolate->NewString("event"), _isolate->NewString(event)).IsJust();
        errData->Set(context, _isolate->NewString("eventListener"), eventListener).IsJust();

        errorListener = _isolate->NewFunction("_once_error_cb", _once_error_cb, errData);
        evData->Set(context, _isolate->NewString("errorListener"), errorListener).IsJust();

        v8::Local<v8::Object> retVal;
        JSTrigger(_isolate->m_isolate, emitter).once(_isolate->NewString("error"), errorListener, retVal);
    }

    v8::Local<v8::Object> retVal;
    JSTrigger(_isolate->m_isolate, emitter).once(_isolate->NewString(event), eventListener, retVal);

    // Handle options.signal
    if (args.Length() > 2 && args[2]->IsObject()) {
        v8::Local<v8::Object> options = args[2].As<v8::Object>();
        v8::Local<v8::Value> signal = JSValue(options->Get(context, _isolate->NewString("signal")));

        if (!signal.IsEmpty() && signal->IsObject()) {
            v8::Local<v8::Object> sigObj = signal.As<v8::Object>();
            v8::Local<v8::Value> aborted = JSValue(sigObj->Get(context, _isolate->NewString("aborted")));

            if (!aborted.IsEmpty() && aborted->IsTrue()) {
                JSTrigger t(_isolate->m_isolate, emitter);
                t.off(_isolate->NewString(event), eventListener, retVal);
                if (!errorListener.IsEmpty())
                    t.off(_isolate->NewString("error"), errorListener, retVal);
                resolver->Reject(context, _make_abort_error(_isolate)).IsJust();
            } else {
                v8::Local<v8::Object> abortData = v8::Object::New(_isolate->m_isolate);
                abortData->Set(context, _isolate->NewString("resolver"), resolver).IsJust();
                abortData->Set(context, _isolate->NewString("emitter"), emitter).IsJust();
                abortData->Set(context, _isolate->NewString("event"), _isolate->NewString(event)).IsJust();
                abortData->Set(context, _isolate->NewString("eventListener"), eventListener).IsJust();
                if (!errorListener.IsEmpty())
                    abortData->Set(context, _isolate->NewString("errorListener"), errorListener).IsJust();

                v8::Local<v8::Function> abortCb = _isolate->NewFunction("_once_abort_cb", _once_abort_cb, abortData);
                _add_signal_listener(_isolate, sigObj, abortCb);
            }
        }
    }

    args.GetReturnValue().Set(resolver->GetPromise());
}

// ---- events.on() iterator method callbacks ----

void JSTrigger::_on_next_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Array> unconsumedEvents;
    v8::Local<v8::Array> unconsumedPromises;
    if (!helper_get_array(_isolate, _data, context, "unconsumedEvents", unconsumedEvents)
        || !helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises))
        return;

    // If there are buffered events, return immediately
    if (unconsumedEvents->Length() > 0) {
        v8::Local<v8::Value> val = JSValue(unconsumedEvents->Get(context, 0));
        uint32_t eLen = unconsumedEvents->Length();
        for (uint32_t i = 0; i < eLen - 1; i++)
            unconsumedEvents->Set(context, i, JSValue(unconsumedEvents->Get(context, i + 1))).IsJust();
        unconsumedEvents->Delete(context, eLen - 1).IsJust();
        unconsumedEvents->Set(context, _isolate->NewString("length"),
                            v8::Integer::New(_isolate->m_isolate, eLen - 1))
            .IsJust();

        v8::Local<v8::Object> r = v8::Object::New(_isolate->m_isolate);
        r->Set(context, _isolate->NewString("value"), val).IsJust();
        r->Set(context, _isolate->NewString("done"), v8::False(_isolate->m_isolate)).IsJust();

        v8::Local<v8::Promise::Resolver> resolver;
        if (!helper_new_resolver(_isolate, context, resolver))
            return;
        resolver->Resolve(context, r).IsJust();
        args.GetReturnValue().Set(resolver->GetPromise());
        return;
    }

    // Check error
    v8::Local<v8::Value> error = JSValue(_data->Get(context, _isolate->NewString("error")));
    if (!error.IsEmpty() && !error->IsUndefined()) {
        _data->Set(context, _isolate->NewString("error"), v8::Undefined(_isolate->m_isolate)).IsJust();
        v8::Local<v8::Promise::Resolver> resolver;
        if (!helper_new_resolver(_isolate, context, resolver))
            return;
        resolver->Reject(context, error).IsJust();
        args.GetReturnValue().Set(resolver->GetPromise());
        return;
    }

    // Check finished
    v8::Local<v8::Value> finished = JSValue(_data->Get(context, _isolate->NewString("finished")));
    if (!finished.IsEmpty() && finished->IsTrue()) {
        v8::Local<v8::Object> r = v8::Object::New(_isolate->m_isolate);
        r->Set(context, _isolate->NewString("value"), v8::Undefined(_isolate->m_isolate)).IsJust();
        r->Set(context, _isolate->NewString("done"), v8::True(_isolate->m_isolate)).IsJust();

        v8::Local<v8::Promise::Resolver> resolver;
        if (!helper_new_resolver(_isolate, context, resolver))
            return;
        resolver->Resolve(context, r).IsJust();
        args.GetReturnValue().Set(resolver->GetPromise());
        return;
    }

    // No data available, push to pending promises
    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_new_resolver(_isolate, context, resolver))
        return;
    v8::Local<v8::Object> entry = v8::Object::New(_isolate->m_isolate);
    entry->Set(context, _isolate->NewString("resolve"),
             _isolate->NewFunction("_resolve", helper_resolve_pending_promise, resolver))
        .IsJust();
    entry->Set(context, _isolate->NewString("reject"),
             _isolate->NewFunction("_reject", helper_reject_pending_promise, resolver))
        .IsJust();

    uint32_t pLen = unconsumedPromises->Length();
    unconsumedPromises->Set(context, pLen, entry).IsJust();

    args.GetReturnValue().Set(resolver->GetPromise());
}

void JSTrigger::_on_return_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    _on_cleanup(_isolate, _data);
    _data->Set(context, _isolate->NewString("finished"), v8::True(_isolate->m_isolate)).IsJust();

    // Resolve all pending promises with done
    v8::Local<v8::Object> doneResult = v8::Object::New(_isolate->m_isolate);
    doneResult->Set(context, _isolate->NewString("value"), v8::Undefined(_isolate->m_isolate)).IsJust();
    doneResult->Set(context, _isolate->NewString("done"), v8::True(_isolate->m_isolate)).IsJust();

    v8::Local<v8::Array> unconsumedPromises;
    if (!helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises))
        return;
    for (uint32_t i = 0; i < unconsumedPromises->Length(); i++) {
        v8::Local<v8::Object> p = JSValue(unconsumedPromises->Get(context, i)).As<v8::Object>();
        v8::Local<v8::Function> resolve = JSValue(p->Get(context, _isolate->NewString("resolve"))).As<v8::Function>();
        v8::Local<v8::Value> argv[] = { doneResult };
        resolve->Call(context, v8::Undefined(_isolate->m_isolate), 1, argv).IsEmpty();
    }
    unconsumedPromises->Set(context, _isolate->NewString("length"),
                          v8::Integer::New(_isolate->m_isolate, 0))
        .IsJust();

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_new_resolver(_isolate, context, resolver))
        return;
    resolver->Resolve(context, doneResult).IsJust();
    args.GetReturnValue().Set(resolver->GetPromise());
}

void JSTrigger::_on_throw_cb(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate;
    v8::Local<v8::Object> _data;
    v8::Local<v8::Context> context;
    if (!helper_get_data(args, _isolate, _data, context))
        return;

    v8::Local<v8::Value> err = args.Length() > 0
        ? args[0]
        : v8::Undefined(_isolate->m_isolate).As<v8::Value>();

    _on_cleanup(_isolate, _data);
    _data->Set(context, _isolate->NewString("error"), err).IsJust();

    // Reject all pending promises
    v8::Local<v8::Array> unconsumedPromises;
    if (!helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises))
        return;
    for (uint32_t i = 0; i < unconsumedPromises->Length(); i++) {
        v8::Local<v8::Object> p = JSValue(unconsumedPromises->Get(context, i)).As<v8::Object>();
        v8::Local<v8::Function> reject = JSValue(p->Get(context, _isolate->NewString("reject"))).As<v8::Function>();
        v8::Local<v8::Value> argv[] = { err };
        reject->Call(context, v8::Undefined(_isolate->m_isolate), 1, argv).IsEmpty();
    }
    unconsumedPromises->Set(context, _isolate->NewString("length"),
                          v8::Integer::New(_isolate->m_isolate, 0))
        .IsJust();

    v8::Local<v8::Promise::Resolver> resolver;
    if (!helper_new_resolver(_isolate, context, resolver))
        return;
    resolver->Reject(context, err).IsJust();
    args.GetReturnValue().Set(resolver->GetPromise());
}

void JSTrigger::s_on_static(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* _isolate = Isolate::current(args);
    v8::Local<v8::Context> context = _isolate->context();

    if (args.Length() < 2) {
        ThrowResult(result_t(CALL_E_BADPARAMCOUNT));
        return;
    }
    if (!args[0]->IsObject()) {
        ThrowResult(result_t::type_mismatch());
        return;
    }

    v8::Local<v8::Object> emitter = args[0].As<v8::Object>();
    exlib::string event;
    result_t hr = GetArgumentValue(_isolate, args[1], event, true);
    if (hr.failed()) {
        ThrowResult(hr);
        return;
    }

    // State object shared by all callbacks
    v8::Local<v8::Object> state = v8::Object::New(_isolate->m_isolate);
    state->Set(context, _isolate->NewString("emitter"), emitter).IsJust();
    state->Set(context, _isolate->NewString("event"), _isolate->NewString(event)).IsJust();
    state->Set(context, _isolate->NewString("unconsumedEvents"), v8::Array::New(_isolate->m_isolate)).IsJust();
    state->Set(context, _isolate->NewString("unconsumedPromises"), v8::Array::New(_isolate->m_isolate)).IsJust();
    state->Set(context, _isolate->NewString("finished"), v8::False(_isolate->m_isolate)).IsJust();

    // Create handler functions
    v8::Local<v8::Function> eventHandler = _isolate->NewFunction("_on_event_cb", _on_event_cb, state);
    v8::Local<v8::Function> errorHandler = _isolate->NewFunction("_on_error_cb", _on_error_cb, state);
    v8::Local<v8::Function> closeHandler = _isolate->NewFunction("_on_close_cb", _on_close_cb, state);

    state->Set(context, _isolate->NewString("eventHandler"), eventHandler).IsJust();
    state->Set(context, _isolate->NewString("errorHandler"), errorHandler).IsJust();
    state->Set(context, _isolate->NewString("closeHandler"), closeHandler).IsJust();

    // Register event listeners
    v8::Local<v8::Object> retVal;
    JSTrigger t(_isolate->m_isolate, emitter);
    t.on(_isolate->NewString(event), eventHandler, retVal);
    t.on(_isolate->NewString("error"), errorHandler, retVal);

    // Handle options
    if (args.Length() > 2 && args[2]->IsObject()) {
        v8::Local<v8::Object> options = args[2].As<v8::Object>();

        // Check for Symbol-keyed kFirstEventParam option
        v8::Local<v8::Array> ownProps = options->GetOwnPropertyNames(context,
                                                   static_cast<v8::PropertyFilter>(v8::PropertyFilter::ALL_PROPERTIES),
                                                   v8::KeyConversionMode::kKeepNumbers)
                                            .FromMaybe(v8::Local<v8::Array>());
        if (!ownProps.IsEmpty()) {
            for (uint32_t i = 0; i < ownProps->Length(); i++) {
                v8::Local<v8::Value> key = JSValue(ownProps->Get(context, i));
                if (!key.IsEmpty() && key->IsSymbol()) {
                    v8::Local<v8::Symbol> sym = key.As<v8::Symbol>();
                    v8::Local<v8::Value> desc = sym->Description(_isolate->m_isolate);
                    if (!desc.IsEmpty() && desc->IsString()) {
                        v8::String::Utf8Value descStr(_isolate->m_isolate, desc);
                        if (strcmp(*descStr, "nodejs.kFirstEventParam") == 0) {
                            v8::Local<v8::Value> val = JSValue(options->Get(context, sym));
                            if (!val.IsEmpty() && val->IsTrue()) {
                                state->Set(context, _isolate->NewString("firstEventParam"),
                                         v8::True(_isolate->m_isolate))
                                    .IsJust();
                            }
                        }
                    }
                }
            }
        }

        // options.close - array of event names that end iteration
        v8::Local<v8::Value> closeVal = JSValue(options->Get(context, _isolate->NewString("close")));
        if (!closeVal.IsEmpty() && closeVal->IsArray()) {
            v8::Local<v8::Array> closeArr = closeVal.As<v8::Array>();
            state->Set(context, _isolate->NewString("closeEvents"), closeArr).IsJust();
            for (uint32_t i = 0; i < closeArr->Length(); i++) {
                exlib::string cev;
                GetArgumentValue(_isolate, JSValue(closeArr->Get(context, i)), cev, true);
                t.on(_isolate->NewString(cev), closeHandler, retVal);
            }
        }

        // options.signal
        v8::Local<v8::Value> signal = JSValue(options->Get(context, _isolate->NewString("signal")));
        if (!signal.IsEmpty() && signal->IsObject()) {
            v8::Local<v8::Object> sigObj = signal.As<v8::Object>();
            v8::Local<v8::Value> aborted = JSValue(sigObj->Get(context, _isolate->NewString("aborted")));

            if (!aborted.IsEmpty() && aborted->IsTrue()) {
                _on_cleanup(_isolate, state);
                v8::Local<v8::Value> err = _make_abort_error(_isolate);

                // Return a dead async iterator
                v8::Local<v8::Object> iter = v8::Object::New(_isolate->m_isolate);
                v8::Local<v8::Object> errData = v8::Object::New(_isolate->m_isolate);
                errData->Set(context, _isolate->NewString("error"), err).IsJust();

                iter->Set(context, v8::Symbol::GetAsyncIterator(_isolate->m_isolate),
                        _isolate->NewFunction("asyncIterator", [](const v8::FunctionCallbackInfo<v8::Value>& a) {
                            a.GetReturnValue().Set(a.This());
                        }))
                    .IsJust();
                iter->Set(context, _isolate->NewString("next"),
                        _isolate->NewFunction("next", helper_reject_dead_iterator, errData))
                    .IsJust();
                iter->Set(context, _isolate->NewString("return"),
                        _isolate->NewFunction("return", helper_return_dead_iterator))
                    .IsJust();

                args.GetReturnValue().Set(iter);
                return;
            } else {
                v8::Local<v8::Function> abortCb = _isolate->NewFunction("_on_abort", [](const v8::FunctionCallbackInfo<v8::Value>& a) {
                        Isolate* iso;
                        v8::Local<v8::Object> d;
                        v8::Local<v8::Context> context;
                        if (!helper_get_data(a, iso, d, context))
                            return;
                        _on_error_cb_invoke(iso, d, _make_abort_error(iso)); }, state);
                _add_signal_listener(_isolate, sigObj, abortCb);
            }
        }
    }

    // Build async iterator object
    v8::Local<v8::Object> iter = v8::Object::New(_isolate->m_isolate);
    iter->Set(context, v8::Symbol::GetAsyncIterator(_isolate->m_isolate),
            _isolate->NewFunction("asyncIterator", [](const v8::FunctionCallbackInfo<v8::Value>& a) {
                a.GetReturnValue().Set(a.This());
            }))
        .IsJust();
    iter->Set(context, _isolate->NewString("next"),
            _isolate->NewFunction("next", _on_next_cb, state))
        .IsJust();
    iter->Set(context, _isolate->NewString("return"),
            _isolate->NewFunction("return", _on_return_cb, state))
        .IsJust();
    iter->Set(context, _isolate->NewString("throw"),
            _isolate->NewFunction("throw", _on_throw_cb, state))
        .IsJust();

    args.GetReturnValue().Set(iter);
}

// Helper for signal abort triggering error from outside a FunctionCallbackInfo
void JSTrigger::_on_error_cb_invoke(Isolate* _isolate, v8::Local<v8::Object> _data, v8::Local<v8::Value> err)
{
    if (helper_should_stop(_isolate) || _data.IsEmpty())
        return;

    v8::Local<v8::Context> context = _isolate->context();

    _data->Set(context, _isolate->NewString("error"), err).IsJust();

    v8::Local<v8::Array> unconsumedPromises;
    if (!helper_get_array(_isolate, _data, context, "unconsumedPromises", unconsumedPromises))
        return;
    uint32_t pLen = unconsumedPromises->Length();
    if (pLen > 0) {
        v8::Local<v8::Object> p = JSValue(unconsumedPromises->Get(context, 0)).As<v8::Object>();
        for (uint32_t i = 0; i < pLen - 1; i++)
            unconsumedPromises->Set(context, i, JSValue(unconsumedPromises->Get(context, i + 1))).IsJust();
        unconsumedPromises->Delete(context, pLen - 1).IsJust();
        unconsumedPromises->Set(context, _isolate->NewString("length"),
                              v8::Integer::New(_isolate->m_isolate, pLen - 1))
            .IsJust();

        v8::Local<v8::Function> reject = JSValue(p->Get(context, _isolate->NewString("reject"))).As<v8::Function>();
        v8::Local<v8::Value> argv[] = { err };
        reject->Call(context, v8::Undefined(_isolate->m_isolate), 1, argv).IsEmpty();
    }

    _on_cleanup(_isolate, _data);
}

}
