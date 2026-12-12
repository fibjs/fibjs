/*
 * Timer.h
 *
 *  Created on: Sun 14, 2016
 *      Author: lion
 */

#pragma once

#include "ifs/Timer.h"
#include "Fiber.h"
#include <vector>

namespace fibjs {

#define TIMEOUT_MAX 2147483647 // 2^31-1

class Timer : public Timer_base,
              public exlib::Task_base {
public:
    Timer(int32_t timeout = 0, bool repeat = false)
        : m_timeout(timeout)
        , m_repeat(repeat)
        , m_cancel(0)
    {
        Ref();
    }

public:
    // Timer_base
    virtual result_t stop()
    {
        return clear();
    }

    virtual result_t ref(obj_ptr<Timer_base>& retVal)
    {
        return result_t();
    }

    virtual result_t unref(obj_ptr<Timer_base>& retVal)
    {
        return result_t();
    }

    virtual result_t clear()
    {
        if (m_cancel.CompareAndSwap(0, 1) == 0)
            exlib::Fiber::cancel_sleep(this);

        return result_t();
    }

    virtual result_t get_stopped(bool& retVal)
    {
        retVal = m_cancel != 0;
        return result_t();
    }

public:
    // exlib::Task_base
    virtual void resume()
    {
        async([this]() {
            callback();
        });
    }

    void sleep()
    {
        if (m_timeout > 0)
            exlib::Fiber::sleep(m_timeout, this);
        else
            resume();
    }

    bool is_stopped()
    {
        return m_cancel != 0;
    }

public:
    virtual void on_timer()
    {
    }

    virtual void on_clean()
    {
    }

protected:
    result_t callback()
    {
        if (!m_cancel) {
            on_timer();

            if (m_repeat && !m_cancel)
                sleep();
            else {
                m_cancel = 1;
                on_clean();
                Unref();
            }
        } else {
            on_clean();
            Unref();
        }

        return result_t();
    }

    static result_t _callback(Timer* pThis)
    {
        return pThis->callback();
    }

private:
    int32_t m_timeout;
    bool m_repeat;
    exlib::atomic m_cancel;
};

class JSTimer : public Timer {
public:
    JSTimer(v8::Local<v8::Function> callback, OptArgs& args, int32_t timeout = 0,
        bool repeat = false, bool hr = false)
        : Timer(timeout, repeat)
        , m_hr(hr)
    {
        Isolate* isolate = holder();

        int32_t nArgCount = args.Length();
        m_argv.resize(nArgCount);
        for (int i = 0; i < nArgCount; i++)
            m_argv[i].Reset(isolate->m_isolate, args[i]);

        isolate_ref();

        m_callback.Reset(isolate->m_isolate, callback);

        // Capture current async context for AsyncLocalStorage propagation
        JSFiber* fb = JSFiber::current();
        if (fb && !fb->m_async_ctx.IsEmpty())
            m_async_ctx.Reset(isolate->m_isolate, fb->m_async_ctx.Get(isolate->m_isolate));
    }

protected:
    JSTimer(int32_t timeout = 0, bool repeat = false, bool hr = false)
        : Timer(timeout, repeat)
        , m_hr(hr)
    {
        isolate_ref();
    }

private:
    std::atomic_bool m_activityEnded { false };

    // Ends the timer transaction exactly once.  Runs on clear/on_clean/DTOR;
    // cancel_sleep() may skip on_clean, and a timer that is never cleaned up
    // must not leave the isolate active forever.
    void end_activity()
    {
        if (!m_activityEnded.exchange(true)) {
            isolate_keepalive_unref();
            isolate_unref();
        }
    }

public:
    ~JSTimer()
    {
        end_activity();
    }

    virtual result_t clear()
    {
        result_t hr = Timer::clear();
        end_activity();
        return hr;
    }

public:
    virtual void resume()
    {
        Isolate* isolate = holder();

        if (isolate->is_terminating()) {
            // Teardown: the deadline fired while the isolate is going away. Do
            // not run the JavaScript callback, and do not release this timer's
            // v8::Global handles here - this is the exlib timer thread, V8
            // belongs to a JS thread. stop(), called by the teardown on a JS
            // thread, did that (on_clean()). clear() ends the activity so the
            // teardown is not held up, and Unref() drops the reference this
            // task owns - the task is gone after this resume(), so this is the
            // last touch the timer thread has on the timer.
            clear();
            Unref();
            return;
        }

        if (is_stopped())
            m_hr = false;

        if (m_hr)
            isolate->RequestInterrupt(_InterruptCallback, this);
        else
            isolate->sync([this]() {
                callback();
            });
    }

