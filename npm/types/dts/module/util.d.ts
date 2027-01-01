/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/TextDecoder.d.ts" />
/// <reference path="../interface/TextEncoder.d.ts" />
/// <reference path="../module/types.d.ts" />
/// <reference path="../module/colors.d.ts" />
/// <reference path="../interface/ConsoleObject.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/**
 * @description Utility helpers for formatting, inspecting, type checks, async wrappers and collections
 *
 * The module groups several families of helpers:
 *
 * - Formatting and inspection: `format`, `formatWithOptions`, `inspect`, `styleText`,
 *   `getStringWidth`, `stripVTControlCharacters`
 * - Async wrappers: `sync`, `promisify`, `callbackify`
 * - Type and value checks: the `is*` family, `isEmpty`, `isDeepEqual`,
 *   `isDeepStrictEqual` and the `types` object
 * - Objects and arrays: `clone`, `deepFreeze`, `extend`/`_extend`, `pick`, `omit`, `has`,
 *   `keys`, `values`, `first`, `last`, `unique`, `union`, `intersection`, `flatten`,
 *   `without`, `difference`, `each`, `map`, `reduce`
 * - Diagnostics and loading: `debuglog`/`debug`, `deprecate`, `buildInfo`, `compile`,
 *   `parseArgs`, `parseEnv`, `stripTypeScript`, `inherits`
 * - Re-exports: `TextDecoder`, `TextEncoder`, `types`, `colors`
 *
 * Concepts:
 * - Formatting: `format` converts only `%s`, `%d`, `%j` and `%%`. Other specifiers
 *   (`%i`, `%f`, `%o`, `%O`, `%c`) are kept literally and their argument is appended at
 *   the end as an extra value. `%s` uses String(), `%d` truncates the string form with
 *   atoi(), and `%j` renders through the inspection formatter below.
 * - Inspection: values are rendered with a JSON-like formatter; the defaults are depth
 *   2, 100 array items and 10000 string characters. `depth: null` means unlimited, and
 *   a negative `maxArrayLength`/`maxStringLength` shortens the output. Pass
 *   `{ "table": true, "fields": [...] }` to render an array of records as a table.
 *   `colors` defaults to true and emits ANSI codes when the terminal supports color.
 * - Async contract: fibjs APIs are synchronous-first and most also take a trailing
 *   error-first callback. `sync` blocks the current fiber until a callback or promise
 *   completes, `promisify` returns a promise-returning function and `callbackify`
 *   returns a callback-taking function. Wrapping the same function twice returns the
 *   same wrapper, and the three wrappers recognize each other's results.
 * - Deep equality: `isDeepEqual` is loose, `isDeepStrictEqual` is strict; dates and
 *   regular expressions are compared by content and fibjs native objects through their
 *   own `equals`. NaN compares unequal, 0 and -0 compare equal and prototypes are not
 *   part of the comparison.
 * - Surface notes: `parseArgs` is a command-line tokenizer; `sync`, `compile`,
 *   `buildInfo`, `getStringWidth`, `isEmpty`, `clone`, `deepFreeze` and the collection
 *   helpers are module extensions; `deprecate` is a no-op and `promisify.custom` is not
 *   supported.
 * - System error codes: `getSystemErrorName`, `getSystemErrorMessage` and
 *   `getSystemErrorMap` translate the negative errno values that fibjs reports in
 *   `err.errno` (and that libuv defines) into the standard name and text, for
 *   example -2 to `'ENOENT'` and `'no such file or directory'`. The map covers every
 *   entry of the bundled libuv errno table plus the three POSIX codes that list omits
 *   (85 entries in this build, including the `EAI_*` resolver codes such as -3008
 *   `EAI_NONAME`), which is a superset of the errno names exported by
 *   `os.constants`. Only negative integers are accepted;
 *   zero and positive values are rejected with a RangeError carrying
 *   `code: 'ERR_OUT_OF_RANGE'`, and the names/messages come from the same table that
 *   `err.code` is built from, so a round trip through the map always agrees with the
 *   error an operation reported.
 *
 * Import:
 * ```JavaScript
 * const util = require('util');
 * ```
 *
 * Example 1 — quick type checks:
 *
 * ```JavaScript
 * var util = require('util');
 * console.log(util.isDate(new Date()));
 * console.log(util.isRegExp(/some regexp/));
 * ```
 * Example 2 — prototype inheritance with inherits():
 *
 * ```JavaScript
 * var util = require('util');
 * function Animal() {
 *   this.name = 'Animal';
 *   this.sleep = function () {
 *     console.log(this.name + ' is sleeping!');
 *   }
 * }
 * Animal.prototype.eat = function (food) {
 *   console.log(this.name + ' is eating: ' + food);
 * };
 * function Cat() {
 *   this.name = 'cat';
 * }
 * util.inherits(Cat, Animal);
 * ```
 *
 * Example 3 — inspecting nested values with inspect options:
 *
 * ```JavaScript
 * var util = require('util');
 *
 * const nested = { a: { b: { c: 1 } } };
 * console.log(util.inspect(nested, { colors: false }));
 * // depth: null removes the nesting limit, so a deeper object is printed in full
 * console.log(util.inspect({ a: { b: { c: { d: { e: 1 } } } } }, { colors: false, depth: null }));
 * console.log(util.inspect([1, 2, 3], { colors: false, maxArrayLength: 1 }));
 * ```
 *
 * Example 4 — printf-style templates and trailing values:
 * ```JavaScript
 * const util = require('util');
 *
 * console.log(util.format('%s:%s', 'foo')); // foo:%s
 * console.log(util.format('%s:%s', 'foo', 'bar')); // foo:bar
 * console.log(util.format('%s:%s', 'foo', 'bar', 1)); // foo:bar 1
 * console.log(util.format('%d', '42.9')); // 42 (atoi truncation)
 * console.log(util.format('%j', { a: 1 })); // {"a":1}
 * console.log(util.format('%o', { a: 1 })); // %o {"a":1}
 * ```
 *
 * Notes:
 * - The module examples above cover the type checks, inheritance, inspection and
 *   formatting paths; the async wrappers have runnable examples on their members.
 * - `parseArgs` tokenizes a command line string; it does not understand options,
 *   defaults or positionals.
 * - `util.types` and `util.colors` are exposed through this module only, not as
 *   top-level `require('types')` / `require('colors')`.
 *
 */
declare module 'util' {
    /**
     * @description The WHATWG TextDecoder class, re-exported for convenience
     *
     *      Same object as the global `TextDecoder`; see the TextDecoder interface for the
     *      constructor options (`fatal`, `ignoreBOM`) and the supported encodings.
     *
     */
    const TextDecoder: typeof Class_TextDecoder;

    type TextDecoder = Class_TextDecoder;

