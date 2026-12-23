/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/TcpServer.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/**
 * @description an HTTP/2 server: it accepts TLS connections that negotiate the `h2` ALPN protocol
 *
 *  Http2Server is the server side of the http2 module. It extends TcpServer, so listen,
 *  start, stop, close, address, timeout and the `listening`/`connection`/`close`/`error`
 *  events come from the TCP server base. For every accepted connection the server creates
 *  an Http2Session, emits a `session` event with it and keeps the connection fiber alive
 *  until the session ends.
 *
 *  Concepts:
 *
 *  - **Session dispatch**: requests are not passed to a request handler. The server emits
 *    `session` once per connection, and each request is emitted as a `stream` event on that
 *    session: `session.on('stream', (stream, headers) => ...)`. Register the `stream`
 *    listener synchronously inside the `session` event, before the session starts reading
 *    (the server emits `session` before starting the loops on purpose). The `hdlr`
 *    argument of the constructors and of http2.createServer is accepted for API
 *    compatibility but is not invoked by the current implementation.
 *  - **Serving a stream**: a server stream carries the request headers (`stream.headers`
 *    and the `headers` argument of the `stream` event); answer with `stream.respond`
 *    (a missing `:status` is sent as 200), write the body with `stream.write`/`end` and
 *    finish with `stream.close()`. `stream.rstStream(code)` cancels the stream instead.
 *  - **Lifecycle**: a constructor with a port/address binds the socket but does not accept
 *    until start(); listen(port[, addr[, backlog]]) binds and starts in one call, so do not
 *    call start() afterwards (it throws 20009); stop()/close() stops accepting and destroys
 *    every live session. `secureContext` returns the context in use and can be replaced with
 *    setSecureContext for later connections; established sessions keep the context they
 *    started with.
 *  - **ALPN and certificates**: the SecureContext must be a TLS server context and should
 *    advertise the `h2` protocol (`alpnProtocols: ['h2']`). Clients created by http2.connect
 *    always offer `h2`; without it the TLS handshake negotiates no protocol (a fibjs client
 *    still speaks HTTP/2, a client that requires h2 refuses the connection).
 *  - **Notes**: Http2Server always uses TLS - there is no h2c server, no
 *    separate Http2SecureServer and no `allowHTTP1` fallback; requests are handled through
 *    the session/stream events instead of a server-level `stream` event; and server push is
 *    not implemented.
 *
 *  Obtained from:
 *  - `http2.createServer(options|ctx, hdlr)` — creates the server from TLS options or a
 *    SecureContext; bind later with listen();
 *  - `new http2.Server(ctx, [addr,] port, hdlr)` — binds in the constructor, then start();
 *  - `new http2.Server(options, hdlr)` — builds the SecureContext from options, then
 *    listen().
 *
 *  Example 1 — a server that answers through the session/stream pipeline:
 *  ```JavaScript
 *  const http2 = require('http2');
 *  const tls = require('tls');
 *  const crypto = require('crypto');
 *
 *  const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
 *  const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
 *  const ca = crypto.generateX509Certificate({
 *      subject: { CN: 'fibjs.org' },
 *      publicKey: caKey.privateKey,
 *      serialNumber: 1,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: caKey.privateKey },
 *      extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
 *  });
 *  const crt = crypto.generateX509Certificate({
 *      csr: crypto.createCertificateRequest({
 *      key: srvKey.privateKey, subject: { CN: 'localhost' }
 *  }),
 *      issuer: ca,
 *      serialNumber: 2,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: caKey.privateKey }
 *  });
 *  const ctx = tls.createSecureContext({
 *      key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
 *  }, true);
 *
 *  const server = new http2.Server(ctx, 0, function () { });
 *  server.on('session', (session) => {
 *      session.on('stream', (stream, headers) => {
 *          stream.respond({ ':status': 200, 'content-type': 'text/plain' });
 *          stream.write('path=' + headers[':path']);
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.address().port, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const stream = session.request({ ':method': 'GET', ':path': '/hello' });
 *  console.log(stream.read().toString()); // path=/hello
 *
 *  session.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — the server counts its connections and reports the port and context:
 *  ```JavaScript
 *  const http2 = require('http2');
 *  const tls = require('tls');
 *  const crypto = require('crypto');
 *
 *  const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
 *  const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
 *  const ca = crypto.generateX509Certificate({
 *      subject: { CN: 'fibjs.org' },
 *      publicKey: caKey.privateKey,
 *      serialNumber: 3,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: caKey.privateKey },
 *      extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
 *  });
 *  const crt = crypto.generateX509Certificate({
 *      csr: crypto.createCertificateRequest({
 *      key: srvKey.privateKey, subject: { CN: 'localhost' }
 *  }),
 *      issuer: ca,
 *      serialNumber: 4,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: caKey.privateKey }
 *  });
 *  const ctx = tls.createSecureContext({
 *      key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
 *  }, true);
 *
 *  let sessions = 0;
 *  const server = new http2.Server(ctx, 0, function () { });
 *  server.on('session', (session) => {
 *      sessions += 1;
 *      session.on('stream', (stream, headers) => {
 *          stream.respond({ ':status': 200 });
 *          stream.write('session ' + sessions);
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *  console.log('listening on', server.address().port);
 *  console.log('secure context set:', server.secureContext !== null);
 *
 *  const opts = { rejectUnauthorized: false, rejectUnverified: false };
 *  const first = http2.connect('https://localhost:' + server.address().port, opts);
 *  console.log(first.request({ ':method': 'GET', ':path': '/' }).read().toString());
 *  first.close();
 *
 *  const second = http2.connect('https://localhost:' + server.address().port, opts);
 *  console.log(second.request({ ':method': 'GET', ':path': '/' }).read().toString());
 *  second.close();
 *
 *  server.stop();
 *  ```
 *
 */
