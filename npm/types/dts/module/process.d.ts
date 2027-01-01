/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/ProcessReport.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/**
 * @description The process module describes and controls the current fibjs process: its arguments and environment, working directory, resources, exit and standard streams; useful for command line tools, service entry points and diagnostics
 *
 *  Main capabilities:
 *
 *  - **Runtime identity**: `argv`, `execArgv`, `execPath`, `version`, `versions`, `release`,
 *    `arch`, `platform`, `pid`, `ppid`;
 *  - **Environment**: `env` (a live view of the operating system environment) and `loadEnvFile`;
 *  - **Control and exit**: `exit`, `exitCode`, `cwd`/`chdir`, `umask`, `kill`,
 *    `getuid`/`getgid`/`setuid`/`setgid`;
 *  - **Timing and resources**: `uptime`, `hrtime`, `cpuUsage`, `memoryUsage`, `resourceUsage`;
 *  - **Scheduling**: `nextTick` runs a callback on a new fiber after the current synchronous block;
 *  - **Standard streams**: `stdin`, `stdout`, `stderr`, on descriptors 0/1/2;
 *  - **Parent-child channel**: `send`, `connected`, `disconnect` in a child started with an IPC channel;
 *  - **Diagnostics and extensions**: `emitWarning`, `dlopen`, `binding`, `getBuiltinModule`.
 *
 *  Concepts:
 *
 *  - **Process lifetime and the fiber task queue**: JavaScript runs on fibers scheduled by the
 *    runtime, so there is no single event loop; the process stays alive while the task queue
 *    has work (timers, pending I/O, ref'd workers). When the queue drains, the `beforeExit`
 *    event fires with the current `exitCode` and the process terminates unless a listener
 *    starts new work. Calling `process.exit` or leaving a rejected promise with no handler
 *    skips `beforeExit` and terminates at once, while an uncaught error still runs
 *    `beforeExit` (with the value of `exitCode`) before the process exits with code 1.
 *  - **Exit semantics**: `exitCode` defaults to 0 and is what `exit()` with no argument
 *    reports; `exit(code)` assigns the code first. Every exit path emits the `exit` event
 *    synchronously with that code and then terminates, so only synchronous cleanup runs in
 *    its listeners. The code reaches the operating system unchanged, while a shell observes
 *    its low 8 bits. A rejected promise with no handler logs the reason and exits with code 1
 *    unless a `unhandledRejection` listener exists.
 *  - **Event model**: the module object is an EventEmitter; use `on`/`once`/`off`/`emit`/
 *    `listeners` from the EventEmitter class for `beforeExit`, `exit`, `unhandledRejection`,
 *    `warning`, `disconnect`, `message` and the signal events. Signal delivery is preemptive:
 *    on POSIX only `SIGINT` and `SIGTERM` reach a JavaScript listener, `SIGPIPE` is ignored
 *    and every other signal keeps its operating system default action (which usually
 *    terminates the process), and a `SIGINT`/`SIGTERM` without a listener terminates with
 *    code 1 as well. On Windows the console control events are mapped to `SIGINT`.
 *  - **Arguments and environment**: `argv` holds the runner path, the script path and the
 *    user arguments, while fibjs runtime options (such as `--use-env-proxy`) are
 *    removed and reported by `execArgv`. `env` is backed by the operating system environment
 *    instead of being a copy: reads, assignments, `delete`, `in` and `Object.keys` all reach
 *    the process environment, values are strings, assigning `undefined` unsets a variable,
 *    and assigning `TZ` or `LANG` applies the time zone or locale to the isolate at once.
 *    `loadEnvFile` follows dotenv syntax and never overwrites a variable that is already set.
 *  - **Standard streams**: `stdin`, `stdout` and `stderr` are Stream objects on descriptors
 *    0/1/2; when a descriptor is a terminal its stream is a TTYInputStream or
 *    TTYOutputStream with `isTTY` and terminal control methods. The console module writes to
 *    these streams.
 *  - **Parent-child IPC**: only a child started with an IPC channel (child_process.fork, or
 *    `stdio: 'ipc'`) receives NODE_CHANNEL_FD and with it `send`, `connected` and
 *    `disconnect`; in any other process the three members are `undefined`.
 *    Messages are JSON-encoded and newline-framed, and a child reads
 *    them lazily once a `message` listener is registered, so an IPC child without such a
 *    listener is not kept alive by the channel.
 *  - **Fields with a specific meaning**: `uptime` measures the system uptime, not the time since the
 *    process started; `version`/`versions` describe the runtime (the bundled Node-API version is
 *    `versions.napi`); `release.name` is always `'node'` and `release.venderUrl` is an
 *    extension; `title` is writable but does not change the operating system process name;
 *    `binding` is an internal shim, not public API;
 *    `getuid`/`getgid` return 0 and `setuid`/`setgid` do nothing on Windows. `emitWarning`
 *    is dropped silently when no `warning` listener is attached.
 *
 *  Import:
 *  ```JavaScript
 *  const process = require('process'); // also available as a global
 *  ```
 *
 *  Example 1 — inspect the runtime identity:
 *  ```JavaScript
 *  const process = require('process');
 *
 *  console.log(process.argv); // [runner, script, ...arguments]
 *  console.log(process.execPath);
 *  console.log(process.version, process.versions.fibjs, process.versions.node);
 *  console.log(process.pid, process.ppid, process.arch, process.platform);
 *  console.log(process.release.name); // node
 *  ```
 *
 *  Example 2 — read, set and delete environment variables:
 *  ```JavaScript
 *  const process = require('process');
 *
 *  process.env.FIBJS_DEMO = 'hello';
 *  console.log(process.env.FIBJS_DEMO, typeof process.env.FIBJS_DEMO); // hello string
 *  console.log('FIBJS_DEMO' in process.env); // true
 *
 *  process.env.FIBJS_DEMO = undefined; // unsets the variable
 *  console.log('FIBJS_DEMO' in process.env); // false
 *  ```
 *
 *  Example 3 — load a dotenv file without overwriting existing variables:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *  const process = require('process');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-process-'));
 *  const file = path.join(dir, '.env');
 *  fs.writeFile(file, 'FIBJS_DEMO=from-file\nEXISTING=from-file\n');
 *
 *  process.env.EXISTING = 'from-env';
 *  process.loadEnvFile(file);
 *  console.log(process.env.FIBJS_DEMO, process.env.EXISTING); // from-file from-env
 *
 *  delete process.env.FIBJS_DEMO;
 *  delete process.env.EXISTING;
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 4 — change the working directory and measure elapsed time:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *  const process = require('process');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-process-'));
 *  const previous = process.cwd();
 *  const start = process.hrtime();
 *
 *  try {
 *      process.chdir(dir);
 *      fs.writeFile('relative.txt', 'resolved against the new directory');
 *      console.log(fs.readFile('relative.txt', 'utf8'));
 *  } finally {
 *      process.chdir(previous);
 *  }
 *
 *  const elapsed = process.hrtime(start);
 *  console.log('chdir and write took about', elapsed[0] * 1e3 + elapsed[1] / 1e6, 'ms');
 *
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 5 — run code from the exit events:
 *  ```JavaScript
 *  const process = require('process');
 *
 *  process.on('beforeExit', (code) => console.log('beforeExit', code));
 *  process.on('exit', (code) => console.log('exit', code));
 *
 *  process.exitCode = 0; // the natural exit reports this code
 *  console.log('the process ends when the task queue is empty');
 *  ```
 *
 *  Process events:
 *
 *  - **`beforeExit`** — emitted with the current `exitCode` when the task queue drains; work
 *    started by a listener keeps the process alive and the event can fire again later. It is
 *    skipped by `exit` and by an unhandled rejection, but an uncaught error runs it before
 *    the exit code becomes 1.
 *  - **`exit`** — emitted synchronously with the exit code on every termination path; only
 *    synchronous work runs in its listeners.
 *  - **`unhandledRejection`** — emitted with `(reason, promise)` for every rejected promise
 *    without a handler when the outermost scope ends; without a listener the process logs
 *    the reason and exits with code 1.
 *  - **`warning`** — receives the Error object built by `emitWarning`, with `name`,
 *    `message`, `code` and `detail` properties.
 *  - **`disconnect`** and **`message`** — only in a child with an IPC channel; see
 *    `connected` and `send`.
 *  - **`SIGINT`** and **`SIGTERM`** — preemptive, and the listener receives no arguments;
 *    `SIGINT` also covers the Windows console control events.
 *
 *  Notes:
 *
 *  - `process.exit` does not return: a normal end of the program, an uncaught error and an
 *    explicit exit all pass through the `exit` event, so flush or release resources before
 *    returning from it.
 *  - The module object is shared by every script of an isolate; assigning `argv` or
 *    `exitCode` changes the values seen by the whole isolate, and a worker isolate has its
 *    own `process` object.
 *  - On Windows `umask`, `getuid`/`getgid` and `setuid`/`setgid` are limited as described on
 *    the members; signals other than `SIGINT` and `SIGTERM` cannot be observed from
 *    JavaScript.
 *
 */
