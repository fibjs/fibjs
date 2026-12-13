// format, inspect and table.
var { describe, it, xit } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var util = require('util');
var fs = require('fs');
var crypto = require('crypto');
var mq = require('mq');
var coroutine = require('coroutine');


describe('format', () => {
    describe('format', () => {
        it("basic", () => {
            assert.equal(util.format(), '');
            assert.equal(util.format(''), '');
            assert.equal(util.format(null), 'null');
            assert.equal(util.format(true), 'true');
            assert.equal(util.format(false), 'false');
            assert.equal(util.format('test'), 'test');
            assert.equal(util.format(Infinity), 'Infinity');
            assert.equal(util.format(new Number("aaa")), 'NaN');

            // CHECKME this is for console.log() compatibility - but is it *right*?
            assert.equal(util.format('foo', 'bar', 'baz'), 'foo bar baz');
        });

        it("date", () => {
            assert.equal(util.format(new Date("2016-03-09T07:58:57.303Z")), '2016-03-09T07:58:57.303Z');
        });

        it("array", () => {
            assert.equal(util.format([]), '[]');
            assert.equal(util.format(["1"]), '[\n  "1"\n]');
            assert.equal(util.format([100, 200]), '[\n  100,\n  200\n]');
        });

        it("typedarray", () => {
            assert.equal(util.format(new Uint8Array([])), '[Uint8Array] []');
            assert.equal(util.format(new Uint8Array([100, 200])), '[Uint8Array] [\n  100,\n  200\n]');
        });

        it('Uint8Array, offset', () => {
            var buf = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9]);
            var arr = new Uint8Array(buf.buffer, 2, 4);

            assert.equal(util.format(arr), "[Uint8Array] [\n  3,\n  4,\n  5,\n  6\n]");
        });

        it("object", () => {
            assert.equal(util.format({}), '{}');
            assert.equal(util.format({
                a: 100,
                b: 200
            }), '{\n  "a": 100,\n  "b": 200\n}');
        });

        it("object with indices", () => {
            assert.equal(util.format({
                0: 100,
                1: 200
            }), '{\n  0: 100,\n  1: 200\n}');
            assert.equal(util.format({
                0: 100,
                1: 200,
                a: 300,
                3: 400
            }), '{\n  0: 100,\n  1: 200,\n  3: 400,\n  "a": 300\n}');
        });

        it("Buffer", () => {
            assert.equal(util.format(new Buffer('fibjs')), '<Buffer 66 69 62 6a 73>');
        });

        it("Map", () => {
            var m = new Map();
            assert.equal(util.format(m), '[Map] {}');
            m.set("b", "foo");
            assert.equal(util.format(m), '[Map] {\n  \"b\" => \"foo\"\n}');
        });

        it("Set", () => {
            var s = new Set();
            assert.equal(util.format(s), '[Set] []');
            s.add("b");
            assert.equal(util.format(s), '[Set] [\n  \"b\"\n]');
        });

        it("levels", () => {
            assert.equal(util.format({}), '{}');
            assert.equal(util.format([
                [
                    []
                ]
            ]), '[\n  [\n    []\n  ]\n]');
            assert.equal(util.format({
                a: {
                    b: {}
                }
            }), '{\n  "a": {\n    "b": {}\n  }\n}');
        });

        it("regexp", () => {
            assert.equal(util.format(/aaa/), '/aaa/');
            assert.equal(util.format(/aaa/igm), '/aaa/igm');
            assert.equal(util.format(/a\\aa/igm), '/a\\\\aa/igm');
            assert.equal(util.format([/aaa/]), '[\n  /aaa/\n]');
            assert.equal(util.format({
                a: /aaa/
            }), '{\n  "a": /aaa/\n}');
        });

        it("Circular", () => {
            var a = [];
            a[0] = a;
            assert.equal(util.format(a), '[\n  [Circular]\n]');

            var a1 = [100, 200];
            a1[2] = a1;
            assert.equal(util.format(a1), '[\n  100,\n  200,\n  [Circular]\n]');

            var o = {};
            o.o = o;
            assert.equal(util.format(o), '{\n  \"o\": [Circular]\n}');

            var o1 = {
                a: 100,
                b: 200
            };
            o1["c"] = o1;
            assert.equal(util.format(o1), '{\n  "a": 100,\n  "b": 200,\n  "c": [Circular]\n}');
        });

        it("deep object", () => {
            var data = {
                l1: {
                    l2_0: { a: 100 },
                    l2: {
                        l3: {
                            l4:
                            {
                            }
                        },
                        l3_0: {},
                        l3_1: [1, 2, 3, 4],
                        l3_2: []
                    }
                }
            }

            assert.equal(util.format(data), '{\n  \"l1\": {\n    \"l2_0\": {\n      \"a\": 100\n    },\n    \"l2\": {\n      \"l3\": [Object],\n      \"l3_0\": {},\n      \"l3_1\": [Array],\n      \"l3_2\": []\n    }\n  }\n}');
        });

        it("huge array", () => {
            var arr = [];
            var txts = [];

            for (var i = 0; i < 101; i++)
                arr.push(i);

            txts.push('[');
            for (var i = 0; i < 100; i++)
                txts.push(`  ${i},`);
            txts.push('  ... 1 more item');
            txts.push(']');

            assert.equal(util.format(arr), txts.join('\n'));

            arr.push(i);
            txts[101] = '  ... 2 more items';

            assert.equal(util.format(arr), txts.join('\n'));
        });

        it("huge Buffer", () => {
            var b = Buffer.alloc(51);
            var txts = [];

            txts.push('<Buffer');
            for (var i = 0; i < 50; i++)
                txts.push('00');
            txts.push('... 1 more byte>');

            assert.equal(util.format(b), txts.join(' '));

            var b = Buffer.alloc(52);
            var txts = [];

            txts.push('<Buffer');
            for (var i = 0; i < 50; i++)
                txts.push('00');
            txts.push('... 2 more bytes>');

            assert.equal(util.format(b), txts.join(' '));
        });

        it("Function", () => {
            assert.equal(util.format(() => { }), '[Function]');

            assert.equal(util.format([
                () => { }
            ]), '[\n  [Function]\n]');

            assert.equal(util.format([
                async () => { }
            ]), '[\n  [AsyncFunction]\n]');

            assert.equal(util.format({
                a: () => { }
            }), '{\n  "a": [Function a]\n}');

            assert.equal(util.format(util.format), "[Function format]");

            function a1() { }
            a1.v = 100;

            assert.equal(util.format(a1), "[Function a1] {\n  \"v\": 100\n}");
        });

        it("Symbol", () => {
            assert.equal(util.format(Symbol()), 'Symbol()');
            assert.equal(util.format(Symbol('debug')), 'Symbol(debug)');
            const o = {};
            o[Symbol('debug')] = 100;
            assert.equal(util.format(o), '{\n  [Symbol(debug)]: 100\n}');
        });

        it("Error", () => {
            var e = new Error;
            assert.equal(util.format(e), e.stack);
        });

        it("%d", () => {
            assert.equal(util.format('%d', 42.0), '42');
            assert.equal(util.format('%d', 42), '42');
            assert.equal(util.format('%s', 42), '42');
            assert.equal(util.format('%j', 42), '42');

            assert.equal(util.format('%d', '42.0'), '42');
            assert.equal(util.format('%d', '42'), '42');
            assert.equal(util.format('%s', '42'), '42');
        });

        it("%j", () => {
            assert.equal(util.format('%j', '42'), '"42"');
        });

        it("formatWithOptions", () => {
            var nested = {
                a: {
                    b: 1
                }
            };

            assert.equal(util.formatWithOptions({
                colors: false,
                depth: 0
            }, '%d %j', 42, nested), '42 {\n  "a": {\n    "b": 1\n  }\n}');

            assert.equal(util.formatWithOptions({
                colors: false,
                depth: 0
            }, 'tail', nested), 'tail {\n  "a": [Object]\n}');
        });

        it("%s", () => {
            assert.equal(util.format('%%s%s', 'foo'), '%sfoo');

            assert.equal(util.format('%s'), '%s');
            assert.equal(util.format('%s', undefined), 'undefined');
            assert.equal(util.format('%s', 'foo'), 'foo');
            assert.equal(util.format('%s:%s'), '%s:%s');
            assert.equal(util.format('%s:%s', undefined), 'undefined:%s');
            assert.equal(util.format('%s:%s', 'foo'), 'foo:%s');
            assert.equal(util.format('%s:%s', 'foo', 'bar'), 'foo:bar');
            assert.equal(util.format('%s:%s', 'foo', 'bar', 'baz'), 'foo:bar baz');
            assert.equal(util.format('%%%s%%', 'hi'), '%hi%');
            assert.equal(util.format('%%%s%%%%', 'hi'), '%hi%%');
        });

        describe("Error", () => {
            it("Error", () => {
                var e = new Error('error');
                assert.equal(util.format(e), e.stack);

                e.a = 100;
                e.b = "foo";

                var o = {
                    a: 100,
                    b: "foo"
                };

                assert.equal(util.format(e), e.stack + " " + util.format(o));
            });

            it("Error with object property", () => {
                var e = new Error('error');
                e.a = {
                    b: 100
                };

                assert.equal(util.format(e), e.stack + " {\n  \"a\": [Object]\n}");
            });

            it("Error with object property in Object", () => {
                var e = new Error('error');
                e.a = {
                    b: 100
                };

                assert.equal(util.format({
                    error: e,
                    b: {
                        a: 100
                    }
                }), "{\n  \"error\": " + e.stack +
                " {\n    \"a\": [Object]\n  },\n  \"b\": {\n    \"a\": 100\n  }\n}");
            });
        });

        it("fix: crash on error.", () => {
            util.format(new mq.Message());
        });

        it("fix: crash on %d.", () => {
            util.format("%d", 2n);
        });
    });

    describe('inspect', () => {
        it('depth', () => {
            assert.equal(util.inspect([[[[[]]]]], {
                colors: false
            }), "[\n  [\n    [\n      [Array]\n    ]\n  ]\n]");
            assert.equal(util.inspect([[[[[]]]]], {
                colors: false,
                depth: 3
            }), "[\n  [\n    [\n      [\n        []\n      ]\n    ]\n  ]\n]");
        });

        it('maxArrayLength', () => {
            assert.equal(util.inspect(["1", "2", "3"], {
                colors: false,
                maxArrayLength: 2
            }), "[\n  \"1\",\n  \"2\",\n  ... 1 more item\n]");
            assert.equal(util.inspect(["1", "2", "3", "4"], {
                colors: false,
                maxArrayLength: 2
            }), "[\n  \"1\",\n  \"2\",\n  ... 2 more items\n]");
            assert.equal(util.inspect(["1", "2", "3", "4"], {
                colors: false,
                maxArrayLength: -1
            }), "[\n  ... 4 more items\n]");
            assert.equal(util.inspect(["1", "2", "3", "4"], {
                colors: false,
            }), "[\n  \"1\",\n  \"2\",\n  \"3\",\n  \"4\"\n]");
        });

        it('maxStringLength', () => {
            assert.equal(util.inspect("1234567890", {
                colors: false,
                maxStringLength: 5
            }), "\"12345\"... 5 more characters");
            assert.equal(util.inspect("1234567890", {
                colors: false,
                maxStringLength: 9
            }), "\"123456789\"... 1 more character");
            assert.equal(util.inspect("1234567890", {
                colors: false,
                maxStringLength: -1
            }), "\"123456789\"... 11 more characters");
            assert.equal(util.inspect("1234567890", {
                colors: false,
            }), "\"1234567890\"");
            assert.equal(util.inspect("测\n试123", {
                colors: false,
                maxStringLength: 4
            }), "\"测\\n试1\"... 2 more characters");
        })

        // `depth: null` removes the nesting limit instead of falling back to the
        // default, so an object deeper than the default is printed in full.
        it('depth: null removes the limit', () => {
            var deep = { a: { b: { c: { d: { e: 1 } } } } };

            assert.ok(util.inspect(deep, { colors: false }).includes('[Object]'),
                'the default depth truncates this object');
            assert.ok(!util.inspect(deep, { colors: false, depth: null }).includes('[Object]'),
                'depth: null must not truncate');

            // the whole chain is printed, innermost value included
            assert.ok(util.inspect(deep, { colors: false, depth: null }).includes('1'));
        });
    });

    describe("table", () => {
        function test_table(data, only, expected) {
            if (arguments.length === 2) {
                expected = only;
                only = undefined;
            }
            var result = util.inspect(data, {
                table: true,
                fields: only
            });
            assert.equal('\n' + result + '\n', expected);
        }

        function test_table1(data, opt, expected) {
            opt.table = true;
            var result = util.inspect(data, opt);
            assert.equal('\n' + result + '\n', expected);
        }

        it("simple value", () => {
            test_table(null, '\nnull\n');
            test_table(undefined, '\nundefined\n');
            test_table(false, '\nfalse\n');
            test_table('hi', '\n"hi"\n');
            test_table(Symbol(), '\nSymbol()\n');
            test_table(util.inspect, '\n[Function inspect]\n');
        });

        it("simple table", () => {
            test_table([1, 2, 3], `
┌─────────┬────────┐
│ (index) │ Values │
├─────────┼────────┤
│    0    │   1    │
│    1    │   2    │
│    2    │   3    │
└─────────┴────────┘
`);

            test_table([Symbol(), 5, [10]], `
┌─────────┬────┬──────────┐
│ (index) │ 0  │  Values  │
├─────────┼────┼──────────┤
│    0    │    │ Symbol() │
│    1    │    │    5     │
│    2    │ 10 │          │
└─────────┴────┴──────────┘
`);

            test_table([null, 5], `
┌─────────┬────────┐
│ (index) │ Values │
├─────────┼────────┤
│    0    │  null  │
│    1    │   5    │
└─────────┴────────┘
`);

            test_table([undefined, 5], `
┌─────────┬───────────┐
│ (index) │  Values   │
├─────────┼───────────┤
│    0    │ undefined │
│    1    │     5     │
└─────────┴───────────┘
`);

            test_table({ a: 1, b: Symbol(), c: [10] }, `
┌─────────┬────┬──────────┐
│ (index) │ 0  │  Values  │
├─────────┼────┼──────────┤
│    a    │    │    1     │
│    b    │    │ Symbol() │
│    c    │ 10 │          │
└─────────┴────┴──────────┘
`);

            test_table({ a: { a: 1, b: 2, c: 3 } }, `
┌─────────┬───┬───┬───┐
│ (index) │ a │ b │ c │
├─────────┼───┼───┼───┤
│    a    │ 1 │ 2 │ 3 │
└─────────┴───┴───┴───┘
`);

            // test_table(new Map([['a', 1], [Symbol(), [2]]]), `
            // ┌───────────────────┬──────────┬────────┐
            // │ (iteration index) │   Key    │ Values │
            // ├───────────────────┼──────────┼────────┤
            // │         0         │   'a'    │   1    │
            // │         1         │ Symbol() │ [ 2 ]  │
            // └───────────────────┴──────────┴────────┘
            // `);

            // test_table(new Set([1, 2, Symbol()]), `
            // ┌───────────────────┬──────────┐
            // │ (iteration index) │  Values  │
            // ├───────────────────┼──────────┤
            // │         0         │    1     │
            // │         1         │    2     │
            // │         2         │ Symbol() │
            // └───────────────────┴──────────┘
            // `);

            // test_table(new Map([[1, 1], [2, 2], [3, 3]]).entries(), `
            // ┌───────────────────┬─────┬────────┐
            // │ (iteration index) │ Key │ Values │
            // ├───────────────────┼─────┼────────┤
            // │         0         │  1  │   1    │
            // │         1         │  2  │   2    │
            // │         2         │  3  │   3    │
            // └───────────────────┴─────┴────────┘
            // `);

            // test_table(new Map([[1, 1], [2, 2], [3, 3]]).values(), `
            // ┌───────────────────┬────────┐
            // │ (iteration index) │ Values │
            // ├───────────────────┼────────┤
            // │         0         │   1    │
            // │         1         │   2    │
            // │         2         │   3    │
            // └───────────────────┴────────┘
            // `);

            // test_table(new Map([[1, 1], [2, 2], [3, 3]]).keys(), `
            // ┌───────────────────┬────────┐
            // │ (iteration index) │ Values │
            // ├───────────────────┼────────┤
            // │         0         │   1    │
            // │         1         │   2    │
            // │         2         │   3    │
            // └───────────────────┴────────┘
            // `);

            // test_table(new Set([1, 2, 3]).values(), `
            // ┌───────────────────┬────────┐
            // │ (iteration index) │ Values │
            // ├───────────────────┼────────┤
            // │         0         │   1    │
            // │         1         │   2    │
            // │         2         │   3    │
            // └───────────────────┴────────┘
            // `);
        });

        it("fields", () => {
            test_table({ a: 1, b: 2 }, ['a'], `
┌─────────┬───┐
│ (index) │ a │
├─────────┼───┤
│    a    │   │
│    b    │   │
└─────────┴───┘
`);

            test_table([{ a: 1, b: 2 }, { a: 3, c: 4 }], ['a'], `
┌─────────┬───┐
│ (index) │ a │
├─────────┼───┤
│    0    │ 1 │
│    1    │ 3 │
└─────────┴───┘
`);

        });

        it("fields", () => {
            test_table({ a: { a: [] } }, `
┌─────────┬────┐
│ (index) │ a  │
├─────────┼────┤
│    a    │ [] │
└─────────┴────┘
`);

            test_table({ a: { a: {} } }, `
┌─────────┬────┐
│ (index) │ a  │
├─────────┼────┤
│    a    │ {} │
└─────────┴────┘
`);
        });

        it("object/array", () => {
            test_table({ a: { a: { a: 1, b: 2, c: 3 } } }, `
┌─────────┬──────────┐
│ (index) │    a     │
├─────────┼──────────┤
│    a    │ [Object] │
└─────────┴──────────┘
`);

            test_table({ a: { x: [1, 2, 3] } }, `
┌─────────┬─────────────┐
│ (index) │      x      │
├─────────┼─────────────┤
│    a    │ [ 1, 2, 3 ] │
└─────────┴─────────────┘
`);

            test_table({ a: { x: [1, 2, 3, 4] } }, `
┌─────────┬──────────────────────────────┐
│ (index) │              x               │
├─────────┼──────────────────────────────┤
│    a    │ [ 1, 2, 3, ... 1 more item ] │
└─────────┴──────────────────────────────┘
`);

            test_table({ a: { x: [1, 2, 3, 4, 5, 6, 7] } }, `
┌─────────┬───────────────────────────────┐
│ (index) │               x               │
├─────────┼───────────────────────────────┤
│    a    │ [ 1, 2, 3, ... 4 more items ] │
└─────────┴───────────────────────────────┘
`);

            test_table({ a: { x: [1, [], {}] } }, `
┌─────────┬───────────────┐
│ (index) │       x       │
├─────────┼───────────────┤
│    a    │ [ 1, [], {} ] │
└─────────┴───────────────┘
`);

            test_table({ a: { x: [{ a: 1 }, [1]] } }, `
┌─────────┬───────────────────────┐
│ (index) │           x           │
├─────────┼───────────────────────┤
│    a    │ [ [Object], [Array] ] │
└─────────┴───────────────────────┘
`);

            test_table({ a: { x: { a: 100 } } }, `
┌─────────┬──────────────┐
│ (index) │      x       │
├─────────┼──────────────┤
│    a    │ { "a": 100 } │
└─────────┴──────────────┘
`);

            test_table({ a: { a: { a: 100, b: [1, 2, 3] }, b: 200 } }, `
┌─────────┬────────────────────────────┬─────┐
│ (index) │             a              │  b  │
├─────────┼────────────────────────────┼─────┤
│    a    │ { "a": 100, "b": [Array] } │ 200 │
└─────────┴────────────────────────────┴─────┘
`);

            test_table({ a: { x: { a: 100, b: 200 } } }, `
┌─────────┬────────────────────────┐
│ (index) │           x            │
├─────────┼────────────────────────┤
│    a    │ { "a": 100, "b": 200 } │
└─────────┴────────────────────────┘
`);

            test_table({ a: { x: { a: 100, b: 200, c: 300 } } }, `
┌─────────┬──────────┐
│ (index) │    x     │
├─────────┼──────────┤
│    a    │ [Object] │
└─────────┴──────────┘
`);

            test_table({ a: { x: Buffer.from([1, 2, 3, 4, 5]) } }, `
┌─────────┬─────────────────────────┐
│ (index) │            x            │
├─────────┼─────────────────────────┤
│    a    │ <Buffer 01 02 03 04 05> │
└─────────┴─────────────────────────┘
`);
        });

        it("field order", () => {
            test_table({ a: [1, 2] }, `
┌─────────┬───┬───┐
│ (index) │ 0 │ 1 │
├─────────┼───┼───┤
│    a    │ 1 │ 2 │
└─────────┴───┴───┘
`);

            test_table({ a: [1, 2, 3, 4, 5], b: 5, c: { e: 5 } }, `
┌─────────┬───┬───┬───┬───┬───┬───┬────────┐
│ (index) │ 0 │ 1 │ 2 │ 3 │ 4 │ e │ Values │
├─────────┼───┼───┼───┼───┼───┼───┼────────┤
│    a    │ 1 │ 2 │ 3 │ 4 │ 5 │   │        │
│    b    │   │   │   │   │   │   │   5    │
│    c    │   │   │   │   │   │ 5 │        │
└─────────┴───┴───┴───┴───┴───┴───┴────────┘
`);
        });

        it("unicode", () => {
            test_table({ foo: '￥', bar: '¥' }, `
┌─────────┬────────┐
│ (index) │ Values │
├─────────┼────────┤
│   foo   │  "￥"  │
│   bar   │  "¥"   │
└─────────┴────────┘
`);

            test_table({ foo: '你好', bar: 'hello' }, `
┌─────────┬─────────┐
│ (index) │ Values  │
├─────────┼─────────┤
│   foo   │ "你好"  │
│   bar   │ "hello" │
└─────────┴─────────┘
`);
        });

        it("encode_string", () => {
            test_table1([1, 2, "asd"], { encode_string: false }, `
┌─────────┬────────┐
│ (index) │ Values │
├─────────┼────────┤
│    0    │   1    │
│    1    │   2    │
│    2    │  asd   │
└─────────┴────────┘
`);

            test_table1([1, 2, ["asd"]], { encode_string: false }, `
┌─────────┬─────┬────────┐
│ (index) │  0  │ Values │
├─────────┼─────┼────────┤
│    0    │     │   1    │
│    1    │     │   2    │
│    2    │ asd │        │
└─────────┴─────┴────────┘
`);
        });

        it("other", () => {
            test_table(new Uint8Array([1, 2, 3]), `
┌─────────┬────────┐
│ (index) │ Values │
├─────────┼────────┤
│    0    │   1    │
│    1    │   2    │
│    2    │   3    │
└─────────┴────────┘
`);

            test_table(Buffer.from([1, 2, 3]), `
┌─────────┬────────┐
│ (index) │ Values │
├─────────┼────────┤
│    0    │   1    │
│    1    │   2    │
│    2    │   3    │
└─────────┴────────┘
`);

            test_table({ a: undefined }, ['x'], `
┌─────────┬───┐
│ (index) │ x │
├─────────┼───┤
│    a    │   │
└─────────┴───┘
`);

            test_table([], `
┌─────────┐
│ (index) │
├─────────┤
└─────────┘
`);

            // test_table(new Map(), `
            // ┌───────────────────┬─────┬────────┐
            // │ (iteration index) │ Key │ Values │
            // ├───────────────────┼─────┼────────┤
            // └───────────────────┴─────┴────────┘
            // `);

            test_table([{ a: 1, b: 'Y' }, { a: 'Z', b: 2 }], `
┌─────────┬─────┬─────┐
│ (index) │  a  │  b  │
├─────────┼─────┼─────┤
│    0    │  1  │ "Y" │
│    1    │ "Z" │  2  │
└─────────┴─────┴─────┘
`);

            {
                const line = '─'.repeat(79);
                const header = `${' '.repeat(37)}name${' '.repeat(40)}`;
                const name = 'very long long long long long long long long long long long ' +
                    'long long long long';
                test_table([{ name }], `
┌─────────┬──${line}──┐
│ (index) │  ${header}│
├─────────┼──${line}──┤
│    0    │ "${name}" │
└─────────┴──${line}──┘
`);
            }
        });
    });

});
