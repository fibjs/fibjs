/*
 * AsyncWaitHandler.cpp
 *
 *  Created on: Dec 2, 2012
 *      Author: lion
 */

#include "object.h"
#include "AsyncWaitHandler.h"
#include "ifs/mq.h"

namespace fibjs {

#define AC_INIT 0
#define AC_WAIT 1
#define AC_END 2

result_t AsyncWaitHandler::isRouting(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t AsyncWaitHandler::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (m_invoked.xchg(1) != 0)
        return result_t();

    asyncWaiter* waiter = new asyncWaiter(std::move(ac));
    bool waiting = false;

    m_lock.lock();
    if (m_stat == AC_INIT) {
        m_as = waiter;
        m_stat = AC_WAIT;
        waiting = true;
    }
    m_lock.unlock();

    if (waiting)
        return result_t::pending();

    delete waiter;
    return result_t::return_null();
}

result_t AsyncWaitHandler::end()
{
    asyncWaiter* waiter = NULL;

    m_lock.lock();
    if (m_stat == AC_WAIT) {
        waiter = m_as;
        m_as = NULL;
    }
    m_stat = AC_END;
    m_lock.unlock();

    if (waiter)
        waiter->async(result_t::nosync());

    return result_t();
}

} /* namespace fibjs */
