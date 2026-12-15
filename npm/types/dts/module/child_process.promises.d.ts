/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/ChildProcess.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * The promise variant of the child_process module: async members return a Promise as their primary form.
 */
declare module 'child_process/promises' {
    /**
     * @description The ChildProcess class, see ChildProcess
     *
     *      The class of the objects returned by spawn, exec, execFile and fork; use
     *      `value instanceof child_process.ChildProcess` to test whether a value is a
     *      child process object.
     *
     */
    const ChildProcess: typeof Class_ChildProcess;

    type ChildProcess = Class_ChildProcessPromise;

    /**
     * @description Spawns a child process with the given command and argument list
     *
     *      Starts the program and returns immediately with a ChildProcess; stdio is configured by
     *      options.stdio (see the module concepts). The command and every element of args are
     *      converted to their string form. A start failure is delivered asynchronously through the
     *      ChildProcess `error` event with code, errno, syscall, path and args fields.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "cwd": "", // working directory of the child process
     *          "argv0": "", // argv[0] passed to the child process
     *          "stdio": "pipe", // pipe/ignore/inherit/pty or an array with one entry per descriptor
     *          "env": {}, // environment variables of the child process
     *          "serialization": "json", // IPC serialization: 'json' or 'advanced'
     *          "shell": false, // run through a shell; true uses the platform shell, a string names it
     *          "maxBuffer": 1048576, // maximum buffered output per stream in bytes
     *          "detached": false, // child process will be a leader of a new process group
     *          "uid": 0, // POSIX user identity of the child
     *          "gid": 0, // POSIX group identity of the child
     *          "windowsVerbatimArguments": false, // Windows: pass the command line without quoting
     *          "windowsHide": false, // Windows: hide the console window
     *          "timeout": 0, // kill the child with killSignal after this many milliseconds
     *          "killSignal": "SIGTERM", // signal used by timeout and signal abort
     *          "signal": null, // AbortSignal that kills the child when aborted
     *          "cols": 80, // pty only: initial number of terminal columns
     *          "rows": 24 // pty only: initial number of terminal rows
     *      })
     *      ```
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const child = child_process.spawn(process.execPath, ['-e', 'console.log("hi")']);
     *      console.log(child.stdout.readAll().toString().trim()); // hi
     *      console.log(child.join()); // 0
     *      ```
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the child process object
     *
     */
    function spawn(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcess;

    /**
     * @description Spawns a child process with the given command and no arguments
     *
     *      Equivalent to spawn(command, [], options): the program is started without a shell and the
     *      call returns a ChildProcess immediately. All creation options of the argv overload apply,
     *      including stdio configuration, cwd, env, timeout and killSignal.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the child process object
     *
     */
    function spawn(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcess;

    function exec(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }, callback: (error: Error | null, stdout: Class_Buffer, stderr: Class_Buffer)=>void): Class_ChildProcess;

    function exec(command: string, options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }, callback: (error: Error | null, stdout: string, stderr: string)=>void): Class_ChildProcess;

    function exec(command: string, callback: (error: Error | null, stdout: string, stderr: string)=>void): Class_ChildProcess;

    /**
     * @description Executes a command in the platform shell and immediately returns the child process
     *
     *      The command string is interpreted by the shell (`/bin/sh -c` on POSIX, `cmd.exe /d /s /c` on
     *      Windows), so pipes, redirection and quoting are available. The returned ChildProcess owns the
     *      piped stdio streams; the callback receives `(error, stdout, stderr)` once the child exits and
     *      the streams are drained. stdout and stderr are strings decoded with options.encoding (utf8 by
     *      default) or Buffers with `'buffer'`, and null when the descriptor is not piped. A non-zero
     *      exit delivers an ExecException carrying `code`, `killed`, `signal`, `cmd`, `stdout` and
     *      `stderr`; a start failure delivers the spawn error.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "cwd": "", // working directory of the child process
     *          "env": {}, // environment variables added to the child's environment
     *          "encoding": "utf8", // decode stdout/stderr with this encoding; 'buffer' keeps Buffers
     *          "input": null, // string or Buffer written to the child's stdin
     *          "shell": true, // shell executable or boolean; true selects the platform shell
     *          "maxBuffer": 1048576, // maximum buffered output per stream in bytes
     *          "detached": false, // child process will be a leader of a new process group
     *          "uid": 0, // POSIX user identity of the child
     *          "gid": 0, // POSIX group identity of the child
     *          "windowsVerbatimArguments": false, // Windows: pass the command line without quoting
     *          "windowsHide": false, // Windows: hide the console window
     *          "timeout": 0, // kill the child with killSignal after this many milliseconds
     *          "killSignal": "SIGTERM", // signal used by timeout and signal abort
     *          "signal": null // AbortSignal that kills the child when aborted
     *      })
     *      ```
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const command = `"${process.execPath}" -e "process.stdin.pipe(process.stdout)"`;
     *      const child = child_process.exec(command, { input: 'hi\n' }, (err, stdout, stderr) => {
     *          console.log(err, JSON.stringify(stdout)); // null "hi\n"
     *      });
     *      child.join();
     *      ```
     *
     *      @param command specifies the command to run
     *      @param callback callback receiving error, stdout and stderr
     *      @return the child process object
     *
     */
    function exec(command: string, callback: (error: Error | null, stdout: Class_Buffer | string, stderr: Class_Buffer | string)=>void): Class_ChildProcess;

