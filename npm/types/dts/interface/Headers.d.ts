/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/HttpCollection.d.ts" />
/// <reference path="../interface/Iterator.d.ts" />
/**
 * @description The case-insensitive HTTP header collection of the Fetch API, inheriting from
 * HttpCollection
 *
 *  Headers is both the global Headers class and http.Headers (the two names refer to the same
 *  class), so the standard constructor and the fibjs module entry produce interchangeable
 *  objects. It stores header fields as name/value pairs, compares names case-insensitively,
 *  keeps them in lower case on the wire side and preserves every value of a repeated field.
 *
 *  Concepts:
 *
 *  - **Case-insensitive multi-map**: append() adds a value without touching the existing ones,
 *    set() replaces every value of a name, and has()/get()/delete() accept any casing. get()
 *    joins the values of a repeated field with ", " the way the Fetch API does; first() and
 *    all() (from HttpCollection) return the raw values, and getSetCookie() returns the
 *    Set-Cookie values separately because that header must not be joined.
 *  - **Values**: values are converted to strings and stored as given; the Fetch normalization
 *    that trims leading/trailing HTTP whitespace is not applied, so "  a  " stays padded
 *    (plans/compat-differences.md).
 *  - **Names**: an empty name throws `TypeError [20004] Invalid argument.` Names are otherwise
 *    stored as given apart from the lower case form. The iteration helpers visit the entries in
 *    sorted name order, because Headers sorts before iterating (see HttpCollection).
 *  - **Construction**: from an object, an array of [name, value] pairs or another Headers; an
 *    element that is not a pair throws `TypeError [20005] Failed to construct 'Headers':
 *    sequence elements must be pairs.` A Map or any other iterable of pairs is not accepted,
 *    unlike the Web standard.
 *  - **No guard modes**: the Fetch immutable/request/response guards (forbidden header names,
 *    read-only response headers) are not implemented; names and values can always be changed.
 *
 *  Obtained from:
 *  - `new Headers()` / `new Headers(init)` — the two constructors;
 *  - `http.Headers` — the same class exported by the http module;
 *  - `http.Request#headers` / `HttpMessage#headers` — the headers of a message;
 *  - `http.Response#headers` — the headers of a response.
 *
 *  Example 1 — build headers and read them case-insensitively:
 *  ```JavaScript
 *  const headers = new Headers();
 *  headers.append('Content-Type', 'text/plain');
 *  headers.append('X-Tag', 'a');
 *  headers.append('x-tag', 'b');
 *
 *  console.log(headers.get('CONTENT-TYPE')); // text/plain
 *  console.log(headers.get('x-tag'));        // a, b (get joins the values)
 *  console.log(headers.first('X-Tag'));      // a
 *  console.log(headers.has('missing'));      // false
 *  headers.delete('content-type');
 *  console.log(headers.has('Content-Type')); // false
 *  ```
 *
 *  Example 2 — initialize from an object or an array of pairs and copy:
 *  ```JavaScript
 *  const fromObject = new Headers({ 'Content-Type': 'application/json', 'X-Trace': 42 });
 *  const fromPairs = new Headers([['Accept', 'text/html'], ['Accept', 'application/xml']]);
 *
 *  console.log(fromObject.get('x-trace'));  // 42
 *  console.log(fromPairs.getAll('accept')); // [ 'text/html', 'application/xml' ]
 *
 *  const copy = new Headers(fromPairs);
 *  copy.set('accept', 'text/plain');
 *  console.log(fromPairs.getAll('accept').length, copy.getAll('accept').length); // 2 1
 *  ```
 *
 *  Example 3 — iterate in sorted order and read Set-Cookie separately:
 *  ```JavaScript
 *  const headers = new Headers({ 'B-Header': '2', 'A-Header': '1' });
 *  headers.append('Set-Cookie', 'a=1');
 *  headers.append('set-cookie', 'b=2');
 *
 *  const lines = [];
 *  for (const [name, value] of headers)
 *      lines.push(name + ': ' + value);
 *  console.log(lines.join(', '));
 *  // a-header: 1, b-header: 2, set-cookie: a=1, set-cookie: b=2
 *
 *  console.log(headers.get('set-cookie')); // a=1, b=2 (joined)
 *  console.log(headers.getSetCookie());   // [ 'a=1', 'b=2' ]
 *  ```
 *
 */
declare class Class_Headers extends Class_HttpCollection {
    /**
     * @description Creates an empty Headers collection
     *
     *      No header fields are stored; the collection is ready for append()/set(). Equivalent to
     *      `new Headers({})`.
     *
     */
    constructor();

