// `fibjs --man` regression tests.
//
// The command renders the manual of the runtime from the embedded
// `@fibjs/types` corpus, which tools/gen_builtin_types.js generates from
// npm/types (the same one `--check` embeds) and exposes as read-only virtual
// files under `@fibjs/types/`. Everything below must work without
// node_modules, a tsconfig or network access, and the pages must stay in sync
// with the corpus the binary carries.
//
// The suite spawns the binary through process.execPath, so it is fibjs only.

var { describe, it } = require('node:test');
var assert = require('assert');
var child_process = require('child_process');
var fs = require('fs');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

function man(args) {
    var r = child_process.spawnSync(process.execPath, ['--man'].concat(args), {
        encoding: 'utf8',
        input: ''
    });

    return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}

describe('fibjs --man', { skip: !isFibjs }, () => {
    describe('the embedded data', () => {
        it('carries the corpus as virtual .d.ts files', () => {
            var data = JSON.parse(fs.readTextFile('@fibjs/types/__manifest__.json'));

            assert.ok(data.version, 'the corpus version is missing');

            var files = data.files;

            assert.ok(files.length >= 200, 'too few files: ' + files.length);

            ['dts/_import/_fibjs.d.ts', 'dts/module/http.d.ts', 'dts/module/fs.d.ts',
                'dts/interface/HttpServer.d.ts', 'dts/_builtin/globals.d.ts'
            ].forEach(rel => {
                assert.ok(files.indexOf(rel) >= 0, rel + ' is missing');
                assert.ok(fs.readTextFile('@fibjs/types/' + rel), rel + ' is empty');
                assert.strictEqual(fs.exists('@fibjs/types/' + rel), true);
                assert.strictEqual(fs.stat('@fibjs/types/' + rel).isFile(), true);
            });

            // the class-valued globals own their type name as an interface, so
            // one that a project (or @types/react) declares as a placeholder
            // merges instead of clashing
            var globals = fs.readTextFile('@fibjs/types/dts/_builtin/globals.d.ts');
            assert.ok(/interface Buffer(?:<[^>]+>)? extends Class_Buffer/.test(globals),
                'the Buffer type declaration is missing');
            assert.ok(globals.includes('declare var Blob: typeof import(\'global\').Blob;'),
                'the Blob global is missing');

            // the virtual view is read-only
            assert.throws(() => fs.writeFileSync('@fibjs/types/out.txt', 'x'));
            assert.throws(() => fs.readTextFile('@fibjs/types/__missing__.d.ts'));
        });
    });

    describe('pages', () => {
        it('lists the modules without arguments', () => {
            var r = man([]);

            assert.equal(r.code, 0, r.stderr);
            ['http', 'fs', 'path'].forEach(name => {
                assert.ok(r.stdout.includes(name), `${name} is not listed`);
            });
        });

        it('renders a module page', () => {
            var r = man(['http']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('Class_HttpServer'), 'the Server alias is missing');
            assert.ok(r.stdout.includes('createServer'), 'createServer is missing');
            assert.ok(!/\x1b\[/.test(r.stdout), 'the manual must stay plain text');
        });

        it('renders the call operator of a callable module', () => {
            var r = man(['assert']);

            assert.equal(r.code, 0, r.stderr);
            // `operator(...)` in the IDL: the module object is callable, so the
            // page lists the call signature under the module's own name
            assert.ok(r.stdout.includes('function assert('),
                'the call signature is missing: ' + r.stdout.slice(0, 300));
            assert.ok(!r.stdout.includes('function Function('),
                'the historical Function(...) spelling must not come back');

            // the merged namespace flattens back into the page: the call
            // overloads and the aliases (`test.it`, `test.describe`, ...)
            var t = man(['test']);

            assert.equal(t.code, 0, t.stderr);
            assert.ok(t.stdout.includes('function test(name: string, block: ()=>void): void'),
                'the call overload is missing: ' + t.stdout.slice(0, 300));
            assert.ok(t.stdout.includes("const it: typeof import ('test')"),
                'the alias members are missing');
        });

        it('resolves a module alias to the object page', () => {
            var r = man(['http.Server']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('Class_HttpServer'), 'the object is missing');
            assert.ok(r.stdout.includes('extends Class_TcpServer'), 'the base class is missing');
            assert.ok(r.stdout.includes('constructor('), 'the constructors are missing');
        });

        it('renders an object by its bare name', () => {
            var r = man(['HttpRequest']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.startsWith('# Object HttpRequest (Class_HttpRequest)'),
                'the public name and the internal class name are both needed');
            assert.ok(r.stdout.includes('Class_HttpRequest'), 'the object is missing');
        });

        it('resolves a symbol member from the object page', () => {
            var r = man(['XmlNodeList.[Symbol.iterator]']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.startsWith('# XmlNodeList.[Symbol.iterator]'), 'the symbol member page is missing');
            assert.ok(r.stdout.includes('[Symbol.iterator]():'), 'the symbol signature is missing');
        });

        it('resolves a promise module and its members', () => {
            var r = man(['fs.promises']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.startsWith('# Module fs.promises'), 'the promise module page is missing');

            var member = man(['fs.promises.readFile']);

            assert.equal(member.code, 0, member.stderr);
            assert.ok(member.stdout.startsWith('# fs.promises.readFile'), 'the promise member page is missing');
            assert.ok(member.stdout.includes('Signatures ('), 'the overloads are missing');
        });

        it('renders the typed event listener of an event-bearing object', () => {
            var r = man(['EventSource']);

            assert.equal(r.code, 0, r.stderr);
            // the declared event params are the listener arguments, and a
            // signature whose types are inline records stays on one line
            assert.ok(r.stdout.includes('on(event: "open", listener: (ev: Class_DOMEvent)=>void)'),
                'the typed on() overload is missing: ' + r.stdout.slice(0, 300));
            assert.ok(r.stdout.includes('once(event: "open"'), 'the once() overload is missing');
        });

        it('renders the hand-written Buffer page without constructors', () => {
            var r = man(['Buffer']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('extends Uint8Array'), 'the Uint8Array base is missing');
            // `new Buffer(...)` is intentionally outside the typed surface
            assert.ok(!r.stdout.includes('## Constructors'), 'the Buffer page must not offer a constructor');
        });

        it('renders a global object through the global module', () => {
            var r = man(['Buffer']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('Class_Buffer'), 'the object is missing');
        });

        it('renders every overload of a function', () => {
            var r = man(['fs.readFileSync']);

            assert.equal(r.code, 0, r.stderr);
            // the merged Buffer/String and FileHandle/string overload families
            // render as their own signatures; a class parameter carries both
            // flavors (the runtime accepts a fiber object and its promise variant -
            // same ClassInfo)
            assert.ok(r.stdout.includes('function readFileSync(fname: Class_FileHandle | Class_FileHandlePromise | string'),
                'the fname union is missing');
            // 3d7a35554 split the old Object|String options parameter into a
            // typed ReadFileOptions overload and a String overload; each one is
            // rendered as its own signature.
            assert.ok(r.stdout.includes('options?: {'),
                'the typed options overload is missing');
            assert.ok(r.stdout.includes('options?: string): Class_Buffer | string'),
                'the string options overload is missing');
        });

        it('renders a record page', () => {
            var r = man(['ReadFileOptions']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('# Record ReadFileOptions'), 'the record page is missing');
            assert.ok(r.stdout.includes('encoding?: string'), 'the encoding field is missing');
            assert.ok(r.stdout.includes('flag?: string'), 'the flag field is missing');
            assert.ok(r.stdout.includes('default: ""'), 'the encoding default is missing');
        });

        it('resolves a module-qualified record name', () => {
            var r = man(['fs.ReadFileOptions']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('# Record ReadFileOptions'), 'the record page is missing');
        });

        it('renders the fields of a documented record', () => {
            var r = man(['AbortEvent']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('the event name, always `abort`'), 'the type field doc is missing');
            assert.ok(r.stdout.includes('the string abort reason'), 'the reason field doc is missing');
            assert.ok(!r.stdout.includes('@param'), 'tags must not leak into the page');
        });

        it('accepts the node:/fibjs: prefixes', () => {
            var r = man(['node:fs']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.includes('readFileSync'), 'the fs page is missing');
        });
    });

    describe('search', () => {
        it('searches names and descriptions', () => {
            var r = man(['-k', 'cookie']);

            assert.equal(r.code, 0, r.stderr);
            assert.ok(r.stdout.length > 0, 'no output');
            assert.ok(r.stdout.toLowerCase().includes('cookie'), 'the hits are missing');

            // a record is indexed by its own name and by its field docs
            var record = man(['-k', 'asymmetric']);

            assert.equal(record.code, 0, record.stderr);
            assert.ok(record.stdout.includes('AsymmetricKeyDetails'), 'the record is missing from search');
        });

        it('searches module and class descriptions', () => {
            var module = man(['-k', 'HTTP client and server capabilities']);

            assert.equal(module.code, 0, module.stderr);
            assert.ok(module.stdout.includes('http'), 'the module page is missing from search');

            var object = man(['-k', 'fiber-per-connection']);

            assert.equal(object.code, 0, object.stderr);
            assert.ok(object.stdout.includes('TcpServer'), 'the object page is missing from search');
        });
    });

    describe('errors', () => {
        it('rejects the removed --json flag', () => {
            var r = man(['--json', 'http']);

            assert.equal(r.code, 1);
            assert.equal(r.stdout, '');
            assert.ok(r.stderr.includes('unknown option: --json'), 'the removal is not enforced');
        });

        it('rejects the removed --no-color flag', () => {
            var r = man(['--no-color', 'http']);

            assert.equal(r.code, 1);
            assert.equal(r.stdout, '');
            assert.ok(r.stderr.includes('unknown option: --no-color'), 'the removal is not enforced');
        });

        it('exits 1 without an entry on stdout', () => {
            var r = man(['no-such-thing']);

            assert.equal(r.code, 1);
            assert.equal(r.stdout, '', 'an error must not write to stdout');
            assert.ok(r.stderr.includes('no entry'), 'the reason is missing');
        });

        it('exits 1 on an unknown option, with the usage on stderr', () => {
            var r = man(['--bogus']);

            assert.equal(r.code, 1);
            assert.equal(r.stdout, '');
            assert.ok(r.stderr.includes('Usage: fibjs --man'), 'the usage is missing');
        });
    });
});
