/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `http2` module; TypeScript merges this block
// with the generated declarations.

declare module 'http2' {
    /** Options for http2.connect; alias of the fibjs idl TLS connect record. */
    type SessionOptions = FIBJS.TlsConnectOptions;
}