declare module 'process' {
    /**
     * @description Returns the command line arguments of the current process
     *
     *      The array holds the runner path, the script path and the arguments after the script;
     *      fibjs runtime options are removed and reported by `execArgv` instead. The property is
     *      writable: assigning an array replaces the reported arguments for the whole isolate, and
     *      a worker isolate starts with its own list.
     *
     */
    var argv: any[];

    /**
     * @description Returns the special command line arguments of the current process; these arguments are used by fibjs to configure the runtime environment
     *
     *      The fibjs runtime options are extracted before `argv` is built, so they never appear
     *      there; the array is empty when the process was started without options.
     *
     */
    const execArgv: string[];

    /**
     * @description Returns the fibjs version string
     *
     *      The value carries a leading `v` (for example `v0.38.0-dev`) and describes the runtime;
     *      `versions.node` carries the version string of the bundled Node-API headers, and
     *      `versions.napi` carries the Node-API module version.
     *
     */
    const version: string;

    /**
     * @description Returns version information of fibjs and its components
     *
     *      The fields are `fibjs`, `node` (the version string of the bundled Node-API
     *      headers), `platform`, `arch`, `date`, `modules` (the module ABI version),
     *      `napi` (the Node-API module version) and `builtins` (the names of the
     *      embedded modules); `vender` carries the bundled library
     *      versions as a dictionary, and the common component versions (`v8`, `uv`,
     *      `openssl`, `zlib`, `icu`, `sqlite`, `unicode`, `expat`, `msgpack`, `pcre2`
     *      and `ev`) are also exposed directly under their conventional names when the
     *      build reports them. `git` appears in release builds, the compiler field
     *      (`clang`/`gcc`/`msvc`) depends on the toolchain, `musl` on the libc and
     *      `debug` on the build type. Optional fields such as
     *      `electron`, `bun`, `deno`, `chrome`, `nw`, `ares`, `llhttp`, `undici`,
     *      `nghttp2`, `zstd` and `brotli` are declared for consumers that probe them
     *      and remain absent (undefined) when the runtime does not provide them.
     *
     */
    const versions: FIBJS.ProcessVersions;

