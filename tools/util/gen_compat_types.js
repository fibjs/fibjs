/**
 * @file Generate the package-level type files that both `@fibjs/types` and
 * `fibjs --check` must share.
 *
 * Two files are written into the corpus:
 *
 *   dts/_builtin/globals.d.ts
 *       The global `var`/`function` declarations the ES lib does not provide,
 *       the `interface X extends Class_Y` twins of the class-valued globals,
 *       and the CommonJS wrapper names. It must stay a *script* (no top-level
 *       import/export), otherwise the declarations stop being global.
 *
 *   dts/_builtin/prefixed-modules.d.ts
 *       `fibjs:<module>` / `node:<module>` aliases for every module the
 *       runtime resolves under those prefixes.
 *
 * The files used to be synthesized at `--check` time only, while the published
 * package had no copy of them. They now live in the corpus so the package and
 * the embedded checker use the same text.
 *
 * Run after tools/util/gen_dts.js and before tools/gen_builtin_types.js.
 * tools/idlc.js does both.
 */

const fs = require('fs');
const path = require('path');

const GLOBALS_FILE = 'globals.d.ts';
const PREFIXED_MODULES_FILE = 'prefixed-modules.d.ts';
const NODEJS_FILE = 'nodejs.d.ts';
const NODE_ALIASES_FILE = 'node-aliases.d.ts';

// Node type names that have no IDL export. Every alias here is type-only: a
// runtime name (net.createConnection, child_process.ChildProcess,
// fs.FSWatcher, crypto.Hash, ...) is declared in the IDL, so the runtime and
// the declarations stay one source. The table also covers names a package
// imports with `import type` where fibjs has only a structurally equivalent
// declaration (FIBJS.HeaderMap, FIBJS.TlsOptions, ...).
const NODE_ALIASES = {
    'buffer': {
        NonSharedBuffer: 'Buffer<ArrayBuffer>',
        AllowSharedBuffer: 'Buffer<ArrayBufferLike>',
    },
    'crypto': {
        Cipher: 'Class_Cipher',
        Decipher: 'Class_Cipher',
    },
    'fs/promises': {
        FileHandle: 'Class_FileHandlePromise',
    },
    'http': {
        IncomingHttpHeaders: '{ [key: string]: string | string[] | undefined }',
        OutgoingHttpHeaders: '{ [key: string]: string | string[] | number | undefined }',
        ClientRequestArgs: 'FIBJS.HttpRequestOptions',
    },
    'os': {
        SignalConstants: "typeof import('os_constants_signals')",
    },
    'tls': {
        SecureContextOptions: 'FIBJS.TlsOptions',
    },
    'worker_threads': {
        WorkerOptions: 'FIBJS.WorkerOptions',
    },
    'zlib': {
        ZlibOptions: 'FIBJS.ZlibOptions',
        ZstdOptions: 'FIBJS.ZstdOptions',
    },
};

// Globals the *ES* lib chain already declares as values. `globalThis` is the
// only one the `global` module exports, and redeclaring it would shadow the
// lib's own type.
const LIB_PROVIDED = new Set([
    'globalThis',
]);

// Class-valued globals whose type twin mirrors the core class's type
// parameters. Other twins stay non-generic so a project's placeholder
// `interface X {}` declaration can still merge with them.
const GENERIC_GLOBALS = new Set([
    'Buffer',
]);

function readText(file) {
    return fs.readFileSync(file, 'utf8');
}

/**
 * Write only when the content changed, so a second idlc run leaves mtimes and
 * the working tree untouched.
 */
function writeIfChanged(file, content) {
    if (fs.existsSync(file) && readText(file) === content)
        return false;

    fs.writeFileSync(file, content);
    console.log(`      ✏️  ${path.basename(file)}`);
    return true;
}

/**
 * Build the global declaration file from the generated `global` module.
 *
 * `declare var` (not `const`) is what puts the name on `globalThis`; the value
 * is still the runtime's (the checker never emits, so nothing can assign it).
 *
 * A class-valued global also owns its type name. `interface X extends Class_Y`
 * is used rather than `type X = Class_Y`: a project or a dependency that
 * declares a placeholder `interface X {}` merges with an interface, while a
 * type alias would be a duplicate identifier and take the value down with it
 * (TS2451).
 */
