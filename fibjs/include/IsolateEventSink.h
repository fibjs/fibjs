/*
 * IsolateEventSink.h
 *
 * Interface for native async event sinks that may own v8::Global wrapper
 * roots or queued events and therefore need an isolate-teardown hook while
 * V8 is still alive.
 */

#pragma once

namespace fibjs {

// Implemented by native async event dispatchers (EventScope, Http2EventQueue)
// and registered with Isolate::register_event_scope(). Isolate teardown calls
// cancel_on_isolate_stop() while V8 is still alive so queued JS handles and
// wrapper roots can be released safely.
class IsolateEventSink {
public:
    virtual ~IsolateEventSink()
    {
    }
    virtual void cancel_on_isolate_stop() = 0;
};

} // namespace fibjs
