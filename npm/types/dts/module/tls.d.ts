/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/TLSSocket.d.ts" />
/// <reference path="../interface/TLSHandler.d.ts" />
/// <reference path="../interface/TLSServer.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/Handler.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/**
 * @description The tls module adds TLS/SSL encryption to stream connections: it creates secure contexts, TLS servers and TLS clients, and verifies peer certificates
 *
 *  Main capabilities:
 *
 *  - **Secure contexts**: `createSecureContext` builds a SecureContext holding the CA list,
 *    certificate chain, private key, protocol versions, ALPN list and verification flags shared by
 *    connections; `secureContext` is the process-wide default context used when none is given;
 *  - **Servers**: `createServer` creates a TLSServer (a TcpServer whose per-connection handler
 *    receives a TLSSocket) from a SecureContext or TLS options plus a listener; `Server` is the
 *    class itself;
 *  - **Clients**: `connect` establishes a TLS connection given an options object, a host/port pair
 *    or an `ssl://` URL, in blocking, listener and promise forms;
 *  - **Objects**: `TLSSocket` is the encrypted stream endpoint and `Handler` (a TLSHandler) turns a
 *    raw stream handler into a TLS one so it can be used with net.TcpServer or another stream
 *    server;
 *  - **Class aliases**: the classes are exposed as `TLSSocket`, `Handler` and `Server` (there is no
 *    `tls.TLSServer` or `tls.TLSHandler` export).
 *
 *  Concepts:
 *
 *  - **Handshake**: `connect`, `TLSSocket#connect` and `TLSSocket#accept` perform the TLS handshake
 *    first: the peers negotiate the protocol version and cipher suite, exchange certificates and
 *    verify them. Without a listener the call blocks the current fiber and throws on failure; with
 *    a listener it returns immediately and reports the outcome through the `'connect'` event or an
 *    `'error'` event carrying an Error with `code` and `args.servername`. No application data can
 *    be read or written before the handshake completes.
 *  - **Certificates and trust**: `cert` is the PEM chain (leaf first, then the intermediates,
 *    without the root) and `key` its private key; `ca` replaces the trusted CA list, which by
 *    default is the well-known Mozilla root store bundled with fibjs. A self-signed certificate is
 *    its own CA and must be passed through `ca` to be trusted; otherwise the handshake fails with a
 *    code such as `DEPTH_ZERO_SELF_SIGNED_CERT`. Verification errors are Error objects whose
 *    `code` is the X509_V_ERR name (for example `CERT_HAS_EXPIRED`) and whose `args.servername`
 *    holds the name that was verified, so they can be handled in one branch.
 *  - **Verification options**: `requestCert` (default true) asks the peer for a certificate,
 *    `rejectUnauthorized` (default true on the client, false on the server) additionally requires
 *    one, and `rejectUnverified` (default true) fails the handshake when the presented certificate
 *    does not verify. Setting `rejectUnverified` to false accepts any certificate; the `rejectUnauthorized` option
 *    alone does not disable client-side certificate verification.
 *  - **SNI**: a client sends the target host name as the server name indication and verifies the
 *    server certificate against it; a name mismatch reports `HOSTNAME_MISMATCH` and an IP literal
 *    without a matching IP SAN reports `IP_ADDRESS_MISMATCH`. A server resolves the name through
 *    `SNIResolver` or the contexts registered with SecureContext#setSNIContext, and
 *    `TLSSocket#connect(socket, server_name)` sets the name explicitly for connections that bypass
 *    `connect`.
 *  - **ALPN**: `alpnProtocols` lists the protocols a context offers (for example `['h2',
 *    'http/1.1']`); a server selects one from the client list and `TLSSocket#alpnProtocol` reports
 *    the negotiated value, or undefined when ALPN was not used.
 *  - **Sessions and tickets**: `sessionTimeout` controls how long a server-side session stays
 *    resumable (default 7200 seconds). fibjs exposes no session object: there is no `getSession`,
 *    `setSession` or `isSessionReused`, and a session cannot be saved and reused by hand.
 *  - **Calling forms**: every async method may be called synchronously (the call blocks the fiber
 *    and throws on failure), with a callback, or through the promise namespace; `connectSync`,
 *    `connectAsync` and `tls.promises.connect` are the generated variants of `connect`.
 *  - **Names and limits**: the classes are exported as `tls.Server` and `tls.Handler`;
 *    `createServer` requires a listener; `connect` blocks and throws without one (there is no
 *    `'secureConnect'` event); the URL form requires an
 *    `ssl:` scheme; sessions are not exposed; and `checkServerIdentity`, `rootCertificates`,
 *    `getCiphers`, `DEFAULT_MIN_VERSION` and the other constants do not exist.
 *
 *  Import:
 *  ```JavaScript
 *  const tls = require('tls');
 *  ```
 *
 *  Example 1 — a self-signed echo server and a blocking client:
 *  ```JavaScript
 *  const tls = require('tls');
 *  const crypto = require('crypto');
 *
 *  // a self-signed certificate for localhost, generated in memory
 *  const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
 *  const cert = crypto.generateX509Certificate({
 *      subject: { CN: 'localhost' },
 *      publicKey: pk.privateKey,
 *      serialNumber: 1,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: pk.privateKey }
 *  });
 *
 *  const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  // trust the self-signed certificate through ca; the name must match the
 *  // certificate, so connect to 'localhost' rather than 127.0.0.1
 *  const client = tls.connect(server.address().port, 'localhost', { ca: cert });
 *  client.write('ping');
 *  console.log(client.read().toString()); // ping
 *
 *  client.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — a custom SecureContext with ALPN, shared by server and client:
 *  ```JavaScript
 *  const tls = require('tls');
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
 *  // one server context and one client context: the options are validated when a
 *  // context is created, so bad PEM material fails here and not at handshake time
 *  const serverCtx = tls.createSecureContext({
 *      key: pk.privateKey,
 *      cert,
 *      alpnProtocols: ['h2', 'http/1.1']
 *  }, true);
 *  const clientCtx = tls.createSecureContext({ ca: cert, alpnProtocols: ['h2'] });
 *
 *  const server = tls.createServer(serverCtx, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  const client = tls.connect(server.address().port, 'localhost', { secureContext: clientCtx });
 *  client.write('secure');
 *  console.log(client.read().toString()); // secure
 *  console.log(client.alpnProtocol); // h2, selected from both protocol lists
 *  console.log(client.getProtocol()); // TLSv1.3
 *
 *  client.close();
 *  server.stop();
 *  ```
 *
 *  Example 3 — handling a certificate verification failure:
 *  ```JavaScript
 *  const tls = require('tls');
 *  const crypto = require('crypto');
 *
 *  const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
 *  const cert = crypto.generateX509Certificate({
 *      subject: { CN: 'localhost' },
 *      publicKey: pk.privateKey,
 *      serialNumber: 3,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: pk.privateKey }
 *  });
 *
 *  const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *  const port = server.address().port;
 *
 *  // the default context trusts only the well-known CAs, so the self-signed
 *  // certificate is rejected during the handshake, before any application data
 *  try {
 *      tls.connect(port, 'localhost');
 *      console.log('unexpectedly connected');
 *  } catch (err) {
 *      console.log(err.code); // DEPTH_ZERO_SELF_SIGNED_CERT
 *      console.log(err.args.servername); // localhost
 *  }
 *
 *  // trusting the certificate through ca makes the same connection succeed
 *  const client = tls.connect(port, 'localhost', { ca: cert });
 *  client.write('trusted');
 *  console.log(client.read().toString()); // trusted
 *
 *  client.close();
 *  server.stop();
 *  ```
 *
 *  Notes:
 *
 *  - All examples run against the local machine; a certificate generated at runtime with the crypto
 *    module is self-signed, so a client must trust it explicitly through `ca`, or skip verification
 *    with `requestCert: false` or `rejectUnverified: false`.
 *  - Servers should bind port 0 and read the assigned port from `address()` or `socket.localPort`,
 *    and call `stop()` when done; accepted connections are not closed by `stop()`.
 *  - net.connect accepts `ssl://` URLs and hands them over to this module, so an encrypted client
 *    can also be created through the net module.
 *
 */
