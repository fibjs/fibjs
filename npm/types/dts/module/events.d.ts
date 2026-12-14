/// <reference path="../_import/_fibjs.d.ts" />
// The `events` module exposes the EventEmitter class itself
// (`require('events') === require('events').EventEmitter`), with the static
// helpers attached. The declaration mirrors that with `export =` on the class
// value.

declare module 'events' {
    /**
     * @description The event emitter class
     *
     *      The runtime's EventEmitter (Class_EventEmitter): a class declaration
     *      here (rather than a `const` alias) is what makes it usable in the
     *      type position too - `import { EventEmitter } from 'node:events'`
     *      binds one name for both. The statics (`EventEmitter.once`,
     *      `EventEmitter.addAbortListener`, `defaultMaxListeners`, ...) come
     *      down from Class_EventEmitter.
     *
     *      At runtime the module object *is* the class
     *      (`require('events') === require('events').EventEmitter`), which is
     *      what `import events = require('events')` sees.
     */
    class EventEmitter<T = any> extends Class_EventEmitter {
    }

    /** The listener-count default of newly constructed emitters. */
    let defaultMaxListeners: number;

    /**
     * @description Subscribes to a promise for the named event
     *
     *      Resolves with the event arguments and rejects with an 'error'
     *      event.
     */
    function once(emitter: Class_EventEmitter, name: string, options?: FIBJS.GeneralObject): Promise<any[]>;

    /**
     * @description Binds an AbortSignal to a listener
     *
     *      Runs the listener when the signal aborts (at once when it is
     *      already aborted) and returns a handle whose `dispose()` removes it.
     */
    function addAbortListener(signal: Class_AbortSignal, listener: (event: FIBJS.GeneralObject) => void): { dispose(): void };

    export { EventEmitter, defaultMaxListeners, once, addAbortListener };
}
