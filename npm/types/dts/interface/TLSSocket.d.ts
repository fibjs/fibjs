/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/X509Certificate.d.ts" />
/**
 * @description An encrypted stream endpoint: the TLS counterpart of a Socket, reading and writing through an established TLS session
 *
 *  A TLSSocket wraps an underlying transport stream (normally a net.Socket) and encrypts both
 *  directions. It extends Stream, not Socket, so it uses read/write/close and the stream events
 *  instead of recv/send/family/bind/listen, while the address helpers are forwarded to the
 *  underlying socket. It plays two roles:
 *
 *  - **client**: tls.connect(...) returns one, or create it explicitly and call connect();
 *  - **server**: TLSServer and TLSHandler create one per connection and call accept() on it before
 *    invoking the handler with it.
 *
 *  Concepts:
 *
 *  - **Handshake**: connect and accept perform the TLS handshake before returning (or before the
 *    'connect' event in the listener form). The server_name argument of connect is both the SNI
 *    value and the certificate verification name; DNS names are checked against SANs and the
 *    subject CN, IP literals skip SNI and check IP SANs, and an empty name omits SNI and hostname
 *    checking while still verifying the CA chain. A failed handshake closes the transport; in
 *    listener/event mode it delivers at most one 'error' followed by one 'close' with hadError
 *    true, while a blocking connect()/accept() throws the failure to the caller.
 *  - **Blocking and events**: without a listener, connect()/accept() block the fiber and throw on
 *    failure; a verification failure carries the X509 code in err.code and the checked name in
 *    err.args.servername. With a connectListener, connect() returns immediately and emits
 *    'connect' or 'error' (the error event carries the same Error). Register 'data'/'end'/'close'
 *    before calling connect() to consume the stream in flowing mode.
 *  - **EOF and close**: a peer EOF without a TLS close_notify is reported as
 *    ERR_SSL_UNEXPECTED_EOF by default; set allowUnexpectedEOF:true (or allowUnexpectedEOF on the
 *    context) to treat it as a clean EOF. shutdownWrite()/end() send one close_notify and
 *    half-close the transport; calling them before connect/accept fails with
 *    ERR_SOCKET_NOT_CONNECTED, while after close/error they are idempotent no-ops. Writing after
 *    end() fails with ERR_STREAM_WRITE_AFTER_END. close() is idempotent, attempts a best-effort
 *    close_notify, closes the transport (including a blocked-write transport), emits close once
 *    and owns the transport from then on.
 *  - **Verification**: the context owns the trust store and the verification flags; see the tls
 *    module concepts for ca/cert/key, rejectUnverified and SNI. getPeerX509Certificate() parses the
 *    certificate received from the peer, getX509Certificate() the local one (undefined when none
 *    was sent). Metadata is captured at handshake completion and remains readable after close.
 *  - **ALPN and versions**: alpnProtocol reports the negotiated application protocol, or undefined
 *    when ALPN did not run, and getProtocol() returns the negotiated TLS version (undefined before
 *    a successful handshake).
 *  - **Address information**: remoteAddress/remotePort and localAddress/localPort are forwarded to
 *    the underlying socket once the transport is attached during the handshake and throw an
 *    invalid-call error before connect/attach and after close.
 *  - **Timeout**: timeout bounds pending operations with error number 20021. In flowing reader
 *    mode the stream emits a 'timeout' event and continues reading; setTimeout(timeout, callback)
 *    registers a once 'timeout' listener. On a client socket the value also bounds the handshake;
 *    on a server socket the context handshakeTimeout bounds the handshake independently, then
 *    TLSServer.timeout (or an explicitly set TLSSocket timeout) becomes the data timeout. A
 *    timeout of 0 disables the timer and clears a timeout inherited from a wrapped raw stream.
 *  - **Sessions**: each SecureContext keeps a bounded client session cache keyed by target host,
 *    SNI name, port and verification policy; isSessionReused() reports whether the last
 *    handshake resumed a cached session. No manual session object is exposed.
 *  - **Shape**: the class extends Stream rather than net.Socket, so send/recv, family
 *    and bind/listen do not exist; alpnProtocol/getProtocol() are undefined before a successful
 *    handshake; and getProtocol()/certificate getters keep their captured snapshot after close.
 *
 *  Obtained from:
 *  - `new tls.TLSSocket()` / `new tls.TLSSocket(context)` / `new tls.TLSSocket(options, isServer)` —
 *    an unconnected socket that wraps a stream with connect() or accept();
 *  - `tls.connect(...)` — a connected client socket;
 *  - a TLSServer or TLSHandler listener — the accepted server-side socket.
 *
 *  Example 1 — a blocking client over an explicit TLSSocket:
 *  ```JavaScript
 *  const tls = require('tls');
 *  const net = require('net');
 *  const crypto = require('crypto');
 *
 *  const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
 *  const cert = crypto.generateX509Certificate({
 *      subject: { CN: 'localhost' },
 *      publicKey: pk.privateKey,
 *      serialNumber: 1,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: pk.privateKey }
 *  });
 *  const ctx = tls.createSecureContext({ ca: cert });
 *
 *  const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  // the explicit form: an unconnected TLSSocket that wraps an existing stream
 *  const raw = net.connect(server.address().port, '127.0.0.1');
 *  const socket = new tls.TLSSocket(ctx);
 *  socket.connect(raw, 'localhost');
 *  socket.write('explicit');
 *  console.log(socket.read().toString()); // explicit
 *  console.log(socket.remotePort === server.address().port); // true
 *  console.log(socket.getProtocol()); // TLSv1.3
 *
 *  socket.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — the event-driven form with data and close events:
 *  ```JavaScript
 *  const tls = require('tls');
 *  const net = require('net');
 *  const crypto = require('crypto');
 *
 *  const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
 *  const cert = crypto.generateX509Certificate({
 *      subject: { CN: 'localhost' },
 *      publicKey: pk.privateKey,
 *      serialNumber: 2,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: pk.privateKey }
 *  });
 *
 *  const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
 *      conn.write('welcome');
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  // register the listeners before connect: the data event puts the stream into
 *  // flowing mode, and close stops the server when the peer is gone
 *  const socket = new tls.TLSSocket(tls.createSecureContext({ ca: cert }));
 *  const chunks = [];
 *  socket.on('data', (data) => chunks.push(data.toString()));
 *  socket.on('close', () => {
 *      console.log(chunks.join('')); // welcome
 *      server.stop();
 *  });
 *  socket.connect(net.connect(server.address().port, '127.0.0.1'), 'localhost');
 *  ```
 *
 *  Example 3 — tuning the transport and reading in flowing mode on a convenience form:
 *  ```JavaScript
 *  const tls = require('tls');
 *  const crypto = require('crypto');
 *
 *  const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
 *  const cert = crypto.generateX509Certificate({
 *      subject: { CN: 'localhost' },
 *      publicKey: pk.privateKey,
 *      serialNumber: 5,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: pk.privateKey }
 *  });
 *
 *  const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
 *      conn.write('tuned');
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  // the tuning methods forward to the transport socket and return this socket
 *  const socket = tls.connect(server.address().port, 'localhost', { ca: cert });
 *  socket.setNoDelay(true).setKeepAlive(true).setTimeout(5000);
 *  socket.on('data', (data) => console.log(data.toString())); // tuned
 *  socket.on('close', () => server.stop());
 *  ```
 *
 *  Note: the convenience tls.connect() forms support both blocking read() and the flowing
 *  'data' mode: a 'data' listener registered on the returned socket starts the read stream,
 *  whether the handshake is still running or already finished.
 *
 */
