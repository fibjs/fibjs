/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/**
 * @description EventEmitter is the observer-pattern base class of the runtime; every class that can
 *  emit events inherits from it, directly or through Stream
 *
 *  Listeners are registered per event name and called when the event is emitted. The class is the
 *  base of streams and sockets, servers such as TcpServer, watchers, workers, MessagePort and the
 *  process object, so the same API is used to observe runtime events everywhere.
 *
 *  Concepts:
 *
 *  - **Registration order**: listeners of one event are stored in registration order and called in
 *    that order; `prependListener` and `prependOnceListener` insert at the front of the queue.
 *    `once` wraps the listener so that it removes itself before it is invoked; `listeners()` returns
 *    the original function, `rawListeners()` returns the internal wrapper (whose `_func` property
 *    holds the original), and `off(ev, fn)` matches either form.
 *  - **Dispatch model**: emitting invokes the first listener synchronously on the emitting fiber;
 *    the remaining listeners each run in a separate fiber in parallel, and `emit` returns only after
 *    all of them finish. `emit` returns
 *    true when a listener was called and false when the event has none.
 *  - **Arguments**: there is no event object; the arguments of `emit` are forwarded to the listener
 *    as-is and `this` is the emitter. fibjs also exposes a global DOM-style event class (see
 *    DOMEvent) used by AbortSignal and fetch-style APIs, which is unrelated to this convention.
 *  - **Meta events**: registering a listener emits `newListener` with the event name and the
 *    listener before it is added; removing one emits `removeListener` after it is removed.
 *  - **error event**: emitting `error` with no listener throws from `emit`; an Error argument is
 *    thrown as-is and any other value is wrapped in `Error("Unhandled error. (...)")`.
 *  - **Listener limit**: `defaultMaxListeners` (10) and `setMaxListeners`/`getMaxListeners` are kept
 *    for compatibility; the limit never produces a warning.
 *  - **Not provided**: the `captureRejections` option is accepted but ignored;
 *    symbol events are omitted from `eventNames()` and are not removed by `removeAllListeners()`
 *    without arguments.
 *  - **events module surface**: `require('events')` is the class itself, and the module
 *    object carries the Node.js statics — `errorMonitor` (`Symbol.for('nodejs.errorMonitor')`),
 *    `captureRejectionSymbol` (`Symbol.for('nodejs.rejection')`), `getEventListeners(target, type)`
 *    (which delegates to `target.listeners(type)`, returning `[]` for an unknown or omitted type),
 *    the static broadcast forms `setMaxListeners(n, ...targets)` /
 *    `getMaxListeners(target)`, and `dispatchEvent(event)` on the prototype (so an
 *    `EventTarget` delivers the `Event` object itself). `DOMEvent#target` stays `null`
 *    in this release, so `dispatchEvent` cannot fill it.
 *
 *  Obtained from:
 *  - `new EventEmitter(options = {})` — creates an emitter; the options object is accepted and
 *    ignored;
 *  - `require('events')` — the module itself is this class, so it doubles as the constructor:
 *    `require('events').EventEmitter === require('events')`;
 *  - the global `EventTarget` alias — it points to this class, not to the WHATWG EventTarget class:
 *    it has no `dispatchEvent`, and events are observed with `on`/`once` and fired with `emit`.
 *
 *  Example 1 — subscribe, emit with arguments and read the result:
 *  ```JavaScript
 *  const EventEmitter = require('events');
 *
 *  const emitter = new EventEmitter();
 *
 *  emitter.on('greet', function (name, times) {
 *      console.log(`hello ${name} x${times}`); // hello world x2
 *      console.log(this === emitter); // true
 *  });
 *
 *  console.log(emitter.emit('greet', 'world', 2)); // true, printed after the listener
 *  console.log(emitter.emit('nobody')); // false
 *  ```
 *
 *  Example 2 — one-shot listeners and listener bookkeeping:
 *  ```JavaScript
 *  const EventEmitter = require('events');
 *
 *  const emitter = new EventEmitter();
 *  function onTick() {
 *      console.log('tick');
 *  }
 *
 *  emitter.once('tick', onTick);
 *  console.log(emitter.listenerCount('tick')); // 1
 *  console.log(emitter.rawListeners('tick')[0]._func === onTick); // true
 *
 *  emitter.emit('tick'); // tick
 *  emitter.emit('tick'); // the listener removed itself, nothing is printed
 *  console.log(emitter.listenerCount('tick')); // 0
 *
 *  emitter.once('tick', onTick);
 *  emitter.off('tick', onTick); // off() matches the original function
 *  console.log(emitter.listenerCount('tick')); // 0
 *  ```
 *
 *  Example 3 — the error event convention and the meta events:
 *  ```JavaScript
 *  const EventEmitter = require('events');
 *
 *  const emitter = new EventEmitter();
 *
 *  emitter.on('newListener', (ev) => console.log(`adding ${ev}`));
 *  emitter.on('removeListener', (ev) => console.log(`removing ${ev}`));
 *  // adding removeListener
 *
 *  function onError(err) {
 *      console.log(`handled: ${err.message}`);
 *  }
 *
 *  emitter.on('error', onError);
 *  // adding error
 *  emitter.emit('error', new Error('disk full')); // handled: disk full
 *
 *  emitter.off('error', onError);
 *  // removing error
 *
 *  try {
 *      emitter.emit('error', new Error('disk full'));
 *  } catch (err) {
 *      console.log(`unhandled: ${err.message}`); // unhandled: disk full
 *  }
 *  ```
 *
 *  Example 4 — the Promise and async-iterator helpers:
 *  ```JavaScript
 *  const EventEmitter = require('events');
 *
 *  (async () => {
 *      const emitter = new EventEmitter();
 *
 *      // EventEmitter.once() resolves with the array of event arguments
 *      const waiting = EventEmitter.once(emitter, 'ready');
 *      emitter.emit('ready', 200, 'ok');
 *      console.log(JSON.stringify(await waiting)); // [200,"ok"]
 *
 *      // EventEmitter.on() returns an async iterator of event argument arrays
 *      const iterator = EventEmitter.on(emitter, 'data', { close: ['end'] });
 *      emitter.emit('data', 1);
 *      emitter.emit('end');
 *      console.log(JSON.stringify((await iterator.next()).value)); // [1]
 *      console.log((await iterator.next()).done); // true
 *  })();
 *  ```
 *
 *  Note: calling `EventEmitter()` without `new` does not throw; it attaches the event methods to
 *  the global object instead of creating an emitter, so always construct it with `new`.
 *
 */
