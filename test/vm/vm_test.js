var { describe, it, xit, after } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var vm = require('vm');
var os = require('os');
var fs = require('fs');
var url = require('url');
var path = require('path');
var coroutine = require('coroutine');
var util = require('util');

function modulifyContent(jsonfiedVar) {
    return `module.exports = ${jsonfiedVar}`;
}

describe("vm", () => {
    var sbox;

    after(() => {
        try {
            fs.unlink(path.join(__dirname, "fixtures", "jsc_test.jsc"));
        } catch (e) { }
    });

    it("add", () => {
        var b = {
            a: 1000
        }

        sbox = new vm.SandBox({
            a: 100,
            assert: assert,
            b: b
        }, (name) => {
            if (name == 'c')
                return 300;
        });

        sbox.add('a', new Number(100));
        sbox.add('a', 100);
        sbox.add('coroutine', require('coroutine'));

        sbox.require('./fixtures/t1', __dirname).fun();
        assert.equal(1000, b.a);
    });

    it("has", () => {
        var b = {
            a: 1000
        }

        sbox = new vm.SandBox({
            a: 100,
            assert: assert,
            b: b
        }, (name) => {
            if (name == 'c')
                return 300;
        });

        sbox.add('a', new Number(100));
        sbox.add('coroutine', require('coroutine'));
        assert.equal(true, sbox.has('a'));
        assert.equal(true, sbox.has('coroutine'));
        assert.equal(false, sbox.has('foo'));
    });

    it("addScript", () => {
        var a = sbox.addScript("t1.js", "module.exports = {a : 100};");
        assert.equal(100, a.a);
        assert.equal(100, sbox.require("t1", __dirname).a);

        var b = sbox.addScript("t2.js", "module.exports = {a : require('t1').a};");
        assert.equal(100, b.a);
        assert.equal(100, sbox.require("t2", __dirname).a);
    });

    it("addBuiltinModules", () => {
        sbox = new vm.SandBox();

        assert.equal(false, sbox.has('coroutine'));
        sbox.addBuiltinModules();
        assert.equal(true, sbox.has('coroutine'));
    });

    it("compile & addScript", () => {
        var bin = util.compile("tc1.js", "module.exports = {a : 100};");
        var a = sbox.addScript("tc1.jsc", bin);
        assert.equal(100, a.a);
        assert.equal(100, sbox.require("tc1", __dirname).a);

        var bin1 = util.compile("tc2.js", "module.exports = {a : require('tc1').a};");
        var b = sbox.addScript("tc2.jsc", bin1);
        assert.equal(100, b.a);
        assert.equal(100, sbox.require("tc2", __dirname).a);

        var bin2 = util.compile("tc3.js", "module.exports = function(v) {return v;}");
        var b = sbox.addScript("tc3.jsc", bin2);
        assert.equal(100, b(100));

        var bin3 = util.compile("tc4.js", "\n\n\nmodule.exports = \n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\nfunction() {\nreturn new Error().stack;}");
        var b = sbox.addScript("tc4.jsc", bin3);
        // assert.equal(b().split('\n')[1].trim(), "at module.exports (tc4.js:26:8)");
        assert.equal(b().split('\n')[1].trim(), "at tc4.jsc:26:8");

        var bin5 = util.compile("tc5.js", "\n\n\nmodule.exports = \n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\nfunction func_name () {\nreturn new Error().stack;}");
        var b = sbox.addScript("tc5.jsc", bin5);
        assert.equal(b().split('\n')[1].trim(), "at func_name (tc5.jsc:26:8)");
    });

    it("require json test", () => {
        var a = sbox.require(`./fixtures/custom_ext_json/custom_ext.cjs.json`, __dirname);
        assert.deepEqual({
            "I": "am .cjs.json",
            "a": "1",
            "b": "2"
        }, a);
    });

    it("require jsc", () => {
        var bin = util.compile("jsc_test.js", "module.exports = {a : 100};");
        fs.writeFile(path.join(__dirname, "fixtures", "jsc_test.jsc"), bin);
        var a = sbox.require("./fixtures/jsc_test", __dirname);
        assert.equal(100, a.a);
    });

    xit("require jsc arch test", () => {
        var a = sbox.require(`./fixtures/jsc_test_${os.arch()}`, __dirname);
        assert.equal(100, a.a);
    });

    xit("module", () => {
        sbox = new vm.SandBox({
            assert: assert
        });

        sbox.addScript("t1.js", "assert.equal(module.exports, exports);");
        sbox.addScript("t2.js", "assert.equal(module.require, require);");
    });

    it("callback", () => {
        var b = 200;
        var o = {
            a: 100,
            b: 200
        };

        sbox = new vm.SandBox({
            b: b
        }, (n) => {
            if (n == 'c')
                return 100;
            if (n == 'o')
                return o;
        });

        assert.equal(200, sbox.require("b", __dirname));
        assert.equal(100, sbox.require("c", __dirname));

        var o1 = sbox.require("o", __dirname);
        assert.equal(o, o1);
        // assert.deepEqual(o, o1);
    });

    it("add native object", () => {
        var b = Buffer.alloc(0);

        sbox = new vm.SandBox({
            b: b
        });

        var b1 = sbox.require("b", __dirname);
        assert.equal(b, b1);
    });

    it("add javascript object", () => {
        var b = {
            a: 100,
            b: 200
        };

        sbox = new vm.SandBox({
            b: b
        });

        var b1 = sbox.require("b", __dirname);
        assert.notEqual(b, b1);
        assert.deepEqual(b, b1);
    });

    describe("setModuleCompiler", () => {
        it("ext recognition", () => {
            var sbox = new vm.SandBox({});

            assert.throws(() => {
                sbox.require('./fixtures/custom_ext', __dirname);
            }, { code: 'MODULE_NOT_FOUND' })
            sbox.require('./fixtures/custom_ext.abc', __dirname);

            sbox.setModuleCompiler('.abc', function (buf) { });
            sbox.require('./fixtures/custom_ext', __dirname);
        })

        it("basic", () => {
            var sbox = new vm.SandBox({});

            var testVarValue = 'lalala'

            sbox.setModuleCompiler('.abc', function (buf) {
                return modulifyContent(JSON.stringify(
                    testVarValue
                ));
            });

            var testVar = sbox.require('./fixtures/custom_ext.abc', __dirname);
            assert.equal(testVar, 'lalala');

            assert.throws(() => {
                (new SandBox({})).setModuleCompiler('^abc', function (buf) {
                    return testVarValue;
                });
            }, { name: 'ReferenceError' });
            assert.throws(() => {
                (new SandBox({})).setModuleCompiler('-abc', function (buf) {
                    return testVarValue;
                });
            }, { name: 'ReferenceError' })
        })

        it("requireInfo", () => {
            var sbox = new vm.SandBox({});

            sbox.setModuleCompiler('.abc', function (buf, requireInfo) {
                return modulifyContent(JSON.stringify(
                    requireInfo
                ));
            });

            var expectedRequireInfo = {
                filename: path.resolve(__dirname, './fixtures/custom_ext.abc')
            }

            var testArgs = sbox.require('./fixtures/custom_ext', __dirname);
            assert.deepEqual(testArgs, expectedRequireInfo);
        })

        it("cached require", () => {
            var sbox = new vm.SandBox({});

            var testVarValue = 'I am not increasing:'
            var initialCnt = cnt = 0;
            sbox.setModuleCompiler('.abc', function (buf) {
                var _return = testVarValue + cnt;
                cnt++;

                return modulifyContent(JSON.stringify(
                    _return
                ));
            });
            assert.equal(cnt, initialCnt);

            for (var i = initialCnt; i < 10; i++) {
                var requiredVal = sbox.require('./fixtures/custom_ext', __dirname);
                assert.equal(cnt, initialCnt + 1);
                assert.equal(requiredVal, testVarValue + initialCnt);
            }
        })

        it("re-setModuleCompiler", () => {
            var sbox1 = new vm.SandBox({});
            var sbox2 = new vm.SandBox({});

            var testVarValue = 'miaomiaomiao'

            var t0 = Date.now();
            sbox1.setModuleCompiler('.abc', function (buf) {
                return modulifyContent(JSON.stringify({
                    test: testVarValue + t0
                }));
            });

            var var0;

            var0 = sbox1.require('./fixtures/custom_ext', __dirname);

            assert.deepEqual(var0, {
                test: testVarValue + t0
            })
            assert.equal(JSON.stringify(var0), JSON.stringify({
                test: testVarValue + t0
            }))

            var0 = sbox1.require('./fixtures/custom_ext', __dirname);

            assert.equal(JSON.stringify(var0), JSON.stringify({
                test: testVarValue + t0
            }));
            assert.notEqual(var0, testVarValue);

            var testVar1;

            /*
                #4d04262b-d752-4d18-a9ad-a107cbd05682
    
                module would be cached via its moduleId. so if you really want to re-setModuleCompiler,
                it's better to delete the sandbox and build new one, then re-require all modules.
             */
            sbox1 = new vm.SandBox({})
            sbox1.setModuleCompiler('.abc', function (buf) {
                return modulifyContent(JSON.stringify(
                    testVarValue
                ));
            });
            testVar1 = sbox1.require('./fixtures/custom_ext', __dirname);
            assert.equal(testVar1, testVarValue);

            var t = Date.now();

            var testVar2;
            sbox2.setModuleCompiler('.abc', function (buf) {
                return modulifyContent(JSON.stringify(
                    testVarValue + t
                ));
            });
            testVar2 = sbox2.require('./fixtures/custom_ext.abc', __dirname);
            assert.equal(testVar2, testVarValue + t);
        })

        it("internal extname", () => {
            assert.throws(() => {
                (new vm.SandBox({})).setModuleCompiler('.js', () => undefined);
            }, { number: 20011 });
            assert.throws(() => {
                (new vm.SandBox({})).setModuleCompiler('.jsc', () => undefined);
            }, { number: 20011 });
            assert.throws(() => {
                (new vm.SandBox({})).setModuleCompiler('.json', () => undefined);
            }, { number: 20011 });
            assert.throws(() => {
                (new vm.SandBox({})).setModuleCompiler('.wasm', () => undefined);
            }, { number: 20011 });

            (new vm.SandBox({})).setModuleCompiler('.ts', () => undefined);
        })

        xit("binary", () => {
            var sbox = new vm.SandBox({});
            sbox.setModuleCompiler('.png', (buf) => {
                return modulifyContent(JSON.stringify(
                    buf.toString('base64')
                ));
            });

            var image1Base64 = sbox.require('./fixtures/custom_ext.png', __dirname);
            var image1 = gd.load(Buffer.from(image1Base64, 'base64'));
            var imageBuf1 = image1.getData(gd.PNG, 1);

            var image2 = gd.load(
                path.resolve(__dirname, './fixtures/custom_ext.png')
            );
            var imageBuf2 = image2.getData(gd.PNG, 1);

            assert.equal(imageBuf1.toString('base64'), imageBuf2.toString('base64'))

            sbox.setModuleCompiler('.error', (base64Str) => {
                nonExistedValue = nonExistedValue1
                gd.load(base64Str);
                return nonExistedValue;
            })

            // not exercised
            assert.throws(() => {
                sbox.require('./fixtures/custom_ext.error, __dirname')
            })
        });

        it("repetitive extname, double first", () => {
            var sbox = new vm.SandBox({});
            sbox.setModuleCompiler('.double.double', buf => buf.toString());

            assert.deepEqual(sbox.require('./fixtures/custom_ext', __dirname), {
                I: 'am .double.double',
                a: 1,
                b: 2
            });

            sbox.setModuleCompiler('.double', buf => buf.toString());
            assert.deepEqual(sbox.require('./fixtures/custom_ext', __dirname), {
                I: 'am .double.double',
                a: 1,
                b: 2
            });
        });

        it("repetitive extname, single first", () => {
            var sbox = new vm.SandBox({});
            sbox.setModuleCompiler('.double', buf => buf.toString());

            assert.deepEqual(sbox.require('./fixtures/custom_ext', __dirname), {
                I: 'am .double',
                a: 1,
                b: 2
            });

            sbox.setModuleCompiler('.double.double', buf => buf.toString());
            assert.deepEqual(sbox.require('./fixtures/custom_ext', __dirname), {
                I: 'am .double',
                a: 1,
                b: 2
            });
        });
        /**
         * SUMMARY: if repetitive extname(e.g. `.treble`/`.treble.treble`/`.treble.treble.treble`) set,
         * the one set previously was found earlier than the other, just like case above.
         * 
         * That is, if '.treble' is registerd to SandBox earlier than '.treble.treble', when resolving moduleId
         * './filename', SandBox try to found `./filename.treble` firstly, then(if not found) found `./filename.treble.treble`
         * 
         * On the other hand, multiple-dot extname with **post internal extname** makes NO sense.
         * 
         * **NOTICE**: '.js', '.json', '.jsc' is pre-registered internally, so it's in vain to register one
         * extname like '.esm.js' or '.amd.js', though you did like that, SandBox would never found './filename.cjs.js' 
         * by `require('./filename')`, it's walkmap of resolution is like that:
         *  ---START---> ./filename/package.json ?
         *      - 'main' in ./filename/package.json ?
         *          - file specified by 'main' existed ?
         *  ---NOT---> ./filename.js ?
         *  ---NOT---> ./filename.jsc ?
         *  ---NOT---> ./filename.json ?
         *  <del>---NOT---> ./filename.cjs.js</del>
         * 
         * It's never try to found './filename' + '.cjs.js'!
         * 
         * But SandBox could find './filename.cjs.js' by `require('./filename.cjs')`. So just set compiler for
         * extname without the post internal extname, such as 
         * 
         *  - .php
         *  - .vue
         *  - .jsx
         *  - .md
         *  - .vue
         *  ...
         */

        it("ext with internal extname", () => {
            /**
             * never write code in you real project like below --- it's bad practice
             */
            var sbox = new vm.SandBox({});
            sbox.setModuleCompiler('.cjs.js', buf => buf.toString());

            assert.throws(() => {
                sbox.require('./fixtures/custom_ext_js/custom_ext', __dirname)
            }, { code: 'MODULE_NOT_FOUND' });

            sbox.setModuleCompiler('.cjs.json', buf => buf.toString());
            assert.throws(() => {
                sbox.require('./fixtures/custom_ext_json/custom_ext', __dirname)
            }, { code: 'MODULE_NOT_FOUND' });
        });
    });

    it("clone", () => {
        sbox = new vm.SandBox({
            a: 100,
            b: 200
        });
        assert.equal(sbox.require("a", __dirname), 100);

        var sb1 = sbox.clone();
        assert.equal(sb1.require("a", __dirname), 100);

        sb1.add("c", 300);
        assert.equal(sb1.require("c", __dirname), 300);

        assert.throws(() => {
            sbox.require("c", __dirname);
        }, { code: 'MODULE_NOT_FOUND' });
    });

    xit('refresh', () => {
        var sbox = new vm.SandBox({});

        var test = sbox.require('./fixtures/test_refresh', __dirname);
        assert.deepEqual(test.test(), {
            "n": 101,
            "module.n": 101,
            "require.n": 101,
            "exports.n": 101
        });

        assert.deepEqual(test.test(), {
            "n": 102,
            "module.n": 102,
            "require.n": 102,
            "exports.n": 102
        });

        sbox.refresh();

        test = sbox.require('./fixtures/test_refresh', __dirname);
        assert.deepEqual(test.test(), {
            "n": 101,
            "module.n": 101,
            "require.n": 101,
            "exports.n": 101
        });

        var data = sbox.require('./fixtures/data', __dirname);
        assert.deepEqual(data, {
            "a": 100,
            "b": 200
        });

        data.c = 300;
        data = sbox.require('./fixtures/data', __dirname);
        assert.deepEqual(data, {
            "a": 100,
            "b": 200,
            "c": 300
        });

        sbox.refresh();

        data = sbox.require('./fixtures/data', __dirname);
        assert.deepEqual(data, {
            "a": 100,
            "b": 200
        });

        data.c = 300;

        sbox.refresh();

        data = sbox.require('./fixtures/data', __dirname);
        assert.deepEqual(data, {
            "a": 100,
            "b": 200
        });
    });

    xit('gc of refresh', () => {
        var sbox = new vm.SandBox({});

        test_util.gc();
        var no1 = test_util.countObject('Buffer');

        var test = sbox.require('./fixtures/test_refresh1', __dirname);

        test_util.gc();
        assert.equal(test_util.countObject('Buffer'), no1 + 1);

        test = undefined;
        sbox.refresh();

        test_util.gc();
        assert.equal(test_util.countObject('Buffer'), no1);

        test = sbox.require('./fixtures/test_refresh1', __dirname);

        test_util.gc();
        assert.equal(test_util.countObject('Buffer'), no1 + 1);
    });

    describe("standalone global", () => {
        it("get/set", () => {
            function _t() { }
            var o = {
                var1: 100,
                func: _t
            };
            var sbox1 = new vm.SandBox({}, o);
            assert.equal(sbox1.global, o);

            sbox1.require('./fixtures/hack_global', __dirname);
            sbox1.run(path.join(__dirname, 'fixtures', 'hack_global_1'));
            var a = sbox1.addScript("t1.js", "global.var2 = 200;module.exports={var1:var1,var2:var2,var3:var3,var4:var4};");

            assert.equal(a.var1, 100);
            assert.equal(a.var2, 200);
            assert.equal(a.var3, 300);
            assert.equal(a.var4, 400);

            assert.equal(sbox1.global.var1, 100);
            assert.equal(sbox1.global.var2, 200);
            assert.equal(sbox1.global.var3, 300);
            assert.equal(sbox1.global.var4, 400);
            assert.equal(sbox1.global.func, _t);
            assert.isUndefined(sbox1.global.console);

            assert.isUndefined(global.var1);
            assert.isUndefined(global.var2);
            assert.isUndefined(global.var3);
            assert.isUndefined(global.var4);
        });

        it("delete", () => {
            var o = {
                var1: 100
            };
            var sbox1 = new vm.SandBox({}, o);
            sbox1.addScript("t1.js", "delete global.var1");

            assert.isUndefined(sbox1.global.var1);
        });

        it("enumerable", () => {
            var o = {
                var1: 100
            };
            var sbox1 = new vm.SandBox({}, o);
            var a = sbox1.addScript("t1.js", "var o = {}; for(var k in global) {o[k] = global[k];} module.exports = o;");
            assert.equal(a.var1, 100);
        });

        it("getOwnPropertyDescriptor", () => {
            var o = {
                var1: 100
            };
            var sbox1 = new vm.SandBox({}, o);
            var a = sbox1.addScript("t1.js", "module.exports = Object.getOwnPropertyDescriptor(global, 'var1');");
            assert.deepEqual(a, {
                "value": 100,
                "writable": true,
                "enumerable": true,
                "configurable": true
            });
        });

        it("defineProperty", () => {
            var o = {
                var1: 100
            };
            var sbox1 = new vm.SandBox({}, o);
            sbox1.addScript("t1.js", `Object.defineProperty(global, 'var2', {value: 200})`);
            assert.equal(o.var2, 200);
        });

        it("console", () => {
            var o = {
                var1: 100
            };
            var sbox1 = new vm.SandBox({}, o);
            var a = sbox1.addScript("t1.js", "try{exports.console = !!console;}catch(e){}");

            assert.isUndefined(a.console);

            var o = {
                console: console,
                var1: 100
            };
            var sbox1 = new vm.SandBox({}, o);
            var a = sbox1.addScript("t1.js", "try{exports.console = !!console;}catch(e){}");

            assert.isTrue(a.console);
        });

        it("standalone global obj type error", () => {
            var sbox1 = new vm.SandBox({}, {
                mq: require('mq')
            });

            sbox1.addScript("t1.js", "new mq.Routing({});");
        });
    });

    it("modules(dict)", () => {
        function get_modules(sbox) {
            var mods = sbox.modules;

            // 整改后 require('buffer') 是 node 形态的模块对象（{ Buffer, SlowBuffer, … }），
            // 不再是类本身；这里兼容两种形态：取 .Buffer 或值本身参
            // 见 plans/buffer-node-compat-remediation-plan.md R12
            ["buffer", "node:buffer", "fibjs:buffer"].forEach((m) => {
                var v = mods[m];
                assert.equal(typeof v, "object", m);
                assert.equal(typeof v.Buffer, "function", m);
                assert.equal(v.Buffer, Buffer, m);
            });
            delete mods["buffer"];
            delete mods["node:buffer"];
            delete mods["fibjs:buffer"];

            delete mods["module"];
            delete mods["node:module"];
            delete mods["fibjs:module"];

            return mods;
        }

        function assertSrcWithTarget(mods) {
            var sbox = new vm.SandBox(mods);
            assert.deepEqual(mods, get_modules(sbox));
        }

        var modList = [];

        modList[0] = {
            b: {
                a: 100,
                b: 200
            }
        };
        modList[1] = {};
        modList[2] = {
            Function,
            Object,
            Array,
            String,
            Boolean
        };
        modList[3] = {
            a: new Map(),
            b: new Set(),
            c: new Array(),
            d: new Object()
        };
        modList[4] = {
            a: undefined,
            b: null
        };
        modList[5] = {
            a: Symbol(Date.now())
        };
        modList[6] = {
            a: 1,
            b: -1,
            c: Infinity,
            d: -Infinity,
            e: 0,
            d: +0,
            f: -0
        };
        modList[7] = {
            a: true,
            b: false
        };
        modList[8] = {
            http: require('http'),
            util: require('util')
        };

        modList.forEach(mod => assertSrcWithTarget(mod))

        var sbox = new vm.SandBox(modList[0])
        assert.deepEqual(modList[0], get_modules(sbox));
        sbox.add('123', {})
        assert.deepEqual({
            123: {},
            ...modList[0]
        }, get_modules(sbox));
        sbox.addScript('123.js', "exports.__456 = {abc: 123}")
        assert.deepEqual({
            123: {},
            '123.js': {
                __456: {
                    abc: 123
                },
            },
            ...modList[0]
        }, get_modules(sbox))
    });

    it("createContext", () => {
        const o = {
            a: 100,
            b: 200
        };

        assert.isFalse(vm.isContext(o));
        const ctx = vm.createContext(o);
        assert.isTrue(vm.isContext(o));

        assert.equal(ctx, o);

        const ctx1 = vm.createContext(o);
        assert.equal(ctx1, o);
    });

    describe("Script", () => {
        it("compile", () => {
            var s = new vm.Script("console.log(100);");
        });

        it("compile error", () => {
            try {
                new vm.Script("console.log((100);");
            } catch (e) {
                assert.equal(e.message, "missing ) after argument list");
            }
        });

        describe("runInThisContext", () => {
            it("share context from global", () => {
                global.a = 100;
                const s = new vm.Script("a = 200;");
                const v = s.runInThisContext();
                assert.equal(v, 200);
                assert.equal(global.a, 200);
            });

            it("filename", () => {
                delete global.a;
                const s = new vm.Script("a++;", {
                    filename: "test.js"
                });

                try {
                    s.runInThisContext();
                } catch (e) {
                    assert.isTrue(e.stack.indexOf("test.js:1:1") > 0);
                }
            });

            it("offset", () => {
                delete global.a;
                const s = new vm.Script("a++;", {
                    filename: "test.js",
                    columnOffset: 10,
                    lineOffset: 10
                });

                try {
                    s.runInThisContext();
                } catch (e) {
                    assert.isTrue(e.stack.indexOf("test.js:11:11") > 0);
                }
            });

            it("timeout", () => {
                const s = new vm.Script("while(true);");

                assert.throws(() => {
                    s.runInThisContext({
                        timeout: 100
                    });
                }, { number: 20021 });
            });
        });

        it("runInContext", () => {
            const o = {
                a: 100,
                b: 200
            };
            const ctx = vm.createContext(o);
            global.a = 100;
            const s = new vm.Script("a = 200;");
            const v = s.runInContext(ctx);
            assert.equal(v, 200);
            assert.equal(o.a, 200);
            assert.equal(global.a, 100);
        });

        it("runInContext rejects a context that is not a context", () => {
            // the object alternative reports the invalid parameter type
            assert.throws(() => vm.runInContext("1 + 1", {}), { number: 20003 });
        });

        it("runInThisContext takes a file name or an options object", () => {
            assert.strictEqual(vm.runInThisContext("1 + 1", "union.js"), 2);
            assert.strictEqual(vm.runInThisContext("1 + 1", { filename: "union.js" }), 2);
        });

        it("runInContext and runInNewContext take a file name or an options object", () => {
            const ctx = vm.createContext({ a: 1 });

            assert.strictEqual(vm.runInContext("a + 1", ctx, "union-ctx.js"), 2);
            assert.strictEqual(vm.runInContext("a + 1", ctx, { filename: "union-ctx.js" }), 2);
            assert.strictEqual(vm.runInNewContext("a + 1", { a: 2 }, "union-new.js"), 3);
            assert.strictEqual(vm.runInNewContext("a + 1", { a: 2 }, { filename: "union-new.js" }), 3);
        });

        it("rejects a running option that is neither an object nor a file name", () => {
            const ctx = vm.createContext({});

            [123, [1], true].forEach((opts) => {
                assert.throws(() => vm.runInContext("1", ctx, opts), { number: 20005 });
                assert.throws(() => vm.runInNewContext("1", {}, opts), { number: 20005 });
                assert.throws(() => vm.runInThisContext("1", opts), { number: 20005 });
            });
        });

        it("runInNewContext", () => {
            const o = {
                a: 100,
                b: 200
            };
            global.a = 100;
            const s = new vm.Script("a = 200;");
            const v = s.runInNewContext(o);
            assert.equal(v, 200);
            assert.equal(o.a, 200);
            assert.equal(global.a, 100);
        });

        it("runInContext after runInNewContext", () => {
            const o = {
                a: 100,
                b: 200
            };
            const s = new vm.Script("a += 200;");
            const v = s.runInNewContext(o);
            assert.equal(v, 300);
            assert.equal(o.a, 300);

            const v1 = s.runInContext(o);
            assert.equal(v1, 500);
            assert.equal(o.a, 500);
        });
    });

    xit("require.cache", () => {
        assert.isObject(require.cache);
    });

    xit("block function return", () => {
        sbox = new vm.SandBox({});
        // (xit) not exercised
        assert.throws(() => {
            sbox.addScript("t1.js", "return 100;");
        });
    });

    it("Garbage Collection", () => {
        sbox = undefined;

        test_util.gc();
        var no1 = test_util.countObject('Event');

        sbox = new vm.SandBox({ coroutine });
        assert.equal(no1, test_util.countObject('Event'));

        var a = sbox.addScript("t1.js", `const coroutine = require('coroutine'); module.exports = {a : new coroutine.Event()};`);
        test_util.gc();
        assert.equal(no1 + 1, test_util.countObject('Event'));

        sbox = undefined;

        test_util.gc();
        assert.equal(no1 + 1, test_util.countObject('Event'));

        a = undefined;

        test_util.gc();
        assert.equal(no1, test_util.countObject('Event'));
    });

    it("Garbage Collection 1", () => {
        test_util.gc();
        var no1 = test_util.countObject('Event');

        var a = {
            b: new vm.SandBox({ coroutine }).addScript('b.js', "const coroutine = require('coroutine'); module.exports = new coroutine.Event()")
        };
        test_util.gc();
        assert.equal(no1 + 1, test_util.countObject('Event'));

        a = undefined;
        test_util.gc();

        assert.equal(no1, test_util.countObject('Event'));
    });

    describe("require('module')", () => {
        it('basic usage', () => {
            var module = require('module');

            var require1 = module.createRequire(__filename);

            const module1 = require1('module');

            assert.equal(module, module1);
        });

        it('createRequire', () => {
            var module = require('module');

            var require1 = module.createRequire(path.join(__dirname, 'fixtures/custom_ext_js/test.js'));

            assert.deepEqual(require1('./custom_ext.cjs.js'), {
                "I": "am .cjs.js",
                "a": 1,
                "b": 2
            });
        });

        it('createRequire in SandBox', () => {
            var sbox = new vm.SandBox({
                test_module: {
                    a: 100
                }
            });

            var a = sbox.addScript("t1.js", "var module1 = require('module'); var require1 = module1.createRequire(__filename); module.exports = require1('test_module');");
            assert.deepEqual(a, {
                a: 100
            });
        });

        it('createRequire(url)', () => {
            var module = require('module');

            var require1 = module.createRequire(url.pathToFileURL(path.join(__dirname, 'fixtures/custom_ext_js/test.js')));

            assert.deepEqual(require1('./custom_ext.cjs.js'), {
                "I": "am .cjs.js",
                "a": 1,
                "b": 2
            });
        });

        it('createRequire.resolve', () => {
            var module = require('module');

            var require1 = module.createRequire(path.join(__dirname, 'fixtures/custom_ext_js/test.js'));

            assert.equal(typeof require1.resolve, 'function');
            assert.equal(require1.resolve('./custom_ext.cjs.js'),
                path.join(__dirname, 'fixtures', 'custom_ext_js', 'custom_ext.cjs.js'));
            assert.equal(require1.resolve('path'), 'path');
        });
    });

    describe(`all builtin modules aliases with prefix fibjs: / node:`, () => {
        const builtins = require('util').buildInfo().builtins;

        builtins.forEach((mod) => {
            it(`topLevel: could require('${mod}'), could require('fibjs:${mod}'), could require('node:${mod}')`, () => {
                var m = require(mod);
                assert.equal(require(`fibjs:${mod}`), m);
                assert.equal(require(`node:${mod}`), m);
            });

            it(`Sandbox: could require('${mod}'), could require('fibjs:${mod}'), could require('node:${mod}')`, () => {
                const sandbox = new vm.SandBox({});
                sandbox.addBuiltinModules();

                var m = sandbox.require(mod, __dirname);
                assert.equal(sandbox.require(`fibjs:${mod}`, __dirname), m);
                assert.equal(sandbox.require(`node:${mod}`, __dirname), m);
            });

            if (require(mod).promises) {
                it(`topLevel: could require('fibjs:${mod}/promises'), require('node:${mod}/promises')`, () => {
                    var m = require(mod);
                    assert.equal(require(`${mod}/promises`), m.promises);
                    assert.equal(require(`fibjs:${mod}/promises`), m.promises);
                    assert.equal(require(`node:${mod}/promises`), m.promises);
                });

                it(`Sandbox: could require('fibjs:${mod}/promises'), require('node:${mod}/promises')`, () => {
                    const sandbox = new vm.SandBox({});
                    sandbox.addBuiltinModules();

                    var m = sandbox.require(mod, __dirname);
                    assert.equal(sandbox.require(`${mod}/promises`, __dirname), m.promises);
                    assert.equal(sandbox.require(`fibjs:${mod}/promises`, __dirname), m.promises);
                    assert.equal(sandbox.require(`node:${mod}/promises`, __dirname), m.promises);
                });
            }
        });
    });
});

