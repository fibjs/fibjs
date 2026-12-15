/*
 * DOMEvent.cpp
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#include "object.h"
#include "DOMEvent.h"
#include "EventClasses.h"

namespace fibjs {

result_t DOMEvent_base::_new(exlib::string type, DOMEventInit* eventInitDict,
    obj_ptr<DOMEvent_base>& retVal, v8::Local<v8::Object> This)
{
    bool bubbles, cancelable, composed;
    load_event_init_flags(eventInitDict, bubbles, cancelable, composed);

    obj_ptr<DOMEvent> ev = new DOMEvent(type, bubbles, cancelable, composed);
    ev->wrap(This);
    retVal = ev;
    return result_t();
}

result_t CloseEvent_base::_new(exlib::string type, CloseEventInit* eventInitDict,
    obj_ptr<CloseEvent_base>& retVal, v8::Local<v8::Object> This)
{
    bool bubbles, cancelable, composed;
    load_event_init_flags(eventInitDict, bubbles, cancelable, composed);

    int32_t code = eventInitDict != nullptr ? eventInitDict->code.value_or(0) : 0;
    exlib::string reason = eventInitDict != nullptr ? eventInitDict->reason.value_or("") : "";
    bool wasClean = eventInitDict != nullptr && eventInitDict->wasClean.value_or(false);

    obj_ptr<CloseEvent> ev = new CloseEvent(type, bubbles, cancelable, composed,
        code, reason, wasClean);
    ev->wrap(This);
    retVal = ev;
    return result_t();
}

result_t ErrorEvent_base::_new(exlib::string type, ErrorEventInit* eventInitDict,
    obj_ptr<ErrorEvent_base>& retVal, v8::Local<v8::Object> This)
{
    bool bubbles, cancelable, composed;
    load_event_init_flags(eventInitDict, bubbles, cancelable, composed);

    exlib::string message = eventInitDict != nullptr ? eventInitDict->message.value_or("") : "";
    exlib::string filename = eventInitDict != nullptr ? eventInitDict->filename.value_or("") : "";
    int32_t lineno = eventInitDict != nullptr ? eventInitDict->lineno.value_or(0) : 0;
    int32_t colno = eventInitDict != nullptr ? eventInitDict->colno.value_or(0) : 0;

    v8::Local<v8::Value> err;
    if (eventInitDict != nullptr && eventInitDict->error.has_value()) {
        std::optional<v8::Local<v8::Value>>& value = eventInitDict->error.value();
        if (value.has_value())
            err = value.value();
    }
    obj_ptr<ErrorEvent> ev = new ErrorEvent(type, bubbles, cancelable, composed,
        message, filename, lineno, colno, err);
    ev->wrap(This);
    retVal = ev;
    return result_t();
}

result_t ProgressEvent_base::_new(exlib::string type, ProgressEventInit* eventInitDict,
    obj_ptr<ProgressEvent_base>& retVal, v8::Local<v8::Object> This)
{
    bool bubbles, cancelable, composed;
    load_event_init_flags(eventInitDict, bubbles, cancelable, composed);

    bool lengthComputable = eventInitDict != nullptr && eventInitDict->lengthComputable.value_or(false);
    int64_t loaded = eventInitDict != nullptr ? eventInitDict->loaded.value_or(0) : 0;
    int64_t total = eventInitDict != nullptr ? eventInitDict->total.value_or(0) : 0;

    obj_ptr<ProgressEvent> ev = new ProgressEvent(type, bubbles, cancelable, composed,
        lengthComputable, loaded, total);
    ev->wrap(This);
    retVal = ev;
    return result_t();
}

}
