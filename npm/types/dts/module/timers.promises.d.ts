/// <reference path="../_import/_fibjs.d.ts" />
// Hand-written `timers/promises` module (no IDL unit:
// fibjs/scripts/timers/promises.js).

declare module 'timers/promises' {
    import { Abortable } from 'events';

    /** The options both helpers accept: aborting the signal rejects with AbortError. */
    interface TimerOptions extends Abortable {
        ref?: boolean | undefined;
    }

    /**
     * @description Resolves with `value` after `delay` milliseconds (default 1)
     *
     *      An already-aborted `options.signal` rejects immediately; aborting it
     *      later rejects the pending Promise with an `AbortError`.
     */
    function setTimeout<T = void>(delay?: number, value?: T, options?: TimerOptions): Promise<T>;

    /**
     * @description Resolves with `value` on the next iteration of the event loop
     *
     *      Same abort semantics as setTimeout. fibjs also uses it to yield to
     *      the fiber scheduler, so `await setImmediate()` lets other fibers run.
     */
    function setImmediate<T = void>(value?: T, options?: TimerOptions): Promise<T>;

    /**
     * @description Yields `value` once per `delay` milliseconds
     *
     *      This function is an async iterator, not a promise: `for await (const v
     *      of setInterval(10, 'tick'))` yields `'tick'` once per tick.
     *
     *      The iteration ends when the consumer breaks out of the loop (the
     *      iterator is closed, which clears the timer); when `options.signal`
     *      aborts it rejects with an `AbortError` (including when the signal is
     *      already aborted).
     */
    function setInterval<T = void>(delay?: number, value?: T, options?: TimerOptions): NodeJS.AsyncIterator<T>;

    export { setTimeout, setImmediate, setInterval, TimerOptions };
}