declare module 'tls' {
    /**
     * @description The TLSSocket class entry point, see TLSSocket
     *
     *      The same class as the sockets returned by connect and handed to TLSServer handlers; use it
     *      directly to wrap an existing stream or to drive the handshake step by step.
     *
     */
    const TLSSocket: typeof Class_TLSSocket;

    type TLSSocket = Class_TLSSocket;

    /**
     * @description The TLSHandler class entry point, see TLSHandler
     *
     *      A handler that upgrades every accepted raw stream to TLS and then invokes the wrapped
     *      handler; pass it to net.createServer or new net.TcpServer to build a TLS protocol server.
     *
     */
    const Handler: typeof Class_TLSHandler;

    type Handler = Class_TLSHandler;

    /**
     * @description The TLSServer class entry point, see TLSServer
     *
     *      The class of the servers created by createServer; it combines net.TcpServer with TLSHandler
     *      and can also be created with new tls.Server(context, listener).
     *
     */
    const Server: typeof Class_TLSServer;

    type Server = Class_TLSServer;

    /**
     * @description Creates a TLS server from a secure context or the options used to create one
     *
     *      options may be a ready SecureContext or an options object accepted by createSecureContext.
     *      The returned server has no port bound: call listen() (or bind elsewhere and then start())
     *      before it accepts clients, and stop() when done. Unlike the TLSServer options constructor,
     *      an `address` or `port` key in options is not bound here, so tls.createServer({port: 8443},
     *      listener) still requires listen().
     *
     *      listener may be given in any of these forms:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(socket) => any`, called with each accepted TLS connection (a TLSSocket; it extends Stream, not Socket);
     *      - a routing map object, whose keys are match patterns and whose values are handlers in these same forms (see mq.Routing); it matches messages, so a raw connection cannot be routed;
     *      - a path/address string: a directory or an `http(s)://` address, converted through the Handler constructor.
     *      The listener is required: it receives each TLSSocket directly, and a missing listener throws a parameter-not-optional error.
     *      @param options the secure context or the options used to create one
     *      @param listener the connection handler
     *      @return returns a TLSServer object with no port bound, which needs listen() to start
     *
     */
    function createServer(options: FIBJS.TlsOptions | Class_SecureContext | Class_SecureContextPromise, listener: Class_Handler | Class_HandlerPromise | (Class_Handler | Class_HandlerPromise)[] | FIBJS.HandlerMap | string | ((socket: Class_TLSSocket | Class_TLSSocketPromise)=>void)): Class_TLSServer;

