/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * @description Console-like logger bound to a pair of writable objects
 *
 *  A ConsoleObject writes log records to two writable objects: the stdout object
 *  receives INFO and PRINT records, the stderr object receives WARN, ERROR, CRIT,
 *  ALERT and `trace` records. The class is exposed as `console.Console` (there is no
 *  global `ConsoleObject`) and is also the type returned by `util.debuglog` and
 *  `util.debug`, which binds the same methods to the process-wide logging system
 *  with a section prefix instead of explicit streams.
 *
 *  Concepts:
 *
 *  - **Per-instance streams and timers**: the streams are captured when the object
 *    is created; `time`, `timeElapse` and `timeEnd` keep their timers per instance,
 *    so they are independent of the console module timers and of other instances.
 *  - **Writable objects**: a stream is anything with a `write(text)` method, not
 *    necessarily an io stream. The formatted record and a trailing newline are
 *    passed to write() synchronously and its return value is ignored.
 *  - **Filtering**: the global `console.loglevel` applies to every instance. For a
 *    debug logger the section must additionally be listed in NODE_DEBUG for INFO
 *    and DEBUG records; WARN and above are written even when the section is
 *    disabled, while disabled levels are dropped.
 *  - **Members that do not exist**: there is no `print`, `assert` or `dirxml` on this
 *    object; `operator(...)` makes the object callable as a debug logger. `count`,
 *    `countReset`, `timeLog`, `group`, `groupCollapsed` and `groupEnd` are provided, and
 *    their counters/indentation belong to the instance (the module-level `console` keeps
 *    its own, process-wide, table).
 *
 *  Obtained from:
 *
 *  - `new console.Console()` — writes through the global logging devices, prefixed
 *    with `"<pid>: "`;
 *  - `new console.Console(out)` — one writable object for both streams;
 *  - `new console.Console(out, err)` — separate stdout and stderr objects;
 *  - `new console.Console({ "stdout": out, "stderr": err })` — options form, `out`
 *    is required and `err` defaults to it;
 *  - `util.debuglog(section)` / `util.debug(section)` — conditional debug logger
 *    selected by the NODE_DEBUG environment variable.
 *
 *  Example 1 — capture stdout and stderr separately:
 *  ```JavaScript
 *  const io = require('io');
 *  const out = new io.MemoryStream();
 *  const err = new io.MemoryStream();
 *  const c = new console.Console(out, err);
 *
 *  c.log('to stdout');
 *  c.error('to stderr');
 *
 *  out.rewind();
 *  err.rewind();
 *  console.log(out.readAll().toString().trim()); // to stdout
 *  console.log(err.readAll().toString().trim()); // to stderr
 *  ```
 *
 *  Example 2 — options form with a plain writable object:
 *  ```JavaScript
 *  let captured = '';
 *  const c = new console.Console({
 *      stdout: { write: (text) => { captured += text; } }
 *  });
 *  c.log('custom sink');
 *  console.log(JSON.stringify(captured)); // "custom sink\n"
 *  ```
 *
 *  Example 3 — sample a per-instance timer:
 *  ```JavaScript
 *  const io = require('io');
 *  const out = new io.MemoryStream();
 *  const c = new console.Console(out, out);
 *
 *  c.time('work');
 *  let sum = 0;
 *  for (let i = 0; i < 100000; i++) sum += i;
 *  c.timeEnd('work');
 *
 *  out.rewind();
 *  console.log(out.readAll().toString().startsWith('work: ')); // true
 *  ```
 *
 */
declare class Class_ConsoleObject extends Class_object {
    /**
     * @description Creates a logger that writes through the global logging devices
     *
     *      The instance has no stream of its own: every record goes to the devices
     *      configured with console.add/use (the built-in console device by default) and
     *      is prefixed with `"<pid>: "`. Use the two-argument form to write to explicit
     *      streams instead.
     *
     */
    constructor();

