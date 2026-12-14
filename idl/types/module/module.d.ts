// Additional declarations for the `module` module; TypeScript merges this block
// with the generated declarations.

declare module 'module' {
    /** The require function returned by createRequire. */
    interface NodeRequire {
        (id: string): any;
        resolve(id: string): string;
    }
}
