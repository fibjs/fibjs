/*
 * Semaphore.cpp
 *
 *  Created on: Apr 25, 2012
 *      Author: lion
 */

#include "object.h"
#include "Semaph.h"

namespace fibjs {

// Named, not a lambda at the call site: removeWait() matches an entry by
// (wake, ctx) and two identical lambda expressions are two different functions
// (see Isolate::WaitEntry).
static void wake_semaphore(void* ctx)
{
    // A permit is the only way to complete the wait; the isolate is going away,
    // so the extra permit has no observer.
    ((exlib::Semaphore*)ctx)->post();
}

result_t Semaphore_base::_new(int32_t value, obj_ptr<Semaphore_base>& retVal,
    v8::Local<v8::Object> This)
{
    if (value < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("Semaphore value must be non-negative, received %d.", value).with_result(result_t::out_of_range());

    retVal = new Semaphore(value);

    return result_t();
}

result_t Semaphore::acquire(bool blocking, bool& retVal, AsyncHandle ac)
{
    if (!blocking) {
        retVal = m_sem.trywait();
        return result_t();
    }

    return wait(-1, retVal, std::move(ac));
}

result_t Semaphore::release()
{
    m_sem.post();

    return result_t();
}

result_t Semaphore::count(int32_t& retVal)
{
    retVal = m_sem.count();
    return result_t();
}

result_t Semaphore::wait(int32_t timeout, bool& retVal, AsyncHandle ac)
{
    // 受控同步快路径（C 类例外，见审计报告 §3-C）：信号量有余量时立即返回，
    // 只有需要等待才进 async 相位。
    if (m_sem.trywait()) {
        retVal = true;
        return result_t();
    }

    if (ac.isSync()) {
        // See Event::wait: cache the isolate before the async phase moves to a
        // pool thread, where no isolate is current.
        holder();
        return result_t::nosync();
    }

    // A parked waiter runs no JavaScript, so terminate()'s interrupt cannot reach
    // it: register the wait so the teardown posts a permit and the wait completes
    // through its normal path (a timed wait is woken by cancelling its deadline).
    Isolate* isolate = holder();

    if (!isolate) {
        retVal = m_sem.wait(timeout);
        return result_t();
    }

    // See Event::wait: a refused registration means the isolate is gone, so the
    // wait completes without parking.
    if (!isolate->addWait({ wake_semaphore, "semaphore", &m_sem })) {
        retVal = false;
        return result_t();
    }

    retVal = m_sem.wait(timeout);
    isolate->removeWait({ wake_semaphore, "semaphore", &m_sem });

    return result_t();
}

result_t Semaphore::post()
{
    m_sem.post();

    return result_t();
}

result_t Semaphore::trywait(bool& retVal)
{
    retVal = m_sem.trywait();

    return result_t();
}
}
