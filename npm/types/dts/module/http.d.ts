/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/HttpRequest.d.ts" />
/// <reference path="../interface/HttpResponse.d.ts" />
/// <reference path="../interface/HttpMessage.d.ts" />
/// <reference path="../interface/Headers.d.ts" />
/// <reference path="../interface/HttpCookie.d.ts" />
/// <reference path="../interface/HttpServer.d.ts" />
/// <reference path="../interface/HttpClient.d.ts" />
/// <reference path="../interface/HttpsServer.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/HttpHandler.d.ts" />
/// <reference path="../interface/HttpRepeater.d.ts" />
/// <reference path="../interface/Handler.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/// <reference path="../interface/UrlObject.d.ts" />
/**
 * @description The http module provides HTTP client and server capabilities: creating HTTP/HTTPS servers, sending requests, handling requests and responses, cookies, proxies and compression
 *
 *  Main capabilities:
 *
 *  - **Servers**: `Server` and `createServer` create HTTP servers, `HttpsServer` serves HTTPS with a
 *    SecureContext; `fileHandler` serves a directory as static files, `Repeater` forwards requests to
 *    another address and `Handler` wraps a handler for reuse;
 *  - **Clients**: `Client` (alias `Agent`) creates an independent client with its own connection pool,
 *    cookies and defaults; `requestSync`, `getSync`, `postSync`, `delSync`, `putSync`, `patchSync` and
 *    `headSync` send requests synchronously and return an HttpResponse; `request`, `get`, `post`,
 *    `del`, `put`, `patch` and `head` send requests asynchronously and deliver the response through a
 *    callback or the `'response'` event; `fetch` implements the Web Fetch API, including `file:` URLs;
 *  - **Messages**: `Request` (alias `IncomingMessage`), `Response` (alias `ServerResponse`), `Headers`
 *    and `Cookie`;
 *  - **General information**: `STATUS_CODES` maps a status code to its reason phrase and `METHODS`
 *    lists the request methods supported by the parser.
 *
 *  Module-level properties (`keepAlive`, `timeout`, `enableCookie`, `autoRedirect`, `enableEncoding`,
 *  `enableH2`, `maxHeadersCount`, `maxHeaderSize`, `maxChunkSize`, `maxBodySize`, `userAgent`,
 *  `poolTimeout`, `maxFreeSockets`) configure the module-level client used by the functions above:
 *  a change affects later requests, but HttpClient instances created with `new Client(...)` keep
 *  their own settings.
 *
 *  Concepts:
 *
 *  - **Call styles**: fibjs is synchronous-first. `requestSync`/`getSync`/... block the current fiber
 *    and return the HttpResponse directly. The event-style `request`/`get`/... return an HttpRequest
 *    immediately and deliver the response later through the callback argument or the `'response'`
 *    event; `get` and `head` send automatically, while `request` and
 *    post/put/del/patch wait for `end()` before sending. Each returned HttpRequest keeps the response
 *    in its `response` property as well.
 *  - **keep-alive and connection reuse**: with `keepAlive` enabled (the default) a client returns a
 *    finished HTTP/1.1 connection to its pool and reuses it for later requests to the same host.
 *    Idle pooled connections expire after `poolTimeout` milliseconds and at most `maxFreeSockets`
 *    are kept. Set `keepAlive` to false for one connection per request. HTTP/2 sessions are cached
 *    separately and shared process-wide by origin, proxy, SNI and TLS identity (`enableH2`).
 *  - **Chunked transfer encoding**: a request or response without a known `Content-Length` is sent
 *    with `Transfer-Encoding: chunked`; the body is streamed chunk by chunk and ends with the zero
 *    chunk. fibjs exposes the body as a stream in both directions, so large messages need not be
 *    buffered in memory.
 *  - **Streaming**: request bodies can be a SeekableStream (a rewindable stream such as
 *    io.MemoryStream or fs.createReadStream) or any value converted to a buffer; response bodies are
 *    read from `response.body` with `read`/`readAll`. A SeekableStream body must be rewindable
 *    because a redirected request may be sent again.
 *  - **Redirects**: with `autoRedirect` enabled (the default) the client follows 301, 302, 303, 307
 *    and 308 responses; 303 switches the method to GET and drops the body, other statuses keep the
 *    method and body. There is no redirect count limit: a URL seen before raises a cyclic redirect
 *    error. Set `autoRedirect` to false to receive the redirect response itself.
 *  - **Timeouts**: `timeout` is the maximum time of a whole request in milliseconds; 0 (the default)
 *    means no timeout. The per-request `timeout` option overrides the client setting, and a timeout
 *    fails the request with error number 20021. `poolTimeout` only controls how long an idle pooled
 *    connection may be reused. An `AbortSignal` can cancel a request at any time and fails it with
 *    an AbortError (or a TimeoutError for AbortSignal.timeout).
 *  - **Compression**: with `enableEncoding` enabled (the default) the client sends
 *    `Accept-Encoding: gzip, deflate` and transparently decompresses gzip/deflate response bodies,
 *    removing the `Content-Encoding` and `Content-Length` headers. Set it to false to receive the
 *    compressed bytes.
 *  - **Cookies**: a client with `enableCookie` enabled (the default) stores the `Set-Cookie` headers
 *    of every response in its `cookies` list and sends the matching cookies back on later requests
 *    to the same domain and path; cookies marked `secure` are only sent over HTTPS.
 *  - **Proxy**: a client routes requests through the proxy from its `proxyEnv` object or, when
 *    `setGlobalProxyFromEnv` is called, from the process environment. `HTTP_PROXY`/`http_proxy`,
 *    `HTTPS_PROXY`/`https_proxy` and `NO_PROXY`/`no_proxy` are recognized. Connections to
 *    localhost, 127.0.0.1 and ::1 always bypass the proxy.
 *  - **TLS options**: HttpClient accepts the options of tls.createSecureContext (such as `ca`,
 *    `cert`, `key`, `passphrase`, `ciphers`, `secureProtocol` and `rejectUnauthorized`), so an HTTPS
 *    client can trust a private CA or present a client certificate. Passing a SecureContext object
 *    creates the client directly from it.
 *  - **Aliases and unsupported options**: `require('https')` returns this same module, there is no separate
 *    https module and no `globalAgent`; the module also provides synchronous forms of the
 *    request functions; the client keeps a cookie jar and follows redirects and decompresses
 *    bodies automatically; `request.setTimeout` sets the connection idle timeout and runs its
 *    callback when it expires; and the
 *    options such as `auth`, `createConnection`, `lookup`, `family`, `insecureHTTPParser`,
 *    `joinDuplicateHeaders`, `localPort` and `socketPath` are not supported (basic authentication
 *    can be written into the URL as `http://user:pass@host/`).
 *
 *  Import:
 *  ```JavaScript
 *  const http = require('http');
 *  const https = require('https'); // require('https') === require('http')
 *  ```
 *
 *  Example 1 — a local server and a synchronous request:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  // port 0 lets the system choose a free port
 *  const server = new http.Server(0, (req) => {
 *      req.response.write('Hello ' + req.address);
 *  });
 *
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const resp = http.getSync('http://127.0.0.1:' + port + '/world');
 *  console.log(resp.statusCode, resp.text()); // 200 Hello /world
 *
 *  server.stop();
 *  ```
 *
 *  Example 2 — POST JSON and read the response as JSON:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  const server = new http.Server(0, (req) => {
 *      const body = req.body ? req.body.readAll().toString() : '{}';
 *      req.response.json({ method: req.method, received: JSON.parse(body) });
 *  });
 *
 *  server.start();
 *  const port = server.socket.localPort;
 *  const url = 'http://127.0.0.1:' + port + '/api';
 *
 *  const resp = http.postSync(url, { json: { name: 'fibjs' } });
 *  console.log(resp.json()); // { method: 'POST', received: { name: 'fibjs' } }
 *
 *  server.stop();
 *  ```
 *
 *  Example 3 — event-style request and streaming response:
 *  ```JavaScript
 *  const http = require('http');
 *  const coroutine = require('coroutine');
 *
 *  const server = new http.Server(0, (req) => {
 *      req.response.write('first');
 *      req.response.write('second');
 *  });
 *
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const done = new coroutine.Event();
 *  // get() sends the request automatically; request()/post() need end()
 *  http.get('http://127.0.0.1:' + port + '/stream', (resp) => {
 *      console.log(resp.body.read(5).toString()); // first
 *      console.log(resp.body.readAll().toString()); // second
 *      done.set();
 *  });
 *  done.wait();
 *
 *  server.stop();
 *  ```
 *
 *  Example 4 — redirects and per-request timeouts:
 *  ```JavaScript
 *  const http = require('http');
 *  const coroutine = require('coroutine');
 *
 *  const server = new http.Server(0, (req) => {
 *      if (req.address === '/old') {
 *          req.response.redirect('/new');
 *      } else if (req.address === '/slow') {
 *          coroutine.sleep(500);
 *          req.response.write('slow');
 *      } else {
 *          req.response.write('new target');
 *      }
 *  });
 *
 *  server.start();
 *  const port = server.socket.localPort;
 *  const url = 'http://127.0.0.1:' + port;
 *
 *  console.log(http.getSync(url + '/old').text()); // new target
 *
 *  // a shorter client timeout fails with error 20021
 *  const client = new http.Client({ timeout: 100 });
 *  try {
 *      client.getSync(url + '/slow');
 *  } catch (e) {
 *      console.log(e.number, e.message);
 *  }
 *  client.destroy();
 *
 *  server.stop();
 *  ```
 *
 *  Notes:
 *
 *  - `requestSync` and its siblings return an HttpResponse whose body is already available; the
 *    event-style functions return an HttpRequest, and its `response` property is filled when the
 *    response arrives.
 *  - `maxChunkSize` (default 2 MB) limits one chunk of a chunked message; `maxBodySize` (default -1)
 *    limits the whole body in MB and `maxHeadersCount`/`maxHeaderSize` limit the request headers.
 *    A body that exceeds `maxBodySize` fails with ERR_INVALID_STATE.
 *  - `http.cookies`, the module properties and the module-level request functions all operate on one
 *    hidden global client, so `http.cookies` only contains the cookies collected through them.
 *  - `fileHandler` generates `Cache-Control` and `Last-Modified` headers when asked to; see its
 *    own documentation for the options.
 *
 */