declare class Class_Http2Server extends Class_TcpServer {
    constructor(context: Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from a SecureContext, without binding a port
     *
     *      This is the first of four constructor forms; the shared handler forms of
     *      http.createServer are:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(req, res) => any`;
     *      - a routing map object whose keys are match patterns (see mq.Routing);
     *      - a path/address string.
     *
     *      The handler is accepted for compatibility, but the HTTP/2 implementation does not
     *      invoke it: requests are delivered as `stream` events on the session emitted by the
     *      `session` event, so pass a no-op handler and register
     *      `session.on('stream', ...)` instead.
     *
     *      The four forms differ in how the server is created and bound:
     *      - `new http2.Server(ctx, hdlr)`: no port, call listen(port[, addr]) before start();
     *      - `new http2.Server(ctx, port, hdlr)`: binds the port, then call start();
     *      - `new http2.Server(ctx, addr, port, hdlr)`: binds an explicit address and port;
     *      - `new http2.Server(options, hdlr)`: builds the SecureContext from the
     *        tls.createSecureContext options first, also without binding a port.
     *
     *      @param context SecureContext secure context
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpServerInput);

    constructor(context: Class_SecureContext | Class_SecureContextPromise, port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from a SecureContext and binds a port
     *
     *      The socket is bound immediately, so listen() must not be called; start() begins
     *      accepting connections. See the first constructor for the handler forms and the
     *      session/stream dispatch; the handler is accepted but not invoked.
     *
     *      @param context SecureContext secure context
     *      @param port listening port
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, port: number, hdlr: FIBJS.HttpServerInput);

    constructor(context: Class_SecureContext | Class_SecureContextPromise, addr: string, port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from a SecureContext and binds an address and port
     *
     *      The socket is bound immediately, so listen() must not be called; start() begins
     *      accepting connections. See the first constructor for the handler forms and the
     *      session/stream dispatch; the handler is accepted but not invoked.
     *
     *      @param context SecureContext secure context
     *      @param addr listening address
     *      @param port listening port
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, addr: string, port: number, hdlr: FIBJS.HttpServerInput);

    constructor(options: {
        secureContext?: Class_SecureContext;
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        requestCert?: boolean;
        rejectUnverified?: boolean;
        rejectUnauthorized?: boolean;
        allowUnexpectedEOF?: boolean;
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        handshakeTimeout?: number;
        alpnProtocols?: string[];
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        SNICache?: boolean;
        SNICacheSize?: number;
        SNICacheTimeout?: number;
        SNICacheIdleTimeout?: number;
        address?: string;
        port?: number;
    }, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from tls.createSecureContext options, without binding a port
     *
     *      The options create the SecureContext (key, cert, ca, requestCert, alpnProtocols,
     *      ...) and are not used to bind: unlike TLSServer, `address`/`port` are not read from
     *      them, so call listen(port[, addr]) before start(). See the first constructor for the
     *      handler forms; the handler is accepted but not invoked.
     *
     *      @param options the options for creating the SecureContext
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(options: {
        secureContext?: Class_SecureContext;
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        requestCert?: boolean;
        rejectUnverified?: boolean;
        rejectUnauthorized?: boolean;
        allowUnexpectedEOF?: boolean;
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        handshakeTimeout?: number;
        alpnProtocols?: string[];
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        SNICache?: boolean;
        SNICacheSize?: number;
        SNICacheTimeout?: number;
        SNICacheIdleTimeout?: number;
        address?: string;
        port?: number;
    }, hdlr: FIBJS.HttpServerInput);

    /**
     * @description queries the SecureContext used by this server
     *
     *      Returns the context passed to the constructor, or the one created from its options;
     *      setSecureContext replaces it for future connections. The property and the C++
     *      context are the same object. Throws 20009 when queried on a server that has not been
     *      created with a context yet.
     *
     */
    readonly secureContext: Class_SecureContext;

    /**
     * @description replaces the SecureContext used for future connections
     *
     *      The new context is used by the TLS layer for connections accepted after this call;
     *      sessions that are already established keep the context they were created with. The
     *      argument must be a server SecureContext; invalid contexts fail at the next
     *      handshake. This overload takes a ready SecureContext object.
     *
     *      Example — refresh the certificate of a running server:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const keyA = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const keyB = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crtA = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: keyA.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 6,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const crtB = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: keyB.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 7,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const makeCtx = (key, cert) => tls.createSecureContext({
     *          key: key.privateKey.export(), cert: cert, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(makeCtx(keyA, crtA), 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('served with ' + (server.secureContext === ctxB ? 'B' : 'A'));
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const ctxB = makeCtx(keyB, crtB);
     *      server.setSecureContext(ctxB); // later connections use the new certificate
     *
     *      const opts = { rejectUnauthorized: false, rejectUnverified: false };
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, opts);
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // served with B
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param context specifies the new SecureContext
     *
     */
    setSecureContext(context: Class_SecureContext | Class_SecureContextPromise): void;

    /**
     * @description replaces the SecureContext used for future connections, from options
     *
     *      This form creates the new context with tls.createSecureContext(options, true) first;
     *      accepted options are the tls.createSecureContext options (key, cert, ca,
     *      requestCert, alpnProtocols, ...). Otherwise identical to the SecureContext
     *      overload: established sessions keep the old context.
     *
     *      @param options the options for creating a new SecureContext
     *
     */
    setSecureContext(options: {
        secureContext?: Class_SecureContext;
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        requestCert?: boolean;
        rejectUnverified?: boolean;
        rejectUnauthorized?: boolean;
        allowUnexpectedEOF?: boolean;
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        handshakeTimeout?: number;
        alpnProtocols?: string[];
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        SNICache?: boolean;
        SNICacheSize?: number;
        SNICacheTimeout?: number;
        SNICacheIdleTimeout?: number;
        address?: string;
        port?: number;
    }): void;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/TcpServer.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/**
 * The promise variant of the Http2Server class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_Http2ServerPromise extends Class_TcpServerPromise {
    constructor(context: Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from a SecureContext, without binding a port
     *
     *      This is the first of four constructor forms; the shared handler forms of
     *      http.createServer are:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(req, res) => any`;
     *      - a routing map object whose keys are match patterns (see mq.Routing);
     *      - a path/address string.
     *
     *      The handler is accepted for compatibility, but the HTTP/2 implementation does not
     *      invoke it: requests are delivered as `stream` events on the session emitted by the
     *      `session` event, so pass a no-op handler and register
     *      `session.on('stream', ...)` instead.
     *
     *      The four forms differ in how the server is created and bound:
     *      - `new http2.Server(ctx, hdlr)`: no port, call listen(port[, addr]) before start();
     *      - `new http2.Server(ctx, port, hdlr)`: binds the port, then call start();
     *      - `new http2.Server(ctx, addr, port, hdlr)`: binds an explicit address and port;
     *      - `new http2.Server(options, hdlr)`: builds the SecureContext from the
     *        tls.createSecureContext options first, also without binding a port.
     *
     *      @param context SecureContext secure context
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpServerInput);

