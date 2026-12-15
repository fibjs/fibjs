/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/HttpMessage.d.ts" />
/// <reference path="../interface/HttpCookie.d.ts" />
/**
 * @description The HTTP response message: what a handler writes and what a client receives
 *
 *  An HttpResponse carries the status code and message, the live header collection, the
 *  trailer collection and the body. A server handler writes the reply through
 *  request.response (the same object arrives as the handler's second argument); the client
 *  functions return an HttpResponse whose body is already readable. The header and body API
 *  is inherited from HttpMessage and Message. One class serves both the reply and the received response.
 *
 *  Concepts:
 *
 *  - **Writing model**: write, json, writeHead and the header setters accumulate the
 *    response; nothing is sent while the handler runs and the whole reply is serialized when
 *    the handler returns (or when send/sendTo is called explicitly), at which point
 *    headersSent becomes true. The default is a 200 with an empty body; a plain 200 without
 *    Last-Modified, Cache-Control or Expires also receives Cache-Control: no-cache, no-store
 *    and Expires: Thu, 01 Jan 1970 00:00:00 GMT from the http handler. A handler-set Expires
 *    (or Cache-Control) suppresses both defaults.
 *  - **Status**: statusCode and status are the same numeric value, statusMessage and
 *    statusText are the same reason phrase. An empty statusMessage lets the writer use the
 *    standard phrase of the code (200 becomes "200 OK"); a custom one is written verbatim
 *    after the code. ok is true exactly for the 2xx range.
 *  - **Headers, cookies and trailers**: headers is the live Headers collection; cookies
 *    collects every Set-Cookie header as HttpCookie objects and addCookie queues one more;
 *    addTrailers queues the trailer section sent after a chunked body (see HttpMessage).
 *  - **Fetch metadata**: on a response produced by the client, url is the final URL after
 *    the redirects were followed, redirected reports whether that happened and type is the
 *    Fetch type ("basic", or "error" for Response.error()); a hand-built response keeps
 *    them empty, false and "basic".
 *  - **Web Response form**: new http.Response(body, options) and the static json, redirect
 *    and error factories mirror the WHATWG Response constructors; accepted bodies are
 *    string, Buffer, Blob, FormData, URLSearchParams and seekable streams.
 *
 *  Obtained from:
 *  - `request.response` in an http.Server handler — the reply of the request being served;
 *  - `http.getSync(...)`, `http.requestSync(...)`, `http.fetch(...)` and the other client
 *    functions — the answer, body already readable;
 *  - `new http.Response()` / `new http.Response(body, options)` — a message built in memory
 *    and serialized with sendTo();
 *  - `http.Response.json()`, `http.Response.redirect()` and `http.Response.error()` — the
 *    Web-style static factories.
 *
 *  Example 1 — write a status, a header and the body in a handler:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  const server = new http.Server(0, (req) => {
 *      const res = req.response;
 *      res.statusCode = 201;
 *      res.setHeader('Content-Type', 'text/plain');
 *      res.write('created');
 *  });
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const res = http.getSync('http://127.0.0.1:' + port + '/items');
 *  console.log(res.statusCode, res.statusMessage); // 201 Created
 *  console.log(res.text()); // created
 *
 *  server.stop();
 *  ```
 *
 *  Example 2 — build a response in memory and serialize it:
 *  ```JavaScript
 *  const http = require('http');
 *  const io = require('io');
 *
 *  const res = http.Response.json({ ok: true }, { status: 201, statusText: 'Created' });
 *  console.log(res.statusCode, res.statusMessage, res.ok); // 201 Created true
 *  console.log(res.firstHeader('Content-Type')); // application/json
 *
 *  const wire = new io.MemoryStream();
 *  res.sendTo(wire);
 *  wire.rewind();
 *  console.log(wire.readAll().toString().split('\r\n')[0]); // HTTP/1.1 201 Created
 *  ```
 *
 *  Example 3 — cookies and two writes seen by a client:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  const server = new http.Server(0, (req) => {
 *      const res = req.response;
 *      res.addCookie({ name: 'seen', value: '1', httpOnly: true });
 *      res.write('part1');
 *      res.write('part2');
 *  });
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const res = http.getSync('http://127.0.0.1:' + port + '/');
 *  console.log(res.text()); // part1part2
 *  console.log(res.cookies[0].name, res.cookies[0].httpOnly); // seen true
 *
 *  server.stop();
 *  ```
 *
 *  Notes:
 *  - write appends bytes and its return value is not the number of bytes sent; do not use
 *    it as the handler result (see HttpServer for the handler contract).
 *  - A response is not reusable after sendTo()/send(); readFrom() parses a received
 *    response from a BufferedStream.
 *
 */
