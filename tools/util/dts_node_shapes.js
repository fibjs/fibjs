'use strict';

/**
 * d.ts-only compatibility shapes for Node ecosystem declarations.
 *
 * These entries never change the runtime, the IDL/C++ output or `--man`:
 * they only decide how gen_dts spells the shared base classes and the
 * module-level class aliases.
 *
 * Keys are IDL unit names; gen_dts applies the entries while emitting the
 * corpus (tools/util/gen_dts.js).
 */

// The runtime returns the same TypedArray it filled in.
const getRandomValuesShape = {
    typeParameters: [
        { name: 'T', constraint: 'FIBJS.TypedArray' },
    ],
    params: ['T'],
    returns: 'T',
};

// fs entry points that accept URL paths through their String conversion.
const fsUrlPathParams = [
    'path', 'fname', 'from', 'to', 'oldPath', 'newPath', 'dest', 'src', 'target', 'linkpath',
];

module.exports = {
    classes: {
        Headers: {
            // The runtime treats an explicit null/undefined init as an empty
            // collection, matching the Fetch constructor's nullish handling;
            // the IDL signature only names the populated forms.
            members: {
                constructor: {
                    params: [{
                        name: 'init',
                        optional: true,
                        type: {
                            union: [
                                'FIBJS.HeaderMap',
                                { array: 'any' },
                                'Class_Headers',
                                'null',
                                'undefined',
                            ],
                        },
                    }],
                },
            },
        },
        HttpRequest: {
            // Node's Request constructor accepts the union of a string/URL
            // target and an existing request object; the IDL splits those
            // into two overloads, so a union-typed argument matches neither.
            // Add the covering declaration-only constructor overload.
            constructors: [{
                params: [
                    {
                        name: 'input',
                        type: {
                            union: [
                                'Class_HttpRequest',
                                'Class_HttpRequestPromise',
                                'Class_UrlObject',
                                'string',
                            ],
                        },
                    },
                    {
                        name: 'options',
                        optional: true,
                        type: 'FIBJS.HttpRequestOptions',
                    },
                ],
            }],
        },
        HttpResponse: {
            // Node/undici types Response.json() as Promise<unknown>: JSON.parse
            // can return any JSON value and callers must narrow before use.
            // Only the promise variant's zero-argument read overload changes;
            // the fiber API keeps json(): any (and the writer overloads stay
            // Promise<void>/any respectively).
            promiseReturnOverrides: {
                json: 'unknown',
            },
            // The global Response is the promise variant at runtime; its
            // static factories produce instances of the same variant
            // (sandbox_init.js re-parents them) instead of sync HttpResponse.
            promiseStaticReturnOverrides: {
                json: 'Class_HttpResponsePromise',
                redirect: 'Class_HttpResponsePromise',
                error: 'Class_HttpResponsePromise',
            },
        },
        EventEmitter: {
            // Node's EventEmitter<TEventMap> is a generic class; the core
            // Class_EventEmitter stays the single declaration and carries the
            // unused compatibility type parameter (defaults to any).
            typeParameters: [
                { name: 'T', defaultType: 'any' },
            ],
            // The 1-argument map forms (`on(map)`, `off(ev)`, ...) are fibjs
            // extensions. A Node-style subclass that only declares 2-argument
            // overloads cannot override them: TS reports TS2416
            // "Target signature provides too few arguments". Hide the map
            // forms from the .d.ts only; the runtime and the manual keep them.
            omitOneArgOverloads: [
                'on',
                'addListener',
                'prependListener',
                'once',
                'prependOnceListener',
                'off',
                'removeListener',
            ],
            // `off` is the one name whose 1-argument fibjs form has a
            // meaning of its own: `off(ev)` removes every listener of the
            // event and `off(map)` removes the handlers of a map, so the
            // runtime accepts both. Spelling the shared 2-argument overload
            // with an optional listener keeps both calls available without a
            // 1-argument signature, which a Node subclass declaring
            // `off(event, listener)` could not override (TS2416).
            optionalLastParam: ['off'],
            // Node's EventTarget-style aliases return void, while fibjs returns
            // `this` at runtime. Keep the runtime; spell the declaration as
            // void so Node subclasses that override them with `void` compile.
            returnOverrides: {
                addEventListener: 'void',
                removeEventListener: 'void',
            },
        },
        // Generic core type that the IDL grammar cannot spell (it has generic
        // callbacks/maps but no generic interface syntax). The shape is applied
        // to the generated core class, so the module alias keeps pointing at
        // the same named class instead of adding a second declaration.
        AsyncLocalStorage: {
            typeParameters: [
                { name: 'T', defaultType: 'any' },
            ],
            members: {
                getStore: {
                    returns: { union: ['T', 'undefined'] },
                },
                enterWith: {
                    params: ['T'],
                },
                run: {
                    typeParameters: [
                        { name: 'R' },
                    ],
                    params: [
                        'T',
                        {
                            name: 'callback',
                            type: {
                                fn: {
                                    params: [{ name: 'args', rest: true, type: { array: 'any' } }],
                                    returns: 'R',
                                },
                            },
                        },
                        { name: 'args', rest: true, type: { array: 'any' } },
                    ],
                    returns: 'R',
                },
            },
        },
    },

    moduleAliases: {
        // @types/node 22:
        //   class Server<
        //       Request extends typeof IncomingMessage = typeof IncomingMessage,
        //       Response extends typeof ServerResponse = typeof ServerResponse,
        //   >
        //
        // The parameters are constructors, not instances: ws writes
        // `HTTPServer<V>` with `V extends typeof IncomingMessage`. The public
        // aliases are used instead of `typeof Class_HttpRequest` so the shape
        // matches @types/node; `https` re-exports `http` and inherits this.
        http: {
            Server: {
                typeParameters: [
                    {
                        name: 'Request',
                        constraint: 'IncomingMessage',
                        defaultType: 'IncomingMessage',
                    },
                    {
                        name: 'Response',
                        constraint: 'ServerResponse',
                        defaultType: 'ServerResponse',
                    },
                ],
            },
        },
        // `async_hooks.AsyncLocalStorage` is the generic class itself; forward
        // the type parameter to Class_AsyncLocalStorage<T> instead of leaving
        // the module alias at the default `any`.
        async_hooks: {
            AsyncLocalStorage: {
                typeParameters: [
                    { name: 'T', kind: 'type', defaultType: 'any' },
                ],
                forwardTypeParameters: true,
            },
        },
    },

    // The runtime converts a URL object through its string form, so request
    // targets, fs paths and Worker entry scripts accept a URL wherever the
    // IDL declares a String target. gen_dts widens these parameters in the
    // d.ts corpus only; the IDL and C++ stay on String.
    urlParamTargets: {
        modules: {
            http: ['url', 'request'],
            'http/promises': ['url', 'request'],
            global: ['request'],
            fs: fsUrlPathParams,
            'fs/promises': fsUrlPathParams,
        },
        classes: {
            HttpClient: ['url', 'request'],
        },
        constructors: {
            HttpRequest: ['url'],
            UrlObject: ['url'],
            Worker: ['path'],
        },
    },

    // IDL records that stay `FIBJS.<Name>` in return/callback positions rather
    // than being expanded inline. The module augmentation aliases the same
    // named record, so the IDL signature and the exported type stay one source.
    namedStructReturns: ['LookupAddress'],

    // Generic module functions whose IDL type is the broad union; the shape
    // types the runtime identity (getRandomValues returns the array it got).
    moduleFunctions: {
        crypto: {
            getRandomValues: getRandomValuesShape,
        },
        webcrypto: {
            getRandomValues: getRandomValuesShape,
        },
        module: {
            createRequire: {
                params: [
                    { name: 'base', type: { union: ['string', 'URL'] } },
                ],
                returns: 'NodeRequire',
            },
        },
        os: {
            platform: {
                returns: 'FIBJS.Platform',
            },
        },
        child_process: {
            // Runtime probe: spawn defaults to piped stdio; 'pipe' and 'pty'
            // produce non-null Stream objects, while 'ignore'/'inherit' are
            // null. The broad generated overload keeps the nullable shape for
            // explicit non-piped stdio; these piped overloads are prepended so
            // the default and pipe/pty calls select the non-null result.
            spawn: {
                prependOverloads: [
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'args', type: { array: 'any' } },
                            { name: 'options', optional: true, type: 'PipedSpawnOptions' },
                        ],
                        returns: 'PipedChildProcess',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'options', optional: true, type: 'PipedSpawnOptions' },
                        ],
                        returns: 'PipedChildProcess',
                    },
                ],
            },
            // Node's execFile default (utf8) and buffer callbacks are
            // non-null when stdio is piped; explicit unpiped stdio still
            // falls back to the generated nullable overloads.
            execFile: {
                prependOverloads: [
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'args', type: { array: 'any' } },
                            { name: 'callback', type: { fn: { params: [{ name: 'error', type: { union: ['ExecException', 'null'] } }, { name: 'stdout', type: 'string' }, { name: 'stderr', type: 'string' }], returns: 'void' } } },
                        ],
                        returns: 'Class_ChildProcess',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'callback', type: { fn: { params: [{ name: 'error', type: { union: ['ExecException', 'null'] } }, { name: 'stdout', type: 'string' }, { name: 'stderr', type: 'string' }], returns: 'void' } } },
                        ],
                        returns: 'Class_ChildProcess',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'args', type: { array: 'any' } },
                            { name: 'options', type: 'PipedExecFileOptionsWithBufferEncoding' },
                            { name: 'callback', type: { fn: { params: [{ name: 'error', type: { union: ['ExecException', 'null'] } }, { name: 'stdout', type: 'Class_Buffer' }, { name: 'stderr', type: 'Class_Buffer' }], returns: 'void' } } },
                        ],
                        returns: 'Class_ChildProcess',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'options', type: 'PipedExecFileOptionsWithBufferEncoding' },
                            { name: 'callback', type: { fn: { params: [{ name: 'error', type: { union: ['ExecException', 'null'] } }, { name: 'stdout', type: 'Class_Buffer' }, { name: 'stderr', type: 'Class_Buffer' }], returns: 'void' } } },
                        ],
                        returns: 'Class_ChildProcess',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'args', type: { array: 'any' } },
                            { name: 'options', type: 'PipedExecFileOptionsWithStringEncoding' },
                            { name: 'callback', type: { fn: { params: [{ name: 'error', type: { union: ['ExecException', 'null'] } }, { name: 'stdout', type: 'string' }, { name: 'stderr', type: 'string' }], returns: 'void' } } },
                        ],
                        returns: 'Class_ChildProcess',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'options', type: 'PipedExecFileOptionsWithStringEncoding' },
                            { name: 'callback', type: { fn: { params: [{ name: 'error', type: { union: ['ExecException', 'null'] } }, { name: 'stdout', type: 'string' }, { name: 'stderr', type: 'string' }], returns: 'void' } } },
                        ],
                        returns: 'Class_ChildProcess',
                    },
                ],
            },
            // Sync helpers default to Buffer output; explicit string encodings
            // return strings. Piped stdio keeps the result non-null.
            spawnSync: {
                prependOverloads: [
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'args', type: { array: 'any' } },
                            { name: 'options', optional: true, type: 'PipedSpawnBufferOptions' },
                        ],
                        returns: 'PipedSpawnSyncBufferReturns',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'options', optional: true, type: 'PipedSpawnBufferOptions' },
                        ],
                        returns: 'PipedSpawnSyncBufferReturns',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'args', type: { array: 'any' } },
                            { name: 'options', type: 'PipedSpawnStringOptions' },
                        ],
                        returns: 'PipedSpawnSyncStringReturns',
                    },
                    {
                        params: [
                            { name: 'command', type: 'string' },
                            { name: 'options', type: 'PipedSpawnStringOptions' },
                        ],
                        returns: 'PipedSpawnSyncStringReturns',
                    },
                ],
            },
        },
    },

    // Core member properties whose inline/full declared type should be a
    // named FIBJS type emitted once in _import/_fibjs.d.ts (or a module type
    // query when the value is another generated module).
    propertyTypes: {
        process: {
            env: 'ProcessEnv',
            versions: 'ProcessVersions',
            platform: 'Platform',
        },
        path: {
            posix: { typeofImport: 'path/posix' },
            win32: { typeofImport: 'path/win32' },
        },
    },
};
