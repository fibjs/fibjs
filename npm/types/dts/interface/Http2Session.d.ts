/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Http2Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * @description an HTTP/2 session: a TLS connection shared by many concurrent streams with its settings and lifecycle
 *
 *  Http2Session represents a connection that has completed the HTTP/2 handshake
 * (SETTINGS exchange). It multiplexes independent Http2Stream objects and owns the
 * connection-level state: local and remote settings, flow-control windows, PING and
 * GOAWAY. Instances are created by fibjs, never by `new Http2Session()`.
 *
 *  Concepts:
 *
 *  - **Settings exchange**: each peer sends a SETTINGS frame with its limits (header table
 *    size, push, max concurrent streams, initial window size, max frame size, max header
 *    list size); `localSettings`/`remoteSettings` report the effective values of each side.
 *    connect() returns after the TLS/ALPN handshake; the peer's SETTINGS frame is processed
 *    asynchronously and reflected in `remoteSettings` once received (before that the values
 *    are protocol defaults). HttpClient waits for the peer SETTINGS with a bounded timeout
 *    before sending the first request on a new session.
 *  - **Flow control**: streams and the connection have independent receive windows; fibjs
 *    enlarges them automatically while data is consumed, so applications rarely manage
 *    windows or WINDOW_UPDATE frames explicitly.
 *  - **Lifecycle**: `close()` is graceful - it sends GOAWAY(NO_ERROR) with the last
 *    processed stream id, stops new requests, waits up to 5 seconds for active
 *    streams to finish, then closes the transport; `destroy()` is immediate - it
 *    aborts the transport and fails every stream (a blocked read returns null).
 *    Both are idempotent. `closed` becomes true on close(), on a received GOAWAY
 *    (or a sent GOAWAY after close()) or when the transport ends; `destroyed` is
 *    true after destroy() or a transport failure. `close` and `error` events are
 *    dispatched; `goaway` receives the peer's error code, last stream id and opaque
 *    data.
 *  - **Request dispatch**: on a server session, `stream` is emitted for every request with
 *    the request headers; on a client session, use `request()` to create streams.
 *  - **Limits**: `ping()` waits for the PING ACK and returns the round-trip time in
 *    milliseconds synchronously (up to 10 outstanding pings, 10s timeout with
 *    `ERR_HTTP2_PING_CANCEL`); peer PING frames emit the `ping` event. There is no
 *    settings callback, no `type`/`originSet`/`connecting` properties and server
 *    push is disabled (ENABLE_PUSH=0, PUSH_PROMISE is refused). Node-only members
 *    such as `pendingSettingsAck`, `state`, `goawayCode`/`goawayLastStreamID`,
 *    `altsvc`/`origin`, `setNextStreamID()`, `setLocalWindowSize()` and
 *    `setTimeout()` are not exposed, and `request()` on a session that received a
 *    GOAWAY or was closed throws `ERR_HTTP2_INVALID_SESSION` (Node uses
 *    `ERR_HTTP2_GOAWAY_SESSION`). Both client and server require TLS ALPN `h2`.
 *
 *  Obtained from:
 *  - `http2.connect(authority, options)` — the client session of a new connection;
 *  - the `session` event of Http2Server — the server session of an accepted connection.
 *
 *  Example 1 — a client session: properties, one request, and close:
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
 *          stream.write('session demo');
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  console.log(session.closed, session.destroyed); // false false
 *  console.log(session.alpnProtocol); // h2
 *
 *  const stream = session.request({ ':method': 'GET', ':path': '/' });
 *  console.log(stream.read().toString()); // session demo
 *
 *  session.close();
 *  console.log(session.closed); // true
 *  server.stop();
 *  ```
 *
 *  Example 2 — a server session serves two requests over one connection:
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
 *  let connections = 0;
 *  const server = new http2.Server(ctx, 0, function () { });
 *  server.on('session', (session) => {
 *      connections += 1;
 *      session.on('stream', (stream, headers) => {
 *          stream.respond({ ':status': 200 });
 *          stream.write('request ' + headers[':path']);
 *          stream.close();
 *      });
 *  });
 *  server.start();
 *
 *  const session = http2.connect('https://localhost:' + server.socket.localPort, {
 *      rejectUnauthorized: false, rejectUnverified: false
 *  });
 *  const one = session.request({ ':method': 'GET', ':path': '/one' });
 *  const two = session.request({ ':method': 'GET', ':path': '/two' });
 *  console.log(one.read().toString()); // request /one
 *  console.log(two.read().toString()); // request /two
 *  console.log('connections:', connections); // connections: 1
 *
 *  session.close();
 *  server.stop();
 *  ```
 *
 */
