/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * @description A network socket: a TCP, unix socket or Windows pipe endpoint used to connect, listen and transfer data
 *
 *  Socket is the concrete stream endpoint behind net.connect and TcpServer. It plays three roles:
 *  - **client**: `connect` establishes a connection, then `send`/`recv` or the inherited stream
 *    methods move data;
 *  - **server**: `bind`, `listen` and `accept` implement a listening socket that hands out one
 *    connected Socket per client (TcpServer is the higher-level wrapper with a per-connection fiber);
 *  - **accepted connection**: the objects delivered to a TcpServer handler and returned by accept
 *    are Sockets.
 *
 *  Socket inherits the read/write/end/close/destroy methods and the 'data', 'end', 'close' and
 *  'error' events of Stream; send/recv, isAlive, abort and the address properties are the
 *  socket-specific additions.
 *
 *  Concepts:
 *
 *  - **Data flow**: a connected socket is a byte stream. read(n) waits for exactly n bytes (or
 *    returns null at the end of file) while recv(n) returns as soon as some bytes arrive (at most n,
 *    or null at the end of file); both throw when the configured timeout expires. Register 'data'
 *    listeners (or call resume()) to consume data in flowing mode; write/send queue the whole buffer
 *    and apply back-pressure when the peer does not read.
 *  - **Connecting**: connect without a listener blocks the fiber and throws on failure; with a
 *    connectListener it returns immediately and reports the result through 'connect'/'error'. The
 *    timeout argument is the connect timer, while the `timeout` property applies to every later
 *    operation.
 *  - **Timeouts**: an expired operation throws error number 20021 and the socket stays open, so the
 *    caller can retry with the same or another timeout; the callback passed to setTimeout is
 *    registered as a once 'timeout' listener
 *    but the current implementation reports the timeout as an operation error and does not emit it.
 *  - **Closing**: the peer closing its side makes read/recv return null and emits 'end'; with the
 *    default auto-destroy the write side is finished and 'close' follows. close() shuts both
 *    directions down and aborts pending operations; abort() only cancels the pending operations
 *    (error 20022) and leaves the socket usable.
 *  - **Address information**: remoteAddress/remotePort describe the peer and localAddress/localPort
 *    the local endpoint. Before the socket is connected or bound they throw or return
 *    backend-specific placeholders, see the property descriptions.
 *  - **Connect and address**: `connect` blocks by default (it returns once the connection is
 *    established and throws on failure), accepts only host/port/timeout in the options object and
 *    reports timeouts as operation errors; a path may be given as the target. The class also
 *    provides send/recv/isAlive/abort/family, and the address properties throw after a disconnect.
 *
 *  Obtained from:
 *  - `new net.Socket(family)` — an unconnected socket of the given family (AF_INET by default);
 *  - `net.connect(...)` — a connected socket, or a TLSSocket for an ssl:// URL;
 *  - `socket.accept()` or a `TcpServer` handler — a socket accepted from a listening endpoint.
 *
 *  Example 1 — the synchronous role of a client against a local server:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  const server = net.createServer((conn) => {
 *      conn.send(conn.recv());
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  const socket = new net.Socket();
 *  socket.connect(server.address().port, '127.0.0.1');
 *  socket.send('hello');
 *  console.log(socket.recv().toString()); // hello
 *  console.log(socket.remotePort === server.address().port); // true
 *
 *  socket.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — the event-driven form with the data and close events:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  const server = net.createServer((conn) => {
 *      conn.write('welcome');
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  const socket = new net.Socket();
 *  const chunks = [];
 *  socket.on('data', (data) => chunks.push(data.toString()));
 *  socket.on('close', () => {
 *      console.log(chunks.join('')); // welcome
 *      server.stop();
 *  });
 *  socket.connect(server.address().port, '127.0.0.1', () => {
 *      socket.resume();
 *  });
 *  ```
 *
 *  Example 3 — a timeout fails the operation, not the connection:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  const server = net.createServer((conn) => {
 *      conn.recv(); // wait for the request and never answer
 *      conn.close();
 *  });
 *  server.listen(0, '127.0.0.1');
 *
 *  const socket = net.connect(server.address().port, '127.0.0.1');
 *  socket.timeout = 100; // milliseconds, applies to the next operation
 *  try {
 *      socket.recv();
 *  } catch (err) {
 *      console.log(err.number); // 20021 (CALL_E_TIMEOUT)
 *  }
 *
 *  socket.timeout = 0; // disable the timer and reuse the socket
 *  socket.send('ping'); // unblocks the handler, which closes the connection
 *  socket.close();
 *  server.stop();
 *  ```
 *
 */
declare class Class_Socket extends Class_Stream {
    /**
     * @description Socket constructor, creates a new unconnected Socket object of the given address family
     *
     *      The socket is created but neither connected nor bound; call connect, or bind and listen to
     *      make it a listening socket. The family is fixed for the lifetime of the object: net.AF_INET
     *      and net.AF_INET6 select TCP over IPv4/IPv6 and net.AF_UNIX (the same value as net.AF_PIPE)
     *      selects a unix socket or Windows named pipe. An invalid family throws an invalid-argument
     *      error. Use new net.Socket(net.AF_INET6) to build an IPv6 endpoint.
     *      @param family specifies the address family, default is AF_INET, ipv4
     *
     */
    constructor(family?: number);

    /**
     * @description Queries the address family of the current Socket object
     *
     *      One of net.AF_INET, net.AF_INET6 or net.AF_UNIX, as passed to the constructor. The property
     *      throws when the socket has no valid descriptor, for example after close.
     *
     */
    readonly family: number;

    /**
     * @description Queries the remote address of the current connection
     *
     *      For a TCP connection it is the peer IP address; for a unix socket or Windows pipe it is the
     *      peer path. The property throws with syscall 'getpeername' when the socket is not connected
     *      and also after close, so guard accesses when the state is uncertain.
     *
     */
    readonly remoteAddress: string;

    /**
     * @description Queries the remote port of the current connection
     *
     *      The peer port of a TCP connection; it is 0 for a unix socket or Windows pipe. Like
     *      remoteAddress it throws (syscall 'getpeername') when the socket is not connected.
     *
     */
    readonly remotePort: number;

    /**
     * @description Queries the local address of the current connection or binding
     *
     *      The local IP address of a TCP socket, or the bound path of a unix socket/pipe. On a socket
     *      that is not connected or bound the result is backend dependent: the platform engine returns
     *      a placeholder ('0.0.0.0' or '::') with localPort 0 while the libuv backend throws EBADF, see
     *      net.use_uv_socket.
     *
     */
    readonly localAddress: string;

    /**
     * @description Queries the local port of the current connection or binding
     *
     *      After bind (including port 0) and listen this is the port assigned by the operating system,
     *      which is how the ephemeral port of a listening socket is discovered. It is 0 when the socket
     *      is neither connected nor bound and for a unix socket or pipe, where ports do not apply.
     *
     */
    readonly localPort: number;

    /**
     * @description Queries and sets the timeout in milliseconds
     *
     *      The value is applied to each connect, read/recv and write/send operation started after the
     *      assignment; 0 (the default) disables the timer. An expired operation throws error number
     *      20021 but the socket stays open and usable, so a retry with another timeout is possible. A
     *      TcpServer copies its timeout to each accepted connection before invoking the handler.
     *
     */
    timeout: number;

    /**
     * @description Establishes a connection on this socket (blocking form)
     *
     *      The fiber waits until the connection is established and the method returns this same socket,
     *      or throws. options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "port": 80,          // the remote port, required
     *          "host": "localhost", // the remote address or host name
     *          "timeout": 0,        // the connect timeout in milliseconds, 0 disables the fibjs timer
     *          "family": 0,         // 0 selects from the result, 4 or 6 restricts it
     *          "hints": 0           // ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      })
     *      ```
     *      `path`, `lookup`, `localAddress`, `localPort`, `signal`, `noDelay` and `keepAlive` are not
     *      read; pass a path to the path overload instead. A family that conflicts with the address
     *      literal or with the family this socket was created with fails with ENOTFOUND or
     *      ERR_INVALID_ARG_VALUE. With timeout 0 the operating system connect timeout applies. A refused
     *      or unreachable peer throws an Error with syscall 'connect' and a code such as ECONNREFUSED;
     *      an expired timer throws error number 20021.
     *      @param options specifies the connection options object
     *      @return returns the connected Socket object
     *
     */
    connect(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    connect(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Establishes a connection on this socket (blocking form)
     *
     *      The fiber waits until the connection is established and the method returns this same socket,
     *      or throws. options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "port": 80,          // the remote port, required
     *          "host": "localhost", // the remote address or host name
     *          "timeout": 0,        // the connect timeout in milliseconds, 0 disables the fibjs timer
     *          "family": 0,         // 0 selects from the result, 4 or 6 restricts it
     *          "hints": 0           // ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      })
     *      ```
     *      `path`, `lookup`, `localAddress`, `localPort`, `signal`, `noDelay` and `keepAlive` are not
     *      read; pass a path to the path overload instead. A family that conflicts with the address
     *      literal or with the family this socket was created with fails with ENOTFOUND or
     *      ERR_INVALID_ARG_VALUE. With timeout 0 the operating system connect timeout applies. A refused
     *      or unreachable peer throws an Error with syscall 'connect' and a code such as ECONNREFUSED;
     *      an expired timer throws error number 20021.
     *      @param options specifies the connection options object
     *      @return returns the connected Socket object
     *
     */
    connectSync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    /**
     * @description Establishes a connection on this socket (blocking form)
     *
     *      The fiber waits until the connection is established and the method returns this same socket,
     *      or throws. options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "port": 80,          // the remote port, required
     *          "host": "localhost", // the remote address or host name
     *          "timeout": 0,        // the connect timeout in milliseconds, 0 disables the fibjs timer
     *          "family": 0,         // 0 selects from the result, 4 or 6 restricts it
     *          "hints": 0           // ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      })
     *      ```
     *      `path`, `lookup`, `localAddress`, `localPort`, `signal`, `noDelay` and `keepAlive` are not
     *      read; pass a path to the path overload instead. A family that conflicts with the address
     *      literal or with the family this socket was created with fails with ENOTFOUND or
     *      ERR_INVALID_ARG_VALUE. With timeout 0 the operating system connect timeout applies. A refused
     *      or unreachable peer throws an Error with syscall 'connect' and a code such as ECONNREFUSED;
     *      an expired timer throws error number 20021.
     *      @param options specifies the connection options object
     *      @return returns the connected Socket object
     *
     */
    connectAsync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established (non-blocking form)
     *
     *      The method returns immediately and the connection continues in the background;
     *      connectListener is registered as a once 'connect' listener whose `this` is the socket. A
     *      transport failure is delivered to the 'error' event as an event object carrying errno/code,
     *      syscall, hostname and args, not as an Error, and no exception is thrown; a host name that
     *      cannot be resolved fails in the calling fiber with ENOTFOUND and syscall getaddrinfo before
     *      the connection starts. See the net module. This listener form exists for the options object
     *      only; the port/host/path overloads have their own listener signatures.
     *      @param options specifies the connection options object, which can contain the following properties:
     *       - port: specifies the remote port
     *       - host: specifies the remote address or host name
     *       - timeout: specifies the timeout in milliseconds, default is 0
     *       - family: 0 selects from the result, 4 or 6 restricts it
     *       - hints: ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established (non-blocking form)
     *
     *      The method returns immediately and the connection continues in the background;
     *      connectListener is registered as a once 'connect' listener whose `this` is the socket. A
     *      transport failure is delivered to the 'error' event as an event object carrying errno/code,
     *      syscall, hostname and args, not as an Error, and no exception is thrown; a host name that
     *      cannot be resolved fails in the calling fiber with ENOTFOUND and syscall getaddrinfo before
     *      the connection starts. See the net module. This listener form exists for the options object
     *      only; the port/host/path overloads have their own listener signatures.
     *      @param options specifies the connection options object, which can contain the following properties:
     *       - port: specifies the remote port
     *       - host: specifies the remote address or host name
     *       - timeout: specifies the timeout in milliseconds, default is 0
     *       - family: 0 selects from the result, 4 or 6 restricts it
     *       - hints: ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established (non-blocking form)
     *
     *      The method returns immediately and the connection continues in the background;
     *      connectListener is registered as a once 'connect' listener whose `this` is the socket. A
     *      transport failure is delivered to the 'error' event as an event object carrying errno/code,
     *      syscall, hostname and args, not as an Error, and no exception is thrown; a host name that
     *      cannot be resolved fails in the calling fiber with ENOTFOUND and syscall getaddrinfo before
     *      the connection starts. See the net module. This listener form exists for the options object
     *      only; the port/host/path overloads have their own listener signatures.
     *      @param options specifies the connection options object, which can contain the following properties:
     *       - port: specifies the remote port
     *       - host: specifies the remote address or host name
     *       - timeout: specifies the timeout in milliseconds, default is 0
     *       - family: 0 selects from the result, 4 or 6 restricts it
     *       - hints: ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with the default host 'localhost' and no fibjs connect timer.
     *      @param port specifies the remote port
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with the default host 'localhost' and no fibjs connect timer.
     *      @param port specifies the remote port
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with the default host 'localhost' and no fibjs connect timer.
     *      @param port specifies the remote port
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form of connect(port, host, 0, listener).
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form of connect(port, host, 0, listener).
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form of connect(port, host, 0, listener).
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with a connect timer: an expired attempt is delivered to 'error' as the
     *      event object instead of being thrown. The timeout here bounds the connection attempt; the
     *      `timeout` property of the socket governs the data operations that follow.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with a connect timer: an expired attempt is delivered to 'error' as the
     *      event object instead of being thrown. The timeout here bounds the connection attempt; the
     *      `timeout` property of the socket governs the data operations that follow.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with a connect timer: an expired attempt is delivered to 'error' as the
     *      event object instead of being thrown. The timeout here bounds the connection attempt; the
     *      `timeout` property of the socket governs the data operations that follow.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a TCP connection (blocking form)
     *
     *      The fiber waits (bounded by timeout when it is greater than 0) and the method returns this
     *      socket already connected. The host may be an IPv4/IPv6 literal or a name resolved as part of
     *      the connection; with timeout 0 the operating system timeout is in charge and can be minutes
     *      on an unreachable address. Equivalent to connect({port, host, timeout}). See net.connect for
     *      the resolution and error details.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, host?: string, timeout?: number): Class_Stream;

    connect(port: number, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    connect(port: number, host: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    connect(port: number, host: string, timeout: number, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Establishes a TCP connection (blocking form)
     *
     *      The fiber waits (bounded by timeout when it is greater than 0) and the method returns this
     *      socket already connected. The host may be an IPv4/IPv6 literal or a name resolved as part of
     *      the connection; with timeout 0 the operating system timeout is in charge and can be minutes
     *      on an unreachable address. Equivalent to connect({port, host, timeout}). See net.connect for
     *      the resolution and error details.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, host?: string, timeout?: number): Class_Stream;

    /**
     * @description Establishes a TCP connection (blocking form)
     *
     *      The fiber waits (bounded by timeout when it is greater than 0) and the method returns this
     *      socket already connected. The host may be an IPv4/IPv6 literal or a name resolved as part of
     *      the connection; with timeout 0 the operating system timeout is in charge and can be minutes
     *      on an unreachable address. Equivalent to connect({port, host, timeout}). See net.connect for
     *      the resolution and error details.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, host?: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a unix socket or Windows pipe connection (blocking form)
     *
     *      Unlike the module-level net.connect, the path is taken literally and no scheme is required:
     *      '/tmp/app.sock' connects a unix socket and '\\\\.\\pipe\\name' a Windows named pipe. timeout
     *      is in milliseconds, 0 disables the timer. The method blocks the fiber and returns this
     *      socket; failures carry syscall 'connect' (for example ENOENT for a missing socket file).
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connect(path: string, timeout?: number): Class_Stream;

    connect(path: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    connect(path: string, timeout: number, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Establishes a unix socket or Windows pipe connection (blocking form)
     *
     *      Unlike the module-level net.connect, the path is taken literally and no scheme is required:
     *      '/tmp/app.sock' connects a unix socket and '\\\\.\\pipe\\name' a Windows named pipe. timeout
     *      is in milliseconds, 0 disables the timer. The method blocks the fiber and returns this
     *      socket; failures carry syscall 'connect' (for example ENOENT for a missing socket file).
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectSync(path: string, timeout?: number): Class_Stream;

    /**
     * @description Establishes a unix socket or Windows pipe connection (blocking form)
     *
     *      Unlike the module-level net.connect, the path is taken literally and no scheme is required:
     *      '/tmp/app.sock' connects a unix socket and '\\\\.\\pipe\\name' a Windows named pipe. timeout
     *      is in milliseconds, 0 disables the timer. The method blocks the fiber and returns this
     *      socket; failures carry syscall 'connect' (for example ENOENT for a missing socket file).
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectAsync(path: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form without a fibjs connect timer.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(path: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form without a fibjs connect timer.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(path: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form without a fibjs connect timer.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(path: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form with a connect timer; the result arrives through 'connect'/'error'.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form with a connect timer; the result arrives through 'connect'/'error'.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form with a connect timer; the result arrives through 'connect'/'error'.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Binds the current Socket to the specified port on all local addresses
     *
     *      Prepares a listening socket: call listen and accept afterwards. SO_REUSEADDR is enabled on
     *      non-Windows platforms. For an AF_INET6 socket allowIPv4 controls dual stack: true (the
     *      default) accepts IPv4-mapped connections by clearing IPV6_V6ONLY, false keeps the socket
     *      IPv6-only; on some operating systems this parameter has no effect. Errors such as EADDRINUSE
     *      carry syscall 'bind'. Pass port 0 to let the operating system assign a port, then read it
     *      from localPort after listen.
     *      @param port specifies the port to bind
     *      @param allowIPv4 specifies whether to accept ipv4 connections, default is true. This parameter is effective for ipv6 and depends on the operating system
     *
     */
    bind(port: number, allowIPv4?: boolean): void;

    /**
     * @description Binds the current Socket to the specified port on the specified address
     *
     *      addr is an IP literal for a TCP socket, or a path for an AF_UNIX/AF_PIPE socket (the port is
     *      then ignored and comes back as 0). The remaining behavior matches the port-only overload:
     *      SO_REUSEADDR, the dual-stack flag and the 'bind' syscall in errors. bind("", port) is
     *      equivalent to bind(port).
     *      @param addr specifies the address to bind, which can also refer to a unix socket or Windows pipe path
     *      @param port specifies the port to bind; this parameter is ignored when binding a unix socket or Windows pipe
     *      @param allowIPv4 specifies whether to accept ipv4 connections, default is true. This parameter is effective for ipv6 and depends on the operating system
     *
     */
    bind(addr: string, port?: number, allowIPv4?: boolean): void;

    /**
     * @description Starts listening for connection requests
     *
     *      The socket must be bound first with bind; listen on an invalid descriptor or an unbound socket
     *      fails with an invalid-call error. backlog is passed to the operating system as the queued
     *      connection limit; requests beyond it may be rejected. After listen, accept returns client
     *      connections and localPort holds the port assigned to the socket.
     *      @param backlog specifies the request queue length; requests beyond it will be rejected, default is 120
     *
     */
    listen(backlog?: number): void;

    /**
     * @description Waits for and accepts a connection
     *
     *      Blocking: the fiber waits for the next client and returns a connected Socket of the same
     *      family; the caller owns it and must close it. Several fibers may accept concurrently. When the
     *      listening socket is closed by another fiber the pending accept fails (EBADF on the platform
     *      engine, CALL_E_CLOSED_SOCKET on the libuv backend). TcpServer builds this loop in and hands
     *      each accepted socket to the listener in its own fiber.
     *      @return returns the accepted connection object
     *
     */
    accept(): Class_Socket;

    accept(callback: (err: Error | undefined | null, retVal: Class_Socket)=>any): void;

    /**
     * @description Waits for and accepts a connection
     *
     *      Blocking: the fiber waits for the next client and returns a connected Socket of the same
     *      family; the caller owns it and must close it. Several fibers may accept concurrently. When the
     *      listening socket is closed by another fiber the pending accept fails (EBADF on the platform
     *      engine, CALL_E_CLOSED_SOCKET on the libuv backend). TcpServer builds this loop in and hands
     *      each accepted socket to the listener in its own fiber.
     *      @return returns the accepted connection object
     *
     */
    acceptSync(): Class_Socket;

    /**
     * @description Waits for and accepts a connection
     *
     *      Blocking: the fiber waits for the next client and returns a connected Socket of the same
     *      family; the caller owns it and must close it. Several fibers may accept concurrently. When the
     *      listening socket is closed by another fiber the pending accept fails (EBADF on the platform
     *      engine, CALL_E_CLOSED_SOCKET on the libuv backend). TcpServer builds this loop in and hands
     *      each accepted socket to the listener in its own fiber.
     *      @return returns the accepted connection object
     *
     */
    acceptAsync(): Promise<Class_SocketPromise>;

    /**
     * @description Enables or disables the TCP keep-alive mechanism
     *
     *      Sets SO_KEEPALIVE and, on the platforms that support it, the idle delay before the first
     *      probe (TCP_KEEPIDLE on Linux, SIO_KEEPALIVE_VALS on Windows). initialDelay is in seconds;
     *      the interval and probe count use the system defaults. The
     *      socket must have a valid descriptor, otherwise an invalid-call error is thrown.
     *      @param enable specifies whether to enable the keep-alive mechanism, default is false
     *      @param initialDelay specifies the initial delay in seconds, default is 0
     *      @return returns the current socket object
     *
     */
    setKeepAlive(enable?: boolean, initialDelay?: number): Class_Socket;

    /**
     * @description Enables or disables the Nagle algorithm
     *
     *      Called without arguments it disables Nagle's algorithm, trading throughput for latency, which
     *      is what request/response protocols usually want; pass false to re-enable it. The default of
     *      the noDelay parameter is true. The socket must have a valid descriptor.
     *      @param noDelay specifies whether to disable the Nagle algorithm, default is true
     *      @return returns the current socket object
     *
     */
    setNoDelay(noDelay?: boolean): Class_Socket;

    /**
     * @description Checks whether the socket currently appears to be still usable
     *
     *      This method performs a best-effort non-blocking check and does not consume any received data.
     *      Returning false means the socket is definitely unusable; returning true only means no closed
     *      state has been detected so far, a peer that just disconnected can still be reported as alive
     *      for a moment. It returns false before connect, after close, after destroy and after the end
     *      of file has been observed.
     *
     *      Example — the flag follows the state of the peer connection:
     *      ```JavaScript
     *      const net = require('net');
     *      const coroutine = require('coroutine');
     *
     *      const server = net.createServer((conn) => {
     *          conn.close(); // close immediately after accepting
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const socket = net.connect(server.address().port, '127.0.0.1');
     *      console.log(socket.isAlive()); // true
     *      coroutine.sleep(50); // let the peer close arrive
     *      console.log(socket.isAlive()); // false
     *
     *      socket.close();
     *      server.stop();
     *      ```
     *      @return returns whether the socket currently appears to be still usable
     *
     */
    isAlive(): boolean;

    /**
     * @description Reads the specified amount of data from the connection; unlike the read method, recv does not guarantee reading all the requested data, but returns immediately after data is read
     *
     *      Returns as soon as at least one byte is available, with at most bytes bytes (the default -1
     *      means no limit), and returns null once the peer has closed and all buffered data has been
     *      consumed. The timeout property applies while waiting. This is the native read of the socket.
     *      @param bytes specifies the amount of data to read; by default any size of data is read
     *      @return returns the data read from the connection
     *
     */
    recv(bytes?: number): Class_Buffer | null;

    recv(callback: (err: Error | undefined | null, retVal: Class_Buffer | null)=>any): void;

    recv(bytes: number, callback: (err: Error | undefined | null, retVal: Class_Buffer | null)=>any): void;

    /**
     * @description Reads the specified amount of data from the connection; unlike the read method, recv does not guarantee reading all the requested data, but returns immediately after data is read
     *
     *      Returns as soon as at least one byte is available, with at most bytes bytes (the default -1
     *      means no limit), and returns null once the peer has closed and all buffered data has been
     *      consumed. The timeout property applies while waiting. This is the native read of the socket.
     *      @param bytes specifies the amount of data to read; by default any size of data is read
     *      @return returns the data read from the connection
     *
     */
    recvSync(bytes?: number): Class_Buffer | null;

    /**
     * @description Reads the specified amount of data from the connection; unlike the read method, recv does not guarantee reading all the requested data, but returns immediately after data is read
     *
     *      Returns as soon as at least one byte is available, with at most bytes bytes (the default -1
     *      means no limit), and returns null once the peer has closed and all buffered data has been
     *      consumed. The timeout property applies while waiting. This is the native read of the socket.
     *      @param bytes specifies the amount of data to read; by default any size of data is read
     *      @return returns the data read from the connection
     *
     */
    recvAsync(bytes?: number): Promise<Class_Buffer | null>;

    /**
     * @description Writes the given data to the connection and waits until every byte has been sent; a string data is encoded as utf8
     *
     *      data may be a Buffer or a string; a string is encoded as utf8. Unlike write, which queues the
     *      buffer and reports whether the stream accepted the data with a boolean, send keeps the fiber
     *      waiting while the peer does not read and fails with the timeout error (20021) or a
     *      closed-socket error when it cannot finish. The write loop only returns once the whole buffer
     *      has been handed to the kernel, so the count never comes back short.
     *      @param data the data to send
     *      @return returns the number of bytes written, the utf8 byte length of data
     *
     */
    send(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    send(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Writes the given data to the connection and waits until every byte has been sent; a string data is encoded as utf8
     *
     *      data may be a Buffer or a string; a string is encoded as utf8. Unlike write, which queues the
     *      buffer and reports whether the stream accepted the data with a boolean, send keeps the fiber
     *      waiting while the peer does not read and fails with the timeout error (20021) or a
     *      closed-socket error when it cannot finish. The write loop only returns once the whole buffer
     *      has been handed to the kernel, so the count never comes back short.
     *      @param data the data to send
     *      @return returns the number of bytes written, the utf8 byte length of data
     *
     */
    sendSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Writes the given data to the connection and waits until every byte has been sent; a string data is encoded as utf8
     *
     *      data may be a Buffer or a string; a string is encoded as utf8. Unlike write, which queues the
     *      buffer and reports whether the stream accepted the data with a boolean, send keeps the fiber
     *      waiting while the peer does not read and fails with the timeout error (20021) or a
     *      closed-socket error when it cannot finish. The write loop only returns once the whole buffer
     *      has been handed to the kernel, so the count never comes back short.
     *      @param data the data to send
     *      @return returns the number of bytes written, the utf8 byte length of data
     *
     */
    sendAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<number>;

    /**
     * @description Aborts all ongoing operations on the current socket
     *
     *      This method cancels all pending asynchronous operations (connect, accept, recv, send, ...) and
     *      the canceled operations fail with error number 20022; if no operation is pending the call has
     *      no effect. The socket itself is not closed and can continue to be used, so a later recv/send
     *      starts a new operation. Use it to interrupt a blocking read from another fiber.
     *
     */
    abort(): void;

    /**
     * @description Sets the socket timeout
     *
     *      Assigns the timeout property and returns this socket, so calls can be chained. Equivalent to
     *      `socket.timeout = timeout`, and also usable on an accepted socket to change its inherited
     *      timeout.
     *      @param timeout the timeout in milliseconds. Setting it to 0 disables the timeout.
     *      @return returns the current Socket object
     *
     */
    setTimeout(timeout: number): Class_Socket;

    /**
     * @description Sets the socket timeout and registers a one-time 'timeout' event listener
     *
     *      Sets the timeout property and registers callback as a once 'timeout' listener. Note: the
     *      current net implementation reports an expired operation as error number 20021 from the
     *      pending call and does not emit the 'timeout' event, so the callback is registered but never
     *      invoked; handle the timeout with try/catch around the operation.
     *      @param timeout the timeout in milliseconds. Setting it to 0 disables the timeout.
     *      @param callback the callback function, called once when the socket times out
     *      @return returns the current Socket object
     *
     */
    setTimeout(timeout: number, callback: ()=>void): Class_Socket;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * The promise variant of the Socket class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_SocketPromise extends Class_StreamPromise {
    /**
     * @description Socket constructor, creates a new unconnected Socket object of the given address family
     *
     *      The socket is created but neither connected nor bound; call connect, or bind and listen to
     *      make it a listening socket. The family is fixed for the lifetime of the object: net.AF_INET
     *      and net.AF_INET6 select TCP over IPv4/IPv6 and net.AF_UNIX (the same value as net.AF_PIPE)
     *      selects a unix socket or Windows named pipe. An invalid family throws an invalid-argument
     *      error. Use new net.Socket(net.AF_INET6) to build an IPv6 endpoint.
     *      @param family specifies the address family, default is AF_INET, ipv4
     *
     */
    constructor(family?: number);

    /**
     * @description Queries the address family of the current Socket object
     *
     *      One of net.AF_INET, net.AF_INET6 or net.AF_UNIX, as passed to the constructor. The property
     *      throws when the socket has no valid descriptor, for example after close.
     *
     */
    readonly family: number;

    /**
     * @description Queries the remote address of the current connection
     *
     *      For a TCP connection it is the peer IP address; for a unix socket or Windows pipe it is the
     *      peer path. The property throws with syscall 'getpeername' when the socket is not connected
     *      and also after close, so guard accesses when the state is uncertain.
     *
     */
    readonly remoteAddress: string;

    /**
     * @description Queries the remote port of the current connection
     *
     *      The peer port of a TCP connection; it is 0 for a unix socket or Windows pipe. Like
     *      remoteAddress it throws (syscall 'getpeername') when the socket is not connected.
     *
     */
    readonly remotePort: number;

    /**
     * @description Queries the local address of the current connection or binding
     *
     *      The local IP address of a TCP socket, or the bound path of a unix socket/pipe. On a socket
     *      that is not connected or bound the result is backend dependent: the platform engine returns
     *      a placeholder ('0.0.0.0' or '::') with localPort 0 while the libuv backend throws EBADF, see
     *      net.use_uv_socket.
     *
     */
    readonly localAddress: string;

    /**
     * @description Queries the local port of the current connection or binding
     *
     *      After bind (including port 0) and listen this is the port assigned by the operating system,
     *      which is how the ephemeral port of a listening socket is discovered. It is 0 when the socket
     *      is neither connected nor bound and for a unix socket or pipe, where ports do not apply.
     *
     */
    readonly localPort: number;

    /**
     * @description Queries and sets the timeout in milliseconds
     *
     *      The value is applied to each connect, read/recv and write/send operation started after the
     *      assignment; 0 (the default) disables the timer. An expired operation throws error number
     *      20021 but the socket stays open and usable, so a retry with another timeout is possible. A
     *      TcpServer copies its timeout to each accepted connection before invoking the handler.
     *
     */
    timeout: number;

    /**
     * @description Establishes a connection on this socket (blocking form)
     *
     *      The fiber waits until the connection is established and the method returns this same socket,
     *      or throws. options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "port": 80,          // the remote port, required
     *          "host": "localhost", // the remote address or host name
     *          "timeout": 0,        // the connect timeout in milliseconds, 0 disables the fibjs timer
     *          "family": 0,         // 0 selects from the result, 4 or 6 restricts it
     *          "hints": 0           // ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      })
     *      ```
     *      `path`, `lookup`, `localAddress`, `localPort`, `signal`, `noDelay` and `keepAlive` are not
     *      read; pass a path to the path overload instead. A family that conflicts with the address
     *      literal or with the family this socket was created with fails with ENOTFOUND or
     *      ERR_INVALID_ARG_VALUE. With timeout 0 the operating system connect timeout applies. A refused
     *      or unreachable peer throws an Error with syscall 'connect' and a code such as ECONNREFUSED;
     *      an expired timer throws error number 20021.
     *      @param options specifies the connection options object
     *      @return returns the connected Socket object
     *
     */
    connect(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection on this socket (blocking form)
     *
     *      The fiber waits until the connection is established and the method returns this same socket,
     *      or throws. options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "port": 80,          // the remote port, required
     *          "host": "localhost", // the remote address or host name
     *          "timeout": 0,        // the connect timeout in milliseconds, 0 disables the fibjs timer
     *          "family": 0,         // 0 selects from the result, 4 or 6 restricts it
     *          "hints": 0           // ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      })
     *      ```
     *      `path`, `lookup`, `localAddress`, `localPort`, `signal`, `noDelay` and `keepAlive` are not
     *      read; pass a path to the path overload instead. A family that conflicts with the address
     *      literal or with the family this socket was created with fails with ENOTFOUND or
     *      ERR_INVALID_ARG_VALUE. With timeout 0 the operating system connect timeout applies. A refused
     *      or unreachable peer throws an Error with syscall 'connect' and a code such as ECONNREFUSED;
     *      an expired timer throws error number 20021.
     *      @param options specifies the connection options object
     *      @return returns the connected Socket object
     *
     */
    connectSync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    /**
     * @description Establishes a connection on this socket (blocking form)
     *
     *      The fiber waits until the connection is established and the method returns this same socket,
     *      or throws. options supports:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "port": 80,          // the remote port, required
     *          "host": "localhost", // the remote address or host name
     *          "timeout": 0,        // the connect timeout in milliseconds, 0 disables the fibjs timer
     *          "family": 0,         // 0 selects from the result, 4 or 6 restricts it
     *          "hints": 0           // ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      })
     *      ```
     *      `path`, `lookup`, `localAddress`, `localPort`, `signal`, `noDelay` and `keepAlive` are not
     *      read; pass a path to the path overload instead. A family that conflicts with the address
     *      literal or with the family this socket was created with fails with ENOTFOUND or
     *      ERR_INVALID_ARG_VALUE. With timeout 0 the operating system connect timeout applies. A refused
     *      or unreachable peer throws an Error with syscall 'connect' and a code such as ECONNREFUSED;
     *      an expired timer throws error number 20021.
     *      @param options specifies the connection options object
     *      @return returns the connected Socket object
     *
     */
    connectAsync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established (non-blocking form)
     *
     *      The method returns immediately and the connection continues in the background;
     *      connectListener is registered as a once 'connect' listener whose `this` is the socket. A
     *      transport failure is delivered to the 'error' event as an event object carrying errno/code,
     *      syscall, hostname and args, not as an Error, and no exception is thrown; a host name that
     *      cannot be resolved fails in the calling fiber with ENOTFOUND and syscall getaddrinfo before
     *      the connection starts. See the net module. This listener form exists for the options object
     *      only; the port/host/path overloads have their own listener signatures.
     *      @param options specifies the connection options object, which can contain the following properties:
     *       - port: specifies the remote port
     *       - host: specifies the remote address or host name
     *       - timeout: specifies the timeout in milliseconds, default is 0
     *       - family: 0 selects from the result, 4 or 6 restricts it
     *       - hints: ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established (non-blocking form)
     *
     *      The method returns immediately and the connection continues in the background;
     *      connectListener is registered as a once 'connect' listener whose `this` is the socket. A
     *      transport failure is delivered to the 'error' event as an event object carrying errno/code,
     *      syscall, hostname and args, not as an Error, and no exception is thrown; a host name that
     *      cannot be resolved fails in the calling fiber with ENOTFOUND and syscall getaddrinfo before
     *      the connection starts. See the net module. This listener form exists for the options object
     *      only; the port/host/path overloads have their own listener signatures.
     *      @param options specifies the connection options object, which can contain the following properties:
     *       - port: specifies the remote port
     *       - host: specifies the remote address or host name
     *       - timeout: specifies the timeout in milliseconds, default is 0
     *       - family: 0 selects from the result, 4 or 6 restricts it
     *       - hints: ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established (non-blocking form)
     *
     *      The method returns immediately and the connection continues in the background;
     *      connectListener is registered as a once 'connect' listener whose `this` is the socket. A
     *      transport failure is delivered to the 'error' event as an event object carrying errno/code,
     *      syscall, hostname and args, not as an Error, and no exception is thrown; a host name that
     *      cannot be resolved fails in the calling fiber with ENOTFOUND and syscall getaddrinfo before
     *      the connection starts. See the net module. This listener form exists for the options object
     *      only; the port/host/path overloads have their own listener signatures.
     *      @param options specifies the connection options object, which can contain the following properties:
     *       - port: specifies the remote port
     *       - host: specifies the remote address or host name
     *       - timeout: specifies the timeout in milliseconds, default is 0
     *       - family: 0 selects from the result, 4 or 6 restricts it
     *       - hints: ADDRCONFIG / ALL / V4MAPPED for the lookup
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with the default host 'localhost' and no fibjs connect timer.
     *      @param port specifies the remote port
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with the default host 'localhost' and no fibjs connect timer.
     *      @param port specifies the remote port
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with the default host 'localhost' and no fibjs connect timer.
     *      @param port specifies the remote port
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form of connect(port, host, 0, listener).
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form of connect(port, host, 0, listener).
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form of connect(port, host, 0, listener).
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with a connect timer: an expired attempt is delivered to 'error' as the
     *      event object instead of being thrown. The timeout here bounds the connection attempt; the
     *      `timeout` property of the socket governs the data operations that follow.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with a connect timer: an expired attempt is delivered to 'error' as the
     *      event object instead of being thrown. The timeout here bounds the connection attempt; the
     *      `timeout` property of the socket governs the data operations that follow.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking form with a connect timer: an expired attempt is delivered to 'error' as the
     *      event object instead of being thrown. The timeout here bounds the connection attempt; the
     *      `timeout` property of the socket governs the data operations that follow.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a TCP connection (blocking form)
     *
     *      The fiber waits (bounded by timeout when it is greater than 0) and the method returns this
     *      socket already connected. The host may be an IPv4/IPv6 literal or a name resolved as part of
     *      the connection; with timeout 0 the operating system timeout is in charge and can be minutes
     *      on an unreachable address. Equivalent to connect({port, host, timeout}). See net.connect for
     *      the resolution and error details.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connect(port: number, host?: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a TCP connection (blocking form)
     *
     *      The fiber waits (bounded by timeout when it is greater than 0) and the method returns this
     *      socket already connected. The host may be an IPv4/IPv6 literal or a name resolved as part of
     *      the connection; with timeout 0 the operating system timeout is in charge and can be minutes
     *      on an unreachable address. Equivalent to connect({port, host, timeout}). See net.connect for
     *      the resolution and error details.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectSync(port: number, host?: string, timeout?: number): Class_Stream;

    /**
     * @description Establishes a TCP connection (blocking form)
     *
     *      The fiber waits (bounded by timeout when it is greater than 0) and the method returns this
     *      socket already connected. The host may be an IPv4/IPv6 literal or a name resolved as part of
     *      the connection; with timeout 0 the operating system timeout is in charge and can be minutes
     *      on an unreachable address. Equivalent to connect({port, host, timeout}). See net.connect for
     *      the resolution and error details.
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectAsync(port: number, host?: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a unix socket or Windows pipe connection (blocking form)
     *
     *      Unlike the module-level net.connect, the path is taken literally and no scheme is required:
     *      '/tmp/app.sock' connects a unix socket and '\\\\.\\pipe\\name' a Windows named pipe. timeout
     *      is in milliseconds, 0 disables the timer. The method blocks the fiber and returns this
     *      socket; failures carry syscall 'connect' (for example ENOENT for a missing socket file).
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connect(path: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a unix socket or Windows pipe connection (blocking form)
     *
     *      Unlike the module-level net.connect, the path is taken literally and no scheme is required:
     *      '/tmp/app.sock' connects a unix socket and '\\\\.\\pipe\\name' a Windows named pipe. timeout
     *      is in milliseconds, 0 disables the timer. The method blocks the fiber and returns this
     *      socket; failures carry syscall 'connect' (for example ENOENT for a missing socket file).
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectSync(path: string, timeout?: number): Class_Stream;

    /**
     * @description Establishes a unix socket or Windows pipe connection (blocking form)
     *
     *      Unlike the module-level net.connect, the path is taken literally and no scheme is required:
     *      '/tmp/app.sock' connects a unix socket and '\\\\.\\pipe\\name' a Windows named pipe. timeout
     *      is in milliseconds, 0 disables the timer. The method blocks the fiber and returns this
     *      socket; failures carry syscall 'connect' (for example ENOENT for a missing socket file).
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return returns the connected Socket object
     *
     */
    connectAsync(path: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form without a fibjs connect timer.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(path: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form without a fibjs connect timer.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(path: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form without a fibjs connect timer.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(path: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form with a connect timer; the result arrives through 'connect'/'error'.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connect(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form with a connect timer; the result arrives through 'connect'/'error'.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectSync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking path form with a connect timer; the result arrives through 'connect'/'error'.
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return returns the connected Socket object
     *
     */
    connectAsync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Binds the current Socket to the specified port on all local addresses
     *
     *      Prepares a listening socket: call listen and accept afterwards. SO_REUSEADDR is enabled on
     *      non-Windows platforms. For an AF_INET6 socket allowIPv4 controls dual stack: true (the
     *      default) accepts IPv4-mapped connections by clearing IPV6_V6ONLY, false keeps the socket
     *      IPv6-only; on some operating systems this parameter has no effect. Errors such as EADDRINUSE
     *      carry syscall 'bind'. Pass port 0 to let the operating system assign a port, then read it
     *      from localPort after listen.
     *      @param port specifies the port to bind
     *      @param allowIPv4 specifies whether to accept ipv4 connections, default is true. This parameter is effective for ipv6 and depends on the operating system
     *
     */
    bind(port: number, allowIPv4?: boolean): void;

    /**
     * @description Binds the current Socket to the specified port on the specified address
     *
     *      addr is an IP literal for a TCP socket, or a path for an AF_UNIX/AF_PIPE socket (the port is
     *      then ignored and comes back as 0). The remaining behavior matches the port-only overload:
     *      SO_REUSEADDR, the dual-stack flag and the 'bind' syscall in errors. bind("", port) is
     *      equivalent to bind(port).
     *      @param addr specifies the address to bind, which can also refer to a unix socket or Windows pipe path
     *      @param port specifies the port to bind; this parameter is ignored when binding a unix socket or Windows pipe
     *      @param allowIPv4 specifies whether to accept ipv4 connections, default is true. This parameter is effective for ipv6 and depends on the operating system
     *
     */
    bind(addr: string, port?: number, allowIPv4?: boolean): void;

    /**
     * @description Starts listening for connection requests
     *
     *      The socket must be bound first with bind; listen on an invalid descriptor or an unbound socket
     *      fails with an invalid-call error. backlog is passed to the operating system as the queued
     *      connection limit; requests beyond it may be rejected. After listen, accept returns client
     *      connections and localPort holds the port assigned to the socket.
     *      @param backlog specifies the request queue length; requests beyond it will be rejected, default is 120
     *
     */
    listen(backlog?: number): void;

    /**
     * @description Waits for and accepts a connection
     *
     *      Blocking: the fiber waits for the next client and returns a connected Socket of the same
     *      family; the caller owns it and must close it. Several fibers may accept concurrently. When the
     *      listening socket is closed by another fiber the pending accept fails (EBADF on the platform
     *      engine, CALL_E_CLOSED_SOCKET on the libuv backend). TcpServer builds this loop in and hands
     *      each accepted socket to the listener in its own fiber.
     *      @return returns the accepted connection object
     *
     */
    accept(): Promise<Class_SocketPromise>;

    /**
     * @description Waits for and accepts a connection
     *
     *      Blocking: the fiber waits for the next client and returns a connected Socket of the same
     *      family; the caller owns it and must close it. Several fibers may accept concurrently. When the
     *      listening socket is closed by another fiber the pending accept fails (EBADF on the platform
     *      engine, CALL_E_CLOSED_SOCKET on the libuv backend). TcpServer builds this loop in and hands
     *      each accepted socket to the listener in its own fiber.
     *      @return returns the accepted connection object
     *
     */
    acceptSync(): Class_Socket;

    /**
     * @description Waits for and accepts a connection
     *
     *      Blocking: the fiber waits for the next client and returns a connected Socket of the same
     *      family; the caller owns it and must close it. Several fibers may accept concurrently. When the
     *      listening socket is closed by another fiber the pending accept fails (EBADF on the platform
     *      engine, CALL_E_CLOSED_SOCKET on the libuv backend). TcpServer builds this loop in and hands
     *      each accepted socket to the listener in its own fiber.
     *      @return returns the accepted connection object
     *
     */
    acceptAsync(): Promise<Class_SocketPromise>;

    /**
     * @description Enables or disables the TCP keep-alive mechanism
     *
     *      Sets SO_KEEPALIVE and, on the platforms that support it, the idle delay before the first
     *      probe (TCP_KEEPIDLE on Linux, SIO_KEEPALIVE_VALS on Windows). initialDelay is in seconds;
     *      the interval and probe count use the system defaults. The
     *      socket must have a valid descriptor, otherwise an invalid-call error is thrown.
     *      @param enable specifies whether to enable the keep-alive mechanism, default is false
     *      @param initialDelay specifies the initial delay in seconds, default is 0
     *      @return returns the current socket object
     *
     */
    setKeepAlive(enable?: boolean, initialDelay?: number): Class_Socket;

    /**
     * @description Enables or disables the Nagle algorithm
     *
     *      Called without arguments it disables Nagle's algorithm, trading throughput for latency, which
     *      is what request/response protocols usually want; pass false to re-enable it. The default of
     *      the noDelay parameter is true. The socket must have a valid descriptor.
     *      @param noDelay specifies whether to disable the Nagle algorithm, default is true
     *      @return returns the current socket object
     *
     */
    setNoDelay(noDelay?: boolean): Class_Socket;

    /**
     * @description Checks whether the socket currently appears to be still usable
     *
     *      This method performs a best-effort non-blocking check and does not consume any received data.
     *      Returning false means the socket is definitely unusable; returning true only means no closed
     *      state has been detected so far, a peer that just disconnected can still be reported as alive
     *      for a moment. It returns false before connect, after close, after destroy and after the end
     *      of file has been observed.
     *
     *      Example — the flag follows the state of the peer connection:
     *      ```JavaScript
     *      const net = require('net');
     *      const coroutine = require('coroutine');
     *
     *      const server = net.createServer((conn) => {
     *          conn.close(); // close immediately after accepting
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      const socket = net.connect(server.address().port, '127.0.0.1');
     *      console.log(socket.isAlive()); // true
     *      coroutine.sleep(50); // let the peer close arrive
     *      console.log(socket.isAlive()); // false
     *
     *      socket.close();
     *      server.stop();
     *      ```
     *      @return returns whether the socket currently appears to be still usable
     *
     */
    isAlive(): boolean;

    /**
     * @description Reads the specified amount of data from the connection; unlike the read method, recv does not guarantee reading all the requested data, but returns immediately after data is read
     *
     *      Returns as soon as at least one byte is available, with at most bytes bytes (the default -1
     *      means no limit), and returns null once the peer has closed and all buffered data has been
     *      consumed. The timeout property applies while waiting. This is the native read of the socket.
     *      @param bytes specifies the amount of data to read; by default any size of data is read
     *      @return returns the data read from the connection
     *
     */
    recv(bytes?: number): Promise<Class_Buffer | null>;

    /**
     * @description Reads the specified amount of data from the connection; unlike the read method, recv does not guarantee reading all the requested data, but returns immediately after data is read
     *
     *      Returns as soon as at least one byte is available, with at most bytes bytes (the default -1
     *      means no limit), and returns null once the peer has closed and all buffered data has been
     *      consumed. The timeout property applies while waiting. This is the native read of the socket.
     *      @param bytes specifies the amount of data to read; by default any size of data is read
     *      @return returns the data read from the connection
     *
     */
    recvSync(bytes?: number): Class_Buffer | null;

    /**
     * @description Reads the specified amount of data from the connection; unlike the read method, recv does not guarantee reading all the requested data, but returns immediately after data is read
     *
     *      Returns as soon as at least one byte is available, with at most bytes bytes (the default -1
     *      means no limit), and returns null once the peer has closed and all buffered data has been
     *      consumed. The timeout property applies while waiting. This is the native read of the socket.
     *      @param bytes specifies the amount of data to read; by default any size of data is read
     *      @return returns the data read from the connection
     *
     */
    recvAsync(bytes?: number): Promise<Class_Buffer | null>;

    /**
     * @description Writes the given data to the connection and waits until every byte has been sent; a string data is encoded as utf8
     *
     *      data may be a Buffer or a string; a string is encoded as utf8. Unlike write, which queues the
     *      buffer and reports whether the stream accepted the data with a boolean, send keeps the fiber
     *      waiting while the peer does not read and fails with the timeout error (20021) or a
     *      closed-socket error when it cannot finish. The write loop only returns once the whole buffer
     *      has been handed to the kernel, so the count never comes back short.
     *      @param data the data to send
     *      @return returns the number of bytes written, the utf8 byte length of data
     *
     */
    send(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<number>;

    /**
     * @description Writes the given data to the connection and waits until every byte has been sent; a string data is encoded as utf8
     *
     *      data may be a Buffer or a string; a string is encoded as utf8. Unlike write, which queues the
     *      buffer and reports whether the stream accepted the data with a boolean, send keeps the fiber
     *      waiting while the peer does not read and fails with the timeout error (20021) or a
     *      closed-socket error when it cannot finish. The write loop only returns once the whole buffer
     *      has been handed to the kernel, so the count never comes back short.
     *      @param data the data to send
     *      @return returns the number of bytes written, the utf8 byte length of data
     *
     */
    sendSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Writes the given data to the connection and waits until every byte has been sent; a string data is encoded as utf8
     *
     *      data may be a Buffer or a string; a string is encoded as utf8. Unlike write, which queues the
     *      buffer and reports whether the stream accepted the data with a boolean, send keeps the fiber
     *      waiting while the peer does not read and fails with the timeout error (20021) or a
     *      closed-socket error when it cannot finish. The write loop only returns once the whole buffer
     *      has been handed to the kernel, so the count never comes back short.
     *      @param data the data to send
     *      @return returns the number of bytes written, the utf8 byte length of data
     *
     */
    sendAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<number>;

    /**
     * @description Aborts all ongoing operations on the current socket
     *
     *      This method cancels all pending asynchronous operations (connect, accept, recv, send, ...) and
     *      the canceled operations fail with error number 20022; if no operation is pending the call has
     *      no effect. The socket itself is not closed and can continue to be used, so a later recv/send
     *      starts a new operation. Use it to interrupt a blocking read from another fiber.
     *
     */
    abort(): void;

    /**
     * @description Sets the socket timeout
     *
     *      Assigns the timeout property and returns this socket, so calls can be chained. Equivalent to
     *      `socket.timeout = timeout`, and also usable on an accepted socket to change its inherited
     *      timeout.
     *      @param timeout the timeout in milliseconds. Setting it to 0 disables the timeout.
     *      @return returns the current Socket object
     *
     */
    setTimeout(timeout: number): Class_Socket;

    /**
     * @description Sets the socket timeout and registers a one-time 'timeout' event listener
     *
     *      Sets the timeout property and registers callback as a once 'timeout' listener. Note: the
     *      current net implementation reports an expired operation as error number 20021 from the
     *      pending call and does not emit the 'timeout' event, so the callback is registered but never
     *      invoked; handle the timeout with try/catch around the operation.
     *      @param timeout the timeout in milliseconds. Setting it to 0 disables the timeout.
     *      @param callback the callback function, called once when the socket times out
     *      @return returns the current Socket object
     *
     */
    setTimeout(timeout: number, callback: ()=>void): Class_Socket;

}


declare namespace Class_Socket {
    const promises: FIBJS.GeneralObject;
}