function buildGlobals(dtsDir) {
    const globalDts = readText(path.join(dtsDir, 'module/global.d.ts'));

    const exported = new Set();
    for (const m of globalDts.matchAll(/^    (?:const|function)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*[:<(]/gm))
        exported.add(m[1]);

    const kept = Array.from(exported).filter(n => !LIB_PROVIDED.has(n));

    // Generic core classes keep their type parameters on the global twin
    // (Class_Buffer<TArrayBuffer extends ArrayBufferLike = ArrayBufferLike> ->
    // interface Buffer<TArrayBuffer extends ArrayBufferLike = ArrayBufferLike>).
    const genericClasses = new Map();
    const interfaceDir = path.join(dtsDir, 'interface');
    if (fs.existsSync(interfaceDir)) {
        fs.readdirSync(interfaceDir)
            .filter(f => f.endsWith('.d.ts'))
            .forEach(f => {
                const text = readText(path.join(interfaceDir, f));
                const re = /^declare class (Class_[A-Za-z0-9_$]+)<([^>\n]+)>/gm;
                let m;
                while ((m = re.exec(text)))
                    genericClasses.set(m[1], m[2].split(',').map(s => s.trim()));
            });
    }

    const classAliases = [];
    for (const m of globalDts.matchAll(/^    const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*:\s*typeof\s+(Class_[A-Za-z0-9_$]+)\s*;/gm)) {
        if (kept.indexOf(m[1]) < 0)
            continue;

        const params = GENERIC_GLOBALS.has(m[1])
            ? genericClasses.get(m[2])
            : null;
        if (params) {
            const names = params.map(p => p.split(/\s+/)[0]);
            classAliases.push(
                `interface ${m[1]}<${params.join(', ')}> extends ${m[2]}<${names.join(', ')}> {}`
            );
        } else {
            classAliases.push(`interface ${m[1]} extends ${m[2]} {}`);
        }
    }

    const text = [
        '// fibjs globals, generated by tools/util/gen_compat_types.js.',
        '// Shared by @fibjs/types and the built-in --check types.',
        '',
        kept.map(n => {
            if (n === 'global')
                return 'declare const global: typeof globalThis;';
            return `declare var ${n}: typeof import('global').${n};`;
        }).join('\n'),
        '',
        '// the class-valued globals also own their type name; an interface',
        '// merges with the placeholders a project may declare',
        classAliases.join('\n'),
        '',
        '// Web streams installed on globalThis by internal/webstream.js; the',
        '// named classes live in the fibjs stream/web declaration.',
        'declare var ReadableStream: typeof import(\'stream/web\').ReadableStream;',
        'declare var WritableStream: typeof import(\'stream/web\').WritableStream;',
        'declare var TransformStream: typeof import(\'stream/web\').TransformStream;',
        'type ReadableStream<R = any> = import(\'stream/web\').ReadableStream<R>;',
        'type WritableStream<W = any> = import(\'stream/web\').WritableStream<W>;',
        'type TransformStream<I = any, O = any> = import(\'stream/web\').TransformStream<I, O>;',
        'declare var ReadableStreamDefaultReader: typeof import(\'stream/web\').ReadableStreamDefaultReader;',
        'declare var ReadableStreamDefaultController: typeof import(\'stream/web\').ReadableStreamDefaultController;',
        'declare var ReadableStreamBYOBReader: typeof import(\'stream/web\').ReadableStreamBYOBReader;',
        'declare var ReadableByteStreamController: typeof import(\'stream/web\').ReadableByteStreamController;',
        'declare var ReadableStreamBYOBRequest: typeof import(\'stream/web\').ReadableStreamBYOBRequest;',
        'declare var WritableStreamDefaultWriter: typeof import(\'stream/web\').WritableStreamDefaultWriter;',
        'declare var WritableStreamDefaultController: typeof import(\'stream/web\').WritableStreamDefaultController;',
        'declare var TransformStreamDefaultController: typeof import(\'stream/web\').TransformStreamDefaultController;',
        'declare var CountQueuingStrategy: typeof import(\'stream/web\').CountQueuingStrategy;',
        'declare var ByteLengthQueuingStrategy: typeof import(\'stream/web\').ByteLengthQueuingStrategy;',
        'type ReadableStreamDefaultReader<R = any> = import(\'stream/web\').ReadableStreamDefaultReader<R>;',
        'type ReadableStreamDefaultController<R = any> = import(\'stream/web\').ReadableStreamDefaultController<R>;',
        'type ReadableStreamBYOBReader<R = any> = import(\'stream/web\').ReadableStreamBYOBReader<R>;',
        'type ReadableByteStreamController = import(\'stream/web\').ReadableByteStreamController;',
        'type ReadableStreamBYOBRequest = import(\'stream/web\').ReadableStreamBYOBRequest;',
        'type WritableStreamDefaultWriter<W = any> = import(\'stream/web\').WritableStreamDefaultWriter<W>;',
        'type WritableStreamDefaultController = import(\'stream/web\').WritableStreamDefaultController;',
        'type TransformStreamDefaultController<O = any> = import(\'stream/web\').TransformStreamDefaultController<O>;',
        'type CountQueuingStrategy = import(\'stream/web\').CountQueuingStrategy;',
        'type ByteLengthQueuingStrategy = import(\'stream/web\').ByteLengthQueuingStrategy;',
        '',
        '// CustomEvent is installed by internal/sandbox_init.js on top of the',
        '// globally exposed Event class; its init dictionary extends EventInit',
        '// instead of repeating the event flags.',
        'interface EventInit {',
        '    bubbles?: boolean;',
        '    cancelable?: boolean;',
        '    composed?: boolean;',
        '}',
        'interface MessageEventInit extends EventInit {',
        '    data?: any;',
        '}',
        'interface CloseEventInit extends EventInit {',
        '    code?: number;',
        '    reason?: string;',
        '    wasClean?: boolean;',
        '}',
        'interface ErrorEventInit extends EventInit {',
        '    message?: string;',
        '    filename?: string;',
        '    lineno?: number;',
        '    colno?: number;',
        '    error?: any;',
        '}',
        'interface ProgressEventInit extends EventInit {',
        '    lengthComputable?: boolean;',
        '    loaded?: number;',
        '    total?: number;',
        '}',
        'interface CustomEventInit<T = any> extends EventInit {',
        '    detail?: T;',
        '}',
        'interface CustomEvent<T = any> extends Event {',
        '    readonly detail: T;',
        '}',
        'declare var CustomEvent: {',
        '    prototype: CustomEvent;',
        '    new <T = any>(type: string, eventInitDict?: CustomEventInit<T>): CustomEvent<T>;',
        '};',
        '',
        '// Response body streams expose cancel() and async iteration',
        '// (internal/sandbox_init.js) on the promise stream class used by',
        '// Class_HttpResponsePromise.body; merging keeps Response assignable',
        '// from the class while making the stream members callable.',
        'interface Class_StreamPromise {',
        '    cancel(reason?: any): Promise<void>;',
        '    [Symbol.asyncIterator](): AsyncIterableIterator<any>;',
        '}',
        '',
        '// HttpRequest body iteration and completion flag (internal/sandbox_init.js).',
        'interface Class_HttpRequest {',
        '    readonly complete: boolean;',
        '    [Symbol.asyncIterator](): AsyncIterableIterator<any>;',
        '}',
        '',
        '// The promise flavor exposes the same body members at runtime; declare',
        '// them alongside the fiber class so callers can inspect completion and',
        '// iteration on either flavor.',
        'interface Class_HttpRequestPromise {',
        '    readonly complete: boolean;',
        '    [Symbol.asyncIterator](): AsyncIterableIterator<any>;',
        '}',
        '',
        '// Web/Fetch type names used by Node ecosystem declarations. The named',
        '// structures live in the fibjs core corpus (HttpRequestOptions,',
        '// HttpResponseOptions, EventListenerOptions, Jwk, HeadersInit).',
        'type RequestInfo = string | Class_HttpRequest | Class_UrlObject;',
        'interface RequestInit extends FIBJS.HttpRequestOptions {}',
        'interface ResponseInit extends FIBJS.HttpResponseOptions {}',
        'type HeadersInit = FIBJS.HeadersInit;',
        'type BodyInit = FIBJS.BodyInit;',
        "type RequestRedirect = 'error' | 'follow' | 'manual';",
        'type BufferSource = ArrayBufferView | ArrayBufferLike;',
        'type BlobPart = string | Blob | BufferSource;',
        '// Standard WebCrypto JWA key shape. Keeping the named fields matches',
        '// Node/Web declarations and avoids the index-signature conflict the',
        '// previous `extends FIBJS.Jwk` alias created with DOM lib types.',
        'interface RsaOtherPrimesInfo {',
        '    d?: string;',
        '    r?: string;',
        '    t?: string;',
        '}',
        'interface JsonWebKey {',
        '    alg?: string;',
        '    crv?: string;',
        '    d?: string;',
        '    dp?: string;',
        '    dq?: string;',
        '    e?: string;',
        '    ext?: boolean;',
        '    k?: string;',
        '    key_ops?: string[];',
        '    kty?: string;',
        '    n?: string;',
        '    oth?: RsaOtherPrimesInfo[];',
        '    p?: string;',
        '    q?: string;',
        '    qi?: string;',
        '    use?: string;',
        '    x?: string;',
        '    y?: string;',
        '}',
        'interface EventListenerOptions extends FIBJS.EventListenerOptions {}',
        'interface AddEventListenerOptions extends EventListenerOptions {}',
        'type EventListenerOrEventListenerObject = FIBJS.EventListenerOrEventListenerObject;',
        '',
        '// runtime-only bootstrap error globals (sandbox_init.js / errors.js)',
        'declare var DOMException: {',
        '    prototype: DOMException;',
        '    new (message?: string, name?: string): DOMException;',
        '};',
        'interface DOMException extends Error {',
        '    readonly code: number;',
        '    readonly name: string;',
        '}',
        'declare var AbortError: {',
        '    prototype: AbortError;',
        '    new (message?: string): AbortError;',
        '};',
        'interface AbortError extends Error {}',
        'declare var TimeoutError: {',
        '    prototype: TimeoutError;',
        '    new (message?: string): TimeoutError;',
        '};',
        'interface TimeoutError extends Error {}',
        '',
        '// fibjs specific globals without an IDL declaration',
        'declare function gc(): void;',
        '',
        '// the `import.meta` members the module loader installs',
        '// (fibjs/src/base/v8_api/utils.cpp: initImportMeta)',
        'interface ImportMeta {',
        '    url: string;',
        '    dirname: string;',
        '    filename: string;',
        '}',
        '',
        'declare const __filename: string;',
        'declare const __dirname: string;',
        'declare var exports: {',
        '    [k: string]: any;',
        '};',
        'declare var module: {',
        '    exports: typeof exports;',
        '};',
        ''
    ].join('\n');

    return { text, kept };
}

/**
 * The runtime registers every root module under its own name plus the
 * `fibjs:` and `node:` prefixes (`SandBox::installRootModules()`), and the
 * Node compat layer adds the rest (`module`, `buffer`, `stream`, ...).
 *
 * Which names qualify is decided by asking the runtime itself: this generator
 * runs inside fibjs, so `require('node:<name>')` is the same question a user
 * asks. The IMPORT_MODULE list in fibjs/src/base/modules.cpp is not enough
 * because the compatibility layer adds modules dynamically.
 */
function prefixedModuleSupported(name) {
    try {
        require('node:' + name);
        return true;
    } catch (e) {
        return false;
    }
}

function buildPrefixed(dtsDir) {
    const moduleDir = path.join(dtsDir, 'module');
    const aliases = [];

    fs.readdirSync(moduleDir)
        .filter(f => f.endsWith('.d.ts'))
        .sort()
        .forEach(f => {
            const text = readText(path.join(moduleDir, f));
            const declared = /^declare module '([^']+)'/m.exec(text);

            if (!declared)
                return;

            const name = declared[1];

            if (!prefixedModuleSupported(name))
                return;

            // An `export =` module cannot be re-exported with `export *`
            // (TS2498); bind and re-export the entity itself, the shape
            // @types/node gives `node:assert`.
            if (/^\s*export\s*=/m.test(text)) {
                // the local binding needs an identifier:
                // `assert/strict` binds as `assert_strict`
                const bind = name.replace(/[^\w$]/g, '_');

                if (!/^[A-Za-z_$][\w$]*$/.test(bind))
                    throw new Error(`the export = module '${name}' needs an identifier to re-export under fibjs:/node:`);

                aliases.push(`declare module "fibjs:${name}" { import ${bind} = require("${name}"); export = ${bind}; }`);
                aliases.push(`declare module "node:${name}" { import ${bind} = require("${name}"); export = ${bind}; }`);
                return;
            }

            aliases.push(`declare module "fibjs:${name}" { export * from "${name}"; }`);
            aliases.push(`declare module "node:${name}" { export * from "${name}"; }`);
        });

    return {
        count: aliases.length,
        text: [
            '// fibjs: / node: aliases of the root modules, generated by tools/util/gen_compat_types.js.',
            '// The runtime registers them in SandBox::installRootModules().',
            '',
            aliases.join('\n'),
            ''
        ].join('\n')
    };
}

