/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/X509Certificate.d.ts" />
/// <reference path="../interface/KeyObject.d.ts" />
/**
 * @description A TLS configuration shared by connections: certificates, trust store, protocol versions, ALPN list and verification flags
 *
 *  A SecureContext is created once and passed to connect, TLSSocket and TLSServer. Its options are
 *  parsed and validated at creation time, so the getters below report the effective configuration.
 *  The context itself cannot be modified except for its SNI table: changing a server's certificate
 *  means creating a new context and handing it to setSecureContext().
 *
 *  Concepts:
 *
 *  - **Client and server defaults**: a client context (isServer false) inherits the default Mozilla
 *    root store and requires a verified server certificate (requestCert true, rejectUnauthorized
 *    true, rejectUnverified true); a server context (isServer true) has no CA of its own, does
 *    not ask for a client certificate (requestCert false, rejectUnauthorized false) and installs
 *    the SNI callback. Setting requestCert false selects OpenSSL's SSL_VERIFY_NONE mode and
 *    disables peer certificate verification entirely. Otherwise the mode is SSL_VERIFY_PEER and
 *    SSL_VERIFY_FAIL_IF_NO_PEER_CERT is added when rejectUnauthorized is true; the verify callback
 *    accepts every certificate when either rejectUnauthorized or rejectUnverified is false.
 *  - **Verification flags**: requestCert, rejectUnverified and rejectUnauthorized report the
 *    effective OpenSSL verify mode and callback of the context, not the result of a particular
 *    connection. Because rejectUnauthorized false or rejectUnverified false installs the
 *    accept-all callback, both getters can report false at the same time on such a context; the
 *    handshake still has to succeed for the connection to be usable.
 *  - **SNI**: a server context resolves the names sent by clients through SNICallback or the
 *    entries registered with setSNIContext. With SNICache enabled (the default) a successful
 *    resolved context is cached by server name and the callback only runs on a cache miss
 *    (undefined results, errors and results for a removed entry are not cached); with
 *    SNICache false (or SNICacheSize 0) the callback runs for every handshake and no SNI
 *    entries are retained. SNICallback is called as `(servername, callback)` with an
 *    error-first callback: `callback(err, context)` selects the SecureContext, an Error
 *    fails the handshake, and an undefined/null context keeps the default context; the
 *    callback may be invoked asynchronously. getSNIContext(servername, auto_resolve) consults
 *    the cache and, with auto_resolve true, runs SNICallback; the cache is bounded by
 *    SNICacheSize and expired by SNICacheTimeout/SNICacheIdleTimeout. The selected SNI
 *    context stays alive for the connection lifetime even after cache removal; its full policy is
 *    applied to that handshake: verify mode/callback and X509 verify parameters, options, protocol
 *    range, TLS 1.3 ciphersuites, ECDH group list and ALPN list. Each context has a unique session
 *    id context, so sessions do not resume across different SNI contexts. The server's session
 *    cache/ticket storage and sessionTimeout remain attached to the main server context.
 *    getSNIContext only looks up the server-side table. A server context with alpnProtocols sends
 *    a fatal no_application_protocol alert when the client offers no common protocol.
 *  - **Sessions**: sessionTimeout is the session lifetime in seconds (default 7200, negative
 *    values are rejected). A client context keeps a bounded cache (64
 *    entries) keyed by target host, SNI/verification name, port and effective verification policy,
 *    and TLSSocket exposes isSessionReused(); a server context enables a bounded internal OpenSSL
 *    session/ticket cache (2048 entries). There is no session object API (no
 *    getSession/setSession): a resumed session is chosen automatically only for an identical key,
 *    so changing the trust policy, SNI name or target host performs a full handshake instead of
 *    bypassing verification.
 *  - **Shape**: the context exposes the effective ca, key, cert and flag getters plus the SNI
 *    table methods (setSNIContext); handshakeTimeout is the server-side handshake timeout in
 *    milliseconds (default 120000, 0 disables) read from TlsOptions when the context is created.
 *
 *  Obtained from:
 *  - `tls.createSecureContext(options[, isServer])` — the normal way;
 *  - `tls.secureContext` — the process-wide default context;
 *  - the `secureContext` key inside the options of connect/TLSServer/TLSHandler — reused as it is.
 *
 *  Example 1 — creating a context from PEM material and reading it back:
 *  ```JavaScript
 *  const tls = require('tls');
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
 *
 *  // PEM strings, Buffers and X509Certificate objects are all accepted
 *  const ctx = tls.createSecureContext({
 *      key: Buffer.from(pk.privateKey.export({ format: 'pem' })),
 *      cert: cert,
 *      minVersion: 'TLSv1.2',
 *      maxVersion: 'TLSv1.3',
 *      sessionTimeout: 600
 *  });
 *
 *  console.log(ctx.cert.subject); // CN=localhost
 *  console.log(ctx.minVersion, ctx.maxVersion); // TLSv1.2 TLSv1.3
 *  console.log(ctx.sessionTimeout); // 600
 *  console.log(ctx.requestCert, ctx.rejectUnauthorized); // true true
 *  ```
 *
 *  Example 2 — resolving the certificate of a server name through SNI:
 *  ```JavaScript
 *  const tls = require('tls');
 *  const net = require('net');
 *  const crypto = require('crypto');
 *
 *  const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
 *  function certFor(cn) {
 *      return crypto.generateX509Certificate({
 *          subject: { CN: cn },
 *          publicKey: pk.privateKey,
 *          serialNumber: 2,
 *          notBefore: new Date(Date.now() - 1000),
 *          notAfter: new Date(Date.now() + 1 * 86400000),
 *          signature: { digest: 'sha256', key: pk.privateKey }
 *      });
 *  }
 *
 *  // the callback builds a context for every server name the client asks for;
 *  // the server then presents the matching certificate
 *  const server = tls.createServer({
 *      key: pk.privateKey,
 *      cert: certFor('default.local'),
 *      SNICallback: (name, cb) => cb(null, tls.createSecureContext({
 *          key: pk.privateKey,
 *          cert: certFor(name)
 *      }, true))
 *  }, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  // the server name is sent during the handshake as the SNI extension, so the
 *  // client can choose the certificate without a DNS entry for the name
 *  const raw = net.connect(server.address().port, '127.0.0.1');
 *  const socket = new tls.TLSSocket({ requestCert: false, rejectUnverified: false });
 *  socket.connect(raw, 'shop.local');
 *  console.log(socket.getPeerX509Certificate().subject); // CN=shop.local
 *  socket.write('sni');
 *  console.log(socket.read().toString()); // sni
 *
 *  socket.close();
 *  server.stop();
 *  ```
 *
 */
