/*
 * Condition.cpp
 *
 *  Created on: Apr 25, 2012
 *      Author: lion
 */

#include "object.h"
#include "Condition.h"

namespace fibjs {

// Named, not a lambda at the call site: removeWait() matches an entry by
// (wake, ctx) and two identical lambda expressions are two different functions
// (see Isolate::WaitEntry).
static void wake_condition(void* ctx)
{
    // The waiter re-acquires the external lock on its way out of
    // CondVar::wait(), so a teardown notify reaches it only while that lock is
    // free - it is, because a wait releases it before parking. If another fiber
    // still owns the lock, the waiter parks on the lock instead; completing that
    // one needs an abortable Locker::lock() (see the plan, P8b).
    ((exlib::CondVar*)ctx)->notify_all();
}

result_t Condition_base::_new(obj_ptr<Condition_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new Condition();

    return result_t();
}

result_t Condition_base::_new(Lock_base* lock, obj_ptr<Condition_base>& retVal,
    v8::Local<v8::Object> This)
{
    retVal = new Condition(lock);

    return result_t();
}

result_t Condition::acquire(bool blocking, bool& retVal, AsyncHandle ac)
{
    return m_lockCond->acquire(blocking, retVal, std::move(ac));
}

result_t Condition::release()
{
    return m_lockCond->release();
}

result_t Condition::count(int32_t& retVal)
{
    retVal = m_cond.count();
    return result_t();
}

result_t Condition::wait(int32_t timeout, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // See Event::wait: cache the isolate before the async phase moves to a
        // pool thread, where no isolate is current.
        holder();
        return result_t::nosync();
    }

    // See Event::wait: the parked fiber executes no JavaScript, so a teardown has
    // to complete the wait. The JS side sees a spurious wakeup, which is what a
    // condition variable is allowed to report anyway.
    Isolate* isolate = holder();

    if (!isolate) {
        retVal = m_cond.wait(m_lockCond->m_lock, timeout);
        return result_t();
    }

    // See Event::wait: a refused registration means the isolate is gone, so the
    // wait completes without parking.
    if (!isolate->addWait({ wake_condition, "condition", &m_cond })) {
        retVal = false;
        return result_t();
    }

    retVal = m_cond.wait(m_lockCond->m_lock, timeout);
    isolate->removeWait({ wake_condition, "condition", &m_cond });

    return result_t();
}

result_t Condition::notify()
{
    result_t hr = m_lockCond->release();
    if (hr.failed())
        return hr;

    m_cond.notify_one();

    return result_t();
}

result_t Condition::notifyAll()
{
    result_t hr = m_lockCond->release();
    if (hr.failed())
        return hr;

    m_cond.notify_all();

    return result_t();
}
}