declare class Class_HttpResponse extends Class_HttpMessage {
    /**
     * @description Creates an empty 200 response
     *
     *      The message starts with statusCode 200 and an empty statusMessage (the writer then
     *      fills in the standard phrase), no headers, no trailers and an empty body; ok is true
     *      and type is "basic". Assign the status and write the body with write()/json(); the
     *      Web-style constructor and the static factories build a complete response in one
     *      call.
     *
     */
    constructor();

    /**
     * @description Creates a response from a body and options (Web API compatible)
     *
     *      body may be null or undefined for no body, a string, Buffer, Blob, FormData,
     *      URLSearchParams or a seekable stream; a Content-Type is added when the options do
     *      not provide one (text/plain;charset=UTF-8 for strings, application/octet-stream for
     *      binary data, multipart/form-data with a generated boundary for FormData and plain
     *      objects). options supports status, statusText and headers, where headers may be an
     *      object or a Headers collection and replaces any default. Matches the WHATWG
     *      `new Response(body, init)`.
     *
     *      @param body the body: string, Buffer, Blob, FormData, URLSearchParams, stream or null
     *      @param options the options object, supporting status, statusText and headers
     *
     */
    constructor(body: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    });

    /**
     * @description Queries and sets the numeric status code
     *
     *      Default 200; the value is written verbatim into the status line and drives ok and the
     *      computed reason phrase, while the parser sets it from a received status line.
     *      statusCode is the primary name and status is an alias.
     *
     */
    statusCode: number;

    /**
     * @description Queries and sets the reason phrase
     *
     *      Empty by default: the writer then derives the standard phrase of the status code
     *      ("OK" for 200, "Not Found" for 404, "<code> Unknown" for an unknown code). A
     *      non-empty value is written after the code as given, so it may differ from the
     *      standard text. statusText is an alias.
     *
     */
    statusMessage: string;

    /**
     * @description Alias of statusMessage, provided by the Web API
     *
     *      Reads and writes the same value as statusMessage. MDN's Response.statusText is
     *      always the standard phrase; in fibjs a custom value set here is written to the wire
     *      verbatim.
     *
     */
    statusText: string;

    /**
     * @description Alias of statusCode
     *
     *      Reads and writes the same numeric value as statusCode, so the two names never
     *      disagree.
     *
     */
    status: number;

    /**
     * @description Whether the status code is in the 2xx range, read-only
     *
     *      Computed from the current statusCode (200-299) like the Web Response.ok;
     *      Response.error() is the notable factory with a non-2xx status (0). It only reflects
     *      the code: a hand-built 500 reports false and a hand-built 204 reports true.
     *
     */
    readonly ok: boolean;

    /**
     * @description Sets the status code and appends response headers
     *
     *      Equivalent to assigning statusCode and then calling appendHeader(headers): existing
     *      headers are kept and the entries of the object or Headers collection are added. The
     *      reason phrase is left untouched. See the three-argument overload for an explicit
     *      status message. Returns the response itself, so calls can be chained.
     *      @param statusCode specifies the return status of the response message
     *      @param headers specifies the response headers to add to the response message
     *      @return the current response object
     *
     */
    writeHead(statusCode: number, headers?: FIBJS.HeaderMap): Class_HttpResponse;

    /**
     * @description Sets the status code and reason phrase and appends response headers
     *
     *      Same as the two-argument overload plus an explicit statusMessage; headers are
     *      appended, not replaced. Returns the response itself, so calls can be chained.
     *      @param statusCode specifies the return status of the response message
     *      @param statusMessage specifies the return message of the response message
     *      @param headers specifies the response headers to add to the response message
     *      @return the current response object
     *
     */
    writeHead(statusCode: number, statusMessage: string, headers?: FIBJS.HeaderMap): Class_HttpResponse;

    /**
     * @description The Set-Cookie headers as an array of HttpCookie objects, read-only
     *
     *      Parsed once from every Set-Cookie header and cached; addCookie() appends to the same
     *      list and the whole list is serialized when the response is sent. The objects are a
     *      read view: mutating one does not rewrite the header.
     *
     *      Example — collect the cookies of a response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.appendHeader('Set-Cookie', 'a=1; Path=/');
     *      res.addCookie({ name: 'b', value: '2' });
     *      console.log(res.cookies.map((c) => c.name).join(',')); // a,b
     *      ```
     *
     */
    readonly cookies: Class_HttpCookie[];

    /**
     * @description Queues a cookie to be sent with the response
     *
     *      cookie may be an HttpCookie object or an options object accepted by the HttpCookie
     *      constructor (name, value, path, domain, expires, secure, httpOnly, ...). The cookie
     *      is appended as one more Set-Cookie header when the response is serialized, after the
     *      values already present.
     *      @param cookie the cookie to add
     *
     */
    addCookie(cookie: Class_HttpCookie | FIBJS.HttpCookieOptions): void;

    /**
     * @description Sends a 302 redirect to the client
     *
     *      Sets statusCode to 302 and Location to the URL; the body is not touched. Equivalent
     *      to redirect(302, url). 301, 302, 303, 307 and 308 are accepted by the explicit
     *      overload, while the static factory Response.redirect() writes any status without
     *      validating it.
     *      @param url the redirect address
     *
     */
    redirect(url: string): void;

    /**
     * @description Sends a redirect with an explicit status code
     *
     *      301, 302, 303, 307 and 308 are accepted, the set the Web standard allows;
     *      any other code throws ERR_INVALID_STATE ("Invalid statusCode ..., expected 301,
     *      302, 303, 307, or 308."). 303 turns a POST into a GET and 308 keeps the method,
     *      which is the usual pair for the two non-permanent redirects.
     *
     *      Example — answer a POST with 303 See Other:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.redirect(303, '/result');
     *      });
     *      server.start();
     *
     *      console.log(server.socket.localPort > 0); // true
     *      server.stop();
     *      ```
     *
     *      @param statusCode the return status; accepted values are 301, 302, 303, 307 and 308
     *      @param url the redirect address
     *
     */
    redirect(statusCode: number, url: string): void;

    /**
     * @description The final URL of a client response, read-only
     *
     *      Filled by the client functions after the request completes: the address after all
     *      followed redirects. Empty on a hand-built response. Matches the Web Response.url.
     *
     */
    readonly url: string;

    /**
     * @description Whether the client followed at least one redirect, read-only
     *
     *      False for a hand-built response and for a response received without redirects; true
     *      when autoRedirect followed a 30x answer. The intermediate redirect responses are not
     *      delivered; see autoRedirect in the http module. Matches the Web Response.redirected.
     *
     */
    readonly redirected: boolean;

    /**
     * @description The Fetch type of the response, read-only
     *
     *      "basic" for a normal response and "error" for a response produced by the static
     *      Response.error() factory; the Web values "cors" and "opaque" are never produced.
     *      The names follow the Fetch standard. The property is declared on the response only: an
     *      HttpRequest and a plain HttpMessage carry no type.
     *
     */
    readonly type: string;

    /**
     * @description Writes data as a JSON body, optionally setting status and headers
     *
     *      Serializes data with the json module, appends it to the body and sets Content-Type:
     *      application/json, replacing an existing value. options supports status, statusText
     *      and headers, which are applied before the body so they are visible on the wire.
     *      Calling json() without arguments instead reads the body as JSON, and the static
     *      Response.json() builds a new response.
     *
     *      Example — write JSON with a status and a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.json({ n: 1 }, { status: 202, statusText: 'Accepted', headers: { 'X-Job': '7' } });
     *      console.log(res.statusCode, res.statusMessage, res.firstHeader('X-Job')); // 202 Accepted 7
     *      console.log(res.text()); // {"n":1}
     *      ```
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return no data; the call writes the encoded body
     *
     */
    json(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): any;

    json(data: any, callback: (err: Error | undefined | null, retVal: any)=>any): void;

    json(data: any, options: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }, callback: (err: Error | undefined | null, retVal: any)=>any): void;

    /**
     * @description Writes data as a JSON body, optionally setting status and headers
     *
     *      Serializes data with the json module, appends it to the body and sets Content-Type:
     *      application/json, replacing an existing value. options supports status, statusText
     *      and headers, which are applied before the body so they are visible on the wire.
     *      Calling json() without arguments instead reads the body as JSON, and the static
     *      Response.json() builds a new response.
     *
     *      Example — write JSON with a status and a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.json({ n: 1 }, { status: 202, statusText: 'Accepted', headers: { 'X-Job': '7' } });
     *      console.log(res.statusCode, res.statusMessage, res.firstHeader('X-Job')); // 202 Accepted 7
     *      console.log(res.text()); // {"n":1}
     *      ```
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return no data; the call writes the encoded body
     *
     */
    jsonSync(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): any;

    /**
     * @description Writes data as a JSON body, optionally setting status and headers
     *
     *      Serializes data with the json module, appends it to the body and sets Content-Type:
     *      application/json, replacing an existing value. options supports status, statusText
     *      and headers, which are applied before the body so they are visible on the wire.
     *      Calling json() without arguments instead reads the body as JSON, and the static
     *      Response.json() builds a new response.
     *
     *      Example — write JSON with a status and a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.json({ n: 1 }, { status: 202, statusText: 'Accepted', headers: { 'X-Job': '7' } });
     *      console.log(res.statusCode, res.statusMessage, res.firstHeader('X-Job')); // 202 Accepted 7
     *      console.log(res.text()); // {"n":1}
     *      ```
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return no data; the call writes the encoded body
     *
     */
    jsonAsync(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): Promise<any>;

    /**
     * @description Parses the response body as JSON
     *
     *      The read form inherited from Message: the body is consumed and decoded, and the
     *      Content-Type must name a JSON media type or the call throws ERR_INVALID_STATE
     *      ("Content-Type is missing." / "Invalid content type."). A buffered body can be read
     *      again after a rewind.
     *      @return the parsing result
     *
     */
    json(): any;

    json(callback: (err: Error | undefined | null, retVal: any)=>any): void;

    /**
     * @description Parses the response body as JSON
     *
     *      The read form inherited from Message: the body is consumed and decoded, and the
     *      Content-Type must name a JSON media type or the call throws ERR_INVALID_STATE
     *      ("Content-Type is missing." / "Invalid content type."). A buffered body can be read
     *      again after a rewind.
     *      @return the parsing result
     *
     */
    jsonSync(): any;

    /**
     * @description Parses the response body as JSON
     *
     *      The read form inherited from Message: the body is consumed and decoded, and the
     *      Content-Type must name a JSON media type or the call throws ERR_INVALID_STATE
     *      ("Content-Type is missing." / "Invalid content type."). A buffered body can be read
     *      again after a rewind.
     *      @return the parsing result
     *
     */
    jsonAsync(): Promise<any>;

    /**
     * @description Creates a response with a JSON body (static factory)
     *
     *      The returned response carries Content-Type: application/json, status 200 and the
     *      given options (status, statusText and headers), like the body constructor. The Web
     *      standard Response.json() has the same name.
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return a new HttpResponse object
     *
     */
    static json(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): Class_HttpResponse;

    /**
     * @description Creates a redirect response (static factory)
     *
     *      Sets statusCode to status (default 302) and Location to the URL; unlike the instance
     *      redirect() it validates nothing. Matches the Web Response.redirect(url, status).
     *      @param url the redirect target URL
     *      @param status the redirect status code, default is 302
     *      @return a new HttpResponse object
     *
     */
    static redirect(url: string, status?: number): Class_HttpResponse;

    /**
     * @description Creates an error response (static factory)
     *
     *      The result has statusCode 0, type "error" and ok false, matching the Web
     *      Response.error(); its body is empty. Fetch-style callers can use it to report a
     *      network-level failure instead of throwing.
     *      @return a new HttpResponse object with type="error"
     *
     */
    static error(): Class_HttpResponse;

    /**
     * @description Marks the response headers as flushed for stream-style consumers
     *
     *      fibjs buffers a server reply until the handler returns, so there is no
     *      separate header block to put on the wire at this point; the call records
     *      that headers were flushed, makes headersSent report true and returns the
     *      response itself. The reply is still serialized once the handler finishes,
     *      which keeps existing buffered handler behavior intact while satisfying code
     *      that calls flushHeaders() before writing a streaming body.
     *
     *      Example — flush headers before writing a body:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.setHeader('Content-Type', 'text/plain');
     *      res.flushHeaders();
     *      res.write('body');
     *      console.log(res.headersSent); // true
     *      console.log(res.text());      // body
     *      ```
     *      @return the response itself for chaining
     *
     */
    flushHeaders(): Class_HttpResponse;

    /**
     * @description Marks the response as destroyed and closes its body when present
     *
     *      Sets the destroyed flag so writable reports false and writableFinished
     *      reports false; a body stream attached to the response is closed when this is
     *      safe. The call accepts an optional error value for compatibility with
     *      stream.destroy(error), ignores it and returns the response itself. It does
     *      not stop the server or close other connections.
     *
     *      Example — destroy a response built in memory:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response('abc');
     *      res.destroy();
     *      console.log(res.destroyed, res.writable); // true false
     *      ```
     *      @param err optional error value, accepted and ignored
     *      @return the response itself for chaining
     *
     */
    destroy(err?: any): Class_HttpResponse;

    /**
     * @description Whether the response has been destroyed, read-only
     *
     *      True once destroy() has been called on the response; a destroyed response
     *      reports writable false and keeps headersSent as previously reported.
     *
     *      Example — check the flag after destroy():
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.destroyed); // false
     *      res.destroy();
     *      console.log(res.destroyed); // true
     *      ```
     *
     */
    readonly destroyed: boolean;

    /**
     * @description Whether the response still accepts writes, read-only
     *
     *      True when the response has not been destroyed and has not been ended; a
     *      response that has been ended or destroyed reports false.
     *
     *      Example — read the writable flag:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.writable); // true
     *      res.destroy();
     *      console.log(res.writable); // false
     *      ```
     *
     */
    readonly writable: boolean;

    /**
     * @description Whether end() was called or the response was destroyed, read-only
     *
     *      True after the response body has been ended (the end() call or an end() with
     *      data) or after destroy(); a freshly constructed response reports false.
     *
     *      Example — read writableEnded around end():
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.writableEnded); // false
     *      res.end();
     *      console.log(res.writableEnded); // true
     *      ```
     *
     */
    readonly writableEnded: boolean;

    /**
     * @description Whether the response has finished sending or ending, read-only
     *
     *      True once the response has been sent to its destination or marked as ended;
     *      a destroyed response before sending reports false. This mirrors the Node
     *      stream writableFinished flag for server responses.
     *
     *      Example — observe writableFinished on a sent response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.writableFinished); // false
     *      res.end();
     *      console.log(res.writableFinished); // true
     *      ```
     *
     */
    readonly writableFinished: boolean;

    json(data: any): void;

    json(data: any, callback: (err: Error | undefined | null)=>any): void;

    jsonSync(data: any): void;

    jsonAsync(data: any): Promise<void>;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/HttpMessage.d.ts" />