/**
 * The NodeJS namespace and the global Node type names. Shared structures live
 * in the fibjs core corpus: NodeJS.ProcessEnv/ProcessVersions only extend the
 * named FIBJS types, so there is a single definition of each shape.
 */
function buildNodejs() {
    return {
        text: [
            '// NodeJS compatibility declarations, generated by tools/util/gen_compat_types.js.',
            '// Shared by @fibjs/types and the built-in --check types.',
            '',
            'declare namespace NodeJS {',
            '    type TypedArray = FIBJS.TypedArray;',
            '    type ArrayBufferView = TypedArray | DataView;',
            '    type Timeout = Class_Timer;',
            '    type Immediate = Class_Timer;',
            "    type Process = typeof import('process');",
            '    type EventEmitter = Class_EventEmitter;',
            '    type Signals = string;',
            '',
            '    interface Dict<T> {',
            '        [key: string]: T | undefined;',
            '    }',
            '',
            '    interface ReadOnlyDict<T> {',
            '        readonly [key: string]: T | undefined;',
            '    }',
            '',
            '    interface AsyncIterator<T, TReturn = any, TNext = any> {',
            '        next(...args: [] | [TNext]): Promise<IteratorResult<T, TReturn>>;',
            '        return?(value?: TReturn | PromiseLike<TReturn>): Promise<IteratorResult<T, TReturn>>;',
            '        throw?(e?: any): Promise<IteratorResult<T, TReturn>>;',
            '        [Symbol.asyncIterator](): AsyncIterator<T, TReturn, TNext>;',
            '    }',
            '',
            '    interface ProcessEnv extends FIBJS.ProcessEnv {}',
            '    interface ProcessVersions extends FIBJS.ProcessVersions {}',
            '',
            "    type Platform = FIBJS.Platform | 'aix' | 'cygwin' | 'haiku'",
            "        | 'netbsd' | 'openbsd' | 'sunos';",
            '',
            '    type Architecture =',
            "        | 'arm' | 'arm64' | 'ia32' | 'loong64' | 'mips' | 'mipsel'",
            "        | 'ppc' | 'ppc64' | 'riscv64' | 's390' | 's390x' | 'x64';",
            '',
            '    interface Module {',
            '        children: Module[];',
            '        exports: any;',
            '        filename: string;',
            '        id: string;',
            '        isPreloading: boolean;',
            '        loaded: boolean;',
            '        parent: Module | null | undefined;',
            '        path: string;',
            '        paths: string[];',
            '        require(id: string): any;',
            '    }',
            '',
            '    interface ErrnoException extends Error {',
            '        errno?: number;',
            '        code?: string;',
            '        path?: string;',
            '        syscall?: string;',
            '    }',
            '',
            '    // Minimal structural stream shapes: Node streams and third-party',
            '    // stream types implement these members; requiring fibjs-only',
            '    // Class_Stream methods rejects Node streams (ssh2/dockerode/stream).',
            '    interface ReadableStream {',
            '        on(event: "data", listener: (chunk: any) => void): any;',
            '        on(event: "end" | "close", listener: () => void): any;',
            '        on(event: "error", listener: (err: Error) => void): any;',
            '        on(event: string | symbol, listener: (...args: any[]) => void): any;',
            '        once(event: "data", listener: (chunk: any) => void): any;',
            '        once(event: "end" | "close", listener: () => void): any;',
            '        once(event: "error", listener: (err: Error) => void): any;',
            '        once(event: string | symbol, listener: (...args: any[]) => void): any;',
            '        read(...args: any[]): any;',
            '        pipe(...args: any[]): any;',
            '        pause(...args: any[]): any;',
            '        resume(...args: any[]): any;',
            '    }',
            '',
            '    interface WritableStream {',
            '        on(...args: any[]): any;',
            '        once(...args: any[]): any;',
            '        write(...args: any[]): any;',
            '        end(...args: any[]): any;',
            '        pipe(...args: any[]): any;',
            '    }',
            '',
            "    type Require = typeof import('global').require;",
            '}',
            '',
            'interface ErrorConstructor {',
            '    captureStackTrace(targetObject: object, constructorOpt?: Function): void;',
            '    stackTraceLimit: number;',
            '}',
            '',
            "type BufferEncoding = 'ascii' | 'utf8' | 'utf16le' | 'ucs2' | 'base64' | 'base64url'",
            "    | 'latin1' | 'binary' | 'hex' | (string & {});",
            'type NonSharedBuffer = Buffer<ArrayBuffer>;',
            'type AllowSharedBuffer = Buffer<ArrayBufferLike>;',
            ''
        ].join('\n')
    };
}

