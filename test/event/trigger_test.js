var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var events = require('events');
var util = require('util');

function evevt_test(name, e) {
    describe(name, () => {
        var v1, v2;

        function t1(a1, a2) {
            assert.equal(this, e);
            v1 = v1 + a1 - a2 + 1234;
        }

        function t2(a1, a2) {
            assert.equal(this, e);
            v2 = v2 + a1 - a2 + 4321;
        }

        beforeEach(() => {
            v1 = 123456;
            v2 = 654321;
        });

        it("on", () => {
            assert.equal(e.on('test', t1), e);
            assert.isTrue(e.emit('test', 200, 100));
            assert.equal(124790, v1);
            assert.equal(654321, v2);

            assert.equal(e.on('test', t2), e);
            assert.isTrue(e.emit('test', 2000, 1000));
            assert.equal(127024, v1);
            assert.equal(659642, v2);
        });

        it("listenerCount", () => {
            assert.equal(e.listenerCount('test'), 2);
            assert.equal(events.listenerCount(e, 'test'), 2);
        });

        it("prependListener", () => {
            v1 = v2 = 0;
            assert.equal(e.prependListener('test', t1), e);
            assert.isTrue(e.emit('test', 200, 100));
            assert.equal(2668, v1);
            assert.equal(4421, v2);

            assert.equal(e.prependListener('test', t2), e);
            assert.isTrue(e.emit('test', 2000, 1000));
            assert.equal(7136, v1);
            assert.equal(15063, v2);
        });

        it("off", () => {
            assert.equal(e.off('test', t1), e);
            assert.isTrue(e.emit('test', 20, 10));
            assert.equal(124700, v1);
            assert.equal(662983, v2);
        });

        it("prependOnceListener", () => {
            assert.equal(e.prependOnceListener('test', t1), e);
            assert.isTrue(e.emit('test', 20, 10));
            assert.equal(125944, v1);
            assert.equal(662983, v2);
        });

        it("once", () => {
            assert.equal(e.once('test', t1), e);
            assert.isTrue(e.emit('test', 20, 10));
            assert.equal(125944, v1);
            assert.equal(662983, v2);
        });

        it("off all", () => {
            assert.equal(e.off('test', t1), e);
            assert.equal(e.off('test', t2), e);
            assert.equal(e.off('test', t2), e);
            assert.isFalse(e.emit('test', 20, 10));
            assert.equal(123456, v1);
            assert.equal(654321, v2);
        });

        it("addEventListener", () => {
            assert.equal(e.addEventListener('test7', t1), e);
            assert.isTrue(e.emit('test7', 200, 100));
            assert.equal(124790, v1);
            assert.equal(654321, v2);

            assert.equal(e.addEventListener('test8', t2, {
                once: true
            }), e);
            assert.isTrue(e.emit('test8', 200, 100));
            assert.equal(124790, v1);
            assert.equal(658742, v2);

            assert.isFalse(e.emit('test8', 200, 100));
            assert.equal(124790, v1);
            assert.equal(658742, v2);
        });

        it("removeEventListener", () => {
            assert.equal(e.removeEventListener('test', t1), e);
            assert.isFalse(e.emit('test', 20, 10));
            assert.equal(123456, v1);
            assert.equal(654321, v2);
        });

        it("on({...})", () => {
            assert.equal(e.on({
                test: t1,
                test1: t2
            }), e);
            assert.isTrue(e.emit('test', 20, 10));
            assert.equal(124700, v1);
            assert.equal(654321, v2);
            assert.isTrue(e.emit('test1', 20, 10));
            assert.equal(124700, v1);
            assert.equal(658652, v2);
        });

        it("off({...})", () => {
            assert.equal(e.off({
                test: t1,
                test1: t2
            }), e);
            assert.isFalse(e.emit('test', 20, 10));
            assert.isFalse(e.emit('test1', 20, 10));
            assert.equal(123456, v1);
            assert.equal(654321, v2);
        });

        it("off(name)", () => {
            assert.equal(e.on('test', t1), e);
            assert.equal(e.on('test', t2), e);
            e.emit('test', 20, 10);
            assert.equal(124700, v1);
            assert.equal(658652, v2);

            assert.equal(e.off("test"), e);

            e.emit('test', 20, 10);
            assert.equal(124700, v1);
            assert.equal(658652, v2);
        });

        it("more than on listeners", () => {
            assert.equal(e.on('test', t1), e);
            assert.equal(e.once('test', t1), e);
            e.emit('test', 20, 10);
            assert.equal(125944, v1);
            assert.equal(654321, v2);

            e.emit('test', 20, 10);
            assert.equal(127188, v1);
            assert.equal(654321, v2);
        });

        it("order", () => {
            var res = [];
            var fn1 = () => {
                res.push(1);
            };
            var fn2 = () => {
                res.push(2);
            };
            assert.equal(e.on('order', fn1), e);
            assert.equal(e.on('order', fn2), e);
            assert.equal(e.on('order', fn1), e);
            assert.equal(e.on('order', fn2), e);
            assert.equal(e.on('order', fn1), e);

            e.emit('order');
            assert.deepEqual(res, [
                1, 2, 1, 2, 1
            ]);

            e.off('order', fn1);
            res = [];

            e.emit('order');
            assert.deepEqual(res, [
                1, 2, 1, 2
            ]);

            e.off('order', fn1);
            res = [];

            e.emit('order');
            assert.deepEqual(res, [
                1, 2, 2
            ]);

            e.off('order', fn2);
            res = [];

            e.emit('order');
            assert.deepEqual(res, [
                1, 2
            ]);

            e.off('order');
        });

        it("on error", () => {
            e.on('error', () => { });
            e.emit('error');
            e.off('error');

            e.on('error', () => {
                throw new Error('error');
            });
            assert.throws(() => {
                e.emit('error');
            }, { name: 'Error' });
            e.off('error');

            e.on('error', () => { });
            e.on('error', () => {
                throw new Error('error');
            });
            assert.throws(() => {
                e.emit('error');
            }, { name: 'Error', number: 20011 });
            e.off('error');
        });

        it("listeners(name)", () => {
            assert.equal(e.on('test1', t1), e);
            assert.equal(e.on('test1', t2), e);
            assert.deepEqual(e.listeners("test1"), [t1, t2]);

            assert.equal(e.off('test1', t1), e);
            assert.deepEqual(e.listeners("test1"), [t2]);
        });

        it("removeAllListeners(name)", () => {
            assert.equal(e.on('test2', t1), e);
            assert.equal(e.on('test2', t2), e);

            assert.equal(e.on('test3', t1), e);
            assert.equal(e.on('test3', t2), e);

            e.emit('test2', 20, 10);
            assert.equal(124700, v1);

            assert.equal(e.removeAllListeners(['test2', "test3"]), e);

            e.emit('test2', 20, 10);
            assert.equal(124700, v1);
        });

        it("removeAllListeners(name)", () => {
            assert.equal(e.on('test2', t1), e);
            assert.equal(e.on('test2', t2), e);

            assert.equal(e.on('test3', t1), e);
            assert.equal(e.on('test3', t2), e);

            e.emit('test2', 20, 10);
            assert.equal(124700, v1);

            assert.equal(e.removeAllListeners(), e);

            e.emit('test2', 20, 10);
            assert.equal(124700, v1);
        });

        it("eventNames()", () => {
            e.on('test', t1);
            e.on('test1', t1);
            e.on('test2', t1);
            e.on('test3', t1);
            e.on('test4', t1);
            assert.deepEqual(e.eventNames(), [
                "test",
                "test1",
                "test2",
                "test3",
                "test4",
            ]);
        });

        it("getMaxListeners()", () => {
            assert.equal(e.getMaxListeners(), 10);
        });

        it("setMaxListeners()", () => {
            e.setMaxListeners(1);
            assert.equal(e.getMaxListeners(), 1);
        });

        describe("newListener Event", () => {
            it("once", () => {
                var type, fn;

                var _fn1 = () => { };
                var _fn2 = () => { };

                e.once('newListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.once('a', _fn1);
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.once('a', _fn2);
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.on('newListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.once('a', _fn2);
                assert.equal(type, 'a');
                assert.deepEqual(_fn2, fn);

                e.off('newListener');
            });

            it("on", () => {
                var type, fn;

                var _fn1 = () => { };
                var _fn2 = () => { };

                e.once('newListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.on('a', _fn1);
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.on('a', _fn2);
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.on('newListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.on('a', _fn2);
                assert.equal(type, 'a');
                assert.deepEqual(_fn2, fn);

                e.off('newListener');
                e.off('a');
            });
        });

        describe("removeListener Event", () => {
            it("once", () => {
                var type, fn;

                var _fn1 = () => { };
                var _fn2 = () => { };

                e.once('removeListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.once('a', _fn1);
                e.emit('a');
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.once('a', _fn2);
                e.emit('a');
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.on('removeListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.once('a', _fn2);
                e.emit('a');
                assert.equal(type, 'a');
                assert.deepEqual(_fn2, fn);

                e.off('removeListener');
            });

            it("on", () => {
                var type, fn;

                var _fn1 = () => { };
                var _fn2 = () => { };

                e.once('removeListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.on('a', _fn1);
                e.off('a', _fn1);
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.on('a', _fn2);
                assert.equal(type, 'a');
                assert.deepEqual(_fn1, fn);

                e.on('removeListener', (...argvs) => {
                    type = argvs[0];
                    fn = argvs[1];
                });

                e.on('a', _fn2);
                e.off('a', _fn2);
                assert.equal(type, 'a');
                assert.deepEqual(_fn2, fn);

                e.off('removeListener');
                e.off('a');
            });

            it("off all", () => {
                var _fn1 = () => { };
                var _fn2 = () => { };
                var fns = [];

                e.on('removeListener', (type, fn) => {
                    fns.push(fn);
                });

                e.on('a', _fn1);
                e.on('a', _fn2);
                e.off('a');

                assert.equal(fns[0], _fn2);
                assert.equal(fns[1], _fn1);

                e.off('removeListener');
            });
        });
    });
}

describe("Trigger/EventEmitter", () => {
    evevt_test("events", new events());
    evevt_test("events.EventEmitter", new events.EventEmitter());

    function MyEmitter() { }

    util.inherits(MyEmitter, events.EventEmitter);
    evevt_test("util.inherits(EventEmitter)", new MyEmitter());

    function MyEmitter1() { }

    util.inherits(MyEmitter1, events);
    evevt_test("util.inherits(events)", new MyEmitter1());

    function MyEmitter2() {
        events.EventEmitter.call(this);
    }

    evevt_test("events.EventEmitter.call", new MyEmitter2());

    it('bugfix: crash when off function on new Emitter', () => {
        var ev = new events.EventEmitter();
        ev.off('a', () => { });
    })

    describe("defaultMaxListeners", () => {
        it('getter', () => {
            assert.equal(events.defaultMaxListeners, 10);
            assert.equal(events.EventEmitter.defaultMaxListeners, 10);
        });

        it('setter', () => {
            events.defaultMaxListeners = 12;
            assert.equal(events.defaultMaxListeners, 12);
            assert.equal(events.EventEmitter.defaultMaxListeners, 12);

            events.EventEmitter.defaultMaxListeners = 13;
            assert.equal(events.defaultMaxListeners, 13);
            assert.equal(events.EventEmitter.defaultMaxListeners, 13);

            assert.throws(() => events.defaultMaxListeners = -1, { name: 'RangeError', number: 20013 });

            events.defaultMaxListeners = 10;
        });
    });

    describe("error event without listener", () => {
        it("should throw when emitting error with Error object and no listener", () => {
            var e = new events.EventEmitter();
            assert.throws(() => {
                e.emit('error', new Error('test error'));
            }, err => {
                assert.equal(err.message, 'test error');
                return true;
            });
        });

        it("should throw wrapped error when emitting error with string and no listener", () => {
            var e = new events.EventEmitter();
            assert.throws(() => {
                e.emit('error', 'something went wrong');
            }, err => {
                assert.ok(err.message.indexOf('Unhandled error') >= 0);
                assert.ok(err.message.indexOf('something went wrong') >= 0);
                return true;
            });
        });

        it("should throw when emitting error with no arguments and no listener", () => {
            var e = new events.EventEmitter();
            assert.throws(() => {
                e.emit('error');
            }, err => {
                assert.ok(err.message.indexOf('Unhandled error') >= 0);
                return true;
            });
        });

        it("should not throw when error listener is registered", () => {
            var e = new events.EventEmitter();
            var caught = null;
            e.on('error', (err) => {
                caught = err;
            });
            assert.isTrue(e.emit('error', new Error('handled error')));
            assert.equal(caught.message, 'handled error');
        });

        it("should not throw for non-error events without listener", () => {
            var e = new events.EventEmitter();
            assert.isFalse(e.emit('someEvent', 'data'));
        });
    });

    describe("rawListeners", () => {
        it("should return wrapper for once listeners", () => {
            var e = new events();
            var fn = function myFunc() {};
            e.once('test', fn);
            e.on('test', fn);

            var raw = e.rawListeners('test');
            assert.equal(raw.length, 2);
            assert.equal(typeof raw[0]._func, 'function');
            assert.equal(raw[0]._func, fn);
            assert.equal(raw[1], fn);
        });

        it("listeners should unwrap once wrappers", () => {
            var e = new events();
            var fn = function myFunc() {};
            e.once('test', fn);

            var lis = e.listeners('test');
            assert.equal(lis.length, 1);
            assert.equal(lis[0], fn);
            assert.equal(lis[0].name, 'myFunc');
        });

        it("rawListeners wrapper should be callable", () => {
            var e = new events();
            var called = false;
            e.once('test', () => { called = true; });

            var raw = e.rawListeners('test');
            assert.equal(raw.length, 1);

            // Call the wrapper directly - it should fire and auto-remove
            raw[0]();
            assert.isTrue(called);
        });
    });

    describe("removeListener with once wrapper", () => {
        it("should remove once listener by original function", () => {
            var e = new events();
            var fn = () => {};
            e.once('test', fn);
            assert.equal(e.listenerCount('test'), 1);
            e.removeListener('test', fn);
            assert.equal(e.listenerCount('test'), 0);
        });

        it("should remove correct once listener among multiple", () => {
            var e = new events();
            var fn1 = () => {};
            var fn2 = () => {};
            e.once('test', fn1);
            e.once('test', fn2);
            assert.equal(e.listenerCount('test'), 2);
            e.removeListener('test', fn1);
            assert.equal(e.listenerCount('test'), 1);

            var remaining = e.listeners('test');
            assert.equal(remaining[0], fn2);
        });
    });

    describe("events.addAbortListener", () => {
        it("should call listener on abort", () => {
            var ac = new AbortController();
            var called = false;
            events.addAbortListener(ac.signal, () => { called = true; });
            ac.abort();
            assert.isTrue(called);
        });

        it("should return disposable with Symbol.dispose", () => {
            var ac = new AbortController();
            var d = events.addAbortListener(ac.signal, () => {});
            assert.equal(typeof d[Symbol.dispose], 'function');
        });

        it("should call listener immediately if already aborted", () => {
            var ac = new AbortController();
            ac.abort();
            var called = false;
            events.addAbortListener(ac.signal, () => { called = true; });
            assert.isTrue(called);
        });

        it("should not call listener after dispose", () => {
            var ac = new AbortController();
            var called = false;
            var d = events.addAbortListener(ac.signal, () => { called = true; });
            d[Symbol.dispose]();
            ac.abort();
            assert.isFalse(called);
        });
    });

    describe("events.once (static)", () => {
        it("should resolve with args array on event", async () => {
            var e = new events();
            setTimeout(() => e.emit('data', 'hello', 42), 10);
            var result = await events.once(e, 'data');
            assert.isTrue(Array.isArray(result));
            assert.equal(result[0], 'hello');
            assert.equal(result[1], 42);
        });

        it("should reject on error event", async () => {
            var e = new events();
            setTimeout(() => e.emit('error', new Error('boom')), 10);
            try {
                await events.once(e, 'data');
                assert.ok(false, 'should have rejected');
            } catch (err) {
                assert.equal(err.message, 'boom');
            }
        });

        it("should resolve when listening for error event itself", async () => {
            var e = new events();
            setTimeout(() => e.emit('error', new Error('expected')), 10);
            var result = await events.once(e, 'error');
            assert.equal(result[0].message, 'expected');
        });

        it("should remove error listener after event fires", async () => {
            var e = new events();
            setTimeout(() => e.emit('data', 'ok'), 10);
            await events.once(e, 'data');
            assert.equal(e.listenerCount('data'), 0);
            assert.equal(e.listenerCount('error'), 0);
        });

        it("should reject with AbortError if signal already aborted", async () => {
            var ac = new AbortController();
            ac.abort();
            try {
                await events.once(new events(), 'data', { signal: ac.signal });
                assert.ok(false, 'should have rejected');
            } catch (err) {
                assert.equal(err.name, 'AbortError');
            }
        });

        it("should reject with AbortError when signal fires", async () => {
            var e = new events();
            var ac = new AbortController();
            setTimeout(() => ac.abort(), 10);
            try {
                await events.once(e, 'data', { signal: ac.signal });
                assert.ok(false, 'should have rejected');
            } catch (err) {
                assert.equal(err.name, 'AbortError');
            }
        });
    });

    describe("events.on (static)", () => {
        it("should yield event args as arrays", async () => {
            var e = new events();
            setTimeout(() => {
                e.emit('data', 'a');
                e.emit('data', 'b');
                e.emit('data', 'c');
            }, 10);

            var collected = [];
            var iter = events.on(e, 'data');
            for await (var args of iter) {
                collected.push(args[0]);
                if (collected.length >= 3) break;
            }
            assert.deepEqual(collected, ['a', 'b', 'c']);
        });

        it("should support close option", async () => {
            var e = new events();
            setTimeout(() => {
                e.emit('data', 'x');
                e.emit('end');
            }, 10);

            var collected = [];
            for await (var args of events.on(e, 'data', { close: ['end'] })) {
                collected.push(args[0]);
            }
            assert.deepEqual(collected, ['x']);
        });

        it("should reject on error event", async () => {
            var e = new events();
            setTimeout(() => e.emit('error', new Error('fail')), 10);

            try {
                for await (var args of events.on(e, 'data')) {
                    // should not reach here
                }
                assert.ok(false, 'should have thrown');
            } catch (err) {
                assert.equal(err.message, 'fail');
            }
        });

        it("should reject with AbortError if signal already aborted", async () => {
            var ac = new AbortController();
            ac.abort();
            var iter = events.on(new events(), 'data', { signal: ac.signal });
            try {
                await iter.next();
                assert.ok(false, 'should have rejected');
            } catch (err) {
                assert.equal(err.name, 'AbortError');
            }
        });

        it("return() should end iteration", async () => {
            var e = new events();
            var iter = events.on(e, 'data');
            var ret = await iter.return();
            assert.isTrue(ret.done);
            assert.isUndefined(ret.value);
        });

        it("throw() should reject", async () => {
            var e = new events();
            var iter = events.on(e, 'data');
            try {
                await iter.throw(new Error('thrown'));
                assert.ok(false, 'should have rejected');
            } catch (err) {
                assert.equal(err.message, 'thrown');
            }
        });

        it("should have Symbol.asyncIterator", () => {
            var e = new events();
            var iter = events.on(e, 'data');
            assert.equal(typeof iter[Symbol.asyncIterator], 'function');
            assert.equal(iter[Symbol.asyncIterator](), iter);
            iter.return();
        });

        describe("kFirstEventParam option", () => {
            const kFirstEventParam = Symbol('nodejs.kFirstEventParam');

            it("without kFirstEventParam, yields args as array", async () => {
                var e = new events();
                setTimeout(() => {
                    e.emit('data', 'hello');
                    e.emit('data', 'world');
                }, 10);

                var collected = [];
                for await (var args of events.on(e, 'data')) {
                    assert.isArray(args);
                    collected.push(args);
                    if (collected.length >= 2) break;
                }
                assert.deepEqual(collected, [['hello'], ['world']]);
            });

            it("with kFirstEventParam, yields first arg directly", async () => {
                var e = new events();
                setTimeout(() => {
                    e.emit('data', 'hello');
                    e.emit('data', 'world');
                }, 10);

                var collected = [];
                for await (var val of events.on(e, 'data', { [kFirstEventParam]: true })) {
                    assert.isString(val);
                    collected.push(val);
                    if (collected.length >= 2) break;
                }
                assert.deepEqual(collected, ['hello', 'world']);
            });

            it("with kFirstEventParam, multi-arg emit yields only first", async () => {
                var e = new events();
                setTimeout(() => {
                    e.emit('data', 'a', 'b', 'c');
                    e.emit('data', 1, 2);
                }, 10);

                var collected = [];
                for await (var val of events.on(e, 'data', { [kFirstEventParam]: true })) {
                    collected.push(val);
                    if (collected.length >= 2) break;
                }
                assert.deepEqual(collected, ['a', 1]);
            });

            it("kFirstEventParam false behaves like default", async () => {
                var e = new events();
                setTimeout(() => e.emit('data', 'x'), 10);

                for await (var args of events.on(e, 'data', { [kFirstEventParam]: false })) {
                    assert.isArray(args);
                    assert.deepEqual(args, ['x']);
                    break;
                }
            });

            it("kFirstEventParam works with close option", async () => {
                var e = new events();
                setTimeout(() => {
                    e.emit('data', 'first');
                    e.emit('data', 'second');
                    e.emit('end');
                }, 10);

                var collected = [];
                for await (var val of events.on(e, 'data', { [kFirstEventParam]: true, close: ['end'] })) {
                    collected.push(val);
                }
                assert.deepEqual(collected, ['first', 'second']);
            });
        });
    });

    describe("Symbol event names", () => {
        it("on/emit with Symbol", () => {
            var e = new events();
            var sym = Symbol('test');
            var called = false;
            e.on(sym, () => { called = true; });
            assert.isTrue(e.emit(sym));
            assert.isTrue(called);
        });

        it("once with Symbol", () => {
            var e = new events();
            var sym = Symbol('once');
            var count = 0;
            e.once(sym, () => { count++; });
            e.emit(sym);
            e.emit(sym);
            assert.equal(count, 1);
        });

        it("off with Symbol", () => {
            var e = new events();
            var sym = Symbol('off');
            var count = 0;
            var fn = () => { count++; };
            e.on(sym, fn);
            e.emit(sym);
            e.off(sym, fn);
            e.emit(sym);
            assert.equal(count, 1);
        });

        it("listenerCount with Symbol", () => {
            var e = new events();
            var sym = Symbol('count');
            var fn1 = () => {};
            var fn2 = () => {};
            e.on(sym, fn1);
            e.on(sym, fn2);
            assert.equal(e.listenerCount(sym), 2);
            e.off(sym, fn1);
            assert.equal(e.listenerCount(sym), 1);
        });

        it("listeners with Symbol", () => {
            var e = new events();
            var sym = Symbol('listeners');
            var fn1 = () => {};
            var fn2 = () => {};
            e.on(sym, fn1);
            e.on(sym, fn2);
            assert.deepEqual(e.listeners(sym), [fn1, fn2]);
        });

        it("removeAllListeners with Symbol", () => {
            var e = new events();
            var sym = Symbol('removeAll');
            e.on(sym, () => {});
            e.on(sym, () => {});
            assert.equal(e.listenerCount(sym), 2);
            e.removeAllListeners(sym);
            assert.equal(e.listenerCount(sym), 0);
        });

        it("emit with Symbol passes args correctly", () => {
            var e = new events();
            var sym = Symbol('args');
            var received;
            e.on(sym, (a, b) => { received = [a, b]; });
            e.emit(sym, 'hello', 42);
            assert.deepEqual(received, ['hello', 42]);
        });

        it("different Symbols are independent", () => {
            var e = new events();
            var sym1 = Symbol('s1');
            var sym2 = Symbol('s2');
            var calls = [];
            e.on(sym1, () => { calls.push(1); });
            e.on(sym2, () => { calls.push(2); });
            e.emit(sym1);
            assert.deepEqual(calls, [1]);
            e.emit(sym2);
            assert.deepEqual(calls, [1, 2]);
        });

        it("Symbol and string with same description are independent", () => {
            var e = new events();
            var sym = Symbol('test');
            var calls = [];
            e.on(sym, () => { calls.push('symbol'); });
            e.on('test', () => { calls.push('string'); });
            e.emit(sym);
            assert.deepEqual(calls, ['symbol']);
            e.emit('test');
            assert.deepEqual(calls, ['symbol', 'string']);
        });

        it("prependListener with Symbol", () => {
            var e = new events();
            var sym = Symbol('prepend');
            var order = [];
            e.on(sym, () => { order.push(2); });
            e.prependListener(sym, () => { order.push(1); });
            e.emit(sym);
            assert.deepEqual(order, [1, 2]);
        });

        it("prependOnceListener with Symbol", () => {
            var e = new events();
            var sym = Symbol('prependOnce');
            var order = [];
            e.on(sym, () => { order.push(2); });
            e.prependOnceListener(sym, () => { order.push(1); });
            e.emit(sym);
            e.emit(sym);
            assert.deepEqual(order, [1, 2, 2]);
        });

        it("error Symbol does not trigger error handling", () => {
            var e = new events();
            var sym = Symbol('error');
            var called = false;
            e.on(sym, () => { called = true; });
            // Symbol('error') is not the string 'error', so no special handling
            assert.isTrue(e.emit(sym));
            assert.isTrue(called);
        });

        it("newListener event fires for Symbol listeners", () => {
            var e = new events();
            var sym = Symbol('newListenerTest');
            var captured;
            e.on('newListener', (type, fn) => { captured = type; });
            var handler = () => {};
            e.on(sym, handler);
            assert.equal(captured, sym);
            e.off('newListener');
        });

        it("removeListener event fires for Symbol listeners", () => {
            var e = new events();
            var sym = Symbol('removeListenerTest');
            var captured;
            var handler = () => {};
            e.on(sym, handler);
            e.on('removeListener', (type, fn) => { captured = type; });
            e.off(sym, handler);
            assert.equal(captured, sym);
            e.off('removeListener');
        });
    });
});


describe("events module Node.js surface", () => {
    it("exposes the registry symbols", () => {
        assert.equal(typeof events.errorMonitor, 'symbol');
        assert.equal(Symbol.keyFor(events.errorMonitor), 'nodejs.errorMonitor');
        assert.equal(typeof events.captureRejectionSymbol, 'symbol');
        assert.equal(Symbol.keyFor(events.captureRejectionSymbol), 'nodejs.rejection');
    });

    it("getEventListeners returns the listeners of a type", () => {
        var e = new events();
        function f() { }
        e.on('a', f);

        assert.equal(events.getEventListeners(e, 'a')[0], f);
        assert.deepEqual(events.getEventListeners(e, 'missing'), []);
        assert.deepEqual(events.getEventListeners(e), []);
    });

    it("getEventListeners accepts a symbol type", () => {
        var e = new events();
        var s = Symbol('s');
        e.on(s, function () { });

        assert.equal(events.getEventListeners(e, s).length, 1);
    });

    it("getEventListeners rejects a non emitter", () => {
        assert.throws(() => events.getEventListeners({}, 'a'), { code: 'ERR_INVALID_ARG_TYPE' });
    });

    it("static setMaxListeners broadcasts to the targets", () => {
        var a = new events();
        var b = new events();
        events.setMaxListeners(3, a, b);

        assert.equal(a.getMaxListeners(), 3);
        assert.equal(b.getMaxListeners(), 3);
        assert.equal(events.getMaxListeners(a), 3);
    });

    it("static setMaxListeners without a target changes the default", () => {
        var previous = events.defaultMaxListeners;
        events.setMaxListeners(9);
        try {
            assert.equal(events.defaultMaxListeners, 9);
            assert.equal(events.getMaxListeners(), 9);
            assert.equal(new events().getMaxListeners(), 9);
        } finally {
            events.setMaxListeners(previous);
        }
    });

    it("the instance setter still chains and is independent of the static form", () => {
        var e = new events();
        assert.equal(e.setMaxListeners(5), e);
        assert.equal(e.getMaxListeners(), 5);
    });

    // The limit is emitter-wide in Node, so the event name it accepts does not
    // change the answer, but the argument has to be accepted rather than rejected.
    describe("the listener limit", () => {
        it("setMaxListeners accepts an event name", () => {
            var e = new events();
            e.setMaxListeners(4);

            assert.equal(e.setMaxListeners(5, 'foo'), e);
            assert.equal(e.getMaxListeners(), 5);
        });

        it("getMaxListeners accepts an event name", () => {
            var e = new events();
            e.setMaxListeners(7);

            assert.equal(e.getMaxListeners('foo'), 7);
            assert.equal(e.getMaxListeners('bar'), 7);
            assert.equal(e.getMaxListeners(), 7);
        });

        it("a negative limit throws RangeError", () => {
            var e = new events();
            var thrown = null;
            try {
                e.setMaxListeners(-2);
            } catch (err) {
                thrown = err;
            }

            assert.notStrictEqual(thrown, null);
            assert.equal(thrown.name, 'RangeError');
            assert.equal(thrown.code, 'ERR_OUT_OF_RANGE');

            // the failed call must not have changed the stored limit
            assert.equal(e.getMaxListeners(), events.defaultMaxListeners);
        });

        // The warning is the whole point of the limit; it is emitted through
        // process.emitWarning, which dispatches on a later tick.
        it("exceeding the limit emits MaxListenersExceededWarning", () => {
            var e = new events();
            var seen = [];

            function onwarn(w) { seen.push(w.name); }
            process.on('warning', onwarn);

            e.setMaxListeners(2);
            for (var i = 0; i < 5; i++)
                e.on('leak', function () { });

            return new Promise((resolve) => {
                setImmediate(() => {
                    // the warning is emitted on a later tick, so the listener
                    // must stay attached until after this callback runs
                    process.off('warning', onwarn);
                    assert.ok(seen.indexOf('MaxListenersExceededWarning') >= 0,
                        'expected the warning, saw ' + JSON.stringify(seen));
                    resolve();
                });
            });
        });

        it("0 disables the warning", () => {
            var e = new events();
            var seen = [];

            function onwarn(w) { seen.push(w.name); }
            process.on('warning', onwarn);

            e.setMaxListeners(0);
            for (var i = 0; i < 9; i++)
                e.on('quiet', function () { });

            return new Promise((resolve) => {
                setImmediate(() => {
                    process.off('warning', onwarn);
                    assert.equal(seen.indexOf('MaxListenersExceededWarning'), -1);
                    resolve();
                });
            });
        });

        it("staying under the limit emits no warning", () => {
            var e = new events();
            var seen = [];

            function onwarn(w) { seen.push(w.name); }
            process.on('warning', onwarn);

            e.setMaxListeners(9);
            for (var i = 0; i < 5; i++)
                e.on('ok', function () { });

            return new Promise((resolve) => {
                setImmediate(() => {
                    process.off('warning', onwarn);
                    assert.equal(seen.indexOf('MaxListenersExceededWarning'), -1);
                    resolve();
                });
            });
        });
    });

    it("dispatchEvent delivers the event object itself", () => {
        var target = new EventTarget();
        var seen = null;
        target.addEventListener('x', function (ev) { seen = ev; });

        var ev = new Event('x', { cancelable: true });
        assert.equal(target.dispatchEvent(ev), true);
        assert.equal(seen, ev);
        assert.equal(seen.type, 'x');
        // EventTarget dispatch does not populate target yet; emitted
        // MessageEvent, WebSocket and EventSource events do set it.
        assert.equal(seen.target, null);
    });

    it("dispatchEvent rejects a non event", () => {
        assert.throws(() => new EventTarget().dispatchEvent({}), { code: 'ERR_INVALID_ARG_TYPE' });
    });

    it("CustomEvent carries detail", () => {
        var ev = new CustomEvent('ping', { detail: 42, bubbles: true, cancelable: true });
        assert.equal(ev.type, 'ping');
        assert.equal(ev.detail, 42);
        assert.equal(ev.bubbles, true);
        assert.equal(ev.cancelable, true);
        assert.ok(ev instanceof Event);
        assert.equal(new CustomEvent('x').detail, undefined);
    });

    it("MessageEvent exposes type and the Web defaults", () => {
        var ev = new MessageEvent('message', { data: 7 });
        assert.equal(ev.type, 'message');
        assert.equal(ev.data, 7);
        assert.equal(ev.origin, '');
        assert.equal(ev.lastEventId, '');
        assert.equal(ev.source, null);
        assert.deepEqual(ev.ports, []);
        assert.ok(ev instanceof Event);
        assert.ok(ev instanceof MessageEvent);

        var flags = new MessageEvent('message', { data: null, bubbles: true, cancelable: true, composed: true });
        assert.equal(flags.data, null);
        assert.equal(flags.bubbles, true);
        assert.equal(flags.cancelable, true);
        assert.equal(flags.composed, true);
        assert.equal(new MessageEvent('message').data, undefined);
    });

    it("CloseEvent exposes code, reason and wasClean", () => {
        var ev = new CloseEvent('close', { code: 1001, reason: 'going away', wasClean: true, bubbles: true });
        assert.equal(ev.type, 'close');
        assert.equal(ev.code, 1001);
        assert.equal(ev.reason, 'going away');
        assert.equal(ev.wasClean, true);
        assert.equal(ev.bubbles, true);
        assert.ok(ev instanceof Event);
        assert.ok(ev instanceof CloseEvent);

        var empty = new CloseEvent('close');
        assert.equal(empty.code, 0);
        assert.equal(empty.reason, '');
        assert.equal(empty.wasClean, false);
    });

    it("ErrorEvent exposes message, location and error", () => {
        var inner = new Error('inner');
        var ev = new ErrorEvent('error', {
            message: 'boom',
            filename: 'a.js',
            lineno: 3,
            colno: 4,
            error: inner,
            cancelable: true
        });
        assert.equal(ev.type, 'error');
        assert.equal(ev.message, 'boom');
        assert.equal(ev.filename, 'a.js');
        assert.equal(ev.lineno, 3);
        assert.equal(ev.colno, 4);
        assert.equal(ev.error, inner);
        assert.equal(ev.cancelable, true);
        assert.ok(ev instanceof Event);
        assert.ok(ev instanceof ErrorEvent);

        var empty = new ErrorEvent('error');
        assert.equal(empty.message, '');
        assert.equal(empty.filename, '');
        assert.equal(empty.lineno, 0);
        assert.equal(empty.colno, 0);
        assert.equal(empty.error, null);
        assert.equal(new ErrorEvent('error', { error: null }).error, null);
    });

    it("ProgressEvent exposes progress fields", () => {
        var ev = new ProgressEvent('progress', { lengthComputable: true, loaded: 5, total: 10 });
        assert.equal(ev.type, 'progress');
        assert.equal(ev.lengthComputable, true);
        assert.equal(ev.loaded, 5);
        assert.equal(ev.total, 10);
        assert.ok(ev instanceof Event);
        assert.ok(ev instanceof ProgressEvent);
        assert.equal(typeof globalThis.CloseEvent, 'function');
        assert.equal(typeof globalThis.ErrorEvent, 'function');
        assert.equal(typeof globalThis.ProgressEvent, 'function');
        assert.equal(typeof globalThis.MessageEvent, 'function');
    });

    it("Event family converts to string with standard Object tags", () => {
        var cases = [
            [new Event('x'), '[object Event]'],
            [new CustomEvent('x'), '[object CustomEvent]'],
            [new MessageEvent('x'), '[object MessageEvent]'],
            [new CloseEvent('x'), '[object CloseEvent]'],
            [new ErrorEvent('x'), '[object ErrorEvent]'],
            [new ProgressEvent('x'), '[object ProgressEvent]'],
        ];
        cases.forEach(([ev, expected]) => {
            assert.equal(ev.toString, Object.prototype.toString);
            assert.equal(ev.toString(), expected);
            assert.equal(String(ev), expected);
            assert.equal(`${ev}`, expected);
            assert.equal('' + ev, expected);
            assert.equal(Object.prototype.toString.call(ev), expected);
        });
    });

    it("Event preventDefault latches only when cancelable", () => {
        var notCancelable = new Event('x');
        notCancelable.preventDefault();
        assert.equal(notCancelable.defaultPrevented, false);

        var cancelable = new Event('x', { cancelable: true });
        cancelable.preventDefault();
        assert.equal(cancelable.defaultPrevented, true);
    });

    it("event constructors reject invalid arguments", () => {
        [Event, CloseEvent, ErrorEvent, ProgressEvent, MessageEvent].forEach((Ctor) => {
            assert.throws(() => new Ctor(1), (err) => {
                assert.ok(err instanceof TypeError);
                assert.equal(err.code, 'ERR_INVALID_ARG_TYPE');
                assert.equal(err.number, 20005);
                return true;
            });

            assert.throws(() => new Ctor('x', 1), (err) => {
                assert.ok(err instanceof TypeError);
                assert.equal(err.code, 'ERR_INVALID_ARG_TYPE');
                assert.equal(err.number, 20005);
                return true;
            });
        });
    });
});
