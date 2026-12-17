/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * @description one HTTP/2 stream: an independent request/response carried by a session, a duplex Stream
 *
 *  Http2Stream is a duplex Stream (read/write/close plus the inherited stream events),
 *  multiplexed with other streams on the same Http2Session. A client creates one with
 *  Http2Session.request; a server receives one with the `stream` event of the session.
 *  Data written is sent in DATA frames and data received is returned by read()/readAll();
 *  the header block received on the stream is exposed through `headers` and the
 *  `headers`/`trailers` events.
 *
 *  Concepts:
 *
 *  - **Request and response sides**: on a client stream, `headers` and the `headers`
 *    event carry the response headers once they arrive; on a server stream they carry the
 *    request headers. A server answers with respond() (a missing `:status` defaults to
 *    200; pseudo-headers are emitted before regular headers), writes the body and ends
 *    with end()/close(); if respond() is omitted, the first write()/end()/close() sends
 *    an implicit `:status: 200` response. A client reads the body with read()/readAll()
 *    or the `data` event inherited from Stream. end() half-closes the send side (remaining
 *    DATA/END_STREAM) while keeping the read side open; close() on a server stream
 *    finishes the response gracefully, while close() on a client stream before the
 *    response finishes cancels it with RST_STREAM. A
 *    request created with endStream:true, a graceful close()/sendTrailers() and
 *    end() all complete the local write side and emit `finish` at most once.
 *  - **States and ids**: `id` is odd for client-initiated streams and even for
 *    server-initiated ones. `closed` becomes true when both sides have ended (END_STREAM)
 *    or after close()/RST_STREAM; `destroyed` marks a stream killed by destroy()/reset.
 *    close() on a stream sets `closed` but keeps `destroyed` false; use destroy()
 *    to force `destroyed`. After a normal end, read() returns null. When
 *    consumed as an event stream, `data` events, `trailers` (when the peer sent
 *    any), `end`, `finish` and `close` are each emitted at most once: `finish`
 *    fires when the local write side ends (for a default `endStream:true` client
 *    request it is queued before the response `data`/`end` events), `trailers` and
 *    `end` follow the received body, and `close` is last; a reset or destroyed
 *    stream ends immediately and reports its error on reads. A
 *    single `close` event (the `hadError` argument is true for RST_STREAM/read errors,
 *    false for normal EOF or session destroy()) is also emitted for pull readers and
 *    server streams.
 *  - **Headers and trailers**: response headers are sent by respond(), informational 1xx
 *    headers by additionalHeaders() (before respond(), with a 100-199 `:status`), and
 *    trailing headers by sendTrailers() after respond()/write(); the receiving side
 *    gets informational blocks and the final response as `headers` events, and trailing
 *    blocks as a `trailers` event. Duplicate header lines are preserved as arrays in
 *    the headers map. Outgoing headers are validated (lowercase names, no connection-
 *    specific headers including `http2-settings`, no CR/LF/NUL/other CTL/DEL or
 *    leading/trailing SP/HTAB in values, `te` limited to the exact lowercase value
 *    `trailers`, and `:status: 101` rejected in final responses); pseudo-headers are
 *    emitted before regular fields. Invalid pseudo-headers in responses/trailers throw
 *    `ERR_HTTP2_INVALID_PSEUDOHEADER`, and informational status outside 100-199 throws
 *    `ERR_HTTP2_INVALID_INFO_STATUS`. Header blocks are limited to 128 pairs / 65535
 *    bytes counting name + value + 32 bytes of overhead per field.
 *  - **Errors and resets**: rstStream(code) sends RST_STREAM with an error code from
 *    http2_constants and marks the stream destroyed; the peer's read() then throws
 *    `ERR_HTTP2_STREAM_ERROR` (Http2Stream: stream reset), while a stream killed by
 *    a session destroy() reads null. A local read() waiting when a reset arrives throws
 *    the same stream-reset error.
 *  - **Limits**: there is no `pushStream()` and no `headersSent`/`sentHeaders`
 *    properties; respond() has no Node options record (`endStream`, `waitForTrailers`,
 *    `sendDate`), respondWithFile()/respondWithFD()/priority() are not provided, and
 *    close() takes no error code or callback; server push is disabled.
 *
 *  Obtained from:
 *  - `session.request(headers, options)` — the client stream of a request;
 *  - the `stream` event of an Http2Session — the server stream of an accepted request.
 *
 *  Example 1 — a client stream reads the status, the headers and the body:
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
 *          stream.write('chunk-1;chunk-2');
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const stream = session.request({ ':method': 'GET', ':path': '/data' });
 *  console.log(stream.readAll().toString()); // chunk-1;chunk-2
 *  console.log(stream.headers[':status']); // 200
 *  console.log(stream.closed, stream.destroyed); // true false
 *
 *  session.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — a server stream sends headers, body and trailers:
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
 *          stream.respond({ ':status': 200 });
 *          stream.write('body for ' + headers[':path']);
 *          stream.sendTrailers({ 'x-checksum': 'abc' });
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const stream = session.request({ ':method': 'GET', ':path': '/trail' });
 *  const trailers = [];
 *  stream.on('trailers', (headers) => trailers.push(headers));
 *  console.log(stream.readAll().toString()); // body for /trail
 *  console.log(trailers[0]['x-checksum']); // abc
 *
 *  session.close();
 *  server.stop();
 *  ```
 *
 */
declare class Class_Http2Stream extends Class_Stream {
    /**
     * @description queries the numeric stream identifier
     *
     *      Client-initiated streams use odd ids, server-initiated streams even ids; the id is
     *      assigned at creation and never changes. It is accepted as the `lastStreamId`
     *      argument of Http2Session.goaway and appears in GOAWAY/RST_STREAM frames.
     *
     */
    readonly id: number;

    /**
     * @description queries whether the stream is closed
     *
     *      True when both directions have ended (END_STREAM from both peers), when close() was
     *      called, or when the stream was reset/destroyed. A closed stream refuses writes and
     *      its read() returns null (it throws instead when the stream was reset with an error).
     *
     */
    readonly closed: boolean;

    /**
     * @description queries whether the stream was forcibly destroyed
     *
     *      True after the session is destroyed or the stream was reset; a destroyed stream is
     *      also closed and reading it returns null or throws. A stream that ended normally is
     *      closed but not destroyed.
     *
     */
    readonly destroyed: boolean;

    /**
     * @description queries the headers received on this stream
     *
     *      A header map whose keys are the header names: on a client stream the response
     *      headers (available after the first read() or the `headers` event), on a server
     *      stream the request headers (also passed to the session `stream` event). Pseudo-
     *      headers keep their colon prefix (`:status`, `:method`, ...). The value is null
     *      before the header block arrives.
     *
     */
    readonly headers: FIBJS.HeaderMap | null;

    /**
     * @description sends the response headers to the peer (server stream)
     *
     *      headers is a plain object with header name-value pairs; when `:status` is missing it
     *      is sent as 200, and pseudo-headers are ordered before regular headers. Final
     *      response `:status` values must be 200-599 (otherwise `ERR_HTTP2_STATUS_INVALID`
     *      is thrown); informational 1xx blocks are sent with additionalHeaders() instead.
     *      Responses to HEAD requests and 204/205/304 responses end automatically: no DATA is
     *      sent, the stream emits `finish` once before `close`, and a later write() throws
     *      `ERR_STREAM_WRITE_AFTER_END`. respond()
     *      sends the response headers once per stream: a second call throws
     *      `ERR_HTTP2_HEADERS_SENT`, while a call on a closed/destroyed stream throws
     *      `Http2Stream: stream is closed.`. respond() is only available on server
     *      streams. If respond() is omitted, the first write()/end()/close() on a server
     *      stream sends an implicit `:status: 200` response. After respond() the body is
     *      written with write()/end() and finished with close(); additionalHeaders()
     *      sends informational 1xx headers before respond().
     *
     *      Example — answer every request and echo the path:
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
     *          serialNumber: 5,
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
     *          serialNumber: 6,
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
     *              stream.respond({ ':status': 200, 'x-echo': headers[':path'] });
     *              stream.write('ok:' + headers[':path']);
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/echo' });
     *      console.log(stream.read().toString()); // ok:/echo
     *      console.log(stream.headers['x-echo']); // /echo
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param headers an object containing header name-value pairs
     *
     */
    respond(headers?: FIBJS.HeaderMap): void;

    /**
     * @description sends informational (1xx) headers to the peer (server stream)
     *
     *      Must be called before respond() (otherwise throws
     *      `ERR_HTTP2_HEADERS_AFTER_RESPOND`); the fields are submitted as an informational
     *      HEADERS frame with a 100-199 `:status` (101 is rejected with
     *      `ERR_HTTP2_STATUS_101`; status values outside 100-199 throw
     *      `ERR_HTTP2_INVALID_INFO_STATUS`), typically `:status: 103` together with Link headers. On
     *      the client side each informational block is delivered as a `headers` event, and
     *      the following final response arrives as its own `headers` event and populates
     *      `stream.headers` with the final status. Only available on server streams.
     *
     *      @param headers an object containing header name-value pairs
     *
     */
    additionalHeaders(headers: FIBJS.HeaderMap): void;

    /**
     * @description sends trailing headers at the end of the stream
     *
     *      Call after respond()/write() (server response) or after write() (client request
     *      created with endStream:false). The trailer fields are queued and sent in a
     *      HEADERS frame with END_STREAM only after all previously written body DATA has
     *      been flushed (including flow-control blocked data); no more body writes are
     *      allowed after sendTrailers(). The receiving side emits the `trailers` event with
     *      them after the body data and before `end`/`finish`/`close`. There is no
     *      `waitForTrailers`/`wantTrailers` handshake. A second call throws
     *      `ERR_HTTP2_TRAILERS_ALREADY_SENT`; calling before respond() on a server stream
     *      throws `ERR_HTTP2_TRAILERS_NOT_READY`, and a closed/destroyed stream throws
     *      `ERR_HTTP2_INVALID_STREAM`. Pseudo-headers in trailers throw
     *      `ERR_HTTP2_INVALID_PSEUDOHEADER`.
     *
     *      Example — attach a checksum trailer to a response:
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
     *      const ctx = tls.createSecureContext({
     *          key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200, 'content-type': 'text/plain' });
     *              stream.write('hello');
     *              stream.sendTrailers({ 'x-checksum': 'abc123' });
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      const trailers = [];
     *      stream.on('trailers', (headers) => trailers.push(headers));
     *      console.log(stream.readAll().toString()); // hello
     *      console.log(trailers[0]['x-checksum']); // abc123
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param headers an object containing trailing header name-value pairs
     *
     */
    sendTrailers(headers: FIBJS.HeaderMap): void;

    /**
     * @description sends an RST_STREAM frame to cancel the stream
     *
     *      code is an HTTP/2 error code (NGHTTP2_NO_ERROR, NGHTTP2_CANCEL, ...; see
     *      http2_constants). The stream ends immediately and is marked destroyed/closed:
     *      a peer read() throws `ERR_HTTP2_STREAM_ERROR` (Http2Stream: stream reset), and
     *      a local read() waiting when the reset is processed throws the same error.
     *      Throws when the stream is already destroyed.
     *
     *      Example — cancel a stream instead of answering it:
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
     *              stream.rstStream(http2.constants.NGHTTP2_CANCEL);
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/cancel' });
     *      try {
     *          stream.read();
     *      } catch (e) {
     *          console.log('read failed after RST_STREAM');
     *      }
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param code RST_STREAM error code, default is NGHTTP2_NO_ERROR (0)
     *
     */
    rstStream(code?: number): void;

    /**
     * @description emitted when a header block is received
     *
     *      On a client stream the argument contains the response headers once per stream,
     *      before the body; on a server stream it contains the request headers (also passed to
     *      the session `stream` event). Informational 1xx blocks are delivered here too when
     *      additionalHeaders() was used.
     *
     *      @param headers response headers object
     *
     */
    on(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    once(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    off(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    addListener(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    removeListener(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    addEventListener(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    prependOnceListener(event: "headers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    /**
     * @description emitted when a header block is received
     *
     *      On a client stream the argument contains the response headers once per stream,
     *      before the body; on a server stream it contains the request headers (also passed to
     *      the session `stream` event). Informational 1xx blocks are delivered here too when
     *      additionalHeaders() was used.
     *
     *      @param headers response headers object
     *
     */
    onheaders: ((headers: FIBJS.HeaderMap)=>void) | null;

    /**
     * @description emitted when a trailing header block is received
     *
     *      The argument contains the trailer fields sent with sendTrailers(). Note that when a
     *      server used additionalHeaders(), the final response block is delivered here as well
     *      (see additionalHeaders).
     *
     *      @param headers trailing headers object
     *
     */
    on(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    once(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    off(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    addListener(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    removeListener(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    addEventListener(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    prependOnceListener(event: "trailers", listener: (headers: FIBJS.HeaderMap)=>void): this;

    /**
     * @description emitted when a trailing header block is received
     *
     *      The argument contains the trailer fields sent with sendTrailers(). Note that when a
     *      server used additionalHeaders(), the final response block is delivered here as well
     *      (see additionalHeaders).
     *
     *      @param headers trailing headers object
     *
     */
    ontrailers: ((headers: FIBJS.HeaderMap)=>void) | null;

    on(event: "data", listener: (data: Class_Buffer)=>void): this;

    on(event: "close", listener: ()=>void): this;

    on(event: "error", listener: (code: number)=>void): this;

    on(ev: any, func: (...args: any[])=>void): this;

    on(map: FIBJS.EventMap): this;

    once(event: "data", listener: (data: Class_Buffer)=>void): this;

    once(event: "close", listener: ()=>void): this;

    once(event: "error", listener: (code: number)=>void): this;

    once(ev: any, func: (...args: any[])=>void): this;

    once(map: FIBJS.EventMap): this;

    off(event: "data", listener: (data: Class_Buffer)=>void): this;

    off(event: "close", listener: ()=>void): this;

    off(event: "error", listener: (code: number)=>void): this;

    off(ev: any, func: (...args: any[])=>void): this;

    off(ev: any): this;

    off(map: FIBJS.EventMap): this;

    addListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    addListener(event: "close", listener: ()=>void): this;

    addListener(event: "error", listener: (code: number)=>void): this;

    addListener(ev: any, func: (...args: any[])=>void): this;

    addListener(map: FIBJS.EventMap): this;

    removeListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    removeListener(event: "close", listener: ()=>void): this;

    removeListener(event: "error", listener: (code: number)=>void): this;

    removeListener(ev: any, func: (...args: any[])=>void): this;

    removeListener(ev: any): this;

    removeListener(map: FIBJS.EventMap): this;

    addEventListener(event: "data", listener: (data: Class_Buffer)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    addEventListener(event: "close", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    addEventListener(event: "error", listener: (code: number)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    addEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "data", listener: (data: Class_Buffer)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "close", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "error", listener: (code: number)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    prependListener(event: "close", listener: ()=>void): this;

    prependListener(event: "error", listener: (code: number)=>void): this;

    prependListener(ev: any, func: (...args: any[])=>void): this;

    prependListener(map: FIBJS.EventMap): this;

    prependOnceListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    prependOnceListener(event: "close", listener: ()=>void): this;

    prependOnceListener(event: "error", listener: (code: number)=>void): this;

    prependOnceListener(ev: any, func: (...args: any[])=>void): this;

    prependOnceListener(map: FIBJS.EventMap): this;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/**
 * The promise variant of the Http2Stream class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_Http2StreamPromise extends Class_StreamPromise {
    /**
     * @description queries the numeric stream identifier
     *
     *      Client-initiated streams use odd ids, server-initiated streams even ids; the id is
     *      assigned at creation and never changes. It is accepted as the `lastStreamId`
     *      argument of Http2Session.goaway and appears in GOAWAY/RST_STREAM frames.
     *
     */
    readonly id: number;

    /**
     * @description queries whether the stream is closed
     *
     *      True when both directions have ended (END_STREAM from both peers), when close() was
     *      called, or when the stream was reset/destroyed. A closed stream refuses writes and
     *      its read() returns null (it throws instead when the stream was reset with an error).
     *
     */
    readonly closed: boolean;

    /**
     * @description queries whether the stream was forcibly destroyed
     *
     *      True after the session is destroyed or the stream was reset; a destroyed stream is
     *      also closed and reading it returns null or throws. A stream that ended normally is
     *      closed but not destroyed.
     *
     */
    readonly destroyed: boolean;

    /**
     * @description queries the headers received on this stream
     *
     *      A header map whose keys are the header names: on a client stream the response
     *      headers (available after the first read() or the `headers` event), on a server
     *      stream the request headers (also passed to the session `stream` event). Pseudo-
     *      headers keep their colon prefix (`:status`, `:method`, ...). The value is null
     *      before the header block arrives.
     *
     */
    readonly headers: FIBJS.HeaderMap | null;

    /**
     * @description sends the response headers to the peer (server stream)
     *
     *      headers is a plain object with header name-value pairs; when `:status` is missing it
     *      is sent as 200, and pseudo-headers are ordered before regular headers. Final
     *      response `:status` values must be 200-599 (otherwise `ERR_HTTP2_STATUS_INVALID`
     *      is thrown); informational 1xx blocks are sent with additionalHeaders() instead.
     *      Responses to HEAD requests and 204/205/304 responses end automatically: no DATA is
     *      sent, the stream emits `finish` once before `close`, and a later write() throws
     *      `ERR_STREAM_WRITE_AFTER_END`. respond()
     *      sends the response headers once per stream: a second call throws
     *      `ERR_HTTP2_HEADERS_SENT`, while a call on a closed/destroyed stream throws
     *      `Http2Stream: stream is closed.`. respond() is only available on server
     *      streams. If respond() is omitted, the first write()/end()/close() on a server
     *      stream sends an implicit `:status: 200` response. After respond() the body is
     *      written with write()/end() and finished with close(); additionalHeaders()
     *      sends informational 1xx headers before respond().
     *
     *      Example — answer every request and echo the path:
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
     *          serialNumber: 5,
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
     *          serialNumber: 6,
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
     *              stream.respond({ ':status': 200, 'x-echo': headers[':path'] });
     *              stream.write('ok:' + headers[':path']);
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/echo' });
     *      console.log(stream.read().toString()); // ok:/echo
     *      console.log(stream.headers['x-echo']); // /echo
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param headers an object containing header name-value pairs
     *
     */
    respond(headers?: FIBJS.HeaderMap): void;

    /**
     * @description sends informational (1xx) headers to the peer (server stream)
     *
     *      Must be called before respond() (otherwise throws
     *      `ERR_HTTP2_HEADERS_AFTER_RESPOND`); the fields are submitted as an informational
     *      HEADERS frame with a 100-199 `:status` (101 is rejected with
     *      `ERR_HTTP2_STATUS_101`; status values outside 100-199 throw
     *      `ERR_HTTP2_INVALID_INFO_STATUS`), typically `:status: 103` together with Link headers. On
     *      the client side each informational block is delivered as a `headers` event, and
     *      the following final response arrives as its own `headers` event and populates
     *      `stream.headers` with the final status. Only available on server streams.
     *
     *      @param headers an object containing header name-value pairs
     *
     */
    additionalHeaders(headers: FIBJS.HeaderMap): void;

    /**
     * @description sends trailing headers at the end of the stream
     *
     *      Call after respond()/write() (server response) or after write() (client request
     *      created with endStream:false). The trailer fields are queued and sent in a
     *      HEADERS frame with END_STREAM only after all previously written body DATA has
     *      been flushed (including flow-control blocked data); no more body writes are
     *      allowed after sendTrailers(). The receiving side emits the `trailers` event with
     *      them after the body data and before `end`/`finish`/`close`. There is no
     *      `waitForTrailers`/`wantTrailers` handshake. A second call throws
     *      `ERR_HTTP2_TRAILERS_ALREADY_SENT`; calling before respond() on a server stream
     *      throws `ERR_HTTP2_TRAILERS_NOT_READY`, and a closed/destroyed stream throws
     *      `ERR_HTTP2_INVALID_STREAM`. Pseudo-headers in trailers throw
     *      `ERR_HTTP2_INVALID_PSEUDOHEADER`.
     *
     *      Example — attach a checksum trailer to a response:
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
     *      const ctx = tls.createSecureContext({
     *          key: srvKey.privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200, 'content-type': 'text/plain' });
     *              stream.write('hello');
     *              stream.sendTrailers({ 'x-checksum': 'abc123' });
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      const trailers = [];
     *      stream.on('trailers', (headers) => trailers.push(headers));
     *      console.log(stream.readAll().toString()); // hello
     *      console.log(trailers[0]['x-checksum']); // abc123
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param headers an object containing trailing header name-value pairs
     *
     */
    sendTrailers(headers: FIBJS.HeaderMap): void;

    /**
     * @description sends an RST_STREAM frame to cancel the stream
     *
     *      code is an HTTP/2 error code (NGHTTP2_NO_ERROR, NGHTTP2_CANCEL, ...; see
     *      http2_constants). The stream ends immediately and is marked destroyed/closed:
     *      a peer read() throws `ERR_HTTP2_STREAM_ERROR` (Http2Stream: stream reset), and
     *      a local read() waiting when the reset is processed throws the same error.
     *      Throws when the stream is already destroyed.
     *
     *      Example — cancel a stream instead of answering it:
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
     *              stream.rstStream(http2.constants.NGHTTP2_CANCEL);
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/cancel' });
     *      try {
     *          stream.read();
     *      } catch (e) {
     *          console.log('read failed after RST_STREAM');
     *      }
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param code RST_STREAM error code, default is NGHTTP2_NO_ERROR (0)
     *
     */
    rstStream(code?: number): void;

    /**
     * @description emitted when a header block is received
     *
     *      On a client stream the argument contains the response headers once per stream,
     *      before the body; on a server stream it contains the request headers (also passed to
     *      the session `stream` event). Informational 1xx blocks are delivered here too when
     *      additionalHeaders() was used.
     *
     *      @param headers response headers object
     *
     */
    onheaders: ((headers: FIBJS.HeaderMap)=>void) | null;

    /**
     * @description emitted when a trailing header block is received
     *
     *      The argument contains the trailer fields sent with sendTrailers(). Note that when a
     *      server used additionalHeaders(), the final response block is delivered here as well
     *      (see additionalHeaders).
     *
     *      @param headers trailing headers object
     *
     */
    ontrailers: ((headers: FIBJS.HeaderMap)=>void) | null;

}


declare namespace Class_Http2Stream {
    const promises: FIBJS.GeneralObject;
}