declare class Class_TLSSocket extends Class_Stream {
    /**
     * @description Creates a TLSSocket with the default SecureContext
     *
     *      The socket is not connected yet: wrap a stream with connect() (client) or accept() (server).
     *      The default context is a client context, so a socket that has to answer a handshake should
     *      be given a server context instead.
     *
     */
    constructor();

    /**
     * @description Creates a TLSSocket with the given SecureContext
     *
     *      The context is used for the handshake as it is; a server-side socket (one that will call
     *      accept()) needs a context with a certificate and key, normally created with isServer true.
     *      The socket is still unconnected.
     *      @param context specifies the secure context used to create TLSSocket
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise);

    /**
     * @description Creates a TLSSocket from the options of tls.createSecureContext
     *
     *      The options are validated and converted into a context immediately, so invalid PEM material
     *      throws ERR_TLS_INVALID_CERT here and not at handshake time. isServer selects the context
     *      defaults (requestCert/rejectUnauthorized false, SNI callback installed) and does not perform
     *      any handshake:
     *      connect() or accept() still has to run. new tls.TLSSocket({key, cert}) is a client socket
     *      that presents a client certificate, while new tls.TLSSocket({key, cert}, true) is a server
     *      socket that can accept(). Only the TLS keys of the options object are read.
     *      @param options the options needed to create a secure context with tls.createSecureContext
     *      @param isServer whether it is in server mode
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
    }, isServer?: boolean);

    /**
     * @description Establishes a client-side TLS session on an existing stream and waits for it
     *
     *      socket is the transport, normally a connected net.Socket. server_name is sent as the SNI
     *      value and verified against the peer certificate; when it is empty, SNI is omitted and only
     *      the CA chain is checked. The call blocks the fiber and throws on failure; a verification
     *      failure carries the X509 code in err.code (for example HOSTNAME_MISMATCH or
     *      DEPTH_ZERO_SELF_SIGNED_CERT) and the checked name in err.args.servername. The TLSSocket
     *      takes over the stream, which must not be used directly afterwards. This is the form that
     *      also starts the flowing 'data' mode, so register a 'data' listener before connecting.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *
     */
    connect(socket: Class_Stream | Class_StreamPromise, server_name?: string): void;

