/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Handler.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/TLSSocket.d.ts" />
/**
 * @description A TLS protocol handler: it upgrades each accepted raw stream to TLS and invokes the wrapped handler with the resulting TLSSocket
 *
 *  TLSHandler is the bridge between a plain stream server and TLS. Use it where a connection
 *  handler is expected - net.createServer, new net.TcpServer(...) or another stream server - and it
 *  performs the handshake of every connection before the handoff. It is logically equivalent to:
 *  ```JavaScript
 *  // fragment: logical equivalent of invoking with a TLS context
 *  const invoke = (stream, hdlr, ctx) => {
 *      const socket = new tls.TLSSocket(ctx);
 *      socket.accept(stream);
 *      hdlr.invoke(socket);
 *      socket.close();
 *  };
 *  ```
 *  TLSServer is the higher-level combination of a TCP server and this handler; use TLSHandler when
 *  the server already exists (a custom TCP server, a shared port, an existing listener) and
 *  TLSServer when a complete TLS server is wanted.
 *
 *  Concepts:
 *
 *  - **Invoke flow**: for every stream passed to invoke(), the handler performs the server-side
 *    handshake with its context, calls the wrapped handler with the TLSSocket and closes the TLS
 *    socket when the handler returns. A handshake failure aborts the connection and is reported to
 *    the caller - the owning TCP server logs it and closes the raw stream - so the wrapped handler
 *    simply never runs.
 *  - **Context**: the same SecureContext (with its certificates, ALPN list, verification flags and
 *    SNI table) is used for all connections. setSecureContext() swaps it for connections accepted
 *    afterwards without restarting the listener.
 *  - **Handler forms**: the wrapped handler accepts a function, an array of handlers, a routing map
 *    object or a path/address string, normalized exactly like the net.TcpServer listener. Routing
 *    is not supported at the TLS layer (isRouting() is false), because a raw stream has no message
 *    to route.
 *  - **Notes**: the class is exported as tls.Handler and wraps an already accepted
 *    connection (the handler a tls.Server invokes for each connection).
 *
 *  Obtained from:
 *  - `tls.Handler` — the class alias of the tls module;
 *  - `new tls.Handler(context|options, handler)` — an explicit instance.
 *
 *  Example 1 — wrapping a net server with a SecureContext:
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
 *  const ctx = tls.createSecureContext({ key: pk.privateKey, cert }, true);
 *
 *  const server = net.createServer(new tls.Handler(ctx, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  }));
 *  server.listen(0, '127.0.0.1');
 *
 *  const client = tls.connect(server.address().port, 'localhost', { ca: cert });
 *  client.write('handler');
 *  console.log(client.read().toString()); // handler
 *
 *  client.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — wrapping the port constructor of net.TcpServer:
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
 *  // the port constructor binds immediately, start() begins accepting
 *  const server = new net.TcpServer(0, new tls.Handler({ key: pk.privateKey, cert }, (conn) => {
 *      conn.write(conn.read());
 *      conn.close();
 *  }));
 *  server.start();
 *
 *  const client = tls.connect(server.socket.localPort, 'localhost', { ca: cert });
 *  client.write('wrapped');
 *  console.log(client.read().toString()); // wrapped
 *
 *  client.close();
 *  server.stop();
 *  ```
 *
 */
declare class Class_TLSHandler extends Class_Handler {
    /**
     * @description Creates a TLSHandler around the given SecureContext
     *
     *      The context is used as it is for the server-side handshake, so it normally carries the
     *      certificate and key; a context without them makes every handshake fail. The handler forms
     *      are described on the class page: a function, an array of handlers, a routing map object or
     *      a path/address string.
     *      @param context specifies the secure context used to create TLSHandler
     *      @param handler the connection handler
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, handler: Class_Handler | Class_HandlerPromise | (Class_Handler | Class_HandlerPromise)[] | FIBJS.HandlerMap | string | ((socket: Class_TLSSocket | Class_TLSSocketPromise)=>void));

    /**
     * @description Creates a TLSHandler from the options of tls.createSecureContext
     *
     *      The options build a server context (isServer true) immediately, so invalid or incomplete
     *      material fails here instead of at handshake time; this is equivalent to building the
     *      context yourself and passing it to the other overload. The handler forms are described on
     *      the class page.
     *      @param options the options needed to create a secure context with tls.createSecureContext
     *      @param handler the connection handler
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
    }, handler: Class_Handler | Class_HandlerPromise | (Class_Handler | Class_HandlerPromise)[] | FIBJS.HandlerMap | string | ((socket: Class_TLSSocket | Class_TLSSocketPromise)=>void));

    /**
     * @description The SecureContext used for the connections handled by this TLSHandler
     *
     *      It is shared by every TLSSocket this handler accepts and carries the certificates, the SNI
     *      table, the ALPN list and the verification flags; replace it through setSecureContext() to
     *      affect the connections accepted afterwards.
     *
     */
    readonly secureContext: Class_SecureContext;

    /**
     * @description Replaces the SecureContext used for the connections accepted afterwards
     *
     *      A connection that is already handshaking keeps the context it started with; the new context
     *      applies to the next invoke(). Equivalent to TLSServer#setSecureContext on the server that
     *      owns this handler.
     *      @param context specifies the new SecureContext
     *
     */
    setSecureContext(context: Class_SecureContext | Class_SecureContextPromise): void;

