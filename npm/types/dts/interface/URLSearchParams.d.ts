/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/HttpCollection.d.ts" />
/// <reference path="../interface/Iterator.d.ts" />
/**
 * @description The ordered query-parameter collection of the URL Standard, inheriting from
 * HttpCollection
 *
 *  URLSearchParams is both the global class and the value behind http.Request#query and
 *  UrlObject#searchParams. It parses, builds and serializes query strings: names and values are
 *  strings, are compared case-sensitively, an empty name is allowed and every pair keeps its
 *  insertion position, so the serialization order follows the input order.
 *
 *  Concepts:
 *
 *  - **Ordered pairs**: size counts pairs, not distinct names. append() adds a pair, set()
 *    replaces every pair of a name, delete() removes one value or every value of a name and
 *    sort() reorders in place (stable, byte-wise by name). The inherited HttpCollection helpers
 *    (first, all, getAll, forEach, keys, values, entries, toJSON) are available as well.
 *  - **Encoding**: parsing decodes `+` as a space and percent escapes; toString() serializes
 *    with the application/x-www-form-urlencoded rules - spaces become `+`, the characters
 *    `!`, `*`, `'`, `(` and `)` stay literal and everything else is percent-encoded as UTF-8.
 *    A single leading `?` is stripped by the constructor and `#` is an ordinary character, so
 *    "a=1#x" stores the value "1#x".
 *  - **Constructors**: a query string, an object, an array of pairs, another URLSearchParams or
 *    any iterable of pairs (a Map, a Headers, a FormData ...); null and undefined create an
 *    empty collection and other primitives are converted to a string and parsed as a query
 *    string.
 *  - **Value-aware has/delete**: the optional second argument restricts the operation to the
 *    pairs with exactly that value; without it (or with undefined) the member works on the name
 *    alone, like the HttpCollection members.
 *
 *  Obtained from:
 *  - `new URLSearchParams()` / `new URLSearchParams(init)` — build from scratch or initialize;
 *  - `http.Request#query` — the parsed query of a request;
 *  - `UrlObject#searchParams` — the parameters of a URL (assigning changes the URL);
 *  - `querystring.parse` — the legacy parser returns an HttpCollection, not URLSearchParams.
 *
 *  Example 1 — parse a query string and modify it:
 *  ```JavaScript
 *  const params = new URLSearchParams('?b=2&a=1&a=3');
 *
 *  console.log(params.size);        // 3
 *  console.log(params.get('a'));    // 1
 *  console.log(params.getAll('a')); // [ '1', '3' ]
 *
 *  params.append('c', '4');
 *  params.set('a', '9'); // replaces both a=1 and a=3, the name moves to the end
 *  console.log(params.toString()); // b=2&c=4&a=9
 *  ```
 *
 *  Example 2 — value-aware has and delete:
 *  ```JavaScript
 *  const params = new URLSearchParams('tag=a&tag=b&tag=c');
 *
 *  console.log(params.has('tag', 'b')); // true
 *  console.log(params.has('tag', 'z')); // false
 *  params.delete('tag', 'b');
 *  console.log(params.getAll('tag')); // [ 'a', 'c' ]
 *  params.delete('tag');
 *  console.log(params.size); // 0
 *  ```
 *
 *  Example 3 — build from an object, pairs or an iterable and serialize:
 *  ```JavaScript
 *  const fromObject = new URLSearchParams({ q: 'a b', page: 2 });
 *  const fromPairs = new URLSearchParams([['tag', 'x'], ['tag', 'y']]);
 *  const fromMap = new URLSearchParams(new Map([['m', '1']]));
 *
 *  console.log(fromObject.toString()); // q=a+b&page=2
 *  console.log(fromPairs.toString());  // tag=x&tag=y
 *  console.log(fromMap.toString());    // m=1
 *  console.log(new URLSearchParams(fromPairs).toString()); // tag=x&tag=y
 *  ```
 *
 */
declare class Class_URLSearchParams extends Class_HttpCollection {
    /**
     * @description Creates an empty URLSearchParams collection
     *
     *      Equivalent to `new URLSearchParams('')`: size 0 and toString() an empty string.
     *
     */
    constructor();

    /**
     * @description Creates a collection from a query string, an object, pairs, a container or an
     * iterable
     *
     *      The init argument is converted as follows:
     *      - a string is parsed as a query string with a single leading `?` removed; `+` decodes to
     *        a space and `#` is an ordinary character;
     *      - an object's own enumerable properties become pairs in enumeration order, with the
     *        values converted to strings;
     *      - an array must contain [name, value] pairs of exactly two elements; any other element
     *        throws `TypeError [ERR_INVALID_STATE] Failed to construct 'URLSearchParams': sequence elements must
     *        be pairs.`;
     *      - another URLSearchParams copies every pair into an independent collection;
     *      - any other iterable of pairs (a Map, a Headers, a FormData) is materialized with
     *        Array.from and appended;
     *      - null and undefined create an empty collection; other values (a number, a boolean) are
     *        converted to their string form and parsed as a query string (123 becomes "123=").
     *
     *      Example — the same pairs through different initializers:
     *      ```JavaScript
     *      console.log(new URLSearchParams('b=2&a=1').toString());      // b=2&a=1
     *      console.log(new URLSearchParams({ b: 2, a: 1 }).toString()); // b=2&a=1
     *      console.log(new URLSearchParams([['b', '2'], ['a', '1']]).toString()); // b=2&a=1
     *      console.log(new URLSearchParams(new Map([['b', '2']])).toString());   // b=2
     *      ```
     *
     *      @param init the initial parameters: a query string, an object, an array of pairs, a
     *      container or an iterable of pairs
     *
     */
    constructor(init: FIBJS.ValueMap | any[] | Class_URLSearchParams | string | any);

