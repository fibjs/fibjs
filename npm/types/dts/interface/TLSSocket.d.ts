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
 *    value and the certificate verification name; when it is empty, SNI is omitted and the peer
 *    certificate is only checked against the CA chain, not against a host name.
 *  - **Blocking and events**: without a listener, connect()/accept() block the fiber and throw on
 *    failure; a verification failure carries the X509 code in err.code and the checked name in
 *    err.args.servername. With a connectListener, connect() returns immediately and emits
 *    'connect' or 'error' (the error event carries the same Error). Register 'data'/'end'/'close'
 *    before calling connect() to consume the stream in flowing mode.
 *  - **Verification**: the context owns the trust store and the verification flags; see the tls
 *    module concepts for ca/cert/key, rejectUnverified and SNI. getPeerX509Certificate() parses the
 *    certificate received from the peer, getX509Certificate() the local one (undefined when none
 *    was sent).
 *  - **ALPN and versions**: alpnProtocol reports the negotiated application protocol, or undefined
 *    when ALPN did not run, and getProtocol() the negotiated TLS version.
 *  - **Address information**: remoteAddress/remotePort and localAddress/localPort are forwarded to
 *    the underlying socket; they throw an invalid-call error before the handshake and after close.
 *  - **Sessions**: there is no session object and no isSessionReused(); every TLSSocket performs a
 *    full handshake.
 *  - **Shape**: the class extends Stream rather than net.Socket, so send/recv, family
 *    and bind/listen do not exist; getX509Certificate()/getPeerX509Certificate() return the
 *    peer certificates; alpnProtocol is undefined before the protocol is negotiated; and
 *    getProtocol() already reports the context default before the handshake.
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
     *      throws ERR_INVALID_STATE here and not at handshake time. isServer selects the context defaults
     *      (rejectUnauthorized false, SNI callback installed) and does not perform any handshake:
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
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        alpnProtocols?: string[];
        SNIResolver?: (servername: string)=>Class_SecureContext | Class_SecureContextPromise;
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

    connect(socket: Class_Stream | Class_StreamPromise, callback: (err: Error | undefined | null)=>any): void;

    connect(socket: Class_Stream | Class_StreamPromise, server_name: string, callback: (err: Error | undefined | null)=>any): void;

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
     *      The stream passed to connect() or accept(), normally a net.Socket; the socket is attached
     *      during the handshake, so read the property only after it completed. A fresh unconnected
     *      TLSSocket has no transport yet. The address properties below are forwarded to this stream,
     *      and the memory is owned by the TLSSocket while the session lives.
     *
     */
    readonly stream: Class_Stream;

    /**
     * @description The TLS version in use on this connection
     *
     *      The value is a string such as 'TLSv1.3' or 'TLSv1.2'. Before the handshake it reports the
     *      version of the underlying context (the default).
     *      @return returns the tls/ssl protocol version
     *
     */
    getProtocol(): string | undefined;

    /**
     * @description The local certificate presented by this connection
     *
     *      Returns undefined when the socket has no local certificate, which is the usual client case;
     *      a server socket returns its configured leaf certificate.
     *      @return returns the local certificate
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
     *      @return returns the peer certificate
     *
     */
    getPeerX509Certificate(): Class_X509Certificate | undefined;

    /**
     * @description The SecureContext used by this connection
     *
     *      The context owns the certificates, the trust store, the verification flags and the ALPN
     *      list of the session; it is the object passed to the constructor, the one built from its
     *      options, or the default tls.secureContext when neither was given.
     *
     */
    readonly secureContext: Class_SecureContext;

    /**
     * @description The peer address of the connection
     *
     *      Forwarded to the underlying socket: for a client it is the server address, for a server
     *      socket the client address, and for a unix socket the peer path. It throws an invalid-call
     *      error before the handshake and after close.
     *
     */
    readonly remoteAddress: string;

    /**
     * @description The peer port of the connection
     *
     *      Forwarded to the underlying socket; on the client side it equals the port the connection
     *      was made to. It throws an invalid-call error before the handshake and after close.
     *
     */
    readonly remotePort: number;

    /**
     * @description The local address of the connection
     *
     *      Forwarded to the underlying socket, so it is the address of the interface the connection
     *      uses. It throws an invalid-call error before the handshake and after close.
     *
     */
    readonly localAddress: string;

    /**
     * @description The local port of the connection
     *
     *      Forwarded to the underlying socket; on the server side it is the listening port the client
     *      connected to. It throws an invalid-call error before the handshake and after close.
     *
     */
    readonly localPort: number;

    /**
     * @description The ALPN protocol negotiated by the handshake
     *
     *      undefined when ALPN was not used or no offered protocol matched. The offered list comes from the alpnProtocols option of tls.createSecureContext.
     *
     */
    readonly alpnProtocol: string | undefined;

    /**
     * @description Queries and sets the timeout in milliseconds
     *
     *      Forwarded to the underlying socket and applied to the data operations that follow. As on
     *      net.Socket, an expired operation is reported as error number 20021 and the 'timeout'
     *      event is not emitted; 0 (the default) disables the timer. The value is kept even before
     *      the handshake and is copied to the transport by connect()/accept().
     *
     */
    timeout: number;

    /**
     * @description Sets the socket timeout
     *
     *      Sets the timeout property and forwards it to the underlying socket. Returns this socket,
     *      so the call can be chained.
     *      @param timeout specifies the timeout in milliseconds
     *      @return returns this socket
     *
     */
    setTimeout(timeout: number): Class_TLSSocket;

    /**
     * @description Sets the socket timeout and registers a one-time 'timeout' event listener
     *
     *      Sets the timeout property and registers callback as a once 'timeout' listener on this
     *      socket. Note: the current net implementation reports an expired operation as error number
     *      20021 from the pending call and does not emit the 'timeout' event.
     *      @param timeout specifies the timeout in milliseconds
     *      @param callback registers a one-time 'timeout' event listener
     *      @return returns this socket
     *
     */
    setTimeout(timeout: number, callback: ()=>void): Class_TLSSocket;

    /**
     * @description Enables or disables TCP keep-alive
     *
     *      Forwarded to the underlying socket; on a transport without keep-alive (a unix socket or a
     *      non-socket stream) the call has no effect. Returns this socket, so the call can be chained.
     *      @param enable whether to enable keep-alive
     *      @param initialDelay the initial delay in milliseconds, the system default is used when 0
     *      @return returns this socket
     *
     */
    setKeepAlive(enable?: boolean, initialDelay?: number): Class_TLSSocket;

    /**
     * @description Enables or disables the Nagle algorithm
     *
     *      Forwarded to the underlying socket; the default of noDelay is true. Returns this socket,
     *      so the call can be chained.
     *      @param noDelay whether to disable Nagle's algorithm
     *      @return returns this socket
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
     *      throws ERR_INVALID_STATE here and not at handshake time. isServer selects the context defaults
     *      (rejectUnauthorized false, SNI callback installed) and does not perform any handshake:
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
        minVersion?: string;
        maxVersion?: string;
        secureProtocol?: string;
        ecdhCurve?: string;
        sessionTimeout?: number;
        alpnProtocols?: string[];
        SNIResolver?: (servername: string)=>Class_SecureContext | Class_SecureContextPromise;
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
     *      The stream passed to connect() or accept(), normally a net.Socket; the socket is attached
     *      during the handshake, so read the property only after it completed. A fresh unconnected
     *      TLSSocket has no transport yet. The address properties below are forwarded to this stream,
     *      and the memory is owned by the TLSSocket while the session lives.
     *
     */
    readonly stream: Class_StreamPromise;

    /**
     * @description The TLS version in use on this connection
     *
     *      The value is a string such as 'TLSv1.3' or 'TLSv1.2'. Before the handshake it reports the
     *      version of the underlying context (the default).
     *      @return returns the tls/ssl protocol version
     *
     */
    getProtocol(): string | undefined;

    /**
     * @description The local certificate presented by this connection
     *
     *      Returns undefined when the socket has no local certificate, which is the usual client case;
     *      a server socket returns its configured leaf certificate.
     *      @return returns the local certificate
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
     *      @return returns the peer certificate
     *
     */
    getPeerX509Certificate(): Class_X509Certificate | undefined;

    /**
     * @description The SecureContext used by this connection
     *
     *      The context owns the certificates, the trust store, the verification flags and the ALPN
     *      list of the session; it is the object passed to the constructor, the one built from its
     *      options, or the default tls.secureContext when neither was given.
     *
     */
    readonly secureContext: Class_SecureContextPromise;

    /**
     * @description The peer address of the connection
     *
     *      Forwarded to the underlying socket: for a client it is the server address, for a server
     *      socket the client address, and for a unix socket the peer path. It throws an invalid-call
     *      error before the handshake and after close.
     *
     */
    readonly remoteAddress: string;

    /**
     * @description The peer port of the connection
     *
     *      Forwarded to the underlying socket; on the client side it equals the port the connection
     *      was made to. It throws an invalid-call error before the handshake and after close.
     *
     */
    readonly remotePort: number;

    /**
     * @description The local address of the connection
     *
     *      Forwarded to the underlying socket, so it is the address of the interface the connection
     *      uses. It throws an invalid-call error before the handshake and after close.
     *
     */
    readonly localAddress: string;

    /**
     * @description The local port of the connection
     *
     *      Forwarded to the underlying socket; on the server side it is the listening port the client
     *      connected to. It throws an invalid-call error before the handshake and after close.
     *
     */
    readonly localPort: number;

    /**
     * @description The ALPN protocol negotiated by the handshake
     *
     *      undefined when ALPN was not used or no offered protocol matched. The offered list comes from the alpnProtocols option of tls.createSecureContext.
     *
     */
    readonly alpnProtocol: string | undefined;

    /**
     * @description Queries and sets the timeout in milliseconds
     *
     *      Forwarded to the underlying socket and applied to the data operations that follow. As on
     *      net.Socket, an expired operation is reported as error number 20021 and the 'timeout'
     *      event is not emitted; 0 (the default) disables the timer. The value is kept even before
     *      the handshake and is copied to the transport by connect()/accept().
     *
     */
    timeout: number;

    /**
     * @description Sets the socket timeout
     *
     *      Sets the timeout property and forwards it to the underlying socket. Returns this socket,
     *      so the call can be chained.
     *      @param timeout specifies the timeout in milliseconds
     *      @return returns this socket
     *
     */
    setTimeout(timeout: number): Class_TLSSocket;

    /**
     * @description Sets the socket timeout and registers a one-time 'timeout' event listener
     *
     *      Sets the timeout property and registers callback as a once 'timeout' listener on this
     *      socket. Note: the current net implementation reports an expired operation as error number
     *      20021 from the pending call and does not emit the 'timeout' event.
     *      @param timeout specifies the timeout in milliseconds
     *      @param callback registers a one-time 'timeout' event listener
     *      @return returns this socket
     *
     */
    setTimeout(timeout: number, callback: ()=>void): Class_TLSSocket;

    /**
     * @description Enables or disables TCP keep-alive
     *
     *      Forwarded to the underlying socket; on a transport without keep-alive (a unix socket or a
     *      non-socket stream) the call has no effect. Returns this socket, so the call can be chained.
     *      @param enable whether to enable keep-alive
     *      @param initialDelay the initial delay in milliseconds, the system default is used when 0
     *      @return returns this socket
     *
     */
    setKeepAlive(enable?: boolean, initialDelay?: number): Class_TLSSocket;

    /**
     * @description Enables or disables the Nagle algorithm
     *
     *      Forwarded to the underlying socket; the default of noDelay is true. Returns this socket,
     *      so the call can be chained.
     *      @param noDelay whether to disable Nagle's algorithm
     *      @return returns this socket
     *
     */
    setNoDelay(noDelay?: boolean): Class_TLSSocket;

}


declare namespace Class_TLSSocket {
    const promises: FIBJS.GeneralObject;
}