declare class Class_EventEmitter extends Class_object {
    /**
     * @description Creates an event emitter
     *
     *      The options object is accepted and ignored: the emitter does not read `captureRejections`
     *      and returns a plain emitter. Every call creates an independent listener store. Always construct
     *      with `new`; calling without `new` attaches the event methods to the global object instead
     *      (see the class documentation).
     *
     *      @param options options object, accepted and ignored
     *
     */
    constructor(options?: {
        captureRejections?: boolean;
    });

    /**
     * @description The EventEmitter class itself
     *
     *      `require('events')` returns this class, so the self reference keeps
     *      `events.EventEmitter` code working: `require('events').EventEmitter === require('events')`.
     *      It is a constructor, not an emitter instance.
     *
     */
    static EventEmitter: Class_EventEmitter;

    /**
     * @description The process-wide default listener limit reported by getMaxListeners()
     *
     *      Defaults to 10. Assigning a value changes getMaxListeners() for every emitter that never
     *      called setMaxListeners(); an emitter with an explicit limit keeps it. The limit is
     *      informational: fibjs never warns when the number of listeners exceeds it.
     *
     */
    static defaultMaxListeners: number;

    /**
     * @description Appends an event handler to the emitter
     *
     *      The listener is called with the arguments of emit() and `this` set to the emitter; the
     *      emitter itself is returned so registrations can be chained. The same function may be
     *      registered several times for one event and each copy is called. See the class documentation
     *      for the dispatch order.
     *
     *      @param ev the event name to bind
     *      @param func the event handler function, called with the emit arguments
     *      @return returns the event object itself for chaining
     *
     */
    on(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Appends several event handlers to the emitter
     *
     *      Every enumerable property of the map whose value is a function is registered under its
     *      property name. Properties are processed in order; a value that is not a function makes the
     *      call fail with an invalid-type error while entries processed before it stay registered.
     *
     *      Example — registering several handlers at once:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      emitter.on({
     *          connect: () => console.log('connect'),
     *          close: () => console.log('close')
     *      });
     *
     *      emitter.emit('connect'); // connect
     *      emitter.emit('close'); // close
     *      ```
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    on(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Appends an event handler to the emitter
     *
     *      Alias of on(ev, func).
     *
     *      @param ev the event name to bind
     *      @param func the event handler function
     *      @return returns the event object itself for chaining
     *
     */
    addListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Appends several event handlers to the emitter
     *
     *      Alias of on(map).
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    addListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Appends an event handler to the emitter with an options object
     *
     *      Web-style alias of on(); the only supported option is `once`, which registers a one-shot
     *      handler exactly like once(). The listener receives the plain emit arguments and not an Event
     *      object; see the DOMEvent class for the DOM-style event object used by AbortSignal and
     *      fetch-style APIs.
     *
     *      options supports the following option:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "once": false   // when true, the handler is removed before its single invocation
     *      });
     *      ```
     *
     *      Example — a one-shot DOM-style registration:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      emitter.addEventListener('ping', () => console.log('ping'), { once: true });
     *
     *      emitter.emit('ping'); // ping
     *      console.log(emitter.emit('ping')); // false
     *      console.log(emitter.listenerCount('ping')); // 0
     *      ```
     *
     *      @param ev the event name to bind
     *      @param func the event handler function, called with the emit arguments
     *      @param options the options of the event handler
     *      @return returns the event object itself for chaining
     *
     */
    addEventListener(ev: any, func: (...args: any[])=>void, options?: {
        once?: boolean;
    }): FIBJS.GeneralObject;

    /**
     * @description Inserts an event handler at the front of the queue
     *
     *      The listener is called before the listeners registered with on()/addListener() the next time
     *      the event is emitted. When several prependListener() calls are made, the last one registered
     *      is called first, because every call inserts at the same position.
     *
     *      Example — insertion at the front of the queue:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      emitter.on('order', () => console.log('on'));
     *      emitter.prependListener('order', () => console.log('prepend'));
     *
     *      emitter.emit('order'); // prepend, then on
     *      ```
     *
     *      @param ev the event name to bind
     *      @param func the event handler function
     *      @return returns the event object itself for chaining
     *
     */
    prependListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Inserts several event handlers at the front of the queue
     *
     *      Map form of prependListener(); every function property is inserted at the front, so the
     *      properties of the map are called in reverse order.
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    prependListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Appends a one-shot event handler to the emitter
     *
     *      The handler is wrapped and removes itself from the queue before it is called, so it runs at
     *      most once. off() removes it when passed the original function, listeners() returns the
     *      original function, and rawListeners() returns the internal wrapper whose `_func` property
     *      holds the original. See Example 2 in the class documentation.
     *
     *      @param ev the event name to bind
     *      @param func the event handler function
     *      @return returns the event object itself for chaining
     *
     */
    once(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Appends several one-shot event handlers to the emitter
     *
     *      Map form of once(); every function property is registered as a one-shot listener under its
     *      property name.
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    once(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Inserts a one-shot event handler at the front of the queue
     *
     *      Combines prependListener() and once(): the handler is called first and only once, and it is
     *      removed before its invocation.
     *
     *      @param ev the event name to bind
     *      @param func the event handler function
     *      @return returns the event object itself for chaining
     *
     */
    prependOnceListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Inserts several one-shot event handlers at the front of the queue
     *
     *      Map form of prependOnceListener(); every function property is inserted as a one-shot
     *      listener, and the properties of the map are called in reverse order.
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    prependOnceListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Removes an event handler from the emitter
     *
     *      The first matching listener is removed; when the same function was registered several times
     *      only one copy is removed per call, so repeat the call to remove the others. A once() wrapper
     *      is matched by its original function as well. Removing a listener emits the `removeListener`
     *      meta event after the removal.
     *
     *      @param ev the event name to unbind
     *      @param func the event handler function
     *      @return returns the event object itself for chaining
     *
     */
    off(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Removes all event handlers of one event
     *
     *      Every listener of the event is removed and `removeListener` is emitted once per removed
     *      listener. The call succeeds when the event has no listener.
     *
     *      Example — removing every listener of one event:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      emitter.on('data', () => console.log('first'));
     *      emitter.on('data', () => console.log('second'));
     *
     *      emitter.off('data');
     *      console.log(emitter.emit('data')); // false
     *      ```
     *
     *      @param ev the event name to unbind
     *      @return returns the event object itself for chaining
     *
     */
    off(ev: any): FIBJS.GeneralObject;

    /**
     * @description Removes several event handlers from the emitter
     *
     *      Every enumerable property of the map whose value is a function names an event from which
     *      that function is removed (one copy per event). A value that is not a function makes the call
     *      fail with an invalid-type error.
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    off(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Removes an event handler from the emitter
     *
     *      Alias of off(ev, func).
     *
     *      @param ev the event name to unbind
     *      @param func the event handler function
     *      @return returns the event object itself for chaining
     *
     */
    removeListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    /**
     * @description Removes all event handlers of one event
     *
     *      Alias of off(ev).
     *
     *      @param ev the event name to unbind
     *      @return returns the event object itself for chaining
     *
     */
    removeListener(ev: any): FIBJS.GeneralObject;

    /**
     * @description Removes several event handlers from the emitter
     *
     *      Alias of off(map).
     *
     *      @param map the event mapping; object property names are used as event names
     *      and property values as event handler functions
     *      @return returns the event object itself for chaining
     *
     */
    removeListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    /**
     * @description Removes an event handler with an options object
     *
     *      Web-style alias of off(ev, func); the options object is accepted and ignored, and a once()
     *      wrapper is matched by its original function like off().
     *
     *      @param ev the event name to unbind
     *      @param func the event handler function
     *      @param options the options of the event handler, ignored
     *      @return returns the event object itself for chaining
     *
     */
    removeEventListener(ev: any, func: (...args: any[])=>void, options?: {
        once?: boolean;
    }): FIBJS.GeneralObject;

    /**
     * @description Removes all listeners of one event
     *
     *      Equivalent to off(ev): every listener of the event is removed, including once() wrappers
     *      matched by their original function, and `removeListener` is emitted once per removal.
     *
     *      @param ev the event name to remove
     *      @return returns the event object itself for chaining
     *
     */
    removeAllListeners(ev: any): FIBJS.GeneralObject;

    /**
     * @description Removes all listeners of the given events, or of the whole emitter
     *
     *      An empty array — including the no-argument call, because the parameter defaults to [] —
     *      clears every string-keyed event; symbol-keyed listeners are left in place. A non-empty array clears each named event as
     *      removeAllListeners(ev) does.
     *
     *      Example — clearing selected events and the whole emitter:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      emitter.on('a', () => { });
     *      emitter.on('b', () => { });
     *      emitter.on('c', () => { });
     *
     *      emitter.removeAllListeners(['a', 'b']);
     *      console.log(emitter.listenerCount('a'), emitter.listenerCount('c')); // 0 1
     *
     *      emitter.removeAllListeners();
     *      console.log(emitter.eventNames().length); // 0
     *      ```
     *
     *      @param evs the event names to remove
     *      @return returns the event object itself for chaining
     *
     */
    removeAllListeners(evs?: any[]): FIBJS.GeneralObject;

    /**
     * @description Stores the listener limit of the emitter
     *
     *      The limit is emitter-wide and is also enforced: adding a listener past it emits a
     *      `MaxListenersExceededWarning` through `process.emitWarning`, once per event name, which
     *      is how Node makes a leaking emitter visible. A negative value throws a RangeError
     *      (`ERR_OUT_OF_RANGE`); `0` disables the warning and `Infinity` never reaches it.
     *
     *      The second argument is the event name Node accepts for diagnostics; like Node, the limit
     *      it stores is still emitter-wide, so every `getMaxListeners(name)` returns the same value.
     *
     *      Example — a limit that actually warns:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const emitter = new events.EventEmitter();
     *      emitter.setMaxListeners(1);
     *      process.on('warning', (w) => console.log(w.name));
     *      emitter.on('x', () => {});
     *      emitter.on('x', () => {}); // MaxListenersExceededWarning
     *      ```
     *
     *      @param n the listener limit
     *      @param event the event name reported with the limit; the limit stays emitter-wide
     *      @return returns the current emitter object
     *
     */
    setMaxListeners(n: number, event?: any): Class_EventEmitter;

    /**
     * @description Returns the listener limit of the emitter
     *
     *      Returns the value set by setMaxListeners(), or the process-wide defaultMaxListeners (10)
     *      when no explicit value was set. The optional event name is accepted for Node
     *      compatibility and does not change the answer.
     *
     *      @param event the event name Node accepts; the answer is the same for every name
     *      @return returns the default limit
     *
     */
    getMaxListeners(event?: any): number;

    /**
     * @description Returns a copy of the listener array of an event
     *
     *      One-shot wrappers are unwrapped, so the result contains the functions passed to
     *      on()/once() and can be passed to off(); an unknown event produces an empty array.
     *
     *      Example — once() listeners are returned unwrapped:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      function onTick() {
     *          console.log('tick');
     *      }
     *
     *      emitter.once('tick', onTick);
     *      console.log(emitter.listeners('tick')[0] === onTick); // true
     *      console.log(emitter.rawListeners('tick')[0] === onTick); // false
     *      ```
     *
     *      @param ev the event name to query
     *      @return returns the listener array of the specified event
     *
     */
    listeners(ev: any): any[];

    /**
     * @description Returns the internal listener array of an event
     *
     *      The array is not unwrapped: a listener registered with once() appears as the internal
     *      wrapper function whose `_func` property holds the original function. An unknown event
     *      produces an empty array.
     *
     *      @param ev the event name to query
     *      @return returns the listener array of the specified event
     *
     */
    rawListeners(ev: any): any[];

    /**
     * @description Returns the number of listeners of an event
     *
     *      One-shot listeners count as one and an unknown event returns 0.
     *
     *      @param ev the event name to query
     *      @return returns the number of listeners of the specified event
     *
     */
    listenerCount(ev: any): number;

    /**
     * @description Returns the number of listeners of an event on another object
     *
     *      Counts without requiring the target to be an EventEmitter: any object with registered
     *      events can be queried. The call is normally written as
     *      `EventEmitter.listenerCount(target, 'data')`.
     *
     *      Example — counting the listeners of another object:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      const emitter = new EventEmitter();
     *      emitter.on('data', () => { });
     *      emitter.on('data', () => { });
     *
     *      console.log(EventEmitter.listenerCount(emitter, 'data')); // 2
     *      ```
     *
     *      @param o the object to query
     *      @param ev the event name to query
     *      @return returns the number of listeners of the specified event
     *
     */
    listenerCount(o: any, ev: any): number;

    /**
     * @description Returns the names of the events with at least one listener
     *
     *      Only string-keyed events are reported; symbol-keyed events are omitted and numeric event
     *      names are returned as numbers.
     *
     *      @return returns the array of event names
     *
     */
    eventNames(): any[];

    /**
     * @description Emits an event and returns whether a listener was called
     *
     *      Listeners are called as described by the dispatch model in the class documentation: the
     *      first one runs synchronously on the current fiber, the remaining ones run in parallel
     *      fibers, and the call returns after all of them finish; an exception raised by a listener is
     *      thrown back to the caller. Emitting `error` with no listener throws instead of returning
     *      false: an Error argument is thrown as-is and any other value is wrapped in
     *      `Error("Unhandled error. (...)")`. Event names are strings or symbols; `emit()` does not
     *      match a listener registered with a numeric name.
     *
     *      @param ev event name
     *      @param args event parameters, which are passed to the event handler
     *      @return returns whether the event had a listener to respond to it
     *
     */
    emit(ev: any, ...args: any[]): boolean;

    /**
     * @description Registers a one-shot abort handler on an AbortSignal
     *
     *      The handler is called at most once when the signal is aborted, and it is removed from the
     *      signal afterwards. If the signal is already aborted the handler is invoked synchronously.
     *      The returned object has a `[Symbol.dispose]()` method that removes the handler, so it can be
     *      released before the abort happens.
     *
     *      Example — abort handling with automatic cleanup:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const controller = new AbortController();
     *      const disposable = events.addAbortListener(controller.signal,
     *          () => console.log('aborted'));
     *
     *      controller.abort(); // aborted
     *      disposable[Symbol.dispose](); // safe to call after the listener fired
     *      console.log(controller.signal.listenerCount('abort')); // 0
     *      ```
     *
     *      @param signal the AbortSignal object to listen to
     *      @param func the handler for the abort event
     *      @return returns a Disposable object containing a `[Symbol.dispose]` method
     *
     */
    static addAbortListener(signal: Class_EventEmitter, func: (ev: FIBJS.GeneralObject)=>void): FIBJS.GeneralObject;

    /**
     * @description Creates a Promise resolved by the next occurrence of an event
     *
     *      The Promise resolves with the array of the emit arguments when the event fires; it rejects
     *      when `error` is emitted while waiting, unless the waited event is `error` itself, or when
     *      the signal option aborts. The temporary listeners are removed when the Promise settles.
     *
     *      options supports the following option:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "signal": null   // AbortSignal; aborting rejects the Promise with an AbortError
     *      });
     *      ```
     *
     *      Example — awaiting the next occurrence of an event:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      (async () => {
     *          const emitter = new EventEmitter();
     *          const waiting = EventEmitter.once(emitter, 'ready');
     *
     *          emitter.emit('ready', 200, 'ok');
     *          console.log(JSON.stringify(await waiting)); // [200,"ok"]
     *      })();
     *      ```
     *
     *      @param emitter the event emitter object to listen to
     *      @param ev the event name to listen for
     *      @param options optional parameter object
     *      @return returns a Promise that resolves with the array of event parameters
     *
     */
    static once(emitter: Class_EventEmitter, ev: any, options?: {
        signal?: Class_AbortSignal;
        close?: string[];
    }): FIBJS.GeneralObject;

    /**
     * @description Creates an async iterator that yields event occurrences
     *
     *      Each next() resolves with `{ value: [args...], done: false }` when the event fires and with
     *      `{ done: true }` after an event named in the `close` option fires or the signal aborts; an
     *      `error` event rejects the pending call. The listeners are registered when the iterator is
     *      created and removed when the iteration ends or the signal aborts.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "signal": null,   // AbortSignal; aborting rejects pending and future next() calls
     *          "close": []       // event names; the first one to fire ends the iteration
     *      });
     *      ```
     *
     *      Example — iterating the occurrences of an event:
     *      ```JavaScript
     *      const EventEmitter = require('events');
     *
     *      (async () => {
     *          const emitter = new EventEmitter();
     *          const iterator = EventEmitter.on(emitter, 'data', { close: ['end'] });
     *
     *          emitter.emit('data', 1);
     *          emitter.emit('data', 2);
     *          emitter.emit('end');
     *
     *          for await (const args of iterator)
     *              console.log(JSON.stringify(args)); // [1] then [2]
     *      })();
     *      ```
     *
     *      @param emitter the event emitter object to listen to
     *      @param ev the event name to listen for
     *      @param options optional parameter object
     *      @return returns an AsyncIterator object
     *
     */
    static on(emitter: Class_EventEmitter, ev: any, options?: {
        signal?: Class_AbortSignal;
        close?: string[];
    }): FIBJS.GeneralObject;

}

