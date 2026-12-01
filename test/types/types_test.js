var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var types = require('util').types;
var types1 = require('util/types');
var tmp = require('../_helpers/tmp');

describe('types', () => {
    it('alias modules', () => {
        assert.strictEqual(types, types1);
    });

    it("isEmpty", () => {
        assert.isTrue(types.isEmpty(null));
        assert.isTrue(types.isEmpty(undefined));

        assert.isTrue(types.isEmpty([]));
        assert.isFalse(types.isEmpty([100]));

        assert.isTrue(types.isEmpty(""));
        assert.isFalse(types.isEmpty("a"));

        assert.isTrue(types.isEmpty({}));
        assert.isFalse(types.isEmpty({
            a: 100
        }));

        assert.throws(() => {
            types.isEmpty(new Proxy({}, {
                ownKeys() {
                    throw new Error('ownKeys boom');
                }
            }));
        }, /ownKeys boom/);
    });

    it("isArray", () => {
        assert.isTrue(types.isArray([]));
        assert.isTrue(types.isArray(Array()));
        assert.isTrue(types.isArray(new Array()));
        assert.isTrue(types.isArray(new Array(5)));
        assert.isTrue(types.isArray(new Array('with', 'some', 'entries')));
        assert.isFalse(types.isArray({}));
        assert.isFalse(types.isArray({
            push: () => { }
        }));
        assert.isFalse(types.isArray(/regexp/));
        assert.isFalse(types.isArray(new Error));
        assert.isFalse(types.isArray(Object.create(Array.prototype)));
    });

    it("isRegExp", () => {
        assert.isTrue(types.isRegExp(/regexp/));
        assert.isTrue(types.isRegExp(RegExp()));
        assert.isTrue(types.isRegExp(new RegExp()));
        assert.isFalse(types.isRegExp({}));
        assert.isFalse(types.isRegExp([]));
        assert.isFalse(types.isRegExp(new Date()));
        assert.isFalse(types.isRegExp(Object.create(RegExp.prototype)));
    });

    it("isObject", () => {
        assert.isTrue(types.isObject({}));
    });

    it('isNull', () => {
        assert.isTrue(types.isNull(null));
        assert.isFalse(types.isNull(undefined));
        assert.isFalse(types.isNull(100));
    });

    it('isUndefined', () => {
        assert.isFalse(types.isUndefined(null));
        assert.isTrue(types.isUndefined(undefined));
        assert.isFalse(types.isUndefined(100));
    });

    it('isNullOrUndefined', () => {
        assert.isTrue(types.isNullOrUndefined(null));
        assert.isTrue(types.isNullOrUndefined(undefined));
        assert.isFalse(types.isNullOrUndefined(100));
    });

    it('isNumber', () => {
        assert.isTrue(types.isNumber(1));
        assert.isTrue(types.isNumber(Number('3')));

        assert.isFalse(types.isNumber('1'));

        assert.isFalse(types.isNumber('hello'));
        assert.isFalse(types.isNumber([5]));
    });

    it('isBigInt', () => {
        assert.isTrue(types.isBigInt(1n));
        assert.isTrue(types.isBigInt(BigInt('3')));

        assert.isFalse(types.isBigInt('1n'));

        assert.isFalse(types.isBigInt('hello'));
        assert.isFalse(types.isBigInt([5n]));
    });

    it('isString', () => {
        assert.isTrue(types.isString('Foo'));
        assert.isTrue(types.isString(new String('foo')));

        assert.isFalse(types.isString(1));

        assert.isFalse(types.isString(3));
        assert.isFalse(types.isString(['hello']));
    });

    it('isRegExp', () => {
        assert.isTrue(types.isRegExp(/a/));
        assert.isTrue(types.isRegExp(new RegExp("a")));
        assert.isFalse(types.isRegExp("a"));
    });

    it('isFunction', () => {
        assert.isTrue(types.isFunction(() => { }));
        assert.isFalse(types.isFunction({}));
        assert.isFalse(types.isFunction(5));
    });

    it('isBuffer', () => {
        assert.isTrue(types.isBuffer(Buffer.alloc(10)));
        assert.isFalse(types.isBuffer({}));
        assert.isFalse(types.isBuffer(5));
    });

    it('isNativeError', () => {
        assert.ok(types.isNativeError(new Error()));
        assert.ok(types.isNativeError(new TypeError()));
        assert.ok(types.isNativeError(new SyntaxError()));

        assert.notOk(types.isNativeError({}));
        assert.notOk(types.isNativeError({
            name: 'Error',
            message: ''
        }));
        assert.notOk(types.isNativeError([]));
        assert.notOk(types.isNativeError(Object.create(Error.prototype)));
    });

    it('isDate', () => {
        assert.ok(types.isDate(new Date()));
        assert.ok(types.isDate(new Date(0)));
        assert.notOk(0);
        assert.notOk(types.isDate(Date()));
        assert.notOk(types.isDate({}));
        assert.notOk(types.isDate([]));
        assert.notOk(types.isDate(new Error()));
        assert.notOk(types.isDate(Object.create(Date.prototype)));
    });

    it('isPrimitive', () => {
        assert.notOk(types.isPrimitive({}));
        assert.notOk(types.isPrimitive(new Error()));
        assert.notOk(types.isPrimitive(new Date()));
        assert.notOk(types.isPrimitive([]));
        assert.notOk(types.isPrimitive(/regexp/));
        assert.notOk(types.isPrimitive(function () { }));
        assert.notOk(types.isPrimitive(new Number(1)));
        assert.notOk(types.isPrimitive(new String('bla')));
        assert.notOk(types.isPrimitive(new Boolean(true)));
        assert.ok(types.isPrimitive(1));
        assert.ok(types.isPrimitive('bla'));
        assert.ok(types.isPrimitive(true));
        assert.ok(types.isPrimitive(undefined));
        assert.ok(types.isPrimitive(null));
        assert.ok(types.isPrimitive(Infinity));
        assert.ok(types.isPrimitive(NaN));
        assert.ok(types.isPrimitive(Symbol('symbol')));
    });

    it('isSymbol', () => {
        assert.ok(types.isSymbol(Symbol()));
        assert.notOk(types.isSymbol('string'));
    });

    it('isDataView', () => {
        var buffer = new ArrayBuffer(2);
        assert.ok(types.isDataView(new DataView(buffer)));
        assert.notOk(types.isDataView(buffer));
    });

    it('isMap', () => {
        assert.ok(types.isMap(new Map()));
        assert.notOk(types.isMap(Map));
        assert.notOk(types.isMap(Map.prototype));
        assert.notOk(types.isMap(new WeakMap()));
        class AMap extends Map { }

        assert.ok(types.isMap(new AMap()));
        assert.notOk(types.isMap(AMap));
        assert.notOk(types.isMap(AMap.prototype));
    });

    it('isMapIterator', () => {
        var m = new Map();
        assert.ok(types.isMapIterator(m[Symbol.iterator]()));
        assert.notOk(types.isMapIterator(m));
        assert.notOk(types.isMapIterator(Map));
        assert.notOk(types.isMapIterator(Map.prototype));
    });

    it('isPromise', () => {
        var p = new Promise(() => { });
        var p1 = () => { };
        p1.then = () => { };

        var p2 = () => { };
        p2.toString = () => '[object Promise]';

        class APromise extends Promise { }

        var p3 = new Promise(() => { });

        assert.ok(types.isPromise(p));
        assert.notOk(types.isPromise(Promise));
        assert.notOk(types.isPromise(Promise.prototype));
        assert.notOk(types.isPromise(p.prototype));
        assert.notOk(types.isPromise(p1));
        assert.notOk(types.isPromise(p2));
        assert.ok(types.isPromise(p3));
    });

    it('isAsyncFunction', () => {
        assert.isTrue(types.isAsyncFunction(async () => { }));
        assert.isTrue(types.isAsyncFunction(async function () { }));
        assert.isTrue(types.isAsyncFunction(async function demo() { }));

        assert.isFalse(types.isAsyncFunction(() => { }));
        assert.isFalse(types.isAsyncFunction(function () { }));
        assert.isFalse(types.isAsyncFunction(function demo() { }));

        assert.isFalse(types.isAsyncFunction(function* () { }));
        assert.isFalse(types.isAsyncFunction(function* demo() { }));
    });

    it('isSet', () => {
        assert.ok(types.isSet(new Set()));
        assert.notOk(types.isSet(Set));
        assert.notOk(types.isSet(Set.prototype));
        assert.notOk(types.isSet(new WeakSet()));
        class ASet extends Set { }

        assert.ok(types.isSet(new ASet()));
        assert.notOk(types.isSet(ASet));
        assert.notOk(types.isSet(ASet.prototype));
    });

    it('isSetIterator', () => {
        var m = new Set();
        assert.ok(types.isSetIterator(m[Symbol.iterator]()));
        assert.notOk(types.isSetIterator(m));
        assert.notOk(types.isSetIterator(Set));
        assert.notOk(types.isSetIterator(Set.prototype));
    });

    it('isTypedArray', () => {
        assert.ok(types.isTypedArray(new Int8Array()));
        assert.ok(types.isTypedArray(new Uint8Array()));
        assert.ok(types.isTypedArray(new Uint8ClampedArray()));
        assert.ok(types.isTypedArray(new Int16Array()));
        assert.ok(types.isTypedArray(new Uint16Array()));
        assert.ok(types.isTypedArray(new Int32Array()));
        assert.ok(types.isTypedArray(new Uint32Array()));
        assert.ok(types.isTypedArray(new Float32Array()));
        assert.ok(types.isTypedArray(new Float64Array()));

        assert.notOk(types.isTypedArray(Int8Array));
        assert.notOk(types.isTypedArray(Uint8Array));
        assert.notOk(types.isTypedArray(Uint8ClampedArray));
        assert.notOk(types.isTypedArray(Int16Array));
        assert.notOk(types.isTypedArray(Uint16Array));
        assert.notOk(types.isTypedArray(Int32Array));
        assert.notOk(types.isTypedArray(Uint32Array));
        assert.notOk(types.isTypedArray(Float32Array));
        assert.notOk(types.isTypedArray(Float64Array));
    });

    it('isFloat32Array', () => {
        assert.notOk(types.isFloat32Array(new Uint8Array()));
        assert.notOk(types.isFloat32Array(Uint8Array));

        assert.notOk(types.isFloat32Array(new Int8Array()));
        assert.notOk(types.isFloat32Array(new Uint8ClampedArray()));
        assert.notOk(types.isFloat32Array(new Int16Array()));
        assert.notOk(types.isFloat32Array(new Uint16Array()));
        assert.notOk(types.isFloat32Array(new Int32Array()));
        assert.notOk(types.isFloat32Array(new Uint32Array()));
        assert.ok(types.isFloat32Array(new Float32Array()));
        assert.notOk(types.isFloat32Array(new Float64Array()));

        assert.notOk(types.isFloat32Array(Int8Array));
        assert.notOk(types.isFloat32Array(Uint8ClampedArray));
        assert.notOk(types.isFloat32Array(Int16Array));
        assert.notOk(types.isFloat32Array(Uint16Array));
        assert.notOk(types.isFloat32Array(Int32Array));
        assert.notOk(types.isFloat32Array(Uint32Array));
        assert.notOk(types.isFloat32Array(Float32Array));
        assert.notOk(types.isFloat32Array(Float64Array));
    });

    it('isFloat64Array', () => {
        assert.notOk(types.isFloat64Array(new Uint8Array()));
        assert.notOk(types.isFloat64Array(Uint8Array));

        assert.notOk(types.isFloat64Array(new Int8Array()));
        assert.notOk(types.isFloat64Array(new Uint8ClampedArray()));
        assert.notOk(types.isFloat64Array(new Int16Array()));
        assert.notOk(types.isFloat64Array(new Uint16Array()));
        assert.notOk(types.isFloat64Array(new Int32Array()));
        assert.notOk(types.isFloat64Array(new Uint32Array()));
        assert.notOk(types.isFloat64Array(new Float32Array()));
        assert.ok(types.isFloat64Array(new Float64Array()));

        assert.notOk(types.isFloat64Array(Int8Array));
        assert.notOk(types.isFloat64Array(Uint8ClampedArray));
        assert.notOk(types.isFloat64Array(Int16Array));
        assert.notOk(types.isFloat64Array(Uint16Array));
        assert.notOk(types.isFloat64Array(Int32Array));
        assert.notOk(types.isFloat64Array(Uint32Array));
        assert.notOk(types.isFloat64Array(Float32Array));
        assert.notOk(types.isFloat64Array(Float64Array));
    });

    it('isInt8Array', () => {
        assert.notOk(types.isInt8Array(new Uint8Array()));
        assert.notOk(types.isInt8Array(Uint8Array));

        assert.ok(types.isInt8Array(new Int8Array()));
        assert.notOk(types.isInt8Array(new Uint8ClampedArray()));
        assert.notOk(types.isInt8Array(new Int16Array()));
        assert.notOk(types.isInt8Array(new Uint16Array()));
        assert.notOk(types.isInt8Array(new Int32Array()));
        assert.notOk(types.isInt8Array(new Uint32Array()));
        assert.notOk(types.isInt8Array(new Float32Array()));
        assert.notOk(types.isInt8Array(new Float64Array()));

        assert.notOk(types.isInt8Array(Int8Array));
        assert.notOk(types.isInt8Array(Uint8ClampedArray));
        assert.notOk(types.isInt8Array(Int16Array));
        assert.notOk(types.isInt8Array(Uint16Array));
        assert.notOk(types.isInt8Array(Int32Array));
        assert.notOk(types.isInt8Array(Uint32Array));
        assert.notOk(types.isInt8Array(Float32Array));
        assert.notOk(types.isInt8Array(Float64Array));
    });

    it('isInt16Array', () => {
        assert.notOk(types.isInt16Array(new Uint8Array()));
        assert.notOk(types.isInt16Array(Uint8Array));

        assert.notOk(types.isInt16Array(new Int8Array()));
        assert.notOk(types.isInt16Array(new Uint8ClampedArray()));
        assert.ok(types.isInt16Array(new Int16Array()));
        assert.notOk(types.isInt16Array(new Uint16Array()));
        assert.notOk(types.isInt16Array(new Int32Array()));
        assert.notOk(types.isInt16Array(new Uint32Array()));
        assert.notOk(types.isInt16Array(new Float32Array()));
        assert.notOk(types.isInt16Array(new Float64Array()));

        assert.notOk(types.isInt16Array(Int8Array));
        assert.notOk(types.isInt16Array(Uint8ClampedArray));
        assert.notOk(types.isInt16Array(Int16Array));
        assert.notOk(types.isInt16Array(Uint16Array));
        assert.notOk(types.isInt16Array(Int32Array));
        assert.notOk(types.isInt16Array(Uint32Array));
        assert.notOk(types.isInt16Array(Float32Array));
        assert.notOk(types.isInt16Array(Float64Array));
    });

    it('isInt32Array', () => {
        assert.notOk(types.isInt32Array(new Uint8Array()));
        assert.notOk(types.isInt32Array(Uint8Array));

        assert.notOk(types.isInt32Array(new Int8Array()));
        assert.notOk(types.isInt32Array(new Uint8ClampedArray()));
        assert.notOk(types.isInt32Array(new Int16Array()));
        assert.notOk(types.isInt32Array(new Uint16Array()));
        assert.ok(types.isInt32Array(new Int32Array()));
        assert.notOk(types.isInt32Array(new Uint32Array()));
        assert.notOk(types.isInt32Array(new Float32Array()));
        assert.notOk(types.isInt32Array(new Float64Array()));

        assert.notOk(types.isInt32Array(Int8Array));
        assert.notOk(types.isInt32Array(Uint8ClampedArray));
        assert.notOk(types.isInt32Array(Int16Array));
        assert.notOk(types.isInt32Array(Uint16Array));
        assert.notOk(types.isInt32Array(Int32Array));
        assert.notOk(types.isInt32Array(Uint32Array));
        assert.notOk(types.isInt32Array(Float32Array));
        assert.notOk(types.isInt32Array(Float64Array));
    });

    it('isUint8Array', () => {
        assert.ok(types.isUint8Array(new Uint8Array()));
        assert.notOk(types.isUint8Array(Uint8Array));

        assert.notOk(types.isUint8Array(new Int8Array()));
        assert.notOk(types.isUint8Array(new Uint8ClampedArray()));
        assert.notOk(types.isUint8Array(new Int16Array()));
        assert.notOk(types.isUint8Array(new Uint16Array()));
        assert.notOk(types.isUint8Array(new Int32Array()));
        assert.notOk(types.isUint8Array(new Uint32Array()));
        assert.notOk(types.isUint8Array(new Float32Array()));
        assert.notOk(types.isUint8Array(new Float64Array()));

        assert.notOk(types.isUint8Array(Int8Array));
        assert.notOk(types.isUint8Array(Uint8ClampedArray));
        assert.notOk(types.isUint8Array(Int16Array));
        assert.notOk(types.isUint8Array(Uint16Array));
        assert.notOk(types.isUint8Array(Int32Array));
        assert.notOk(types.isUint8Array(Uint32Array));
        assert.notOk(types.isUint8Array(Float32Array));
        assert.notOk(types.isUint8Array(Float64Array));
    });

    it('isUint8ClampedArray', () => {
        assert.notOk(types.isUint8ClampedArray(new Uint8Array()));
        assert.notOk(types.isUint8ClampedArray(Uint8Array));

        assert.notOk(types.isUint8ClampedArray(new Int8Array()));
        assert.ok(types.isUint8ClampedArray(new Uint8ClampedArray()));
        assert.notOk(types.isUint8ClampedArray(new Int16Array()));
        assert.notOk(types.isUint8ClampedArray(new Uint16Array()));
        assert.notOk(types.isUint8ClampedArray(new Int32Array()));
        assert.notOk(types.isUint8ClampedArray(new Uint32Array()));
        assert.notOk(types.isUint8ClampedArray(new Float32Array()));
        assert.notOk(types.isUint8ClampedArray(new Float64Array()));

        assert.notOk(types.isUint8ClampedArray(Int8Array));
        assert.notOk(types.isUint8ClampedArray(Uint8ClampedArray));
        assert.notOk(types.isUint8ClampedArray(Int16Array));
        assert.notOk(types.isUint8ClampedArray(Uint16Array));
        assert.notOk(types.isUint8ClampedArray(Int32Array));
        assert.notOk(types.isUint8ClampedArray(Uint32Array));
        assert.notOk(types.isUint8ClampedArray(Float32Array));
        assert.notOk(types.isUint8ClampedArray(Float64Array));
    });

    it('isUint16Array', () => {
        assert.notOk(types.isUint16Array(new Uint8Array()));
        assert.notOk(types.isUint16Array(Uint8Array));

        assert.notOk(types.isUint16Array(new Int8Array()));
        assert.notOk(types.isUint16Array(new Uint8ClampedArray()));
        assert.notOk(types.isUint16Array(new Int16Array()));
        assert.ok(types.isUint16Array(new Uint16Array()));
        assert.notOk(types.isUint16Array(new Int32Array()));
        assert.notOk(types.isUint16Array(new Uint32Array()));
        assert.notOk(types.isUint16Array(new Float32Array()));
        assert.notOk(types.isUint16Array(new Float64Array()));

        assert.notOk(types.isUint16Array(Int8Array));
        assert.notOk(types.isUint16Array(Uint8ClampedArray));
        assert.notOk(types.isUint16Array(Int16Array));
        assert.notOk(types.isUint16Array(Uint16Array));
        assert.notOk(types.isUint16Array(Int32Array));
        assert.notOk(types.isUint16Array(Uint32Array));
        assert.notOk(types.isUint16Array(Float32Array));
        assert.notOk(types.isUint16Array(Float64Array));
    });

    it('isUint32Array', () => {
        assert.notOk(types.isUint32Array(new Uint8Array()));
        assert.notOk(types.isUint32Array(Uint8Array));

        assert.notOk(types.isUint32Array(new Int8Array()));
        assert.notOk(types.isUint32Array(new Uint8ClampedArray()));
        assert.notOk(types.isUint32Array(new Int16Array()));
        assert.notOk(types.isUint32Array(new Uint16Array()));
        assert.notOk(types.isUint32Array(new Int32Array()));
        assert.ok(types.isUint32Array(new Uint32Array()));
        assert.notOk(types.isUint32Array(new Float32Array()));
        assert.notOk(types.isUint32Array(new Float64Array()));

        assert.notOk(types.isUint32Array(Int8Array));
        assert.notOk(types.isUint32Array(Uint8ClampedArray));
        assert.notOk(types.isUint32Array(Int16Array));
        assert.notOk(types.isUint32Array(Uint16Array));
        assert.notOk(types.isUint32Array(Int32Array));
        assert.notOk(types.isUint32Array(Uint32Array));
        assert.notOk(types.isUint32Array(Float32Array));
        assert.notOk(types.isUint32Array(Float64Array));
    });

    it('isBigIntObject', () => {
        assert.ok(types.isBigIntObject(Object(BigInt(42))));
        assert.notOk(types.isBigIntObject(BigInt(42)));
        assert.notOk(types.isBigIntObject({}));
    });

    it('isBooleanObject', () => {
        assert.ok(types.isBooleanObject(Object(true)));
        assert.ok(types.isBooleanObject(Object(false)));
        assert.notOk(types.isBooleanObject(true));
        assert.notOk(types.isBooleanObject(false));
        assert.notOk(types.isBooleanObject({}));
    });

    it('isNumberObject', () => {
        assert.ok(types.isNumberObject(Object(42)));
        assert.ok(types.isNumberObject(new Number(42)));
        assert.notOk(types.isNumberObject(42));
        assert.notOk(types.isNumberObject({}));
    });

    it('isStringObject', () => {
        assert.ok(types.isStringObject(Object('foo')));
        assert.ok(types.isStringObject(new String('foo')));
        assert.notOk(types.isStringObject('foo'));
        assert.notOk(types.isStringObject({}));
    });

    it('isSymbolObject', () => {
        assert.ok(types.isSymbolObject(Object(Symbol('foo'))));
        assert.notOk(types.isSymbolObject(Symbol('foo')));
        assert.notOk(types.isSymbolObject({}));
    });

    it('isWeakMap', () => {
        assert.ok(types.isWeakMap(new WeakMap()));
        assert.notOk(types.isWeakMap(new Map()));
        assert.notOk(types.isWeakMap({}));
        class MyWeakMap extends WeakMap {}
        assert.ok(types.isWeakMap(new MyWeakMap()));
    });

    it('isWeakSet', () => {
        assert.ok(types.isWeakSet(new WeakSet()));
        assert.notOk(types.isWeakSet(new Set()));
        assert.notOk(types.isWeakSet({}));
        class MyWeakSet extends WeakSet {}
        assert.ok(types.isWeakSet(new MyWeakSet()));
    });

    it('isArrayBuffer', () => {
        assert.ok(types.isArrayBuffer(new ArrayBuffer(0)));
        assert.notOk(types.isArrayBuffer(new Uint8Array(0)));
        assert.notOk(types.isArrayBuffer({}));
    });

    it('isArrayBufferView', () => {
        assert.ok(types.isArrayBufferView(new Uint8Array(0)));
        assert.ok(types.isArrayBufferView(new Float64Array(0)));
        assert.ok(types.isArrayBufferView(new DataView(new ArrayBuffer(0))));
        assert.notOk(types.isArrayBufferView(new ArrayBuffer(0)));
        assert.notOk(types.isArrayBufferView({}));
    });

    it('isBigInt64Array', () => {
        assert.ok(types.isBigInt64Array(new BigInt64Array()));
        assert.notOk(types.isBigInt64Array(new BigUint64Array()));
        assert.notOk(types.isBigInt64Array(new Int32Array()));
        assert.notOk(types.isBigInt64Array({}));
    });

    it('isBigUint64Array', () => {
        assert.ok(types.isBigUint64Array(new BigUint64Array()));
        assert.notOk(types.isBigUint64Array(new BigInt64Array()));
        assert.notOk(types.isBigUint64Array(new Uint32Array()));
        assert.notOk(types.isBigUint64Array({}));
    });

    it('isFloat16Array', () => {
        assert.ok(types.isFloat16Array(new Float16Array(0)));
        assert.notOk(types.isFloat16Array(new Float32Array(0)));
        assert.notOk(types.isFloat16Array({}));
    });

    it('isAnyArrayBuffer', () => {
        assert.ok(types.isAnyArrayBuffer(new ArrayBuffer(0)));
        assert.ok(types.isAnyArrayBuffer(new SharedArrayBuffer(0)));
        assert.notOk(types.isAnyArrayBuffer(new Uint8Array(0)));
        assert.notOk(types.isAnyArrayBuffer({}));
    });

    it('isSharedArrayBuffer', () => {
        assert.ok(types.isSharedArrayBuffer(new SharedArrayBuffer(0)));
        assert.notOk(types.isSharedArrayBuffer(new ArrayBuffer(0)));
        assert.notOk(types.isSharedArrayBuffer({}));
    });

    it('isArgumentsObject', () => {
        assert.ok(types.isArgumentsObject((function () { return arguments; })()));
        assert.notOk(types.isArgumentsObject([]));
        assert.notOk(types.isArgumentsObject({}));
    });

    it('isBoxedPrimitive', () => {
        assert.ok(types.isBoxedPrimitive(new Boolean(false)));
        assert.ok(types.isBoxedPrimitive(new String('')));
        assert.ok(types.isBoxedPrimitive(new Number(0)));
        assert.ok(types.isBoxedPrimitive(Object(Symbol())));
        assert.ok(types.isBoxedPrimitive(Object(BigInt(0))));
        assert.notOk(types.isBoxedPrimitive(false));
        assert.notOk(types.isBoxedPrimitive(''));
        assert.notOk(types.isBoxedPrimitive(0));
        assert.notOk(types.isBoxedPrimitive({}));
    });

    it('isGeneratorFunction', () => {
        assert.ok(types.isGeneratorFunction(function* () { }));
        assert.notOk(types.isGeneratorFunction(function () { }));
        assert.notOk(types.isGeneratorFunction({}));
    });

    it('isGeneratorObject', () => {
        function* gen() { }
        assert.ok(types.isGeneratorObject(gen()));
        assert.notOk(types.isGeneratorObject(gen));
        assert.notOk(types.isGeneratorObject({}));
    });

    it('isProxy', () => {
        assert.ok(types.isProxy(new Proxy({}, {})));
        assert.notOk(types.isProxy({}));
    });

    it('isModuleNamespaceObject', async () => {
        const path = require('path');
        const fs = require('fs');
        const tmpFile = tmp.path('types-ns-mod-' + process.pid + '.mjs');
        fs.writeFileSync(tmpFile, 'export const foo = 1;');
        try {
            const ns = await import(tmpFile);
            assert.ok(types.isModuleNamespaceObject(ns));
            assert.notOk(types.isModuleNamespaceObject({}));
        } finally {
            fs.unlinkSync(tmpFile);
        }
    });

    it('isCryptoKey', async () => {
        const crypto = require('crypto');
        const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign', 'verify']);
        assert.ok(types.isCryptoKey(key));
        assert.notOk(types.isCryptoKey({}));
    });

    it('isKeyObject', () => {
        const crypto = require('crypto');
        const key = crypto.createSecretKey(Buffer.alloc(32));
        assert.ok(types.isKeyObject(key));
        assert.notOk(types.isKeyObject({}));
    });
});

