var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');
var child_process = require('child_process');
var path = require('path');

const coroutine = require("coroutine");

var nodeExpected = {
    '1.promise-siblings': ['A', 'B', 'C'],
    '2.await-vs-sibling-then': ['SETUP-START', 'EVENT-A', 'EVENT-B', 'AFTER-AWAIT-1', 'AFTER-AWAIT-2'],
    '3.queueMicrotask-vs-then': ['QM-1', 'THEN-1', 'QM-2', 'THEN-2'],
    '4.nested-then': ['OUTER-A', 'OUTER-B', 'INNER-A'],
    '5.await-vs-queueMicrotask': ['SETUP-START', 'QM-A', 'QM-B', 'AFTER-AWAIT-1'],
    '6.catch-finally': ['CATCH', 'THEN', 'FINALLY'],
    '7.nextTick-vs-promise': ['TICK-A', 'TICK-B', 'THEN-A', 'THEN-B'],
    '8.nextTick-inside-then': ['THEN-OUTER', 'THEN-SIBLING', 'THEN-INNER', 'TICK-INNER'],
    '9.listener-race-model': [
        'SETUP-START',
        'EVENT-A-CB', 'EMIT:A', 'LOST:A',
        'EVENT-B-CB', 'EMIT:B', 'LOST:B',
        'AFTER-AWAIT-1', 'AFTER-AWAIT-2', 'REGISTER', 'SETUP-END'
    ]
};

var runner = path.join(__dirname, '..', '_helpers', 'microtask_order_runner.js');

function runCaseInChild(caseName) {
    var out = child_process.execFileSync(process.execPath, [runner, caseName], {
        encoding: 'utf8'
    }).trim();
    return JSON.parse(out);
}

describe("microtask", () => {
    it("resolve", () => {
        var flag = false;
        var ev = new coroutine.Event();

        async function test1() {
        }

        async function test2() {
            await test1();
            flag = true;
            ev.set();
        }

        test2();
        ev.wait();

        assert.equal(flag, true);
    });

    it("reject", () => {

        async function test1() {
            throw "error"
        }

        var flag;
        var ev = new coroutine.Event();

        async function test2() {
            try {
                await test1();
            } catch (e) {
                flag = e;
            }

            ev.set();

        }

        test2();
        ev.wait();

        assert.equal(flag, "error");
    });

    it("async+promise resolve", () => {
        var flag = false;
        var ev = new coroutine.Event();

        async function sleep(ms) {
            return new Promise(resolve => setTimeout(resolve, ms));
        }

        async function test2() {
            await sleep(10);
            flag = true;
            ev.set();
        }

        test2();
        ev.wait();

        assert.equal(flag, true);
    });

    it("async+promise reject", () => {
        var flag;
        var ev = new coroutine.Event();

        async function sleep(ms) {
            return new Promise((resolve, reject) => setTimeout(() => {
                reject("timeout error");
            }, ms));
        }

        async function test2() {
            try {
                await sleep(10);
            } catch (e) {
                flag = e;
            }
            ev.set();
        }

        test2();
        ev.wait();

        assert.equal(flag, "timeout error");
    });

    describe("order", () => {
        Object.keys(nodeExpected).forEach((caseName) => {
            it(caseName, () => {
                var actual = runCaseInChild(caseName);
                assert.deepStrictEqual(actual, nodeExpected[caseName]);
            });
        });
    });
});


