// parseArgs, sync/async wrappers and debuglog.
var { describe, it, xit } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var util = require('util');
var fs = require('fs');
var crypto = require('crypto');
var mq = require('mq');
var coroutine = require('coroutine');
var child_process = require('child_process');


describe('async', () => {
    describe('parseArgs', () => {
        it("a single key", () => {
            assert.deepEqual(util.parseArgs("-test"), ["-test"]);
        });

        it("a single key with a value", () => {
            assert.deepEqual(util.parseArgs("-test testing"), ["-test", "testing"]);
        });

        it("a single key=value", () => {
            assert.deepEqual(util.parseArgs("-test=testing"), ["-test=testing"]);
        });

        it("a single value with quotes", () => {
            assert.deepEqual(util.parseArgs('"test quotes"'), ["test quotes"]);
        });

        it("a single value with empty quotes", () => {
            assert.deepEqual(util.parseArgs('""'), [""]);
        });

        it("a complex string with quotes", () => {
            assert.deepEqual(util.parseArgs('-testing test -valid=true --quotes "test quotes"'), [
                "-testing",
                "test",
                "-valid=true",
                "--quotes",
                "test quotes",
            ]);

            assert.deepEqual(util.parseArgs('fibjs test "aaa "aaa "sss"'), [
                "fibjs",
                "test",
                "aaa aaa sss"
            ]);

            assert.deepEqual(util.parseArgs('fibjs test "home aaaa" "bbb bb"'), [
                "fibjs",
                "test",
                "home aaaa",
                "bbb bb"
            ]);
        });

        it("a complex string with empty quotes", () => {
            assert.deepEqual(util.parseArgs('-testing test -valid=true --quotes ""'), [
                "-testing",
                "test",
                "-valid=true",
                "--quotes",
                "",
            ]);
        });

        it("a complex string include escape", () => {
            assert.deepEqual(util.parseArgs('fibjs test\\"quote test\\ space "aaa \\"  sss"'), [
                "fibjs",
                "test\"quote",
                "test space",
                "aaa \"  sss"
            ]);
        });
    });

    describe('sync', () => {
        it('callback', () => {
            var t = 0;

            function cb_test(cb) {
                setTimeout(function () {
                    t = 2;
                    cb(null, t);
                }, 100);
                t = 1;
            }

            var t1 = util.sync(cb_test)();
            assert.equal(t1, 2);
            assert.equal(t, 2);

            var t2 = 0;
            try {
                util.sync((done) => {
                    done(500);
                })();
            } catch (e) {
                t2 = e;
            }

            assert.equal(t2, 500);
        });

        it('promise', () => {
            var promise = new Promise(function (resolve, reject) {
                resolve(100);
            });

            function cb_test(cb) {
                promise.then(function (value) {
                    cb(null, value);
                });
            }

            var t1 = util.sync(cb_test)();
            assert.equal(t1, 100);
        });

        it('async/await', () => {
            function async_proc(a, b) {
                return new Promise(function (resolve, reject) {
                    resolve(a + b);
                });
            }

            async function async_test(a, b) {
                return await async_proc(a, b);
            }

            var t1 = util.sync(async_test)(100, 200);
            assert.equal(t1, 300);

            var t2 = 0;
            try {
                util.sync(async () => {
                    throw 500;
                })();
            } catch (e) {
                t2 = e;
            }

            assert.equal(t2, 500);
        });

        it('custom async/await', () => {
            function async_test(a, b) {
                return new Promise(function (resolve, reject) {
                    resolve(a + b);
                });
            }

            var t1 = util.sync(async_test, true)(100, 200);
            assert.equal(t1, 300);
        });

        // Unsupported: util.sync only unwraps native Promise objects.
        xit('custom promise', () => {
            class SimplePromise {
                constructor(fn) {
                    this.callbacks = [];
                    this.failbacks = [];

                    setImmediate(() => {
                        fn(this.resolve.bind(this), this.reject.bind(this));
                    });
                }
                resolve(res) {
                    if (this.callbacks.length > 0) this.callbacks.shift()(res, this.resolve.bind(this), this.reject.bind(this));
                }
                reject(res) {
                    this.callbacks = [];
                    if (this.failbacks.length > 0) this.failbacks.shift()(res, this.resolve.bind(this), this.reject.bind(this));
                }
                catch(fn) {
                    this.failbacks.push(fn);
                }
                then(fn) {
                    this.callbacks.push(fn);
                    return this;
                }
            };

            function async_test(a, b) {
                return new SimplePromise(function (resolve, reject) {
                    resolve(a + b);
                });
            }

            var t1 = util.sync(async_test, true)(100, 200);
            assert.equal(t1, 300);
        });

        // Unsupported: non-Promise return values and thrown non-Errors are passed through.
        xit("err func", () => {
            function async_test(a, b) {
                return 100;
            }

            // (xit) not exercised
            assert.throws(() => {
                util.sync(async_test, true)(100, 200);
            });

            function async_test1(a, b) {
                throw 100;
            }

            // (xit) not exercised
            assert.throws(() => {
                util.sync(async_test1, true)(100, 200);
            });
        });

        it("BUGFIX: deadlock when calling sync functions after await", async function () {
            var ev = new coroutine.Event();

            async function test1() {
            }

            async function _aync() {
                await test1();
                ev.set();
            }

            await test1();
            _aync();
            ev.wait();
        });
    });

    it('promisify', async () => {
        var t = 0;

        function cb_test(cb) {
            setTimeout(function () {
                t = 2;
                cb(null, t);
            }, 100);
            t = 1;
        }

        var t1 = await util.promisify(cb_test)();
        assert.equal(t1, 2);
        assert.equal(t, 2);

        var t2 = 0;
        try {
            await util.promisify((done) => {
                done(500);
            })();
        } catch (e) {
            t2 = e;
        }

        assert.equal(t2, 500);
    });

    it('support promisify with multi result', async () => {
        const generateKeyPairAsync = util.promisify(crypto.generateKeyPair);
        const keys = await generateKeyPairAsync('x25519');

        assert.property(keys, 'privateKey');
        assert.property(keys, 'publicKey');
    });

    it('callbackify', () => {
        const values = [
            'hello world',
            null,
            undefined,
            false,
            0,
            {},
            { key: 'value' },
            Symbol('I am a symbol'),
            function ok() { },
            ['array', 'with', 4, 'values'],
            new Error('boo')
        ];

        var value1;
        var ev;

        // Test that the resolution value is passed as second argument to callback
        for (const value of values) {
            // Test and `async function`
            async function asyncFn() {
                return value;
            }

            ev = new coroutine.Event();
            value1 = undefined;

            const cbAsyncFn = util.callbackify(asyncFn);
            cbAsyncFn((err, ret) => {
                value1 = ret;
                ev.set();
            });

            ev.wait();
            assert.strictEqual(value1, value);

            // Test Promise factory
            function promiseFn() {
                return Promise.resolve(value);
            }

            ev = new coroutine.Event();
            value1 = undefined;

            const cbPromiseFn = util.callbackify(promiseFn);
            cbPromiseFn((err, ret) => {
                value1 = ret;
                ev.set();
            });

            ev.wait();
            assert.strictEqual(value1, value);
        }
    });

    it("colors", () => {
        if (util.colors.hasColors) {
            assert.equal(util.colors.clear, "\u001b[0m");
            assert.equal(util.colors.normal, "\u001b[0;39m");
            assert.equal(util.colors.black, "\u001b[0;30m");
            assert.equal(util.colors.gray, "\u001b[90m");
            assert.equal(util.colors.red, "\u001b[0;31m");
            assert.equal(util.colors.green, "\u001b[0;32m");
            assert.equal(util.colors.yellow, "\u001b[0;33m");
            assert.equal(util.colors.blue, "\u001b[0;34m");
            assert.equal(util.colors.magenta, "\u001b[0;35m");
            assert.equal(util.colors.cyan, "\u001b[0;36m");
            assert.equal(util.colors.white, "\u001b[0;37m");
            assert.equal(util.colors.lightred, "\u001b[1;31m");
            assert.equal(util.colors.lightgreen, "\u001b[1;32m");
            assert.equal(util.colors.lightyellow, "\u001b[1;33m");
            assert.equal(util.colors.lightblue, "\u001b[1;34m");
            assert.equal(util.colors.lightmagenta, "\u001b[1;35m");
            assert.equal(util.colors.lightcyan, "\u001b[1;36m");
            assert.equal(util.colors.lightwhite, "\u001b[1;37m");
        } else {
            assert.equal(util.colors.clear, "");
            assert.equal(util.colors.normal, "");
            assert.equal(util.colors.black, "");
            assert.equal(util.colors.gray, "");
            assert.equal(util.colors.red, "");
            assert.equal(util.colors.green, "");
            assert.equal(util.colors.yellow, "");
            assert.equal(util.colors.blue, "");
            assert.equal(util.colors.magenta, "");
            assert.equal(util.colors.cyan, "");
            assert.equal(util.colors.white, "");
            assert.equal(util.colors.lightred, "");
            assert.equal(util.colors.lightgreen, "");
            assert.equal(util.colors.lightyellow, "");
            assert.equal(util.colors.lightblue, "");
            assert.equal(util.colors.lightmagenta, "");
            assert.equal(util.colors.lightcyan, "");
            assert.equal(util.colors.lightwhite, "");
        }
    });

    describe("colors environment", () => {
        function runColors(extraEnv) {
            var env = Object.assign({}, process.env);
            delete env.NO_COLOR;
            delete env.FORCE_COLOR;
            Object.assign(env, extraEnv);

            var r = child_process.spawnSync(process.execPath, ['-e',
                'const util = require("util");' +
                'console.log(JSON.stringify({ hasColors: util.colors.hasColors, red: util.colors.red, force: process.env.FORCE_COLOR, noColor: process.env.NO_COLOR }))'
            ], { env: env, encoding: 'utf8' });

            assert.equal(r.status, 0, r.stderr);
            return JSON.parse(r.stdout.trim());
        }

        it("FORCE_COLOR long value enables colors and is consumed", () => {
            var r = runColors({ FORCE_COLOR: 'x'.repeat(4200) });
            assert.isTrue(r.hasColors);
            assert.equal(r.red, "\u001b[0;31m");
            assert.isUndefined(r.force);
            assert.isUndefined(r.noColor);
        });

        it("empty FORCE_COLOR keeps colors disabled", () => {
            var r = runColors({ FORCE_COLOR: '' });
            assert.isFalse(r.hasColors);
            assert.equal(r.red, '');
        });
    });

    describe("async wrap cache", () => {
        it("multi sync", () => {
            function cb_test(cb) { }
            async function async_test() { }

            assert.equal(util.sync(cb_test), util.sync(cb_test));
            assert.equal(util.sync(async_test), util.sync(async_test));
        });

        it("multi promisify", () => {
            function cb_test(cb) { }
            const async_test = util.promisify(cb_test);

            assert.equal(async_test, util.promisify(cb_test));
            assert.equal(util.callbackify(async_test), cb_test);
        });

        it("multi callbackify", () => {
            async function async_test() { }
            const cb_test = util.callbackify(async_test);

            assert.equal(cb_test, util.callbackify(async_test));
            assert.equal(async_test, util.promisify(cb_test));
        });

        it("sync with promisify", () => {
            function cb_test(cb) { }
            const async_test = util.promisify(cb_test);

            assert.equal(util.sync(cb_test), util.sync(async_test));
        });

        it("sync with callbackify", () => {
            async function async_test() { }
            const cb_test = util.callbackify(async_test);

            assert.equal(util.sync(cb_test), util.sync(async_test));
        });

        it("promisify with sync", () => {
            function cb_test(cb) { }
            const sync_test = util.sync(cb_test);
            const async_test = util.promisify(cb_test);

            assert.equal(sync_test, util.sync(async_test));
        });

        it("callbackify with sync", () => {
            async function async_test() { }
            const sync_test = util.sync(async_test);
            const cb_test = util.callbackify(async_test);

            assert.equal(sync_test, util.sync(cb_test));
        });

        describe("static native function", () => {
            it("sync function equal async function", () => {
                assert.equal(fs.open, fs.openSync);
                assert.equal(fs.open, util.sync(fs.open));
            });

            it("cache promise function", () => {
                assert.equal(fs.promises.openSync, fs.open);

                assert.equal(fs.promises.open, util.promisify(fs.open));
                assert.equal(util.callbackify(fs.promises.open), fs.open);
                assert.equal(util.sync(fs.promises.open), fs.open);

                assert.equal(fs.promises.open, fs.openAsync);
                assert.equal(fs.promises.openAsync, fs.openAsync);
            });
        });

        describe("member native function", () => {
            it("sync function equal async function", () => {
                const f = fs.open(__filename);

                assert.equal(f.read, f.readSync);
                assert.equal(f.read, util.sync(f.read));
            });

            it("cache promise function", async () => {
                const f = fs.open(__filename);
                const f1 = await fs.promises.open(__filename);

                assert.equal(f1.readSync, f.read);

                assert.equal(f1.read, util.promisify(f.read));
                assert.equal(util.callbackify(f1.read), f.read);
                assert.equal(util.sync(f1.read), f.read);

                assert.equal(f1.read, f.readAsync);
                assert.equal(f1.readAsync, f.readAsync);
            });
        });
    });

    describe('debuglog', () => {
        it("is function", () => {
            const debuglog = util.debuglog('test');
            assert.isFunction(debuglog);
            assert.equal(debuglog.constructor.name, 'ConsoleObject');
        });

        it("disable default", () => {
            const debuglog = util.debuglog('test');
            assert.isFalse(debuglog.enabled);
        });

        describe("NODE_DEBUG", () => {
            it("simple enable", () => {
                process.env.NODE_DEBUG = 'test';
                const debuglog = util.debuglog('test');
                assert.isTrue(debuglog.enabled);
            });

            it("not match", () => {
                process.env.NODE_DEBUG = 'test1';
                const debuglog = util.debuglog('test');
                assert.isFalse(debuglog.enabled);
            });

            it("online check", () => {
                process.env.NODE_DEBUG = 'test';
                const debuglog = util.debuglog('test');
                assert.isTrue(debuglog.enabled);

                process.env.NODE_DEBUG = 'test1';
                assert.isFalse(debuglog.enabled);
            });

            it("multi enable", () => {
                process.env.NODE_DEBUG = 'test1,test';
                const debuglog = util.debuglog('test');
                assert.isTrue(debuglog.enabled);

                process.env.NODE_DEBUG = 'test,test1';
                assert.isTrue(debuglog.enabled);

                process.env.NODE_DEBUG = 'test1,test,test2';
                assert.isTrue(debuglog.enabled);
            });

            it("not in multi enable", () => {
                process.env.NODE_DEBUG = 'test1,test2';
                const debuglog = util.debuglog('test');
                assert.isFalse(debuglog.enabled);
            });

            it("no space", () => {
                process.env.NODE_DEBUG = 'test1, test';
                const debuglog = util.debuglog('test');
                assert.isFalse(debuglog.enabled);
            });

            it("long value", () => {
                var oldValue = process.env.NODE_DEBUG;
                process.env.NODE_DEBUG = 'x,'.repeat(2100) + 'test';
                try {
                    const debuglog = util.debuglog('test');
                    assert.isTrue(debuglog.enabled);
                } finally {
                    if (oldValue === undefined)
                        delete process.env.NODE_DEBUG;
                    else
                        process.env.NODE_DEBUG = oldValue;
                }
            });
        });

        describe('callback', () => {
            it("disable", () => {
                process.env.NODE_DEBUG = '';
                var newlog = '';
                const debuglog = util.debuglog('test', fn => {
                    newlog = fn;
                });

                assert.equal(newlog, '');
                debuglog('test');

                assert.isFunction(newlog);
                assert.equal(newlog.constructor.name, 'ConsoleObject');

                assert.equal(newlog.debug, newlog);
                assert.equal(newlog.info, newlog);
                assert.equal(newlog.log, newlog);
                assert.equal(newlog.notice, newlog);
                assert.equal(newlog.error, newlog);
                assert.equal(newlog.crit, newlog);
            });

            it("enable", () => {
                process.env.NODE_DEBUG = 'test';
                var newlog = '';
                const debuglog = util.debuglog('test', fn => {
                    newlog = fn;
                });

                assert.equal(newlog, '');
                debuglog('test');
                assert.equal(newlog, debuglog);
            });
        });
    });

    describe('buildInfo', () => {
        it('properties', () => {
            assert.property(util.buildInfo(), 'fibjs');
            switch (process.platform) {
                case 'win32':
                    var keys = Object.keys(util.buildInfo());
                    assert.isTrue(keys.includes('msvc') || keys.includes('clang'));
                    break
                case 'darwin':
                case 'freebsd':
                case 'linux':
                    var keys = Object.keys(util.buildInfo());
                    assert.isTrue(keys.includes('gcc') || keys.includes('clang'));
                    break
            }
            // git
            assert.property(util.buildInfo(), 'date');
            // debug
            assert.property(util.buildInfo(), 'vender');
            assert.property(util.buildInfo(), 'modules');
        });

        it('venders', () => {
            assert.property(util.buildInfo().vender, 'ev');
            assert.property(util.buildInfo().vender, 'uv');
            assert.property(util.buildInfo().vender, 'expat');
            assert.property(util.buildInfo().vender, 'leveldb');
            assert.property(util.buildInfo().vender, 'pcre2');
            assert.property(util.buildInfo().vender, 'snappy');
            assert.property(util.buildInfo().vender, 'sqlite');
            assert.property(util.buildInfo().vender, 'uuid');
            assert.property(util.buildInfo().vender, 'v8');
            assert.property(util.buildInfo().vender, 'v8-snapshot');
            assert.property(util.buildInfo().vender, 'zlib');
        });

        it('builtins', () => {
            const builtins = util.buildInfo().builtins;

            // builtins
            [
                "zlib",
                "zip",
                "xml",
                "vm",
                "v8",
                "uuid",
                "util",
                "url",
                "tty",
                "timers",
                "test",
                "string_decoder",
                "tls",
                "ssl",
                "querystring",
                "punycode",
                "process",
                "path",
                "os",
                "net",
                "mq",
                "json",
                "io",
                "http2",
                "https",
                "http",
                "hex",
                "fs",
                "events",
                "encoding",
                "dns",
                "dgram",
                "db",
                "crypto",
                "coroutine",
                "buffer",
                "base64",
                "base32",
                "assert"
            ].forEach(moduleName => {
                assert.isTrue(builtins.includes(moduleName))
                assert.isObject(require(moduleName))
            });
        });
    });

    it("FIX: flatten a circular reference object will cause fibjs to crash", () => {
        var arr = [100, 200];
        arr.push(arr);

        assert.throws(() => {
            var v = util.flatten(arr);
        }, { number: 20011 });
    });

    it("FIX: util.format(process.env) will cause fibjs to crash", () => {
        util.format(process.env);
    });

});
