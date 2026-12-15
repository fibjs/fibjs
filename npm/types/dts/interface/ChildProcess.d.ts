/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/**
 * @description A handle to a child process created by spawn, fork, exec or execFile
 *
 *  The object is an EventEmitter that exposes the process id, its stdio streams and its exit
 *  state. It is created by the child_process module; exec and execFile always return a
 *  ChildProcess, while their synchronous forms return buffered output or a result object.
 *
 *  Concepts:
 *
 *  - **Lifecycle**: `pid` is available immediately; `exitCode` is null while the process runs or
 *    when it dies from a signal, and `signalCode` carries the signal name in that case. After a
 *    normal exit `exitCode` holds 0-255. `killed` records whether kill was called (or a timeout
 *    or abort signal fired). The fibjs `join()` extension still returns the raw code, using the
 *    negative signal number (-15 for SIGTERM, -9 for SIGKILL) for a signal death.
 *  - **Waiting**: `join()` blocks the current fiber until the process exits; wait before reading
 *    state or letting the parent finish. `ref` and `unref` control whether a running child keeps
 *    the fibjs process alive.
 *  - **stdio**: descriptors configured as 'pipe' are exposed as Stream objects through `stdin`,
 *    `stdout`, `stderr` and the `stdio` array; 'ignore', 'inherit' and 'ipc' descriptors are null.
 *    The array has one entry per configured descriptor and supports extra pipe descriptors beyond
 *    stdin/stdout/stderr. Stream entries can be passed to spawn when they expose a numeric `fd`.
 *    Read the output streams to drain them, otherwise the child can block on a full pipe buffer.
 *  - **Terminal (pty)**: with `stdio: 'pty'` stdin and stdout are a pseudo terminal; `cols`, `rows`
 *    and `resize` are available in this mode and throw ERR_INVALID_STATE for other children.
 *  - **IPC**: a fork child, or a spawn with an 'ipc' stdio entry, gets a message channel;
 *    `connected`, `send` and `disconnect` operate on it and incoming messages are delivered to the
 *    'message' event. Only one 'ipc' entry is allowed per child (ERR_IPC_ONE_PIPE).
 *  - **Events**: the implementation emits `exit` and `close` with `(code, signal)`; code is null on
 *    a signal death and signal is null on a normal exit. `error` carries spawn failures,
 *    AbortError when an AbortSignal aborts the child, and asynchronous IPC send failures; `spawn`
 *    fires after a successful spawn, `message` receives decoded IPC messages and `disconnect`
 *    fires when the IPC channel closes.
 *  - **Extensions**: `join()`, `usage()`, `resize` and the pty geometry are additions.
 *
 *  Obtained from:
 *  - `child_process.spawn(...)`, `fork(...)`, `exec(...)` and `execFile(...)` — always return a
 *    ChildProcess;
 *  - `child_process.run(...)` — returns a ChildProcess only in the callback form; the blocking
 *    form returns the exit code.
 *
 *  Example 1 — read the stdout and stderr pipes of a spawned child:
 *  ```JavaScript
 *  const child_process = require('child_process');
 *
 *  const script = 'console.log("out"); console.error("err");';
 *  const child = child_process.spawn(process.execPath, ['-e', script]);
 *  console.log(child.stdout.readAll().toString().trim()); // out
 *  console.log(child.stderr.readAll().toString().trim()); // err
 *  console.log(child.join()); // 0
 *  ```
 *
 *  Example 2 — kill a child and observe the exit event:
 *  ```JavaScript
 *  const child_process = require('child_process');
 *  const coroutine = require('coroutine');
 *
 *  const child = child_process.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)']);
 *  child.on('exit', (code, signal) => {
 *      console.log('exit', code, signal); // exit null SIGTERM
 *  });
 *  child.kill(); // SIGTERM by default
 *  console.log('join', child.join()); // join -15
 *  coroutine.sleep(1);
 *  ```
 *
 *  Example 3 — fork a module and exchange IPC messages:
 *  ```JavaScript
 *  const child_process = require('child_process');
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-ipc-'));
 *  const childCode = 'process.on("message", (m) => { process.send(m * 2);' +
 *      ' setTimeout(() => process.exit(0), 50); });';
 *  fs.writeFile(path.join(dir, 'echo.js'), childCode);
 *
 *  const child = child_process.fork(path.join(dir, 'echo.js'), { silent: true });
 *  child.on('message', (m) => console.log('message', m)); // message 42
 *  child.send(21);
 *  console.log('join', child.join()); // join 0
 *  console.log('connected', child.connected); // connected false
 *
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 */
declare class Class_ChildProcess extends Class_EventEmitter {
    /**
     * @description Sends a signal to the process this object refers to
     *
     *       signal may be a number, or a name such as "SIGTERM"; the default is SIGTERM. The call
     *       only delivers the signal and returns true when it was sent; it returns false when the
     *       process has already exited or the signal could not be delivered. An unknown signal name
     *       throws TypeError with code `ERR_UNKNOWN_SIGNAL`. After a successful call `killed` is true;
     *       when the process dies from the signal `exitCode` is null, `signalCode` carries the name
     *       and the exit event reports (null, signal name). Numeric signals are POSIX only; on Windows
     *       use the signal names supported by the platform.
     *
     *      @param signal the signal to deliver
     *      @return true if the signal was sent
     *
     */
    kill(signal?: string | number): boolean;

