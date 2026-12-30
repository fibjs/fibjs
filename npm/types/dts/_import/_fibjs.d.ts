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
/// <reference path="../interface/object.d.ts" />
declare namespace FIBJS {
    type TypedArray = Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array | Uint8ClampedArray | Float32Array | Float64Array | BigInt64Array | BigUint64Array;

    interface GeneralObject {
        [k: string]: any;
    }

    type GlobalObject = typeof globalThis;

    type HandlerFunction = (req: Class_Message, ...params: any[])=>void;

    type HttpRouteHandler<TReq extends Class_HttpRequest = Class_HttpRequest> = (req: TReq, ...captures: string[])=>void;

    type HttpServerHandler<TReq extends Class_HttpRequest = Class_HttpRequest, TRes extends Class_HttpResponse = Class_HttpResponse> = (req: TReq, res: TRes)=>void;

    type TcpServerListener = (socket: Class_Socket)=>void;

    type TlsServerListener = (socket: Class_TLSSocket)=>void;

    /**
     * @description The payload of the `abort` event of an AbortSignal
     *
     *  The event object handed to the listeners of `abort` (through on/once,
     *  addEventListener or the `onabort` property). It is a plain object, not a
     *  DOMEvent instance: `type` is always `"abort"` and `target` is the signal that
     *  fired. `reason` is present only when the abort carried a string reason; a
     *  value reason is exposed solely through AbortSignal.reason.
     *
     *  Example 1 — a string reason travels with the event:
     *  ```JavaScript
     *  const ac = new AbortController();
     *
     *  ac.signal.onabort = (ev) => {
     *      console.log(ev.type, ev.reason); // abort stopped
     *      console.log(ev.target === ac.signal); // true
     *  };
     *  ac.abort('stopped');
     *  ```
     *  Example 2 — a value reason is exposed through AbortSignal.reason only:
     *  ```JavaScript
     *  const ac = new AbortController();
     *  const err = new Error('boom');
     *
     *  ac.signal.addEventListener('abort', (ev) => {
     *      console.log(Object.keys(ev).join(',')); // target,type
     *      console.log(ac.signal.reason === err); // true
     *  });
     *  ac.abort(err);
     *  ```
     *
     */
    type AbortEvent = {
        /**
         * @description the event name, always `abort`
         */
        type: string;
        /**
         * @description the signal that fired the event
         */
        target: Class_AbortSignal;
        /**
         * @description the string abort reason; absent when the reason is a value
         * @default ""
         */
        reason?: string;
    };

    /**
     * @description Options for fs.appendFile.
     *
     *      `encoding` only validates/encodes the string form; `flag` and `mode` are
     *      used when the first argument is a path (the descriptor form ignores them).
     *
     */
    type AppendFileOptions = {
        /**
         * @description codec used to encode a string value before appending
         * @default ""
         */
        encoding?: string;
        /**
         * @description open mode used when the first argument is a path
         * @default "a"
         */
        flag?: string;
        /**
         * @description permission bits used when the file is created
         * @default 0666
         */
        mode?: number;
    };

    /**
     * @description The key parameters of an asymmetric KeyObject
     *
     *  Only the fields that describe the key type are
     *  present, so the same type covers RSA (`modulusLength`, `publicExponent`),
     *  RSA-PSS (additionally `hashAlgorithm`, `mgf1HashAlgorithm`, `saltLength`), DSA
     *  (`modulusLength`, `divisorLength`) and EC/SM2 (`namedCurve`). A DH key reports
     *  an empty object and a secret key reports undefined, which is why
     *  `KeyObject.asymmetricKeyDetails` declares the `|Undefined` alternative.
     *
     *  Example 1 — read the RSA parameters:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
     *  const details = privateKey.asymmetricKeyDetails;
     *
     *  console.log(details.modulusLength); // 1024
     *  console.log(details.publicExponent); // 65537n
     *  console.log(details.namedCurve); // undefined, the field is RSA only
     *  ```
     *
     *  Example 2 — the EC parameters carry the curve name:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  const { privateKey } = crypto.generateKeyPairSync('ec', {
     *      namedCurve: 'secp384r1'
     *  });
     *
     *  console.log(privateKey.asymmetricKeyDetails.namedCurve); // secp384r1
     *  console.log(privateKey.asymmetricKeyDetails.modulusLength); // undefined
     *  ```
     *
     */
    type AsymmetricKeyDetails = {
        /**
         * @description The key size in bits (RSA and DSA)
         */
        modulusLength?: number;
        /**
         * @description The public exponent of an RSA key, as a BigInt
         */
        publicExponent?: bigint;
        /**
         * @description The digest name of an RSA-PSS key
         */
        hashAlgorithm?: string;
        /**
         * @description The MGF1 digest name of an RSA-PSS key
         */
        mgf1HashAlgorithm?: string;
        /**
         * @description The minimum salt length of an RSA-PSS key, in bytes
         */
        saltLength?: number;
        /**
         * @description The size of q in bits (DSA)
         */
        divisorLength?: number;
        /**
         * @description The OpenSSL curve name (EC and SM2)
         */
        namedCurve?: string;
    };

    /**
     * @description Options for the AsyncLocalStorage constructor.
     *
     *      `defaultValue` is returned by getStore when no store is set; `name` is a
     *      debugging name, converted to its string form.
     *
     */
    type AsyncLocalStorageOptions = {
        /**
         * @description value returned by getStore when no store is set
         */
        defaultValue?: any;
        /**
         * @description debugging name, converted to its string form
         */
        name?: any;
    };

    /**
     * @description Options accepted as the second argument of `AsyncResource`.
     *
     *      A numeric second argument keeps working as the legacy shorthand for
     *      `triggerAsyncId`. `requireManualDestroy` is accepted and ignored, because
     *      the runtime has no destroy hooks.
     *
     *      Example — record an explicit trigger id:
     *      ```JavaScript
     *      const { AsyncResource } = require('async_hooks');
     *
     *      const resource = new AsyncResource('Job', { triggerAsyncId: 7 });
     *      console.log(resource.triggerAsyncId()); // 7
     *      ```
     *
     *      Example 2 — the option defaults to the trigger id 0:
     *      ```JavaScript
     *      const { AsyncResource } = require('async_hooks');
     *
     *      const resource = new AsyncResource('Job', { requireManualDestroy: true });
     *      console.log(resource.triggerAsyncId()); // 0
     *      ```
     *
     */
    type AsyncResourceOptions = {
        /**
         * @description the async id that triggered this resource, informational
         */
        triggerAsyncId?: number;
        /**
         * @description accepted and ignored
         */
        requireManualDestroy?: boolean;
    };