    /**
     * @description Establishes a client-side TLS session on an existing stream and waits for it
     *
     *      socket is the transport, normally a connected net.Socket. server_name is sent as the SNI
     *      value and verified against the peer certificate; when it is empty, SNI is omitted and only
     *      the CA chain is checked. The call blocks the fiber and throws on failure; a verification
     *      failure carries the X509 code in err.code (for example HOSTNAME_MISMATCH or
     *      DEPTH_ZERO_SELF_SIGNED_CERT) and the checked name in err.args.servername. The TLSSocket
     *      takes over the stream, which must not be used directly afterwards. This is the form that
     *      also starts the flowing 'data' mode, so register a 'data' listener before connecting.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *
     */
    connectSync(socket: Class_Stream | Class_StreamPromise, server_name?: string): void;

    /**
     * @description Establishes a client-side TLS session on an existing stream and waits for it
     *
     *      socket is the transport, normally a connected net.Socket. server_name is sent as the SNI
     *      value and verified against the peer certificate; when it is empty, SNI is omitted and only
     *      the CA chain is checked. The call blocks the fiber and throws on failure; a verification
     *      failure carries the X509 code in err.code (for example HOSTNAME_MISMATCH or
     *      DEPTH_ZERO_SELF_SIGNED_CERT) and the checked name in err.args.servername. The TLSSocket
     *      takes over the stream, which must not be used directly afterwards. This is the form that
     *      also starts the flowing 'data' mode, so register a 'data' listener before connecting.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *
     */
    connectAsync(socket: Class_Stream | Class_StreamPromise, server_name?: string): Promise<void>;

    /**
     * @description Establishes a client-side TLS session and reports the outcome through events
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' on success or 'error' with the failure Error. No server name is sent, so the peer
     *      certificate is only checked against the CA chain.
     *      @param socket the given underlying connection
     *      @param connectListener specifies the once connect event listener
     *
     */
    connect(socket: Class_Stream | Class_StreamPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): void;

    /**
     * @description Establishes a client-side TLS session and reports the outcome through events
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' on success or 'error' with the failure Error. No server name is sent, so the peer
     *      certificate is only checked against the CA chain.
     *      @param socket the given underlying connection
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectSync(socket: Class_Stream | Class_StreamPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): void;

    /**
     * @description Establishes a client-side TLS session and reports the outcome through events
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' on success or 'error' with the failure Error. No server name is sent, so the peer
     *      certificate is only checked against the CA chain.
     *      @param socket the given underlying connection
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectAsync(socket: Class_Stream | Class_StreamPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<void>;

    /**
     * @description Establishes a client-side TLS session with an explicit server name, non-blocking
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' or 'error'; server_name is sent as SNI and verified against the peer certificate.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *      @param connectListener specifies the once connect event listener
     *
     */
    connect(socket: Class_Stream | Class_StreamPromise, server_name: string, connectListener: (ev: FIBJS.GeneralObject)=>void): void;

    /**
     * @description Establishes a client-side TLS session with an explicit server name, non-blocking
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' or 'error'; server_name is sent as SNI and verified against the peer certificate.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectSync(socket: Class_Stream | Class_StreamPromise, server_name: string, connectListener: (ev: FIBJS.GeneralObject)=>void): void;

    /**
     * @description Establishes a client-side TLS session with an explicit server name, non-blocking
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' or 'error'; server_name is sent as SNI and verified against the peer certificate.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectAsync(socket: Class_Stream | Class_StreamPromise, server_name: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<void>;

    /**
     * @description Establishes a server-side TLS session on a raw accepted stream and waits for it
     *
     *      The counterpart of connect(): socket is a raw connection accepted by a TCP server and the
     *      handshake runs in server mode with the context given to the constructor. It blocks the
     *      fiber until the handshake completes; a failed handshake throws (for example when the client
     *      rejects the server certificate, the server side reports an OpenSSL error such as "peer did
     *      not return a certificate"). TLSServer and TLSHandler call it automatically.
     *
     *      Example — accepting a handshake for each raw connection of a TCP server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const net = require('net');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const serverCtx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
     *
     *      // server mode: the handler receives the raw connection and performs the
     *      // handshake on it with accept(), then echoes what the client sent
     *      const server = net.createServer((conn) => {
     *          const socket = new tls.TLSSocket(serverCtx);
     *          socket.accept(conn);
     *          console.log(socket.remoteAddress); // 127.0.0.1
     *          socket.write(socket.read());
     *          socket.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      client.write('server-mode');
     *      console.log(client.read().toString()); // server-mode
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @param socket the given underlying connection
     *
     */
    accept(socket: Class_Stream | Class_StreamPromise): void;

