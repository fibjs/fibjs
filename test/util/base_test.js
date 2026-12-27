// Core util helpers before the formatter groups.
var { describe, it, xit } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var util = require('util');
var fs = require('fs');
var crypto = require('crypto');
var mq = require('mq');
var coroutine = require('coroutine');


describe('base', () => {
    it("inherits", () => {
        const inherits = util.inherits;

        function Child() {
            console.log("in child");
        }

        function Parent() {
            console.log("in parent");
        }

        inherits(Child, Parent);

        var child = new Child();

        assert.ok(child.constructor === Child)
        assert.ok(child.constructor.super_ === Parent)
        assert.ok(Object.getPrototypeOf(child) === Child.prototype)
        assert.ok(Object.getPrototypeOf(Object.getPrototypeOf(child)) === Parent.prototype)
        assert.ok(child instanceof Child)
        assert.ok(child instanceof Parent)

        // super constructor
        function A() {
            this._a = 'a';
        }
        A.prototype.a = function () {
            return this._a;
        };

        // one level of inheritance
        function B(value) {
            A.call(this);
            this._b = value;
        }
        inherits(B, A);
        B.prototype.b = function () {
            return this._b;
        };

        assert.strictEqual(B.super_, A);

        const b = new B('b');
        assert.strictEqual(b.a(), 'a');
        assert.strictEqual(b.b(), 'b');
        assert.strictEqual(b.constructor, B);

        // two levels of inheritance
        function C() {
            B.call(this, 'b');
            this._c = 'c';
        }
        inherits(C, B);
        C.prototype.c = function () {
            return this._c;
        };
        C.prototype.getValue = function () {
            return this.a() + this.b() + this.c();
        };

        assert.strictEqual(C.super_, B);

        const c = new C();
        assert.strictEqual(c.getValue(), 'abc');
        assert.strictEqual(c.constructor, C);

        // inherits can be called after setting prototype properties
        function D() {
            C.call(this);
            this._d = 'd';
        }

        D.prototype.d = function () {
            return this._d;
        };
        inherits(D, C);

        assert.strictEqual(D.super_, C);

        const d = new D();
        assert.strictEqual(d.c(), 'c');
        assert.strictEqual(d.d(), 'd');
        assert.strictEqual(d.constructor, D);

        // ES6 classes can inherit from a constructor function
        class E {
            constructor() {
                D.call(this);
                this._e = 'e';
            }
            e() {
                return this._e;
            }
        }
        inherits(E, D);

        assert.strictEqual(E.super_, D);

        const e = new E();
        assert.strictEqual(e.getValue(), 'abc');
        assert.strictEqual(e.d(), 'd');
        assert.strictEqual(e.e(), 'e');
        assert.strictEqual(e.constructor, E);

        // should throw with invalid arguments
        // glue-level coercion error (Node: ERR_INVALID_ARG_TYPE; see plan)
        assert.throws(function () {
            inherits(A, {});
        }, { name: 'TypeError', number: 20005 });
        assert.throws(function () {
            inherits(A, null);
        }, { name: 'TypeError', number: 20005 });
        assert.throws(function () {
            inherits(null, A);
        }, { name: 'TypeError', number: 20005 });
    });

    it('parseEnv', () => {
        var result = util.parseEnv([
            ' BASIC = basic ',
            'EMPTY=',
            'DUP=first',
            'DUP=second',
            'export EXPORTED = value',
            'COMMENT=value # tail comment',
            'QUOTED="value # kept"',
            "MULTILINE='line1",
            "line2'",
            'INVALID_LINE',
            'AFTER_INVALID=ok'
        ].join('\n'));

        assert.equal(Object.getPrototypeOf(result), null);
        assert.deepEqual(result, {
            BASIC: 'basic',
            EMPTY: '',
            DUP: 'second',
            EXPORTED: 'value',
            COMMENT: 'value',
            QUOTED: 'value # kept',
            MULTILINE: 'line1\nline2',
            AFTER_INVALID: 'ok'
        });
    });

    it('has', () => {
        var obj = {
            foo: 'bar',
            func: () => { }
        };
        assert.ok(util.has(obj, 'foo'));
        assert.ok(!util.has(obj, 'baz'));
        assert.ok(util.has(obj, 'func'));
        obj.hasOwnProperty = null;
        assert.ok(util.has(obj, 'foo'));
        var child = {};
        child.prototype = obj;
        assert.ok(!util.has(child, 'foo'));
        assert.strictEqual(util.has(null, 'foo'), false);
        assert.strictEqual(util.has(undefined, 'foo'), false);
    });

    it('keys', () => {
        assert.deepEqual(util.keys({
            one: 1,
            two: 2
        }), ['one', 'two'], 'can extract the keys from an object');
        // the test above is not safe because it relies on for-in enumeration order
        var a = [];
        a[1] = 0;
        assert.deepEqual(util.keys(a), ['1']);
        assert.deepEqual(util.keys(null), []);
        assert.deepEqual(util.keys(void 0), []);
        assert.deepEqual(util.keys(1), []);
        assert.deepEqual(util.keys('a'), []);
        assert.deepEqual(util.keys(true), []);
    });

    it('values', () => {
        assert.deepEqual(util.values({
            one: 1,
            two: 2
        }), [1, 2], 'can extract the values from an object');
        assert.deepEqual(util.values({
            one: 1,
            two: 2,
            length: 3
        }), [1, 2, 3], '... even when one of them is "length"');
    });

    it('clone', () => {
        assert.equal(util.clone(100), 100);

        var a = [100, 200];
        var a1 = util.clone(a);
        assert.notEqual(a, a1);
        assert.deepEqual(a, a1);
        a[0] = 150;
        assert.notDeepEqual(a, a1);

        var o = {
            a: 100,
            b: 200
        };
        var o1 = util.clone(o);
        assert.notEqual(o, o1);
        assert.deepEqual(o, o1);
        o["a"] = 150;
        assert.notDeepEqual(o, o1);

        var moe = {
            name: 'moe',
            lucky: [13, 27, 34]
        };
        var clone = util.clone(moe);
        assert.strictEqual(clone.name, 'moe', 'the clone as the attributes of the original');

        clone.name = 'curly';
        assert.ok(clone.name === 'curly' && moe.name === 'moe', 'clones can change shallow attributes without affecting the original');

        clone.lucky.push(101);
        assert.strictEqual(util.last(moe.lucky), 101, 'changes to deep attributes are shared with the original');

        assert.strictEqual(util.clone(void 0), void 0, 'non objects should not be changed by clone');
        assert.strictEqual(util.clone(1), 1, 'non objects should not be changed by clone');
        assert.strictEqual(util.clone(null), null, 'non objects should not be changed by clone');
    });

    it('clone crash', async () => {
        util.clone(new Map());

        // Exotic objects that are not clonable by v8::Object::Clone() must not
        // reach its CHECK when their prototype is null or Object.prototype.
        var m = new Map();
        Object.setPrototypeOf(m, null);
        assert.strictEqual(util.clone(m), m);

        var fr = new FinalizationRegistry(() => { });
        Object.setPrototypeOf(fr, null);
        assert.strictEqual(util.clone(fr), fr);

        // An ESM module namespace has a null prototype too.
        var ns = await import('../esm/esm_files/esm1.mjs');
        assert.strictEqual(util.clone(ns), ns);
    });

    it('deepFreeze', () => {
        var o = {
            a: {
                b: 100
            },
            b: [200]
        };

        util.deepFreeze(o);
        o.c = 200;
        o.a.c = 300;

        assert.throws(() => {
            o.b.push(400);
        }, { name: 'TypeError' })

        assert.deepEqual(o, {
            a: {
                b: 100
            },
            b: [200]
        });

        assert.throws(() => {
            util.deepFreeze(new Buffer(10));
        }, { name: 'TypeError' });
    });

    it('extend', () => {
        var result;
        assert.equal(util.extend({}, {
            a: 'b'
        }).a, 'b', 'can extend an object with the attributes of another');
        assert.equal(util.extend({
            a: 'x'
        }, {
            a: 'b'
        }).a, 'b', 'properties in source override destination');
        assert.equal(util.extend({
            x: 'x'
        }, {
            a: 'b'
        }).x, 'x', "properties not in source don't get overriden");
        result = util.extend({
            x: 'x'
        }, {
            a: 'a'
        }, {
            b: 'b'
        });
        assert.deepEqual(result, {
            x: 'x',
            a: 'a',
            b: 'b'
        }, 'can extend from multiple source objects');
        result = util.extend({
            x: 'x'
        }, {
            a: 'a',
            x: 2
        }, {
            a: 'b'
        });
        assert.deepEqual(result, {
            x: 2,
            a: 'b'
        }, 'extending from multiple source objects last property trumps');
        result = util.extend({}, {
            a: void 0,
            b: null
        });
        assert.deepEqual(util.keys(result), ['a', 'b'], 'extend copies undefined values');

        try {
            result = {};
            util.extend(result, null, undefined, {
                a: 1
            });
        } catch (ex) { }

        assert.equal(result.a, 1, 'should not error on `null` or `undefined` sources');

        assert.strictEqual(util.extend(null, {
            a: 1
        }), null, 'extending null results in null');
        assert.strictEqual(util.extend(undefined, {
            a: 1
        }), undefined, 'extending undefined results in undefined');
    });

    it("first", () => {
        assert.equal(util.first([1, 2, 3]), 1);
        assert.deepEqual(util.first([1, 2, 3], 0), []);
        assert.deepEqual(util.first([1, 2, 3], 2), [1, 2]);
        assert.deepEqual(util.first([1, 2, 3], 5), [1, 2, 3]);

        var result = (function () {
            return util.first([1, 2, 3], 2);
        }());
        assert.deepEqual(result, [1, 2]);

        assert.equal(util.first(null), undefined);
        assert.strictEqual(util.first([1, 2, 3], -1).length, 0);
    });

    it("last", () => {
        assert.equal(util.last([1, 2, 3]), 3);
        assert.deepEqual(util.last([1, 2, 3], 0), []);
        assert.deepEqual(util.last([1, 2, 3], 2), [2, 3]);
        assert.deepEqual(util.last([1, 2, 3], 5), [1, 2, 3]);

        assert.equal(util.last(null), undefined);
        assert.strictEqual(util.last([1, 2, 3], -1).length, 0);
    });

    it('unique', () => {
        var list = [1, 2, 1, 3, 1, 4];
        assert.deepEqual(util.unique(list), [1, 2, 3, 4]);

        list = [1, 1, 1, 2, 2, 3];
        assert.deepEqual(util.unique(list, true), [1, 2, 3]);

        list = [{
            name: 'moe'
        }, {
            name: 'curly'
        }, {
            name: 'larry'
        }, {
            name: 'curly'
        }];
        var iterator = (value) => {
            return value.name;
        };

        var a = {},
            b = {},
            c = {};
        assert.deepEqual(util.unique([a, b, a, b, c]), [a, b, c]);
        assert.deepEqual(util.unique(null), []);
    });

    it('union', () => {
        var result = util.union([1, 2, 3], [2, 30, 1], [1, 40]);
        assert.deepEqual(result, [1, 2, 3, 30, 40]);

        result = util.union([1, 2, 3], [2, 30, 1], [1, 40, [1]]);
        assert.deepEqual(result, [1, 2, 3, 30, 40, [1]]);
    });

    it('flatten', () => {
        var list = [1, [2],
            [3, [
                [
                    [4]
                ]
            ]]
        ];
        assert.deepEqual(util.flatten(list), [1, 2, 3, 4]);
        assert.deepEqual(util.flatten(list, true), [1, 2, 3, [
            [
                [4]
            ]
        ]]);
        var result = (function () {
            return util.flatten(arguments);
        }(1, [2], [3, [
            [
                [4]
            ]
        ]]));
        assert.deepEqual(result, [1, 2, 3, 4]);
        list = [
            [1],
            [2],
            [3],
            [
                [4]
            ]
        ];
        assert.deepEqual(util.flatten(list, true), [1, 2, 3, [4]]);
    });

    it('without', () => {
        var list = [1, 2, 1, 0, 3, 1, 4];
        assert.deepEqual(util.without(list, 0, 1), [2, 3, 4]);

        var result = (function () {
            return util.without(arguments, 0, 1);
        }(1, 2, 1, 0, 3, 1, 4));
        assert.deepEqual(result, [2, 3, 4]);

        list = [{
            one: 1
        }, {
            two: 2
        }];
        assert.equal(util.without(list, {
            one: 1
        }).length, 2);
        assert.equal(util.without(list, list[0]).length, 1);
    });

    it('difference', () => {
        var result = util.difference([1, 2, 3], [2, 30, 40]);
        assert.deepEqual(result, [1, 3]);

        result = util.difference([1, 2, 3, 4], [2, 30, 40], [1, 11, 111]);
        assert.deepEqual(result, [3, 4]);
    });

    it("intersection", () => {
        var stooges = ['moe', 'curly', 'larry'],
            leaders = ['moe', 'groucho'];
        var result;
        assert.deepEqual(util.intersection(stooges, leaders), ['moe']);
        var theSixStooges = ['moe', 'moe', 'curly', 'curly', 'larry', 'larry'];
        assert.deepEqual(util.intersection(theSixStooges, leaders), ['moe']);
        result = util.intersection([2, 4, 3, 1], [1, 2, 3]);
        assert.deepEqual(result, [2, 3, 1]);
        result = util.intersection(null, [1, 2, 3]);
        assert.equal(Object.prototype.toString.call(result), '[object Array]');
        assert.equal(result.length, 0);
    });

    it("FIX: intersection crash when valueOf throw error", () => {
        util.intersection([{
            valueOf() {
                throw new Error('error');
            }
        }, 0]);
    });

    it("pick", () => {
        var result;
        result = util.pick({
            a: 1,
            b: 2,
            c: 3
        }, 'a', 'c');
        assert.deepEqual(result, {
            a: 1,
            c: 3
        });
        result = util.pick({
            a: 1,
            b: 2,
            c: 3
        }, ['b', 'c']);
        assert.deepEqual(result, {
            b: 2,
            c: 3
        });
        result = util.pick({
            a: 1,
            b: 2,
            c: 3
        }, ['a'], 'b');
        assert.deepEqual(result, {
            a: 1,
            b: 2
        });
        result = util.pick(['a', 'b'], 1);
        assert.deepEqual(result, {
            1: 'b'
        });

        assert.deepEqual(util.pick(null, 'a', 'b'), {});
        assert.deepEqual(util.pick(undefined, 'toString'), {});

        var Obj = function () { };
        Obj.prototype = {
            a: 1,
            b: 2,
            c: 3
        };
        var instance = new Obj();
        assert.deepEqual(util.pick(instance, 'a', 'c'), {
            a: 1,
            c: 3
        });
    });

    it("omit", () => {
        var result;
        result = util.omit({
            a: 1,
            b: 2,
            c: 3
        }, 'b');
        assert.deepEqual(result, {
            a: 1,
            c: 3
        });
        result = util.omit({
            a: 1,
            b: 2,
            c: 3
        }, 'a', 'c');
        assert.deepEqual(result, {
            b: 2
        });
        result = util.omit({
            a: 1,
            b: 2,
            c: 3
        }, ['b', 'c']);
        assert.deepEqual(result, {
            a: 1
        });
        result = util.omit(['a', 'b'], 0);
        assert.deepEqual(result, {
            1: 'b'
        });

        assert.deepEqual(util.omit(null, 'a', 'b'), {});
        assert.deepEqual(util.omit(undefined, 'toString'), {});

        var Obj = function () { };
        Obj.prototype = {
            a: 1,
            b: 2,
            c: 3
        };
        var instance = new Obj();
        assert.deepEqual(util.omit(instance, 'b'), {
            a: 1,
            c: 3
        });
    });

    it('each', () => {
        util.each([1, 2, 3], (num, i) => {
            assert.equal(num, i + 1);
        });

        var answers = [];
        util.each([1, 2, 3], function (num) {
            answers.push(num * this.multiplier);
        }, {
            multiplier: 5
        });
        assert.deepEqual(answers, [5, 10, 15]);

        answers = [];
        util.each([1, 2, 3], (num) => {
            answers.push(num);
        });
        assert.deepEqual(answers, [1, 2, 3]);

        var answer = null;
        util.each([1, 2, 3], (num, index, arr) => {
            assert.equal(arr[index], num);
        });

        answers = 0;
        util.each(null, () => {
            ++answers;
        });
        assert.equal(answers, 0);

        util.each(false, () => { });

        var a = [1, 2, 3];
        assert.strictEqual(util.each(a, () => { }), a);
        assert.strictEqual(util.each(null, () => { }), null);

        var b = [1, 2, 3];
        b.length = 100;
        answers = 0;
        util.each(b, () => {
            ++answers;
        });
        assert.equal(answers, 100);
    });

    it('map', () => {
        var doubled = util.map([1, 2, 3], (num) => {
            return num * 2;
        });
        assert.deepEqual(doubled, [2, 4, 6]);

        var tripled = util.map([1, 2, 3], function (num) {
            return num * this.multiplier;
        }, {
            multiplier: 3
        });
        assert.deepEqual(tripled, [3, 6, 9]);

        doubled = util.map([1, 2, 3], (num) => {
            return num * 2;
        });
        assert.deepEqual(doubled, [2, 4, 6]);

        var ids = util.map({
            length: 2,
            0: {
                id: '1'
            },
            1: {
                id: '2'
            }
        }, (n) => {
            return n.id;
        });
        assert.deepEqual(ids, ['1', '2']);

        assert.deepEqual(util.map(null, () => { }), []);

        assert.deepEqual(util.map([1], function () {
            return this.length;
        }, [5]), [1]);
    });


    it('reduce', () => {
        var sum = util.reduce([1, 2, 3], (sum, num) => {
            return sum + num;
        }, 0);
        assert.equal(sum, 6);

        var context = {
            multiplier: 3
        };
        sum = util.reduce([1, 2, 3], function (sum, num) {
            return sum + num * this.multiplier;
        }, 0, context);
        assert.equal(sum, 18);

        assert.equal(util.reduce(null, () => { }, 138), 138);
        assert.equal(util.reduce([], () => { }, undefined), undefined);

        assert.throws(() => {
            util.reduce([], () => { });
        }, { name: 'TypeError', number: 20002 });

        assert.throws(() => {
            util.reduce(null, () => { });
        }, { name: 'TypeError', number: 20002 });
    });

});
