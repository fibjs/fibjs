/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `http` module; TypeScript merges this block
// with the generated declarations.

declare module 'http' {
    /** Options for the http request builders and fetch. */
    interface RequestOptions extends ClientRequestArgs {}
}