    /**
     * @description Creates a logger bound to writable objects
     *
     *      `out` must be a writable object, that is any object with a `write()` method
     *      such as an io stream; when `err` is omitted, null or undefined it defaults
     *      to `out`, otherwise it must be writable too. When the single argument is an
     *      object without a `write()` method it is read as an options object with
     *      `stdout` and `stderr` properties, where `stdout` is required and `stderr`
     *      defaults to `out`. Invalid arguments throw ERR_INVALID_STATE, for example
     *      "ConsoleObject: stdout must have a write() method." or "ConsoleObject:
     *      options.stdout is required.". Each record is the formatted text plus a
     *      newline, written synchronously; the global logging system is not used.
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const c = new console.Console({ stdout: out });
     *
     *      c.log('captured');
     *
     *      out.rewind();
     *      console.log(JSON.stringify(out.readAll().toString())); // "captured\n"
     *      ```
     *
     *      @param out writable object for INFO and PRINT records, or an options object
     *      @param err writable object for WARN and above; defaults to out
     *
     */
    constructor(out: any, err?: any);

    /**
     * @description Section name of a debug logger; empty for a stream console
     *
     *      Set when the object comes from `util.debuglog(section)` or
     *      `util.debug(section)` and empty for a console.Console instance created with
     *      streams. Together with the process id it forms the record prefix
     *      (`SECTION pid: `), shown in upper case, that the debug logger adds when it
     *      writes to the global devices.
     *
     *      Example:
     *      ```JavaScript
     *      const util = require('util');
     *      const log = util.debuglog('myapp');
     *      console.log(log.section); // myapp
     *      ```
     *
     */
    readonly section: string;

    /**
     * @description Whether a debug logger is enabled by the NODE_DEBUG environment variable
     *
     *      A section is enabled when it appears, case-insensitively, as a
     *      comma-separated entry of NODE_DEBUG; the value is re-checked for every
     *      record and is always true for a stream console with an empty section. When
     *      the section is disabled INFO and DEBUG records are dropped while WARN and
     *      above are still written.
     *
     *      Example:
     *      ```JavaScript
     *      const util = require('util');
     *      console.log(util.debuglog('myapp').enabled); // false unless NODE_DEBUG=myapp
     *      ```
     *
     */
    readonly enabled: boolean;

