/*
 * DOMEvent.h
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#pragma once

#include "ifs/DOMEvent.h"
#include "obj_ptr.h"

namespace fibjs {

// All event init dictionaries share the EventInit flags; read them through one
// template so every event constructor defaults and converts them identically.
template <class Init>
inline void load_event_init_flags(const Init* init, bool& bubbles, bool& cancelable, bool& composed)
{
    bubbles = init != nullptr && init->bubbles.value_or(false);
    cancelable = init != nullptr && init->cancelable.value_or(false);
    composed = init != nullptr && init->composed.value_or(false);
}

// Shared DOM event state and the DOMEvent_base interface implementation.
// Event subclasses (CloseEvent, ErrorEvent, ProgressEvent, MessageEvent)
// inherit their generated *_base (which derives DOMEvent_base) through this
// template so one implementation keeps the flags, target and cancellation
// semantics identical across every event class.
template <class Base>
class DOMEventImpl : public Base {
public:
    using Base::wrap;

    DOMEventImpl(exlib::string type, bool bubbles, bool cancelable, bool composed)
        : m_type(type)
        , m_bubbles(bubbles)
        , m_cancelable(cancelable)
        , m_composed(composed)
        , m_defaultPrevented(false)
        , m_timeStamp(0)
    {
        date_t d;
        d.now();
        m_timeStamp = d.date();
    }

    virtual v8::Local<v8::Object> wrap(Isolate* isolate, v8::Local<v8::Object> o = v8::Local<v8::Object>()) override
    {
        v8::Local<v8::Object> obj = Base::wrap(isolate, o);
        if (!obj.IsEmpty() && !m_extras.empty())
            apply_extras(isolate, obj);
        return obj;
    }

public:
    void set_target(obj_ptr<object_base> target)
    {
        m_target = target;
    }

    void add_extra(const exlib::string& name, const Variant& value)
    {
        m_extras.emplace_back(name, value);
    }

    void apply_extras(Isolate* isolate, v8::Local<v8::Object> obj)
    {
        v8::Local<v8::Context> context = isolate->context();
        for (auto& kv : m_extras) {
            v8::Local<v8::Value> v = kv.second;
            obj->Set(context, isolate->NewString(kv.first), v).IsJust();
        }
        m_extras.clear();
    }

public:
    // DOMEvent_base
    virtual result_t get_type(exlib::string& retVal) override
    {
        retVal = m_type;
        return result_t();
    }

    virtual result_t get_bubbles(bool& retVal) override
    {
        retVal = m_bubbles;
        return result_t();
    }

    virtual result_t get_cancelable(bool& retVal) override
    {
        retVal = m_cancelable;
        return result_t();
    }

    virtual result_t get_composed(bool& retVal) override
    {
        retVal = m_composed;
        return result_t();
    }

    virtual result_t get_defaultPrevented(bool& retVal) override
    {
        retVal = m_defaultPrevented;
        return result_t();
    }

    virtual result_t get_target(v8::Local<v8::Value>& retVal) override
    {
        Isolate* isolate = this->holder();
        if (!m_target) {
            retVal = v8::Null(isolate->m_isolate);
            return result_t();
        }
        m_target->holder(isolate);
        m_target->valueOf(retVal);
        return result_t();
    }

    virtual result_t get_currentTarget(v8::Local<v8::Value>& retVal) override
    {
        Isolate* isolate = this->holder();
        retVal = v8::Null(isolate->m_isolate);
        return result_t();
    }

    virtual result_t get_timeStamp(double& retVal) override
    {
        retVal = m_timeStamp;
        return result_t();
    }

    virtual result_t stopPropagation() override
    {
        return result_t();
    }

    virtual result_t stopImmediatePropagation() override
    {
        return result_t();
    }

    virtual result_t preventDefault() override
    {
        if (m_cancelable)
            m_defaultPrevented = true;
        return result_t();
    }

protected:
    exlib::string m_type;
    bool m_bubbles;
    bool m_cancelable;
    bool m_composed;
    bool m_defaultPrevented;
    double m_timeStamp;
    obj_ptr<object_base> m_target;
    std::vector<std::pair<exlib::string, Variant>> m_extras;
};

class DOMEvent : public DOMEventImpl<DOMEvent_base> {
public:
    DOMEvent(exlib::string type, bool bubbles, bool cancelable, bool composed)
        : DOMEventImpl<DOMEvent_base>(type, bubbles, cancelable, composed)
    {
    }
};

} /* namespace fibjs */
