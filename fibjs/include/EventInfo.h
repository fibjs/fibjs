/*
 * EventInfo.h
 *
 *  Created on: Mar 23, 2016
 *      Author: lion
 */

#pragma once

#include "SimpleObject.h"
#include "utils.h"

namespace fibjs {

// Emit a native event class instance (CloseEvent, ErrorEvent, MessageEvent,
// DOMEvent) through the target's normal event pipeline. The wrapper is created
// on the JS thread, legacy extension fields stored on the event are attached to
// it and the event is queued like any other EventEmiter payload.
result_t emit_event_object(obj_ptr<object_base> target, exlib::string type,
    obj_ptr<object_base> event);

class EventInfo : public NObject {
public:
    EventInfo(obj_ptr<object_base> target, exlib::string type,
        result_t code = result_t(), exlib::string reason = "")
        : m_target(target)
        , m_type(type)
    {
        add("target", target);
        add("type", type);

        if (type == "error" && !code.has_value()) {
            // The description rides with the failing value; a bare sentinel
            // contributes only its code (nothing is read from thread state).
            const ErrorPayload* payload = code.payload();

            if (payload && !payload->code.empty())
                add("code", payload->code);
            else
                add("code", code.code());

            if (payload) {
                if (payload->has_errno)
                    add("errno", payload->errno_value);
                if (!payload->syscall.empty())
                    add("syscall", payload->syscall);
                if (!payload->path.empty())
                    add("path", payload->path);
                if (!payload->hostname.empty())
                    add("hostname", payload->hostname);

                // Parameter summaries travel with the event just like the scalar
                // fields above: the payload is read on the completing thread and
                // the object is converted on the JS thread later on.
                if (!payload->args.empty()) {
                    obj_ptr<NObject> args = new NObject();

                    for (const ErrorArg& arg : payload->args)
                        args->add(arg.name, arg.value);

                    add("args", (obj_base*)args);
                }
            }
        } else if (!code.has_value())
            add("code", code.code());

        if (!reason.empty())
            add("reason", reason);
    }

    result_t emit()
    {
        return m_target->post(m_type, Variant(this));
    }

private:
    obj_ptr<object_base> m_target;
    exlib::string m_type;
};

} /* namespace fibjs */