    /**
     * @description The WHATWG TextEncoder class, re-exported for convenience
     *
     *      Same object as the global `TextEncoder`; it only encodes UTF-8 and exposes
     *      `encoding` and `encodeInto` in addition to `encode`.
     *
     */
    const TextEncoder: typeof Class_TextEncoder;

    type TextEncoder = Class_TextEncoder;

    /**
     * @description Utility functions for built-in type checking, exposed as `util.types`
     *
     *      The same functions are also available directly as `util.is*` members. The module is not
     *      requirable by the name `types`; use `util.types`.
     *
     */
    const types: typeof import ('util/types');

    /**
     * @description Color constants and capability information for console output
     *
     *      Exposed as `util.colors`; `hasColors` reports whether the terminal supports
     *      ANSI colors, and every color constant is an empty string when it does not.
     *      See the colors module for the full list.
     *
     */
    const colors: typeof import ('colors');

    /**
     * @description Formats values with a printf-style template and returns the string
     *
     *      When the first argument is a string it is used as the format template; a
     *      non-string first argument makes every argument part of a space-separated
     *      concatenation. Only `%s`, `%d`, `%j` and `%%` are converted; any other
     *      specifier is kept literally and its value is appended at the end instead.
     *      `%s` applies String() (a Symbol argument throws TypeError), `%d` truncates
     *      the string form through atoi() and `%j` renders with the inspection
     *      formatter below, so circular values produce their inspection form and BigInt
     *      is accepted. A specifier without an argument is left in place.
     *
     *      See the util module for the formatting and inspection concepts.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      console.log(util.format('%s:%s', 'foo')); // foo:%s
     *      console.log(util.format('%s:%s', 'foo', 'bar', 'baz')); // foo:bar baz
     *      console.log(util.format('%d', '42.9')); // 42
     *      console.log(util.format('%o', { a: 1 })); // %o {"a":1}
     *      ```
     *
     *      @param args optional parameter list
     *      @return the formatted string
     *
     */
    function format(...args: any[]): string;

    /**
     * @description Formats values like format, using the given options for rendered values
     *
     *      `fmt` is the template when it is a string and takes part in the plain
     *      concatenation otherwise. Non-string extra values are rendered by inspect with
     *      `options`, which accepts the inspect options (`colors`, `depth`,
     *      `maxArrayLength`, `maxStringLength`).
     *
     *      @param options inspect options used for non-string values
     *      @param fmt the format string; any other value is formatted as-is
     *      @param args optional parameter list
     *      @return the formatted string
     *
     */
    function formatWithOptions(options: FIBJS.GeneralObject, fmt: any, ...args: any[]): string;

    /**
     * @description Sets up prototype inheritance between two constructors (legacy helper)
     *
     *      Sets `constructor.prototype` to an object created from
     *      `superConstructor.prototype` and stores the superclass in
     *      `constructor.super_`. Throws a TypeError (20004) when either argument is not
     *      an object or the superclass has no prototype. Prefer the `class`/`extends`
     *      syntax in new code.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      function Animal(name) {
     *          this.name = name;
     *      }
     *      Animal.prototype.eat = function (food) {
     *          console.log(this.name + ' is eating ' + food);
     *      };
     *
     *      function Cat() {
     *          Animal.call(this, 'cat');
     *      }
     *      util.inherits(Cat, Animal);
     *
     *      var cat = new Cat();
     *      console.log(cat instanceof Animal); // true
     *      console.log(Cat.super_ === Animal); // true
     *      ```
     *
     *      @param constructor the initial constructor
     *      @param superConstructor the inherited superclass
     *
     */
    function inherits(constructor: any, superConstructor: any): void;

    /**
     * @description Parses the raw text of a dotenv file into a null-prototype object
     *
     *      Supports `KEY=value`, `export KEY=value`, empty values, single, double and
     *      backtick quoting, `\n` escapes inside double quotes and multi-line single
     *      quoted values. A `#` outside quotes starts a comment, duplicate keys keep the
     *      last value, `\r` is dropped and lines without `=` are skipped.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      const env = util.parseEnv('A=1\nB="two words"\nC=3 # comment\nA=4');
     *      console.log(env.A); // 4
     *      console.log(env.B); // two words
     *      console.log(env.C); // 3
     *      console.log(Object.getPrototypeOf(env) === null); // true
     *      ```
     *
     *      @param content raw content of the dotenv file
     *      @return the parsed key-value object
     *
     */
    function parseEnv(content: string): FIBJS.StringMap;

    /**
     * @description Returns a debug representation of a value controlled by options
     *
     *      Options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "colors": true, // ANSI color when the terminal supports it, defaults to true
     *          "depth": 2, // max nesting depth, null means unlimited, defaults to 2
     *          "table": false, // render an array of records as a table, defaults to false
     *          "encode_string": true, // encode strings instead of showing them raw
     *          "maxArrayLength": 100, // max array items, negative hides items, 100 by default
     *          "maxStringLength": 10000, // max string chars, negative keeps the tail
     *          "fields": [] // table columns to display, empty means all
     *      })
     *      ```
     *      Strings are shown double quoted, buffers as `<Buffer ..>`, typed arrays as
     *      `[Uint8Array]`, maps and sets with their markers, functions as
     *      `[Function name]` and errors as their stack plus own properties; repeated
     *      objects become `[Circular]`. Unknown options are ignored. Note that `colors`
     *      defaults to true here.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      const nested = { a: { b: { c: 1 } } };
     *      console.log(util.inspect(nested, { colors: false }));
     *      console.log(util.inspect(nested, { colors: false, depth: null }));
     *      console.log(util.inspect([1, 2, 3], { colors: false, maxArrayLength: 1 }));
     *      ```
     *
     *      @param obj the object to process
     *      @param options the format control options to use
     *      @return the formatted string
     *
     */
    function inspect(obj: any, options?: {
        colors?: boolean;
        depth?: number | null;
        table?: boolean;
        encode_string?: boolean;
        maxArrayLength?: number;
        maxStringLength?: number;
        fields?: string[];
    }): string;

    /**
     * @description Applies ANSI color and style codes to text
     *
     *      `format` is either a single name or an array of names; array entries are
     *      applied left to right, so the first name becomes the outermost wrapper. When
     *      the terminal does not support colors (non-TTY with NO_COLOR, or no TTY at
     *      all) the text is returned unchanged. Unknown names are ignored.
     *
     *      Supported formats: bold, italic, underline, strikethrough, hidden,
     *      black, red, green, yellow, blue, magenta, cyan, white,
     *      bgBlack, bgRed, bgGreen, bgYellow, bgBlue, bgMagenta, bgCyan, bgWhite,
     *      gray/grey, blackBright, redBright, greenBright, yellowBright, blueBright,
     *      magentaBright, cyanBright, whiteBright
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      const styled = util.styleText(['bold', 'green'], 'ok');
     *      console.log(util.stripVTControlCharacters(styled)); // ok
     *      ```
     *
     *      @param format array of format names
     *      @param text the text to format
     *      @return the formatted string
     *
     */
    function styleText(format: string[], text: string): string;