declare class Class_SecureContext extends Class_object {
    /**
     * @description SecureContext constructor, creates a context with default settings
     *
     *      The constructor form of tls.createSecureContext. The empty form builds a client context:
     *      it trusts the bundled Mozilla roots and requires a verified server certificate, which is
     *      the shape connect() uses when no context is given. The options form accepts the same
     *      record as tls.createSecureContext (ca, cert, key, minVersion, alpnProtocols, ...) and the
     *      second argument selects the server defaults, so the constructor can replace the factory
     *      everywhere. Invalid certificate or key material fails with the same errors as the
     *      factory.
     *
     *      Example — a client context from the constructor reports the client defaults:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = new tls.SecureContext();
     *      console.log(ctx.rejectUnauthorized, ctx.requestCert); // true true
     *      ```
     *
     */
    constructor();

    /**
     * @description SecureContext constructor, creates an empty context with the server defaults
     *
     *      The boolean form of tls.createSecureContext: true builds the server context the factory
     *      returns for createSecureContext(undefined, true) — requestCert and rejectUnauthorized
     *      default to false (requestCert false disables verification) and the SNI callback is
     *      installed — while false is the same as the empty constructor.
     *
     *      Example — the server form accepts unverified peers by default:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = new tls.SecureContext(true);
     *      console.log(ctx.rejectUnauthorized, ctx.requestCert); // false false
     *      ```
     *
     *      @param isServer whether the context uses the server defaults
     *
     */
    constructor(isServer: boolean);