    /**
     * @description Returns the runtime capabilities as a read-only object
     *
     *      The object reports the runtime capabilities, so capability probes such as
     *      `'sea' in process.features` or `process.features.tls` work: every key is
     *      present and its value reports what this build actually provides. A probe
     *      written as `'x' in process.features` therefore never throws, and the keys
     *      that stand for an absent capability read `false` rather than `undefined`.
     *
     *      The keys are:
     *
     *      - `inspector` — whether an inspector can attach to the isolate;
     *      - `debug` — whether this is a debug build of fibjs;
     *      - `uv` — whether libuv drives the event loop (always true);
     *      - `ipv6` — whether the bundled libuv has IPv6 support;
     *      - `openssl_is_boringssl` — false, fibjs bundles OpenSSL proper;
     *      - `dtls` — whether Datagram TLS is offered (not implemented, false);
     *      - `quic` — whether QUIC is offered (not implemented, false);
     *      - `tls_alpn`, `tls_sni`, `tls_ocsp`, `tls` — whether the bundled OpenSSL offers
     *        ALPN, SNI and OCSP, and TLS itself;
     *      - `cached_builtins` — whether built-in modules are compiled once and cached;
     *      - `require_module` — whether `require()` can load an ES module;
     *      - `typescript` — `'strip'`, `'transform'` or `false`, the TypeScript handling of
     *        source files;
     *      - `sea` — whether this binary is a single executable application.
     *
     *      Example — probe before using an optional capability:
     *      ```JavaScript
     *      const features = process.features;
     *
     *      if (features.typescript) console.log('typescript support:', features.typescript);
     *      if ('sea' in features && features.sea === true) console.log('single executable');
     *      ```
     *
     */
    const features: FIBJS.GeneralObject;

    /**
     * @description Returns the diagnostic report interface of the process
     *
     *      The object exposes the report configuration and the `getReport` /
     *      `writeReport` generators; see ProcessReport for the members and examples.
     *
     */
    const report: Class_ProcessReport;

    /**
     * @description Queries the full path of the currently running executable file
     *
     *      The path comes from the operating system, so it is absolute even when the runner was
     *      started through `PATH`, and it names the fibjs executable rather than the script; see
     *      `argv` for the script path.
     *
     */
    const execPath: string;

    /**
     * @description Queries the environment variables of the current process
     *
     *      The returned object is a live view of the operating system environment: reading,
     *      assigning, `delete`, the `in` operator and `Object.keys` all operate on the real
     *      environment, values are always strings, and assigning `undefined` unsets a variable.
     *      Assigning `TZ` or `LANG` applies the time zone or locale to the isolate immediately.
     *      See `loadEnvFile` for loading a dotenv file.
     *
     */
    const env: FIBJS.ProcessEnv;

    /**
     * @description Queries the CPU architecture of the runtime environment
     *
     *      Possible results are 'x64', 'ia32', 'arm', 'arm64', 'mips', 'mips64', 'ppc64',
     *      'riscv64' and 'loong64'. The value is the build target of the fibjs binary and matches
     *      `os.arch` and `versions.arch`.
     *
     */
    const arch: string;

    /**
     * @description Queries the platform name of the runtime environment
     *
     *      Possible results are 'linux', 'win32', 'darwin', 'freebsd', 'android' (Android) and
     *      'ios' (iPhone); the value is the build target of the binary and matches `os.platform`
     *      and `versions.platform`.
     *
     */
    const platform: FIBJS.Platform;

    /**
     * @description Returns the release metadata of the current build; name is always 'node'
     *
     *      The object has three fields: `name` is always 'node', `sourceUrl` points to the fibjs
     *      repository and `venderUrl` to the dependency mirror (an extension).
     *
     */
    const release: {
        name: string;
        sourceUrl: string;
        venderUrl: string;
    };