    function exec(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcessPromise;

    /**
     * @description Executes a command in the platform shell with options and an optional callback
     *
     *      The command string is interpreted by the platform shell. `options.encoding` selects the
     *      string or Buffer form of stdout and stderr passed to the callback; `options.input` is written
     *      to stdin, `options.shell` selects a custom shell, and `options.maxBuffer` limits the bytes
     *      retained per stream (1 MiB by default). Without a callback the method still returns
     *      immediately with the ChildProcess and start failures are emitted as the `error` event.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const out = child_process.execSync('echo ready', { encoding: 'utf8' });
     *      console.log(out.trim()); // ready
     *      ```
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @param callback callback receiving error, stdout and stderr
     *      @return the child process object
     *
     */
    function exec(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }, callback?: (error: Error | null, stdout: Class_Buffer | string, stderr: Class_Buffer | string)=>void): Class_ChildProcess;

    function execFile(command: string, args: any[], options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }, callback: (error: Error | null, stdout: Class_Buffer | null, stderr: Class_Buffer | null)=>void): Class_ChildProcess;

    function execFile(command: string, args: any[], options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }, callback: (error: Error | null, stdout: string | null, stderr: string | null)=>void): Class_ChildProcess;

    function execFile(command: string, args: any[], callback: (error: Error | null, stdout: string | null, stderr: string | null)=>void): Class_ChildProcess;

    function execFile(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }, callback: (error: Error | null, stdout: Class_Buffer | null, stderr: Class_Buffer | null)=>void): Class_ChildProcess;

    function execFile(command: string, options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }, callback: (error: Error | null, stdout: string | null, stderr: string | null)=>void): Class_ChildProcess;

    function execFile(command: string, callback: (error: Error | null, stdout: string | null, stderr: string | null)=>void): Class_ChildProcess;

    /**
     * @description Directly executes a file with arguments and an optional callback
     *
     *      The program is started without a shell unless options.shell is set, so args is passed to it
     *      verbatim. The returned ChildProcess owns the piped stdio streams; the callback receives
     *      `(error, stdout, stderr)` once the child exits and the streams are drained. stdout and stderr
     *      are strings decoded with options.encoding (utf8 by default) or Buffers with `'buffer'`, and
     *      null when the descriptor is not piped. A non-zero exit delivers an ExecException; a start
     *      failure delivers the spawn error with `code`/`errno`/`syscall`/`path`/`args`.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "cwd": "", // working directory of the child process
     *          "env": {}, // environment variables added to the child's environment
     *          "encoding": "utf8", // decode stdout/stderr with this encoding; 'buffer' keeps Buffers
     *          "input": null, // string or Buffer written to the child's stdin
     *          "shell": false, // shell executable or boolean; false starts the file directly
     *          "maxBuffer": 1048576, // maximum buffered output per stream in bytes
     *          "detached": false, // child process will be a leader of a new process group
     *          "uid": 0, // POSIX user identity of the child
     *          "gid": 0, // POSIX group identity of the child
     *          "windowsVerbatimArguments": false, // Windows: pass the command line without quoting
     *          "windowsHide": false, // Windows: hide the console window
     *          "timeout": 0, // kill the child with killSignal after this many milliseconds
     *          "killSignal": "SIGTERM", // signal used by timeout and signal abort
     *          "signal": null // AbortSignal that kills the child when aborted
     *      })
     *      ```
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const child = child_process.execFile(process.execPath, ['-e', 'console.log("ef")'], (err, stdout) => {
     *          console.log(err, stdout.trim()); // null ef
     *      });
     *      child.join();
     *      ```
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param callback callback receiving error, stdout and stderr
     *      @return the child process object
     *
     */
    function execFile(command: string, args: any[], callback: (error: Error | null, stdout: Class_Buffer | string | null, stderr: Class_Buffer | string | null)=>void): Class_ChildProcess;

    function execFile(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcessPromise;

    /**
     * @description Directly executes a file with arguments, options and an optional callback
     *
     *      Equivalent to the callback form with an explicit options object; `options.encoding` selects
     *      the string or Buffer output type, `options.shell` runs the file and args through a shell,
     *      `options.input` writes stdin and `options.maxBuffer` limits the retained bytes per stream.
     *      The returned ChildProcess is available immediately; without a callback a start failure is
     *      delivered through the `error` event.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const child = child_process.execFile('echo', ['hello'], { encoding: 'utf8' }, (err, stdout) => {
     *          console.log(stdout.trim()); // hello
     *      });
     *      child.join();
     *      ```
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @param callback callback receiving error, stdout and stderr
     *      @return the child process object
     *
     */
    function execFile(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }, callback?: (error: Error | null, stdout: Class_Buffer | string | null, stderr: Class_Buffer | string | null)=>void): Class_ChildProcess;

    /**
     * @description Directly executes a file with no arguments and an optional callback
     *
     *      The file is started like the argv overload with an empty argument list. The callback receives
     *      `(error, stdout, stderr)`; without a callback the returned ChildProcess exposes the stdio
     *      streams and emits `error` when the file cannot be started.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const child = child_process.execFile(process.execPath, (err, stdout) => {
     *          console.log(err, stdout.length);
     *      });
     *      child.join();
     *      ```
     *
     *      @param command specifies the command to run
     *      @param callback callback receiving error, stdout and stderr
     *      @return the child process object
     *
     */
    function execFile(command: string, callback: (error: Error | null, stdout: Class_Buffer | string | null, stderr: Class_Buffer | string | null)=>void): Class_ChildProcess;

    function execFile(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcessPromise;

    /**
     * @description Directly executes a file with no arguments, options and an optional callback
     *
     *      The file is started with an empty argument list and the given options. The returned
     *      ChildProcess is available immediately; the callback receives decoded stdout and stderr when
     *      it is supplied, and a non-zero exit or start failure is reported through the callback error
     *      or the ChildProcess `error` event.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const child = child_process.execFile(process.execPath, { encoding: 'utf8' }, (err, stdout) => {
     *          console.log(err, stdout.length);
     *      });
     *      child.join();
     *      ```
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @param callback callback receiving error, stdout and stderr
     *      @return the child process object
     *
     */
    function execFile(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }, callback?: (error: Error | null, stdout: Class_Buffer | string | null, stderr: Class_Buffer | string | null)=>void): Class_ChildProcess;

    /**
     *  captured stdout/stderr are Buffers by default or with encoding 'buffer'
     */
    function spawnSync(command: string, args: any[], options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: Class_Buffer | null;
        stderr: Class_Buffer | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     *  any other encoding decodes stdout/stderr to strings
     */
    function spawnSync(command: string, args: any[], options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: string | null;
        stderr: string | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     *  captured stdout/stderr are Buffers by default or with encoding 'buffer'
     */
    function spawnSync(command: string, args: any[]): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: Class_Buffer | null;
        stderr: Class_Buffer | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     * @description Synchronously spawns a child process and returns its complete result
     *
     *      Blocks the current fiber until the child exits while buffering stdout and stderr in memory.
     *      It never throws for a non-zero exit or a failed spawn: the returned object contains pid,
     *      output (one entry per configured stdio descriptor, with at least three entries:
     *      `[null, stdout, stderr, ...]`; piped descriptors are captured as a Buffer or a decoded string
     *      like the stdout/stderr field they mirror, and non-piped descriptors are null), stdout, stderr,
     *      status, signal and error. Extra piped descriptors are drained together with stdout/stderr and
     *      count against options.maxBuffer; stdout/stderr are Buffers unless options.encoding decodes
     *      them and are null for descriptors that are not piped; status is null and signal carries the
     *      signal name when the child was killed by a signal, and both are null on a normal exit. A
     *      timeout sets error to an Error with `code: 'ETIMEDOUT'`, `errno`, `syscall` and `path`
     *      covering the spawned file. When the process cannot be started, pid is 0, status and signal
     *      are null, the streams are null and error holds an error object with code/errno/syscall/path.
     *      An `'ipc'` descriptor is rejected synchronously with `ERR_IPC_SYNC_FORK`, and options.signal is
     *      ignored by synchronous helpers. Starting with `options.shell` runs the command through the
     *      chosen shell and `options.maxBuffer` sets the per-stream capture limit (1 MiB by default).
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "cwd": "", // working directory of the child process
     *          "stdio": "pipe", // pipe/ignore/inherit/pty or an array with one entry per descriptor
     *          "input": null, // string or Buffer written to the child's stdin
     *          "env": {}, // environment variables added to the child's environment
     *          "encoding": "buffer", // decode stdout/stderr with this encoding; 'buffer' keeps Buffers
     *          "detached": false, // child process will be a leader of a new process group
     *          "uid": 0, // POSIX user identity of the child
     *          "gid": 0, // POSIX group identity of the child
     *          "windowsVerbatimArguments": false, // Windows: pass the command line without quoting
     *          "windowsHide": false, // Windows: hide the console window
     *          "timeout": 0, // kill the child with killSignal after this many milliseconds
     *          "killSignal": "SIGTERM", // signal used by timeout and signal abort
     *          "signal": null, // AbortSignal that kills the child when aborted
     *          "cols": 80, // pty only: initial number of terminal columns
     *          "rows": 24 // pty only: initial number of terminal rows
     *      })
     *      ```
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the child process result
     *
     */
    function spawnSync(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: Class_Buffer | string | null;
        stderr: Class_Buffer | string | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     *  captured stdout/stderr are Buffers by default or with encoding 'buffer'
     */
    function spawnSync(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: Class_Buffer | null;
        stderr: Class_Buffer | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     *  any other encoding decodes stdout/stderr to strings
     */
    function spawnSync(command: string, options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: string | null;
        stderr: string | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     *  captured stdout/stderr are Buffers by default or with encoding 'buffer'
     */
    function spawnSync(command: string): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: Class_Buffer | null;
        stderr: Class_Buffer | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     * @description Synchronously spawns a child process with the given command and no arguments
     *
     *      Equivalent to spawnSync(command, [], options); see the argv overload for the returned
     *      result object, the buffered streams and the error field. All creation options apply, in
     *      particular stdio, input and encoding.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the child process result
     *
     */
    function spawnSync(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): {
        pid: number;
        output: (Class_Buffer | string | null)[];
        stdout: Class_Buffer | string | null;
        stderr: Class_Buffer | string | null;
        status: number | null;
        signal: string | null;
        error: any;
    };

    /**
     *  an inherited or ignored stdout is not captured: null
     */
    function execSync(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { stdio: "ignore" | "inherit" }): null;

    /**
     *  no encoding or 'buffer' keeps the raw bytes
     */
    function execSync(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }): Class_Buffer;

    /**
     *  any other encoding decodes the output
     */
    function execSync(command: string, options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): string;

    /**
     *  no encoding or 'buffer' keeps the raw bytes
     */
    function execSync(command: string): Class_Buffer;

    /**
     * @description Synchronously executes a command in a shell and returns its stdout
     *
     *      The command string is interpreted by the platform shell like exec. stdout is returned as a
     *      Buffer by default, or as a string when options.encoding is given, and is null when the
     *      child stdout is not captured (stdio set to inherit or ignore).
     *      When the exit code is not 0 the function throws an Error with `status`,
     *      stdout, stderr and output fields instead of returning. The output array contains one entry
     *      per configured stdio descriptor (at least three), including any extra piped descriptors. A
     *      timeout throws an Error with
     *      `code: 'ETIMEDOUT'`, `status: null`, `signal` and the captured output fields. The options
     *      are those of exec, including input and encoding; an `'ipc'` descriptor is rejected with
     *      `ERR_IPC_SYNC_FORK` and options.signal is ignored.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the stdout output of the child process, a Buffer by default, a string when options.encoding specifies an encoding, or null when stdout is not captured
     *
     */
    function execSync(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): null | Class_Buffer | string;

    /**
     *  an inherited or ignored stdout is not captured: null
     */
    function execFileSync(command: string, args: any[], options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { stdio: "ignore" | "inherit" }): null;

    /**
     *  no encoding or 'buffer' keeps the raw bytes
     */
    function execFileSync(command: string, args: any[], options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }): Class_Buffer;

    /**
     *  any other encoding decodes the output
     */
    function execFileSync(command: string, args: any[], options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): string;

    /**
     *  no encoding or 'buffer' keeps the raw bytes
     */
    function execFileSync(command: string, args: any[]): Class_Buffer;

    /**
     * @description Directly synchronously executes a file and returns its stdout
     *
     *      The program is started without a shell and args is passed verbatim, like execFile. The
     *      return value and the thrown error match execSync: stdout as a Buffer by default or a string
     *      with options.encoding, and null when stdout is not captured. An Error with
     *      status/stdout/stderr/output fields (including any extra piped descriptors) is thrown on a
     *      non-zero exit, and a timeout error carries
     *      `code: 'ETIMEDOUT'`, `status: null` and `signal`. The options are those of execFile,
     *      including input and encoding; an `'ipc'` descriptor is rejected with `ERR_IPC_SYNC_FORK`
     *      and options.signal is ignored.
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the stdout output of the child process, a Buffer by default, a string when options.encoding specifies an encoding, or null when stdout is not captured
     *
     */
    function execFileSync(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): null | Class_Buffer | string;

    /**
     *  an inherited or ignored stdout is not captured: null
     */
    function execFileSync(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { stdio: "ignore" | "inherit" }): null;

    /**
     *  no encoding or 'buffer' keeps the raw bytes
     */
    function execFileSync(command: string, options: ({ cwd?: string; argv0?: string; execPath?: string; execArgv?: string[]; serialization?: string; stdio?: string | any[]; env?: any; encoding?: string; input?: (Class_Buffer | ArrayBufferView | ArrayBufferLike) | string; maxBuffer?: number; shell?: string | boolean; silent?: boolean | number | string; detached?: boolean; uid?: number; gid?: number; windowsVerbatimArguments?: boolean; windowsHide?: boolean; timeout?: number; killSignal?: string; signal?: Class_AbortSignal; cols?: number; rows?: number; }) & { encoding?: "" | "buffer" }): Class_Buffer;

    /**
     *  any other encoding decodes the output
     */
    function execFileSync(command: string, options: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): string;

    /**
     *  no encoding or 'buffer' keeps the raw bytes
     */
    function execFileSync(command: string): Class_Buffer;

    /**
     * @description Directly synchronously executes a file with no arguments and returns its stdout
     *
     *      Equivalent to execFileSync(command, [], options); see the argv overload for the return
     *      value and the error behavior on a non-zero exit. The options are those of execFile,
     *      including input and encoding.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the stdout output of the child process, a Buffer by default, a string when options.encoding specifies an encoding, or null when stdout is not captured
     *
     */
    function execFileSync(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): null | Class_Buffer | string;

    /**
     * @description Executes a module in a child process
     *
     *      The child is started with process.execPath (or options.execPath), the runtime arguments
     *      from process.execArgv (or options.execArgv), the module path and the elements of args, so
     *      the module is resolved by the child against options.cwd (pass an absolute path unless cwd
     *      is set). fork always creates an IPC message channel; by default the child inherits the
     *      parent's stdio, while `silent: true` pipes stdin, stdout and stderr so they can be read
     *      through the ChildProcess streams. An explicit stdio array must include an `'ipc'` entry
     *      (otherwise ERR_CHILD_PROCESS_IPC_REQUIRED is thrown). A spawn start failure is delivered
     *      asynchronously as an `error` event followed by `close`; option validation errors throw
     *      synchronously. `options.serialization: 'advanced'` enables V8 structured-clone IPC
     *      messages. The options are those of spawn plus silent; ChildProcess send, message,
     *      connected and disconnect operate the channel.
     *
     *      options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "cwd": "", // working directory of the child process
     *          "argv0": "", // argv[0] passed to the child process
     *          "execPath": "", // executable used to start the child, default: process.execPath
     *          "execArgv": [], // runtime arguments before the module, default: process.execArgv
     *          "stdio": "inherit", // must include 'ipc' when an array is provided
     *          "silent": false, // true pipes stdin/stdout/stderr instead of inheriting them
     *          "serialization": "json", // IPC serialization: 'json' or 'advanced'
     *          "env": {}, // environment variables of the child process
     *          "detached": false, // child process will be a leader of a new process group
     *          "uid": 0, // POSIX user identity of the child
     *          "gid": 0, // POSIX group identity of the child
     *          "windowsVerbatimArguments": false, // Windows: pass the command line without quoting
     *          "windowsHide": false, // Windows: hide the console window
     *          "cols": 80, // pty only: initial number of terminal columns
     *          "rows": 24 // pty only: initial number of terminal rows
     *      })
     *      ```
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-fork-'));
     *      fs.writeFile(path.join(dir, 'child.js'), 'console.log("child", process.argv[2]);');
     *
     *      const child = child_process.fork(path.join(dir, 'child.js'), ['arg1'], { silent: true });
     *      console.log(child.stdout.readAll().toString().trim()); // child arg1
     *      console.log(child.join()); // 0
     *
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param module specifies the module to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the child process object
     *
     */
    function fork(module: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcess;

    /**
     * @description Executes a module in a child process with no arguments
     *
     *      Equivalent to fork(module, [], options); see the argv overload for the module resolution,
     *      the IPC channel and the silent/stdio behavior. The module path is resolved by the child
     *      against options.cwd, so pass an absolute path unless cwd points at the module directory.
     *
     *      @param module specifies the module to run
     *      @param options specifies the creation options
     *      @return the child process object
     *
     */
    function fork(module: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Class_ChildProcess;

    /**
     * @description Directly executes a file and returns its exit code
     *
     *      fibjs extension. The child inherits the parent's stdio (the stdio option is forced to
     *      'inherit'), so its output is written to the current terminal instead of being returned; use
     *      exec or execFile to capture output. Without a callback the function blocks the current fiber
     *      and returns the exit code (0-255, or the negative signal number for a signal death); with a
     *      callback it returns a ChildProcess and the callback receives (err, exitCode). The options
     *      are those of execFile.
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the exitCode of the child process
     *
     */
    function run(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Promise<number>;

    /**
     * @description Directly executes a file and returns its exit code
     *
     *      fibjs extension. The child inherits the parent's stdio (the stdio option is forced to
     *      'inherit'), so its output is written to the current terminal instead of being returned; use
     *      exec or execFile to capture output. Without a callback the function blocks the current fiber
     *      and returns the exit code (0-255, or the negative signal number for a signal death); with a
     *      callback it returns a ChildProcess and the callback receives (err, exitCode). The options
     *      are those of execFile.
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the exitCode of the child process
     *
     */
    function runSync(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): number;

    /**
     * @description Directly executes a file and returns its exit code
     *
     *      fibjs extension. The child inherits the parent's stdio (the stdio option is forced to
     *      'inherit'), so its output is written to the current terminal instead of being returned; use
     *      exec or execFile to capture output. Without a callback the function blocks the current fiber
     *      and returns the exit code (0-255, or the negative signal number for a signal death); with a
     *      callback it returns a ChildProcess and the callback receives (err, exitCode). The options
     *      are those of execFile.
     *
     *      @param command specifies the command to run
     *      @param args specifies the list of string arguments
     *      @param options specifies the creation options
     *      @return the exitCode of the child process
     *
     */
    function runAsync(command: string, args: any[], options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Promise<number>;

    /**
     * @description Directly executes a file with no arguments and returns its exit code
     *
     *      Equivalent to run(command, [], options); see the argv overload for the callback form, the
     *      forced inherit stdio and the return value. Use it when only the exit status matters and the
     *      output should go to the terminal.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the exitCode of the child process
     *
     */
    function run(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Promise<number>;

    /**
     * @description Directly executes a file with no arguments and returns its exit code
     *
     *      Equivalent to run(command, [], options); see the argv overload for the callback form, the
     *      forced inherit stdio and the return value. Use it when only the exit status matters and the
     *      output should go to the terminal.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the exitCode of the child process
     *
     */
    function runSync(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): number;

    /**
     * @description Directly executes a file with no arguments and returns its exit code
     *
     *      Equivalent to run(command, [], options); see the argv overload for the callback form, the
     *      forced inherit stdio and the return value. Use it when only the exit status matters and the
     *      output should go to the terminal.
     *
     *      @param command specifies the command to run
     *      @param options specifies the creation options
     *      @return the exitCode of the child process
     *
     */
    function runAsync(command: string, options?: {
        cwd?: string;
        argv0?: string;
        execPath?: string;
        execArgv?: string[];
        serialization?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        maxBuffer?: number;
        shell?: string | boolean;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    }): Promise<number>;

    /**
     * @description Executes a shell command as a template tag and returns its stdout
     *
     *      `sh` is a template tag: the interpolated values are inserted into the command string (arrays
     *      are joined with spaces, other values use their string form) and the command is executed
     *      through the shell like exec. The returned stdout is decoded as utf8 and the trailing newline
     *      is removed, so the result can be embedded in the next command. A failing command throws an
     *      Error whose message is the shell error. With a trailing callback, `sh` starts the command
     *      asynchronously, returns the ChildProcess immediately and reports (err, stdout) to the
     *      callback. fibjs extension for short commands.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *      const $ = child_process.sh;
     *
     *      const word = 'world';
     *      console.log($`echo hello ${word}`); // hello world
     *      ```
     *
     *       @param strings specifies the command to run
     *       @param args specifies the list of string arguments
     *       @return the stdio output of the child process
     *
     */
    function sh(strings: any[], ...args: any[]): Promise<string>;

    /**
     * @description Executes a shell command as a template tag and returns its stdout
     *
     *      `sh` is a template tag: the interpolated values are inserted into the command string (arrays
     *      are joined with spaces, other values use their string form) and the command is executed
     *      through the shell like exec. The returned stdout is decoded as utf8 and the trailing newline
     *      is removed, so the result can be embedded in the next command. A failing command throws an
     *      Error whose message is the shell error. With a trailing callback, `sh` starts the command
     *      asynchronously, returns the ChildProcess immediately and reports (err, stdout) to the
     *      callback. fibjs extension for short commands.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *      const $ = child_process.sh;
     *
     *      const word = 'world';
     *      console.log($`echo hello ${word}`); // hello world
     *      ```
     *
     *       @param strings specifies the command to run
     *       @param args specifies the list of string arguments
     *       @return the stdio output of the child process
     *
     */
    function shSync(strings: any[], ...args: any[]): string;

    /**
     * @description Executes a shell command as a template tag and returns its stdout
     *
     *      `sh` is a template tag: the interpolated values are inserted into the command string (arrays
     *      are joined with spaces, other values use their string form) and the command is executed
     *      through the shell like exec. The returned stdout is decoded as utf8 and the trailing newline
     *      is removed, so the result can be embedded in the next command. A failing command throws an
     *      Error whose message is the shell error. With a trailing callback, `sh` starts the command
     *      asynchronously, returns the ChildProcess immediately and reports (err, stdout) to the
     *      callback. fibjs extension for short commands.
     *
     *      Example:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *      const $ = child_process.sh;
     *
     *      const word = 'world';
     *      console.log($`echo hello ${word}`); // hello world
     *      ```
     *
     *       @param strings specifies the command to run
     *       @param args specifies the list of string arguments
     *       @return the stdio output of the child process
     *
     */
    function shAsync(strings: any[], ...args: any[]): Promise<string>;

    /**
     * @description Creates an ssh execution function
     *
     *      Returns a template function that runs a command on a remote host through the ssh executable
     *      using execFile, with the same template syntax as sh, for example `ssh('user@host')` followed
     *      by a tagged template with `ls -l`. Arrays are joined with spaces and the trailing newline is
     *      removed, like sh. An ssh binary and a reachable host are required; fibjs extension.
     *
     *      options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "user": "", // ssh user
     *          "port": 22 // ssh port
     *      })
     *      ```
     *
     *      Example:
     *      ```JavaScript
     *      // fragment: requires a reachable ssh host
     *      const child_process = require('child_process');
     *      const $ = child_process.ssh('user@host');
     *
     *      console.log($`uname -a`);
     *      ```
     *
     *     @param host specifies the remote host address
     *     @param options specifies the ssh connection parameters
     *     @return a template function that executes the command and returns its stdout
     *
     */
    function ssh(host: string, options?: {
        user?: string;
        port?: number;
    }): (...args: any[])=>string;

}


declare module "child_process" {
    const promises: typeof import("child_process/promises");
}
