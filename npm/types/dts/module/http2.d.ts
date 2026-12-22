/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Http2Server.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/Http2Session.d.ts" />
/// <reference path="../interface/Http2Stream.d.ts" />
/// <reference path="../module/http2_constants.d.ts" />
/**
 * @description the http2 module provides HTTP/2 client and server capabilities
 *
 *  The http2 module is the fibjs implementation of HTTP/2 (RFC 9113) over TLS: one
 *  connection carries many concurrent request/response streams. It provides:
 *
 *  - **Servers**: `Server` (the `Http2Server` class) and `createServer` create an HTTP/2
 *    server; `listen`/`start`/`stop` come from the TcpServer base. A server requires a
 *    SecureContext (or the options used to create one) and should advertise the `h2` ALPN
 *    protocol (`alpnProtocols: ['h2']`), because HTTP/2 clients negotiate it with ALPN;
 *  - **Clients**: `connect` opens a client session to an `https://` authority and returns
 *    the Http2Session; `Http2Session.request` creates one Http2Stream per request;
 *  - **Sessions and streams**: `Http2Session` represents a connection (settings, ping,
 *    GOAWAY and lifecycle) and `Http2Stream` one request/response, a duplex Stream with
 *    `read`/`write`/`close` and the events `headers`/`trailers`;
 *  - **General information**: `getDefaultSettings` returns the protocol defaults and
 *    `constants` exposes the nghttp2 error codes and flags (see http2_constants).
 *
 *  Concepts:
 *
 *  - **Multiplexing**: a session is a single TLS connection shared by many streams. HTTP/2
 *    splits requests and responses into frames, so several requests can be in flight at the
 *    same time without head-of-line blocking between streams. An Http2Server emits one
 *    `session` event per connection and each request is delivered as a `stream` event on
 *    that session; a client calls `session.request` to create a stream.
 *  - **Streams and states**: each stream has a numeric `id` (odd for client-initiated
 *    streams, even for server-initiated ones) and an independent state. A stream becomes
 *    half-closed when one side ends its data (END_STREAM) and closed when both sides do or
 *    when either party sends RST_STREAM; `closed` and `destroyed` report the local view.
 *  - **HPACK header compression**: header blocks are compressed with HPACK. The
 *    pseudo-headers `:method`, `:path`, `:scheme` and `:authority` come first, followed by
 *    regular headers (`content-type`, ...); in fibjs a headers object is a plain object
 *    whose pseudo-header keys start with a colon.
 *  - **Settings and flow control**: the peers exchange SETTINGS frames (header table size,
 *    push, max concurrent streams, initial window size, max frame size, max header list
 *    size; see `getDefaultSettings`). DATA frames are limited by per-stream and
 *    connection-level windows, which fibjs enlarges automatically as data is consumed.
 *  - **h2c and h2**: HTTP/2 runs in clear text (h2c) or over TLS with the ALPN protocol
 *    `h2`. fibjs exposes the TLS form only: an Http2Server wraps a TLSServer and `connect`
 *    requires an `https://` authority. There is no plaintext server and no `allowHTTP1`
 *    fallback to HTTP/1.1.
 *  - **Call style**: fibjs is synchronous-first. `connect` and `read` block the current
 *    fiber until they finish; `request` creates the stream and sends the request headers
 *    immediately. The event style is the `session`/`stream`/`headers`/`trailers` events;
 *    `ping` and `close` are async and can also be awaited.
 *  - **Limits**: HTTP/2 is available over TLS only (there is no plaintext h2c
 *    server and no separate `createSecureServer` helper; use `Server` or
 *    `createServer` with TLS options or a SecureContext); there is no server push
 *    API and no `allowHTTP1` fallback to HTTP/1.1. Session `close()`, `goaway()` and
 *    the `goaway`/`error`/`close` events are supported, `ping()` waits for the PING
 *    ACK and returns the measured round-trip time in milliseconds (peer PING frames
 *    emit the `ping` event), and a client request body can be written through the
 *    stream with `write()`/`end()`/`sendTrailers()` (`close()` on a client stream
 *    before the response finishes cancels that stream with RST_STREAM). The handler
 *    passed to a server constructor is accepted but not invoked, because requests
 *    arrive through the `session`/`stream` events.
 *
 *  Import:
 *  ```JavaScript
 *  const http2 = require('http2');
 *  ```
 *
 *  Example 1 — a local server and one GET request:
 *  ```JavaScript
 *  const http2 = require('http2');
 *  const tls = require('tls');
 *  const crypto = require('crypto');
 *
 *  // a self-signed certificate chain for localhost (do not use in production)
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
 *  // requests arrive as 'stream' events on the session of each connection
 *  const server = new http2.Server(ctx, 0, function () { });
 *  server.on('session', (session) => {
 *      session.on('stream', (stream, headers) => {
 *          stream.respond({ ':status': 200, 'content-type': 'text/plain' });
 *          stream.write('Hello ' + headers[':path']);
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const stream = session.request({ ':method': 'GET', ':path': '/world' });
 *  console.log(stream.read().toString()); // Hello /world
 *  console.log(stream.headers[':status']); // 200
 *
 *  session.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — three concurrent streams on one session:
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
 *  const server = new http2.Server(ctx, 0, function () { });
 *  server.on('session', (session) => {
 *      session.on('stream', (stream, headers) => {
 *          stream.respond({ ':status': 200, 'content-type': 'text/plain' });
 *          stream.write('chunk-1;');
 *          stream.write('chunk-2;');
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const paths = ['/a', '/b', '/c'];
 *  const streams = paths.map((path) => session.request({ ':method': 'GET', ':path': path }));
 *  streams.forEach((stream, i) => {
 *      console.log(paths[i], stream.id, stream.readAll().toString());
 *  });
 *
 *  session.close();
 *  server.stop();
 *  ```
 *
 *  Example 3 — a reset stream and a destroyed session:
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
 *      serialNumber: 5,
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
 *      serialNumber: 6,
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
 *          if (headers[':path'] === '/reset') {
 *              stream.respond({ ':status': 200 });
 *              stream.rstStream(http2.constants.NGHTTP2_CANCEL);
 *          }
 *          // '/wait' is deliberately left unanswered
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const reset = session.request({ ':method': 'GET', ':path': '/reset' });
 *  try {
 *      reset.read();
 *  } catch (e) {
 *      console.log('read failed after RST_STREAM');
 *  }
 *  const waiting = session.request({ ':method': 'GET', ':path': '/wait' });
 *  session.destroy(); // aborts the connection and every stream
 *  console.log(waiting.read()); // null
 *  console.log(session.closed, session.destroyed); // true true
 *
 *  server.stop();
 *  ```
 *
 */
