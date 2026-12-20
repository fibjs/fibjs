'use strict';

// timers/promises - Promise-based timer functions (Node.js compatibility)
// Usage: import { setTimeout, setImmediate } from 'node:timers/promises';

const {
    createError,
} = require('internal/errors');

function applyRef(timer, options) {
    if (!options)
        return;
    if (options.ref === false) {
        if (typeof timer.unref === 'function')
            timer.unref();
    } else if (options.ref === true) {
        if (typeof timer.ref === 'function')
            timer.ref();
    }
}

/**
 * Returns a Promise that resolves after the given delay in milliseconds.
 * @param {number} delay - Milliseconds to wait. Default: 1.
 * @param {*} value - The value to resolve with. Default: undefined.
 * @param {object} options - Optional: { signal: AbortSignal, ref?: boolean }
 */
function setTimeout(delay = 1, value, options) {
    return new Promise((resolve, reject) => {
        const signal = options && options.signal;
        if (signal && signal.aborted) {
            reject(createError('AbortError'));
            return;
        }

        let onAbort;
        const timer = global.setTimeout(() => {
            if (signal)
                signal.removeEventListener('abort', onAbort);
            resolve(value);
        }, delay);
        applyRef(timer, options);

        if (signal) {
            onAbort = () => {
                global.clearTimeout(timer);
                signal.removeEventListener('abort', onAbort);
                reject(createError('AbortError'));
            };
            signal.addEventListener('abort', onAbort, { once: true });
        }
    });
}

/**
 * Returns a Promise that resolves on the next iteration of the event loop.
 * @param {*} value - The value to resolve with. Default: undefined.
 * @param {object} options - Optional: { signal: AbortSignal, ref?: boolean }
 */
function setImmediate(value, options) {
    return new Promise((resolve, reject) => {
        const signal = options && options.signal;
        if (signal && signal.aborted) {
            reject(createError('AbortError'));
            return;
        }

        let onAbort;
        const timer = global.setImmediate(() => {
            if (signal)
                signal.removeEventListener('abort', onAbort);
            resolve(value);
        });
        applyRef(timer, options);

        if (signal) {
            onAbort = () => {
                global.clearImmediate(timer);
                signal.removeEventListener('abort', onAbort);
                reject(createError('AbortError'));
            };
            signal.addEventListener('abort', onAbort, { once: true });
        }
    });
}

/**
 * Yields `value` once per `delay` milliseconds, like Node's
 * `timers/promises.setInterval`. Breaking out of the loop clears the timer.
 * Aborting `options.signal` rejects the pending iteration with an AbortError.
 *
 * @param {number} delay - Milliseconds between iterations. Default: 1.
 * @param {*} value - Value yielded on every iteration.
 * @param {object} options - Optional: { signal: AbortSignal, ref?: boolean }
 */
async function* setInterval(delay = 1, value, options) {
    const signal = options && options.signal;

    if (signal && signal.aborted)
        throw createError('AbortError');

    let resolveNext = null;
    let rejectNext = null;

    const timer = global.setInterval(() => {
        const resolve = resolveNext;
        resolveNext = null;
        rejectNext = null;
        if (resolve)
            resolve();
    }, delay);
    applyRef(timer, options);

    // An abort wakes the loop and rejects the pending next() immediately, so a
    // slow interval still reacts to cancellation without waiting for the tick.
    const onAbort = () => {
        const reject = rejectNext;
        resolveNext = null;
        rejectNext = null;
        if (reject)
            reject(createError('AbortError'));
    };
    if (signal)
        signal.addEventListener('abort', onAbort, { once: true });

    try {
        while (true) {
            if (signal && signal.aborted)
                throw createError('AbortError');

            await new Promise((resolve, reject) => {
                resolveNext = resolve;
                rejectNext = reject;
            });

            if (signal && signal.aborted)
                throw createError('AbortError');

            yield value;
        }
    } finally {
        global.clearInterval(timer);
        if (signal)
            signal.removeEventListener('abort', onAbort);
    }
}

module.exports = { setTimeout, setImmediate, setInterval };