    /**
     * @description Creates a SecureContext that holds the certificates, protocol versions and verification flags shared by TLS connections
     *
     *      A context is validated while it is created: an unknown version name, a conflicting
     *      secureProtocol/minVersion combination and unparsable or mismatching certificate material
     *      fail here instead of at handshake time (invalid PEM material reports ERR_INVALID_STATE). Without
     *      options an empty context is built. With isServer false (the default) the context behaves as
     *      a client: it inherits the default Mozilla trust store and requires a verified server
     *      certificate, while a server context has no CA of its own and does not require a client
     *      certificate. When options carries a `secureContext` key, that ready context is returned and
     *      the other TLS keys are ignored; this is how the connect forms accept {secureContext: ctx}.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "ca": null,                 // trusted CAs: PEM string/Buffer/X509Certificate or an array
     *          "cert": null,               // PEM certificate chain: leaf first, then intermediates
     *          "key": null,                // PEM private key matching cert; needs passphrase if encrypted
     *          "passphrase": null,         // passphrase of an encrypted private key or PFX
     *          "requestCert": true,        // ask the peer for a certificate
     *          "rejectUnverified": true,   // fail the handshake if that certificate does not verify
     *          "rejectUnauthorized": undefined, // require a peer certificate; client true, server false
     *          "minVersion": null,         // 'TLSv1' | 'TLSv1.1' | 'TLSv1.2' | 'TLSv1.3'
     *          "maxVersion": null,         // 'TLSv1' | 'TLSv1.1' | 'TLSv1.2' | 'TLSv1.3'
     *          "secureProtocol": null,     // legacy method name, e.g. 'TLSv1_2_method'
     *          "sessionTimeout": 7200,     // server-side resumable session lifetime in seconds
     *          "alpnProtocols": [],        // protocol names offered through ALPN
     *          "SNIResolver": null,        // (servername) => SecureContext, server only
     *          "SNICacheSize": 1024,       // number of cached SNI contexts
     *          "SNICacheTimeout": 300,     // lifetime of a cached SNI context in seconds
     *          "SNICacheIdleTimeout": 300, // idle lifetime of a cached SNI context in seconds
     *          "secureContext": null       // a ready context; when set, the other TLS keys are ignored
     *      })
     *      ```
     *
     *      ca/cert accept a PEM string, a Buffer, an X509Certificate or an array of them; a PEM string
     *      may concatenate several certificates. key and cert must be provided together, and the key is
     *      checked to match the certificate. Supplying ca completely replaces the Mozilla store, so the
     *      peer certificate must chain to one of the given CAs. requestCert, rejectUnverified and
     *      rejectUnauthorized control the verification described in the module concepts. minVersion
     *      and maxVersion cannot be combined with a legacy secureProtocol value that already fixes a
     *      version. sessionTimeout only affects a server context. The SNI options configure the
     *      server-side cache used by getSNIContext and are ignored on a client context.
     *
     *      @param options the options for creating the secure context
     *      @param isServer whether it is in server mode, default is false
     *      @return returns the created secure context
     *
     */
    function createSecureContext(options: {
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
    }, isServer?: boolean): Class_SecureContext;