    /**
     * @description SecureContext constructor, creates a context from TLS options
     *
     *      options carries the same fields as the first argument of tls.createSecureContext, and
     *      isServer selects the server defaults (rejectUnauthorized false and an installed SNI
     *      callback) exactly like the second argument of the factory. A secureContext field inside
     *      options returns that prepared context as it is, without building a new one.
     *
     *      Example — a server context with an explicit protocol floor:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = new tls.SecureContext({ minVersion: 'TLSv1.2' }, true);
     *      console.log(ctx.minVersion, ctx.rejectUnauthorized); // TLSv1.2 false
     *      ```
     *
     *      @param options the TLS options record
     *      @param isServer whether the context uses the server defaults, default is false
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
     * @description The trusted CA certificates of the context
     *
     *      An X509Certificate chain whose head is the configured ca (a PEM string may hold several
     *      certificates); the remaining certificates are available through issuerCertificate. A
     *      client context without an explicit ca reports the bundled Mozilla root store, while a
     *      server context without ca reports undefined.
     *
     */
    readonly ca: Class_X509Certificate | undefined;

    /**
     * @description The private key of the context
     *
     *      The KeyObject built from the key option, checked against the certificate at creation time;
     *      undefined when the context has no key. The matching certificate is exposed by cert.
     *
     */
    readonly key: Class_KeyObject | undefined;

    /**
     * @description The certificate chain of the context
     *
     *      The leaf X509Certificate built from the cert option; the rest of the configured chain
     *      is available through issuerCertificate. It is undefined when no certificate was
     *      configured.
     *
     */
    readonly cert: Class_X509Certificate | undefined;

    /**
     * @description The maximum TLS version allowed by the context
     *
     *      One of 'TLSv1', 'TLSv1.1', 'TLSv1.2' or 'TLSv1.3', or undefined when maxVersion was not
     *      set. A legacy secureProtocol value that fixes a version may set both bounds, in which case
     *      both getters report that version.
     *
     */
    readonly maxVersion: string | undefined;

    /**
     * @description The minimum TLS version allowed by the context
     *
     *      One of 'TLSv1', 'TLSv1.1', 'TLSv1.2' or 'TLSv1.3', or undefined when minVersion was not
     *      set. See maxVersion for the interaction with a legacy secureProtocol value.
     *
     */
    readonly minVersion: string | undefined;

    /**
     * @description The OpenSSL method name behind the context
     *
     *      Normally 'TLS_method'; 'TLS_client_method' or 'TLS_server_method' when a legacy
     *      secureProtocol selected one. A legacy method that also fixes a version (for example
     *      'TLSv1_2_method') still reports TLS_method here while minVersion/maxVersion report the fixed
     *      version.
     *
     */
    readonly secureProtocol: string | undefined;

    /**
     * @description Whether the context asks the peer for a certificate
     *
     *      Reported from the effective OpenSSL verify mode. Defaults: true for a client context and
     *      false for a server context. requestCert false sets SSL_VERIFY_NONE, which disables peer
     *      certificate verification entirely, so the handshake succeeds whatever the peer presents.
     *
     */
    readonly requestCert: boolean;

    /**
     * @description Whether the context rejects a peer certificate that fails verification
     *
     *      Reports the effective callback (true when no accept-all callback is installed). When false,
     *      OpenSSL's verify callback accepts every certificate. requestCert false also reports true
     *      here because no callback is installed, while rejectUnauthorized:false makes the getter
     *      false as well because it installs the accept-all callback.
     *
     */
    readonly rejectUnverified: boolean;

    /**
     * @description Whether a missing peer certificate fails the handshake
     *
     *      Default true on a client context and false on a server context. On a server, false means a
     *      client without a certificate is still accepted; true adds
     *      SSL_VERIFY_FAIL_IF_NO_PEER_CERT (only when requestCert is true). On a client,
     *      rejectUnauthorized:false installs the accept-all verify callback, so certificate validation
     *      is disabled; use rejectUnauthorized:true with requestCert:true to enforce verification.
     *
     */
    readonly rejectUnauthorized: boolean;