/**
 * The type-only Node names the corpus does not export: one
 * `declare module '<name>' { type X = Y; }` block per module in NODE_ALIASES.
 */
function buildNodeAliases() {
    let count = 0;
    const modules = [];

    Object.keys(NODE_ALIASES).sort().forEach(moduleName => {
        const entries = NODE_ALIASES[moduleName];
        const names = Object.keys(entries).sort();

        count += names.length;
        modules.push([
            `declare module '${moduleName}' {`,
            names.map(name => `    type ${name} = ${entries[name]};`).join('\n'),
            '}'
        ].join('\n'));
    });

    return {
        count,
        text: [
            '// Node type-name aliases, generated by tools/util/gen_compat_types.js.',
            '// Type-only: every runtime name is declared in the IDL instead.',
            '',
            modules.join('\n\n'),
            ''
        ].join('\n')
    };
}

function generate(dtsDir) {
    const outDir = path.join(dtsDir, '_builtin');
    fs.mkdirSync(outDir, { recursive: true });

    const globals = buildGlobals(dtsDir);
    const prefixed = buildPrefixed(dtsDir);
    const nodejs = buildNodejs();
    const nodeAliases = buildNodeAliases();

    writeIfChanged(path.join(outDir, GLOBALS_FILE), globals.text);
    writeIfChanged(path.join(outDir, PREFIXED_MODULES_FILE), prefixed.text);
    writeIfChanged(path.join(outDir, NODEJS_FILE), nodejs.text);
    writeIfChanged(path.join(outDir, NODE_ALIASES_FILE), nodeAliases.text);

    return {
        globals: globals.kept.length,
        aliases: prefixed.count,
        nodeAliases: nodeAliases.count,
    };
}

module.exports = { generate };
