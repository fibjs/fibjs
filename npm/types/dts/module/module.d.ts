/// <reference path="../_import/_fibjs.d.ts" />
/**
 * @description The module module exposes helpers about the module system itself
 *
 *  It builds a `require()` bound to a known location, lists the built-in modules and
 *  probes the compile cache; useful when a script loads code from a file it locates
 *  itself, enumerates the built-ins, or answers compatibility checks.
 *
 *  Main capabilities:
 *
 *  - **Require factory**: `createRequire` returns a `require()` whose relative lookups
 *    start next to a given file, directory or file: URL;
 *  - **Built-in inventory**: `builtinModules` lists every module that can be required
 *    without a path, once as a bare name and once with the `node:` prefix;
 *  - **Compile cache probe**: `enableCompileCache` is a compatibility entry point;
 *    the bytecode cache is not implemented, so the call reports status 2.
 *
 *  Concepts:
 *
 *  - **The module object**: fibjs runs every script as a CommonJS module with its own
 *    `module`, `exports` and `require`; the `module` core module documented here is a
 *    different object that only carries the three helpers above. `require('module')`,
 *    `require('node:module')` and `require('fibjs:module')` return the same object,
 *    while the running script's own module object is the global `module`. A top-level
 *    `const`/`let` binding named `module` collides with that wrapper binding, so the
 *    examples below bind the core module to `mod` instead.
 *  - **Module resolution**: `createRequire` loads nothing by itself; it returns a
 *    function that resolves a request the way the global require does: relative ids
 *    against the directory of the base, bare ids through node_modules and the built-in
 *    list. The returned function's `resolve(id)` answers the resulting path without
 *    loading it.
 *  - **Built-in modules**: modules compiled into the binary or embedded as JavaScript
 *    can be required by bare name or with the `node:` prefix; the inventory also covers
 *    sub-path modules such as `fs/promises`, `path/posix` and `timers/promises`.
 *  - **Compile cache**: the call is accepted for compatibility but no cache is kept, so
 *    `enableCompileCache` never changes startup or the code that runs afterwards.
 *
 *  Import:
 *  ```JavaScript
 *  const mod = require('module');
 *  // require('node:module') and require('fibjs:module') return the same object
 *  ```
 *
 *  Example 1 — build a require() for a known location:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *  const mod = require('module');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-module-'));
 *  const main = path.join(dir, 'main.js');
 *  fs.writeFileSync(path.join(dir, 'answer.js'), 'module.exports = 42;');
 *
 *  const req = mod.createRequire(main);
 *  console.log(req.resolve('./answer.js')); // <dir>/answer.js
 *  console.log(req('./answer.js')); // 42
 *  console.log(typeof req('fs').readFile); // function
 *
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 2 — inspect the built-in module inventory:
 *  ```JavaScript
 *  const mod = require('module');
 *
 *  console.log(mod.builtinModules.includes('fs')); // true
 *  console.log(mod.builtinModules.includes('node:fs')); // true
 *  console.log(mod.builtinModules.includes('path/posix')); // true
 *
 *  const original = mod.builtinModules;
 *  mod.builtinModules = []; // the property is read-only, the assignment is ignored
 *  console.log(mod.builtinModules === original); // true
 *  ```
 *
 *  Example 3 — the compile cache probe used by compatibility checks:
 *  ```JavaScript
 *  const mod = require('module');
 *
 *  const result = mod.enableCompileCache();
 *  console.log(result.status); // 2, not supported
 *  console.log(result.message); // Compile cache is not supported in fibjs
 *  ```
 *
 *  Notes:
 *
 *  - `builtinModules` holds both forms of every built-in plus the sub-path modules, in module
 *    registration order rather than alphabetically, and without duplicates.
 *  - The `require()` returned by `createRequire` carries only `resolve`.
 *  - Any string is accepted as the base; a relative base is resolved against the
 *    current working directory.
 *  - The compile cache is not implemented: the call returns status 2 with the fixed message above
 *    and there is no cache directory.
 *  - Do not bind the core module to a top-level `const module`: the CommonJS wrapper already
 *    provides `module`, so the declaration is a syntax error and the engine retries the file as
 *    an ES module, where `require` is undefined. Use another name (`mod` in these examples) or
 *    `var module`.
 *
 */
