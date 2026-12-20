/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/HttpCollection.d.ts" />
/**
 * @description The querystring module parses and serializes URL query strings with the application/x-www-form-urlencoded rules
 *
 * `parse` builds an HttpCollection from a query string, `stringify` serializes an object back
 * into a query string, and `escape`/`unescape` apply the same percent-encoding to individual
 * values. It is kept as a legacy interface; URLSearchParams covers most use cases with the
 * standard API.
 *
 * Concepts:
 *
 * - **application/x-www-form-urlencoded**: pairs are separated by `&` and names and values by
 *   `=`; a space is encoded as `+` and every other byte outside the unreserved set is
 *   percent-encoded. When decoding, `+` becomes a space, an empty segment between two
 *   separators is skipped and an empty name is kept.
 * - **HttpCollection result**: parse returns an HttpCollection instead of a plain object. The
 *   collection compares names case-insensitively, stores strings, keeps every value of a
 *   repeated name (`get` returns the first one, `all(name)`/`getAll(name)` return the array),
 *   and its iteration helpers (`forEach`, `keys`, `values`, `entries`) sort the keys in place.
 *   `toJSON()` returns the plain multi-value object form.
 * - **Options**: `sep` and `eq` replace the default separators. The fourth argument is the options
 *   object: `maxKeys` caps the number of pairs that are parsed and defaults to 1000, with `0`
 *   meaning "no limit"; `decodeURIComponent` (a function) replaces the built-in decoder, which is
 *   how a stricter or more lenient decoding can be plugged in.
 * - **Escaping**: escape encodes everything except the unreserved characters, with a space
 *   becoming `+`; unescape decodes every percent escape, including the
 *   reserved characters that the standard decodeURI leaves alone, but keeps a literal `+` as
 *   it is. Malformed escapes are decoded leniently instead of being preserved as written, so
 *   validate untrusted input.
 *
 * Import:
 * ```JavaScript
 * const querystring = require('querystring');
 * ```
 *
 * Example 1 — parse a query string and read repeated values:
 * ```JavaScript
 * const querystring = require('querystring');
 *
 * const query = querystring.parse('tag=a&tag=b&name=Hello+World');
 * console.log(query.get('tag')); // a, the first value
 * console.log(query.all('tag')); // [ 'a', 'b' ]
 * console.log(query.get('NAME')); // Hello World, names are case-insensitive
 * ```
 *
 * Example 2 — serialize objects and repeated values:
 * ```JavaScript
 * const querystring = require('querystring');
 *
 * console.log(querystring.stringify({ name: 'Hello World', tag: ['a', 'b'] }));
 * // name=Hello+World&tag=a&tag=b
 *
 * console.log(querystring.stringify({ a: 1, b: 2 }, ';', ':'));
 * // a:1;b:2
 * ```
 *
 * Example 3 — escape and unescape single values:
 * ```JavaScript
 * const querystring = require('querystring');
 *
 * const escaped = querystring.escape('a b&c');
 * console.log(escaped); // a+b%26c
 * // unescape decodes the escapes but keeps '+' as a literal character
 * console.log(querystring.unescape(escaped)); // a+b&c
 * ```
 *
 */
declare module 'querystring' {
    /**
     * @description Encodes a string with the urlencoded rules, writing a space as `+`
     *
     *      Every character outside the unreserved set `A-Z a-z 0-9 - _ . ! ~ * ' ( )` is
     *      percent-encoded with upper-case hex digits, except that a
     *      space becomes `+` instead of `%20`. The result round-trips through unescape and is the
     *      encoding used by stringify for names and values.
     *
     *      @param str string to encode
     *      @return the encoded string
     *
     */
    function escape(str: string): string;

    /**
     * @description Decodes the percent escapes of a string
     *
     *      Every percent escape is decoded, including the escapes of reserved characters such as
     *      `&`, `=` and `?` that the standard decodeURI leaves untouched; a literal `+` is kept
     *      as it is (parse converts it to a space while splitting pairs). Malformed escapes are
     *      decoded leniently and may produce unexpected characters instead of being kept as
     *      written, so validate untrusted input.
     *
     *      @param str string to decode
     *      @return the decoded string
     *
     */
    function unescape(str: string): string;

    /**
     * @description Parses a query string into an HttpCollection
     *
     *      The string is split with `sep`, each pair is split at the first `eq`, and both sides
     *      are decoded with unescape. Repeated names keep every value, `get` returns the first one
     *      and `all(name)`/`getAll(name)` return the full array; empty segments are skipped and an
     *      empty name is kept. The result compares names case-insensitively and sorts the keys in
     *      place when an iteration helper is used. `maxKeys` caps the number of pairs read.
     *
     *      Example — read repeated values and the plain object form:
     *      ```JavaScript
     *      const querystring = require('querystring');
     *
     *      const query = querystring.parse('a=1&a=2&b=x');
     *      console.log(query.get('a')); // 1
     *      console.log(query.all('a')); // [ '1', '2' ]
     *      console.log(JSON.stringify(query.toJSON())); // {"a":["1","2"],"b":"x"}
     *      ```
     *
     *      @param str query string to parse
     *      @param sep separator between pairs, default `&`
     *      @param eq separator between name and value, default `=`
     *      @param opt options: `maxKeys` caps the number of pairs
     *      @return the parsed HttpCollection
     *
     */
    function parse(str: string, sep?: string, eq?: string, opt?: {
        maxKeys?: number;
    }): Class_HttpCollection;

    /**
     * @description Serializes an object into a query string
     *
     *      The own enumerable properties are written in their enumeration order; a value that is
     *      an array is written as one pair per element with the same name. Values are converted to
     *      strings with the usual rules, so `null` and `undefined` are written as `null` and
     *      `undefined`, a number keeps its text and a nested object
     *      becomes `[object Object]`. Names and values are encoded with escape, writing a space as
     *      `+`. The fourth argument is accepted but is ignored.
     *
     *      Example — arrays and custom separators:
     *      ```JavaScript
     *      const querystring = require('querystring');
     *
     *      console.log(querystring.stringify({ q: 'a b', tag: [1, 2] }));
     *      // q=a+b&tag=1&tag=2
     *      ```
     *
     *      @param obj object to serialize
     *      @param sep separator between pairs, default `&`
     *      @param eq separator between name and value, default `=`
     *      @param opt reserved for options; not supported and ignored
     *      @return the serialized query string
     *
     */
    function stringify(obj: FIBJS.ValueMap, sep?: string, eq?: string, opt?: FIBJS.GeneralObject): string;


    type ValueMap = FIBJS.ValueMap;
}

// Additional declarations for the `querystring` module; TypeScript merges this
// block with the generated declarations.

declare module 'querystring' {
    /** The result of querystring.parse(). */
    interface ParsedUrlQuery extends NodeJS.Dict<string | string[]> {}

    /** The input value accepted by querystring.stringify for one field. */
    interface ParsedUrlQueryInput extends
        NodeJS.Dict<
            | string
            | number
            | boolean
            | bigint
            | ReadonlyArray<string | number | boolean | bigint>
            | null
        > {}
}
