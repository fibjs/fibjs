const { describe, it } = require('node:test');
const assert = require('assert');
const { AsyncLocalStorage } = require('async_hooks');

describe('AsyncLocalStorage', () => {
    describe('Core API', () => {
        it('should create an instance', () => {
            const als = new AsyncLocalStorage();
            assert.ok(als instanceof AsyncLocalStorage);
        });

        it('should create an instance with options', () => {
            const als = new AsyncLocalStorage({ name: 'test-storage' });
            assert.ok(als instanceof AsyncLocalStorage);
        });

        it('should return undefined when no store is set', () => {
            const als = new AsyncLocalStorage();
            assert.strictEqual(als.getStore(), undefined);
        });

        it('should expose run method', () => {
            const als = new AsyncLocalStorage();
            assert.strictEqual(typeof als.run, 'function');
        });

        it('should expose exit method', () => {
            const als = new AsyncLocalStorage();
            assert.strictEqual(typeof als.exit, 'function');
        });

        it('should expose enterWith method', () => {
            const als = new AsyncLocalStorage();
            assert.strictEqual(typeof als.enterWith, 'function');
        });

        it('should expose disable method', () => {
            const als = new AsyncLocalStorage();
            assert.strictEqual(typeof als.disable, 'function');
        });

        it('should expose static bind method', () => {
            assert.strictEqual(typeof AsyncLocalStorage.bind, 'function');
        });

        it('should expose static snapshot method', () => {
            assert.strictEqual(typeof AsyncLocalStorage.snapshot, 'function');
        });
    });

    describe('constructor options', () => {
        describe('name option', () => {
            it('should have empty string as default name', () => {
                const als = new AsyncLocalStorage();
                assert.strictEqual(als.name, '');
            });

            it('should set name from options', () => {
                const als = new AsyncLocalStorage({ name: 'request-context' });
                assert.strictEqual(als.name, 'request-context');
            });

            it('should convert name to string', () => {
                const als = new AsyncLocalStorage({ name: 123 });
                assert.strictEqual(als.name, '123');
            });

            it('should not conflict with same name instances', () => {
                const als1 = new AsyncLocalStorage({ name: 'same-name' });
                const als2 = new AsyncLocalStorage({ name: 'same-name' });

                assert.strictEqual(als1.name, als2.name);
                assert.notStrictEqual(als1, als2);

                als1.run('store-1', () => {
                    als2.run('store-2', () => {
                        assert.strictEqual(als1.getStore(), 'store-1');
                        assert.strictEqual(als2.getStore(), 'store-2');
                    });
                });
            });

            it('should propagate name through async operations', async () => {
                const als = new AsyncLocalStorage({ name: 'async-name-test' });
                let name, store;

                await new Promise(resolve => {
                    als.run({ value: 42 }, () => {
                        setTimeout(() => {
                            name = als.name;
                            store = als.getStore();
                            resolve();
                        }, 10);
                    });
                });

                assert.strictEqual(name, 'async-name-test');
                assert.strictEqual(store.value, 42);
            });
        });

        describe('defaultValue option', () => {
            it('should return undefined when no defaultValue is set', () => {
                const als = new AsyncLocalStorage();
                assert.strictEqual(als.getStore(), undefined);
            });

            it('should return defaultValue when no store is set', () => {
                const defaultStore = { default: true };
                const als = new AsyncLocalStorage({ defaultValue: defaultStore });
                assert.strictEqual(als.getStore(), defaultStore);
            });

            it('should return run store instead of defaultValue inside run', () => {
                const defaultStore = { default: true };
                const runStore = { custom: 'value' };
                const als = new AsyncLocalStorage({ defaultValue: defaultStore });

                als.run(runStore, () => {
                    assert.strictEqual(als.getStore(), runStore);
                });
            });

            it('should return defaultValue after run completes', () => {
                const defaultStore = { default: true };
                const als = new AsyncLocalStorage({ defaultValue: defaultStore });

                als.run({ custom: 'value' }, () => { });

                assert.strictEqual(als.getStore(), defaultStore);
            });

            it('should support primitive defaultValue', () => {
                const als = new AsyncLocalStorage({ defaultValue: 'default-string' });
                assert.strictEqual(als.getStore(), 'default-string');
            });

            it('should support null as defaultValue', () => {
                const als = new AsyncLocalStorage({ defaultValue: null });
                assert.strictEqual(als.getStore(), undefined);
            });

            it('should support Symbol as defaultValue', () => {
                const sym = Symbol('default-symbol');
                const als = new AsyncLocalStorage({ defaultValue: sym });
                assert.strictEqual(als.getStore(), sym);
            });

            it('should propagate defaultValue through async operations when no store set', async () => {
                const defaultStore = { default: true };
                const als = new AsyncLocalStorage({ defaultValue: defaultStore });
                let store;

                await new Promise(resolve => {
                    setTimeout(() => {
                        store = als.getStore();
                        resolve();
                    }, 10);
                });

                assert.strictEqual(store, defaultStore);
            });

            it('should return undefined after exit from run', () => {
                const defaultStore = { default: true };
                const als = new AsyncLocalStorage({ defaultValue: defaultStore });

                als.run({ custom: 'value' }, () => {
                    als.exit(() => {
                        // exit() temporarily exits the context, so getStore() returns undefined
                        assert.strictEqual(als.getStore(), undefined);
                    });
                });
            });

            it('should return defaultValue after disable', () => {
                const defaultStore = { default: true };
                const als = new AsyncLocalStorage({ defaultValue: defaultStore });

                als.run({}, () => {
                    als.disable();
                    // disable() clears the context but defaultValue is still returned
                    assert.strictEqual(als.getStore(), defaultStore);
                });
            });
        });

        describe('combined name and defaultValue options', () => {
            it('should support both name and defaultValue', () => {
                const defaultStore = { default: true };
                const als = new AsyncLocalStorage({
                    name: 'combined-test',
                    defaultValue: defaultStore
                });

                assert.strictEqual(als.name, 'combined-test');
                assert.strictEqual(als.getStore(), defaultStore);
            });

            it('should work correctly with multiple instances having different options', async () => {
                const als1 = new AsyncLocalStorage({
                    name: 'storage-1',
                    defaultValue: { id: 'default-1' }
                });
                const als2 = new AsyncLocalStorage({
                    name: 'storage-2',
                    defaultValue: { id: 'default-2' }
                });

                assert.strictEqual(als1.getStore().id, 'default-1');
                assert.strictEqual(als2.getStore().id, 'default-2');

                let als1Store, als2Store;
                await new Promise(resolve => {
                    als1.run({ id: 'run-1' }, () => {
                        setTimeout(() => {
                            als1Store = als1.getStore();
                            als2Store = als2.getStore();
                            resolve();
                        }, 10);
                    });
                });

                assert.strictEqual(als1Store.id, 'run-1');
                assert.strictEqual(als2Store.id, 'default-2');
                assert.strictEqual(als1.getStore().id, 'default-1');
                assert.strictEqual(als2.getStore().id, 'default-2');
            });
        });
    });

    describe('run', () => {
        it('should set store within callback', () => {
            const als = new AsyncLocalStorage();
            const store = { key: 'value' };

            als.run(store, () => {
                assert.strictEqual(als.getStore(), store);
            });
        });

        it('should return callback result', () => {
            const als = new AsyncLocalStorage();
            const result = als.run({}, () => 42);
            assert.strictEqual(result, 42);
        });

        it('should pass arguments to callback', () => {
            const als = new AsyncLocalStorage();
            als.run({}, (arg) => {
                assert.strictEqual(arg, 'foo');
            }, 'foo');
        });

        it('should restore store after callback', () => {
            const als = new AsyncLocalStorage();
            als.run({}, () => { });
            assert.strictEqual(als.getStore(), undefined);
        });

        it('should support nested runs', () => {
            const als = new AsyncLocalStorage();
            const outer = { id: 'outer' };
            const inner = { id: 'inner' };

            als.run(outer, () => {
                assert.strictEqual(als.getStore(), outer);

                als.run(inner, () => {
                    assert.strictEqual(als.getStore(), inner);
                });

                assert.strictEqual(als.getStore(), outer);
            });

            assert.strictEqual(als.getStore(), undefined);
        });

        it('should support string as store', () => {
            const als = new AsyncLocalStorage();
            als.run('hello node', () => {
                assert.strictEqual(als.getStore(), 'hello node');
            });
        });

        it('should support object as store', () => {
            const als = new AsyncLocalStorage();
            const runStore = { hello: 'node' };
            als.run(runStore, () => {
                assert.strictEqual(als.getStore(), runStore);
            });
        });

        it('should support Map as store', () => {
            const als = new AsyncLocalStorage();
            const store = new Map();
            store.set('key', 'value');

            als.run(store, () => {
                assert.strictEqual(als.getStore().get('key'), 'value');
            });
        });
    });

    describe('exit', () => {
        it('should exit from current store context', () => {
            const als = new AsyncLocalStorage();
            const store = { key: 'value' };

            als.run(store, () => {
                assert.strictEqual(als.getStore(), store);

                als.exit(() => {
                    assert.strictEqual(als.getStore(), undefined);
                });

                assert.strictEqual(als.getStore(), store);
            });
        });

        it('should pass arguments to callback', () => {
            const als = new AsyncLocalStorage();

            als.run({}, () => {
                als.exit((arg) => {
                    assert.strictEqual(arg, 'bar');
                }, 'bar');
            });
        });

        it('should return callback result', () => {
            const als = new AsyncLocalStorage();

            const result = als.run({}, () => {
                return als.exit(() => 123);
            });

            assert.strictEqual(result, 123);
        });
    });

    describe('enterWith', () => {
        it('should set store for current execution context', async () => {
            const als = new AsyncLocalStorage();
            const store = { foo: 'bar' };
            let storeAfterEnter, storeInTimeout;

            await new Promise(resolve => {
                setImmediate(() => {
                    als.enterWith(store);
                    storeAfterEnter = als.getStore();

                    setTimeout(() => {
                        storeInTimeout = als.getStore();
                        resolve();
                    }, 10);
                });
            });

            assert.strictEqual(storeAfterEnter, store);
            assert.strictEqual(storeInTimeout, store);
        });

        it('should not affect other async contexts', async () => {
            const als = new AsyncLocalStorage();

            setImmediate(() => {
                als.enterWith({ id: 1 });
            });

            await new Promise(resolve => setTimeout(resolve, 20));
            assert.strictEqual(als.getStore(), undefined);
        });
    });

    describe('disable', () => {
        it('should disable store tracking', async () => {
            const als = new AsyncLocalStorage();
            let store;

            await new Promise(resolve => {
                als.run(new Map(), () => {
                    als.getStore().set('foo', 'bar');

                    process.nextTick(() => {
                        als.disable();
                        store = als.getStore();
                        resolve();
                    });
                });
            });

            assert.strictEqual(store, undefined);
        });

        it('should allow re-enabling with run after disable', async () => {
            const als = new AsyncLocalStorage();
            let store;

            als.run(new Map(), () => {
                als.disable();
            });

            await new Promise(resolve => {
                process.nextTick(() => {
                    als.run(new Map().set('bar', 'foo'), () => {
                        store = als.getStore();
                    });
                    resolve();
                });
            });

            assert.strictEqual(store.get('bar'), 'foo');
        });
    });

    describe('async context propagation', () => {
        it('should propagate store through setTimeout', async () => {
            const als = new AsyncLocalStorage();
            const store = new Map();
            store.set('hello', 'world');
            let resultStore;

            await new Promise(resolve => {
                als.run(store, () => {
                    setTimeout(() => {
                        resultStore = als.getStore();
                        resolve();
                    }, 10);
                });
            });

            assert.strictEqual(resultStore.get('hello'), 'world');
        });

        it('should propagate store through setImmediate', async () => {
            const als = new AsyncLocalStorage();
            const store = { value: 42 };
            let resultStore;

            await new Promise(resolve => {
                als.run(store, () => {
                    setImmediate(() => {
                        resultStore = als.getStore();
                        resolve();
                    });
                });
            });

            assert.strictEqual(resultStore.value, 42);
        });

        it('should propagate store through process.nextTick', async () => {
            const als = new AsyncLocalStorage();
            const store = new Map();
            store.set('foo', 'bar');
            let resultStore;

            await new Promise(resolve => {
                als.run(store, () => {
                    process.nextTick(() => {
                        resultStore = als.getStore();
                        resolve();
                    });
                });
            });

            assert.strictEqual(resultStore.get('foo'), 'bar');
        });

        it('should propagate store through Promise.then', async () => {
            const als = new AsyncLocalStorage();
            const store = new Map();
            store.set('a', 1);
            let resultStore;

            await new Promise(resolve => {
                als.run(store, () => {
                    Promise.resolve()
                        .then(() => {
                            resultStore = als.getStore();
                            resolve();
                        });
                });
            });

            assert.strictEqual(resultStore.get('a'), 1);
        });

        it('should propagate store through async/await', async () => {
            const als = new AsyncLocalStorage();

            async function test() {
                als.getStore().set('foo', 'bar');
                await Promise.resolve();
                assert.strictEqual(als.getStore().get('foo'), 'bar');
            }

            await als.run(new Map(), test);
            assert.strictEqual(als.getStore(), undefined);
        });

        it('should propagate store through nested async functions', async () => {
            const als = new AsyncLocalStorage();

            async function inner() {
                await Promise.resolve();
                assert.notStrictEqual(als.getStore(), undefined);
                assert.strictEqual(als.getStore().get('key'), 'value');
            }

            async function outer() {
                const store = als.getStore();
                store.set('key', 'value');
                await inner();
            }

            await als.run(new Map(), outer);
        });
    });

    describe('multiple AsyncLocalStorage instances', () => {
        it('should not mix contexts between instances', async () => {
            const als1 = new AsyncLocalStorage();
            const als2 = new AsyncLocalStorage();
            let store1, store2;

            await new Promise(resolve => {
                als1.run(new Map(), () => {
                    als2.run(new Map(), () => {
                        const s1 = als1.getStore();
                        const s2 = als2.getStore();
                        s1.set('hello', 'world');
                        s2.set('hello', 'foo');

                        setTimeout(() => {
                            store1 = als1.getStore();
                            store2 = als2.getStore();
                            resolve();
                        }, 10);
                    });
                });
            });

            assert.strictEqual(store1.get('hello'), 'world');
            assert.strictEqual(store2.get('hello'), 'foo');
        });

        it('should handle exit independently', () => {
            const als1 = new AsyncLocalStorage();
            const als2 = new AsyncLocalStorage();
            let als1StoreInExit, als2StoreInExit;
            let als1StoreAfterExit, als2StoreAfterExit;

            als1.run(new Map().set('a', 1), () => {
                als2.run(new Map().set('b', 2), () => {
                    als1.exit(() => {
                        als1StoreInExit = als1.getStore();
                        als2StoreInExit = als2.getStore();
                    });

                    als1StoreAfterExit = als1.getStore();
                    als2StoreAfterExit = als2.getStore();
                });
            });

            assert.strictEqual(als1StoreInExit, undefined);
            assert.strictEqual(als2StoreInExit.get('b'), 2);
            assert.strictEqual(als1StoreAfterExit.get('a'), 1);
            assert.strictEqual(als2StoreAfterExit.get('b'), 2);
        });
    });

    describe('static bind', () => {
        it('should bind function to current async context', () => {
            const als = new AsyncLocalStorage();

            const bound = als.run({ value: 42 }, () => {
                return AsyncLocalStorage.bind(() => als.getStore());
            });

            const result = als.run({ value: 100 }, () => {
                return bound();
            });

            assert.strictEqual(result.value, 42);
        });

        it('should throw on non-function argument', () => {
            [1, false, '', {}, []].forEach((i) => {
                assert.throws(() => AsyncLocalStorage.bind(i), {
                    code: 'ERR_INVALID_ARG_TYPE'
                });
            });
        });
    });

    it('should capture current async context', () => {
        const als = new AsyncLocalStorage();

        const runInAsyncScope = als.run(123, () => AsyncLocalStorage.snapshot());

        const result = als.run(321, () => {
            return runInAsyncScope(() => {
                return als.getStore();
            });
        });

        assert.strictEqual(result, 123);
    });

    describe('edge cases', () => {
        // fibjs has stack limit, use smaller number
        it('should handle deeply nested run calls', () => {
            const als = new AsyncLocalStorage();

            function run(count) {
                if (count !== 0) return als.run({}, run, --count);
                return true;
            }

            assert.ok(run(100));
        });

        it('should not leak store after exit', () => {
            const als = new AsyncLocalStorage();
            const data = true;

            function run(count) {
                if (count === 0) return;
                assert.notStrictEqual(als.getStore(), data);
                als.run(data, () => {
                    als.exit(run, --count);
                });
            }

            // Node.js uses 100 here, but each level nests a native run frame
            // and a native exit frame. On 32-bit builds the fiber stack is
            // 256 KB and about 90 levels overflow it, so keep a safe margin.
            run(20);
        });

        it('should maintain store context on error in Promise chain', async () => {
            const als = new AsyncLocalStorage();
            const err = new Error();

            const next = () => Promise.resolve()
                .then(() => {
                    assert.strictEqual(als.getStore().get('a'), 1);
                    throw err;
                });

            await new Promise((resolve, reject) => {
                als.run(new Map(), () => {
                    const store = als.getStore();
                    store.set('a', 1);
                    next().then(resolve, reject);
                });
            })
                .catch((e) => {
                    assert.strictEqual(als.getStore(), undefined);
                    assert.strictEqual(e, err);
                });

            assert.strictEqual(als.getStore(), undefined);
        });

        it('should work with clearImmediate', async () => {
            const als = new AsyncLocalStorage();
            let resultStore;

            await new Promise(resolve => {
                als.run(new Map(), () => {
                    const immediate = setImmediate(() => {
                        resultStore = als.getStore();
                        resolve();
                    });

                    const store = als.getStore();
                    store.set('immediate', immediate);
                });
            });

            const storedImmediate = resultStore.get('immediate');
            // fibjs uses Timer class for all timer types
            assert.ok(storedImmediate.constructor.name === 'Immediate' || storedImmediate.constructor.name === 'Timer');
            clearImmediate(storedImmediate);
        });
    });

    describe('thenable support', () => {
        it('should maintain store when awaiting a thenable', async () => {
            const als = new AsyncLocalStorage();
            const data = Symbol('verifier');
            let storeInThenable;

            function thenable() {
                return {
                    then(cb) {
                        storeInThenable = als.getStore();
                        setImmediate(cb);
                    }
                };
            }

            await als.run(data, async () => {
                assert.strictEqual(als.getStore(), data);
                await thenable();
                assert.strictEqual(als.getStore(), data);
            });

            assert.strictEqual(storeInThenable, data);
        });

        it('should maintain store when returning a thenable', async () => {
            const als = new AsyncLocalStorage();
            const data = Symbol('verifier');
            let storeInThenable;

            function thenable() {
                return {
                    then(cb) {
                        storeInThenable = als.getStore();
                        setImmediate(cb);
                    }
                };
            }

            await als.run(data, async () => {
                try {
                    assert.strictEqual(als.getStore(), data);
                    return thenable();
                } finally {
                    assert.strictEqual(als.getStore(), data);
                }
            });

            assert.strictEqual(storeInThenable, data);
        });

        it('should maintain store when resolving a thenable', async () => {
            const als = new AsyncLocalStorage();
            const data = Symbol('verifier');

            let thenCalled = false;
            let storeInThenable;
            function thenable() {
                return {
                    then(cb) {
                        thenCalled = true;
                        storeInThenable = als.getStore();
                        setImmediate(cb);
                    }
                };
            }

            als.run(data, () => {
                assert.strictEqual(als.getStore(), data);
                Promise.resolve(thenable());
                assert.strictEqual(als.getStore(), data);
            });

            await new Promise(resolve => setImmediate(resolve));
            assert.ok(thenCalled);
            assert.strictEqual(storeInThenable, data);
        });
    });

    describe('Symbol as store', () => {
        it('should support Symbol as store value', () => {
            const als = new AsyncLocalStorage();
            const sym = Symbol('test-store');

            als.run(sym, () => {
                assert.strictEqual(als.getStore(), sym);
            });
        });

        it('should propagate Symbol store through async operations', async () => {
            const als = new AsyncLocalStorage();
            const sym = Symbol('async-test');
            let storeValue;

            await new Promise(resolve => {
                als.run(sym, () => {
                    setTimeout(() => {
                        storeValue = als.getStore();
                        resolve();
                    }, 10);
                });
            });

            assert.strictEqual(storeValue, sym);
        });
    });

    // queueMicrotask propagation tests only run in Node.js
    if (typeof process.versions.fibjs === 'undefined') {
        describe('queueMicrotask propagation', () => {
            it('should propagate store through queueMicrotask', async () => {
                const als = new AsyncLocalStorage();
                const store = { value: 'microtask' };
                let storeValue;

                await new Promise(resolve => {
                    als.run(store, () => {
                        queueMicrotask(() => {
                            storeValue = als.getStore();
                            resolve();
                        });
                    });
                });

                assert.strictEqual(storeValue, store);
            });

            it('should maintain store through nested queueMicrotask', async () => {
                const als = new AsyncLocalStorage();
                const store = new Map().set('key', 'value');
                let store1, store2;

                await new Promise(resolve => {
                    als.run(store, () => {
                        queueMicrotask(() => {
                            store1 = als.getStore();
                            queueMicrotask(() => {
                                store2 = als.getStore();
                                resolve();
                            });
                        });
                    });
                });

                assert.strictEqual(store1.get('key'), 'value');
                assert.strictEqual(store2.get('key'), 'value');
            });
        });
    }

    describe('concurrent context isolation', () => {
        it('should isolate concurrent setTimeout contexts', async () => {
            const als = new AsyncLocalStorage();
            const results = [];

            await Promise.all([
                new Promise(resolve => {
                    als.run({ id: 1 }, () => {
                        setTimeout(() => {
                            results.push({ expected: 1, store: als.getStore() });
                            resolve();
                        }, 10);
                    });
                }),
                new Promise(resolve => {
                    als.run({ id: 2 }, () => {
                        setTimeout(() => {
                            results.push({ expected: 2, store: als.getStore() });
                            resolve();
                        }, 5);
                    });
                }),
                new Promise(resolve => {
                    als.run({ id: 3 }, () => {
                        setTimeout(() => {
                            results.push({ expected: 3, store: als.getStore() });
                            resolve();
                        }, 15);
                    });
                })
            ]);

            assert.strictEqual(results.length, 3);
            results.forEach(r => {
                assert.strictEqual(r.store.id, r.expected);
            });
        });

        it('should isolate concurrent Promise contexts', async () => {
            const als = new AsyncLocalStorage();

            const promises = [1, 2, 3, 4, 5].map(id => {
                return als.run({ id }, async () => {
                    await Promise.resolve();
                    assert.strictEqual(als.getStore().id, id);
                    return id;
                });
            });

            const results = await Promise.all(promises);
            assert.deepStrictEqual(results, [1, 2, 3, 4, 5]);
        });
    });

    describe('exit behavior edge cases', () => {
        it('should work when called outside of run context', () => {
            const als = new AsyncLocalStorage();

            const result = als.exit(() => {
                assert.strictEqual(als.getStore(), undefined);
                return 'success';
            });

            assert.strictEqual(result, 'success');
        });

        it('should restore context after nested exit calls', () => {
            const als = new AsyncLocalStorage();

            als.run({ level: 1 }, () => {
                als.run({ level: 2 }, () => {
                    als.exit(() => {
                        assert.strictEqual(als.getStore(), undefined);
                        als.exit(() => {
                            assert.strictEqual(als.getStore(), undefined);
                        });
                    });
                    assert.strictEqual(als.getStore().level, 2);
                });
                assert.strictEqual(als.getStore().level, 1);
            });
        });
    });

    describe('disable edge cases', () => {
        it('should disable store propagation to scheduled callbacks', async () => {
            const als = new AsyncLocalStorage();
            let store1, store2, store3, storeAfterDisable;

            await new Promise(resolve => {
                als.run(new Map().set('foo', 'bar'), () => {
                    store1 = als.getStore();

                    process.nextTick(() => {
                        store2 = als.getStore();

                        process.nextTick(() => {
                            store3 = als.getStore();
                            resolve();
                        });

                        als.disable();
                        storeAfterDisable = als.getStore();
                    });
                });
            });

            assert.strictEqual(store1.get('foo'), 'bar');
            assert.strictEqual(store2.get('foo'), 'bar');
            assert.strictEqual(store3, undefined);
            assert.strictEqual(storeAfterDisable, undefined);
        });

        it('exit should work after disable', () => {
            const als = new AsyncLocalStorage();

            als.run(new Map(), () => {
                als.disable();

                als.exit(() => {
                    assert.strictEqual(als.getStore(), undefined);
                });

                assert.strictEqual(als.getStore(), undefined);
            });
        });
    });

});
