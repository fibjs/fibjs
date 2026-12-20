var { describe, it } = require('node:test');
var assert = require('test').assert;

var test_util = require('../test_util');

var coroutine = require("coroutine");
var timers = require("timers");
var util = require("util");

var os = require("os");

describe("timer", () => {
    describe("setTimeout undefined timeout", () => {
        function test(setTimeout) {
            var n = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            var t = setTimeout(() => n = 1);

            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            assert.equal(n, 0);
            for (var i = 0; i < 1000 && n == 0; i++)
                coroutine.sleep(10);

            assert.equal(n, 1);
            assert.isTrue(t.stopped);
            t = undefined;

            test_util.gc();
            no2 = test_util.countObject('Timer');
            assert.equal(no1, no2);
        }

        it("global setTimeout", () => {
            test(setTimeout);
        });

        it("global.setTimeout", () => {
            test(global.setTimeout);
        });

        it("timers.setTimeout", () => {
            test(timers.setTimeout);
        });
    });

    describe("setTimeout/clearTimeout", () => {
        function test(setTimeout, clearTimeout) {
            var n = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            var t = setTimeout((a) => n = a, 1, 1);

            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            assert.equal(n, 0);
            for (var i = 0; i < 1000 && n == 0; i++)
                coroutine.sleep(10);

            assert.equal(n, 1);
            assert.isTrue(t.stopped);
            t = undefined;

            test_util.gc();
            no2 = test_util.countObject('Timer');
            assert.equal(no1, no2);

            setTimeout((a) => n = a, Math.pow(2, 31), 3);

            var no3 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no3);
            assert.equal(n, 1);

            for (var i = 0; i < 1000 && n == 1; i++)
                coroutine.sleep(10);

            assert.equal(n, 3);

            var t = setTimeout(() => n = 5, Math.pow(2, 31) - 1);

            coroutine.sleep(100);
            assert.equal(n, 3);

            test_util.gc();
            var no4 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no4);
            clearTimeout(t);
            assert.isTrue(t.stopped);
            t = undefined;

            test_util.gc();

            no4 = test_util.countObject('Timer');
            assert.equal(no1, no4);
        }

        it("global setTimeout/global clearTimeout", () => {
            test(setTimeout, clearTimeout);
        });

        it("global.setTimeout/global.clearTimeout", () => {
            test(global.setTimeout, global.clearTimeout);
        });

        it("timers.setTimeout/timers.clearTimeout", () => {
            test(timers.setTimeout, timers.clearTimeout);
        });
    });

    describe("double clearTimeout", () => {
        function test(setTimeout, clearTimeout) {
            var t = setTimeout(() => n = 1, 1);

            clearTimeout(t);
            coroutine.sleep(100);
            assert.doesNotThrow(() => clearTimeout(t));
        }

        it("global clearTimeout", () => {
            test(setTimeout, clearTimeout);
        });

        it("global.clearTimeout", () => {
            test(global.setTimeout, global.clearTimeout);
        });

        it("timers.clearTimeout", () => {
            test(timers.setTimeout, timers.clearTimeout);
        });
    });

    describe("setImmediate", () => {
        function test(setImmediate) {
            var n = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            setImmediate((a) => n = a, 1);

            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            assert.equal(n, 0);
            for (var i = 0; i < 1000 && n == 0; i++)
                coroutine.sleep(1);
            assert.equal(n, 1);

            test_util.gc();
            no2 = test_util.countObject('Timer');
            assert.equal(no1, no2);
        }

        it("global setImmediate", () => {
            test(setImmediate);
        });

        it("global.setImmediate", () => {
            test(global.setImmediate);
        });

        it("timers.setImmediate", () => {
            test(timers.setImmediate);
        });
    });

    describe("clearImmediate", () => {
        function test(clearImmediate) {
            var n = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            var t = setImmediate(() => n = 1);

            assert.equal(n, 0);
            clearImmediate(t);
            assert.isTrue(t.stopped);
            t = undefined;
            coroutine.sleep(100);
            assert.equal(n, 0);

            test_util.gc();
            var no2 = test_util.countObject('Timer');
            assert.equal(no1, no2);
        }

        it("global clearImmediate", () => {
            test(clearImmediate);
        });

        it("global.clearImmediate", () => {
            test(global.clearImmediate);
        });

        it("timers.clearImmediate", () => {
            test(timers.clearImmediate);
        });
    });

    describe("setInterval/clearInterval", () => {
        function test(setInterval, clearInterval) {
            var n1 = 0;
            var n2 = 0;
            var n3 = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            var t1 = setInterval(() => n1++, 200);
            coroutine.sleep(10);
            clearInterval(t1);
            assert.isTrue(t1.stopped);
            t1 = undefined;

            var t2 = setInterval(() => n2++, Math.pow(2, 31));
            coroutine.sleep(100);
            clearInterval(t2);
            assert.isTrue(t2.stopped);
            t2 = undefined;

            var t3 = setInterval(() => n3++, Math.pow(2, 31) - 1);

            assert.equal(n1, 0);
            assert.greaterThan(n2, 0);
            assert.equal(n3, 0);
            coroutine.sleep(100);
            assert.equal(n1, 0);
            assert.greaterThan(n2, 0);
            assert.equal(n3, 0);

            test_util.gc();
            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            clearInterval(t3);
            assert.isTrue(t3.stopped);
            t3 = undefined;

            test_util.gc();
            var no3 = test_util.countObject('Timer');
            assert.equal(no2 - 1, no3);
        }

        it("global setInterval/global clearInterval", () => {
            test(setInterval, clearInterval);
        });

        it("global.setInterval/global.clearInterval", () => {
            test(global.setInterval, global.clearInterval);
        });

        it("timers.setInterval/timers.clearInterval", () => {
            test(timers.setInterval, timers.clearInterval);
        });
    });

    describe("clearInterval in callback", () => {
        function test(setInterval, clearInterval) {
            var n = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            setInterval(function () {
                n++;
                clearInterval(this);
                assert.isTrue(this.stopped);
            }, 1);

            setInterval(function () {
                n++;
                clearInterval(this);
                assert.isTrue(this.stopped);
            }, Math.pow(2, 31));

            var t = setInterval(() => n++, Math.pow(2, 31) - 1);

            assert.equal(n, 0);
            coroutine.sleep(100);
            assert.equal(n, 2);

            test_util.gc();
            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            clearInterval(t);
            t = undefined;

            coroutine.sleep(100);

            test_util.gc();
            var no3 = test_util.countObject('Timer');
            assert.equal(no2 - 1, no3);
        }

        it("global clearInterval", () => {
            test(setInterval, clearInterval);
        });

        it("global.clearInterval", () => {
            test(global.setInterval, global.clearInterval);
        });

        it("timers.clearInterval", () => {
            test(timers.setInterval, timers.clearInterval);
        });
    });

    function deadLoop(ms) {
        var tm = new Date().getTime() + ms;
        while (new Date().getTime() < tm);
    }

    describe("setHrInterval/clearHrInterval", () => {
        function test(setHrInterval, clearHrInterval) {
            var n1 = 0;
            var n2 = 0;
            var n3 = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            var t1 = setHrInterval(() => n1++, 50);
            deadLoop(10);
            clearHrInterval(t1);
            assert.isTrue(t1.stopped);
            t1 = undefined;

            var t2 = setHrInterval(() => n2++, Math.pow(2, 31));
            deadLoop(100);
            clearHrInterval(t2);
            t2 = undefined;

            var t3 = setHrInterval(() => n3++, Math.pow(2, 31) - 1);

            assert.equal(n1, 0);
            assert.greaterThan(n2, 0);
            assert.equal(n3, 0);
            deadLoop(100);
            assert.equal(n1, 0);
            assert.greaterThan(n2, 0);
            assert.equal(n3, 0);

            test_util.gc();
            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            clearHrInterval(t3);
            t3 = undefined;
            deadLoop(100);

            test_util.gc();
            var no3 = test_util.countObject('Timer');
            assert.equal(no2 - 1, no3);
        }

        it("global setHrInterval/global clearHrInterval", () => {
            test(setHrInterval, clearHrInterval);
        });

        it("global.setHrInterval/global.clearHrInterval", () => {
            test(global.setHrInterval, global.clearHrInterval);
        });

        it("timers.setHrInterval/timers.clearHrInterval", () => {
            test(timers.setHrInterval, timers.clearHrInterval);
        });
    });

    describe("clearHrInterval in callback", () => {
        function test(setHrInterval, clearHrInterval) {
            var n = 0;

            test_util.gc();
            var no1 = test_util.countObject('Timer');

            var t = setHrInterval(() => n++, Math.pow(2, 31) - 1);

            setHrInterval(function () {
                n++;
                clearHrInterval(this);
                assert.isTrue(this.stopped);
            }, 1);

            setHrInterval(function () {
                n++;
                clearHrInterval(this);
                assert.isTrue(this.stopped);
            }, Math.pow(2, 31));

            deadLoop(100);
            assert.equal(n, 2);

            test_util.gc();
            var no2 = test_util.countObject('Timer');
            assert.equal(no1 + 1, no2);

            clearHrInterval(t);
            t = undefined;

            deadLoop(100);

            test_util.gc();
            var no3 = test_util.countObject('Timer');
            assert.equal(no2 - 1, no3);
        }

        it("global clearHrInterval", () => {
            test(setHrInterval, clearHrInterval);
        });

        it("global.clearHrInterval", () => {
            test(global.setHrInterval, global.clearHrInterval);
        });

        it("timers.clearHrInterval", () => {
            test(timers.setHrInterval, timers.clearHrInterval);
        });
    });

    describe("timeout call", () => {
        it("js code", () => {
            function test1() {
                while (true);
            }

            var t1 = new Date();
            assert.throws(() => {
                timers.call(test1, 30);
            }, { number: 20021 });
            var t2 = new Date();
            assert.greaterThan(t2 - t1, 25);
            assert.lessThan(t2 - t1, 1000);
        });

        it("sleep", () => {
            function test2() {
                while (true)
                    coroutine.sleep(5);
            }

            var t1 = new Date();
            assert.throws(() => {
                timers.call(test2, 30);
            }, { number: 20021 });
            var t2 = new Date();
            assert.greaterThan(t2 - t1, 25);
            assert.lessThan(t2 - t1, 1000);
        });

        it("10 times sleep", () => {
            function test2() {
                while (true)
                    coroutine.sleep(2);
            }

            assert.throws(() => {
                timers.call(test2, 30);
            }, { number: 20021 });
        });

        it("util.format", () => {
            function test3() {
                while (true)
                    util.format(new Date());
            }

            var t1 = new Date();
            assert.throws(() => {
                timers.call(test3, 30);
            }, { number: 20021 });
            var t2 = new Date();
            assert.greaterThan(t2 - t1, 25);
            assert.lessThan(t2 - t1, 1000);
        });

        it("error", () => {
            function test4() {
                throw Error(100);
            }

            assert.throws(() => {
                timers.call(test4, 30);
            }, { message: '100' });
        });

        it("require", () => {
            function test5() {
                require('./fixtures/tm1.js');
            }

            // note: carries residual syscall=open context from module resolution
            assert.throws(() => {
                timers.call(test5, 30);
            }, { number: 20021 });
        });

        it("run", () => {
            function test6() {
                run('./fixtures/tm1.js');
            }

            assert.throws(() => {
                timers.call(test6, 30);
            }, { number: 20021 });
        });
    });

    describe("queueMicrotask", () => {
        it("should execute microtask callback", () => {
            var called = false;
            queueMicrotask(() => {
                called = true;
            });
            coroutine.sleep(10);
            assert.strictEqual(called, true);
        });

        it("should execute after synchronous code", () => {
            var order = [];
            order.push(1);
            queueMicrotask(() => {
                order.push(3);
            });
            order.push(2);
            coroutine.sleep(10);
            assert.deepStrictEqual(order, [1, 2, 3]);
        });

        it("should execute multiple microtasks in order", () => {
            var order = [];
            queueMicrotask(() => {
                order.push(1);
            });
            queueMicrotask(() => {
                order.push(2);
            });
            queueMicrotask(() => {
                order.push(3);
            });
            coroutine.sleep(10);
            assert.deepStrictEqual(order, [1, 2, 3]);
        });

        it("should be a global function", () => {
            assert.strictEqual(typeof queueMicrotask, 'function');
        });

        it("should throw on non-function argument", () => {
            assert.throws(() => {
                queueMicrotask(123);
            }, { name: 'TypeError', number: 20005 });
            assert.throws(() => {
                queueMicrotask('string');
            }, { name: 'TypeError', number: 20005 });
        });
    });
});