declare class Class_Http2Session extends Class_EventEmitter {
    /**
     * @description queries the effective settings advertised by the remote peer
     *
     *      Returns a new object with headerTableSize, enablePush, maxConcurrentStreams,
     *      initialWindowSize, maxFrameSize, maxHeaderListSize and enableConnectProtocol. The values describe the
     *      limits the peer asked this session to respect. Before the peer's SETTINGS frame has
     *      been processed they can still be protocol defaults (maxConcurrentStreams
     *      4294967295, initialWindowSize 65535, maxFrameSize 16384); after a round trip they
     *      reflect the exchange. Throws `ERR_HTTP2_INVALID_SESSION` when the session is
     *      destroyed.
     *
     */
    readonly remoteSettings: {
        headerTableSize: number;
        enablePush: boolean;
        maxConcurrentStreams: number;
        initialWindowSize: number;
        maxFrameSize: number;
        maxHeaderListSize: number;
        enableConnectProtocol: boolean;
    };

    /**
     * @description queries the settings this session advertises to the peer
     *
     *      Returns a new object with headerTableSize, enablePush, maxConcurrentStreams,
     *      initialWindowSize, maxFrameSize, maxHeaderListSize and enableConnectProtocol. A new session advertises
     *      maxConcurrentStreams 100 and initialWindowSize 1 MiB in its initial SETTINGS frame;
     *      the values become visible here after the peer acknowledges them, and settings()
     *      updates them. Throws `ERR_HTTP2_INVALID_SESSION` when the session is destroyed.
     *
     */
    readonly localSettings: {
        headerTableSize: number;
        enablePush: boolean;
        maxConcurrentStreams: number;
        initialWindowSize: number;
        maxFrameSize: number;
        maxHeaderListSize: number;
        enableConnectProtocol: boolean;
    };

    /**
     * @description queries whether the session has been destroyed
     *
     *      True after destroy() or a transport failure; a destroyed session is also closed and
     *      every stream on it is destroyed. Reads on such streams return null (or throw when
     *      they were reset) and new requests are refused.
     *
     */
    readonly destroyed: boolean;

    /**
     * @description queries whether the session is closed
     *
     *      True after close(), after a GOAWAY frame has been sent or received, or when the
     *      transport ended; `destroyed` implies `closed`. A closed session accepts no new
     *      request() calls; streams that are still open can keep receiving data until the peer
     *      finishes them.
     *
     */
    readonly closed: boolean;

    /**
     * @description queries the ALPN protocol negotiated by the underlying TLS connection
     *
     *      Returns 'h2' when the TLS handshake negotiated HTTP/2 (the normal case) and
     *      undefined when no ALPN protocol was agreed, for example when the server
     *      SecureContext has no `alpnProtocols`. fibjs creates HTTP/2 sessions over TLS only,
     *      so this is 'h2' or undefined, never 'h2c'.
     *
     */
    readonly alpnProtocol: string | undefined;

    /**
     * @description queries the underlying transport of the session
     *
     *      Returns the TLSSocket of the connection (a Stream), stable for the life of the
     *      session. The socket can be used to inspect the peer or to abort() the connection,
     *      which closes the session and all its streams (the session then reports `closed`).
     *
     */
    readonly socket: Class_Stream;

    /**
     * @description creates a new stream and sends a request (client session only)
     *
     *      headers is a plain object with the request headers. The pseudo-headers `:method`
     *      (default GET), `:path` (default /), `:scheme` (default https) and `:authority`
     *      (default the connect target) are filled in when missing and sent before the regular
     *      headers. When a regular `host` header is present and `:authority` is omitted, the
     *      `host` header is sent unchanged as the authority fallback and no default
     *      `:authority` is added. A standard CONNECT request (`:method: CONNECT` without
     *      `:protocol`) requires an explicit `:authority` and forbids `:scheme` and `:path`,
     *      reporting `ERR_HTTP2_CONNECT_AUTHORITY`, `ERR_HTTP2_CONNECT_SCHEME` and
     *      `ERR_HTTP2_CONNECT_PATH`; extended CONNECT requests carry `:protocol` alongside
     *      the regular pseudo-headers and require the peer to enable the
     *      enableConnectProtocol setting.
     *
     *      options is a Http2RequestOptions record; only endStream is read:
     *      ```JavaScript
     *      // fragment: options object
     *      ({
     *          "endStream": true // send the request headers with END_STREAM (no body);
     *                            // default true for GET/HEAD/DELETE, false for other methods
     *      })
     *      ```
     *
     *      With `endStream` true the returned stream has no request body to write; with false
     *      the body must be sent with write()/end(). Use end() to half-close the request
     *      body while keeping the response read side open; close() on a client stream before
     *      the response finishes cancels the stream. Regular header names are normalized to
     *      lowercase, pseudo-headers are ordered before regular headers, and connection-
     *      specific headers (connection, keep-alive, proxy-connection, transfer-encoding,
     *      upgrade, http2-settings) are rejected; `te` is accepted only with the exact
     *      value `trailers`. Throws when called on a server session or on a closed/destroyed
     *      session.
     *
     *      Example — a request with custom headers:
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
     *              stream.respond({ ':status': 200, 'content-type': 'text/plain' });
     *              stream.write(headers['x-token'] + ' ' + headers[':path']);
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({
     *          ':method': 'GET', ':path': '/headers', 'x-token': 'abc'
     *      });
     *      console.log(stream.read().toString()); // abc /headers
     *      console.log(stream.headers[':status']); // 200
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param headers an object containing the request headers; missing pseudo-headers are filled in
     *      @param options optional stream creation options; only endStream is used
     *      @return the Http2Stream of the new request
     *
     */
    request(headers: FIBJS.HeaderMap, options?: {
        endStream?: boolean;
    }): Class_Http2Stream;

