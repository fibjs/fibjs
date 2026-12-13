// Constructor/conversion/error/function addon cases moved out of
// addons_test.js to keep the files under the line budget.
var { describe, it, xit } = require('node:test');
var test = require('node:test');
var assert = require('assert');
var fs = require("fs");

const path = require('path');
const coroutine = require('coroutine');

const bin_path = path.dirname(process.execPath);


describe('constructors and conversions', () => {
    it('test_constructor', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_constructor.node'));

        const TestConstructor = module.exports;
        assert.strictEqual(TestConstructor.constructorName.name, 'MyObject');

        const test_object = new TestConstructor();

        assert.strictEqual(test_object.echo('hello'), 'hello');

        test_object.readwriteValue = 1;
        assert.strictEqual(test_object.readwriteValue, 1);
        test_object.readwriteValue = 2;
        assert.strictEqual(test_object.readwriteValue, 2);

        // assert.throws(() => { test_object.readonlyValue = 3; },
        //     /^TypeError: Cannot assign to read only property 'readonlyValue' of object '#<MyObject>'$/);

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
        assert.ok(!propertyNames.includes('readwriteAccessor1'));
        assert.ok(!propertyNames.includes('readwriteAccessor2'));
        assert.ok(!propertyNames.includes('readonlyAccessor1'));
        assert.ok(!propertyNames.includes('readonlyAccessor2'));

        // The napi_writable attribute should be ignored for accessors.
        test_object.readwriteAccessor1 = 1;
        assert.strictEqual(test_object.readwriteAccessor1, 1);
        assert.strictEqual(test_object.readonlyAccessor1, 1);
        // assert.throws(() => { test_object.readonlyAccessor1 = 3; });
        test_object.readwriteAccessor2 = 2;
        assert.strictEqual(test_object.readwriteAccessor2, 2);
        assert.strictEqual(test_object.readonlyAccessor2, 2);
        // assert.throws(() => { test_object.readonlyAccessor2 = 3; });

        // Validate that static properties are on the class as opposed
        // to the instance
        assert.strictEqual(TestConstructor.staticReadonlyAccessor1, 10);
        assert.strictEqual(test_object.staticReadonlyAccessor1, undefined);

        // Verify that passing NULL to napi_define_class() results in the correct
        // error.
        assert.deepEqual(TestConstructor.TestDefineClass(), {
            envIsNull: 'Invalid argument',
            nameIsNull: 'Invalid argument',
            cbIsNull: 'Invalid argument',
            cbDataIsNull: 'napi_ok',
            propertiesIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
        });
    });

    it('test_conversions', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_conversions.node'));

        const boolExpected = /boolean was expected/;
        const numberExpected = /number was expected/;
        const stringExpected = /string was expected/;

        const testSym = Symbol('test');

        assert.strictEqual(module.exports.asBool(false), false);
        assert.strictEqual(module.exports.asBool(true), true);
        assert.throws(() => module.exports.asBool(undefined), boolExpected);
        assert.throws(() => module.exports.asBool(null), boolExpected);
        assert.throws(() => module.exports.asBool(Number.NaN), boolExpected);
        assert.throws(() => module.exports.asBool(0), boolExpected);
        assert.throws(() => module.exports.asBool(''), boolExpected);
        assert.throws(() => module.exports.asBool('0'), boolExpected);
        assert.throws(() => module.exports.asBool(1), boolExpected);
        assert.throws(() => module.exports.asBool('1'), boolExpected);
        assert.throws(() => module.exports.asBool('true'), boolExpected);
        assert.throws(() => module.exports.asBool({}), boolExpected);
        assert.throws(() => module.exports.asBool([]), boolExpected);
        assert.throws(() => module.exports.asBool(testSym), boolExpected);

        [module.exports.asInt32, module.exports.asUInt32, module.exports.asInt64].forEach((asInt) => {
            assert.strictEqual(asInt(0), 0);
            assert.strictEqual(asInt(1), 1);
            assert.strictEqual(asInt(1.0), 1);
            assert.strictEqual(asInt(1.1), 1);
            assert.strictEqual(asInt(1.9), 1);
            assert.strictEqual(asInt(0.9), 0);
            assert.strictEqual(asInt(999.9), 999);
            assert.strictEqual(asInt(Number.NaN), 0);
            assert.throws(() => asInt(undefined), numberExpected);
            assert.throws(() => asInt(null), numberExpected);
            assert.throws(() => asInt(false), numberExpected);
            assert.throws(() => asInt(''), numberExpected);
            assert.throws(() => asInt('1'), numberExpected);
            assert.throws(() => asInt({}), numberExpected);
            assert.throws(() => asInt([]), numberExpected);
            assert.throws(() => asInt(testSym), numberExpected);
        });

        assert.strictEqual(module.exports.asInt32(-1), -1);
        assert.strictEqual(module.exports.asInt64(-1), -1);
        assert.strictEqual(module.exports.asUInt32(-1), Math.pow(2, 32) - 1);

        assert.strictEqual(module.exports.asDouble(0), 0);
        assert.strictEqual(module.exports.asDouble(1), 1);
        assert.strictEqual(module.exports.asDouble(1.0), 1.0);
        assert.strictEqual(module.exports.asDouble(1.1), 1.1);
        assert.strictEqual(module.exports.asDouble(1.9), 1.9);
        assert.strictEqual(module.exports.asDouble(0.9), 0.9);
        assert.strictEqual(module.exports.asDouble(999.9), 999.9);
        assert.strictEqual(module.exports.asDouble(-1), -1);
        assert.ok(Number.isNaN(module.exports.asDouble(Number.NaN)));
        assert.throws(() => module.exports.asDouble(undefined), numberExpected);
        assert.throws(() => module.exports.asDouble(null), numberExpected);
        assert.throws(() => module.exports.asDouble(false), numberExpected);
        assert.throws(() => module.exports.asDouble(''), numberExpected);
        assert.throws(() => module.exports.asDouble('1'), numberExpected);
        assert.throws(() => module.exports.asDouble({}), numberExpected);
        assert.throws(() => module.exports.asDouble([]), numberExpected);
        assert.throws(() => module.exports.asDouble(testSym), numberExpected);

        assert.strictEqual(module.exports.asString(''), '');
        assert.strictEqual(module.exports.asString('test'), 'test');
        assert.throws(() => module.exports.asString(undefined), stringExpected);
        assert.throws(() => module.exports.asString(null), stringExpected);
        assert.throws(() => module.exports.asString(false), stringExpected);
        assert.throws(() => module.exports.asString(1), stringExpected);
        assert.throws(() => module.exports.asString(1.1), stringExpected);
        assert.throws(() => module.exports.asString(Number.NaN), stringExpected);
        assert.throws(() => module.exports.asString({}), stringExpected);
        assert.throws(() => module.exports.asString([]), stringExpected);
        assert.throws(() => module.exports.asString(testSym), stringExpected);

        assert.strictEqual(module.exports.toBool(true), true);
        assert.strictEqual(module.exports.toBool(1), true);
        assert.strictEqual(module.exports.toBool(-1), true);
        assert.strictEqual(module.exports.toBool('true'), true);
        assert.strictEqual(module.exports.toBool('false'), true);
        assert.strictEqual(module.exports.toBool({}), true);
        assert.strictEqual(module.exports.toBool([]), true);
        assert.strictEqual(module.exports.toBool(testSym), true);
        assert.strictEqual(module.exports.toBool(false), false);
        assert.strictEqual(module.exports.toBool(undefined), false);
        assert.strictEqual(module.exports.toBool(null), false);
        assert.strictEqual(module.exports.toBool(0), false);
        assert.strictEqual(module.exports.toBool(Number.NaN), false);
        assert.strictEqual(module.exports.toBool(''), false);

        assert.strictEqual(module.exports.toNumber(0), 0);
        assert.strictEqual(module.exports.toNumber(1), 1);
        assert.strictEqual(module.exports.toNumber(1.1), 1.1);
        assert.strictEqual(module.exports.toNumber(-1), -1);
        assert.strictEqual(module.exports.toNumber('0'), 0);
        assert.strictEqual(module.exports.toNumber('1'), 1);
        assert.strictEqual(module.exports.toNumber('1.1'), 1.1);
        assert.strictEqual(module.exports.toNumber([]), 0);
        assert.strictEqual(module.exports.toNumber(false), 0);
        assert.strictEqual(module.exports.toNumber(null), 0);
        assert.strictEqual(module.exports.toNumber(''), 0);
        assert.ok(Number.isNaN(module.exports.toNumber(Number.NaN)));
        assert.ok(Number.isNaN(module.exports.toNumber({})));
        assert.ok(Number.isNaN(module.exports.toNumber(undefined)));
        assert.throws(() => module.exports.toNumber(testSym), { name: 'TypeError' });

        assert.deepEqual({}, module.exports.toObject({}));
        assert.deepEqual({ 'test': 1 }, module.exports.toObject({ 'test': 1 }));
        assert.deepEqual([], module.exports.toObject([]));
        assert.deepEqual([1, 2, 3], module.exports.toObject([1, 2, 3]));
        assert.deepEqual(new Boolean(false), module.exports.toObject(false));
        assert.deepEqual(new Boolean(true), module.exports.toObject(true));
        assert.deepEqual(new String(''), module.exports.toObject(''));
        assert.deepEqual(new Number(0), module.exports.toObject(0));
        assert.deepEqual(new Number(Number.NaN), module.exports.toObject(Number.NaN));
        assert.deepEqual(new Object(testSym), module.exports.toObject(testSym));
        assert.notStrictEqual(module.exports.toObject(false), false);
        assert.notStrictEqual(module.exports.toObject(true), true);
        assert.notStrictEqual(module.exports.toObject(''), '');
        assert.notStrictEqual(module.exports.toObject(0), 0);
        assert.ok(!Number.isNaN(module.exports.toObject(Number.NaN)));

        assert.strictEqual(module.exports.toString(''), '');
        assert.strictEqual(module.exports.toString('test'), 'test');
        assert.strictEqual(module.exports.toString(undefined), 'undefined');
        assert.strictEqual(module.exports.toString(null), 'null');
        assert.strictEqual(module.exports.toString(false), 'false');
        assert.strictEqual(module.exports.toString(true), 'true');
        assert.strictEqual(module.exports.toString(0), '0');
        assert.strictEqual(module.exports.toString(1.1), '1.1');
        assert.strictEqual(module.exports.toString(Number.NaN), 'NaN');
        assert.strictEqual(module.exports.toString({}), '[object Object]');
        assert.strictEqual(module.exports.toString({ toString: () => 'test' }), 'test');
        assert.strictEqual(module.exports.toString([]), '');
        assert.strictEqual(module.exports.toString([1, 2, 3]), '1,2,3');
        assert.throws(() => module.exports.toString(testSym), { name: 'TypeError' });

        assert.deepEqual(module.exports.testNull.getValueBool(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'A boolean was expected',
        });

        assert.deepEqual(module.exports.testNull.getValueInt32(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'A number was expected',
        });

        assert.deepEqual(module.exports.testNull.getValueUint32(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'A number was expected',
        });

        assert.deepEqual(module.exports.testNull.getValueInt64(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'A number was expected',
        });


        assert.deepEqual(module.exports.testNull.getValueDouble(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'A number was expected',
        });

        assert.deepEqual(module.exports.testNull.coerceToBool(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'napi_ok',
        });

        assert.deepEqual(module.exports.testNull.coerceToObject(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'napi_ok',
        });

        assert.deepEqual(module.exports.testNull.coerceToString(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
            inputTypeCheck: 'napi_ok',
        });

        assert.deepEqual(module.exports.testNull.getValueStringUtf8(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            wrongTypeIn: 'A string was expected',
            bufAndOutLengthIsNull: 'Invalid argument',
        });

        assert.deepEqual(module.exports.testNull.getValueStringLatin1(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            wrongTypeIn: 'A string was expected',
            bufAndOutLengthIsNull: 'Invalid argument',
        });

        assert.deepEqual(module.exports.testNull.getValueStringUtf16(), {
            envIsNull: 'Invalid argument',
            valueIsNull: 'Invalid argument',
            wrongTypeIn: 'A string was expected',
            bufAndOutLengthIsNull: 'Invalid argument',
        });
    });

    it('test_dataview', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_dataview.node'));

        const test_dataview = module.exports;

        // Test for creating dataview
        {
            const buffer = new ArrayBuffer(128);
            const template = Reflect.construct(DataView, [buffer]);

            const theDataview = test_dataview.CreateDataViewFromJSDataView(template);
            assert.ok(theDataview instanceof DataView,
                `Expect ${theDataview} to be a DataView`);
        }

        // Test for creating dataview with invalid range
        {
            const buffer = new ArrayBuffer(128);
            assert.throws(() => {
                test_dataview.CreateDataView(buffer, 10, 200);
            }, { name: 'RangeError', code: 'ERR_NAPI_INVALID_DATAVIEW_ARGS' });
        }
    });

    it('test_date', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_date.node'));
        const test_date = module.exports;

        const dateTypeTestDate = test_date.createDate(1549183351);
        assert.strictEqual(test_date.isDate(dateTypeTestDate), true);

        assert.strictEqual(test_date.isDate(new Date(1549183351)), true);

        assert.strictEqual(test_date.isDate(2.4), false);
        assert.strictEqual(test_date.isDate('not a date'), false);
        assert.strictEqual(test_date.isDate(undefined), false);
        assert.strictEqual(test_date.isDate(null), false);
        assert.strictEqual(test_date.isDate({}), false);

        assert.strictEqual(test_date.getDateValue(new Date(1549183351)), 1549183351);
    });

    it('test_error', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_error.node'));
        const test_error = module.exports;

        const theError = new Error('Some error');
        const theTypeError = new TypeError('Some type error');
        const theSyntaxError = new SyntaxError('Some syntax error');
        const theRangeError = new RangeError('Some type error');
        const theReferenceError = new ReferenceError('Some reference error');
        const theURIError = new URIError('Some URI error');
        const theEvalError = new EvalError('Some eval error');

        class MyError extends Error { }
        const myError = new MyError('Some MyError');

        // Test that native error object is correctly classed
        assert.strictEqual(test_error.checkError(theError), true);

        // Test that native type error object is correctly classed
        assert.strictEqual(test_error.checkError(theTypeError), true);

        // Test that native syntax error object is correctly classed
        assert.strictEqual(test_error.checkError(theSyntaxError), true);

        // Test that native range error object is correctly classed
        assert.strictEqual(test_error.checkError(theRangeError), true);

        // Test that native reference error object is correctly classed
        assert.strictEqual(test_error.checkError(theReferenceError), true);

        // Test that native URI error object is correctly classed
        assert.strictEqual(test_error.checkError(theURIError), true);

        // Test that native eval error object is correctly classed
        assert.strictEqual(test_error.checkError(theEvalError), true);

        // Test that class derived from native error is correctly classed
        assert.strictEqual(test_error.checkError(myError), true);

        // Test that non-error object is correctly classed
        assert.strictEqual(test_error.checkError({}), false);

        // Test that non-error primitive is correctly classed
        assert.strictEqual(test_error.checkError('non-object'), false);

        assert.throws(() => {
            test_error.throwExistingError();
        }, { name: 'Error' });

        assert.throws(() => {
            test_error.throwError();
        }, { name: 'Error' });

        assert.throws(() => {
            test_error.throwRangeError();
        }, { name: 'RangeError' });

        assert.throws(() => {
            test_error.throwTypeError();
        }, { name: 'TypeError' });

        assert.throws(() => {
            test_error.throwSyntaxError();
        }, { name: 'SyntaxError' });

        [42, {}, [], Symbol('xyzzy'), true, 'ball', undefined, null, NaN]
            .forEach((value) => assert.throws(
                () => test_error.throwArbitrary(value)));

        assert.throws(
            () => test_error.throwErrorCode(),
            {
                code: 'ERR_TEST_CODE',
                message: 'Error [error]',
            });

        assert.throws(
            () => test_error.throwRangeErrorCode(),
            {
                code: 'ERR_TEST_CODE',
                message: 'RangeError [range error]',
            });

        assert.throws(
            () => test_error.throwTypeErrorCode(),
            {
                code: 'ERR_TEST_CODE',
                message: 'TypeError [type error]',
            });

        assert.throws(
            () => test_error.throwSyntaxErrorCode(),
            {
                code: 'ERR_TEST_CODE',
                message: 'SyntaxError [syntax error]',
            });

        let error = test_error.createError();
        assert.ok(error instanceof Error, 'expected error to be an instance of Error');
        assert.strictEqual(error.message, 'error');

        error = test_error.createRangeError();
        assert.ok(error instanceof RangeError,
            'expected error to be an instance of RangeError');
        assert.strictEqual(error.message, 'range error');

        error = test_error.createTypeError();
        assert.ok(error instanceof TypeError,
            'expected error to be an instance of TypeError');
        assert.strictEqual(error.message, 'type error');

        error = test_error.createSyntaxError();
        assert.ok(error instanceof SyntaxError,
            'expected error to be an instance of SyntaxError');
        assert.strictEqual(error.message, 'syntax error');

        error = test_error.createErrorCode();
        assert.ok(error instanceof Error, 'expected error to be an instance of Error');
        assert.strictEqual(error.code, 'ERR_TEST_CODE');
        assert.strictEqual(error.message, 'Error [error]');
        assert.strictEqual(error.name, 'Error');

        error = test_error.createRangeErrorCode();
        assert.ok(error instanceof RangeError,
            'expected error to be an instance of RangeError');
        assert.strictEqual(error.message, 'RangeError [range error]');
        assert.strictEqual(error.code, 'ERR_TEST_CODE');
        assert.strictEqual(error.name, 'RangeError');

        error = test_error.createTypeErrorCode();
        assert.ok(error instanceof TypeError,
            'expected error to be an instance of TypeError');
        assert.strictEqual(error.message, 'TypeError [type error]');
        assert.strictEqual(error.code, 'ERR_TEST_CODE');
        assert.strictEqual(error.name, 'TypeError');

        error = test_error.createSyntaxErrorCode();
        assert.ok(error instanceof SyntaxError,
            'expected error to be an instance of SyntaxError');
        assert.strictEqual(error.message, 'SyntaxError [syntax error]');
        assert.strictEqual(error.code, 'ERR_TEST_CODE');
        assert.strictEqual(error.name, 'SyntaxError');
    });

    it('test_exception', () => {
        const test_exception = (function () {
            let resultingException;
            try {
                var module = {
                    exports: {}
                }
                process.dlopen(module, path.join(bin_path, 'test_exception.node'));
            } catch (anException) {
                resultingException = anException;
            }
            console.log(resultingException.binding);
            // assert.strictEqual(resultingException.message, 'Error during Init');
            return resultingException.binding;
        })();

        const theError = new Error('Some error');

        {
            const throwTheError = () => { throw theError; };

            // Test that the native side successfully captures the exception
            let returnedError = test_exception.returnException(throwTheError);
            assert.strictEqual(returnedError, theError);

            // Test that the native side passes the exception through
            assert.throws(
                () => { test_exception.allowException(throwTheError); }, { name: 'Error' });

            // Test that the exception thrown above was marked as pending
            // before it was handled on the JS side
            const exception_pending = test_exception.wasPending();
            assert.strictEqual(exception_pending, true,
                'Exception not pending as expected,' +
                ` .wasPending() returned ${exception_pending}`);

            // Test that the native side does not capture a non-existing exception
            // returnedError = test_exception.returnException(common.mustCall());
            // assert.strictEqual(returnedError, undefined,
            //     'Returned error should be undefined when no exception is' +
            //     ` thrown, but ${returnedError} was passed`);
        }


        {
            const throwTheError = class { constructor() { throw theError; } };

            // Test that the native side successfully captures the exception
            let returnedError = test_exception.constructReturnException(throwTheError);
            assert.strictEqual(returnedError, theError);

            // Test that the native side passes the exception through
            assert.throws(
                () => { test_exception.constructAllowException(throwTheError); }, { name: 'Error' });

            // Test that the exception thrown above was marked as pending
            // before it was handled on the JS side
            const exception_pending = test_exception.wasPending();
            assert.strictEqual(exception_pending, true,
                'Exception not pending as expected,' +
                ` .wasPending() returned ${exception_pending}`);

            // Test that the native side does not capture a non-existing exception
            // returnedError = test_exception.constructReturnException(common.mustCall());
            // assert.strictEqual(returnedError, undefined,
            //     'Returned error should be undefined when no exception is' +
            //     ` thrown, but ${returnedError} was passed`);
        }
    });

    it('test_function', () => {
        var module = {
            exports: {}
        }
        process.dlopen(module, path.join(bin_path, 'test_function.node'));
        const test_function = module.exports;

        function func1() {
            return 1;
        }
        assert.strictEqual(test_function.TestCall(func1), 1);

        function func2() {
            console.log('hello world!');
            return null;
        }
        assert.strictEqual(test_function.TestCall(func2), null);

        function func3(input) {
            return input + 1;
        }
        assert.strictEqual(test_function.TestCall(func3, 1), 2);

        function func4(input) {
            return func3(input);
        }
        assert.strictEqual(test_function.TestCall(func4, 1), 2);

        assert.strictEqual(test_function.TestName.name, 'Name');
        assert.strictEqual(test_function.TestNameShort.name, 'Name_');

        // let tracked_function = test_function.MakeTrackedFunction(common.mustCall());
        // assert(!!tracked_function);
        // tracked_function = null;
        gc();

        assert.deepEqual(test_function.TestCreateFunctionParameters(), {
            envIsNull: 'Invalid argument',
            nameIsNull: 'napi_ok',
            cbIsNull: 'Invalid argument',
            resultIsNull: 'Invalid argument',
        });

        assert.throws(
            () => test_function.TestBadReturnExceptionPending(),
            {
                code: 'throwing exception',
                name: 'Error',
            },
        );
    });

});