    /**
     * @description Creates an empty SecureContext, optionally with the defaults of a server
     *
     *      Shorthand for createSecureContext({}, isServer). With isServer false the context trusts the
     *      default Mozilla roots and requires a verified server certificate; with true it behaves as a
     *      server: rejectUnauthorized defaults to false and the SNI callback is installed, so the
     *      context can serve setSNIContext/getSNIContext lookups.
     *      @param isServer whether it is in server mode, default is false
     *      @return returns the created secure context
     *
     */
    function createSecureContext(isServer?: boolean): Class_SecureContext;

    /**
     * @description The process-wide default SecureContext
     *
     *      Used when connect, new TLSSocket() or createSecureContext() is called without an explicit
     *      context. It is a client context, so the Mozilla roots are trusted; the same object is
     *      exposed here for inspection or reuse.
     *
     */
    const secureContext: Class_SecureContext;

    /**
     * @description Creates a TLS connection from an options object and waits for the handshake
     *
     *      The object is read twice: as connection options it uses `host` (default 'localhost'), `port`
     *      (default 0) and `timeout` (connect timeout in milliseconds, default 0), while the remaining
     *      keys are the TLS options of createSecureContext (`ca`, `cert`, `key`, `rejectUnverified`,
     *      `secureContext`, ...). host is also the server name sent as SNI and verified against the
     *      server certificate. The call blocks the current fiber, returns the connected TLSSocket (the
     *      declared Stream type is its base interface) and throws an Error with a verification code on
     *      failure. Use the listener or promise form for a
     *      non-blocking style.
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connect(options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Class_Stream;

    function connect(options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Creates a TLS connection from an options object and waits for the handshake
     *
     *      The object is read twice: as connection options it uses `host` (default 'localhost'), `port`
     *      (default 0) and `timeout` (connect timeout in milliseconds, default 0), while the remaining
     *      keys are the TLS options of createSecureContext (`ca`, `cert`, `key`, `rejectUnverified`,
     *      `secureContext`, ...). host is also the server name sent as SNI and verified against the
     *      server certificate. The call blocks the current fiber, returns the connected TLSSocket (the
     *      declared Stream type is its base interface) and throws an Error with a verification code on
     *      failure. Use the listener or promise form for a
     *      non-blocking style.
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connectSync(options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Class_Stream;

    /**
     * @description Creates a TLS connection from an options object and waits for the handshake
     *
     *      The object is read twice: as connection options it uses `host` (default 'localhost'), `port`
     *      (default 0) and `timeout` (connect timeout in milliseconds, default 0), while the remaining
     *      keys are the TLS options of createSecureContext (`ca`, `cert`, `key`, `rejectUnverified`,
     *      `secureContext`, ...). host is also the server name sent as SNI and verified against the
     *      server certificate. The call blocks the current fiber, returns the connected TLSSocket (the
     *      declared Stream type is its base interface) and throws an Error with a verification code on
     *      failure. Use the listener or promise form for a
     *      non-blocking style.
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connectAsync(options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Creates a TLS connection without blocking and reports the outcome through events
     *
     *      options selects one of the other entry forms: an options object (host/port/timeout plus the
     *      TLS options), an `ssl://` URL, or the remote port, in which case the host defaults to
     *      'localhost'. The call returns immediately; on success the 'connect' event fires with the
     *      TLSSocket, and on failure an 'error' event carries an Error with `code` and
     *      `args.servername` instead of throwing. Listen for the 'error' event, otherwise a failed
     *      handshake becomes an unhandled error.
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(options: FIBJS.TlsConnectOptions | string | number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a TLS connection without blocking and reports the outcome through events
     *
     *      options selects one of the other entry forms: an options object (host/port/timeout plus the
     *      TLS options), an `ssl://` URL, or the remote port, in which case the host defaults to
     *      'localhost'. The call returns immediately; on success the 'connect' event fires with the
     *      TLSSocket, and on failure an 'error' event carries an Error with `code` and
     *      `args.servername` instead of throwing. Listen for the 'error' event, otherwise a failed
     *      handshake becomes an unhandled error.
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(options: FIBJS.TlsConnectOptions | string | number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a TLS connection without blocking and reports the outcome through events
     *
     *      options selects one of the other entry forms: an options object (host/port/timeout plus the
     *      TLS options), an `ssl://` URL, or the remote port, in which case the host defaults to
     *      'localhost'. The call returns immediately; on success the 'connect' event fires with the
     *      TLSSocket, and on failure an 'error' event carries an Error with `code` and
     *      `args.servername` instead of throwing. Listen for the 'error' event, otherwise a failed
     *      handshake becomes an unhandled error.
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(options: FIBJS.TlsConnectOptions | string | number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking TLS connection to a port from an options object
     *
     *      The port is fixed, the host defaults to 'localhost' and options is the same object as in the
     *      blocking (port, host, options) form, so `host` inside it overrides the default. It returns
     *      immediately and reports the handshake through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(port: number, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking TLS connection to a port from an options object
     *
     *      The port is fixed, the host defaults to 'localhost' and options is the same object as in the
     *      blocking (port, host, options) form, so `host` inside it overrides the default. It returns
     *      immediately and reports the handshake through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(port: number, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking TLS connection to a port from an options object
     *
     *      The port is fixed, the host defaults to 'localhost' and options is the same object as in the
     *      blocking (port, host, options) form, so `host` inside it overrides the default. It returns
     *      immediately and reports the handshake through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(port: number, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking TLS connection to a host and port
     *
     *      The default context is used and the host is both the TCP target and the verified SNI name.
     *      The call returns immediately and reports the handshake through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking TLS connection to a host and port
     *
     *      The default context is used and the host is both the TCP target and the verified SNI name.
     *      The call returns immediately and reports the handshake through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking TLS connection to a host and port
     *
     *      The default context is used and the host is both the TCP target and the verified SNI name.
     *      The call returns immediately and reports the handshake through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking TLS connection to a host and port with explicit options
     *
     *      The full listener form: options supplies the TLS keys and the connect timeout, host is both
     *      the TCP target and the verified SNI name. It returns immediately and reports the handshake
     *      through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(port: number, host: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking TLS connection to a host and port with explicit options
     *
     *      The full listener form: options supplies the TLS keys and the connect timeout, host is both
     *      the TCP target and the verified SNI name. It returns immediately and reports the handshake
     *      through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(port: number, host: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking TLS connection to a host and port with explicit options
     *
     *      The full listener form: options supplies the TLS keys and the connect timeout, host is both
     *      the TCP target and the verified SNI name. It returns immediately and reports the handshake
     *      through the 'connect'/'error' events.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(port: number, host: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a blocking TLS connection to a host and port
     *
     *      The synchronous workhorse: connect(port), connect(port, host) and connect(port, host,
     *      options) all land here. host defaults to 'localhost' and options to an empty object, so
     *      connect(port, {ca}) is not a valid form - pass the host explicitly or use an options object
     *      as the single argument. The host is both the TCP target and the verified SNI name.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect, default is "localhost"
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connect(port: number, host?: string, options?: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Class_Stream;

    function connect(port: number, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    function connect(port: number, host: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    function connect(port: number, host: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Creates a blocking TLS connection to a host and port
     *
     *      The synchronous workhorse: connect(port), connect(port, host) and connect(port, host,
     *      options) all land here. host defaults to 'localhost' and options to an empty object, so
     *      connect(port, {ca}) is not a valid form - pass the host explicitly or use an options object
     *      as the single argument. The host is both the TCP target and the verified SNI name.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect, default is "localhost"
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connectSync(port: number, host?: string, options?: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Class_Stream;

    /**
     * @description Creates a blocking TLS connection to a host and port
     *
     *      The synchronous workhorse: connect(port), connect(port, host) and connect(port, host,
     *      options) all land here. host defaults to 'localhost' and options to an empty object, so
     *      connect(port, {ca}) is not a valid form - pass the host explicitly or use an options object
     *      as the single argument. The host is both the TCP target and the verified SNI name.
     *      @param port specifies the port number to connect
     *      @param host specifies the hostname to connect, default is "localhost"
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connectAsync(port: number, host?: string, options?: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL
     *
     *      The URL must carry the `ssl:` scheme and an explicit port, otherwise an invalid-argument
     *      error is thrown ("url must start with 'ssl:'" or "missing port in url"); the host part is
     *      the TCP target, the SNI name and the verified name. The default context supplies the trust
     *      store, so pass a SecureContext or an options object when the server certificate is not
     *      signed by a well-known CA.
     *      @param url specifies the URL to connect
     *      @param timeout specifies the connection timeout, default is 0
     *      @return returns the tls/ssl connection object
     *
     */
    function connect(url: string, timeout?: number): Class_Stream;

