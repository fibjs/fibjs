/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/BlockList.d.ts" />
/// <reference path="../interface/Socket.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Smtp.d.ts" />
/// <reference path="../interface/TcpServer.d.ts" />
/// <reference path="../interface/UrlObject.d.ts" />
/**
 * @description The net module provides TCP networking: connecting to TCP servers and unix sockets, resolving host names, detecting IP addresses and creating TCP servers; it is the foundation of the network modules (http, tls, smtp, dgram)
 *
 *  Main capabilities:
 *
 *  - **Connections**: `connect` establishes a TCP connection from a port/host pair, an options object, a URL
 *    string or a unix socket path and returns the connected `Socket` (or a TLSSocket for an `ssl://`
 *    URL); `Socket` offers the same connection logic when an explicit socket object is needed;
 *  - **Servers**: `createServer` creates a `TcpServer` whose listener is invoked once per accepted
 *    connection; the accepted objects are `Socket` instances;
 *  - **Name resolution**: `resolve`, `ip` and `ipv6` query the addresses of a host name through the
 *    system resolver, and `info` describes the local network interfaces;
 *  - **IP detection**: `isIP`, `isIPv4` and `isIPv6` classify address literals without any lookup;
 *  - **Engine control**: `backend` reports the asynchronous engine in use and `use_uv_socket` switches
 *    the sockets created afterwards between the platform engine and libuv;
 *  - **Compatibility accessors**: `getDefaultAutoSelectFamily`, `setDefaultAutoSelectFamily` and the
 *    attempt-timeout pair exist so that existing consumers can load unmodified, but they only
 *    store values;
 *  - **Aliases**: `Socket`, `TcpServer`, `Smtp` and `Url` expose the classes of the module.
 *
 *  Concepts:
 *
 *  - **Fibers**: an `async` method yields the calling fiber and returns its result directly, so network
 *    code reads sequentially: `const socket = net.connect(80, 'example.com')` blocks this fiber until
 *    the connection is ready and throws on failure. A TcpServer handler runs in its own fiber per
 *    connection, so it may read and write in a loop.
 *  - **Blocking and listener forms**: `connect` without a listener waits for the connection and throws
 *    an Error carrying `code`, `errno` and `syscall` on failure. With a `connectListener` it returns
 *    immediately and reports the outcome through the `'connect'` event or an `'error'` event whose
 *    argument is an event object carrying `errno`/`code`, `syscall`, `hostname` and `args` instead of
 *    an Error instance.
 *  - **Stream framing**: TCP is a byte stream without message boundaries. `read(n)` waits for exactly
 *    n bytes or returns null at the end of file, `recv(n)` returns the bytes that have arrived (at
 *    most n) or null at the end of file, and `send`/`write` queue the whole buffer. A protocol must
 *    frame its messages (length prefix, delimiter or fixed size) instead of assuming one call per
 *    message.
 *  - **Timeouts**: the `timeout` property of a Socket is a per-operation limit in milliseconds; 0 (the
 *    default) means no limit. An expired operation throws error number 20021 and leaves the socket
 *    open, so a later operation with another timeout can continue. A TcpServer copies its timeout to
 *    every accepted connection.
 *  - **Close and half-close**: when the peer closes its side, reads return null and the `'end'` event
 *    is emitted; with the default auto-destroy the local write side is then finished and the socket
 *    closed too. `abort()` only cancels the pending operations (error 20022) and keeps the socket
 *    usable, while `close()` closes both directions and cannot be undone. There is no API to shut down
 *    a single direction explicitly.
 *  - **Back-pressure**: writes queue in the socket buffer; when the peer does not read and the buffer
 *    is full, `send`/`write` waits and eventually fails with the timeout error if one is configured.
 *    `write` (inherited from Stream) reports success with a boolean, `send` (Socket) reports the
 *    number of bytes queued.
 *  - **DNS resolution**: `connect` resolves a host name first and creates the socket with the
 *    selected family; a literal address skips the resolver. `family` and `hints` select the result,
 *    an unavailable family fails with `ENOTFOUND` and syscall `getaddrinfo`. The default order is
 *    IPv4-first until multi-address auto-selection is implemented; `resolve`, `ip` and `ipv6`
 *    expose the resolver directly and always return a single address.
 *  - **Unix sockets and pipes**: a path connection is available through `new net.Socket(net.AF_UNIX)`,
 *    the `unix:/path` URL form and the `pipe://./name` Windows form; `AF_UNIX` and `AF_PIPE` have the
 *    same value.
 *  - **Names and limits**: `net.Server` is an alias of `TcpServer` and `net.createConnection` is the
 *    Node compatibility name of `connect` (same options and listener forms); a URL string must carry a
 *    scheme (`tcp://host:port`, `ssl://host:port`,
 *    `unix:/path`, `pipe://...`) and a bare path throws a TypeError on the module entry while
 *    `Socket.connect(path)` accepts it; the options object of connect reads `host`, `port`, `timeout`,
 *    `family` and `hints`; and the auto-select-family accessors only store values, connect uses one
 *    IPv4-first resolved address and does not perform multi-address Happy Eyeballs.
 *
 *  Import:
 *  ```JavaScript
 *  const net = require('net');
 *  ```
 *
 *  Example 1 — an echo server on an ephemeral port and a synchronous client:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  const server = net.createServer((conn) => {
 *      const data = conn.recv(); // wait for the request
 *      conn.send(data); // echo it back
 *      conn.close();
 *  });
 *
 *  server.listen(0, '127.0.0.1');
 *  const port = server.address().port;
 *
 *  const client = net.connect(port, '127.0.0.1');
 *  client.send('ping');
 *  console.log(client.recv().toString()); // ping
 *
 *  client.close();
 *  server.stop();
 *  ```
 *
 *  Example 2 — the listener form reports a refused connection as an event, the blocking form throws:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  // nothing listens on port 1: the listener form returns immediately and delivers
 *  // the failure to 'error' instead of throwing
 *  const socket = net.connect(1, '127.0.0.1', () => {
 *      console.log('connected');
 *  });
 *  socket.on('error', (ev) => {
 *      console.log(ev.syscall, ev.hostname); // connect 127.0.0.1
 *  });
 *  ```
 *
 *  Example 3 — address detection and lookup helpers that do not need a server:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  console.log(net.isIP('127.0.0.1')); // 4
 *  console.log(net.isIP('::1')); // 6
 *  console.log(net.isIP('example.com')); // 0
 *  console.log(net.isIPv4('127.0.0.1'), net.isIPv6('::1')); // true true
 *
 *  // a numeric literal is resolved by the system resolver without DNS traffic
 *  console.log(net.resolve('127.0.0.1')); // 127.0.0.1
 *  console.log(net.backend()); // the async engine name, 'EPoll' on Linux
 *  ```
 *
 *  Notes:
 *
 *  - All examples run against the local machine; the URL forms of connect are the only entry point
 *    that accepts `ssl://` (handled by the tls module) and Windows pipe paths.
 *  - The module keeps process-wide state (`use_uv_socket`, the auto-select-family values); tests that
 *    toggle `use_uv_socket` should restore it and only rely on sockets created afterwards.
 *
 */
