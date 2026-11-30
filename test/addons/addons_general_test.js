// The test_general addon cases moved out of addons_test.js.
var { describe, it, xit } = require('node:test');
var test = require('node:test');
var assert = require('assert');
var fs = require("fs");

const path = require('path');
const coroutine = require('coroutine');

const bin_path = path.dirname(process.execPath);


describe('addons api', () => {
    describe('test_general', () => {
        it('test', () => {
            var module = {
                exports: {}
            }
            process.dlopen(module, path.join(bin_path, 'test_general.node'));
            const test_general = module.exports;

            const val1 = '1';
            const val2 = 1;
            const val3 = 1;

            class BaseClass {
            }

            class ExtendedClass extends BaseClass {
            }

            const baseObject = new BaseClass();
            const extendedObject = new ExtendedClass();

            // Test napi_strict_equals
            assert.ok(test_general.testStrictEquals(val1, val1));
            assert.strictEqual(test_general.testStrictEquals(val1, val2), false);
            assert.ok(test_general.testStrictEquals(val2, val3));

            // Test napi_get_prototype
            assert.strictEqual(test_general.testGetPrototype(baseObject),
                Object.getPrototypeOf(baseObject));
            assert.strictEqual(test_general.testGetPrototype(extendedObject),
                Object.getPrototypeOf(extendedObject));
            // Prototypes for base and extended should be different.
            assert.notStrictEqual(test_general.testGetPrototype(baseObject),
                test_general.testGetPrototype(extendedObject));

            // Test version management functions
            assert.strictEqual(test_general.testGetVersion(), 9);

            [
                123,
                'test string',
                function () { },
                new Object(),
                true,
                undefined,
                Symbol(),
            ].forEach((val) => {
                assert.strictEqual(test_general.testNapiTypeof(val), typeof val);
            });

            // Since typeof in js return object need to validate specific case
            // for null
            assert.strictEqual(test_general.testNapiTypeof(null), 'null');

            // Assert that wrapping twice fails.
            const x = {};
            test_general.wrap(x);
            assert.throws(() => test_general.wrap(x), { name: 'Error' });
            // Clean up here, otherwise derefItemWasCalled() will be polluted.
            test_general.removeWrap(x);

            // Ensure that wrapping, removing the wrap, and then wrapping again works.
            const y = {};
            test_general.wrap(y);
            test_general.removeWrap(y);
            // Wrapping twice succeeds if a remove_wrap() separates the instances
            test_general.wrap(y);
            // Clean up here, otherwise derefItemWasCalled() will be polluted.
            test_general.removeWrap(y);

            // Test napi_adjust_external_memory
            const adjustedValue = test_general.testAdjustExternalMemory();
            assert.strictEqual(typeof adjustedValue, 'number');
            assert(adjustedValue > 0);

            // async function runGCTests() {
            //     // Ensure that garbage collecting an object with a wrapped native item results
            //     // in the finalize callback being called.
            //     assert.strictEqual(test_general.derefItemWasCalled(), false);

            //     (() => test_general.wrap({}))();
            //     await common.gcUntil('deref_item() was called upon garbage collecting a ' +
            //         'wrapped object.',
            //         () => test_general.derefItemWasCalled());

            //     // Ensure that removing a wrap and garbage collecting does not fire the
            //     // finalize callback.
            //     let z = {};
            //     test_general.testFinalizeWrap(z);
            //     test_general.removeWrap(z);
            //     z = null;
            //     await common.gcUntil(
            //         'finalize callback was not called upon garbage collection.',
            //         () => (!test_general.finalizeWasCalled()));
            // }
            // runGCTests();
        });

        it('env cleanup', () => {
            var module = {
                exports: {}
            }
            process.dlopen(module, path.join(bin_path, 'test_general.node'));
            const test_general = module.exports;

            // The second argument to `envCleanupWrap()` is an index into the global
            // static string array named `env_cleanup_finalizer_messages` on the native
            // side. A reverse mapping is reproduced here for clarity.
            const finalizerMessages = {
                'simple wrap': 0,
                'wrap, removeWrap': 1,
                'first wrap': 2,
                'second wrap': 3,
            };

            // We attach the three objects we will test to `module.exports` to ensure they
            // will not be garbage-collected before the process exits.

            // Make sure the finalizer for a simple wrap will be called at env cleanup.
            module.exports['simple wrap'] =
                test_general.envCleanupWrap({}, finalizerMessages['simple wrap']);

            // Make sure that a removed wrap does not result in a call to its finalizer at
            // env cleanup.
            module.exports['wrap, removeWrap'] =
                test_general.envCleanupWrap({}, finalizerMessages['wrap, removeWrap']);
            test_general.removeWrap(module.exports['wrap, removeWrap']);

            // Make sure that only the latest attached version of a re-wrapped item's
            // finalizer gets called at env cleanup.
            module.exports['first wrap'] =
                test_general.envCleanupWrap({}, finalizerMessages['first wrap']);
            test_general.removeWrap(module.exports['first wrap']);
            test_general.envCleanupWrap(module.exports['first wrap'],
                finalizerMessages['second wrap']);
        });

        it('global', () => {
            var module = {
                exports: {}
            }
            process.dlopen(module, path.join(bin_path, 'test_general.node'));
            const test_globals = module.exports;

            assert.strictEqual(test_globals.getUndefined(), undefined);
            assert.strictEqual(test_globals.getNull(), null);
        });
    });
});
