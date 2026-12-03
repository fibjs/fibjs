/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../module/assert.d.ts" />
/// <reference path="../interface/ConsoleObject.d.ts" />
/**
 * @description Console access: leveled logging, output devices, terminal control and input
 *
 *  `console` is available both as a global and as a module; `require('console')`
 *  returns the same object as the global `console`, so either form can be used.
 *
 *  Capability groups:
 *
 *  - **Leveled logging**: `log`, `info`, `debug`, `notice`, `warn`, `warning`,
 *    `error`, `crit`, `critical`, `alert` and `trace` write a message at a severity
 *    level;
 *  - **Output devices**: `add`/`use` register up to 10 devices (console, syslog,
 *    event, nslog, file) and `reset` restores the built-in console output;
 *  - **Formatted output**: `dir` renders a value with util.inspect, `table` renders
 *    a text table and `print` writes raw text without a newline;
 *  - **Terminal control**: `moveTo`, `hideCursor`, `showCursor` and `clear`;
 *  - **Interaction**: `readLine` reads a line, `getpass` reads it without echo;
 *  - **Timing**: `time`, `timeElapse` and `timeEnd` measure elapsed milliseconds;
 *  - **Assertions**: `assert` is the assert module and throws on a falsy value.
 *
 *  Concepts:
 *
 *  - **Severity levels**: the constants FATAL(0), ALERT(1), CRIT(2), ERROR(3),
 *    WARN(4), NOTICE(5), INFO(6) and DEBUG(7) are the record levels; PRINT(9) is
 *    the raw-output level and NOTSET(10) accepts everything. A record is written
 *    when its level is less than or equal to `loglevel`, which is NOTSET by
 *    default. Levels 0-4 (FATAL to WARN) are the error levels: the built-in
 *    console writes them to stderr, while every other level including PRINT goes
 *    to stdout.
 *  - **Formatting**: when the first argument of a logging call is a string it is a
 *    printf-like template. Only `%s` (String()), `%d` (integer through atoi()), `%j`
 *    (inspection formatter) and `%%` are substituted; `%i`, `%f`, `%o`, `%O` and
 *    `%c` are not supported and are printed literally while their value is appended
 *    at the end, space separated with the remaining values. A specifier without an
 *    argument stays in the text. See the util module for the format, inspect and
 *    styleText concepts.
 *  - **Output devices**: while no device is registered the built-in console device
 *    is used; add/use replace it with up to 10 registered devices, each with an
 *    optional whitelist of levels. Device management is process-wide and is not
 *    available in worker threads (Error 20009, code `ERR_CONSOLE_NOT_AVAILABLE`). The console device writes
 *    synchronously, while the file, syslog and event devices queue records and
 *    write them asynchronously.
 *  - **Input**: readLine/getpass flush pending device records and then suspend the
 *    calling fiber until a line is read; readLineSync is an alias of the same
 *    function, readLineAsync takes a callback and `console.promises.readLine`
 *    returns a promise. See the readLine member for the terminal details.
 *  - **Behaviour notes**: `console.assert` is the assert module and throws when the value is
 *    falsy instead of logging an "Assertion failed" message; `profile`, `profileEnd`,
 *    `timeStamp`, `context` and `createTask` do not exist; `count`/`countReset`,
 *    `group`/`groupCollapsed`/`groupEnd` and `timeLog` are provided and use a process-wide
 *    table (the instance forms of `Console` keep their own state). The default timer
 *    label is `time`, and timeEnd on an unknown label
 *    measures from zero instead of warning. `print` and `loglevel` are module extensions.
 *
 *  Import:
 *  ```JavaScript
 *  const con = require('console'); // the module returns the global console itself
 *  ```
 *
 *  Example 1 — capture stdout and stderr of a Console object in memory:
 *  ```JavaScript
 *  const io = require('io');
 *  const out = new io.MemoryStream();
 *  const err = new io.MemoryStream();
 *  const c = new console.Console(out, err);
 *
 *  c.log('memory is %d bytes', 1024);
 *  c.warn('low disk space');
 *
 *  out.rewind();
 *  err.rewind();
 *  console.log(out.readAll().toString().trim()); // memory is 1024 bytes
 *  console.log(err.readAll().toString().trim()); // low disk space
 *  ```
 *
 *  Example 2 — filter records with the global loglevel:
 *  ```JavaScript
 *  const io = require('io');
 *  const out = new io.MemoryStream();
 *  const c = new console.Console(out, out);
 *
 *  const previous = console.loglevel;
 *  console.loglevel = console.ERROR;
 *  c.log('filtered out'); // INFO(6) is above ERROR(3)
 *  c.error('written');    // ERROR(3) passes
 *  console.loglevel = previous;
 *
 *  out.rewind();
 *  console.log(JSON.stringify(out.readAll().toString())); // "written\n"
 *  ```
 *
 *  Example 3 — time a loop and print a table:
 *  ```JavaScript
 *  console.time('loop');
 *  let total = 0;
 *  for (let i = 0; i < 100000; i++) total += i;
 *  console.timeEnd('loop'); // loop: <elapsed>ms
 *  console.log(total);      // 4999950000
 *
 *  console.table([
 *      { name: 'alpha', size: 12 },
 *      { name: 'beta', size: 34 }
 *  ], ['name']);
 *  ```
 *
 *  Notes:
 *
 *  - `width` and `height` query the terminal and throw when the output is
 *    redirected, for example Error 25 "inappropriate ioctl for device" on Linux.
 *  - `moveTo`, `hideCursor`, `showCursor` and `clear` write terminal escape
 *    sequences at PRINT level on POSIX and use the Win32 console API on Windows;
 *    `clear` resets the terminal (ESC c) rather than only clearing the screen.
 *  - The file device appends a `YYYYMMDDHHmmss` stamp to the file name unless the
 *    path contains a `%s` marker; see `add` for the device configuration.
 *
 */