declare module 'http2' {
    /**
     * @description the Http2Server constructor, see Http2Server
     *
     *      `http2.Server` is the constructor of the Http2Server class: `new http2.Server(...)`
     *      accepts the Http2Server constructor forms (a SecureContext or the
     *      tls.createSecureContext options, an optional address and port, and a handler). The
     *      class itself is documented under the name Http2Server.
     *
     */
    const Server: typeof Class_Http2Server;

    type Server = Class_Http2Server;

    /**
     * @description creates an Http2Server from TLS options or a SecureContext
     *
     *      options may be a SecureContext object or the options used to create one with
     *      tls.createSecureContext (key, cert, ca, requestCert, alpnProtocols, ...). The
     *      returned server is not bound to a port: call listen(port[, addr]) before start(),
     *      or use one of the Http2Server constructor forms that take a port.
     *
     *      hdlr accepts the same forms as http.createServer (a Handler, an array of handlers, a
     *      function, a routing map, or a path/address string), but the current HTTP/2
     *      implementation does not invoke it. Requests are delivered as `stream` events on the
     *      Http2Session emitted by the server `session` event; register
     *      `session.on('stream', ...)` there.
     *
     *      Example — a server created from TLS options and bound with listen():
     *
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 7,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crt = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: srvKey.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 8,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const options = {
     *          key: srvKey.privateKey.export(), cert: crt,
     *          requestCert: false, alpnProtocols: ['h2']
     *      };
     *
     *      const server = http2.createServer(options, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('created');
     *              stream.close();
     *          });
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const session = http2.connect('https://127.0.0.1:' + server.address().port, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/ping' });
     *      console.log(stream.read().toString()); // created
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param options the TLS options or the SecureContext object
     *      @param hdlr the request handler, accepted for compatibility
     *      @return an Http2Server object; call listen() to bind and serve
     *
     */
    function createServer(options: FIBJS.TlsOptions | Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpRouteMap): Class_Http2Server;