declare module 'http' {
    /**
     * @description The HttpRequest class, used to create request objects
     *
     *      Same object as the HttpRequest class: `new http.Request()` creates an empty request and
     *      `new http.Request(url, opts)` creates one from a URL and options following the Fetch Request
     *      constructor; the `IncomingMessage` alias below covers the received-message spelling.
     *
     */
    const Request: typeof Class_HttpRequest;

    type Request = Class_HttpRequest;

    /**
     * @description Compatibility alias, equivalent to HttpRequest
     *
     *      Provided so that code written for the `http.IncomingMessage` name keeps working; the
     *      object is the HttpRequest class itself, not a separate class.
     *
     */
    const IncomingMessage: typeof Class_HttpRequest;

    type IncomingMessage = Class_HttpRequest;

    /**
     * @description The HttpResponse class, used to create response objects
     *
     *      Same object as the HttpResponse class: servers build the reply through the `response`
     *      property of an HttpRequest, and clients receive one from the sync request functions or from
     *      `fetch`; the `ServerResponse` alias below is the same class.
     *
     */
    const Response: typeof Class_HttpResponse;

    type Response = Class_HttpResponse;

    /**
     * @description Compatibility alias, equivalent to HttpResponse
     *
     *      Provided so that code written for the `http.ServerResponse` name keeps working; the
     *      object is the HttpResponse class itself, not a separate class.
     *
     */
    const ServerResponse: typeof Class_HttpResponse;

    type ServerResponse = Class_HttpResponse;

    /**
     * @description The HttpRequest class under the ClientRequest name, see HttpRequest
     *
     *      Alias of HttpRequest: `http.ClientRequest` is the class of the requests
     *      built by the client methods and by `new http.ClientRequest(...)`.
     *
     */
    const ClientRequest: typeof Class_HttpRequest;

    type ClientRequest = Class_HttpRequest;

    /**
     * @description The HttpMessage class under the OutgoingMessage name, see HttpMessage
     *
     *      Alias of HttpMessage, the base class of HttpRequest and HttpResponse:
     *      `new http.OutgoingMessage()` builds an empty message with the header and
     *      body methods of the base class.
     *
     */
    const OutgoingMessage: typeof Class_HttpMessage;

    type OutgoingMessage = Class_HttpMessage;

    /**
     * @description The Headers class, a case-insensitive name/value collection
     *
     *      Same object as the global `Headers` class (the WHATWG Fetch interface) and as the `headers`
     *      property of every HttpMessage. Name lookup is case-insensitive and duplicate names keep
     *      their values in order; see the Headers interface for `get`/`set`/`append`/`has`/`delete`
     *      and the iteration helpers.
     *
     */
    const Headers: typeof Class_Headers;

    type Headers = Class_Headers;

    /**
     * @description The HttpCookie class, used to create cookie objects
     *
     *      Same object as the HttpCookie class: `new http.Cookie(name, value, opts)` creates one from
     *      its parts, and every HttpMessage exposes the cookies it carries through the `cookies`
     *      property; the cookie jar is a feature of HttpClient.
     *
     */
    const Cookie: typeof Class_HttpCookie;

    type Cookie = Class_HttpCookie;

    /**
     * @description The HttpServer class, used to create HTTP servers
     *
     *      Same object as the HttpServer class, which derives from TcpServer: `new http.Server(port,
     *      handler)` binds a port immediately and `new http.Server(handler)` requires `listen()` before
     *      it serves. Use `HttpsServer` for TLS; the `createServer` factory returns one as well.
     *
     */
    const Server: typeof Class_HttpServer;

    type Server<Request extends typeof IncomingMessage = typeof IncomingMessage, Response extends typeof ServerResponse = typeof ServerResponse> = Class_HttpServer;

    /**
     * @description The HttpClient class, used to create independent HTTP clients
     *
     *      `new http.Client(options)` creates a client with its own connection pool, cookie jar and
     *      defaults; the module-level request functions use a hidden client with the module properties
     *      as its configuration.
     *
     */
    const Client: typeof Class_HttpClient;

    type Client = Class_HttpClient;

    /**
     * @description Compatibility alias, equivalent to HttpClient
     *
     *      Provided so that code written for the `http.Agent` name keeps working; the object is
     *      the HttpClient class itself. A client can be passed to a single request with the `agent`
     *      option instead of being used for every request.
     *
     */
    const Agent: typeof Class_HttpClient;