    /**
     * @description Title of the current process, initialized to 'fibjs'
     *
     *      The property is writable, but assigning it does not change the operating system process
     *      name; the initial value is 'fibjs'.
     *
     */
    export const title: "fibjs";

    /**
     * @description Returns the process id of the current process
     *
     *      The value is the operating system process id, stable for the lifetime of the process;
     *      see `kill` for sending signals to a process id and `ppid` for the parent.
     *
     */
    const pid: number;

    /**
     * @description Returns the process id of the parent process
     *
     *      The value is read from the operating system on each access; on POSIX a process whose
     *      parent has exited is reparented, so the reported id can change. Available on Windows
     *      as well.
     *
     */
    const ppid: number;

    /**
     * @description Queries the standard input object of the current process; in a tty it is TTYInputStream, otherwise Stream
     *
     *      The descriptor is 0 and the object is shared by every script of the isolate. When the
     *      descriptor is a terminal the object is a TTYInputStream with `isTTY` and terminal
     *      control methods, otherwise it is a plain Stream; a child whose descriptor 0 carries
     *      the IPC channel reports the channel here. Read it through the stream interface, for
     *      example with an io.BufferedStream wrapper.
     *
     */
    const stdin: Class_Stream;

    /**
     * @description Queries the standard output object of the current process; in a tty it is TTYOutputStream, otherwise Stream
     *
     *      The descriptor is 1; the console module writes here, as does `stdout.write`, and `fd`
     *      reports 1. In a terminal the object is a TTYOutputStream with `isTTY`, `columns` and
     *      `rows`, otherwise a plain Stream whose `isTTY` is false, so progress output should
     *      test `isTTY` before using terminal control sequences.
     *
     */
    const stdout: Class_Stream;

    /**
     * @description Queries the standard error output object of the current process; in a tty it is TTYOutputStream, otherwise Stream
     *
     *      The descriptor is 2; the console module writes `console.error` output and uncaught
     *      errors here, so diagnostics stay visible when stdout is redirected. The same TTY
     *      rules as stdout apply.
     *
     */
    const stderr: Class_Stream;

    /**
     * @description Queries and sets the exit code of the current process
     *
     *      The value defaults to 0 and is reported by `exit()` with no argument and by the
     *      `beforeExit` and `exit` events. It is also the status of a natural end of the program:
     *      an uncaught error or a rejected promise with no handler replaces it with 1 before
     *      terminating.
     *
     */
    var exitCode: number;

    /**
     * @description Changes the current umask; not supported on Windows
     *
     *      The mask removes permission bits from newly created files and directories. A string
     *      mask is read as an octal number ("0664" and "664" are the same); any character
     *      outside '0'-'7' makes the call throw ERR_INVALID_STATE ("process: invalid octal string"),
     *      while a numeric mask is used as it is. The previous mask is returned and the new mask
     *      applies to the whole process.
     *      @param mask the new mask: a number, or an octal string (e.g: "0664")
     *      @return the previous mask
     *
     */
    function umask(mask: string | number): number;

    /**
     * @description Returns the current umask; not supported on Windows
     *
     *      The mask is read (and restored) without changing it; see the other form for how a
     *      string mask is interpreted. On Windows the underlying CRT mask keeps only the read and
     *      write bits, so every mask reads back as 0o600.
     *      @return the current mask value
     *
     */
    function umask(): number;

    /**
     * @description Returns the system high-resolution time; this time is unrelated to the current time and is only used for high-precision timing
     *
     *      The result is a two-element array `[seconds, nanoseconds]` from a monotonic clock that
     *      starts at system boot, so it never jumps when the wall clock is adjusted. Pass a
     *      previous result as diff to get the elapsed time; only an array of exactly two elements
     *      is subtracted, other arrays are ignored, and a value that is not an array throws a type
     *      error. `hrtime.bigint()` returns the same clock as one BigInt number of nanoseconds.
     *      @param diff the initial time to compare against
     *      @return the measured time in the format [seconds, nanoseconds]
     *
     */
    function hrtime(diff?: number[]): number[];

    /**
     * @description Exits the current process, using exitCode as the process result
     *
     *      The `exit` event is emitted synchronously first, then the process terminates and the
     *      call never returns. Inside a worker isolate it stops that worker and reports the code
     *      to the parent through its exit event, leaving the main process running. The other
     *      overload takes the code directly and assigns it to `exitCode` before exiting.
     *
     */
    function exit(): never;

    /**
     * @description Exits the current process and returns the result
     *
     *      The code is assigned to `exitCode` and the process follows the same path as `exit()`:
     *      the `exit` event is emitted and the process terminates, so this call never returns.
     *      Use `exitCode` alone to end the program from normal code instead.
     *      @param code the process result to return
     *
     */
    function exit(code: number): never;