declare module 'console' {
    /**
     * @description loglevel constant, fatal error, the most severe level
     */
    export const FATAL: 0;

    /**
     * @description loglevel constant, alert level
     */
    export const ALERT: 1;

    /**
     * @description loglevel constant, critical error level
     */
    export const CRIT: 2;

    /**
     * @description loglevel constant, error level
     */
    export const ERROR: 3;

    /**
     * @description loglevel constant, warning level
     */
    export const WARN: 4;

    /**
     * @description loglevel constant, notice level
     */
    export const NOTICE: 5;

    /**
     * @description loglevel constant, info level
     */
    export const INFO: 6;

    /**
     * @description loglevel constant, debug level
     */
    export const DEBUG: 7;

    /**
     * @description loglevel for raw output; no newline, not recorded by the file/syslog/event devices
     */
    export const PRINT: 9;

    /**
     * @description loglevel constant, output everything, the default level
     */
    export const NOTSET: 10;

    /**
     * @description Global severity threshold shared by all devices and Console objects
     *
     *      A record is written only when its level is less than or equal to `loglevel`;
     *      the initial value is NOTSET(10), which accepts everything. The filter is
     *      applied before the record reaches any device, in addition to the per-device
     *      `levels` whitelist configured through add/use, so a device cannot restore a
     *      record that was filtered here. Assigning a non-number throws Error 20005.
     *      See the console module for the severity model.
     *
     */
    var loglevel: number;

    /**
     * @description Width of the console terminal in character cells
     *
     *      Queried from the terminal attached to the process (ioctl TIOCGWINSZ on
     *      POSIX, the console screen buffer on Windows); accessing it throws when the
     *      output is not a terminal, for example Error 25 "inappropriate ioctl for
     *      device" when the process is piped. Useful to wrap or truncate output.
     *
     */
    const width: number;

    /**
     * @description Height of the console terminal in character rows
     *
     *      Queried together with `width` from the terminal attached to the process and
     *      throwing under the same conditions; use both to lay out a full-screen
     *      console interface.
     *
     */
    const height: number;

    /**
     * @description Registers an output device by name
     *
     *      Registers one of the supported devices and stops using the built-in console
     *      fallback; up to 10 devices can be registered and adding an 11th throws Error
     *      ERR_INVALID_STATE ("console: Too many items."). `use` is the historical name of the same
     *      operation and `reset` removes every registered device.
     *
     *      The supported names are `"console"` on every platform, `"syslog"` on POSIX,
     *      `"event"` on Windows and `"nslog"` on Darwin; any other name throws Error
     *      ERR_INVALID_STATE ("console: Unknown log type."). Device management is process-wide and
     *      is not available in worker threads (Error 20009, code `ERR_CONSOLE_NOT_AVAILABLE`).
     *
     *      Example:
     *      ```JavaScript
     *      console.add('console');
     *      console.log('written through the registered console device');
     *      console.reset();
     *      ```
     *
     *      @param type device name: "console", "syslog", "event" or "nslog"
     *
     */
    function add(type: string): void;

