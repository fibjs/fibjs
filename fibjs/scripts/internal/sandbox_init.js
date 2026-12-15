'use strict';

// Sandbox global initialization - loaded once at startup.
// Registers all Web API globals that fibjs JS/C++ layers don't provide natively.

const DOMException = require('./domexception');
const {
    AbortError,
    TimeoutError,
    errorTypes,
    getErrorType,
    createError,
} = require('./errors');
require('./webstream');

function defineGlobalIfMissing(name, value) {
    if (!(name in globalThis)) {
        Object.defineProperty(globalThis, name, {
            value,
            writable: true,
            enumerable: false,
            configurable: true,
        });
    }
}

// Centralize predefined error-type registration here so JS and C++ layers have
// a single startup path for global error constructors.
defineGlobalIfMissing('DOMException', DOMException);
defineGlobalIfMissing('AbortError', AbortError);
defineGlobalIfMissing('TimeoutError', TimeoutError);

// CustomEvent: the DOM event carrying an application payload.  `Event` already
// accepts the EventInit dictionary (bubbles/cancelable/composed), so extending it
// only has to keep `detail`, which is the one field CustomEvent adds.
if (typeof CustomEvent === 'undefined' && typeof Event === 'function') {
    class CustomEvent extends Event {
        constructor(type, eventInitDict) {
            super(type, eventInitDict);
            var init = eventInitDict || {};
            Object.defineProperty(this, 'detail', {
                value: init.detail,
                writable: false,
                enumerable: true,
                configurable: true,
            });
        }
    }
    defineGlobalIfMissing('CustomEvent', CustomEvent);
}

// Global Response is the promise variant of HttpResponse (Isolate.cpp
// installs getAsyncModule). Its static factories are still implemented by
// the sync C++ class and return sync HttpResponse instances, and the read
// json() inherits HttpMessage's Content-Type check; both are aligned with the
// Web Response surface here while http.Response keeps the fiber behavior.
(function installGlobalResponseCompat() {
    if (typeof Response !== 'function' || !Response.prototype)
        return;

    ['json', 'redirect', 'error'].forEach(function (name) {
        var factory = Response[name];
        if (typeof factory !== 'function')
            return;

        var wrapped = function () {
            var res = factory.apply(this, arguments);
            if (res && typeof res === 'object' &&
                Object.getPrototypeOf(res) !== Response.prototype)
                Object.setPrototypeOf(res, Response.prototype);
            return res;
        };
        Object.defineProperty(wrapped, 'name', { value: name, configurable: true });
        Object.defineProperty(Response, name, {
            value: wrapped,
            writable: true,
            enumerable: true,
            configurable: true,
        });
    });

    var readJson = Response.prototype.json;
    if (typeof readJson !== 'function')
        return;

    var wrappedJson = function () {
        if (arguments.length === 0) {
            var contentType = '';
            if (typeof this.firstHeader === 'function')
                contentType = this.firstHeader('Content-Type') || '';
            if (String(contentType).toLowerCase().indexOf('json') === -1)
                return this.text().then(function (text) {
                    return JSON.parse(text);
                });
        }
        return readJson.apply(this, arguments);
    };
    Object.defineProperty(Response.prototype, 'json', {
        value: wrappedJson,
        writable: true,
        enumerable: true,
        configurable: true,
    });
})();

// process.hrtime.bigint() - Node.js compat: returns high-res time as BigInt nanoseconds
if (typeof process !== 'undefined' && typeof process.hrtime === 'function' && typeof process.hrtime.bigint !== 'function') {
    process.hrtime.bigint = function () {
        var t = process.hrtime();
        return BigInt(t[0]) * 1000000000n + BigInt(t[1]);
    };
}

