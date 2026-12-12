/*
 * Event.cpp
 *
 *  Created on: Apr 30, 2012
 *      Author: lion
 */

#include "object.h"
#include "Event.h"

namespace fibjs {

// Named, not a lambda at the call site: removeWait() matches an entry by
// (wake, ctx) and two identical lambda expressions are two different functions
// (see Isolate::WaitEntry).
static void wake_event(void* ctx)
{
    ((exlib::Event*)ctx)->set();
}

result_t Event_base::_new(bool value, obj_ptr<Event_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new Event();
    if (value)
        retVal->set();

    return result_t();
}

result_t Event::acquire(bool blocking, bool& retVal, AsyncHandle ac)
{
    if (!blocking) {
        retVal = m_event.isSet();
        return result_t();
    }

    retVal = true;
    return wait(std::move(ac));
}

result_t Event::release()
{
    m_event.set();
    return result_t();
}

result_t Event::count(int32_t& retVal)
{
    retVal = m_event.count();
    return result_t();
}

result_t Event::isSet(bool& retVal)
{
    retVal = m_event.isSet();
    return result_t();
}

result_t Event::set()
{
    m_event.set();
    return result_t();
}

result_t Event::pulse()
{
    m_event.pulse();
    return result_t();
}

result_t Event::clear()
{
    m_event.reset();
    return result_t();
}

result_t Event::wait(AsyncHandle ac)
{
    // 受控同步快路径（C 类例外，见审计报告 §3-C）：事件已置位时无需等待，
    // 直接返回；未置位才进 async 相位。
    if (m_event.isSet())
        return result_t();

    if (ac.isSync()) {
        // Resolve and cache the owning isolate while we are still on the JS
        // thread: the async phase of a sync-style call runs on a pool thread,
        // where Isolate::current() is null and holder() would answer null.
        holder();
        return result_t::nosync();
    }

    // The parked fiber runs no JavaScript, so the interrupt terminate() posts has
    // no delivery point here: the isolate has to complete the wait itself. `this`
    // stays alive for the call (the JS wrapper owns a reference) and the entry is
    // gone before the call returns, so the registry never sees a dead context.
    Isolate* isolate = holder();

    if (!isolate) {
        // No isolate behind this object (a native caller on a pool thread): there
        // is no teardown to register with, keep the plain wait.
        m_event.wait();
        return result_t();
    }

    // A refused registration means the isolate is already past its wake round:
    // parking now would never be completed, so the wait ends here.
    if (!isolate->addWait({ wake_event, "event", &m_event }))
        return result_t();

    m_event.wait();
    isolate->removeWait({ wake_event, "event", &m_event });

    return result_t();
}
}