    /**
     * @description Registers output devices from a configuration object or an array of them
     *
     *      cfg is a device configuration object, or an array whose elements are
     *      registered in order. Each element is a device name string or an object:
     *
     *      - `type` (String): device name, required, one of the names accepted by
     *        `add(String)`; a missing type throws ERR_INVALID_STATE ("console: Missing log
     *        type.");
     *      - `levels` (Array): whitelist of severity levels recorded by this device.
     *        Only the listed numbers are written (PRINT is always accepted) and the
     *        default is all levels; an entry outside 0..NOTSET throws ERR_INVALID_STATE
     *        ("console: too many logger.").
     *      - File device only:
     *        - `path` (String): target file, required; a missing path throws Error
     *          ERR_INVALID_STATE ("console: Missing path."). A `%s` marker in the name is replaced
     *          by a `YYYYMMDDHHmmss` stamp, otherwise the stamp is appended to the
     *          file name;
     *        - `split`: `"day"`, `"hour"`, `"minute"` or a size threshold such as
     *          `"30m"`, `"10k"` or `"1g"`; giving `count` without `split` throws Error
     *          ERR_INVALID_STATE ("console: Missing split mode.");
     *        - `count` (Integer): rotated files to keep, 2 to 128, 128 by default; a
     *          value outside the range throws ERR_INVALID_STATE ("console: Count must
     *          between 2 to 128.").
     *
     *      The example records only ERROR records to the console device:
     *      ```JavaScript
     *      console.add({ type: 'console', levels: [console.ERROR] });
     *      console.error('recorded');
     *      console.reset();
     *      ```
     *
     *      The file device writes timestamped lines asynchronously, so queued records
     *      may be lost if the program calls `reset` immediately; see the console module
     *      for the device model.
     *
     *      @param cfg device configuration object or array of them
     *
     */
    function add(cfg: FIBJS.GeneralObject | any[]): void;

    /**
     * @description Registers an output device by name; historical alias of add
     *
     *      Behaves exactly like `add(String type)`, including the supported device
     *      names, the 10-device limit and the ERR_INVALID_STATE failures. `use` and `add` are
     *      separate function objects with identical behavior, kept for compatibility
     *      with older fibjs code.
     *
     *      Example:
     *      ```JavaScript
     *      console.use('console');
     *      console.log('written through the registered console device');
     *      console.reset();
     *      ```
     *
     *      @param type device name: "console", "syslog", "event" or "nslog"
     *
     */
    function use(type: string): void;

    /**
     * @description Registers output devices from a configuration object or array; alias of add
     *
     *      Behaves exactly like `add(Object|Array cfg)`, including the file device
     *      configuration (`path`, `split`, `count`), the per-device `levels` whitelist
     *      and the ERR_INVALID_STATE validation failures; see `add` for the full option list.
     *
     *      Example:
     *      ```JavaScript
     *      console.use({ type: 'console', levels: [console.ERROR] });
     *      console.error('recorded');
     *      console.reset();
     *      ```
     *
     *      @param cfg device configuration object or array of them
     *
     */
    function use(cfg: FIBJS.GeneralObject | any[]): void;

    /**
     * @description Removes every registered device and restores the built-in console output
     *
     *      Stops the devices previously registered with add/use and deletes them;
     *      records still queued on an asynchronous device (file, syslog, event) may be
     *      dropped, so a caller that needs them must let the device write first. Device
     *      management is process-wide and is not available in worker threads (Error
     *      20009, code `ERR_CONSOLE_NOT_AVAILABLE`).
     *
     */
    function reset(): void;