    /**
     * @description Returns the current working path of the operating system
     *
     *      The path is absolute and starts as the directory the process was started in; it is
     *      cached and refreshed by `chdir`, so every module sees the new value at once. Relative
     *      paths passed to the fs module are resolved against this directory.
     *      @return the current system path
     *
     */
    function cwd(): string;

    /**
     * @description Dynamically loads a C++ extension (Node-API / N-API extension)
     *
     *      First the dynamic library is opened with flags (the default is 1, i.e. os.constants.dlopen.RTLD_LAZY), then the extension's registration function completes initialization:
     *      A Node-API extension exports napi_register_module_v1; the exports object registered by this function is written to module.exports, and requiring a .node file ultimately goes through this path as well.
     *
     *      Extension notes:
     *      - fibjs pins all JS of an isolate to one dedicated OS thread, which is the Node-API contract that "one napi_env corresponds to one OS thread";
     *        therefore extensions that cache class constructors or runtime handles in thread-local storage (TLS) when the module is loaded work correctly;
     *      - If an extension uses napi_tsfn_blocking on a full threadsafe function inside a callback coming from JS, it blocks the isolate's only
     *        JS thread, while draining that queue also requires this thread, resulting in self-deadlock; a single-threaded event loop has the same limitation.
     *
     *      @param module specifies the module to load
     *      @param filename specifies the file name of the module to load
     *      @param flags specifies how to load the module, the default is 1
     *
     */
    function dlopen(module: FIBJS.GeneralObject, filename: string, flags?: number): void;

    /**
     * @description Changes the current working path of the operating system
     *
     *      The path may be absolute or relative to the current directory and must name an
     *      existing directory, otherwise the call throws (Error 2, "no such file or directory").
     *      The change applies to the whole process because fs resolves relative paths against it.
     *
     *      Example — change into a temporary directory and restore afterwards:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chdir-'));
     *      const previous = process.cwd();
     *
     *      try {
     *          process.chdir(dir);
     *          fs.writeFile('note.txt', 'relative to the new directory');
     *          console.log(fs.readFile('note.txt', 'utf8'));
     *      } finally {
     *          process.chdir(previous);
     *      }
     *
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param directory specifies the new path to set
     *
     */
    function chdir(directory: string): void;

    /**
     * @description Loads environment variables from a dotenv file into process.env
     *
     *      The file uses `KEY=value` lines: blank lines and lines starting with `#` are ignored,
     *      `export KEY=value` is accepted, a value may be quoted, and a trailing comment after
     *      whitespace is stripped. Variables already present in the environment are not
     *      overwritten, and `TZ`/`LANG` values apply immediately. A missing file throws ENOENT;
     *      see the `--env-file-if-exists` command line option for the optional variant.
     *
     *      Example — load a file while one variable is already set:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-envfile-'));
     *      const file = path.join(dir, 'app.env');
     *      fs.writeFile(file, 'FROM_FILE=yes\nKEPT=file\n');
     *
     *      process.env.KEPT = 'env';
     *      process.loadEnvFile(file);
     *      console.log(process.env.FROM_FILE, process.env.KEPT); // yes env
     *
     *      delete process.env.FROM_FILE;
     *      delete process.env.KEPT;
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param path specifies the dotenv file path; when empty, reads .env in the current directory by default
     *
     */
    function loadEnvFile(path?: string): void;

    /**
     * @description Queries the uptime of the runtime environment, in seconds
     *
     *      The value is the uptime of the operating system counted by the monotonic clock, not
     *      the time since the process started, so a freshly started process
     *      can already report a very large number. Use `hrtime` for elapsed time inside the
     *      process.
     *      @return a numeric value representing the time
     *
     */
    function uptime(): number;

    /**
     * @description Queries the time spent by the current process in user and system code, in microseconds (one millionth of a second)
     *
     *      The result is cumulative and has `user` and `system` fields; pass a previous result as
     *      previousValue to receive the difference since then. Both fields of previousValue must
     *      be numbers, otherwise the call throws Error 20005.
     *
     *      The report is generated similar to the following:
     *      ```JavaScript
     *      // fragment: report shape
     *      ({
     *        "user": 132379,
     *        "system": 50507
     *      })
     *      ```
     *      Where:
     *      - user returns the time the process spent in user code
     *      - system returns the time the process spent in system code
     *      @param previousValue specifies the time of the previous query
     *      @return the time report
     *
     */
    function cpuUsage(previousValue?: {
        user?: number;
        system?: number;
    }): {
        user: number;
        system: number;
    };

