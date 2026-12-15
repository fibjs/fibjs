/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/TcpServer.d.ts" />
/**
 * @description The HTTP server object: a TcpServer plus HttpHandler that serves requests by handlers
 *
 *  `new http.Server(port, hdlr)` binds the port immediately; the constructor forms without
 *  a port only store the handler and need listen() before connections are accepted. The
 *  embedded HttpHandler parses requests, invokes the handler, applies the limits, automatic
 *  headers, CORS and optional compression, and keeps the connection alive for the next
 *  request. HttpsServer is the TLS variant of the same object.
 *
 *  Concepts:
 *
 *  - **Handler contract**: hdlr may be a Handler object, an array of handlers (wrapped in a
 *    Chain and invoked in order), a function, a routing map of pattern to handler, or a
 *    path/address string that serves static files or forwards to another server. A direct
 *    function is called as `(req, res)`: the request and its response. A routing-map value
 *    is called as `(req, ...captures)`; write the reply through `req.response` (the runtime
 *    still appends the response after the captures, but the type surface cannot name a
 *    fixed argument after a variadic capture list, so `res` is not part of the typed map
 *    value signature). The function's return value is ignored, and
 *    `(req) => req.response.write('ok')` is valid. End the reply with `res.end()`
 *    (or `req.response.end()`).
 *  - **Lifecycle**: each accepted connection runs a parse-invoke-send loop, and the parsed
 *    request and its response are reused across keep-alive requests. An HTTP/1.1 request
 *    without Host is rejected with 400, and `Expect: 100-continue` receives the interim 100
 *    response before the body is read. An exception thrown by the handler is caught, logged
 *    as `HttpHandler: <error>` and answered with an empty 500; a request that cannot be
 *    parsed is answered with 400 and the connection is closed. A request over a header limit
 *    is answered with 431 and one over the body limit with 413. There is no built-in 404: an
 *    untouched response is a 200 with an empty body.
 *  - **Automatic headers**: a Server header is added unless the handler set one (serverName,
 *    default `fibjs/<version>`), a Date header is always added, a plain 200 without
 *    Last-Modified, Cache-Control or Expires gets `Cache-Control: no-cache, no-store` and a
 *    past `Expires` date, and a HEAD request receives headers only.
 *  - **CORS**: enableCrossOrigin serves the CORS protocol for every handler. A request with
 *    an Origin header that passes the configured origins allowlist gets
 *    Access-Control-Allow-Origin and Vary: Origin; Access-Control-Allow-Credentials is
 *    sent only when explicitly enabled, and an OPTIONS preflight is answered directly with
 *    Allow-Methods echoing Access-Control-Request-Method, the configured Allow-Headers and
 *    Max-Age 1728000, without invoking the handler.
 *  - **Limits and compression**: maxHeadersCount, maxHeaderSize and maxBodySize bound the
 *    parsed request (431 for headers, 413 for the body); enableEncoding compresses eligible
 *    text replies transparently when the client accepts gzip or deflate.
 *  - **Handler forms**: the handler receives a single request object (see above), the response is
 *    reached through `req.response`, and the TcpServer events are forwarded.
 *
 *  Obtained from:
 *  - `new http.Server(port, hdlr)` / `new http.Server(addr, port, hdlr)` — bound, ready for
 *    start();
 *  - `new http.Server(hdlr)` / `new http.Server(addr, hdlr)` — call listen() to bind;
 *  - `http.createServer(hdlr)` — the same class without a port; listen() to start;
 *  - `http.Server` and `http.HttpsServer` — the module aliases of the two server classes.
 *
 *  Example 1 — a routing map with captured segments:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  const server = new http.Server(0, {
 *      '/hello/:name': (req, name) => {
 *          req.response.write('Hello ' + name);
 *      },
 *      '/add/:a/:b': (req, a, b) => {
 *          req.response.json({ sum: Number(a) + Number(b) });
 *      }
 *  });
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  console.log(http.getSync('http://127.0.0.1:' + port + '/hello/fibjs').text()); // Hello fibjs
 *  console.log(http.getSync('http://127.0.0.1:' + port + '/add/2/3').json().sum); // 5
 *
 *  server.stop();
 *  ```
 *
 *  Example 2 — a handler chain that shares work before the reply:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  const server = new http.Server(0, [
 *      (req) => {
 *          req.response.setHeader('X-Server', 'fibjs');
 *      },
 *      (req) => {
 *          if (req.address === '/echo')
 *              req.response.write(req.text());
 *          else
 *              req.response.write('pass-through');
 *      }
 *  ]);
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const res = http.postSync('http://127.0.0.1:' + port + '/echo', { body: 'payload' });
 *  console.log(res.text(), res.firstHeader('X-Server')); // payload fibjs
 *
 *  server.stop();
 *  ```
 *
 *  Example 3 — handler errors and the request body limit:
 *  ```JavaScript
 *  const http = require('http');
 *
 *  const server = new http.Server(0, (req) => {
 *      if (req.address === '/boom')
 *          throw new Error('handler failed');
 *      req.response.write('ok');
 *  });
 *  server.maxBodySize = 1; // MB
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  console.log(http.getSync('http://127.0.0.1:' + port + '/').text()); // ok
 *  console.log(http.getSync('http://127.0.0.1:' + port + '/boom').statusCode); // 500
 *
 *  const big = http.postSync('http://127.0.0.1:' + port + '/', { body: 'x'.repeat(2 * 1024 * 1024) });
 *  console.log(big.statusCode); // 400
 *
 *  server.stop();
 *  ```
 *
 */