    /**
     * @description sends a GOAWAY frame to the peer
     *
     *      code is an HTTP/2 error code (0 = NGHTTP2_NO_ERROR; see http2_constants) and
     *      lastStreamId the last stream initiated by the peer this side will process.
     *      When lastStreamId is omitted or <= 0 the most recently processed stream id is
     *      used, and a value larger than that (or of the wrong side's parity) is clamped to
     *      the most recently processed stream id. The frame is queued and flushed; new
     *      request() calls are rejected after
     *      `goaway()`, while `closed` stays false until close(), destroy(), a received
     *      GOAWAY or transport end. The `goaway` event is dispatched with the peer's
     *      error code, last stream id and opaque data whenever a GOAWAY frame is received.
     *      Throws when the session is destroyed.
     *
     *      @param code HTTP/2 error code, default is NGHTTP2_NO_ERROR (0)
     *      @param lastStreamId the last peer-initiated stream ID processed, 0 uses the last processed id
     *
     */
    goaway(code?: number, lastStreamId?: number): void;

    /**
     * @description sends a GOAWAY frame with optional debug data
     *
     *      Like goaway(code, lastStreamId), with opaqueData copied into the GOAWAY frame
     *      and delivered as the third argument of the peer's `goaway` event.
     *
     *      @param code HTTP/2 error code
     *      @param lastStreamId the last peer-initiated stream ID processed
     *      @param opaqueData diagnostic data carried by the GOAWAY frame
     *
     */
    goaway(code: number, lastStreamId: number, opaqueData: Class_Buffer | ArrayBufferView | ArrayBufferLike): void;

    /**
     * @description sends a PING frame and waits for the ACK
     *
     *      The PING is submitted and written, and the call waits for the matching ACK.
     *      It returns the measured round-trip time in milliseconds. At most 10 pings may
     *      be outstanding; a timeout of 10 seconds fails with `ERR_HTTP2_PING_CANCEL`.
     *      Peer PING frames emit the `ping` event with an 8-byte payload Buffer and are
     *      acknowledged automatically. Throws when the session is closed/destroyed.
     *
     *      @return round-trip time in milliseconds
     *
     */
    ping(): number;