declare module 'net' {
    /**
     * @description Address family constant that selects a unix socket or Windows named pipe; it has the same value as AF_PIPE
     */
    export const AF_UNIX: 1;

    /**
     * @description Address family constant that selects a Windows named pipe; it has the same value as AF_UNIX and is only meaningful on Windows
     */
    export const AF_PIPE: 1;

    /**
     * @description Address family constant that selects IPv4; it is the default of new net.Socket()
     */
    export const AF_INET: 2;

    /**
     * @description Address family constant that selects IPv6
     */
    export const AF_INET6: 10;

    /**
     * @description Queries and sets whether sockets created afterwards use the libuv backend instead of the platform engine; the default is false
     *
     *      The flag is process-wide and is read when a Socket object is created, so it only affects later
     *      sockets and existing sockets keep the engine they were created with. Setting it to true routes
     *      sockets through libuv (a single loop); leaving it false uses the
     *      platform engine reported by backend(). The backends differ in a few edge cases, for example a
     *      read on a socket closed by another fiber reports EBADF/EPERM on the platform engine but
     *      CALL_E_CLOSED_SOCKET on the libuv backend, and some timeouts use different error numbers.
     *
     */
    var use_uv_socket: boolean;

    /**
     * @description Queries the network information of the current runtime environment
     *
     *      The result has one property per interface name holding the address records of that
     *      interface, the same dictionary os.networkInterfaces() returns; see `NetworkInterfaces`
     *      for the shape. The call is synchronous and does not perform any lookup.
     *      @return the network interface information
     *
     */
    function info(): FIBJS.NetworkInterfaces;

    /**
     * @description Queries the address of the given host name
     *
     *      The lookup goes through the system resolver (getaddrinfo) and returns the first address that
     *      matches the requested family, so a name with both A and AAAA records returns its IPv4 address
     *      by default. The result is always a single address. family must be net.AF_INET (default) or net.AF_INET6, any other value
     *      throws a TypeError. A name that cannot be resolved fails with an Error carrying syscall
     *      'getaddrinfo' and a resolver code such as ENOTFOUND, which distinguishes a missing host from a
     *      local resolver failure. The call yields the current fiber while the resolver works.
     *      @param name specifies the host name
     *      @param family specifies the type returned by the query, default is AF_INET
     *      @return the queried ip string
     *
     */
    function resolve(name: string, family?: number): string;

