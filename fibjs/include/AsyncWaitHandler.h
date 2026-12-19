/*
 * AsyncWaitHandler.h
 *
 *  Created on: Dec 2, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/Handler.h"
#include "Event.h"

#include <exlib/include/utils.h>

namespace fibjs {

class AsyncWaitHandler : public Handler_base {

    FIBER_FREE();

public:
    class asyncWaiter : public AsyncEvent {
    public:
        asyncWaiter(AsyncHandle ac)
            : m_ac(std::move(ac))
        {
        }

    public:
        virtual void invoke()
        {
            m_ac.post(result_t::return_null());
            delete this;
        }

    private:
        AsyncHandle m_ac;
    };

public:
    AsyncWaitHandler()
        : m_as(NULL)
        , m_stat(0)
        , m_invoked(0)
    {
    }

public:
    // Handler_base
    virtual result_t isRouting(bool& retVal);
    virtual result_t invoke(object_base* v, obj_ptr<Handler_base>& retVal,
        AsyncHandle ac);

public:
    // AsyncWait_base
    virtual result_t end();

private:
    asyncWaiter* m_as;
    int32_t m_stat;
    exlib::atomic m_invoked;
    // Serializes m_stat/m_as transitions between invoke() and end() so the
    // waiter pointer is never published only through atomic ordering.
    exlib::spinlock m_lock;
};

} /* namespace fibjs */
