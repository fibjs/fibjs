/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `child_process` module; TypeScript merges
// this block with the generated declarations.

declare module 'child_process' {
    /** The stdio descriptor values accepted by spawn. */
    type IOType = FIBJS.IOType;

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

    /** Node IPC message values accepted by fork() and ChildProcess#send(). */
    type Serializable = string | object | number | boolean | bigint;

    /** A spawned child whose three standard descriptors are all non-null pipes. */
    interface ChildProcessWithoutNullStreams extends PipedChildProcess {}

    /**
     * A spawned child whose stdin/stdout/stderr descriptors are narrowed by
     * the stdio tuple passed to spawn: null for an ignored/inherited slot and
     * the stream type for a piped slot.
     */
    type ChildProcessByStdio<
        I extends NodeJS.WritableStream | null = null,
        O extends NodeJS.ReadableStream | null = null,
        E extends NodeJS.ReadableStream | null = null
    > = Omit<Class_ChildProcess, 'stdin' | 'stdout' | 'stderr'> & {
        readonly stdin: I;
        readonly stdout: O;
        readonly stderr: E;
    };

    /**
     * Error delivered to exec/execFile callbacks: a non-zero exit, a signal
     * death or a start failure, with the captured streams attached.
     */
    interface ExecException extends Error {
        cmd?: string;
        killed?: boolean;
        code?: number;
        signal?: string | null;
        stdout?: Class_Buffer | string;
        stderr?: Class_Buffer | string;
    }

    /** Options accepted by exec and execFile (Node naming alias). */
    type ExecOptions = FIBJS.ChildProcessOptions;
    type ExecFileOptions = FIBJS.ChildProcessOptions;
    type CommonExecOptions = FIBJS.ChildProcessOptions;

    /** Options whose stdio stays piped so the captured output is non-null. */
    type PipedExecFileOptions = ExecFileOptions & {
        stdio?: 'pipe' | 'pty';
    };

    type ExecOptionsWithStringEncoding = ExecOptions & { encoding: string };
    type ExecOptionsWithBufferEncoding = ExecOptions & { encoding: 'buffer' };
    type ExecFileOptionsWithStringEncoding = ExecFileOptions & { encoding: string };
    type ExecFileOptionsWithBufferEncoding = ExecFileOptions & { encoding: 'buffer' };
    type PipedExecFileOptionsWithStringEncoding = PipedExecFileOptions & { encoding?: BufferEncoding };
    type PipedExecFileOptionsWithBufferEncoding = PipedExecFileOptions & { encoding: 'buffer' };

    /** Sync spawn options whose default pipes keep stdout/stderr non-null. */
    type PipedSpawnSyncOptions = FIBJS.ChildProcessOptions & {
        stdio?: 'pipe' | 'pty' | ('pipe' | 'pty' | 'ignore' | number)[];
    };
    type PipedSpawnBufferOptions = PipedSpawnSyncOptions & { encoding?: '' | 'buffer' };
    type PipedSpawnStringOptions = PipedSpawnSyncOptions & { encoding: BufferEncoding };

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

    interface PipedSpawnSyncBufferReturns extends SpawnSyncReturns<Class_Buffer> {
        stdout: Class_Buffer;
        stderr: Class_Buffer;
    }

    interface PipedSpawnSyncStringReturns extends SpawnSyncReturns<string> {
        stdout: string;
        stderr: string;
    }
}
