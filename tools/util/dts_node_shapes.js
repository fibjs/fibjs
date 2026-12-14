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

module.exports = {
    classes: {
        EventEmitter: {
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
    },
};
