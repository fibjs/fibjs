// Promise/reference/string/symbol/typedarray/thread addon cases moved out
// of addons_test.js to keep the files under the line budget.
var { describe, it, xit } = require('node:test');
var test = require('node:test');
var assert = require('assert');
var fs = require("fs");

const path = require('path');
const coroutine = require('coroutine');

const bin_path = path.dirname(process.execPath);


describe('native values and references', () => {
    it('test_handle_scope', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_handle_scope.node'));
        const testHandleScope = module.exports;

        testHandleScope.NewScope();

        assert.ok(testHandleScope.NewScopeEscape() instanceof Object);

        testHandleScope.NewScopeEscapeTwice();

        assert.throws(
            () => {
                testHandleScope.NewScopeWithException(() => { throw new RangeError(); });
            }, { name: 'RangeError' });
    });

    it('test_init_order', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_init_order.node'));
        const test_init_order = module.exports;

        assert.strictEqual(test_init_order.cppIntValue, 42);
        assert.strictEqual(test_init_order.cppStringValue, '123');
    });

    it('test_new_target', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_new_target.node'));
        const binding = module.exports;

        class Class extends binding.BaseClass {
            constructor() {
                super();
                this.method();
            }
            method() {
                this.ok = true;
            }
        }

        assert.ok(new Class() instanceof binding.BaseClass);
        assert.ok(new Class().ok);
        assert.ok(binding.OrdinaryFunction());
        assert.ok(
            new binding.Constructor(binding.Constructor) instanceof binding.Constructor);
    });

    it('test_null_init', () => {
        var module = {
            exports: {}
        }
        assert.throws(() => {
            process.dlopen(module, path.join(bin_path, 'test_null_init.node'));
        }, { name: 'Error' });
    });

    it('test_number', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_number.node'));
        const test_number = module.exports;

        // Testing api calls for number
        function testNumber(num) {
            assert.strictEqual(num, test_number.Test(num));
        }

        testNumber(0);
        testNumber(-0);
        testNumber(1);
        testNumber(-1);
        testNumber(100);
        testNumber(2121);
        testNumber(-1233);
        testNumber(986583);
        testNumber(-976675);

        /* eslint-disable no-loss-of-precision */
        testNumber(
            98765432213456789876546896323445679887645323232436587988766545658);
        testNumber(
            -4350987086545760976737453646576078997096876957864353245245769809);
        /* eslint-enable no-loss-of-precision */
        testNumber(Number.MIN_SAFE_INTEGER);
        testNumber(Number.MAX_SAFE_INTEGER);
        testNumber(Number.MAX_SAFE_INTEGER + 10);

        testNumber(Number.MIN_VALUE);
        testNumber(Number.MAX_VALUE);
        testNumber(Number.MAX_VALUE + 10);

        testNumber(Number.POSITIVE_INFINITY);
        testNumber(Number.NEGATIVE_INFINITY);
        // testNumber(Number.NaN);

        function testUint32(input, expected = input) {
            assert.strictEqual(expected, test_number.TestUint32Truncation(input));
        }

        // Test zero
        testUint32(0.0, 0);
        testUint32(-0.0, 0);

        // Test overflow scenarios
        testUint32(4294967295);
        testUint32(4294967296, 0);
        testUint32(4294967297, 1);
        testUint32(17 * 4294967296 + 1, 1);
        testUint32(-1, 0xffffffff);

        // Validate documented behavior when value is retrieved as 32-bit integer with
        // `napi_get_value_int32`
        function testInt32(input, expected = input) {
            assert.strictEqual(expected, test_number.TestInt32Truncation(input));
        }

        // Test zero
        testInt32(0.0, 0);
        testInt32(-0.0, 0);

        // Test min/max int32 range
        testInt32(-Math.pow(2, 31));
        testInt32(Math.pow(2, 31) - 1);

        // Test overflow scenarios
        testInt32(4294967297, 1);
        testInt32(4294967296, 0);
        testInt32(4294967295, -1);
        testInt32(4294967296 * 5 + 3, 3);

        // Test min/max safe integer range
        testInt32(Number.MIN_SAFE_INTEGER, 1);
        testInt32(Number.MAX_SAFE_INTEGER, -1);

        // Test within int64_t range (with precision loss)
        testInt32(-Math.pow(2, 63) + (Math.pow(2, 9) + 1), 1024);
        testInt32(Math.pow(2, 63) - (Math.pow(2, 9) + 1), -1024);

        // Test min/max double value
        testInt32(-Number.MIN_VALUE, 0);
        testInt32(Number.MIN_VALUE, 0);
        testInt32(-Number.MAX_VALUE, 0);
        testInt32(Number.MAX_VALUE, 0);

        // Test outside int64_t range
        testInt32(-Math.pow(2, 63) + (Math.pow(2, 9)), 0);
        testInt32(Math.pow(2, 63) - (Math.pow(2, 9)), 0);

        // Test non-finite numbers
        testInt32(Number.POSITIVE_INFINITY, 0);
        testInt32(Number.NEGATIVE_INFINITY, 0);
        testInt32(Number.NaN, 0);

        // Validate documented behavior when value is retrieved as 64-bit integer with
        // `napi_get_value_int64`
        function testInt64(input, expected = input) {
            assert.strictEqual(expected, test_number.TestInt64Truncation(input));
        }

        // Both V8 and ChakraCore return a sentinel value of `0x8000000000000000` when
        // the conversion goes out of range, but V8 treats it as unsigned in some cases.
        const RANGEERROR_POSITIVE = Math.pow(2, 63);
        const RANGEERROR_NEGATIVE = -Math.pow(2, 63);

        // Test zero
        testInt64(0.0, 0);
        testInt64(-0.0, 0);

        // Test min/max safe integer range
        testInt64(Number.MIN_SAFE_INTEGER);
        testInt64(Number.MAX_SAFE_INTEGER);

        // Test within int64_t range (with precision loss)
        testInt64(-Math.pow(2, 63) + (Math.pow(2, 9) + 1));
        testInt64(Math.pow(2, 63) - (Math.pow(2, 9) + 1));

        // Test min/max double value
        testInt64(-Number.MIN_VALUE, 0);
        testInt64(Number.MIN_VALUE, 0);
        testInt64(-Number.MAX_VALUE, RANGEERROR_NEGATIVE);
        testInt64(Number.MAX_VALUE, RANGEERROR_POSITIVE);

        // Test outside int64_t range
        testInt64(-Math.pow(2, 63) + (Math.pow(2, 9)), RANGEERROR_NEGATIVE);
        testInt64(Math.pow(2, 63) - (Math.pow(2, 9)), RANGEERROR_POSITIVE);

        // Test non-finite numbers
        testInt64(Number.POSITIVE_INFINITY, 0);
        testInt64(Number.NEGATIVE_INFINITY, 0);
        testInt64(Number.NaN, 0);
    });

    it('test_object', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_object.node'));
        const test_object = module.exports;

        const object = {
            hello: 'world',
            array: [
                1, 94, 'str', 12.321, { test: 'obj in arr' },
            ],
            newObject: {
                test: 'obj in obj',
            },
        };

        assert.strictEqual(test_object.Get(object, 'hello'), 'world');
        assert.strictEqual(test_object.GetNamed(object, 'hello'), 'world');
        assert.deepEqual(test_object.Get(object, 'array'),
            [1, 94, 'str', 12.321, { test: 'obj in arr' }]);
        assert.deepEqual(test_object.Get(object, 'newObject'),
            { test: 'obj in obj' });

        assert(test_object.Has(object, 'hello'));
        assert(test_object.HasNamed(object, 'hello'));
        assert(test_object.Has(object, 'array'));
        assert(test_object.Has(object, 'newObject'));

        const newObject = test_object.New();
        assert(test_object.Has(newObject, 'test_number'));
        assert.strictEqual(newObject.test_number, 987654321);
        assert.strictEqual(newObject.test_string, 'test string');

        {
            // Verify that napi_get_property() walks the prototype chain.
            function MyObject() {
                this.foo = 42;
                this.bar = 43;
            }

            MyObject.prototype.bar = 44;
            MyObject.prototype.baz = 45;

            const obj = new MyObject();

            assert.strictEqual(test_object.Get(obj, 'foo'), 42);
            assert.strictEqual(test_object.Get(obj, 'bar'), 43);
            assert.strictEqual(test_object.Get(obj, 'baz'), 45);
            assert.strictEqual(test_object.Get(obj, 'toString'),
                Object.prototype.toString);
        }

        {
            // Verify that napi_has_own_property() fails if property is not a name.
            [true, false, null, undefined, {}, [], 0, 1, () => { }].forEach((value) => {
                assert.throws(() => {
                    test_object.HasOwn({}, value);
                }, { name: 'Error' });
            });
        }

        {
            // Verify that napi_has_own_property() does not walk the prototype chain.
            const symbol1 = Symbol();
            const symbol2 = Symbol();

            function MyObject() {
                this.foo = 42;
                this.bar = 43;
                this[symbol1] = 44;
            }

            MyObject.prototype.bar = 45;
            MyObject.prototype.baz = 46;
            MyObject.prototype[symbol2] = 47;

            const obj = new MyObject();

            assert.strictEqual(test_object.HasOwn(obj, 'foo'), true);
            assert.strictEqual(test_object.HasOwn(obj, 'bar'), true);
            assert.strictEqual(test_object.HasOwn(obj, symbol1), true);
            assert.strictEqual(test_object.HasOwn(obj, 'baz'), false);
            assert.strictEqual(test_object.HasOwn(obj, 'toString'), false);
            assert.strictEqual(test_object.HasOwn(obj, symbol2), false);
        }

        {
            // test_object.Inflate increases all properties by 1
            const cube = {
                x: 10,
                y: 10,
                z: 10,
            };

            assert.deepEqual(test_object.Inflate(cube), { x: 11, y: 11, z: 11 });
            assert.deepEqual(test_object.Inflate(cube), { x: 12, y: 12, z: 12 });
            assert.deepEqual(test_object.Inflate(cube), { x: 13, y: 13, z: 13 });
            cube.t = 13;
            assert.deepEqual(
                test_object.Inflate(cube), { x: 14, y: 14, z: 14, t: 14 });

            const sym1 = Symbol('1');
            const sym2 = Symbol('2');
            const sym3 = Symbol('3');
            const sym4 = Symbol('4');
            const object2 = {
                [sym1]: '@@iterator',
                [sym2]: sym3,
            };

            assert(test_object.Has(object2, sym1));
            assert(test_object.Has(object2, sym2));
            assert.strictEqual(test_object.Get(object2, sym1), '@@iterator');
            assert.strictEqual(test_object.Get(object2, sym2), sym3);
            assert(test_object.Set(object2, 'string', 'value'));
            assert(test_object.SetNamed(object2, 'named_string', 'value'));
            assert(test_object.Set(object2, sym4, 123));
            assert(test_object.Has(object2, 'string'));
            assert(test_object.HasNamed(object2, 'named_string'));
            assert(test_object.Has(object2, sym4));
            assert.strictEqual(test_object.Get(object2, 'string'), 'value');
            assert.strictEqual(test_object.Get(object2, sym4), 123);
        }

        {
            // Wrap a pointer in a JS object, then verify the pointer can be unwrapped.
            const wrapper = {};
            test_object.Wrap(wrapper);

            assert(test_object.Unwrap(wrapper));
        }

        {
            // Verify that wrapping doesn't break an object's prototype chain.
            const wrapper = {};
            const protoA = { protoA: true };
            Object.setPrototypeOf(wrapper, protoA);
            test_object.Wrap(wrapper);

            assert(test_object.Unwrap(wrapper));
            assert(wrapper.protoA);
        }

        {
            // Verify the pointer can be unwrapped after inserting in the prototype chain.
            const wrapper = {};
            const protoA = { protoA: true };
            Object.setPrototypeOf(wrapper, protoA);
            test_object.Wrap(wrapper);

            const protoB = { protoB: true };
            Object.setPrototypeOf(protoB, Object.getPrototypeOf(wrapper));
            Object.setPrototypeOf(wrapper, protoB);

            assert(test_object.Unwrap(wrapper));
            assert(wrapper.protoA, true);
            assert(wrapper.protoB, true);
        }

        {
            // Verify that objects can be type-tagged and type-tag-checked.
            const obj1 = test_object.TypeTaggedInstance(0);
            const obj2 = test_object.TypeTaggedInstance(1);
            const obj3 = test_object.TypeTaggedInstance(2);
            const obj4 = test_object.TypeTaggedInstance(3);
            const external = test_object.TypeTaggedExternal(2);
            const plainExternal = test_object.PlainExternal();

            // Verify that we do not allow type tag indices greater than the largest
            // available index.
            assert.throws(() => test_object.TypeTaggedInstance(39), {
                name: 'RangeError',
                message: 'Invalid type index',
            });
            assert.throws(() => test_object.TypeTaggedExternal(39), {
                name: 'RangeError',
                message: 'Invalid type index',
            });

            // Verify that type tags are correctly accepted.
            assert.strictEqual(test_object.CheckTypeTag(0, obj1), true);
            assert.strictEqual(test_object.CheckTypeTag(1, obj2), true);
            assert.strictEqual(test_object.CheckTypeTag(2, obj3), true);
            assert.strictEqual(test_object.CheckTypeTag(3, obj4), true);
            assert.strictEqual(test_object.CheckTypeTag(2, external), true);

            // Verify that wrongly tagged objects are rejected.
            assert.strictEqual(test_object.CheckTypeTag(0, obj2), false);
            assert.strictEqual(test_object.CheckTypeTag(1, obj1), false);
            assert.strictEqual(test_object.CheckTypeTag(0, obj3), false);
            assert.strictEqual(test_object.CheckTypeTag(1, obj4), false);
            assert.strictEqual(test_object.CheckTypeTag(2, obj4), false);
            assert.strictEqual(test_object.CheckTypeTag(3, obj3), false);
            assert.strictEqual(test_object.CheckTypeTag(4, obj3), false);
            assert.strictEqual(test_object.CheckTypeTag(0, external), false);
            assert.strictEqual(test_object.CheckTypeTag(1, external), false);
            assert.strictEqual(test_object.CheckTypeTag(3, external), false);
            assert.strictEqual(test_object.CheckTypeTag(4, external), false);

            // Verify that untagged objects are rejected.
            assert.strictEqual(test_object.CheckTypeTag(0, {}), false);
            assert.strictEqual(test_object.CheckTypeTag(1, {}), false);
            assert.strictEqual(test_object.CheckTypeTag(0, plainExternal), false);
            assert.strictEqual(test_object.CheckTypeTag(1, plainExternal), false);
            assert.strictEqual(test_object.CheckTypeTag(2, plainExternal), false);
            assert.strictEqual(test_object.CheckTypeTag(3, plainExternal), false);
            assert.strictEqual(test_object.CheckTypeTag(4, plainExternal), false);
        }

        {
            // Verify that normal and nonexistent properties can be deleted.
            const sym = Symbol();
            const obj = { foo: 'bar', [sym]: 'baz' };

            assert.strictEqual('foo' in obj, true);
            assert.strictEqual(sym in obj, true);
            assert.strictEqual('does_not_exist' in obj, false);
            assert.strictEqual(test_object.Delete(obj, 'foo'), true);
            assert.strictEqual('foo' in obj, false);
            assert.strictEqual(sym in obj, true);
            assert.strictEqual('does_not_exist' in obj, false);
            assert.strictEqual(test_object.Delete(obj, sym), true);
            assert.strictEqual('foo' in obj, false);
            assert.strictEqual(sym in obj, false);
            assert.strictEqual('does_not_exist' in obj, false);
        }

        {
            // Verify that non-configurable properties are not deleted.
            const obj = {};

            Object.defineProperty(obj, 'foo', { configurable: false });
            assert.strictEqual(test_object.Delete(obj, 'foo'), false);
            assert.strictEqual('foo' in obj, true);
        }

        {
            // Verify that prototype properties are not deleted.
            function Foo() {
                this.foo = 'bar';
            }

            Foo.prototype.foo = 'baz';

            const obj = new Foo();

            assert.strictEqual(obj.foo, 'bar');
            assert.strictEqual(test_object.Delete(obj, 'foo'), true);
            assert.strictEqual(obj.foo, 'baz');
            assert.strictEqual(test_object.Delete(obj, 'foo'), true);
            assert.strictEqual(obj.foo, 'baz');
        }

        {
            // Verify that napi_get_property_names gets the right set of property names,
            // i.e.: includes prototypes, only enumerable properties, skips symbols,
            // and includes indices and converts them to strings.

            const object = {
                __proto__: {
                    inherited: 1,
                }
            };

            const fooSymbol = Symbol('foo');

            object.normal = 2;
            object[fooSymbol] = 3;
            Object.defineProperty(object, 'unenumerable', {
                value: 4,
                enumerable: false,
                writable: true,
                configurable: true,
            });
            Object.defineProperty(object, 'writable', {
                value: 4,
                enumerable: true,
                writable: true,
                configurable: false,
            });
            Object.defineProperty(object, 'configurable', {
                value: 4,
                enumerable: true,
                writable: false,
                configurable: true,
            });
            object[5] = 5;

            assert.deepEqual(test_object.GetPropertyNames(object),
                ['5',
                    'normal',
                    'writable',
                    'configurable',
                    'inherited']);

            assert.deepEqual(test_object.GetSymbolNames(object),
                [fooSymbol]);

            assert.deepEqual(test_object.GetEnumerableWritableNames(object),
                ['5',
                    'normal',
                    'writable',
                    fooSymbol,
                    'inherited']);

            assert.deepEqual(test_object.GetOwnWritableNames(object),
                ['5',
                    'normal',
                    'unenumerable',
                    'writable',
                    fooSymbol]);

            assert.deepEqual(test_object.GetEnumerableConfigurableNames(object),
                ['5',
                    'normal',
                    'configurable',
                    fooSymbol,
                    'inherited']);

            assert.deepEqual(test_object.GetOwnConfigurableNames(object),
                ['5',
                    'normal',
                    'unenumerable',
                    'configurable',
                    fooSymbol]);
        }

        // Verify that passing NULL to napi_set_property() results in the correct
        // error.
        assert.deepEqual(test_object.TestSetProperty(), {
            envIsNull: 'Invalid argument',
            objectIsNull: 'Invalid argument',
            keyIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
        });

        // Verify that passing NULL to napi_has_property() results in the correct
        // error.
        assert.deepEqual(test_object.TestHasProperty(), {
            envIsNull: 'Invalid argument',
            objectIsNull: 'Invalid argument',
            keyIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
        });

        // Verify that passing NULL to napi_get_property() results in the correct
        // error.
        assert.deepEqual(test_object.TestGetProperty(), {
            envIsNull: 'Invalid argument',
            objectIsNull: 'Invalid argument',
            keyIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
        });

        {
            const obj = { x: 'a', y: 'b', z: 'c' };

            test_object.TestSeal(obj);

            assert.strictEqual(Object.isSealed(obj), true);

            // assert.throws(() => {
            //     obj.w = 'd';
            // }, /Cannot add property w, object is not extensible/);

            // assert.throws(() => {
            //     delete obj.x;
            // }, /Cannot delete property 'x' of #<Object>/);

            // Sealed objects allow updating existing properties,
            // so this should not throw.
            obj.x = 'd';
        }

        {
            const obj = { x: 10, y: 10, z: 10 };

            test_object.TestFreeze(obj);

            assert.strictEqual(Object.isFrozen(obj), true);

            // assert.throws(() => {
            //     obj.x = 10;
            // }, /Cannot assign to read only property 'x' of object '#<Object>/);

            // assert.throws(() => {
            //     obj.w = 15;
            // }, /Cannot add property w, object is not extensible/);

            // assert.throws(() => {
            //     delete obj.x;
            // }, /Cannot delete property 'x' of #<Object>/);
        }
    });

    it('test_promise', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_promise.node'));
        const test_promise = module.exports;
        var ev;
        var test_result;

        // A resolution
        {
            test_result = {};
            ev = new coroutine.Event();

            const expected_result = 42;
            const promise = test_promise.createPromise();
            promise.then(
                function (result) {
                    test_result.result = result;
                    ev.set();
                },
                function () {
                    test_result.rejected = true;
                    ev.set();
                }
            );
            test_promise.concludeCurrentPromise(expected_result, true);
            ev.wait();
            assert.equal(test_result.result, expected_result);
            assert.equal(test_result.rejected, undefined);
        }

        // A rejection
        {
            test_result = {};
            ev = new coroutine.Event();

            const expected_result = 'It\'s not you, it\'s me.';
            const promise = test_promise.createPromise();
            promise.then(
                function (result) {
                    test_result.result = result;
                    ev.set();
                },
                function (result) {
                    test_result.rejected = result;
                    ev.set();
                }
            );
            test_promise.concludeCurrentPromise(expected_result, false);

            ev.wait();
            assert.equal(test_result.result, undefined);
            assert.equal(test_result.rejected, expected_result);
        }

        // Chaining
        {
            test_result = {};
            ev = new coroutine.Event();

            const expected_result = 'chained answer';
            const promise = test_promise.createPromise();
            promise.then(
                function (result) {
                    test_result.result = result;
                    ev.set();
                },
                function (result) {
                    test_result.rejected = result;
                    ev.set();
                }
            );
            test_promise.concludeCurrentPromise(Promise.resolve('chained answer'), true);

            ev.wait();
            assert.equal(test_result.result, expected_result);
            assert.equal(test_result.rejected, undefined);
        }

        const promiseTypeTestPromise = test_promise.createPromise();
        assert.strictEqual(test_promise.isPromise(promiseTypeTestPromise), true);
        test_promise.concludeCurrentPromise(undefined, true);

        const rejectPromise = Promise.reject(-1);
        const expected_reason = -1;
        assert.strictEqual(test_promise.isPromise(rejectPromise), true);
        rejectPromise.catch((reason) => {
            assert.strictEqual(reason, expected_reason);
        });

        assert.strictEqual(test_promise.isPromise(2.4), false);
        assert.strictEqual(test_promise.isPromise('I promise!'), false);
        assert.strictEqual(test_promise.isPromise(undefined), false);
        assert.strictEqual(test_promise.isPromise(null), false);
        assert.strictEqual(test_promise.isPromise({}), false);
    });

    it('test_properties', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_properties.node'));
        const test_object = module.exports;

        assert.strictEqual(test_object.echo('hello'), 'hello');

        test_object.readwriteValue = 1;
        assert.strictEqual(test_object.readwriteValue, 1);
        test_object.readwriteValue = 2;
        assert.strictEqual(test_object.readwriteValue, 2);

        // assert.throws(() => { test_object.readonlyValue = 3; });

        assert.ok(test_object.hiddenValue);

        // Properties with napi_enumerable attribute should be enumerable.
        const propertyNames = [];
        for (const name in test_object) {
            propertyNames.push(name);
        }
        assert.ok(propertyNames.includes('echo'));
        assert.ok(propertyNames.includes('readwriteValue'));
        assert.ok(propertyNames.includes('readonlyValue'));
        assert.ok(!propertyNames.includes('hiddenValue'));
        assert.ok(propertyNames.includes('NameKeyValue'));
        assert.ok(!propertyNames.includes('readwriteAccessor1'));
        assert.ok(!propertyNames.includes('readwriteAccessor2'));
        assert.ok(!propertyNames.includes('readonlyAccessor1'));
        assert.ok(!propertyNames.includes('readonlyAccessor2'));

        // Validate properties created with symbol
        const propertySymbols = Object.getOwnPropertySymbols(test_object);
        assert.strictEqual(propertySymbols[0].toString(), 'Symbol(NameKeySymbol)');
        assert.strictEqual(propertySymbols[1].toString(), 'Symbol()');
        assert.strictEqual(propertySymbols[2], Symbol.for('NameKeySymbolFor'));

        // The napi_writable attribute should be ignored for accessors.
        const readwriteAccessor1Descriptor =
            Object.getOwnPropertyDescriptor(test_object, 'readwriteAccessor1');
        const readonlyAccessor1Descriptor =
            Object.getOwnPropertyDescriptor(test_object, 'readonlyAccessor1');
        assert.ok(readwriteAccessor1Descriptor.get != null);
        assert.ok(readwriteAccessor1Descriptor.set != null);
        assert.ok(readwriteAccessor1Descriptor.value === undefined);
        assert.ok(readonlyAccessor1Descriptor.get != null);
        assert.ok(readonlyAccessor1Descriptor.set === undefined);
        assert.ok(readonlyAccessor1Descriptor.value === undefined);
        test_object.readwriteAccessor1 = 1;
        assert.strictEqual(test_object.readwriteAccessor1, 1);
        assert.strictEqual(test_object.readonlyAccessor1, 1);
        // assert.throws(() => { test_object.readonlyAccessor1 = 3; }, getterOnlyErrorRE);
        test_object.readwriteAccessor2 = 2;
        assert.strictEqual(test_object.readwriteAccessor2, 2);
        assert.strictEqual(test_object.readonlyAccessor2, 2);
        // assert.throws(() => { test_object.readonlyAccessor2 = 3; }, getterOnlyErrorRE);

        assert.strictEqual(test_object.hasNamedProperty(test_object, 'echo'), true);
        assert.strictEqual(test_object.hasNamedProperty(test_object, 'hiddenValue'),
            true);
        assert.strictEqual(test_object.hasNamedProperty(test_object, 'doesnotexist'),
            false);
    });

    it('test_reference', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_reference.node'));
        const test_reference = module.exports;


        // This test script uses external values with finalizer callbacks
        // in order to track when values get garbage-collected. Each invocation
        // of a finalizer callback increments the finalizeCount property.
        assert.strictEqual(test_reference.finalizeCount, 0);

        // Run each test function in sequence,
        // with an async delay and GC call between each.
        async function runTests() {
            (() => {
                const symbol = test_reference.createSymbol('testSym');
                test_reference.createReference(symbol, 0);
                assert.strictEqual(test_reference.referenceValue, symbol);
            })();
            test_reference.deleteReference();

            (() => {
                const symbol = test_reference.createSymbolFor('testSymFor');
                test_reference.createReference(symbol, 0);
                assert.strictEqual(test_reference.referenceValue, symbol);
            })();
            test_reference.deleteReference();

            (() => {
                const symbol = test_reference.createSymbolFor('testSymFor');
                test_reference.createReference(symbol, 1);
                assert.strictEqual(test_reference.referenceValue, symbol);
                assert.strictEqual(test_reference.referenceValue, Symbol.for('testSymFor'));
            })();
            test_reference.deleteReference();

            (() => {
                const symbol = test_reference.createSymbolForEmptyString();
                test_reference.createReference(symbol, 0);
                assert.strictEqual(test_reference.referenceValue, Symbol.for(''));
            })();
            test_reference.deleteReference();

            (() => {
                const symbol = test_reference.createSymbolForEmptyString();
                test_reference.createReference(symbol, 1);
                assert.strictEqual(test_reference.referenceValue, symbol);
                assert.strictEqual(test_reference.referenceValue, Symbol.for(''));
            })();
            test_reference.deleteReference();

            assert.throws(() => test_reference.createSymbolForIncorrectLength(), { name: 'Error' });

            (() => {
                const value = test_reference.createExternal();
                assert.strictEqual(test_reference.finalizeCount, 0);
                assert.strictEqual(typeof value, 'object');
                test_reference.checkExternal(value);
            })();
            // await gcUntil('External value without a finalizer',
            //     () => (test_reference.finalizeCount === 0));

            (() => {
                const value = test_reference.createExternalWithFinalize();
                assert.strictEqual(test_reference.finalizeCount, 0);
                assert.strictEqual(typeof value, 'object');
                test_reference.checkExternal(value);
            })();
            // await gcUntil('External value with a finalizer',
            //     () => (test_reference.finalizeCount === 1));

            (() => {
                const value = test_reference.createExternalWithFinalize();
                assert.strictEqual(test_reference.finalizeCount, 0);
                test_reference.createReference(value, 0);
                assert.strictEqual(test_reference.referenceValue, value);
            })();
            // Value should be GC'd because there is only a weak ref
            // await gcUntil('Weak reference',
            //     () => (test_reference.referenceValue === undefined &&
            //         test_reference.finalizeCount === 1));
            test_reference.deleteReference();

            (() => {
                const value = test_reference.createExternalWithFinalize();
                assert.strictEqual(test_reference.finalizeCount, 0);
                test_reference.createReference(value, 1);
                assert.strictEqual(test_reference.referenceValue, value);
            })();
            // Value should NOT be GC'd because there is a strong ref
            // await gcUntil('Strong reference',
            //     () => (test_reference.finalizeCount === 0));
            test_reference.deleteReference();
            // await gcUntil('Strong reference (cont.d)',
            //     () => (test_reference.finalizeCount === 1));

            (() => {
                const value = test_reference.createExternalWithFinalize();
                assert.strictEqual(test_reference.finalizeCount, 0);
                test_reference.createReference(value, 1);
            })();
            // Value should NOT be GC'd because there is a strong ref
            // await gcUntil('Strong reference, increment then decrement to weak reference',
            //     () => (test_reference.finalizeCount === 0));
            assert.strictEqual(test_reference.incrementRefcount(), 2);
            // Value should NOT be GC'd because there is a strong ref
            // await gcUntil(
            //     'Strong reference, increment then decrement to weak reference (cont.d-1)',
            //     () => (test_reference.finalizeCount === 0));
            assert.strictEqual(test_reference.decrementRefcount(), 1);
            // Value should NOT be GC'd because there is a strong ref
            // await gcUntil(
            //     'Strong reference, increment then decrement to weak reference (cont.d-2)',
            //     () => (test_reference.finalizeCount === 0));
            assert.strictEqual(test_reference.decrementRefcount(), 0);
            // Value should be GC'd because the ref is now weak!
            // await gcUntil(
            //     'Strong reference, increment then decrement to weak reference (cont.d-3)',
            //     () => (test_reference.finalizeCount === 1));
            test_reference.deleteReference();
            // Value was already GC'd
            // await gcUntil(
            //     'Strong reference, increment then decrement to weak reference (cont.d-4)',
            //     () => (test_reference.finalizeCount === 1));
        }
        runTests();

        // This test creates a napi_ref on an object that has
        // been wrapped by napi_wrap and for which the finalizer
        // for the wrap calls napi_delete_ref on that napi_ref.
        //
        // Since both the wrap and the reference use the same
        // object the finalizer for the wrap and reference
        // may run in the same gc and in any order.
        //
        // It does that to validate that napi_delete_ref can be
        // called before the finalizer has been run for the
        // reference (there is a finalizer behind the scenes even
        // though it cannot be passed to napi_create_reference).
        //
        // Since the order is not guarranteed, run the
        // test a number of times maximize the chance that we
        // get a run with the desired order for the test.
        //
        // 1000 reliably recreated the problem without the fix
        // required to ensure delete could be called before
        // the finalizer in manual testing.
        for (let i = 0; i < 1000; i++) {
            const wrapObject = new Object();
            test_reference.validateDeleteBeforeFinalize(wrapObject);
            gc();
        }
    });

    it('test_string', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_string.node'));
        const test_string = module.exports;

        const empty = '';
        assert.strictEqual(test_string.TestLatin1(empty), empty);
        assert.strictEqual(test_string.TestUtf8(empty), empty);
        assert.strictEqual(test_string.TestUtf16(empty), empty);
        assert.strictEqual(test_string.TestLatin1AutoLength(empty), empty);
        assert.strictEqual(test_string.TestUtf8AutoLength(empty), empty);
        assert.strictEqual(test_string.TestUtf16AutoLength(empty), empty);
        assert.strictEqual(test_string.TestLatin1External(empty), empty);
        assert.strictEqual(test_string.TestUtf16External(empty), empty);
        assert.strictEqual(test_string.TestLatin1ExternalAutoLength(empty), empty);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(empty), empty);
        assert.strictEqual(test_string.Utf16Length(empty), 0);
        assert.strictEqual(test_string.Utf8Length(empty), 0);

        const str1 = 'hello world';
        assert.strictEqual(test_string.TestLatin1(str1), str1);
        assert.strictEqual(test_string.TestUtf8(str1), str1);
        assert.strictEqual(test_string.TestUtf16(str1), str1);
        assert.strictEqual(test_string.TestLatin1AutoLength(str1), str1);
        assert.strictEqual(test_string.TestUtf8AutoLength(str1), str1);
        assert.strictEqual(test_string.TestUtf16AutoLength(str1), str1);
        assert.strictEqual(test_string.TestLatin1External(str1), str1);
        assert.strictEqual(test_string.TestUtf16External(str1), str1);
        assert.strictEqual(test_string.TestLatin1ExternalAutoLength(str1), str1);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(str1), str1);
        assert.strictEqual(test_string.TestLatin1Insufficient(str1), str1.slice(0, 3));
        assert.strictEqual(test_string.TestUtf8Insufficient(str1), str1.slice(0, 3));
        assert.strictEqual(test_string.TestUtf16Insufficient(str1), str1.slice(0, 3));
        assert.strictEqual(test_string.Utf16Length(str1), 11);
        assert.strictEqual(test_string.Utf8Length(str1), 11);

        const str2 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        assert.strictEqual(test_string.TestLatin1(str2), str2);
        assert.strictEqual(test_string.TestUtf8(str2), str2);
        assert.strictEqual(test_string.TestUtf16(str2), str2);
        assert.strictEqual(test_string.TestLatin1AutoLength(str2), str2);
        assert.strictEqual(test_string.TestUtf8AutoLength(str2), str2);
        assert.strictEqual(test_string.TestUtf16AutoLength(str2), str2);
        assert.strictEqual(test_string.TestLatin1External(str2), str2);
        assert.strictEqual(test_string.TestUtf16External(str2), str2);
        assert.strictEqual(test_string.TestLatin1ExternalAutoLength(str2), str2);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(str2), str2);
        assert.strictEqual(test_string.TestLatin1Insufficient(str2), str2.slice(0, 3));
        assert.strictEqual(test_string.TestUtf8Insufficient(str2), str2.slice(0, 3));
        assert.strictEqual(test_string.TestUtf16Insufficient(str2), str2.slice(0, 3));
        assert.strictEqual(test_string.Utf16Length(str2), 62);
        assert.strictEqual(test_string.Utf8Length(str2), 62);

        const str3 = '?!@#$%^&*()_+-=[]{}/.,<>\'"\\';
        assert.strictEqual(test_string.TestLatin1(str3), str3);
        assert.strictEqual(test_string.TestUtf8(str3), str3);
        assert.strictEqual(test_string.TestUtf16(str3), str3);
        assert.strictEqual(test_string.TestLatin1AutoLength(str3), str3);
        assert.strictEqual(test_string.TestUtf8AutoLength(str3), str3);
        assert.strictEqual(test_string.TestUtf16AutoLength(str3), str3);
        assert.strictEqual(test_string.TestLatin1External(str3), str3);
        assert.strictEqual(test_string.TestUtf16External(str3), str3);
        assert.strictEqual(test_string.TestLatin1ExternalAutoLength(str3), str3);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(str3), str3);
        assert.strictEqual(test_string.TestLatin1Insufficient(str3), str3.slice(0, 3));
        assert.strictEqual(test_string.TestUtf8Insufficient(str3), str3.slice(0, 3));
        assert.strictEqual(test_string.TestUtf16Insufficient(str3), str3.slice(0, 3));
        assert.strictEqual(test_string.Utf16Length(str3), 27);
        assert.strictEqual(test_string.Utf8Length(str3), 27);

        const str4 = '¡¢£¤¥¦§¨©ª«¬­®¯°±²³´µ¶·¸¹º»¼½¾¿';
        assert.strictEqual(test_string.TestLatin1(str4), str4);
        assert.strictEqual(test_string.TestUtf8(str4), str4);
        assert.strictEqual(test_string.TestUtf16(str4), str4);
        assert.strictEqual(test_string.TestLatin1AutoLength(str4), str4);
        assert.strictEqual(test_string.TestUtf8AutoLength(str4), str4);
        assert.strictEqual(test_string.TestUtf16AutoLength(str4), str4);
        assert.strictEqual(test_string.TestLatin1External(str4), str4);
        assert.strictEqual(test_string.TestUtf16External(str4), str4);
        assert.strictEqual(test_string.TestLatin1ExternalAutoLength(str4), str4);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(str4), str4);
        assert.strictEqual(test_string.TestLatin1Insufficient(str4), str4.slice(0, 3));
        assert.strictEqual(test_string.TestUtf8Insufficient(str4), str4.slice(0, 1));
        assert.strictEqual(test_string.TestUtf16Insufficient(str4), str4.slice(0, 3));
        assert.strictEqual(test_string.Utf16Length(str4), 31);
        assert.strictEqual(test_string.Utf8Length(str4), 62);

        const str5 = 'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþ';
        assert.strictEqual(test_string.TestLatin1(str5), str5);
        assert.strictEqual(test_string.TestUtf8(str5), str5);
        assert.strictEqual(test_string.TestUtf16(str5), str5);
        assert.strictEqual(test_string.TestLatin1AutoLength(str5), str5);
        assert.strictEqual(test_string.TestUtf8AutoLength(str5), str5);
        assert.strictEqual(test_string.TestUtf16AutoLength(str5), str5);
        assert.strictEqual(test_string.TestLatin1External(str5), str5);
        assert.strictEqual(test_string.TestUtf16External(str5), str5);
        assert.strictEqual(test_string.TestLatin1ExternalAutoLength(str5), str5);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(str5), str5);
        assert.strictEqual(test_string.TestLatin1Insufficient(str5), str5.slice(0, 3));
        assert.strictEqual(test_string.TestUtf8Insufficient(str5), str5.slice(0, 1));
        assert.strictEqual(test_string.TestUtf16Insufficient(str5), str5.slice(0, 3));
        assert.strictEqual(test_string.Utf16Length(str5), 63);
        assert.strictEqual(test_string.Utf8Length(str5), 126);

        const str6 = '\u{2003}\u{2101}\u{2001}\u{202}\u{2011}';
        assert.strictEqual(test_string.TestUtf8(str6), str6);
        assert.strictEqual(test_string.TestUtf16(str6), str6);
        assert.strictEqual(test_string.TestUtf8AutoLength(str6), str6);
        assert.strictEqual(test_string.TestUtf16AutoLength(str6), str6);
        assert.strictEqual(test_string.TestUtf16External(str6), str6);
        assert.strictEqual(test_string.TestUtf16ExternalAutoLength(str6), str6);
        assert.strictEqual(test_string.TestUtf8Insufficient(str6), str6.slice(0, 1));
        assert.strictEqual(test_string.TestUtf16Insufficient(str6), str6.slice(0, 3));
        assert.strictEqual(test_string.Utf16Length(str6), 5);
        assert.strictEqual(test_string.Utf8Length(str6), 14);

        assert.throws(() => {
            test_string.TestLargeUtf8();
        }, { name: 'Error' });

        assert.throws(() => {
            test_string.TestLargeLatin1();
        }, { name: 'Error' });

        assert.throws(() => {
            test_string.TestLargeUtf16();
        }, { name: 'Error' });

        test_string.TestMemoryCorruption(' '.repeat(64 * 1024));
    });

    it('test_symbol', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_symbol.node'));
        const test_symbol = module.exports;

        const sym = test_symbol.New('test');
        assert.strictEqual(sym.toString(), 'Symbol(test)');

        {
            const myObj = {};
            const fooSym = test_symbol.New('foo');
            const otherSym = test_symbol.New('bar');
            myObj.foo = 'bar';
            myObj[fooSym] = 'baz';
            myObj[otherSym] = 'bing';
            assert.strictEqual(myObj.foo, 'bar');
            assert.strictEqual(myObj[fooSym], 'baz');
            assert.strictEqual(myObj[otherSym], 'bing');
        }

        {
            const fooSym = test_symbol.New('foo');
            assert.strictEqual(fooSym.toString(), 'Symbol(foo)');

            const myObj = {};
            myObj.foo = 'bar';
            myObj[fooSym] = 'baz';

            assert.deepEqual(Object.keys(myObj), ['foo']);
            assert.deepEqual(Object.getOwnPropertyNames(myObj), ['foo']);
            assert.deepEqual(Object.getOwnPropertySymbols(myObj), [fooSym]);
        }

        {
            assert.notStrictEqual(test_symbol.New(), test_symbol.New());
            assert.notStrictEqual(test_symbol.New('foo'), test_symbol.New('foo'));
            assert.notStrictEqual(test_symbol.New('foo'), test_symbol.New('bar'));

            const foo1 = test_symbol.New('foo');
            const foo2 = test_symbol.New('foo');
            const object = {
                [foo1]: 1,
                [foo2]: 2,
            };
            assert.strictEqual(object[foo1], 1);
            assert.strictEqual(object[foo2], 2);
        }
    });

    it('test_typedarray', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_typedarray.node'));
        const test_typedarray = module.exports;

        const byteArray = new Uint8Array(3);
        byteArray[0] = 0;
        byteArray[1] = 1;
        byteArray[2] = 2;
        assert.strictEqual(byteArray.length, 3);

        const doubleArray = new Float64Array(3);
        doubleArray[0] = 0.0;
        doubleArray[1] = 1.1;
        doubleArray[2] = 2.2;
        assert.strictEqual(doubleArray.length, 3);

        const byteResult = test_typedarray.Multiply(byteArray, 3);
        assert.ok(byteResult instanceof Uint8Array);
        assert.strictEqual(byteResult.length, 3);
        assert.strictEqual(byteResult[0], 0);
        assert.strictEqual(byteResult[1], 3);
        assert.strictEqual(byteResult[2], 6);

        const doubleResult = test_typedarray.Multiply(doubleArray, -3);
        assert.ok(doubleResult instanceof Float64Array);
        assert.strictEqual(doubleResult.length, 3);
        assert.strictEqual(doubleResult[0], -0);
        assert.strictEqual(Math.round(10 * doubleResult[1]) / 10, -3.3);
        assert.strictEqual(Math.round(10 * doubleResult[2]) / 10, -6.6);

        const externalResult = test_typedarray.External();
        assert.ok(externalResult instanceof Int8Array);
        assert.strictEqual(externalResult.length, 3);
        assert.strictEqual(externalResult[0], 0);
        assert.strictEqual(externalResult[1], 1);
        assert.strictEqual(externalResult[2], 2);

        // Validate creation of all kinds of TypedArrays
        const buffer = new ArrayBuffer(128);
        const arrayTypes = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array,
            Uint16Array, Int32Array, Uint32Array, Float32Array,
            Float64Array, BigInt64Array, BigUint64Array];

        arrayTypes.forEach((currentType) => {
            const template = Reflect.construct(currentType, buffer);
            const theArray = test_typedarray.CreateTypedArray(template, buffer);

            assert.ok(theArray instanceof currentType,
                'Type of new array should match that of the template. ' +
                `Expected type: ${currentType.name}, ` +
                `actual type: ${template.constructor.name}`);
            assert.notStrictEqual(theArray, template);
            assert.strictEqual(theArray.buffer, buffer);
        });

        arrayTypes.forEach((currentType) => {
            const template = Reflect.construct(currentType, buffer);
            assert.throws(() => {
                test_typedarray.CreateTypedArray(template, buffer, 0, 136);
            }, { name: 'RangeError', code: 'ERR_NAPI_INVALID_TYPEDARRAY_LENGTH' });
        });

        const nonByteArrayTypes = [Int16Array, Uint16Array, Int32Array, Uint32Array,
            Float32Array, Float64Array,
            BigInt64Array, BigUint64Array];
        nonByteArrayTypes.forEach((currentType) => {
            const template = Reflect.construct(currentType, buffer);
            assert.throws(() => {
                test_typedarray.CreateTypedArray(template, buffer,
                    currentType.BYTES_PER_ELEMENT + 1, 1);
                console.log(`start of offset ${currentType}`);
            }, { name: 'RangeError', code: 'ERR_NAPI_INVALID_TYPEDARRAY_ALIGNMENT' });
        });

        // Test detaching
        arrayTypes.forEach((currentType) => {
            const buffer = Reflect.construct(currentType, [8]);
            assert.strictEqual(buffer.length, 8);
            assert.ok(!test_typedarray.IsDetached(buffer.buffer));
            test_typedarray.Detach(buffer);
            assert.ok(test_typedarray.IsDetached(buffer.buffer));
            assert.strictEqual(buffer.length, 0);
        });
        {
            const buffer = test_typedarray.External();
            assert.ok(externalResult instanceof Int8Array);
            assert.strictEqual(externalResult.length, 3);
            assert.strictEqual(externalResult.byteLength, 3);
            assert.ok(!test_typedarray.IsDetached(buffer.buffer));
            test_typedarray.Detach(buffer);
            assert.ok(test_typedarray.IsDetached(buffer.buffer));
            assert.ok(externalResult instanceof Int8Array);
            assert.strictEqual(buffer.length, 0);
            assert.strictEqual(buffer.byteLength, 0);
        }

        {
            const buffer = new ArrayBuffer(128);
            assert.ok(!test_typedarray.IsDetached(buffer));
        }

        {
            const buffer = test_typedarray.NullArrayBuffer();
            assert.ok(buffer instanceof ArrayBuffer);
            // assert.ok(test_typedarray.IsDetached(buffer));
        }
    });

    it('test_threadsafe_function', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_threadsafe_function.node'));
        const binding = module.exports;

        // Test 1: blocking mode with JS marshaller - all values received in order
        {
            const ev = new coroutine.Event();
            const array = [];
            binding.StartThread(
                function (value) { array.push(value); },
                function () {
                    assert.deepStrictEqual(array, [
                        9, 8, 7, 6, 5, 4, 3, 2, 1, 0
                    ]);
                    ev.set();
                },
                binding.MAX_QUEUE_SIZE
            );
            ev.wait();
        }

        // Test 2: without native JS marshaller (default call_js)
        {
            const ev = new coroutine.Event();
            let callCount = 0;
            binding.StartThreadNoNative(
                function () { callCount++; },
                function () {
                    assert.strictEqual(callCount, binding.ARRAY_LENGTH);
                    ev.set();
                },
                binding.MAX_QUEUE_SIZE
            );
            ev.wait();
        }

        // Test 3: get context
        {
            const result = binding.TestGetContext(function () {});
            assert.strictEqual(result, true);
        }

        // Test 4: abort by releasing with napi_tsfn_abort
        {
            const ev = new coroutine.Event();
            const array = [];
            binding.StartThread(
                function (value) { array.push(value); },
                function () {
                    assert.ok(array.length <= binding.ARRAY_LENGTH);
                    ev.set();
                },
                binding.MAX_QUEUE_SIZE,
                2  // initial_thread_count=2: one for StopThread, one for worker
            );
            binding.StopThread(true);
            ev.wait();
        }
    });

    it('test_threadsafe_function_abort_queued', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_threadsafe_function.node'));
        const binding = module.exports;

        // Fill a bounded queue from the JS thread and abort before dispatch
        // runs, so the queued items are drained by the finalizer. The drain
        // path has to return the queue slots each item took, otherwise the
        // slots semaphore is released below its initial value and macOS
        // libdispatch aborts the process on dispose (SIGTRAP).
        const ev = new coroutine.Event();
        let calls = 0;
        let finalized = 0;

        binding.StartThreadQueued(
            function (value) { calls += value; },
            function () {
                finalized++;
                ev.set();
            },
            binding.MAX_QUEUE_SIZE
        );
        assert.strictEqual(binding.PushSync(1), binding.NAPI_OK);
        assert.strictEqual(binding.PushSync(2), binding.NAPI_OK);

        // The queue is full now: a non-blocking push is rejected.
        assert.strictEqual(binding.PushSync(3), binding.NAPI_QUEUE_FULL);

        binding.StopThread(true);
        ev.wait();

        assert.strictEqual(finalized, 1);
        // Drained items reach the C marshaller with a NULL env, so the JS
        // callback must never have been invoked.
        assert.strictEqual(calls, 0);
    });

    // fibjs runs the JS fibers of one isolate on a pool of worker threads, so an
    // addon that keeps state in OS thread-local storage sees that state only on
    // the thread that wrote it. This addon models the napi-rs pattern of caching
    // every class constructor in a `thread_local` map at module registration.
    it('test_thread_local', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_thread_local.node'));
        const binding = module.exports;

        // Module registration ran exactly once, on the require() thread.
        assert.strictEqual(binding.registrationCount(), 1);
        const registrationThread = binding.registrationThreadId();
        assert.strictEqual(typeof registrationThread, 'number');

        // Process-global state is visible from every thread.
        assert.strictEqual(binding.setGlobal(0x1234), 0);
        assert.strictEqual(binding.getGlobal(), 0x1234);

        // Invariant: the constructor lookup only succeeds on the thread that ran
        // module registration, because the registry lives in thread-local storage.
        function checkLookupOnCurrentThread(tid) {
            let lookupOk = true;

            try {
                binding.lookupClass('CanvasRenderingContext2D');
            } catch (e) {
                lookupOk = false;
                assert.strictEqual(e.code, 'InvalidArg');
                assert.ok(/Failed to get constructor of class/.test(e.message));
            }

            assert.strictEqual(lookupOk, tid === registrationThread);
        }

        const firstThread = binding.threadId();
        checkLookupOnCurrentThread(firstThread);
        binding.resetTls(0x5A5A);
        assert.strictEqual(binding.getTls(), 0x5A5A);

        // Suspend the fiber. fibjs resumes it on whichever worker thread of the
        // isolate becomes free first, so it may come back on another thread.
        coroutine.sleep(1);

        const secondThread = binding.threadId();
        checkLookupOnCurrentThread(secondThread);

        if (secondThread === firstThread) {
            // Same thread: the thread-local value written before the suspension
            // is still there.
            assert.strictEqual(binding.getTls(), 0x5A5A);
        }

        // Same invariant for freshly started fibers. Whether the scheduler keeps
        // them on the registration thread or not, the lookup result must always
        // agree with the thread the fiber is running on.
        const fibers = [];
        const observations = [];
        for (let i = 0; i < 16; i++) {
            fibers.push(coroutine.start(function () {
                coroutine.sleep(1);

                const tid = binding.threadId();
                let lookupOk = true;
                try {
                    binding.lookupClass('CanvasRenderingContext2D');
                } catch (e) {
                    lookupOk = false;
                    assert.strictEqual(e.code, 'InvalidArg');
                }

                observations.push({
                    tid: tid,
                    lookupOk: lookupOk
                });
            }));
        }
        fibers.forEach(f => f.join());

        assert.strictEqual(observations.length, 16);
        for (const observation of observations)
            assert.strictEqual(observation.lookupOk,
                observation.tid === registrationThread);

        // Async work completion must also run on the registration thread, or a
        // napi-rs style thread-local registry would be invisible there too.
        {
            const ev = new coroutine.Event();
            let observation = null;

            binding.runAsync(function (tid, registry, registryThread) {
                observation = {
                    tid: tid,
                    registry: registry,
                    registryThread: registryThread
                };
                ev.set();
            });

            ev.wait();
            assert.strictEqual(observation.tid, registrationThread);
            assert.strictEqual(observation.registry, 0x52454743);
            assert.strictEqual(observation.registryThread, registrationThread);
        }

        // The same invariant for threadsafe-function dispatch: the JS marshaller
        // callback must see the same TLS-backed class registry.
        {
            const ev = new coroutine.Event();
            let observation = null;

            binding.runThreadsafe(function (tid, registry, registryThread) {
                observation = {
                    tid: tid,
                    registry: registry,
                    registryThread: registryThread
                };
                ev.set();
            });

            ev.wait();
            assert.strictEqual(observation.tid, registrationThread);
            assert.strictEqual(observation.registry, 0x52454743);
            assert.strictEqual(observation.registryThread, registrationThread);
        }
    });
});


