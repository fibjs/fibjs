var { describe, suite, it, todo, odescribe, oit, xdescribe, xit, skip, only, before, after, beforeEach, afterEach } = require('node:test');
var test = require('node:test');
var assert = require('assert');

var vm = require("vm");
var util = require("util");
var coroutine = require("coroutine");

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

assert.throws(() => {
    test.mustCall(function (a, b) {
        return a + b;
    });
})

describe("test", () => {
    assert.throws(() => {
        test.mustCall(function (a, b) {
            return a + b;
        });
    })

    it("alias of test", () => {
        assert.equal(test, test.it);
        assert.equal(test, test.test);
    });

    it("alias of suite", () => {
        assert.equal(test.describe, test.suite);
    });

    it("global alias", () => {
        assert.equal(describe, suite);
        assert.equal(describe, test.describe);
        assert.equal(xdescribe, test.xdescribe);
        assert.equal(odescribe, test.odescribe);
        assert.equal(assert, test.assert);
        assert.equal(it.it, it);
        assert.equal(it.xit, xit);
        assert.equal(it.skip, skip);
        assert.equal(it.oit, oit);
        assert.equal(it.only, only);
    });

    it("support it in it", () => {
        it("it in it", () => { });
    });

    it("support before in it", () => {
        before(() => { });
    });

    it("support after in it", () => {
        after(() => { });
    });

    it("support beforeEach in it", () => {
        beforeEach(() => { });
    });

    it("support afterEach in it", () => {
        afterEach(() => { });
    });

    describe('describe.skip', () => {
        var steps = [];

        describe('suite', () => {
            describe('step1', () => {
                before(() => {
                    steps.push('step1');
                });
            });

            describe.skip('step2', () => {
                before(() => {
                    steps.push('step2');
                });
            });

            describe('step3', () => {
                before(() => {
                    steps.push('step3');
                });
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step1',
                'step3'
            ])
        });
    });


    describe('describe.only', () => {
        var steps = [];

        describe('suite', () => {
            describe('step1', () => {
                before(() => {
                    steps.push('step1');
                });
            });

            describe.only('step2', () => {
                before(() => {
                    steps.push('step2');
                });
            });

            describe('step3', () => {
                before(() => {
                    steps.push('step3');
                });
            });

            describe.only('step4', () => {
                before(() => {
                    steps.push('step4');
                });
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step2',
                'step4'
            ])
        });
    });

    describe('it.skip', () => {
        var steps = [];

        describe('suite', () => {
            it('step1', () => {
                steps.push('step1');
            });

            it.skip('step2', () => {
                steps.push('step2');
            });

            it('step3', () => {
                steps.push('step3');
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step1',
                'step3'
            ])
        });
    });

    describe('it.only', () => {
        var steps = [];

        describe('suite', () => {
            it('step1', () => {
                steps.push('step1');
            });

            it.only('step2', () => {
                steps.push('step2');
            });

            it('step3', () => {
                steps.push('step3');
            });

            it.only('step4', () => {
                steps.push('step4');
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step2',
                'step4'
            ])
        });
    });

    describe("todo case", () => {
        var t = false;

        todo("todo", () => {
            t = true;
        });

        todo("todo1");

        it("check", () => {
            // node runs a todo body like any other case; only the result is
            // classified as todo (never as a failure). Verified with
            // `node --test --test-isolation=none` on this same shape.
            assert.equal(t, true);
        });
    });

    describe('hook function', () => {
        var steps = [];

        describe('before/after', () => {
            before(() => {
                steps.push('before');
            });

            after(() => {
                steps.push('after');
            });

            beforeEach(() => {
                steps.push('before each 1');
            });

            beforeEach(() => {
                steps.push('before each 2');
            });

            afterEach(() => {
                steps.push('after each 1');
            });

            afterEach(() => {
                steps.push('after each 2');
            });

            xit('skip', () => {
                steps.push('skip');
            });

            todo('todo', () => {
                steps.push('todo');
            });

            it('test', () => {
                steps.push('test');
            });

            describe('sub describe', () => {
                beforeEach(() => {
                    steps.push('sub before each 2');
                });

                afterEach(() => {
                    steps.push('sub after each 1');
                });

                it('test', () => {
                    steps.push('sub test');
                });
            });
        });

        it("check", () => {
            // Same sequence as `node --test --test-isolation=none` on this
            // shape: the todo body runs (with its beforeEach/afterEach), and
            // hooks of one level run in declaration order (FIFO).
            assert.deepEqual(steps, [
                "before",
                "before each 1",
                "before each 2",
                "todo",
                "after each 1",
                "after each 2",
                "before each 1",
                "before each 2",
                "test",
                "after each 1",
                "after each 2",
                "before each 1",
                "before each 2",
                "sub before each 2",
                "sub test",
                "sub after each 1",
                "after each 1",
                "after each 2",
                "after"
            ]);
        });
    });

    describe("async case", () => {
        var t = false;
        it("case", async () => {
            await sleep(100);
            t = true;
        });

        it("check", () => {
            assert.equal(t, true);
        });
    });

    it('mustCall', () => {
        setImmediate(test.mustCall(function (a, b) {
            return a + b;
        }));
    });

    it('result of mustCall', () => {
        assert.equal(test.mustCall(function (a, b) {
            return a + b;
        })(1, 2), 3);
    });

    xit('mustNotCall', () => {
        assert.throws(() => {
            test.mustNotCall(function (a, b) {
                return a + b;
            })();
        });
    });

    xit('asyn mustNotCall', () => {
        var not_call = test.mustNotCall(function (a, b) {
            return a + b;
        });
        setImmediate(() => {
            not_call(1, 2);
        });

        coroutine.sleep(1);
    });

    describe("callback case", () => {
        var t;

        it("function(done)", function (ctx, done) {
            t = false;
            setTimeout(() => {
                t = true;
                done();
            }, 100);
        });

        it("function(done) check", () => {
            assert.equal(t, true);
        });

        it("function name(done)", function name(ctx, done) {
            t = false;
            setTimeout(() => {
                t = true;
                done();
            }, 100);
        });

        it("function name(done) check", () => {
            assert.equal(t, true);
        });

        it("done =>", (ctx, done) => {
            t = false;
            setTimeout(() => {
                t = true;
                done();
            }, 100);
        });

        it("done => check", () => {
            assert.equal(t, true);
        });


        it("(done) =>", (ctx, done) => {
            t = false;
            setTimeout(() => {
                t = true;
                done();
            }, 100);
        });

        it("(done) => check", () => {
            assert.equal(t, true);
        });

        it("done(cb)", (ctx, done) => {
            t = false;
            done(() => {
                t = true;
            });
        });

        it("done(cb) => check", () => {
            assert.equal(t, true);
        });

        xdescribe("callback in jsc", () => {
            var sbox = new vm.SandBox({});
            var bin = util.compile("tc1.js", "before(() => {global.jsc_before = true});");
            var b = sbox.addScript("t1.jsc", bin);

            it('check jsc result', () => {
                assert.isTrue(global.jsc_before);
            });
        });

        xdescribe("async callback in jsc", () => {
            var sbox = new vm.SandBox({});
            var bin = util.compile("tc1.js", "before((done) => {global.jsc_before1 = true;done();});");
            var b = sbox.addScript("t1.jsc", bin);

            it('check jsc result', () => {
                assert.isTrue(global.jsc_before1);
            });
        });
    });

    describe("async describe with dynamic import", () => {
        var mod;
        var executionOrder = [];

        describe("async import test", async () => {
            executionOrder.push("async describe start");

            // 延迟执行避免 ESM 加载期间的 import 重入死锁
            mod = await import('./fixtures/async_describe_module.mjs');

            executionOrder.push("async describe end");

            it("should have correct value from imported module", () => {
                executionOrder.push("test 1");
                assert.equal(mod.value, 42);
            });

            describe("nested async describe", async () => {
                executionOrder.push("nested async describe");

                it("nested test", () => {
                    executionOrder.push("nested test");
                    assert.ok(true);
                });
            });
        });

        describe("sync describe after async", () => {
            executionOrder.push("sync describe");

            it("sync test", () => {
                executionOrder.push("sync test");
                assert.ok(true);
            });
        });

        it("check execution order", () => {
            // async describe 应该正确等待完成，保证顺序
            assert.deepEqual(executionOrder, [
                "async describe start",
                "async describe end",
                "test 1",
                "nested async describe",
                "nested test",
                "sync describe",
                "sync test"
            ]);
        });
    });

    describe("two-arg callback (t, done)", () => {
        var results = [];

        it("sync two-arg: first arg is context object", (t, done) => {
            assert.isObject(t);
            results.push('sync-two-arg');
            done();
        });

        it("async two-arg with delayed done", (t, done) => {
            assert.isObject(t);
            setTimeout(() => {
                results.push('async-two-arg');
                done();
            }, 50);
        });

        it("one-arg body receives the context", (ctx) => {
            // node: `fn.length === runArgs.length - 1` is false for one
            // parameter, so the body is called as (ctx) and the context is the
            // only argument (it used to be `done` in fibjs).
            assert.isObject(ctx);
            assert.equal(ctx.name, 'one-arg body receives the context');
            assert.isFunction(ctx.skip);
            assert.isFunction(ctx.todo);
            assert.isFunction(ctx.diagnostic);
            assert.isObject(ctx.assert);
            results.push('one-arg-ctx');
        });

        it("zero-arg sync still works", () => {
            results.push('zero-arg');
        });

        it("check all ran", () => {
            assert.deepEqual(results, [
                'sync-two-arg',
                'async-two-arg',
                'one-arg-ctx',
                'zero-arg'
            ]);
        });

        describe("two-arg in before/after hooks", () => {
            var hookOrder = [];

            before((t, done) => {
                assert.isObject(t);
                hookOrder.push('before');
                done();
            });

            after((t, done) => {
                assert.isObject(t);
                hookOrder.push('after');
                done();
            });

            beforeEach((t, done) => {
                assert.isObject(t);
                hookOrder.push('beforeEach');
                done();
            });

            afterEach((t, done) => {
                assert.isObject(t);
                hookOrder.push('afterEach');
                done();
            });

            it("test 1", (t, done) => {
                hookOrder.push('test1');
                done();
            });

            it("test 2", (t, done) => {
                hookOrder.push('test2');
                done();
            });

            it("check hook order", () => {
                assert.deepEqual(hookOrder, [
                    'before',
                    'beforeEach', 'test1', 'afterEach',
                    'beforeEach', 'test2', 'afterEach',
                    'beforeEach',
                ]);
            });
        });
    });

    describe("it with options { skip: true }", () => {
        var steps = [];

        describe('suite', () => {
            it('step1', () => {
                steps.push('step1');
            });

            it('step2', { skip: true }, () => {
                steps.push('step2');
            });

            it('step3', () => {
                steps.push('step3');
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step1',
                'step3'
            ])
        });
    });

    describe("it with options { todo: true }", () => {
        var t = false;

        it('todo with options', { todo: true }, () => {
            t = true;
        });

        it('check', () => {
            // node runs the body of a todo-marked case (mark !== skip).
            assert.equal(t, true);
        });
    });

    describe("it with options { only: true }", () => {
        var steps = [];

        describe('suite', () => {
            it('step1', () => {
                steps.push('step1');
            });

            it('step2', { only: true }, () => {
                steps.push('step2');
            });

            it('step3', () => {
                steps.push('step3');
            });

            it('step4', { only: true }, () => {
                steps.push('step4');
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step2',
                'step4'
            ])
        });
    });

    describe("describe with options { skip: true }", () => {
        var steps = [];

        describe('suite', () => {
            describe('step1', () => {
                before(() => {
                    steps.push('step1');
                });
            });

            describe('step2', { skip: true }, () => {
                before(() => {
                    steps.push('step2');
                });
            });

            describe('step3', () => {
                before(() => {
                    steps.push('step3');
                });
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step1',
                'step3'
            ])
        });
    });

    describe("describe with options { only: true }", () => {
        var steps = [];

        describe('suite', () => {
            describe('step1', () => {
                before(() => {
                    steps.push('step1');
                });
            });

            describe('step2', { only: true }, () => {
                before(() => {
                    steps.push('step2');
                });
            });

            describe('step3', () => {
                before(() => {
                    steps.push('step3');
                });
            });

            describe('step4', { only: true }, () => {
                before(() => {
                    steps.push('step4');
                });
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step2',
                'step4'
            ])
        });
    });

    describe("describe.todo", () => {
        var steps = [];

        describe('suite', () => {
            describe('step1', () => {
                before(() => {
                    steps.push('step1');
                });
            });

            describe.todo('step2', () => {
                before(() => {
                    steps.push('step2');
                });

                it('inner test', () => {
                    steps.push('step2_inner');
                });
            });

            describe('step3', () => {
                before(() => {
                    steps.push('step3');
                });
            });
        });

        it('check', () => {
            // describe.todo executes its block, hooks, and inner tests,
            // but all tests inside are treated as todo (not counted as failures)
            assert.deepEqual(steps, [
                'step1',
                'step2',
                'step2_inner',
                'step3'
            ])
        });
    });

    describe("it with options { skip: true } dynamic", () => {
        var steps = [];
        var shouldSkip = true;

        describe('suite', () => {
            it('step1', () => {
                steps.push('step1');
            });

            it('step2', { skip: shouldSkip }, () => {
                steps.push('step2');
            });

            it('step3', () => {
                steps.push('step3');
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step1',
                'step3'
            ])
        });
    });

    describe("it options skip takes priority over todo", () => {
        var steps = [];

        describe('suite', () => {
            it('step1', () => {
                steps.push('step1');
            });

            it('step2', { skip: true, todo: true }, () => {
                steps.push('step2');
            });

            it('step3', () => {
                steps.push('step3');
            });
        });

        it('check', () => {
            assert.deepEqual(steps, [
                'step1',
                'step3'
            ])
        });
    });

    describe("runtime ctx.skip keeps the per-case hooks", () => {
        var steps = [];

        afterEach((ctx) => {
            steps.push('afterEach:' + ctx.name);
        });

        it('runtime skip', (ctx) => {
            steps.push('body');
            ctx.skip();
        });

        it('check', () => {
            // A runtime skip happens after the case has started: beforeEach
            // already ran and afterEach still runs. Only a declarative skip
            // (never started) suppresses the per-case hooks.
            assert.deepEqual(steps, ['body', 'afterEach:runtime skip']);
        });
    });

    describe("plain bodies returning promises are awaited", () => {
        var steps = [];

        it('promise', () => new Promise((resolve) => {
            setTimeout(() => {
                steps.push('promise');
                resolve();
            }, 20);
        }));

        it('thenable', () => ({
            then(resolve) {
                setTimeout(() => {
                    steps.push('thenable');
                    resolve();
                }, 20);
            }
        }));

        it('check', () => {
            assert.deepEqual(steps, ['promise', 'thenable']);
        });
    });

    var hookPromiseSteps = [];

    describe("hooks returning promises are awaited", () => {
        before(() => new Promise((resolve) => {
            setTimeout(() => {
                hookPromiseSteps.push('before');
                resolve();
            }, 10);
        }));

        beforeEach(() => new Promise((resolve) => {
            setTimeout(() => {
                hookPromiseSteps.push('beforeEach');
                resolve();
            }, 10);
        }));

        afterEach(() => new Promise((resolve) => {
            setTimeout(() => {
                hookPromiseSteps.push('afterEach');
                resolve();
            }, 10);
        }));

        after(() => new Promise((resolve) => {
            setTimeout(() => {
                hookPromiseSteps.push('after');
                resolve();
            }, 10);
        }));

        it('case', () => {
            hookPromiseSteps.push('body');
        });

        it('check through afterEach', () => {
            assert.deepEqual(hookPromiseSteps,
                ['before', 'beforeEach', 'body', 'afterEach', 'beforeEach']);
        });
    });

    it("after hook promise is awaited before the next case", () => {
        assert.deepEqual(hookPromiseSteps, [
            'before', 'beforeEach', 'body', 'afterEach',
            'beforeEach', 'afterEach', 'after'
        ]);
    });

    describe("one context per case execution", () => {
        var seen = [];

        describe('inner', () => {
            beforeEach((ctx) => {
                ctx.mark = 'from-beforeEach';
                seen.push('beforeEach:' + ctx.mark);
            });

            it('body sees hook state', (ctx) => {
                seen.push('body:' + ctx.mark);
            });

            afterEach((ctx) => {
                seen.push('afterEach:' + ctx.mark);
            });
        });

        it('check', () => {
            assert.deepEqual(seen, [
                'beforeEach:from-beforeEach',
                'body:from-beforeEach',
                'afterEach:from-beforeEach'
            ]);
        });
    });

    describe("one context per suite", () => {
        var seen = [];

        describe('inner', () => {
            before((ctx) => {
                ctx.mark = 'from-before';
                seen.push('before:' + ctx.mark);
            });

            it('case', () => {
                seen.push('body');
            });

            after((ctx) => {
                seen.push('after:' + ctx.mark);
            });
        });

        it('check', () => {
            assert.deepEqual(seen, [
                'before:from-before',
                'body',
                'after:from-before'
            ]);
        });
    });

    // fibjs reports the path the runner knows: the file the --test runner is
    // loading, otherwise the path the process was started with. It does not
    // track the module that called it() the way node does, so `fibjs test`
    // (main.js loading this file through run()) reports the directory name.
    it("context filePath is a path", (ctx) => {
        assert.isString(ctx.filePath);
        assert.ok(ctx.filePath.length > 0, ctx.filePath);
    });
});