    /**
     * @description creates an Http2Server from TLS options or a SecureContext
     *
     *      options may be a SecureContext object or the options used to create one with
     *      tls.createSecureContext (key, cert, ca, requestCert, alpnProtocols, ...). The
     *      returned server is not bound to a port: call listen(port[, addr]) before start(),
     *      or use one of the Http2Server constructor forms that take a port.
     *
     *      hdlr accepts the same forms as http.createServer (a Handler, an array of handlers, a
     *      function, a routing map, or a path/address string), but the current HTTP/2
     *      implementation does not invoke it. Requests are delivered as `stream` events on the
     *      Http2Session emitted by the server `session` event; register
     *      `session.on('stream', ...)` there.
     *
     *      Example — a server created from TLS options and bound with listen():
     *
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 7,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crt = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: srvKey.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 8,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const options = {
     *          key: srvKey.privateKey.export(), cert: crt,
     *          requestCert: false, alpnProtocols: ['h2']
     *      };
     *
     *      const server = http2.createServer(options, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('created');
     *              stream.close();
     *          });
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const session = http2.connect('https://127.0.0.1:' + server.address().port, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/ping' });
     *      console.log(stream.read().toString()); // created
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param options the TLS options or the SecureContext object
     *      @param hdlr the request handler, accepted for compatibility
     *      @return an Http2Server object; call listen() to bind and serve
     *
     */
    function createServer(options: FIBJS.TlsOptions | Class_SecureContext | Class_SecureContextPromise, hdlr: FIBJS.HttpServerInput): Class_Http2Server;

    /**
     * @description creates an HTTP/2 client session to the specified target
     *
     *      authority must be an `https://host[:port]` URL; any other scheme throws
     *      `http2.connect: authority must use https:// scheme.`. options are the
     *      tls.createSecureContext options (ca, cert, key, rejectUnauthorized, ...). `h2` is
     *      added to alpnProtocols automatically when the option is absent; the caller's options
     *      object is cloned, not modified.
     *
     *      The call blocks the current fiber through the TCP connect and the TLS handshake (ALPN
     *      `h2`), sends the session's initial SETTINGS frame, starts the session loops, and
     *      returns the connected Http2Session. It does not wait for the peer's first SETTINGS
     *      frame; `session.remoteSettings` reports the negotiated values once the peer's
     *      SETTINGS frame arrives. Use session.request() to create streams and
     *      session.close()/destroy() to end the session.
     *
     *      Example — connect and inspect the negotiated session:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 9,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crt = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: srvKey.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 10,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('ok');
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // ok
     *      console.log(session.alpnProtocol); // h2
     *      console.log(session.remoteSettings.maxConcurrentStreams); // 100
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param authority URL of the server to connect
     *      @param options connection options
     *      @return the connected Http2Session
     *
     */
    function connect(authority: string, options?: {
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
        alpnProtocols?: string[];
        host?: string;
        servername?: string;
        port?: number;
        timeout?: number;
    }): Class_Http2Session;

    function connect(authority: string, callback: (err: Error | undefined | null, retVal: Class_Http2Session)=>any): void;