    /**
     * @description Applies a single ANSI color or style to text
     *
     *      Single-name form of the array overload; see `styleText(String format[], ...)`
     *      for the supported names and the color capability rules.
     *
     *      @param format format name
     *      @param text the text to format
     *      @return the formatted string
     *
     */
    function styleText(format: string, text: string): string;

    /**
     * @description Creates a ConsoleObject that conditionally logs debug information
     *
     *      The returned ConsoleObject writes to stderr only when `NODE_DEBUG` contains
     *      the section name, prefixing each line with `SECTION pid:`. Matching is
     *      case-insensitive and `NODE_DEBUG` is a comma separated list; wildcards are
     *      not supported. `enabled` reports the current state
     *      and follows later changes of the environment variable.
     *
     *      @param section the debug section to use
     *      @return a ConsoleObject object
     *
     */
    function debuglog(section: string): Class_ConsoleObject;

    /**
     * @description Creates a ConsoleObject that conditionally logs debug information
     *
     *      Same as `debuglog(String section)`; `fn` is called on the first logging
     *      call with a log function. When the section is disabled, `fn` receives a
     *      stubbed logger whose methods are all no-ops.
     *
     *      @param section the debug section to use
     *      @param fn callback invoked on the first log call with an optimized log function
     *      @return a ConsoleObject object
     *
     */
    function debuglog(section: string, fn: (log: Class_ConsoleObject)=>void): Class_ConsoleObject;

    /**
     * @description Alias of debuglog: creates a conditional debug logger
     *
     *      Alias of `debuglog(String section)`; see it for the `NODE_DEBUG` matching
     *      rules and the line prefix.
     *
     *      @param section the debug section to use
     *      @return a ConsoleObject object
     *
     */
    function debug(section: string): Class_ConsoleObject;

    /**
     * @description Alias of debuglog: creates a conditional debug logger
     *
     *      Alias of `debuglog(String section, Function(ConsoleObject log) fn)`; see it
     *      for the first-call callback behavior.
     *
     *      @param section the debug section to use
     *      @param fn callback invoked on the first log call with an optimized log function
     *      @return a ConsoleObject object
     *
     */
    function debug(section: string, fn: (log: Class_ConsoleObject)=>void): Class_ConsoleObject;

    /**
     * @description Returns the function unchanged; a no-op wrapper
     *
     *      The returned value is the same function, calling it never emits a deprecation
     *      warning and `msg` and `code` are ignored. Do not rely on it for deprecation
     *      reporting.
     *
     *      @param fn the function to wrap
     *      @param msg the warning message
     *      @param code the warning code
     *      @return the wrapped result
     *
     */
    function deprecate(fn: (...args: any[])=>any, msg: string, code?: string): (...args: any[])=>any;

    /**
     * @description Checks whether the given variable contains no value (no enumerable properties)
     *
     *      True for null, undefined, empty strings, empty arrays, objects without own
     *      property names, and primitive numbers or booleans.
     *
     *      @param v the variable to check
     *      @return True if empty
     *
     */
    function isEmpty(v: any): boolean;

