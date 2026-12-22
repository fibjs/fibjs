/*
 * Http2Timer.h
 *
 * One-shot timer task shared by HTTP/2 session, stream and writer waits.
 */

#pragma once

#include "object.h"
#include "Fiber.h"

namespace fibjs {

// One-shot task resumed by the exlib timer thread.
//
// The timer does not arm itself in the constructor. Callers must hold an
// owning reference (e.g. obj_ptr) before calling arm(timeout_ms). arm() takes
// the timer-thread self-reference and posts the sleep token while holding
// m_lock; resume() acquires the same lock, so an immediate timeout
// (timeout_ms == 0) cannot run onTimeout()/Unref() until arm() has released
// the lock.
//
// arm() and cancel() are serialized by m_lock so an arm token always precedes
// the matching cancel token. Cancelling before arm() simply marks the timer
// cancelled; a later arm() then posts nothing and takes no self-reference.
class Http2Timer : public obj_base, public exlib::Task_base {
public:
    Http2Timer() = default;
    virtual ~Http2Timer() = default;

    void arm(int32_t timeout_ms)
    {
        m_lock.lock();
        if (!m_cancelled && !m_armed) {
            m_armed = true;
            Ref();
            exlib::Fiber::sleep(timeout_ms, this);
        }
        m_lock.unlock();
    }

    void cancel()
    {
        m_lock.lock();
        if (!m_cancelled) {
            m_cancelled = true;
            if (m_armed)
                exlib::Fiber::cancel_sleep(this);
        }
        m_lock.unlock();
    }

    virtual void resume() override
    {
        m_lock.lock();
        bool cancelled = m_cancelled;
        // The armed slot has been consumed (either by the deadline or by the
        // cancel token); a later cancel must not post another cancel token.
        m_armed = false;
        m_lock.unlock();

        if (!cancelled)
            onTimeout();
        Unref();
    }

protected:
    virtual void onTimeout() = 0;

private:
    exlib::spinlock m_lock;
    bool m_armed = false;
    bool m_cancelled = false;
};

} /* namespace fibjs */
