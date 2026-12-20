'use strict';

// Shared implementation of stream.addAbortSignal(signal, stream) and the
// constructor option `signal`, so the JS stream classes don't depend on
// stream.js at require time.
const installed = new WeakSet();

function addAbortSignal(signal, stream) {
    if (signal == null || typeof signal.addEventListener !== 'function')
        throw new TypeError('The "signal" argument must be an AbortSignal.');

    if (stream == null || typeof stream.destroy !== 'function')
        throw new TypeError('The "stream" argument must be a stream with a destroy method.');

    const onAbort = () => {
        stream.destroy(signal.reason);
    };

    if (signal.aborted) {
        // defer, so the caller gets the return value before the destruction
        // (and so a synchronous destroy cannot unwind the caller's stack)
        process.nextTick(onAbort);
    } else {
        signal.addEventListener('abort', onAbort, { once: true });
    }

    return stream;
}

function installAbortSignal(signal, stream) {
    if (installed.has(stream))
        return stream;
    installed.add(stream);
    return addAbortSignal(signal, stream);
}

module.exports = addAbortSignal;
module.exports.addAbortSignal = addAbortSignal;
module.exports.installAbortSignal = installAbortSignal;