    /**
     * @description The number of stored name/value pairs, read-only
     *
     *      Pairs, not names: "a=1&a=2" has size 2, every append() increases it by one and set() of
     *      an existing name keeps it unchanged. The Web standard exposes the same property; the
     *      other HttpCollection containers do not have it.
     *
     */
    readonly size: number;

    /**
     * @description Queries the first value of a name
     *
     *      The value of the first pair with that name, or null when the name is missing. This is
     *      the typed form of the inherited HttpCollection#get: URLSearchParams stores strings, so
     *      the value is a String rather than a Variant. Use getAll to read every value of a name.
     *      @param name the parameter name to query
     *      @return the first value of the name, or null when it does not exist
     *
     */
    get(name: string): string | null;

    /**
     * @description Queries the first raw value of a name
     *
     *      The value of the first pair with that name, without any merging, or null when the name
     *      is missing. This is the typed form of the inherited HttpCollection#first: the container
     *      stores strings, so the value is a String rather than a Variant.
     *      @param name the parameter name to query
     *      @return the first value of the name, or null when it does not exist
     *
     */
    first(name: string): string | null;

    /**
     * @description Queries every value of a name
     *
     *      Returns the values in insertion order, and an empty array when the name is missing. The
     *      typed form of the inherited HttpCollection#getAll.
     *      @param name the parameter name to query
     *      @return the array of values of the name
     *
     */
    getAll(name: string): string[];

    /**
     * @description Queries every value of a name, or the whole container as a map
     *
     *      With a name: the same String[] getAll returns. With an empty name: every pair as a map
     *      whose repeated names are String[] and whose single names are String; use getAll('') to
     *      read the pairs stored under the empty name.
     *      @param name the parameter name to query; an empty string returns the whole container
     *      @return the array of values of the name, or the container map when the name is empty
     *
     */
    all(name?: string): string[] | FIBJS.HeaderMap;

    /**
     * @description Returns an iterator over the parameter names
     *
     *      Repeated names appear once per pair, in insertion order. The typed form of the inherited
     *      HttpCollection#keys.
     *      @return an iterator with every parameter name
     *
     */
    keys(): IterableIterator<string>;

    /**
     * @description Returns an iterator over the parameter values
     *
     *      Values follow the same order as keys(), one value per pair. The typed form of the
     *      inherited HttpCollection#values.
     *      @return an iterator with every parameter value
     *
     */
    values(): IterableIterator<string>;

    /**
     * @description Returns an iterator over [name, value] pairs
     *
     *      One pair per stored entry, in insertion order; a repeated name appears once per value.
     *      This is also the iterator `for ... of` and the spread syntax use on the collection.
     *      @return an iterator with every [name, value] pair
     *
     */
    entries(): IterableIterator<string[]>;

    "[Symbol.iterator]"(): IterableIterator<string[]>;

    /**
     * @description Checks whether a name/value combination is present
     *
     *      With a value, only the pairs whose value equals the argument are considered; the value
     *      is converted to a string first, so has('n', 2) matches the pair n=2. With one argument or
     *      undefined the member degrades to the name-only check of HttpCollection. The comparison
     *      is case-sensitive and exact. Note that HttpCollection also declares a one-argument has()
     *      and man only shows this overload; the runtime accepts both call forms.
     *
     *      Example — distinguish a value from the name:
     *      ```JavaScript
     *      const params = new URLSearchParams('n=1&n=2');
     *
     *      console.log(params.has('n'));    // true (name-only form)
     *      console.log(params.has('n', 2)); // true
     *      console.log(params.has('n', 3)); // false
     *      ```
     *
     *      @param name the parameter name to check
     *      @param value the parameter value to match; omitted or undefined degrades to the name-only
     *                 check, which is why the parameter is optional (it also keeps the declaration a
     *                 compatible override of HttpCollection#has)
     *      @return whether a pair with that name (and value) exists
     *
     */
    has(name: string, value?: any): boolean;

    /**
     * @description Removes the pairs of a name, or the pairs with a name/value combination
     *
     *      With a value, only the pairs whose value equals the argument are removed and the other
     *      pairs of the name remain; the value is converted to a string like in has(). With one
     *      argument or undefined every pair of the name is removed, exactly like the HttpCollection
     *      delete. Removing a name that does not exist is not an error.
     *
     *      Example — remove one value and then the whole name:
     *      ```JavaScript
     *      const params = new URLSearchParams('n=1&n=2&n=3');
     *
     *      params.delete('n', 2);
     *      console.log(params.toString()); // n=1&n=3
     *      params.delete('n');
     *      console.log(params.size); // 0
     *      ```
     *
     *      @param name the parameter name to remove
     *      @param value the parameter value to remove; omitted or undefined removes every pair of the
     *                 name, which is why the parameter is optional (it also keeps the declaration a
     *                 compatible override of HttpCollection#delete)
     *
     */
    delete(name: string, value?: any): void;

    has(name: string): boolean;

    first(name: string): any;

    get(name: string): any;

    all(name?: string): FIBJS.GeneralObject;

    getAll(name: string): any[];

    delete(name: string): void;

    keys(): Class_Iterator;

    values(): Class_Iterator;

    entries(): Class_Iterator;

    iterator(): Class_Iterator;

}