    /**
     * @description Writes a record at INFO level
     *
     *      Records a general message and writes it to stdout, because INFO(6) is above
     *      the WARN error threshold. A leading string argument is a printf-like
     *      template: only `%s`, `%d`, `%j` and `%%` are substituted, other specifiers
     *      stay literal and their values are appended at the end, space separated;
     *      objects are rendered by the inspection formatter. The global `loglevel`
     *      filters the record. Level INFO(6), same as `info`.
     *
     *      Example:
     *      ```JavaScript
     *      console.log('%s has %d items', 'cart', 3); // cart has 3 items
     *      console.log('value:', 42);                 // value: 42
     *      ```
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function log(...args: any[]): void;

    /**
     * @description Writes a record at DEBUG level
     *
     *      The lowest standard level, useful when `loglevel` is raised to DEBUG to trace
     *      execution. The record goes to stdout and accepts the same printf-like
     *      template as `log`. Level DEBUG(7).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function debug(...args: any[]): void;

    /**
     * @description Writes a record at INFO level, same as log
     *
     *      Records a general message and writes it to stdout. Identical to `log`. Level INFO(6).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function info(...args: any[]): void;

    /**
     * @description Writes a record at NOTICE level
     *
     *      Records a normal but significant message; less severe than WARN and more
     *      important than INFO. Written to stdout and filtered by `loglevel`. Level
     *      NOTICE(5); this is an extension of the console object.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function notice(...args: any[]): void;

    /**
     * @description Writes a record at WARN level
     *
     *      Records a warning and writes it to stderr, because WARN(4) is one of the
     *      error levels. Level WARN(4).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function warn(...args: any[]): void;

    /**
     * @description Writes a record at WARN level, same as warn
     *
     *      Records a warning and writes it to stderr. Identical to `warn`, kept as a
     *      separate name for code that reads better with the long form.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function warning(...args: any[]): void;

    /**
     * @description Writes a record at ERROR level
     *
     *      Records an error and writes it to stderr. fibjs reports its own runtime
     *      errors through the same level, so system error messages may appear among the
     *      application ones. Level ERROR(3).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function error(...args: any[]): void;

    /**
     * @description Writes a record at CRIT level, same as critical
     *
     *      Records a critical condition and writes it to stderr. Level CRIT(2), below
     *      ERROR in number and therefore more severe.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function crit(...args: any[]): void;

    /**
     * @description Writes a record at CRIT level
     *
     *      Records a critical condition and writes it to stderr; identical to `crit`.
     *      Level CRIT(2).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function critical(...args: any[]): void;

    /**
     * @description Writes a record at ALERT level
     *
     *      Records the most severe condition at ALERT(1) and writes it to stderr; it is
     *      the highest severity level, meant for conditions that need immediate action.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function alert(...args: any[]): void;

    /**
     * @description Writes a call stack at WARN level
     *
     *      Formats the optional arguments like `log`, prefixes the text with `Trace: `
     *      and appends the current call stack, then writes the whole record to stderr at
     *      WARN(4) level through the logging system.
     *
     *      Example:
     *      ```JavaScript
     *      function inner() {
     *          console.trace('at inner');
     *      }
     *      inner(); // Trace: at inner, followed by the stack frames
     *      ```
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function trace(...args: any[]): void;

    /**
     * @description Renders a value with util.inspect and writes it at INFO level
     *
     *      The value is rendered by util.inspect and written as a single record to
     *      stdout; options are the inspect options: `colors` (default true, ANSI is
     *      emitted when the terminal supports color), `depth` (default 2, null means
     *      unlimited), `table` (render an array of records as a table), `fields`,
     *      `encode_string`, `maxArrayLength` (default 100) and `maxStringLength`
     *      (default 10000). Unknown options are ignored. The rendering delegates to
     *      util.inspect, so keys and strings are
     *      quoted and the layout follows it.
     *
     *      Example:
     *      ```JavaScript
     *      console.dir([{ a: 1 }, { a: 2 }], { colors: false, table: true });
     *      ```
     *
     *      @param obj specifies the object to process
     *      @param options specifies the format control options
     *
     */
    function dir(obj: any, options?: {
        colors?: boolean;
        depth?: number | null;
        table?: boolean;
        encode_string?: boolean;
        maxArrayLength?: number;
        maxStringLength?: number;
        fields?: string[];
    }): void;