    /**
     * @description Queries the memory usage report of the current process
     *
     *      All values are in bytes:
     *      - rss returns the physical memory currently occupied by the process
     *      - heapTotal returns the heap memory size of the V8 engine
     *      - heapUsed returns the heap memory currently used by the V8 engine
     *      - external returns the memory kept by JavaScript objects outside the V8 heap
     *      - nativeObjects returns an object counting the live native objects by class name
     *      - ExtStrings returns the number of external strings currently alive
     *
     *      `nativeObjects` and `ExtStrings` are extensions of the runtime and `arrayBuffers` is not provided.
     *
     *      The report is generated similar to the following:
     *      ```JavaScript
     *      // fragment: report shape
     *      ({
     *        "rss": 8622080,
     *        "heapTotal": 4083456,
     *        "heapUsed": 1621800,
     *        "external": 52737,
     *        "nativeObjects": {},
     *        "ExtStrings": 874
     *      })
     *      ```
     *      @return the memory report
     *
     */
    function memoryUsage(): {
        rss: number;
        heapTotal: number;
        heapUsed: number;
        external: number;
        nativeObjects: FIBJS.GeneralObject;
        ExtStrings: number;
    };

    /**
     * @description Reports the memory limit of the current process
     *
     *      The value is the memory limit the process runs under, read from the cgroup
     *      it belongs to, and it is the number to compare against when deciding how
     *      much work fits. A process without a limit reports 2^64 - 1, the largest
     *      integer the value represents exactly, because there is no finite limit to
     *      report and 0 would read as "no memory at all".
     *
     *      Only a cgroup limit is read: a plain process outside any container has none,
     *      so it reports 2^64 rather than the physical memory of the machine.
     *
     *      Example — log the limit next to the current usage:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      console.log(process.constrainedMemory()); // 18446744073709552000, no limit
     *      ```
     *
     *      @return the memory limit in bytes, 2^64 when there is none
     *
     */
    function constrainedMemory(): number;

    /**
     * @description Queries the resource usage report of the current process
     *
     *      The report maps the operating system rusage counters: CPU times are in microseconds,
     *      maxRSS is in kilobytes on Linux and in bytes on macOS/BSD (the unit of the underlying
     *      rusage), and the remaining counters are plain numbers. Fields the kernel does not
     *      expose are 0 (marked below); only the
     *      maxRSS unit follows the platform as described above.
     *
     *      resourceUsage generates results similar to the following:
     *      ```JavaScript
     *      // fragment: report shape
     *      ({
     *        "userCPUTime": 132379,      // User CPU time (microseconds), same as process.cpuUsage().user
     *        "systemCPUTime": 50507,  // System CPU time (microseconds)
     *        "maxRSS": 39384,            // Maximum physical memory usage (KB on Linux)
     *        "sharedMemorySize": 0,      // Shared memory size (not supported)
     *        "unsharedDataSize": 0,      // Unshared data size (not supported)
     *        "unsharedStackSize": 0,     // Unshared stack size (not supported)
     *        "minorPageFault": 2,        // Number of minor page faults
     *        "majorPageFault": 0,        // Number of major page faults (not supported on Windows)
     *        "swappedOut": 0,            // Number of times swapped out (not supported)
     *        "fsRead": 100,              // Number of filesystem reads
     *        "fsWrite": 50,              // Number of filesystem writes
     *        "ipcSent": 0,               // Number of IPC messages sent (not supported)
     *        "ipcReceived": 0,           // Number of IPC messages received (not supported)
     *        "signalsCount": 0,          // Number of signals received (not supported)
     *        "voluntaryContextSwitches": 1000,   // Voluntary switches (not on Windows)
     *        "involuntaryContextSwitches": 500   // Involuntary switches (not on Windows)
     *      })
     *      ```
     *      @return an object containing the resource usage report
     *
     */
    function resourceUsage(): {
        userCPUTime: number;
        systemCPUTime: number;
        maxRSS: number;
        sharedMemorySize: number;
        unsharedDataSize: number;
        unsharedStackSize: number;
        minorPageFault: number;
        majorPageFault: number;
        swappedOut: number;
        fsRead: number;
        fsWrite: number;
        ipcSent: number;
        ipcReceived: number;
        signalsCount: number;
        voluntaryContextSwitches: number;
        involuntaryContextSwitches: number;
    };

    /**
     * @description Returns the type names of the resources that keep the process alive
     *
     *      Every object that holds an asynchronous transaction or an explicit
     *      reference — a socket waiting for data, a timer, a stream, a worker handle,
     *      a message port — is reported by the class name of its native object, one
     *      entry per object, so the same name can appear several times and the number
     *      of entries is the number of live resources.
     *
     *      A resource removed from the process lifetime with `unref()` is not
     *      reported, even though the work it represents may still be pending: the
     *      report answers "why does this process not exit?", not "what is still
     *      running". Use it to identify the resource behind a process that never ends,
     *      then act on that resource.
     *
     *      Only the resources of the calling thread are reported: inside a worker the
     *      result describes that worker, while the process as a whole is visible
     *      through `worker_threads.getWorkers()`. The call takes a snapshot of the
     *      runtime's own bookkeeping, so it never waits for a resource and never runs
     *      its callback, and the entries are sorted by name so two samples can be
     *      compared directly.
     *
     *      Example — a pending timer is reported and a cleared one is not:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      const timer = setTimeout(() => {}, 60000);
     *      console.log(process.getActiveResourcesInfo().includes('Timer')); // true
     *
     *      timer.clear();
     *      console.log(process.getActiveResourcesInfo().includes('Timer')); // false
     *      ```
     *
     *      Example — one entry per resource, so a name repeats for two resources:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      const first = setTimeout(() => {}, 60000);
     *      const second = setTimeout(() => {}, 60000);
     *      console.log(process.getActiveResourcesInfo()); // [ 'Timer', 'Timer' ]
     *
     *      first.clear();
     *      second.clear();
     *      ```
     *      @return the class names of the live resources, one entry per resource
     *
     */
    function getActiveResourcesInfo(): string[];

