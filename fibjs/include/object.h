/***************************************************************************
 *   Copyright (C) 2012 by Leo Hoo                                         *
 *   lion@9465.net                                                         *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "utils.h"
#include "ClassInfo.h"
#include "Runtime.h"
#include "AsyncCall.h"

#undef min
#undef max

#ifdef _WIN32
// ucrt maps `environ` onto _environ/__p__environ with a macro (seen with
// Windows SDK 10.0.26100), so any identifier named `environ` - such as the
// WASI parameter in the generated idl headers - is rewritten into a function
// type. Include <stdlib.h> first so its include guard keeps later, indirect
// inclusions from defining the macro again.
#include <stdlib.h>
#undef environ
#endif

namespace fibjs {

class EventEmitter_base;
class EventListenerOptions;
using EventListenerOptionsUnion = std::variant<obj_ptr<EventListenerOptions>, bool>;

#include "object_async.inl"

#define JSOBJECT_JSVALUE 1
#define JSOBJECT_JSHANDLE 2

class object_base : public obj_base {
public:
    object_base()
        : m_isolate(NULL)
        , m_isJSObject(0)
        , m_handle_linked(false)
        , m_nExtMemory(sizeof(object_base) * 2)
        , m_nExtMemoryDelay(0)
    {
        if (g_track_native_object) {
            m_in_trace = true;
            object_base::class_info().RefClass();
        }
    }

    virtual ~object_base()
    {
        clear_handle();
        release_isolate_state();

        if (m_in_trace)
            object_base::class_info().UnrefClass();
    }

public:
    bool m_in_trace = false;

public:
    virtual void Unref()
    {
        if (internalUnref() == 0)
            onRefsZero(false);
    }

    virtual void Delete()
    {
        delete this;
    }

protected:
    // Called when the last reference is released.  `from_handle` is true when
    // the release came from the JS wrapper's weak callback (the wrapper is
    // already gone, so the object is deleted directly).  Subclasses that share
    // raw peer pointers across threads can override this to detach under their
    // own locks before calling finishRefsZero().
    virtual void onRefsZero(bool from_handle)
    {
        finishRefsZero(from_handle);
    }

    void finishRefsZero(bool from_handle)
    {
        if (!from_handle && m_isJSObject) {
            ex_assert(!m_weak.m_inlist);

            Isolate* isolate = m_isolate;

            isolate->m_weakLock.lock();
            isolate->m_weak.putTail(&m_weak);
            isolate->m_weakLock.unlock();
        } else
            Delete();
    }

public:
    virtual result_t stop()
    {
        return result_t();
    }

private:
    exlib::linkitem m_weak;

public:
    virtual bool enterTask(exlib::Task_base* current)
    {
        return m_lock.lock(current);
    }

    virtual void enter()
    {
        if (!m_lock.trylock()) {
            Isolate::LeaveJsScope _rt(holder());
            m_lock.lock();
        }
    }

    virtual void leave(exlib::Task_base* current = NULL)
    {
        m_lock.unlock(current);
    }

    exlib::Locker m_lock;

private:
    v8::Global<v8::Object> handle_;

public:
    static void gc_delete(exlib::linkitem* node)
    {
        object_base* pThis = NULL;
        pThis = (object_base*)((char*)node
            - ((char*)&pThis->m_weak - (char*)0));

        pThis->Delete();
    }

private:
    friend class Isolate;

    Isolate* m_isolate;
    int32_t m_isJSObject;
    // Registered in Isolate::m_handleObjects (protected by m_handleLock).
    exlib::linkitem m_handle_link;
    bool m_handle_linked;

public:
    Isolate* holder(Isolate* _isolate = NULL)
    {
        Isolate* isolate = m_isolate;

        if (isolate)
            return isolate;

        return m_isolate = _isolate ? _isolate : Isolate::current();
    }

    Isolate* get_holder()
    {
        return m_isolate;
    }

    const char* typeName()
    {
        return Classinfo().name();
    }

    void setJSObject()
    {
        m_isJSObject |= JSOBJECT_JSVALUE;
        holder();

        ex_assert(m_isolate != 0);
    }

private:
    void clear_handle()
    {
        Isolate* isolate = m_isolate;

        if (isolate)
            isolate->unregisterHandleObject(this);

        if (m_isJSObject & JSOBJECT_JSHANDLE) {
            m_isJSObject &= ~JSOBJECT_JSHANDLE;

            if (isolate) {
                v8::Isolate* v8_isolate = isolate->m_isolate;

                if (v8_isolate) {
                    handle_.ClearWeak();
                    handle_.Reset();
                    v8_isolate->AdjustAmountOfExternalAllocatedMemory(-m_nExtMemory);
                }
                // v8_isolate == nullptr: the isolate was disposed and
                // detach_v8() already reset the handle while V8 was alive.
                // Nothing may call into V8 here.
            }

            if (internalUnref() == 0)
                onRefsZero(true);
        }
    }

public:
    // Called by Isolate::dispose_v8() while V8 is still alive: drop the JS
    // wrapper's global handle and the ref it owns. The isolate is already
    // stopped, so the destructor path is exactly clear_handle().
    void detach_v8()
    {
        clear_handle();
    }

    static void WeakCallback(const v8::WeakCallbackInfo<object_base>& data)
    {
        ex_assert(!data.GetParameter()->handle_.IsEmpty());
        data.GetParameter()->clear_handle();
    }

public:
    virtual v8::Local<v8::Object> wrap(Isolate* isolate, v8::Local<v8::Object> o = v8::Local<v8::Object>());
    v8::Local<v8::Object> wrap(v8::Local<v8::Object> o = v8::Local<v8::Object>())
    {
        return wrap(o.IsEmpty() ? Isolate::current() : Isolate::current(o), o);
    }
    static void* unwrap(v8::Local<v8::Value> o);

    bool hasJSHandle() const
    {
        return (m_isJSObject & JSOBJECT_JSHANDLE) != 0;
    }

    void safe_release()
    {
        if (m_isolate)
            m_isolate->sync([this]() {
                delete this;
            });
        else
            delete this;
    }

public:
    class scope {
    public:
        scope(object_base* pInst)
            : m_pInst(pInst)
        {
            m_pInst->enter();
        }

        ~scope()
        {
            m_pInst->leave();
        }

    private:
        object_base* m_pInst;
    };

public:
    // Event
    result_t on(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    result_t on(EventMap& map, v8::Local<v8::Object>& retVal);
    result_t addEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, EventListenerOptionsUnion options, v8::Local<v8::Object>& retVal);
    result_t prependListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    result_t prependListener(EventMap& map, v8::Local<v8::Object>& retVal);
    result_t once(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    result_t once(EventMap& map, v8::Local<v8::Object>& retVal);
    result_t prependOnceListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    result_t prependOnceListener(EventMap& map, v8::Local<v8::Object>& retVal);
    result_t off(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, v8::Local<v8::Object>& retVal);
    result_t off(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal);
    result_t off(EventMap& map, v8::Local<v8::Object>& retVal);
    result_t removeEventListener(v8::Local<v8::Value> ev, v8::Local<v8::Function> func, EventListenerOptionsUnion options, v8::Local<v8::Object>& retVal);
    result_t removeAllListeners(v8::Local<v8::Value> ev, v8::Local<v8::Object>& retVal);
    result_t removeAllListeners(v8::Local<v8::Array> evs, v8::Local<v8::Object>& retVal);
    result_t setMaxListeners(int32_t n, v8::Local<v8::Value> event, obj_ptr<EventEmitter_base>& retVal);
    result_t getMaxListeners(v8::Local<v8::Value> event, int32_t& retVal);
    result_t setListener(exlib::string ev, v8::Local<v8::Function> func);
    result_t getListener(exlib::string ev, v8::Local<v8::Function>& func);
    result_t listeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal);
    result_t rawListeners(v8::Local<v8::Value> ev, std::vector<v8::Local<v8::Function>>& retVal);
    result_t listenerCount(v8::Local<v8::Value> ev, int32_t& retVal);
    result_t listenerCount(v8::Local<v8::Value> o, v8::Local<v8::Value> ev, int32_t& retVal);
    result_t emit(v8::Local<v8::Value> ev, OptArgs args, bool& retVal);
    // Canonical native event API: emit() is synchronous; post() is async
    // native/Variant delivery; post_js() snapshots JS Values on the owning JS
    // thread for async delivery.
    result_t emit(exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount, bool& retVal);
    result_t post(exlib::string ev, Variant* args = NULL, int32_t argCount = 0);
    result_t post(exlib::string ev, Variant arg);
    // Internal-delivery hook used by EventScope: on_done runs on the owning JS
    // thread after the posted event is dispatched or skipped, before the task
    // is released. cancelled, when provided, is polled on the JS thread before
    // dispatch so a cancelled scope can skip queued events.
    result_t post(exlib::string ev, Variant* args, int32_t argCount,
        std::function<void()> on_done, std::function<bool()> cancelled = nullptr);
    result_t post_js(exlib::string ev, v8::Local<v8::Value>* args, int32_t argCount);
    result_t post_error(result_t err, bool only_if_listened = false);
    result_t post_error(result_t err, std::function<void(object_base*)> before,
        bool only_if_listened = false);
    result_t post_error(result_t err, std::function<void(object_base*)> before,
        bool only_if_listened, std::function<void()> on_done,
        std::function<bool()> cancelled = nullptr);
    result_t eventNames(std::vector<std::variant<exlib::string, int64_t>>& retVal);

    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
    {
        return result_t();
    }

    virtual result_t onEventEmit(exlib::string ev)
    {
        return result_t();
    }

    // 异步投递事件的「投递前再确认」：post() 是异步的（内部在事件队列里真正
    // 执行），期间对象状态可能已经变化。返回 false 则丢弃本次投递。默认不干预。
    virtual bool canEmit(exlib::string ev)
    {
        return true;
    }

    void extMemory(int32_t ext)
    {
        if (handle_.IsEmpty())
            m_nExtMemory += ext;
        else {
            ext += m_nExtMemoryDelay;
            m_nExtMemoryDelay = 0;

            if (ext != 0) {
                Isolate* isolate = m_isolate;

                if (isolate && isolate->m_isolate && Runtime::is_current(isolate)) {
                    isolate->m_isolate->AdjustAmountOfExternalAllocatedMemory(ext);
                    m_nExtMemory += ext;
                } else
                    m_nExtMemoryDelay = ext;
            }
        }
    }

    void isolate_ref()
    {
        Isolate* isolate = holder();
        std::lock_guard<exlib::spinlock> lock(m_stateLock);

        if (m_activityCount++ == 0)
            isolate->activity_begin();

        sync_isolate_locked(isolate);
    }

    void isolate_unref()
    {
        Isolate* isolate = holder();
        std::lock_guard<exlib::spinlock> lock(m_stateLock);

        if (m_activityCount > 0) {
            if (--m_activityCount == 0) {
                isolate->activity_end();

                // A completed transaction releases the handle's explicit ref,
                // matching the previous single-holding semantics.  A closed
                // worker/socket must not keep the process alive merely because
                // .ref() was called earlier.  An idle .ref() (no activity) is
                // unaffected and lasts until .unref().
                m_keepalive = false;
            }
        }

        sync_isolate_locked(isolate);
    }

    // Node .ref()/.unref(): only the liveness contribution changes.  The
    // in-flight transaction (if any) stays registered so teardown can cancel
    // it; a later .ref() makes it count for liveness again without starting a
    // new transaction.
    void isolate_keepalive_ref()
    {
        Isolate* isolate = holder();
        std::lock_guard<exlib::spinlock> lock(m_stateLock);

        m_keepalive = true;
        m_unref = false;
        sync_isolate_locked(isolate);
    }

    void isolate_keepalive_unref()
    {
        Isolate* isolate = holder();
        std::lock_guard<exlib::spinlock> lock(m_stateLock);

        m_keepalive = false;
        m_unref = true;
        sync_isolate_locked(isolate);
    }

    // Diagnostics: the object is currently holding an isolate ref, i.e. it is
    // one of the resources that keep the process alive. An in-flight
    // transaction removed with .unref() is not live (the work may still be
    // pending; teardown finds it through the activity registry instead).
    bool is_live() const
    {
        return m_liveHeld;
    }

private:
    // Safety net for the teardown registry, run from the destructor before the
    // vtable is gone. An object can be destroyed while it still owns an
    // activity or keepalive entry (a path that forgot to unref, or a teardown
    // that deliberately drops the last reference). Leaving it in the registry
    // would leave a dangling pointer behind: the watchdog snapshot and
    // stopHoldingObjects() would then call typeName()/stop() on freed memory.
    //
    // Only the registry entry and the activity counter are settled here. The
    // isolate reference itself is deliberately NOT returned: Isolate::Unref()
    // may run the isolate's idle/exit path, and this destructor can run from a
    // GC epilogue or an event handler where re-entering that path is not safe
    // (measured: doing so makes the ws suite's listeners stop accepting). A
    // live reference that reaches here is an accounting bug, so the leak stays
    // visible in m_ref / the holder report instead of being repaired while the
    // object is being destroyed.
    void release_isolate_state()
    {
        Isolate* isolate = m_isolate;

        if (!isolate)
            return;

        int32_t activity = 0;

        {
            std::lock_guard<exlib::spinlock> lock(m_stateLock);

            if (m_activeHeld) {
                m_activeHeld = false;
                isolate->unregisterHoldingObject(this);
            }

            activity = m_activityCount;
            m_activityCount = 0;
            m_keepalive = false;
            m_unref = false;
            m_liveHeld = false;
        }

        if (activity > 0)
            isolate->activity_end();
    }

    // Caller holds m_stateLock.  Two independent transitions:
    //  - active: registered for teardown cancellation (activity or keepalive)
    //  - live: contributes to isolate/process liveness (keepalive, or an
    //    activity that has not been unref()ed)
    void sync_isolate_locked(Isolate* isolate)
    {
        bool active = m_activityCount > 0 || m_keepalive;

        if (active != m_activeHeld) {
            m_activeHeld = active;

            if (active)
                isolate->registerHoldingObject(this);
            else
                isolate->unregisterHoldingObject(this);
        }

        bool live = m_keepalive || (m_activityCount > 0 && !m_unref);

        if (live != m_liveHeld) {
            m_liveHeld = live;

            if (live)
                isolate->Ref();
            else
                isolate->Unref();
        }
    }
    v8::Local<v8::Array> GetHiddenList(const char* k, bool create = false,
        bool autoDelete = false);

private:
    int32_t m_nExtMemory;
    int32_t m_nExtMemoryDelay;
    // Written under m_stateLock only; m_liveHeld is also read without the lock
    // by the diagnostics snapshot (is_live()).
    bool m_keepalive = false;
    bool m_unref = false;
    bool m_activeHeld = false;
    std::atomic_bool m_liveHeld { false };
    int32_t m_activityCount = 0;
    exlib::spinlock m_stateLock;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<object_base>& retVal)
    {
        return result_t::type_mismatch();
    }

public:
    v8::Local<v8::Object> GetPrivateObject()
    {
        Isolate* isolate = holder();
        v8::Local<v8::Object> o = wrap(isolate);
        v8::Local<v8::Context> context = isolate->context();

        v8::Local<v8::Private> k = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("_private_object"));
        JSValue v = o->GetPrivate(context, k);

        if (v->IsObject())
            return v8::Local<v8::Object>::Cast(v);

        v8::Local<v8::Object> po = v8::Object::New(isolate->m_isolate);
        o->SetPrivate(context, k, po);
        return po;
    }

    v8::Local<v8::Value> GetPrivate(exlib::string key)
    {
        v8::Local<v8::Context> context = holder()->context();
        return JSValue(GetPrivateObject()->Get(context, holder()->NewString(key)));
    }

    // Symbol-aware overload: accepts any v8::Value as key (string or Symbol)
    v8::Local<v8::Value> GetPrivate(v8::Local<v8::Value> key)
    {
        v8::Local<v8::Context> context = holder()->context();
        v8::Local<v8::Object> po = GetPrivateObject();
        if (key->IsSymbol())
            return JSValue(po->Get(context, key.As<v8::Symbol>()));
        return JSValue(po->Get(context, key));
    }

    void SetPrivate(exlib::string key, v8::Local<v8::Value> value)
    {
        v8::Local<v8::Context> context = holder()->context();
        GetPrivateObject()->Set(context, holder()->NewString(key), value).IsJust();
    }

    // Symbol-aware overload: accepts any v8::Value as key (string or Symbol)
    void SetPrivate(v8::Local<v8::Value> key, v8::Local<v8::Value> value)
    {
        v8::Local<v8::Context> context = holder()->context();
        v8::Local<v8::Object> po = GetPrivateObject();
        if (key->IsSymbol())
            po->Set(context, key.As<v8::Symbol>(), value).IsJust();
        else
            po->Set(context, key, value).IsJust();
    }

    void DeletePrivate(exlib::string key)
    {
        v8::Local<v8::Context> context = holder()->context();
        GetPrivateObject()->Delete(context, holder()->NewString(key)).IsJust();
    }

    // Symbol-aware overload
    void DeletePrivate(v8::Local<v8::Value> key)
    {
        v8::Local<v8::Context> context = holder()->context();
        v8::Local<v8::Object> po = GetPrivateObject();
        if (key->IsSymbol())
            po->Delete(context, key.As<v8::Symbol>()).IsJust();
        else
            po->Delete(context, key).IsJust();
    }

public:
    virtual result_t equals(object_base* expected, bool& retVal)
    {
        retVal = expected == this;
        return result_t();
    }

    virtual result_t toString(exlib::string& retVal)
    {
        // a native object has no implicit string form: classes that can be
        // written as a string implement toString themselves, everything else
        // reports an error instead of turning into "[object Name]" and being
        // silently accepted where a string is expected
        exlib::string msg = Classinfo().name();
        msg.append(": the object can not be converted to string.");
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message(msg.c_str());
    }

    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
    {
        v8::Local<v8::Object> o = wrap(holder());
        v8::Local<v8::Object> o1 = v8::Object::New(holder()->m_isolate);

        extend(o, o1);
        retVal = o1;

        return result_t();
    }

    virtual result_t valueOf(v8::Local<v8::Value>& retVal)
    {
        retVal = wrap(holder());
        return result_t();
    }

    result_t unbind_dispose(obj_ptr<object_base>& retVal)
    {
        Isolate* isolate = holder();
        v8::Isolate* v8_isolate = isolate->m_isolate;

        if (m_isJSObject & JSOBJECT_JSHANDLE) {
            v8::Local<v8::Object> o = v8::Local<v8::Object>::New(v8_isolate, handle_);
            if (!o.IsEmpty())
                o->SetAlignedPointerInInternalField(0, 0);
        }

        clear_handle();

        isolate->m_weakLock.lock();
#ifdef DEBUG
        if (m_weak.m_inlist)
#endif
            isolate->m_weak.remove(&m_weak);
        isolate->m_weakLock.unlock();
        m_isolate = NULL;

        retVal = this;

        return result_t();
    }

public:
    static void block_set(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        // When called via prop_setter_wrapper (Data is ClassProperty External), the
        // instance is always native; readonly assignment is a silent no-op (sloppy mode).
        if (!args.Data().IsEmpty() && args.Data()->IsExternal())
            return;
        ThrowTypeError("Property is read-only.");
    }

    static v8::Intercepted i_IndexedSetter(uint32_t index,
        v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& info)
    {
        ThrowTypeError("Indexed Property is read-only.");

        return v8::Intercepted::kNo;
    }

    static v8::Intercepted i_NamedSetter(v8::Local<v8::Name> property,
        v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& info)
    {
        ThrowTypeError("Named Property is read-only.");

        return v8::Intercepted::kNo;
    }

    static v8::Intercepted i_NamedDeleter(
        v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& info)
    {
        ThrowTypeError("Named Property is read-only.");

        return v8::Intercepted::kNo;
    }

    //------------------------------------------------------------------
public:
    static ClassInfo& class_info();
    virtual ClassInfo& Classinfo()
    {
        return class_info();
    }

    static object_base* getInstance(object_base* o)
    {
        return o;
    }

    static object_base* getInstance(v8::Local<v8::Value> o)
    {
        return getInstance((object_base*)unwrap(o));
    }

private:
    static void s_toString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toJSON(const v8::FunctionCallbackInfo<v8::Value>& args);
};

class ValueHolder : public obj_base {
public:
    ValueHolder(v8::Local<v8::Object> v)
    {
        m_isolate = Isolate::current(v);
        m_v.Reset(m_isolate->m_isolate, v);
    }

    // Any value, not only an object: an AbortSignal keeps a custom abort
    // reason (which may be a primitive) alive here. Storing it on the JS
    // wrapper (its private object) loses it when the wrapper is collected
    // and the getter re-wraps the native object.
    ValueHolder(v8::Local<v8::Value> v, Isolate* isolate)
        : m_isolate(isolate)
    {
        m_v.Reset(m_isolate->m_isolate, v);
    }

public:
    virtual void Unref()
    {
        if (internalUnref() == 0)
            m_isolate->sync([this]() {
                delete this;
            });
    }

    v8::Local<v8::Value> value()
    {
        return m_v.Get(m_isolate->m_isolate);
    }

private:
    v8::Global<v8::Value> m_v;
    Isolate* m_isolate;
};

// Root an object's existing JS wrapper for as long as the returned holder is
// kept. The holder owns its own V8 Global and defers deletion back to the
// owning isolate, so the host object stays a plain native object.
inline obj_ptr<ValueHolder> create_wrapper_holder(object_base* obj)
{
    if (!obj->hasJSHandle())
        return nullptr;

    Isolate* isolate = obj->get_holder();
    if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
        return nullptr;

    v8::Local<v8::Object> o = obj->wrap(isolate);
    if (o.IsEmpty())
        return nullptr;

    return new ValueHolder(o, isolate);
}

class RootModule {
public:
    RootModule()
        : m_next(NULL)
    {
    }

public:
    void install()
    {
        if (!g_root)
            g_root = this;
        else
            g_last->m_next = this;

        g_last = this;
    }

public:
    virtual ClassInfo& class_info() = 0;

    virtual v8::Local<v8::Object> getModule(Isolate* isolate)
    {
        return class_info().getModule(isolate);
    }

    virtual const char* name()
    {
        return class_info().name();
    }

public:
    RootModule* m_next;
    static RootModule* g_root;
    static RootModule* g_last;
};

inline ClassInfo& object_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "toString", s_toString },
        { "toJSON", s_toJSON }
    };

    static ClassData s_cd = {
        "object", false, NULL, NULL, ARRAYSIZE(s_method), s_method
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void object_base::s_toString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(object_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->toString(vr);

    METHOD_RETURN();
}

inline void object_base::s_toJSON(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(object_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG(exlib::string, 0, "");

    hr = pInst->toJSON(v0, vr);

    METHOD_RETURN();
}
}

#ifdef _assert
#undef _assert
#endif

#include "SimpleObject.h"