    static void _InterruptCallback(v8::Isolate* isolate, void* data)
    {
        _callback((JSTimer*)data);
    }

public:
    // Timer_base
    virtual result_t ref(obj_ptr<Timer_base>& retVal)
    {
        // A timer whose transaction ended (it fired, was cleared, or a teardown
        // stopped it) has no handle left: there is nothing a keepalive could
        // keep alive, and the completed transaction never runs its end again -
        // the entry would strand the isolate forever. Node treats ref() on a
        // finished timer as a no-op, so do the same.
        if (!m_activityEnded)
            isolate_keepalive_ref();

        retVal = this;
        return result_t();
    }

    virtual result_t unref(obj_ptr<Timer_base>& retVal)
    {
        isolate_keepalive_unref();
        retVal = this;
        return result_t();
    }

    // Teardown runs stop() on a JS thread - the isolate's own for a terminate or
    // an exit from inside, the parent's when an idle worker is reclaimed - so
    // this is where the JavaScript handles are released, where V8 belongs. The
    // timer thread never touches them (see resume()), and on_clean() is
    // idempotent, so a deadline that still fires afterwards reaches the same
    // settled state.
    virtual result_t stop() override
    {
        result_t hr = Timer::stop();
        on_clean();
        return hr;
    }

public:
    virtual void on_js_timer()
    {
        Isolate* isolate = holder();
        if (isolate->is_terminating()) {
            clear();
            return;
        }

        v8::Local<v8::Function> callback = m_callback.Get(isolate->m_isolate);
        std::vector<v8::Local<v8::Value>> argv;

        // Restore async context for AsyncLocalStorage propagation
        JSFiber* fb = JSFiber::current();
        v8::Global<v8::Value> savedCtx;
        if (fb) {
            if (!fb->m_async_ctx.IsEmpty())
                savedCtx.Reset(isolate->m_isolate, fb->m_async_ctx.Get(isolate->m_isolate));
            if (!m_async_ctx.IsEmpty())
                fb->m_async_ctx.Reset(isolate->m_isolate, m_async_ctx.Get(isolate->m_isolate));
            else
                fb->m_async_ctx.Reset();
        }

        int32_t nArgCount = (int32_t)m_argv.size();
        argv.resize(nArgCount);
        for (int i = 0; i < nArgCount; i++)
            argv[i] = m_argv[i].Get(isolate->m_isolate);

        if (!callback.IsEmpty()) {
            // NOTE: prefer the callback's own creation context (it may belong to
            // a sandbox/vm context), falling back to this isolate's context.
            v8::Local<v8::Context> callback_context;
            if (!callback->GetCreationContext().ToLocal(&callback_context))
                callback_context = isolate->context();

            callback->Call(callback_context, wrap(), (int32_t)argv.size(), argv.data()).IsEmpty();
        }

        // Restore previous async context
        if (fb) {
            if (!savedCtx.IsEmpty())
                fb->m_async_ctx.Reset(isolate->m_isolate, savedCtx.Get(isolate->m_isolate));
            else
                fb->m_async_ctx.Reset();
        }
    }

    virtual void on_timer()
    {
        if (m_hr)
            on_js_timer();
        else {
            JSFiber::EnterJsScope s;
            on_js_timer();
        }
    }

    virtual void on_clean()
    {
        m_callback.Reset();
        m_async_ctx.Reset();

        // The callback never runs again, so its arguments are dead weight - and
        // they must go here: the timer thread drops this task's last reference
        // (see resume()), so the destructor may run there, where releasing a
        // v8::Global is not allowed. After this the object owns no V8 handle.
        m_argv.resize(0);

        end_activity();
    }

private:
    bool m_hr;
    QuickArray<v8::Global<v8::Value>> m_argv;
    v8::Global<v8::Function> m_callback;
    v8::Global<v8::Value> m_async_ctx;  // Captured async context for AsyncLocalStorage
};

class TimeoutScope {
private:
    class FuncTimer : public JSTimer {
    public:
        FuncTimer(JSFiber* fiber, int32_t timeout)
            : JSTimer(timeout, false, true)
            , m_fiber(fiber)
        {
        }

    public:
        virtual void on_js_timer()
        {
            m_fiber->m_termed = true;
            if (JSFiber::current() == m_fiber)
                m_fiber->holder()->m_isolate->TerminateExecution();
        }

    private:
        obj_ptr<JSFiber> m_fiber;
    };

public:
    TimeoutScope(double timeout)
        : m_isolate(Isolate::current())
        , this_fiber(JSFiber::current())
    {
        if (timeout < 1 || timeout > TIMEOUT_MAX)
            timeout = 1;

        m_timer = new FuncTimer(this_fiber, (int32_t)timeout);
        m_timer->sleep();
    }

    result_t result(result_t hr = result_t())
    {
        m_timer->clear();

        if (this_fiber->m_termed) {
            this_fiber->m_termed = false;
            m_isolate->m_isolate->CancelTerminateExecution();
            return result_t::timeout();
        }

        return hr;
    }

public:
    Isolate* m_isolate;
    obj_ptr<JSFiber> this_fiber;
    obj_ptr<JSTimer> m_timer;
};
}
