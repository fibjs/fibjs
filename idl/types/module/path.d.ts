/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `path` module; TypeScript merges this block
// with the generated declarations. Node consumers import the platform path
// implementation type as `path.PlatformPath`.

declare module 'path' {
    /**
     * The path implementation type of one platform (`path.posix` / `path.win32`).
     * The runtime exposes both rule sets on every platform.
     */
    type PlatformPath = typeof import('path/posix');
}
