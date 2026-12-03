/*
 * DOMEvent.cpp
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#include "object.h"
#include "DOMEvent.h"

namespace fibjs {

result_t DOMEvent_base::_new(exlib::string type, DOMEventInit* eventInitDict,
    obj_ptr<DOMEvent_base>& retVal, v8::Local<v8::Object> This)
{
    bool bubbles = eventInitDict != nullptr && eventInitDict->bubbles.value_or(false);
    bool cancelable = eventInitDict != nullptr && eventInitDict->cancelable.value_or(false);
    bool composed = eventInitDict != nullptr && eventInitDict->composed.value_or(false);

    obj_ptr<DOMEvent> ev = new DOMEvent(type, bubbles, cancelable, composed);
    ev->wrap(This);
    retVal = ev;
    return result_t();
}

}
