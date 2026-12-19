/*
 * Service.h
 *
 *  Created on: Oct 15, 2016
 *      Author: lion
 */

#pragma once

#include "ifs/Service.h"
#include "EventScope.h"

namespace fibjs {

class Service : public Service_base {
public:
    Service(exlib::string name)
        : m_name(name)
    {
    }

    ~Service()
    {
        cancelEventScope();
    }

public:
    bool startEventScope()
    {
        obj_ptr<EventScope> current = m_scope.load();
        if (current && !current->closed())
            return true;

        wrap();
        obj_ptr<EventScope> scope = EventScope::start(this);
        if (!scope)
            return false;
        m_scope = scope;
        return true;
    }

    void finishEventScope()
    {
        obj_ptr<EventScope> scope = m_scope.load();
        if (scope && !scope->closed())
            scope->finish();
    }

    void cancelEventScope()
    {
        obj_ptr<EventScope> scope = m_scope.load();
        if (scope && !scope->closed())
            scope->cancel();
    }

    void postEvent(exlib::string ev)
    {
        obj_ptr<EventScope> scope = m_scope.load();
        if (scope && !scope->closed())
            scope->post(std::move(ev));
    }

public:
    // Service_base
    virtual result_t run(AsyncHandle ac);
    virtual result_t get_name(exlib::string& retVal);
    virtual result_t set_name(exlib::string newVal);

private:
    exlib::string m_name;
    shared_ptr<EventScope> m_scope;
};
inline result_t Service::get_name(exlib::string& retVal)
{
    retVal = m_name;
    return result_t();
}

inline result_t Service::set_name(exlib::string newVal)
{
    m_name = newVal;
    return result_t();
}

} /* namespace fibjs */
