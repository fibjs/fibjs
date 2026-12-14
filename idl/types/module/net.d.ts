// Additional declarations for the `net` module; TypeScript merges this block
// with the generated declarations.

declare module 'net' {
    /**
     * @description The address a server or socket is bound to
     *
     *      It carries the three fields returned by `server.address()` /
     *      `socket.address()`; `family` is the string form (`'IPv4'` /
     *      `'IPv6'`). For a unix domain socket `address` is the path and the
     *      other two fields are placeholders.
     *
     *      It is the address result of the core `TcpServer#address()` method
     *      (the same shape as DgramSocket/RTCListener address()), so the field
     *      list has one source in the IDL-generated declarations.
     *
     *      `import type { AddressInfo } from 'node:net'` resolves to this
     *      alias.
     */
    type AddressInfo = ReturnType<Class_TcpServer['address']>;

    /**
     * Options for net.connect on an IPC endpoint.
     *
     * Extends the fibjs connect options with the Node-specific fields that
     * third-party declarations (undici's connector, for example) reference.
     */
    interface IpcNetConnectOpts extends FIBJS.ConnectOptions {
        path?: string;
        lookup?: LookupFunction;
    }

    /**
     * Options for net.connect on a TCP endpoint.
     *
     * Extends the fibjs connect options with the Node-specific lookup hook.
     */
    interface TcpNetConnectOpts extends FIBJS.ConnectOptions {
        lookup?: LookupFunction;
    }

    /** Custom address lookup function used by net.connect. */
    type LookupFunction = (
        hostname: string,
        options: import('dns').LookupOptions,
        callback: (
            err: Error | null,
            address: string | import('dns').LookupAddress[],
            family?: number
        ) => void
    ) => void;
}
