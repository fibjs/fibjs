var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');
var coroutine = require('coroutine');

// A post() only makes the woken fiber runnable: the waiter observes the new
// value after it is scheduled and (for the async form) after the promise
// callback job has run.  Poll for the observable state with a bound instead of
// assuming a fixed 1ms sleep is enough under loaded CI.
async function waitFor(pred, timeout = 1000) {
    var t0 = Date.now();
    while (!pred() && Date.now() - t0 < timeout)
        await coroutine.sleepAsync(1);
    return pred();
}

describe('lock', () => {
    it("Lock", () => {
        var l = new coroutine.Lock();

        var v = 100;

        function f() {
            l.acquire();
            v = 200;
            coroutine.sleep(1);
            v = 300;
            l.release();
        }

        coroutine.start(f);
        coroutine.sleep(1);
        l.acquire();
        assert.equal(300, v);
        l.release();
    });

    it("async Lock", async () => {
        var l = new coroutine.Lock();

        var v = 100;

        async function f() {
            await l.acquireAsync();
            v = 200;
            await coroutine.sleepAsync(1);
            v = 300;
            l.release();
        }

        coroutine.start(f);
        coroutine.sleep(1);
        await l.acquire();
        assert.equal(300, v);
        l.release();
    });

    it("Semaphore", () => {
        var sem = new coroutine.Semaphore();

        assert.equal(true, sem.trywait());
        assert.equal(false, sem.trywait());

        setImmediate(() => {
            sem.post();
        });
        assert.equal(true, sem.wait());

        var v = 100;
        var run = true;

        function f1() {
            while (run) {
                sem.wait();
                v++;
            }
        }

        var fiber = coroutine.start(f1);
        try {
            // coroutine.start() only queues the fiber: wait until it parks, then
            // until each post is observed by the woken fiber.
            assert.ok(test_util.waitUntil(() => sem.count() === 1, 1000), 'fiber did not park in semaphore.wait');
            assert.equal(100, v);

            sem.post();
            assert.ok(test_util.waitUntil(() => v === 101, 1000), 'woken waiter did not reach v === 101');

            for (var i = 0; i < 10; i++)
                sem.post();
            assert.ok(test_util.waitUntil(() => v === 111, 1000), 'woken waiter did not reach v === 111');
        } finally {
            run = false;
            sem.post();
            fiber.join();
        }

        var sem1 = new coroutine.Semaphore(0);

        setImmediate(() => {
            sem1.post();
        });
        assert.equal(true, sem1.wait(1000));
        assert.equal(false, sem1.wait(10));

        setImmediate(() => {
            sem1.post();
        });
        assert.equal(true, sem1.wait(1000));
    });

    it("async Semaphore", async () => {
        var sem = new coroutine.Semaphore();

        assert.equal(true, sem.trywait());
        assert.equal(false, sem.trywait());

        setImmediate(() => {
            sem.post();
        });
        assert.equal(true, await sem.waitAsync());

        var v = 100;
        var run = true;

        async function f1() {
            while (run) {
                await sem.waitAsync();
                v++;
            }
        }

        var fiber = coroutine.start(f1);
        try {
            // coroutine.start() only queues the fiber: wait until it parks, then
            // until each post is observed by the woken fiber.
            assert.ok(await waitFor(() => sem.count() === 1), 'fiber did not park in semaphore.waitAsync');
            assert.equal(100, v);

            sem.post();
            assert.ok(await waitFor(() => v === 101), 'woken waiter did not reach v === 101');

            for (var i = 0; i < 10; i++)
                sem.post();
            assert.ok(await waitFor(() => v === 111), 'woken waiter did not reach v === 111');
        } finally {
            run = false;
            sem.post();
            fiber.join();
        }

        var sem1 = new coroutine.Semaphore(0);

        setImmediate(() => {
            sem1.post();
        });
        assert.equal(true, await sem1.waitAsync(1000));
        assert.equal(false, await sem1.waitAsync(10));

        setImmediate(() => {
            sem1.post();
        });
        assert.equal(true, await sem1.waitAsync(1000));
    });

    it("Condition", () => {
        var v = 0;
        var cond = new coroutine.Condition();
        
        function f3() {
            cond.acquire();
            while (v <= 0)
                cond.wait();
            assert.equal(100, v);
            v += 100;
            cond.release();
        }

        coroutine.start(f3);

        cond.acquire();
        coroutine.sleep(1);
        cond.notify();
        coroutine.sleep(1);
        assert.equal(0, v);

        cond.acquire();
        v = 100;
        cond.notify();

        for (var i = 0; i < 100 && v === 100; i++)
            coroutine.sleep(1);
        assert.equal(200, v);
    });

    it("async Condition", async () => {
        var v = 0;
        var cond = new coroutine.Condition();

        async function f3() {
            await cond.acquireAsync();
            while (v <= 0)
                await cond.waitAsync();
            assert.equal(100, v);
            v += 100;
            cond.release();
        }

        coroutine.start(f3);

        await cond.acquireAsync();
        await coroutine.sleepAsync(1);
        cond.notify();
        await coroutine.sleepAsync(1);
        assert.equal(0, v);

        await cond.acquireAsync();
        v = 100;
        cond.notify();

        for (var i = 0; i < 100 && v === 100; i++)
            await coroutine.sleepAsync(1);
        assert.equal(200, v);
    });
});