declare class Class_HttpServer extends Class_TcpServer {
    constructor(port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server bound to a port
     *
     *      Port 0 asks the operating system for a free port (read it back from
     *      socket.localPort). hdlr may be a Handler object, an array of handlers (a Chain), a
     *      handler function `(req, res) => void`, a routing map or a path/address string; see
     *      the class documentation for the contract. start() begins serving after the
     *      constructor bound the port; listen() is not needed and start() after listen() throws
     *      error 20009.
     *      @param port specifies the port on which the http server listens
     *      @param hdlr the request handler
     *
     */
    constructor(port: number, hdlr: FIBJS.HttpServerInput);

    constructor(addr: string, port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server bound to an address and a port
     *
     *      addr is the local address to bind: "" or "0.0.0.0" listens on every IPv4 interface,
     *      "::" on every IPv6 interface and a literal such as "127.0.0.1" or "::1" on one
     *      interface. Port 0 selects a free port. The handler forms and the lifecycle are the
     *      same as the other constructors; see the class documentation.
     *      @param addr the listening address; "" listens on all local addresses
     *      @param port specifies the port on which the http server listens
     *      @param hdlr the request handler
     *
     */
    constructor(addr: string, port: number, hdlr: FIBJS.HttpServerInput);

    constructor(addr: string, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server, taking the port from the address when it carries one
     *
     *      When addr contains a port (for example "127.0.0.1:8080") the server binds it
     *      immediately; otherwise the address is stored and listen() must be called. The
     *      handler forms and the lifecycle are the same as the other constructors; see the
     *      class documentation.
     *      @param addr the listening address, optionally with a :port suffix
     *      @param hdlr the request handler
     *
     */
    constructor(addr: string, hdlr: FIBJS.HttpServerInput);

    constructor(hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server without binding a port; listen() must be called to start
     *
     *      The handler is stored and the listener is created; call listen(port, addr) to bind
     *      and begin serving. This is the form http.createServer() uses. Do not call start()
     *      after listen(): the port is already bound and start() throws error 20009.
     *      @param hdlr the request handler
     *
     */
    constructor(hdlr: FIBJS.HttpServerInput);

    /**
     * @description Enables automatic CORS handling, including preflight requests
     *
     *      Turns on the embedded handler's CORS mode. Requests carrying an Origin header are
     *      matched against options.origins (a string or array; `*` matches any; omitted means
     *      reflect any origin for compatibility) and, when allowed, receive
     *      Access-Control-Allow-Origin plus Vary: Origin. Access-Control-Allow-Credentials is
     *      sent only when options.credentials is true. An OPTIONS preflight is answered directly
     *      (200) with Access-Control-Allow-Methods echoing Access-Control-Request-Method (or
     *      `*` when absent), Access-Control-Allow-Headers set to allowHeaders and
     *      Access-Control-Max-Age: 1728000, without invoking the handler. A disallowed origin
     *      receives no CORS headers.
     *
     *      Example — answer a preflight for a trusted origin:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => { req.response.write('cors'); });
     *      server.enableCrossOrigin('X-Custom', { origins: ['http://example.com'] });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const res = http.requestSync('OPTIONS', 'http://127.0.0.1:' + port + '/', {
     *          headers: {
     *              Origin: 'http://example.com',
     *              'Access-Control-Request-Method': 'POST'
     *          }
     *      });
     *      console.log(res.statusCode); // 200
     *      console.log(res.firstHeader('Access-Control-Allow-Origin')); // http://example.com
     *      console.log(res.firstHeader('Access-Control-Allow-Methods')); // POST
     *      console.log(res.firstHeader('Access-Control-Allow-Headers')); // X-Custom
     *
     *      server.stop();
     *      ```
     *      @param allowHeaders specifies the accepted http header fields
     *      @param options CORS options: origins (String or String[]) and credentials (Boolean, default false)
     *
     */
    enableCrossOrigin(allowHeaders?: string, options?: {
        origins?: string | string[];
        credentials?: boolean | number | string;
    }): void;

    /**
     * @description Queries and sets the maximum number of request headers, default 128
     *
     *      Applied when each request is parsed; a request with more header lines is answered
     *      with 431 and the connection is closed. A negative value throws a RangeError (20006).
     *
     */
    maxHeadersCount: number;

    /**
     * @description Queries and sets the maximum length of the header block in bytes, default 8192
     *
     *      A larger header block makes the parser fail and the request is answered with 431; a
     *      negative value throws a RangeError (20006).
     *
     */
    maxHeaderSize: number;

    /**
     * @description Queries and sets the maximum request body size in MB, default 64
     *
     *      A Content-Length or chunked body larger than this is rejected while parsing and the
     *      request is answered with 413; -1 disables the limit and 0 refuses every body.
     *
     */
    maxBodySize: number;

    /**
     * @description Enables automatic response compression, disabled by default
     *
     *      When on, a reply between 1 KB and 1 MB is compressed with gzip or deflate
     *      when the client sent a matching Accept-Encoding and the Content-Type is
     *      text/* or a known compressible type; the handler adds Content-Encoding
     *      and Vary: Accept-Encoding and replaces the body with the compressed one.
     *      An existing Content-Encoding disables it, and a 206 response is never
     *      compressed.
     *
     */
    enableEncoding: boolean;

    /**
     * @description Queries and sets the automatic Server header, default fibjs/<version>
     *
     *      Written when the handler did not set a Server header itself; an empty value writes
     *      an empty header.
     *
     *      Example — replace the default server name:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => { req.response.write('named'); });
     *      server.serverName = 'my-app/1.0';
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const res = http.getSync('http://127.0.0.1:' + port + '/');
     *      console.log(res.firstHeader('Server')); // my-app/1.0
     *
     *      server.stop();
     *      ```
     *
     */
    serverName: string;

    /**
     * @description Whether the server is currently accepting connections, read-only
     *
     *      True after `start()` or `listen()` has bound the listening socket and while
     *      the accept loop is running, false before it starts and after `stop()`,
     *      `close()` or a terminating error. This mirrors the Node server `listening`
     *      flag.
     *
     *      Example — observe the listening flag around the lifecycle:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      console.log(server.listening); // false before start()
     *      server.start();
     *      console.log(server.listening); // true
     *      server.stop();
     *      console.log(server.listening); // false
     *      ```
     *
     */
    readonly listening: boolean;

    /**
     * @description Number of currently open client connections, read-only
     *
     *      Counts the sockets accepted by the server that have not finished closing;
     *      idle keep-alive connections and connections currently serving a request are
     *      both included. The count drops as connections close or are closed by
     *      `closeAllConnections()`.
     *
     *      Example — read the active connection count:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.start();
     *      console.log(server.connections); // 0 before any client connects
     *      server.stop();
     *      ```
     *
     */
    readonly connections: number;

    /**
     * @description Closes every open client connection accepted by the server
     *
     *      Closes all sockets currently tracked by the server while leaving the
     *      listening socket open, so new connections can still be accepted after the
     *      call. The listening server itself is not stopped; use stop()/close() to stop
     *      accepting as well. Equivalent to the Node `http.Server.closeAllConnections`.
     *
     *      Example — drop connected clients while keeping the listener alive:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.start();
     *      server.closeAllConnections();
     *      console.log(server.listening); // true
     *      server.stop();
     *      ```
     *
     */
    closeAllConnections(): void;

    /**
     * @description Closes idle keep-alive client connections
     *
     *      Closes connections that are not currently serving a request. fibjs keeps
     *      connections tracked per server rather than per request, so this call closes
     *      the same tracked connections as closeAllConnections when no request is
     *      active; active responses finish before their sockets are released by the
     *      normal server lifecycle. The method never stops the listening socket.
     *
     *      Example — call closeIdleConnections before shutdown:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.start();
     *      server.closeIdleConnections();
     *      server.stop();
     *      ```
     *
     */
    closeIdleConnections(): void;

    /**
     * @description Sets the socket timeout in milliseconds and returns the server
     *
     *      Sets the timeout copied to accepted connections (the same value as the
     *      `timeout` property). The optional callback is accepted for Node API
     *      compatibility; when provided it is registered as a one-shot handler for the
     *      next timeout event of the server if that event is emitted. Values below zero
     *      are stored as given, while 0 disables the timeout.
     *
     *      Example — configure a per-connection idle timeout:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.setTimeout(5000);
     *      console.log(server.timeout); // 5000
     *      server.stop();
     *      ```
     *      @param msecs the timeout in milliseconds
     *      @param callback optional callback invoked when a timeout fires
     *      @return the server itself for chaining
     *
     */
    setTimeout(msecs: number, callback?: ()=>void): Class_HttpServer;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/TcpServer.d.ts" />
/**
 * The promise variant of the HttpServer class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_HttpServerPromise extends Class_TcpServerPromise {
    constructor(port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server bound to a port
     *
     *      Port 0 asks the operating system for a free port (read it back from
     *      socket.localPort). hdlr may be a Handler object, an array of handlers (a Chain), a
     *      handler function `(req, res) => void`, a routing map or a path/address string; see
     *      the class documentation for the contract. start() begins serving after the
     *      constructor bound the port; listen() is not needed and start() after listen() throws
     *      error 20009.
     *      @param port specifies the port on which the http server listens
     *      @param hdlr the request handler
     *
     */
    constructor(port: number, hdlr: FIBJS.HttpServerInput);

    constructor(addr: string, port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server bound to an address and a port
     *
     *      addr is the local address to bind: "" or "0.0.0.0" listens on every IPv4 interface,
     *      "::" on every IPv6 interface and a literal such as "127.0.0.1" or "::1" on one
     *      interface. Port 0 selects a free port. The handler forms and the lifecycle are the
     *      same as the other constructors; see the class documentation.
     *      @param addr the listening address; "" listens on all local addresses
     *      @param port specifies the port on which the http server listens
     *      @param hdlr the request handler
     *
     */
    constructor(addr: string, port: number, hdlr: FIBJS.HttpServerInput);

    constructor(addr: string, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server, taking the port from the address when it carries one
     *
     *      When addr contains a port (for example "127.0.0.1:8080") the server binds it
     *      immediately; otherwise the address is stored and listen() must be called. The
     *      handler forms and the lifecycle are the same as the other constructors; see the
     *      class documentation.
     *      @param addr the listening address, optionally with a :port suffix
     *      @param hdlr the request handler
     *
     */
    constructor(addr: string, hdlr: FIBJS.HttpServerInput);

    constructor(hdlr: FIBJS.HttpRouteMap);

    /**
     * @description Creates an HTTP server without binding a port; listen() must be called to start
     *
     *      The handler is stored and the listener is created; call listen(port, addr) to bind
     *      and begin serving. This is the form http.createServer() uses. Do not call start()
     *      after listen(): the port is already bound and start() throws error 20009.
     *      @param hdlr the request handler
     *
     */
    constructor(hdlr: FIBJS.HttpServerInput);

    /**
     * @description Enables automatic CORS handling, including preflight requests
     *
     *      Turns on the embedded handler's CORS mode. Requests carrying an Origin header are
     *      matched against options.origins (a string or array; `*` matches any; omitted means
     *      reflect any origin for compatibility) and, when allowed, receive
     *      Access-Control-Allow-Origin plus Vary: Origin. Access-Control-Allow-Credentials is
     *      sent only when options.credentials is true. An OPTIONS preflight is answered directly
     *      (200) with Access-Control-Allow-Methods echoing Access-Control-Request-Method (or
     *      `*` when absent), Access-Control-Allow-Headers set to allowHeaders and
     *      Access-Control-Max-Age: 1728000, without invoking the handler. A disallowed origin
     *      receives no CORS headers.
     *
     *      Example — answer a preflight for a trusted origin:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => { req.response.write('cors'); });
     *      server.enableCrossOrigin('X-Custom', { origins: ['http://example.com'] });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const res = http.requestSync('OPTIONS', 'http://127.0.0.1:' + port + '/', {
     *          headers: {
     *              Origin: 'http://example.com',
     *              'Access-Control-Request-Method': 'POST'
     *          }
     *      });
     *      console.log(res.statusCode); // 200
     *      console.log(res.firstHeader('Access-Control-Allow-Origin')); // http://example.com
     *      console.log(res.firstHeader('Access-Control-Allow-Methods')); // POST
     *      console.log(res.firstHeader('Access-Control-Allow-Headers')); // X-Custom
     *
     *      server.stop();
     *      ```
     *      @param allowHeaders specifies the accepted http header fields
     *      @param options CORS options: origins (String or String[]) and credentials (Boolean, default false)
     *
     */
    enableCrossOrigin(allowHeaders?: string, options?: {
        origins?: string | string[];
        credentials?: boolean | number | string;
    }): void;

    /**
     * @description Queries and sets the maximum number of request headers, default 128
     *
     *      Applied when each request is parsed; a request with more header lines is answered
     *      with 431 and the connection is closed. A negative value throws a RangeError (20006).
     *
     */
    maxHeadersCount: number;

    /**
     * @description Queries and sets the maximum length of the header block in bytes, default 8192
     *
     *      A larger header block makes the parser fail and the request is answered with 431; a
     *      negative value throws a RangeError (20006).
     *
     */
    maxHeaderSize: number;

    /**
     * @description Queries and sets the maximum request body size in MB, default 64
     *
     *      A Content-Length or chunked body larger than this is rejected while parsing and the
     *      request is answered with 413; -1 disables the limit and 0 refuses every body.
     *
     */
    maxBodySize: number;

    /**
     * @description Enables automatic response compression, disabled by default
     *
     *      When on, a reply between 1 KB and 1 MB is compressed with gzip or deflate
     *      when the client sent a matching Accept-Encoding and the Content-Type is
     *      text/* or a known compressible type; the handler adds Content-Encoding
     *      and Vary: Accept-Encoding and replaces the body with the compressed one.
     *      An existing Content-Encoding disables it, and a 206 response is never
     *      compressed.
     *
     */
    enableEncoding: boolean;

    /**
     * @description Queries and sets the automatic Server header, default fibjs/<version>
     *
     *      Written when the handler did not set a Server header itself; an empty value writes
     *      an empty header.
     *
     *      Example — replace the default server name:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => { req.response.write('named'); });
     *      server.serverName = 'my-app/1.0';
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const res = http.getSync('http://127.0.0.1:' + port + '/');
     *      console.log(res.firstHeader('Server')); // my-app/1.0
     *
     *      server.stop();
     *      ```
     *
     */
    serverName: string;

    /**
     * @description Whether the server is currently accepting connections, read-only
     *
     *      True after `start()` or `listen()` has bound the listening socket and while
     *      the accept loop is running, false before it starts and after `stop()`,
     *      `close()` or a terminating error. This mirrors the Node server `listening`
     *      flag.
     *
     *      Example — observe the listening flag around the lifecycle:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      console.log(server.listening); // false before start()
     *      server.start();
     *      console.log(server.listening); // true
     *      server.stop();
     *      console.log(server.listening); // false
     *      ```
     *
     */
    readonly listening: boolean;

    /**
     * @description Number of currently open client connections, read-only
     *
     *      Counts the sockets accepted by the server that have not finished closing;
     *      idle keep-alive connections and connections currently serving a request are
     *      both included. The count drops as connections close or are closed by
     *      `closeAllConnections()`.
     *
     *      Example — read the active connection count:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.start();
     *      console.log(server.connections); // 0 before any client connects
     *      server.stop();
     *      ```
     *
     */
    readonly connections: number;

    /**
     * @description Closes every open client connection accepted by the server
     *
     *      Closes all sockets currently tracked by the server while leaving the
     *      listening socket open, so new connections can still be accepted after the
     *      call. The listening server itself is not stopped; use stop()/close() to stop
     *      accepting as well. Equivalent to the Node `http.Server.closeAllConnections`.
     *
     *      Example — drop connected clients while keeping the listener alive:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.start();
     *      server.closeAllConnections();
     *      console.log(server.listening); // true
     *      server.stop();
     *      ```
     *
     */
    closeAllConnections(): void;

    /**
     * @description Closes idle keep-alive client connections
     *
     *      Closes connections that are not currently serving a request. fibjs keeps
     *      connections tracked per server rather than per request, so this call closes
     *      the same tracked connections as closeAllConnections when no request is
     *      active; active responses finish before their sockets are released by the
     *      normal server lifecycle. The method never stops the listening socket.
     *
     *      Example — call closeIdleConnections before shutdown:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.start();
     *      server.closeIdleConnections();
     *      server.stop();
     *      ```
     *
     */
    closeIdleConnections(): void;

    /**
     * @description Sets the socket timeout in milliseconds and returns the server
     *
     *      Sets the timeout copied to accepted connections (the same value as the
     *      `timeout` property). The optional callback is accepted for Node API
     *      compatibility; when provided it is registered as a one-shot handler for the
     *      next timeout event of the server if that event is emitted. Values below zero
     *      are stored as given, while 0 disables the timeout.
     *
     *      Example — configure a per-connection idle timeout:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => req.response.write('ok'));
     *      server.setTimeout(5000);
     *      console.log(server.timeout); // 5000
     *      server.stop();
     *      ```
     *      @param msecs the timeout in milliseconds
     *      @param callback optional callback invoked when a timeout fires
     *      @return the server itself for chaining
     *
     */
    setTimeout(msecs: number, callback?: ()=>void): Class_HttpServer;

}


declare namespace Class_HttpServer {
    const promises: FIBJS.GeneralObject;
}