/// <reference path="../interface/HttpCookie.d.ts" />
/**
 * The promise variant of the HttpResponse class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_HttpResponsePromise extends Class_HttpMessagePromise {
    /**
     * @description Creates an empty 200 response
     *
     *      The message starts with statusCode 200 and an empty statusMessage (the writer then
     *      fills in the standard phrase), no headers, no trailers and an empty body; ok is true
     *      and type is "basic". Assign the status and write the body with write()/json(); the
     *      Web-style constructor and the static factories build a complete response in one
     *      call.
     *
     */
    constructor();

    /**
     * @description Creates a response from a body and options (Web API compatible)
     *
     *      body may be null or undefined for no body, a string, Buffer, Blob, FormData,
     *      URLSearchParams or a seekable stream; a Content-Type is added when the options do
     *      not provide one (text/plain;charset=UTF-8 for strings, application/octet-stream for
     *      binary data, multipart/form-data with a generated boundary for FormData and plain
     *      objects). options supports status, statusText and headers, where headers may be an
     *      object or a Headers collection and replaces any default. Matches the WHATWG
     *      `new Response(body, init)`.
     *
     *      @param body the body: string, Buffer, Blob, FormData, URLSearchParams, stream or null
     *      @param options the options object, supporting status, statusText and headers
     *
     */
    constructor(body: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    });

    /**
     * @description Queries and sets the numeric status code
     *
     *      Default 200; the value is written verbatim into the status line and drives ok and the
     *      computed reason phrase, while the parser sets it from a received status line.
     *      statusCode is the primary name and status is an alias.
     *
     */
    statusCode: number;

    /**
     * @description Queries and sets the reason phrase
     *
     *      Empty by default: the writer then derives the standard phrase of the status code
     *      ("OK" for 200, "Not Found" for 404, "<code> Unknown" for an unknown code). A
     *      non-empty value is written after the code as given, so it may differ from the
     *      standard text. statusText is an alias.
     *
     */
    statusMessage: string;

    /**
     * @description Alias of statusMessage, provided by the Web API
     *
     *      Reads and writes the same value as statusMessage. MDN's Response.statusText is
     *      always the standard phrase; in fibjs a custom value set here is written to the wire
     *      verbatim.
     *
     */
    statusText: string;

    /**
     * @description Alias of statusCode
     *
     *      Reads and writes the same numeric value as statusCode, so the two names never
     *      disagree.
     *
     */
    status: number;

    /**
     * @description Whether the status code is in the 2xx range, read-only
     *
     *      Computed from the current statusCode (200-299) like the Web Response.ok;
     *      Response.error() is the notable factory with a non-2xx status (0). It only reflects
     *      the code: a hand-built 500 reports false and a hand-built 204 reports true.
     *
     */
    readonly ok: boolean;

    /**
     * @description Sets the status code and appends response headers
     *
     *      Equivalent to assigning statusCode and then calling appendHeader(headers): existing
     *      headers are kept and the entries of the object or Headers collection are added. The
     *      reason phrase is left untouched. See the three-argument overload for an explicit
     *      status message. Returns the response itself, so calls can be chained.
     *      @param statusCode specifies the return status of the response message
     *      @param headers specifies the response headers to add to the response message
     *      @return the current response object
     *
     */
    writeHead(statusCode: number, headers?: FIBJS.HeaderMap): Class_HttpResponse;

    /**
     * @description Sets the status code and reason phrase and appends response headers
     *
     *      Same as the two-argument overload plus an explicit statusMessage; headers are
     *      appended, not replaced. Returns the response itself, so calls can be chained.
     *      @param statusCode specifies the return status of the response message
     *      @param statusMessage specifies the return message of the response message
     *      @param headers specifies the response headers to add to the response message
     *      @return the current response object
     *
     */
    writeHead(statusCode: number, statusMessage: string, headers?: FIBJS.HeaderMap): Class_HttpResponse;

    /**
     * @description The Set-Cookie headers as an array of HttpCookie objects, read-only
     *
     *      Parsed once from every Set-Cookie header and cached; addCookie() appends to the same
     *      list and the whole list is serialized when the response is sent. The objects are a
     *      read view: mutating one does not rewrite the header.
     *
     *      Example — collect the cookies of a response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.appendHeader('Set-Cookie', 'a=1; Path=/');
     *      res.addCookie({ name: 'b', value: '2' });
     *      console.log(res.cookies.map((c) => c.name).join(',')); // a,b
     *      ```
     *
     */
    readonly cookies: Class_HttpCookie[];

    /**
     * @description Queues a cookie to be sent with the response
     *
     *      cookie may be an HttpCookie object or an options object accepted by the HttpCookie
     *      constructor (name, value, path, domain, expires, secure, httpOnly, ...). The cookie
     *      is appended as one more Set-Cookie header when the response is serialized, after the
     *      values already present.
     *      @param cookie the cookie to add
     *
     */
    addCookie(cookie: Class_HttpCookie | FIBJS.HttpCookieOptions): void;

    /**
     * @description Sends a 302 redirect to the client
     *
     *      Sets statusCode to 302 and Location to the URL; the body is not touched. Equivalent
     *      to redirect(302, url). 301, 302, 303, 307 and 308 are accepted by the explicit
     *      overload, while the static factory Response.redirect() writes any status without
     *      validating it.
     *      @param url the redirect address
     *
     */
    redirect(url: string): void;

    /**
     * @description Sends a redirect with an explicit status code
     *
     *      301, 302, 303, 307 and 308 are accepted, the set the Web standard allows;
     *      any other code throws ERR_INVALID_STATE ("Invalid statusCode ..., expected 301,
     *      302, 303, 307, or 308."). 303 turns a POST into a GET and 308 keeps the method,
     *      which is the usual pair for the two non-permanent redirects.
     *
     *      Example — answer a POST with 303 See Other:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.redirect(303, '/result');
     *      });
     *      server.start();
     *
     *      console.log(server.socket.localPort > 0); // true
     *      server.stop();
     *      ```
     *
     *      @param statusCode the return status; accepted values are 301, 302, 303, 307 and 308
     *      @param url the redirect address
     *
     */
    redirect(statusCode: number, url: string): void;

    /**
     * @description The final URL of a client response, read-only
     *
     *      Filled by the client functions after the request completes: the address after all
     *      followed redirects. Empty on a hand-built response. Matches the Web Response.url.
     *
     */
    readonly url: string;

    /**
     * @description Whether the client followed at least one redirect, read-only
     *
     *      False for a hand-built response and for a response received without redirects; true
     *      when autoRedirect followed a 30x answer. The intermediate redirect responses are not
     *      delivered; see autoRedirect in the http module. Matches the Web Response.redirected.
     *
     */
    readonly redirected: boolean;

    /**
     * @description The Fetch type of the response, read-only
     *
     *      "basic" for a normal response and "error" for a response produced by the static
     *      Response.error() factory; the Web values "cors" and "opaque" are never produced.
     *      The names follow the Fetch standard. The property is declared on the response only: an
     *      HttpRequest and a plain HttpMessage carry no type.
     *
     */
    readonly type: string;

    /**
     * @description Writes data as a JSON body, optionally setting status and headers
     *
     *      Serializes data with the json module, appends it to the body and sets Content-Type:
     *      application/json, replacing an existing value. options supports status, statusText
     *      and headers, which are applied before the body so they are visible on the wire.
     *      Calling json() without arguments instead reads the body as JSON, and the static
     *      Response.json() builds a new response.
     *
     *      Example — write JSON with a status and a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.json({ n: 1 }, { status: 202, statusText: 'Accepted', headers: { 'X-Job': '7' } });
     *      console.log(res.statusCode, res.statusMessage, res.firstHeader('X-Job')); // 202 Accepted 7
     *      console.log(res.text()); // {"n":1}
     *      ```
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return no data; the call writes the encoded body
     *
     */
    json(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): Promise<any>;

    /**
     * @description Writes data as a JSON body, optionally setting status and headers
     *
     *      Serializes data with the json module, appends it to the body and sets Content-Type:
     *      application/json, replacing an existing value. options supports status, statusText
     *      and headers, which are applied before the body so they are visible on the wire.
     *      Calling json() without arguments instead reads the body as JSON, and the static
     *      Response.json() builds a new response.
     *
     *      Example — write JSON with a status and a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.json({ n: 1 }, { status: 202, statusText: 'Accepted', headers: { 'X-Job': '7' } });
     *      console.log(res.statusCode, res.statusMessage, res.firstHeader('X-Job')); // 202 Accepted 7
     *      console.log(res.text()); // {"n":1}
     *      ```
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return no data; the call writes the encoded body
     *
     */
    jsonSync(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): any;

    /**
     * @description Writes data as a JSON body, optionally setting status and headers
     *
     *      Serializes data with the json module, appends it to the body and sets Content-Type:
     *      application/json, replacing an existing value. options supports status, statusText
     *      and headers, which are applied before the body so they are visible on the wire.
     *      Calling json() without arguments instead reads the body as JSON, and the static
     *      Response.json() builds a new response.
     *
     *      Example — write JSON with a status and a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.json({ n: 1 }, { status: 202, statusText: 'Accepted', headers: { 'X-Job': '7' } });
     *      console.log(res.statusCode, res.statusMessage, res.firstHeader('X-Job')); // 202 Accepted 7
     *      console.log(res.text()); // {"n":1}
     *      ```
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return no data; the call writes the encoded body
     *
     */
    jsonAsync(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): Promise<any>;

    /**
     * @description Parses the response body as JSON
     *
     *      The read form inherited from Message: the body is consumed and decoded, and the
     *      Content-Type must name a JSON media type or the call throws ERR_INVALID_STATE
     *      ("Content-Type is missing." / "Invalid content type."). A buffered body can be read
     *      again after a rewind.
     *      @return the parsing result
     *
     */
    json(): Promise<unknown>;

    /**
     * @description Parses the response body as JSON
     *
     *      The read form inherited from Message: the body is consumed and decoded, and the
     *      Content-Type must name a JSON media type or the call throws ERR_INVALID_STATE
     *      ("Content-Type is missing." / "Invalid content type."). A buffered body can be read
     *      again after a rewind.
     *      @return the parsing result
     *
     */
    jsonSync(): any;

    /**
     * @description Parses the response body as JSON
     *
     *      The read form inherited from Message: the body is consumed and decoded, and the
     *      Content-Type must name a JSON media type or the call throws ERR_INVALID_STATE
     *      ("Content-Type is missing." / "Invalid content type."). A buffered body can be read
     *      again after a rewind.
     *      @return the parsing result
     *
     */
    jsonAsync(): Promise<any>;

    /**
     * @description Creates a response with a JSON body (static factory)
     *
     *      The returned response carries Content-Type: application/json, status 200 and the
     *      given options (status, statusText and headers), like the body constructor. The Web
     *      standard Response.json() has the same name.
     *      @param data the data to serialize to JSON
     *      @param options the options object, supporting status, statusText and headers
     *      @return a new HttpResponse object
     *
     */
    static json(data: any, options?: {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    }): Class_HttpResponsePromise;

    /**
     * @description Creates a redirect response (static factory)
     *
     *      Sets statusCode to status (default 302) and Location to the URL; unlike the instance
     *      redirect() it validates nothing. Matches the Web Response.redirect(url, status).
     *      @param url the redirect target URL
     *      @param status the redirect status code, default is 302
     *      @return a new HttpResponse object
     *
     */
    static redirect(url: string, status?: number): Class_HttpResponsePromise;

    /**
     * @description Creates an error response (static factory)
     *
     *      The result has statusCode 0, type "error" and ok false, matching the Web
     *      Response.error(); its body is empty. Fetch-style callers can use it to report a
     *      network-level failure instead of throwing.
     *      @return a new HttpResponse object with type="error"
     *
     */
    static error(): Class_HttpResponsePromise;

    /**
     * @description Marks the response headers as flushed for stream-style consumers
     *
     *      fibjs buffers a server reply until the handler returns, so there is no
     *      separate header block to put on the wire at this point; the call records
     *      that headers were flushed, makes headersSent report true and returns the
     *      response itself. The reply is still serialized once the handler finishes,
     *      which keeps existing buffered handler behavior intact while satisfying code
     *      that calls flushHeaders() before writing a streaming body.
     *
     *      Example — flush headers before writing a body:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.setHeader('Content-Type', 'text/plain');
     *      res.flushHeaders();
     *      res.write('body');
     *      console.log(res.headersSent); // true
     *      console.log(res.text());      // body
     *      ```
     *      @return the response itself for chaining
     *
     */
    flushHeaders(): Class_HttpResponse;

    /**
     * @description Marks the response as destroyed and closes its body when present
     *
     *      Sets the destroyed flag so writable reports false and writableFinished
     *      reports false; a body stream attached to the response is closed when this is
     *      safe. The call accepts an optional error value for compatibility with
     *      stream.destroy(error), ignores it and returns the response itself. It does
     *      not stop the server or close other connections.
     *
     *      Example — destroy a response built in memory:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response('abc');
     *      res.destroy();
     *      console.log(res.destroyed, res.writable); // true false
     *      ```
     *      @param err optional error value, accepted and ignored
     *      @return the response itself for chaining
     *
     */
    destroy(err?: any): Class_HttpResponse;

    /**
     * @description Whether the response has been destroyed, read-only
     *
     *      True once destroy() has been called on the response; a destroyed response
     *      reports writable false and keeps headersSent as previously reported.
     *
     *      Example — check the flag after destroy():
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.destroyed); // false
     *      res.destroy();
     *      console.log(res.destroyed); // true
     *      ```
     *
     */
    readonly destroyed: boolean;

    /**
     * @description Whether the response still accepts writes, read-only
     *
     *      True when the response has not been destroyed and has not been ended; a
     *      response that has been ended or destroyed reports false.
     *
     *      Example — read the writable flag:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.writable); // true
     *      res.destroy();
     *      console.log(res.writable); // false
     *      ```
     *
     */
    readonly writable: boolean;

    /**
     * @description Whether end() was called or the response was destroyed, read-only
     *
     *      True after the response body has been ended (the end() call or an end() with
     *      data) or after destroy(); a freshly constructed response reports false.
     *
     *      Example — read writableEnded around end():
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.writableEnded); // false
     *      res.end();
     *      console.log(res.writableEnded); // true
     *      ```
     *
     */
    readonly writableEnded: boolean;

    /**
     * @description Whether the response has finished sending or ending, read-only
     *
     *      True once the response has been sent to its destination or marked as ended;
     *      a destroyed response before sending reports false. This mirrors the Node
     *      stream writableFinished flag for server responses.
     *
     *      Example — observe writableFinished on a sent response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      console.log(res.writableFinished); // false
     *      res.end();
     *      console.log(res.writableFinished); // true
     *      ```
     *
     */
    readonly writableFinished: boolean;

    json(data: any): Promise<void>;

    jsonSync(data: any): void;

    jsonAsync(data: any): Promise<void>;

}


declare namespace Class_HttpResponse {
    const promises: {
        readonly json: (data: any, options?: {
            status?: number;
            statusText?: string;
            headers?: Class_Headers | FIBJS.HeaderMap;
        })=>Class_HttpResponse;
        readonly redirect: (url: string, status?: number)=>Class_HttpResponse;
        readonly error: ()=>Class_HttpResponse;
    };

}