    /**
     * @description Replaces the SecureContext from a fresh options object
     *
     *      The options are passed to tls.createSecureContext with isServer true and validated on the
     *      spot; the resulting context is used for the connections accepted afterwards.
     *      @param options the options needed to create a secure context with tls.createSecureContext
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
    }): void;

    /**
     * @description The wrapped handler invoked once per established TLS connection
     *
     *      A function, an array of handlers, a routing map object or a path/address string, normalized
     *      when it is assigned or passed to the constructor. Replacing it affects the next connections
     *      only; the current connections keep running their own invocation.
     *
     *      Example — swapping the wrapped handler between two connections:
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
     *
     *      // the handler converts every accepted raw stream into a TLS stream and then
     *      // invokes the wrapped handler with it
     *      const handler = new tls.Handler({ key: pk.privateKey, cert }, (conn) => {
     *          conn.write('first');
     *          conn.close();
     *      });
     *      const server = net.createServer(handler);
     *      server.listen(0, '127.0.0.1');
     *
     *      let client = tls.connect(server.address().port, '127.0.0.1', { requestCert: false });
     *      console.log(client.read().toString()); // first
     *
     *      // replace the wrapped handler: the next connection is served by the new one
     *      handler.handler = (conn) => {
     *          conn.write('second');
     *          conn.close();
     *      };
     *      client = tls.connect(server.address().port, '127.0.0.1', { requestCert: false });
     *      console.log(client.read().toString()); // second
     *
     *      client.close();
     *      server.stop();
     *      ```
     *
     */
    handler: Class_Handler;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Handler.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/TLSSocket.d.ts" />
/**
 * The promise variant of the TLSHandler class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_TLSHandlerPromise extends Class_HandlerPromise {
    /**
     * @description Creates a TLSHandler around the given SecureContext
     *
     *      The context is used as it is for the server-side handshake, so it normally carries the
     *      certificate and key; a context without them makes every handshake fail. The handler forms
     *      are described on the class page: a function, an array of handlers, a routing map object or
     *      a path/address string.
     *      @param context specifies the secure context used to create TLSHandler
     *      @param handler the connection handler
     *
     */
    constructor(context: Class_SecureContext | Class_SecureContextPromise, handler: Class_Handler | Class_HandlerPromise | (Class_Handler | Class_HandlerPromise)[] | FIBJS.HandlerMap | string | ((socket: Class_TLSSocket | Class_TLSSocketPromise)=>void));

    /**
     * @description Creates a TLSHandler from the options of tls.createSecureContext
     *
     *      The options build a server context (isServer true) immediately, so invalid or incomplete
     *      material fails here instead of at handshake time; this is equivalent to building the
     *      context yourself and passing it to the other overload. The handler forms are described on
     *      the class page.
     *      @param options the options needed to create a secure context with tls.createSecureContext
     *      @param handler the connection handler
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
    }, handler: Class_Handler | Class_HandlerPromise | (Class_Handler | Class_HandlerPromise)[] | FIBJS.HandlerMap | string | ((socket: Class_TLSSocket | Class_TLSSocketPromise)=>void));

    /**
     * @description The SecureContext used for the connections handled by this TLSHandler
     *
     *      It is shared by every TLSSocket this handler accepts and carries the certificates, the SNI
     *      table, the ALPN list and the verification flags; replace it through setSecureContext() to
     *      affect the connections accepted afterwards.
     *
     */
    readonly secureContext: Class_SecureContextPromise;

    /**
     * @description Replaces the SecureContext used for the connections accepted afterwards
     *
     *      A connection that is already handshaking keeps the context it started with; the new context
     *      applies to the next invoke(). Equivalent to TLSServer#setSecureContext on the server that
     *      owns this handler.
     *      @param context specifies the new SecureContext
     *
     */
    setSecureContext(context: Class_SecureContext | Class_SecureContextPromise): void;

    /**
     * @description Replaces the SecureContext from a fresh options object
     *
     *      The options are passed to tls.createSecureContext with isServer true and validated on the
     *      spot; the resulting context is used for the connections accepted afterwards.
     *      @param options the options needed to create a secure context with tls.createSecureContext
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
    }): void;

    /**
     * @description The wrapped handler invoked once per established TLS connection
     *
     *      A function, an array of handlers, a routing map object or a path/address string, normalized
     *      when it is assigned or passed to the constructor. Replacing it affects the next connections
     *      only; the current connections keep running their own invocation.
     *
     *      Example — swapping the wrapped handler between two connections:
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
     *
     *      // the handler converts every accepted raw stream into a TLS stream and then
     *      // invokes the wrapped handler with it
     *      const handler = new tls.Handler({ key: pk.privateKey, cert }, (conn) => {
     *          conn.write('first');
     *          conn.close();
     *      });
     *      const server = net.createServer(handler);
     *      server.listen(0, '127.0.0.1');
     *
     *      let client = tls.connect(server.address().port, '127.0.0.1', { requestCert: false });
     *      console.log(client.read().toString()); // first
     *
     *      // replace the wrapped handler: the next connection is served by the new one
     *      handler.handler = (conn) => {
     *          conn.write('second');
     *          conn.close();
     *      };
     *      client = tls.connect(server.address().port, '127.0.0.1', { requestCert: false });
     *      console.log(client.read().toString()); // second
     *
     *      client.close();
     *      server.stop();
     *      ```
     *
     */
    handler: Class_HandlerPromise;

}


declare namespace Class_TLSHandler {
    const promises: FIBJS.GeneralObject;
}