    /**
     * @description Creates a Headers collection from an object, an array of pairs or another Headers
     *
     *      The init argument is converted as follows:
     *      - an object's own enumerable properties become fields in enumeration order; each value is
     *        converted to a string (42 becomes "42") and a repeated name can only be produced with
     *        append();
     *      - an array must contain [name, value] pairs of exactly two elements; any other element
     *        throws `TypeError [20005] Failed to construct 'Headers': sequence elements must be
     *        pairs.` Several pairs with the same name append several values;
     *      - another Headers copies every entry into an independent collection, lower-casing the
     *        names on the way.
     *      A Map or another iterable of pairs is not accepted, unlike the Web standard.
     *
     *      Example — initialize from an array of pairs:
     *      ```JavaScript
     *      const headers = new Headers([['Content-Type', 'text/html'], ['Accept', 'text/html']]);
     *
     *      console.log(headers.get('content-type')); // text/html
     *      console.log(headers.has('accept'));       // true
     *      ```
     *
     *      @param init the initial fields: an object, an array of [name, value] pairs or another Headers
     *
     */
    constructor(init: FIBJS.HeaderMap | any[] | Class_Headers);

    /**
     * @description Queries the value of a header, joining repeated values
     *
     *      The Fetch standard semantics of get: every value of the name is joined with `, ` in
     *      insertion order, so a field that was appended twice reads back as one string. The name
     *      is case-insensitive because Headers stores lowercase names. The result is null when the
     *      field is missing; use first for the first raw value and getAll for every value.
     *
     *      Example — read a field that was appended twice:
     *      ```JavaScript
     *      const headers = new Headers();
     *      headers.append('X-Tag', 'a');
     *      headers.append('x-tag', 'b');
     *
     *      console.log(headers.get('X-TAG')); // a, b
     *      console.log(headers.get('missing')); // null
     *      ```
     *
     *      @param name the header name to query
     *      @return the joined value, or null when the field does not exist
     *
     */
    get(name: string): string | null;

    /**
     * @description Queries the first raw value of a header
     *
     *      The first value in append order without any joining, so unlike get it returns only the
     *      first line of a repeated field. The result is null when the field is missing, and an
     *      empty name is rejected with error 20004.
     *      @param name the header name to query
     *      @return the first value, or null when the field does not exist
     *
     */
    first(name: string): string | null;

    /**
     * @description Queries every value of a header
     *
     *      Returns the values in append order, and an empty array when the field is missing.
     *      @param name the header name to query
     *      @return the array of values of the name
     *
     */
    getAll(name: string): string[];

    /**
     * @description Queries every value of a header, or the whole field set as a map
     *
     *      With a name: the same String[] getAll returns. With an empty name: every field as a
     *      map whose repeated names are String[] and whose single names are String.
     *      @param name the header name to query; an empty string returns the whole field set
     *      @return the array of values of the name, or the field map when the name is empty
     *
     */
    all(name?: string): string[] | FIBJS.HeaderMap;

    /**
     * @description Returns an iterator over the header names
     *
     *      The names are lowercase (Headers stores them that way) and repeated names appear once
     *      per value, in the order append() stored them. The typed form of the inherited
     *      HttpCollection#keys.
     *      @return an iterator with every header name
     *
     */
    keys(): IterableIterator<string>;

    /**
     * @description Returns an iterator over the header values
     *
     *      Values follow the same order as keys(), one value per stored line. The typed form of
     *      the inherited HttpCollection#values.
     *      @return an iterator with every header value
     *
     */
    values(): IterableIterator<string>;

    /**
     * @description Returns an iterator over [name, value] pairs
     *
     *      One pair per stored line, in insertion order; a repeated name appears once per value.
     *      This is also the iterator `for ... of` and the spread syntax use on the collection.
     *      @return an iterator with every [name, value] pair
     *
     */
    entries(): IterableIterator<string[]>;

    "[Symbol.iterator]"(): IterableIterator<string[]>;

    /**
     * @description Returns every Set-Cookie value as a separate array element
     *
     *      get('set-cookie') joins the values with ", " like any repeated field, which is not
     *      usable for Set-Cookie; this member returns the raw values in insertion order instead,
     *      as the Fetch API specifies. An empty array is returned when the header is absent. The
     *      member is available on the global Headers class and on http.Headers alike.
     *
     *      Example — collect the cookies of a response:
     *      ```JavaScript
     *      const headers = new Headers();
     *      headers.append('Set-Cookie', 'sid=a; Path=/');
     *      headers.append('Set-Cookie', 'theme=dark; Path=/');
     *
     *      console.log(headers.getSetCookie());
     *      // [ 'sid=a; Path=/', 'theme=dark; Path=/' ]
     *      ```
     *
     *      @return an array with every Set-Cookie value
     *
     */
    getSetCookie(): string[];

    first(name: string): any;

    get(name: string): any;

    all(name?: string): FIBJS.GeneralObject;

    getAll(name: string): any[];

    keys(): Class_Iterator;

    values(): Class_Iterator;

    entries(): Class_Iterator;

    iterator(): Class_Iterator;

}