    /**
     * @description Renders records as a text table at INFO level
     *
     *      An object is rendered as an `(index)`/`Values` table of its properties, an
     *      array of primitives as an `(index)`/`Values` table and an array of records
     *      with one column per record key; a key missing from a record leaves an empty
     *      cell. The table is written to stdout and filtered by `loglevel`; a
     *      ConsoleObject instance writes the same table to its own stdout object.
     *
     *      Example:
     *      ```JavaScript
     *      console.table([{ name: 'alpha', size: 12 }]);
     *      ```
     *
     *      @param obj the object to display
     *
     */
    function table(obj: any): void;

    /**
     * @description Renders records as a text table with selected columns
     *
     *      Same as `table(Value obj)`, but only the columns listed in `fields` are
     *      shown, in that order; the `(index)` column is always kept and a missing
     *      field leaves its cell empty.
     *
     *      @param obj the object to display
     *      @param fields the fields to display
     *
     */
    function table(obj: any, fields: string[]): void;

    /**
     * @description Writes raw text without a newline and without logging metadata
     *
     *      Values are formatted like `log`, but the result is written at PRINT(9): a
     *      newline is never appended and the file, syslog and event devices do not
     *      record it. A `loglevel` below 9 suppresses the output. Consecutive calls join
     *      on the same line; finish the line with `log()` or a literal newline.
     *
     *      Example:
     *      ```JavaScript
     *      console.print('building');
     *      console.print('...');
     *      console.log(); // end the line
     *      ```
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    function print(...args: any[]): void;

    /**
     * @description Moves the terminal cursor to a 1-based position
     *
     *      Writes the ANSI sequence ESC[row;colH on POSIX and uses the Win32 console
     *      API on Windows. `row` and `column` must be at least 1, otherwise Error 20004
     *      ("Invalid argument.") is thrown. The sequence is written at PRINT level, so
     *      it is suppressed together with print when `loglevel` is below 9.
     *
     *      @param row the new cursor row, starting at 1
     *      @param column the new cursor column, starting at 1
     *
     */
    function moveTo(row: number, column: number): void;

    /**
     * @description Hides the terminal cursor
     *
     *      Writes the ANSI sequence ESC[?25l on POSIX and hides the console cursor on
     *      Windows; the sequence is written at PRINT level and is suppressed when
     *      `loglevel` is below 9. Use it before updating a status line in place and
     *      restore it with showCursor.
     *
     */
    function hideCursor(): void;

    /**
     * @description Shows the terminal cursor again
     *
     *      Writes the ANSI sequence ESC[?25h on POSIX and restores the console cursor
     *      on Windows; the counterpart of hideCursor, written at PRINT level.
     *
     */
    function showCursor(): void;

    /**
     * @description Clears the terminal
     *
     *      On POSIX this writes the ESC c reset sequence, which clears the screen and
     *      resets the terminal state; on Windows it fills the console screen buffer
     *      with spaces. It is written at PRINT level, so a `loglevel` below 9
     *      suppresses it as well.
     *
     */
    function clear(): void;

    /**
     * @description Reads a line from the standard input, printing an optional prompt
     *
     *      On a terminal the prompt is printed and the line is read with line editing
     *      and history enabled; when the standard input is redirected, the prompt is
     *      written to the standard input stream and at most 1023 bytes are read, with
     *      the trailing newline stripped. Pending device records are flushed before
     *      reading. The call is asynchronous: without a callback the current fiber is
     *      suspended until the line arrives; `readLineSync` is an alias of the same
     *      function, `readLineAsync` takes a callback and `console.promises.readLine`
     *      returns a promise. A read failure throws the underlying system error.
     *
     *      @param msg prompt message
     *      @return returns the line entered by the user, without the newline
     *
     */
    function readLine(msg?: string): string;

    function readLine(callback: (err: Error | undefined | null, retVal: string)=>any): void;