    /**
     * @description Structured key and BBS options for the bbsSign family.
     *
     *      `key` is required. The key-import fields are the same as in KeyOptions.
     *      `suite` selects the BBS ciphersuite; 'Bls12381Sha256' is the only suite
     *      defined by the BBS signature draft. `header`
     *      is bound into the signature and `proof_header` is used when deriving or
     *      verifying a proof.
     *
     */
    type BbsOptions = {
        /**
         * @description existing KeyObject, raw key bytes, PEM text or a JWK object
         */
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key format, such as 'pem', 'der', 'jwk' or 'raw'
         */
        format?: string;
        /**
         * @description ASN.1 key type, such as 'pkcs1', 'pkcs8' or 'spki'
         */
        type?: string;
        /**
         * @description passphrase used to decrypt or encrypt a PEM key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description codec used to decode a string key or string buffer
         * @default "utf8"
         */
        encoding?: string;
        /**
         * @description curve name for EC key import
         */
        namedCurve?: string;
        /**
         * ! Canonical key type for raw-public/raw-private/raw-seed key input.
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an Ed25519 key to X25519 while importing
         * @default false
         */
        toX25519?: boolean;
        /**
         * @description BBS ciphersuite, 'Bls12381Sha256'
         * @default "Bls12381Sha256"
         */
        suite?: string;
        /**
         * @description header bound into the signature
         */
        header?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description header used when deriving or verifying a proof
         */
        proof_header?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    /**
     * @description Options shared by the Blob constructors.
     *
     *  `type` is lowercased and stored as the blob MIME type; `endings` selects
     *  whether text newlines are converted to the platform form (`native`) or kept
     *  as they are (`transparent`). The record is shared by the Blob and File
     *  constructors.
     *
     */
    type BlobOptions = {
        /**
         * @description MIME type, stored lowercased; empty means no type
         * @default ""
         */
        type?: string;
        /**
         * @description line-ending handling, "transparent" or "native"
         * @default "transparent"
         */
        endings?: string;
    };

    /**
     * @description Options for `zlib.BrotliCompress` and `zlib.BrotliDecompress`.
     *
     *      `params` is an object whose keys are `BROTLI_PARAM_*` constants and whose
     *      values are then passed to the bundled encoder or decoder. `level` is an
     *      alias of `BROTLI_PARAM_QUALITY` and is default 11; the decompressor accepts
     *      but ignores it. Other keys are ignored.
     *
     *      Example — set the quality through `level`:
     *      ```JavaScript
     *      const zlib = require('zlib');
     *      const C = zlib.constants;
     *
     *      const br = new zlib.BrotliCompress({ level: 5 });
     *      const packed = br._processChunk('hello', C.Z_FINISH);
     *      console.log(new zlib.BrotliDecompress()._processChunk(packed, C.Z_FINISH).toString()); // hello
     *      ```
     *
     *      Example 2 — set an encoder parameter by id:
     *      ```JavaScript
     *      const zlib = require('zlib');
     *      const C = zlib.constants;
     *
     *      const br = new zlib.BrotliCompress({
     *          params: { [C.BROTLI_PARAM_QUALITY]: 5 }
     *      });
     *      const packed = br._processChunk('hello', C.Z_FINISH);
     *      console.log(packed.length > 0); // true
     *      ```
     *
     */
    type BrotliOptions = {
        /**
         * @description Brotli quality, an alias of `BROTLI_PARAM_QUALITY`, default 11
         * @default 11
         */
        level?: number;
        /**
         * @description map of `BROTLI_PARAM_*` constant to an integer value
         */
        params?: FIBJS.CodecParams;
    };

    /**
     * @description Options for creating an X.509 certificate request.
     *
     *      `key` is required. The key-import fields are the same as in KeyOptions.
     *      `subject` holds the subject entries (C, O, CN, ...) as a name→value map or
     *      as an array of SubjectAttribute records, and `hashAlgorithm` selects the
     *      signature digest (default 'sha256', or 'sm3' for SM2 keys).
     *
     */
    type CertificateRequestOptions = {
        /**
         * @description existing KeyObject, raw key bytes, PEM text or a JWK object
         */
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key format, such as 'pem', 'der', 'jwk' or 'raw'
         */
        format?: string;
        /**
         * @description ASN.1 key type, such as 'pkcs1', 'pkcs8' or 'spki'
         */
        type?: string;
        /**
         * @description passphrase used to decrypt or encrypt a PEM key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description codec used to decode a string key or string buffer
         * @default "utf8"
         */
        encoding?: string;
        /**
         * @description curve name for EC key import
         */
        namedCurve?: string;
        /**
         * ! Canonical key type for raw-public/raw-private/raw-seed key input.
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an Ed25519 key to X25519 while importing
         * @default false
         */
        toX25519?: boolean;
        /**
         * @description subject entries as a name/value map or SubjectAttribute array
         */
        subject?: FIBJS.StringMap | FIBJS.SubjectAttribute[];
        /**
         * @description signature digest, such as 'sha256' or 'sm3'
         */
        hashAlgorithm?: string;
    };

    /**
     * @description Creation options shared by the `child_process` functions.
     *
     *      `spawn`, `spawnSync`, `exec`, `execFile`, `execSync`, `execFileSync`,
     *      `fork` and `run` all start a child process through the same native
     *      record, so every form accepts every field; a field a form does not use is
     *      ignored. `stdio`, `env`, `cwd`, `argv0`, `detached`, the `windows*` flags
     *      and the `cols`/`rows` pty geometry are the spawn set; `execPath`,
     *      `execArgv` and `silent` are read by `fork` only; `serialization` selects
     *      the IPC wire format; `encoding` and `input` belong to the buffered forms;
     *      and `run` forces `stdio` to `'inherit'`. Synchronous helpers ignore
     *      `signal` and reject an `'ipc'` descriptor. `ssh` takes `SshOptions`
     *      instead.
     *
     *      Example 1 — pass an environment and pipe the output:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const child = child_process.spawn(process.execPath,
     *          ['-e', 'process.stdout.write(process.env.FIBJS_OPT)'],
     *          { env: { FIBJS_OPT: 'option' }, stdio: 'pipe' });
     *      console.log(child.stdout.readAll().toString()); // option
     *      console.log(child.join()); // 0
     *      ```
     *
     *      Example 2 — feed stdin and decode the buffered stdout:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const command = `"${process.execPath}" -e "process.stdin.pipe(process.stdout)"`;
     *      child_process.exec(command, { input: 'ping\n', encoding: 'utf8' }, (err, stdout) => {
     *          console.log(JSON.stringify(stdout)); // "ping\n"
     *      });
     *      ```
     *
     */
    type ChildProcessOptions = {
        /**
         * @description working directory of the child process, default: the current directory
         */
        cwd?: string;
        /**
         * @description argv[0] passed to the child process; defaults to the executable path
         */
        argv0?: string;
        /**
         * @description fork only: executable used to start the child, default: process.execPath
         */
        execPath?: string;
        /**
         * @description fork only: runtime arguments placed before the module; defaults to process.execArgv
         */
        execArgv?: string[];
        /**
         * @description IPC serialization mode, 'json' (default) or 'advanced'
         */
        serialization?: string;
        /**
         * @description 'pipe', 'ignore', 'inherit', 'overlapped', 'pty', or an array with one entry per descriptor; missing entries 0-2 default to 'pipe', later entries to 'ignore'
         */
        stdio?: string | any[];
        /**
         * @description an object whose entries are rendered with String(); absent inherits the parent environment
         */
        env?: any;
        /**
         * @description decode stdout/stderr with this encoding, 'buffer' keeps Buffers
         */
        encoding?: string;
        /**
         * @description Buffer or string written to the child's stdin
         */
        input?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        /**
         * @description maximum number of bytes buffered from each piped descriptor before the child is terminated
         */
        maxBuffer?: number;
        /**
         * @description run the command through a shell; true selects the platform shell and a string names the shell executable
         */
        shell?: string | boolean;
        /**
         * @description fork only: pipe the child's stdio instead of inheriting it
         */
        silent?: boolean | number | string;
        /**
         * @description start the child as the leader of a new process group
         */
        detached?: boolean;
        /**
         * @description POSIX user identity of the child
         */
        uid?: number;
        /**
         * @description POSIX group identity of the child
         */
        gid?: number;
        /**
         * @description Windows: pass the command line without quoting
         */
        windowsVerbatimArguments?: boolean;
        /**
         * @description Windows: hide the console window
         */
        windowsHide?: boolean;
        /**
         * @description kill the child with killSignal after this many milliseconds
         */
        timeout?: number;
        /**
         * @description signal used by timeout and signal abort, default "SIGTERM"
         */
        killSignal?: string;
        /**
         * @description AbortSignal that kills the child when aborted
         */
        signal?: Class_AbortSignal;
        /**
         * @description pty only: initial number of terminal columns
         */
        cols?: number;
        /**
         * @description pty only: initial number of terminal rows
         */
        rows?: number;
    };

    /**
     * @description Options accepted by gui.chooseFile.
     *
     *      The record mirrors the native file-dialog settings: a title, the dialog
     *      type, the initial directory, whether several files may be selected and the
     *      optional file-type filters.
     *
     *      Example 1 — an open-file dialog with an image filter:
     *      ```JavaScript
     *      const options = {
     *          title: 'Select images',
     *          type: 'openFile',
     *          multiSelections: true,
     *          filters: [{ name: 'Images', extensions: ['png', 'jpg'] }]
     *      };
     *      ```
     *
     *      Example 2 — a save dialog starting in a specific directory:
     *      ```JavaScript
     *      const options = {
     *          type: 'saveFile',
     *          defaultPath: '/tmp'
     *      };
     *      ```
     *
     */
    type ChooseFileOptions = {
        /**
         * @description dialog title, empty when the native default is used
         */
        title?: string;
        /**
         * @description dialog kind: openFile, openDirectory or saveFile
         * @default "openFile"
         */
        type?: string;
        /**
         * @description directory shown when the dialog opens
         */
        defaultPath?: string;
        /**
         * @description whether several files may be selected; ignored by saveFile
         * @default false
         */
        multiSelections?: boolean;
        /**
         * @description file-type filters shown by the native dialog
         */
        filters?: FIBJS.DialogFilter[];
    };

    /**
     * @description Options of `HttpClient.getName`.
     *
     *      `getName` builds the connection pool key of a client as
     *      `protocol//host:port[:localAddress]`. The defaults are the ones of the
     *      client itself: an empty host, the `defaultPort` of the client and no local
     *      address.
     *
     *      Example 1 — an explicit host and port:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const client = new http.Client();
     *      console.log(client.getName({ host: 'example.com', port: 8443 })); // http://example.com:8443
     *      client.destroy();
     *      ```
     *
     *      Example 2 — the port defaults to the client default port:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const client = new http.Client();
     *      console.log(client.getName({ host: 'example.com' })); // http://example.com:80
     *      client.destroy();
     *      ```
     *
     */
    type ClientNameOptions = {
        /**
         * @description host part of the pool key, default empty
         */
        host?: string;
        /**
         * @description port part of the pool key, default the client defaultPort
         */
        port?: number;
        /**
         * @description local address appended after the port
         */
        localAddress?: string;
    };

    /**
     * @description Initialization dictionary of CloseEvent
     *
     *  The dictionary extends the event flags with the close handshake details:
     *  `code` is the close status code (1000 for a normal closure, 1006 when the
     *  connection was lost), `reason` is the optional UTF-8 reason text and `wasClean`
     *  reports whether the closing handshake completed. All keys are optional and
     *  default to zero, the empty string and false; unknown keys are ignored.
     *
     *  Example 1 — initialize a clean close event:
     *  ```JavaScript
     *  const ev = new CloseEvent('close', { code: 1000, reason: 'done', wasClean: true });
     *  console.log(ev.code, ev.reason, ev.wasClean); // 1000 done true
     *  ```
     *
     *  Example 2 — the default dictionary values:
     *  ```JavaScript
     *  const ev = new CloseEvent('close');
     *  console.log(ev.code, ev.reason, ev.wasClean); // 0  false
     *  ```
     *
     */
    type CloseEventInit = {
        /**
         * @description whether the event bubbles; false by default
         */
        bubbles?: boolean;
        /**
         * @description whether the event is cancelable; false by default
         */
        cancelable?: boolean;
        /**
         * @description whether the event crosses the shadow boundary; false by default
         */
        composed?: boolean;
        /**
         * @description the close status code; 0 by default
         */
        code?: number;
        /**
         * @description the close reason text; empty by default
         */
        reason?: string;
        /**
         * @description whether the connection closed cleanly; false by default
         */
        wasClean?: boolean;
    };

    /**
     * @description Options shared by the socket connect entry points.
     *
     *      All fields are optional; the generated record keeps them as std::optional so
     *      that an absent key is distinguishable from a provided default. host, port,
     *      timeout, family and hints are read; path, lookup, localAddress, localPort,
     *      signal, noDelay and keepAlive are not part of this record.
     *
     */
    type ConnectOptions = {
        /**
         * @description Target host name or address literal, default localhost
         * @default "localhost"
         */
        host?: string;
        /**
         * @description Remote port; 0 selects the unix-socket / named-pipe path form where supported
         * @default 0
         */
        port?: number;
        /**
         * @description Connect timeout in milliseconds, 0 disables the fibjs timer
         * @default 0
         */
        timeout?: number;
        /**
         * @description Address family preference: 0 selects from the resolved addresses, 4 or 6 restricts it
         *
         *      A value other than 0, 4 or 6 is rejected with ERR_INVALID_ARG_VALUE. When the host is an
         *      address literal, a conflicting family fails with ENOTFOUND and syscall getaddrinfo without a
         *      lookup.
         * @default 0
         */
        family?: number;
        /**
         * @description getaddrinfo hints bit mask: ADDRCONFIG, ALL and V4MAPPED
         *
         *      When family is 0 and hints is 0, ADDRCONFIG is applied on platforms that expose it. Other
         *      bits are rejected with ERR_INVALID_ARG_VALUE.
         * @default 0
         */
        hints?: number;
    };

    /**
     * @description Options for `HttpHandler.enableCrossOrigin` and
     *      `HttpServer.enableCrossOrigin`.
     *
     *      `origins` is either one origin string or an array of origin strings.
     *      `credentials` is read by truthiness, so the boolean is accepted together
     *      with the scalar values the old loader tolerated.
     *
     *      Example — allow one origin:
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const handler = new http.Handler((req, res) => {
     *          res.write('body');
     *      });
     *      handler.enableCrossOrigin('Content-Type', {
     *          origins: 'http://app.example.com'
     *      });
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('GET / HTTP/1.1\r\nHost: example.com\r\n' +
     *          'Origin: http://app.example.com\r\nConnection: close\r\n\r\n'));
     *      stm.rewind();
     *      handler.invoke(stm);
     *
     *      stm.rewind();
     *      const response = stm.readAll().toString();
     *      console.log(response.indexOf('Access-Control-Allow-Origin: http://app.example.com') >= 0); // true
     *      ```
     *
     *      Example 2 — allow several origins and send credentials:
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const handler = new http.Handler((req, res) => {
     *          res.write('body');
     *      });
     *      handler.enableCrossOrigin('Content-Type, X-Token', {
     *          origins: ['http://app.example.com', 'https://admin.example.com'],
     *          credentials: true
     *      });
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('GET / HTTP/1.1\r\nHost: example.com\r\n' +
     *          'Origin: https://admin.example.com\r\nConnection: close\r\n\r\n'));
     *      stm.rewind();
     *      handler.invoke(stm);
     *
     *      stm.rewind();
     *      const response = stm.readAll().toString();
     *      console.log(response.indexOf('Access-Control-Allow-Credentials: true') >= 0); // true
     *      ```
     *
     */
    type CorsOptions = {
        /**
         * @description one allowed origin, or an array of allowed origins
         */
        origins?: string | string[];
        /**
         * @description send Access-Control-Allow-Credentials when truthy
         */
        credentials?: boolean | number | string;
    };

    /**
     * @description One generated key pair: the two keys of an asymmetric algorithm
     *
     *  CryptoKeyPair is what subtle.generateKey returns for an asymmetric algorithm
     *  (ECDSA, ECDH, Ed25519, X25519, RSA): publicKey is the key that verifies, encrypts or
     *  derives, privateKey the one that signs, decrypts or is used as the private
     *  half. The pair is built by the generator and never accepted as an input; the
     *  two fields are CryptoKey objects.
     *
     *  Example 1 — generate a signing pair and export its public half:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
     *      console.log(pair.publicKey.type, pair.privateKey.type); // public private
     *      console.log(pair.publicKey.algorithm.name); // ECDSA
     *  })();
     *  ```
     *
     *  Example 2 — an HMAC call returns one secret key instead of a pair:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const key = await crypto.subtle.generateKey(
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *      console.log(key.type, key.publicKey === undefined, key.privateKey === undefined);
     *      // secret true true
     *  })();
     *  ```
     *
     */
    type CryptoKeyPair = {
        /**
         * @description The public key of the pair
         */
        publicKey: Class_CryptoKey;
        /**
         * @description The private key of the pair
         */
        privateKey: Class_CryptoKey;
    };

    /**
     * @description Event initialization dictionary for `DOMEvent`.
     *
     *      All flags default to false. A flag is enabled only by the boolean `true`;
     *      a non-boolean value is rejected instead of being treated as false.
     *
     *      Example — an event with all flags enabled:
     *      ```JavaScript
     *      const ev = new Event('load', { bubbles: true, cancelable: true, composed: true });
     *      console.log(ev.type, ev.bubbles, ev.cancelable, ev.composed);
     *      // load true true true
     *      ```
     *
     *      Example 2 — every flag defaults to false:
     *      ```JavaScript
     *      const ev = new Event('tick');
     *      console.log(ev.bubbles, ev.cancelable, ev.composed); // false false false
     *      ```
     *
     */
    type DOMEventInit = {
        /**
         * @description whether the event bubbles during dispatch
         */
        bubbles?: boolean;
        /**
         * @description whether preventDefault can cancel the event
         */
        cancelable?: boolean;
        /**
         * @description whether the event crosses shadow boundaries
         */
        composed?: boolean;
    };

    /**
     * @description Options for binding a datagram socket by object.
     *
     *      Both fields are required; a missing key is reported as a missing parameter,
     *      matching the positional port/address form.
     *
     */
    type DgramBindOptions = {
        /**
         * @description port to bind
         */
        port: number;
        /**
         * @description local address or unix socket path to bind
         */
        address: string;
    };

    /**
     * @description Source information carried by a DgramSocket message event.
     *
     *      The four fields are the sender address, its address family, the sender port
     *      and the number of payload bytes received.
     *
     *      Example 1 — an IPv4 sender:
     *      ```JavaScript
     *      const rinfo = { address: '127.0.0.1', family: 'IPv4', port: 41234, size: 5 };
     *      ```
     *
     *      Example 2 — an IPv6 sender:
     *      ```JavaScript
     *      const rinfo = { address: '::1', family: 'IPv6', port: 41235, size: 12 };
     *      ```
     *
     */
    type DgramRinfo = {
        /**
         * @description Sender address in presentation form (for example 127.0.0.1 or ::1)
         */
        address: string;
        /**
         * @description Address family reported by the socket, IPv4 or IPv6
         */
        family: string;
        /**
         * @description Sender UDP port
         */
        port: number;
        /**
         * @description Payload length in bytes
         */
        size: number;
    };

    /**
     * @description Options for dgram.createSocket.
     *
     *      `type` selects the address family and is required when no string type is
     *      passed. The two flags are read by truthiness, and the buffer
     *      sizes are numbers (numeric strings are accepted for compatibility with the
     *      historical options-object loader).
     *
     *      Example:
     *      ```JavaScript
     *      const dgram = require('dgram');
     *      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
     *      console.log(socket.type); // udp4
     *      socket.close();
     *      ```
     *
     *      Example 2 — tune the socket buffers:
     *      ```JavaScript
     *      const dgram = require('dgram');
     *      const socket = dgram.createSocket({
     *          type: 'udp4',
     *          recvBufferSize: 65536,
     *          sendBufferSize: 65536
     *      });
     *      console.log(socket.recvBufferSize > 0); // true
     *      socket.close();
     *      ```
     *
     */
    type DgramSocketOptions = {
        /**
         * @description address family: "udp4" or "udp6"
         */
        type?: string | number;
        /**
         * @description allow multiple sockets to bind the same address
         */
        reuseAddr?: boolean | number | string;
        /**
         * @description restrict an IPv6 socket to IPv6
         */
        ipv6Only?: boolean | number | string;
        /**
         * @description receive buffer size in bytes
         */
        recvBufferSize?: string | number;
        /**
         * @description send buffer size in bytes
         */
        sendBufferSize?: string | number;
    };

    /**
     * @description One file-type filter of the chooseFile dialog.
     *
     *  Both fields are required: `name` labels the filter in the native dialog and
     *  `extensions` lists the accepted extensions without the leading dot. An empty
     *  extension list is allowed and means "all files" on the platforms that support
     *  it.
     *
     *  Example 1 — an image filter:
     *  ```JavaScript
     *  const filter = { name: 'Images', extensions: ['png', 'jpg'] };
     *  console.log(filter.name, filter.extensions.length); // Images 2
     *  ```
     *
     *  Example 2 — a text filter:
     *  ```JavaScript
     *  const filter = { name: 'Text', extensions: ['txt', 'md'] };
     *  console.log(filter.name, filter.extensions.join(',')); // Text txt,md
     *  ```
     *
     */
    type DialogFilter = {
        /**
         * @description label shown by the native file dialog
         */
        name: string;
        /**
         * @description accepted extensions, written without the leading dot
         */
        extensions: string[];
    };

    /**
     * @description Options for crypto.diffieHellman: the local private key and the
     *      peer's public key. Both fields are required and must be KeyObjects.
     *
     *  The call returns the shared secret as a Buffer. The private key must carry
     *  private material and the peer key public material; raw key bytes are rejected
     *  here, so import them with createPrivateKey/createPublicKey first.
     *
     */
    type DiffieHellmanOptions = {
        /**
         * @description local private KeyObject
         */
        privateKey: Class_KeyObject;
        /**
         * @description peer public KeyObject
         */
        publicKey: Class_KeyObject;
    };

    /**
     * @description One address answer of a DNS query, with its time to live
     *
     *  A record the resolver returns instead of a bare address when the query asks
     *  for the ttl (`dns.resolve4(name, { ttl: true })`): address is the IPv4 or IPv6
     *  text and ttl the remaining time to live in seconds, as the server reported it.
     *  Without the ttl option the same answer is a plain string, so a member that may
     *  return either declares `(DnsAddressRecord|String)[]`.
     *
     *  Example 1 — read the addresses and their ttls:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  dns.resolve4('example.com', { ttl: true }).forEach((a) => {
     *      console.log(a.address, a.ttl);
     *  });
     *  ```
     *
     *  Example 2 — the same query without the option yields plain strings:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  const addresses = dns.resolve6('example.com');
     *  console.log(typeof addresses[0]); // string
     *  ```
     *
     */
    type DnsAddressRecord = {
        /**
         * @description The address as text, IPv4 or IPv6 according to the query
         */
        address: string;
        /**
         * @description The remaining time to live of the answer, in seconds
         */
        ttl: number;
    };

    /**
     * @description One mail exchanger answer of a DNS query
     *
     *  `dns.resolveMx` returns one of these per MX record: exchange is the host name of
     *  the mail server and priority its preference number, lower being preferred.
     *
     *  Example 1 — list the exchangers in the order the server returned them:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      dns.resolveMx('gmail.com').forEach((mx) => {
     *          console.log(mx.priority, mx.exchange);
     *      });
     *  } catch (e) {
     *      console.log(e.code); // ENODATA when the name has no MX record
     *  }
     *  ```
     *
     *  Example 2 — pick the preferred exchanger by sorting on priority:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      const mx = dns.resolveMx('gmail.com').sort((a, b) => a.priority - b.priority);
     *      if (mx.length > 0)
     *          console.log(mx[0].exchange);
     *  } catch (e) {
     *      console.log(e.code);
     *  }
     *  ```
     *
     */
    type DnsMxRecord = {
        /**
         * @description The host name of the mail server
         */
        exchange: string;
        /**
         * @description The preference number; the lower the value the more preferred
         */
        priority: number;
    };

    /**
     * @description One naming authority pointer answer of a DNS query
     *
     *  `dns.resolveNaptr` returns one of these per NAPTR record: the flags, service,
     *  regular expression and replacement strings of RFC 3403 plus the order and
     *  preference numbers that decide which record is applied first.
     *
     *  Example 1 — read the service and its replacement:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      dns.resolveNaptr('sip2sip.info').forEach((naptr) => {
     *          console.log(naptr.order, naptr.preference, naptr.service, naptr.replacement);
     *      });
     *  } catch (e) {
     *      console.log(e.code); // ENODATA when the name has no NAPTR record
     *  }
     *  ```
     *
     *  Example 2 — apply the regexp of the most preferred record:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      const naptr = dns.resolveNaptr('sip2sip.info')
     *          .sort((a, b) => a.order - b.order || a.preference - b.preference)[0];
     *      if (naptr && naptr.regexp !== '')
     *          console.log('rewrite with', naptr.regexp);
     *  } catch (e) {
     *      console.log(e.code);
     *  }
     *  ```
     *
     */
    type DnsNaptrRecord = {
        /**
         * @description The flags that control the rewrite, `s`, `a`, `u` or `p`
         */
        flags: string;
        /**
         * @description The service the record applies to, such as `SIP+D2U`
         */
        service: string;
        /**
         * @description The regular expression that rewrites the name; may be empty
         */
        regexp: string;
        /**
         * @description The host name that replaces the queried one; may be empty
         */
        replacement: string;
        /**
         * @description The order in which records are applied; lower goes first
         */
        order: number;
        /**
         * @description The preference among records of the same order; lower is preferred
         */
        preference: number;
    };

    /**
     * @description The start of authority answer of a DNS query
     *
     *  `dns.resolveSoa` returns this one record: nsname is the primary name server,
     *  hostmaster the mailbox of the zone administrator and the remaining fields the
     *  zone counters of RFC 1035, delivered as plain numbers.
     *
     *  Example 1 — read the primary name server and its serial:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      const soa = dns.resolveSoa('example.com');
     *      console.log(soa.nsname, soa.hostmaster, soa.serial);
     *  } catch (e) {
     *      console.log(e.code); // ENODATA when the name is not a zone apex
     *  }
     *  ```
     *
     *  Example 2 — the timers are numbers, so they can be used in arithmetic:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      const soa = dns.resolveSoa('example.com');
     *      console.log(typeof soa.refresh); // number
     *      console.log('expires after', soa.expire / 86400, 'days');
     *  } catch (e) {
     *      console.log(e.code);
     *  }
     *  ```
     *
     */
    type DnsSoaRecord = {
        /**
         * @description The primary name server of the zone
         */
        nsname: string;
        /**
         * @description The mailbox of the zone administrator, `@` written as a dot
         */
        hostmaster: string;
        /**
         * @description The version number of the zone, bumped on every change
         */
        serial: number;
        /**
         * @description How long a secondary waits before refreshing, in seconds
         */
        refresh: number;
        /**
         * @description How long it retries a failed refresh, in seconds
         */
        retry: number;
        /**
         * @description How long the zone stays valid when the primary is unreachable
         */
        expire: number;
        /**
         * @description The negative caching ttl of the zone, in seconds
         */
        minttl: number;
    };

    /**
     * @description One service locator answer of a DNS query
     *
     *  `dns.resolveSrv` returns one of these per SRV record: name is the target host,
     *  port the port to connect to, and priority and weight the server's selection
     *  hints, as in RFC 2782.
     *
     *  Example 1 — read the target and port of each service record:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      dns.resolveSrv('_sip._tcp.sip2sip.info').forEach((srv) => {
     *          console.log(srv.name, srv.port, srv.priority, srv.weight);
     *      });
     *  } catch (e) {
     *      console.log(e.code); // ENODATA when the name has no SRV record
     *  }
     *  ```
     *
     *  Example 2 — choose the highest priority target first:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *
     *  try {
     *      const srv = dns.resolveSrv('_sip._tcp.sip2sip.info')
     *          .sort((a, b) => a.priority - b.priority || b.weight - a.weight);
     *      if (srv.length > 0)
     *          console.log(srv[0].name + ':' + srv[0].port);
     *  } catch (e) {
     *      console.log(e.code);
     *  }
     *  ```
     *
     */
    type DnsSrvRecord = {
        /**
         * @description The host name of the target server
         */
        name: string;
        /**
         * @description The port the service listens on
         */
        port: number;
        /**
         * @description The selection priority; lower is tried first
         */
        priority: number;
        /**
         * @description The relative weight among records of the same priority
         */
        weight: number;
    };

    /**
     * @description One TLSA certificate association answer of a DNS query
     *
     *  `dns.resolveTlsa` returns one of these per TLSA record: certUsage, selector and
     *  match are the numeric fields of RFC 6698 and data the certificate association
     *  bytes, delivered as an ArrayBuffer.
     *
     *  Example 1 — print the association bytes as hex:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *  const { Buffer } = require('buffer');
     *
     *  try {
     *      dns.resolveTlsa('_443._tcp.mail.sys4.de').forEach((tlsa) => {
     *          console.log(tlsa.certUsage, tlsa.selector, tlsa.match,
     *              Buffer.from(tlsa.data).hex());
     *      });
     *  } catch (e) {
     *      console.log(e.code); // ENODATA when the name has no TLSA record
     *  }
     *  ```
     *
     *  Example 2 — keep only the DANE-EE (usage 3) associations:
     *  ```JavaScript
     *  // requires: network
     *  const dns = require('dns');
     *  const { Buffer } = require('buffer');
     *
     *  try {
     *      const ee = dns.resolveTlsa('_443._tcp.mail.sys4.de')
     *          .filter((tlsa) => tlsa.certUsage === 3);
     *      if (ee.length > 0)
     *          console.log(Buffer.from(ee[0].data).length, 'bytes');
     *  } catch (e) {
     *      console.log(e.code);
     *  }
     *  ```
     *
     */
    type DnsTlsaRecord = {
        /**
         * @description The certificate usage, 0 to 3 as defined by RFC 6698
         */
        certUsage: number;
        /**
         * @description Which part of the certificate is matched: 0 full, 1 SPKI
         */
        selector: number;
        /**
         * @description How the association is matched: 0 exact, 1 sha256, 2 sha512
         */
        match: number;
        /**
         * @description The certificate association bytes
         */
        data: ArrayBuffer;
    };

    /**
     * @description Options for `process.emitWarning`.
     *
     *      `type` defaults to "Warning"; `code` and `detail` are copied onto the
     *      emitted Error when present.
     *
     *      Example — emit a coded warning:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      process.on('warning', (warning) => {
     *          console.log(warning.name, warning.code); // Warning DISK_LOW
     *      });
     *      process.emitWarning('Disk almost full', {
     *          type: 'Warning',
     *          code: 'DISK_LOW'
     *      });
     *      ```
     *
     *      Example 2 — attach a longer explanation:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      process.on('warning', (warning) => {
     *          console.log(warning.detail); // 92% used
     *      });
     *      process.emitWarning('Disk almost full', {
     *          code: 'DISK_LOW',
     *          detail: '92% used'
     *      });
     *      ```
     *
     */
    type EmitWarningOptions = {
        /**
         * @description the warning name, "Warning" by default
         */
        type?: string;
        /**
         * @description a unique code copied to the warning Error
         */
        code?: string;
        /**
         * @description a longer explanation copied to the warning Error
         */
        detail?: string;
    };

    /**
     * @description The two outputs of a WebCrypto key encapsulation operation
     *
     *  `sharedKey` is the derived symmetric secret and `ciphertext` is the value sent
     *  to the private-key holder. Both are ArrayBuffers.
     *
     *  Example 1 — inspect the two fields after encapsulating:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateBits', 'decapsulateBits']);
     *      const result = await crypto.subtle.encapsulateBits(
     *          { name: 'ML-KEM-768' }, pair.publicKey);
     *      console.log(result.sharedKey.byteLength, result.ciphertext.byteLength); // 32 1088
     *  })();
     *  ```
     *
     *  Example 2 — decapsulate the returned ciphertext:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateBits', 'decapsulateBits']);
     *      const result = await crypto.subtle.encapsulateBits(
     *          { name: 'ML-KEM-768' }, pair.publicKey);
     *      const secret = await crypto.subtle.decapsulateBits(
     *          { name: 'ML-KEM-768' }, pair.privateKey, result.ciphertext);
     *      console.log(Buffer.from(secret).equals(Buffer.from(result.sharedKey))); // true
     *  })();
     *  ```
     *
     */
    type EncapsulatedBits = {
        /**
         * @description The derived shared secret
         */
        sharedKey: ArrayBuffer;
        /**
         * @description The ciphertext for the private-key holder
         */
        ciphertext: ArrayBuffer;
    };

    /**
     * @description The two outputs of a WebCrypto key encapsulation operation
     *
     *  `sharedKey` is the symmetric key derived from the encapsulated secret and
     *  `ciphertext` is the value sent to the private-key holder.
     *
     *  Example 1 — inspect the returned shared key and ciphertext:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateKey', 'decapsulateKey']);
     *      const result = await crypto.subtle.encapsulateKey(
     *          { name: 'ML-KEM-768' }, pair.publicKey,
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
     *      console.log(result.sharedKey.type, result.ciphertext.byteLength); // secret 1088
     *  })();
     *  ```
     *
     *  Example 2 — recover the same shared key from the ciphertext:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateKey', 'decapsulateKey']);
     *      const result = await crypto.subtle.encapsulateKey(
     *          { name: 'ML-KEM-768' }, pair.publicKey,
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
     *      const key = await crypto.subtle.decapsulateKey(
     *          { name: 'ML-KEM-768' }, pair.privateKey, result.ciphertext,
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
     *      console.log(key.algorithm.name); // HMAC
     *  })();
     *  ```
     *
     */
    type EncapsulatedKey = {
        /**
         * @description The derived symmetric key
         */
        sharedKey: Class_CryptoKey;
        /**
         * @description The ciphertext for the private-key holder
         */
        ciphertext: ArrayBuffer;
    };

    /**
     * @description The object form of the fs.readlink and fs.realpath encoding.
     *
     *      A plain string is the shorthand for the same value; `buffer` returns a
     *      Buffer instead of a string.
     *
     *      Example 1 — decode the resolved path as utf8:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-encoding-'));
     *      const file = path.join(dir, 'a.txt');
     *      fs.writeFile(file, 'x');
     *      console.log(typeof fs.realpathSync(file, { encoding: 'utf8' })); // string
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      Example 2 — ask for the raw bytes:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-encoding-'));
     *      const file = path.join(dir, 'a.txt');
     *      fs.writeFile(file, 'x');
     *      console.log(fs.realpathSync(file, { encoding: 'buffer' }) instanceof Buffer); // true
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     */
    type EncodingOptions = {
        /**
         * @description encoding of the returned value; 'buffer' returns a Buffer, default utf8
         * @default "utf8"
         */
        encoding?: string;
    };

    /**
     * @description Structured key and RSA options for the publicEncrypt family.
     *
     *      `key` is required. The key-import fields are the same as in KeyOptions.
     *      `padding` selects RSA_PKCS1_OAEP_PADDING or RSA_PKCS1_PADDING, `oaepHash` is
     *      the OAEP digest (default 'sha1') and `oaepLabel` is the optional OAEP label.
     *      `encoding` decodes a string key or a string buffer.
     *
     */
    type EncryptOptions = {
        /**
         * @description existing KeyObject, raw key bytes, PEM text or a JWK object
         */
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key format, such as 'pem', 'der', 'jwk' or 'raw'
         */
        format?: string;
        /**
         * @description ASN.1 key type, such as 'pkcs1', 'pkcs8' or 'spki'
         */
        type?: string;
        /**
         * @description passphrase used to decrypt or encrypt a PEM key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description codec used to decode a string key or string buffer
         * @default "utf8"
         */
        encoding?: string;
        /**
         * @description curve name for EC key import
         */
        namedCurve?: string;
        /**
         * ! Canonical key type for raw-public/raw-private/raw-seed key input.
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an Ed25519 key to X25519 while importing
         * @default false
         */
        toX25519?: boolean;
        /**
         * @description RSA padding mode, RSA_PKCS1_PADDING or RSA_PKCS1_OAEP_PADDING
         */
        padding?: number;
        /**
         * @description OAEP digest, 'sha1' by default
         * @default "sha1"
         */
        oaepHash?: string;
        /**
         * @description optional OAEP label
         */
        oaepLabel?: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer | string;
    };

    /**
     * @description Initialization dictionary of ErrorEvent
     *
     *  The dictionary extends the event flags with the details of a script or
     *  transport error: `message` is the human-readable description, `filename` is
     *  the source file (if any), `lineno` and `colno` are the source coordinates and
     *  `error` carries the associated error value. All keys are optional: text fields
     *  default to the empty string, numeric fields to 0 and `error` to null.
     *
     *  Example 1 — initialize an error event with all fields:
     *  ```JavaScript
     *  const ev = new ErrorEvent('error', {
     *      message: 'boom',
     *      filename: 'app.js',
     *      lineno: 12,
     *      colno: 4,
     *      error: new Error('boom')
     *  });
     *  console.log(ev.message, ev.lineno, ev.colno); // boom 12 4
     *  ```
     *
     *  Example 2 — the default dictionary values:
     *  ```JavaScript
     *  const ev = new ErrorEvent('error');
     *  console.log(ev.message, ev.lineno, ev.error); //  0 null
     *  ```
     *
     */
    type ErrorEventInit = {
        /**
         * @description whether the event bubbles; false by default
         */
        bubbles?: boolean;
        /**
         * @description whether the event is cancelable; false by default
         */
        cancelable?: boolean;
        /**
         * @description whether the event crosses the shadow boundary; false by default
         */
        composed?: boolean;
        /**
         * @description the readable description of the error; empty by default
         */
        message?: string;
        /**
         * @description the source file associated with the error; empty by default
         */
        filename?: string;
        /**
         * @description the line number of the error; 0 by default
         */
        lineno?: number;
        /**
         * @description the column number of the error; 0 by default
         */
        colno?: number;
        /**
         * @description the error value associated with the event; null by default
         */
        error?: any | null;
    };

    /**
     * @description Options accepted by the `EventEmitter` constructor.
     *
     *      The option is accepted and ignored; the runtime has no rejection
     *      tracking.
     *
     *      Example — construct with the option:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const emitter = new events.EventEmitter({ captureRejections: true });
     *      console.log(emitter.listenerCount('error')); // 0
     *      ```
     *
     *      Example 2 — the option defaults to false:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const emitter = new events.EventEmitter();
     *      console.log(emitter.listenerCount('ready')); // 0
     *      ```
     *
     */
    type EventEmitterOptions = {
        /**
         * @description accepted and ignored
         */
        captureRejections?: boolean;
    };

    /**
     * @description Options for the static `EventEmitter.once` and `EventEmitter.on`.
     *
     *      `signal` aborts a pending promise or the iterator, with an AbortError.
     *      For `EventEmitter.on`, `close` lists event names that end the iteration.
     *
     *      Example — wait for the next event:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      (async () => {
     *          const emitter = new events.EventEmitter();
     *          const waiting = events.EventEmitter.once(emitter, 'ready');
     *          emitter.emit('ready', 1, 2);
     *          console.log(JSON.stringify(await waiting)); // [1,2]
     *      })();
     *      ```
     *
     *      Example 2 — end an iterator on a close event:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      (async () => {
     *          const emitter = new events.EventEmitter();
     *          const iterator = events.EventEmitter.on(emitter, 'data', { close: ['end'] });
     *          emitter.emit('data', 1);
     *          emitter.emit('end');
     *          for await (const args of iterator)
     *              console.log(args[0]); // 1
     *      })();
     *      ```
     *
     */
    type EventIteratorOptions = {
        /**
         * @description abort signal for the pending promise or iterator
         */
        signal?: Class_AbortSignal;
        /**
         * @description event names that end the iterator
         */
        close?: string[];
    };

    /**
     * @description Options for `addEventListener` and `removeEventListener`.
     *
     *      `once` registers a one-shot listener with addEventListener. The option is
     *      ignored by removeEventListener, which keeps the Web-style signature.
     *
     *      Example — register a one-shot listener:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const emitter = new events.EventEmitter();
     *      let count = 0;
     *      emitter.addEventListener('tick', () => count++, { once: true });
     *      emitter.emit('tick');
     *      emitter.emit('tick');
     *      console.log(count); // 1
     *      ```
     *
     *      Example 2 — the default keeps the listener:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const emitter = new events.EventEmitter();
     *      let count = 0;
     *      emitter.addEventListener('tick', () => count++);
     *      emitter.emit('tick');
     *      emitter.emit('tick');
     *      console.log(count); // 2
     *      ```
     *      Example 2 — the default keeps the listener:
     *      ```JavaScript
     *      const events = require('events');
     *
     *      const emitter = new events.EventEmitter();
     *      let count = 0;
     *      emitter.addEventListener('tick', () => count++);
     *      emitter.emit('tick');
     *      emitter.emit('tick');
     *      console.log(count); // 2
     *      ```
     */
    type EventListenerOptions = {
        /**
         * @description remove the listener after the first call
         */
        once?: boolean;
    };

    /**
     * @description Compatibility record of the legacy `error` event shape of an EventSource
     *
     *  Runtime EventSource `error` events are `ErrorEvent` instances (a `DOMEvent`
     *  subclass with `message`, `target` and `error`); they keep the legacy `code` and
     *  `reason` extension fields documented here. This structure is kept for existing
     *  type references and documentation only.
     *
     *  Fires when the stream cannot be opened or breaks: `reason` is the readable
     *  description ("Invalid status: ...", "Invalid Content-Type: ..." or
     *  "Connection error") and `code` is the rejected HTTP status when the server
     *  answered with one, 0 for a content-type or connection failure.
     *
     *  Example 1 — a rejected status fills code and reason:
     *  ```JavaScript
     *  const ev = { type: 'error', code: 500, reason: 'Invalid status: Internal Server Error' };
     *
     *  console.log(ev.code, ev.reason); // 500 Invalid status: Internal Server Error
     *  ```
     *  Example 2 — a connection failure has no status:
     *  ```JavaScript
     *  const ev = { type: 'error', code: 0, reason: 'Connection error' };
     *
     *  console.log(ev.code, ev.reason); // 0 Connection error
     *  ```
     *
     */
    type EventSourceErrorEvent = {
        /**
         * @description the event name, always `error`
         */
        type: string;
        /**
         * @description the source that fired the event
         */
        target: Class_EventSource;
        /**
         * @description the rejected HTTP status, 0 when the failure has no status
         */
        code: number;
        /**
         * @description the readable description of the failure
         */
        reason: string;
    };

    /**
     * @description Compatibility record of the legacy `open` and `close` event shape of an EventSource
     *
     *  Runtime EventSource `open` and `close` events are `DOMEvent` instances with
     *  `type` and `target`. This structure is kept for existing type references and
     *  documentation only.
     *
     *  Both events carry the fibjs event object and nothing else: `type` is `"open"` or
     *  `"close"` and `target` is the source that fired it. The connection state lives on
     *  the source instead of on the event, so read `readyState` and `response` from
     *  `target` rather than expecting a payload field.
     *
     *  Example 1 — read the event name in an open handler:
     *  ```JavaScript
     *  const ev = { type: 'open', target: { readyState: 'OPEN' } };
     *
     *  console.log(ev.type, ev.target.readyState); // open OPEN
     *  ```
     *  Example 2 — the close event uses the same shape:
     *  ```JavaScript
     *  const ev = { type: 'close', target: { readyState: 'CLOSED' } };
     *
     *  console.log(ev.type); // close
     *  ```
     *
     */
    type EventSourceEvent = {
        /**
         * @description the event name, "open" or "close"
         */
        type: string;
        /**
         * @description the source that fired the event
         */
        target: Class_EventSource;
    };

    /**
     * @description Compatibility record of the legacy `message` event shape of an EventSource
     *
     *  Runtime EventSource message events are `MessageEvent` instances (a `DOMEvent`
     *  subclass with `data` and `target`); they keep the legacy `id` and `retry`
     *  extension fields documented here. This structure is kept for existing type
     *  references and documentation only.
     *
     *  Every group of the stream that carries no `event:` field fires `message`
     *  with this object: `data` is the payload with the data lines joined by "\n",
     *  `retry` is the parsed retry value as text (empty when the group carried none)
     *  and `id` is present when the group carried a non-empty `id:`. A group with an
     *  `event:` field fires that named event instead, through the same shape with
     *  `type` set to the name.
     *
     *  Example 1 — the default message event carries data, id and retry:
     *  ```JavaScript
     *  const ev = { type: 'message', data: 'hello', id: '1', retry: '1000' };
     *
     *  console.log(ev.data, ev.id, ev.retry); // hello 1 1000
     *  ```
     *  Example 2 — a group without an id leaves the optional key out:
     *  ```JavaScript
     *  const ev = { type: 'message', data: 'hello', retry: '' };
     *
     *  console.log(ev.data, ev.id, ev.retry); // hello undefined
     *  ```
     *
     */
    type EventSourceMessageEvent = {
        /**
         * @description the event name: message for the default event, the event: name
         *      otherwise
         */
        type: string;
        /**
         * @description the source that fired the event
         */
        target: Class_EventSource;
        /**
         * @description the payload with the data lines joined by newline
         */
        data: string;
        /**
         * @description the id of the group; absent when the group carried no non-empty id
         * @default ""
         */
        id?: string;
        /**
         * @description the parsed retry interval as text; empty when the group carried
         *      none
         * @default ""
         */
        retry?: string;
    };

    /**
     * @description Options for FileHandle.readFile.
     *
     *  An empty `encoding` returns the raw file bytes as a Buffer; a codec label
     *  decodes them into a string. The call reads from the current handle position
     *  and does not close the handle.
     *
     */
    type FileHandleReadFileOptions = {
        /**
         * @description codec used to decode the file; empty returns a Buffer
         * @default ""
         */
        encoding?: string;
    };

    /**
     * @description Options for FileHandle.read's object form.
     *
     *      `buffer` defaults to a fresh 16384-byte Buffer, `offset` to 0, `length`
     *      to `buffer.length - offset` and `position` to the current file position.
     *
     */
    type FileHandleReadOptions = {
        /**
         * @description destination Buffer; a fresh 16384-byte buffer when omitted
         */
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description byte offset in buffer to write at
         * @default 0
         */
        offset?: number;
        /**
         * @description number of bytes to read; defaults to buffer.length - offset
         */
        length?: number;
        /**
         * @description file position to read from; -1 uses and advances the current position
         * @default -1
         */
        position?: number;
    };

    /**
     * @description Options for FileHandle.writeFile.
     *
     *  String data is encoded with `encoding`; Buffer data is written unchanged. The
     *  handle must be opened for writing, and the write starts at the current handle
     *  position.
     *
     */
    type FileHandleWriteFileOptions = {
        /**
         * @description codec used to encode string data
         * @default "utf8"
         */
        encoding?: string;
    };

    /**
     * @description Options of `http.fileHandler(String root, FileHandlerOptions)`.
     *
     *      `maxAge` above zero makes the handler emit `Cache-Control: public,
     *      max-age=N` (with `immutable` appended when asked) unless the response
     *      already carries one; `cacheControl: false` disables that header entirely.
     *      `headers` declares response headers per glob pattern of the request path
     *      (relative to `root`, without a leading `/`): the first matching pattern
     *      wins and its entries are set on the response.
     *
     *      Example 1 — a response header declared by a glob pattern:
     *      ```JavaScript
     *      const http = require('http');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-filehandler-'));
     *      fs.writeFile(path.join(dir, 'index.html'), 'hello');
     *
     *      const server = new http.Server(0, http.fileHandler(dir, {
     *          headers: { 'index.html': { 'Cache-Control': 'no-cache' } }
     *      }));
     *      server.start();
     *
     *      const resp = http.getSync('http://127.0.0.1:' + server.socket.localPort + '/index.html');
     *      console.log(resp.statusCode, resp.firstHeader('Cache-Control')); // 200 no-cache
     *
     *      server.stop();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      Example 2 — a long-lived immutable cache for the served files:
     *      ```JavaScript
     *      const http = require('http');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-filehandler-'));
     *      fs.writeFile(path.join(dir, 'app.js'), 'x');
     *
     *      const server = new http.Server(0, http.fileHandler(dir, {
     *          maxAge: 31536000,
     *          immutable: true
     *      }));
     *      server.start();
     *
     *      const resp = http.getSync('http://127.0.0.1:' + server.socket.localPort + '/app.js');
     *      console.log(resp.firstHeader('Cache-Control')); // public, max-age=31536000, immutable
     *
     *      server.stop();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     */
    type FileHandlerOptions = {
        /**
         * @description allow listing a directory when it has no index file, default false
         */
        autoIndex?: boolean | number | string;
        /**
         * @description cache time in seconds, default 0 (no automatic cache headers)
         */
        maxAge?: number;
        /**
         * @description append the immutable directive to the generated Cache-Control, default false
         */
        immutable?: boolean | number | string;
        /**
         * @description generate Cache-Control automatically when maxAge is positive, default true
         */
        cacheControl?: boolean | number | string;
        /**
         * @description response headers per glob pattern of the request path
         */
        headers?: {
            [pattern: string]: FIBJS.HeaderMap;
        };
    };

    /**
     * @description Options of the single-object File constructor.
     *
     *      `data` is required and is treated as one Buffer|String part; `name` defaults
     *      to an empty string. `type` is lowercased and `lastModified` defaults to the
     *      current time, exactly as in the positional constructor forms. This record is
     *      the fibjs extension form of File, not part of the Web File API.
     *
     *  Example 1 — the minimal single-object form:
     *  ```JavaScript
     *  const file = new File({ data: 'hello' });
     *  console.log(file.name, file.size); // "" 5
     *  ```
     *
     *  Example 2 — with explicit metadata:
     *  ```JavaScript
     *  const file = new File({
     *      data: Buffer.from([1, 2, 3]),
     *      name: 'data.bin',
     *      type: 'application/octet-stream'
     *  });
     *  console.log(file.name, file.type, file.size);
     *  // data.bin application/octet-stream 3
     *  ```
     *
     */
    type FileInit = {
        /**
         * @description file content as one Buffer or String part
         */
        data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        /**
         * @description MIME type, stored lowercased; empty means no type
         * @default ""
         */
        type?: string;
        /**
         * @description line-ending handling, "transparent" or "native"
         * @default "transparent"
         */
        endings?: string;
        /**
         * @description modification time in milliseconds; defaults to the current time
         */
        lastModified?: number;
        /**
         * @description file name; empty by default
         * @default ""
         */
        name?: string;
    };

    /**
     * @description Options shared by the positional File constructors.
     *
     *      Only `type`, `endings` and `lastModified` are read here; `lastModified`
     *      defaults to the current time when absent. `data` and `name` are legacy
     *      fields kept for source compatibility and are ignored by these constructors:
     *      the single-object form uses FileInit instead.
     *
     */
    type FileOptions = {
        /**
         * @description MIME type, stored lowercased; empty means no type
         * @default ""
         */
        type?: string;
        /**
         * @description line-ending handling, "transparent" or "native"
         * @default "transparent"
         */
        endings?: string;
        /**
         * @description modification time in milliseconds; defaults to the current time
         */
        lastModified?: number;
        /**
         * @description legacy data field; ignored by the positional constructors
         */
        data?: Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        /**
         * @description legacy file name; ignored by the positional constructors
         * @default ""
         */
        name?: string;
    };

    /**
     * @description Key-generation parameters for generateKeyPair.
     *
     *      The fields map to the per-type parameters of the OpenSSL key generation
     *      routines; a field that does not apply to the requested type is ignored.
     *
     */
    type GenerateKeyPairOptions = {
        /**
         * @description RSA modulus size in bits
         */
        modulusLength?: number;
        /**
         * @description RSA public exponent
         * @default 65537
         */
        publicExponent?: number;
        /**
         * @description digest used by RSA-PSS, DSA or EC key generation
         */
        hashAlgorithm?: string;
        /**
         * @description MGF1 digest used by RSA-PSS
         */
        mgf1Algorithm?: string;
        /**
         * @description RSA-PSS salt length; -1 uses the digest size
         * @default -1
         */
        saltLength?: number;
        /**
         * @description DSA divisor size in bits; -1 uses the default
         * @default -1
         */
        divisorLength?: number;
        /**
         * @description curve name for EC key generation
         */
        namedCurve?: string;
        /**
         * @description EC/DSA parameter encoding, 'named' or 'explicit'
         */
        paramEncoding?: string;
        /**
         * @description export format for the public key
         */
        publicKeyEncoding?: FIBJS.KeyEncodingOptions;
        /**
         * @description export format for the private key
         */
        privateKeyEncoding?: FIBJS.KeyEncodingOptions;
    };

    /**
     * @description Options for crypto.generateX509Certificate.
     *
     *      The generator has two mutually exclusive modes:
     *
     *      - Direct: `subject` and `publicKey` describe the certificate, and
     *        `extensions` lists the extensions to add.
     *      - CSR: `csr` supplies an existing PKCS#10 request; `subject` and
     *        `publicKey` must be omitted, and `extensions` lists the extensions to
     *        issue (default empty, so request extensions are not copied implicitly).
     *
     *      Both modes require `serialNumber` (a BigInt), `notBefore`, `notAfter` and
     *      `signature`. `issuer` is optional; when omitted the certificate is
     *      self-signed with the same subject and signing key.
     *
     *  Example 1 — direct mode with a subject and public key:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *  const cert = crypto.generateX509CertificateSync({
     *      subject: [{ name: 'CN', value: 'example.com' }],
     *      publicKey: privateKey,
     *      serialNumber: 1n,
     *      notBefore: new Date(Date.now() - 1000),
     *      notAfter: new Date(Date.now() + 86400000),
     *      signature: { digest: 'sha256', key: privateKey }
     *  });
     *  console.log(cert.subject.includes('CN=example.com')); // true
     *  ```
     *
     *  Example 2 — CSR mode signs an existing request:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *  const req = crypto.createCertificateRequest({
     *      key: privateKey,
     *      subject: { CN: 'localhost' }
     *  });
     *  const cert = crypto.generateX509CertificateSync({
     *      csr: req,
     *      serialNumber: 2n,
     *      notBefore: new Date(Date.now() - 1000),
     *      notAfter: new Date(Date.now() + 86400000),
     *      signature: { digest: 'sha256', key: privateKey }
     *  });
     *  console.log(cert.subject.includes('CN=localhost')); // true
     *  ```
     *
     */
    type GenerateX509CertificateOptions = {
        /**
         * ! The CSR to sign: an X509CertificateRequest, PEM string or DER Buffer.
         */
        csr?: Class_X509CertificateRequest | Class_Buffer | ArrayBufferView | ArrayBufferLike | string;
        /**
         * ! Subject attributes used in direct mode: a name→value map or name/value pairs.
         */
        subject?: FIBJS.StringMap | FIBJS.SubjectAttribute[];
        /**
         * ! Public key used in direct mode; a private key is also accepted.
         */
        publicKey?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * ! Canonical key type for a raw PQC public key.
         */
        asymmetricKeyType?: string;
        /**
         * ! Certificate serial number: a BigInt (up to 64 bits) or a big-endian Buffer.
         */
        serialNumber: bigint | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * ! Start of the validity window.
         */
        notBefore: Date;
        /**
         * ! End of the validity window; must be after notBefore.
         */
        notAfter: Date;
        /**
         * ! Signature settings: digest name (or null for intrinsic algorithms) and private key.
         */
        signature: {
            digest?: string;
            key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
            asymmetricKeyType?: string;
        };
        /**
         * ! Issuer certificate; omitting it produces a self-signed certificate.
         */
        issuer?: Class_X509Certificate;
        /**
         * ! Extensions to write into the certificate.
         * @default v8::Array::New(isolate->m_isolate)
         */
        extensions?: FIBJS.X509ExtensionOptions[];
    };

    /**
     * @description The platform and desktop-session capabilities of the gui module
     *
     *  The record `gui.capabilities` reads: it describes what the current build, the
     *  operating system and the desktop session can do, so an application can branch
     *  on data instead of probing by trial and error. The nested records group the
     *  answers by area, and `session` is null when there is no desktop session at all
     *  (which is the condition the entry points reject with `ERR_GUI_UNAVAILABLE`).
     *
     *  Example 1 — branch on the session before creating a window:
     *  ```JavaScript
     *  const gui = require('gui');
     *
     *  const caps = gui.capabilities;
     *  if (caps.session === null)
     *      console.log('no desktop session, windows are unavailable');
     *  else
     *      console.log(caps.platform, caps.session);
     *  ```
     *
     *  Example 2 — the per-area records answer one question each:
     *  ```JavaScript
     *  const gui = require('gui');
     *
     *  const caps = gui.capabilities;
     *  console.log(caps.window.alwaysOnTop); // always-on-top windows
     *  console.log(caps.webview.screenshot); // page snapshots
     *  console.log(caps.tray.click); // clickable tray icons
     *  console.log(caps.dialog.sheet); // modal sheets
     *  ```
     *
     */
    type GuiCapabilities = {
        /**
         * @description The build target: `linux`, `darwin` or `win32`
         */
        platform: string;
        /**
         * @description The desktop session, or null when there is none
         */
        session: string | null;
        /**
         * @description What the window manager honours
         */
        window: {
            position: boolean;
            focusRequest: boolean;
            state: boolean;
            alwaysOnTop: boolean;
            transparency: boolean;
            clientFrame: boolean;
        };
        /**
         * @description What a page can do
         */
        webview: {
            screenshot: boolean;
            devTools: boolean;
        };
        /**
         * @description What a tray icon can show
         */
        tray: {
            title: boolean;
            tooltip: boolean;
            click: boolean;
        };
        /**
         * @description What a dialog can do
         */
        dialog: {
            parent: boolean;
            sheet: boolean;
        };
        /**
         * @description What a menu allows
         */
        menu: {
            mutable: boolean;
        };
    };

    /**
     * @description Options for the stream created by Http2Session.request.
     *
     *      `endStream` decides whether the HEADERS frame also ends the request side of
     *      the stream. When the field is absent the method decides: GET, HEAD and DELETE
     *      end the stream, every other method leaves it open so a body can be written.
     *
     *      Example 1 — a GET stream that ends with its headers:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const crt = crypto.generateX509Certificate({
     *          subject: [{ name: 'CN', value: 'localhost' }],
     *          publicKey: privateKey,
     *          serialNumber: 1,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write(headers[':method'] + ' ' + headers[':path']);
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'GET', ':path': '/closed' }, { endStream: true });
     *      console.log(stream.read().toString()); // GET /closed
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      Example 2 — a POST stream kept open by the flag. Closing a client stream
     *      closes the whole stream in the current implementation, so the response is
     *      read before end():
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const crt = crypto.generateX509Certificate({
     *          subject: [{ name: 'CN', value: 'localhost' }],
     *          publicKey: privateKey,
     *          serialNumber: 1,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write(headers[':method'] + ' ' + headers[':path']);
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      const stream = session.request({ ':method': 'POST', ':path': '/upload' }, { endStream: false });
     *      console.log(stream.read().toString()); // POST /upload
     *      stream.end(); // finish the request body
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     */
    type Http2RequestOptions = {
        /**
         * @description send HEADERS with END_STREAM; default true for GET/HEAD/DELETE, false otherwise
         */
        endStream?: boolean;
    };

    /**
     * @description SETTINGS values submitted by Http2Session.settings.
     *
     *      Every field is optional; only the fields that are present are sent in the
     *      SETTINGS frame, so an absent field keeps the current session value.
     *
     *      Example 1 — cap the concurrent streams:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const crt = crypto.generateX509Certificate({
     *          subject: [{ name: 'CN', value: 'localhost' }],
     *          publicKey: privateKey,
     *          serialNumber: 1,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('ok');
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      session.settings({ maxConcurrentStreams: 50 });
     *      console.log(session.request({ ':method': 'GET', ':path': '/' }).read().toString()); // ok
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     *      Example 2 — push and flow-control settings, with the boolean form of
     *      enablePush:
     *      ```JavaScript
     *      const http2 = require('http2');
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const crt = crypto.generateX509Certificate({
     *          subject: [{ name: 'CN', value: 'localhost' }],
     *          publicKey: privateKey,
     *          serialNumber: 1,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *      const ctx = tls.createSecureContext({
     *          key: privateKey.export(), cert: crt, requestCert: false, alpnProtocols: ['h2']
     *      }, true);
     *
     *      const server = new http2.Server(ctx, 0, function () { });
     *      server.on('session', (session) => {
     *          session.on('stream', (stream, headers) => {
     *              stream.respond({ ':status': 200 });
     *              stream.write('ok');
     *              stream.close();
     *          });
     *      });
     *      server.start();
     *
     *      const session = http2.connect('https://localhost:' + server.socket.localPort, {
     *          rejectUnauthorized: false, rejectUnverified: false
     *      });
     *      session.settings({ enablePush: true, initialWindowSize: 1 << 20 });
     *      console.log(session.request({ ':method': 'GET', ':path': '/' }).read().toString()); // ok
     *
     *      session.close();
     *      server.stop();
     *      ```
     *
     */
    type Http2Settings = {
        /**
         * @description SETTINGS_HEADER_TABLE_SIZE value
         */
        headerTableSize?: number;
        /**
         * @description SETTINGS_ENABLE_PUSH value: a boolean or 0/1
         */
        enablePush?: number | boolean;
        /**
         * @description SETTINGS_MAX_CONCURRENT_STREAMS value
         */
        maxConcurrentStreams?: number;
        /**
         * @description SETTINGS_INITIAL_WINDOW_SIZE value
         */
        initialWindowSize?: number;
        /**
         * @description SETTINGS_MAX_FRAME_SIZE value
         */
        maxFrameSize?: number;
        /**
         * @description SETTINGS_MAX_HEADER_LIST_SIZE value
         */
        maxHeaderListSize?: number;
        /**
         * @description SETTINGS_ENABLE_CONNECT_PROTOCOL value (extended CONNECT)
         */
        enableConnectProtocol?: boolean;
    };

    /**
     * @description Options for the `HttpClient` constructor.
     *
     *      The record is flat for compatibility: the TLS fields build the client
     *      SecureContext as in `tls.createSecureContext` (`ca`, `cert`, `key`,
     *      `passphrase`, the protocol range, ALPN and verification fields), and the
     *      remaining fields configure the client itself. `servername` sets the SNI
     *      and certificate verification name used for TLS requests; it defaults to
     *      the request URL host and an empty string disables both. `timeout` is the
     *      request timeout in milliseconds. `handshakeTimeout` is a server-only
     *      `TlsOptions` field and is not part of this record; `SNICallback` and the
     *      SNI cache fields are accepted for record compatibility but are not used by
     *      `HttpClient`. An absent field keeps the `HttpClient` default.",
     *
     *      Example — override the client defaults:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const client = new http.Client({
     *          timeout: 5000,
     *          userAgent: 'my-service/1.0'
     *      });
     *      console.log(client.timeout); // 5000
     *      console.log(client.userAgent); // my-service/1.0
     *      client.destroy();
     *      ```
     *
     *      Example 2 — disable pooling and cookies, and configure a proxy:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const client = new http.Client({
     *          keepAlive: false,
     *          enableCookie: false,
     *          proxyEnv: { http_proxy: 'http://127.0.0.1:8888' }
     *      });
     *      console.log(client.keepAlive); // false
     *      console.log(client.enableCookie); // false
     *      client.destroy();
     *      ```
     *
     */
    type HttpClientOptions = {
        /**
         * @description a ready context; when set the other TLS fields are ignored
         */
        secureContext?: Class_SecureContext;
        /**
         * @description trusted CAs: PEM, Buffer, X509Certificate or an array of them
         */
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        /**
         * @description certificate chain: PEM, Buffer, X509Certificate or an array of them
         */
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        /**
         * @description private key: KeyObject, PEM, Buffer or a JWK object
         */
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key import format, forwarded to the key importer
         */
        format?: string;
        /**
         * @description key import type, forwarded to the key importer
         */
        type?: string;
        /**
         * @description passphrase of an encrypted private key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description encoding of a PEM key, forwarded to the key importer
         */
        encoding?: string;
        /**
         * @description named curve of a raw key, forwarded to the key importer
         */
        namedCurve?: string;
        /**
         * @description canonical key type for raw-public/raw-private/raw-seed key input
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an X25519 key, forwarded to the key importer
         */
        toX25519?: boolean;
        /**
         * @description ask the peer for a certificate; false disables server verification (default true)
         */
        requestCert?: boolean;
        /**
         * @description fail the handshake when the server certificate does not verify (default true)
         */
        rejectUnverified?: boolean;
        /**
         * @description require a valid server certificate (default true; false installs the accept-all callback)
         */
        rejectUnauthorized?: boolean;
        /**
         * @description treat EOF without close_notify as clean EOF, default false
         */
        allowUnexpectedEOF?: boolean;
        /**
         * @description minimum protocol version
         */
        minVersion?: string;
        /**
         * @description maximum protocol version
         */
        maxVersion?: string;
        /**
         * @description legacy OpenSSL method name
         */
        secureProtocol?: string;
        /**
         * @description colon-separated TLS/ECDH group list, or 'auto' for the default
         */
        ecdhCurve?: string;
        /**
         * @description session lifetime in seconds; accepted for compatibility (server sessions use the server ticket settings)
         */
        sessionTimeout?: number;
        /**
         * @description protocols offered through ALPN
         */
        alpnProtocols?: string[];
        /**
         * @description server-side SNI callback, accepted for record compatibility
         */
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        /**
         * @description enable the SNI context cache, default true; accepted for record compatibility
         */
        SNICache?: boolean;
        /**
         * @description number of cached SNI contexts
         */
        SNICacheSize?: number;
        /**
         * @description lifetime of a cached SNI context in seconds
         */
        SNICacheTimeout?: number;
        /**
         * @description idle lifetime of a cached SNI context in seconds
         */
        SNICacheIdleTimeout?: number;
        /**
         * @description SNI and certificate verification name; defaults to the request host; '' disables SNI and hostname verification
         */
        servername?: string;
        /**
         * @description keep the connection alive, default true
         */
        keepAlive?: boolean;
        /**
         * @description request timeout in milliseconds, default 0 (no timeout)
         */
        timeout?: number;
        /**
         * @description enable the cookie jar, default true
         */
        enableCookie?: boolean;
        /**
         * @description follow redirects automatically, default true
         */
        autoRedirect?: boolean;
        /**
         * @description decompress responses automatically, default true
         */
        enableEncoding?: boolean;
        /**
         * @description upgrade to HTTP/2 automatically, default true
         */
        enableH2?: boolean;
        /**
         * @description maximum number of request headers, default 128
         */
        maxHeadersCount?: number;
        /**
         * @description maximum response header block size in bytes, default 8192
         */
        maxHeaderSize?: number;
        /**
         * @description maximum body size in MB, default -1 (no limit)
         */
        maxBodySize?: number;
        /**
         * @description browser identifier sent with each request, default 'curl/8.14.1'
         */
        userAgent?: string;
        /**
         * @description keep-alive cached connection timeout in milliseconds, default 10000
         */
        poolTimeout?: number;
        /**
         * @description maximum number of idle connections, default 256
         */
        maxFreeSockets?: number;
        /**
         * @description proxy environment variables (HTTP_PROXY, HTTPS_PROXY, NO_PROXY and lowercase forms)
         */
        proxyEnv?: FIBJS.StringMap;
    };

    /**
     * @description Properties used to create an `HttpCookie` or passed to
     *      `HttpResponse.addCookie`.
     *
     *      `path` defaults to `/`, `expires` to an invalid Date and the two flags to
     *      false. `expires` accepts a Date, a timestamp in milliseconds, or a numeric
     *      string; `secure` and `httpOnly` are read by truthiness, as the historical
     *      options loader did.
     *
     *      Example — create a cookie from properties:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const cookie = new http.Cookie({
     *          name: 'session',
     *          value: 'abc',
     *          path: '/app',
     *          httpOnly: true
     *      });
     *      console.log(cookie.toString()); // session=abc; path=/app; httpOnly
     *      ```
     *
     *      Example 2 — create the cookie from name, value and attributes:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const cookie = new http.Cookie('session', 'abc', {
     *          domain: 'example.com',
     *          secure: true,
     *          expires: 0
     *      });
     *      console.log(cookie.expires.getTime()); // 0
     *      ```
     *
     */
    type HttpCookieOptions = {
        /**
         * @description cookie name
         */
        name?: string;
        /**
         * @description cookie value
         */
        value?: string;
        /**
         * @description expiry time: a Date, a millisecond timestamp or a numeric string
         */
        expires?: Date | string | number;
        /**
         * @description domain scope, for example "example.com"
         */
        domain?: string;
        /**
         * @description path scope, defaults to "/"
         */
        path?: string;
        /**
         * @description send only over HTTPS
         */
        secure?: boolean | number | string;
        /**
         * @description hide from scripts
         */
        httpOnly?: boolean | number | string;
    };

    /**
     * @description Options for the HTTP client request builders and the fetch init.
     *
     *      The record is the typed form of the options object accepted by the
     *      `http.request*` / `HttpClient.request*` families, `http.fetch`,
     *      `HttpClient.fetch`, the global `fetch` and the `HttpRequest` constructors.
     *      The URL override fields
     *      (`protocol`, `host`, `hostname`, `port`, `pathname`, `path`, `query`,
     *      `auth`) are read only when no explicit url argument is given, or to
     *      override the parts of one; `method` is used by the options-only forms.
     *
     *      The fetch entry points keep their Fetch standard semantics: `headers`
     *      replaces the headers of the request source instead of merging them, a
     *      GET or HEAD request must not carry a body, a string body is sent as
     *      `text/plain;charset=UTF-8`, and `redirect` defaults to 'follow'.
     *
     *      The remaining WHATWG RequestInit fields (`mode`, `credentials`, `cache`,
     *      `referrer`, `referrerPolicy`, `integrity`, `duplex` and `keepalive`) have
     *      no fibjs meaning yet: they are declared so a full RequestInit shape still
     *      typechecks, and the runtime ignores them.
     *
     *      `query`, `body`, `json` and `pack` are JavaScript values on purpose: they
     *      are converted during the synchronous phase of the call into the native
     *      request (query into the URL search string, json/pack into encoded bytes,
     *      body into a seekable stream) and are never read again after the request is
     *      built. `headers` accepts a `Headers` object or a plain header map.
     *
     *      `body`, `json` and `pack` are mutually exclusive. As in every options
     *      record, a `null` or `undefined` field counts as absent: `json: null` does
     *      not send a JSON `null` body (pass it as a string body instead).
     *
     *      Example — a POST with a JSON body:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.json({ method: req.method, body: req.json() });
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync('POST', 'http://127.0.0.1:' + port + '/items', {
     *          json: { name: 'fibjs' },
     *          timeout: 5000
     *      });
     *      console.log(resp.json().name); // fibjs
     *
     *      server.stop();
     *      ```
     *
     *      Example 2 — build the URL from the record and add a header:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const server = new http.Server(0, (req) => {
     *          req.response.write(req.url);
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const resp = http.requestSync({
     *          hostname: '127.0.0.1',
     *          port: port,
     *          pathname: '/hello',
     *          query: { name: 'fibjs' },
     *          headers: { 'X-Test': '1' }
     *      });
     *      console.log(resp.text()); // /hello?name=fibjs
     *
     *      server.stop();
     *      ```
     *
     */
    type HttpRequestOptions = {
        /**
         * @description request method used by the options-only forms
         */
        method?: string;
        /**
         * @description URL protocol override, for example "http:"
         */
        protocol?: string;
        /**
         * @description URL host override, the port included when the value carries one
         */
        host?: string;
        /**
         * @description URL hostname override, rendered with the port field
         */
        hostname?: string;
        /**
         * @description URL port override; a number or a numeric string
         */
        port?: string | number;
        /**
         * @description URL pathname override
         */
        pathname?: string;
        /**
         * @description URL path override, a pathname plus search string
         */
        path?: string;
        /**
         * @description URL credentials override, "user:password" or "user"
         */
        auth?: string;
        /**
         * @description query string or dictionary; replaces the query string of the URL
         */
        query?: any;
        /**
         * @description request headers: a Headers object, a plain header map or an array of name/value pairs; an explicit null replaces them with an empty set
         */
        headers?: FIBJS.HeadersInit | null;
        /**
         * @description request body converted to a seekable stream during the call
         */
        body?: any;
        /**
         * @description value encoded as JSON and sent as application/json
         */
        json?: any;
        /**
         * @description value encoded as MessagePack and sent as application/msgpack
         */
        pack?: any;
        /**
         * @description override the client keepAlive for this request
         */
        keepAlive?: boolean;
        /**
         * @description request timeout in milliseconds, overrides the client timeout
         */
        timeout?: number;
        /**
         * @description redirect mode: 'follow' (default), 'manual' or 'error'
         */
        redirect?: string;
        /**
         * @description accepted for interface compatibility; the response body is always exposed as a stream
         */
        streaming?: boolean;
        /**
         * @description signal used to cancel the request
         */
        signal?: Class_AbortSignal;
        /**
         * @description fetch init compatibility: 'cors'/'no-cors'/'same-origin'/'navigate'; accepted and ignored
         */
        mode?: string;
        /**
         * @description fetch init compatibility: 'omit'/'same-origin'/'include'; accepted and ignored, cookies are handled by the client jar
         */
        credentials?: string;
        /**
         * @description fetch init compatibility: 'default'/'no-store'/'reload'/'no-cache'/'force-cache'/'only-if-cached'; accepted and ignored
         */
        cache?: string;
        /**
         * @description fetch init compatibility: the referrer URL; accepted and ignored
         */
        referrer?: string;
        /**
         * @description fetch init compatibility: 'no-referrer'/'no-referrer-when-downgrade'/...; accepted and ignored
         */
        referrerPolicy?: string;
        /**
         * @description fetch init compatibility: the subresource integrity metadata; accepted and ignored
         */
        integrity?: string;
        /**
         * @description fetch init compatibility: 'half' keeps a streaming body readable; accepted and ignored
         */
        duplex?: string;
        /**
         * @description fetch init compatibility: the HTML keepalive flag, distinct from keepAlive; accepted and ignored
         */
        keepalive?: boolean;
        /**
         * @description client that sends this request instead of the one receiving the call; a value that is not an HttpClient is ignored
         */
        agent?: FIBJS.HttpAgent;
        /**
         * @description EventSource client that opens the stream; the request builders use agent
         */
        httpClient?: Class_HttpClient;
        /**
         * @description maximum SSE line size in bytes for EventSource; 0 disables the limit
         */
        maxLineSize?: number;
        /**
         * @description maximum SSE event data size in bytes for EventSource; 0 disables the limit
         */
        maxEventSize?: number;
    };

    /**
     * @description Options for the Web-compatible HttpResponse constructor and json writer.
     *
     *      `headers` accepts a Headers collection or a plain object of header names to
     *      values and replaces or appends the headers, depending on the caller.
     *
     */
    type HttpResponseOptions = {
        /**
         * @description HTTP status code
         */
        status?: number;
        /**
         * @description reason phrase; defaults to the standard text for status
         */
        statusText?: string;
        /**
         * @description Headers collection or plain header-name map
         */
        headers?: Class_Headers | FIBJS.HeaderMap;
    };

    /**
     * @description Options shared by util.inspect, console.dir and ConsoleObject.dir.
     *
     *      Every field is optional: a missing field keeps the caller's default
     *      (`colors` true for the inspect form and false for the table form, `depth`
     *      2, `maxArrayLength` 100, `maxStringLength` 10000 and `encode_string`
     *      true). `depth` is the one nullable field: `depth: null` means unlimited
     *      nesting, while omitting the field keeps the default of 2.
     *
     *      `fields` selects the columns of the table form and is ignored otherwise;
     *      the entries are column names and are stringified, matching the `fields`
     *      array of console.table.
     *
     *      Example 1 — unlimited depth with colors disabled:
     *      ```JavaScript
     *      const util = require('util');
     *
     *      const nested = { a: { b: { c: 1 } } };
     *      console.log(util.inspect(nested, { colors: false, depth: 1 })); // { a: { b: [Object] } }
     *      console.log(util.inspect(nested, { colors: false, depth: null })); // { a: { b: { c: 1 } } }
     *      ```
     *
     *      Example 2 — render an array of records as a table with selected columns:
     *      ```JavaScript
     *      const util = require('util');
     *
     *      console.log(util.inspect([{ name: 'alpha', size: 12 }], {
     *          table: true,
     *          colors: false,
     *          fields: ['name']
     *      })); // a table with the (index) and name columns
     *      ```
     *
     */
    type InspectOptions = {
        /**
         * @description emit ANSI colors; the inspect form defaults to true, the table form to false
         */
        colors?: boolean;
        /**
         * @description maximum nesting depth; null means unlimited, omitted keeps the default of 2
         */
        depth?: number | null;
        /**
         * @description render an array of records as a table instead of a value dump
         */
        table?: boolean;
        /**
         * @description encode strings in the table form, default true
         */
        encode_string?: boolean;
        /**
         * @description maximum array items rendered, default 100; Infinity renders all, a negative value hides them
         */
        maxArrayLength?: number;
        /**
         * @description maximum string characters rendered, default 10000; Infinity renders all, a negative value keeps the tail
         */
        maxStringLength?: number;
        /**
         * @description table columns to display; empty or omitted shows every column
         */
        fields?: string[];
    };

    /**
     * @description One entry of the `oth` member of a multi-prime RSA JWK
     *
     *  RFC 7518 section 6.3.2.1: `r` is the prime factor, `d` the factor CRT
     *  exponent and `t` the factor CRT coefficient. The values are base64url strings.
     *
     *  Example 1 — the shape of one other-prime entry:
     *  ```JavaScript
     *  const entry = { r: 'AQAB', d: 'AQAB', t: 'AQAB' };
     *  console.log(typeof entry.r); // string
     *  ```
     *
     *  Example 2 — an RSA JWK carrying the array:
     *  ```JavaScript
     *  const jwk = {
     *      kty: 'RSA',
     *      n: 'AQAB',
     *      e: 'AQAB',
     *      oth: [{ r: 'AQAB', d: 'AQAB', t: 'AQAB' }]
     *  };
     *  console.log(jwk.oth.length); // 1
     *  ```
     *
     */
    type JwkOtherPrime = {
        /**
         * @description prime factor, base64url encoded
         */
        r: string;
        /**
         * @description factor CRT exponent, base64url encoded
         */
        d: string;
        /**
         * @description factor CRT coefficient, base64url encoded
         */
        t: string;
    };

    /**
     * @description Export options for generateKeyPair's publicKeyEncoding/privateKeyEncoding.
     *
     *      The shape is the one accepted by KeyObject.export: `format` is 'pem',
     *      'der', 'jwk' or 'buffer'; `type` is the ASN.1 type; `cipher` and
     *      `passphrase` encrypt a PEM private key.
     *
     */
    type KeyEncodingOptions = {
        /**
         * @description export format: 'pem', 'der', 'jwk' or 'buffer'
         */
        format?: string;
        /**
         * @description ASN.1 key type, such as 'pkcs1', 'pkcs8' or 'spki'
         */
        type?: string;
        /**
         * @description cipher used to encrypt a PEM private key
         */
        cipher?: string;
        /**
         * @description passphrase used with cipher
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    /**
     * @description Structured key-import options for createPrivateKey/createPublicKey.
     *
     *      `key` is required. It accepts an existing KeyObject, raw key bytes, PEM text,
     *      or a JWK object; the remaining fields select the import format, type,
     *      passphrase and encoding.
     *
     */
    type KeyOptions = {
        /**
         * @description existing KeyObject, raw key bytes, PEM text or a JWK object
         */
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key format, such as 'pem', 'der', 'jwk' or 'raw'
         */
        format?: string;
        /**
         * @description ASN.1 key type, such as 'pkcs1', 'pkcs8' or 'spki'
         */
        type?: string;
        /**
         * @description passphrase used to decrypt or encrypt a PEM key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description codec used to decode a string key or string buffer
         * @default "utf8"
         */
        encoding?: string;
        /**
         * @description curve name for EC key import
         */
        namedCurve?: string;
        /**
         * ! The key type for raw-public, raw-private and raw-seed imports. Required
         *      for those formats; for PQC use the canonical name ('ml-kem-768',
         *      'ml-dsa-65', 'slh-dsa-sha2-128s'). Ignored for PEM/DER/JWK.
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an Ed25519 key to X25519 while importing
         * @default false
         */
        toX25519?: boolean;
    };

    /**
     * @description One address returned by dns.lookup when all is requested
     *
     *  `dns.lookup(name, { all: true })` returns an array of these records: address is
     *  the IPv4 or IPv6 text and family is the numeric address family (4 or 6). When
     *  all is false the lookup returns the first address and family as separate
     *  values instead. The record is also the element shape of the callback and
     *  promise forms of the all lookup.
     *
     */
    type LookupAddress = {
        /**
         * @description The IPv4 or IPv6 address as text
         */
        address: string;
        /**
         * @description The numeric address family: 4 for IPv4 or 6 for IPv6
         */
        family: number;
    };

    /**
     * @description Options accepted by dns.lookup
     *
     *  `family` restricts the result (0 any, 4, 6, 'IPv4' or 'IPv6'), `hints` takes
     *  the getaddrinfo flags `ADDRCONFIG`, `ALL` and `V4MAPPED`, `all` makes the
     *  lookup return every address, and `order` selects `verbatim`, `ipv4first` or
     *  `ipv6first` (the deprecated `verbatim` boolean is also accepted).
     *
     *  Example — resolve one family and return every address:
     *  ```JavaScript
     *  const dns = require('dns');
     *
     *  console.log(dns.lookup('127.0.0.1', { family: 4 }));
     *  console.log(JSON.stringify(dns.lookup('127.0.0.1', { all: true })));
     *  // [{"address":"127.0.0.1","family":4}]
     *  ```
     *
     */
    type LookupOptions = {
        /**
         * @description address family: 0 for any, 4/'IPv4' or 6/'IPv6'
         */
        family?: string | number;
        /**
         * @description return every matching address instead of the first one
         */
        all?: boolean;
        /**
         * @description getaddrinfo hint flags (ADDRCONFIG, ALL, V4MAPPED)
         */
        hints?: number;
        /**
         * @description deprecated boolean order selector, true for verbatim
         */
        verbatim?: boolean;
        /**
         * @description address order: verbatim, ipv4first or ipv6first
         */
        order?: string;
    };

    /**
     * @description The event object of the `click` event of a menu item
     *
     *  The native menu reports an activation as a bare fibjs event object: `type` is
     *  `"click"` and `target` is the MenuItem that was activated. Separators and submenu
     *  parents are not clickable, so the event only fires for the actionable items; the
     *  listener reads any other state it needs from the item itself.
     *
     *  Example 1 — identify the item that fired:
     *  ```JavaScript
     *  const ev = { type: 'click', target: { id: 'save' } };
     *
     *  console.log(ev.type, ev.target.id); // click save
     *  ```
     *  Example 2 — a checkbox item carries its own state on the target:
     *  ```JavaScript
     *  const ev = { type: 'click', target: { id: 'word-wrap', checked: true } };
     *
     *  console.log(ev.target.checked); // true
     *  ```
     *
     */
    type MenuItemClickEvent = {
        /**
         * @description the event name, "click"
         */
        type: string;
        /**
         * @description the menu item that was activated
         */
        target: Class_MenuItem;
    };

    /**
     * @description Descriptor of a menu entry.
     *
     *  Every field is optional: the type is inferred from the fields that are
     *  present (`submenu` makes a submenu entry, `checked` a check box, `label` a
     *  normal entry and a descriptor without any of them a separator). An explicit
     *  `type` must be `normal`, `separator`, `checkbox` or `submenu`, and the
     *  combinations the menu toolkit cannot represent are rejected: a separator has
     *  no label, tooltip, icon, submenu or checked state, a normal entry has no
     *  checked state and no submenu, and a submenu entry has no checked state.
     *
     *  `icon` is a path to an image file, read when the entry is created; `onclick`
     *  is the click listener, the same function the `click` event takes. The
     *  descriptor is also accepted from an existing MenuItem, whose properties are
     *  read back through the same fields.
     *
     *  Example 1 — a check box entry with a click listener:
     *  ```JavaScript
     *  const gui = require('gui');
     *  const menu = gui.createMenu([{ label: 'Auto save', checked: true }]);
     *  console.log(menu[0].type, menu[0].checked); // checkbox true
     *  ```
     *  Example 2 — a submenu entry:
     *  ```JavaScript
     *  const gui = require('gui');
     *  const menu = gui.createMenu([{ label: 'More', submenu: gui.createMenu([{ label: 'About' }]) }]);
     *  console.log(menu[0].type, menu[0].submenu.length); // submenu 1
     *  ```
     *
     */
    type MenuItemOptions = {
        /**
         * @description lookup identifier, an empty string by default
         * @default ""
         */
        id?: string;
        /**
         * @description entry type: normal, separator, checkbox or submenu; inferred when absent
         */
        type?: string;
        /**
         * @description path of the icon image, none by default
         */
        icon?: string;
        /**
         * @description text of the entry, required unless it is a separator
         */
        label?: string;
        /**
         * @description tooltip text, none by default
         */
        tooltip?: string;
        /**
         * @description whether the entry can be clicked, true by default
         * @default true
         */
        enabled?: boolean;
        /**
         * @description check box state, absent for the other entry types
         */
        checked?: boolean;
        /**
         * @description submenu of a submenu entry
         */
        submenu?: Class_Menu;
        /**
         * @description click listener, the same function the `click` event takes
         *
         *      The argument is a `MenuItemClickEvent`: `type` is always `"click"` and
         *      `target` is the item that was activated.
         *
         */
        onclick?: (ev: {
            type: string;
            target: Class_MenuItem;
        })=>void;
    };

    /**
     * @description Initialization dictionary of MessageEvent.
     *
     *  `data` is the payload of the event, kept by reference rather than cloned; it
     *  is `undefined` when the key is missing, and an explicit `null` is preserved.
     *  The inherited EventInit flags `bubbles`, `cancelable` and `composed` are read
     *  from the same dictionary. The other fields of the standard dictionary (`origin`,
     *  `lastEventId`, `source`, `ports`) are accepted and ignored: fibjs only delivers
     *  messages between MessagePorts, so those fields always carry their defaults.
     *
     *  Example 1 — a message event carrying an object:
     *  ```JavaScript
     *  const event = new MessageEvent('message', { data: { id: 1 } });
     *  console.log(event.type, event.data.id); // message 1
     *  ```
     *  Example 2 — an explicit null payload is kept as null:
     *  ```JavaScript
     *  const event = new MessageEvent('message', { data: null });
     *  console.log(JSON.stringify(event.data)); // null
     *  ```
     *
     */
    type MessageEventInit = {
        /**
         * @description whether the event bubbles; false by default
         */
        bubbles?: boolean;
        /**
         * @description whether the event is cancelable; false by default
         */
        cancelable?: boolean;
        /**
         * @description whether the event crosses the shadow boundary; false by default
         */
        composed?: boolean;
        /**
         * @description the payload of the event; undefined by default
         */
        data?: any | null;
    };

    /**
     * @description Options for the object form of the fs.mkdir mode argument.
     *
     *      `mode` accepts the same number or octal string as the scalar form and
     *      defaults to 0777. When `recursive` is true, missing parent directories are
     *      created as well.
     *
     *  Example 1 — create a nested tree with an octal-string mode:
     *  ```JavaScript
     *  const fs = require('fs');
     *  const os = require('os');
     *  const path = require('path');
     *
     *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-mkdir-'));
     *  const sub = path.join(dir, 'logs', 'app');
     *  fs.mkdirSync(sub, { recursive: true, mode: '750' });
     *  console.log(fs.statSync(sub).isDirectory()); // true
     *
     *  fs.rmSync(dir, { recursive: true, force: true });
     *  ```
     *
     *  Example 2 — create one directory with a numeric mode:
     *  ```JavaScript
     *  const fs = require('fs');
     *  const os = require('os');
     *  const path = require('path');
     *
     *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-mkdir-'));
     *  fs.mkdirSync(path.join(dir, 'cache'), { mode: 0o700 });
     *  console.log(fs.readdirSync(dir).join(',')); // cache
     *
     *  fs.rmSync(dir, { recursive: true, force: true });
     *  ```
     *
     */
    type MkdirOptions = {
        /**
         * @description create missing parent directories. Default: false
         * @default false
         */
        recursive?: boolean;
        /**
         * @description the directory mode, a number or an octal string. Default: 0777
         * @default 0777
         */
        mode?: string | number;
    };

    /**
     * @description Parameters selecting an ML-KEM algorithm
     *
     *  The name is one of `ML-KEM-512`, `ML-KEM-768` or `ML-KEM-1024`. The record form
     *  is accepted wherever WebCrypto takes an algorithm identifier, so callers can
     *  keep the parameters in a variable and pass it to `generateKey`, `encapsulateBits`
     *  or `decapsulateBits`.
     *
     *  Example 1 — pass the record to `generateKey`:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateBits', 'decapsulateBits']);
     *      console.log(pair.privateKey.algorithm.name); // ML-KEM-768
     *  })();
     *  ```
     *
     *  Example 2 — the string form selects the same algorithm:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  console.log(crypto.subtle.supports('encapsulateBits', 'ML-KEM-512')); // true
     *  ```
     *
     */
    type MlKemParams = {
        /**
         * @description The ML-KEM algorithm name
         */
        name: string;
    };

    /**
     * @description One address record of a network interface
     *
     *  `os.networkInterfaces` maps every interface name to the records of its
     *  addresses: one record per address, so an interface with IPv4 and IPv6 addresses
     *  contributes two. `family` is the string `IPv4` or `IPv6`, while `dns.lookup`
     *  reports a numeric family; `mac` is the
     *  hardware address rendered as six lowercase hexadecimal pairs and `internal`
     *  marks the loopback and other host-only interfaces. `scopeid` is present on IPv6
     *  records only; there is no `cidr` field.
     *
     *  Example 1 — read the IPv4 addresses of every interface:
     *  ```JavaScript
     *  const os = require('os');
     *
     *  const interfaces = os.networkInterfaces();
     *  Object.keys(interfaces).forEach((name) => {
     *      interfaces[name]
     *          .filter((info) => info.family === 'IPv4')
     *          .forEach((info) => console.log(name, info.address, info.netmask));
     *  });
     *  ```
     *
     *  Example 2 — an IPv6 record adds the scope id:
     *  ```JavaScript
     *  const os = require('os');
     *
     *  const interfaces = os.networkInterfaces();
     *  Object.keys(interfaces).forEach((name) => {
     *      interfaces[name]
     *          .filter((info) => info.family === 'IPv6')
     *          .forEach((info) => console.log(name, info.address, info.scopeid));
     *  });
     *  ```
     *
     */
    type NetworkInterfaceInfo = {
        /**
         * @description The address as text, IPv4 or IPv6 according to `family`
         */
        address: string;
        /**
         * @description The netmask of the address as text
         */
        netmask: string;
        /**
         * @description `IPv4` or `IPv6`
         */
        family: string;
        /**
         * @description The hardware address, six hexadecimal pairs, or all zeros
         */
        mac: string;
        /**
         * @description Whether the interface is host-only, such as the loopback
         */
        internal: boolean;
        /**
         * @description The IPv6 scope id; absent on IPv4 records
         */
        scopeid?: number;
    };

    /**
     * @description Options for the object form of util.parseArgs
     *
     *  The object form parses an argv array into option values and positionals. The
     *  fibjs string form `util.parseArgs(command)` remains the command line tokenizer
     *  and is selected when the argument is a string.
     *
     */
    type ParseArgsOptions = {
        /**
         * @description arguments to parse, defaulting to process.argv.slice(2)
         */
        args?: string[];
        /**
         * @description map of long option names to { type, short, multiple, default } definitions
         */
        options?: FIBJS.GeneralObject;
        /**
         * @description reject unknown options and unexpected positionals, default true
         * @default true
         */
        strict?: boolean;
        /**
         * @description collect positional arguments, default false
         * @default false
         */
        allowPositionals?: boolean;
        /**
         * @description include the ordered token stream in the result, default false
         * @default false
         */
        tokens?: boolean;
    };

    /**
     * @description Result of the object form of util.parseArgs
     *
     *  `values` maps each long option name to the parsed string, boolean or array of
     *  values, `positionals` holds the arguments that were not options, and `tokens`
     *  is present when the config requested `tokens: true`.
     *
     */
    type ParseArgsResult = {
        /**
         * @description parsed option values keyed by long option name
         */
        values: FIBJS.GeneralObject;
        /**
         * @description positional arguments in their input order
         */
        positionals: string[];
        /**
         * @description ordered token stream when the tokens option is enabled
         */
        tokens?: FIBJS.GeneralObject[];
    };

    /**
     * @description Options for PerformanceObserver.observe.
     *
     *      At least one of `entryTypes` and `type` is required; `entryTypes` takes
     *      precedence when both are present. `entryTypes` observes several types at
     *      once, while `type` observes a single type.
     *
     */
    type PerformanceObserverOptions = {
        /**
         * @description performance entry types to observe; takes precedence over type
         */
        entryTypes?: string[];
        /**
         * @description single entry type to observe
         */
        type?: string;
    };

    /**
     * @description Options for `pipe`.
     *
     *      `end` controls whether the destination is ended when the source ends;
     *      it defaults to true.
     *
     *      Example — leave the destination open:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      const dst = new io.MemoryStream();
     *      src.pipe(dst, { end: false });
     *      ```
     *
     *      Example 2 — the default ends the destination:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      const dst = new io.MemoryStream();
     *      src.pipe(dst);
     *      ```
     *
     */
    type PipeOptions = {
        /**
         * @description end the destination when the source ends, default true
         * @default true
         */
        end?: boolean;
    };

    /**
     * @description Initialization dictionary of ProgressEvent
     *
     *  The dictionary extends the event flags with progress measurements:
     *  `lengthComputable` reports whether `total` is known, `loaded` is the number of
     *  units transferred so far and `total` is the total number of units when known.
     *  All keys are optional and default to false and 0; unknown keys are ignored.
     *
     *  Example 1 — initialize a measurable progress event:
     *  ```JavaScript
     *  const ev = new ProgressEvent('progress', { lengthComputable: true, loaded: 5, total: 10 });
     *  console.log(ev.loaded, ev.total, ev.lengthComputable); // 5 10 true
     *  ```
     *
     *  Example 2 — the default dictionary values:
     *  ```JavaScript
     *  const ev = new ProgressEvent('progress');
     *  console.log(ev.lengthComputable, ev.loaded, ev.total); // false 0 0
     *  ```
     *
     */
    type ProgressEventInit = {
        /**
         * @description whether the event bubbles; false by default
         */
        bubbles?: boolean;
        /**
         * @description whether the event is cancelable; false by default
         */
        cancelable?: boolean;
        /**
         * @description whether the event crosses the shadow boundary; false by default
         */
        composed?: boolean;
        /**
         * @description whether the total size is known; false by default
         */
        lengthComputable?: boolean;
        /**
         * @description the number of units transferred so far; 0 by default
         */
        loaded?: number;
        /**
         * @description the total number of units when known; 0 by default
         */
        total?: number;
    };

    /**
     * @description Options for querystring.parse.
     *
     *      `maxKeys` caps how many name/value pairs are read; 0 (or a negative
     *      value) means no limit. The default is 1000.
     *
     *      Example:
     *      ```JavaScript
     *      const querystring = require('querystring');
     *      const query = querystring.parse('a=1&b=2', '&', '=', { maxKeys: 1 });
     *      console.log(query.get('a'), query.get('b')); // 1 undefined
     *      ```
     *
     *      Example 2 — no limit:
     *      ```JavaScript
     *      const querystring = require('querystring');
     *      const query = querystring.parse('a=1&b=2', '&', '=', { maxKeys: 0 });
     *      console.log(query.get('a'), query.get('b')); // 1 2
     *      ```
     *
     */
    type QueryStringParseOptions = {
        /**
         * @description maximum number of pairs to parse; 0 means no limit
         * @default 1000
         */
        maxKeys?: number;
    };

    /**
     * @description The payload of the `error` event of an RTCDataChannel
     *
     *  The channel reports the transport failure as a String in `error`; no other
     *  field is set.
     *
     *  Example 1 — read the transport message:
     *  ```JavaScript
     *  const ev = { error: 'Connection reset' };
     *
     *  console.log(ev.error); // Connection reset
     *  ```
     *  Example 2 — branch on the message inside a handler:
     *  ```JavaScript
     *  const ev = { error: 'SCTP failure' };
     *
     *  console.log(ev.error.includes('SCTP')); // true
     *  ```
     *
     */
    type RTCDataChannelErrorEvent = {
        /**
         * @description the description of the transport failure
         */
        error: string;
    };

    /**
     * @description The payload of the `message` event of an RTCDataChannel
     *
     *  `data` is the received message: a String when the channel sent text and a
     *  Buffer when it sent binary. The channel reports no event name or target, so
     *  this object carries the payload alone.
     *
     *  Example 1 — a text message:
     *  ```JavaScript
     *  const ev = { data: 'hello' };
     *
     *  console.log(typeof ev.data, ev.data); // string hello
     *  ```
     *  Example 2 — a binary message arrives as a Buffer:
     *  ```JavaScript
     *  const ev = { data: Buffer.from([1, 2, 3]) };
     *
     *  console.log(Buffer.isBuffer(ev.data), ev.data.length); // true 3
     *  ```
     *
     */
    type RTCDataChannelMessageEvent = {
        /**
         * @description the received text or binary payload
         */
        data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    /**
     * @description Options for RTCPeerConnection.createDataChannel.
     *
     *  A channel is ordered and reliable by default. An unset `maxPacketLifeTime`
     *  and an unset `maxRetransmits` leave retransmission unlimited; setting one of
     *  them trades reliability for latency, and the two are meant to be mutually
     *  exclusive.
     *
     *  Example 1 — an unordered channel carrying JSON:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  const dc = pc.createDataChannel('chat', { ordered: false, protocol: 'json' });
     *  console.log(dc.label, dc.protocol); // chat json
     *  pc.close();
     *  ```
     *
     *  Example 2 — a negotiated channel with a fixed id:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  const dc = pc.createDataChannel('events', { negotiated: true, id: 42 });
     *  console.log(dc.id); // 42
     *  pc.close();
     *  ```
     *
     */
    type RTCDataChannelOptions = {
        /**
         * @description ordered delivery, true by default
         * @default true
         */
        ordered?: boolean;
        /**
         * @description milliseconds a message may be retransmitted, unset leaves it unlimited
         */
        maxPacketLifeTime?: number;
        /**
         * @description retransmissions allowed per message, unset leaves them unlimited
         */
        maxRetransmits?: number;
        /**
         * @description subprotocol name exposed to the peer, empty by default
         * @default ""
         */
        protocol?: string;
        /**
         * @description create the channel without in-band negotiation, false by default
         * @default false
         */
        negotiated?: boolean;
        /**
         * @description channel id, unset lets the library assign one
         */
        id?: number;
    };

    /**
     * @description One DTLS certificate fingerprint of the remote peer
     *
     *  `remoteFingerprint` and the `fingerprint` field of the `secure` event use this
     *  shape: `algorithm` is the digest name the peer advertised and `fingerprint`
     *  the hexadecimal digest separated by colons. Both keys are always present; the
     *  value is empty until the peer advertised a fingerprint, which is what a
     *  connection that has not completed the DTLS handshake reports.
     *
     *  Example 1 — read the fingerprint once the connection is secure:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  console.log(pc.remoteFingerprint.algorithm); // SHA-1
     *  console.log(typeof pc.remoteFingerprint.fingerprint); // string
     *  pc.close();
     *  ```
     *
     *  Example 2 — the algorithm and the digest are separate fields:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  const { algorithm, fingerprint } = pc.remoteFingerprint;
     *
     *  console.log(algorithm.startsWith('SHA-')); // true
     *  console.log(fingerprint === '' || fingerprint.includes(':')); // true
     *  pc.close();
     *  ```
     *
     */
    type RTCFingerprint = {
        /**
         * @description the digest name, such as `SHA-1` or `SHA-256`
         */
        algorithm: string;
        /**
         * @description the hexadecimal digest, colon separated, or an empty string
         */
        fingerprint: string;
    };

    /**
     * @description Initialization dictionary of RTCIceCandidate.
     *
     *  Both fields are optional: `candidate` defaults to an empty string, the
     *  end-of-candidates marker, and `sdpMid` defaults to null. The other fields of
     *  the standard dictionary (`sdpMLineIndex`, `usernameFragment`) are accepted
     *  and ignored by the constructor.
     *
     *  This is also the plain-object form `RTCPeerConnection.addIceCandidate`
     *  accepts next to an `RTCIceCandidate` instance: the extra keys the
     *  `icecandidate` events deliver (`transport`, `address`, `port`) are ignored
     * the same way.
     *
     *  Example 1 — build a candidate from its text:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *  const c = new rtc.RTCIceCandidate({
     *      candidate: 'candidate:1 1 UDP 1 127.0.0.1 1000 typ host'
     *  });
     *  console.log(c.type); // host
     *  ```
     *  Example 2 — the end-of-candidates marker:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *  const c = new rtc.RTCIceCandidate({});
     *  console.log(JSON.stringify(c.candidate)); // ""
     *  ```
     *
     */
    type RTCIceCandidateInit = {
        /**
         * @description candidate string, empty for the end-of-candidates marker
         * @default ""
         */
        candidate?: string;
        /**
         * @description media line id, null by default
         */
        sdpMid?: string;
    };

    /**
     * @description One ICE server of an RTCPeerConnection.
     *
     *  `urls` is one URL or a list of URLs of the same server, each in the form
     *  `stun:host:port` or `turn:host:port`. It is required: a server entry without
     *  it throws TypeError 20002. `username` and `credential` are the long-term
     *  credentials of a TURN allocation and are ignored for a STUN server.
     *
     *  Example 1 — a STUN server, the shape the connection uses by default:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({
     *      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
     *  });
     *  console.log(pc.connectionState); // new
     *  pc.close();
     *  ```
     *
     *  Example 2 — a TURN server with its long-term credentials:
     *  ```JavaScript
     *  // requires: network
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({
     *      iceServers: [{
     *          urls: ['turn:turn.example.com:3478'],
     *          username: 'user',
     *          credential: 'secret'
     *      }]
     *  });
     *  pc.close();
     *  ```
     *
     */
    type RTCIceServer = {
        /**
         * @description URL or list of URLs of the server, such as 'stun:host:port'
         */
        urls: string | string[];
        /**
         * @description Username sent to a TURN server
         */
        username?: string;
        /**
         * @description Credential sent to a TURN server
         */
        credential?: string;
    };

    /**
     * @description The event object of the `connection` event of an RTCListener
     *
     *  `peerConnection` is the accepted connection, already negotiated up to ICE
     *  connectivity but not authenticated yet: the DTLS handshake accepts any peer
     *  certificate and the real fingerprint arrives later through the `secure` event.
     *  `request` is the parsed binding request that created it, with the STUN version,
     *  the server and client ICE ufrags and passwords, the peer address and the local
     *  port the request reached.
     *
     *  Example 1 — read the peer address:
     *  ```JavaScript
     *  const ev = { peerConnection: {}, request: { remoteAddress: '192.0.2.10', remotePort: 51420 } };
     *
     *  console.log(ev.request.remoteAddress, ev.request.remotePort); // 192.0.2.10 51420
     *  ```
     *  Example 2 — the ufrags identify the ICE sessions:
     *  ```JavaScript
     *  const ev = { peerConnection: {}, request: { serverUfrag: 'srv', clientUfrag: 'cli' } };
     *
     *  console.log(ev.request.serverUfrag, ev.request.clientUfrag); // srv cli
     *  ```
     *
     */
    type RTCListenerConnectionEvent = {
        /**
         * @description the accepted peer connection
         */
        peerConnection: Class_RTCPeerConnection;
        /**
         * @description the binding request that created the connection
         */
        request: FIBJS.RTCListenerRequest;
    };

    /**
     * @description The payload of the `error` event of an RTCListener
     *
     *  The listener reports a failing handshake or authorization as a String in
     *  `message`; no other field is set.
     *
     *  Example 1 — read the failure message:
     *  ```JavaScript
     *  const ev = { message: 'certificate rejected' };
     *
     *  console.log(ev.message); // certificate rejected
     *  ```
     *  Example 2 — log a listener failure:
     *  ```JavaScript
     *  const ev = { message: 'negotiation failed' };
     *
     *  console.log(`listener error: ${ev.message}`); // listener error: negotiation failed
     *  ```
     *
     */
    type RTCListenerErrorEvent = {
        /**
         * @description the description of the failure
         */
        message: string;
    };

    /**
     * @description Options for the RTCListener constructor.
     *
     *  `certPem` and `keyPem` accept PEM text and must be given together; when both
     *  are omitted the listener generates a self-signed ECDSA P-256 certificate. The
     *  certificate is shared by every accepted connection, so its fingerprint can be
     *  pinned by the dialing peer and should be persisted when the listener must keep
     *  the same identity across restarts.
     *
     *  `authorize` runs synchronously before the native peer connection is created and
     *  receives the parsed request; returning a falsy value or throwing drops the
     *  request. It cannot be asynchronous: a returned promise is rejected.
     *
     *  Example 1 — an admission hook together with the connection limits:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const listener = new rtc.RTCListener({
     *      maxConnections: 8,
     *      maxConnectionsPerAddress: 2,
     *      authorize: (request) => request.remotePort !== 0
     *  });
     *  console.log(listener.certificate.fingerprint.length > 0); // true
     *  listener.close();
     *  ```
     *
     *  Example 2 — serve every interface of one UDP port:
     *  ```JavaScript
     *  // requires: network
     *  const rtc = require('rtc');
     *
     *  const listener = new rtc.RTCListener({ maxConnections: 16 });
     *  listener.listen(3222, '');
     *  console.log(listener.address().port); // 3222
     *  listener.close();
     *  ```
     *
     */
    type RTCListenerOptions = {
        /**
         * @description Certificate as PEM text, empty to generate one
         * @default ""
         */
        certPem?: string;
        /**
         * @description Private key as PEM text, empty to generate one
         * @default ""
         */
        keyPem?: string;
        /**
         * @description Passphrase of an encrypted private key, empty when not encrypted
         * @default ""
         */
        keyPass?: string;
        /**
         * @description Largest SCTP message accepted from a peer, in bytes
         * @default 262144
         */
        maxMessageSize?: number;
        /**
         * @description Accepted sessions kept open at the same time, 0 for unlimited
         * @default 1024
         */
        maxConnections?: number;
        /**
         * @description Accepted sessions per remote IP, 0 for unlimited
         * @default 16
         */
        maxConnectionsPerAddress?: number;
        /**
         * @description Admission hook invoked with the parsed request before the native connection is built
         *
         *      The hook receives an `RTCListenerRequest` and must return a truthy value to
         *      accept the peer; a falsy value, a thrown error or a returned promise drops
         *      the request.
         *
         */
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

    /**
     * @description The parsed STUN binding request that opens an RTC connection
     *
     *  `RTCListener` parses the binding request before it creates the connection and
     *  hands the result to the `authorize` hook and to the `request` field of the
     *  `connection` event. It carries the STUN version, the ICE ufrags and password
     *  the request advertised, the address the request came from and the local port it
     *  reached. No SDP, ICE candidate or media information is part of it: the listener
     *  only uses it to decide admission and to derive the local ICE credentials.
     *
     *  Example 1 — decide on the peer address in an admission hook:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const listener = new rtc.RTCListener({
     *      authorize: (request) => request.remoteAddress !== '192.0.2.10'
     *  });
     *  console.log(typeof listener.port); // number
     *  listener.close();
     *  ```
     *
     *  Example 2 — the same record arrives through the connection event:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const listener = new rtc.RTCListener({});
     *  listener.on('connection', (ev) => {
     *      console.log(ev.request.serverUfrag, ev.request.remotePort);
     *      ev.peerConnection.close();
     *  });
     *  console.log(listener.port > 0); // true
     *  listener.close();
     *  ```
     *
     */
    type RTCListenerRequest = {
        /**
         * @description The STUN protocol version of the request
         */
        version: number;
        /**
         * @description The ICE ufrag the peer listed as the server side
         */
        serverUfrag: string;
        /**
         * @description The ICE ufrag the peer listed as the client side
         */
        clientUfrag: string;
        /**
         * @description The ICE password that goes with `clientUfrag`
         */
        clientPwd: string;
        /**
         * @description The peer address the request came from
         */
        remoteAddress: string;
        /**
         * @description The peer port the request came from
         */
        remotePort: number;
        /**
         * @description The local port the request reached
         */
        localPort: number;
    };

    /**
     * @description The payload of the `datachannel` event of an RTCPeerConnection
     *
     *  Fired when the remote end opens a channel. The event object carries the
     *  channel in `channel` and nothing else; registering a listener on this event
     *  is how an answering peer learns about the channel the offering peer created.
     *
     *  Example 1 — adopt the channel and read its label:
     *  ```JavaScript
     *  const ev = { channel: { label: 'chat' } };
     *
     *  console.log(ev.channel.label); // chat
     *  ```
     *  Example 2 — attach a handler through `on`:
     *  ```JavaScript
     *  const channel = { label: 'chat', readyState: 'open' };
     *
     *  console.log(channel.readyState === 'open'); // true
     *  ```
     *
     */
    type RTCPeerConnectionDataChannelEvent = {
        /**
         * @description the newly opened data channel
         */
        channel: Class_RTCDataChannel;
    };

    /**
     * @description The event object of the `localdescription` event of an RTCPeerConnection
     *
     *  `description` is the local description the library just produced: the offer of the
     *  offering side or the answer of the answering side, in the same shape as the
     *  `localDescription` property. `type` is `"offer"` or `"answer"`, `sdp` is the
     *  generated session description, and `usernameFragment` is present when the
     *  description carries an ICE ufrag.
     *
     *  Example 1 — read the local offer:
     *  ```JavaScript
     *  const ev = { description: { type: 'offer', sdp: 'v=0...', usernameFragment: 'abcd' } };
     *
     *  console.log(ev.description.type); // offer
     *  ```
     *  Example 2 — forward the description to the peer:
     *  ```JavaScript
     *  const ev = { description: { type: 'answer', sdp: 'v=0...' } };
     *
     *  console.log(ev.description.sdp.startsWith('v=0')); // true
     *  ```
     *
     */
    type RTCPeerConnectionLocalDescriptionEvent = {
        /**
         * @description the local description, shaped like the localDescription property
         */
        description: {
            type: string;
            sdp: string;
            /**
             * @default ""
             */
            usernameFragment?: string;
        };
    };

    /**
     * @description Options for the RTCPeerConnection constructor.
     *
     *  Every field is optional and a field that is not given keeps the default of
     *  the underlying library, so `new RTCPeerConnection({})` produces a connection
     *  with the public STUN server `stun:stun.l.google.com:19302`; pass
     *  `iceServers: []` for a fully local connection.
     *
     *  `certPem` and `keyPem` accept either PEM text or a path to a PEM file and
     *  must be given together. `iceUfrag` and `icePwd` override the generated ICE
     *  credentials; supplying both also disables the automatic negotiation, so
     *  `createOffer` and `setRemoteDescription` generate the descriptions with the
     *  forced credentials.
     *
     *  Example 1 — a fully local connection, no ICE server at all:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  console.log(pc.connectionState); // new
     *  pc.close();
     *  ```
     *
     *  Example 2 — pin the certificate type and cap the SCTP message size:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({
     *      certificateType: 'ecdsa',
     *      maxMessageSize: 16384,
     *      bindAddress: '127.0.0.1'
     *  });
     *  pc.close();
     *  ```
     *
     */
    type RTCPeerConnectionOptions = {
        /**
         * @description certificate type: 'default', 'ecdsa' or 'rsa', unset for the library default
         */
        certificateType?: string;
        /**
         * @description ICE transport policy: 'all' or 'relay', unset for 'all'
         */
        iceTransportPolicy?: string;
        /**
         * @description ICE servers used for candidate gathering, unset for the public server stun:stun.l.google.com:19302
         */
        iceServers?: FIBJS.RTCIceServer[];
        /**
         * @description largest SCTP message accepted from the peer, in bytes
         */
        maxMessageSize?: number;
        /**
         * @description multiplex ICE and DTLS on one UDP port, used by RTCListener
         */
        enableIceUdpMux?: boolean;
        /**
         * @description skip the DTLS fingerprint verification, insecure and meant for tests
         */
        disableFingerprintVerification?: boolean;
        /**
         * @description local address to bind, empty binds every interface
         */
        bindAddress?: string;
        /**
         * @description fixed local UDP port, 0 uses the ephemeral range
         */
        port?: number;
        /**
         * @description forced local ICE username fragment
         */
        iceUfrag?: string;
        /**
         * @description forced local ICE password, used with iceUfrag
         */
        icePwd?: string;
        /**
         * @description certificate as PEM text or as a path to a PEM file
         */
        certPem?: string;
        /**
         * @description private key as PEM text or as a path to a PEM file
         */
        keyPem?: string;
        /**
         * @description passphrase of an encrypted private key
         */
        keyPass?: string;
    };

    /**
     * @description The event object of the `secure` event of an RTCPeerConnection
     *
     *  The event fires once, when the connection first reaches the `connected` state and
     *  the DTLS handshake completed. `fingerprint` is the peer certificate fingerprint,
     *  the first point where the peer identity is known for a connection accepted by an
     *  RTCListener, because the synthetic offer used to bootstrap it cannot carry it.
     *
     *  Example 1 — read the peer fingerprint:
     *  ```JavaScript
     *  const ev = { fingerprint: { algorithm: 'sha-256', fingerprint: 'AB:CD:EF' } };
     *
     *  console.log(ev.fingerprint.algorithm, ev.fingerprint.fingerprint); // sha-256 AB:CD:EF
     *  ```
     *  Example 2 — the algorithm names match remoteFingerprint:
     *  ```JavaScript
     *  const ev = { fingerprint: { algorithm: 'sha-1', fingerprint: '00:11' } };
     *
     *  console.log(ev.fingerprint.algorithm === 'sha-1'); // true
     *  ```
     *
     */
    type RTCPeerConnectionSecureEvent = {
        /**
         * @description the peer certificate fingerprint, shaped like remoteFingerprint
         */
        fingerprint: {
            algorithm: string;
            fingerprint: string;
        };
    };

    /**
     * @description The payload of the state-change events of an RTCPeerConnection
     *
     *  `connectionstatechange`, `iceconnectionstatechange`,
     *  `icegatheringstatechange` and `signalingstatechange` all carry the new state
     *  in `state` and nothing else. Because `icegatheringstatechange` is dispatched
     *  asynchronously, its `state` may already read the final value by the time the
     *  handler runs.
     *
     *  Example 1 — react to the connection state:
     *  ```JavaScript
     *  const ev = { state: 'connected' };
     *
     *  console.log(ev.state); // connected
     *  ```
     *  Example 2 — the ICE states use the same shape:
     *  ```JavaScript
     *  const ev = { state: 'completed' };
     *
     *  console.log(ev.state === 'completed'); // true
     *  ```
     *
     */
    type RTCPeerConnectionStateEvent = {
        /**
         * @description the new state, as named by the connection/ICE/signaling state
         *      property
         */
        state: string;
    };

    /**
     * @description Process-wide SCTP parameters set by rtc.setSctpSettings.
     *
     *  Every field is optional: only the fields that are given are applied, and an
     *  unset field keeps the optimized default of the library (1MiB buffers, 10K
     *  queued chunks, 10 MTU windows, 20ms delayed SACK, 200ms..10s retransmission
     *  timeouts, 5 attempts and a 10s heartbeat).
     *
     *  Example 1 — enlarge the receive buffer before the connections are created:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  rtc.setSctpSettings({ recvBufferSize: 2 * 1024 * 1024 });
     *  console.log('SCTP settings applied');
     *  ```
     *
     *  Example 2 — shorten the retransmission backoff:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  rtc.setSctpSettings({ maxRetransmitAttempts: 3, maxRetransmitTimeoutMs: 5000 });
     *  ```
     *
     */
    type RTCSctpSettings = {
        /**
         * @description receive buffer size in bytes
         */
        recvBufferSize?: number;
        /**
         * @description send buffer size in bytes
         */
        sendBufferSize?: number;
        /**
         * @description maximum number of chunks in the queue
         */
        maxChunksOnQueue?: number;
        /**
         * @description initial congestion window in MTU
         */
        initialCongestionWindow?: number;
        /**
         * @description maximum burst size in MTU
         */
        maxBurst?: number;
        /**
         * @description congestion control module: 0 RFC2581, 1 HSTCP, 2 H-TCP, 3 RTCC
         */
        congestionControlModule?: number;
        /**
         * @description delayed acknowledgement time in milliseconds
         */
        delayedSackTimeMs?: number;
        /**
         * @description minimum retransmit timeout in milliseconds
         */
        minRetransmitTimeoutMs?: number;
        /**
         * @description maximum retransmit timeout in milliseconds
         */
        maxRetransmitTimeoutMs?: number;
        /**
         * @description initial retransmit timeout in milliseconds
         */
        initialRetransmitTimeoutMs?: number;
        /**
         * @description maximum number of retransmit attempts
         */
        maxRetransmitAttempts?: number;
        /**
         * @description heartbeat interval in milliseconds
         */
        heartbeatIntervalMs?: number;
    };

    /**
     * @description Options for rtc.startServer.
     *
     *  `credentials` maps a TURN username to its password; when it is unset the
     *  server accepts no allocation. The remaining fields tune the embedded
     *  STUN/TURN server and keep the library default when they are not given.
     *
     *  Example 1 — the standard port with one TURN credential:
     *  ```JavaScript
     *  // requires: network
     *  const rtc = require('rtc');
     *
     *  rtc.startServer({
     *      credentials: { user: 'secret' },
     *      maxAllocations: 64,
     *      maxPeers: 64,
     *      port: 3478
     *  });
     *  ```
     *
     *  Example 2 — a relay range on the loopback address:
     *  ```JavaScript
     *  // requires: long-running
     *  const rtc = require('rtc');
     *
     *  rtc.startServer({
     *      bindAddress: '127.0.0.1',
     *      port: 0,
     *      relayPortRangeBegin: 49152,
     *      relayPortRangeEnd: 49200
     *  });
     *  ```
     *
     */
    type RTCServerOptions = {
        /**
         * @description object of 'username': 'password' pairs accepted by TURN
         */
        credentials?: FIBJS.StringMap;
        /**
         * @description maximum number of TURN allocations, 0 for the library default
         * @default 0
         */
        maxAllocations?: number;
        /**
         * @description maximum number of peers, 0 for the library default
         * @default 0
         */
        maxPeers?: number;
        /**
         * @description local address to bind, any by default
         */
        bindAddress?: string;
        /**
         * @description listening port, 3478 by default
         * @default 3478
         */
        port?: number;
        /**
         * @description first port of the TURN relay range, 0 for the library default
         * @default 0
         */
        relayPortRangeBegin?: number;
        /**
         * @description last port of the TURN relay range, 0 for the library default
         * @default 0
         */
        relayPortRangeEnd?: number;
    };

    /**
     * @description The plain-object form of a WebRTC session description
     *
     *  The shape the RTCPeerConnection produces: `createOffer` and `createAnswer`
     *  resolve with it, `localDescription` and `remoteDescription` hold it and the
     *  `localdescription` event carries it. `type` names the kind of description,
     *  `sdp` is the generated session description, and `usernameFragment` is present
     *  when the description carries an ICE ufrag. The object can be passed back to
     *  `setLocalDescription` and `setRemoteDescription` as is.
     *
     *  Example 1 — read the offer a fresh connection produces:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  pc.createDataChannel('chat');
     *
     *  pc.createOffer().then((offer) => {
     *      console.log(offer.type); // offer
     *      console.log(offer.sdp.split('\r\n')[0]); // v=0
     *      console.log(typeof offer.usernameFragment); // string
     *      pc.close();
     *  });
     *  ```
     *
     *  Example 2 — the local description has the same shape once applied:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *
     *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *  pc.createDataChannel('chat');
     *
     *  pc.createOffer()
     *      .then((offer) => pc.setLocalDescription(offer).then(() => offer))
     *      .then((offer) => {
     *          console.log(pc.localDescription.type === offer.type); // true
     *          console.log(pc.localDescription.sdp === offer.sdp); // true
     *          pc.close();
     *      });
     *  ```
     *
     */
    type RTCSessionDescriptionInfo = {
        /**
         * @description offer, answer, pranswer, rollback, or an unknown type
         */
        type: string;
        /**
         * @description the SDP text of the description
         */
        sdp: string;
        /**
         * @description the ICE ufrag, present when the description carries one
         * @default ""
         */
        usernameFragment?: string;
    };

    /**
     * @description Initialization dictionary of RTCSessionDescription.
     *
     *  `type` is required: it names the kind of description. `sdp` is optional and
     *  defaults to an empty string, the value a rollback description needs. The
     *  RTCSessionDescription constructor reads both fields; unknown keys such as
     *  `usernameFragment` are ignored.
     *
     *  This is also the plain-object form `RTCPeerConnection.setLocalDescription`
     *  and `RTCPeerConnection.setRemoteDescription` accept next to an
     *  `RTCSessionDescription` instance, which is why the objects produced by
     *  `createOffer`, `createAnswer` and `localDescription` can be passed back
     * directly.
     *
     *  Example 1 — create an offer description:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *  const desc = new rtc.RTCSessionDescription({ type: 'offer', sdp: 'v=0\r\n' });
     *  console.log(desc.type); // offer
     *  ```
     *  Example 2 — a rollback carries no sdp:
     *  ```JavaScript
     *  const rtc = require('rtc');
     *  const desc = new rtc.RTCSessionDescription({ type: 'rollback' });
     *  console.log(desc.type); // rollback
     *  ```
     *
     */
    type RTCSessionDescriptionInit = {
        /**
         * @description offer, answer, pranswer, rollback, or an unknown type
         */
        type: string;
        /**
         * @description SDP text, empty by default
         * @default ""
         */
        sdp?: string;
    };

    /**
     * @description Options for fs.readFile.
     *
     *      `encoding` empty returns a Buffer; `flag` is the open mode used when the
     *      first argument is a path (the descriptor form ignores it). Passing the
     *      record is equivalent to the positional options object.
     *
     */
    type ReadFileOptions = {
        /**
         * @description codec used to decode the file; empty returns a Buffer
         * @default ""
         */
        encoding?: string;
        /**
         * @description open mode used when the first argument is a path
         * @default "r"
         */
        flag?: string;
    };

    /**
     * @description Options of fs.readdir.
     *
     *      A plain string is the shorthand for `{ encoding }`. `withFileTypes`
     *      returns DirEntry objects instead of names and is read by truthiness;
     *      `recursive` lists the content of subdirectories as paths relative to the
     *      queried directory and is a real boolean. `encoding: 'buffer'` returns
     *      Buffers and cannot be combined with `withFileTypes`.
     *
     *      Example 1 — list names and inspect the entry types:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readdir-'));
     *      fs.writeFile(path.join(dir, 'a.txt'), 'x');
     *      fs.mkdir(path.join(dir, 'sub'));
     *
     *      const entries = fs.readdirSync(dir, { withFileTypes: true });
     *      console.log(entries.map((entry) => entry.name).sort().join(',')); // a.txt,sub
     *      console.log(entries.find((entry) => entry.name === 'sub').isDirectory()); // true
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      Example 2 — include the content of subdirectories:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readdir-'));
     *      fs.mkdir(path.join(dir, 'sub'));
     *      fs.writeFile(path.join(dir, 'sub', 'b.txt'), 'x');
     *
     *      console.log(fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort().join(',')); // sub,sub/b.txt
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     */
    type ReaddirOptions = {
        /**
         * @description list the content of subdirectories as relative paths, default false
         */
        recursive?: boolean;
        /**
         * @description return DirEntry objects instead of names, read by truthiness; default false
         */
        withFileTypes?: boolean | number | string;
        /**
         * @description encoding of the entry names; 'buffer' returns Buffers, default utf8
         * @default "utf8"
         */
        encoding?: string;
    };

    /**
     * @description Compile options for vm.Script.
     *
     *      `cachedData` is a code cache produced by createCachedData(); `type` is a
     *      fibjs extension selecting "script" (default) or "module". The filename and
     *      offsets only affect stack traces; cachedData must come from the same source
     *      text.
     *
     */
    type ScriptOptions = {
        /**
         * @description file name used in stack traces
         * @default "<anonymous>"
         */
        filename?: string;
        /**
         * @description line number offset added to stack traces
         * @default 0
         */
        lineOffset?: number;
        /**
         * @description column number offset added to stack traces
         * @default 0
         */
        columnOffset?: number;
        /**
         * @description code cache produced by createCachedData()
         */
        cachedData?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description compilation type, "script" or "module"
         * @default "script"
         */
        type?: string;
    };

    /**
     * @description Run options for vm.Script.
     *
     *  `timeout` is the run limit in milliseconds; 0 disables the limit. A script
     *  that exceeds the limit throws, while compilation is not affected by it.
     *
     */
    type ScriptRunOptions = {
        /**
         * @description run limit in milliseconds; 0 disables the limit
         * @default 0
         */
        timeout?: number;
    };

    /**
     * @description Options shared by the semver version, range and coercion helpers
     *
     *      `loose` accepts leading zeros in the main version and a prerelease written
     *      without the hyphen (`1.2.3beta`), `includePrerelease` lets a prerelease
     *      version match a range that would otherwise exclude it, and `rtl` makes
     *      `coerce` scan the input from the right. Omitted fields use their default.
     *
     *      Example 1 — enable the loose syntax:
     *      ```JavaScript
     *      const semver = require('semver');
     *
     *      console.log(semver.valid('01.02.03')); // null
     *      console.log(semver.valid('01.02.03', { loose: true })); // 1.2.3
     *      ```
     *      Example 2 — let prereleases match a range:
     *      ```JavaScript
     *      const semver = require('semver');
     *
     *      console.log(semver.satisfies('1.1.0-pre', '1.1.x')); // false
     *      console.log(semver.satisfies('1.1.0-pre', '1.1.x', { includePrerelease: true })); // true
     *      ```
     *
     */
    type SemVerOptions = {
        /**
         * @description accept leading zeros and a prerelease written without the hyphen
         * @default false
         */
        loose?: boolean;
        /**
         * @description let a prerelease version match a range that would otherwise exclude it
         * @default false
         */
        includePrerelease?: boolean;
        /**
         * @description make coerce scan the input from the right
         * @default false
         */
        rtl?: boolean;
    };

    /**
     * @description Parameters of the symmetric key produced by ML-KEM encapsulation
     *
     *  The WebCrypto implementation supports HMAC, AES and HKDF/PBKDF2 shared keys;
     *  `hash` is required for HMAC (for example `SHA-256`) and `length` selects the
     *  HMAC bit length or the AES key size. The record is passed as the
     *  `sharedKeyAlgorithm` argument of `encapsulateKey` and `decapsulateKey`.
     *
     *  Example 1 — derive an HMAC key from an ML-KEM ciphertext:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateKey', 'decapsulateKey']);
     *      const result = await crypto.subtle.encapsulateKey(
     *          { name: 'ML-KEM-768' }, pair.publicKey,
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *      console.log(result.sharedKey.algorithm.name); // HMAC
     *  })();
     *  ```
     *
     *  Example 2 — the same record on the decapsulation side:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  (async () => {
     *      const pair = await crypto.subtle.generateKey(
     *          { name: 'ML-KEM-768' }, true, ['encapsulateKey', 'decapsulateKey']);
     *      const result = await crypto.subtle.encapsulateKey(
     *          { name: 'ML-KEM-768' }, pair.publicKey,
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *      const key = await crypto.subtle.decapsulateKey(
     *          { name: 'ML-KEM-768' }, pair.privateKey, result.ciphertext,
     *          { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *      console.log(key.extractable); // true
     *  })();
     *  ```
     *
     */
    type SharedKeyParams = {
        /**
         * @description The symmetric algorithm name, for example `HMAC`
         */
        name: string;
        /**
         * @description The hash algorithm used by HMAC
         */
        hash?: string;
        /**
         * @description Optional HMAC bit length or AES key size in bits
         */
        length?: number;
    };

    /**
     * @description Default signing/verifying parameters for createSign/createVerify.
     *
     *      They apply when the key is passed as raw key material (KeyObject, Buffer
     *      or string); a KeyOptions-style key argument carries its own values.
     *
     */
    type SignCreateOptions = {
        /**
         * @description signature format for DSA/ECDSA: 'der' or 'ieee-p1363'
         * @default "der"
         */
        dsaEncoding?: string;
        /**
         * @description RSA padding mode, such as RSA_PKCS1_PADDING or RSA_PKCS1_PSS_PADDING
         */
        padding?: number;
        /**
         * @description RSA-PSS salt length; -1 uses the digest size, -2 the maximum
         */
        saltLength?: number;
    };

    /**
     * @description Structured key and signing options for crypto.sign/crypto.verify,
     *      Sign.sign and Verify.verify.
     *
     *      `key` is required. The key-import fields are the same as in KeyOptions.
     *      `dsaEncoding` selects 'der' (default) or 'ieee-p1363' for DSA/ECDSA;
     *      `padding` and `saltLength` select the RSA padding and PSS salt length.
     *
     */
    type SignOptions = {
        /**
         * @description existing KeyObject, raw key bytes, PEM text or a JWK object
         */
        key: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key format, such as 'pem', 'der', 'jwk' or 'raw'
         */
        format?: string;
        /**
         * @description ASN.1 key type, such as 'pkcs1', 'pkcs8' or 'spki'
         */
        type?: string;
        /**
         * @description passphrase used to decrypt or encrypt a PEM key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description codec used to decode a string key or string buffer
         * @default "utf8"
         */
        encoding?: string;
        /**
         * @description curve name for EC key import
         */
        namedCurve?: string;
        /**
         * ! Canonical key type for raw-public/raw-private/raw-seed key input.
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an Ed25519 key to X25519 while importing
         * @default false
         */
        toX25519?: boolean;
        /**
         * @description signature format for DSA/ECDSA: 'der' or 'ieee-p1363'
         * @default "der"
         */
        dsaEncoding?: string;
        /**
         * @description RSA padding mode, such as RSA_PKCS1_PADDING or RSA_PKCS1_PSS_PADDING
         */
        padding?: number;
        /**
         * @description RSA-PSS salt length; -1 uses the digest size, -2 the maximum
         */
        saltLength?: number;
        /**
         * ! Context string for ML-DSA/SLH-DSA signatures (0-255 bytes).
         */
        context?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    /**
     * @description Connection options of `child_process.ssh`.
     *
     *      The record only builds the argument list of the ssh executable; the host
     *      and the command are the other arguments, so creating the template
     *      function never connects anywhere. An empty `user` keeps the user part of
     *      the host string.
     *
     *      Example 1 — an explicit user and port:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const $ = child_process.ssh('example.com', { user: 'root', port: 2222 });
     *      console.log(typeof $); // function
     *      ```
     *
     *      Example 2 — the port defaults to 22:
     *      ```JavaScript
     *      const child_process = require('child_process');
     *
     *      const $ = child_process.ssh('example.com', { user: 'deploy' });
     *      console.log(typeof $); // function
     *      ```
     *
     */
    type SshOptions = {
        /**
         * @description ssh user; empty keeps the user given in the host string
         */
        user?: string;
        /**
         * @description ssh port, default 22
         */
        port?: number;
    };

    /**
     * @description Options of fs.stat, fs.lstat and fs.fstat.
     *
     *      `throwIfNoEntry` only affects the synchronous (non-callback) stat forms:
     *      when it is false a missing path returns undefined instead of throwing.
     *      The asynchronous forms always report the error. `fs.exists`
     *      and `fs.fstat` accept the record and ignore its fields.
     *
     *      Example 1 — stat an existing directory:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-stat-'));
     *      console.log(fs.statSync(dir, { throwIfNoEntry: true }).isDirectory()); // true
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      Example 2 — a missing path returns undefined instead of throwing:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const missing = path.join(os.tmpdir(), 'fibjs-missing-' + Date.now());
     *      console.log(fs.statSync(missing, { throwIfNoEntry: false })); // undefined
     *      ```
     *
     */
    type StatOptions = {
        /**
         * @description return undefined instead of throwing for a missing path (sync forms only), default true
         */
        throwIfNoEntry?: boolean | number | string;
    };

    /**
     * @description One attribute of an X.509 distinguished name.
     *
     *  `name` is the attribute type, written as its short name (`CN`, `O`, `OU`, `C`,
     *  `ST`, `L`, `emailAddress`, ...) or as its numeric OID (`2.5.4.3`); `value` is
     *  the UTF-8 value. The subject of a certificate request or a certificate is
     *  accepted either as a `StringMap` of these pairs or as an array of this record:
     *  the map keeps the property order of the object and writes each name once,
     *  while the array form allows the same attribute type twice (two `OU` entries,
     *  for example) and always follows the array order.
     *
     *  Example 1 — one attribute entry:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
     *  const cert = crypto.generateX509CertificateSync({
     *      subject: [{ name: 'CN', value: 'example.com' }],
     *      publicKey: privateKey,
     *      serialNumber: 1n,
     *      notBefore: new Date(Date.now() - 1000),
     *      notAfter: new Date(Date.now() + 86400000),
     *      signature: { digest: 'sha256', key: privateKey }
     *  });
     *  console.log(cert.subject.includes('CN=example.com')); // true
     *  ```
     *  Example 2 — the same attribute type twice keeps both entries:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
     *  const cert = crypto.generateX509CertificateSync({
     *      subject: [
     *          { name: 'CN', value: 'example.com' },
     *          { name: 'OU', value: 'first' },
     *          { name: 'OU', value: 'second' }
     *      ],
     *      publicKey: privateKey,
     *      serialNumber: 2n,
     *      notBefore: new Date(Date.now() - 1000),
     *      notAfter: new Date(Date.now() + 86400000),
     *      signature: { digest: 'sha256', key: privateKey }
     *  });
     *  console.log(cert.subject); // CN=example.com, OU=first, OU=second
     *  ```
     *
     */
    type SubjectAttribute = {
        /**
         * @description attribute type: a short name such as CN, O, OU, C or a numeric OID
         */
        name: string;
        /**
         * @description UTF-8 value of the attribute
         */
        value: string;
    };

    /**
     * @description Algorithm selector used by SubtleCrypto.supports
     *
     *  `name` is the WebCrypto algorithm name; `hash` and `namedCurve` are optional
     *  parameters used by algorithms that require them. The record is only an input to
     *  `supports`, so it does not create a key or touch key material.
     *
     *  Example 1 — ask about a PQC signing algorithm:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  console.log(crypto.subtle.supports('sign', { name: 'ML-DSA-65' })); // true
     *  ```
     *
     *  Example 2 — the string form is equivalent for a name without parameters:
     *  ```JavaScript
     *  const crypto = require('crypto');
     *
     *  console.log(crypto.subtle.supports('encapsulateBits', 'ML-KEM-768')); // true
     *  ```
     *
     */
    type SupportedAlgorithm = {
        /**
         * @description The WebCrypto algorithm name
         */
        name: string;
        /**
         * @description The hash algorithm, when the algorithm takes one
         */
        hash?: string;
        /**
         * @description The named curve, when the algorithm takes one
         */
        namedCurve?: string;
    };

    /**
     * @description Options for binding a TCP server.
     *
     *      With both fields the server binds `address:port` immediately; with address
     *      only it binds that address with an OS-assigned port (or a unix path when the
     *      address is not an IP literal); with neither it only stores the handler and
     *      listen() must be called.
     *
     */
    type TcpServerOptions = {
        /**
         * @description address or unix socket path to bind
         */
        address?: string;
        /**
         * @description port to bind; absent lets the OS choose
         */
        port?: number;
    };

    /**
     * @description Title bar configuration of a WebView window.
     *
     *  It is either a style name (`"show"`, `"hide"` or `"transparent"`) or this
     *  record; the style decides whether the platform draws the title bar at all and
     *  `height` selects the tall variant of the header bar. Both fields carry their
     *  defaults, so `{}` is the same as omitting the option.
     *
     *  Example 1 — a transparent title bar:
     *  ```JavaScript
     *  // requires: long-running
     *  const gui = require('gui');
     *  const win = gui.open({ titlebar: { style: 'transparent', height: 'tall' } });
     *  win.close();
     *  ```
     *  Example 2 — the string form is the same as style:
     *  ```JavaScript
     *  // requires: long-running
     *  const gui = require('gui');
     *  const win = gui.open({ titlebar: 'hide' });
     *  win.close();
     *  ```
     *
     */
    type TitlebarOptions = {
        /**
         * @description show, hide or transparent; show by default
         * @default "show"
         */
        style?: string;
        /**
         * @description normal or tall; normal by default
         * @default "normal"
         */
        height?: string;
    };

    /**
     * @description Options for the TLS client connect entry points.
     *
     *      `tls.connect` and `http2.connect` accept the client subset of the
     *      `createSecureContext` fields plus the connection target: they build a
     *      client SecureContext and hand the same record to the connector. `host`
     *      defaults to 'localhost', `port` to 0 and `timeout` to 0 (no limit).
     *
     *      The server-only fields are not part of this record: `sessionTimeout`, the
     *      SNI cache configuration and `SNICallback` only apply to a server context.
     *
     *      Example — connect to a local server with a generated certificate:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: [{ name: 'CN', value: 'localhost' }],
     *          publicKey: pk.privateKey,
     *          serialNumber: 1n,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      const server = tls.createServer({ key: pk.privateKey, cert }, (conn) => {
     *          conn.write(conn.read());
     *          conn.close();
     *      });
     *      server.listen(0, '127.0.0.1');
     *
     *      // host is the TCP target and, by default, the verified SNI name; ca trusts the
     *      // self-signed certificate and timeout bounds the connect and handshake attempt
     *      const client = tls.connect({
     *          host: 'localhost',
     *          port: server.address().port,
     *          ca: cert,
     *          timeout: 5000
     *      });
     *      client.write('ping');
     *      console.log(client.read().toString()); // ping
     *
     *      client.close();
     *      server.stop();
     *      ```
     *
     *      Example 2 — configure the protocol range for a public server:
     *      ```JavaScript
     *      // requires: network
     *      const tls = require('tls');
     *
     *      const socket = tls.connect({
     *          host: 'example.com',
     *          port: 443,
     *          minVersion: 'TLSv1.2',
     *          maxVersion: 'TLSv1.3'
     *      });
     *      console.log(socket.getProtocol()); // TLSv1.3
     *      socket.close();
     *      ```
     *
     */
    type TlsConnectOptions = {
        /**
         * @description a ready client context; when set the other TLS fields are ignored
         */
        secureContext?: Class_SecureContext;
        /**
         * @description trusted CAs: PEM, Buffer, X509Certificate or an array of them
         */
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        /**
         * @description certificate chain: PEM, Buffer, X509Certificate or an array of them
         */
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        /**
         * @description private key: KeyObject, PEM, Buffer or a JWK object
         */
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key import format, forwarded to the key importer
         */
        format?: string;
        /**
         * @description key import type, forwarded to the key importer
         */
        type?: string;
        /**
         * @description passphrase of an encrypted private key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description encoding of a PEM key, forwarded to the key importer
         */
        encoding?: string;
        /**
         * @description named curve of a raw key, forwarded to the key importer
         */
        namedCurve?: string;
        /**
         * @description canonical key type for raw-public/raw-private/raw-seed key input
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an X25519 key, forwarded to the key importer
         */
        toX25519?: boolean;
        /**
         * @description ask the peer for a certificate; false disables server verification (default true)
         */
        requestCert?: boolean;
        /**
         * @description fail the handshake when the server certificate does not verify (default true)
         */
        rejectUnverified?: boolean;
        /**
         * @description require a valid server certificate (default true; false installs the accept-all callback)
         */
        rejectUnauthorized?: boolean;
        /**
         * @description treat EOF without close_notify as clean EOF, default false
         */
        allowUnexpectedEOF?: boolean;
        /**
         * @description minimum protocol version
         */
        minVersion?: string;
        /**
         * @description maximum protocol version
         */
        maxVersion?: string;
        /**
         * @description legacy OpenSSL method name
         */
        secureProtocol?: string;
        /**
         * @description colon-separated TLS/ECDH group list, or 'auto' for the default
         */
        ecdhCurve?: string;
        /**
         * @description protocols offered through ALPN
         */
        alpnProtocols?: string[];
        /**
         * @description target host, default 'localhost'; also the default SNI and verified name
         */
        host?: string;
        /**
         * @description SNI and certificate verification name; defaults to host; '' disables SNI and hostname verification
         */
        servername?: string;
        /**
         * @description target port, default 0
         */
        port?: number;
        /**
         * @description connect timeout in milliseconds, default 0; covers TCP connect and TLS handshake; tls.connect keeps it as the socket timeout while http2.connect clears it after the handshake for multiplexed streams
         */
        timeout?: number;
    };

    /**
     * @description Options for `tls.createSecureContext` and the TLS server/socket
     *      constructors.
     *
     *      The certificate and key fields are read by `tls.createSecureContext`:
     *      `ca` and `cert` accept PEM text, a Buffer, an X509Certificate or an array
     *      of those values, while `key` accepts a KeyObject, PEM text, a Buffer or a
     *      JWK object. `format`, `type`, `passphrase`, `encoding`, `namedCurve` and
     *      `toX25519` are forwarded to the key importer.
     *
     *      `address` and `port` are only read by the TLS/HTTPS server constructors; a
     *      missing port keeps the server unbound until `listen()`.
     *
     *      Example — build a secure context:
     *      ```JavaScript
     *      const tls = require('tls');
     *      const crypto = require('crypto');
     *
     *      const pk = crypto.generateKeyPair('ec', { namedCurve: 'secp256r1' });
     *      const cert = crypto.generateX509Certificate({
     *          subject: [{ name: 'CN', value: 'localhost' }],
     *          publicKey: pk.privateKey,
     *          serialNumber: 1n,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 86400000),
     *          signature: { digest: 'sha256', key: pk.privateKey }
     *      });
     *
     *      const ctx = tls.createSecureContext({
     *          key: pk.privateKey,
     *          cert,
     *          minVersion: 'TLSv1.2'
     *      }, true);
     *      console.log(ctx.minVersion); // TLSv1.2
     *      ```
     *
     *      Example 2 — configure the protocol range:
     *      ```JavaScript
     *      const tls = require('tls');
     *
     *      const ctx = tls.createSecureContext({
     *          minVersion: 'TLSv1.2',
     *          maxVersion: 'TLSv1.3'
     *      }, true);
     *      console.log(ctx.minVersion + '..' + ctx.maxVersion); // TLSv1.2..TLSv1.3
     *      ```
     *
     */
    type TlsOptions = {
        /**
         * @description a ready context; when set the other TLS fields are ignored
         */
        secureContext?: Class_SecureContext;
        /**
         * @description trusted CAs: PEM, Buffer, X509Certificate or an array of them
         */
        ca?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        /**
         * @description certificate chain: PEM, Buffer, X509Certificate or an array of them
         */
        cert?: (Class_Buffer | ArrayBufferView | ArrayBufferLike)[] | string[] | Class_X509Certificate[] | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_X509Certificate;
        /**
         * @description private key: KeyObject, PEM, Buffer or a JWK object
         */
        key?: Class_KeyObject | Class_Buffer | ArrayBufferView | ArrayBufferLike | string | FIBJS.Jwk;
        /**
         * @description key import format, forwarded to the key importer
         */
        format?: string;
        /**
         * @description key import type, forwarded to the key importer
         */
        type?: string;
        /**
         * @description passphrase of an encrypted private key
         */
        passphrase?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description encoding of a PEM key, forwarded to the key importer
         */
        encoding?: string;
        /**
         * @description named curve of a raw key, forwarded to the key importer
         */
        namedCurve?: string;
        /**
         * @description canonical key type for raw-public/raw-private/raw-seed key input
         */
        asymmetricKeyType?: string;
        /**
         * @description convert an X25519 key, forwarded to the key importer
         */
        toX25519?: boolean;
        /**
         * @description ask the peer for a certificate; false disables peer verification (default: client true, server false)
         */
        requestCert?: boolean;
        /**
         * @description fail the handshake when the peer certificate does not verify (default true)
         */
        rejectUnverified?: boolean;
        /**
         * @description require a peer certificate and fail when one is missing or invalid (default: client true, server false)
         */
        rejectUnauthorized?: boolean;
        /**
         * @description treat EOF without close_notify as clean EOF, default false
         */
        allowUnexpectedEOF?: boolean;
        /**
         * @description minimum protocol version
         */
        minVersion?: string;
        /**
         * @description maximum protocol version
         */
        maxVersion?: string;
        /**
         * @description legacy OpenSSL method name
         */
        secureProtocol?: string;
        /**
         * @description colon-separated TLS/ECDH group list, or 'auto' for the default; SM2 contexts append curveSM2
         */
        ecdhCurve?: string;
        /**
         * @description session lifetime in seconds, default 7200; negative values are rejected
         */
        sessionTimeout?: number;
        /**
         * @description server-side TLS handshake timeout in milliseconds, default 120000; 0 disables
         */
        handshakeTimeout?: number;
        /**
         * @description protocols offered through ALPN
         */
        alpnProtocols?: string[];
        /**
         * @description server-side SNI callback, called as (servername, callback)
         *
         *      The callback uses an error-first signature: `callback(err, context)` selects the
         *      SecureContext for the name, passes an Error to fail the handshake, or keeps the
         *      default context with an undefined/null context. It may be invoked asynchronously.
         *      With SNICache enabled a successfully resolved context is cached by server name and
         *      the callback only runs on a cache miss; undefined results, errors and results for a
         *      table entry removed during the callback are not cached. With SNICache false the
         *      callback runs for every handshake.
         *
         */
        SNICallback?: (servername: string, callback: (error: Error | null, context: Class_SecureContext | undefined)=>void)=>void;
        /**
         * @description enable the SNI context cache, default true; false resolves on every handshake and keeps no SNI entries
         */
        SNICache?: boolean;
        /**
         * @description number of cached SNI contexts
         */
        SNICacheSize?: number;
        /**
         * @description lifetime of a cached SNI context in seconds
         */
        SNICacheTimeout?: number;
        /**
         * @description idle lifetime of a cached SNI context in seconds
         */
        SNICacheIdleTimeout?: number;
        /**
         * @description listening address of the server constructors
         */
        address?: string;
        /**
         * @description listening port of the server constructors; absent keeps it unbound
         */
        port?: number;
    };

    /**
     * @description Options for `DbConnection.trans`.
     *
     *      `behavior` selects the transaction mode passed to the database engine:
     *      "deferred", "immediate" or "exclusive". When it is not set, the engine
     *      uses its own default.
     *
     *      Example — run a transaction immediately:
     *      ```JavaScript
     *      const db = require('db');
     *
     *      const conn = db.openSQLite(':memory:');
     *      conn.execute('CREATE TABLE t (id INTEGER)');
     *      conn.trans((c) => {
     *          c.execute('INSERT INTO t VALUES (1)');
     *      }, { behavior: 'immediate' });
     *      conn.close();
     *      ```
     *
     *      Example 2 — use a named savepoint with the deferred mode:
     *      ```JavaScript
     *      const db = require('db');
     *
     *      const conn = db.openSQLite(':memory:');
     *      conn.execute('CREATE TABLE t (id INTEGER)');
     *      conn.trans('savepoint_a', (c) => {
     *          c.execute('INSERT INTO t VALUES (1)');
     *      }, { behavior: 'deferred' });
     *      conn.close();
     *      ```
     *
     */
    type TransactionOptions = {
        /**
         * @description transaction behavior: "deferred", "immediate" or "exclusive"
         */
        behavior?: string;
    };

    /**
     * @description Options of gui.createTray.
     *
     *  `icon` is required and is read immediately as a PNG file. `title` is the text
     *  next to the icon and `tooltip` the hover text; both are ignored on Windows.
     *  `menu` accepts a Menu object or a menu template array and is kept by the tray.
     *
     *  Example 1 — an icon only:
     *  ```JavaScript
     *  const options = { icon: '/path/to/icon.png' };
     *  console.log(options.icon); // /path/to/icon.png
     *  ```
     *
     *  Example 2 — an icon, a tooltip and a template menu:
     *  ```JavaScript
     *  const options = {
     *      icon: '/path/to/icon.png',
     *      tooltip: 'fibjs',
     *      menu: [{ label: 'Quit' }]
     *  };
     *  console.log(options.tooltip, options.menu.length); // fibjs 1
     *  ```
     *
     */
    type TrayOptions = {
        /**
         * @description icon file, required; must be a PNG
         */
        icon: string;
        /**
         * @description text next to the icon, not shown on Windows
         */
        title?: string;
        /**
         * @description hover text, not shown on Windows
         */
        tooltip?: string;
        /**
         * @description a Menu object or a menu template array
         */
        menu?: any;
    };

    /**
     * @description Options for `os.userInfo`.
     *
     *      `encoding` selects how `username`, `homedir` and `shell` are returned:
     *      "buffer" returns Buffer values and any supported text encoding encodes the
     *      strings.
     *
     *      Example — read the strings as UTF-8:
     *      ```JavaScript
     *      const os = require('os');
     *
     *      const user = os.userInfo({ encoding: 'utf8' });
     *      console.log(typeof user.username); // string
     *      ```
     *
     *      Example 2 — read the string fields as Buffers:
     *      ```JavaScript
     *      const os = require('os');
     *
     *      const user = os.userInfo({ encoding: 'buffer' });
     *      console.log(Buffer.isBuffer(user.username)); // true
     *      ```
     *
     */
    type UserInfoOptions = {
        /**
         * @description text encoding of the string fields, default "utf8"
         * @default "utf8"
         */
        encoding?: string;
    };

    /**
     * @description Options for uuid.v1 and uuid.v6.
     *
     *      `msecs` fixes the Unix epoch time, `nsecs` adds nanoseconds (divided by
     *      100), `clockseq` is the 14-bit clock sequence and `node` is a 6-byte node
     *      id.
     *
     */
    type UuidV1Options = {
        /**
         * @description Unix epoch time in milliseconds
         */
        msecs?: number;
        /**
         * @description nanoseconds added to msecs, divided by 100
         */
        nsecs?: number;
        /**
         * @description 14-bit clock sequence
         */
        clockseq?: number;
        /**
         * @description 6-byte node id
         */
        node?: Class_Buffer | ArrayBufferView | ArrayBufferLike | any[];
    };

    /**
     * @description Options for uuid.v4: 16 bytes of random data to use.
     *
     *  When `random` is omitted the generator draws 16 bytes from the CSPRNG;
     *  supplying the bytes makes the output deterministic for a given record.
     *
     */
    type UuidV4Options = {
        /**
         * @description 16 bytes of random data to use
         */
        random?: Class_Buffer | ArrayBufferView | ArrayBufferLike | any[];
    };

    /**
     * @description Options for uuid.v7: the Unix epoch milliseconds to embed.
     *
     *  When `msecs` is omitted the current time is used; the value fills the
     *  timestamp part of the generated UUID.
     *
     */
    type UuidV7Options = {
        /**
         * @description Unix epoch milliseconds to embed
         */
        msecs?: number;
    };

    /**
     * @description Run options of the one-shot `vm.runIn*` helpers.
     *
     *  The helpers compile the source text and run it in one call, so the object
     *  carries both the compile options of `vm.Script` and the run limit: `filename`,
     *  `lineOffset` and `columnOffset` shape the reported positions and `timeout`
     *  limits the execution time. A string is the shorthand for `{ filename }`.
     *
     *  Example 1 — report the script under its own file name:
     *  ```JavaScript
     *  const vm = require('vm');
     *  const context = vm.createContext({ count: 2 });
     * console.log(vm.runInContext('count * 2', context, { filename: 'scale.js' })); // 4
     *  ```
     *  Example 2 — limit the execution time:
     *  ```JavaScript
     *  const vm = require('vm');
     *  console.log(vm.runInThisContext('1 + 1', { timeout: 1000 })); // 2
     *  ```
     *
     */
    type VmRunOptions = {
        /**
         * @description file name used in error stacks, "<anonymous>" by default
         * @default "<anonymous>"
         */
        filename?: string;
        /**
         * @description number of lines added to the reported positions, 0 by default
         * @default 0
         */
        lineOffset?: number;
        /**
         * @description number of columns added to the reported positions, 0 by default
         * @default 0
         */
        columnOffset?: number;
        /**
         * @description code cache produced by Script.createCachedData()
         */
        cachedData?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        /**
         * @description source type: script or module; script by default
         * @default "script"
         */
        type?: string;
        /**
         * @description run limit in milliseconds, 0 disables the limit
         * @default 0
         */
        timeout?: number;
    };

    /**
     * @description Options of the WASIHost constructor.
     *
     *  `version` is required and selects the import namespace: `'preview1'` (the
     *  default namespace `wasi_snapshot_preview1`) or `'unstable'` (the legacy
     *  `wasi_unstable`). `args` is the guest argument vector without
     *  the program name, `env` is the guest environment, `preopens` maps guest paths
     *  to host paths, `sockets` lists the TCP listeners exposed as preopened socket
     *  descriptors, and `stdin`/`stdout`/`stderr` select the host descriptors behind
     *  guest 0/1/2.
     *
     *  Example 1 — a preview1 host with one argument:
     *  ```JavaScript
     *  const { WASI } = require('wasi');
     *
     *  const wasi = new WASI({ version: 'preview1', args: ['app'] });
     *  console.log(Object.keys(wasi.getImportObject())[0]); // wasi_snapshot_preview1
     *  ```
     *
     *  Example 2 — the legacy namespace with one environment entry:
     *  ```JavaScript
     *  const { WASI } = require('wasi');
     *
     *  const wasi = new WASI({ version: 'unstable', env: { LANG: 'C' } });
     *  console.log(Object.keys(wasi.getImportObject())[0]); // wasi_unstable
     *  ```
     *
     */
    type WASIHostOptions = {
        /**
         * @description import namespace selector, 'preview1' or 'unstable'
         */
        version: string;
        /**
         * @description guest argument vector without the program name
         */
        args?: any[];
        /**
         * @description guest environment map; undefined values are dropped and other values are stringified
         */
        env?: FIBJS.ValueMap;
        /**
         * @description map from guest path to host path
         */
        preopens?: FIBJS.StringMap;
        /**
         * @description TCP listeners exposed as preopened socket descriptors
         */
        sockets?: FIBJS.WASISocketOption[];
        /**
         * @description host descriptor behind guest stdin, 0 by default
         * @default 0
         */
        stdin?: number;
        /**
         * @description host descriptor behind guest stdout, 1 by default
         * @default 1
         */
        stdout?: number;
        /**
         * @description host descriptor behind guest stderr, 2 by default
         * @default 2
         */
        stderr?: number;
        /**
         * @description return the guest exit code from start() instead of exiting
         * @default true
         */
        returnOnExit?: boolean;
    };

    /**
     * @description One TCP listener exposed by WASIHost as a preopened socket.
     *
     *  `port` is required and must be between 0 and 65535; `address` defaults to
     *  `'127.0.0.1'`. The listener is created during construction, so a port that
     *  cannot be bound reports `ERR_WASI_SOCKET`.
     *
     *  Example 1 — a listener on the default loopback address:
     *  ```JavaScript
     *  const options = { port: 8080 };
     *  console.log(options.port); // 8080
     *  ```
     *
     *  Example 2 — a listener on every interface:
     *  ```JavaScript
     *  const options = { address: '0.0.0.0', port: 80 };
     *  console.log(options.address, options.port); // 0.0.0.0 80
     *  ```
     *
     */
    type WASISocketOption = {
        /**
         * @description local address to bind, '127.0.0.1' by default
         * @default "127.0.0.1"
         */
        address?: string;
        /**
         * @description TCP port to listen on, between 0 and 65535
         */
        port: number;
    };

    /**
     * @description Options shared by the fs.watchFile overloads.
     *
     *  `persistent` keeps the process alive while the watcher is active, `bigint`
     *  changes the Stats fields to BigInt, and `interval` is the polling period in
     *  milliseconds.
     *
     */
    type WatchFileOptions = {
        /**
         * @description keep the process alive while the watcher is active
         * @default true
         */
        persistent?: boolean;
        /**
         * @description report timestamps and sizes as BigInt
         * @default false
         */
        bigint?: boolean;
        /**
         * @description polling interval in milliseconds
         * @default 5007
         */
        interval?: number;
    };

    /**
     * @description Options shared by the fs.watch overloads.
     *
     *  `recursive` watches subdirectories where the platform supports it, `encoding`
     *  decodes the reported file names, and `persistent` keeps the process alive while
     *  the watcher is active.
     *
     */
    type WatchOptions = {
        /**
         * @description keep the process alive while the watcher is active
         * @default true
         */
        persistent?: boolean;
        /**
         * @description watch subdirectories recursively
         * @default false
         */
        recursive?: boolean;
        /**
         * @description codec used to decode file names
         * @default "utf8"
         */
        encoding?: string;
    };

    /**
     * @description Compatibility record of the legacy `close` event shape of a WebSocket
     *
     *  Runtime WebSocket `close` events are `CloseEvent` instances (a `DOMEvent`
     *  subclass with `target`, `code`, `reason` and `wasClean`); they keep the legacy
     *  `type`/`target`/`code`/`reason` fields documented here. This structure is kept
     *  for existing type references and documentation only.
     *
     *  The listener receives the fibjs event object: `code` is the close code
     *  reported by the peer (1000 or 3000-4999) or 1006 when the connection was lost
     *  without a closing handshake, and `reason` is the close reason, or
     *  "Abnormal Closure" for the lost-connection case. `reason` is absent when the
     *  peer closed with an empty reason.
     *
     *  Example 1 — a normal close carries the peer code and reason:
     *  ```JavaScript
     *  const ev = { type: 'close', code: 1000, reason: 'done' };
     *
     *  console.log(ev.code, ev.reason); // 1000 done
     *  ```
     *  Example 2 — a lost connection reports 1006:
     *  ```JavaScript
     *  const ev = { type: 'close', code: 1006, reason: 'Abnormal Closure' };
     *
     *  console.log(ev.code === 1006); // true
     *  ```
     *
     */
    type WebSocketCloseEvent = {
        /**
         * @description the event name, always `close`
         */
        type: string;
        /**
         * @description the socket that fired the event
         */
        target: Class_WebSocket;
        /**
         * @description the close code reported by the peer, 1006 for a lost connection
         */
        code: number;
        /**
         * @description the close reason; absent when the peer sent none
         * @default ""
         */
        reason?: string;
    };

    /**
     * @description Compatibility record of the legacy `error` event shape of a WebSocket
     *
     *  Runtime WebSocket `error` events are `ErrorEvent` instances (a `DOMEvent`
     *  subclass with the standard `message`/`error` fields); they keep the legacy
     *  `code`/`reason`/`errno`/`syscall`/`hostname` extension fields documented here.
     *  This structure is kept for existing type references and documentation only.
     *
     *  `code` is the protocol or transport error code: a number for the WebSocket close
     *  codes the protocol layer reports (1001 going away, 1002 protocol error, 1007
     *  invalid payload, 1009 message too big) and the string form of a system error code
     *  when the transport failed. `reason` describes the failure when the protocol layer
     *  supplies one, and a transport failure also carries the system `errno`, the failing
     *  `syscall` and the `hostname` it was talking to.
     *
     *  Example 1 — a protocol failure:
     *  ```JavaScript
     *  const ev = { type: 'error', target: {}, code: 1002, reason: 'protocol error' };
     *
     *  console.log(ev.code, ev.reason); // 1002 protocol error
     *  ```
     *  Example 2 — a transport failure:
     *  ```JavaScript
     *  const ev = { type: 'error', target: {}, code: 'ECONNREFUSED', syscall: 'connect' };
     *
     *  console.log(ev.code, ev.syscall); // ECONNREFUSED connect
     *  ```
     *
     */
    type WebSocketErrorEvent = {
        /**
         * @description the event name, "error"
         */
        type: string;
        /**
         * @description the socket that reported the failure
         */
        target: Class_WebSocket;
        /**
         * @description the protocol close code as a number, or the system error code as a
         *      string
         */
        code: string | number;
        /**
         * @description the description of the failure; empty when the layer supplies none
         * @default ""
         */
        reason?: string;
        /**
         * @description the system error number of a transport failure; 0 when not a
         *      system error
         * @default 0
         */
        errno?: number;
        /**
         * @description the failing system call of a transport failure; empty otherwise
         * @default ""
         */
        syscall?: string;
        /**
         * @description the host of a transport failure; empty otherwise
         * @default ""
         */
        hostname?: string;
    };

    /**
     * @description Options for the `new WebSocket(url, options)` constructor.
     *
     *      `protocols` takes precedence over `protocol`. `headers` accepts a Headers
     *      collection or a plain object of extra handshake headers, and `httpClient`
     *      selects the client that performs the handshake (the global client by
     *      default). `maxPayload` is the largest accepted message in bytes.
     *
     *      Example — offer several sub-protocols:
     *      ```JavaScript
     *      const options = {
     *          protocols: ['json', 'text'],
     *          perMessageDeflate: true
     *      };
     *      console.log(options.protocols.join(',')); // json,text
     *      ```
     *
     *      Example 2 — add a handshake header:
     *      ```JavaScript
     *      const options = {
     *          origin: 'https://example.com',
     *          headers: { 'X-Token': 'abc' }
     *      };
     *      console.log(options.headers['X-Token']); // abc
     *      ```
     *
     */
    type WebSocketOptions = {
        /**
         * @description one sub-protocol, ignored when protocols is present
         */
        protocol?: string;
        /**
         * @description sub-protocols offered to the server, takes precedence over protocol
         */
        protocols?: string[];
        /**
         * @description value of the Origin handshake header
         */
        origin?: string;
        /**
         * @description request permessage-deflate compression
         */
        perMessageDeflate?: boolean;
        /**
         * @description maximum accepted message size in bytes
         */
        maxPayload?: number;
        /**
         * @description HttpClient used for the handshake
         */
        httpClient?: Class_HttpClient;
        /**
         * @description extra handshake headers
         */
        headers?: Class_Headers | FIBJS.HeaderMap;
    };

    /**
     * @description Options for `WebSocket.upgrade(options, accept)`.
     *
     *      `protocols` takes precedence over `protocol`. `maxPayload` bounds incoming
     *      messages; a larger message fails the connection with close code 1009.
     *
     *      Example — accept one of two sub-protocols:
     *      ```JavaScript
     *      const options = {
     *          protocols: ['json', 'text'],
     *          perMessageDeflate: true
     *      };
     *      console.log(options.protocols[0]); // json
     *      ```
     *
     *      Example 2 — lower the inbound payload cap:
     *      ```JavaScript
     *      const options = { maxPayload: 1024 * 1024 };
     *      console.log(options.maxPayload); // 1048576
     *      ```
     *
     */
    type WebSocketUpgradeOptions = {
        /**
         * @description one accepted sub-protocol, ignored when protocols is present
         */
        protocol?: string;
        /**
         * @description accepted sub-protocols, takes precedence over protocol
         */
        protocols?: string[];
        /**
         * @description accept permessage-deflate compression
         */
        perMessageDeflate?: boolean;
        /**
         * @description maximum accepted message size in bytes
         */
        maxPayload?: number;
    };

    /**
     * @description The bare event object of the WebView window state events
     *
     *  `show`, `hide`, `minimize`, `maximize`, `restore`, `enter-fullscreen`,
     *  `leave-fullscreen`, `focus` and `blur` carry only the fibjs event object: `type` is
     *  the event name and `target` is the WebView whose state changed. No payload field
     *  is attached; read `state` and the window geometry properties on the WebView.
     *
     *  Example 1 — follow the window state transitions:
     *  ```JavaScript
     *  const ev = { type: 'maximize', target: { state: 'maximized' } };
     *
     *  console.log(ev.type, ev.target.state); // maximize maximized
     *  ```
     *  Example 2 — focus and blur share the shape:
     *  ```JavaScript
     *  const ev = { type: 'blur', target: { state: 'normal' } };
     *
     *  console.log(ev.type); // blur
     *  ```
     *
     */
    type WebViewEvent = {
        /**
         * @description the event name, such as "focus", "minimize" or "show"
         */
        type: string;
        /**
         * @description the window whose state changed
         */
        target: Class_WebView;
    };

    /**
     * @description The event object of the `loading` and `load` events of a WebView
     *
     *  `type` is `"loading"` or `"load"` and `url` is the URL of the navigation: the
     *  requested one when loading started, the loaded one once the main document
     *  finished. Pair the two events to bracket a navigation for progress UI; the
     *  navigation members block until `load` fired and do not need a listener.
     *
     *  Example 1 — the URL being loaded:
     *  ```JavaScript
     *  const ev = { type: 'loading', target: {}, url: 'https://example.com/' };
     *
     *  console.log(ev.url); // https://example.com/
     *  ```
     *  Example 2 — the same field once the document loaded:
     *  ```JavaScript
     *  const ev = { type: 'load', target: {}, url: 'https://example.com/' };
     *
     *  console.log(ev.type, ev.url); // load https://example.com/
     *  ```
     *
     */
    type WebViewLoadEvent = {
        /**
         * @description the event name, "loading" or "load"
         */
        type: string;
        /**
         * @description the window that navigated
         */
        target: Class_WebView;
        /**
         * @description the URL of the navigation
         */
        url: string;
    };

    /**
     * @description The event object of the `load-failed` event of a WebView
     *
     *  `url` is the URL that was requested and `message` describes the failure as the
     *  rendering engine reported it: an unreachable host, a refused connection, a
     *  certificate error or a URL the engine cannot handle. The navigation members throw
     *  the same failure instead of returning, so a listener is only needed when the
     *  navigation was started by the page.
     *
     *  Example 1 — a refused connection:
     *  ```JavaScript
     *  const ev = { type: 'load-failed', target: {}, url: 'http://127.0.0.1:1/',
     *      message: 'connection refused' };
     *
     *  console.log(ev.url, ev.message); // http://127.0.0.1:1/ connection refused
     *  ```
     *  Example 2 — report the failure and close the window:
     *  ```JavaScript
     *  const ev = { type: 'load-failed', target: {}, url: 'https://example.invalid/',
     *      message: 'Name or service not known' };
     *
     *  console.log(`${ev.url}: ${ev.message}`);
     *  ```
     *
     */
    type WebViewLoadFailedEvent = {
        /**
         * @description the event name, "load-failed"
         */
        type: string;
        /**
         * @description the window that failed to navigate
         */
        target: Class_WebView;
        /**
         * @description the URL that was requested
         */
        url: string;
        /**
         * @description the failure description reported by the engine
         */
        message: string;
    };

    /**
     * @description The event object of the `message` event of a WebView
     *
     *  `data` is the string the page sent through its `window.postMessage` bridge; the
     *  page side is rewired by the injected bridge, so JSON-encode structured data there
     *  and decode it here. The host-to-page direction is `postMessage` on the WebView.
     *
     *  Example 1 — read the received string:
     *  ```JavaScript
     *  const ev = { type: 'message', target: {}, data: '{"ready":true}' };
     *
     *  console.log(JSON.parse(ev.data).ready); // true
     *  ```
     *  Example 2 — the payload is always a string:
     *  ```JavaScript
     *  const ev = { type: 'message', target: {}, data: 'ping' };
     *
     *  console.log(ev.data); // ping
     *  ```
     *
     */
    type WebViewMessageEvent = {
        /**
         * @description the event name, "message"
         */
        type: string;
        /**
         * @description the window that received the message
         */
        target: Class_WebView;
        /**
         * @description the received string, as posted by the page
         */
        data: string;
    };

    /**
     * @description The event object of the `move` event of a WebView
     *
     *  `left` and `top` are the new top-left corner of the window in screen coordinates.
     *  The event fires for a user drag and for a programmatic `setPosition`, and the
     *  values are read from the platform window after it moved.
     *
     *  Example 1 — follow the window position:
     *  ```JavaScript
     *  const ev = { type: 'move', target: {}, left: 120, top: 80 };
     *
     *  console.log(ev.left, ev.top); // 120 80
     *  ```
     *  Example 2 — the values are screen coordinates, not page offsets:
     *  ```JavaScript
     *  const ev = { type: 'move', target: {}, left: 0, top: 0 };
     *
     *  console.log(ev.left === 0 && ev.top === 0); // true
     *  ```
     *
     */
    type WebViewMoveEvent = {
        /**
         * @description the event name, "move"
         */
        type: string;
        /**
         * @description the window that moved
         */
        target: Class_WebView;
        /**
         * @description the new left edge in screen coordinates
         */
        left: number;
        /**
         * @description the new top edge in screen coordinates
         */
        top: number;
    };

    /**
     * @description Options of a WebView window opened by `gui.open` and `gui.openFile`.
     *
     *  Every field is optional and carries its documented default, so `{}` opens a
     *  default window. The initial content comes from the `url` argument, from the
     *  `file` argument of `gui.openFile`, or from the `url`/`file` fields when
     *  `gui.open(options)` is used.
     *
     *  The window position is centered and the size is decided by the platform when
     *  `left`/`top` and `width`/`height` are omitted. `menu` accepts a Menu object or
     *  a menu template array (see MenuItemOptions); the `on*` fields are shortcuts
     *  for the matching events of the returned WebView, and `app` is exposed to the
     *  page as `window.app`.
     *
     *  Example 1 — a hidden window of a fixed size:
     *  ```JavaScript
     *  // requires: long-running
     *  const gui = require('gui');
     *  const win = gui.open({ width: 320, height: 200, visible: false });
     *  console.log(win.isVisible()); // false
     *  win.close();
     *  ```
     *  Example 2 — a window with a menu and a load handler:
     *  ```JavaScript
     *  // requires: long-running
     *  const gui = require('gui');
     *  const win = gui.open({
     *      width: 640,
     *      menu: [{ label: 'Close', onclick: () => win.close() }],
     *      onload: () => console.log(win.getUrl())
     *  });
     *  win.close();
     *  ```
     *
     */
    type WebViewOptions = {
        /**
         * @description initial page of the options-only form, about:blank by default
         */
        url?: string;
        /**
         * @description local file or archive.zip$/dir/page.html; wins over url in the options-only form
         */
        file?: string;
        /**
         * @description window icon, a PNG path read when the window is created
         */
        icon?: string;
        /**
         * @description window left edge in pixels, centered when omitted
         */
        left?: number;
        /**
         * @description window top edge in pixels, centered when omitted
         */
        top?: number;
        /**
         * @description window width in pixels, decided by the platform when omitted
         */
        width?: number;
        /**
         * @description window height in pixels, decided by the platform when omitted
         */
        height?: number;
        /**
         * @description whether the window is shown when it is created; true by default
         * @default true
         */
        visible?: boolean;
        /**
         * @description hide instead of closing when the close button is used; false by default
         * @default false
         */
        hideOnClose?: boolean;
        /**
         * @description minimum width, 0 means no limit
         * @default 0
         */
        minWidth?: number;
        /**
         * @description minimum height, 0 means no limit
         * @default 0
         */
        minHeight?: number;
        /**
         * @description maximum width, unset means no limit
         */
        maxWidth?: number;
        /**
         * @description maximum height, unset means no limit
         */
        maxHeight?: number;
        /**
         * @description whether the platform draws the window frame; true by default
         * @default true
         */
        frame?: boolean;
        /**
         * @description title bar style name or a TitlebarOptions record; show by default
         */
        titlebar?: string | FIBJS.TitlebarOptions;
        /**
         * @description whether the user can resize the window; true by default
         * @default true
         */
        resizable?: boolean;
        /**
         * @description whether the window starts fullscreen; false by default
         * @default false
         */
        fullscreen?: boolean;
        /**
         * @description whether the window starts maximized; false by default
         * @default false
         */
        maximize?: boolean;
        /**
         * @description a Menu object or a menu template array
         */
        menu?: Class_Menu;
        /**
         * @description object exposed as window.app in the page
         */
        app?: FIBJS.GeneralObject;
        /**
         * @description whether the developer tools are enabled; false by default
         * @default false
         */
        devtools?: boolean;
        /**
         * @description shortcut for the `loading` event, which carries a WebViewLoadEvent
         */
        onloading?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        /**
         * @description shortcut for the `load` event, which carries a WebViewLoadEvent
         */
        onload?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        /**
         * @description shortcut for the `close` event, which carries no argument
         */
        onclose?: ()=>void;
        /**
         * @description shortcut for the `move` event, which carries a WebViewMoveEvent
         */
        onmove?: (ev: {
            type: string;
            target: Class_WebView;
            left: number;
            top: number;
        })=>void;
        /**
         * @description shortcut for the `resize` event, which carries a WebViewResizeEvent
         */
        onresize?: (ev: {
            type: string;
            target: Class_WebView;
            width: number;
            height: number;
        })=>void;
        /**
         * @description shortcut for the `focus` event, which carries a WebViewEvent
         */
        onfocus?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        /**
         * @description shortcut for the `blur` event, which carries a WebViewEvent
         */
        onblur?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        /**
         * @description shortcut for the `message` event, which carries a WebViewMessageEvent
         */
        onmessage?: (ev: {
            type: string;
            target: Class_WebView;
            data: string;
        })=>void;
    };

    /**
     * @description The event object of the `resize` event of a WebView
     *
     *  `width` and `height` are the new size of the window in window pixels; the page is
     *  resized together with the window. The event fires whether the resize came from the
     *  user, the window manager or a programmatic `setSize`.
     *
     *  Example 1 — follow the window size:
     *  ```JavaScript
     *  const ev = { type: 'resize', target: {}, width: 640, height: 400 };
     *
     *  console.log(ev.width, ev.height); // 640 400
     *  ```
     *  Example 2 — the window keeps its content ratio in a layout handler:
     *  ```JavaScript
     *  const ev = { type: 'resize', target: {}, width: 320, height: 200 };
     *
     *  console.log(ev.width / ev.height); // 1.6
     *  ```
     *
     */
    type WebViewResizeEvent = {
        /**
         * @description the event name, "resize"
         */
        type: string;
        /**
         * @description the window that was resized
         */
        target: Class_WebView;
        /**
         * @description the new width in window pixels
         */
        width: number;
        /**
         * @description the new height in window pixels
         */
        height: number;
    };

    /**
     * @description Window geometry accepted by WebView.setBounds
     *
     *  The record carries the four values of a window rectangle in logical pixels,
     *  the same units returned by getBounds/getPosition/getSize. A value that the
     *  window manager refuses is ignored by the platform; read getBounds back to see
     *  the applied rectangle.
     *
     *  Example 1 — move and resize in one call:
     *  ```JavaScript
     *  // requires: long-running
     *  const gui = require('gui');
     *  const win = gui.open({ width: 320, height: 200 });
     *  win.setBounds({ x: 120, y: 80, width: 640, height: 400 });
     *  win.close();
     *  ```
     *
     *  Example 2 — change only one axis and read the applied rectangle back:
     *  ```JavaScript
     *  // requires: long-running
     *  const gui = require('gui');
     *  const win = gui.open({ width: 320, height: 200 });
     *
     *  win.setBounds({ x: 40 });          // only the x position, size unchanged
     *  console.log(win.getBounds());      // { x: 40, y: ..., width: 320, height: 200 }
     *
     *  win.close();
     *  ```
     *
     */
    type WindowBounds = {
        /**
         * @description x coordinate of the top-left corner
         */
        x?: number;
        /**
         * @description y coordinate of the top-left corner
         */
        y?: number;
        /**
         * @description window width
         */
        width?: number;
        /**
         * @description window height
         */
        height?: number;
    };

    /**
     * @description One entry of the worker snapshot returned by worker_threads.getWorkers()
     *
     *  The record describes a worker thread without involving it: every field is read
     *  from the runtime's own bookkeeping, so reading a record never waits for the
     *  worker's JavaScript. It answers the questions a diagnostics view needs — which
     *  workers exist, what they are doing, and why one of them has not exited yet —
     *  while the worker is busy, blocked or already tearing down.
     *
     *  The record is a snapshot: it is not updated when the worker changes state, take
     *  a new one to see the current values.
     *
     *  Fields with a specific meaning:
     *
     *  - **threadId**: the same identifier as the global `Worker#threadId` and
     *    `worker_threads.threadId`, so a record can be matched with the handle;
     *  - **parentThreadId**: the thread that constructed the worker, 0 for the main
     *    thread; a worker that creates workers reports its own id, so the records can
     *    be arranged as a tree;
     *  - **age**: milliseconds since the worker was constructed, from the monotonic
     *    clock, so it is a duration and not a timestamp;
     *  - **state**: how far the isolate's teardown has progressed: `running` while the
     *    worker executes or waits, `quiescing` once its lifetime ended and the
     *    runtime started to unwind it, `stopping` while its resources are being
     *    cancelled, and `disposed` after V8 was released;
     *  - **disposeBlocked**: why the runtime did not release the worker's V8, empty
     *    when it did. A worker that stays in the list after its lifetime ended has a
     *    reason here, which is the value to investigate (or to ignore, for the addon
     *    gate);
     *  - **activity**: the number of asynchronous transactions that are still in
     *    flight inside the worker, including ones removed from the process lifetime
     *    with `unref()`; it is the counter that blocks the release of the isolate;
     *  - **resources**: the number of objects registered for cancellation, that is
     *    the transactions in flight plus the explicit references the worker holds;
     *  - **waiters**: the number of waits a fiber of the worker is parked on, such as
     *    an event, a semaphore, a condition, a lock, a fiber join or a deadline. A
     *    wait holds no isolate reference, so it is not part of `resources`, but the
     *    teardown still has to complete it;
     *  - **referenced**: whether the worker handle currently keeps the process alive,
     *    the state `ref()` and `unref()` control.
     *
     *  Example 1 — inspect the workers of a process:
     *  ```JavaScript
     *  const { Worker, getWorkers } = require('worker_threads');
     *
     *  const worker = new Worker(
     *      'const { parentPort } = require("worker_threads"); parentPort.on("message", () => {});',
     *      { eval: true });
     *
     *  worker.on('online', () => {
     *      const info = getWorkers().find((item) => item.threadId === worker.threadId);
     *      console.log(info.state, info.referenced, info.activity); // running true 0
     *      worker.terminate();
     *  });
     *  ```
     *
     *  Example 2 — tell a busy worker from a finished one:
     *  ```JavaScript
     *  const { Worker, getWorkers } = require('worker_threads');
     *
     *  const worker = new Worker('const { parentPort } = require("worker_threads"); parentPort.on("message", () => {});', { eval: true });
     *  worker.on('online', () => {
     *      const info = getWorkers().find((item) => item.threadId === worker.threadId);
     *      console.log(info.script.endsWith('[worker eval].js'), info.age >= 0); // true true
     *      worker.terminate();
     *  });
     *  ```
     *
     */
    type WorkerInfo = {
        /**
         * @description The identifier of the worker thread, the same value as its Worker#threadId
         *
         *      The identifier is unique among the workers of the process and stays valid
         *      for the whole life of the worker: it is assigned when the isolate is
         *      created and never reused.
         *
         */
        threadId: number;
        /**
         * @description The identifier of the thread that created the worker, 0 for the main thread
         *
         *      A worker created by another worker reports that worker's id here, so nested
         *      workers can be grouped under their creator. The value follows the same
         *      numbering as `threadId`.
         *
         */
        parentThreadId: number;
        /**
         * @description The script the worker runs, or the generated name of an eval worker
         *
         *      The absolute script path passed to the Worker constructor. A worker created
         *      with `eval: true` reports a generated name made of the working directory and
         *      `[worker eval].js`, because it has no source file.
         *
         */
        script: string;
        /**
         * @description How long the worker has been running, in milliseconds
         *
         *      The value is read from the monotonic clock and measures the time since the
         *      worker was constructed, so it is a duration rather than a timestamp and is
         *      not affected by changes to the system time.
         *
         */
        age: number;
        /**
         * @description The teardown state of the worker: `running`, `quiescing`, `stopping` or `disposed`
         *
         *      `running` covers both executing and waiting for work. The other values
         *      follow a worker whose lifetime ended: the runtime stops accepting new work,
         *      cancels the transactions still in flight and, when that finishes, releases
         *      V8. A worker that stays in `quiescing` or `stopping` is the case to
         *      investigate, and `activity` explains it.
         *
         */
        state: string;
        /**
         * @description Why the runtime kept the worker's V8 isolate, empty when it did not keep it
         *
         *      The teardown releases V8 once the worker's JavaScript has unwound and the
         *      transactions in flight have ended. When a worker stays in the list after
         *      its lifetime ended, this field names the reason the release was refused:
         *      `addon` (the worker loaded a N-API addon and has no per-isolate cleanup
         *      yet), `entered` (a thread still has V8 entered, so Dispose would abort) or
         *      `activity` (transactions are still in flight). Empty means no refusal was
         *      recorded, the normal value for a running worker.
         *
         */
        disposeBlocked: string;
        /**
         * @description The number of asynchronous transactions still in flight inside the worker
         *
         *      A transaction is counted from the moment it is started until its completion
         *      callback ran, so it covers a pending socket read, a timer, a message queue
         *      and the like. Removal from the process lifetime with `unref()` does not
         *      clear the counter: the work is still in flight and the isolate cannot be
         *      released before it ends.
         *
         */
        activity: number;
        /**
         * @description The number of resources registered for cancellation inside the worker
         *
         *      The count includes the transactions of `activity` plus the objects that hold
         *      an explicit reference, for example a started message port or a socket kept
         *      alive with `ref()`. It is the complete set the teardown asks to stop, so a
         *      value that does not drop while the worker exits points at a resource whose
         *      cancellation never completed.
         *
         */
        resources: number;
        /**
         * @description The number of waits a fiber of the worker is parked on
         *
         *      A wait covers the primitive a fiber blocks on: an event, a semaphore, a
         *      condition, a lock, a fiber join or a deadline. Waits hold no isolate
         *      reference, so they are not counted in `resources`, but the teardown still
         *      has to complete them: a worker whose `waiters` does not drop is stuck on a
         *      wait the teardown could not reach.
         *
         */
        waiters: number;
        /**
         * @description Whether the worker handle keeps the process alive
         *
         *      True when the handle contributes to the process lifetime, which is the case
         *      until `unref()` is called and before the worker exits. False means the
         *      worker still runs but the process is free to end without waiting for it.
         *
         */
        referenced: boolean;
    };

    /**
     * @description Options for the Worker constructor.
     *
     *      `workerData` is structured-cloned into the worker; `file_system` and
     *      `safe_buffer` are fibjs extensions controlling the worker isolate.
     *
     */
    type WorkerOptions = {
        /**
         * @description treat the first argument as source text instead of a file name
         * @default false
         */
        eval?: boolean;
        /**
         * @description value structured-cloned into the worker
         */
        workerData?: any;
        /**
         * @description allow the worker to use the file system
         * @default true
         */
        file_system?: boolean;
        /**
         * @description restrict Buffer codecs to native ones
         * @default false
         */
        safe_buffer?: boolean;
    };

    /**
     * @description Options for fs.writeFile.
     *
     *      `encoding` applies to string data; `flag` and `mode` are used when the
     *      first argument is a path (the descriptor form ignores them). Buffer data is
     *      written unchanged and does not use the encoding.
     *
     */
    type WriteFileOptions = {
        /**
         * @description codec used to encode string data
         * @default "utf8"
         */
        encoding?: string;
        /**
         * @description open mode used when the first argument is a path
         * @default "w"
         */
        flag?: string;
        /**
         * @description permission bits used when the file is created
         * @default 0666
         */
        mode?: number;
    };

    /**
     * @description Options for X509Certificate.checkEmail.
     *
     *      `subject` is 'default', 'always' or 'never' and selects whether the
     *      subject CN is consulted when no subjectAltName email entry exists.
     *
     */
    type X509CheckEmailOptions = {
        /**
         * @description "default", "always" or "never"; selects whether the subject CN is consulted
         * @default "default"
         */
        subject?: string;
    };

    /**
     * @description Options for X509Certificate.checkHost.
     *
     *      `subject` selects whether the subject CN is consulted, while `wildcards`,
     *      `partialWildcards`, `multiLabelWildcards` and `singleLabelSubdomains`
     *      control the wildcard matching rules.
     *
     */
    type X509CheckHostOptions = {
        /**
         * @description "default", "always" or "never"; selects whether the subject CN is consulted
         * @default "default"
         */
        subject?: string;
        /**
         * @description allow wildcard matching
         * @default true
         */
        wildcards?: boolean;
        /**
         * @description allow partial wildcards such as w*.example.com
         * @default true
         */
        partialWildcards?: boolean;
        /**
         * @description allow a wildcard to span more than one label
         * @default false
         */
        multiLabelWildcards?: boolean;
        /**
         * @description allow * to match a single label only
         * @default false
         */
        singleLabelSubdomains?: boolean;
    };

    /**
     * @description An extension to add while generating an X.509 certificate.
     *
     *      `type` selects the extension builder; the remaining fields are used by that
     *      builder. Unknown or inapplicable fields are ignored.
     *
     *      Supported types:
     *      - basicConstraints: `ca` and optional `pathLength`;
     *      - keyUsage: `usages` (digitalSignature, contentCommitment, keyEncipherment,
     *        dataEncipherment, keyAgreement, keyCertSign, crlSign, encipherOnly,
     *        decipherOnly);
     *      - extendedKeyUsage: `usages` (serverAuth, clientAuth, codeSigning,
     *        emailProtection, timeStamping, ocspSigning, anyExtendedKeyUsage or an OID);
     *      - subjectAltName: `names` entries with `type` dns/ip/email/uri and `value`;
     *      - subjectKeyIdentifier / authorityKeyIdentifier: `value` `"auto"` derives
     *        the identifier, or a Buffer supplies it explicitly;
     *      - netscapeCertType: `usages` (client, server, email, objsign, reserved,
     *        sslCA, emailCA, objCA) for compatibility with older certificates;
     *      - raw: `oid` plus `value` containing the DER-encoded extension value.
     *
     *  Example 1 — mark a certificate as a CA with a path length:
     *  ```JavaScript
     *  const extension = {
     *      type: 'basicConstraints',
     *      critical: true,
     *      ca: true,
     *      pathLength: 0
     *  };
     *  console.log(extension.ca, extension.pathLength); // true 0
     *  ```
     *
     *  Example 2 — add DNS and IP subject alternative names:
     *  ```JavaScript
     *  const extension = {
     *      type: 'subjectAltName',
     *      names: [
     *          { type: 'dns', value: 'example.com' },
     *          { type: 'ip', value: '127.0.0.1' }
     *      ]
     *  };
     *  console.log(extension.names[0].value, extension.names[1].value);
     *  // example.com 127.0.0.1
     *  ```
     *
     */
    type X509ExtensionOptions = {
        /**
         * @description extension builder: basicConstraints, keyUsage, extendedKeyUsage,
         *      subjectAltName, subjectKeyIdentifier, authorityKeyIdentifier,
         *      netscapeCertType or raw
         */
        type: string;
        /**
         * @description mark the extension critical
         * @default false
         */
        critical?: boolean;
        /**
         * @description basicConstraints CA flag
         */
        ca?: boolean;
        /**
         * @description basicConstraints maximum CA path length; -1 omits it
         * @default -1
         */
        pathLength?: number;
        /**
         * @description key usage or extended key usage names, depending on type
         * @default v8::Array::New(isolate->m_isolate)
         */
        usages?: string[];
        /**
         * @description subjectAltName entries with a type (dns/ip/email/uri) and value
         * @default v8::Array::New(isolate->m_isolate)
         */
        names?: {
            type?: string;
            value?: string;
        }[];
        /**
         * @description OID for the raw extension type
         */
        oid?: string;
        /**
         * @description DER value for raw, or the identifier value for the identifier types
         */
        value?: string | Class_Buffer | ArrayBufferView | ArrayBufferLike;
    };

    /**
     * @description Limits used by `xml.parse` and `XmlDocument.load`.
     *
     *      A missing or null limit keeps its default (1000 element depth and
     *      1,000,000 nodes). A non-finite value, zero or a negative value disables
     *      the corresponding limit.
     *
     *      Example — lower the element depth limit:
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const doc = xml.parse('<a><b/></a>', 'text/xml', { maxElementDepth: 10 });
     *      console.log(doc.documentElement.nodeName); // a
     *      ```
     *
     *      Example 2 — parse a document with a node limit:
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const doc = new xml.Document();
     *      doc.load('<a/>', { maxNodeCount: 10 });
     *      console.log(doc.documentElement.nodeName); // a
     *      ```
     *
     */
    type XmlParseOptions = {
        /**
         * @description maximum element nesting depth; a non-number throws TypeError 20004
         */
        maxElementDepth?: number | string | boolean;
        /**
         * @description maximum number of nodes in the document; a non-number throws TypeError 20004
         */
        maxNodeCount?: number | string | boolean;
    };

    /**
     * @description Options shared by the zlib codec constructors and the one-shot zlib functions.
     *
     *      `windowBits` is 0 when absent, which means the format default of the codec
     *      (31 for gzip, 15 for zlib, -15 for raw deflate). The one-shot functions read
     *      only the keys they use: the compression forms take `level`, `strategy` and
     *      `memLevel`, the decompression forms take `maxOutputLength`; the
     *      `maxOutputLength` field is ignored by the constructors.
     *
     */
    type ZlibOptions = {
        /**
         * @description compression level, -1 for the zlib default
         * @default -1
         */
        level?: number;
        /**
         * @description window size and format selector; 0 uses the codec default
         * @default 0
         */
        windowBits?: number;
        /**
         * @description memory level for the internal compression state
         * @default 8
         */
        memLevel?: number;
        /**
         * @description compression strategy
         * @default 0
         */
        strategy?: number;
        /**
         * @description decompressed output limit in bytes, -1 for no limit
         * @default -1
         */
        maxOutputLength?: number;
    };

    /**
     * @description Options for `zlib.ZstdCompress` and `zlib.ZstdDecompress`.
     *
     *      `level` (default 3) selects the compression level, `windowBits` maps to
     *      the compressor's `ZSTD_c_windowLog` or the decompressor's
     *      `ZSTD_d_windowLogMax`, `strategy` to `ZSTD_c_strategy` and `nbWorkers` to
     *      `ZSTD_c_nbWorkers` (0 keeps the single-threaded path). `pledgedSrcSize`
     *      declares the total input length for the frame header; omitting it writes a
     *      frame without a content size. `params` is an object whose keys are zstd
     *      parameter constants and whose values are set on the context. Other keys are
     *      ignored.
     *
     *      Example — set the compression level:
     *      ```JavaScript
     *      const zlib = require('zlib');
     *      const C = zlib.constants;
     *
     *      const zstd = new zlib.ZstdCompress({ level: 9 });
     *      const packed = zstd._processChunk('hello', C.Z_FINISH);
     *      console.log(new zlib.ZstdDecompress()._processChunk(packed, C.Z_FINISH).toString()); // hello
     *      ```
     *
     *      Example 2 — set a compressor parameter by id:
     *      ```JavaScript
     *      const zlib = require('zlib');
     *      const C = zlib.constants;
     *
     *      const zstd = new zlib.ZstdCompress({
     *          params: { [C.ZSTD_c_checksumFlag]: 1 }
     *      });
     *      const packed = zstd._processChunk('hello', C.Z_FINISH);
     *      console.log(packed.length > 0); // true
     *      ```
     *
     */
    type ZstdOptions = {
        /**
         * @description zstd compression level, default 3; negative values select the fast levels
         * @default 3
         */
        level?: number;
        /**
         * @description compressor `ZSTD_c_windowLog` or decompressor `ZSTD_d_windowLogMax`
         * @default 0
         */
        windowBits?: number;
        /**
         * @description `ZSTD_c_strategy`, -1 lets zstd derive it from the level
         * @default -1
         */
        strategy?: number;
        /**
         * @description `ZSTD_c_nbWorkers`, 0 keeps the single-threaded path
         * @default 0
         */
        nbWorkers?: number;
        /**
         * @description total input length written to the frame header, -1 for unknown
         * @default -1
         */
        pledgedSrcSize?: number;
        /**
         * @description map of zstd parameter constant to an integer value
         */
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

    type BodyInit = Class_Buffer | ArrayBuffer | ArrayBufferView | ArrayBufferLike | string | Class_Blob | Class_FormData | Class_URLSearchParams | ReadableStream<any>;

    type EventListenerOrEventListenerObject = (...args: any[]) => void;

    type HeadersInit = Class_Headers | FIBJS.HeaderMap | (string[])[];

    type HttpAgent = Class_HttpClient | object | false;

    type IOType = 'pipe' | 'ignore' | 'inherit' | 'pty' | 'ipc' | number;

    type LookupFunction = (hostname: string, options: FIBJS.LookupOptions, callback: (err: Error | null, address: string | FIBJS.LookupAddress[], family?: number) => void) => void;

    interface ProcessEnv {
        [key: string]: string | undefined;
    }

    /**
     * @description Returns version information of fibjs and its components
     *
     *      The fields are `fibjs`, `node` (the Node-API version of the bundled
     *      headers), `platform`, `arch`, `date`, `modules` (the module ABI version),
     *      `napi` (the Node-API module version) and `builtins` (the
     *      names of the embedded modules); `vender` carries the bundled library
     *      versions as a dictionary, and the common component versions (`v8`, `uv`,
     *      `openssl`, `zlib`, `icu`, `sqlite`, `unicode`, `expat`, `msgpack`, `pcre2`
     *      and `ev`) are also exposed directly under their conventional names when the
     *      build reports them. `git` appears in release builds, the compiler field
     *      (`clang`/`gcc`/`msvc`) depends on the toolchain, `musl` on the libc and
     *      `debug` on the build type. Optional compatibility fields such as
     *      `electron`, `bun`, `deno`, `chrome`, `nw`, `ares`, `llhttp`, `undici`,
     *      `nghttp2`, `zstd` and `brotli` are declared for consumers that probe them
     *      and remain absent (undefined) when the runtime does not provide them.
     *
     */
    type ProcessVersions = {
        fibjs: string;
        node: string;
        platform: string;
        arch: string;
        date: string;
        modules: string;
        napi: number;
        vender: FIBJS.GeneralObject;
        builtins: string[];
        /**
         * @default ""
         */
        git?: string;
        /**
         * @default ""
         */
        clang?: string;
        /**
         * @default ""
         */
        gcc?: string;
        /**
         * @default ""
         */
        msvc?: string;
        /**
         * @default false
         */
        musl?: boolean;
        /**
         * @default false
         */
        debug?: boolean;
        v8: string;
        uv: string;
        openssl: string;
        zlib: string;
        icu: string;
        sqlite: string;
        unicode: string;
        expat: string;
        msgpack: string;
        pcre2: string;
        ev: string;
        /**
         * @default ""
         */
        electron?: string;
        /**
         * @default ""
         */
        bun?: string;
        /**
         * @default ""
         */
        deno?: string;
        /**
         * @default ""
         */
        chrome?: string;
        /**
         * @default ""
         */
        nw?: string;
        /**
         * @default ""
         */
        ares?: string;
        /**
         * @default ""
         */
        llhttp?: string;
        /**
         * @default ""
         */
        undici?: string;
        /**
         * @default ""
         */
        nghttp2?: string;
        /**
         * @default ""
         */
        zstd?: string;
        /**
         * @default ""
         */
        brotli?: string;
    };

    type Platform = "linux" | "win32" | "darwin" | "freebsd" | "android" | "ios";

}

