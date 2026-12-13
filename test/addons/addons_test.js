var { describe, it, xit } = require('node:test');
var test = require('node:test');
var assert = require('assert');
var fs = require("fs");

const path = require('path');
const coroutine = require('coroutine');

const bin_path = path.dirname(process.execPath);

describe('addon examples', () => {
    it("1_hello_world", () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, '1_hello_world.node'));

        assert.equal(module.exports.hello(), "world");
    });

    it('2_function_arguments', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, '2_function_arguments.node'));

        assert.equal(module.exports.add(3, 5), 8);
    });

    it('3_callbacks', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, '3_callbacks.node'));

        function testRecv(desiredRecv) {
            module.exports.RunCallbackWithRecv(function () {
                assert.equal(this, desiredRecv);
            }, desiredRecv);
        }

        // testRecv(undefined);
        // testRecv(null);
        testRecv(5);
        testRecv(true);
        testRecv('Hello');
        testRecv([]);
        testRecv({});

    });

    it('4_object_factory', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, '4_object_factory.node'));

        const obj1 = module.exports('hello');
        const obj2 = module.exports('world');
        assert.equal(`${obj1.msg} ${obj2.msg}`, 'hello world');
    });

    it('5_function_factory', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, '5_function_factory.node'));

        const fn = module.exports();
        assert.equal(fn(), 'hello world');
    });

    it('6_object_wrap', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, '6_object_wrap.node'));

        const valueDescriptor = Object.getOwnPropertyDescriptor(
            module.exports.MyObject.prototype, 'value');
        const valueReadonlyDescriptor = Object.getOwnPropertyDescriptor(
            module.exports.MyObject.prototype, 'valueReadonly');
        const plusOneDescriptor = Object.getOwnPropertyDescriptor(
            module.exports.MyObject.prototype, 'plusOne');
        assert.equal(typeof valueDescriptor.get, 'function');
        assert.equal(typeof valueDescriptor.set, 'function');
        assert.equal(valueDescriptor.value, undefined);
        assert.equal(valueDescriptor.enumerable, false);
        assert.equal(valueDescriptor.configurable, false);
        assert.equal(typeof valueReadonlyDescriptor.get, 'function');
        assert.equal(valueReadonlyDescriptor.set, undefined);
        assert.equal(valueReadonlyDescriptor.value, undefined);
        assert.equal(valueReadonlyDescriptor.enumerable, false);
        assert.equal(valueReadonlyDescriptor.configurable, false);

        assert.equal(plusOneDescriptor.get, undefined);
        assert.equal(plusOneDescriptor.set, undefined);
        assert.equal(typeof plusOneDescriptor.value, 'function');
        assert.equal(plusOneDescriptor.enumerable, false);
        assert.equal(plusOneDescriptor.configurable, false);

        const obj = new module.exports.MyObject(9);
        assert.equal(obj.value, 9);
        obj.value = 10;
        assert.equal(obj.value, 10);
        assert.equal(obj.valueReadonly, 10);
        // assert.throws(() => { obj.valueReadonly = 14; });
        assert.equal(obj.plusOne(), 11);
        assert.equal(obj.plusOne(), 12);
        assert.equal(obj.plusOne(), 13);

        assert.equal(obj.multiply().value, 13);
        assert.equal(obj.multiply(10).value, 130);

        const newobj = obj.multiply(-1);
        assert.equal(newobj.value, -13);
        assert.equal(newobj.valueReadonly, -13);
        assert.notEqual(obj, newobj);
    });

    it('test_array', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_array.node'));


        const array = [
            1,
            9,
            48,
            13493,
            9459324,
            { name: 'hello' },
            [
                'world',
                'node',
                'abi',
            ],
        ];

        assert.throws(
            () => {
                module.exports.TestGetElement(array, array.length + 1);
            }, { name: 'Error' });

        assert.throws(
            () => {
                module.exports.TestGetElement(array, -2);
            }, { name: 'Error' });

        array.forEach(function (element, index) {
            assert.strictEqual(module.exports.TestGetElement(array, index), element);
        });


        assert.deepEqual(module.exports.New(array), array);

        assert(module.exports.TestHasElement(array, 0));
        assert.strictEqual(module.exports.TestHasElement(array, array.length + 1), false);

        assert(module.exports.NewWithLength(0) instanceof Array);
        assert(module.exports.NewWithLength(1) instanceof Array);
        // Check max allowed length for an array 2^32 -1
        assert(module.exports.NewWithLength(4294967295) instanceof Array);

        {
            // Verify that array elements can be deleted.
            const arr = ['a', 'b', 'c', 'd'];

            assert.strictEqual(arr.length, 4);
            assert.strictEqual(2 in arr, true);
            assert.strictEqual(module.exports.TestDeleteElement(arr, 2), true);
            assert.strictEqual(arr.length, 4);
            assert.strictEqual(2 in arr, false);
        }

    });

    it('test_async', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_async.node'));
        const test_async = module.exports;

        test_async.Test(5, {}, test.mustCall(function (err, val) {
            fs.readFileSync(__filename);
            assert.strictEqual(err, null);
            assert.strictEqual(val, 10);
        }));

        // The blocking pool grows on demand, so this runtime cannot saturate
        // it the way Node's fixed-size pool can: the work may start before the
        // cancel reaches it.  Accept either completion status (napi_ok or
        // napi_cancelled); the callback still has to run exactly once.
        test_async.TestCancel(test.mustCall(function (status) {
            assert.ok(status === 0 || status === 11, 'unexpected status: ' + status);
        }));

        test_async.DoRepeatedWork(test.mustCall((status) => {
            assert.strictEqual(status, 0);

            test_async.DoRepeatedWork(test.mustCall((status) => {
                assert.strictEqual(status, 0);
            }));
        }));
    });

    it('test_async_work_delete', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_async_work_delete.node'));
        const async_work = module.exports;

        // Never queued: the handle is the only reference, so it is released
        // right away.
        assert.strictEqual(async_work.createAndDelete(1000), 1000);

        // Queue and delete immediately: every work is still queued in the
        // thread pool (or just being picked up) when the handle is released.
        assert.strictEqual(async_work.queueAndDelete(2000), 2000);

        // Same, but take the block the runtime may have freed back poisoned:
        // a runtime that frees a work which is still queued or running walks
        // into poisoned memory from the pool thread or the job queue.
        assert.strictEqual(async_work.queueDeletePoison(1000), 1000);

        // Every one of those works was released while in flight, so all of them
        // still have to reach their completion callback.
        let reported = 0;
        while (async_work.poisonCompleteCount() < 1000) {
            assert.ok(++reported < 20000, 'released works never reported back');
            coroutine.sleep(1);
        }

        // Cancel and delete: the cancelled work still runs and still reports
        // back, so the release overlaps the same in-flight phases.
        assert.strictEqual(async_work.cancelAndDelete(2000), 2000);

        // CPU heavy execute + release from the completion callback (the shape
        // real addons use): the pool thread hands the object to the JS job
        // queue and must be done with it before the JS thread frees it.
        // Every work still has to report back.
        assert.strictEqual(async_work.queueDeleteInComplete(200, 500), 200);

        let tail = 0;
        while (async_work.tailCompleteCount() < 200) {
            assert.ok(++tail < 20000, 'works released in their completion never reported back');
            coroutine.sleep(1);
        }

        // Delete while a worker thread is executing the work, and reuse the
        // heap before letting that worker resume.
        const complete = test.mustCall((status) => {
            assert.strictEqual(status, 0);
        });
        let started = 0;
        async_work.startBlocking(complete);
        while (!async_work.isExecuting()) {
            assert.ok(++started < 5000, 'the work never started');
            coroutine.sleep(1);
        }
        async_work.deleteWork();
        async_work.churn(100000);
        async_work.releaseWork();

        let waited = 0;
        while (async_work.completeCount() === 0) {
            assert.ok(++waited < 5000, 'the deleted work never reported back');
            coroutine.sleep(1);
        }
        assert.strictEqual(async_work.completeCount(), 1);
        assert.strictEqual(async_work.completeStatus(), 0);
    });

    it('test_bigint', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_bigint.node'));

        const {
            IsLossless,
            TestInt64,
            TestUint64,
            TestWords,
            CreateTooBigBigInt,
            MakeBigIntWordsThrow,
        } = module.exports;

        [
            0n,
            -0n,
            1n,
            -1n,
            100n,
            2121n,
            -1233n,
            986583n,
            -976675n,
            98765432213456789876546896323445679887645323232436587988766545658n,
            -4350987086545760976737453646576078997096876957864353245245769809n,
        ].forEach((num) => {
            if (num > -(2n ** 63n) && num < 2n ** 63n) {
                assert.strictEqual(TestInt64(num), num);
                assert.strictEqual(IsLossless(num, true), true);
            } else {
                assert.strictEqual(IsLossless(num, true), false);
            }

            if (num >= 0 && num < 2n ** 64n) {
                assert.strictEqual(TestUint64(num), num);
                assert.strictEqual(IsLossless(num, false), true);
            } else {
                assert.strictEqual(IsLossless(num, false), false);
            }

            assert.strictEqual(num, TestWords(num));
        });

        assert.throws(() => CreateTooBigBigInt(), {
            name: 'Error',
            message: 'Invalid argument',
        });

        // Test that we correctly forward exceptions from the engine.
        assert.throws(() => MakeBigIntWordsThrow(), {
            name: 'RangeError',
            message: 'Maximum BigInt size exceeded',
        });
    });

    it('test_buffer', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_buffer.node'));
        const binding = module.exports;

        assert.strictEqual(binding.newBuffer().toString(), binding.theText);
        assert.strictEqual(binding.newExternalBuffer().toString(), binding.theText);

        assert.strictEqual(binding.getDeleterCallCount(), 0);
        gc();
        coroutine.sleep(100);
        assert.strictEqual(binding.getDeleterCallCount(), 1);
        assert.strictEqual(binding.copyBuffer().toString(), binding.theText);

        assert.strictEqual(binding.copyBuffer().toString(), binding.theText);

        let buffer = binding.staticBuffer();
        assert.strictEqual(binding.bufferHasInstance(buffer), true);
        assert.strictEqual(binding.bufferInfo(buffer), true);

        buffer = null;
        assert.strictEqual(binding.getDeleterCallCount(), 1);
        gc();
        coroutine.sleep(100);
        assert.strictEqual(binding.getDeleterCallCount(), 2);

    });

    // Unsupported: the addon aborts the process when it is asked to call back
    // into JS, so this cannot run in the in-process test runner.
    xit('test_cannot_run_js', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_cannot_run_js.node'));

        function mustNotCall() {
            assert(false, "must not call");
        }

        module.exports.createRef(mustNotCall);
    });

});