    function connect(authority: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        servername?: string;
        port?: number;
        timeout?: number;
    }, callback: (err: Error | undefined | null, retVal: Class_Http2Session)=>any): void;

    /**
     * @description creates an HTTP/2 client session to the specified target
     *
     *      authority must be an `https://host[:port]` URL; any other scheme throws
     *      `http2.connect: authority must use https:// scheme.`. options are the
     *      tls.createSecureContext options (ca, cert, key, rejectUnauthorized, ...). `h2` is
     *      added to alpnProtocols automatically when the option is absent; the caller's options
     *      object is cloned, not modified.
     *
     *      The call blocks the current fiber through the TCP connect and the TLS handshake (ALPN
     *      `h2`), sends the session's initial SETTINGS frame, starts the session loops, and
     *      returns the connected Http2Session. It does not wait for the peer's first SETTINGS
     *      frame; `session.remoteSettings` reports the negotiated values once the peer's
     *      SETTINGS frame arrives. Use session.request() to create streams and
     *      session.close()/destroy() to end the session.
     *
     *      Example — connect and inspect the negotiated session:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 9,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crt = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: srvKey.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 10,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('ok');
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // ok
     *      console.log(session.alpnProtocol); // h2
     *      console.log(session.remoteSettings.maxConcurrentStreams); // 100
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param authority URL of the server to connect
     *      @param options connection options
     *      @return the connected Http2Session
     *
     */
    function connectSync(authority: string, options?: {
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
        alpnProtocols?: string[];
        host?: string;
        servername?: string;
        port?: number;
        timeout?: number;
    }): Class_Http2Session;

    /**
     * @description creates an HTTP/2 client session to the specified target
     *
     *      authority must be an `https://host[:port]` URL; any other scheme throws
     *      `http2.connect: authority must use https:// scheme.`. options are the
     *      tls.createSecureContext options (ca, cert, key, rejectUnauthorized, ...). `h2` is
     *      added to alpnProtocols automatically when the option is absent; the caller's options
     *      object is cloned, not modified.
     *
     *      The call blocks the current fiber through the TCP connect and the TLS handshake (ALPN
     *      `h2`), sends the session's initial SETTINGS frame, starts the session loops, and
     *      returns the connected Http2Session. It does not wait for the peer's first SETTINGS
     *      frame; `session.remoteSettings` reports the negotiated values once the peer's
     *      SETTINGS frame arrives. Use session.request() to create streams and
     *      session.close()/destroy() to end the session.
     *
     *      Example — connect and inspect the negotiated session:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const caKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const srvKey = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
     *      const ca = crypto.generateX509Certificate({
     *          subject: { CN: 'fibjs.org' },
     *          publicKey: caKey.privateKey,
     *          serialNumber: 9,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *      const crt = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: srvKey.privateKey, subject: { CN: 'localhost' }
     *      }),
     *          issuer: ca,
     *          serialNumber: 10,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKey.privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('ok');
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // ok
     *      console.log(session.alpnProtocol); // h2
     *      console.log(session.remoteSettings.maxConcurrentStreams); // 100
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param authority URL of the server to connect
     *      @param options connection options
     *      @return the connected Http2Session
     *
     */
    function connectAsync(authority: string, options?: {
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
        alpnProtocols?: string[];
        host?: string;
        servername?: string;
        port?: number;
        timeout?: number;
    }): Promise<Class_Http2SessionPromise>;

    /**
     * @description returns the protocol default settings in a new object
     *
     *      The object contains headerTableSize, enablePush, maxConcurrentStreams,
     *      initialWindowSize, maxFrameSize, maxHeaderListSize and enableConnectProtocol with the protocol defaults
     *      (4096, true, 100, 65535, 16384, 65535 and false). These are the defaults of a new session;
     *      a live session advertises maxConcurrentStreams 100 but an initialWindowSize of
     *      1 MiB in its own SETTINGS frame, and the negotiated values are reported by
     *      Http2Session.localSettings/remoteSettings.
     *
     *      Example — the default settings of the protocol:
     *      ```JavaScript
     *      const http2 = require('http2');
     *
     *      const defaults = http2.getDefaultSettings();
     *      console.log(defaults.maxConcurrentStreams, defaults.initialWindowSize); // 100 65535
     *      ```
     *      @return an object containing the default settings
     *
     */
    function getDefaultSettings(): {
        headerTableSize: number;
        enablePush: boolean;
        maxConcurrentStreams: number;
        initialWindowSize: number;
        maxFrameSize: number;
        maxHeaderListSize: number;
        enableConnectProtocol: boolean;
    };

    /**
     * @description the Http2Stream class, see Http2Stream
     *
     *      Http2Stream instances are not constructed directly: a client obtains one from
     *      Http2Session.request and a server receives them with the `stream` event of an
     *      Http2Session. The class and its members are documented in Http2Stream.
     *
     */
    const Http2Stream: typeof Class_Http2Stream;

    type Http2Stream = Class_Http2Stream;

    /**
     * @description the Http2Session class, see Http2Session
     *
     *      Http2Session instances are not constructed directly: a client obtains one from
     *      http2.connect and a server receives one with the `session` event of Http2Server.
     *      The class and its members are documented in Http2Session.
     *
     */
    const Http2Session: typeof Class_Http2Session;

    type Http2Session = Class_Http2Session;

    /**
     * @description the nghttp2 constants of the http2 module, see http2_constants
     *
     *      The object exposes the HTTP/2 error codes used by RST_STREAM/GOAWAY (NGHTTP2_NO_ERROR,
     *      NGHTTP2_CANCEL, ...), the SETTINGS identifiers (NGHTTP2_SETTINGS_*) and the frame
     *      flags, all documented in http2_constants.
     *
     */
    const constants: typeof import ('http2_constants');


    type HttpServerHandler<TReq extends Class_HttpRequest = Class_HttpRequest, TRes extends Class_HttpResponse = Class_HttpResponse> = FIBJS.HttpServerHandler<TReq, TRes>;
    type HttpRouteHandler<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteHandler<TReq>;
    type HttpRouteMap<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteMap<TReq>;
    type HttpRouteValue<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteValue<TReq>;
}