    constructor(context: Class_SecureContext | Class_SecureContextPromise, port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from a SecureContext and binds a port
     *
     *      The socket is bound immediately, so listen() must not be called; start() begins
     *      accepting connections. See the first constructor for the handler forms and the
     *      session/stream dispatch; the handler is accepted but not invoked.
     *
     *      @param context SecureContext secure context
     *      @param port listening port
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, port: number, hdlr: FIBJS.HttpServerInput);

    constructor(context: Class_SecureContext | Class_SecureContextPromise, addr: string, port: number, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from a SecureContext and binds an address and port
     *
     *      The socket is bound immediately, so listen() must not be called; start() begins
     *      accepting connections. See the first constructor for the handler forms and the
     *      session/stream dispatch; the handler is accepted but not invoked.
     *
     *      @param context SecureContext secure context
     *      @param addr listening address
     *      @param port listening port
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, addr: string, port: number, hdlr: FIBJS.HttpServerInput);

    constructor(options: {
        secureContext?: Class_SecureContext;
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        requestCert?: boolean;
        rejectUnverified?: boolean;
        rejectUnauthorized?: boolean;
        allowUnexpectedEOF?: boolean;
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        handshakeTimeout?: number;
        alpnProtocols?: string[];
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        SNICache?: boolean;
        SNICacheSize?: number;
        SNICacheTimeout?: number;
        SNICacheIdleTimeout?: number;
        address?: string;
        port?: number;
    }, hdlr: FIBJS.HttpRouteMap);