    type Agent = Class_HttpClient;

    /**
     * @description The HttpsServer class, used to create HTTPS servers
     *
     *      Same object as the HttpsServer class, which combines TcpServer with a SecureContext.
     *
     */
    const HttpsServer: typeof Class_HttpsServer;

    type HttpsServer = Class_HttpsServer;

    /**
     * @description Creates an http server
     *
     *      hdlr may be given in any of these forms:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(req, res) => any`, called with the HttpRequest and the HttpResponse of each request;
     *      - a routing map object, whose keys are match patterns and whose values are handlers in these same forms (see mq.Routing); a function value is called as `(req, ...captures)`, with the captured groups after the request (also readable as req.params) and the response available as `req.response`;
     *      - a path or address string: a directory served as static files, or an `http(s)://` address forwarded by a repeater.
     *
     *      The returned server is not bound to a port: call `listen(port)` (or `start()` after a port
     *      was given to the constructor) to serve requests.
     *
     *      Example — a router map with captured segments:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = http.createServer({
     *          '/hello/:name': (req, name) => {
     *              req.response.write('Hello ' + name);
     *          }
     *      });
     *
     *      server.listen(0);
     *      const port = server.socket.localPort;
     *      console.log(http.getSync('http://127.0.0.1:' + port + '/hello/fibjs').text());
     *
     *      server.stop();
     *      ```
     *      @param hdlr the request handler
     *      @return an HttpServer object that is not bound to a port; call listen() to start it
     *
     */
    function createServer(hdlr: FIBJS.HttpRouteMap): Class_HttpServer;

    /**
     * @description Creates an http server
     *
     *      hdlr may be given in any of these forms:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(req, res) => any`, called with the HttpRequest and the HttpResponse of each request;
     *      - a routing map object, whose keys are match patterns and whose values are handlers in these same forms (see mq.Routing); a function value is called as `(req, ...captures)`, with the captured groups after the request (also readable as req.params) and the response available as `req.response`;
     *      - a path or address string: a directory served as static files, or an `http(s)://` address forwarded by a repeater.
     *
     *      The returned server is not bound to a port: call `listen(port)` (or `start()` after a port
     *      was given to the constructor) to serve requests.
     *
     *      Example — a router map with captured segments:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = http.createServer({
     *          '/hello/:name': (req, name) => {
     *              req.response.write('Hello ' + name);
     *          }
     *      });
     *
     *      server.listen(0);
     *      const port = server.socket.localPort;
     *      console.log(http.getSync('http://127.0.0.1:' + port + '/hello/fibjs').text());
     *
     *      server.stop();
     *      ```
     *      @param hdlr the request handler
     *      @return an HttpServer object that is not bound to a port; call listen() to start it
     *
     */
    function createServer(hdlr: FIBJS.HttpServerInput): Class_HttpServer;

    /**
     * @description Creates an https server
     *
     *      options configures the TLS connection: the SecureContext object used by the server,
     *      or the TLS options object used to create one (the same object tls.createSecureContext
     *      accepts, for example `cert`, `key`, `ca` and `passphrase`).
     *
     *      hdlr may be given in the same forms as http.createServer:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(req, res) => any`, called with the HttpRequest and the HttpResponse of each request;
     *      - a routing map object, whose keys are match patterns and whose values are handlers in these same forms (see mq.Routing); a function value is called as `(req, ...captures)`, with the captured groups after the request (also readable as req.params) and the response available as `req.response`;
     *      - a path or address string: a directory served as static files, or an `http(s)://` address forwarded by a repeater.
     *      @param options the secure context or the TLS options used to create one
     *      @param hdlr the request handler
     *      @return an HttpsServer object that is not bound to a port; call listen() to start it
     *
     */
    function createServer(options: FIBJS.TlsOptions | Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpRouteMap): Class_HttpServer;

    /**
     * @description Creates an https server
     *
     *      options configures the TLS connection: the SecureContext object used by the server,
     *      or the TLS options object used to create one (the same object tls.createSecureContext
     *      accepts, for example `cert`, `key`, `ca` and `passphrase`).
     *
     *      hdlr may be given in the same forms as http.createServer:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(req, res) => any`, called with the HttpRequest and the HttpResponse of each request;
     *      - a routing map object, whose keys are match patterns and whose values are handlers in these same forms (see mq.Routing); a function value is called as `(req, ...captures)`, with the captured groups after the request (also readable as req.params) and the response available as `req.response`;
     *      - a path or address string: a directory served as static files, or an `http(s)://` address forwarded by a repeater.
     *      @param options the secure context or the TLS options used to create one
     *      @param hdlr the request handler
     *      @return an HttpsServer object that is not bound to a port; call listen() to start it
     *
     */
    function createServer(options: FIBJS.TlsOptions | Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpServerInput): Class_HttpServer;

    /**
     * @description Creates an http protocol handler object, see HttpHandler
     *
     *      Same object as the HttpHandler class, which wraps a plain function into a handler object
     *      that can be mounted on a server, a Chain or a Routing.
     *
     */
    const Handler: typeof Class_HttpHandler;

    type Handler = Class_HttpHandler;

    /**
     * @description Creates an http request repeater object, see HttpRepeater
     *
     *      Same object as the HttpRepeater class, which forwards requests to another http(s) address.
     *
     */
    const Repeater: typeof Class_HttpRepeater;

    type Repeater = Class_HttpRepeater;

    /**
     * @description Returns the collection of standard HTTP response status codes and their short descriptions
     *
     *      An object whose keys are the three-digit status codes and whose values are the reason
     *      phrases, for example STATUS_CODES[404] === 'Not Found'. The returned dictionary is a
     *      fresh StringMap snapshot.
     *
     */
    const STATUS_CODES: FIBJS.StringMap;

    /**
     * @description Returns an array of all method names (in uppercase) supported by the HTTP protocol
     *
     *      The parser accepts any token method, but this is the list it knows by name (currently 34
     *      entries such as 'GET', 'POST' and 'HEAD').
     *
     */
    const METHODS: string[];

    /**
     * @description Returns the HttpCookie object list of the module-level client
     *
     *      Contains the cookies collected by the request functions of the module (the hidden client);
     *      a client created with `new http.Client()` has its own list. The array itself is live: its
     *      entries are updated when the same cookie is set again.
     *
     */
    const cookies: Class_HttpCookie[];

    /**
     * @description Queries and sets whether the module-level client keeps connections alive
     *
     *      Enabled by default. When enabled, a connection that finished a request is kept in the
     *      client pool and reused for later requests to the same host until `poolTimeout` expires.
     *      Set to false to open one connection per request. A per-request `keepAlive` option overrides
     *      this setting.
     *
     */
    var keepAlive: boolean;

    /**
     * @description Queries and sets the request timeout in milliseconds
     *
     *      Default 0, which means no timeout. The timeout covers a whole request; when it expires the
     *      request fails with error number 20021. A per-request `timeout` option overrides this
     *      setting.
     *
     */
    var timeout: number;

    /**
     * @description Cookie feature switch of the module-level client, enabled by default
     *
     *      When enabled, Set-Cookie headers are stored in `cookies` and matching cookies are sent
     *      back with later requests. Set to false to ignore cookies completely.
     *
     */
    var enableCookie: boolean;

