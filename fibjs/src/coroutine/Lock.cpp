/*
 * Locker.cpp
 *
 *  Created on: Apr 25, 2012
 *      Author: lion
 */

#include "object.h"
#include "Lock.h"

namespace fibjs {

// Named, not a lambda at the call site: removeWait() matches an entry by
// (wake, ctx) and two identical lambda expressions are two different functions
// (see Isolate::WaitEntry).
//
// The context is the waiting unit, not the locker: Locker hands ownership over
// in unlock(), so the only safe way to complete this wait from another thread is
// to take the waiter out of the queue (Locker::abort) - which needs to name it.
struct LockWait {
    exlib::Locker* lock;
    exlib::Task_base* task;
};

static void wake_lock(void* ctx)
{
    LockWait* wait = (LockWait*)ctx;

    wait->lock->abort(wait->task);
}

result_t Lock_base::_new(obj_ptr<Lock_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new Lock();

    return result_t();
}

result_t Lock::acquire(bool blocking, bool& retVal, AsyncHandle ac)
{
    // 受控同步快路径（C 类例外，见审计报告 §3-C）：锁能立即到手（或调用方
    // 不要求阻塞）时没有异步工作，直接在 sync 相位返回；只有真正需要阻塞
    // 等待才进 async 相位。
    if (m_lock.trylock()) {
        retVal = true;
        return result_t();
    }

    if (!blocking) {
        retVal = false;
        return result_t();
    }

    if (ac.isSync()) {
        // See Event::wait: cache the isolate before the async phase moves to a
        // pool thread, where no isolate is current.
        holder();
        return result_t::nosync();
    }

    // The waiter is parked in Locker::lock() and runs no JavaScript, so a
    // teardown has to complete the wait; see Isolate::WaitEntry.
    Isolate* isolate = holder();
    LockWait wait { &m_lock, exlib::Thread_base::current() };

    if (!isolate) {
        m_lock.lock();
    } else if (!isolate->addWait({ wake_lock, "lock", &wait })) {
        // See Event::wait: the isolate is past its wake round, so this wait would
        // never be completed. It also cannot be "completed" like a latch - an
        // aborted wait is never handed the lock - so report the abort.
        retVal = false;
        return result_t::abort();
    } else {
        m_lock.lock();
        isolate->removeWait({ wake_lock, "lock", &wait });
    }

    // lock() returning is not ownership: it also returns when the wait was
    // aborted, and an aborted wait is never handed the lock.
    if (!m_lock.owned()) {
        retVal = false;
        return result_t::abort();
    }

    retVal = true;
    return result_t();
}

result_t Lock::release()
{
    m_lock.unlock();
    return result_t();
}

result_t Lock::count(int32_t& retVal)
{
    retVal = m_lock.count();
    return result_t();
}
}
