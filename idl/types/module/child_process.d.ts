/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `child_process` module; TypeScript merges
// this block with the generated declarations.

declare module 'child_process' {
    /** The stdio descriptor values accepted by spawn. */
    type IOType = 'pipe' | 'ignore' | 'inherit' | 'pty' | 'ipc' | number;

    /** Options accepted by spawn; alias of the fibjs idl record. */
    type SpawnOptions = FIBJS.ChildProcessOptions;

    /**
     * Spawn options whose standard descriptors stay piped: omitting `stdio`
     * defaults to 'pipe', and 'pty' also exposes live streams.
     */
    type PipedSpawnOptions = FIBJS.ChildProcessOptions & {
        stdio?: 'pipe' | 'pty';
    };

    /**
     * A spawned child whose stdin/stdout/stderr descriptors are pipes or a pty,
     * so the three standard streams are non-null.
     */
    interface PipedChildProcess extends Class_ChildProcess {
        readonly stdin: Class_Stream;
        readonly stdout: Class_Stream;
        readonly stderr: Class_Stream;
    }
}