    /**
     * @description Automatic redirect feature switch, enabled by default
     *
     *      When enabled, 301, 302, 303, 307 and 308 responses are followed automatically; 303 switches
     *      the request to GET and drops the body. There is no redirect count limit, but a URL visited
     *      twice raises a cyclic redirect error. When disabled, the redirect response itself is
     *      returned.
     *
     */
    var autoRedirect: boolean;

    /**
     * @description Automatic decompression feature switch, enabled by default
     *
     *      When enabled, requests send `Accept-Encoding: gzip, deflate` and responses compressed with
     *      gzip or deflate are decompressed transparently, removing the Content-Encoding and
     *      Content-Length headers. When disabled, the raw compressed bytes are returned.
     *
     */
    var enableEncoding: boolean;

    /**
     * @description HTTP/2 automatic upgrade switch, enabled by default
     *
     *      When enabled, an HTTPS request negotiates the protocol through ALPN and uses HTTP/2 when
     *      the server supports it; the switch has no effect on plain HTTP requests. HTTP/2 sessions
     *      are cached and shared by origin, proxy, SNI and TLS identity, and `destroy()` clears the
     *      cache. Set to false to use HTTP/1.1 only.
     *
     */
    var enableH2: boolean;

    /**
     * @description Queries and sets the maximum number of request headers, default 128
     *
     *      Applies to the messages parsed and generated by the module-level client; a message can
     *      override it through its own `maxHeadersCount` property.
     *
     */
    var maxHeadersCount: number;

    /**
     * @description Queries and sets the maximum response header block size in bytes, default 8192
     *
     *      A response whose header block exceeds the limit is rejected.
     *
     */
    var maxHeaderSize: number;

    /**
     * @description Queries and sets the maximum chunk size in MB, default 2
     *
     *      Limits one chunk of a chunked request or response body; a chunk larger than the limit is
     *      rejected.
     *
     */
    var maxChunkSize: number;

    /**
     * @description Queries and sets the maximum body size in MB, default -1, no size limit
     *
     *      A response whose body exceeds the limit fails with ERR_INVALID_STATE; 0 rejects every
     *      body. Requests with a body larger than the limit are also rejected. A HEAD response is
     *      exempt because it has no body.
     *
     */
    var maxBodySize: number;

    /**
     * @description Queries and sets the browser identifier in http requests
     *
     *      Default 'curl/8.14.1'. Sent as the User-Agent header when the request does not set one;
     *      assign an empty string to omit the header.
     *
     */
    var userAgent: string;

    /**
     * @description Queries and sets the keep-alive cached connection timeout, default 10000 ms
     *
     *      An idle pooled connection older than this is closed when the client looks for a free
     *      connection or stores one. Setting it to 0 disables connection reuse.
     *
     */
    var poolTimeout: number;

    /**
     * @description Queries and sets the maximum number of idle connections, default 256
     *
     *      The module-level client keeps one idle list for all hosts and drops the oldest entries
     *      beyond this number.
     *
     */
    var maxFreeSockets: number;

    /**
     * @description Creates an http static file handler to respond to http messages with static files
     *
     *      fileHandler serves static files from a directory. Directory requests serve
     *      index.html when it exists, and `autoIndex` additionally allows listing the directory when
     *      no index file is found.
     *      @param root file root path
     *      @param autoIndex whether browsing directory files is supported, default false, not supported
     *      @return a static file handler for processing http messages
     *
     */
    function fileHandler(root: string, autoIndex?: boolean): Class_Handler;

    /**
     * @description Creates an http static file handler to respond to http messages with static files
     *
     *      Meanings of the options fields:
     *      - autoIndex: Boolean, whether browsing directory files is supported, default false, not supported
     *      - maxAge: Integer, cache time in seconds, default 0, meaning cache-related response headers are not generated automatically
     *      - immutable: Boolean, when true, appends the immutable directive to the automatically generated Cache-Control, default false
     *      - cacheControl: Boolean, whether to generate Cache-Control automatically, default true; generated as public, max-age=N only when maxAge is greater than 0 and the response does not already carry Cache-Control
     *      - headers: Object, declares response headers by glob pattern, in the form { '<pattern>': { '<header-name>': '<value>' } }; patterns match request paths relative to root
     *        (without a leading /, directory requests match as index.html), with the same glob semantics as path.matchesGlob (* does not cross directories, ** can cross any level);
     *        rules match in declaration order, the first match takes effect
     *
     *      For example, to make the entry page non-cacheable and long-cache static assets with a hash:
     *      ```JavaScript
     *      // fragment: options
     *      http.fileHandler('/home/frontend/assets/', {
     *          maxAge: 31536000,
     *          immutable: true,
     *          headers: {
     *              'index.html': { 'Cache-Control': 'no-cache' },
     *              'sw.js': { 'Cache-Control': 'no-cache' }
     *          }
     *      })
     *      ```
     *
     *      Example — serve a temporary directory:
     *      ```JavaScript
     *      const http = require('http');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-http-'));
     *      fs.writeFile(path.join(dir, 'index.html'), '<h1>hello</h1>');
     *
     *      const server = new http.Server(0, http.fileHandler(dir));
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.getSync('http://127.0.0.1:' + port + '/index.html');
     *      console.log(resp.statusCode, resp.firstHeader('Content-Type'));
     *
     *      server.stop();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param root file root path
     *      @param options configuration options, see above for the fields
     *      @return a static file handler for processing http messages
     *
     */
    function fileHandler(root: string, options?: {
        autoIndex?: boolean | number | string;
        maxAge?: number;
        immutable?: boolean | number | string;
        cacheControl?: boolean | number | string;
        headers?: {
            [pattern: string]: FIBJS.HeaderMap;
        };
    }): Class_Handler;

    /**
     * @description Sends an HttpRequest over an existing stream and returns it with the response
     *
     *      This low-level form writes `req` to `conn` — any connected Stream such as a net.Socket or a
     *      TLSSocket — instead of creating a connection from a URL; it blocks until the response is
     *      received and returns the same HttpRequest object whose `response` property holds the reply.
     *
     *      The option-based overloads below are the usual entry points:
     *      - `request(opts)`, `request(url, opts)` and `request(method, url, opts)` return an HttpRequest
     *        without sending it; `end()` sends it and the response arrives through the callback or the
     *        `'response'` event;
     *      - the forms taking a callback register it before returning the request.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // request method, used by the opts-only form
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive; `query` replaces the query string of the URL
     *      instead of merging with it. A string body is sent as application/x-www-form-urlencoded, a
     *      Buffer as application/octet-stream, a plain object or FormData as multipart/form-data with a
     *      generated boundary, and URLSearchParams as application/x-www-form-urlencoded.
     *
     *      Example — the event style, sending with end():
     *      ```JavaScript
     *      const http = require('http');
     *      const coroutine = require('coroutine');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write('received: ' + (req.body ? req.body.readAll().toString() : ''));
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const done = new coroutine.Event();
     *      const req = http.request('POST', 'http://127.0.0.1:' + port + '/echo', (resp) => {
     *          console.log(resp.text()); // received: hello
     *          done.set();
     *      });
     *      req.end('hello'); // request() does not send before end()
     *      done.wait();
     *
     *      server.stop();
     *      ```
     *      @param conn the stream object to process the request
     *      @param req the HttpRequest object to send
     *      @return req, whose response property receives the server response
     *
     */
    function request(conn: Class_Stream | Class_StreamPromise, req: Class_HttpRequest | Class_HttpRequestPromise): Class_HttpRequest;