describe("timer Node.js additions", () => {
    it("setInterval defaults the delay to 1ms like setTimeout", () => {
        var fired = 0;
        var t = timers.setInterval(function () { fired++; if (fired === 2) this.clear(); });
        assert.equal(t.stopped, false);
        coroutine.sleep(50);
        assert.ok(fired >= 2, 'fired ' + fired);
    });

    it("timers/promises exposes a setInterval iterator", () => {
        assert.equal(typeof require('timers/promises').setInterval, 'function');
    });

    it("timers/promises.setInterval yields the value per tick and stops on break", () => {
        var tp = require('timers/promises');
        var t0 = Date.now();
        var n = 0;

        (async () => {
            for await (const v of tp.setInterval(10, 'tick')) {
                assert.equal(v, 'tick');
                if (++n === 3) break;
            }
        })();

        var deadline = Date.now() + 2000;
        while (n < 3 && Date.now() < deadline)
            coroutine.sleep(5);

        assert.equal(n, 3);
        assert.ok(Date.now() - t0 >= 20);
    });

    it("timers/promises.setInterval rejects with AbortError when the signal aborts", () => {
        var tp = require('timers/promises');
        var ctrl = new AbortController();
        var ticks = 0;
        var aborted = null;
        var done = false;

        timers.setTimeout(() => ctrl.abort(), 40);

        (async () => {
            try {
                for await (const v of tp.setInterval(10, 'tick', { signal: ctrl.signal })) {
                    assert.equal(v, 'tick');
                    ticks++;
                }
            } catch (e) {
                aborted = e;
            } finally {
                done = true;
            }
        })();

        var deadline = Date.now() + 2000;
        while (!done && Date.now() < deadline)
            coroutine.sleep(5);

        assert.equal(done, true);
        assert.ok(aborted && aborted.name === 'AbortError' && aborted.code === 'ABORT_ERR',
            'expected AbortError, got: ' + (aborted && aborted.name));
        assert.ok(ticks >= 1, 'ticks ' + ticks);
        assert.ok(ticks < 20, 'the iterator must stop, ticks ' + ticks);
    });

    it("timers/promises.setInterval rejects when already aborted", () => {
        var tp = require('timers/promises');
        var ctrl = new AbortController();
        ctrl.abort();

        var ticks = 0;
        var aborted = null;
        var done = false;
        (async () => {
            try {
                for await (const v of tp.setInterval(10, 'tick', { signal: ctrl.signal }))
                    ticks++;
            } catch (e) {
                aborted = e;
            } finally {
                done = true;
            }
        })();

        var deadline = Date.now() + 1000;
        while (!done && Date.now() < deadline)
            coroutine.sleep(5);

        assert.equal(ticks, 0);
        assert.equal(done, true);
        assert.ok(aborted && aborted.name === 'AbortError' && aborted.code === 'ABORT_ERR',
            'expected AbortError, got: ' + (aborted && aborted.name));
    });
});