    /**
     * @description Starts a fiber to execute the specified function
     *
     *      The callback starts after the current synchronous block finishes; callbacks run in
     *      registration order and args are passed through to the function. The nextTick queue is
     *      drained before the V8 micro-tasks (promise jobs and queueMicrotask) and then the
     *      timers, as described in the global module. An exception thrown by the callback is an
     *      uncaught error of the isolate.
     *
     *      Example — ordering of synchronous code, nextTick and a promise:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      console.log('sync');
     *      process.nextTick(() => console.log('nextTick'));
     *      Promise.resolve().then(() => console.log('microtask'));
     *      ```
     *      @param func specifies the function executed by the fiber
     *      @param args variable argument sequence, passed to the function inside the fiber
     *
     */
    function nextTick(func: (...args: any[])=>void, ...args: any[]): void;

    /**
     * @description Gets the internal module with the specified name
     *
     *      `'process'` returns the process module itself, `'EventEmitter'` and `'Buffer'` return
     *      those classes, and any other name is looked up among the registered native modules
     *      (for example `'fs'` or `'net'`); an unknown name returns undefined. This is an internal
     *      shim and is not part of the public API.
     *      @param name specifies the name of the internal module to query
     *      @return the specified internal module
     *
     */
    function binding(name: string): any;

    /**
     * @description Gets the built-in module with the specified name; returns undefined if the module does not exist
     *
     *      Built-in ids may be given with or without the `node:` prefix; `fibjs:` is accepted as
     *      well, and sub-path modules such as `path/posix`, `fs/promises` or `stream/web` resolve
     *      too. The returned object is identical to the one require(id) returns.
     *
     *      Example — the result is the same object require returns:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      console.log(process.getBuiltinModule('path') === require('path')); // true
     *      console.log(process.getBuiltinModule('fs/promises') === require('fs/promises')); // true
     *      console.log(process.getBuiltinModule('no/such/module')); // undefined
     *      ```
     *      @param id specifies the name of the built-in module to get; the "node:" prefix may be omitted or included, and subpaths are supported, such as "path", "node:path/posix", "fs/promises"
     *      @return the built-in module object, or undefined if the module does not exist
     *
     */
    function getBuiltinModule(id: string): any;

    /**
     * @description Queries the group id of the current process
     *
     *      On POSIX the value is the effective group id used for file access checks; on Windows
     *      the call returns 0 because group ids do not exist there. See `setgid` for changing
     *      it.
     *      @return the group id of the current process
     *
     */
    function getgid(): number;

    /**
     * @description Queries the user id of the current process
     *
     *      On POSIX the value is the effective user id used for file access checks; on Windows
     *      the call returns 0 because user ids do not exist there. See `setuid` for changing
     *      it.
     *      @return the user id of the current process
     *
     */
    function getuid(): number;

    /**
     * @description Sets the group id of the current process
     *
     *      Only a privileged process can change its group id; when the underlying call fails
     *      (for example without the required privileges) the error is ignored and the ids stay
     *      unchanged. On Windows the call does nothing.
     *      @param id specifies the group id to set
     *
     */
    function setgid(id: number): void;

    /**
     * @description Sets the user id of the current process
     *
     *      Only a privileged process can change its user id; when the underlying call fails
     *      (for example without the required privileges) the error is ignored and the ids stay
     *      unchanged. On Windows the call does
     *      nothing.
     *      @param id specifies the user id to set
     *
     */
    function setuid(id: number): void;

    /**
     * @description Emits a custom or application-specific process warning. These events can be listened to by adding a handler to the 'warning' event
     *
     *      A string warning is wrapped in an Error, while any other non-Error value throws Error
     *      20003. The warning is delivered asynchronously to the `warning` listeners of the
     *      process object; without a listener it is dropped silently. options may be omitted, and it supports the following properties:
     *
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *        "type": "Warning", // name of the warning; default 'Warning'
     *        "code": "", // unique identifier of this warning instance
     *        "detail": "" // additional text stored on the warning
     *      })
     *      ```
     *
     *      The listener receives an Error with `name`, `message`, `stack`, `code` and `detail`
     *      properties. The second overload takes type and code as plain arguments.
     *
     *      Example — collect a warning through the warning event:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      process.on('warning', (warning) => {
     *          console.log(warning.name, warning.message, warning.code, warning.detail);
     *      });
     *
     *      process.emitWarning('Disk almost full', { code: 'DISK_LOW', detail: '92% used' });
     *      ```
     *      @param warning specifies the warning to emit
     *      @param options specifies the options of the warning
     *
     */
    function emitWarning(warning: any, options: {
        type?: string;
        code?: string;
        detail?: string;
    }): void;