    /**
     * @description Requests the url specified by opts and returns the result
     *
     *      The request is sent through the module-level client and blocks the current fiber until the
     *      response is received; the returned HttpResponse has its body ready to read. All URL fields
     *      can be given in opts instead of a url argument.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // request method, used by the opts-only form
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive. A string body is sent as
     *      application/x-www-form-urlencoded, a Buffer as application/octet-stream, a plain object or
     *      FormData as multipart/form-data with a generated boundary, and URLSearchParams as
     *      application/x-www-form-urlencoded; a SeekableStream is sent as it is and must be rewindable
     *      because a redirect may send it again. `query` replaces the query string of the URL instead
     *      of merging with it. Without body/json/pack the request carries no body.
     *
     *      Example — a synchronous POST with a JSON body and a query string:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ method: req.method, url: req.url, body: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('POST', 'http://127.0.0.1:' + port + '/items', {
     *          json: { name: 'book' },
     *          query: { page: '1' }
     *      });
     *      console.log(resp.statusCode, resp.json());
     *
     *      server.stop();
     *      ```
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSync(opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the url specified by opts and returns the result
     *
     *      The request is sent through the module-level client and blocks the current fiber until the
     *      response is received; the returned HttpResponse has its body ready to read. All URL fields
     *      can be given in opts instead of a url argument.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // request method, used by the opts-only form
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive. A string body is sent as
     *      application/x-www-form-urlencoded, a Buffer as application/octet-stream, a plain object or
     *      FormData as multipart/form-data with a generated boundary, and URLSearchParams as
     *      application/x-www-form-urlencoded; a SeekableStream is sent as it is and must be rewindable
     *      because a redirect may send it again. `query` replaces the query string of the URL instead
     *      of merging with it. Without body/json/pack the request carries no body.
     *
     *      Example — a synchronous POST with a JSON body and a query string:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ method: req.method, url: req.url, body: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('POST', 'http://127.0.0.1:' + port + '/items', {
     *          json: { name: 'book' },
     *          query: { page: '1' }
     *      });
     *      console.log(resp.statusCode, resp.json());
     *
     *      server.stop();
     *      ```
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSyncSync(opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the url specified by opts and returns the result
     *
     *      The request is sent through the module-level client and blocks the current fiber until the
     *      response is received; the returned HttpResponse has its body ready to read. All URL fields
     *      can be given in opts instead of a url argument.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // request method, used by the opts-only form
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive. A string body is sent as
     *      application/x-www-form-urlencoded, a Buffer as application/octet-stream, a plain object or
     *      FormData as multipart/form-data with a generated boundary, and URLSearchParams as
     *      application/x-www-form-urlencoded; a SeekableStream is sent as it is and must be rewindable
     *      because a redirect may send it again. `query` replaces the query string of the URL instead
     *      of merging with it. Without body/json/pack the request carries no body.
     *
     *      Example — a synchronous POST with a JSON body and a query string:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ method: req.method, url: req.url, body: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('POST', 'http://127.0.0.1:' + port + '/items', {
     *          json: { name: 'book' },
     *          query: { page: '1' }
     *      });
     *      console.log(resp.statusCode, resp.json());
     *
     *      server.stop();
     *      ```
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSyncAsync(opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the GET method and returns the result, equivalent to request("GET", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. The opts fields of
     *      requestSync(opts) apply here as well: url provides protocol, host, port and path, and the
     *      fields in opts override the corresponding parts of it.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the GET method and returns the result, equivalent to request("GET", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. The opts fields of
     *      requestSync(opts) apply here as well: url provides protocol, host, port and path, and the
     *      fields in opts override the corresponding parts of it.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the GET method and returns the result, equivalent to request("GET", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. The opts fields of
     *      requestSync(opts) apply here as well: url provides protocol, host, port and path, and the
     *      fields in opts override the corresponding parts of it.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url and returns the result
     *
     *      Blocks the current fiber and returns the HttpResponse directly. This is the general form:
     *      method selects the request method (default GET) and opts carries the option fields
     *      documented on requestSync(opts).
     *
     *      Example — send a DELETE request:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write(req.method + ' ' + req.address);
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('DELETE', 'http://127.0.0.1:' + port + '/items/1');
     *      console.log(resp.text()); // DELETE /items/1
     *
     *      server.stop();
     *      ```
     *      @param method the http request method: GET, POST, etc.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSync(method: string, url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url and returns the result
     *
     *      Blocks the current fiber and returns the HttpResponse directly. This is the general form:
     *      method selects the request method (default GET) and opts carries the option fields
     *      documented on requestSync(opts).
     *
     *      Example — send a DELETE request:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write(req.method + ' ' + req.address);
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('DELETE', 'http://127.0.0.1:' + port + '/items/1');
     *      console.log(resp.text()); // DELETE /items/1
     *
     *      server.stop();
     *      ```
     *      @param method the http request method: GET, POST, etc.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSyncSync(method: string, url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url and returns the result
     *
     *      Blocks the current fiber and returns the HttpResponse directly. This is the general form:
     *      method selects the request method (default GET) and opts carries the option fields
     *      documented on requestSync(opts).
     *
     *      Example — send a DELETE request:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write(req.method + ' ' + req.address);
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('DELETE', 'http://127.0.0.1:' + port + '/items/1');
     *      console.log(resp.text()); // DELETE /items/1
     *
     *      server.stop();
     *      ```
     *      @param method the http request method: GET, POST, etc.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function requestSyncAsync(method: string, url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the url specified by opts and returns an HttpRequest object
     *
     *      The returned request is not sent: call `end()` to send it. The response arrives through the
     *      callback given here or registered later, or through the `'response'` event; it is also
     *      stored in the `response` property. The opts fields are documented on request(Stream,
     *      HttpRequest), which is the first request overload; unlike `get`, a request built by this
     *      function or by post/put/del/patch is not sent automatically.
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function request(opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the url specified by opts, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The callback is called with the HttpResponse when the response arrives. The returned
     *      request must still be sent with `end()`; see the first request overload for the opts fields.
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function request(opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The method defaults to GET. The returned request must still be sent with `end()`; the
     *      callback receives the HttpResponse when the response arrives.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function request(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url and returns an HttpRequest object
     *
     *      The returned request is not sent: call `end()` to send it; the response is delivered to the
     *      callback (when given), to the `'response'` event and to the `response` property. This form
     *      is the async counterpart of requestSync(url, opts); use `get(url, opts)` when the method is
     *      GET and the request should be sent automatically.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function request(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The method defaults to GET and the returned request must still be sent with `end()`; the
     *      callback is called with the HttpResponse. See the first request overload for the opts fields.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function request(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback is called with the
     *      HttpResponse when it arrives.
     *      @param method the http request method: GET, POST, etc.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function request(method: string, url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The general option form of the request family; the returned request must still be sent with
     *      `end()`. See the first request overload for the opts fields.
     *      @param method the http request method: GET, POST, etc.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function request(method: string, url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback is called with the
     *      HttpResponse. See the first request overload for the opts fields.
     *      @param method the http request method: GET, POST, etc.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function request(method: string, url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the GET method and returns the result, equivalent to request("GET", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A GET request carries no
     *      body, so body/json/pack are not accepted; the other opts fields of requestSync(opts) apply.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *
     *      Example — a GET request with a query string:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write('search: ' + req.query.get('q'));
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.getSync('http://127.0.0.1:' + port + '/search', {
     *          query: { q: 'fibjs' }
     *      });
     *      console.log(resp.text()); // search: fibjs
     *
     *      server.stop();
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function getSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the GET method and returns the result, equivalent to request("GET", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A GET request carries no
     *      body, so body/json/pack are not accepted; the other opts fields of requestSync(opts) apply.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *
     *      Example — a GET request with a query string:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write('search: ' + req.query.get('q'));
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.getSync('http://127.0.0.1:' + port + '/search', {
     *          query: { q: 'fibjs' }
     *      });
     *      console.log(resp.text()); // search: fibjs
     *
     *      server.stop();
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function getSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the GET method and returns the result, equivalent to request("GET", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A GET request carries no
     *      body, so body/json/pack are not accepted; the other opts fields of requestSync(opts) apply.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *
     *      Example — a GET request with a query string:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write('search: ' + req.query.get('q'));
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.getSync('http://127.0.0.1:' + port + '/search', {
     *          query: { q: 'fibjs' }
     *      });
     *      console.log(resp.text()); // search: fibjs
     *
     *      server.stop();
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function getSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the GET method and returns an HttpRequest object
     *
     *      The returned request is sent automatically without calling `end()`;
     *      the response is delivered to the callback or the `'response'` event and stored in the
     *      `response` property. A GET request carries no body.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function get(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url with the GET method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The request is sent automatically (no `end()` needed); the callback
     *      receives the HttpResponse when it arrives. See the get(url, opts) overload for the options.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function get(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the GET method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The request is sent automatically without calling `end()`; the callback receives the
     *      HttpResponse when it arrives, the same behavior as `http.get`.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function get(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the POST method and returns the result, equivalent to request("POST", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. The request body is given
     *      by body, json or pack.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive. A string body is sent as
     *      application/x-www-form-urlencoded, a Buffer as application/octet-stream, a plain object or
     *      FormData as multipart/form-data with a generated boundary, and URLSearchParams as
     *      application/x-www-form-urlencoded.
     *
     *      Example — post JSON and read the JSON response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ echo: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.postSync('http://127.0.0.1:' + port + '/echo', { json: { n: 1 } });
     *      console.log(resp.json()); // { echo: { n: 1 } }
     *
     *      server.stop();
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function postSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the POST method and returns the result, equivalent to request("POST", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. The request body is given
     *      by body, json or pack.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive. A string body is sent as
     *      application/x-www-form-urlencoded, a Buffer as application/octet-stream, a plain object or
     *      FormData as multipart/form-data with a generated boundary, and URLSearchParams as
     *      application/x-www-form-urlencoded.
     *
     *      Example — post JSON and read the JSON response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ echo: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.postSync('http://127.0.0.1:' + port + '/echo', { json: { n: 1 } });
     *      console.log(resp.json()); // { echo: { n: 1 } }
     *
     *      server.stop();
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function postSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the POST method and returns the result, equivalent to request("POST", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. The request body is given
     *      by body, json or pack.
     *
     *      opts supports the following fields:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          protocol: 'http', // URL override fields: protocol/host/hostname/port/pathname/path/query/auth
     *          hostname: '', port: 80, pathname: '/', query: {},
     *          headers: {}, // Headers object or plain object, added to the generated headers
     *          body: null, // SeekableStream | Buffer | String | Object | FormData | URLSearchParams | Blob
     *          json: null, // encoded as JSON, Content-Type: application/json
     *          pack: null, // encoded as msgpack, Content-Type: application/msgpack
     *          keepAlive: undefined, // overrides the client keepAlive for this request
     *          timeout: undefined, // request timeout in ms, overrides the client timeout
     *          signal: null, // AbortSignal used to cancel the request
     *          agent: null // HttpClient that sends this request
     *      })
     *      ```
     *      body, json and pack are mutually exclusive. A string body is sent as
     *      application/x-www-form-urlencoded, a Buffer as application/octet-stream, a plain object or
     *      FormData as multipart/form-data with a generated boundary, and URLSearchParams as
     *      application/x-www-form-urlencoded.
     *
     *      Example — post JSON and read the JSON response:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ echo: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.postSync('http://127.0.0.1:' + port + '/echo', { json: { n: 1 } });
     *      console.log(resp.json()); // { echo: { n: 1 } }
     *
     *      server.stop();
     *      ```
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function postSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the POST method and returns an HttpRequest object
     *
     *      The returned request is not sent: call `end(data)` or `end()` to send it (the body may also
     *      be given by the body/json/pack options); the response is delivered to the callback or the
     *      `'response'` event. See the request(Stream, HttpRequest) overload for the opts fields.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function post(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url with the POST method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse.
     *      The body may be passed to `end(data)` or given by the body/json/pack options.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function post(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the POST method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse
     *      when it arrives.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function post(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the DELETE method and returns the result, equivalent to request("DELETE", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A DELETE request normally
     *      has no body, but a body may be given like with postSync. The opts fields are the same as
     *      postSync(url, opts); see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function delSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the DELETE method and returns the result, equivalent to request("DELETE", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A DELETE request normally
     *      has no body, but a body may be given like with postSync. The opts fields are the same as
     *      postSync(url, opts); see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function delSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the DELETE method and returns the result, equivalent to request("DELETE", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A DELETE request normally
     *      has no body, but a body may be given like with postSync. The opts fields are the same as
     *      postSync(url, opts); see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function delSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the DELETE method and returns an HttpRequest object
     *
     *      The returned request is not sent: call `end()` to send it. The opts fields are the same as
     *      post(url, opts); see the first request overload for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function del(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url with the DELETE method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function del(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the DELETE method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse
     *      when it arrives.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function del(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the PUT method and returns the result, equivalent to request("PUT", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. PUT replaces the target
     *      resource with the request body, which is given by the body/json/pack fields like with
     *      postSync; see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function putSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the PUT method and returns the result, equivalent to request("PUT", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. PUT replaces the target
     *      resource with the request body, which is given by the body/json/pack fields like with
     *      postSync; see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function putSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the PUT method and returns the result, equivalent to request("PUT", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. PUT replaces the target
     *      resource with the request body, which is given by the body/json/pack fields like with
     *      postSync; see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function putSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the PUT method and returns an HttpRequest object
     *
     *      The returned request is not sent: call `end(data)` or `end()` to send it. The opts fields
     *      are the same as post(url, opts).
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function put(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url with the PUT method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function put(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the PUT method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse
     *      when it arrives.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function put(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the PATCH method and returns the result, equivalent to request("PATCH", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. PATCH applies a partial
     *      update with the request body, which is given by the body/json/pack fields like with
     *      postSync; see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function patchSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the PATCH method and returns the result, equivalent to request("PATCH", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. PATCH applies a partial
     *      update with the request body, which is given by the body/json/pack fields like with
     *      postSync; see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function patchSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the PATCH method and returns the result, equivalent to request("PATCH", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. PATCH applies a partial
     *      update with the request body, which is given by the body/json/pack fields like with
     *      postSync; see requestSync(opts) for the field list.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function patchSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the PATCH method and returns an HttpRequest object
     *
     *      The returned request is not sent: call `end(data)` or `end()` to send it. The opts fields
     *      are the same as post(url, opts).
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function patch(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url with the PATCH method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function patch(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the PATCH method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The returned request must still be sent with `end()`; the callback receives the HttpResponse
     *      when it arrives.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function patch(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the HEAD method and returns the result, equivalent to request("HEAD", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A HEAD response carries the
     *      status and headers of the equivalent GET but no body, so `resp.body` is empty; unlike GET,
     *      a HEAD response with a large Content-Length is not rejected by maxBodySize. The opts fields
     *      are the same as getSync(url, opts).
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function headSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the HEAD method and returns the result, equivalent to request("HEAD", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A HEAD response carries the
     *      status and headers of the equivalent GET but no body, so `resp.body` is empty; unlike GET,
     *      a HEAD response with a large Content-Length is not rejected by maxBodySize. The opts fields
     *      are the same as getSync(url, opts).
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function headSyncSync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Requests the specified url with the HEAD method and returns the result, equivalent to request("HEAD", ...)
     *
     *      Blocks the current fiber and returns the HttpResponse directly. A HEAD response carries the
     *      status and headers of the equivalent GET but no body, so `resp.body` is empty; unlike GET,
     *      a HEAD response with a large Content-Length is not rejected by maxBodySize. The opts fields
     *      are the same as getSync(url, opts).
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return the server response
     *
     */
    function headSyncAsync(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Requests the specified url with the HEAD method and returns an HttpRequest object
     *
     *      Like get(), the returned request is sent automatically without calling `end()`; only the
     *      status and headers of the response are received. See the get(url, opts) overload for the
     *      options.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @return an HttpRequest object (listen to the 'response' event to receive the response)
     *
     */
    function head(url: string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpRequest;

    /**
     * @description Requests the specified url with the HEAD method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The request is sent automatically without calling `end()`; the callback receives the
     *      HttpResponse when the headers arrive. See the get(url, opts) overload for the options.
     *      @param url the url to request; must be a complete url including the host
     *      @param opts the additional information
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function head(url: string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Requests the specified url with the HEAD method, registers a callback to receive the response, and returns an HttpRequest object
     *
     *      The request is sent automatically without calling `end()`; the callback receives the
     *      HttpResponse when it arrives.
     *      @param url the url to request; must be a complete url including the host
     *      @param callback response callback function, receives HttpResponse as a parameter
     *      @return an HttpRequest object
     *
     */
    function head(url: string | Class_UrlObject, callback: (resp: Class_HttpResponse)=>void): Class_HttpRequest;

    /**
     * @description Dynamically configures proxy support from environment variables
     *
     *      Reads the proxy configuration and applies it to the module-level client, as an alternative
     *      to starting the process with the --use-env-proxy flag. When proxyEnv is omitted or empty
     *      the real process environment is read (the lowercase name wins when both cases are set);
     *      when proxyEnv has properties, only they are used and an empty value clears the setting.
     *      The recognized names are http_proxy/HTTP_PROXY, https_proxy/HTTPS_PROXY and
     *      no_proxy/NO_PROXY. Connections to localhost, 127.0.0.1 and ::1 always bypass the proxy;
     *      no_proxy entries support `*`, an exact host, a `.domain` suffix, a `*.domain` wildcard and
     *      a `host:port` form. Existing HttpClient instances are not affected.
     *
     *      Example — apply a proxy configuration and restore the previous one:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const restore = http.setGlobalProxyFromEnv({
     *          http_proxy: 'http://127.0.0.1:9999',
     *          https_proxy: ''
     *      });
     *
     *      // localhost always bypasses the proxy, so this request stays direct
     *      const server = new http.Server(0, (req) => req.response.write('direct'));
     *      server.start();
     *      console.log(http.getSync('http://127.0.0.1:' + server.socket.localPort + '/').text());
     *      server.stop();
     *
     *      restore();
     *      ```
     *      @param proxyEnv object containing the proxy configuration. If not provided, process.env is read.
     *               supported properties: HTTP_PROXY, http_proxy, HTTPS_PROXY, https_proxy, NO_PROXY, no_proxy
     *      @return a callable function used to restore the original proxy configuration
     *
     */
    function setGlobalProxyFromEnv(proxyEnv?: FIBJS.StringMap): ()=>void;

    /**
     * @description Sends a request using the Web Fetch standard and returns an HttpResponse object
     *
     *      request is the request source: an HttpRequest object, or the target URL of the request; when it
     *      is a URL string the URL-override fields of opts are honoured as well. opts overrides the request
     *      fields (`new Request(request, init)` semantics); the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // overrides the request method; the method of an HttpRequest source is kept when not given
     *          headers: {}, // when present it replaces the headers of the request source, like `new Request(request, init)`
     *          body: null, // overrides the request body; a string body is sent as text/plain;charset=UTF-8
     *          json: null, // fibjs: encode the value as JSON and send it as application/json
     *          pack: null, // fibjs: encode the value as MessagePack and send it as application/msgpack
     *          keepAlive: undefined, // overrides the keep-alive setting
     *          timeout: undefined, // request timeout in ms, uses the client default settings by default
     *          redirect: 'follow', // redirect mode: 'follow' (default) | 'error' | 'manual'
     *          signal: null, // AbortSignal object used to cancel the request
     *          streaming: false // accepted for interface compatibility; the response body is always a stream
     *      })
     *      ```
     *      Following the Fetch standard a GET or HEAD request must not carry a body (a TypeError is
     *      thrown), a string body is sent as `text/plain;charset=UTF-8`, and `headers` replaces the
     *      headers of the request source instead of merging them. `redirect: 'error'` fails with a
     *      TypeError when the server redirects, and `redirect: 'manual'` returns the redirect response
     *      as it is, with `redirected` false; otherwise redirects are followed according to the client
     *      `autoRedirect` setting. fetch also accepts `file:` URLs and reads the file directly, but only
     *      for GET and HEAD. An aborted request fails with an AbortError (a TimeoutError for
     *      AbortSignal.timeout).
     *
     *      Example — fetch a JSON API served by a local server:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ ok: true, path: req.address });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.fetch('http://127.0.0.1:' + port + '/status');
     *      console.log(resp.status, resp.ok, resp.redirected); // 200 true false
     *      console.log(resp.json()); // { ok: true, path: '/status' }
     *
     *      server.stop();
     *      ```
     *      @param request the request source
     *      @param opts the additional information, can override the corresponding fields in request
     *      @return the server response, containing properties such as status, headers, body, ok, redirected, url and type
     *
     */
    function fetch(request: Class_HttpRequest | Class_HttpRequestPromise | string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    function fetch(request: Class_HttpRequest | Class_HttpRequestPromise | string | Class_UrlObject, callback: (err: Error | undefined | null, retVal: Class_HttpResponse)=>any): void;

    function fetch(request: Class_HttpRequest | Class_HttpRequestPromise | string | Class_UrlObject, opts: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }, callback: (err: Error | undefined | null, retVal: Class_HttpResponse)=>any): void;

    /**
     * @description Sends a request using the Web Fetch standard and returns an HttpResponse object
     *
     *      request is the request source: an HttpRequest object, or the target URL of the request; when it
     *      is a URL string the URL-override fields of opts are honoured as well. opts overrides the request
     *      fields (`new Request(request, init)` semantics); the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // overrides the request method; the method of an HttpRequest source is kept when not given
     *          headers: {}, // when present it replaces the headers of the request source, like `new Request(request, init)`
     *          body: null, // overrides the request body; a string body is sent as text/plain;charset=UTF-8
     *          json: null, // fibjs: encode the value as JSON and send it as application/json
     *          pack: null, // fibjs: encode the value as MessagePack and send it as application/msgpack
     *          keepAlive: undefined, // overrides the keep-alive setting
     *          timeout: undefined, // request timeout in ms, uses the client default settings by default
     *          redirect: 'follow', // redirect mode: 'follow' (default) | 'error' | 'manual'
     *          signal: null, // AbortSignal object used to cancel the request
     *          streaming: false // accepted for interface compatibility; the response body is always a stream
     *      })
     *      ```
     *      Following the Fetch standard a GET or HEAD request must not carry a body (a TypeError is
     *      thrown), a string body is sent as `text/plain;charset=UTF-8`, and `headers` replaces the
     *      headers of the request source instead of merging them. `redirect: 'error'` fails with a
     *      TypeError when the server redirects, and `redirect: 'manual'` returns the redirect response
     *      as it is, with `redirected` false; otherwise redirects are followed according to the client
     *      `autoRedirect` setting. fetch also accepts `file:` URLs and reads the file directly, but only
     *      for GET and HEAD. An aborted request fails with an AbortError (a TimeoutError for
     *      AbortSignal.timeout).
     *
     *      Example — fetch a JSON API served by a local server:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ ok: true, path: req.address });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.fetch('http://127.0.0.1:' + port + '/status');
     *      console.log(resp.status, resp.ok, resp.redirected); // 200 true false
     *      console.log(resp.json()); // { ok: true, path: '/status' }
     *
     *      server.stop();
     *      ```
     *      @param request the request source
     *      @param opts the additional information, can override the corresponding fields in request
     *      @return the server response, containing properties such as status, headers, body, ok, redirected, url and type
     *
     */
    function fetchSync(request: Class_HttpRequest | Class_HttpRequestPromise | string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Class_HttpResponse;

    /**
     * @description Sends a request using the Web Fetch standard and returns an HttpResponse object
     *
     *      request is the request source: an HttpRequest object, or the target URL of the request; when it
     *      is a URL string the URL-override fields of opts are honoured as well. opts overrides the request
     *      fields (`new Request(request, init)` semantics); the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          method: 'GET', // overrides the request method; the method of an HttpRequest source is kept when not given
     *          headers: {}, // when present it replaces the headers of the request source, like `new Request(request, init)`
     *          body: null, // overrides the request body; a string body is sent as text/plain;charset=UTF-8
     *          json: null, // fibjs: encode the value as JSON and send it as application/json
     *          pack: null, // fibjs: encode the value as MessagePack and send it as application/msgpack
     *          keepAlive: undefined, // overrides the keep-alive setting
     *          timeout: undefined, // request timeout in ms, uses the client default settings by default
     *          redirect: 'follow', // redirect mode: 'follow' (default) | 'error' | 'manual'
     *          signal: null, // AbortSignal object used to cancel the request
     *          streaming: false // accepted for interface compatibility; the response body is always a stream
     *      })
     *      ```
     *      Following the Fetch standard a GET or HEAD request must not carry a body (a TypeError is
     *      thrown), a string body is sent as `text/plain;charset=UTF-8`, and `headers` replaces the
     *      headers of the request source instead of merging them. `redirect: 'error'` fails with a
     *      TypeError when the server redirects, and `redirect: 'manual'` returns the redirect response
     *      as it is, with `redirected` false; otherwise redirects are followed according to the client
     *      `autoRedirect` setting. fetch also accepts `file:` URLs and reads the file directly, but only
     *      for GET and HEAD. An aborted request fails with an AbortError (a TimeoutError for
     *      AbortSignal.timeout).
     *
     *      Example — fetch a JSON API served by a local server:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ ok: true, path: req.address });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.fetch('http://127.0.0.1:' + port + '/status');
     *      console.log(resp.status, resp.ok, resp.redirected); // 200 true false
     *      console.log(resp.json()); // { ok: true, path: '/status' }
     *
     *      server.stop();
     *      ```
     *      @param request the request source
     *      @param opts the additional information, can override the corresponding fields in request
     *      @return the server response, containing properties such as status, headers, body, ok, redirected, url and type
     *
     */
    function fetchAsync(request: Class_HttpRequest | Class_HttpRequestPromise | string | Class_UrlObject, opts?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
        maxLineSize?: number;
        maxEventSize?: number;
    }): Promise<Class_HttpResponsePromise>;

    /**
     * @description Validates a header name without writing it anywhere
     *
     *      Throws when `name` is not a valid HTTP token, which is what a header name has to
     *      be: one or more characters of the RFC 7230 token set, so no space, colon, comma,
     *      control character or non-ASCII byte. Any non-string value is rejected the same
     *      way, because a header name is never obtained by converting something else.
     *
     *      This is the validation exposed as http.validateHeaderName. The runtime does not
     *      apply it in the header-writing paths (setHeader, Headers#set, the response
     *      constructors), so it is here for code that validates input before handing it to
     *      one of them; calling it does not make those paths stricter.
     *
     *      Example — reject a name before it reaches the header collection:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      http.validateHeaderName('x-request-id'); // ok
     *      try {
     *          http.validateHeaderName('x request id');
     *      } catch (e) {
     *          console.log(e.code); // ERR_INVALID_HTTP_TOKEN
     *      }
     *      ```
     *
     *      @param name the candidate header name
     *
     */
    function validateHeaderName(name: any): void;

    /**
     * @description Validates a header value without writing it anywhere
     *
     *      Throws when `value` is undefined, or when it contains a character a header field
     *      cannot carry: a NUL, CR or LF (the sequence CRLF would end the field and start
     *      another) or any byte outside the latin1 range. Everything else is accepted,
     *      including null, numbers and booleans, which are sent as their string form - the
     *      same leniency the header-writing paths already have.
     *
     *      This is the validation exposed as http.validateHeaderValue. `name` is
     *      only used in the error message; a bogus name does not make the call fail,
     *      check it with validateHeaderName when both come from outside. As with
     *      validateHeaderName, the header-writing paths do not apply this validation.
     *
     *      Example — reject a value that would split the header block:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      http.validateHeaderValue('x-trace', 'a b'); // ok
     *      try {
     *          http.validateHeaderValue('x-trace', 'a\r\nx-evil: 1');
     *      } catch (e) {
     *          console.log(e.code); // ERR_INVALID_CHAR
     *      }
     *      ```
     *
     *      @param name the header the value belongs to, used in the error message
     *      @param value the candidate value
     *
     */
    function validateHeaderValue(name: string, value: any): void;


    type HttpServerHandler<TReq extends Class_HttpRequest = Class_HttpRequest, TRes extends Class_HttpResponse = Class_HttpResponse> = FIBJS.HttpServerHandler<TReq, TRes>;
    type HttpRouteHandler<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteHandler<TReq>;
    type HttpRouteMap<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteMap<TReq>;
    type StringMap = FIBJS.StringMap;
    type HttpRequest = Class_HttpRequest;
    type HttpResponse = Class_HttpResponse;
    type HttpHeaders = Class_Headers;
    type HttpRouteValue<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteValue<TReq>;
    type HttpServerValue = FIBJS.HttpServerValue;
    type HttpServerInput = FIBJS.HttpServerInput;
}

/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `http` module; TypeScript merges this block
// with the generated declarations.

declare module 'http' {
    /** Options for the http request builders and fetch. */
    interface RequestOptions extends ClientRequestArgs {}
}