    accept(socket: Class_Stream | Class_StreamPromise, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Establishes a server-side TLS session on a raw accepted stream and waits for it
     *
     *      The counterpart of connect(): socket is a raw connection accepted by a TCP server and the
     *      handshake runs in server mode with the context given to the constructor. It blocks the
     *      fiber until the handshake completes; a failed handshake throws (for example when the client
     *      rejects the server certificate, the server side reports an OpenSSL error such as "peer did
     *      not return a certificate"). TLSServer and TLSHandler call it automatically.
     *
     *      Example — accepting a handshake for each raw connection of a TCP server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const net = require('net');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const serverCtx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
     *
     *      // server mode: the handler receives the raw connection and performs the
     *      // handshake on it with accept(), then echoes what the client sent
     *      const server = net.createServer((conn) => {
     *          const socket = new tls.TLSSocket(serverCtx);
     *          socket.accept(conn);
     *          console.log(socket.remoteAddress); // 127.0.0.1
     *          socket.write(socket.read());
     *          socket.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      client.write('server-mode');
     *      console.log(client.read().toString()); // server-mode
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @param socket the given underlying connection
     *
     */
    acceptSync(socket: Class_Stream | Class_StreamPromise): void;

    /**
     * @description Establishes a server-side TLS session on a raw accepted stream and waits for it
     *
     *      The counterpart of connect(): socket is a raw connection accepted by a TCP server and the
     *      handshake runs in server mode with the context given to the constructor. It blocks the
     *      fiber until the handshake completes; a failed handshake throws (for example when the client
     *      rejects the server certificate, the server side reports an OpenSSL error such as "peer did
     *      not return a certificate"). TLSServer and TLSHandler call it automatically.
     *
     *      Example — accepting a handshake for each raw connection of a TCP server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const net = require('net');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const serverCtx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
     *
     *      // server mode: the handler receives the raw connection and performs the
     *      // handshake on it with accept(), then echoes what the client sent
     *      const server = net.createServer((conn) => {
     *          const socket = new tls.TLSSocket(serverCtx);
     *          socket.accept(conn);
     *          console.log(socket.remoteAddress); // 127.0.0.1
     *          socket.write(socket.read());
     *          socket.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      client.write('server-mode');
     *      console.log(client.read().toString()); // server-mode
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @param socket the given underlying connection
     *
     */
    acceptAsync(socket: Class_Stream | Class_StreamPromise): Promise<void>;

    /**
     * @description The transport stream under the TLS session
     *
     *      The stream passed to connect() or accept(), normally a net.Socket; it is attached at the
     *      start of the handshake and cleared when the socket closes. It is undefined before connect
     *      or accept and after close. The address properties below are forwarded to this stream.
     *
     */
    readonly stream: Class_Stream;

    /**
     * @description The TLS version in use on this connection
     *
     *      The value is a string such as 'TLSv1.3' or 'TLSv1.2'. It is undefined before a successful
     *      handshake and remains readable from the handshake snapshot after close.
     *      @return the tls/ssl protocol version
     *
     */
    getProtocol(): string | undefined;

    /**
     * @description The local certificate presented by this connection
     *
     *      Returns undefined when the socket has no local certificate, which is the usual client case;
     *      a server socket returns its configured leaf certificate.
     *      @return the local certificate
     *
     */
    getX509Certificate(): Class_X509Certificate | undefined;

    /**
     * @description The peer certificate received during the handshake
     *
     *      Returns undefined before the handshake or when the peer sent no certificate (for example a
     *      client that did not present one). The X509Certificate exposes subject, issuer, validFrom
     *      and validTo.
     *
     *      Example — reading the subject of the certificate served by a local server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 4,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
     *          conn.write(conn.read());
     *          conn.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      // the certificate the server presented, parsed as an X509Certificate object
     *      console.log(client.getPeerX509Certificate().subject); // CN=localhost
     *      console.log(client.getPeerX509Certificate().issuer); // CN=localhost
     *      // the local certificate is undefined because this client has none
     *      console.log(client.getX509Certificate()); // undefined
     *      client.write('cert');
     *      console.log(client.read().toString()); // cert
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @return the peer certificate
     *
     */
    getPeerX509Certificate(): Class_X509Certificate | undefined;

    /**
     * @description whether the last completed handshake resumed a cached session
     *
     *      Returns true when the handshake resumed a TLS session cached by this
     *      TLSSocket's SecureContext for the same target host, SNI name and
     *      verification policy; false before a handshake, after a failed handshake
     *      or when a full handshake was performed.
     *      @return whether the handshake resumed a cached session
     *
     */
    isSessionReused(): boolean;

    /**
     * @description The SecureContext used by this connection
     *
     *      The context owns the certificates, the trust store, the verification flags and the ALPN
     *      list of the session; it is the object passed to the constructor, the one built from its
     *      options, or the default tls.secureContext when neither was given. For a server connection
     *      that selected a context through SNI, this property still returns the main server context,
     *      not the selected SNI context (use SecureContext#getSNIContext to look up that entry).
     *
     */
    readonly secureContext: Class_SecureContext;

    /**
     * @description The peer address of the connection
     *
     *      Forwarded to the underlying socket once it is attached during the handshake: for a client
     *      it is the server address, for a server socket the client address, and for a unix socket
     *      the peer path. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly remoteAddress: string;

    /**
     * @description The peer port of the connection
     *
     *      Forwarded to the underlying socket; on the client side it equals the port the connection
     *      was made to. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly remotePort: number;

    /**
     * @description The local address of the connection
     *
     *      Forwarded to the underlying socket, so it is the address of the interface the connection
     *      uses. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly localAddress: string;

    /**
     * @description The local port of the connection
     *
     *      Forwarded to the underlying socket; on the server side it is the listening port the client
     *      connected to. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly localPort: number;

    /**
     * @description The ALPN protocol negotiated by the handshake
     *
     *      undefined when a successful handshake has not negotiated ALPN or no offered protocol
     *      matched. The offered list comes from the alpnProtocols option of tls.createSecureContext.
     *
     */
    readonly alpnProtocol: string | undefined;

    /**
     * @description Queries and sets the timeout in milliseconds
     *
     *      Applied to pending operations and forwarded to the transport. A pending blocking read/write
     *      reports error number 20021 when the timeout expires; in flowing reader mode the stream
     *      emits 'timeout' and continues reading. 0 (the default) disables the timer and clears a
     *      timeout inherited from a wrapped raw stream. On a client socket the value is cached before
     *      connect and also bounds the handshake; on a server socket the context handshakeTimeout
     *      bounds the handshake independently and TLSServer.timeout (or an explicitly set value on
     *      this socket) becomes the data timeout after the handshake.
     *
     */
    timeout: number;

    /**
     * @description Sets the socket timeout
     *
     *      Sets the timeout property and forwards it to the underlying socket. Returns this socket,
     *      so the call can be chained.
     *      @param timeout specifies the timeout in milliseconds
     *      @return this socket
     *
     */
    setTimeout(timeout: number): Class_TLSSocket;

    /**
     * @description Sets the socket timeout and registers a one-time 'timeout' event listener
     *
     *      Sets the timeout property and registers callback as a once 'timeout' listener on this
     *      socket. In flowing reader mode an expired read emits 'timeout' and the read loop continues;
     *      a pending blocking operation reports error number 20021.
     *      @param timeout specifies the timeout in milliseconds
     *      @param callback registers a one-time 'timeout' event listener
     *      @return this socket
     *
     */
    setTimeout(timeout: number, callback: ()=>void): Class_TLSSocket;

    /**
     * @description Enables or disables TCP keep-alive
     *
     *      Cached on the TLSSocket and applied when the transport attaches; on a transport without
     *      keep-alive (a unix socket or a non-socket stream) the call has no effect. Returns this
     *      socket, so the call can be chained.
     *      @param enable whether to enable keep-alive
     *      @param initialDelay the initial delay in milliseconds, the system default is used when 0
     *      @return this socket
     *
     */
    setKeepAlive(enable?: boolean, initialDelay?: number): Class_TLSSocket;

    /**
     * @description Enables or disables the Nagle algorithm
     *
     *      Cached on the TLSSocket and applied when the transport attaches; the default is noDelay
     *      false until explicitly set. Returns this socket, so the call can be chained.
     *      @param noDelay whether to disable Nagle's algorithm
     *      @return this socket
     *
     */
    setNoDelay(noDelay?: boolean): Class_TLSSocket;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/X509Certificate.d.ts" />
/**
 * The promise variant of the TLSSocket class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_TLSSocketPromise extends Class_StreamPromise {
    /**
     * @description Creates a TLSSocket with the default SecureContext
     *
     *      The socket is not connected yet: wrap a stream with connect() (client) or accept() (server).
     *      The default context is a client context, so a socket that has to answer a handshake should
     *      be given a server context instead.
     *
     */
    constructor();

    /**
     * @description Creates a TLSSocket with the given SecureContext
     *
     *      The context is used for the handshake as it is; a server-side socket (one that will call
     *      accept()) needs a context with a certificate and key, normally created with isServer true.
     *      The socket is still unconnected.
     *      @param context specifies the secure context used to create TLSSocket
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise);

    /**
     * @description Creates a TLSSocket from the options of tls.createSecureContext
     *
     *      The options are validated and converted into a context immediately, so invalid PEM material
     *      throws ERR_TLS_INVALID_CERT here and not at handshake time. isServer selects the context
     *      defaults (requestCert/rejectUnauthorized false, SNI callback installed) and does not perform
     *      any handshake:
     *      connect() or accept() still has to run. new tls.TLSSocket({key, cert}) is a client socket
     *      that presents a client certificate, while new tls.TLSSocket({key, cert}, true) is a server
     *      socket that can accept(). Only the TLS keys of the options object are read.
     *      @param options the options needed to create a secure context with tls.createSecureContext
     *      @param isServer whether it is in server mode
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
    }, isServer?: boolean);

    /**
     * @description Establishes a client-side TLS session on an existing stream and waits for it
     *
     *      socket is the transport, normally a connected net.Socket. server_name is sent as the SNI
     *      value and verified against the peer certificate; when it is empty, SNI is omitted and only
     *      the CA chain is checked. The call blocks the fiber and throws on failure; a verification
     *      failure carries the X509 code in err.code (for example HOSTNAME_MISMATCH or
     *      DEPTH_ZERO_SELF_SIGNED_CERT) and the checked name in err.args.servername. The TLSSocket
     *      takes over the stream, which must not be used directly afterwards. This is the form that
     *      also starts the flowing 'data' mode, so register a 'data' listener before connecting.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *
     */
    connect(socket: Class_Stream | Class_StreamPromise, server_name?: string): Promise<void>;

    /**
     * @description Establishes a client-side TLS session on an existing stream and waits for it
     *
     *      socket is the transport, normally a connected net.Socket. server_name is sent as the SNI
     *      value and verified against the peer certificate; when it is empty, SNI is omitted and only
     *      the CA chain is checked. The call blocks the fiber and throws on failure; a verification
     *      failure carries the X509 code in err.code (for example HOSTNAME_MISMATCH or
     *      DEPTH_ZERO_SELF_SIGNED_CERT) and the checked name in err.args.servername. The TLSSocket
     *      takes over the stream, which must not be used directly afterwards. This is the form that
     *      also starts the flowing 'data' mode, so register a 'data' listener before connecting.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *
     */
    connectSync(socket: Class_Stream | Class_StreamPromise, server_name?: string): void;

    /**
     * @description Establishes a client-side TLS session on an existing stream and waits for it
     *
     *      socket is the transport, normally a connected net.Socket. server_name is sent as the SNI
     *      value and verified against the peer certificate; when it is empty, SNI is omitted and only
     *      the CA chain is checked. The call blocks the fiber and throws on failure; a verification
     *      failure carries the X509 code in err.code (for example HOSTNAME_MISMATCH or
     *      DEPTH_ZERO_SELF_SIGNED_CERT) and the checked name in err.args.servername. The TLSSocket
     *      takes over the stream, which must not be used directly afterwards. This is the form that
     *      also starts the flowing 'data' mode, so register a 'data' listener before connecting.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *
     */
    connectAsync(socket: Class_Stream | Class_StreamPromise, server_name?: string): Promise<void>;

    /**
     * @description Establishes a client-side TLS session and reports the outcome through events
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' on success or 'error' with the failure Error. No server name is sent, so the peer
     *      certificate is only checked against the CA chain.
     *      @param socket the given underlying connection
     *      @param connectListener specifies the once connect event listener
     *
     */
    connect(socket: Class_Stream | Class_StreamPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<void>;

    /**
     * @description Establishes a client-side TLS session and reports the outcome through events
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' on success or 'error' with the failure Error. No server name is sent, so the peer
     *      certificate is only checked against the CA chain.
     *      @param socket the given underlying connection
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectSync(socket: Class_Stream | Class_StreamPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): void;

    /**
     * @description Establishes a client-side TLS session and reports the outcome through events
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' on success or 'error' with the failure Error. No server name is sent, so the peer
     *      certificate is only checked against the CA chain.
     *      @param socket the given underlying connection
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectAsync(socket: Class_Stream | Class_StreamPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<void>;

    /**
     * @description Establishes a client-side TLS session with an explicit server name, non-blocking
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' or 'error'; server_name is sent as SNI and verified against the peer certificate.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *      @param connectListener specifies the once connect event listener
     *
     */
    connect(socket: Class_Stream | Class_StreamPromise, server_name: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<void>;

    /**
     * @description Establishes a client-side TLS session with an explicit server name, non-blocking
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' or 'error'; server_name is sent as SNI and verified against the peer certificate.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectSync(socket: Class_Stream | Class_StreamPromise, server_name: string, connectListener: (ev: FIBJS.GeneralObject)=>void): void;

    /**
     * @description Establishes a client-side TLS session with an explicit server name, non-blocking
     *
     *      A convenience form of the three-argument connect(): it returns immediately and emits
     *      'connect' or 'error'; server_name is sent as SNI and verified against the peer certificate.
     *      @param socket the given underlying connection
     *      @param server_name the server name, used to verify the server certificate
     *      @param connectListener specifies the once connect event listener
     *
     */
    connectAsync(socket: Class_Stream | Class_StreamPromise, server_name: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<void>;

    /**
     * @description Establishes a server-side TLS session on a raw accepted stream and waits for it
     *
     *      The counterpart of connect(): socket is a raw connection accepted by a TCP server and the
     *      handshake runs in server mode with the context given to the constructor. It blocks the
     *      fiber until the handshake completes; a failed handshake throws (for example when the client
     *      rejects the server certificate, the server side reports an OpenSSL error such as "peer did
     *      not return a certificate"). TLSServer and TLSHandler call it automatically.
     *
     *      Example — accepting a handshake for each raw connection of a TCP server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const net = require('net');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const serverCtx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
     *
     *      // server mode: the handler receives the raw connection and performs the
     *      // handshake on it with accept(), then echoes what the client sent
     *      const server = net.createServer((conn) => {
     *          const socket = new tls.TLSSocket(serverCtx);
     *          socket.accept(conn);
     *          console.log(socket.remoteAddress); // 127.0.0.1
     *          socket.write(socket.read());
     *          socket.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      client.write('server-mode');
     *      console.log(client.read().toString()); // server-mode
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @param socket the given underlying connection
     *
     */
    accept(socket: Class_Stream | Class_StreamPromise): Promise<void>;

    /**
     * @description Establishes a server-side TLS session on a raw accepted stream and waits for it
     *
     *      The counterpart of connect(): socket is a raw connection accepted by a TCP server and the
     *      handshake runs in server mode with the context given to the constructor. It blocks the
     *      fiber until the handshake completes; a failed handshake throws (for example when the client
     *      rejects the server certificate, the server side reports an OpenSSL error such as "peer did
     *      not return a certificate"). TLSServer and TLSHandler call it automatically.
     *
     *      Example — accepting a handshake for each raw connection of a TCP server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const net = require('net');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const serverCtx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
     *
     *      // server mode: the handler receives the raw connection and performs the
     *      // handshake on it with accept(), then echoes what the client sent
     *      const server = net.createServer((conn) => {
     *          const socket = new tls.TLSSocket(serverCtx);
     *          socket.accept(conn);
     *          console.log(socket.remoteAddress); // 127.0.0.1
     *          socket.write(socket.read());
     *          socket.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      client.write('server-mode');
     *      console.log(client.read().toString()); // server-mode
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @param socket the given underlying connection
     *
     */
    acceptSync(socket: Class_Stream | Class_StreamPromise): void;

    /**
     * @description Establishes a server-side TLS session on a raw accepted stream and waits for it
     *
     *      The counterpart of connect(): socket is a raw connection accepted by a TCP server and the
     *      handshake runs in server mode with the context given to the constructor. It blocks the
     *      fiber until the handshake completes; a failed handshake throws (for example when the client
     *      rejects the server certificate, the server side reports an OpenSSL error such as "peer did
     *      not return a certificate"). TLSServer and TLSHandler call it automatically.
     *
     *      Example — accepting a handshake for each raw connection of a TCP server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const net = require('net');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const serverCtx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
     *
     *      // server mode: the handler receives the raw connection and performs the
     *      // handshake on it with accept(), then echoes what the client sent
     *      const server = net.createServer((conn) => {
     *          const socket = new tls.TLSSocket(serverCtx);
     *          socket.accept(conn);
     *          console.log(socket.remoteAddress); // 127.0.0.1
     *          socket.write(socket.read());
     *          socket.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      client.write('server-mode');
     *      console.log(client.read().toString()); // server-mode
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @param socket the given underlying connection
     *
     */
    acceptAsync(socket: Class_Stream | Class_StreamPromise): Promise<void>;

    /**
     * @description The transport stream under the TLS session
     *
     *      The stream passed to connect() or accept(), normally a net.Socket; it is attached at the
     *      start of the handshake and cleared when the socket closes. It is undefined before connect
     *      or accept and after close. The address properties below are forwarded to this stream.
     *
     */
    readonly stream: Class_StreamPromise;

    /**
     * @description The TLS version in use on this connection
     *
     *      The value is a string such as 'TLSv1.3' or 'TLSv1.2'. It is undefined before a successful
     *      handshake and remains readable from the handshake snapshot after close.
     *      @return the tls/ssl protocol version
     *
     */
    getProtocol(): string | undefined;

    /**
     * @description The local certificate presented by this connection
     *
     *      Returns undefined when the socket has no local certificate, which is the usual client case;
     *      a server socket returns its configured leaf certificate.
     *      @return the local certificate
     *
     */
    getX509Certificate(): Class_X509Certificate | undefined;

    /**
     * @description The peer certificate received during the handshake
     *
     *      Returns undefined before the handshake or when the peer sent no certificate (for example a
     *      client that did not present one). The X509Certificate exposes subject, issuer, validFrom
     *      and validTo.
     *
     *      Example — reading the subject of the certificate served by a local server:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 4,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
     *          conn.write(conn.read());
     *          conn.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const client = tls.connect(server.address().port, 'localhost', { ca: cert });
     *      // the certificate the server presented, parsed as an X509Certificate object
     *      console.log(client.getPeerX509Certificate().subject); // CN=localhost
     *      console.log(client.getPeerX509Certificate().issuer); // CN=localhost
     *      // the local certificate is undefined because this client has none
     *      console.log(client.getX509Certificate()); // undefined
     *      client.write('cert');
     *      console.log(client.read().toString()); // cert
     *
     *      client.close();
     *      server.stop();
     *      ```
     *      @return the peer certificate
     *
     */
    getPeerX509Certificate(): Class_X509Certificate | undefined;

    /**
     * @description whether the last completed handshake resumed a cached session
     *
     *      Returns true when the handshake resumed a TLS session cached by this
     *      TLSSocket's SecureContext for the same target host, SNI name and
     *      verification policy; false before a handshake, after a failed handshake
     *      or when a full handshake was performed.
     *      @return whether the handshake resumed a cached session
     *
     */
    isSessionReused(): boolean;

    /**
     * @description The SecureContext used by this connection
     *
     *      The context owns the certificates, the trust store, the verification flags and the ALPN
     *      list of the session; it is the object passed to the constructor, the one built from its
     *      options, or the default tls.secureContext when neither was given. For a server connection
     *      that selected a context through SNI, this property still returns the main server context,
     *      not the selected SNI context (use SecureContext#getSNIContext to look up that entry).
     *
     */
    readonly secureContext: Class_SecureContextPromise;

    /**
     * @description The peer address of the connection
     *
     *      Forwarded to the underlying socket once it is attached during the handshake: for a client
     *      it is the server address, for a server socket the client address, and for a unix socket
     *      the peer path. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly remoteAddress: string;

    /**
     * @description The peer port of the connection
     *
     *      Forwarded to the underlying socket; on the client side it equals the port the connection
     *      was made to. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly remotePort: number;

    /**
     * @description The local address of the connection
     *
     *      Forwarded to the underlying socket, so it is the address of the interface the connection
     *      uses. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly localAddress: string;

    /**
     * @description The local port of the connection
     *
     *      Forwarded to the underlying socket; on the server side it is the listening port the client
     *      connected to. It throws an invalid-call error before connect/attach and after close.
     *
     */
    readonly localPort: number;

    /**
     * @description The ALPN protocol negotiated by the handshake
     *
     *      undefined when a successful handshake has not negotiated ALPN or no offered protocol
     *      matched. The offered list comes from the alpnProtocols option of tls.createSecureContext.
     *
     */
    readonly alpnProtocol: string | undefined;

    /**
     * @description Queries and sets the timeout in milliseconds
     *
     *      Applied to pending operations and forwarded to the transport. A pending blocking read/write
     *      reports error number 20021 when the timeout expires; in flowing reader mode the stream
     *      emits 'timeout' and continues reading. 0 (the default) disables the timer and clears a
     *      timeout inherited from a wrapped raw stream. On a client socket the value is cached before
     *      connect and also bounds the handshake; on a server socket the context handshakeTimeout
     *      bounds the handshake independently and TLSServer.timeout (or an explicitly set value on
     *      this socket) becomes the data timeout after the handshake.
     *
     */
    timeout: number;

    /**
     * @description Sets the socket timeout
     *
     *      Sets the timeout property and forwards it to the underlying socket. Returns this socket,
     *      so the call can be chained.
     *      @param timeout specifies the timeout in milliseconds
     *      @return this socket
     *
     */
    setTimeout(timeout: number): Class_TLSSocket;

    /**
     * @description Sets the socket timeout and registers a one-time 'timeout' event listener
     *
     *      Sets the timeout property and registers callback as a once 'timeout' listener on this
     *      socket. In flowing reader mode an expired read emits 'timeout' and the read loop continues;
     *      a pending blocking operation reports error number 20021.
     *      @param timeout specifies the timeout in milliseconds
     *      @param callback registers a one-time 'timeout' event listener
     *      @return this socket
     *
     */
    setTimeout(timeout: number, callback: ()=>void): Class_TLSSocket;

    /**
     * @description Enables or disables TCP keep-alive
     *
     *      Cached on the TLSSocket and applied when the transport attaches; on a transport without
     *      keep-alive (a unix socket or a non-socket stream) the call has no effect. Returns this
     *      socket, so the call can be chained.
     *      @param enable whether to enable keep-alive
     *      @param initialDelay the initial delay in milliseconds, the system default is used when 0
     *      @return this socket
     *
     */
    setKeepAlive(enable?: boolean, initialDelay?: number): Class_TLSSocket;

    /**
     * @description Enables or disables the Nagle algorithm
     *
     *      Cached on the TLSSocket and applied when the transport attaches; the default is noDelay
     *      false until explicitly set. Returns this socket, so the call can be chained.
     *      @param noDelay whether to disable Nagle's algorithm
     *      @return this socket
     *
     */
    setNoDelay(noDelay?: boolean): Class_TLSSocket;

}


declare namespace Class_TLSSocket {
    const promises: FIBJS.GeneralObject;
}
