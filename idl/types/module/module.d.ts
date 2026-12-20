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
