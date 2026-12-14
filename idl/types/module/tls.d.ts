/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `tls` module; TypeScript merges this block
// with the generated declarations.

declare module 'tls' {
    /** Options for tls.connect; alias of the fibjs idl record. */
    type ConnectionOptions = FIBJS.TlsConnectOptions;
}
