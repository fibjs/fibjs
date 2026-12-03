/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * @description HttpCookie represents one HTTP cookie: a name/value pair with the domain, path, expiry and security attributes that scope it
 *
 * A cookie travels between client and server in the `Cookie` and `Set-Cookie` headers. fibjs
 * exposes it as a mutable value object: build one with `new http.Cookie(...)`, parse an
 * existing header with parse or parseRaw, test the scope of a URL with match, and serialize it
 * back with toString. `http.Response#cookies` returns the cookies of a response as an array of
 * HttpCookie objects, while `http.Request#cookies` is an HttpCollection with the name/value
 * pairs of the incoming Cookie header; add a cookie to a response by appending its serialized
 * form to the Set-Cookie header.
 *
 * Concepts:
 *
 * - **Attributes**: name and value are the payload; domain and path scope where the cookie is
 *   sent (a domain matches itself and its subdomains, a path matches itself and its subpaths);
 *   expires is the time after which the client drops the cookie; secure limits it to HTTPS and
 *   httpOnly hides it from scripts.
 * - **Not an HttpCollection**: a single HttpCookie is a value object, not a container of
 *   cookies; the cookie jar of a request is the HttpCollection returned by
 *   `http.Request#cookies`, and a response carries an array of HttpCookie.
 * - **Encoding**: toString percent-encodes the name and value and writes expires as a GMT
 *   date; parse decodes the percent-encoding so it round-trips with toString, while parseRaw
 *   keeps the header bytes unchanged as required by RFC 6265 for Set-Cookie values.
 * - **Limits**: the object models only name, value, domain, path, expires, secure and httpOnly.
 *   SameSite and Max-Age are not supported: parse ignores them and toString never writes them.
 *   The same fields appear in the Set-Cookie header, and cookie packages parse it from there.
 *
 * Obtained from:
 * - `new http.Cookie(name, value, options)` — build a cookie from scratch;
 * - `new http.Cookie(options)` — build one from a properties object;
 * - `parse(header)` / `parseRaw(header)` — fill an empty object from a header value;
 * - `http.Response#cookies` — the cookies read from a response (array);
 * - `http.Request#cookies` — the parsed Cookie header (HttpCollection of name/value pairs).
 *
 * Example 1 — build, serialize and match a cookie:
 * ```JavaScript
 * const http = require('http');
 *
 * const cookie = new http.Cookie('session', 'abc 123', {
 *     expires: new Date(Date.UTC(2030, 0, 2, 3, 4, 5)),
 *     domain: 'example.com',
 *     path: '/app',
 *     secure: true,
 *     httpOnly: true
 * });
 *
 * console.log(cookie.name, cookie.value); // session abc 123
 * console.log(cookie.match('https://www.example.com/app/home')); // true
 * console.log(cookie.match('https://example.com/other')); // false
 * ```
 *
 * Example 2 — parse a Set-Cookie header and inspect the attributes:
 * ```JavaScript
 * const http = require('http');
 *
 * const cookie = new http.Cookie();
 * cookie.parseRaw('session=abc%20123; Path=/app; Domain=example.com; HttpOnly; Secure');
 *
 * console.log(cookie.name, cookie.value); // session abc%20123
 * console.log(cookie.path, cookie.domain); // /app example.com
 * console.log(cookie.httpOnly, cookie.secure); // true true
 *
 * const decoded = new http.Cookie();
 * decoded.parse('session=abc%20123');
 * console.log(decoded.value); // abc 123
 * ```
 *
 * Example 3 — read request cookies and set a response cookie:
 * ```JavaScript
 * const http = require('http');
 *
 * const server = new http.Server(0, (req) => {
 *     const name = req.cookies.get('name') || 'guest';
 *     req.response.appendHeader('Set-Cookie',
 *         new http.Cookie('name', name, { httpOnly: true }).toString());
 *     req.response.write('Hello ' + name);
 * });
 * server.start();
 *
 * const resp = http.getSync('http://127.0.0.1:' + server.socket.localPort + '/');
 * console.log(resp.text()); // Hello guest
 * console.log(resp.cookies[0].name, resp.cookies[0].value); // name guest
 * server.stop();
 * ```
 *
 */
declare class Class_HttpCookie extends Class_object {
    /**
     * @description Creates a cookie from a properties object
     *
     *      Every field of the cookie may be given; missing fields keep their default, so path is
     *      `/`, expires is an invalid Date (getTime() returns NaN) and secure/httpOnly are false.
     *      The constructor accepts no header syntax: pass each field separately, or use parse to
     *      read a `name=value; attribute` header. Passing a string to this overload fails with a
     *      type error (20005).
     *
     *      Supported fields:
     *      ```JavaScript
     *      // fragment: option fields
     *      ({
     *          "name": "", // cookie name
     *          "value": "", // cookie value
     *          "expires": new Date(), // expiry time, a Date, a millisecond timestamp or a numeric string
     *          "domain": "", // domain scope, for example "example.com"
     *          "path": "/", // path scope, default "/"
     *          "secure": false, // send only over HTTPS
     *          "httpOnly": false // hide from scripts
     *      });
     *      ```
     *
     *      @param opts properties of the cookie to create
     *
     */
    constructor(opts?: {
        name?: string;
        value?: string;
        expires?: Date | string | number;
        domain?: string;
        path?: string;
        secure?: boolean | number | string;
        httpOnly?: boolean | number | string;
    });

