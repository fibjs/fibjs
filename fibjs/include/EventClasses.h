/*
 * EventClasses.h
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#pragma once

#include "DOMEvent.h"
#include "ifs/CloseEvent.h"
#include "ifs/ErrorEvent.h"
#include "ifs/ProgressEvent.h"
#include <cstdio>

namespace fibjs {

// Runtime-emitted ErrorEvents must carry a real Error value; fall back to a
// code-based message when the event reason is empty.
inline v8::Local<v8::Value> make_error_event_error(Isolate* isolate, const exlib::string& message, int32_t code)
{
    exlib::string msg = message;
    if (msg.empty()) {
        char buf[64];
        snprintf(buf, sizeof(buf), "Event error (code %d)", code);
        msg = buf;
    }

    v8::Local<v8::Value> error = v8::Exception::Error(isolate->NewString(msg));
    if (!error.IsEmpty() && error->IsObject()) {
        v8::Local<v8::Context> context = isolate->context();
        error.As<v8::Object>()->Set(context,
            isolate->NewString("code"),
            v8::Int32::New(isolate->m_isolate, code)).IsJust();
    }
    return error;
}

class CloseEvent : public DOMEventImpl<CloseEvent_base> {
public:
    CloseEvent(exlib::string type, bool bubbles, bool cancelable, bool composed,
        int32_t code, exlib::string reason, bool wasClean)
        : DOMEventImpl<CloseEvent_base>(type, bubbles, cancelable, composed)
        , m_code(code)
        , m_reason(reason)
        , m_wasClean(wasClean)
    {
    }

public:
    virtual result_t get_code(int32_t& retVal) override
    {
        retVal = m_code;
        return result_t();
    }

    virtual result_t get_reason(exlib::string& retVal) override
    {
        retVal = m_reason;
        return result_t();
    }

    virtual result_t get_wasClean(bool& retVal) override
    {
        retVal = m_wasClean;
        return result_t();
    }

private:
    int32_t m_code;
    exlib::string m_reason;
    bool m_wasClean;
};

class ErrorEvent : public DOMEventImpl<ErrorEvent_base> {
public:
    ErrorEvent(exlib::string type, bool bubbles, bool cancelable, bool composed,
        exlib::string message, exlib::string filename, int32_t lineno, int32_t colno,
        v8::Local<v8::Value> error = v8::Local<v8::Value>())
        : DOMEventImpl<ErrorEvent_base>(type, bubbles, cancelable, composed)
        , m_message(message)
        , m_filename(filename)
        , m_lineno(lineno)
        , m_colno(colno)
        , m_auto_error(false)
        , m_error_code(0)
    {
        if (!error.IsEmpty() && !error->IsNull()) {
            Isolate* isolate = Isolate::current();
            m_error.Reset(isolate->m_isolate, error);
        }
    }

    // Runtime emitters populate a real Error lazily: get_error runs inside a JS
    // accessor where a handle scope and current context are available, while
    // async event construction may run without either.
    void enable_auto_error(int32_t code)
    {
        m_auto_error = true;
        m_error_code = code;
    }

public:
    virtual result_t get_message(exlib::string& retVal) override
    {
        retVal = m_message;
        return result_t();
    }

    virtual result_t get_filename(exlib::string& retVal) override
    {
        retVal = m_filename;
        return result_t();
    }

    virtual result_t get_lineno(int32_t& retVal) override
    {
        retVal = m_lineno;
        return result_t();
    }

    virtual result_t get_colno(int32_t& retVal) override
    {
        retVal = m_colno;
        return result_t();
    }

    virtual result_t get_error(v8::Local<v8::Value>& retVal) override
    {
        Isolate* isolate = this->holder();
        if (m_error.IsEmpty() && m_auto_error) {
            v8::Local<v8::Value> err = make_error_event_error(isolate, m_message, m_error_code);
            m_error.Reset(isolate->m_isolate, err);
        }
        if (m_error.IsEmpty())
            retVal = v8::Null(isolate->m_isolate);
        else
            retVal = m_error.Get(isolate->m_isolate);
        return result_t();
    }

private:
    exlib::string m_message;
    exlib::string m_filename;
    int32_t m_lineno;
    int32_t m_colno;
    bool m_auto_error;
    int32_t m_error_code;
    v8::Global<v8::Value> m_error;
};

class ProgressEvent : public DOMEventImpl<ProgressEvent_base> {
public:
    ProgressEvent(exlib::string type, bool bubbles, bool cancelable, bool composed,
        bool lengthComputable, int64_t loaded, int64_t total)
        : DOMEventImpl<ProgressEvent_base>(type, bubbles, cancelable, composed)
        , m_lengthComputable(lengthComputable)
        , m_loaded(loaded)
        , m_total(total)
    {
    }

public:
    virtual result_t get_lengthComputable(bool& retVal) override
    {
        retVal = m_lengthComputable;
        return result_t();
    }

    virtual result_t get_loaded(int64_t& retVal) override
    {
        retVal = m_loaded;
        return result_t();
    }

    virtual result_t get_total(int64_t& retVal) override
    {
        retVal = m_total;
        return result_t();
    }

private:
    bool m_lengthComputable;
    int64_t m_loaded;
    int64_t m_total;
};

} /* namespace fibjs */
