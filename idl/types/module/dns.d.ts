/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `dns` module; TypeScript merges this block
// with the generated declarations.

declare module 'dns' {
    /** One address returned by lookup with all set. */
    type LookupAddress = FIBJS.LookupAddress;

    /** Options accepted by lookup (single source: the IDL record). */
    type LookupOptions = FIBJS.LookupOptions;
}
