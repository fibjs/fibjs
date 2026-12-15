/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `global` module; TypeScript merges this
// block with the generated declarations.

declare module 'global' {
    /** Properties exposed on the global require function. */
    namespace require {
        /** Resolves a module id to its file path without loading it. */
        function resolve(id: string): string;
        /** The loaded-module cache keyed by resolved filename. */
        const cache: { [filename: string]: any };
        /** The main module object (or the entry module when available). */
        const main: any;
    }
}