    function connect(url: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    function connect(url: string, timeout: number, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL
     *
     *      The URL must carry the `ssl:` scheme and an explicit port, otherwise an invalid-argument
     *      error is thrown ("url must start with 'ssl:'" or "missing port in url"); the host part is
     *      the TCP target, the SNI name and the verified name. The default context supplies the trust
     *      store, so pass a SecureContext or an options object when the server certificate is not
     *      signed by a well-known CA.
     *      @param url specifies the URL to connect
     *      @param timeout specifies the connection timeout, default is 0
     *      @return returns the tls/ssl connection object
     *
     */
    function connectSync(url: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL
     *
     *      The URL must carry the `ssl:` scheme and an explicit port, otherwise an invalid-argument
     *      error is thrown ("url must start with 'ssl:'" or "missing port in url"); the host part is
     *      the TCP target, the SNI name and the verified name. The default context supplies the trust
     *      store, so pass a SecureContext or an options object when the server certificate is not
     *      signed by a well-known CA.
     *      @param url specifies the URL to connect
     *      @param timeout specifies the connection timeout, default is 0
     *      @return returns the tls/ssl connection object
     *
     */
    function connectAsync(url: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL with an explicit context
     *
     *      Same as the plain URL form, but the given SecureContext supplies the trust store, the client
     *      certificate and the ALPN list instead of the default context.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param timeout specifies the connection timeout, default is 0
     *      @return returns the tls/ssl connection object
     *
     */
    function connect(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout?: number): Class_Stream;

    function connect(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    function connect(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout: number, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL with an explicit context
     *
     *      Same as the plain URL form, but the given SecureContext supplies the trust store, the client
     *      certificate and the ALPN list instead of the default context.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param timeout specifies the connection timeout, default is 0
     *      @return returns the tls/ssl connection object
     *
     */
    function connectSync(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout?: number): Class_Stream;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL with an explicit context
     *
     *      Same as the plain URL form, but the given SecureContext supplies the trust store, the client
     *      certificate and the ALPN list instead of the default context.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param timeout specifies the connection timeout, default is 0
     *      @return returns the tls/ssl connection object
     *
     */
    function connectAsync(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL and an options object
     *
     *      The TLS keys of options build the context as in the options-object form; its `host` and
     *      `port` keys are ignored because the URL provides both, while `timeout` still bounds the
     *      connect. A `secureContext` key inside options is honored.
     *      @param url specifies the URL to connect
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connect(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Class_Stream;

    function connect(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL and an options object
     *
     *      The TLS keys of options build the context as in the options-object form; its `host` and
     *      `port` keys are ignored because the URL provides both, while `timeout` still bounds the
     *      connect. A `secureContext` key inside options is honored.
     *      @param url specifies the URL to connect
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connectSync(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Class_Stream;

    /**
     * @description Creates a blocking TLS connection from an `ssl://` URL and an options object
     *
     *      The TLS keys of options build the context as in the options-object form; its `host` and
     *      `port` keys are ignored because the URL provides both, while `timeout` still bounds the
     *      connect. A `secureContext` key inside options is honored.
     *      @param url specifies the URL to connect
     *      @param options specifies the connection options
     *      @return returns the tls/ssl connection object
     *
     */
    function connectAsync(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL, with a connect listener
     *
     *      Returns immediately; the outcome is delivered through the 'connect'/'error' events. timeout
     *      bounds only the connect attempt (0 means no limit).
     *      @param url specifies the URL to connect
     *      @param timeout specifies the connection timeout, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(url: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL, with a connect listener
     *
     *      Returns immediately; the outcome is delivered through the 'connect'/'error' events. timeout
     *      bounds only the connect attempt (0 means no limit).
     *      @param url specifies the URL to connect
     *      @param timeout specifies the connection timeout, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(url: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL, with a connect listener
     *
     *      Returns immediately; the outcome is delivered through the 'connect'/'error' events. timeout
     *      bounds only the connect attempt (0 means no limit).
     *      @param url specifies the URL to connect
     *      @param timeout specifies the connection timeout, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(url: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL with an explicit context
     *
     *      Returns immediately; the given SecureContext is used for the handshake and the outcome is
     *      delivered through the 'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL with an explicit context
     *
     *      Returns immediately; the given SecureContext is used for the handshake and the outcome is
     *      delivered through the 'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL with an explicit context
     *
     *      Returns immediately; the given SecureContext is used for the handshake and the outcome is
     *      delivered through the 'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL with a context and a timeout
     *
     *      The most explicit URL listener form: secureContext supplies the handshake configuration,
     *      timeout bounds the connect attempt and the outcome is delivered through the
     *      'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param timeout specifies the connection timeout, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL with a context and a timeout
     *
     *      The most explicit URL listener form: secureContext supplies the handshake configuration,
     *      timeout bounds the connect attempt and the outcome is delivered through the
     *      'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param timeout specifies the connection timeout, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL with a context and a timeout
     *
     *      The most explicit URL listener form: secureContext supplies the handshake configuration,
     *      timeout bounds the connect attempt and the outcome is delivered through the
     *      'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param secureContext specifies the secure context
     *      @param timeout specifies the connection timeout, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(url: string, secureContext: Class_SecureContext | Class_SecureContextPromise, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL and an options object
     *
     *      Returns immediately; the TLS keys of options build the context while its `host`, `port` and
     *      `timeout` keys are ignored (the URL provides the target), and the outcome is delivered
     *      through the 'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connect(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL and an options object
     *
     *      Returns immediately; the TLS keys of options build the context while its `host`, `port` and
     *      `timeout` keys are ignored (the URL provides the target), and the outcome is delivered
     *      through the 'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectSync(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Creates a non-blocking connection from an `ssl://` URL and an options object
     *
     *      Returns immediately; the TLS keys of options build the context while its `host`, `port` and
     *      `timeout` keys are ignored (the URL provides the target), and the outcome is delivered
     *      through the 'connect'/'error' events.
     *      @param url specifies the URL to connect
     *      @param options specifies the connection options
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    function connectAsync(url: string, options: {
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
        alpnProtocols?: string[];
        host?: string;
        port?: number;
        timeout?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

}

