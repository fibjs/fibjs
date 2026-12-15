// fibjs --check: Disposable / esnext.disposable support in the default lib.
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

describe('fibjs --check Disposable support', { skip: !isFibjs }, () => {
    var scratch;

    before(() => {
        scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-check-disposable-'));
    });

    after(() => {
        fs.rmSync(scratch, { recursive: true, force: true });
    });

    it('makes using, Disposable, AsyncDisposable and DisposableStack available by default', () => {
        var dir = path.join(scratch, 'default');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "function useSync() {",
            "    using resource: Disposable = { [Symbol.dispose]() { } };",
            "    const stack = new DisposableStack();",
            "    stack.defer(() => { });",
            "    const alsoDisposable: Disposable = stack;",
            "    const suppressed: SuppressedError = new SuppressedError(new Error('a'), new Error('b'), 'c');",
            "    console.log(resource, alsoDisposable, suppressed);",
            "}",
            "async function useAsync() {",
            "    await using resource: AsyncDisposable = { async [Symbol.asyncDispose]() { } };",
            "    const stack = new AsyncDisposableStack();",
            "    stack.defer(async () => { });",
            "    console.log(resource, stack);",
            "}",
            "console.log(Symbol.dispose, Symbol.asyncDispose, useSync, useAsync);"
        ].join('\n'));

        var r = runCheck(dir, ['a.ts']);
        assert.equal(r.code, 0, r.stdout + r.stderr);
        assert.equal((r.stdout + r.stderr).indexOf('error TS'), -1, r.stdout + r.stderr);
    });

    it('appends esnext.disposable to an explicit es2022 lib project', () => {
        var dir = path.join(scratch, 'es2022');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            compilerOptions: {
                target: 'ES2022',
                lib: ['ES2022'],
                strict: true,
                types: [],
                noEmit: true
            },
            files: ['a.ts']
        }));
        fs.writeFileSync(path.join(dir, 'a.ts'), [
            "using resource: Disposable = { [Symbol.dispose]() { } };",
            "const stack: Disposable = new DisposableStack();",
            "console.log(resource, stack);"
        ].join('\n'));

        var r = runCheck(dir, []);
        assert.equal(r.code, 0, r.stdout + r.stderr);
        assert.equal((r.stdout + r.stderr).indexOf('error TS'), -1, r.stdout + r.stderr);
    });
});
