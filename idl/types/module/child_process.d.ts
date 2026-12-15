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

    /**
     * Error delivered to exec/execFile callbacks: a non-zero exit, a signal
     * death or a start failure, with the captured streams attached.
     */
    interface ExecException extends Error {
        cmd?: string;
        killed?: boolean;
        code?: number | string | null;
        signal?: string | null;
        stdout?: Class_Buffer | string;
        stderr?: Class_Buffer | string;
    }

    /** Options accepted by exec and execFile (Node naming alias). */
    type ExecOptions = FIBJS.ChildProcessOptions;
    type ExecFileOptions = FIBJS.ChildProcessOptions;
    type CommonExecOptions = FIBJS.ChildProcessOptions;

    type ExecOptionsWithStringEncoding = ExecOptions & { encoding: string };
    type ExecOptionsWithBufferEncoding = ExecOptions & { encoding: 'buffer' };
    type ExecFileOptionsWithStringEncoding = ExecFileOptions & { encoding: string };
    type ExecFileOptionsWithBufferEncoding = ExecFileOptions & { encoding: 'buffer' };

    /** Stdio values accepted by spawn and the sync helpers. */
    type StdioOptions = IOType | IOType[];

    /** Return shape shared by spawnSync (Node naming alias). */
    interface SpawnSyncReturns<T = Class_Buffer | string | null> {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: T | null;
        stderr: T | null;
        status: number | null;
        signal: string | null;
        error?: Error;
    }
}
