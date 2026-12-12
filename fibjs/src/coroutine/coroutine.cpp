/*
 * coroutine.cpp
 *
 *  Created on: Apr 9, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/coroutine.h"
#include "Event.h"
#include "ifs/os.h"
#include "Fiber.h"
#include <vector>

namespace fibjs {

DECLARE_MODULE(coroutine);

extern int32_t g_spareFibers;

result_t coroutine_base::start(v8::Local<v8::Function> func, OptArgs args,
    obj_ptr<Fiber_base>& retVal)
{
    return JSFiber::New(func, args, retVal);
}

class _parallels {
private:
    result_t _worker()
    {
        v8::Local<v8::Array> datas = m_datas.Get(m_isolate->m_isolate);
        v8::Local<v8::Function> func = m_func.Get(m_isolate->m_isolate);
        v8::Local<v8::Array> retVal = m_retVal.Get(m_isolate->m_isolate);
        v8::Local<v8::Context> context = m_isolate->context();

        while (m_pos < m_count) {
            if (m_isolate->is_terminating() || m_isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(m_isolate->m_isolate);
            JSFiber::EnterJsScope s;
            v8::Local<v8::Value> v;
            int32_t pos = m_pos;

            // Restore async context for AsyncLocalStorage propagation
            if (!m_async_ctx.IsEmpty())
                s->m_async_ctx.Reset(m_isolate->m_isolate, m_async_ctx.Get(m_isolate->m_isolate));

            m_pos++;
            if (func.IsEmpty()) {
                v8::Local<v8::Function> func1 = JSValue(datas->Get(context, pos)).As<v8::Function>();
                if (!func1.IsEmpty())
                    v = func1->Call(context, s->wrap(), 0, NULL).FromMaybe(v8::Local<v8::Value>());
            } else {
                JSValue a = datas->Get(context, pos);
                v = func->Call(context, s->wrap(), 1, &a).FromMaybe(v8::Local<v8::Value>());
            }

            if (!v.IsEmpty())
                retVal->Set(context, pos, handle_scope.Escape(v)).IsJust();
            else
                m_error = true;
        }

        m_fibers--;
        if (m_fibers == 0)
            m_event->set();

        return result_t();
    }

    result_t run(v8::Local<v8::Array>& retVal)
    {
        int32_t i;

        retVal = v8::Array::New(m_isolate->m_isolate, m_count);
        m_retVal.Reset(m_isolate->m_isolate, retVal);

        m_event = new Event();
        m_error = false;
        m_pos = 0;
        JSFiber* current = JSFiber::current();

        // Capture async context for AsyncLocalStorage propagation
        if (current && !current->m_async_ctx.IsEmpty())
            m_async_ctx.Reset(m_isolate->m_isolate, current->m_async_ctx.Get(m_isolate->m_isolate));

        for (i = 0; i < m_fibers; i++)
            m_isolate->sync([this]() {
                _worker();
            });

        METHOD_NAME("coroutine.parallel");
        m_event->ac_wait();

        m_datas.Reset();
        m_func.Reset();
        m_retVal.Reset();
        m_async_ctx.Reset();

        return m_error ? result_t(CALL_E_INTERNAL) : result_t();
    }

public:
    result_t run(v8::Local<v8::Array> funcs, v8::Local<v8::Array>& retVal, int32_t fibers = -1)
    {
        m_isolate = Isolate::current(funcs);
        v8::Local<v8::Context> context = m_isolate->context();
        int32_t i;

        m_count = funcs->Length();
        if (m_count == 0) {
            retVal = v8::Array::New(m_isolate->m_isolate, 0);
            return result_t();
        }

        m_fibers = (fibers > 0 && fibers < m_count) ? fibers : m_count;

        for (i = 0; i < m_count; i++) {
            JSValue v = funcs->Get(context, i);
            if (v.IsEmpty() || !v->IsFunction())
                return result_t::invalid_arg();
        }

        m_datas.Reset(m_isolate->m_isolate, funcs);

        return run(retVal);
    }

    result_t run(v8::Local<v8::Array> datas, v8::Local<v8::Function> func,
        v8::Local<v8::Array>& retVal, int32_t fibers = -1)
    {
        m_isolate = Isolate::current(datas);

        m_count = datas->Length();
        if (m_count == 0) {
            retVal = v8::Array::New(m_isolate->m_isolate, 0);
            return result_t();
        }

        m_fibers = (fibers > 0 && fibers < m_count) ? fibers : m_count;

        m_datas.Reset(m_isolate->m_isolate, datas);
        m_func.Reset(m_isolate->m_isolate, func);

        return run(retVal);
    }

public:
    Isolate* m_isolate;
    int32_t m_count, m_fibers, m_pos;
    v8::Global<v8::Array> m_datas;
    v8::Global<v8::Function> m_func;
    v8::Global<v8::Array> m_retVal;
    v8::Global<v8::Value> m_async_ctx;  // Captured async context for AsyncLocalStorage
    obj_ptr<Event> m_event;
    bool m_error;
};

result_t coroutine_base::parallel(v8::Local<v8::Array> funcs, int32_t fibers,
    v8::Local<v8::Array>& retVal)
{
    _parallels _p;
    return _p.run(funcs, retVal, fibers);
}

result_t coroutine_base::parallel(OptArgs funcs, v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    int32_t num = funcs.Length();
    v8::Local<v8::Array> _funcs = v8::Array::New(isolate->m_isolate, num);
    int32_t i;
    v8::Local<v8::Context> context = isolate->context();

    for (i = 0; i < num; i++)
        _funcs->Set(context, i, funcs[i]).IsJust();

    return parallel(_funcs, -1, retVal);
}

result_t coroutine_base::parallel(v8::Local<v8::Array> datas, v8::Local<v8::Function> func,
    int32_t fibers, v8::Local<v8::Array>& retVal)
{
    _parallels _p;
    return _p.run(datas, func, retVal, fibers);
}

result_t coroutine_base::parallel(v8::Local<v8::Function> func, int32_t num,
    int32_t fibers, v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current(func);
    v8::Local<v8::Array> datas = v8::Array::New(isolate->m_isolate, num);
    int32_t i;
    v8::Local<v8::Context> context = isolate->context();

    for (i = 0; i < num; i++)
        datas->Set(context, i, v8::Int32::New(isolate->m_isolate, i)).IsJust();

    _parallels _p;
    return _p.run(datas, func, retVal, fibers);
}

result_t coroutine_base::current(obj_ptr<Fiber_base>& retVal)
{
    JSFiber* fb = JSFiber::current();

    if (!fb)
        return result_t::return_null();

    // Keep the JS wrapper of the running fiber alive for as long as the fiber
    // object lives: object_base holds it weakly, so without this a GC between
    // two calls would drop it and JS properties set on the fiber object would
    // silently disappear (test/coroutine_test.js: "do not recycle fiber objects
    // during gc").  Pin it here, on first JS-visible use, instead of on every
    // job like EnterJsScope used to do.
    fb->pin_wrapper();

    retVal = fb;

    return result_t();
}

result_t coroutine_base::sleep(int32_t ms, AsyncHandle ac)
{
    class AcyncSleep : public exlib::Task_base {
    public:
        AcyncSleep(AsyncHandle ac, Isolate* isolate)
            : m_ac(std::move(ac))
            , m_isolate(isolate)
        {
            // The synced caller parks on the timer deadline and runs no
            // JavaScript, so terminate()'s interrupt is never delivered to it.
            // The isolate cancels the deadline on teardown; the task then
            // completes the wait through the normal resume path.
            m_isolate->addSleepTask(this);
        }

    public:
        // exlib::Task_base
        virtual void resume()
        {
            m_isolate->removeSleepTask(this);
            m_ac.post(result_t());
            delete this;
        }

    private:
        AsyncHandle m_ac;
        Isolate* m_isolate;
    };

    if (ac.isSync())
        return result_t::nosync();

    exlib::Fiber::sleep(ms, new AcyncSleep(std::move(ac), Isolate::current()));
    return result_t::pending();
}

result_t coroutine_base::get_fibers(std::vector<obj_ptr<Fiber_base>>& retVal)
{
    Isolate* isolate = Isolate::current();
    exlib::linkitem* p = isolate->m_fibers.head();

    while (p) {
        retVal.push_back(Fiber_base::getInstance(JSValue(((JSFiber*)p)->wrap())));
        p = p->m_next;
    }

    return result_t();
}

result_t coroutine_base::get_spareFibers(int32_t& retVal)
{
    retVal = g_spareFibers;
    return result_t();
}

result_t coroutine_base::set_spareFibers(int32_t newVal)
{
    g_spareFibers = newVal;
    return result_t();
}

result_t coroutine_base::get_vmid(int32_t& retVal)
{
    Isolate* isolate = Isolate::current();

    retVal = isolate->m_id;
    return result_t();
}

}
