var { describe, it, xit, after } = require('node:test');
var assert = require('assert');

var fs = require('fs');
var path = require('path');
var url = require('url');
var os = require('os');
var vm = require('vm');
var coroutine = require('coroutine');
var a, b;

const bin_path = path.dirname(process.execPath);

describe("module", () => {
    after(() => {
        try {
            fs.unlink(path.join(__dirname, 'module', 'fixtures', 'p6_1'));
        } catch (e) { }
    });

    it("native module toJSON", () => {
        JSON.stringify(require("os"));
    });

    it("resolve", () => {
        assert.equal(require.resolve('./module/fixtures/a'),
            path.join(__dirname, 'module', 'fixtures', 'a.js'));
        assert.equal(require.resolve('./module/fixtures/test.zip$/folder/b'),
            path.join(__dirname, 'module', 'fixtures', 'test.zip$', 'folder', 'b.js'));
        assert.equal(require.resolve('node_mod1'),
            path.join(__dirname, 'node_modules', 'node_mod1.js'));

        assert.equal(require.resolve('./module/fixtures/d1'),
            path.join(__dirname, 'module', 'fixtures', 'd1'));
    });

    describe("file: URL", () => {
        it("require with file: URL", () => {
            var fileUrl = url.pathToFileURL(path.join(__dirname, 'module', 'fixtures', 'file_url_mod.js')).href;
            var m = require(fileUrl);
            assert.equal(m.value, 'file_url_test');
        });

        it("require.resolve with file: URL", () => {
            var filePath = path.join(__dirname, 'module', 'fixtures', 'file_url_mod.js');
            var fileUrl = url.pathToFileURL(filePath).href;
            assert.equal(require.resolve(fileUrl), filePath);
        });

        it("dynamic import with file: URL", async () => {
            var fileUrl = url.pathToFileURL(path.join(__dirname, 'esm_files', 'file_url_mod.mjs')).href;
            var m = await import(fileUrl);
            assert.equal(m.value, 'file_url_esm');
        });

        it("require with file: URL without extension", () => {
            var fileUrl = url.pathToFileURL(path.join(__dirname, 'module', 'fixtures', 'file_url_mod')).href;
            var m = require(fileUrl);
            assert.equal(m.value, 'file_url_test');
        });

        it("require with invalid file: URL should throw", () => {
            // The URL has to point at a path the platform can read: a file URL
            // without a drive letter is rejected before the lookup, so build
            // the missing path the way the platform spells it.
            var missing = url.pathToFileURL(
                path.join(__dirname, 'module', 'fixtures', 'no_such_file.js')).href;

            assert.throws(() => {
                require(missing);
            }, { code: 'MODULE_NOT_FOUND' });
        });
    });

    it("circular dependency", () => {
        a = require('./module/fixtures/a1');
        b = require('./module/fixtures/b1');

        assert.property(a, "a", 'a exists');
        assert.property(b, "b", 'b exists')
        assert.strictEqual(a.a().b, b.b, 'a gets b');
        assert.strictEqual(b.b().a, a.a, 'b gets a');
    });

    it("exports", () => {
        var a = require('./module/fixtures/a2');
        var foo = a.foo;
        assert.strictEqual(a.foo(), a, 'calling a module member');
        a.set(10);
        assert.strictEqual(a.get(), 10, 'get and set')
    });

    it("require error", () => {
        assert.throws(() => {
            require('./bogus');
        }, { code: 'MODULE_NOT_FOUND' });
    });

    it("require compile error", () => {
        // Node uses SyntaxError (name gap recorded)
        assert.throws(() => {
            require('./module/fixtures/require_bug');
        }, { number: 20011 });
    });

    it("share require", () => {
        a = require('./module/fixtures/a3');
        b = require('./module/fixtures/b');
        assert.strictEqual(a.foo, b.foo,
            'a and b share foo through a relative require');
    });

    it("transitive", () => {
        assert.strictEqual(require('./module/fixtures/a4').foo(), 1, 'transitive');
    });

    it("require json", () => {
        assert.deepEqual(require('./module/fixtures/data'), {
            "a": 100,
            "b": 200
        });
    });

    it("require error json", () => {
        assert.throws(() => {
            require('./module/fixtures/data_err');
        }, { name: 'SyntaxError' });
    });

    it("require .js module folder", () => {
        assert.deepEqual(require('./module/fixtures/p4.js'), {
            "v": 100
        });
    });

    it("require ./..", () => {
        assert.equal(require('./module/fixtures/p7/t1').p7, require('./module/fixtures/p7'));
        assert.equal(require('./module/fixtures/p7/t.js').p7, require('./module/fixtures/p7'));
    });

    it("require no-ext file", () => {
        assert.deepEqual(require('./module/fixtures/d1'), {
            "d": 100
        });
    });

    xit("require async file", () => {
        assert.equal(require('./module/fixtures/d2'), 100);
    });

    it("support symlink", () => {
        fs.symlink(path.join(__dirname, 'module', 'fixtures', 'p6'), path.join(__dirname, 'module', 'fixtures', 'p6_1'));
        assert.equal(require('./module/fixtures/p6/t'), require('./module/fixtures/p6_1/t'));
    });

    describe("require cjs", () => {
        it("require .cjs", () => {
            assert.equal(require('./module/fixtures/p10.cjs').test, "p10.cjs");
        });

        it("require .js", () => {
            assert.equal(require('./module/fixtures/p10.js').test, "p10.js");
        });

        it("js first", () => {
            assert.equal(require('./module/fixtures/p10').test, "p10.js");
        });
    });

    describe("package.json", () => {
        it("main", () => {
            var a = require('./module/fixtures/p1');
            assert.deepEqual(a, {
                "a": 100
            });

            assert.equal(a, require('./module/fixtures/p1'));
            assert.equal(a, require('./module/fixtures/p1/main'));
        });

        describe("exports", () => {
            it("simple", () => {
                var a = require('./module/fixtures/p1.1');
                assert.deepEqual(a, {
                    "a": 101
                });

                assert.equal(a, require('./module/fixtures/p1.1'));
                assert.equal(a, require('./module/fixtures/p1.1/main'));
            });

            it(".", () => {
                var a = require('./module/fixtures/p1.2');
                assert.deepEqual(a, {
                    "a": 102
                });

                assert.equal(a, require('./module/fixtures/p1.2'));
                assert.equal(a, require('./module/fixtures/p1.2/main'));
            });

            it("require", () => {
                var a = require('./module/fixtures/p1.3');
                assert.deepEqual(a, {
                    "a": 103
                });

                assert.equal(a, require('./module/fixtures/p1.3'));
                assert.equal(a, require('./module/fixtures/p1.3/main'));
            });

            it("default", () => {
                var a = require('./module/fixtures/p1.4');
                assert.deepEqual(a, {
                    "a": 104
                });

                assert.equal(a, require('./module/fixtures/p1.4'));
                assert.equal(a, require('./module/fixtures/p1.4/main'));
            });

            it("./require", () => {
                var a = require('./module/fixtures/p1.5');
                assert.deepEqual(a, {
                    "a": 105
                });

                assert.equal(a, require('./module/fixtures/p1.5'));
                assert.equal(a, require('./module/fixtures/p1.5/main'));
            });

            it("./require/default", () => {
                var a = require('./module/fixtures/p1.6');
                assert.deepEqual(a, {
                    "a": 106
                });

                assert.equal(a, require('./module/fixtures/p1.6'));
                assert.equal(a, require('./module/fixtures/p1.6/main'));
            });

            it("./default/require", () => {
                var a = require('./module/fixtures/p1.7');
                assert.deepEqual(a, {
                    "a": 107
                });

                assert.equal(a, require('./module/fixtures/p1.7'));
                assert.equal(a, require('./module/fixtures/p1.7/main'));
            });

            it("./node/require", () => {
                var a = require('./module/fixtures/p1.8');
                assert.deepEqual(a, {
                    "a": 108
                });

                assert.equal(a, require('./module/fixtures/p1.8'));
                assert.equal(a, require('./module/fixtures/p1.8/main'));
            });

            it("./require|default", () => {
                var a = require('./module/fixtures/p1.9');
                assert.deepEqual(a, {
                    "a": 109
                });

                assert.equal(a, require('./module/fixtures/p1.9'));
                assert.equal(a, require('./module/fixtures/p1.9/main'));
            });

            it("./[Array]", () => {
                var a = require('./module/fixtures/p1.10');
                assert.deepEqual(a, {
                    "a": 1010
                });

                assert.equal(a, require('./module/fixtures/p1.10'));
                assert.equal(a, require('./module/fixtures/p1.10/main'));
            });

            it("wildcard *", () => {
                var a = require('p1.11/utils/helper.js');
                assert.deepEqual(a, {
                    "helper": "utils_helper"
                });

                var b = require('p1.11/lib/index.js');
                assert.deepEqual(b, {
                    "lib": "lib_index"
                });
            });

            it("wildcard * with conditions", () => {
                var utils = require('p1.12/utils');
                assert.deepEqual(utils, {
                    "name": "utils",
                    "type": "cjs"
                });
            });

            it("wildcard * simple", () => {
                var utils = require('p1.13/utils');
                assert.deepEqual(utils, {
                    "name": "utils",
                    "type": "simple"
                });
            });
        });

        it("default entry", () => {
            var a = require('./module/fixtures/p2');
            assert.deepEqual(a, {
                "a": 200
            });

            assert.equal(a, require('./module/fixtures/p2'));
            assert.equal(a, require('./module/fixtures/p2/index'));
        });

        it("no json", () => {
            var a = require('./module/fixtures/p3');
            assert.deepEqual(a, {
                "a": 300
            });

            assert.equal(a, require('./module/fixtures/p3'));
            assert.equal(a, require('./module/fixtures/p3/index'));
        });

        it("entry is folder", () => {
            var a = require('./module/fixtures/p5');
            assert.deepEqual(a, {
                "a": 500
            });

            assert.equal(a, require('./module/fixtures/p5'));
            assert.equal(a, require('./module/fixtures/p5/lib'));
            assert.equal(a, require('./module/fixtures/p5/lib/index'));
        });

        it("type", () => {
            var a = require('./module/fixtures/p11');
            assert.deepEqual(a, {
                "p11": "p11"
            });
        });

        it("cjs type", () => {
            var a = require('./module/fixtures/p12');
            assert.deepEqual(a, {
                "p12": "p12"
            });
        });
    });

    describe("node_modules", () => {
        it("root folder", () => {
            var a = require('node_mod1');
            assert.deepEqual(a, {
                "a": 100
            });

            assert.equal(a, require('./node_modules/node_mod1'));
        });

        it("current folder", () => {
            var a = require('./module/fixtures/mod_test').require("node_mod2");
            assert.deepEqual(a, {
                "a": 200
            });

            assert.equal(a, require('./module/fixtures/node_modules/node_mod2'));
        });

        it("parent folder", () => {
            var a = require('./module/fixtures/mod_test').require("node_mod4");
            assert.deepEqual(a, {
                "a": 400
            });

            assert.equal(a, require('./node_modules/node_mod4'));
        });

        it("priority", () => {
            var a = require('./module/fixtures/mod_test').require("node_mod3");
            assert.deepEqual(a, {
                "a": 300
            });

            assert.equal(a, require('./module/fixtures/node_modules/node_mod3'));
        });

        describe("sub script", () => {
            it("sub script when package has no main", () => {
                var a = require('sub_script1/test');
                assert.deepEqual(a, {
                    "test": "sub_script1"
                });
            });

            it("sub script when package has main", () => {
                var a = require('sub_script2/test');
                assert.deepEqual(a, {
                    "test": "sub_script2"
                });
            });

            it("simple sub script in exports", () => {
                var a = require('sub_script3/module2');
                assert.deepEqual(a, {
                    "test": "sub_script3"
                });
            });

            it("cannt require sub script not in exports", () => {
                // Node: ERR_PACKAGE_PATH_NOT_EXPORTED (code gap recorded)
                assert.throws(() => {
                    require('sub_script3/script2.js');
                }, { number: 20008 });
            });

            it("pattern sub script", () => {
                var a = require('sub_script4/module4/test_script3.js');
                assert.deepEqual(a, {
                    "test": "sub_script4"
                });
            });

            it("pattern order", () => {
                var a = require('sub_script5/module5/test_script3.js');
                assert.deepEqual(a, {
                    "test": "sub_script5"
                });

                var a = require('sub_script5/module5/test_first.js');
                assert.deepEqual(a, {
                    "test": "sub_script5_first"
                });
            });

            it("internal module", () => {
                var a = require('sub_script6/module6');
                assert.deepEqual(a, {
                    "test": {
                        "test": "sub_script6 native script"
                    }
                });
            });

            it("scoped package sub script in exports", () => {
                var pkg = require('@scope/icons');
                assert.deepEqual(pkg, {
                    "name": "@scope/icons",
                    "entry": "root"
                });

                var subpath = require('@scope/icons/lib/components/Context');
                assert.deepEqual(subpath, {
                    "name": "@scope/icons",
                    "entry": "Context"
                });

                assert.deepEqual(subpath, require('./node_modules/@scope/icons/lib/components/Context'));
            });
        });

        it("sub package", () => {
            var a = require("sub_package");
            assert.deepEqual(a, {
                "test": "sub package"
            });

            var a = require("sub_package/other");
            assert.deepEqual(a, {
                "test": "other sub package"
            });
        });

        describe("exports order", () => {
            it("default first", async () => {
                var a = require("test_order1");
                assert.deepEqual(a, {
                    "test": "test3"
                });

                var a = await import("test_order1");
                assert.deepEqual(a, {
                    "test": "test3"
                });
            });

            it("node first", async () => {
                var a = require("test_order2");
                assert.deepEqual(a, {
                    "test": "test2"
                });

                var a = await import("test_order2");
                assert.deepEqual(a, {
                    "test": "test2"
                });
            });

            it("import first", async () => {
                var a = require("test_order3");
                assert.deepEqual(a, {
                    "test": "test4"
                });

                var a = await import("test_order3");
                assert.deepEqual(a, {
                    "test": "test5"
                });
            });

            it("require first", async () => {
                var a = require("test_order4");
                assert.deepEqual(a, {
                    "test": "test4"
                });

                var a = await import("test_order4");
                assert.deepEqual(a, {
                    "test": "test5"
                });
            });
        });
    });

    it("zip virtual path", () => {
        assert.deepEqual(require('./module/fixtures/test.src/folder/b.js'),
            require('./module/fixtures/test.zip$/folder/b.js'));

        assert.equal(require('./module/fixtures/p4.zip$').a, 100);
        assert.equal(require('./module/fixtures/p4').a, 100);
    });

    it("zip virtual path container probing", () => {
        // 隐式容器解析：结果精确到 zip 内文件（有容器时短路守卫必须放行，行为不变）
        assert.equal(require.resolve('./module/fixtures/p4'),
            path.join(__dirname, 'module', 'fixtures', 'p4.zip$', 'main.js'));

        // 容器存在但不是 zip（目录 / 坏文件）：保持原来的 zip 探测错误形态
        // （不得被"容器不存在才短路"的守卫误伤成通用 not-found）
        var container = path.join(__dirname, 'module', 'fixtures', 'zip_probe.zip');

        function probeError() {
            var err = null;
            try { require.resolve('./module/fixtures/zip_probe'); } catch (e) { err = e; }
            assert.ok(err, 'must throw');
            assert.equal(err.code, 'ENOENT');
            assert.ok(String(err.message).indexOf('zip_probe.zip$') >= 0, String(err.message));
        }

        try {
            fs.rmSync(container, { recursive: true, force: true });
            fs.mkdirSync(path.join(container, 'inner'), { recursive: true });
            probeError();

            fs.rmSync(container, { recursive: true, force: true });
            fs.writeFileSync(container, 'not a zip at all');
            probeError();

            // 0 字节容器：readAll 用 CALL_RETURN_NULL 报告“没有数据”，
            // 曾把这个成功态直接交给 zip 解析（空 Buffer 指针解引用）而崩溃
            fs.rmSync(container, { recursive: true, force: true });
            fs.writeFileSync(container, '');
            probeError();
        } finally {
            fs.rmSync(container, { recursive: true, force: true });
        }
    });

    it("package/index probing boundaries (base exists vs missing)", () => {
        // O1 守卫（base 不存在才跳过 package/index 探测）的正向边界：
        // base 是目录且只有 index.js 时必须仍解析到 index.js
        var dir = path.join(__dirname, 'module', 'fixtures', 'o1_probe');
        try {
            fs.rmSync(dir, { recursive: true, force: true });
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, 'index.js'), 'module.exports = "o1-ok";');

            assert.equal(require.resolve('./module/fixtures/o1_probe'),
                path.join(dir, 'index.js'));
            assert.equal(require('./module/fixtures/o1_probe'), 'o1-ok');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }

        // 反向边界：base 不存在（含父目录不存在）时保持 ENOENT
        var err = null;
        try { require.resolve('./module/fixtures/no_such_dir/child'); } catch (e) { err = e; }
        assert.ok(err, 'must throw');
        assert.equal(err.code, 'ENOENT');
    });

    it("non-ASCII module paths resolve (Windows uv_fs_stat guard)", () => {
        // Windows 上裸 ::stat 按 ANSI 代码页解释窄路径会把非 ASCII 路径误判为不存在，
        // 该用例在 Windows CI 上锁定 file_type 的 uv_fs_stat 分支
        var dir = path.join(__dirname, 'module', 'fixtures', '测试_目录');
        var file = path.join(__dirname, 'module', 'fixtures', '测试_模块.js');
        try {
            fs.rmSync(dir, { recursive: true, force: true });
            fs.rmSync(file, { force: true });
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(file, 'module.exports = "unicode-file";');
            fs.writeFileSync(path.join(dir, 'index.js'), 'module.exports = "unicode-dir";');

            assert.equal(require.resolve('./module/fixtures/测试_模块'), file);
            assert.equal(require('./module/fixtures/测试_模块'), 'unicode-file');
            assert.equal(require('./module/fixtures/测试_目录'), 'unicode-dir');
        } finally {
            fs.rmSync(file, { force: true });
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it("strack", () => {
        assert.ok(require("./module/fixtures/stack").func().match(/module_test/));
    });

    it("support exports in script", () => {
        run('./module/fixtures/exec18');
    });

    it("parallel require", () => {
        var v1;
        var ev = new coroutine.Event();

        setImmediate(() => {
            v1 = require('./module/fixtures/p8');
            ev.set();
        });

        var v2 = require('./module/fixtures/p8');
        ev.wait();

        assert.equal(v1, v2);
    });

    it("error process in parallel require", () => {
        var v1, v2;
        var ev = new coroutine.Event();

        setImmediate(() => {
            try {
                require('./module/fixtures/p9');
            } catch (e) {
                v1 = 1;
            }
            ev.set();
        });

        try {
            require('./module/fixtures/p9');
        } catch (e) {
            v2 = 1;
        }
        ev.wait();

        assert.equal(v1, v2);
    });

    it("support embed script module", () => {
        var s = require('stream');
        var s1 = require('stream.js');
        assert.equal(s, s1);
    });

    it("addon module", () => {
        var m = require(path.join(bin_path, '1_hello_world'));
        assert.equal(m.hello(), "world");
    });

    describe("builtinModules", () => {
        it("module.builtinModules should be an array", () => {
            var module = require('module');
            assert.ok(Array.isArray(module.builtinModules));
        });

        it("should contain core modules", () => {
            var module = require('module');
            var builtins = module.builtinModules;
            
            // Check for some common modules
            assert.ok(builtins.includes('buffer'));
            assert.ok(builtins.includes('fs'));
            assert.ok(builtins.includes('path'));
            assert.ok(builtins.includes('http'));
            assert.ok(builtins.includes('crypto'));
        });

        it("should contain node: prefixed modules", () => {
            var module = require('module');
            var builtins = module.builtinModules;
            
            // Check for node: prefixed versions
            assert.ok(builtins.includes('node:buffer'));
            assert.ok(builtins.includes('node:fs'));
            assert.ok(builtins.includes('node:path'));
            assert.ok(builtins.includes('node:http'));
        });

        it("should be read-only", () => {
            var module = require('module');
            var original = module.builtinModules;
            var desc = Object.getOwnPropertyDescriptor(module, 'builtinModules');

            assert.ok(desc);
            assert.strictEqual(desc.writable, false);
            assert.strictEqual(desc.configurable, false);

            module.builtinModules = [];
            assert.strictEqual(module.builtinModules, original);
        });

        it("should work with node:module", () => {
            var module = require('node:module');
            assert.ok(Array.isArray(module.builtinModules));
            assert.ok(module.builtinModules.includes('buffer'));
        });

        it("should contain sub-path builtin modules", () => {
            var module = require('module');
            var builtins = module.builtinModules;

            assert.ok(builtins.includes('path/posix'));
            assert.ok(builtins.includes('node:path/posix'));
            assert.ok(builtins.includes('path/win32'));
            assert.ok(builtins.includes('node:path/win32'));
            assert.ok(builtins.includes('assert/strict'));
            assert.ok(builtins.includes('util/types'));
            assert.ok(builtins.includes('fs/promises'));
            assert.ok(builtins.includes('timers/promises'));
        });

        it("should contain the module builtin and the embedded JS modules", () => {
            var module = require('module');
            var builtins = module.builtinModules;

            assert.ok(builtins.includes('module'));
            assert.ok(builtins.includes('node:module'));
            assert.ok(builtins.includes('stream'));
            assert.ok(builtins.includes('node:stream'));
            assert.ok(builtins.includes('readline'));
            assert.ok(builtins.includes('stream/web'));
            assert.ok(builtins.includes('diagnostics_channel'));
            assert.ok(builtins.includes('inspector'));
        });

        it("should not contain duplicated entries", () => {
            var module = require('module');
            var builtins = module.builtinModules;

            assert.strictEqual(builtins.length, new Set(builtins).size);
        });
    });

    describe("isBuiltin", () => {
        it("accepts both spellings", () => {
            var module = require('module');

            assert.strictEqual(module.isBuiltin('fs'), true);
            assert.strictEqual(module.isBuiltin('node:fs'), true);
            assert.strictEqual(module.isBuiltin('timers/promises'), true);
            assert.strictEqual(module.isBuiltin('path/posix'), true);
        });

        it("rejects unknown and double-prefixed names", () => {
            var module = require('module');

            assert.strictEqual(module.isBuiltin('nope'), false);
            assert.strictEqual(module.isBuiltin('node:node:fs'), false);
            assert.strictEqual(module.isBuiltin(''), false);
            assert.strictEqual(module.isBuiltin('node:'), false);
        });

        it("returns false for non-strings instead of throwing", () => {
            var module = require('module');

            assert.strictEqual(module.isBuiltin(), false);
            assert.strictEqual(module.isBuiltin(1), false);
            assert.strictEqual(module.isBuiltin(null), false);
            assert.strictEqual(module.isBuiltin({}), false);
            assert.strictEqual(module.isBuiltin(new String('fs')), false);
        });
    });

    describe("Module container", () => {
        it("exposes the Node class surface", () => {
            var module = require('module');

            assert.strictEqual(typeof module.Module, 'function');
            assert.strictEqual(module.Module.Module, module.Module);
            assert.strictEqual(module.Module.builtinModules, module.builtinModules);
            assert.strictEqual(module.Module.isBuiltin, module.isBuiltin);
            assert.strictEqual(module.Module.createRequire, module.createRequire);
        });

        it("creates a container with the CommonJS fields", () => {
            var module = require('module');
            var m = new module.Module('abc');

            assert.strictEqual(m.id, 'abc');
            assert.strictEqual(m.loaded, false);
            assert.strictEqual(m.filename, null);
            assert.deepStrictEqual(m.children, []);
            assert.strictEqual(typeof m.exports, 'object');
            assert.strictEqual(typeof m.path, 'string');
        });

        it("an omitted id is the empty string", () => {
            var module = require('module');

            assert.strictEqual(new module.Module().id, '');
        });
    });

    // JIT-less builds (iOS/iPadOS compile V8 with V8_JITLESS) have no
    // WebAssembly global at all. The .wasm loader used to dereference the
    // empty intrinsic lookup: requiring a wasm file in such a context crashed
    // with SIGSEGV instead of reporting that WebAssembly is unavailable.
    describe("wasm loader without WebAssembly", () => {
        it("reports a missing WebAssembly instead of crashing", () => {
            // A standalone global gives the sandbox its own context, so
            // deleting the global there leaves the host one alone.
            var box = new vm.SandBox({}, {});
            box.addScript('no-wasm.js',
                'delete globalThis.WebAssembly; module.exports = typeof WebAssembly;');
            assert.strictEqual(box.require('no-wasm', __dirname), 'undefined');

            var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-no-wasm-'));
            var file = path.join(dir, 'mod.wasm');
            fs.writeFileSync(file,
                fs.readFileSync(path.join(__dirname, 'module', 'fixtures', 'wasm_module.wasm')));

            try {
                assert.throws(() => box.require('./mod.wasm', dir),
                    /WebAssembly is not available in this context/);
            } finally {
                fs.rmSync(dir, { recursive: true, force: true });
            }
        });
    });
});