    /**
     * @description creates an HTTP/2 server from tls.createSecureContext options, without binding a port
     *
     *      The options create the SecureContext (key, cert, ca, requestCert, alpnProtocols,
     *      ...) and are not used to bind: unlike TLSServer, `address`/`port` are not read from
     *      them, so call listen(port[, addr]) before start(). See the first constructor for the
     *      handler forms; the handler is accepted but not invoked.
     *
     *      @param options the options for creating the SecureContext
     *      @param hdlr the request handler, accepted for compatibility
     *
     */
    constructor(options: {
        secureContext?: Class_SecureContext;
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        requestCert?: boolean;
        rejectUnverified?: boolean;
        rejectUnauthorized?: boolean;
        allowUnexpectedEOF?: boolean;
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        handshakeTimeout?: number;
        alpnProtocols?: string[];
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        SNICache?: boolean;
        SNICacheSize?: number;
        SNICacheTimeout?: number;
        SNICacheIdleTimeout?: number;
        address?: string;
        port?: number;
    }, hdlr: FIBJS.HttpServerInput);

    /**
     * @description queries the SecureContext used by this server
     *
     *      Returns the context passed to the constructor, or the one created from its options;
     *      setSecureContext replaces it for future connections. The property and the C++
     *      context are the same object. Throws 20009 when queried on a server that has not been
     *      created with a context yet.
     *
     */
    readonly secureContext: Class_SecureContextPromise;

    /**
     * @description replaces the SecureContext used for future connections
     *
     *      The new context is used by the TLS layer for connections accepted after this call;
     *      sessions that are already established keep the context they were created with. The
     *      argument must be a server SecureContext; invalid contexts fail at the next
     *      handshake. This overload takes a ready SecureContext object.
     *
     *      Example — refresh the certificate of a running server:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const keyA = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const keyB = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crtA = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: keyA.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 6,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const crtB = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: keyB.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 7,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const makeCtx = (key, cert) => tls.createSecureContext({
     *          key: key.privateKey.export(), cert: cert, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(makeCtx(keyA, crtA), 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('served with ' + (server.secureContext === ctxB ? 'B' : 'A'));
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const ctxB = makeCtx(keyB, crtB);
     *      server.setSecureContext(ctxB); // later connections use the new certificate
     *
     *      const opts = { rejectUnauthorized: false, rejectUnverified: false };
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, opts);
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // served with B
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param context specifies the new SecureContext
     *
     */
    setSecureContext(context: Class_SecureContext | Class_SecureContextPromise): void;

    /**
     * @description replaces the SecureContext used for future connections, from options
     *
     *      This form creates the new context with tls.createSecureContext(options, true) first;
     *      accepted options are the tls.createSecureContext options (key, cert, ca,
     *      requestCert, alpnProtocols, ...). Otherwise identical to the SecureContext
     *      overload: established sessions keep the old context.
     *
     *      @param options the options for creating a new SecureContext
     *
     */
    setSecureContext(options: {
        secureContext?: Class_SecureContext;
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        requestCert?: boolean;
        rejectUnverified?: boolean;
        rejectUnauthorized?: boolean;
        allowUnexpectedEOF?: boolean;
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        handshakeTimeout?: number;
        alpnProtocols?: string[];
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        SNICache?: boolean;
        SNICacheSize?: number;
        SNICacheTimeout?: number;
        SNICacheIdleTimeout?: number;
        address?: string;
        port?: number;
    }): void;

}


declare namespace Class_Http2Server {
    const promises: FIBJS.GeneralObject;
}
