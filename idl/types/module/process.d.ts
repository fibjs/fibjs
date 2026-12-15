/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `process` module; TypeScript merges this
// block with the generated declarations.

declare module 'process' {
    namespace hrtime {
        /** High-resolution monotonic time as one bigint number of nanoseconds. */
        function bigint(): bigint;
    }
}