    /**
     * @description Writes an INFO record to the stdout object
     *
     *      The record is the formatted text plus a newline, written synchronously to
     *      the stdout object given to the constructor; the global console.loglevel can
     *      filter it. A leading string argument is a printf-like template where only
     *      `%s`, `%d`, `%j` and `%%` are substituted; other specifiers stay literal and
     *      their values are appended at the end. Level INFO(6).
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const c = new console.Console(out, out);
     *
     *      c.log('value = %d', 42);
     *
     *      out.rewind();
     *      console.log(JSON.stringify(out.readAll().toString())); // "value = 42\n"
     *      ```
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    log(...args: any[]): void;

    /**
     * @description Writes a DEBUG record to the stdout object
     *
     *      The lowest standard level, useful when console.loglevel is raised to DEBUG
     *      to trace execution; a disabled debug logger drops this level. The record
     *      goes to the stdout object and accepts the same printf-like template as
     *      `log`. Level DEBUG(7).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    debug(...args: any[]): void;

    /**
     * @description Writes an INFO record to the stdout object, same as log
     *
     *      Identical to `log`. Level
     *      INFO(6).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    info(...args: any[]): void;

    /**
     * @description Writes a NOTICE record to the stdout object
     *
     *      Records a normal but significant message; less severe than WARN and more
     *      important than INFO. Level NOTICE(5); this is an extension.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    notice(...args: any[]): void;

    /**
     * @description Writes a WARN record to the stderr object
     *
     *      Warning messages go to the stderr writable object because WARN(4) is one of
     *      the error levels; for a debug logger the section prefix is added. Accepts
     *      the printf-like template of `log`.
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const err = new io.MemoryStream();
     *      const c = new console.Console(out, err);
     *
     *      c.warn('disk %d%% full', 91);
     *
     *      err.rewind();
     *      console.log(err.readAll().toString().trim()); // disk 91% full
     *      ```
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    warn(...args: any[]): void;

    /**
     * @description Writes a WARN record to the stderr object, same as warn
     *
     *      Identical to `warn`; kept as a separate name for code that reads better
     *      with the long form.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    warning(...args: any[]): void;

    /**
     * @description Writes an ERROR record to the stderr object
     *
     *      Records an error and writes it to the stderr object; for a debug logger the
     *      section prefix is added. Level ERROR(3).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    error(...args: any[]): void;

    /**
     * @description Writes a CRIT record to the stderr object, same as critical
     *
     *      Records a critical condition and writes it to the stderr object. Level
     *      CRIT(2), below ERROR in number and therefore more severe.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    crit(...args: any[]): void;

    /**
     * @description Writes a CRIT record to the stderr object
     *
     *      Records a critical condition and writes it to the stderr object; identical
     *      to `crit`. Level CRIT(2).
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    critical(...args: any[]): void;

    /**
     * @description Writes an ALERT record to the stderr object
     *
     *      Records the most severe condition at ALERT(1); it is the highest severity
     *      level, meant for conditions that need immediate action.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    alert(...args: any[]): void;

    /**
     * @description Writes a call stack at WARN level to the stderr object
     *
     *      Formats the optional arguments like `log`, prefixes the text with `Trace: `
     *      and appends the current call stack, then writes the whole record to the
     *      stderr object at WARN(4) level.
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    trace(...args: any[]): void;

    /**
     * @description Renders a value with util.inspect and writes it to the stdout object
     *
     *      Like console.dir, but the record goes to this instance's stdout object
     *      instead of the global devices. options are the util.inspect options
     *      (`colors`, `depth`, `table`, `fields`, `encode_string`, `maxArrayLength`,
     *      `maxStringLength`); see console.dir for the defaults.
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const c = new console.Console(out, out);
     *
     *      c.dir({ a: 1 }, { colors: false });
     *
     *      out.rewind();
     *      console.log(out.readAll().toString().includes('"a": 1')); // true
     *      ```
     *
     *      @param obj specifies the object to process
     *      @param options specifies the format control options
     *
     */
    dir(obj: any, options?: {
        colors?: boolean;
        depth?: number | null;
        table?: boolean;
        encode_string?: boolean;
        maxArrayLength?: number;
        maxStringLength?: number;
        fields?: string[];
    }): void;

    /**
     * @description Renders records as a text table on the stdout object
     *
     *      An object is rendered as an `(index)`/`Values` table of its properties, an
     *      array of primitives as an `(index)`/`Values` table and an array of records
     *      with one column per key; a key missing from a record leaves an empty cell.
     *      The table goes to the stdout object instead of the global devices.
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const c = new console.Console(out, out);
     *
     *      c.table([{ name: 'alpha', size: 12 }]);
     *
     *      out.rewind();
     *      console.log(out.readAll().toString().includes('alpha')); // true
     *      ```
     *
     *      @param obj the object to display
     *
     */
    table(obj: any): void;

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
    table(obj: any, fields: string[]): void;

    /**
     * @description Starts or restarts a timer under a label, scoped to this instance
     *
     *      Timers are stored per ConsoleObject, so they are independent of the timers of
     *      the console module and of other instances. Starting an existing label
     *      silently restarts it; the default label is `"time"` and the measurements are
     *      printed by timeElapse/timeEnd as `label: <elapsed>ms` at INFO level.
     *
     *      @param label the timer label, defaults to "time"
     *
     */
    time(label?: string): void;

    /**
     * @description Prints the value of an instance timer without stopping it
     *
     *      Outputs `label: <elapsed>ms` at INFO level to the stdout object; the timer
     *      keeps running, so it can be sampled repeatedly before timeEnd. A label that
     *      was never started is treated as zero and prints a huge value instead of
     *      throwing.
     *
     *      @param label the timer label, defaults to "time"
     *
     */
    timeElapse(label?: string): void;

    /**
     * @description Stops an instance timer and writes its final value
     *
     *      Outputs `label: <elapsed>ms` at INFO level to the stdout object and removes
     *      the timer from the instance. An unknown label measures from zero and prints
     *      a huge value without warning.
     *
     *      @param label the timer label, defaults to "time"
     *
     */
    timeEnd(label?: string): void;