    function resolve(name: string, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    function resolve(name: string, family: number, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    /**
     * @description Queries the address of the given host name
     *
     *      The lookup goes through the system resolver (getaddrinfo) and returns the first address that
     *      matches the requested family, so a name with both A and AAAA records returns its IPv4 address
     *      by default. The result is always a single address. family must be net.AF_INET (default) or net.AF_INET6, any other value
     *      throws a TypeError. A name that cannot be resolved fails with an Error carrying syscall
     *      'getaddrinfo' and a resolver code such as ENOTFOUND, which distinguishes a missing host from a
     *      local resolver failure. The call yields the current fiber while the resolver works.
     *      @param name specifies the host name
     *      @param family specifies the type returned by the query, default is AF_INET
     *      @return the queried ip string
     *
     */
    function resolveSync(name: string, family?: number): string;

    /**
     * @description Queries the address of the given host name
     *
     *      The lookup goes through the system resolver (getaddrinfo) and returns the first address that
     *      matches the requested family, so a name with both A and AAAA records returns its IPv4 address
     *      by default. The result is always a single address. family must be net.AF_INET (default) or net.AF_INET6, any other value
     *      throws a TypeError. A name that cannot be resolved fails with an Error carrying syscall
     *      'getaddrinfo' and a resolver code such as ENOTFOUND, which distinguishes a missing host from a
     *      local resolver failure. The call yields the current fiber while the resolver works.
     *      @param name specifies the host name
     *      @param family specifies the type returned by the query, default is AF_INET
     *      @return the queried ip string
     *
     */
    function resolveAsync(name: string, family?: number): Promise<string>;

    /**
     * @description Quickly queries the host IPv4 address, equivalent to resolve(name)
     *
     *      A convenience wrapper of resolve(name, AF_INET); see resolve for the resolver behavior and the
     *      error shapes.
     *      @param name specifies the host name
     *      @return the queried ip string
     *
     */
    function ip(name: string): string;

    function ip(name: string, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    /**
     * @description Quickly queries the host IPv4 address, equivalent to resolve(name)
     *
     *      A convenience wrapper of resolve(name, AF_INET); see resolve for the resolver behavior and the
     *      error shapes.
     *      @param name specifies the host name
     *      @return the queried ip string
     *
     */
    function ipSync(name: string): string;

    /**
     * @description Quickly queries the host IPv4 address, equivalent to resolve(name)
     *
     *      A convenience wrapper of resolve(name, AF_INET); see resolve for the resolver behavior and the
     *      error shapes.
     *      @param name specifies the host name
     *      @return the queried ip string
     *
     */
    function ipAsync(name: string): Promise<string>;

    /**
     * @description Quickly queries the host IPv6 address, equivalent to resolve(name, net.AF_INET6)
     *
     *      A convenience wrapper of resolve(name, AF_INET6). It fails when the name has no IPv6 address,
     *      which is common on hosts without IPv6 connectivity, so prefer ip() unless the IPv6 address is
     *      required.
     *      @param name specifies the host name
     *      @return the queried ipv6 string
     *
     */
    function ipv6(name: string): string;

    function ipv6(name: string, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    /**
     * @description Quickly queries the host IPv6 address, equivalent to resolve(name, net.AF_INET6)
     *
     *      A convenience wrapper of resolve(name, AF_INET6). It fails when the name has no IPv6 address,
     *      which is common on hosts without IPv6 connectivity, so prefer ip() unless the IPv6 address is
     *      required.
     *      @param name specifies the host name
     *      @return the queried ipv6 string
     *
     */
    function ipv6Sync(name: string): string;

    /**
     * @description Quickly queries the host IPv6 address, equivalent to resolve(name, net.AF_INET6)
     *
     *      A convenience wrapper of resolve(name, AF_INET6). It fails when the name has no IPv6 address,
     *      which is common on hosts without IPv6 connectivity, so prefer ip() unless the IPv6 address is
     *      required.
     *      @param name specifies the host name
     *      @return the queried ipv6 string
     *
     */
    function ipv6Async(name: string): Promise<string>;

    /**
     * @description The BlockList class entry point, creates address block-list objects, see BlockList
     *
     *      The same class as `new net.BlockList()`; it matches IPv4 and IPv6 addresses,
     *      address ranges and CIDR subnets.
     *
     */
    const BlockList: typeof Class_BlockList;

    type BlockList = Class_BlockList;

    /**
     * @description The Socket class entry point, creates TCP and unix socket objects, see Socket
     *
     *      The same class as `net.Socket`; `net.connect(...)` is the
     *      connected-instance factory and the accepted sockets of a TcpServer are Sockets too.
     *
     */
    const Socket: typeof Class_Socket;

    type Socket = Class_Socket;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking arity-2 form. `options` may be the options object above, the remote port (the
     *      host defaults to localhost) or the unix socket path. The method returns the Socket immediately
     *      and the connection continues in the background; connectListener is registered as a once
     *      'connect' listener whose `this` is the socket. A transport failure is delivered to the 'error'
     *      event as an event object carrying errno/code, syscall, hostname and args, not as an Error; a
     *      host name that cannot be resolved fails in the calling fiber with ENOTFOUND and syscall
     *      getaddrinfo before the socket is created. See the Socket class for the events of a connected
     *      socket.
     *
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connect(options: string | number | FIBJS.ConnectOptions, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking arity-2 form. `options` may be the options object above, the remote port (the
     *      host defaults to localhost) or the unix socket path. The method returns the Socket immediately
     *      and the connection continues in the background; connectListener is registered as a once
     *      'connect' listener whose `this` is the socket. A transport failure is delivered to the 'error'
     *      event as an event object carrying errno/code, syscall, hostname and args, not as an Error; a
     *      host name that cannot be resolved fails in the calling fiber with ENOTFOUND and syscall
     *      getaddrinfo before the socket is created. See the Socket class for the events of a connected
     *      socket.
     *
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectSync(options: string | number | FIBJS.ConnectOptions, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking arity-2 form. `options` may be the options object above, the remote port (the
     *      host defaults to localhost) or the unix socket path. The method returns the Socket immediately
     *      and the connection continues in the background; connectListener is registered as a once
     *      'connect' listener whose `this` is the socket. A transport failure is delivered to the 'error'
     *      event as an event object carrying errno/code, syscall, hostname and args, not as an Error; a
     *      host name that cannot be resolved fails in the calling fiber with ENOTFOUND and syscall
     *      getaddrinfo before the socket is created. See the Socket class for the events of a connected
     *      socket.
     *
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectAsync(options: string | number | FIBJS.ConnectOptions, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking port/host form: equivalent to connect(port, host, 0, connectListener), so no
     *      fibjs connect timer is armed and the result arrives through 'connect'/'error'.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connect(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking port/host form: equivalent to connect(port, host, 0, connectListener), so no
     *      fibjs connect timer is armed and the result arrives through 'connect'/'error'.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectSync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking port/host form: equivalent to connect(port, host, 0, connectListener), so no
     *      fibjs connect timer is armed and the result arrives through 'connect'/'error'.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectAsync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking port/host/timeout form; timeout bounds the connection attempt and an expired
     *      attempt is delivered to 'error' as the event object rather than thrown.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connect(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking port/host/timeout form; timeout bounds the connection attempt and an expired
     *      attempt is delivered to 'error' as the event object rather than thrown.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectSync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking port/host/timeout form; timeout bounds the connection attempt and an expired
     *      attempt is delivered to 'error' as the event object rather than thrown.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectAsync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking unix socket / Windows pipe form: path is taken literally (no scheme), timeout
     *      bounds the attempt and the result arrives through 'connect'/'error'.
     *
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connect(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking unix socket / Windows pipe form: path is taken literally (no scheme), timeout
     *      bounds the attempt and the result arrives through 'connect'/'error'.
     *
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectSync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event after the connection is established
     *
     *      The non-blocking unix socket / Windows pipe form: path is taken literally (no scheme), timeout
     *      bounds the attempt and the result arrives through 'connect'/'error'.
     *
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function connectAsync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Creates a Socket object and establishes a connection
     *
     *      This is the blocking form: the fiber waits until the connection is established and the method
     *      returns the connected Socket, or throws. options supports:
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
     *      With timeout 0 the operating system connect timeout applies, which can be minutes on an
     *      unroutable address, so pass an explicit value when the peer may be unreachable. Option
     *      keys such as path, localAddress, localPort, lookup, signal, keepAlive or noDelay are
     *      not read; `family` (0, 4 or 6) and `hints` select the resolved family, and to connect to a
     *      unix socket use the path form of Socket.connect or a unix:/ URL through the module entry. A
     *      refused or unreachable peer throws an Error with syscall 'connect' and a code such as
     *      ECONNREFUSED; an unavailable family or a failed lookup throws ENOTFOUND (or the resolver's
     *      code) with syscall 'getaddrinfo'; an expired fibjs timer throws error number 20021.
     *
     *      @param options specifies the connection options object
     *      @return the connected Socket object
     *
     */
    function connect(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    /**
     * @description Creates a Socket object and establishes a connection
     *
     *      This is the blocking form: the fiber waits until the connection is established and the method
     *      returns the connected Socket, or throws. options supports:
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
     *      With timeout 0 the operating system connect timeout applies, which can be minutes on an
     *      unroutable address, so pass an explicit value when the peer may be unreachable. Option
     *      keys such as path, localAddress, localPort, lookup, signal, keepAlive or noDelay are
     *      not read; `family` (0, 4 or 6) and `hints` select the resolved family, and to connect to a
     *      unix socket use the path form of Socket.connect or a unix:/ URL through the module entry. A
     *      refused or unreachable peer throws an Error with syscall 'connect' and a code such as
     *      ECONNREFUSED; an unavailable family or a failed lookup throws ENOTFOUND (or the resolver's
     *      code) with syscall 'getaddrinfo'; an expired fibjs timer throws error number 20021.
     *
     *      @param options specifies the connection options object
     *      @return the connected Socket object
     *
     */
    function connectSync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    /**
     * @description Creates a Socket object and establishes a connection
     *
     *      This is the blocking form: the fiber waits until the connection is established and the method
     *      returns the connected Socket, or throws. options supports:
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
     *      With timeout 0 the operating system connect timeout applies, which can be minutes on an
     *      unroutable address, so pass an explicit value when the peer may be unreachable. Option
     *      keys such as path, localAddress, localPort, lookup, signal, keepAlive or noDelay are
     *      not read; `family` (0, 4 or 6) and `hints` select the resolved family, and to connect to a
     *      unix socket use the path form of Socket.connect or a unix:/ URL through the module entry. A
     *      refused or unreachable peer throws an Error with syscall 'connect' and a code such as
     *      ECONNREFUSED; an unavailable family or a failed lookup throws ENOTFOUND (or the resolver's
     *      code) with syscall 'getaddrinfo'; an expired fibjs timer throws error number 20021.
     *
     *      @param options specifies the connection options object
     *      @return the connected Socket object
     *
     */
    function connectAsync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Creates a Socket object and establishes a TCP connection
     *
     *      The blocking port/host/timeout form. host may be an IPv4 or IPv6 literal or a name resolved as
     *      part of the connection, and timeout is the connect timeout in milliseconds (0 leaves the
     *      operating system default). The returned Socket is already connected and ready for send/recv;
     *      see the options overload for the error behavior of the resolution
     *      step. Equivalent to `new net.Socket().connect(port, host, timeout)`.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket object
     *
     */
    function connect(port: number, host?: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket object and establishes a TCP connection
     *
     *      The blocking port/host/timeout form. host may be an IPv4 or IPv6 literal or a name resolved as
     *      part of the connection, and timeout is the connect timeout in milliseconds (0 leaves the
     *      operating system default). The returned Socket is already connected and ready for send/recv;
     *      see the options overload for the error behavior of the resolution
     *      step. Equivalent to `new net.Socket().connect(port, host, timeout)`.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket object
     *
     */
    function connectSync(port: number, host?: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket object and establishes a TCP connection
     *
     *      The blocking port/host/timeout form. host may be an IPv4 or IPv6 literal or a name resolved as
     *      part of the connection, and timeout is the connect timeout in milliseconds (0 leaves the
     *      operating system default). The returned Socket is already connected and ready for send/recv;
     *      see the options overload for the error behavior of the resolution
     *      step. Equivalent to `new net.Socket().connect(port, host, timeout)`.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket object
     *
     */
    function connectAsync(port: number, host?: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Creates a Socket or SslSocket object and establishes a connection
     *
     *      The URL form accepts these schemes:
     *      - `tcp://host:port` connects a plain Socket;
     *      - `ssl://host:port` is handled by the tls module and returns a TLSSocket;
     *      - `unix:/path` (or `unix:path`) connects a unix socket and `pipe://./name` a Windows named pipe.
     *      An unknown scheme and a tcp:// URL without a port throw a TypeError. A bare path is not a URL
     *      here: net.connect('/tmp/app.sock') throws, use 'unix:/tmp/app.sock' or
     *      new net.Socket().connect('/tmp/app.sock') instead.
     *
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port, or unix:/usr/local/proc1 or pipe://./pipe/proc1; when connecting to a pipe, replace `\` with `/`
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket or SslSocket object
     *
     */
    function connect(url: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket or SslSocket object and establishes a connection
     *
     *      The URL form accepts these schemes:
     *      - `tcp://host:port` connects a plain Socket;
     *      - `ssl://host:port` is handled by the tls module and returns a TLSSocket;
     *      - `unix:/path` (or `unix:path`) connects a unix socket and `pipe://./name` a Windows named pipe.
     *      An unknown scheme and a tcp:// URL without a port throw a TypeError. A bare path is not a URL
     *      here: net.connect('/tmp/app.sock') throws, use 'unix:/tmp/app.sock' or
     *      new net.Socket().connect('/tmp/app.sock') instead.
     *
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port, or unix:/usr/local/proc1 or pipe://./pipe/proc1; when connecting to a pipe, replace `\` with `/`
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket or SslSocket object
     *
     */
    function connectSync(url: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket or SslSocket object and establishes a connection
     *
     *      The URL form accepts these schemes:
     *      - `tcp://host:port` connects a plain Socket;
     *      - `ssl://host:port` is handled by the tls module and returns a TLSSocket;
     *      - `unix:/path` (or `unix:path`) connects a unix socket and `pipe://./name` a Windows named pipe.
     *      An unknown scheme and a tcp:// URL without a port throw a TypeError. A bare path is not a URL
     *      here: net.connect('/tmp/app.sock') throws, use 'unix:/tmp/app.sock' or
     *      new net.Socket().connect('/tmp/app.sock') instead.
     *
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port, or unix:/usr/local/proc1 or pipe://./pipe/proc1; when connecting to a pipe, replace `\` with `/`
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket or SslSocket object
     *
     */
    function connectAsync(url: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(options, connectListener): the target may be the options object, the remote
     *      port or the unix socket path, and the listener is registered as a once 'connect' listener.
     *
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnection(options: string | number | FIBJS.ConnectOptions, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(options, connectListener): the target may be the options object, the remote
     *      port or the unix socket path, and the listener is registered as a once 'connect' listener.
     *
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionSync(options: string | number | FIBJS.ConnectOptions, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(options, connectListener): the target may be the options object, the remote
     *      port or the unix socket path, and the listener is registered as a once 'connect' listener.
     *
     *      @param options the connection target
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionAsync(options: string | number | FIBJS.ConnectOptions, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, connectListener): the connection continues in the background and
     *      the result arrives through 'connect'/'error'.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnection(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, connectListener): the connection continues in the background and
     *      the result arrives through 'connect'/'error'.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionSync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, connectListener): the connection continues in the background and
     *      the result arrives through 'connect'/'error'.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionAsync(port: number, host: string, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, timeout, connectListener); an expired attempt is delivered to
     *      'error' as the event object rather than thrown.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnection(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, timeout, connectListener); an expired attempt is delivered to
     *      'error' as the event object rather than thrown.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionSync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, timeout, connectListener); an expired attempt is delivered to
     *      'error' as the event object rather than thrown.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionAsync(port: number, host: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(path, timeout, connectListener): path is taken literally (no scheme).
     *
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnection(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(path, timeout, connectListener): path is taken literally (no scheme).
     *
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionSync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Class_Stream;

    /**
     * @description Establishes a connection and triggers the connect event, the Node compatibility name of connect
     *
     *      Alias of connect(path, timeout, connectListener): path is taken literally (no scheme).
     *
     *      @param path specifies the unix socket or Windows pipe path
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @param connectListener specifies the once connect event listener
     *      @return the connected Socket object
     *
     */
    function createConnectionAsync(path: string, timeout: number, connectListener: (ev: FIBJS.GeneralObject)=>void): Promise<Class_StreamPromise>;

    /**
     * @description Establishes a TCP connection, the Node compatibility name of connect
     *
     *      Alias of connect(options): the fiber waits until the connection is established and returns
     *      the connected Socket, or throws. See connect for the accepted options and the error behavior.
     *
     *      @param options specifies the connection options object
     *      @return the connected Socket object
     *
     */
    function createConnection(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    /**
     * @description Establishes a TCP connection, the Node compatibility name of connect
     *
     *      Alias of connect(options): the fiber waits until the connection is established and returns
     *      the connected Socket, or throws. See connect for the accepted options and the error behavior.
     *
     *      @param options specifies the connection options object
     *      @return the connected Socket object
     *
     */
    function createConnectionSync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Class_Stream;

    /**
     * @description Establishes a TCP connection, the Node compatibility name of connect
     *
     *      Alias of connect(options): the fiber waits until the connection is established and returns
     *      the connected Socket, or throws. See connect for the accepted options and the error behavior.
     *
     *      @param options specifies the connection options object
     *      @return the connected Socket object
     *
     */
    function createConnectionAsync(options: {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    }): Promise<Class_StreamPromise>;

    /**
     * @description Creates a Socket object and establishes a TCP connection, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, timeout): the returned Socket is already connected and ready
     *      for send/recv. See connect for the error behavior of the resolution step.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket object
     *
     */
    function createConnection(port: number, host?: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket object and establishes a TCP connection, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, timeout): the returned Socket is already connected and ready
     *      for send/recv. See connect for the error behavior of the resolution step.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket object
     *
     */
    function createConnectionSync(port: number, host?: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket object and establishes a TCP connection, the Node compatibility name of connect
     *
     *      Alias of connect(port, host, timeout): the returned Socket is already connected and ready
     *      for send/recv. See connect for the error behavior of the resolution step.
     *
     *      @param port specifies the remote port
     *      @param host specifies the remote address or host name, default is localhost
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket object
     *
     */
    function createConnectionAsync(port: number, host?: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description Creates a Socket or SslSocket object and establishes a connection, the Node compatibility name of connect
     *
     *      Alias of connect(url, timeout): accepts tcp://, ssl://, unix: and pipe:// urls.
     *
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port, or unix:/usr/local/proc1 or pipe://./pipe/proc1; when connecting to a pipe, replace `\` with `/`
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket or SslSocket object
     *
     */
    function createConnection(url: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket or SslSocket object and establishes a connection, the Node compatibility name of connect
     *
     *      Alias of connect(url, timeout): accepts tcp://, ssl://, unix: and pipe:// urls.
     *
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port, or unix:/usr/local/proc1 or pipe://./pipe/proc1; when connecting to a pipe, replace `\` with `/`
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket or SslSocket object
     *
     */
    function createConnectionSync(url: string, timeout?: number): Class_Stream;

    /**
     * @description Creates a Socket or SslSocket object and establishes a connection, the Node compatibility name of connect
     *
     *      Alias of connect(url, timeout): accepts tcp://, ssl://, unix: and pipe:// urls.
     *
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port, or unix:/usr/local/proc1 or pipe://./pipe/proc1; when connecting to a pipe, replace `\` with `/`
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Socket or SslSocket object
     *
     */
    function createConnectionAsync(url: string, timeout?: number): Promise<Class_StreamPromise>;

    /**
     * @description The Smtp class entry point, creates SMTP client objects, see Smtp
     *
     *      SMTP is an application protocol on top of a TCP/TLS connection; net.openSmtp(url, timeout) is
     *      the connected-instance factory.
     *
     */
    const Smtp: typeof Class_Smtp;

    type Smtp = Class_Smtp;

    /**
     * @description Creates a Smtp object and establishes a connection, see Smtp
     *
     *      Blocking: the fiber waits for the SMTP greeting and the method returns an Smtp ready for the
     *      protocol commands (see Smtp). Connection failures are the same as connect, and an smtp:// url
     *      is not accepted, pass tcp:// or ssl:// explicitly.
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Smtp object
     *
     */
    function openSmtp(url: string, timeout?: number): Class_Smtp;

    function openSmtp(url: string, callback: (err: Error | undefined | null, retVal: Class_Smtp)=>any): void;

    function openSmtp(url: string, timeout: number, callback: (err: Error | undefined | null, retVal: Class_Smtp)=>any): void;

    /**
     * @description Creates a Smtp object and establishes a connection, see Smtp
     *
     *      Blocking: the fiber waits for the SMTP greeting and the method returns an Smtp ready for the
     *      protocol commands (see Smtp). Connection failures are the same as connect, and an smtp:// url
     *      is not accepted, pass tcp:// or ssl:// explicitly.
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Smtp object
     *
     */
    function openSmtpSync(url: string, timeout?: number): Class_Smtp;

    /**
     * @description Creates a Smtp object and establishes a connection, see Smtp
     *
     *      Blocking: the fiber waits for the SMTP greeting and the method returns an Smtp ready for the
     *      protocol commands (see Smtp). Connection failures are the same as connect, and an smtp:// url
     *      is not accepted, pass tcp:// or ssl:// explicitly.
     *      @param url specifies the connection protocol, which can be: tcp://host:port or ssl://host:port
     *      @param timeout specifies the timeout in milliseconds, default is 0
     *      @return the connected Smtp object
     *
     */
    function openSmtpAsync(url: string, timeout?: number): Promise<Class_SmtpPromise>;

    /**
     * @description The TcpServer class entry point, creates a TCP server, see TcpServer
     *
     *      The server class of the module; net.createServer(...) is the factory form and
     *      a TcpServer may also be created with new net.TcpServer(...).
     *
     */
    const TcpServer: typeof Class_TcpServer;

    type TcpServer = Class_TcpServer;

    /**
     * @description The TcpServer class under the Server name, see TcpServer
     *
     *      Alias of TcpServer: `net.Server` is the class of the servers created by
     *      net.createServer.
     *
     */
    const Server: typeof Class_TcpServer;

    type Server = Class_TcpServer;

    /**
     * @description Creates a TCP server
     *
     *      options supports two bind properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "address": "", // the listening address, defaults to all addresses
     *          "port": 0       // the listening port; without it nothing is bound and listen() is required
     *      })
     *      ```
     *      With both properties the server binds address:port immediately and start() begins accepting;
     *      with address only it binds that address with an OS-assigned port (or a unix path when the
     *      address is not an IP literal); with neither it only stores the handler and listen() must be
     *      called. These are bind options; `listen()` is only needed when the constructor did not bind.
     *
     *      listener may be given in any of these forms:
     *      - a Handler object, invoked as it is;
     *      - an array of handlers, wrapped in a Chain and invoked in order;
     *      - a handler function `(socket) => any`, called with each accepted connection;
     *      - a routing map object, whose keys are match patterns and whose values are handlers in these
     *        same forms (see mq.Routing); it matches messages, so a raw connection cannot be routed;
     *      - a path/address string: a directory or an `http(s)://` address, converted through the Handler
     *        constructor.
     *
     *      @param options the server options object, which can contain the following properties:
     *       - address: specifies the listening address, default is all addresses
     *       - port: specifies the listening port, optional. When not provided, listen() must be called to start
     *      @param listener the connection handler
     *      @return the TcpServer object
     *
     */
    function createServer(options: {
        address?: string;
        port?: number;
    }, listener: FIBJS.TcpServerInput): Class_TcpServer;

    /**
     * @description Creates a TCP server
     *
     *      The deferred form: only the handler is stored, no address is bound. Call listen(port[, addr[,
     *      backlog]]) or start() after a bind before clients can connect. See the options overload for the
     *      accepted listener forms and the handler model.
     *      @param listener the connection handler
     *      @return a TcpServer object not bound to a port; listen() must be called to start it
     *
     */
    function createServer(listener: FIBJS.TcpServerInput): Class_TcpServer;

    /**
     * @description The alias of the UrlObject class, see UrlObject
     *
     *      The URL parser used by the URL forms of connect.
     *
     */
    const Url: typeof Class_UrlObject;

    type Url = Class_UrlObject;

    /**
     * @description Queries the asynchronous network engine of the current system
     *
     *      The name is platform specific: 'IOCP' on win32, 'KQueue' on darwin/freebsd and 'EPoll' on
     *      linux/android. It reports the platform engine; sockets created while use_uv_socket is true use
     *      libuv instead.
     *      @return the network engine name
     *
     */
    function backend(): string;

    /**
     * @description Detects whether the input is an IP address
     *
     *      IPv4 must be dot-decimal without leading zeroes ('127.000.000.001' returns 0). IPv6 accepts
     *      compressed and IPv4-mapped forms ('::ffff:127.0.0.1' returns 6). A value that is not a string
     *      is converted with toString first, so an object whose toString yields an address is classified
     *      as an address. No lookup is performed, a host name returns 0.
     *      @param ip the value to detect; a non-string value is not an IP address
     *      @return 0 for an invalid IP address, 4 for IPv4 and 6 for IPv6
     *
     */
    function isIP(ip?: any): number;

    /**
     * @description Detects whether the input is an IPv4 address
     *
     *      Equivalent to `isIP(ip) == 4`; the accepted syntax is dot-decimal without leading zeroes. Any
     *      failure to convert the value (for example null or a number) returns false instead of throwing.
     *      @param ip the value to detect; a non-string value is not an IP address
     *      @return true if it is IPv4, otherwise returns false
     *
     */
    function isIPv4(ip?: any): boolean;

    /**
     * @description Detects whether the input is an IPv6 address
     *
     *      Equivalent to `isIP(ip) == 6`; it accepts compressed forms and IPv4-mapped addresses. Any
     *      failure to convert the value returns false instead of throwing.
     *      @param ip the value to detect; a non-string value is not an IP address
     *      @return true if it is IPv6, otherwise returns false
     *
     */
    function isIPv6(ip?: any): boolean;

    /**
     * @description Queries whether net.connect enables automatic address selection by default
     *
     *      Compatibility accessor: the value is stored so consumers that read it at module load
     *      (for example playwright-core) work unmodified, but connect does not perform multi-address
     *      Happy Eyeballs; it resolves one IPv4-first address. The companion timeout is
     *      getDefaultAutoSelectFamilyAttemptTimeout.
     *      @return the current default value, default is true
     *
     */
    function getDefaultAutoSelectFamily(): boolean;

    /**
     * @description Sets whether net.connect enables automatic address selection by default
     *
     *      Stores the value only; it does not enable multi-address Happy Eyeballs. connect resolves one
     *      address with the IPv4-first order and uses that address; the family can still be restricted
     *      with the `family` option of connect. The setter returns nothing.
     *      @param enabled specifies the default value, which must be a boolean
     *
     */
    function setDefaultAutoSelectFamily(enabled: boolean): void;

    /**
     * @description Queries the default automatic address selection timeout
     *
     *      Compatibility accessor; see setDefaultAutoSelectFamily. It is only stored
     *      and is never used by connect.
     *      @return the current default timeout in milliseconds, default is 250
     *
     */
    function getDefaultAutoSelectFamilyAttemptTimeout(): number;

    /**
     * @description Sets the default automatic address selection timeout
     *
     *      Values below 10 are rejected with an out-of-range error whose message is
     *      "setDefaultAutoSelectFamilyAttemptTimeout: milliseconds must be >= 10, got N.". Like the family switch, the value is only stored and never used by connect.
     *      @param milliseconds specifies the default timeout in milliseconds, which must be an integer greater than or equal to 10
     *
     */
    function setDefaultAutoSelectFamilyAttemptTimeout(milliseconds: number): void;


    type TcpServerListener = FIBJS.TcpServerListener;
    type NetworkInterfaces = FIBJS.NetworkInterfaces;
    type HandlerMap = FIBJS.HandlerMap;
    type TcpServerValue = FIBJS.TcpServerValue;
    type TcpServerInput = FIBJS.TcpServerInput;
}

// Additional declarations for the `net` module; TypeScript merges this block
// with the generated declarations. Shapes follow @types/node 22/26.

declare module 'net' {
    import { LookupAddress, LookupOptions } from 'dns';

    /**
     * @description The address a server or socket is bound to
     *
     *      It carries the three fields returned by `server.address()` /
     *      `socket.address()`; `family` is the string form (`'IPv4'` /
     *      `'IPv6'`). For a unix domain socket `address` is the path and the
     *      other two fields are placeholders.
     */
    interface AddressInfo {
        address: string;
        family: string;
        port: number;
    }

    /** Custom address lookup function used by net.connect. */
    type LookupFunction = (
        hostname: string,
        options: LookupOptions,
        callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
    ) => void;

    interface OnReadOpts {
        buffer: Uint8Array | (() => Uint8Array);
        callback(bytesWritten: number, buffer: Uint8Array): boolean;
    }

    interface SocketConstructorOpts {
        fd?: number | undefined;
        allowHalfOpen?: boolean | undefined;
        onread?: OnReadOpts | undefined;
        readable?: boolean | undefined;
        writable?: boolean | undefined;
        signal?: AbortSignal | undefined;
    }

    interface TcpSocketConnectOpts {
        port: number;
        host?: string | undefined;
        localAddress?: string | undefined;
        localPort?: number | undefined;
        hints?: number | undefined;
        family?: number | undefined;
        lookup?: LookupFunction | undefined;
        noDelay?: boolean | undefined;
        keepAlive?: boolean | undefined;
        keepAliveInitialDelay?: number | undefined;
        autoSelectFamily?: boolean | undefined;
        autoSelectFamilyAttemptTimeout?: number | undefined;
        blockList?: BlockList | undefined;
    }

    interface IpcSocketConnectOpts {
        path: string;
    }

    type SocketConnectOpts = TcpSocketConnectOpts | IpcSocketConnectOpts;

    interface TcpNetConnectOpts extends TcpSocketConnectOpts, SocketConstructorOpts {
        timeout?: number | undefined;
    }

    interface IpcNetConnectOpts extends IpcSocketConnectOpts, SocketConstructorOpts {
        timeout?: number | undefined;
    }

    type NetConnectOpts = TcpNetConnectOpts | IpcNetConnectOpts;
}