    /**
     * @description The lifetime of a resumable session, in seconds
     *
     *      Default 7200. Negative values are rejected with ERR_INVALID_ARG_VALUE. Applies to the
     *      server-side OpenSSL session cache and to the client session cache entries; expired entries
     *      are not reused. Clients cache at most 64 sessions per SecureContext and servers bound the
     *      internal cache to 2048 entries. See TLSSocket#isSessionReused().
     *
     */
    readonly sessionTimeout: number;

    /**
     * @description Registers a SecureContext for a server name
     *
     *      Server contexts only. The entry is used when a client sends the name as SNI and replaces
     *      any previous entry for the same name; it is not resolved through SNICallback. The context
     *      is used by handshakes immediately, so provide a fully configured one.
     *
     *      Example — registering, looking up and removing SNI contexts:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const certA = crypto.generateX509Certificate({
     *          subject: { CN: 'a.local' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const certB = crypto.generateX509Certificate({
     *          subject: { CN: 'b.local' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 4,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      const ctx = tls.createSecureContext({ key: pk.privateKey, cert: certA }, true);
     *
     *      // register one context per server name; the options form creates the context
     *      // on the fly, the same as an explicit tls.createSecureContext call
     *      ctx.setSNIContext('a.local', { key: pk.privateKey, cert: certA });
     *      ctx.setSNIContext('b.local',
     *          tls.createSecureContext({ key: pk.privateKey, cert: certB }, true));
     *      console.log(ctx.getSNIContext('b.local').cert.subject); // CN=b.local
     *
     *      ctx.removeSNIContext('a.local');
     *      console.log(ctx.getSNIContext('a.local')); // undefined
     *
     *      ctx.clearSNIContexts();
     *      console.log(ctx.getSNIContext('b.local')); // undefined
     *      ```
     *      @param servername the server name
     *      @param context the secure context
     *
     */
    setSNIContext(servername: string, context: Class_SecureContext | Class_SecureContextPromise): void;

