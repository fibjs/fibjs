// `fibjs --check` built-in types regression tests.
//
// The checker carries the built-in types of the runtime (the embedded
// `@fibjs/types` corpus built by tools/gen_builtin_types.js and exposed as
// read-only virtual files under `@fibjs/types/`), so a
// project without node_modules must know http/fs/... and the fibjs globals,
// user errors must still be reported, and --no-builtin-types must fall back
// to the behaviour without the embedded types.
//
// @types/node never joins a checked program (a dependency's directive, a
// `types` entry, or the default type-roots scan alike); --no-builtin-types is
// the way out for a node-targeted project.
//
// Every scenario runs in a temp directory: tsc searches tsconfig.json upwards
// and the repository root has one. The suite spawns the binary through
// process.execPath, so it is fibjs only.

var { describe, it, before, after } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var child_process = require('child_process');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

function runCheck(cwd, args) {
    var r = child_process.spawnSync(process.execPath, ['--check'].concat(args || []), {
        encoding: 'utf8',
        cwd: cwd,
        input: ''
    });

    return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function errors(text) {
    return (text.match(/error TS/g) || []).length;
}

function readBuiltin(rel) {
    return fs.readTextFile('@fibjs/types/' + rel);
}

describe('fibjs --check built-in types', { skip: !isFibjs }, () => {
    var scratch;

    before(() => {
        scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-check-types-'));
    });

    after(() => {
        fs.rmSync(scratch, { recursive: true, force: true });
    });

    it('knows the built-in modules and globals without node_modules', () => {
        var dir = path.join(scratch, 'bare');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "import http from 'http';",
            "import fs from 'fs';",
            "const req = new http.Request('http://x/');",
            'const h: Class_Headers = req.headers;',
            "const buf: Class_Buffer | string = fs.readFileSync('.');",
            "const b = Buffer.from('abc');",
            'const home: string | undefined = process.env.HOME;',
            'const r = require("fs");',
            'console.log(req, h, buf, b, home, r);'
        ].join('\n'));

        var r = runCheck(dir, ['a.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('still reports the errors of the checked files', () => {
        var dir = path.join(scratch, 'user-error');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'b.ts'), [
            "import http from 'http';",
            "const req = new http.Request('http://x/');",
            'req.nope();'
        ].join('\n'));

        var r = runCheck(dir, ['b.ts']);

        assert.equal(errors(r.stdout + r.stderr), 1, r.stdout + r.stderr);
        assert.ok((r.stdout + r.stderr).includes('nope'), 'the user error is missing');
    });

    it('reports diagnostics located in the built-in types when skipLibCheck is off', () => {
        // The embedded declaration files are checked like any other library
        // when skipLibCheck is disabled; their own diagnostics must not be
        // filtered out. A conflicting global declaration surfaces TS2403 in
        // the built-in globals file.
        var dir = path.join(scratch, 'builtin-diagnostic');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: false },
            files: ['a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), 'declare var Buffer: string;\n');

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(r.code, 2, text);
        assert.ok(/@fibjs[\\/]types/.test(text),
            'the diagnostic must point at the built-in types: ' + text);
        assert.ok(text.includes('TS2403'),
            'the built-in declaration conflict must be reported: ' + text);
        assert.ok(text.includes('globals.d.ts'),
            'the built-in globals file must be named: ' + text);
    });

    it('types the callable modules and the callable instances', () => {
        var dir = path.join(scratch, 'callable');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'callable.ts'), [
            "import assert from 'assert';",
            "import nassert from 'node:assert';",
            "import { describe, it, xit, todo } from 'test';",
            "import test from 'test';",
            "import suite from 'test_suite';",
            "import ntest from 'node:test';",
            "import util from 'util';",
            'assert.ok(1);',
            'assert(1);',
            'nassert.ok(1);',
            "describe('suite', () => { it('case', () => {}); });",
            "suite('nested', () => {});",
            "test('item', () => {});",
            "ntest('node item', () => {});",
            "xit('paused', () => {});",
            "todo('planned', () => {});",
            "it.skip('skip', () => {});",
            "it.only('only', () => {});",
            "it.todo('later');",
            'test.assert(1);',
            "const log = util.debuglog('section');",
            "log('direct');",
            'console.log(log);'
        ].join('\n'));

        // The modules are callable objects: `operator(...)` in the IDL becomes
        // a function merged with the module namespace and published with
        // `export =` (the shape @types/node gives `node:test`), so the aliases
        // (`describe`, `it`, `assert.ok`, ...) are callable too.
        var r = runCheck(dir, ['callable.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // ... and the call signatures are typed, not `any`
        fs.writeFileSync(path.join(dir, 'callable-bad.ts'), [
            "import assert from 'assert';",
            "import test from 'test';",
            'assert(1, 2, 3);',
            "test.nonexistent('x', () => {});"
        ].join('\n'));

        r = runCheck(dir, ['callable-bad.ts']);

        assert.equal(errors(r.stdout + r.stderr), 2, r.stdout + r.stderr);
    });

    it('types the assert/strict module under its runtime name', () => {
        var dir = path.join(scratch, 'assert-strict');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'strict.ts'), [
            "import strict from 'assert/strict';",
            "import nstrict from 'node:assert/strict';",
            "import { deepStrictEqual } from 'node:assert/strict';",
            "import assert from 'assert';",
            'strict.deepStrictEqual(1, 1);',
            'nstrict.ok(1);',
            'deepStrictEqual(1, 1);',
            'assert.strict(true);',
            '// @ts-expect-error the parameters are typed, not any',
            'strict.deepStrictEqual(1);'
        ].join('\n'));

        // the runtime registers the strict assert API as `assert/strict`
        // (SandBox::installGlobal) with the fibjs:/node: prefixes; the
        // declarations use that name, so `node:assert/strict` types and the
        // `assert.strict` alias agrees
        var r = runCheck(dir, ['strict.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // `assert_strict` is not a runtime module name; the types refuse it too
        fs.writeFileSync(path.join(dir, 'bad.ts'), "import bad from 'assert_strict';");

        r = runCheck(dir, ['bad.ts']);

        assert.equal(errors(r.stdout + r.stderr), 1, r.stdout + r.stderr);
    });

    it('keeps the callable and export= declarations in their documented shapes', () => {
        // The callable modules and the class call signatures are corpus facts:
        // a class declaration cannot hold a call signature (TS1068) and
        // `export *` cannot re-export an `export =` module (TS2498), so the
        // generated shapes are asserted here directly.
        [['test', 'test'], ['test_suite', 'test_suite'],
            ['assert', 'assert'], ['assert_strict', 'assert/strict']
        ].forEach(([unit, declared]) => {
            var rel = 'dts/module/' + unit + '.d.ts';
            var text = readBuiltin(rel);

            assert.ok(text, rel + ' is missing');
            assert.ok(text.includes("declare module '" + declared + "' {"),
                rel + " must declare the runtime name '" + declared + "'");
            assert.ok(new RegExp('^    function ' + unit + '\\(', 'm').test(text),
                rel + ' must declare the call overloads as functions named after the module');
            assert.ok(text.includes('namespace ' + unit + ' {'), rel + ' must merge a namespace');
            assert.ok(text.includes('export = ' + unit + ';'), rel + ' must publish with export =');
        });

        // the alias chain must point at the runtime module names
        assert.ok(readBuiltin('dts/module/assert.d.ts').includes("const strict: typeof import ('assert/strict');"),
            'assert.strict must reference assert/strict');
        assert.ok(readBuiltin('dts/module/test.d.ts').includes("const describe: typeof import ('test_suite');"),
            'test.describe must reference test_suite');

        // a class declaration cannot hold a call signature (TS1068): the
        // ConsoleObject signatures merge in through a sibling interface
        var consoleObject = readBuiltin('dts/interface/ConsoleObject.d.ts');
        var mergedAt = consoleObject.indexOf('declare interface Class_ConsoleObject');
        // the anonymous form: the named members (`log(...args: any[]): void;`)
        // must not count
        var callSignature = /^    \(\.\.\.args: any\[\]\): void;$/m;

        assert.ok(mergedAt > 0, 'the merged interface is missing');
        assert.ok(consoleObject.slice(0, mergedAt).includes('declare class Class_ConsoleObject'),
            'the class declaration is missing');
        assert.ok(!callSignature.test(consoleObject.slice(0, mergedAt)),
            'the class body must not hold the call signature');
        assert.ok(callSignature.test(consoleObject.slice(mergedAt)),
            'the merged interface must carry the call signature');

        // `export *` cannot re-export an `export =` module (TS2498): the
        // fibjs:/node: aliases bind and re-export the entity instead
        var prefixed = readBuiltin('dts/_builtin/prefixed-modules.d.ts');

        [['test', 'test'], ['assert', 'assert'], ['assert/strict', 'assert_strict']].forEach(([name, bind]) => {
            assert.ok(prefixed.includes('declare module "node:' + name + '" { import ' + bind + ' = require("' + name + '"); export = ' + bind + '; }'),
                'node:' + name + ' must bind and re-export the export = entity');
            assert.ok(!prefixed.includes('export * from "' + name + '"'),
                'export * from "' + name + '" would be TS2498');
        });
    });

    it('--no-builtin-types falls back to the types-less behaviour', () => {
        var dir = path.join(scratch, 'bare');
        var r = runCheck(dir, ['--no-builtin-types', 'a.ts']);

        assert.ok(errors(r.stdout + r.stderr) > 0,
            'the fallback must not know the built-in types: ' + r.stdout + r.stderr);
    });

    it('a project that lists DOM keeps the browser types and skips the built-in ones', () => {
        var dir = path.join(scratch, 'dom-project');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { lib: ['ES2020', 'DOM'], types: [] }
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            'const b: Blob = new Blob([]);',
            'const buf: Class_Buffer = Buffer.from("a");',
            'console.log(b, buf);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.ok(text.includes('note: the project lists DOM in `lib`'),
            'the skip note is missing: ' + text);
        assert.ok(text.includes("Cannot find name 'Class_Buffer'"),
            'the built-in types must not be attached: ' + text);
        assert.ok(!text.includes("'Blob'"),
            'the browser Blob must be the one in play (no built-in one): ' + text);
    });

    it('rejects a DOM lib reference in a root file while the built-in types are attached', () => {
        var dir = path.join(scratch, 'dom-root-ref');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            '/// <reference lib="dom" />',
            'const x: number = 1;',
            'console.log(x);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(r.code, 2, text);
        assert.ok(text.includes('error TS9001'), 'the DOM refusal error is missing: ' + text);
        assert.ok(text.includes("DOM lib reference 'dom'"), 'the refused lib must be named: ' + text);
        assert.ok(text.includes('tsconfig `lib`'),
            'the error must point at the project tsconfig option: ' + text);
        assert.ok(text.includes('remove the reference'),
            'the error must offer removing the reference: ' + text);

        // --no-builtin-types is stock tsc: the default lib includes DOM and
        // the reference is fine.
        r = runCheck(dir, ['--no-builtin-types']);
        assert.equal(r.code, 0, r.stdout + r.stderr);
    });

    it('rejects a direct lib.dom.d.ts include while the built-in types are attached', () => {
        var dir = path.join(scratch, 'dom-direct-include');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'lib.dom.d.ts'), 'declare const domMarker: number;\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['lib.dom.d.ts', 'a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), 'const x: number = 1;\nconsole.log(x);\n');

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(r.code, 2, text);
        assert.ok(text.includes('error TS9001'), 'the DOM refusal error is missing: ' + text);
        assert.ok(text.includes('DOM lib file'), 'the direct lib.dom include must be refused: ' + text);
    });

    it('checks a browser project with DOM lib normally', () => {
        var dir = path.join(scratch, 'dom-browser-ok');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { lib: ['ES2020', 'DOM'], types: [], strict: true, skipLibCheck: true }
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            'const d: Document = document;',
            'const b: Blob = new Blob([]);',
            'console.log(d, b);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(r.code, 0, text);
        assert.ok(text.includes('note: the project lists DOM in `lib`'), text);
    });

    it('reports the dependency file and import chain for a DOM lib reference', () => {
        var dir = path.join(scratch, 'dom-dep-ref');

        fs.mkdirSync(path.join(dir, 'node_modules', 'domdep'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'node_modules', 'domdep', 'package.json'),
            JSON.stringify({ name: 'domdep', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', 'domdep', 'index.d.ts'), [
            '/// <reference lib="dom" />',
            'export declare const v: number;'
        ].join('\n') + '\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['main.ts']
        }));
        fs.writeFileSync(path.join(dir, 'main.ts'), [
            "import { v } from 'domdep';",
            'console.log(v);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = (r.stdout + r.stderr).replace(/\\/g, '/');

        assert.equal(r.code, 2, text);
        assert.ok(text.includes('error TS9001'), 'the DOM refusal error is missing: ' + text);
        assert.ok(text.includes('domdep/index.d.ts'),
            'the dependency file must be named: ' + text);
        assert.ok(text.includes('main.ts:1') && text.includes(' -> '),
            'the import chain must be included: ' + text);
    });

    it('reports a dependency lib.d.ts that pulls in DOM', () => {
        // A package's lib.d.ts may be reached through a reference path rather
        // than a module import; the refusal still names the chain.
        var dir = path.join(scratch, 'dom-dep-lib');

        fs.mkdirSync(path.join(dir, 'node_modules', 'libdep'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'node_modules', 'libdep', 'package.json'),
            JSON.stringify({ name: 'libdep', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', 'libdep', 'index.d.ts'), [
            '/// <reference path="./lib.d.ts" />',
            'export declare const v: number;'
        ].join('\n') + '\n');
        fs.writeFileSync(path.join(dir, 'node_modules', 'libdep', 'lib.d.ts'), [
            '/// <reference lib="dom" />',
            'declare const dummy: number;'
        ].join('\n') + '\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['main.ts']
        }));
        fs.writeFileSync(path.join(dir, 'main.ts'), [
            "import { v } from 'libdep';",
            'console.log(v);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = (r.stdout + r.stderr).replace(/\\/g, '/');

        assert.equal(r.code, 2, text);
        assert.ok(text.includes('error TS9001'), 'the DOM refusal error is missing: ' + text);
        assert.ok(text.includes('libdep/lib.d.ts'), 'the lib.d.ts file must be named: ' + text);
        assert.ok(text.includes('libdep/index.d.ts:1') && text.includes(' -> '),
            'the reference chain must be included: ' + text);
    });

    it('checks project references separately and rejects DOM imported into a built-in root', () => {
        var dir = path.join(scratch, 'dom-refs');
        var child = path.join(dir, 'child');

        fs.mkdirSync(child, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['main.ts'],
            references: [{ path: './child' }]
        }));
        fs.writeFileSync(path.join(dir, 'main.ts'), [
            "import { childValue } from './child/child';",
            'console.log(childValue);'
        ].join('\n'));
        fs.writeFileSync(path.join(child, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { lib: ['ES2020', 'DOM'], types: [], strict: true, skipLibCheck: true, composite: true },
            include: ['child.ts']
        }));
        fs.writeFileSync(path.join(child, 'child.ts'), [
            '/// <reference lib="dom" />',
            'export const childValue: number = 1;',
            'const d: Document = document;',
            'console.log(d);'
        ].join('\n'));

        // The browser child checks under its own tsconfig without errors.
        var childResult = runCheck(child, []);
        var childText = childResult.stdout + childResult.stderr;
        assert.equal(childResult.code, 0, childText);
        assert.ok(childText.includes('note: the project lists DOM in `lib`'), childText);

        // The built-in root rejects the DOM lib that arrived through the
        // referenced project's source, naming the file and chain.
        var r = runCheck(dir, []);
        var text = (r.stdout + r.stderr).replace(/\\/g, '/');

        assert.equal(r.code, 2, text);
        assert.ok(text.includes('error TS9001'), 'the DOM refusal error is missing: ' + text);
        assert.ok(text.includes('child/child.ts'), 'the referenced source must be named: ' + text);
        assert.ok(text.includes('main.ts:1') && text.includes('child.ts'),
            'the import chain must be included: ' + text);
    });

    it('checks composite project references without rootDir or unlisted-file floods', () => {
        var dir = path.join(scratch, 'refs-monorepo');
        var lib = path.join(dir, 'packages', 'lib');
        var libSrc = path.join(lib, 'src');
        var appSrc = path.join(dir, 'src');

        fs.mkdirSync(libSrc, { recursive: true });
        fs.mkdirSync(appSrc, { recursive: true });
        fs.writeFileSync(path.join(lib, 'tsconfig.json'), JSON.stringify({
            compilerOptions: {
                composite: true, declaration: true, declarationMap: true, incremental: true,
                rootDir: 'src', outDir: 'dist', strict: true, types: [], skipLibCheck: true,
                module: 'esnext', moduleResolution: 'bundler', target: 'es2022'
            },
            include: ['src']
        }));
        fs.writeFileSync(path.join(libSrc, 'index.ts'), 'export const libValue: number = 1;\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: {
                composite: true, declaration: true, declarationMap: true, incremental: true,
                rootDir: 'src', outDir: 'dist', strict: true, types: [], skipLibCheck: true,
                module: 'esnext', moduleResolution: 'bundler', target: 'es2022',
                paths: { '@fixture/lib': ['./packages/lib/src/index.ts'] }
            },
            include: ['src'],
            references: [{ path: './packages/lib' }]
        }));
        fs.writeFileSync(path.join(appSrc, 'main.ts'), [
            "import { libValue } from '@fixture/lib';",
            'export const doubled: number = libValue * 2;'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;
        assert.equal(errors(text), 0, text);

        fs.writeFileSync(path.join(libSrc, 'index.ts'), 'export const libValue: string = 1;\n');
        r = runCheck(dir, []);
        text = r.stdout + r.stderr;
        assert.equal(r.code, 2, text);
        assert.ok(text.includes('TS2322'), 'the referenced project error must be reported: ' + text);
        assert.ok(text.includes('packages/lib/src/index.ts'),
            'the referenced project source must be named: ' + text);
        assert.ok(!text.includes('TS6059'), 'rootDir violations must not be reported: ' + text);
        assert.ok(!text.includes('TS6307'), 'unlisted-file violations must not be reported: ' + text);
    });

    it('types HttpRequest body iteration, os.platform and optional LookupFunction family', () => {
        var dir = path.join(scratch, 'remaining-type-gaps');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "import * as http from 'node:http';",
            "import * as net from 'node:net';",
            "import * as os from 'node:os';",
            'const req = new http.Request();',
            'const complete: boolean = req.complete;',
            'async function consume() {',
            '    for await (const chunk of req)',
            '        console.log(chunk);',
            '}',
            'const platform: NodeJS.Platform = os.platform();',
            'const corePlatform: FIBJS.Platform = os.platform();',
            'const lookup: net.LookupFunction = (hostname, options, callback) => {',
            '    callback(null, "127.0.0.1");',
            '    callback(null, "127.0.0.1", 4);',
            '    callback(null, [{ address: "127.0.0.1", family: 4 }]);',
            '    console.log(hostname, options);',
            '};',
            'console.log(req, complete, consume, platform, corePlatform, lookup);'
        ].join('\n'));

        var r = runCheck(dir, []);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('keeps @types/node out when a dependency references it and the types exclude node', () => {
        // undici-types (reached through @anthropic-ai/sdk) carries
        // `/// <reference types="node" />`. The directive resolves against the
        // type roots and ignores the project's `types` list, so without the
        // refusal the whole @types/node global set would join the built-in
        // ones and the two Buffer/WebSocket/... sets would fight.
        var dir = path.join(scratch, 'node-reference');

        fs.mkdirSync(path.join(dir, 'node_modules', '@types', 'node'), { recursive: true });
        fs.mkdirSync(path.join(dir, 'node_modules', 'dep'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'node', 'package.json'),
            JSON.stringify({ name: '@types/node', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'node', 'index.d.ts'),
            'declare var Buffer: { from(value: string): { node: true } };\n');
        fs.writeFileSync(path.join(dir, 'node_modules', 'dep', 'package.json'),
            JSON.stringify({ name: 'dep', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', 'dep', 'index.d.ts'),
            '/// <reference types="node" />\nexport declare function f(): void;\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: [], strict: true, skipLibCheck: true },
            files: ['a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "import { f } from 'dep';",
            "const b: Class_Buffer = Buffer.from('abc');",
            'f();',
            'console.log(b);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(errors(text), 0, text);
        assert.ok(text.includes('the reference is not resolved'),
            'the refusal note is missing: ' + text);

        // the flip side: a `types` list naming node changes nothing - the
        // program never carries @types/node, and the built-in globals stay
        // (they are not dropped for a node-named project)
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: ['node'], strict: true, skipLibCheck: true },
            files: ['b.ts']
        }));
        fs.writeFileSync(path.join(dir, 'b.ts'), [
            "import { f } from 'dep';",
            "const b: Class_Buffer = Buffer.from('abc');",
            'f();',
            'console.log(b);'
        ].join('\n'));

        r = runCheck(dir, []);
        text = r.stdout + r.stderr;

        assert.equal(errors(text), 0, text);
        assert.ok(text.includes('not loaded'),
            'the refusal note for the `types` entry is missing: ' + text);

        r = runCheck(dir, ['--listFilesOnly']);

        assert.ok(!r.stdout.includes('@types/node'),
            'a `types` entry naming node must not load it: ' + r.stdout);
    });

    it('keeps @types/node out of a DOM project whose types exclude node as well', () => {
        // the refusal is not tied to the fibjs built-in types: a browser
        // project that pinned its `types` gets the same policy, so node-only
        // globals (process, Buffer, ...) do not type-check in browser code
        // just because a dependency references them.
        var dir = path.join(scratch, 'node-reference-browser');

        fs.mkdirSync(path.join(dir, 'node_modules', '@types', 'node'), { recursive: true });
        fs.mkdirSync(path.join(dir, 'node_modules', 'dep'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'node', 'package.json'),
            JSON.stringify({ name: '@types/node', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'node', 'index.d.ts'),
            'declare var Buffer: { from(value: string): { node: true } };\n');
        fs.writeFileSync(path.join(dir, 'node_modules', 'dep', 'package.json'),
            JSON.stringify({ name: 'dep', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', 'dep', 'index.d.ts'),
            '/// <reference types="node" />\nexport declare function f(): void;\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { lib: ['ES2020', 'DOM'], types: [], strict: true, skipLibCheck: true },
            files: ['a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "import { f } from 'dep';",
            'const d: Document = document;',
            'f();',
            'console.log(d);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(errors(text), 0, text);
        assert.ok(text.includes('the reference is not resolved'),
            'the refusal note is missing: ' + text);

        // the program itself must not carry the node globals
        r = runCheck(dir, ['--listFilesOnly']);
        assert.ok(!r.stdout.includes('@types/node'),
            'the refused program must not contain @types/node: ' + r.stdout);

        // the flip side: a `types` list naming node changes nothing here either
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { lib: ['ES2020', 'DOM'], types: ['node'], strict: true, skipLibCheck: true },
            files: ['a.ts']
        }));

        r = runCheck(dir, ['--listFilesOnly']);

        assert.ok(!r.stdout.includes('@types/node'),
            'a checked program never carries @types/node: ' + r.stdout);
    });

    it('never auto-includes @types/node (a `types: ["*"]` scan is refused too)', () => {
        // the package sits in node_modules and the project scans the type
        // roots with `types: ["*"]`: stock tsc would load it. A checked
        // program does not - the built-in globals stay the environment, the
        // misleading TS2688 ("the package is installed") is not reported, and
        // the refusal is said once.
        var dir = path.join(scratch, 'node-auto-include');

        fs.mkdirSync(path.join(dir, 'node_modules', '@types', 'node'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'node', 'package.json'),
            JSON.stringify({ name: '@types/node', types: 'index.d.ts' }));
        fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'node', 'index.d.ts'),
            'declare var Buffer: { from(value: string): { node: true } };\n');
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { types: ['*'], skipLibCheck: true }
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "const b: Class_Buffer = Buffer.from('abc');",
            'console.log(b);'
        ].join('\n'));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(errors(text), 0, text);
        assert.ok(text.includes('not loaded'),
            'the auto-include refusal note is missing: ' + text);

        r = runCheck(dir, ['--listFilesOnly']);

        assert.ok(!r.stdout.includes('@types/node'),
            'the default scan must not pull @types/node in: ' + r.stdout);
    });

    it('the default lib of a fibjs project is es-only', () => {
        var dir = path.join(scratch, 'bare');

        fs.writeFileSync(path.join(dir, 'dom.ts'), 'const d = document; console.log(d);');

        var r = runCheck(dir, ['dom.ts']);

        assert.ok((r.stdout + r.stderr).includes("Cannot find name 'document'"),
            'lib.dom must not come in through the compiler defaults: ' + r.stdout + r.stderr);
    });

    it('types the Buffer surface and keeps the removed constructor untyped', () => {
        var dir = path.join(scratch, 'buffer');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'ok.ts'), [
            "const a: Class_Buffer = Buffer.from('abc');",
            'const b: Class_Buffer = Buffer.alloc(3);',
            "const c: Class_Buffer = Buffer.concat([Buffer.from('a')]);",
            "const n: number = Buffer.byteLength('x');",
            'const u8: Uint8Array = a;',
            'console.log(a, b, c, n, u8);'
        ].join('\n'));

        var r = runCheck(dir, ['ok.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // `new Buffer(...)` was removed from the typed surface on purpose
        // (plans/buffer-types-refactor-2026-10-01.md §2.3): the runtime keeps
        // accepting it through the JS layer, the d.ts must not offer it.
        fs.writeFileSync(path.join(dir, 'new.ts'), 'const x = new Buffer(3);');
        r = runCheck(dir, ['new.ts']);

        assert.ok(errors(r.stdout + r.stderr) > 0,
            'new Buffer must remain a type error: ' + r.stdout + r.stderr);
    });

    it('accepts the binary sources the runtime converts and types WebSocketMessage.data', () => {
        var dir = path.join(scratch, 'binary-input');

        fs.mkdirSync(dir, { recursive: true });

        // GetArgumentValue(..., obj_ptr<Buffer_base>&) wraps any ArrayBuffer
        // view or buffer, so the input positions of a Buffer parameter must
        // accept them; the outputs keep the exact Class_Buffer.
        fs.writeFileSync(path.join(dir, 'ok.ts'), [
            "import http from 'http';",
            "import mq from 'mq';",
            'const u8 = new Uint8Array([1, 2, 3]);',
            'const res = new http.Response();',
            'res.write(u8);',
            'res.write(u8.buffer);',
            'res.write(new DataView(u8.buffer));',
            "res.write('text');",
            'const msg = new mq.Message();',
            'msg.write(u8);',
            'msg.write(u8.buffer);',
            "msg.write('text');",
            "const sock = new WebSocket('ws://127.0.0.1/');",
            'sock.onmessage = (message) => {',
            '    if (typeof message.data === \'string\')',
            '        console.log(message.data.toUpperCase());',
            '    else if (message.data) {',
            '        const bytes: Class_Buffer = message.data;',
            '        console.log(bytes.length);',
            '    }',
            '};'
        ].join('\n'));

        var r = runCheck(dir, ['ok.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // data is String | Buffer | null: a member of neither type is an error
        // (an `any` used to accept the dead `message.data.string()` branch)
        fs.writeFileSync(path.join(dir, 'data.ts'), [
            "const sock = new WebSocket('ws://127.0.0.1/');",
            'sock.onmessage = (message) => {',
            '    message.data.string();',
            '};'
        ].join('\n'));

        r = runCheck(dir, ['data.ts']);

        assert.ok((r.stdout + r.stderr).includes("Property 'string' does not exist"),
            'the data union must reject absent members: ' + r.stdout + r.stderr);

        // the widened input still rejects a value no alternative converts
        fs.writeFileSync(path.join(dir, 'bad.ts'), [
            "import http from 'http';",
            'const res = new http.Response();',
            'res.write(42);'
        ].join('\n'));

        r = runCheck(dir, ['bad.ts']);

        assert.ok(errors(r.stdout + r.stderr) > 0,
            'a number must stay a type error: ' + r.stdout + r.stderr);
    });

    it('closes the audited type gaps (process.exit/globalThis.fetch/URL/placeholder merge)', () => {
        var dir = path.join(scratch, 'audit-gaps');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'gaps.ts'), [
            // process.exit terminates the process: the narrowing must work
            'function die(): never { process.exit(1); }',
            'const f: typeof fetch = globalThis.fetch;',
            "const b: Blob = new Blob(['x']);",
            "const e: Event = new Event('t');",
            'const et: EventTarget = new EventTarget();',
            'const fd: FormData = new FormData();',
            // the URL base accepts a string and a UrlObject alike
            "const rel = new URL('./a', new URL('https://x/'));",
            "const rel2 = new URL('./a', 'https://x/');",
            'console.log(die, f, b, e, et, fd, rel, rel2);'
        ].join('\n'));

        var r = runCheck(dir, ['gaps.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // @types/react's `declare global { interface Blob {} }` placeholder
        // must merge with the built-in `interface Blob extends Class_Blob {}`
        // instead of shadowing the value (the TS2693 of the audit)
        fs.writeFileSync(path.join(dir, 'placeholder.ts'), [
            'declare global { interface Blob {} }',
            'export {};'
        ].join('\n'));
        fs.writeFileSync(path.join(dir, 'use.ts'),
            'export const use = (x: unknown) => x instanceof Blob;');

        r = runCheck(dir, ['placeholder.ts', 'use.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('narrows global and globalThis to the global object type', () => {
        var dir = path.join(scratch, 'globals-object');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'ok.ts'), [
            "import { global as g, globalThis as gt } from 'global';",
            'const b1: typeof Buffer = global.Buffer;',
            'const b2: Class_Buffer = g.Buffer.from("x");',
            'const b3: Class_Buffer = gt.Buffer.from("x");',
            'const same: typeof globalThis = global;',
            'const read: typeof g = globalThis;',
            'const gc: () => void = global.gc;',
            'const buf: typeof Buffer = globalThis.Buffer;',
            'const de: DOMException = new DOMException("boom", "AbortError");',
            'const deCode: number = de.code;',
            'const deName: string = de.name;',
            'const ae: AbortError = new AbortError("aborted");',
            'const te: TimeoutError = new TimeoutError("timeout");',
            'console.log(b1, b2, b3, same, read, gc, buf, de, deCode, deName, ae, te);'
        ].join('\n'));

        var r = runCheck(dir, ['ok.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // no index signature: undeclared global properties are type errors
        fs.writeFileSync(path.join(dir, 'bad.ts'), [
            'global.zzz;',
            'globalThis.zzz;'
        ].join('\n'));

        r = runCheck(dir, ['bad.ts']);
        assert.equal(errors(r.stdout + r.stderr), 2, r.stdout + r.stderr);
        assert.ok((r.stdout + r.stderr).includes('no index signature'),
            'global/globalThis must not expose an index signature: ' + r.stdout + r.stderr);
    });

    it('types the global Response as HttpResponsePromise with promise json', () => {
        var dir = path.join(scratch, 'response-promise');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'response.ts'), [
            "import http from 'http';",
            "const ctor: typeof Response = Response;",
            "const r: Response = new Response('{\"a\":1}');",
            'const p: Promise<unknown> = r.json();',
            'const j: Response = Response.json({ a: 1 });',
            'const jp: Promise<unknown> = Response.json({ a: 1 }).json();',
            "const red: Response = Response.redirect('https://example.com/');",
            'const errResp: Response = Response.error();',
            'const hr: Class_HttpResponsePromise = new Response();',
            'const same: typeof Class_HttpResponsePromise = Response;',
            'console.log(ctor, p, j, jp, red, errResp, hr, same);'
        ].join('\n'));

        var r = runCheck(dir, ['response.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('exposes the event init dictionaries and event constructors globally', () => {
        var dir = path.join(scratch, 'event-types');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'events.ts'), [
            'const init: EventInit = { bubbles: true, cancelable: true };',
            'const closeInit: CloseEventInit = { code: 1000, reason: "ok", wasClean: true };',
            "const ce: CloseEvent = new CloseEvent('close', closeInit);",
            "const ee: ErrorEvent = new ErrorEvent('error', { message: 'x', error: 1 });",
            'const errorInit: ErrorEventInit = { message: "x" };',
            'const pe: ProgressEvent = new ProgressEvent("progress", { lengthComputable: true, loaded: 1, total: 2 });',
            'const progressInit: ProgressEventInit = { loaded: 1 };',
            'const me: MessageEvent = new MessageEvent("message", { data: 1, bubbles: true });',
            'const messageInit: MessageEventInit = { data: 1 };',
            'const custom: CustomEvent<number> = new CustomEvent("c", { detail: 1, bubbles: true });',
            'const ev: Event = ce;',
            'console.log(init, ce, ee, errorInit, pe, progressInit, me, messageInit, custom, ev);'
        ].join('\n'));

        var r = runCheck(dir, ['events.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        fs.writeFileSync(path.join(dir, 'bad-events.ts'), [
            "const ce = new CloseEvent('close', { code: 'bad' });",
            "const pe = new ProgressEvent('progress', { loaded: 'bad' });",
            'console.log(ce, pe);'
        ].join('\n'));

        r = runCheck(dir, ['bad-events.ts']);
        assert.ok(errors(r.stdout + r.stderr) >= 2, r.stdout + r.stderr);
    });

    it('types child_process Node callback forms, ExecException and SpawnSyncReturns', () => {
        var dir = path.join(scratch, 'child-process-types');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'cp.ts'), [
            "import * as cp from 'child_process';",
            'const opts: cp.ExecOptions = { encoding: "utf8", maxBuffer: 1024, shell: "/bin/sh" };',
            'const fileOpts: cp.ExecFileOptionsWithStringEncoding = { encoding: "utf8" };',
            'const stdio: cp.StdioOptions = ["pipe", "ignore"];',
            'const child1: Class_ChildProcess = cp.exec("echo hi", (err, stdout, stderr) => {',
            '    if (err) {',
            '        const code: number | undefined = err.code;',
            '        const killed: boolean | undefined = err.killed;',
            '        const signal: string | null | undefined = err.signal;',
            '        const cmd: string | undefined = err.cmd;',
            '        console.log(code, killed, signal, cmd);',
            '    }',
            '    const out: string = stdout;',
            '    const errors: string = stderr;',
            '    console.log(out, errors);',
            '});',
            'const child2: Class_ChildProcess = cp.execFile("echo", ["hi"], opts, (err, stdout, stderr) => {',
            '    const e: cp.ExecException | null = err;',
            '    const out: Class_Buffer | string | null = stdout;',
            '    const errors: Class_Buffer | string | null = stderr;',
            '    console.log(e, out, errors);',
            '});',
            'const child3: Class_ChildProcess = cp.execFile("echo", ["hi"], { encoding: "buffer" }, (err, stdout, stderr) => {',
            '    const b: Class_Buffer = stdout;',
            '    const e: Class_Buffer = stderr;',
            '    console.log(err, b, e);',
            '});',
            'const child4: Class_ChildProcess = cp.execFile("echo", (err, stdout, stderr) => {',
            '    const out: string = stdout;',
            '    const e: string = stderr;',
            '    console.log(err, out, e);',
            '});',
            'const child5: Class_ChildProcess = cp.execFile("echo", ["hi"], (err, stdout, stderr) => {',
            '    const out: string = stdout;',
            '    const e: string = stderr;',
            '    console.log(err, out, e);',
            '});',
            'const child6: Class_ChildProcess = cp.execFile("echo", ["hi"], { stdio: "pty", encoding: "utf8" }, (err, stdout, stderr) => {',
            '    const out: string = stdout;',
            '    const e: string = stderr;',
            '    console.log(err, out, e);',
            '});',
            'const child7: Class_ChildProcess = cp.execFile("echo", ["hi"], { stdio: "inherit" }, (err, stdout, stderr) => {',
            '    const out: Class_Buffer | string | null = stdout;',
            '    const e: Class_Buffer | string | null = stderr;',
            '    console.log(err, out, e);',
            '});',
            'const runChild: Class_ChildProcess = cp.run("echo", ["hi"], (err, code) => {',
            '    const e: Error | null | undefined = err;',
            '    const exitCode: number = code;',
            '    console.log(e, exitCode);',
            '});',
            'const syncBuf: cp.SpawnSyncReturns = cp.spawnSync("echo", ["hi"]);',
            'const syncBufOut: Class_Buffer = cp.spawnSync("echo", ["hi"]).stdout;',
            'const syncStr: cp.SpawnSyncReturns<string> = cp.spawnSync("echo", ["hi"], { encoding: "utf8" });',
            'const syncStrOut: string = cp.spawnSync("echo", ["hi"], { encoding: "utf8" }).stdout;',
            'const syncPtyOut: string = cp.spawnSync("echo", ["hi"], { stdio: "pty", encoding: "utf8" }).stdout;',
            'const syncPipeArrayOut: string = cp.spawnSync("echo", ["hi"], { stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" }).stdout;',
            'const syncInherit: cp.SpawnSyncReturns = cp.spawnSync("echo", ["hi"], { stdio: "inherit" });',
            'const outBuf: Class_Buffer = cp.execFileSync("echo", ["hi"]);',
            'const outStr: string = cp.execFileSync("echo", ["hi"], { encoding: "utf8" });',
            'const shellBuf: Class_Buffer = cp.execSync("echo hi");',
            'const shellStr: string = cp.execSync("echo hi", { encoding: "utf8" });',
            'console.log(opts, fileOpts, stdio, child1, child2, child3, child4, child5, child6, child7,',
            '    syncBuf, syncBufOut, syncStr, syncStrOut, syncPtyOut, syncInherit, outBuf, outStr, shellBuf, shellStr);'
        ].join('\n'));

        var r = runCheck(dir, ['cp.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('accepts the Handler conversion face the IDL declares', () => {
        var dir = path.join(scratch, 'handler-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'handler.ts'), [
            "import http from 'http';",
            "import http2 from 'http2';",
            "import net from 'net';",
            "import tls from 'tls';",
            "import mq from 'mq';",
            // the IDL declares the parameter as
            // `Handler|Handler[]|HandlerMap|String|Function(...) => void`: the
            // callable alternative carries the shapes the runtime converts
            // into a Handler, so --strict gives the arrow parameters their
            // contextual type (no TS7006) and the declared parameter types
            "http.createServer((req, res) => { const h: Class_Headers = req.headers; res.write('x'); res.end(); });",
            "http.createServer({ '/': (req: any, res: any) => { } });",
            "http.createServer({ '/nested': { '/leaf': (req: any, res: any) => { } } });",
            "http.createServer({ '/list': [(req: any, res: any) => { }] });",
            "const app: FIBJS.HandlerMap = { '/a': (req: any, res: any) => { } };",
            "http.createServer('./www');",
            "http.createServer('http://backend');",
            "http.createServer([new mq.Handler((req: any, res: any) => { })]);",
            'new http.Server((req, res) => { req.method; res.end(); });',
            "new http.Handler('./www');",
            'net.createServer((sock) => { sock.remotePort; sock.end(); });',
            'new net.TcpServer(0, (sock) => { sock.remotePort; sock.end(); });',
            'tls.createServer({}, (sock) => { sock.alpnProtocol; sock.end(); });',
            'http2.createServer({}, (req, res) => { req.method; res.end(); });',
            'const r = new mq.Routing({});',
            "r.get('/x/*', (req, p1, res) => { req.value; console.log(p1, res); });",
            "r.append('/x', './www');",
            'mq.invoke((req: any) => { req; }, new mq.Routing({}));',
            'console.log(http, http2, net, tls, mq, r);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'handler.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // the callable shape types the callback parameters per server: a
        // member of another server's argument is a type error
        fs.writeFileSync(path.join(dir, 'shapes.ts'), [
            "import net from 'net';",
            "import tls from 'tls';",
            '// @ts-expect-error a tcp socket has no tls member',
            'net.createServer((sock) => { sock.alpnProtocol; });',
            '// @ts-expect-error a tls socket is not an http request',
            'tls.createServer({}, (sock) => { sock.headers; });'
        ].join('\n'));

        r = runCheck(dir, ['shapes.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        fs.writeFileSync(path.join(dir, 'maps.ts'), [
            "import http from 'http';",
            "import mq from 'mq';",
            "// @ts-expect-error a non-handler value is not a HandlerMap value",
            "new mq.Routing({ '/a': 123 });",
            "// @ts-expect-error an ES Map is not a plain-object HandlerMap",
            "new mq.Routing({ '/a': new Map() });",
            "// @ts-expect-error nested maps keep the same handler value type",
            "new mq.Routing({ '/a': { '/b': 123 } });",
            "// @ts-expect-error a server map also rejects non-handler values",
            "http.createServer({ '/a': 123 });"
        ].join('\n'));

        r = runCheck(dir, ['maps.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // the union must not have widened the parameters to `any`: the values
        // no alternative accepts stay type errors
        fs.writeFileSync(path.join(dir, 'neg.ts'), [
            "import http from 'http';",
            "import net from 'net';",
            '// @ts-expect-error',
            'http.createServer(123);',
            '// @ts-expect-error',
            'net.createServer(123);'
        ].join('\n'));

        r = runCheck(dir, ['neg.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('accepts the Header, Event, String and Value maps the IDL declares', () => {
        var dir = path.join(scratch, 'named-maps');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'named.ts'), [
            "import http from 'http';",
            "import { EventEmitter } from 'events';",
            "import util from 'util';",
            "import os from 'os';",
            "import net from 'net';",
            "import vm from 'vm';",
            'const req = new http.Request("http://x/");',
            "req.appendHeader({ 'X-Count': 2, 'Set-Cookie': ['a=1', 'b=2'], 'X-When': new Date() });",
            "req.setHeader({ 'X-Ok': 123 });",
            "const headerMap: FIBJS.HeaderMap = req.getHeaders();",
            "const statusCodes: FIBJS.StringMap = http.STATUS_CODES;",
            "const proxy: FIBJS.StringMap = new http.Client().proxyEnv;",
            'const freeSockets: FIBJS.ValueMap = new http.Client().freeSockets;',
            'const sockets: FIBJS.ValueMap = new http.Client().sockets;',
            "const headers = new http.Headers({ 'X-Count': 2, 'Set-Cookie': ['a=1', 'b=2'] });",
            "new http.Headers([['X-Pair', '1']]);",
            'const res = new http.Response();',
            "res.writeHead(200, { 'Content-Type': 'text/plain' });",
            'const emitter = new EventEmitter();',
            // the object-map form of on() stays at runtime (and in the IDL
            // docs) but is hidden from the declaration: a Node derived class
            // that only declares the 2-argument signature would otherwise
            // answer TS2416, which is what @types/ws hit
            '// @ts-expect-error the map overload is hidden from the declaration',
            'emitter.on({ ready: () => { }, close: () => { } });',
            'const env: FIBJS.GeneralObject = process.env;',
            "const parsed: FIBJS.StringMap = util.parseEnv('A=1');",
            "const picked: FIBJS.ValueMap = util.pick({ a: 1 }, 'a');",
            "const kv: FIBJS.KVMap = { key: 'value', binary: Buffer.from('bytes') };",
            'const box = new vm.SandBox({ base: 40 });',
            'const modules: FIBJS.ValueMap = box.modules;',
            'const interfaces: FIBJS.NetworkInterfaces = os.networkInterfaces();',
            'const info: FIBJS.NetworkInterfaces = net.info();',
            'console.log(req, res, headers, headerMap, statusCodes, proxy, freeSockets, sockets, emitter, env, parsed, picked, kv, box, modules, interfaces, info);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'named.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        fs.writeFileSync(path.join(dir, 'named-neg.ts'), [
            "import http from 'http';",
            "import { EventEmitter } from 'events';",
            "import util from 'util';",
            'const req = new http.Request("http://x/");',
            "// @ts-expect-error an object is not a header value",
            "req.appendHeader({ 'X-Bad': {} });",
            "// @ts-expect-error a boolean is not a header value",
            "req.setHeader({ 'X-Bad': true });",
            "// @ts-expect-error the Headers init map has the same value constraint",
            "new http.Headers({ 'X-Bad': {} });",
            'const emitter = new EventEmitter();',
            '// @ts-expect-error an event listener must be a function',
            'emitter.on("x", 1);',
            // process.env is declared as `Object` in idl/process.idl, so it is
            // currently FIBJS.GeneralObject (any value accepted). The typed
            // ProcessEnv map is a P2 item of the node-types naming plan; until
            // then this case has no negative assertion here.
            "// @ts-expect-error parsed environment values are strings",
            "util.parseEnv('A=1').A = 1;",
            '// @ts-expect-error proxyEnv keeps the StringMap value type',
            'new http.Client().proxyEnv = { http_proxy: 1 };',
            '// @ts-expect-error STATUS_CODES keeps the StringMap value type',
            'http.STATUS_CODES[404] = 1;',
            '// @ts-expect-error KVMap values are strings or Buffers, not numbers',
            'const badKv: FIBJS.KVMap = { count: 1 };',
            'console.log(badKv);'
        ].join('\n'));

        r = runCheck(dir, ['named-neg.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('accepts the descriptor unions the IDL declares', () => {
        var dir = path.join(scratch, 'descriptor-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'fd.ts'), [
            "import fs from 'fs';",
            // the descriptor parameters declare `Integer|FileHandle`: a raw
            // descriptor or a FileHandle object
            'const h: Class_FileHandle = fs.open("x");',
            'const st = fs.fstat(1);',
            'fs.fstat(h);',
            'const buf = Buffer.alloc(8);',
            'fs.read(0, buf);',
            'fs.write(1, buf);',
            'fs.close(1);',
            'fs.fsync(1);',
            'fs.ftruncate(1, 0);',
            'fs.readFile(0);',
            'fs.readFile(h);',
            'fs.writeFile(1, "x");',
            'fs.appendFile(1, "x");',
            'console.log(st, buf);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'fd.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        fs.writeFileSync(path.join(dir, 'fd-neg.ts'), [
            "import fs from 'fs';",
            '// @ts-expect-error a string is not a descriptor',
            'fs.fstat("1");'
        ].join('\n'));

        r = runCheck(dir, ['fd-neg.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('types the pipe destination as the untyped compatibility face', () => {
        var dir = path.join(scratch, 'pipe-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'pipe.ts'), [
            "import io from 'io';",
            "import mq from 'mq';",
            // the destination stays `any` on purpose: the node:stream layer
            // produces pure-JS objects, so a class-typed alternative would
            // reject them at the binding (the MCP stdio regression)
            'const src = new io.MemoryStream();',
            'const dst = new io.MemoryStream();',
            'const back = src.pipe(dst);',
            'const msg = new mq.Message();',
            "msg.pipe('a node:stream object is accepted at run time');",
            'console.log(back);'
        ].join('\n'));

        var r = runCheck(dir, ['pipe.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('accepts the AsyncResource triggerAsyncId the IDL declares', () => {
        var dir = path.join(scratch, 'async-resource-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'async-resource.ts'), [
            "import { AsyncResource } from 'async_hooks';",
            // the constructor declares `Number|Object triggerAsyncId`
            "const ar = new AsyncResource('T', 7);",
            "const ar2 = new AsyncResource('T', { triggerAsyncId: 7 });",
            'console.log(ar, ar2);'
        ].join('\n'));

        var r = runCheck(dir, ['async-resource.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        fs.writeFileSync(path.join(dir, 'async-resource-neg.ts'), [
            "import { AsyncResource } from 'async_hooks';",
            '// @ts-expect-error a string is not a number or an options object',
            "new AsyncResource('T', 'nope');"
        ].join('\n'));

        r = runCheck(dir, ['async-resource-neg.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('accepts the markResourceTiming object parameters the IDL declares', () => {
        var dir = path.join(scratch, 'perf-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'perf.ts'), [
            "import { performance } from 'perf_hooks';",
            // markResourceTiming declares plain objects for timingInfo and
            // bodyInfo; the global argument still takes any value
            "performance.markResourceTiming({}, 'https://example.com/', 'fetch', globalThis, 'local', {}, 200);"
        ].join('\n'));

        var r = runCheck(dir, ['perf.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        fs.writeFileSync(path.join(dir, 'perf-neg.ts'), [
            "import { performance } from 'perf_hooks';",
            '// @ts-expect-error a string is not a plain object',
            "performance.markResourceTiming('x', 'https://example.com/', 'fetch', globalThis, 'local', {}, 200);",
            '// @ts-expect-error a string is not a plain body object',
            "performance.markResourceTiming({}, 'https://example.com/', 'fetch', globalThis, 'local', 'x', 200);"
        ].join('\n'));

        r = runCheck(dir, ['perf-neg.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('accepts the URL unions the IDL declares', () => {
        var dir = path.join(scratch, 'url-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'url.ts'), [
            "import url from 'url';",
            // the URL parameters declare `UrlObject|String|Object`: the
            // constructor base, url.format and url.fileURLToPath accept a
            // UrlObject, a URL string and a URL components object alike
            "const a = new URL('/a', 'https://x/');",
            "const b = new URL('/a', new URL('https://x/'));",
            "const c = new URL('/a', { protocol: 'https:', hostname: 'x' });",
            "const f: string = url.format('https://x/a?b=1#c', { fragment: false });",
            'const f2: string = url.format({ protocol: "https:", hostname: "x" });',
            "const p: string = url.fileURLToPath({ protocol: 'file:', pathname: '/tmp/x' });",
            'console.log(a, b, c, f, f2, p);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'url.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });
    it('accepts the init-object unions the IDL declares', () => {
        var dir = path.join(scratch, 'init-union');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'init.ts'), [
            "import http from 'http';",
            "import rtc from 'rtc';",
            "import crypto from 'crypto';",
            // HttpCookie|Object: the instance or its options object
            'const res = new http.Response();',
            "res.addCookie({ name: 'a', value: 'b', path: '/' });",
            "res.addCookie(new http.Cookie({ name: 'c', value: 'd' }));",
            // RTCSessionDescription|Object / RTCIceCandidate|Object
            'const pc = new rtc.RTCPeerConnection();',
            "pc.setLocalDescription({ type: 'offer', sdp: 'v=0' });",
            "pc.setRemoteDescription(new rtc.RTCSessionDescription({ type: 'offer', sdp: 'v=0' }));",
            "pc.addIceCandidate({ candidate: 'a', sdpMid: '0' });",
            // X509Certificate|Buffer|String
            'const leaf = new crypto.X509Certificate(Buffer.from("x"));',
            'leaf.checkIssued(new crypto.X509Certificate(Buffer.from("y")));',
            "leaf.checkIssued('-----BEGIN CERTIFICATE-----');",
            "leaf.checkIssued(Buffer.from('-----BEGIN CERTIFICATE-----'));",
            'console.log(res, pc, leaf);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'init.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('types the node compatibility modules (events/buffer/stream/... and the subpaths)', () => {
        // The modules below have no IDL definition: the runtime builds them in
        // the pure-JS compatibility layer (fibjs/scripts/*.js) and their
        // declarations are hand-written under idl/types/module and fibjs/scripts
        // (plans/fibjs-upstream-gaps.md B1). Every one of them used to answer
        // TS2591 "Cannot find name 'node:events'", which reads like a missing
        // global while the module is really there.
        //
        // The subpath modules carry a second fix: the corpus used to declare
        // them under their IDL unit name (`path_posix`, `types`), which is not
        // a name the runtime answers to (B2). The declarations now use the
        // runtime spelling, so the prefixed aliases (`node:path/posix`,
        // `node:util/types`) resolve too.
        var dir = path.join(scratch, 'node-compat');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'compat.ts'), [
            "import { EventEmitter } from 'node:events';",
            "import { Buffer as NBuffer, SlowBuffer, transcode } from 'node:buffer';",
            "import * as stream from 'node:stream';",
            "import { finished, pipeline } from 'node:stream/promises';",
            "import { ReadableStream, TransformStream } from 'node:stream/web';",
            "import * as https from 'node:https';",
            "import * as readline from 'node:readline';",
            "import * as readlinePromises from 'node:readline/promises';",
            "import { setTimeout as delay, setImmediate as defer } from 'node:timers/promises';",
            "import * as pPosix from 'node:path/posix';",
            "import * as pWin32 from 'node:path/win32';",
            "import * as dc from 'node:diagnostics_channel';",
            "import * as util from 'node:util';",
            // B5: the AddressInfo export of node:net
            "import * as net from 'node:net';",
            "import type { AddressInfo } from 'node:net';",
            '',
            // the class value is usable in the type position (the Node spelling)
            'const emitter: EventEmitter = new EventEmitter();',
            'const isEmitter: boolean = emitter instanceof EventEmitter;',
            'const nb: Class_Buffer = NBuffer.from("x");',
            'const sb: Class_Buffer = new SlowBuffer(4);',
            'const tr: Class_Buffer = transcode(nb, "utf8", "latin1");',
            'const readable: stream.Readable = new stream.Readable();',
            'const writable: stream.Writable = new stream.Writable();',
            'const base: stream.Stream = readable;',
            'stream.addAbortSignal(new AbortController().signal, readable);',
            'const piped: stream.Writable = readable.pipe(writable);',
            'const pf: Promise<void> = finished(readable);',
            'const pp: Promise<void> = pipeline(readable, writable);',
            'const rs: ReadableStream<string> = new ReadableStream<string>();',
            'const ts: TransformStream<string, number> = new TransformStream<string, number>();',
            // https is the http module object at runtime
            'const hs: https.Server = https.createServer(() => { });',
            'const rl: readline.Interface = readline.createInterface({ input: readable });',
            'const q: Promise<string> = readlinePromises.createInterface({ input: readable }).question("?");',
            'const t1: Promise<number> = delay(1, 42);',
            'const t2: Promise<string> = defer("x");',
            'const joined: string = pPosix.join("a", "b");',
            'const normalized: string = pWin32.normalize("C:\\\\a\\\\b");',
            'const ch: dc.Channel = dc.channel("x");',
            'const hasCh: boolean = dc.hasSubscribers("x") || ch.hasSubscribers;',
            // util.types is the runtime name; `require("types")` fails
            'const sameTypes: boolean = util.types === require("util/types");',
            'const server = net.createServer(() => { });',
            'const info: AddressInfo = server.address();',
            'console.log(emitter, isEmitter, nb, sb, tr, readable, writable, base, piped,',
            '    pf, pp, rs, ts, hs, rl, q, t1, t2, joined, normalized, hasCh, sameTypes, info);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'compat.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('gives the module class aliases a type twin (http.Server as a type)', () => {
        // `const Server: typeof Class_HttpServer` is a value only, so the Node
        // spelling `let s: http.Server` answered TS2749 ("refers to a value,
        // but is being used as a type here"). The module aliases now carry a
        // same-named `type X = Class_Y` next to the const (B3).
        var dir = path.join(scratch, 'type-twin');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'twin.ts'), [
            "import * as http from 'node:http';",
            "import * as net from 'node:net';",
            "import * as fs from 'node:fs';",
            'const server: http.Server = new http.Server(() => { });',
            'const response: http.ServerResponse = new http.Response();',
            'const request: http.Request = new http.Request();',
            'const socket: net.Socket = new net.Socket();',
            'const stats: fs.Stats = fs.statSync(".");',
            'console.log(server, response, request, socket, stats);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'twin.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('keeps the Node base shapes and the runtime constructor aliases', () => {
        // The strict corpus (`ws` + `fast-glob` + `execa` + `pino` with
        // skipLibCheck: false) used to report 98 errors. Three shapes carried
        // most of them:
        //
        //  - EventEmitter had a 1-argument `on(map)` overload, so every Node
        //    derived class that declares the 2-argument listener signature
        //    answered TS2416 (`@types/ws` was the driving case). The overload
        //    stays at runtime and is hidden from the declaration; the
        //    Web-style aliases return void like the Node declarations.
        //  - http.Server had no generics, so `@types/ws`'s
        //    `Server<typeof IncomingMessage, typeof ServerResponse>` was
        //    TS2315.
        //  - the constructor names (crypto.Hash, net.createConnection,
        //    fs.FSWatcher, ...) were type-only while the packages import them
        //    as values.
        //
        // The constructors are declared in the IDL, so the value and the
        // runtime symbol cannot drift; `Class_*` keeps the fibjs spelling.
        var dir = path.join(scratch, 'node-shapes');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'shapes.ts'), [
            "import { EventEmitter } from 'node:events';",
            "import * as http from 'node:http';",
            "import * as net from 'node:net';",
            "import * as fs from 'node:fs';",
            "import * as tls from 'node:tls';",
            "import * as crypto from 'node:crypto';",
            "import * as cp from 'node:child_process';",
            "import * as perf from 'node:perf_hooks';",
            '',
            'class Socket extends EventEmitter<{ open: [string] }> {',
            '    on(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.on(event, listener);',
            '    }',
            '    once(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.once(event, listener);',
            '    }',
            '    off(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.off(event, listener);',
            '    }',
            '    addListener(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.addListener(event, listener);',
            '    }',
            '    removeListener(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.removeListener(event, listener);',
            '    }',
            '    prependListener(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.prependListener(event, listener);',
            '    }',
            '    prependOnceListener(event: string | symbol, listener: (...args: any[]) => void): this {',
            '        return super.prependOnceListener(event, listener);',
            '    }',
            '}',
            '',
            'const socket = new Socket();',
            'const added: void = socket.addEventListener("open", () => { });',
            'const removed: void = socket.removeEventListener("open", () => { });',
            // off keeps its 1-argument fibjs forms (`off(ev)` removes every
            // listener of the event, `off(map)` the handlers of a map) through
            // an optional listener, which the Node-style overrides above accept
            'const emitterBase: EventEmitter = new EventEmitter();',
            'const chainedOff: EventEmitter = emitterBase.off("open");',
            'emitterBase.off({ open: () => { } });',
            '',
            'const server: http.Server = new http.Server(() => { });',
            'const bound: http.Server<typeof http.IncomingMessage, typeof http.ServerResponse> = server;',
            'const tcp: net.Server = new net.Server(0, () => { });',
            'const connection: Class_Stream = net.createConnection({ port: 80 });',
            // the overload set declares its own callback forms, so the generator
            // does not add void trailing-callback twins: the listener calls keep
            // the Socket return type and ReturnType sees a value signature
            'const listening: Class_Stream = net.createConnection({ port: 80 }, () => { });',
            'const listeningPort: Class_Stream = net.createConnection(80, "localhost", () => { });',
            'const connecting: Class_Stream = net.connect({ port: 80 }, () => { });',
            'const connectingPort: Class_Stream = net.connect(80, "localhost", () => { });',
            'const connectingPath: Class_Stream = net.connect("/tmp/fibjs-net.sock", () => { });',
            'const socketPath: Class_Stream = new net.Socket().connect("/tmp/fibjs-net.sock", () => { });',
            'const tlsConnecting: Class_Stream = tls.connect(80, "localhost", () => { });',
            'type ConnectReturn = ReturnType<typeof net.connect>;',
            'const connectReturn: ConnectReturn = net.connect({ port: 80 });',
            '',
            'const hash: crypto.Hash = crypto.createHash("sha256");',
            'const hmac: crypto.Hmac = crypto.createHmac("sha256", "k");',
            'const signer: crypto.Sign = crypto.createSign("sha256");',
            'const verifier: crypto.Verify = crypto.createVerify("sha256");',
            'const ecdh: crypto.ECDH = crypto.createECDH("prime256v1");',
            'const newHash: crypto.Hash = new crypto.Hash("sha256");',
            'const newHmac: crypto.Hmac = new crypto.Hmac("sha256", Buffer.from("k"));',
            'const child: cp.ChildProcess = cp.spawn(process.execPath, ["-e", "0"]);',
            'const request: http.ClientRequest = new http.ClientRequest("http://x/");',
            'const message2: http.OutgoingMessage = new http.OutgoingMessage();',
            'const responseType: string = new http.Response().type;',
            '// @ts-expect-error a request has no type member',
            'const requestType = new http.Request().type;',
            'const frameType: number = new WebSocket.Message(WebSocket.TEXT).type;',
            'const watcher: fs.FSWatcher = fs.watch(".");',
            'const statWatcher: fs.StatWatcher = fs.watchFile("shapes.ts", () => { });',
            'const context: tls.SecureContext = tls.createSecureContext({ passphrase: "p" });',
            'const newContext: tls.SecureContext = new tls.SecureContext();',
            'const serverContext: tls.SecureContext = new tls.SecureContext({ minVersion: "TLSv1.2" }, true);',
            'const entry: perf.PerformanceEntry = performance.getEntriesByName("x")[0];',
            'const isMark: boolean = entry instanceof perf.PerformanceMark;',
            'let entries: perf.PerformanceObserverEntryList | undefined;',
            '',
            'const encoding: BufferEncoding = "utf8";',
            'const buffer: NonSharedBuffer = Buffer.from("x");',
            'const shared: AllowSharedBuffer = buffer;',
            'const typed: NodeJS.TypedArray = new Uint8Array(4);',
            'const view: NodeJS.ArrayBufferView = typed;',
            'const env: NodeJS.ProcessEnv = process.env;',
            'const dict: NodeJS.Dict<number> = { a: 1 };',
            'const failure = new Error("x") as NodeJS.ErrnoException;',
            'failure.code = "ENOENT";',
            'const timer: NodeJS.Timeout = setTimeout(() => { }, 1);',
            'const loader: NodeJS.Require = require;',
            'console.log(added, removed, bound, tcp, connection, listening, listeningPort,',
            '    connecting, connectingPort, connectingPath, socketPath, tlsConnecting,',
            '    connectReturn, chainedOff,',,
            '    hash, hmac, signer, verifier, ecdh, newHash, newHmac, child, request,',
            '    message2, watcher, statWatcher, context, newContext, serverContext,',
            '    responseType, requestType, frameType, isMark, entries, encoding, shared,',
            '    view, env, dict, failure, timer, loader);'
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'shapes.ts']);

        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);

        // the aliases are values at runtime, not declaration-only names: the
        // IDL declares them, so a missing symbol is a generation bug
        var nodeCrypto = require('crypto');
        var nodeFs = require('fs');
        var nodeHttp = require('http');
        var nodeNet = require('net');
        var nodeTls = require('tls');
        var nodeCp = require('child_process');
        var nodePerf = require('perf_hooks');

        assert.equal(typeof nodeCrypto.Hash, 'function', 'crypto.Hash');
        assert.equal(typeof nodeCrypto.Hmac, 'function', 'crypto.Hmac');
        assert.equal(typeof nodeCrypto.Sign, 'function', 'crypto.Sign');
        assert.equal(typeof nodeCrypto.Verify, 'function', 'crypto.Verify');
        assert.equal(typeof nodeCrypto.ECDH, 'function', 'crypto.ECDH');
        assert.equal(typeof nodeCp.ChildProcess, 'function', 'child_process.ChildProcess');
        assert.equal(typeof nodeFs.FSWatcher, 'function', 'fs.FSWatcher');
        assert.equal(typeof nodeFs.StatWatcher, 'function', 'fs.StatWatcher');
        assert.equal(typeof nodeHttp.ClientRequest, 'function', 'http.ClientRequest');
        assert.equal(typeof nodeHttp.OutgoingMessage, 'function', 'http.OutgoingMessage');
        assert.equal(typeof nodeNet.Server, 'function', 'net.Server');
        assert.equal(typeof nodeNet.createConnection, 'function', 'net.createConnection');
        assert.equal(typeof nodeTls.SecureContext, 'function', 'tls.SecureContext');
        assert.equal(typeof nodePerf.PerformanceMark, 'function', 'perf_hooks.PerformanceMark');

        assert.ok(nodeCrypto.createHash('sha256') instanceof nodeCrypto.Hash,
            'createHash returns a Hash');
        assert.ok(nodeCrypto.createHmac('sha256', 'k') instanceof nodeCrypto.Hmac,
            'createHmac returns an Hmac');
        assert.ok(nodeCrypto.createSign('sha256') instanceof nodeCrypto.Sign,
            'createSign returns a Sign');
        assert.ok(nodeCrypto.createVerify('sha256') instanceof nodeCrypto.Verify,
            'createVerify returns a Verify');
        assert.ok(nodeCrypto.createECDH('prime256v1') instanceof nodeCrypto.ECDH,
            'createECDH returns an ECDH');
        var watcher = nodeFs.watch(__filename);

        assert.ok(watcher instanceof nodeFs.FSWatcher, 'watch returns an FSWatcher');
        watcher.close();
        assert.ok(nodeFs.watchFile(__filename, () => { }) instanceof nodeFs.StatWatcher,
            'watchFile returns a StatWatcher');
        nodeFs.unwatchFile(__filename);
        assert.ok(nodeTls.createSecureContext() instanceof nodeTls.SecureContext,
            'createSecureContext returns a SecureContext');
        assert.ok(new nodeTls.SecureContext() instanceof nodeTls.SecureContext,
            'new tls.SecureContext() builds a SecureContext');
        assert.ok(new nodeCrypto.Hash('sha256') instanceof nodeCrypto.Hash,
            'new crypto.Hash() builds a Hash');
        assert.ok(new nodeCrypto.Hmac('sha256', 'k') instanceof nodeCrypto.Hmac,
            'new crypto.Hmac() builds an Hmac');
        assert.ok(new nodeHttp.ClientRequest('http://x/') instanceof nodeHttp.ClientRequest,
            'new http.ClientRequest() builds a ClientRequest');
        assert.ok(new nodeHttp.OutgoingMessage() instanceof nodeHttp.OutgoingMessage,
            'new http.OutgoingMessage() builds a message');
        nodePerf.performance.mark('shapes');
        var markEntry = nodePerf.performance.getEntriesByName('shapes')[0];

        assert.ok(markEntry instanceof nodePerf.PerformanceMark,
            'a mark entry is a PerformanceMark');
        assert.ok(markEntry instanceof nodePerf.PerformanceEntry,
            'a mark entry is a PerformanceEntry');
        nodePerf.performance.clearMarks('shapes');
        assert.equal(typeof nodePerf.PerformanceEntry, 'function', 'perf_hooks.PerformanceEntry');
        assert.equal(typeof nodePerf.PerformanceMeasure, 'function', 'perf_hooks.PerformanceMeasure');
        assert.equal(typeof nodePerf.PerformanceObserverEntryList, 'function',
            'perf_hooks.PerformanceObserverEntryList');

        // the type-only names stay declaration-only
        assert.equal(nodeHttp.ClientRequestArgs, undefined, 'http.ClientRequestArgs');
        assert.equal(nodeCrypto.Cipher, undefined, 'crypto.Cipher is a type alias only');
    });

    it('forces allowJs before the tsconfig file list is computed (C1)', () => {
        // The checker always checks .js files, but the parsed file list is
        // computed while the tsconfig is read - from the *command line*
        // options, which take precedence over the tsconfig. A project listing
        // `.js` files without writing `allowJs` used to come back empty and
        // report TS18003, and an explicit `"allowJs": false` used to be a
        // silent trap.
        var dir = path.join(scratch, 'allow-js-early');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'build.js'), [
            "const fs = require('fs');",
            'module.exports = () => fs.readTextFile(__filename).length;'
        ].join('\n'));
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: { allowJs: false },
            include: ['**/*.js']
        }));

        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.ok(!text.includes('TS18003'),
            'the .js file list must not come back empty: ' + text);
        assert.equal(errors(text), 0, text);
    });

    it('types the stream family depth (hooks, iteration, operators, generic chunks)', async () => {
        // P2 of plans/fibjs-upstream-gaps-remediation-2026-10-14.md: the
        // declarations must describe the subclassing contract (`_read`,
        // `_write`, `_transform`, `_flush`, `_final`, `_destroy`), the option
        // objects, the async iteration protocol with its operator helpers, and
        // the chunk-type parameter. The runtime side is asserted in the same
        // test - a declaration that promises what the runtime does not have is
        // exactly the defect this suite exists for.
        var dir = path.join(scratch, 'stream-depth');

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'depth.ts'), [
            "import { Readable, Writable, Duplex, Transform, PassThrough } from 'node:stream';",
            "import type { ReadableOptions, ReadableAsyncIterator, ReadableEventMap } from 'node:stream';",
            "import { ReadableStream, WritableStream } from 'node:stream/web';",
            "import * as readline from 'node:readline';",
            '',
            'class Source extends Readable<number> {',
            '    private i = 0;',
            '    _read(size: number): void { this.push(this.i++ < 3 ? this.i : null); }',
            '}',
            '',
            'class Sink extends Writable<string> {',
            '    _write(chunk: string, encoding: string, callback: (error?: Error | null) => void): void {',
            '        callback();',
            '    }',
            '    _final(callback: (error?: Error | null) => void): void { callback(); }',
            '}',
            '',
            'class Upper extends Transform<string> {',
            '    _transform(chunk: string, encoding: string, callback: (error?: Error | null, data?: any) => void): void {',
            '        callback(null, chunk.toUpperCase());',
            '    }',
            '    _flush(callback: (error?: Error | null, data?: any) => void): void { callback(); }',
            '}',
            '',
            'const options: ReadableOptions = { objectMode: true, highWaterMark: 4, read(size: number) { this.push(size); } };',
            'const source = new Source();',
            'const sink = new Sink();',
            'const duplex = new Duplex<number>();',
            'const upper = new Upper({ transform(chunk, encoding, callback) { callback(null, chunk); } });',
            'const pass = new PassThrough<Buffer>();',
            '',
            '// the typed listeners carry the chunk type',
            "source.on('data', (chunk: number) => { void chunk.toFixed(2); });",
            "source.on('end', () => { });",
            "sink.on('finish', () => { });",
            "duplex.on('drain', () => { });",
            'const map: ReadableEventMap<number> = { "data": [1], "end": [], "error": [new Error("x")], "readable": [], "close": [], "pause": [], "resume": [] };',
            'void map;',
            '',
            'async function run(): Promise<void> {',
            '    // the chunk type flows through the iteration protocol',
            '    for await (const chunk of source) { const n: number = chunk; void n; }',
            '    const iterator: ReadableAsyncIterator<number> = source.iterator({ destroyOnReturn: false });',
            '    const first = await iterator.next();',
            '    if (!first.done) { const v: number = first.value; void v; }',
            '    const back: Readable<number> = iterator.stream;',
            '    void back;',
            '',
            '    // the operators keep the type',
            '    const doubled: Promise<number[]> = Readable.from([1, 2, 3]).map(n => n * 2).toArray();',
            '    const even: Readable<number> = Readable.from([1, 2]).filter(n => n % 2 === 0);',
            '    const letters: Readable<string> = Readable.from(["ab"]).flatMap((s: string) => s.split(""));',
            '    const taken: Readable<number> = Readable.from([1, 2]).drop(0).take(1);',
            '    const some: Promise<boolean> = Readable.from([1]).some(n => n > 0);',
            '    const found: Promise<number | undefined> = Readable.from([1]).find(n => n === 1);',
            '    const folded: Promise<number> = Readable.from([1, 2]).reduce((a: number, b: number) => a + b, 0);',
            '    await Promise.all([doubled, some, found, folded]);',
            '    void even; void letters; void taken;',
            '',
            '    // the web streams narrow their read result and keep the pipe types',
            '    const web = new ReadableStream<string>({ start(controller) { controller.enqueue("a"); controller.close(); } });',
            '    const read = await web.getReader().read();',
            '    if (!read.done) { const value: string = read.value; void value; }',
            '    const byteReader = new ReadableStream<Uint8Array>({ type: "bytes" }).getReader({ mode: "byob" });',
            '    const bytes = await byteReader.read(new Uint8Array(4));',
            '    if (!bytes.done) { const view: ArrayBufferView = bytes.value; void view.byteLength; }',
            '    const piped: Promise<void> = web.pipeTo(new WritableStream<string>());',
            '    void piped;',
            '',
            '    // readline answers the signal form of question()',
            '    const rl: readline.Interface = readline.createInterface({ input: source, terminal: false });',
            '    rl.on("line", (line: string) => { void line.length; });',
            '    rl.question("q? ", { signal: new AbortController().signal }, (answer: string) => { void answer; });',
            '}',
            'void run; void options; void sink; void duplex; void upper; void pass;',
        ].join('\n'));

        var r = runCheck(dir, ['--strict', 'depth.ts']);
        var text = r.stdout + r.stderr;

        assert.equal(errors(text), 0, text);

        // The runtime behind the declarations: the iteration protocol and the
        // operator helpers are the compat layer's own (P2), so exercise them.
        var stream = require('stream');
        var iterable = new stream.Readable({ objectMode: true, read() { } });

        assert.equal(typeof iterable[Symbol.asyncIterator], 'function',
            'Readable must expose the async iterator');
        ['iterator', 'map', 'filter', 'flatMap', 'drop', 'take', 'toArray', 'forEach', 'some', 'every', 'find', 'reduce']
            .forEach(name => {
                assert.equal(typeof iterable[name], 'function', 'Readable#' + name + ' is missing');
            });

        class Numbers extends stream.Readable {
            constructor() { super({ objectMode: true }); this.i = 0; }
            _read() { this.push(this.i++ < 3 ? this.i : null); }
        }

        var seen = [];
        for await (var chunk of new Numbers())
            seen.push(chunk);

        assert.deepEqual(seen, [1, 2, 3], 'the async iterator must yield the pushed chunks');

        var pipelineOut = await stream.Readable.from([1, 2, 3, 4])
            .filter(n => n % 2 === 0)
            .map(n => n * 10)
            .toArray();

        assert.deepEqual(pipelineOut, [20, 40], 'the operator helpers must compose');

        // `destroy(err)` must reject the pending iteration, not lose the error
        var cancelled = new stream.Readable({ read() { } });
        var cancelError = null;
        var pending = (async () => {
            try {
                for await (var value of cancelled)
                    void value;
            } catch (e) {
                cancelError = e;
            }
        })();

        cancelled.destroy(new Error('boom'));
        await pending;

        assert.ok(cancelError && cancelError.message === 'boom',
            'destroy(err) must reject the iteration: ' + (cancelError && cancelError.message));
    });

    it('type-checks the checked-in compatibility fixture with skipLibCheck off', () => {
        // test/types/lib-check is the skipLibCheck:false regression gate for
        // the compatibility declarations layered over the core IDL types:
        // generic Buffer/AsyncLocalStorage/getRandomValues, Web/Fetch globals,
        // named core option records, positional callbacks, spawn stdio
        // narrowing and the Node module type exports.
        var dir = path.resolve(__dirname, 'lib-check');
        var r = runCheck(dir, []);
        var text = r.stdout + r.stderr;

        assert.equal(r.code, 0, text);
        assert.equal(errors(text), 0, text);
    });
});
