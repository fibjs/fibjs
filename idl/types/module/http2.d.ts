/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `http2` module; TypeScript merges this block
// with the generated declarations.

declare module 'http2' {
    import { ConnectionOptions as TlsConnectionOptions } from 'tls';

    /** HTTP/2 SETTINGS payload (Node shape). */
    interface Settings {
        headerTableSize?: number | undefined;
        enablePush?: boolean | undefined;
        initialWindowSize?: number | undefined;
        maxFrameSize?: number | undefined;
        maxConcurrentStreams?: number | undefined;
        maxHeaderListSize?: number | undefined;
        maxHeaderSize?: number | undefined;
        enableConnectProtocol?: boolean | undefined;
        customSettings?: { [key: string]: number } | undefined;
    }

    /** HTTP/2 session options (Node shape; not TLS options). */
    interface SessionOptions {
        maxDeflateDynamicTableSize?: number | undefined;
        maxSettings?: number | undefined;
        maxSessionMemory?: number | undefined;
        maxHeaderListPairs?: number | undefined;
        maxOutstandingPings?: number | undefined;
        maxSendHeaderBlockLength?: number | undefined;
        paddingStrategy?: number | undefined;
        peerMaxConcurrentStreams?: number | undefined;
        settings?: Settings | undefined;
        remoteCustomSettings?: number[] | undefined;
        unknownProtocolTimeout?: number | undefined;
        strictFieldWhitespaceValidation?: boolean | undefined;
    }

    interface ClientSessionOptions extends SessionOptions {
        maxReservedRemoteStreams?: number | undefined;
        createConnection?: ((authority: URL, option: SessionOptions) => import('stream').Duplex) | undefined;
        protocol?: "http:" | "https:" | undefined;
    }

    interface SecureClientSessionOptions extends ClientSessionOptions, TlsConnectionOptions {}
}
