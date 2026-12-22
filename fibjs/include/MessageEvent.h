/*
 * MessageEvent.h
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#pragma once

#include "DOMEvent.h"
#include "ifs/MessageEvent.h"

namespace fibjs {

class MessageEvent : public DOMEventImpl<MessageEvent_base> {
public:
    MessageEvent(exlib::string type, bool bubbles, bool cancelable, bool composed,
        v8::Local<v8::Value> data)
        : DOMEventImpl<MessageEvent_base>(type, bubbles, cancelable, composed)
        , m_isString(false)
    {
        Isolate* isolate = Isolate::current();
        m_data.Reset(isolate->m_isolate, data);
    }

    MessageEvent(exlib::string type, bool bubbles, bool cancelable, bool composed,
        const exlib::string& data)
        : DOMEventImpl<MessageEvent_base>(type, bubbles, cancelable, composed)
        , m_isString(true)
        , m_string(data)
    {
    }

public:
    // MessageEvent_base
    virtual result_t get_data(v8::Local<v8::Value>& retVal) override
    {
        Isolate* isolate = this->holder();
        if (m_isString) {
            retVal = isolate->NewString(m_string);
            return result_t();
        }
        if (m_data.IsEmpty())
            retVal = v8::Null(isolate->m_isolate);
        else
            retVal = m_data.Get(isolate->m_isolate);
        return result_t();
    }

    virtual result_t get_origin(exlib::string& retVal) override
    {
        retVal.clear();
        return result_t();
    }

    virtual result_t get_lastEventId(exlib::string& retVal) override
    {
        retVal = m_lastEventId;
        return result_t();
    }

    void set_last_event_id(const exlib::string& id)
    {
        m_lastEventId = id;
    }

    virtual result_t get_source(v8::Local<v8::Value>& retVal) override
    {
        retVal = v8::Null(this->holder()->m_isolate);
        return result_t();
    }

    virtual result_t get_ports(std::vector<obj_ptr<MessagePort_base>>& retVal) override
    {
        retVal.clear();
        return result_t();
    }

private:
    bool m_isString;
    exlib::string m_string;
    exlib::string m_lastEventId;
    v8::Global<v8::Value> m_data;
};

} /* namespace fibjs */