// events module Node.js surface: the two registry symbols, getEventListeners and
// the static broadcast forms of setMaxListeners/getMaxListeners.
//
// The events module object *is* the EventEmitter class in fibjs, and its class
// method table (events.cpp) is what every emitter shares, so the broadcast forms
// cannot be installed there: `setMaxListeners(n, ...targets)` would have to take
// a different argument list than the instance form `setMaxListeners(n)`, which
// the table does not support.  They are added on the module object instead, so
// `events.setMaxListeners` shadows the class entry while every emitter instance
// keeps the chainable single-argument method.
(function installEventsCompat() {
    var events;
    try {
        events = require('events');
    } catch (e) {
        return;
    }

    // Symbol.for is the registry form Node uses, so the same symbol is reachable
    // from another realm and `Symbol.keyFor(events.errorMonitor)` is
    // 'nodejs.errorMonitor'.
    function defineStatic(name, value) {
        Object.defineProperty(events, name, {
            value: value,
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }

    defineStatic('errorMonitor', Symbol.for('nodejs.errorMonitor'));
    defineStatic('captureRejectionSymbol', Symbol.for('nodejs.rejection'));

    // Node delegates to emitter.listeners(type); a missing type is an empty
    // array, and a non-emitter is a TypeError.
    defineStatic('getEventListeners', function getEventListeners(target, type) {
        if (target && typeof target.listeners === 'function')
            return target.listeners(type);

        var err = new TypeError('The "target" argument must be an instance of EventEmitter.');
        err.code = 'ERR_INVALID_ARG_TYPE';
        throw err;
    });

    // The static broadcast forms.  A target list of emitters forwards the value
    // to each one; without targets the process-wide default changes, which is
    // what `events.setMaxListeners(n)` means in Node.
    var instanceSetMaxListeners = events.prototype.setMaxListeners;
    var instanceGetMaxListeners = events.prototype.getMaxListeners;

    defineStatic('setMaxListeners', function setMaxListeners(n) {
        if (arguments.length <= 1)
            return events.defaultMaxListeners = n;

        for (var i = 1; i < arguments.length; i++)
            instanceSetMaxListeners.call(arguments[i], n);
    });

    defineStatic('getMaxListeners', function getMaxListeners(target) {
        if (arguments.length === 0)
            return events.defaultMaxListeners;

        return instanceGetMaxListeners.call(target);
    });

    // dispatchEvent makes the EventEmitter/EventTarget alias usable the way the
    // Web API is: the listener receives the Event object itself, and the return
    // value is "not canceled".  DOMEvent#target/currentTarget are read-only in
    // this release and stay null, so a handler that reads ev.target still gets
    // null -- that limitation is documented rather than faked here.
    if (typeof events.prototype.dispatchEvent !== 'function') {
        Object.defineProperty(events.prototype, 'dispatchEvent', {
            value: function dispatchEvent(event) {
                if (!event || typeof event.type !== 'string') {
                    var err = new TypeError('The "event" argument must be an object with a string "type".');
                    err.code = 'ERR_INVALID_ARG_TYPE';
                    throw err;
                }
                this.emit(event.type, event);
                return !event.defaultPrevented;
            },
            writable: true,
            enumerable: false,
            configurable: true,
        });
    }
})();

// util Node.js surface: the two customization symbols and inspect.defaultOptions.
//
// The symbols use Symbol.for so they are the registry keys Node uses and the
// same keys are reachable from another realm; `defaultOptions` is a plain object
// pre-seeded with fibjs's current defaults, so reading it reports what inspect
// actually does and writing it changes the defaults of later calls.
(function installUtilCompat() {
    var util;
    try {
        util = require('util');
    } catch (e) {
        return;
    }

    function defineStatic(target, name, value) {
        if (target === null || (typeof target !== 'object' && typeof target !== 'function'))
            return;
        if (Object.prototype.hasOwnProperty.call(target, name))
            return;

        Object.defineProperty(target, name, {
            value: value,
            writable: true,
            enumerable: false,
            configurable: true,
        });
    }

    if (typeof util.inspect === 'function') {
        defineStatic(util.inspect, 'custom', Symbol.for('nodejs.util.inspect.custom'));
        defineStatic(util.inspect, 'defaultOptions', {
            colors: true,
            depth: 4,
            maxArrayLength: 100,
            maxStringLength: 10000,
        });
    }

    if (typeof util.promisify === 'function')
        defineStatic(util.promisify, 'custom', Symbol.for('nodejs.util.promisify.custom'));
})();

// AbortSignal.any accepts any iterable, not only an Array.
//
// The native entry takes an Array and throws 20005 for anything else, while Node
// accepts every iterable (a Set, a generator, another signal collection).  The
// wrapper only expands the argument and leaves the element checks to the native
// implementation, so a non-signal element still throws.
(function installAbortSignalAny() {
    var signals = globalThis.AbortSignal;
    if (!signals || typeof signals.any !== 'function')
        return;

    var nativeAny = signals.any;

    Object.defineProperty(signals, 'any', {
        value: function any(iterable) {
            if (iterable !== null && iterable !== undefined
                && typeof iterable !== 'string'
                && typeof iterable[Symbol.iterator] === 'function')
                iterable = Array.from(iterable);

            return nativeAny.call(this, iterable);
        },
        writable: true,
        enumerable: false,
        configurable: true,
    });
})();

// `fs.WriteStream` and `fs.ReadStream` are the same native class, because a
// fibjs file stream is one descriptor whose direction comes from `flags`. That
// leaves one thing to fix in JS: the native constructor defaults to `flags: 'r'`,
// which is right for a read stream and wrong for a write stream - Node's
// WriteStream creates the file with `'w'`, and a package that calls
// `new fs.WriteStream(path)` expects the file to exist afterwards.
//
// A subclass supplies the default. It is a subclass rather than a second native
// class so the stream type stays the one the rest of the runtime knows, and
// `instanceof fs.ReadStream` keeps working for it.
function installWriteStream() {
    var fs;
    try {
        fs = require('fs');
    } catch (e) {
        return;
    }

    var Base = fs.ReadStream;
    if (typeof Base !== 'function' || fs.WriteStream !== Base)
        return;

    class WriteStream extends Base {
        constructor(path, options) {
            // A flags string is the shorthand `new fs.WriteStream(path, 'w')`,
            // and it is the caller's decision, so it is passed straight through.
            if (typeof options === 'string') {
                super(path, options);
                return;
            }

            // Otherwise fill in the default the native constructor gets wrong
            // for a write stream. An explicit flags - including '' - is kept.
            var opts = Object.assign({}, options);
            if (opts.flags === undefined)
                opts.flags = 'w';

            super(path, opts);
        }
    }

    Object.defineProperty(WriteStream, 'name', { value: 'WriteStream', configurable: true });

    fs.WriteStream = WriteStream;
}

installWriteStream();

// Export JS helper methods for C++ native objects to call.
// The returned object is saved by SandBox::installBuffer() into Isolate,
// and individual methods are retrieved by C++ code (e.g. AsyncStream::pipe).
module.exports = {
    pipe: require('./pipe'),
    errorTypes,
    getErrorType,
    createError,
};