    /**
     * @description Waits for the process this object refers to to exit and returns the exit code
     *
     *       Blocks the current fiber until the process exits; the return value is 0-255 for a normal
     *       exit or the negative signal number (-15 for SIGTERM) for a signal death. Calling join after
     *       the exit returns the stored code. This is an extension: `exitCode` is null on a signal
     *       death, but join keeps the raw negative code.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'process.exit(7)']);
     *       console.log(child.join()); // 7
     *       console.log(child.exitCode); // 7
     *       ```
     *
     *       @return the exit code of the process
     *
     */
    join(): number;

    join(callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Waits for the process this object refers to to exit and returns the exit code
     *
     *       Blocks the current fiber until the process exits; the return value is 0-255 for a normal
     *       exit or the negative signal number (-15 for SIGTERM) for a signal death. Calling join after
     *       the exit returns the stored code. This is an extension: `exitCode` is null on a signal
     *       death, but join keeps the raw negative code.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'process.exit(7)']);
     *       console.log(child.join()); // 7
     *       console.log(child.exitCode); // 7
     *       ```
     *
     *       @return the exit code of the process
     *
     */
    joinSync(): number;

    /**
     * @description Waits for the process this object refers to to exit and returns the exit code
     *
     *       Blocks the current fiber until the process exits; the return value is 0-255 for a normal
     *       exit or the negative signal number (-15 for SIGTERM) for a signal death. Calling join after
     *       the exit returns the stored code. This is an extension: `exitCode` is null on a signal
     *       death, but join keeps the raw negative code.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'process.exit(7)']);
     *       console.log(child.join()); // 7
     *       console.log(child.exitCode); // 7
     *       ```
     *
     *       @return the exit code of the process
     *
     */
    joinAsync(): Promise<number>;

    /**
     * @description Queries whether the pipe to the child process is properly connected
     *
     *       True while the message channel is usable: for a fork child, or a spawn with an 'ipc' stdio
     *       entry, until the channel closes or the process exits. It is false for processes without an
     *       IPC channel. See send, disconnect and the message event.
     *
     */
    readonly connected: boolean;

    /**
     * @description Closes the ipc pipe to the child process
     *
     *       After the call `connected` is false and send fails; the disconnect event is emitted when
     *       the channel closes. Calling it when no channel is connected throws ERR_INVALID_STATE ("IPC
     *       channel is already disconnected").
     *
     */
    disconnect(): void;

    /**
     * @description Sends a message to the child process
     *
     *       Returns true when the message was queued for delivery and false when the channel is
     *       closed or serialization failed. Serialization and channel failures are reported
     *       asynchronously through the optional callback and the ChildProcess `error` event. The
     *       default serialization is JSON-compatible; fork/spawn option `serialization: 'advanced'`
     *       uses the V8 structured-clone format (handle passing is not supported).
     *
     *      @param msg the message to send
     *      @return true when the message was queued
     *
     */
    send(msg: any): boolean;

    /**
     * @description Sends a message to the child process and reports the result asynchronously
     *
     *       Calls back with null once the message has been sent, or with the Error when the channel
     *       is closed or serialization fails. The return value is true when the message was accepted
     *       for sending. sendHandle and per-call options arguments are not supported.
     *
     *      @param msg the message to send
     *      @param callback callback receiving the error or null
     *      @return true when the message was queued
     *
     */
    send(msg: any, callback: (error: Error | null)=>void): boolean;

    /**
     * @description Resizes the terminal of the current child process
     *
     *       Only available when the child runs in 'pty' mode; otherwise it throws ERR_INVALID_STATE
     *       ("resize() only available in PTY mode"). Both dimensions must be positive, otherwise
     *       Error 20004; the default size is 80 columns by 24 rows.
     *
     *      @param cols the number of terminal columns
     *      @param rows the number of terminal rows
     *
     */
    resize(cols: number, rows: number): void;

    /**
     * @description Number of terminal columns of the child process
     *
     *       Only available in 'pty' mode; reading it for a non-pty child throws ERR_INVALID_STATE ("cols
     *       property only available in PTY mode"). The default is 80 and resize updates it.
     *
     */
    readonly cols: number;

    /**
     * @description Number of terminal rows of the child process
     *
     *       Only available in 'pty' mode; reading it for a non-pty child throws ERR_INVALID_STATE ("rows
     *       property only available in PTY mode"). The default is 24 and resize updates it.
     *
     */
    readonly rows: number;

    /**
     * @description Queries the memory used and the time spent by the current process
     *
     *      The report is taken from the child process, not from the fibjs process, and can be called
     *      while the child runs. The fields are `user` and `system` in microseconds (millionths of a
     *      second) and `rss` in bytes of physical memory. This is a fibjs extension.
     *
     *      The report looks similar to:
     *      ```JavaScript
     *      // fragment: report shape
     *      ({
     *        "user": 132379,
     *        "system": 50507,
     *        "rss": 8622080
     *      })
     *      ```
     *      @return the report containing the time information
     *
     */
    usage(): {
        user: number;
        system: number;
        rss: number;
    };

    /**
     * @description Reads the id of the process this object refers to
     *
     *       The operating system process id, available immediately after a successful spawn. A
     *       spawnSync result reports pid 0 when the process could not be spawned. A ChildProcess
     *       returned for a failed spawn reports pid 0 as well; option validation errors still throw.
     *
     */
    readonly pid: number;

    /**
     * @description Queries the exit code of the process
     *
     *       null while the process runs, null when it was killed by a signal (see signalCode), and
     *       0-255 after a normal exit. A failed spawn reports the negative libuv error code.
     *
     */
    readonly exitCode: number | null;

    /**
     * @description Queries the signal name that terminated the process
     *
     *       null while the process runs or after a normal exit; the signal name (for example
     *       `SIGTERM`) when the process was killed by a signal.
     *
     */
    readonly signalCode: string | null;

    /**
     * @description Queries the executable file used to start the process
     *
     *       The actual file passed to the operating system (the shell executable when a shell option
     *       was used).
     *
     */
    readonly spawnfile: string;

    /**
     * @description Queries the argv array used to launch the process
     *
     *       The first entry is argv0 (the executable path unless `options.argv0` was set), followed
     *       by the arguments passed to spawn/fork, including a shell's arguments or execArgv.
     *
     */
    readonly spawnargs: string[];

    /**
     * @description Reads the IPC channel of the process
     *
     *       The Stream connected to the child's IPC channel, or null when no IPC channel is
     *       configured or after disconnect. The stream exposes fd, ref and unref.
     *
     */
    readonly channel: Class_Stream | null;

    /**
     * @description Queries whether the process this object refers to has already been killed
     *
     *       True once kill has been called, or a timeout or AbortSignal has terminated the process;
     *       false for a process that ended on its own.
     *
     */
    readonly killed: boolean;

    /**
     * @description Reads the standard input object of the process this object refers to
     *
     *       A writable Stream when the descriptor is configured as 'pipe'; null for 'ignore' and
     *       'inherit'. Write input and call close() to signal EOF; remember to close a piped stdin when
     *       the child waits for input. In 'pty' mode stdin is the terminal.
     *
     */
    readonly stdin: Class_Stream | null;

    /**
     * @description Reads the standard output object of the process this object refers to
     *
     *       A readable Stream when the descriptor is configured as 'pipe'; null for 'ignore' and
     *       'inherit'. Read it (for example with readAll) to drain the pipe; in 'pty' mode stdout is
     *       the terminal.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'console.log("data")']);
     *       console.log(child.stdout.readAll().toString().trim()); // data
     *       console.log(child.join()); // 0
     *       ```
     *
     */
    readonly stdout: Class_Stream | null;

    /**
     * @description Reads the standard error object of the process this object refers to
     *
     *       A readable Stream when the descriptor is configured as 'pipe'; null for 'ignore' and
     *       'inherit'. Read it to collect error output; a child can block when an undrained pipe
     *       buffer fills up.
     *
     */
    readonly stderr: Class_Stream | null;

    /**
     * @description Reads the list of standard IO objects of the process this object refers to
     *
     *       The array is indexed by file descriptor and corresponds to the stdio option passed to
     *       spawn: pipe entries are Stream objects, all other entries (ignore, inherit, ipc) are null.
     *       Extra pipe descriptors (3 and above) are reached through this array; indexes 0, 1 and 2
     *       mirror stdin, stdout and stderr.
     *
     */
    readonly stdio: (Class_Stream | null)[];

    /**
     * @description Queries and binds the process exit event, equivalent to on("exit", func)
     *
     *      The handler receives (code, signal): code is the exit status 0-255 for a normal exit and
     *      null when the process was killed by a signal; signal is the signal name for a signal death
     *      and null on a normal exit. The implementation also emits the 'close' event with
     *      the same arguments after the stdio streams have closed.
     *
     *      @param code the exit code, null when the process was killed by a signal
     *      @param signal the signal name, null when the process exited normally
     *
     */
    on(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    once(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    off(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    addListener(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    removeListener(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    addEventListener(event: "exit", listener: (code: number | null, signal: string | null)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "exit", listener: (code: number | null, signal: string | null)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    prependOnceListener(event: "exit", listener: (code: number | null, signal: string | null)=>void): this;

    /**
     * @description Queries and binds the process exit event, equivalent to on("exit", func)
     *
     *      The handler receives (code, signal): code is the exit status 0-255 for a normal exit and
     *      null when the process was killed by a signal; signal is the signal name for a signal death
     *      and null on a normal exit. The implementation also emits the 'close' event with
     *      the same arguments after the stdio streams have closed.
     *
     *      @param code the exit code, null when the process was killed by a signal
     *      @param signal the signal name, null when the process exited normally
     *
     */
    onexit: ((code: number | null, signal: string | null)=>void) | null;

    /**
     * @description Queries and binds the child process message event, equivalent to on("message", func)
     *
     *      Emitted when a message sent from the child (process.send) is received; the value is the
     *      decoded message. Only meaningful for children that have an IPC channel, which fork creates
     *      by default.
     *
     *      @param msg the decoded message sent by the child process
     *
     */
    on(event: "message", listener: (msg: any)=>void): this;

    once(event: "message", listener: (msg: any)=>void): this;

    off(event: "message", listener: (msg: any)=>void): this;

    addListener(event: "message", listener: (msg: any)=>void): this;

    removeListener(event: "message", listener: (msg: any)=>void): this;

    addEventListener(event: "message", listener: (msg: any)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "message", listener: (msg: any)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "message", listener: (msg: any)=>void): this;

    prependOnceListener(event: "message", listener: (msg: any)=>void): this;

    /**
     * @description Queries and binds the child process message event, equivalent to on("message", func)
     *
     *      Emitted when a message sent from the child (process.send) is received; the value is the
     *      decoded message. Only meaningful for children that have an IPC channel, which fork creates
     *      by default.
     *
     *      @param msg the decoded message sent by the child process
     *
     */
    onmessage: ((msg: any)=>void) | null;

    /**
     * @description Queries and binds the child process spawn event, equivalent to on("spawn", func)
     *
     *      Emitted after the process has been spawned successfully. A failed exec reports an
     *      asynchronous `error` event on the returned ChildProcess (followed by `close` with the
     *      negative errno code), while option/dictionary validation errors throw synchronously.
     *      spawnSync reports a failed spawn in its error field instead.
     *
     */
    on(event: "spawn", listener: ()=>void): this;

    once(event: "spawn", listener: ()=>void): this;

    off(event: "spawn", listener: ()=>void): this;

    addListener(event: "spawn", listener: ()=>void): this;

    removeListener(event: "spawn", listener: ()=>void): this;

    addEventListener(event: "spawn", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "spawn", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "spawn", listener: ()=>void): this;

    prependOnceListener(event: "spawn", listener: ()=>void): this;

    /**
     * @description Queries and binds the child process spawn event, equivalent to on("spawn", func)
     *
     *      Emitted after the process has been spawned successfully. A failed exec reports an
     *      asynchronous `error` event on the returned ChildProcess (followed by `close` with the
     *      negative errno code), while option/dictionary validation errors throw synchronously.
     *      spawnSync reports a failed spawn in its error field instead.
     *
     */
    onspawn: (()=>void) | null;

    /**
     * @description Queries and binds the child process disconnect event, equivalent to on("disconnect", func)
     *
     *      Emitted when the IPC channel closes, either after disconnect is called or when the channel
     *      is torn down (for example because the child exited). Only meaningful for children with an
     *      IPC channel.
     *
     */
    on(event: "disconnect", listener: ()=>void): this;

    once(event: "disconnect", listener: ()=>void): this;

    off(event: "disconnect", listener: ()=>void): this;

    addListener(event: "disconnect", listener: ()=>void): this;

    removeListener(event: "disconnect", listener: ()=>void): this;

    addEventListener(event: "disconnect", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "disconnect", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "disconnect", listener: ()=>void): this;

    prependOnceListener(event: "disconnect", listener: ()=>void): this;

    /**
     * @description Queries and binds the child process disconnect event, equivalent to on("disconnect", func)
     *
     *      Emitted when the IPC channel closes, either after disconnect is called or when the channel
     *      is torn down (for example because the child exited). Only meaningful for children with an
     *      IPC channel.
     *
     */
    ondisconnect: (()=>void) | null;

    /**
     * @description Keeps the fibjs process alive while this child is running
     *
     *       A referenced child prevents the fibjs process from exiting while its event loop is
     *       otherwise empty; children are referenced by default. Returns the object so calls can be
     *       chained. See unref for the opposite behavior.
     *
     *      @return the current object
     *
     */
    ref(): Class_ChildProcess;

    /**
     * @description Allows the fibjs process to exit while this child is still running
     *
     *       After unref the child no longer holds the fibjs process open, so the parent can exit (and
     *       the child keeps running). Returns the object so calls can be chained. The parent should
     *       still observe or kill the child when its result matters.
     *
     *      @return the current object
     *
     */
    unref(): Class_ChildProcess;

    on(ev: any, func: (...args: any[])=>void): this;

    on(map: FIBJS.EventMap): this;

    once(ev: any, func: (...args: any[])=>void): this;

    once(map: FIBJS.EventMap): this;

    off(ev: any, func: (...args: any[])=>void): this;

    off(ev: any): this;

    off(map: FIBJS.EventMap): this;

    addListener(ev: any, func: (...args: any[])=>void): this;

    addListener(map: FIBJS.EventMap): this;

    removeListener(ev: any, func: (...args: any[])=>void): this;

    removeListener(ev: any): this;

    removeListener(map: FIBJS.EventMap): this;

    addEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(ev: any, func: (...args: any[])=>void): this;

    prependListener(map: FIBJS.EventMap): this;

    prependOnceListener(ev: any, func: (...args: any[])=>void): this;

    prependOnceListener(map: FIBJS.EventMap): this;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/**
 * The promise variant of the ChildProcess class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_ChildProcessPromise extends Class_EventEmitter {
    /**
     * @description Sends a signal to the process this object refers to
     *
     *       signal may be a number, or a name such as "SIGTERM"; the default is SIGTERM. The call
     *       only delivers the signal and returns true when it was sent; it returns false when the
     *       process has already exited or the signal could not be delivered. An unknown signal name
     *       throws TypeError with code `ERR_UNKNOWN_SIGNAL`. After a successful call `killed` is true;
     *       when the process dies from the signal `exitCode` is null, `signalCode` carries the name
     *       and the exit event reports (null, signal name). Numeric signals are POSIX only; on Windows
     *       use the signal names supported by the platform.
     *
     *      @param signal the signal to deliver
     *      @return true if the signal was sent
     *
     */
    kill(signal?: string | number): boolean;

    /**
     * @description Waits for the process this object refers to to exit and returns the exit code
     *
     *       Blocks the current fiber until the process exits; the return value is 0-255 for a normal
     *       exit or the negative signal number (-15 for SIGTERM) for a signal death. Calling join after
     *       the exit returns the stored code. This is an extension: `exitCode` is null on a signal
     *       death, but join keeps the raw negative code.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'process.exit(7)']);
     *       console.log(child.join()); // 7
     *       console.log(child.exitCode); // 7
     *       ```
     *
     *       @return the exit code of the process
     *
     */
    join(): Promise<number>;

    /**
     * @description Waits for the process this object refers to to exit and returns the exit code
     *
     *       Blocks the current fiber until the process exits; the return value is 0-255 for a normal
     *       exit or the negative signal number (-15 for SIGTERM) for a signal death. Calling join after
     *       the exit returns the stored code. This is an extension: `exitCode` is null on a signal
     *       death, but join keeps the raw negative code.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'process.exit(7)']);
     *       console.log(child.join()); // 7
     *       console.log(child.exitCode); // 7
     *       ```
     *
     *       @return the exit code of the process
     *
     */
    joinSync(): number;

    /**
     * @description Waits for the process this object refers to to exit and returns the exit code
     *
     *       Blocks the current fiber until the process exits; the return value is 0-255 for a normal
     *       exit or the negative signal number (-15 for SIGTERM) for a signal death. Calling join after
     *       the exit returns the stored code. This is an extension: `exitCode` is null on a signal
     *       death, but join keeps the raw negative code.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'process.exit(7)']);
     *       console.log(child.join()); // 7
     *       console.log(child.exitCode); // 7
     *       ```
     *
     *       @return the exit code of the process
     *
     */
    joinAsync(): Promise<number>;

    /**
     * @description Queries whether the pipe to the child process is properly connected
     *
     *       True while the message channel is usable: for a fork child, or a spawn with an 'ipc' stdio
     *       entry, until the channel closes or the process exits. It is false for processes without an
     *       IPC channel. See send, disconnect and the message event.
     *
     */
    readonly connected: boolean;

    /**
     * @description Closes the ipc pipe to the child process
     *
     *       After the call `connected` is false and send fails; the disconnect event is emitted when
     *       the channel closes. Calling it when no channel is connected throws ERR_INVALID_STATE ("IPC
     *       channel is already disconnected").
     *
     */
    disconnect(): void;

    /**
     * @description Sends a message to the child process
     *
     *       Returns true when the message was queued for delivery and false when the channel is
     *       closed or serialization failed. Serialization and channel failures are reported
     *       asynchronously through the optional callback and the ChildProcess `error` event. The
     *       default serialization is JSON-compatible; fork/spawn option `serialization: 'advanced'`
     *       uses the V8 structured-clone format (handle passing is not supported).
     *
     *      @param msg the message to send
     *      @return true when the message was queued
     *
     */
    send(msg: any): boolean;

    /**
     * @description Sends a message to the child process and reports the result asynchronously
     *
     *       Calls back with null once the message has been sent, or with the Error when the channel
     *       is closed or serialization fails. The return value is true when the message was accepted
     *       for sending. sendHandle and per-call options arguments are not supported.
     *
     *      @param msg the message to send
     *      @param callback callback receiving the error or null
     *      @return true when the message was queued
     *
     */
    send(msg: any, callback: (error: Error | null)=>void): boolean;

    /**
     * @description Resizes the terminal of the current child process
     *
     *       Only available when the child runs in 'pty' mode; otherwise it throws ERR_INVALID_STATE
     *       ("resize() only available in PTY mode"). Both dimensions must be positive, otherwise
     *       Error 20004; the default size is 80 columns by 24 rows.
     *
     *      @param cols the number of terminal columns
     *      @param rows the number of terminal rows
     *
     */
    resize(cols: number, rows: number): void;

    /**
     * @description Number of terminal columns of the child process
     *
     *       Only available in 'pty' mode; reading it for a non-pty child throws ERR_INVALID_STATE ("cols
     *       property only available in PTY mode"). The default is 80 and resize updates it.
     *
     */
    readonly cols: number;

    /**
     * @description Number of terminal rows of the child process
     *
     *       Only available in 'pty' mode; reading it for a non-pty child throws ERR_INVALID_STATE ("rows
     *       property only available in PTY mode"). The default is 24 and resize updates it.
     *
     */
    readonly rows: number;

    /**
     * @description Queries the memory used and the time spent by the current process
     *
     *      The report is taken from the child process, not from the fibjs process, and can be called
     *      while the child runs. The fields are `user` and `system` in microseconds (millionths of a
     *      second) and `rss` in bytes of physical memory. This is a fibjs extension.
     *
     *      The report looks similar to:
     *      ```JavaScript
     *      // fragment: report shape
     *      ({
     *        "user": 132379,
     *        "system": 50507,
     *        "rss": 8622080
     *      })
     *      ```
     *      @return the report containing the time information
     *
     */
    usage(): {
        user: number;
        system: number;
        rss: number;
    };

    /**
     * @description Reads the id of the process this object refers to
     *
     *       The operating system process id, available immediately after a successful spawn. A
     *       spawnSync result reports pid 0 when the process could not be spawned. A ChildProcess
     *       returned for a failed spawn reports pid 0 as well; option validation errors still throw.
     *
     */
    readonly pid: number;

    /**
     * @description Queries the exit code of the process
     *
     *       null while the process runs, null when it was killed by a signal (see signalCode), and
     *       0-255 after a normal exit. A failed spawn reports the negative libuv error code.
     *
     */
    readonly exitCode: number | null;

    /**
     * @description Queries the signal name that terminated the process
     *
     *       null while the process runs or after a normal exit; the signal name (for example
     *       `SIGTERM`) when the process was killed by a signal.
     *
     */
    readonly signalCode: string | null;

    /**
     * @description Queries the executable file used to start the process
     *
     *       The actual file passed to the operating system (the shell executable when a shell option
     *       was used).
     *
     */
    readonly spawnfile: string;

    /**
     * @description Queries the argv array used to launch the process
     *
     *       The first entry is argv0 (the executable path unless `options.argv0` was set), followed
     *       by the arguments passed to spawn/fork, including a shell's arguments or execArgv.
     *
     */
    readonly spawnargs: string[];

    /**
     * @description Reads the IPC channel of the process
     *
     *       The Stream connected to the child's IPC channel, or null when no IPC channel is
     *       configured or after disconnect. The stream exposes fd, ref and unref.
     *
     */
    readonly channel: Class_StreamPromise | null;

    /**
     * @description Queries whether the process this object refers to has already been killed
     *
     *       True once kill has been called, or a timeout or AbortSignal has terminated the process;
     *       false for a process that ended on its own.
     *
     */
    readonly killed: boolean;

    /**
     * @description Reads the standard input object of the process this object refers to
     *
     *       A writable Stream when the descriptor is configured as 'pipe'; null for 'ignore' and
     *       'inherit'. Write input and call close() to signal EOF; remember to close a piped stdin when
     *       the child waits for input. In 'pty' mode stdin is the terminal.
     *
     */
    readonly stdin: Class_StreamPromise | null;

    /**
     * @description Reads the standard output object of the process this object refers to
     *
     *       A readable Stream when the descriptor is configured as 'pipe'; null for 'ignore' and
     *       'inherit'. Read it (for example with readAll) to drain the pipe; in 'pty' mode stdout is
     *       the terminal.
     *
     *       Example:
     *       ```JavaScript
     *       const child_process = require('child_process');
     *
     *       const child = child_process.spawn(process.execPath, ['-e', 'console.log("data")']);
     *       console.log(child.stdout.readAll().toString().trim()); // data
     *       console.log(child.join()); // 0
     *       ```
     *
     */
    readonly stdout: Class_StreamPromise | null;

    /**
     * @description Reads the standard error object of the process this object refers to
     *
     *       A readable Stream when the descriptor is configured as 'pipe'; null for 'ignore' and
     *       'inherit'. Read it to collect error output; a child can block when an undrained pipe
     *       buffer fills up.
     *
     */
    readonly stderr: Class_StreamPromise | null;

    /**
     * @description Reads the list of standard IO objects of the process this object refers to
     *
     *       The array is indexed by file descriptor and corresponds to the stdio option passed to
     *       spawn: pipe entries are Stream objects, all other entries (ignore, inherit, ipc) are null.
     *       Extra pipe descriptors (3 and above) are reached through this array; indexes 0, 1 and 2
     *       mirror stdin, stdout and stderr.
     *
     */
    readonly stdio: (Class_StreamPromise | null)[];

    /**
     * @description Queries and binds the process exit event, equivalent to on("exit", func)
     *
     *      The handler receives (code, signal): code is the exit status 0-255 for a normal exit and
     *      null when the process was killed by a signal; signal is the signal name for a signal death
     *      and null on a normal exit. The implementation also emits the 'close' event with
     *      the same arguments after the stdio streams have closed.
     *
     *      @param code the exit code, null when the process was killed by a signal
     *      @param signal the signal name, null when the process exited normally
     *
     */
    onexit: ((code: number | null, signal: string | null)=>void) | null;

    /**
     * @description Queries and binds the child process message event, equivalent to on("message", func)
     *
     *      Emitted when a message sent from the child (process.send) is received; the value is the
     *      decoded message. Only meaningful for children that have an IPC channel, which fork creates
     *      by default.
     *
     *      @param msg the decoded message sent by the child process
     *
     */
    onmessage: ((msg: any)=>void) | null;

    /**
     * @description Queries and binds the child process spawn event, equivalent to on("spawn", func)
     *
     *      Emitted after the process has been spawned successfully. A failed exec reports an
     *      asynchronous `error` event on the returned ChildProcess (followed by `close` with the
     *      negative errno code), while option/dictionary validation errors throw synchronously.
     *      spawnSync reports a failed spawn in its error field instead.
     *
     */
    onspawn: (()=>void) | null;

    /**
     * @description Queries and binds the child process disconnect event, equivalent to on("disconnect", func)
     *
     *      Emitted when the IPC channel closes, either after disconnect is called or when the channel
     *      is torn down (for example because the child exited). Only meaningful for children with an
     *      IPC channel.
     *
     */
    ondisconnect: (()=>void) | null;

    /**
     * @description Keeps the fibjs process alive while this child is running
     *
     *       A referenced child prevents the fibjs process from exiting while its event loop is
     *       otherwise empty; children are referenced by default. Returns the object so calls can be
     *       chained. See unref for the opposite behavior.
     *
     *      @return the current object
     *
     */
    ref(): Class_ChildProcess;

    /**
     * @description Allows the fibjs process to exit while this child is still running
     *
     *       After unref the child no longer holds the fibjs process open, so the parent can exit (and
     *       the child keeps running). Returns the object so calls can be chained. The parent should
     *       still observe or kill the child when its result matters.
     *
     *      @return the current object
     *
     */
    unref(): Class_ChildProcess;

}


declare namespace Class_ChildProcess {
    const promises: FIBJS.GeneralObject;
}
