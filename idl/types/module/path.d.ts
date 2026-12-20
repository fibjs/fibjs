/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `path` module; TypeScript merges this block
// with the generated declarations. Node consumers import the platform path
// implementation type as `path.PlatformPath`.

declare module 'path' {
    interface ParsedPath {
        root: string;
        dir: string;
        base: string;
        ext: string;
        name: string;
    }

    interface FormatInputPathObject {
        root?: string | undefined;
        dir?: string | undefined;
        base?: string | undefined;
        ext?: string | undefined;
        name?: string | undefined;
    }

    /**
     * The path implementation type of one platform (`path.posix` / `path.win32`).
     * The runtime exposes both rule sets on every platform.
     */
    interface PlatformPath {
        normalize(path: string): string;
        join(...paths: string[]): string;
        resolve(...paths: string[]): string;
        matchesGlob(path: string, pattern: string): boolean;
        isAbsolute(path: string): boolean;
        relative(from: string, to: string): string;
        dirname(path: string): string;
        basename(path: string, suffix?: string): string;
        extname(path: string): string;
        readonly sep: "\\" | "/";
        readonly delimiter: ";" | ":";
        parse(path: string): ParsedPath;
        format(pathObject: FormatInputPathObject): string;
        toNamespacedPath(path: string): string;
        // path/posix and path/win32 are typed as FIBJS.GeneralObject by the
        // current IDL; accept that until the native declarations are tightened.
        readonly posix: PlatformPath | FIBJS.GeneralObject;
        readonly win32: PlatformPath | FIBJS.GeneralObject;
        /** fibjs extension: absolute path anchored at process.cwd(). */
        fullpath(path: string): string;
    }
}