    /**
     * @description Prints the value of an instance timer without stopping it, plus extra data
     *
     *      Same as `timeElapse`, with the remaining arguments appended to the line: the
     *      timer keeps running, so it can be sampled repeatedly before `timeEnd`. This is
     *      the Node.js `console.timeLog` name for the fibjs `timeElapse` behaviour.
     *
     *      Example — sample a running timer with context:
     *      ```JavaScript
     *      const { Console } = require('console');
     *
     *      const c = new Console(process.stdout);
     *      c.time('import');
     *      c.timeLog('import', 'phase 1'); // import: <elapsed>ms phase 1
     *      c.timeEnd('import');
     *      ```
     *
     *      @param label the timer label, defaults to "time"
     *      @param args additional values printed after the elapsed time
     *
     */
    timeLog(label?: string, ...args: any[]): void;

    /**
     * @description Increments the counter under a label and prints it
     *
     *      Stores the count on the instance, so two Console objects keep separate
     *      counters, and writes `label: <count>` at INFO level. The default label is
     *      `"default"`.
     *
     *      Example — count the occurrences of a branch:
     *      ```JavaScript
     *      const { Console } = require('console');
     *
     *      const c = new Console(process.stdout);
     *      c.count('items'); // items: 1
     *      c.count('items'); // items: 2
     *      ```
     *
     *      @param label the counter label, defaults to "default"
     *
     */
    count(label?: string): void;

    /**
     * @description Resets the counter under a label
     *
     *      Removes the instance counter, so the next `count` with the same label prints
     *      1. Resetting an unknown label prints a warning at WARN level, matching Node.js.
     *
     *      Example — restart a counter:
     *      ```JavaScript
     *      const { Console } = require('console');
     *
     *      const c = new Console(process.stdout);
     *      c.count('items'); // items: 1
     *      c.countReset('items');
     *      c.count('items'); // items: 1
     *      ```
     *
     *      @param label the counter label, defaults to "default"
     *
     */
    countReset(label?: string): void;

    /**
     * @description Increases the indentation and prints the arguments
     *
     *      Outputs the arguments at INFO level and adds two columns to the indentation of
     *      every following line, which lasts until the matching `groupEnd`. The indentation
     *      state belongs to the instance, so two Console objects do not share it.
     *
     *      Example — indent a block of output:
     *      ```JavaScript
     *      const { Console } = require('console');
     *
     *      const c = new Console(process.stdout);
     *      c.group('request');
     *      c.log('path: /');
     *      c.groupEnd();
     *      ```
     *
     *      @param args the values printed as the group heading
     *
     */
    group(...args: any[]): void;

    /**
     * @description Increases the indentation without collapsing the group
     *
     *      Identical to `group`: fibjs has no collapsible console, so the two members
     *      behave the same.
     *
     *      @param args the values printed as the group heading
     *
     */
    groupCollapsed(...args: any[]): void;

    /**
     * @description Decreases the indentation by one level
     *
     *      The counterpart of `group`/`groupCollapsed`; at indentation zero the call does
     *      nothing. Node.js prints a warning in that case, which this implementation does
     *      not.
     *
     */
    groupEnd(): void;

}


declare interface Class_ConsoleObject {
    /**
     * @description Callable form of this object; logs at DEBUG level like debug
     *
     *      Calling the object itself, `logger('message')` or `logger('%s', value)`, is
     *      equivalent to `debug(...)`: the record is written at DEBUG(7) and filtered
     *      by the global loglevel. `util.debuglog(section)` returns such a callable
     *      logger.
     *
     *      Example:
     *      ```JavaScript
     *      const io = require('io');
     *      const out = new io.MemoryStream();
     *      const c = new console.Console(out, out);
     *
     *      c('called as a function');
     *
     *      out.rewind();
     *      console.log(out.readAll().toString().trim()); // called as a function
     *      ```
     *
     *      @param args optional argument list
     *      When the first argument is a string it is used as the format template, see
     *      util.format; every other value is printed as-is.
     *
     */
    (...args: any[]): void;
}