    /**
     * @description Checks whether the given variable is an array
     *
     *      Equivalent to Array.isArray(); typed arrays and array-like objects are not
     *      arrays.
     *
     *      @param v the variable to check
     *      @return True if it is an array
     *
     */
    function isArray(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Boolean
     *
     *      True for primitive booleans and for Boolean wrapper objects created with
     *      new Boolean(); wrapper objects count as booleans here.
     *
     *      @param v the variable to check
     *      @return True if it is a Boolean
     *
     */
    function isBoolean(v: any): boolean;

    /**
     * @description Checks whether the given variable is Null
     *
     *      True only for null; use isNullOrUndefined to cover both null and undefined.
     *
     *      @param v the variable to check
     *      @return True if it is Null
     *
     */
    function isNull(v: any): boolean;

    /**
     * @description Checks whether the given variable is Null or Undefined
     *
     *      True for null and undefined; shorthand for the common guard.
     *
     *      @param v the variable to check
     *      @return True if it is Null or Undefined
     *
     */
    function isNullOrUndefined(v: any): boolean;

    /**
     * @description Checks whether the given variable is a number
     *
     *      True for primitive numbers and Number wrapper objects; NaN and Infinity are
     *      numbers.
     *
     *      @param v the variable to check
     *      @return True if it is a number
     *
     */
    function isNumber(v: any): boolean;

    /**
     * @description Checks whether the given variable is a BigInt
     *
     *      True for BigInt primitives and BigInt wrapper objects.
     *
     *      @param v the variable to check
     *      @return True if it is a BigInt
     *
     */
    function isBigInt(v: any): boolean;

    /**
     * @description Checks whether the given variable is a string
     *
     *      True for string primitives and String wrapper objects.
     *
     *      @param v the variable to check
     *      @return True if it is a string
     *
     */
    function isString(v: any): boolean;

    /**
     * @description Checks whether the given variable is Undefined
     *
     *      True only for undefined.
     *
     *      @param v the variable to check
     *      @return True if it is Undefined
     *
     */
    function isUndefined(v: any): boolean;

    /**
     * @description Checks whether the given variable is a regular expression object
     *
     *      True for RegExp objects, including ones created in another context.
     *
     *      @param v the variable to check
     *      @return True if it is a regular expression object
     *
     */
    function isRegExp(v: any): boolean;

    /**
     * @description Checks whether the given variable is an object
     *
     *      True for every non-primitive value, functions included; null and undefined
     *      are not objects.
     *
     *      @param v the variable to check
     *      @return True if it is an object
     *
     */
    function isObject(v: any): boolean;

    /**
     * @description Checks whether the given variable is a date object
     *
     *      True for Date instances, including invalid dates.
     *
     *      @param v the variable to check
     *      @return True if it is a date object
     *
     */
    function isDate(v: any): boolean;

    /**
     * @description Checks whether the given variable is an error object
     *
     *      True for Error and its built-in subclasses as created by the engine; a plain
     *      object whose prototype chain includes Error.prototype is not matched.
     *
     *      @param v the variable to check
     *      @return True if it is an error object
     *
     */
    function isNativeError(v: any): boolean;

    /**
     * @description Checks whether the given variable is a primitive type
     *
     *      True for null, undefined, booleans, numbers, bigints, strings and symbols;
     *      functions and all other objects are false.
     *
     *      @param v the variable to check
     *      @return True if it is a primitive type
     *
     */
    function isPrimitive(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Symbol type
     *
     *      True for primitive symbols; wrapper objects created with Object(Symbol()) are
     *      not matched.
     *
     *      @param v the variable to check
     *      @return True if it is a Symbol type
     *
     */
    function isSymbol(v: any): boolean;

    /**
     * @description Checks whether the given variable is a DataView type
     *
     *      True for DataView instances; typed arrays are buffer views but not
     *      DataViews.
     *
     *      @param v the variable to check
     *      @return True if it is a DataView type
     *
     */
    function isDataView(v: any): boolean;

    /**
     * @description Checks whether the given variable is an External type
     *
     *      True only for V8 native External values, which JavaScript code cannot
     *      create; typically false.
     *
     *      @param v the variable to check
     *      @return True if it is an External type
     *
     */
    function isExternal(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Map type
     *
     *      True for Map instances, including subclasses.
     *
     *      @param v the variable to check
     *      @return True if it is a Map type
     *
     */
    function isMap(v: any): boolean;

    /**
     * @description Checks whether the given variable is a MapIterator type
     *
     *      True for iterators returned by Map keys(), values() and entries().
     *
     *      @param v the variable to check
     *      @return True if it is a MapIterator type
     *
     */
    function isMapIterator(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Promise type
     *
     *      True for native Promise instances, including values returned by async
     *      functions.
     *
     *      @param v the variable to check
     *      @return True if it is a Promise type
     *
     */
    function isPromise(v: any): boolean;

    /**
     * @description Checks whether the given variable is an AsyncFunction type
     *
     *      True for async function declarations, expressions, arrow functions and
     *      methods.
     *
     *      @param v the variable to check
     *      @return True if it is an AsyncFunction type
     *
     */
    function isAsyncFunction(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Set type
     *
     *      True for Set instances, including subclasses.
     *
     *      @param v the variable to check
     *      @return True if it is a Set type
     *
     */
    function isSet(v: any): boolean;

    /**
     * @description Checks whether the given variable is a SetIterator type
     *
     *      True for iterators returned by Set keys(), values() and entries().
     *
     *      @param v the variable to check
     *      @return True if it is a SetIterator type
     *
     */
    function isSetIterator(v: any): boolean;

    /**
     * @description Checks whether the given variable is a TypedArray type
     *
     *      True for every typed array kind (Uint8Array, Int32Array, Float64Array, ...);
     *      ArrayBuffer and DataView are not typed arrays.
     *
     *      @param v the variable to check
     *      @return True if it is a TypedArray type
     *
     */
    function isTypedArray(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Uint8Array type
     *
     *      True for Uint8Array instances; fibjs Buffer values match because Buffer
     *      derives from Uint8Array.
     *
     *      @param v the variable to check
     *      @return True if it is a Uint8Array type
     *
     */
    function isUint8Array(v: any): boolean;

    /**
     * @description Checks whether the given variable is a function object
     *
     *      True for functions and classes, including async and generator functions.
     *
     *      @param v the variable to check
     *      @return True if it is a function object
     *
     */
    function isFunction(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Buffer object
     *
     *      True only for Buffer values.
     *
     *      @param v the variable to check
     *      @return True if it is a Buffer object
     *
     */
    function isBuffer(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Float16Array type
     *
     *      True for Float16Array instances.
     *
     *      @param v the variable to check
     *      @return True if it is a Float16Array type
     *
     */
    function isFloat16Array(v: any): boolean;

    /**
     * @description Checks whether the given variable is an ArrayBuffer or SharedArrayBuffer type
     *
     *      True for both ArrayBuffer and SharedArrayBuffer.
     *
     *      @param v the variable to check
     *      @return True if it is an ArrayBuffer or SharedArrayBuffer type
     *
     */
    function isAnyArrayBuffer(v: any): boolean;

    /**
     * @description Checks whether the given variable is a SharedArrayBuffer type
     *
     *      True only for SharedArrayBuffer; a plain ArrayBuffer is matched by
     *      isAnyArrayBuffer.
     *
     *      @param v the variable to check
     *      @return True if it is a SharedArrayBuffer type
     *
     */
    function isSharedArrayBuffer(v: any): boolean;

    /**
     * @description Checks whether the given variable is an arguments object
     *
     *      True for the arguments object of a non-arrow function; arrays are not
     *      matched.
     *
     *      @param v the variable to check
     *      @return True if it is an arguments object
     *
     */
    function isArgumentsObject(v: any): boolean;

    /**
     * @description Checks whether the given variable is a boxed primitive object
     *
     *      True for Boolean, Number, String, Symbol and BigInt wrapper objects created
     *      with new or Object().
     *
     *      @param v the variable to check
     *      @return True if it is a boxed primitive object
     *
     */
    function isBoxedPrimitive(v: any): boolean;

    /**
     * @description Checks whether the given variable is a GeneratorFunction type
     *
     *      True for generator function declarations, expressions and methods.
     *
     *      @param v the variable to check
     *      @return True if it is a GeneratorFunction type
     *
     */
    function isGeneratorFunction(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Generator object
     *
     *      True for the iterator returned when a generator function is called.
     *
     *      @param v the variable to check
     *      @return True if it is a Generator object
     *
     */
    function isGeneratorObject(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Proxy instance
     *
     *      True for Proxy instances; the underlying target is not a proxy.
     *
     *      @param v the variable to check
     *      @return True if it is a Proxy instance
     *
     */
    function isProxy(v: any): boolean;

    /**
     * @description Checks whether the given variable is a Module Namespace object
     *
     *      True for ES module namespace objects obtained with `import * as ns`; plain
     *      objects are not namespaces.
     *
     *      @param v the variable to check
     *      @return True if it is a Module Namespace object
     *
     */
    function isModuleNamespaceObject(v: any): boolean;

    /**
     * @description Checks whether the given variable is a CryptoKey type
     *
     *      True for CryptoKey objects produced by the crypto module.
     *
     *      @param v the variable to check
     *      @return True if it is a CryptoKey type
     *
     */
    function isCryptoKey(v: any): boolean;

    /**
     * @description Checks whether the given variable is a KeyObject type
     *
     *      True for KeyObject instances produced by the crypto module.
     *
     *      @param v the variable to check
     *      @return True if it is a KeyObject type
     *
     */
    function isKeyObject(v: any): boolean;

    /**
     * @description Tests whether a value is deeply equal to the expected value
     *
     *      Deep equality with component-wise loose comparison: dates and regular
     *      expressions are compared by content, fibjs native objects through their own
     *      equals, and other values with JavaScript `==` semantics (for example '1'
     *      equals 1). NaN never equals NaN.
     *
     *      @param actual the value to test
     *      @param expected the expected value
     *      @return True if deeply equal
     *
     */
    function isDeepEqual(actual: any, expected: any): boolean;

    /**
     * @description Tests whether a value is strictly deeply equal to the expected value
     *
     *      Deep equality with component-wise strict comparison. Dates and regular
     *      expressions are compared by content, fibjs native objects through their own
     *      equals, and functions are equal only when identical. NaN is not equal to NaN, 0 equals
     *      -0 and constructors are not part of the
     *      comparison.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      console.log(util.isDeepStrictEqual([1, [2, 3]], [1, [2, 3]])); // true
     *      console.log(util.isDeepStrictEqual('1', 1)); // false
     *      console.log(util.isDeepStrictEqual(NaN, NaN)); // false
     *      ```
     *
     *      @param actual the value to test
     *      @param expected the expected value
     *      @return True if strictly deeply equal
     *
     */
    function isDeepStrictEqual(actual: any, expected: any): boolean;

    /**
     * @description Queries whether the specified object contains the given key
     *
     *      Checks own properties only (Object.prototype.hasOwnProperty semantics),
     *      including non-enumerable ones; null and undefined return false while other
     *      non-objects throw TypeError 20004. A shadowed hasOwnProperty does not affect
     *      the check.
     *
     *      @param v the object to query
     *      @param key the key to query
     *      @return True if the object has the own property
     *
     */
    function has(v: any, key: string): boolean;

    /**
     * @description Queries the array of all keys of the specified object
     *
     *      Returns the enumerable property names, own and inherited, with array indices
     *      converted to strings; non-objects return an empty array. Inherited property names
     *      are included, unlike `Object.keys`.
     *
     *      @param v the object to query
     *      @return the array of enumerable property names
     *
     */
    function keys(v: any): string[];

    /**
     * @description Queries the array of all values of the specified object
     *
     *      Returns the values of the enumerable properties reported by `keys`, own and
     *      inherited; non-objects return an empty array.
     *
     *      @param v the object to query
     *      @return the array of enumerable property values
     *
     */
    function values(v: any): any[];

    /**
     * @description Clones the given variable; objects and arrays are copied to a new one
     *
     *      Shallow copy: the result is a new object or array whose top-level properties
     *      reference the same values, so nested objects are shared. Date, RegExp and
     *      wrapper objects are recreated, functions and arguments objects are returned
     *      as-is, and native objects (Buffer, Map, ...) are returned unchanged.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      const source = { list: [1, 2], nested: { a: 1 } };
     *      const copy = util.clone(source);
     *      copy.list.push(3);
     *      console.log(source.list); // [ 1, 2, 3 ] (the nested array is shared)
     *      console.log(util.clone(source).nested === source.nested); // true
     *      ```
     *
     *      @param v the variable to clone
     *      @return the clone result
     *
     */
    function clone(v: any): any;

    /**
     * @description Deeply freezes an object and everything it contains
     *
     *      Recursively freezes the object, every array it contains and every value
     *      reachable through enumerable properties. Returns undefined. Throws a
     *      TypeError when a value cannot be frozen, for example a Buffer.
     *
     *      @param v the object to freeze
     *
     */
    function deepFreeze(v: any): void;

    /**
     * @description Extends the specified object with the key-values of one or more objects
     *
     *      Copies the enumerable properties (own and inherited) of each source into the
     *      first argument and returns it, with later sources winning. null and
     *      undefined sources are skipped, a null/undefined target is returned
     *      unchanged, and other non-objects throw TypeError 20004.
     *
     *      @param v the object to extend
     *      @param objs one or more objects used for extension
     *      @return the extension result
     *
     */
    function extend(v: any, ...objs: any[]): any;

    /**
     * @description Extends an object with the key-values of one or more objects (alias)
     *
     *      Alias of extend, kept for the deprecated underscore-prefixed spelling.
     *
     *      @param v the object to extend
     *      @param objs one or more objects used for extension
     *      @return the extension result
     *
     */
    function _extend(v: any, ...objs: any[]): any;

    /**
     * @description Returns a copy of an object containing only the property values of the specified keys
     *
     *      Copies the listed properties from the object; each argument is a key or an
     *      array of keys (arrays are expanded one level). Inherited enumerable
     *      properties are included and missing keys are skipped. A null/undefined
     *      target yields an empty object; other non-objects throw TypeError 20004.
     *      The result is a plain object so that symbol keys are preserved; it is not
     *      a string-keyed map.
     *
     *      @param v the object to filter
     *      @param objs one or more keys to select
     *      @return the filter result
     *
     */
    function pick(v: any, ...objs: any[]): FIBJS.GeneralObject;

    /**
     * @description Returns a copy of an object excluding the property values of the specified keys
     *
     *      Copies every enumerable property except the listed ones; each argument is a
     *      key or an array of keys, and keys are converted to strings, so
     *      omit(['a', 'b'], 0) removes index 0. A null/undefined target yields an empty
     *      object. The result is a plain object so that symbol keys are preserved; it
     *      is not a string-keyed map.
     *
     *      @param v the object to filter
     *      @param keys one or more keys to exclude
     *      @return the filtered result
     *
     */
    function omit(v: any, ...keys: any[]): FIBJS.GeneralObject;

    /**
     * @description Gets the first element of an array
     *
     *      Returns the first element of an array, or undefined for an empty array or a
     *      null/undefined argument; a non-array throws TypeError 20004. The overload
     *      with `n` returns a new array with up to `n` leading elements instead.
     *
     *      @param v the array to get from
     *      @return the element
     *
     */
    function first(v: any): any;

    /**
     * @description Gets several elements from the beginning of an array
     *
     *      Array form of first: returns up to `n` leading elements, clamped to the
     *      length; n <= 0 or a null/undefined argument yields an empty array.
     *
     *      @param v the array to get from
     *      @param n the number of elements to get
     *      @return the array of elements
     *
     */
    function first(v: any, n: number): any;

    /**
     * @description Gets the last element of an array
     *
     *      Returns the last element of an array, or undefined for an empty array or a
     *      null/undefined argument; a non-array throws TypeError 20004. The overload
     *      with `n` returns a new array with up to `n` trailing elements instead.
     *
     *      @param v the array to get from
     *      @return the element
     *
     */
    function last(v: any): any;

    /**
     * @description Gets several elements from the end of an array
     *
     *      Array form of last: returns up to `n` trailing elements in original order,
     *      clamped to the length; n <= 0 or a null/undefined argument yields an empty
     *      array.
     *
     *      @param v the array to get from
     *      @param n the number of elements to get
     *      @return the array of elements
     *
     */
    function last(v: any, n: number): any;

    /**
     * @description Gets a copy of an array with duplicate elements removed
     *
     *      Returns a new array keeping the first occurrence of each value, compared
     *      with strict equality. With sorted = true a single backward scan is used,
     *      which assumes equal values are adjacent and only removes adjacent
     *      duplicates. Non-arrays throw TypeError 20004.
     *
     *      @param v the array to deduplicate
     *      @param sorted whether the array is sorted; if the array is sorted, a faster algorithm is used
     *      @return the array with duplicate elements removed
     *
     */
    function unique(v: any, sorted?: boolean): any[];

    /**
     * @description Merges the values of one or more arrays into an array of unique values
     *
     *      Concatenates the arrays and removes duplicates with strict equality,
     *      keeping the first occurrence; every argument must be an array (TypeError
     *      20004 otherwise) and no argument produces an empty array.
     *
     *      @param arrs one or more arrays to merge
     *      @return the merge result
     *
     */
    function union(...arrs: any[]): any[];

    /**
     * @description Returns the values present in every given array
     *
     *      Returns the values of the first array that also appear in every remaining
     *      array, compared with strict equality; duplicates in the first array are
     *      removed and empty arguments yield an empty array. Non-array arguments throw
     *      TypeError 20004.
     *
     *      @param arrs one or more arrays used to compute the intersection
     *      @return the computed intersection
     *
     */
    function intersection(...arrs: any[]): any[];

    /**
     * @description Flattens a nested array into a single-level array; shallow stops at one level
     *
     *      Flattens nested arrays (and array-like objects) into a single-level array at
     *      any depth; shallow = true flattens one level only. Circular references
     *      throw ERR_INVALID_STATE ("util: circular reference object.") and non-objects throw
     *      TypeError 20004.
     *
     *      @param arr the array to convert
     *      @param shallow whether to flatten only one level, default is false
     *      @return the conversion result
     *
     */
    function flatten(arr: any, shallow?: boolean): any[];

    /**
     * @description Returns a copy of the array with one or more elements excluded
     *
     *      Returns a copy of an array-like value without the listed elements, compared
     *      with strict equality; non-objects without a length throw TypeError 20004.
     *
     *      @param arr the array to exclude from
     *      @param els one or more elements to exclude
     *      @return the exclusion result
     *
     */
    function without(arr: any, ...els: any[]): any[];

    /**
     * @description Returns a copy of the array with the elements of the without arrays excluded
     *
     *      Returns the values of the first array that do not appear in any of the other
     *      arrays, compared with strict equality; non-array arguments throw TypeError
     *      20004.
     *
     *      @param list the array to exclude from
     *      @param arrs one or more arrays to exclude
     *      @return the exclusion result
     *
     */
    function difference(list: any[], ...arrs: any[]): any[];

    /**
     * @description Iterates over the elements of list in order, calling iterator for each
     *
     *      Iterates an array by index or another object by property keys, calling
     *      iterator(element, indexOrKey, list) with `context` bound to this. Returns
     *      list itself; a non-object list is returned unchanged without iterating.
     *
     *      @param list the list or object to iterate
     *      @param iterator the callback function used for iteration
     *      @param context the context object to bind when calling iterator
     *      @return list itself
     *
     */
    function each(list: any, iterator: (element: any, index: any, list: any)=>void, context?: any): any;

    /**
     * @description Maps each value in list to a new array through the transform function
     *
     *      Maps an array by index or another object by property keys through
     *      iterator(element, indexOrKey, list), returning a new array of the results; a
     *      non-object list yields an empty array.
     *
     *      @param list the list or object to transform
     *      @param iterator the callback function used for transformation
     *      @param context the context object to bind when calling iterator
     *      @return the transformation result
     *
     */
    function map(list: any, iterator: (element: any, index: any, list: any)=>any, context?: any): any[];

    /**
     * @description Reduces the elements in list to a single value
     *
     *      Folds an array or object using iterator(memo, element, indexOrKey, list) and
     *      returns the final memo; `memo` is required and is also returned unchanged
     *      for a non-object list.
     *
     *      @param list the list or object to reduce
     *      @param iterator the callback function used for reduction
     *      @param memo the initial value of the reduction
     *      @param context the context object to bind when calling iterator
     *      @return the reduction result
     *
     */
    function reduce(list: any, iterator: (memo: any, element: any, index: any, list: any)=>any, memo: any, context?: any): any;

    /**
     * @description Splits a command line string into an argument array, or parses argv with the parseArgs config
     *
     *      When `command` is a string, it is tokenized into an argument array: double
     *      quotes and backslash escapes are honoured and whitespace separates tokens.
     *      When an options object is passed, the parsed-arguments config contract is
     *      used instead: `args` supplies the arguments (default
     *      `process.argv.slice(2)`), `options` maps long option names to
     *      `{ type, short, multiple, default }`, `strict` rejects unknown options and
     *      unexpected positionals, `allowPositionals` enables positionals, and
     *      `tokens` adds the token stream to the result. The result is
     *      `{ values, positionals }` (plus `tokens` when requested).
     *
     *      Example — tokenize a command line string:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      console.log(util.parseArgs('-a b "c d" e\\ f'));
     *      // [ '-a', 'b', 'c d', 'e f' ]
     *      ```
     *
     *      Example — parse options with the config object form:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      const parsed = util.parseArgs({
     *          args: ['-v', '--output', 'out.txt', 'input.txt'],
     *          options: {
     *              verbose: { type: 'boolean', short: 'v' },
     *              output: { type: 'string', short: 'o' }
     *          },
     *          allowPositionals: true
     *      });
     *      console.log(parsed.values.verbose, parsed.values.output); // true out.txt
     *      console.log(parsed.positionals[0]); // input.txt
     *      ```
     *
     *      @param command the command line string to tokenize
     *      @return the parsed parameter list
     *
     */
    function parseArgs(command: string): string[];

    /**
     * @description Parses an argv array using the parseArgs config object
     *
     *      `config.args` defaults to `process.argv.slice(2)`. `config.options` is an
     *      object whose keys are long option names and whose values are
     *      `{ type: 'string'|'boolean', short, multiple, default }`. `type` is
     *      required; `short` is a single character alias, `multiple` collects every
     *      occurrence into an array and `default` supplies a value when the option is
     *      absent. Unknown options and positionals throw a TypeError with the
     *      `ERR_PARSE_ARGS_*` code when `strict` is true; positionals are only
     *      accepted when `allowPositionals` is true. With `tokens: true` the result
     *      also contains the ordered option/positional token list.
     *
     *      @param config the parse configuration object
     *      @return the parse result with values, positionals and optional tokens
     *
     */
    function parseArgs(config: {
        args?: string[];
        options?: FIBJS.GeneralObject;
        strict?: boolean;
        allowPositionals?: boolean;
        tokens?: boolean;
    }): {
        values: FIBJS.GeneralObject;
        positionals: string[];
        tokens?: FIBJS.GeneralObject[];
    };

    /**
     * @description Compiles a script into binary code
     *
     *      Compiles a script into a gzipped V8 code cache (not machine-executable code)
     *      that can be saved as a .jsc file and loaded by run or require. Mode 0 wraps
     *      the code as a module, mode 1 as a script and mode 2 as a worker; a leading
     *      shebang is neutralised. Syntax errors throw SyntaxError, and compiled code
     *      cannot be recovered as source, so programs relying on Function.toString
     *      break.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *      var fs = require('fs');
     *      var path = require('path');
     *      var os = require('os');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'util-compile-'));
     *      const file = path.join(dir, 'demo.jsc');
     *      fs.writeFile(file, util.compile('demo', 'module.exports = 40 + 2;'));
     *      console.log(require(file)); // 42
     *      fs.unlink(file);
     *      fs.rmdir(dir);
     *      ```
     *
     *      @param srcname the name of the script to add
     *      @param script the script code to compile
     *      @param mode compilation mode, 0: module, 1: script, 2: worker, default is 0
     *      @return the compiled binary code
     *
     */
    function compile(srcname: string, script: string, mode?: number): Class_Buffer;

    /**
     * @description Wraps a callback or async function for synchronous invocation
     *
     *      `func` is called with a trailing error-first callback, or is awaited when it
     *      is an async function (or `async_func` is true). The wrapper blocks the
     *      current fiber until the callback fires or the promise settles, then returns
     *      the result; a callback error or promise rejection is thrown in the caller.
     *      Wrapping the same function returns the same wrapper, shared with promisify
     *      and callbackify of that function.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      function cb_test(a, b, cb) {
     *          setTimeout(() => cb(null, a + b), 10);
     *      }
     *      console.log(util.sync(cb_test)(100, 200)); // 300
     *
     *      async function async_test(a, b) {
     *          return a + b;
     *      }
     *      console.log(util.sync(async_test)(100, 200)); // 300
     *
     *      function promise_test(a, b) {
     *          return Promise.resolve(a + b);
     *      }
     *      console.log(util.sync(promise_test, true)(100, 200)); // 300
     *      ```
     *
     *      @param func the function to wrap
     *      @param async_func whether to treat func as an async function; if false it is
     *      detected automatically
     *      @return a function that runs synchronously
     *
     */
    function sync(func: (...args: any[])=>any, async_func?: boolean): (...args: any[])=>any;

    /**
     * @description Wraps a callback function for promise-based invocation
     *
     *      `func` must take an error-first callback as its last argument; the returned
     *      function resolves with the callback's second argument and rejects with its
     *      first. An invocation without a value resolves with undefined. Wrapped
     *      functions are cached and shared with sync and callbackify. The
     *      `promisify.custom` symbol is not supported.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      function cb_test(a, b, cb) {
     *          setTimeout(() => cb(null, a + b), 10);
     *      }
     *
     *      util.promisify(cb_test)(100, 200).then(result => {
     *          console.log(result); // 300
     *      });
     *      ```
     *
     *      @param func the function to wrap
     *      @return an async function
     *
     */
    function promisify(func: (...args: any[])=>any): (...args: any[])=>Promise<any>;

    /**
     * @description Wraps an async function for callback-based invocation
     *
     *      The returned function calls back with (null, value) when the promise
     *      resolves and (reason, null) when it rejects. A function that returns a
     *      non-promise value does not invoke the callback at all, and a rejection with
     *      a falsy reason is passed through as-is. Wrapped functions are cached and shared with sync and
     *      promisify.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      async function async_test(a, b) {
     *          return a + b;
     *      }
     *
     *      util.callbackify(async_test)(100, 200, (err, result) => {
     *          console.log(result); // 300
     *      });
     *      ```
     *
     *      @param func the function to wrap
     *      @return a callback function
     *
     */
    function callbackify(func: (...args: any[])=>any): (...args: any[])=>void;

    /**
     * @description Returns build and component version information for the engine
     *
     *      The result carries `fibjs`, `node` (the version string of the bundled Node-API
     *      headers), `platform`, `arch`, the compiler key (`clang`, `gcc` or `msvc`),
     *      `date`, `modules`, `napi` (the Node-API module version) and a `vender` object
     *      with the versions of the bundled libraries (`v8`, `uv`, `openssl`, `sqlite`,
     *      `zlib`, ...). `builtins` lists the registered module names.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      const info = util.buildInfo();
     *      console.log(info.vender.v8.length > 0); // true
     *      console.log(info.builtins.includes('fs')); // true
     *      ```
     *
     *      @return the component version object
     *
     */
    function buildInfo(): FIBJS.GeneralObject;

    /**
     * @description Converts TypeScript code to JavaScript, removing all type annotations
     *
     *      This method uses strip-only mode, replacing TypeScript type syntax with
     *      spaces while keeping the line and column positions of the source code
     *      unchanged; this keeps debugging and source maps working.
     *
     *      Notes: strip-only mode does not support the following syntax:
     *      - enum (must be converted to an IIFE)
     *      - const enum (must be inlined)
     *      - namespace (must be converted to an IIFE)
     *      - constructor parameter properties (such as constructor(public x: string))
     *      - import = require() syntax
     *      - export = syntax
     *      - angle bracket type assertions (such as <T>expr, use the as syntax instead)
     *
     *      Invalid TypeScript is not validated: the stripper returns the mangled text
     *      instead of throwing.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *      var ts = 'const x: string = "hello";';
     *      var js = util.stripTypeScript(ts);
     *      console.log(js); // 'const x         = "hello";'
     *      ```
     *
     *      @param code TypeScript source code
     *      @return the converted JavaScript code
     *
     */
    function stripTypeScript(code: string): string;

    /**
     * @description Gets the visual width of a string in terminal columns
     *      Characters with East Asian Width Fullwidth (F) or Wide (W) count as 2 and
     *      most other characters as 1. Emoji with emoji presentation count as 2.
     *      Control characters and combining marks count as 0; ANSI escape sequences
     *      are skipped.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      console.log(util.getStringWidth('hello')); // 5
     *      console.log(util.getStringWidth('\u4f60\u597d')); // 4
     *      console.log(util.getStringWidth('\u001b[31mred\u001b[0m')); // 3
     *      ```
     *
     *      @param str the string whose width is to be calculated
     *      @return the visual width of the string
     *
     */
    function getStringWidth(str: string): number;

    /**
     * @description Gets the symbolic name of a system error number
     *
     *      `err` is the negative errno value reported by fibjs in `err.errno` (the same
     *      numbering libuv uses), so `getSystemErrorName(-2)` returns `'ENOENT'`. Zero and
     *      positive values are not system errors and are rejected with a RangeError whose
     *      `code` is `'ERR_OUT_OF_RANGE'`. A value that is negative but outside the table
     *      yields the libuv placeholder text `'Unknown system error <n>'` rather than
     *      throwing.
     *
     *      Example — name the error an operation reported:
     *      ```JavaScript
     *      const util = require('util');
     *      const fs = require('fs');
     *
     *      try {
     *          fs.readFileSync('/definitely/missing');
     *      } catch (err) {
     *          console.log(err.code, err.errno);
     *          console.log(util.getSystemErrorName(err.errno)); // ENOENT
     *      }
     *      ```
     *
     *      @param err the negative error number
     *      @return the error name, for example 'ENOENT'
     *
     */
    function getSystemErrorName(err: number): string;

    /**
     * @description Gets the description text of a system error number
     *
     *      Returns the human readable text for the same negative error numbers that
     *      `getSystemErrorName` accepts, for example `'no such file or directory'` for -2.
     *      The argument rules are identical: only negative integers are accepted, zero and
     *      positive values throw a RangeError with `code: 'ERR_OUT_OF_RANGE'`.
     *
     *      The text comes from the bundled libuv table, so on POSIX it matches the C library
     *      wording; on Windows the libuv text is used instead of the OS `FormatMessage`
     *      wording, so a few messages differ from the OS wording.
     *
     *      Example — print the description of a code:
     *      ```JavaScript
     *      const util = require('util');
     *
     *      console.log(util.getSystemErrorMessage(-2)); // no such file or directory
     *      console.log(util.getSystemErrorMessage(-98)); // address already in use
     *      ```
     *
     *      @param err the negative error number
     *      @return the error description text
     *
     */
    function getSystemErrorMessage(err: number): string;

    /**
     * @description Gets the full table mapping error numbers to names and descriptions
     *
     *      Returns a Map keyed by the negative error number whose values are
     *      `[name, message]` pairs, mirroring the table behind `getSystemErrorName` and
     *      `getSystemErrorMessage`. The table holds every entry of the bundled libuv errno
     *      list plus the three POSIX codes it omits (85 entries in this build), which
     *      includes the `EAI_*` resolver codes such as -3008 `EAI_NONAME` that
     *      `os.constants.errno` does not export.
     *
     *      A new Map is built on every call, so callers may keep or modify the result.
     *
     *      Example — look up a pair and iterate the table:
     *      ```JavaScript
     *      const util = require('util');
     *
     *      const map = util.getSystemErrorMap();
     *      console.log(map.get(-2)); // [ 'ENOENT', 'no such file or directory' ]
     *      console.log(map.size); // 85
     *      ```
     *
     *      @return a Map from the negative error number to [name, message]
     *
     */
    function getSystemErrorMap(): any;

    /**
     * @description Removes ANSI escape sequences (VT control characters) from a string
     *
     *      Removes CSI sequences (colors, cursor movement), OSC sequences terminated by
     *      BEL or ST, and two-byte ESC sequences; other characters are copied
     *      unchanged.
     *
     *      Example:
     *      ```JavaScript
     *      var util = require('util');
     *
     *      console.log(util.stripVTControlCharacters('\u001b[31mred\u001b[0m')); // red
     *      console.log(util.stripVTControlCharacters('\u001b]0;title\u0007body')); // body
     *      ```
     *
     *      @param str the string to process
     *      @return the string with ANSI escape sequences removed
     *
     */
    function stripVTControlCharacters(str: string): string;

    /**
     * @description Returns a promise that resolves once the signal aborts
     *
     *      The promise has no value: it settles when `signal` aborts, whatever the
     *      reason, and never rejects because of the abort itself. It is the async
     *      counterpart of listening for the `abort` event, for code that wants to
     *      `await` the cancellation of a signal it did not create.
     *
     *      An already-aborted signal resolves on the next tick rather than
     *      synchronously, so handlers attached right after the call still run. A
     *      `signal` that is not an AbortSignal rejects with a TypeError
     *      (ERR_INVALID_ARG_TYPE) instead of throwing: the check happens inside the
     *      promise, so `await util.aborted(x)` reports the error where the caller
     *      expects it.
     *
     *      `resource` is accepted and type-checked but has no further effect: the
     *      signal is held through the listener, so a signal owned only by this call
     *      is not collected while it is being observed.
     *
     *      Example — settle on cancellation instead of polling:
     *      ```JavaScript
     *      var util = require('util');
     *      var controller = new AbortController();
     *
     *      util.aborted(controller.signal).then(() => {
     *          console.log(controller.signal.aborted); // true
     *      });
     *
     *      setTimeout(() => controller.abort(), 10);
     *      ```
     *
     *      @param signal the AbortSignal to observe
     *      @param resource an optional object kept alive until the signal aborts
     *
     */
    function aborted(signal: Class_AbortSignal, resource?: FIBJS.GeneralObject): Promise<void>;

    /**
     * @description Returns a promise that resolves once the signal aborts
     *
     *      The promise has no value: it settles when `signal` aborts, whatever the
     *      reason, and never rejects because of the abort itself. It is the async
     *      counterpart of listening for the `abort` event, for code that wants to
     *      `await` the cancellation of a signal it did not create.
     *
     *      An already-aborted signal resolves on the next tick rather than
     *      synchronously, so handlers attached right after the call still run. A
     *      `signal` that is not an AbortSignal rejects with a TypeError
     *      (ERR_INVALID_ARG_TYPE) instead of throwing: the check happens inside the
     *      promise, so `await util.aborted(x)` reports the error where the caller
     *      expects it.
     *
     *      `resource` is accepted and type-checked but has no further effect: the
     *      signal is held through the listener, so a signal owned only by this call
     *      is not collected while it is being observed.
     *
     *      Example — settle on cancellation instead of polling:
     *      ```JavaScript
     *      var util = require('util');
     *      var controller = new AbortController();
     *
     *      util.aborted(controller.signal).then(() => {
     *          console.log(controller.signal.aborted); // true
     *      });
     *
     *      setTimeout(() => controller.abort(), 10);
     *      ```
     *
     *      @param signal the AbortSignal to observe
     *      @param resource an optional object kept alive until the signal aborts
     *
     */
    function abortedSync(signal: Class_AbortSignal, resource?: FIBJS.GeneralObject): void;

    /**
     * @description Returns a promise that resolves once the signal aborts
     *
     *      The promise has no value: it settles when `signal` aborts, whatever the
     *      reason, and never rejects because of the abort itself. It is the async
     *      counterpart of listening for the `abort` event, for code that wants to
     *      `await` the cancellation of a signal it did not create.
     *
     *      An already-aborted signal resolves on the next tick rather than
     *      synchronously, so handlers attached right after the call still run. A
     *      `signal` that is not an AbortSignal rejects with a TypeError
     *      (ERR_INVALID_ARG_TYPE) instead of throwing: the check happens inside the
     *      promise, so `await util.aborted(x)` reports the error where the caller
     *      expects it.
     *
     *      `resource` is accepted and type-checked but has no further effect: the
     *      signal is held through the listener, so a signal owned only by this call
     *      is not collected while it is being observed.
     *
     *      Example — settle on cancellation instead of polling:
     *      ```JavaScript
     *      var util = require('util');
     *      var controller = new AbortController();
     *
     *      util.aborted(controller.signal).then(() => {
     *          console.log(controller.signal.aborted); // true
     *      });
     *
     *      setTimeout(() => controller.abort(), 10);
     *      ```
     *
     *      @param signal the AbortSignal to observe
     *      @param resource an optional object kept alive until the signal aborts
     *
     */
    function abortedAsync(signal: Class_AbortSignal, resource?: FIBJS.GeneralObject): Promise<void>;


    type StringMap = FIBJS.StringMap;
}