describe("timer ref/unref liveness", () => {
    // ref()/unref() change only whether the timer contributes to process
    // liveness. The deadline itself is owned by the timer transaction and is
    // unaffected; a timer that reaches its end (fired, cleared or stopped by a
    // teardown) has no handle left, so both calls are no-ops afterwards.
    function timerCount() {
        return process.getActiveResourcesInfo().filter((name) => name === 'Timer').length;
    }

    it("ref() and unref() are chainable and only change liveness", () => {
        var before = timerCount();
        var t = timers.setTimeout(() => {}, 60000);

        assert.equal(timerCount(), before + 1);

        assert.strictEqual(t.unref(), t);
        assert.equal(timerCount(), before);

        assert.strictEqual(t.ref(), t);
        assert.equal(timerCount(), before + 1);

        t.clear();
        assert.equal(timerCount(), before);
    });

    it("keeps an unref()ed interval ticking", () => {
        var before = timerCount();
        var ticks = 0;
        var tick = timers.setInterval(() => ticks++, 10);
        var keep = timers.setTimeout(() => {}, 5000);

        tick.unref();

        // Not a live resource anymore, but still armed: unref() moves the timer
        // out of the process lifetime, it does not cancel the deadline.
        assert.equal(timerCount(), before + 1); // only keep remains live

        // Poll with a generous deadline instead of assuming two 10ms deadlines
        // fit in a fixed sleep: a loaded CI runner can stall the timer thread
        // well past the interval.
        var deadline = Date.now() + 2000;
        while (ticks < 2 && Date.now() < deadline)
            coroutine.sleep(5);
        assert.isTrue(ticks >= 2, 'ticks ' + ticks);

        tick.clear();
        keep.clear();
        assert.equal(timerCount(), before);
    });

    it("ignores ref() after the timer finished", () => {
        var before = timerCount();

        // Cleared: the transaction is over. A keepalive taken now would have no
        // end left to release it, so the timer would pin the process forever.
        var cleared = timers.setTimeout(() => {}, 60000);
        cleared.clear();
        assert.strictEqual(cleared.ref(), cleared);
        assert.equal(timerCount(), before, 'ref() must not resurrect a cleared timer');
        cleared.clear();
        cleared.unref();
        assert.equal(timerCount(), before);

        // Fired: same state, the timer has already delivered its callback.
        var fired = timers.setTimeout(() => {}, 1);
        for (var i = 0; i < 200 && !fired.stopped; i++)
            coroutine.sleep(5);
        assert.isTrue(fired.stopped);

        fired.ref();
        assert.equal(timerCount(), before, 'ref() must not resurrect a fired timer');
        fired.unref();
        assert.equal(timerCount(), before);
    });

    it("timers/promises honors the ref option", async () => {
        var tp = require('timers/promises');
        var before = timerCount();

        var ctrl = new AbortController();
        var unrefed = tp.setTimeout(60000, null, { ref: false, signal: ctrl.signal });
        assert.equal(timerCount(), before, 'ref: false must not keep the timer live');
        ctrl.abort();
        await unrefed.catch(() => { });
        assert.equal(timerCount(), before);

        var ctrl2 = new AbortController();
        var refed = tp.setTimeout(60000, null, { signal: ctrl2.signal });
        assert.equal(timerCount(), before + 1, 'default ref keeps the timer live');
        ctrl2.abort();
        await refed.catch(() => { });
        assert.equal(timerCount(), before);

        var ctrl3 = new AbortController();
        var it = tp.setInterval(50, 'tick', { ref: false, signal: ctrl3.signal });
        var pending = it.next();
        assert.equal(timerCount(), before, 'setInterval ref: false must not keep the timer live');
        assert.deepStrictEqual(await pending, { value: 'tick', done: false });
        ctrl3.abort();
        await it.next().catch(() => { });
        assert.equal(timerCount(), before);
    });
});
