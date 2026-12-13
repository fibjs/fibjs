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
     *      `import type { AddressInfo } from 'node:net'` resolves to this
     *      interface.
     */
    interface AddressInfo {
        address: string;
        family: string;
        port: number;
    }
}