declare module 'module' {
    /**
     * @description Creates a require function bound to a base path
     *
     *      The returned function resolves a request the way the global require does, with the
     *      directory of the base as the starting point: a relative id is looked up next to the base,
     *      a bare id goes through node_modules and the built-in list. `base` may be an absolute file
     *      path, a directory path, a relative path or a file: URL; the directory part is used, so a
     *      directory base resolves relative ids against its parent, and a relative base is resolved
     *      against the current working directory. The returned
     *      function has `resolve(id)`, which returns the path that require would load (a built-in
     *      resolves to its name) without loading it, and reports a missing module with
     *      MODULE_NOT_FOUND [ERR_INVALID_STATE]; it has no `main`, `extensions` or `cache`.
     *
     *      Example — resolve and load a module next to a known file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *      const mod = require('module');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-creq-'));
     *      const main = path.join(dir, 'main.js');
     *      fs.writeFileSync(path.join(dir, 'answer.js'), 'module.exports = 42;');
     *
     *      const req = mod.createRequire(main);
     *      console.log(req.resolve('./answer.js')); // <dir>/answer.js
     *      console.log(req('./answer.js')); // 42
     *      console.log(req.resolve('fs')); // fs
     *
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param base base path or file: URL; the directory part becomes the resolution root
     *      @return a require function bound to the base, with a resolve method
     *
     */
    function createRequire(base: string | URL): NodeRequire;

    /**
     * @description The list of built-in module names, as a read-only property
     *
     *      Contains every module that can be required without a path, each once as a bare name and
     *      once with the `node:` prefix, plus the sub-path modules (`fs/promises`, `path/posix`,
     *      `dns/promises`, `assert/strict`, `util/types`, `timers/promises`) and the JavaScript
     *      modules embedded in the binary (`stream`, `readline`, `stream/web`,
     *      `diagnostics_channel`, `inspector` and their `node:` forms). Entries appear in module
     *      registration order rather than alphabetically and are unique. The property itself is
     *      read-only and non-configurable: assigning to it is silently ignored. The array object is
     *      not frozen, so elements can be added or replaced, but such edits are local and do not
     *      change what require accepts.
     *
     *      Example — query the list and observe the read-only property:
     *      ```JavaScript
     *      const mod = require('module');
     *
     *      console.log(mod.builtinModules.includes('fs')); // true
     *      console.log(mod.builtinModules.includes('node:fs')); // true
     *      console.log(mod.builtinModules.includes('timers/promises')); // true
     *
     *      const original = mod.builtinModules;
     *      mod.builtinModules = [];
     *      console.log(mod.builtinModules === original); // true
     *      ```
     *
     */
    const builtinModules: string[];

    /**
     * @description Tells whether a name refers to a built-in module
     *
     *      A built-in module is one that can be required without a path, including the
     *      sub-path modules (`fs/promises`, `path/posix`, `timers/promises` and the rest of
     *      the list in `builtinModules`). The name may be given with or without the `node:`
     *      prefix, so `isBuiltin('fs')` and `isBuiltin('node:fs')` are both true, while a
     *      double prefix (`'node:node:fs'`) and an empty string are false. Only strings are
     *      inspected: any other value (including a `String` object) returns false without
     *      throwing, which is what makes the call safe inside feature detection.
     *
     *      `Module.isBuiltin` carries the same function.
     *
     *      Example — gate code on a built-in module:
     *      ```JavaScript
     *      const mod = require('module');
     *
     *      console.log(mod.isBuiltin('fs')); // true
     *      console.log(mod.isBuiltin('node:fs')); // true
     *      console.log(mod.isBuiltin('timers/promises')); // true
     *      console.log(mod.isBuiltin('nope')); // false
     *      ```
     *
     *      @param id module name, with or without the node: prefix
     *      @return true when the name is a built-in module
     *
     */
    function isBuiltin(id?: any): boolean;

    /**
     * @description Compatibility entry point for the compile cache; always a no-op
     *
     *      The call is a probe: it performs no work, ignores its argument (including invalid
     *      values and extra arguments), and always returns a new object
     *      `{ "status": 2, "message": "Compile cache is not supported in fibjs" }`, where status 2
     *      means "not available". Nothing about startup or about the code that runs afterwards
     *      changes, and the companions `module.getCompileCacheDir` and
     *      `module.flushCompileCache` do not exist.
     *
     *      Example — the probe and its fixed result:
     *      ```JavaScript
     *      const mod = require('module');
     *
     *      const result = mod.enableCompileCache();
     *      console.log(result.status); // 2
     *      console.log(result.message); // Compile cache is not supported in fibjs
     *      console.log(mod.enableCompileCache('/tmp/cache').status); // 2, the path is ignored
     *      ```
     *
     *      @param cacheDir cache directory path; accepted and ignored, optional
     *      @return an object with status 2 and the message "Compile cache is not supported in fibjs"
     *
     */
    function enableCompileCache(cacheDir?: string): FIBJS.GeneralObject;

}

// Additional declarations for the `module` module; TypeScript merges this block
// with the generated declarations.

declare module 'module' {
    /** The require function returned by createRequire (Node shape). */
    interface NodeRequire {
        (id: string): any;
        cache: { [filename: string]: any };
        extensions: { [ext: string]: (module: any, filename: string) => any };
        main: any;
        resolve: {
            (request: string, options?: { paths?: string[] | undefined }): string;
            paths?(request: string): string[] | null;
        };
    }
}