    /**
     * @description Registers a SecureContext built from options for a server name
     *
     *      The options are passed to tls.createSecureContext with isServer true and validated on the
     *      spot; equivalent to building the context yourself and calling the other overload. Only the
     *      SNI table entry differs: it is replaced when the name was already registered.
     *      @param servername the server name
     *      @param options options needed to create a secure context with tls.createSecureContext
     *
     */
    setSNIContext(servername: string, options: {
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

    /**
     * @description Looks up the SecureContext registered for a server name
     *
     *      Returns the cached context, or undefined when the name is unknown. With auto_resolve false
     *      only explicitly registered entries are returned; with true SNICallback runs when the
     *      name is not cached (and a resolved context is cached when SNICache is enabled). That path
     *      is asynchronous, so the call yields the fiber while the callback runs; it returns
     *      undefined when the callback supplies no context and propagates a callback error.
     *      Server-side only.
     *
     *      Example — a callback consulted through auto_resolve, then the cached entry:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      // SNICallback is called for names that are not in the cache; auto_resolve
     *      // asks getSNIContext() to run it, otherwise only cached entries are returned
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          SNICallback: (name, cb) => cb(null, name === 'known.local'
     *              ? tls.createSecureContext({ key: pk.privateKey, cert }, true)
     *              : undefined)
     *      }, true);
     *
     *      console.log(ctx.getSNIContext('known.local', true).cert.subject); // CN=localhost
     *      console.log(ctx.getSNIContext('unknown.local', true)); // undefined
     *      console.log(ctx.getSNIContext('known.local').cert.subject); // cached: CN=localhost
     *      ```
     *      @param servername the server name
     *      @param auto_resolve whether to create the context automatically
     *      @return the specified secure context
     *
     */
    getSNIContext(servername: string, auto_resolve?: boolean): Class_SecureContext | undefined;

    getSNIContext(servername: string, callback: (err: Error | undefined | null, retVal: Class_SecureContext | undefined)=>any): void;

    getSNIContext(servername: string, auto_resolve: boolean, callback: (err: Error | undefined | null, retVal: Class_SecureContext | undefined)=>any): void;

    /**
     * @description Looks up the SecureContext registered for a server name
     *
     *      Returns the cached context, or undefined when the name is unknown. With auto_resolve false
     *      only explicitly registered entries are returned; with true SNICallback runs when the
     *      name is not cached (and a resolved context is cached when SNICache is enabled). That path
     *      is asynchronous, so the call yields the fiber while the callback runs; it returns
     *      undefined when the callback supplies no context and propagates a callback error.
     *      Server-side only.
     *
     *      Example — a callback consulted through auto_resolve, then the cached entry:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      // SNICallback is called for names that are not in the cache; auto_resolve
     *      // asks getSNIContext() to run it, otherwise only cached entries are returned
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          SNICallback: (name, cb) => cb(null, name === 'known.local'
     *              ? tls.createSecureContext({ key: pk.privateKey, cert }, true)
     *              : undefined)
     *      }, true);
     *
     *      console.log(ctx.getSNIContext('known.local', true).cert.subject); // CN=localhost
     *      console.log(ctx.getSNIContext('unknown.local', true)); // undefined
     *      console.log(ctx.getSNIContext('known.local').cert.subject); // cached: CN=localhost
     *      ```
     *      @param servername the server name
     *      @param auto_resolve whether to create the context automatically
     *      @return the specified secure context
     *
     */
    getSNIContextSync(servername: string, auto_resolve?: boolean): Class_SecureContext | undefined;

    /**
     * @description Looks up the SecureContext registered for a server name
     *
     *      Returns the cached context, or undefined when the name is unknown. With auto_resolve false
     *      only explicitly registered entries are returned; with true SNICallback runs when the
     *      name is not cached (and a resolved context is cached when SNICache is enabled). That path
     *      is asynchronous, so the call yields the fiber while the callback runs; it returns
     *      undefined when the callback supplies no context and propagates a callback error.
     *      Server-side only.
     *
     *      Example — a callback consulted through auto_resolve, then the cached entry:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      // SNICallback is called for names that are not in the cache; auto_resolve
     *      // asks getSNIContext() to run it, otherwise only cached entries are returned
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          SNICallback: (name, cb) => cb(null, name === 'known.local'
     *              ? tls.createSecureContext({ key: pk.privateKey, cert }, true)
     *              : undefined)
     *      }, true);
     *
     *      console.log(ctx.getSNIContext('known.local', true).cert.subject); // CN=localhost
     *      console.log(ctx.getSNIContext('unknown.local', true)); // undefined
     *      console.log(ctx.getSNIContext('known.local').cert.subject); // cached: CN=localhost
     *      ```
     *      @param servername the server name
     *      @param auto_resolve whether to create the context automatically
     *      @return the specified secure context
     *
     */
    getSNIContextAsync(servername: string, auto_resolve?: boolean): Promise<Class_SecureContextPromise | undefined>;

    /**
     * @description Removes the context registered for a server name
     *
     *      Removing a name that is not registered is a no-op; the other entries are left untouched.
     *      Use clearSNIContexts() to drop all of them.
     *      @param servername the server name
     *
     */
    removeSNIContext(servername: string): void;

    /**
     * @description Removes all contexts registered for server names
     *
     *      Only the SNI table is emptied; the callback, the cache limits and the default certificate of
     *      the context are unaffected, so the next lookup of an unknown name calls SNICallback again.
     *
     */
    clearSNIContexts(): void;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/X509Certificate.d.ts" />
/// <reference path="../interface/KeyObject.d.ts" />
/**
 * The promise variant of the SecureContext class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_SecureContextPromise extends Class_object {
    /**
     * @description SecureContext constructor, creates a context with default settings
     *
     *      The constructor form of tls.createSecureContext. The empty form builds a client context:
     *      it trusts the bundled Mozilla roots and requires a verified server certificate, which is
     *      the shape connect() uses when no context is given. The options form accepts the same
     *      record as tls.createSecureContext (ca, cert, key, minVersion, alpnProtocols, ...) and the
     *      second argument selects the server defaults, so the constructor can replace the factory
     *      everywhere. Invalid certificate or key material fails with the same errors as the
     *      factory.
     *
     *      Example — a client context from the constructor reports the client defaults:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = new tls.SecureContext();
     *      console.log(ctx.rejectUnauthorized, ctx.requestCert); // true true
     *      ```
     *
     */
    constructor();

    /**
     * @description SecureContext constructor, creates an empty context with the server defaults
     *
     *      The boolean form of tls.createSecureContext: true builds the server context the factory
     *      returns for createSecureContext(undefined, true) — requestCert and rejectUnauthorized
     *      default to false (requestCert false disables verification) and the SNI callback is
     *      installed — while false is the same as the empty constructor.
     *
     *      Example — the server form accepts unverified peers by default:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = new tls.SecureContext(true);
     *      console.log(ctx.rejectUnauthorized, ctx.requestCert); // false false
     *      ```
     *
     *      @param isServer whether the context uses the server defaults
     *
     */
    constructor(isServer: boolean);

    /**
     * @description SecureContext constructor, creates a context from TLS options
     *
     *      options carries the same fields as the first argument of tls.createSecureContext, and
     *      isServer selects the server defaults (rejectUnauthorized false and an installed SNI
     *      callback) exactly like the second argument of the factory. A secureContext field inside
     *      options returns that prepared context as it is, without building a new one.
     *
     *      Example — a server context with an explicit protocol floor:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = new tls.SecureContext({ minVersion: 'TLSv1.2' }, true);
     *      console.log(ctx.minVersion, ctx.rejectUnauthorized); // TLSv1.2 false
     *      ```
     *
     *      @param options the TLS options record
     *      @param isServer whether the context uses the server defaults, default is false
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
     * @description The trusted CA certificates of the context
     *
     *      An X509Certificate chain whose head is the configured ca (a PEM string may hold several
     *      certificates); the remaining certificates are available through issuerCertificate. A
     *      client context without an explicit ca reports the bundled Mozilla root store, while a
     *      server context without ca reports undefined.
     *
     */
    readonly ca: Class_X509Certificate | undefined;

    /**
     * @description The private key of the context
     *
     *      The KeyObject built from the key option, checked against the certificate at creation time;
     *      undefined when the context has no key. The matching certificate is exposed by cert.
     *
     */
    readonly key: Class_KeyObject | undefined;

    /**
     * @description The certificate chain of the context
     *
     *      The leaf X509Certificate built from the cert option; the rest of the configured chain
     *      is available through issuerCertificate. It is undefined when no certificate was
     *      configured.
     *
     */
    readonly cert: Class_X509Certificate | undefined;

    /**
     * @description The maximum TLS version allowed by the context
     *
     *      One of 'TLSv1', 'TLSv1.1', 'TLSv1.2' or 'TLSv1.3', or undefined when maxVersion was not
     *      set. A legacy secureProtocol value that fixes a version may set both bounds, in which case
     *      both getters report that version.
     *
     */
    readonly maxVersion: string | undefined;

    /**
     * @description The minimum TLS version allowed by the context
     *
     *      One of 'TLSv1', 'TLSv1.1', 'TLSv1.2' or 'TLSv1.3', or undefined when minVersion was not
     *      set. See maxVersion for the interaction with a legacy secureProtocol value.
     *
     */
    readonly minVersion: string | undefined;

    /**
     * @description The OpenSSL method name behind the context
     *
     *      Normally 'TLS_method'; 'TLS_client_method' or 'TLS_server_method' when a legacy
     *      secureProtocol selected one. A legacy method that also fixes a version (for example
     *      'TLSv1_2_method') still reports TLS_method here while minVersion/maxVersion report the fixed
     *      version.
     *
     */
    readonly secureProtocol: string | undefined;

    /**
     * @description Whether the context asks the peer for a certificate
     *
     *      Reported from the effective OpenSSL verify mode. Defaults: true for a client context and
     *      false for a server context. requestCert false sets SSL_VERIFY_NONE, which disables peer
     *      certificate verification entirely, so the handshake succeeds whatever the peer presents.
     *
     */
    readonly requestCert: boolean;

    /**
     * @description Whether the context rejects a peer certificate that fails verification
     *
     *      Reports the effective callback (true when no accept-all callback is installed). When false,
     *      OpenSSL's verify callback accepts every certificate. requestCert false also reports true
     *      here because no callback is installed, while rejectUnauthorized:false makes the getter
     *      false as well because it installs the accept-all callback.
     *
     */
    readonly rejectUnverified: boolean;

    /**
     * @description Whether a missing peer certificate fails the handshake
     *
     *      Default true on a client context and false on a server context. On a server, false means a
     *      client without a certificate is still accepted; true adds
     *      SSL_VERIFY_FAIL_IF_NO_PEER_CERT (only when requestCert is true). On a client,
     *      rejectUnauthorized:false installs the accept-all verify callback, so certificate validation
     *      is disabled; use rejectUnauthorized:true with requestCert:true to enforce verification.
     *
     */
    readonly rejectUnauthorized: boolean;

    /**
     * @description The lifetime of a resumable session, in seconds
     *
     *      Default 7200. Negative values are rejected with ERR_INVALID_ARG_VALUE. Applies to the
     *      server-side OpenSSL session cache and to the client session cache entries; expired entries
     *      are not reused. Clients cache at most 64 sessions per SecureContext and servers bound the
     *      internal cache to 2048 entries. See TLSSocket#isSessionReused().
     *
     */
    readonly sessionTimeout: number;

    /**
     * @description Registers a SecureContext for a server name
     *
     *      Server contexts only. The entry is used when a client sends the name as SNI and replaces
     *      any previous entry for the same name; it is not resolved through SNICallback. The context
     *      is used by handshakes immediately, so provide a fully configured one.
     *
     *      Example — registering, looking up and removing SNI contexts:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const certA = crypto.generateX509Certificate({
     *          subject: { CN: 'a.local' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *      const certB = crypto.generateX509Certificate({
     *          subject: { CN: 'b.local' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 4,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      const ctx = tls.createSecureContext({ key: pk.privateKey, cert: certA }, true);
     *
     *      // register one context per server name; the options form creates the context
     *      // on the fly, the same as an explicit tls.createSecureContext call
     *      ctx.setSNIContext('a.local', { key: pk.privateKey, cert: certA });
     *      ctx.setSNIContext('b.local',
     *          tls.createSecureContext({ key: pk.privateKey, cert: certB }, true));
     *      console.log(ctx.getSNIContext('b.local').cert.subject); // CN=b.local
     *
     *      ctx.removeSNIContext('a.local');
     *      console.log(ctx.getSNIContext('a.local')); // undefined
     *
     *      ctx.clearSNIContexts();
     *      console.log(ctx.getSNIContext('b.local')); // undefined
     *      ```
     *      @param servername the server name
     *      @param context the secure context
     *
     */
    setSNIContext(servername: string, context: Class_SecureContext | Class_SecureContextPromise): void;

    /**
     * @description Registers a SecureContext built from options for a server name
     *
     *      The options are passed to tls.createSecureContext with isServer true and validated on the
     *      spot; equivalent to building the context yourself and calling the other overload. Only the
     *      SNI table entry differs: it is replaced when the name was already registered.
     *      @param servername the server name
     *      @param options options needed to create a secure context with tls.createSecureContext
     *
     */
    setSNIContext(servername: string, options: {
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

    /**
     * @description Looks up the SecureContext registered for a server name
     *
     *      Returns the cached context, or undefined when the name is unknown. With auto_resolve false
     *      only explicitly registered entries are returned; with true SNICallback runs when the
     *      name is not cached (and a resolved context is cached when SNICache is enabled). That path
     *      is asynchronous, so the call yields the fiber while the callback runs; it returns
     *      undefined when the callback supplies no context and propagates a callback error.
     *      Server-side only.
     *
     *      Example — a callback consulted through auto_resolve, then the cached entry:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      // SNICallback is called for names that are not in the cache; auto_resolve
     *      // asks getSNIContext() to run it, otherwise only cached entries are returned
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          SNICallback: (name, cb) => cb(null, name === 'known.local'
     *              ? tls.createSecureContext({ key: pk.privateKey, cert }, true)
     *              : undefined)
     *      }, true);
     *
     *      console.log(ctx.getSNIContext('known.local', true).cert.subject); // CN=localhost
     *      console.log(ctx.getSNIContext('unknown.local', true)); // undefined
     *      console.log(ctx.getSNIContext('known.local').cert.subject); // cached: CN=localhost
     *      ```
     *      @param servername the server name
     *      @param auto_resolve whether to create the context automatically
     *      @return the specified secure context
     *
     */
    getSNIContext(servername: string, auto_resolve?: boolean): Promise<Class_SecureContextPromise | undefined>;

    /**
     * @description Looks up the SecureContext registered for a server name
     *
     *      Returns the cached context, or undefined when the name is unknown. With auto_resolve false
     *      only explicitly registered entries are returned; with true SNICallback runs when the
     *      name is not cached (and a resolved context is cached when SNICache is enabled). That path
     *      is asynchronous, so the call yields the fiber while the callback runs; it returns
     *      undefined when the callback supplies no context and propagates a callback error.
     *      Server-side only.
     *
     *      Example — a callback consulted through auto_resolve, then the cached entry:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      // SNICallback is called for names that are not in the cache; auto_resolve
     *      // asks getSNIContext() to run it, otherwise only cached entries are returned
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          SNICallback: (name, cb) => cb(null, name === 'known.local'
     *              ? tls.createSecureContext({ key: pk.privateKey, cert }, true)
     *              : undefined)
     *      }, true);
     *
     *      console.log(ctx.getSNIContext('known.local', true).cert.subject); // CN=localhost
     *      console.log(ctx.getSNIContext('unknown.local', true)); // undefined
     *      console.log(ctx.getSNIContext('known.local').cert.subject); // cached: CN=localhost
     *      ```
     *      @param servername the server name
     *      @param auto_resolve whether to create the context automatically
     *      @return the specified secure context
     *
     */
    getSNIContextSync(servername: string, auto_resolve?: boolean): Class_SecureContext | undefined;

    /**
     * @description Looks up the SecureContext registered for a server name
     *
     *      Returns the cached context, or undefined when the name is unknown. With auto_resolve false
     *      only explicitly registered entries are returned; with true SNICallback runs when the
     *      name is not cached (and a resolved context is cached when SNICache is enabled). That path
     *      is asynchronous, so the call yields the fiber while the callback runs; it returns
     *      undefined when the callback supplies no context and propagates a callback error.
     *      Server-side only.
     *
     *      Example — a callback consulted through auto_resolve, then the cached entry:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: { CN: 'localhost' },
     *          publicKey: pk.privateKey,
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      // SNICallback is called for names that are not in the cache; auto_resolve
     *      // asks getSNIContext() to run it, otherwise only cached entries are returned
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          SNICallback: (name, cb) => cb(null, name === 'known.local'
     *              ? tls.createSecureContext({ key: pk.privateKey, cert }, true)
     *              : undefined)
     *      }, true);
     *
     *      console.log(ctx.getSNIContext('known.local', true).cert.subject); // CN=localhost
     *      console.log(ctx.getSNIContext('unknown.local', true)); // undefined
     *      console.log(ctx.getSNIContext('known.local').cert.subject); // cached: CN=localhost
     *      ```
     *      @param servername the server name
     *      @param auto_resolve whether to create the context automatically
     *      @return the specified secure context
     *
     */
    getSNIContextAsync(servername: string, auto_resolve?: boolean): Promise<Class_SecureContextPromise | undefined>;

    /**
     * @description Removes the context registered for a server name
     *
     *      Removing a name that is not registered is a no-op; the other entries are left untouched.
     *      Use clearSNIContexts() to drop all of them.
     *      @param servername the server name
     *
     */
    removeSNIContext(servername: string): void;

    /**
     * @description Removes all contexts registered for server names
     *
     *      Only the SNI table is emptied; the callback, the cache limits and the default certificate of
     *      the context are unaffected, so the next lookup of an unknown name calls SNICallback again.
     *
     */
    clearSNIContexts(): void;

}


declare namespace Class_SecureContext {
    const promises: FIBJS.GeneralObject;
}