    ping(callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description sends a PING frame and waits for the ACK
     *
     *      The PING is submitted and written, and the call waits for the matching ACK.
     *      It returns the measured round-trip time in milliseconds. At most 10 pings may
     *      be outstanding; a timeout of 10 seconds fails with `ERR_HTTP2_PING_CANCEL`.
     *      Peer PING frames emit the `ping` event with an 8-byte payload Buffer and are
     *      acknowledged automatically. Throws when the session is closed/destroyed.
     *
     *      @return round-trip time in milliseconds
     *
     */
    pingSync(): number;

    /**
     * @description sends a PING frame and waits for the ACK
     *
     *      The PING is submitted and written, and the call waits for the matching ACK.
     *      It returns the measured round-trip time in milliseconds. At most 10 pings may
     *      be outstanding; a timeout of 10 seconds fails with `ERR_HTTP2_PING_CANCEL`.
     *      Peer PING frames emit the `ping` event with an 8-byte payload Buffer and are
     *      acknowledged automatically. Throws when the session is closed/destroyed.
     *
     *      @return round-trip time in milliseconds
     *
     */
    pingAsync(): Promise<number>;

    /**
     * @description updates the settings this session advertises to the peer
     *
     *      settings is a Http2Settings record carrying headerTableSize, enablePush,
     *      maxConcurrentStreams, initialWindowSize, maxFrameSize, maxHeaderListSize and
     *      enableConnectProtocol; an
     *      absent field keeps the current value. A
     *      SETTINGS frame with the given values is submitted and flushed asynchronously, and
     *      the peer applies them after acknowledging the frame. A session accepts at most
     *      10 unacknowledged SETTINGS frames; exceeding the limit destroys the session
     *      with `ERR_HTTP2_MAX_PENDING_SETTINGS_ACK`. After the session is destroyed this
     *      method throws `ERR_HTTP2_INVALID_SESSION`, and invalid setting values throw.
     *
     *      Example — tune the session and ping the peer:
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
     *      session.settings({ maxConcurrentStreams: 50, initialWindowSize: 1 << 20 });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // ok
     *      console.log(session.ping()); // measured round-trip time in milliseconds
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      Invalid values throw a RangeError with code `ERR_HTTP2_INVALID_SETTINGS`:
     *      headerTableSize, maxConcurrentStreams and maxHeaderListSize must be non-negative,
     *      initialWindowSize must be non-negative, maxFrameSize must be between 16384 and
     *      16777215, and enablePush must be a boolean or the integer 0/1.
     *      enableConnectProtocol enables the extended CONNECT protocol when true.
     *
     *      @param settings the Http2Settings record to submit
     *
     */
    settings(settings: {
        headerTableSize?: number;
        enablePush?: number | boolean;
        maxConcurrentStreams?: number;
        initialWindowSize?: number;
        maxFrameSize?: number;
        maxHeaderListSize?: number;
        enableConnectProtocol?: boolean;
    }): void;

    /**
     * @description gracefully closes the session
     *
     *      Sends GOAWAY(NO_ERROR) with the last processed stream id, stops creating new
     *      streams, waits up to 5 seconds for active streams to complete while draining
     *      output, then closes the transport and sets `closed`. A `close` event is emitted
     *      once at teardown. Streams accepted by the peer before the GOAWAY may still
     *      finish; streams beyond the peer's `lastStreamId` fail with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`). If the
     *      transport is torn down before a waiting read
     *      completes, blocked reads end with null (EOF) rather than a read error;
     *      RST_STREAM and protocol errors are reported on the stream's read/error path.
     *      Calling close() on an already closing session is a no-op; the method can be
     *      awaited.
     *
     *      See Example 1 of Http2Session for the full client lifecycle.
     *
     */
    close(): void;

    close(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description gracefully closes the session
     *
     *      Sends GOAWAY(NO_ERROR) with the last processed stream id, stops creating new
     *      streams, waits up to 5 seconds for active streams to complete while draining
     *      output, then closes the transport and sets `closed`. A `close` event is emitted
     *      once at teardown. Streams accepted by the peer before the GOAWAY may still
     *      finish; streams beyond the peer's `lastStreamId` fail with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`). If the
     *      transport is torn down before a waiting read
     *      completes, blocked reads end with null (EOF) rather than a read error;
     *      RST_STREAM and protocol errors are reported on the stream's read/error path.
     *      Calling close() on an already closing session is a no-op; the method can be
     *      awaited.
     *
     *      See Example 1 of Http2Session for the full client lifecycle.
     *
     */
    closeSync(): void;

    /**
     * @description gracefully closes the session
     *
     *      Sends GOAWAY(NO_ERROR) with the last processed stream id, stops creating new
     *      streams, waits up to 5 seconds for active streams to complete while draining
     *      output, then closes the transport and sets `closed`. A `close` event is emitted
     *      once at teardown. Streams accepted by the peer before the GOAWAY may still
     *      finish; streams beyond the peer's `lastStreamId` fail with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`). If the
     *      transport is torn down before a waiting read
     *      completes, blocked reads end with null (EOF) rather than a read error;
     *      RST_STREAM and protocol errors are reported on the stream's read/error path.
     *      Calling close() on an already closing session is a no-op; the method can be
     *      awaited.
     *
     *      See Example 1 of Http2Session for the full client lifecycle.
     *
     */
    closeAsync(): Promise<void>;

    /**
     * @description immediately destroys the session and all its streams
     *
     *      Aborts the underlying transport, destroys every Http2Stream (a blocked read()
     *      returns null) and sets both `destroyed` and `closed`. Unlike close(), no GOAWAY is
     *      sent and no pending data is flushed. Calling it again is a no-op.
     *
     *      Example — destroy a session with a request in flight:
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
     *          // the request is deliberately left unanswered
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/never' });
     *      session.destroy();
     *      console.log(stream.read()); // null
     *      console.log(stream.destroyed, session.destroyed); // true true
     *
     *      server.stop();
     *      ```
     *
     */
    destroy(): void;

    /**
     * @description emitted for every request on a server session
     *
     *      The listener receives the newly created Http2Stream and the request headers object
     *      (`:method`, `:path`, ...). Register the listener synchronously inside the server
     *      `session` event: the server emits `session` before it starts reading, and a stream
     *      that arrives before registration would not be delivered. Client sessions do not emit
     *      this event; use request() there.
     *
     *      @param stream the newly created Http2Stream
     *      @param headers request headers object
     *
     */
    on(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    once(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    off(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    addListener(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    removeListener(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    addEventListener(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    prependOnceListener(event: "stream", listener: (stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void): this;

    /**
     * @description emitted for every request on a server session
     *
     *      The listener receives the newly created Http2Stream and the request headers object
     *      (`:method`, `:path`, ...). Register the listener synchronously inside the server
     *      `session` event: the server emits `session` before it starts reading, and a stream
     *      that arrives before registration would not be delivered. Client sessions do not emit
     *      this event; use request() there.
     *
     *      @param stream the newly created Http2Stream
     *      @param headers request headers object
     *
     */
    onstream: ((stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void) | null;

    /**
     * @description emitted when the session receives a GOAWAY frame
     *
     *      The listener receives the peer's HTTP/2 error code, the last stream id the
     *      peer processed, and a Buffer with any opaque debug data (or null when empty).
     *      Client-side streams with an id greater than lastStreamId are failed with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`); valid
     *      in-flight streams may still finish. A non-zero error code makes the session fail
     *      after this event.
     *
     *      @param code HTTP/2 error code of the GOAWAY frame
     *      @param lastStreamId last stream id the peer processed
     *      @param opaqueData optional opaque debug data Buffer
     *
     */
    on(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    once(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    off(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    addListener(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    removeListener(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    addEventListener(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    prependOnceListener(event: "goaway", listener: (code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void): this;

    /**
     * @description emitted when the session receives a GOAWAY frame
     *
     *      The listener receives the peer's HTTP/2 error code, the last stream id the
     *      peer processed, and a Buffer with any opaque debug data (or null when empty).
     *      Client-side streams with an id greater than lastStreamId are failed with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`); valid
     *      in-flight streams may still finish. A non-zero error code makes the session fail
     *      after this event.
     *
     *      @param code HTTP/2 error code of the GOAWAY frame
     *      @param lastStreamId last stream id the peer processed
     *      @param opaqueData optional opaque debug data Buffer
     *
     */
    ongoaway: ((code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void) | null;

    /**
     * @description emitted when an error occurs on the session
     *
     *      Dispatched before the `close` event when the transport fails, the peer
     *      sends a GOAWAY with a non-zero error code, or nghttp2 reports a protocol
     *      error. A listener must be registered to observe it.
     *
     *      @param err error object
     *
     */
    on(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    once(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    off(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    addListener(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    removeListener(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    addEventListener(event: "error", listener: (err: FIBJS.GeneralObject)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "error", listener: (err: FIBJS.GeneralObject)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    prependOnceListener(event: "error", listener: (err: FIBJS.GeneralObject)=>void): this;

    /**
     * @description emitted when an error occurs on the session
     *
     *      Dispatched before the `close` event when the transport fails, the peer
     *      sends a GOAWAY with a non-zero error code, or nghttp2 reports a protocol
     *      error. A listener must be registered to observe it.
     *
     *      @param err error object
     *
     */
    onerror: ((err: FIBJS.GeneralObject)=>void) | null;

    /**
     * @description emitted when the session has fully closed
     *
     *      Emitted once after the transport is aborted/closed and all streams have been
     *      notified, including normal close(), destroy() and transport failure.
     *
     */
    on(event: "close", listener: ()=>void): this;

    once(event: "close", listener: ()=>void): this;

    off(event: "close", listener: ()=>void): this;

    addListener(event: "close", listener: ()=>void): this;

    removeListener(event: "close", listener: ()=>void): this;

    addEventListener(event: "close", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "close", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "close", listener: ()=>void): this;

    prependOnceListener(event: "close", listener: ()=>void): this;

    /**
     * @description emitted when the session has fully closed
     *
     *      Emitted once after the transport is aborted/closed and all streams have been
     *      notified, including normal close(), destroy() and transport failure.
     *
     */
    onclose: (()=>void) | null;

    on(ev: any, func: (...args: any[])=>void): this;

    on(map: FIBJS.EventMap): this;

    once(ev: any, func: (...args: any[])=>void): this;

    once(map: FIBJS.EventMap): this;

    off(ev: any, func: (...args: any[])=>void): this;

    off(ev: any): this;

    off(map: FIBJS.EventMap): this;

    addListener(ev: any, func: (...args: any[])=>void): this;

    addListener(map: FIBJS.EventMap): this;

    removeListener(ev: any, func: (...args: any[])=>void): this;

    removeListener(ev: any): this;

    removeListener(map: FIBJS.EventMap): this;

    addEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(ev: any, func: (...args: any[])=>void): this;

    prependListener(map: FIBJS.EventMap): this;

    prependOnceListener(ev: any, func: (...args: any[])=>void): this;

    prependOnceListener(map: FIBJS.EventMap): this;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Http2Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * The promise variant of the Http2Session class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_Http2SessionPromise extends Class_EventEmitter {
    /**
     * @description queries the effective settings advertised by the remote peer
     *
     *      Returns a new object with headerTableSize, enablePush, maxConcurrentStreams,
     *      initialWindowSize, maxFrameSize, maxHeaderListSize and enableConnectProtocol. The values describe the
     *      limits the peer asked this session to respect. Before the peer's SETTINGS frame has
     *      been processed they can still be protocol defaults (maxConcurrentStreams
     *      4294967295, initialWindowSize 65535, maxFrameSize 16384); after a round trip they
     *      reflect the exchange. Throws `ERR_HTTP2_INVALID_SESSION` when the session is
     *      destroyed.
     *
     */
    readonly remoteSettings: {
        headerTableSize: number;
        enablePush: boolean;
        maxConcurrentStreams: number;
        initialWindowSize: number;
        maxFrameSize: number;
        maxHeaderListSize: number;
        enableConnectProtocol: boolean;
    };

    /**
     * @description queries the settings this session advertises to the peer
     *
     *      Returns a new object with headerTableSize, enablePush, maxConcurrentStreams,
     *      initialWindowSize, maxFrameSize, maxHeaderListSize and enableConnectProtocol. A new session advertises
     *      maxConcurrentStreams 100 and initialWindowSize 1 MiB in its initial SETTINGS frame;
     *      the values become visible here after the peer acknowledges them, and settings()
     *      updates them. Throws `ERR_HTTP2_INVALID_SESSION` when the session is destroyed.
     *
     */
    readonly localSettings: {
        headerTableSize: number;
        enablePush: boolean;
        maxConcurrentStreams: number;
        initialWindowSize: number;
        maxFrameSize: number;
        maxHeaderListSize: number;
        enableConnectProtocol: boolean;
    };

    /**
     * @description queries whether the session has been destroyed
     *
     *      True after destroy() or a transport failure; a destroyed session is also closed and
     *      every stream on it is destroyed. Reads on such streams return null (or throw when
     *      they were reset) and new requests are refused.
     *
     */
    readonly destroyed: boolean;

    /**
     * @description queries whether the session is closed
     *
     *      True after close(), after a GOAWAY frame has been sent or received, or when the
     *      transport ended; `destroyed` implies `closed`. A closed session accepts no new
     *      request() calls; streams that are still open can keep receiving data until the peer
     *      finishes them.
     *
     */
    readonly closed: boolean;

    /**
     * @description queries the ALPN protocol negotiated by the underlying TLS connection
     *
     *      Returns 'h2' when the TLS handshake negotiated HTTP/2 (the normal case) and
     *      undefined when no ALPN protocol was agreed, for example when the server
     *      SecureContext has no `alpnProtocols`. fibjs creates HTTP/2 sessions over TLS only,
     *      so this is 'h2' or undefined, never 'h2c'.
     *
     */
    readonly alpnProtocol: string | undefined;

    /**
     * @description queries the underlying transport of the session
     *
     *      Returns the TLSSocket of the connection (a Stream), stable for the life of the
     *      session. The socket can be used to inspect the peer or to abort() the connection,
     *      which closes the session and all its streams (the session then reports `closed`).
     *
     */
    readonly socket: Class_StreamPromise;

    /**
     * @description creates a new stream and sends a request (client session only)
     *
     *      headers is a plain object with the request headers. The pseudo-headers `:method`
     *      (default GET), `:path` (default /), `:scheme` (default https) and `:authority`
     *      (default the connect target) are filled in when missing and sent before the regular
     *      headers. When a regular `host` header is present and `:authority` is omitted, the
     *      `host` header is sent unchanged as the authority fallback and no default
     *      `:authority` is added. A standard CONNECT request (`:method: CONNECT` without
     *      `:protocol`) requires an explicit `:authority` and forbids `:scheme` and `:path`,
     *      reporting `ERR_HTTP2_CONNECT_AUTHORITY`, `ERR_HTTP2_CONNECT_SCHEME` and
     *      `ERR_HTTP2_CONNECT_PATH`; extended CONNECT requests carry `:protocol` alongside
     *      the regular pseudo-headers and require the peer to enable the
     *      enableConnectProtocol setting.
     *
     *      options is a Http2RequestOptions record; only endStream is read:
     *      ```JavaScript
     *      // fragment: options object
     *      ({
     *          "endStream": true // send the request headers with END_STREAM (no body);
     *                            // default true for GET/HEAD/DELETE, false for other methods
     *      })
     *      ```
     *
     *      With `endStream` true the returned stream has no request body to write; with false
     *      the body must be sent with write()/end(). Use end() to half-close the request
     *      body while keeping the response read side open; close() on a client stream before
     *      the response finishes cancels the stream. Regular header names are normalized to
     *      lowercase, pseudo-headers are ordered before regular headers, and connection-
     *      specific headers (connection, keep-alive, proxy-connection, transfer-encoding,
     *      upgrade, http2-settings) are rejected; `te` is accepted only with the exact
     *      value `trailers`. Throws when called on a server session or on a closed/destroyed
     *      session.
     *
     *      Example — a request with custom headers:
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
     *              stream.respond({ ':status': 200, 'content-type': 'text/plain' });
     *              stream.write(headers['x-token'] + ' ' + headers[':path']);
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({
     *          ':method': 'GET', ':path': '/headers', 'x-token': 'abc'
     *      });
     *      console.log(stream.read().toString()); // abc /headers
     *      console.log(stream.headers[':status']); // 200
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      @param headers an object containing the request headers; missing pseudo-headers are filled in
     *      @param options optional stream creation options; only endStream is used
     *      @return the Http2Stream of the new request
     *
     */
    request(headers: FIBJS.HeaderMap, options?: {
        endStream?: boolean;
    }): Class_Http2Stream;

    /**
     * @description sends a GOAWAY frame to the peer
     *
     *      code is an HTTP/2 error code (0 = NGHTTP2_NO_ERROR; see http2_constants) and
     *      lastStreamId the last stream initiated by the peer this side will process.
     *      When lastStreamId is omitted or <= 0 the most recently processed stream id is
     *      used, and a value larger than that (or of the wrong side's parity) is clamped to
     *      the most recently processed stream id. The frame is queued and flushed; new
     *      request() calls are rejected after
     *      `goaway()`, while `closed` stays false until close(), destroy(), a received
     *      GOAWAY or transport end. The `goaway` event is dispatched with the peer's
     *      error code, last stream id and opaque data whenever a GOAWAY frame is received.
     *      Throws when the session is destroyed.
     *
     *      @param code HTTP/2 error code, default is NGHTTP2_NO_ERROR (0)
     *      @param lastStreamId the last peer-initiated stream ID processed, 0 uses the last processed id
     *
     */
    goaway(code?: number, lastStreamId?: number): void;

    /**
     * @description sends a GOAWAY frame with optional debug data
     *
     *      Like goaway(code, lastStreamId), with opaqueData copied into the GOAWAY frame
     *      and delivered as the third argument of the peer's `goaway` event.
     *
     *      @param code HTTP/2 error code
     *      @param lastStreamId the last peer-initiated stream ID processed
     *      @param opaqueData diagnostic data carried by the GOAWAY frame
     *
     */
    goaway(code: number, lastStreamId: number, opaqueData: Class_Buffer | ArrayBufferView | ArrayBufferLike): void;

    /**
     * @description sends a PING frame and waits for the ACK
     *
     *      The PING is submitted and written, and the call waits for the matching ACK.
     *      It returns the measured round-trip time in milliseconds. At most 10 pings may
     *      be outstanding; a timeout of 10 seconds fails with `ERR_HTTP2_PING_CANCEL`.
     *      Peer PING frames emit the `ping` event with an 8-byte payload Buffer and are
     *      acknowledged automatically. Throws when the session is closed/destroyed.
     *
     *      @return round-trip time in milliseconds
     *
     */
    ping(): Promise<number>;

    /**
     * @description sends a PING frame and waits for the ACK
     *
     *      The PING is submitted and written, and the call waits for the matching ACK.
     *      It returns the measured round-trip time in milliseconds. At most 10 pings may
     *      be outstanding; a timeout of 10 seconds fails with `ERR_HTTP2_PING_CANCEL`.
     *      Peer PING frames emit the `ping` event with an 8-byte payload Buffer and are
     *      acknowledged automatically. Throws when the session is closed/destroyed.
     *
     *      @return round-trip time in milliseconds
     *
     */
    pingSync(): number;

    /**
     * @description sends a PING frame and waits for the ACK
     *
     *      The PING is submitted and written, and the call waits for the matching ACK.
     *      It returns the measured round-trip time in milliseconds. At most 10 pings may
     *      be outstanding; a timeout of 10 seconds fails with `ERR_HTTP2_PING_CANCEL`.
     *      Peer PING frames emit the `ping` event with an 8-byte payload Buffer and are
     *      acknowledged automatically. Throws when the session is closed/destroyed.
     *
     *      @return round-trip time in milliseconds
     *
     */
    pingAsync(): Promise<number>;

    /**
     * @description updates the settings this session advertises to the peer
     *
     *      settings is a Http2Settings record carrying headerTableSize, enablePush,
     *      maxConcurrentStreams, initialWindowSize, maxFrameSize, maxHeaderListSize and
     *      enableConnectProtocol; an
     *      absent field keeps the current value. A
     *      SETTINGS frame with the given values is submitted and flushed asynchronously, and
     *      the peer applies them after acknowledging the frame. A session accepts at most
     *      10 unacknowledged SETTINGS frames; exceeding the limit destroys the session
     *      with `ERR_HTTP2_MAX_PENDING_SETTINGS_ACK`. After the session is destroyed this
     *      method throws `ERR_HTTP2_INVALID_SESSION`, and invalid setting values throw.
     *
     *      Example — tune the session and ping the peer:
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
     *      session.settings({ maxConcurrentStreams: 50, initialWindowSize: 1 << 20 });
     *      const stream = session.request({ ':method': 'GET', ':path': '/' });
     *      console.log(stream.read().toString()); // ok
     *      console.log(session.ping()); // measured round-trip time in milliseconds
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      Invalid values throw a RangeError with code `ERR_HTTP2_INVALID_SETTINGS`:
     *      headerTableSize, maxConcurrentStreams and maxHeaderListSize must be non-negative,
     *      initialWindowSize must be non-negative, maxFrameSize must be between 16384 and
     *      16777215, and enablePush must be a boolean or the integer 0/1.
     *      enableConnectProtocol enables the extended CONNECT protocol when true.
     *
     *      @param settings the Http2Settings record to submit
     *
     */
    settings(settings: {
        headerTableSize?: number;
        enablePush?: number | boolean;
        maxConcurrentStreams?: number;
        initialWindowSize?: number;
        maxFrameSize?: number;
        maxHeaderListSize?: number;
        enableConnectProtocol?: boolean;
    }): void;

    /**
     * @description gracefully closes the session
     *
     *      Sends GOAWAY(NO_ERROR) with the last processed stream id, stops creating new
     *      streams, waits up to 5 seconds for active streams to complete while draining
     *      output, then closes the transport and sets `closed`. A `close` event is emitted
     *      once at teardown. Streams accepted by the peer before the GOAWAY may still
     *      finish; streams beyond the peer's `lastStreamId` fail with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`). If the
     *      transport is torn down before a waiting read
     *      completes, blocked reads end with null (EOF) rather than a read error;
     *      RST_STREAM and protocol errors are reported on the stream's read/error path.
     *      Calling close() on an already closing session is a no-op; the method can be
     *      awaited.
     *
     *      See Example 1 of Http2Session for the full client lifecycle.
     *
     */
    close(): Promise<void>;

    /**
     * @description gracefully closes the session
     *
     *      Sends GOAWAY(NO_ERROR) with the last processed stream id, stops creating new
     *      streams, waits up to 5 seconds for active streams to complete while draining
     *      output, then closes the transport and sets `closed`. A `close` event is emitted
     *      once at teardown. Streams accepted by the peer before the GOAWAY may still
     *      finish; streams beyond the peer's `lastStreamId` fail with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`). If the
     *      transport is torn down before a waiting read
     *      completes, blocked reads end with null (EOF) rather than a read error;
     *      RST_STREAM and protocol errors are reported on the stream's read/error path.
     *      Calling close() on an already closing session is a no-op; the method can be
     *      awaited.
     *
     *      See Example 1 of Http2Session for the full client lifecycle.
     *
     */
    closeSync(): void;

    /**
     * @description gracefully closes the session
     *
     *      Sends GOAWAY(NO_ERROR) with the last processed stream id, stops creating new
     *      streams, waits up to 5 seconds for active streams to complete while draining
     *      output, then closes the transport and sets `closed`. A `close` event is emitted
     *      once at teardown. Streams accepted by the peer before the GOAWAY may still
     *      finish; streams beyond the peer's `lastStreamId` fail with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`). If the
     *      transport is torn down before a waiting read
     *      completes, blocked reads end with null (EOF) rather than a read error;
     *      RST_STREAM and protocol errors are reported on the stream's read/error path.
     *      Calling close() on an already closing session is a no-op; the method can be
     *      awaited.
     *
     *      See Example 1 of Http2Session for the full client lifecycle.
     *
     */
    closeAsync(): Promise<void>;

    /**
     * @description immediately destroys the session and all its streams
     *
     *      Aborts the underlying transport, destroys every Http2Stream (a blocked read()
     *      returns null) and sets both `destroyed` and `closed`. Unlike close(), no GOAWAY is
     *      sent and no pending data is flushed. Calling it again is a no-op.
     *
     *      Example — destroy a session with a request in flight:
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
     *          // the request is deliberately left unanswered
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/never' });
     *      session.destroy();
     *      console.log(stream.read()); // null
     *      console.log(stream.destroyed, session.destroyed); // true true
     *
     *      server.stop();
     *      ```
     *
     */
    destroy(): void;

    /**
     * @description emitted for every request on a server session
     *
     *      The listener receives the newly created Http2Stream and the request headers object
     *      (`:method`, `:path`, ...). Register the listener synchronously inside the server
     *      `session` event: the server emits `session` before it starts reading, and a stream
     *      that arrives before registration would not be delivered. Client sessions do not emit
     *      this event; use request() there.
     *
     *      @param stream the newly created Http2Stream
     *      @param headers request headers object
     *
     */
    onstream: ((stream: Class_Http2Stream, headers: FIBJS.HeaderMap)=>void) | null;

    /**
     * @description emitted when the session receives a GOAWAY frame
     *
     *      The listener receives the peer's HTTP/2 error code, the last stream id the
     *      peer processed, and a Buffer with any opaque debug data (or null when empty).
     *      Client-side streams with an id greater than lastStreamId are failed with
     *      `ERR_HTTP2_STREAM_ERROR` (message includes `NGHTTP2_REFUSED_STREAM`); valid
     *      in-flight streams may still finish. A non-zero error code makes the session fail
     *      after this event.
     *
     *      @param code HTTP/2 error code of the GOAWAY frame
     *      @param lastStreamId last stream id the peer processed
     *      @param opaqueData optional opaque debug data Buffer
     *
     */
    ongoaway: ((code: number, lastStreamId: number, opaqueData: Class_Buffer)=>void) | null;

    /**
     * @description emitted when an error occurs on the session
     *
     *      Dispatched before the `close` event when the transport fails, the peer
     *      sends a GOAWAY with a non-zero error code, or nghttp2 reports a protocol
     *      error. A listener must be registered to observe it.
     *
     *      @param err error object
     *
     */
    onerror: ((err: FIBJS.GeneralObject)=>void) | null;

    /**
     * @description emitted when the session has fully closed
     *
     *      Emitted once after the transport is aborted/closed and all streams have been
     *      notified, including normal close(), destroy() and transport failure.
     *
     */
    onclose: (()=>void) | null;

}


declare namespace Class_Http2Session {
    const promises: FIBJS.GeneralObject;
}