/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `http2` module; TypeScript merges this block
// with the generated declarations.

declare module 'http2' {
    import { ConnectionOptions as TlsConnectionOptions } from 'tls';

    /** HTTP/2 SETTINGS payload (Node shape). */
    interface Settings {
        headerTableSize?: number | undefined;
        enablePush?: boolean | undefined;
        initialWindowSize?: number | undefined;
        maxFrameSize?: number | undefined;
        maxConcurrentStreams?: number | undefined;
        maxHeaderListSize?: number | undefined;
        maxHeaderSize?: number | undefined;
        enableConnectProtocol?: boolean | undefined;
        customSettings?: { [key: string]: number } | undefined;
    }

    /** HTTP/2 session options (Node shape; not TLS options). */
    interface SessionOptions {
        maxDeflateDynamicTableSize?: number | undefined;
        maxSettings?: number | undefined;
        maxSessionMemory?: number | undefined;
        maxHeaderListPairs?: number | undefined;
        maxOutstandingPings?: number | undefined;
        maxSendHeaderBlockLength?: number | undefined;
        paddingStrategy?: number | undefined;
        peerMaxConcurrentStreams?: number | undefined;
        settings?: Settings | undefined;
        remoteCustomSettings?: number[] | undefined;
        unknownProtocolTimeout?: number | undefined;
        strictFieldWhitespaceValidation?: boolean | undefined;
    }

    interface ClientSessionOptions extends SessionOptions {
        maxReservedRemoteStreams?: number | undefined;
        createConnection?: ((authority: URL, option: SessionOptions) => import('stream').Duplex) | undefined;
        protocol?: "http:" | "https:" | undefined;
    }

    interface SecureClientSessionOptions extends ClientSessionOptions, TlsConnectionOptions {}
}
