/// <reference path="../interface/Message.d.ts" />
/// <reference path="../interface/Socket.d.ts" />
/// <reference path="../interface/TLSSocket.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/// <reference path="../interface/KeyObject.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/CryptoKey.d.ts" />
/// <reference path="../interface/EventSource.d.ts" />
/// <reference path="../interface/X509CertificateRequest.d.ts" />
/// <reference path="../interface/X509Certificate.d.ts" />
/// <reference path="../interface/SecureContext.d.ts" />
/// <reference path="../interface/HttpClient.d.ts" />
/// <reference path="../interface/Headers.d.ts" />
/// <reference path="../interface/MenuItem.d.ts" />
/// <reference path="../interface/Menu.d.ts" />
/// <reference path="../interface/RTCPeerConnection.d.ts" />
/// <reference path="../interface/RTCDataChannel.d.ts" />
/// <reference path="../interface/WebSocket.d.ts" />
/// <reference path="../interface/WebView.d.ts" />
/// <reference path="../interface/Handler.d.ts" />
declare namespace FIBJS {
    type TypedArray = Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array | Uint8ClampedArray | Float32Array | Float64Array | BigInt64Array | BigUint64Array;

    interface GeneralObject {
        [k: string]: any;
    }

    type HandlerFunction = (req: Class_Message, ...params: any[])=>void;

    type HttpRouteHandler<TReq extends Class_HttpRequest = Class_HttpRequest> = (req: TReq, ...captures: string[])=>void;

    type HttpServerHandler<TReq extends Class_HttpRequest = Class_HttpRequest, TRes extends Class_HttpResponse = Class_HttpResponse> = (req: TReq, res: TRes)=>void;

    type TcpServerListener = (socket: Class_Socket)=>void;

    type TlsServerListener = (socket: Class_TLSSocket)=>void;

    type AbortEvent = {
        type: string;
        target: Class_AbortSignal;
        reason?: string;
    };

    type AppendFileOptions = {
        encoding?: string;
        flag?: string;
        mode?: number;
    };

    type AsymmetricKeyDetails = {
        modulusLength?: number;
        publicExponent?: bigint;
        hashAlgorithm?: string;
        mgf1HashAlgorithm?: string;
        saltLength?: number;
        divisorLength?: number;
        namedCurve?: string;
    };

    type AsyncLocalStorageOptions = {
        defaultValue?: any;
        name?: any;
    };

    type AsyncResourceOptions = {
        triggerAsyncId?: number;
        requireManualDestroy?: boolean;
    };

