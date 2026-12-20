/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `tls` module; TypeScript merges this block
// with the generated declarations.

declare module 'tls' {
    /** Options for tls.connect (Node shape, keeping fibjs TLS options). */
    interface ConnectionOptions extends SecureContextOptions {
        host?: string | undefined;
        port?: number | undefined;
        path?: string | undefined;
        socket?: import('stream').Duplex | undefined;
        checkServerIdentity?: ((hostname: string, cert: any) => Error | undefined) | undefined;
        servername?: string | undefined;
        session?: Class_Buffer | undefined;
        minDHSize?: number | undefined;
        lookup?: import('net').LookupFunction | undefined;
        timeout?: number | undefined;
        ALPNProtocols?: readonly string[] | ArrayBufferView | undefined;
        enableTrace?: boolean | undefined;
    }
}