    function readLine(msg: string, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    /**
     * @description Reads a line from the standard input, printing an optional prompt
     *
     *      On a terminal the prompt is printed and the line is read with line editing
     *      and history enabled; when the standard input is redirected, the prompt is
     *      written to the standard input stream and at most 1023 bytes are read, with
     *      the trailing newline stripped. Pending device records are flushed before
     *      reading. The call is asynchronous: without a callback the current fiber is
     *      suspended until the line arrives; `readLineSync` is an alias of the same
     *      function, `readLineAsync` takes a callback and `console.promises.readLine`
     *      returns a promise. A read failure throws the underlying system error.
     *
     *      @param msg prompt message
     *      @return returns the line entered by the user, without the newline
     *
     */
    function readLineSync(msg?: string): string;

    /**
     * @description Reads a line from the standard input, printing an optional prompt
     *
     *      On a terminal the prompt is printed and the line is read with line editing
     *      and history enabled; when the standard input is redirected, the prompt is
     *      written to the standard input stream and at most 1023 bytes are read, with
     *      the trailing newline stripped. Pending device records are flushed before
     *      reading. The call is asynchronous: without a callback the current fiber is
     *      suspended until the line arrives; `readLineSync` is an alias of the same
     *      function, `readLineAsync` takes a callback and `console.promises.readLine`
     *      returns a promise. A read failure throws the underlying system error.
     *
     *      @param msg prompt message
     *      @return returns the line entered by the user, without the newline
     *
     */
    function readLineAsync(msg?: string): Promise<string>;

    /**
     * @description Reads a password from the standard input without echoing it
     *
     *      Like readLine, but on a terminal the typed characters are not echoed and no
     *      history entry is added; when the input is redirected the two functions
     *      behave the same. Pending device records are flushed before reading, and the
     *      returned line has no trailing newline.
     *
     *      @param msg prompt message
     *      @return returns the password entered by the user
     *
     */
    function getpass(msg?: string): string;

    function getpass(callback: (err: Error | undefined | null, retVal: string)=>any): void;

    function getpass(msg: string, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    /**
     * @description Reads a password from the standard input without echoing it
     *
     *      Like readLine, but on a terminal the typed characters are not echoed and no
     *      history entry is added; when the input is redirected the two functions
     *      behave the same. Pending device records are flushed before reading, and the
     *      returned line has no trailing newline.
     *
     *      @param msg prompt message
     *      @return returns the password entered by the user
     *
     */
    function getpassSync(msg?: string): string;

    /**
     * @description Reads a password from the standard input without echoing it
     *
     *      Like readLine, but on a terminal the typed characters are not echoed and no
     *      history entry is added; when the input is redirected the two functions
     *      behave the same. Pending device records are flushed before reading, and the
     *      returned line has no trailing newline.
     *
     *      @param msg prompt message
     *      @return returns the password entered by the user
     *
     */
    function getpassAsync(msg?: string): Promise<string>;

    /**
     * @description Starts or restarts a timer under a label
     *
     *      Stores the current time under `label` in a process-wide map shared by all
     *      isolates; starting an existing label silently restarts it and no warning is
     *      printed. The default label is
     *      `"time"`. `timeElapse` samples the timer and
     *      `timeEnd` stops it; both print `label: <elapsed>ms` at INFO level.
     *
     *      Example:
     *      ```JavaScript
     *      console.time('work');
     *      let sum = 0;
     *      for (let i = 0; i < 100000; i++) sum += i;
     *      console.timeEnd('work'); // work: <elapsed>ms
     *      ```
     *
     *      @param label the timer label, defaults to "time"
     *
     */
    function time(label?: string): void;

    /**
     * @description Prints the value of a timer without stopping it
     *
     *      Outputs `label: <elapsed>ms` at INFO level on stdout, with up to 10
     *      significant digits; the timer keeps running, so it can be sampled repeatedly
     *      before timeEnd. A label that was never started is treated as zero, so the
     *      printed value is huge instead of an error or warning.
     *
     *      Example:
     *      ```JavaScript
     *      console.time('phase');
     *      console.timeElapse('phase'); // phase: <elapsed>ms
     *      console.timeEnd('phase');    // phase: <elapsed>ms
     *      ```
     *
     *      @param label the timer label, defaults to "time"
     *
     */
    function timeElapse(label?: string): void;

    /**
     * @description Stops a timer and prints its final value
     *
     *      Outputs `label: <elapsed>ms` at INFO level on stdout and removes the label,
     *      so `time` can start it again afterwards. Stopping a label that was never
     *      started measures from zero and prints a huge value; no warning is emitted.
     *
     *      Example:
     *      ```JavaScript
     *      console.time('load');
     *      let data = 0;
     *      for (let i = 0; i < 1000; i++) data += i;
     *      console.timeEnd('load'); // load: <elapsed>ms
     *      ```
     *
     *      @param label the timer label, defaults to "time"
     *
     */
    function timeEnd(label?: string): void;

    /**
     * @description Prints the value of a timer without stopping it, plus extra data
     *
     *      Same as `timeElapse`, with the remaining arguments appended to the line; the
     *      timer keeps running, so it can be sampled repeatedly before `timeEnd`. This is
     *      the Node.js `console.timeLog` name for the fibjs `timeElapse` behaviour, and it
     *      shares the process-wide timer table with `time`/`timeEnd`.
     *
     *      Example — sample a running timer with context:
     *      ```JavaScript
     *      console.time('import');
     *      console.timeLog('import', 'phase 1'); // import: <elapsed>ms phase 1
     *      console.timeEnd('import');
     *      ```
     *
     *      @param label the timer label, defaults to "time"
     *      @param args additional values printed after the elapsed time
     *
     */
    function timeLog(label?: string, ...args: any[]): void;

    /**
     * @description Increments the counter under a label and prints it
     *
     *      Stores the count in the process-wide table shared with `countReset` and writes
     *      `label: <count>` at INFO level. The default label is `"default"`. Unlike the
     *      timers of a `Console` instance, this table is shared by every caller in the
     *      process, matching the module-level timer behaviour.
     *
     *      Example — count the occurrences of a branch:
     *      ```JavaScript
     *      console.count('items'); // items: 1
     *      console.count('items'); // items: 2
     *      ```
     *
     *      @param label the counter label, defaults to "default"
     *
     */
    function count(label?: string): void;

    /**
     * @description Resets the counter under a label
     *
     *      Removes the process-wide counter, so the next `count` with the same label
     *      prints 1. Resetting an unknown label prints a warning at WARN level, matching
     *      Node.js.
     *
     *      Example — restart a counter:
     *      ```JavaScript
     *      console.count('items'); // items: 1
     *      console.countReset('items');
     *      console.count('items'); // items: 1
     *      ```
     *
     *      @param label the counter label, defaults to "default"
     *
     */
    function countReset(label?: string): void;

    /**
     * @description Increases the indentation and prints the arguments
     *
     *      Outputs the arguments at INFO level and adds two columns to the indentation of
     *      every following line, which lasts until the matching `groupEnd`. The indentation
     *      is process-wide, like the module-level timers.
     *
     *      Example — indent a block of output:
     *      ```JavaScript
     *      console.group('request');
     *      console.log('path: /');
     *      console.groupEnd();
     *      ```
     *
     *      @param args the values printed as the group heading
     *
     */
    function group(...args: any[]): void;

    /**
     * @description Increases the indentation without collapsing the group
     *
     *      Identical to `group`: fibjs has no collapsible console, so the two members
     *      behave the same.
     *
     *      @param args the values printed as the group heading
     *
     */
    function groupCollapsed(...args: any[]): void;

    /**
     * @description Decreases the indentation by one level
     *
     *      The counterpart of `group`/`groupCollapsed`; at indentation zero the call does
     *      nothing. Node.js prints a warning in that case, which this implementation does
     *      not.
     *
     */
    function groupEnd(): void;

    /**
     * @description The assert module, which throws on a falsy value
     *
     *      `console.assert` is the assert module itself: `console.assert ===
     *      require('assert')` is true. Calling it with a falsy first argument throws an
     *      AssertionError whose message is the second argument, while a truthy value
     *      returns undefined. Use `assert.ok`, `assert.equal` and friends for richer checks.
     *
     *      Example:
     *      ```JavaScript
     *      try {
     *          console.assert(1 === 2, 'one is not two');
     *      } catch (e) {
     *          console.log('caught:', e.message); // caught: one is not two
     *      }
     *      ```
     *
     */
    const assert: typeof import ('assert');

    /**
     * @description The ConsoleObject constructor, exposed as console.Console
     *
     *      `console.Console` is the ConsoleObject class; `new console.Console(...)`
     *      creates a logger writing to explicit streams, while ConsoleObject is not
     *      available as a global name. See ConsoleObject for the construction forms and
     *      the stream behavior.
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const c = new console.Console(out, out);
     *
     *      c.log('captured');
     *
     *      out.rewind();
     *      console.log(out.readAll().toString().trim()); // captured
     *      ```
     *
     */
    const Console: typeof Class_ConsoleObject;

    type Console = Class_ConsoleObject;

}

