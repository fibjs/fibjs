/// <reference path="../_import/_fibjs.d.ts" />
// The `events` module exposes the EventEmitter class itself
// (`require('events') === require('events').EventEmitter`), with the static
// helpers attached. The declaration exports the class value and its statics
// as named exports; the class itself stays the core Class_EventEmitter.

declare module 'events' {
    /**
     * @description The event emitter class
     *
     *      The runtime's EventEmitter is the core Class_EventEmitter; the
     *      const + generic type alias publish it under the Node name without
     *      redeclaring a subclass. `import { EventEmitter } from 'node:events'`
     *      binds one name for both value and type, and the type parameter
     *      mirrors Node's event-map generic (defaulting to any).
     *
     *      At runtime the module object *is* the class
     *      (`require('events') === require('events').EventEmitter`), which is
     *      what `import events = require('events')` sees.
     */
    const EventEmitter: typeof Class_EventEmitter;
    type EventEmitter<T = any> = Class_EventEmitter<T>;

    /** The listener-count default of newly constructed emitters. */
    let defaultMaxListeners: number;

    /** Options carrying an AbortSignal (shared by readline/stream/timers). */
    interface Abortable {
        signal?: AbortSignal | undefined;
    }

    /**
     * @description Subscribes to a promise for the named event
     *
     *      Resolves with the event arguments and rejects with an 'error'
     *      event.
     */
    function once(emitter: Class_EventEmitter, name: string | symbol, options?: FIBJS.EventIteratorOptions): Promise<any[]>;

    /**
     * @description Binds an AbortSignal to a listener
     *
     *      Runs the listener when the signal aborts (at once when it is
     *      already aborted) and returns a handle whose `dispose()` removes it.
     */
    function addAbortListener(signal: AbortSignal, listener: (event: Event) => void): Disposable;

    export { EventEmitter, defaultMaxListeners, Abortable, once, addAbortListener };
}
