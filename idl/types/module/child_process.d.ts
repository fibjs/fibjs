/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `child_process` module; TypeScript merges
// this block with the generated declarations.

declare module 'child_process' {
    import { Abortable } from 'events';

    /** The stdio descriptor values accepted by spawn (Node shape). */
    type IOType = "overlapped" | "pipe" | "ignore" | "inherit";

    type SerializationType = "json" | "advanced";

    interface ProcessEnvOptions {
        uid?: number | undefined;
        gid?: number | undefined;
        cwd?: string | URL | undefined;
        env?: NodeJS.ProcessEnv | undefined;
    }

    interface CommonOptions extends ProcessEnvOptions {
        windowsHide?: boolean | undefined;
        timeout?: number | undefined;
    }

    interface MessagingOptions extends Abortable {
        serialization?: SerializationType | undefined;
        killSignal?: NodeJS.Signals | number | undefined;
        timeout?: number | undefined;
    }

    interface CommonSpawnOptions extends CommonOptions, MessagingOptions {
        argv0?: string | undefined;
        stdio?: StdioOptions | undefined;
        shell?: boolean | string | undefined;
        windowsVerbatimArguments?: boolean | undefined;
    }

    /** Options accepted by spawn (Node shape). */
    interface SpawnOptions extends CommonSpawnOptions {
        detached?: boolean | undefined;
    }

    /** Options accepted by spawn (fibjs helper allowing pty). */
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
        signal?: NodeJS.Signals;
        stdout?: string;
        stderr?: string;
    }

    /** Options accepted by exec (Node shape). */
    interface ExecOptions extends CommonOptions {
        shell?: string | undefined;
        signal?: AbortSignal | undefined;
        maxBuffer?: number | undefined;
        killSignal?: NodeJS.Signals | number | undefined;
        encoding?: string | null | undefined;
    }

    /** Options accepted by execFile (Node shape). */
    interface ExecFileOptions extends CommonOptions, Abortable {
        maxBuffer?: number | undefined;
        killSignal?: NodeJS.Signals | number | undefined;
        windowsVerbatimArguments?: boolean | undefined;
        shell?: boolean | string | undefined;
        signal?: AbortSignal | undefined;
        encoding?: string | null | undefined;
    }

    interface CommonExecOptions extends CommonOptions {
        input?: string | Buffer | undefined;
        stdio?: StdioOptions | undefined;
        killSignal?: NodeJS.Signals | number | undefined;
        maxBuffer?: number | undefined;
        encoding?: string | null | undefined;
    }

    /** Node-shaped execFile overloads (accept Node option objects). */
    function execFile(
        file: string,
        callback?: (error: ExecException | null, stdout: string, stderr: string) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        args: readonly string[] | undefined | null,
        callback?: (error: ExecException | null, stdout: string, stderr: string) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        options: ExecFileOptionsWithBufferEncoding,
        callback?: (error: ExecException | null, stdout: Class_Buffer, stderr: Class_Buffer) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        args: readonly string[] | undefined | null,
        options: ExecFileOptionsWithBufferEncoding,
        callback?: (error: ExecException | null, stdout: Class_Buffer, stderr: Class_Buffer) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        options: ExecFileOptionsWithStringEncoding,
        callback?: (error: ExecException | null, stdout: string, stderr: string) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        args: readonly string[] | undefined | null,
        options: ExecFileOptionsWithStringEncoding,
        callback?: (error: ExecException | null, stdout: string, stderr: string) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        options: ExecFileOptions | undefined | null,
        callback?: (error: ExecException | null, stdout: Class_Buffer | string, stderr: Class_Buffer | string) => void,
    ): Class_ChildProcess;
    function execFile(
        file: string,
        args: readonly string[] | undefined | null,
        options: ExecFileOptions | undefined | null,
        callback?: (error: ExecException | null, stdout: Class_Buffer | string, stderr: Class_Buffer | string) => void,
    ): Class_ChildProcess;

    /** Options whose stdio stays piped so the captured output is non-null. */
    type PipedExecFileOptions = FIBJS.ChildProcessOptions & {
        stdio?: 'pipe' | 'pty';
    };

    interface ExecOptionsWithStringEncoding extends ExecOptions {
        encoding?: BufferEncoding | undefined;
    }
    interface ExecOptionsWithBufferEncoding extends ExecOptions {
        encoding: "buffer" | null;
    }
    interface ExecFileOptionsWithStringEncoding extends ExecFileOptions {
        encoding?: BufferEncoding | undefined;
    }
    interface ExecFileOptionsWithBufferEncoding extends ExecFileOptions {
        encoding: "buffer" | null;
    }
    type PipedExecFileOptionsWithStringEncoding = PipedExecFileOptions & { encoding?: BufferEncoding };
    type PipedExecFileOptionsWithBufferEncoding = PipedExecFileOptions & { encoding: 'buffer' };

    /** Sync spawn options whose default pipes keep stdout/stderr non-null. */
    type PipedSpawnSyncOptions = FIBJS.ChildProcessOptions & {
        stdio?: 'pipe' | 'pty' | ('pipe' | 'pty' | 'ignore' | number)[];
    };
    type PipedSpawnBufferOptions = PipedSpawnSyncOptions & { encoding?: '' | 'buffer' };
    type PipedSpawnStringOptions = PipedSpawnSyncOptions & { encoding: BufferEncoding };

    /** Stdio values accepted by spawn and the sync helpers (Node shape plus fibjs pty). */
    type StdioOptions = IOType | 'pty' | Array<IOType | 'ipc' | 'pty' | import('stream').Stream | number | null | undefined>;

    /** Return shape shared by spawnSync (Node shape). */
    interface SpawnSyncReturns<T = Class_Buffer | string | null> {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: T;
        stderr: T;
        status: number | null;
        signal: NodeJS.Signals | null;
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
