/*
 * leak_wait.js — scene: a fiber parked on a user-level wait
 *
 * The test leaves a fiber blocked on coroutine.Event#wait() that is never set,
 * so the process cannot exit. A wait owns no isolate reference: the holder list
 * stays empty and only the watchdog's `waits` section names the hang.
 * Expects: watchdog fires, exit 124; report shows waiter:event, no live holder.
 */
var { describe, it } = require('node:test');
var coroutine = require('coroutine');

describe('leak wait', () => {
    it('leave a fiber parked on an event', () => {
        var ev = new coroutine.Event();
        global.leakedEvent = ev;

        coroutine.start(() => {
            ev.wait();
        });
    });
});