    type BbsOptions = {
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        suite?: string;
        header?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        proof_header?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    type BlobOptions = {
        type?: string;
        endings?: string;
    };

    type BrotliOptions = {
        level?: number;
        params?: FIBJS.CodecParams;
    };

    type CertificateRequestOptions = {
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        subject?: FIBJS.StringMap | FIBJS.SubjectAttribute[];
        hashAlgorithm?: string;
    };

    type ChildProcessOptions = {
        cwd?: string;
        stdio?: string | any[];
        env?: any;
        encoding?: string;
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        silent?: boolean | number | string;
        detached?: boolean;
        uid?: number;
        gid?: number;
        windowsVerbatimArguments?: boolean;
        windowsHide?: boolean;
        timeout?: number;
        killSignal?: string;
        signal?: Class_AbortSignal;
        cols?: number;
        rows?: number;
    };

    type ChooseFileOptions = {
        title?: string;
        type?: string;
        defaultPath?: string;
        multiSelections?: boolean;
        filters?: FIBJS.DialogFilter[];
    };

    type ClientNameOptions = {
        host?: string;
        port?: number;
        localAddress?: string;
    };

    type ConnectOptions = {
        host?: string;
        port?: number;
        timeout?: number;
        family?: number;
        hints?: number;
    };

    type CorsOptions = {
        origins?: string | string[];
        credentials?: boolean | number | string;
    };

    type CryptoKeyPair = {
        publicKey: Class_CryptoKey;
        privateKey: Class_CryptoKey;
    };

    type DOMEventInit = {
        bubbles?: boolean;
        cancelable?: boolean;
        composed?: boolean;
    };

    type DgramBindOptions = {
        port: number;
        address: string;
    };

    type DgramRinfo = {
        address: string;
        family: string;
        port: number;
        size: number;
    };

    type DgramSocketOptions = {
        type?: string | number;
        reuseAddr?: boolean | number | string;
        ipv6Only?: boolean | number | string;
        recvBufferSize?: string | number;
        sendBufferSize?: string | number;
    };

    type DialogFilter = {
        name: string;
        extensions: string[];
    };

    type DiffieHellmanOptions = {
        privateKey: Class_KeyObject;
        publicKey: Class_KeyObject;
    };

    type DnsAddressRecord = {
        address: string;
        ttl: number;
    };

    type DnsMxRecord = {
        exchange: string;
        priority: number;
    };

    type DnsNaptrRecord = {
        flags: string;
        service: string;
        regexp: string;
        replacement: string;
        order: number;
        preference: number;
    };

    type DnsSoaRecord = {
        nsname: string;
        hostmaster: string;
        serial: number;
        refresh: number;
        retry: number;
        expire: number;
        minttl: number;
    };

    type DnsSrvRecord = {
        name: string;
        port: number;
        priority: number;
        weight: number;
    };

    type DnsTlsaRecord = {
        certUsage: number;
        selector: number;
        match: number;
        data: ArrayBuffer;
    };

    type EmitWarningOptions = {
        type?: string;
        code?: string;
        detail?: string;
    };

    type EncapsulatedBits = {
        sharedKey: ArrayBuffer;
        ciphertext: ArrayBuffer;
    };

    type EncapsulatedKey = {
        sharedKey: Class_CryptoKey;
        ciphertext: ArrayBuffer;
    };

    type EncodingOptions = {
        encoding?: string;
    };

    type EncryptOptions = {
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        padding?: number;
        oaepHash?: string;
        oaepLabel?: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer | string;
    };

    type EventEmitterOptions = {
        captureRejections?: boolean;
    };

    type EventIteratorOptions = {
        signal?: Class_AbortSignal;
        close?: string[];
    };

    type EventListenerOptions = {
        once?: boolean;
    };

    type EventSourceErrorEvent = {
        type: string;
        target: Class_EventSource;
        code: number;
        reason: string;
    };

    type EventSourceEvent = {
        type: string;
        target: Class_EventSource;
    };

    type EventSourceMessageEvent = {
        type: string;
        target: Class_EventSource;
        data: string;
        id?: string;
        retry?: string;
    };

    type FileHandleReadFileOptions = {
        encoding?: string;
    };

    type FileHandleReadOptions = {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    };

    type FileHandleWriteFileOptions = {
        encoding?: string;
    };

    type FileHandlerOptions = {
        autoIndex?: boolean | number | string;
        maxAge?: number;
        immutable?: boolean | number | string;
        cacheControl?: boolean | number | string;
        headers?: {
            [pattern: string]: FIBJS.HeaderMap;
        };
    };

    type FileInit = {
        data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        type?: string;
        endings?: string;
        lastModified?: number;
        name?: string;
    };

    type FileOptions = {
        type?: string;
        endings?: string;
        lastModified?: number;
        data?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        name?: string;
    };

    type GenerateKeyPairOptions = {
        modulusLength?: number;
        publicExponent?: number;
        hashAlgorithm?: string;
        mgf1Algorithm?: string;
        saltLength?: number;
        divisorLength?: number;
        namedCurve?: string;
        paramEncoding?: string;
        publicKeyEncoding?: FIBJS.KeyEncodingOptions;
        privateKeyEncoding?: FIBJS.KeyEncodingOptions;
    };

    type GenerateX509CertificateOptions = {
        csr?: Class_X509CertificateRequest | Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        subject?: FIBJS.StringMap | FIBJS.SubjectAttribute[];
        publicKey?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        asymmetricKeyType?: string;
        serialNumber: bigint | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        notBefore: Date;
        notAfter: Date;
        signature: {
            digest?: string;
            key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
            asymmetricKeyType?: string;
        };
        issuer?: Class_X509Certificate;
        extensions?: FIBJS.X509ExtensionOptions[];
    };

    type GuiCapabilities = {
        platform: string;
        session: string | null;
        window: {
            position: boolean;
            focusRequest: boolean;
            state: boolean;
            alwaysOnTop: boolean;
            transparency: boolean;
            clientFrame: boolean;
        };
        webview: {
            screenshot: boolean;
            devTools: boolean;
        };
        tray: {
            title: boolean;
            tooltip: boolean;
            click: boolean;
        };
        dialog: {
            parent: boolean;
            sheet: boolean;
        };
        menu: {
            mutable: boolean;
        };
    };

    type Http2RequestOptions = {
        endStream?: boolean;
    };

    type Http2Settings = {
        headerTableSize?: number;
        enablePush?: number | boolean;
        maxConcurrentStreams?: number;
        initialWindowSize?: number;
        maxFrameSize?: number;
        maxHeaderListSize?: number;
    };

    type HttpClientOptions = {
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
        keepAlive?: boolean;
        timeout?: number;
        enableCookie?: boolean;
        autoRedirect?: boolean;
        enableEncoding?: boolean;
        enableH2?: boolean;
        maxHeadersCount?: number;
        maxHeaderSize?: number;
        maxBodySize?: number;
        userAgent?: string;
        poolTimeout?: number;
        maxFreeSockets?: number;
        proxyEnv?: FIBJS.StringMap;
    };

    type HttpCookieOptions = {
        name?: string;
        value?: string;
        expires?: Date | string | number;
        domain?: string;
        path?: string;
        secure?: boolean | number | string;
        httpOnly?: boolean | number | string;
    };

    type HttpRequestOptions = {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: Class_Headers | FIBJS.HeaderMap | (string[])[] | null;
        body?: any;
        json?: any;
        pack?: any;
        keepAlive?: boolean;
        timeout?: number;
        redirect?: string;
        streaming?: boolean;
        signal?: Class_AbortSignal;
        mode?: string;
        credentials?: string;
        cache?: string;
        referrer?: string;
        referrerPolicy?: string;
        integrity?: string;
        duplex?: string;
        keepalive?: boolean;
        agent?: Class_HttpClient;
        httpClient?: Class_HttpClient;
    };

    type HttpResponseOptions = {
        status?: number;
        statusText?: string;
        headers?: Class_Headers | FIBJS.HeaderMap;
    };

    type InspectOptions = {
        colors?: boolean;
        depth?: number | null;
        table?: boolean;
        encode_string?: boolean;
        maxArrayLength?: number;
        maxStringLength?: number;
        fields?: string[];
    };

    type JwkOtherPrime = {
        r: string;
        d: string;
        t: string;
    };

    type KeyEncodingOptions = {
        format?: string;
        type?: string;
        cipher?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    type KeyOptions = {
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
    };

    type MenuItemClickEvent = {
        type: string;
        target: Class_MenuItem;
    };

    type MenuItemOptions = {
        id?: string;
        type?: string;
        icon?: string;
        label?: string;
        tooltip?: string;
        enabled?: boolean;
        checked?: boolean;
        submenu?: Class_Menu;
        onclick?: (ev: {
            type: string;
            target: Class_MenuItem;
        })=>void;
    };

    type MessageEventInit = {
        data?: any | null;
    };

    type MkdirOptions = {
        recursive?: boolean;
        mode?: string | number;
    };

    type MlKemParams = {
        name: string;
    };

    type NetworkInterfaceInfo = {
        address: string;
        netmask: string;
        family: string;
        mac: string;
        internal: boolean;
        scopeid?: number;
    };

    type PerformanceObserverOptions = {
        entryTypes?: string[];
        type?: string;
    };

    type PipeOptions = {
        end?: boolean;
    };

    type QueryStringParseOptions = {
        maxKeys?: number;
    };

    type RTCDataChannelErrorEvent = {
        error: string;
    };

    type RTCDataChannelMessageEvent = {
        data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    type RTCDataChannelOptions = {
        ordered?: boolean;
        maxPacketLifeTime?: number;
        maxRetransmits?: number;
        protocol?: string;
        negotiated?: boolean;
        id?: number;
    };

    type RTCFingerprint = {
        algorithm: string;
        fingerprint: string;
    };

    type RTCIceCandidateInit = {
        candidate?: string;
        sdpMid?: string;
    };

    type RTCIceServer = {
        urls: string | string[];
        username?: string;
        credential?: string;
    };

    type RTCListenerConnectionEvent = {
        peerConnection: Class_RTCPeerConnection;
        request: FIBJS.RTCListenerRequest;
    };

    type RTCListenerErrorEvent = {
        message: string;
    };

    type RTCListenerOptions = {
        certPem?: string;
        keyPem?: string;
        keyPass?: string;
        maxMessageSize?: number;
        maxConnections?: number;
        maxConnectionsPerAddress?: number;
        authorize?: (request: {
            version: number;
            serverUfrag: string;
            clientUfrag: string;
            clientPwd: string;
            remoteAddress: string;
            remotePort: number;
            localPort: number;
        })=>boolean;
    };

    type RTCListenerRequest = {
        version: number;
        serverUfrag: string;
        clientUfrag: string;
        clientPwd: string;
        remoteAddress: string;
        remotePort: number;
        localPort: number;
    };

    type RTCPeerConnectionDataChannelEvent = {
        channel: Class_RTCDataChannel;
    };

    type RTCPeerConnectionLocalDescriptionEvent = {
        description: {
            type: string;
            sdp: string;
            usernameFragment?: string;
        };
    };

    type RTCPeerConnectionOptions = {
        certificateType?: string;
        iceTransportPolicy?: string;
        iceServers?: FIBJS.RTCIceServer[];
        maxMessageSize?: number;
        enableIceUdpMux?: boolean;
        disableFingerprintVerification?: boolean;
        bindAddress?: string;
        port?: number;
        iceUfrag?: string;
        icePwd?: string;
        certPem?: string;
        keyPem?: string;
        keyPass?: string;
    };

    type RTCPeerConnectionSecureEvent = {
        fingerprint: {
            algorithm: string;
            fingerprint: string;
        };
    };

    type RTCPeerConnectionStateEvent = {
        state: string;
    };

    type RTCSctpSettings = {
        recvBufferSize?: number;
        sendBufferSize?: number;
        maxChunksOnQueue?: number;
        initialCongestionWindow?: number;
        maxBurst?: number;
        congestionControlModule?: number;
        delayedSackTimeMs?: number;
        minRetransmitTimeoutMs?: number;
        maxRetransmitTimeoutMs?: number;
        initialRetransmitTimeoutMs?: number;
        maxRetransmitAttempts?: number;
        heartbeatIntervalMs?: number;
    };

    type RTCServerOptions = {
        credentials?: FIBJS.StringMap;
        maxAllocations?: number;
        maxPeers?: number;
        bindAddress?: string;
        port?: number;
        relayPortRangeBegin?: number;
        relayPortRangeEnd?: number;
    };

    type RTCSessionDescriptionInfo = {
        type: string;
        sdp: string;
        usernameFragment?: string;
    };

    type RTCSessionDescriptionInit = {
        type: string;
        sdp?: string;
    };

    type ReadFileOptions = {
        encoding?: string;
        flag?: string;
    };

    type ReaddirOptions = {
        recursive?: boolean;
        withFileTypes?: boolean | number | string;
        encoding?: string;
    };

    type ScriptOptions = {
        filename?: string;
        lineOffset?: number;
        columnOffset?: number;
        cachedData?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        type?: string;
    };

    type ScriptRunOptions = {
        timeout?: number;
    };

    type SemVerOptions = {
        loose?: boolean;
        includePrerelease?: boolean;
        rtl?: boolean;
    };

    type SharedKeyParams = {
        name: string;
        hash?: string;
        length?: number;
    };

    type SignCreateOptions = {
        dsaEncoding?: string;
        padding?: number;
        saltLength?: number;
    };

    type SignOptions = {
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        format?: string;
        type?: string;
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        encoding?: string;
        namedCurve?: string;
        asymmetricKeyType?: string;
        toX25519?: boolean;
        dsaEncoding?: string;
        padding?: number;
        saltLength?: number;
        context?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    type SshOptions = {
        user?: string;
        port?: number;
    };

    type StatOptions = {
        throwIfNoEntry?: boolean | number | string;
    };

    type SubjectAttribute = {
        name: string;
        value: string;
    };

    type SupportedAlgorithm = {
        name: string;
        hash?: string;
        namedCurve?: string;
    };

    type TcpServerOptions = {
        address?: string;
        port?: number;
    };

    type TitlebarOptions = {
        style?: string;
        height?: string;
    };

    type TlsConnectOptions = {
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
    };

    type TlsOptions = {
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
    };

    type TransactionOptions = {
        behavior?: string;
    };

    type TrayOptions = {
        icon: string;
        title?: string;
        tooltip?: string;
        menu?: any;
    };

    type UserInfoOptions = {
        encoding?: string;
    };

    type UuidV1Options = {
        msecs?: number;
        nsecs?: number;
        clockseq?: number;
        node?: Class_Buffer | ArrayBufferView | ArrayBufferLike | any[];
    };

    type UuidV4Options = {
        random?: Class_Buffer | ArrayBufferView | ArrayBufferLike | any[];
    };

    type UuidV7Options = {
        msecs?: number;
    };

    type VmRunOptions = {
        filename?: string;
        lineOffset?: number;
        columnOffset?: number;
        cachedData?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        type?: string;
        timeout?: number;
    };

    type WASIHostOptions = {
        version: string;
        args?: any[];
        env?: FIBJS.ValueMap;
        preopens?: FIBJS.StringMap;
        sockets?: FIBJS.WASISocketOption[];
        stdin?: number;
        stdout?: number;
        stderr?: number;
        returnOnExit?: boolean;
    };

    type WASISocketOption = {
        address?: string;
        port: number;
    };

    type WatchFileOptions = {
        persistent?: boolean;
        bigint?: boolean;
        interval?: number;
    };

    type WatchOptions = {
        persistent?: boolean;
        recursive?: boolean;
        encoding?: string;
    };

    type WebSocketCloseEvent = {
        type: string;
        target: Class_WebSocket;
        code: number;
        reason?: string;
    };

    type WebSocketErrorEvent = {
        type: string;
        target: Class_WebSocket;
        code: string | number;
        reason?: string;
        errno?: number;
        syscall?: string;
        hostname?: string;
    };

    type WebSocketOptions = {
        protocol?: string;
        protocols?: string[];
        origin?: string;
        perMessageDeflate?: boolean;
        maxPayload?: number;
        httpClient?: Class_HttpClient;
        headers?: Class_Headers | FIBJS.HeaderMap;
    };

    type WebSocketUpgradeOptions = {
        protocol?: string;
        protocols?: string[];
        perMessageDeflate?: boolean;
        maxPayload?: number;
    };

    type WebViewEvent = {
        type: string;
        target: Class_WebView;
    };

    type WebViewLoadEvent = {
        type: string;
        target: Class_WebView;
        url: string;
    };

    type WebViewLoadFailedEvent = {
        type: string;
        target: Class_WebView;
        url: string;
        message: string;
    };

    type WebViewMessageEvent = {
        type: string;
        target: Class_WebView;
        data: string;
    };

    type WebViewMoveEvent = {
        type: string;
        target: Class_WebView;
        left: number;
        top: number;
    };

    type WebViewOptions = {
        url?: string;
        file?: string;
        icon?: string;
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        visible?: boolean;
        hideOnClose?: boolean;
        minWidth?: number;
        minHeight?: number;
        maxWidth?: number;
        maxHeight?: number;
        frame?: boolean;
        titlebar?: string | FIBJS.TitlebarOptions;
        resizable?: boolean;
        fullscreen?: boolean;
        maximize?: boolean;
        menu?: Class_Menu;
        app?: FIBJS.GeneralObject;
        devtools?: boolean;
        onloading?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onload?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onclose?: ()=>void;
        onmove?: (ev: {
            type: string;
            target: Class_WebView;
            left: number;
            top: number;
        })=>void;
        onresize?: (ev: {
            type: string;
            target: Class_WebView;
            width: number;
            height: number;
        })=>void;
        onfocus?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onblur?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onmessage?: (ev: {
            type: string;
            target: Class_WebView;
            data: string;
        })=>void;
    };

    type WebViewResizeEvent = {
        type: string;
        target: Class_WebView;
        width: number;
        height: number;
    };

    type WindowBounds = {
        x?: number;
        y?: number;
        width?: number;
        height?: number;
    };

    type WorkerInfo = {
        threadId: number;
        parentThreadId: number;
        script: string;
        age: number;
        state: string;
        disposeBlocked: string;
        activity: number;
        resources: number;
        waiters: number;
        referenced: boolean;
    };

    type WorkerOptions = {
        eval?: boolean;
        workerData?: any;
        file_system?: boolean;
        safe_buffer?: boolean;
    };

    type WriteFileOptions = {
        encoding?: string;
        flag?: string;
        mode?: number;
    };

    type X509CheckEmailOptions = {
        subject?: string;
    };

    type X509CheckHostOptions = {
        subject?: string;
        wildcards?: boolean;
        partialWildcards?: boolean;
        multiLabelWildcards?: boolean;
        singleLabelSubdomains?: boolean;
    };

    type X509ExtensionOptions = {
        type: string;
        critical?: boolean;
        ca?: boolean;
        pathLength?: number;
        usages?: string[];
        names?: {
            type?: string;
            value?: string;
        }[];
        oid?: string;
        value?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    type XmlParseOptions = {
        maxElementDepth?: number | string | boolean;
        maxNodeCount?: number | string | boolean;
    };

    type ZlibOptions = {
        level?: number;
        windowBits?: number;
        memLevel?: number;
        strategy?: number;
        maxOutputLength?: number;
    };

    type ZstdOptions = {
        level?: number;
        windowBits?: number;
        strategy?: number;
        nbWorkers?: number;
        pledgedSrcSize?: number;
        params?: FIBJS.CodecParams;
    };

    interface CodecParams {
        [pattern: string]: number;
    }

    interface EventMap {
        [pattern: string]: (...args: any[])=>void;
    }

    interface HandlerMap {
        [pattern: string]: Class_Handler | FIBJS.HandlerMap | string | FIBJS.HandlerFunction | (Class_Handler | FIBJS.HandlerMap | string | FIBJS.HandlerFunction)[];
    }

    interface HeaderMap {
        [pattern: string]: string | string[] | number | Date;
    }

    type HttpRouteMap<TReq extends Class_HttpRequest = Class_HttpRequest> = {
        [pattern: string]: FIBJS.HttpRouteValue<TReq>;
    };

    interface Jwk {
        [pattern: string]: string | string[] | {
            r: string;
            d: string;
            t: string;
        }[] | boolean;
    }

    interface KVMap {
        [pattern: string]: string | Class_Buffer;
    }

    interface NetworkInterfaces {
        [pattern: string]: {
            address: string;
            netmask: string;
            family: string;
            mac: string;
            internal: boolean;
            scopeid?: number;
        }[];
    }

    interface RedisScoreMap {
        [pattern: string]: Class_Buffer | string | number;
    }

    interface SocketPool {
        [pattern: string]: Class_Socket[];
    }

    interface StringMap {
        [pattern: string]: string;
    }

    interface ValueMap {
        [pattern: string]: any;
    }

    type HttpRouteValue<TReq extends Class_HttpRequest = Class_HttpRequest> = Class_Handler | FIBJS.HttpRouteMap<TReq> | string | FIBJS.HttpRouteHandler<TReq> | FIBJS.HttpRouteValue<TReq>[];

    type HttpServerValue = Class_Handler | Class_HandlerPromise | string | FIBJS.HttpServerHandler;

    type HttpServerInput = HttpServerValue | HttpServerValue[];

    type TcpServerValue = Class_Handler | Class_HandlerPromise | string | FIBJS.TcpServerListener;

    type TcpServerInput = TcpServerValue | TcpServerValue[];

    type TlsServerValue = Class_Handler | Class_HandlerPromise | string | FIBJS.TlsServerListener;

    type TlsServerInput = TlsServerValue | TlsServerValue[];

}