    /**
     * @description Emits a custom or application-specific process warning. These events can be listened to by adding a handler to the 'warning' event
     *
     *      Shorthand form of the options overload: type defaults to 'Warning' and code to an
     *      empty string, and the warning carries no `detail`. The listener receives the same
     *      Error shape described there.
     *      @param warning specifies the warning to emit
     *      @param type specifies the name of the type of warning issued. Default value: 'Warning'
     *      @param code specifies the unique identifier of the warning instance issued
     *
     */
    function emitWarning(warning: any, type?: string, code?: string): void;

    /**
     * @description Sends a signal to the specified process
     *
     *      pid is an operating system process id; signal is a number or a signal name such as
     *      'SIGTERM' (the default), 'SIGKILL' or 'SIGUSR1'. Signal 0 only checks whether the
     *      process exists. An unknown name throws ERR_INVALID_STATE ("process: Unknown signal: ..."),
     *      and a failed delivery also throws ERR_INVALID_STATE with the operating system message. On
     *      Windows only the signals the platform can emulate (SIGINT/SIGTERM/SIGKILL and 0)
     *      work, and the pid must be positive.
     *
     *      Example — check that this process is alive and report an unknown signal:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      console.log(process.kill(process.pid, 0)); // undefined, the signal was sent
     *      try {
     *          process.kill(process.pid, 'NOT_A_SIGNAL');
     *      } catch (e) {
     *          console.log(e.number, e.message); // ERR_INVALID_STATE process: Unknown signal: NOT_A_SIGNAL
     *      }
     *      ```
     *      @param pid specifies the process id
     *      @param signal the signal to send: a number, or a name such as "SIGTERM"; the default is SIGTERM
     *
     */
    function kill(pid: number, signal?: string | number): void;

    /**
     * @description Queries whether the pipe to the parent process is properly connected
     *
     *      The property only exists in a child process started with an IPC channel (see
     *      child_process.fork and the 'ipc' stdio type); it is true while the channel is open and
     *      false after `disconnect`; in any other process the member is undefined.
     *
     */
    const connected: boolean;

    /**
     * @description Closes the ipc pipe to the parent process
     *
     *      Available only in a child with an IPC channel. The `disconnect` event is emitted,
     *      `connected` becomes false and further `send` calls throw; calling it when no channel
     *      is open throws ERR_INVALID_STATE. The child itself keeps running after the channel closes.
     *
     */
    function disconnect(): void;

    /**
     * @description Sends a message to the parent process
     *
     *      Available only in a child with an IPC channel; the message is JSON-encoded and
     *      newline-framed, so it must be JSON-serializable. The parent receives it as a `message`
     *      event. After `disconnect` (or in a process without a channel) the call throws Error
     *      20009 with code `ERR_IPC_CHANNEL_CLOSED` ("process.send: IPC channel is not available.").
     *      @param msg specifies the message to send
     *
     */
    function send(msg: any): void;

    function EventEmitter(options?: {
        captureRejections?: boolean;
    }): void;

    const defaultMaxListeners: number;

    function on(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function on(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function addListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function addListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function addEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): FIBJS.GeneralObject;

    function prependListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function prependListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function once(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function once(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function prependOnceListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function prependOnceListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function off(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function off(ev: any): FIBJS.GeneralObject;

    function off(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function removeListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    function removeListener(ev: any): FIBJS.GeneralObject;

    function removeListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    function removeEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): FIBJS.GeneralObject;

    function removeAllListeners(ev: any): FIBJS.GeneralObject;

    function removeAllListeners(evs?: any[]): FIBJS.GeneralObject;

    function setMaxListeners(n: number, event?: any): Class_EventEmitter;

    function getMaxListeners(event?: any): number;

    function listeners(ev: any): Array<(...args: any[])=>any>;

    function rawListeners(ev: any): Array<(...args: any[])=>any>;

    function listenerCount(ev: any): number;

    function listenerCount(o: any, ev: any): number;

    function eventNames(): (string | number)[];

    function emit(ev: any, ...args: any[]): boolean;

    function addAbortListener(signal: Class_EventEmitter, func: (ev: FIBJS.GeneralObject)=>void): FIBJS.GeneralObject;

    function once(emitter: Class_EventEmitter, ev: any, options?: {
        signal?: Class_AbortSignal;
        close?: string[];
    }): Promise<any>;

    function on(emitter: Class_EventEmitter, ev: any, options?: {
        signal?: Class_AbortSignal;
        close?: string[];
    }): FIBJS.GeneralObject;

    function toString(): string;

    function toJSON(key?: string): any;

}

/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `process` module; TypeScript merges this
// block with the generated declarations.

declare module 'process' {
    namespace hrtime {
        /** High-resolution monotonic time as one bigint number of nanoseconds. */
        function bigint(): bigint;
    }
}