    /**
     * @description Creates a cookie from a name, a value and an optional properties object
     *
     *      The name and value are stored as given without encoding; the options accept the
     *      attributes expires, domain, path, secure and httpOnly. As in the other constructor,
     *      path defaults to `/`, expires to an invalid Date and both flags to false.
     *
     *      Supported fields:
     *      ```JavaScript
     *      // fragment: option fields
     *      ({
     *          "expires": new Date(), // expiry time, a Date, a millisecond timestamp or a numeric string
     *          "domain": "", // domain scope, for example "example.com"
     *          "path": "/", // path scope, default "/"
     *          "secure": false, // send only over HTTPS
     *          "httpOnly": false // hide from scripts
     *      });
     *      ```
     *
     *      @param name cookie name
     *      @param value cookie value
     *      @param opts other properties of the cookie to create
     *
     */
    constructor(name: string, value: string, opts?: {
        name?: string;
        value?: string;
        expires?: Date | string | number;
        domain?: string;
        path?: string;
        secure?: boolean | number | string;
        httpOnly?: boolean | number | string;
    });

    /**
     * @description Parses a `name=value; attribute` header into this object, decoding name and value
     *
     *      The name and value are decoded with the URL rules, so `%20` becomes a space while a
     *      `+` stays a `+`; this matches the encoding that toString performs and keeps the two
     *      round-tripping. The attributes expires, domain, path, secure and HttpOnly are read;
     *      any other attribute, including Max-Age and SameSite, is ignored. A header without a
     *      name or without `=` throws `HttpCookie: bad cookie format.` (ERR_INVALID_STATE). Parsing into an
     *      existing object only overwrites the fields present in the header, so use parseRaw for
     *      a remote Set-Cookie value whose %XX sequences must stay as written.
     *
     *      Example — decode a header and read the attributes:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const cookie = new http.Cookie();
     *      cookie.parse('theme=dark%20blue; Path=/; HttpOnly');
     *      console.log(cookie.name, cookie.value, cookie.httpOnly); // theme dark blue true
     *      ```
     *
     *      @param header header string to parse
     *
     */
    parse(header: string): void;

    /**
     * @description Parses a header into this object without decoding name and value
     *
     *      According to RFC 6265 a cookie value is an opaque string and the %XX sequences of a
     *      Set-Cookie header must be preserved as they are, so `session=abc%20123` yields the
     *      value `abc%20123`. `http.Response#cookies` parses headers with this method. The
     *      accepted syntax and the error behaviour are the same as parse.
     *
     *      @param header header string to parse
     *
     */
    parseRaw(header: string): void;

    /**
     * @description Tests whether a URL matches the domain and path of the cookie
     *
     *      The URL is parsed and its hostname and pathname are compared with the domain and path.
     *      An empty domain or path matches everything; a domain matches the host itself and its
     *      subdomains, with leading dots ignored; a path matches itself, its subpaths and with
     *      trailing slashes ignored. A single-label domain other than `localhost` never matches,
     *      mirroring the way browsers reject cookies for public suffixes. A URL that cannot be
     *      parsed fails with the parser error.
     *
     *      Example — scope a cookie to a host and a path:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const cookie = new http.Cookie('sid', '1', { domain: 'example.com', path: '/app' });
     *      console.log(cookie.match('https://www.example.com/app/home')); // true
     *      console.log(cookie.match('https://example.com/other')); // false
     *      console.log(cookie.match('https://other.com/app')); // false
     *      ```
     *
     *      @param url URL to test
     *      @return true when the URL matches the domain and path
     *
     */
    match(url: string): boolean;

    /**
     * @description Cookie name; encoded by toString and decoded by parse
     *
     *      The name is stored as given; toString percent-encodes the characters that are not
     *      allowed in a cookie name and parse reverses that encoding. An empty name is accepted
     *      by the object but such a cookie is invalid on the wire and servers reject it.
     *
     */
    name: string;

    /**
     * @description Cookie value; encoded by toString and decoded by parse
     *
     *      With parseRaw the value keeps the raw header text. An empty value is valid and marks
     *      a cookie that the client deletes only when it also carries an expiry in the past.
     *
     */
    value: string;

    /**
     * @description Domain scope of the cookie
     *
     *      Stored as given and not validated; an empty domain matches every host. match treats a
     *      leading dot as optional and also accepts a bare host for its subdomains.
     *
     */
    domain: string;

    /**
     * @description Path scope of the cookie
     *
     *      Defaults to `/` in both constructors; an empty path matches every path. match ignores
     *      trailing slashes, so `/app/` and `/app` behave the same.
     *
     */
    path: string;

    /**
     * @description Expiry time of the cookie
     *
     *      A Date; when unset the getter returns an invalid Date (getTime() returns NaN) and
     *      toString omits the attribute. When set, toString writes `; expires=<GMT date>`, which
     *      asks the client to drop the cookie after that instant.
     *
     */
    expires: Date;

    /**
     * @description Whether the cookie is only allowed for HTTP requests, default false
     *
     *      When true, toString appends the `HttpOnly` attribute and scripts cannot read the
     *      cookie. It does not affect the matching performed by match.
     *
     */
    httpOnly: boolean;

    /**
     * @description Whether the cookie is only transmitted over HTTPS, default false
     *
     *      When true, toString appends the `Secure` attribute; clients then send the cookie only
     *      over a secure connection. It does not affect the matching performed by match.
     *
     */
    secure: boolean;

}

