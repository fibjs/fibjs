/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/Blob.d.ts" />
/**
 * @description Basic message object: the payload unit shared by the networking stacks
 *
 *  Message is the base class of every payload exchanged by the networking stacks: an HttpRequest or
 *  HttpResponse (through HttpMessage), a WebSocket frame payload (WebSocketMessage) and the objects
 *  processed by mq handlers are all Messages. On its own it is a plain in-memory message: the body
 *  is read and written with read/readAll/write/text/json/pack, routing metadata travels in
 *  value/params, and the data/close/error events of the body stream are forwarded to the message.
 *
 *  Concepts:
 *
 *  - **Buffered and streaming bodies**: a locally built message (write/text/json/pack) buffers its
 *    body in a seekable MemoryStream, so it can be read from the beginning more than once; a
 *    message read from a socket may expose a streaming body that can be consumed only once (a
 *    second consume throws TypeERR_INVALID_STATE "body has already been consumed"). `bodyUsed` reports
 *    whether a consume method ran, `length` is the size of a buffered body (0 for a streaming
 *    one), and `body` is null when the message has no body or the buffered body is empty.
 *  - **Writing**: `write` appends to the buffered body and encodes a string as utf8; `text`,
 *    `json` and `pack` replace the body with the utf8 text, the JSON encoding and the msgpack
 *    encoding of their argument. `end` writes the given data (if any) and marks the message ended.
 *  - **Reading**: `read` reads from the current position of the body and `readAll` rewinds a
 *    buffered body and returns everything; `text`/`json`/`pack`/`bytes`/`arrayBuffer`/`blob`
 *    consume the body and convert it at once. `json` and `pack` implement the JSON and msgpack
 *    formats through the json and msgpack modules; on an HttpMessage they also set or check the
 *    Content-Type header.
 *  - **Encoding**: `setEncoding` hands the encoding to the body stream, so the `data` event
 *    delivers strings instead of Buffers; for the built-in memory-backed bodies `read` keeps
 *    returning a Buffer.
 *  - **Wire format**: `sendTo` and `readFrom` serialize and parse a complete message on a stream.
 *    The base Message does not implement them (they throw 20009); HttpRequest, HttpResponse and
 *    WebSocketMessage override both. `stream` is the buffered stream a message was read from.
 *  - **Routing metadata**: `value` carries the path or route value a handler dispatches on and
 *    `params` the capture groups the router fills for a matched pattern (see mq.Routing); both are
 *    plain data, and writing into `params` from JavaScript is not reflected back.
 *
 *  Obtained from:
 *  - `new mq.Message()` — an empty in-memory message, the form used to build mq payloads;
 *  - `new http.Request()` / `new http.Response()` — HTTP messages (HttpMessage subclasses);
 *  - `new WebSocket.Message(...)` or the `message` event of a WebSocket (WebSocketMessage);
 *  - handler callbacks — mq.invoke, mq.Routing, mq.Chain and HttpServer handlers receive or
 *    produce Message objects;
 *  - `http.getSync(...)`, `http.postSync(...)` and the other client functions return an
 *    HttpResponse, which is also a Message.
 *
 *  Example 1 — write, inspect and read a message:
 *  ```JavaScript
 *  const mq = require('mq');
 *
 *  const msg = new mq.Message();
 *  msg.type = mq.Message.TEXT;
 *  msg.value = '/greeting';
 *  msg.write('hello');
 *  msg.write(' world');
 *
 *  console.log(msg.length); // 11
 *  console.log(msg.readAll().toString()); // hello world
 *  ```
 *
 *  Example 2 — JSON and msgpack payloads:
 *  ```JavaScript
 *  const mq = require('mq');
 *
 *  const jsonMsg = new mq.Message();
 *  jsonMsg.json({ user: 'fibjs', tags: ['fast', 'sync'] });
 *  console.log(jsonMsg.json().tags.length); // 2
 *
 *  const packMsg = new mq.Message();
 *  packMsg.pack({ n: 42 });
 *  console.log(packMsg.pack().n); // 42
 *  ```
 *
 *  Example 3 — a handler receives and fills a message:
 *  ```JavaScript
 *  const mq = require('mq');
 *
 *  const handler = new mq.Handler((msg) => {
 *      console.log(msg.value); // /hello
 *      msg.type = mq.Message.TEXT;
 *      msg.write('handled');
 *  });
 *
 *  const msg = new mq.Message();
 *  msg.value = '/hello';
 *  mq.invoke(handler, msg);
 *  console.log(msg.readAll().toString()); // handled
 *  ```
 *
 *  Notes:
 *
 *  - The Message constructor is public and usable, but `clone`/`sendTo`/`readFrom`/`stream` are
 *    only implemented by the concrete subclasses and throw 20009 here; use HttpRequest,
 *    HttpResponse or WebSocketMessage when a serializable message is needed. The constructor is
 *    reachable as `mq.Message` (the class is not a global).
 *
 */
declare class Class_Message extends Class_EventEmitter {
    /**
     * @description Message type 1, representing a text type
     *
     *      Set `type` to this value on messages whose payload is text: WebSocketMessage then delivers
     *      `data` as a String, and application handlers can decode the body as text. The default type
     *      of a new message is BINARY.
     *
     */
    static readonly TEXT: 1;

    /**
     * @description Message type 2, representing a binary type
     *
     *      The default type of a new message. The payload is treated as raw bytes; a WebSocketMessage
     *      with this type delivers `data` as a Buffer.
     *
     */
    static readonly BINARY: 2;

    /**
     * @description Message object constructor
     *
     *      Creates an empty in-memory message with type BINARY, an empty value and params, no body and
     *      the end flag unset. The constructor is reachable as `mq.Message` (the class is not a
     *      global); for a serializable message use the concrete subclasses instead.
     *
     */
    constructor();

    /**
     * @description Whether the current message has been sent
     *
     *      The base Message and WebSocketMessage always report false; HttpMessage reports the real
     *      flag, which sendTo and send set when the message was written to a stream.
     *
     */
    readonly sent: boolean;

    /**
     * @description The basic content of the message
     *
     *      A free-form string that carries the value a handler dispatches on: mq.Routing stores the
     *      matched path or the captured value in it, and an HttpRequest mirrors its path. Default is
     *      an empty string.
     *
     */
    value: string;

    /**
     * @description The basic parameters of the message
     *
     *      Holds the capture groups that mq.Routing fills when a pattern with capture groups matches;
     *      the handler receives them here and as extra function arguments. The array is a read view:
     *      writing into it from JavaScript does not change the message.
     *
     */
    readonly params: any[];

    /**
     * @description Message type
     *
     *      TEXT (1) or BINARY (2), BINARY by default; any integer is accepted. WebSocketMessage uses
     *      the value to decide whether `data` is a String or a Buffer, and HttpResponse overrides the
     *      property with the Fetch response type string ('basic', 'cors', 'error').
     *
     */
    type: number;

    /**
     * @description The stream object containing the data part of the message
     *
     *      A buffered body is seekable and can be read from the beginning more than once; assigning a
     *      non-seekable stream makes the body streaming, so it can be consumed only once. The getter
     *      returns null when the message has no body or when the buffered body is empty (size 0).
     *
     */
    body: Class_Stream;

    /**
     * @description Queries whether the body of the message has been consumed
     *
     *      Set by the consuming readers (text, json, pack, bytes, arrayBuffer, blob and, on an
     *      HttpMessage, formData). A buffered body can still be read again after the flag is set; a
     *      streaming body rejects a second consume with TypeERR_INVALID_STATE "body has already been
     *      consumed". read and readAll do not set the flag.
     *
     */
    readonly bodyUsed: boolean;

    /**
     * @description Reads the specified amount of data from the stream; this method is an alias of the corresponding body method
     *
     *      Reads from the current position of the body: a freshly written message is positioned at the
     *      end and returns null until the body is rewound, while a message parsed with readFrom is
     *      rewound and can be read sequentially. Reading a streaming body consumes it. Use readAll to
     *      rewind a buffered body and take everything.
     *      @param bytes the amount of data to read; the default is to read a data block of random size, and the size of the data read depends on the device
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    read(bytes?: number): Class_Buffer;

    read(callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    read(bytes: number, callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    /**
     * @description Reads the specified amount of data from the stream; this method is an alias of the corresponding body method
     *
     *      Reads from the current position of the body: a freshly written message is positioned at the
     *      end and returns null until the body is rewound, while a message parsed with readFrom is
     *      rewound and can be read sequentially. Reading a streaming body consumes it. Use readAll to
     *      rewind a buffered body and take everything.
     *      @param bytes the amount of data to read; the default is to read a data block of random size, and the size of the data read depends on the device
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readSync(bytes?: number): Class_Buffer;

    /**
     * @description Reads the specified amount of data from the stream; this method is an alias of the corresponding body method
     *
     *      Reads from the current position of the body: a freshly written message is positioned at the
     *      end and returns null until the body is rewound, while a message parsed with readFrom is
     *      rewound and can be read sequentially. Reading a streaming body consumes it. Use readAll to
     *      rewind a buffered body and take everything.
     *      @param bytes the amount of data to read; the default is to read a data block of random size, and the size of the data read depends on the device
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAsync(bytes?: number): Promise<Class_Buffer>;

    /**
     * @description Reads all remaining data from the stream; this method is an alias of the corresponding body method
     *
     *      A buffered body is rewound first, so the call returns the whole body even after it was
     *      read; a streaming body is read to the end and returns null on a second call. Returns null
     *      when the message has no body.
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAll(): Class_Buffer;

    readAll(callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    /**
     * @description Reads all remaining data from the stream; this method is an alias of the corresponding body method
     *
     *      A buffered body is rewound first, so the call returns the whole body even after it was
     *      read; a streaming body is read to the end and returns null on a second call. Returns null
     *      when the message has no body.
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAllSync(): Class_Buffer;

    /**
     * @description Reads all remaining data from the stream; this method is an alias of the corresponding body method
     *
     *      A buffered body is rewound first, so the call returns the whole body even after it was
     *      read; a streaming body is read to the end and returns null on a second call. Returns null
     *      when the message has no body.
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAllAsync(): Promise<Class_Buffer>;

    /**
     * @description Sets the encoding of the message body; this method is an alias of the corresponding body method
     *
     *      The encoding is handed to the body stream, so the `data` event then delivers strings
     *      instead of Buffers; for the built-in memory-backed bodies `read` still returns a Buffer. Passing null
     *      or an unsupported encoding throws a TypeError.
     *
     *      Example — the data event decodes after setEncoding:
     *      ```JavaScript
     *      const mq = require('mq');
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const msg = new mq.Message();
     *      const ms = new io.MemoryStream();
     *      ms.write('hello');
     *      ms.rewind();
     *      msg.body = ms;
     *
     *      const chunks = [];
     *      msg.setEncoding('utf8');
     *      msg.on('data', (chunk) => chunks.push(chunk));
     *      msg.resume();
     *      coroutine.sleep(10);
     *
     *      console.log(chunks.length, typeof chunks[0], chunks[0]); // 1 string hello
     *      ```
     *      @param encoding the encoding to use, such as 'utf8', 'ascii', 'hex', etc.
     *      @return returns the current message object
     *
     */
    setEncoding(encoding: string): Class_Message;

    /**
     * @description Writes the given data; this method is an alias of the corresponding body method; a string data is encoded as utf8
     *
     *      Appends to the buffered body, creating an empty one when needed; it does not replace the
     *      existing content and does not mark the message ended. The count returned for a buffered
     *      body is not filled reliably by the current implementation, so use length for the body
     *      size.
     *
     *      Example — write appends and readAll rewinds:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.write('hello');
     *      msg.write(' world');
     *      console.log(msg.length); // 11
     *
     *      msg.body.rewind();
     *      console.log(msg.read(5).toString()); // hello
     *      console.log(msg.readAll().toString()); // hello world (readAll rewinds again)
     *      ```
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike): boolean;

    write(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null, retVal: boolean)=>any): void;

    /**
     * @description Writes the given data; this method is an alias of the corresponding body method; a string data is encoded as utf8
     *
     *      Appends to the buffered body, creating an empty one when needed; it does not replace the
     *      existing content and does not mark the message ended. The count returned for a buffered
     *      body is not filled reliably by the current implementation, so use length for the body
     *      size.
     *
     *      Example — write appends and readAll rewinds:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.write('hello');
     *      msg.write(' world');
     *      console.log(msg.length); // 11
     *
     *      msg.body.rewind();
     *      console.log(msg.read(5).toString()); // hello
     *      console.log(msg.readAll().toString()); // hello world (readAll rewinds again)
     *      ```
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike): boolean;

    /**
     * @description Writes the given data; this method is an alias of the corresponding body method; a string data is encoded as utf8
     *
     *      Appends to the buffered body, creating an empty one when needed; it does not replace the
     *      existing content and does not mark the message ended. The count returned for a buffered
     *      body is not filled reliably by the current implementation, so use length for the body
     *      size.
     *
     *      Example — write appends and readAll rewinds:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.write('hello');
     *      msg.write(' world');
     *      console.log(msg.length); // 11
     *
     *      msg.body.rewind();
     *      console.log(msg.read(5).toString()); // hello
     *      console.log(msg.readAll().toString()); // hello world (readAll rewinds again)
     *      ```
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<boolean>;

    /**
     * @description Writes the given text data
     *
     *      Replaces the body with the utf8 bytes of the string (write appends instead). The method
     *      returns no data; it is the writing counterpart of text() and follows the Fetch Body mixin
     *      shape.
     *      @param data the data to write
     *
     */
    text(data: string): void;

    text(data: string, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Writes the given text data
     *
     *      Replaces the body with the utf8 bytes of the string (write appends instead). The method
     *      returns no data; it is the writing counterpart of text() and follows the Fetch Body mixin
     *      shape.
     *      @param data the data to write
     *
     */
    textSync(data: string): void;

    /**
     * @description Writes the given text data
     *
     *      Replaces the body with the utf8 bytes of the string (write appends instead). The method
     *      returns no data; it is the writing counterpart of text() and follows the Fetch Body mixin
     *      shape.
     *      @param data the data to write
     *
     */
    textAsync(data: string): Promise<void>;

    /**
     * @description Parses the data in the message as text encoding
     *
     *      Decodes the body as utf8 and consumes it (a buffered body is rewound first); an empty or
     *      missing body returns an empty string. A second call on a streaming body throws TypeError
     *      ERR_INVALID_STATE.
     *      @return returns the parsing result
     *
     */
    text(): string;

    text(callback: (err: Error | undefined | null, retVal: string)=>any): void;

    /**
     * @description Parses the data in the message as text encoding
     *
     *      Decodes the body as utf8 and consumes it (a buffered body is rewound first); an empty or
     *      missing body returns an empty string. A second call on a streaming body throws TypeError
     *      ERR_INVALID_STATE.
     *      @return returns the parsing result
     *
     */
    textSync(): string;

    /**
     * @description Parses the data in the message as text encoding
     *
     *      Decodes the body as utf8 and consumes it (a buffered body is rewound first); an empty or
     *      missing body returns an empty string. A second call on a streaming body throws TypeError
     *      ERR_INVALID_STATE.
     *      @return returns the parsing result
     *
     */
    textAsync(): Promise<string>;

    /**
     * @description Returns the data part of the message in binary form
     *
     *      Consumes the body and returns its bytes as an ArrayBuffer; a missing or empty body returns
     *      a zero-length ArrayBuffer. A second call on a streaming body throws TypeERR_INVALID_STATE.
     *      Matches the Fetch Body mixin (MDN Body.arrayBuffer()).
     *      @return returns an ArrayBuffer object containing the data part of the message
     *
     */
    arrayBuffer(): ArrayBuffer;

    arrayBuffer(callback: (err: Error | undefined | null, retVal: ArrayBuffer)=>any): void;

    /**
     * @description Returns the data part of the message in binary form
     *
     *      Consumes the body and returns its bytes as an ArrayBuffer; a missing or empty body returns
     *      a zero-length ArrayBuffer. A second call on a streaming body throws TypeERR_INVALID_STATE.
     *      Matches the Fetch Body mixin (MDN Body.arrayBuffer()).
     *      @return returns an ArrayBuffer object containing the data part of the message
     *
     */
    arrayBufferSync(): ArrayBuffer;

    /**
     * @description Returns the data part of the message in binary form
     *
     *      Consumes the body and returns its bytes as an ArrayBuffer; a missing or empty body returns
     *      a zero-length ArrayBuffer. A second call on a streaming body throws TypeERR_INVALID_STATE.
     *      Matches the Fetch Body mixin (MDN Body.arrayBuffer()).
     *      @return returns an ArrayBuffer object containing the data part of the message
     *
     */
    arrayBufferAsync(): Promise<ArrayBuffer>;

    /**
     * @description Returns the data part of the message as a Blob
     *
     *      Consumes the body; a missing or empty body returns an empty Blob. The argument is the MIME
     *      type of the result and is not taken from the Content-Type header (fibjs extension: MDN
     *      Body.blob() falls back to the header when the type is omitted).
     *      @param type the MIME type of the Blob, default is an empty string
     *      @return returns a Blob object containing the data part of the message
     *
     */
    blob(type?: string): Class_Blob;

    blob(callback: (err: Error | undefined | null, retVal: Class_Blob)=>any): void;

    blob(type: string, callback: (err: Error | undefined | null, retVal: Class_Blob)=>any): void;

    /**
     * @description Returns the data part of the message as a Blob
     *
     *      Consumes the body; a missing or empty body returns an empty Blob. The argument is the MIME
     *      type of the result and is not taken from the Content-Type header (fibjs extension: MDN
     *      Body.blob() falls back to the header when the type is omitted).
     *      @param type the MIME type of the Blob, default is an empty string
     *      @return returns a Blob object containing the data part of the message
     *
     */
    blobSync(type?: string): Class_Blob;

    /**
     * @description Returns the data part of the message as a Blob
     *
     *      Consumes the body; a missing or empty body returns an empty Blob. The argument is the MIME
     *      type of the result and is not taken from the Content-Type header (fibjs extension: MDN
     *      Body.blob() falls back to the header when the type is omitted).
     *      @param type the MIME type of the Blob, default is an empty string
     *      @return returns a Blob object containing the data part of the message
     *
     */
    blobAsync(type?: string): Promise<Class_BlobPromise>;

    /**
     * @description Returns the data part of the message as a Buffer
     *
     *      Consumes the body; a missing or empty body returns a zero-length Buffer. A second call on a
     *      streaming body throws TypeERR_INVALID_STATE, while a buffered body can be read again.
     *      @return returns a Buffer containing the data part of the message, or an empty Buffer if there is no data
     *
     */
    bytes(): Class_Buffer;

    bytes(callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    /**
     * @description Returns the data part of the message as a Buffer
     *
     *      Consumes the body; a missing or empty body returns a zero-length Buffer. A second call on a
     *      streaming body throws TypeERR_INVALID_STATE, while a buffered body can be read again.
     *      @return returns a Buffer containing the data part of the message, or an empty Buffer if there is no data
     *
     */
    bytesSync(): Class_Buffer;

    /**
     * @description Returns the data part of the message as a Buffer
     *
     *      Consumes the body; a missing or empty body returns a zero-length Buffer. A second call on a
     *      streaming body throws TypeERR_INVALID_STATE, while a buffered body can be read again.
     *      @return returns a Buffer containing the data part of the message, or an empty Buffer if there is no data
     *
     */
    bytesAsync(): Promise<Class_Buffer>;

    /**
     * @description Writes the given data with JSON encoding
     *
     *      Replaces the body with the JSON text produced by the json module (see json.encode) and,
     *      on an HttpMessage, sets the Content-Type header to application/json. Throws when the value
     *      cannot be encoded (for example a circular object). Returns no data.
     *      @param data the data to write
     *
     */
    json(data: any): void;

    json(data: any, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Writes the given data with JSON encoding
     *
     *      Replaces the body with the JSON text produced by the json module (see json.encode) and,
     *      on an HttpMessage, sets the Content-Type header to application/json. Throws when the value
     *      cannot be encoded (for example a circular object). Returns no data.
     *      @param data the data to write
     *
     */
    jsonSync(data: any): void;

    /**
     * @description Writes the given data with JSON encoding
     *
     *      Replaces the body with the JSON text produced by the json module (see json.encode) and,
     *      on an HttpMessage, sets the Content-Type header to application/json. Throws when the value
     *      cannot be encoded (for example a circular object). Returns no data.
     *      @param data the data to write
     *
     */
    jsonAsync(data: any): Promise<void>;

    /**
     * @description Parses the data in the message as JSON
     *
     *      Consumes the body and parses it with the json module; a missing body returns null and
     *      invalid JSON throws a SyntaxError. On an HttpMessage the Content-Type header must contain
     *      "json", otherwise ERR_INVALID_STATE is raised ("Content-Type is missing." or "Invalid content
     *      type.").
     *      @return returns the parsing result
     *
     */
    json(): any;

    json(callback: (err: Error | undefined | null, retVal: any)=>any): void;

    /**
     * @description Parses the data in the message as JSON
     *
     *      Consumes the body and parses it with the json module; a missing body returns null and
     *      invalid JSON throws a SyntaxError. On an HttpMessage the Content-Type header must contain
     *      "json", otherwise ERR_INVALID_STATE is raised ("Content-Type is missing." or "Invalid content
     *      type.").
     *      @return returns the parsing result
     *
     */
    jsonSync(): any;

    /**
     * @description Parses the data in the message as JSON
     *
     *      Consumes the body and parses it with the json module; a missing body returns null and
     *      invalid JSON throws a SyntaxError. On an HttpMessage the Content-Type header must contain
     *      "json", otherwise ERR_INVALID_STATE is raised ("Content-Type is missing." or "Invalid content
     *      type.").
     *      @return returns the parsing result
     *
     */
    jsonAsync(): Promise<any>;

    /**
     * @description Writes the given data with msgpack encoding
     *
     *      Replaces the body with the msgpack encoding produced by the msgpack module and, on an
     *      HttpMessage, sets the Content-Type header to application/msgpack. Throws when the value
     *      cannot be encoded. Returns no data.
     *      @param data the data to write
     *
     */
    pack(data: any): void;

    pack(data: any, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Writes the given data with msgpack encoding
     *
     *      Replaces the body with the msgpack encoding produced by the msgpack module and, on an
     *      HttpMessage, sets the Content-Type header to application/msgpack. Throws when the value
     *      cannot be encoded. Returns no data.
     *      @param data the data to write
     *
     */
    packSync(data: any): void;

    /**
     * @description Writes the given data with msgpack encoding
     *
     *      Replaces the body with the msgpack encoding produced by the msgpack module and, on an
     *      HttpMessage, sets the Content-Type header to application/msgpack. Throws when the value
     *      cannot be encoded. Returns no data.
     *      @param data the data to write
     *
     */
    packAsync(data: any): Promise<void>;

    /**
     * @description Parses the data in the message as msgpack
     *
     *      Consumes the body and decodes it with the msgpack module; a missing body returns null and
     *      invalid data throws. On an HttpMessage the Content-Type header must be
     *      application/msgpack (parameters such as charset are ignored), otherwise ERR_INVALID_STATE is
     *      raised.
     *      @return returns the parsing result
     *
     */
    pack(): any;

    pack(callback: (err: Error | undefined | null, retVal: any)=>any): void;

    /**
     * @description Parses the data in the message as msgpack
     *
     *      Consumes the body and decodes it with the msgpack module; a missing body returns null and
     *      invalid data throws. On an HttpMessage the Content-Type header must be
     *      application/msgpack (parameters such as charset are ignored), otherwise ERR_INVALID_STATE is
     *      raised.
     *      @return returns the parsing result
     *
     */
    packSync(): any;

    /**
     * @description Parses the data in the message as msgpack
     *
     *      Consumes the body and decodes it with the msgpack module; a missing body returns null and
     *      invalid data throws. On an HttpMessage the Content-Type header must be
     *      application/msgpack (parameters such as charset are ignored), otherwise ERR_INVALID_STATE is
     *      raised.
     *      @return returns the parsing result
     *
     */
    packAsync(): Promise<any>;

    /**
     * @description The length of the data part of the message
     *
     *      The size in bytes of the buffered body, 0 when the message has no body. It is also 0 for a
     *      streaming body (a response body received from a client), whose size is unknown until it is
     *      read.
     *
     */
    readonly length: number;

    /**
     * @description Marks the message as ended
     *
     *      Sets the end flag; it writes nothing and does not stop handler chains, the
     *      flag is a state marker for application code, readable with isEnded. An HttpRequest reports
     *      the state of its response when one is attached. Returns the message itself, so calls can
     *      be chained.
     *      @return returns the current message object
     *
     */
    end(): Class_Message;

    end(callback: (err: Error | undefined | null, retVal: Class_Message)=>any): void;

    /**
     * @description Marks the message as ended
     *
     *      Sets the end flag; it writes nothing and does not stop handler chains, the
     *      flag is a state marker for application code, readable with isEnded. An HttpRequest reports
     *      the state of its response when one is attached. Returns the message itself, so calls can
     *      be chained.
     *      @return returns the current message object
     *
     */
    endSync(): Class_Message;

    /**
     * @description Marks the message as ended
     *
     *      Sets the end flag; it writes nothing and does not stop handler chains, the
     *      flag is a state marker for application code, readable with isEnded. An HttpRequest reports
     *      the state of its response when one is attached. Returns the message itself, so calls can
     *      be chained.
     *      @return returns the current message object
     *
     */
    endAsync(): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Appends the buffer to the buffered body (like write) and marks the message as ended; no
     *      data is sent.
     *      @param data the data to write
     *      @return returns the current message object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Class_Message;

    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null, retVal: Class_Message)=>any): void;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Appends the buffer to the buffered body (like write) and marks the message as ended; no
     *      data is sent.
     *      @param data the data to write
     *      @return returns the current message object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Class_Message;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Appends the buffer to the buffered body (like write) and marks the message as ended; no
     *      data is sent.
     *      @param data the data to write
     *      @return returns the current message object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Same as end(data) for a Buffer; the encoding parameter is ignored because the data is
     *      already binary and is kept for overload compatibility.
     *      @param data the data to write
     *      @param encoding the encoding to use; since data is a Buffer, this parameter is ignored
     *      @return returns the current message object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Class_Message;

    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string, callback: (err: Error | undefined | null, retVal: Class_Message)=>any): void;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Same as end(data) for a Buffer; the encoding parameter is ignored because the data is
     *      already binary and is kept for overload compatibility.
     *      @param data the data to write
     *      @param encoding the encoding to use; since data is a Buffer, this parameter is ignored
     *      @return returns the current message object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Class_Message;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Same as end(data) for a Buffer; the encoding parameter is ignored because the data is
     *      already binary and is kept for overload compatibility.
     *      @param data the data to write
     *      @param encoding the encoding to use; since data is a Buffer, this parameter is ignored
     *      @return returns the current message object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given string data and sets the end of current message processing
     *
     *      Encodes the string with the given encoding (utf8 by default), appends it to the buffered
     *      body and marks the message as ended; end('616263', 'hex') appends the bytes of 'abc'.
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current message object
     *
     */
    end(data: string, encoding?: string): Class_Message;

    end(data: string, callback: (err: Error | undefined | null, retVal: Class_Message)=>any): void;

    end(data: string, encoding: string, callback: (err: Error | undefined | null, retVal: Class_Message)=>any): void;

    /**
     * @description Writes the given string data and sets the end of current message processing
     *
     *      Encodes the string with the given encoding (utf8 by default), appends it to the buffered
     *      body and marks the message as ended; end('616263', 'hex') appends the bytes of 'abc'.
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current message object
     *
     */
    endSync(data: string, encoding?: string): Class_Message;

    /**
     * @description Writes the given string data and sets the end of current message processing
     *
     *      Encodes the string with the given encoding (utf8 by default), appends it to the buffered
     *      body and marks the message as ended; end('616263', 'hex') appends the bytes of 'abc'.
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current message object
     *
     */
    endAsync(data: string, encoding?: string): Promise<Class_MessagePromise>;

    /**
     * @description Queries whether the current message has ended
     *
     *      True after any end() overload. It is not used by Chain or Routing to decide whether to
     *      continue; HttpRequest.isEnded reports the state of its response when one is attached,
     *      otherwise the request message state.
     *      @return returns true if ended
     *
     */
    isEnded(): boolean;

    /**
     * @description Clears the content of the message
     *
     *      Resets the value, params, body and the end flag; type and lastError are preserved. An
     *      HttpMessage additionally resets protocol (back to HTTP/1.1), keepAlive, headers, trailers,
     *      stream and socket state.
     *
     */
    clear(): void;

    /**
     * @description Sends a formatted message to the given stream object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. For an HttpResponse the options may contain
     *      header_only (write the start line and the headers only, default false) and content_length
     *      (add the Content-Length header when header_only is true, default true; it is an error
     *      otherwise). HttpRequest ignores the options and always writes the complete request.
     *
     *      Example — serialize a request and parse it back (on http.Request, which implements the
     *      member; the same round trip works on http.Response):
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const req = new http.Request();
     *      req.address = '/ping';
     *      req.appendHeader('X-Trace', 'demo');
     *
     *      const wire = new io.MemoryStream();
     *      req.sendTo(wire);
     *      console.log(req.headersSent); // true
     *
     *      wire.rewind();
     *      const bs = new io.BufferedStream(wire);
     *      bs.EOL = '\r\n';
     *      const parsed = new http.Request();
     *      parsed.readFrom(bs);
     *      console.log(parsed.address, parsed.firstHeader('X-Trace')); // /ping demo
     *      ```
     *      @param stm the stream object that receives the formatted message
     *      @param options the sending options
     *
     */
    sendTo(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
        content_length?: boolean;
    }): void;

    sendTo(stm: Class_Stream | Class_StreamPromise, callback: (err: Error | undefined | null)=>any): void;

    sendTo(stm: Class_Stream | Class_StreamPromise, options: {
        header_only?: boolean;
        content_length?: boolean;
    }, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Sends a formatted message to the given stream object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. For an HttpResponse the options may contain
     *      header_only (write the start line and the headers only, default false) and content_length
     *      (add the Content-Length header when header_only is true, default true; it is an error
     *      otherwise). HttpRequest ignores the options and always writes the complete request.
     *
     *      Example — serialize a request and parse it back (on http.Request, which implements the
     *      member; the same round trip works on http.Response):
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const req = new http.Request();
     *      req.address = '/ping';
     *      req.appendHeader('X-Trace', 'demo');
     *
     *      const wire = new io.MemoryStream();
     *      req.sendTo(wire);
     *      console.log(req.headersSent); // true
     *
     *      wire.rewind();
     *      const bs = new io.BufferedStream(wire);
     *      bs.EOL = '\r\n';
     *      const parsed = new http.Request();
     *      parsed.readFrom(bs);
     *      console.log(parsed.address, parsed.firstHeader('X-Trace')); // /ping demo
     *      ```
     *      @param stm the stream object that receives the formatted message
     *      @param options the sending options
     *
     */
    sendToSync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
        content_length?: boolean;
    }): void;

    /**
     * @description Sends a formatted message to the given stream object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. For an HttpResponse the options may contain
     *      header_only (write the start line and the headers only, default false) and content_length
     *      (add the Content-Length header when header_only is true, default true; it is an error
     *      otherwise). HttpRequest ignores the options and always writes the complete request.
     *
     *      Example — serialize a request and parse it back (on http.Request, which implements the
     *      member; the same round trip works on http.Response):
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const req = new http.Request();
     *      req.address = '/ping';
     *      req.appendHeader('X-Trace', 'demo');
     *
     *      const wire = new io.MemoryStream();
     *      req.sendTo(wire);
     *      console.log(req.headersSent); // true
     *
     *      wire.rewind();
     *      const bs = new io.BufferedStream(wire);
     *      bs.EOL = '\r\n';
     *      const parsed = new http.Request();
     *      parsed.readFrom(bs);
     *      console.log(parsed.address, parsed.firstHeader('X-Trace')); // /ping demo
     *      ```
     *      @param stm the stream object that receives the formatted message
     *      @param options the sending options
     *
     */
    sendToAsync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
        content_length?: boolean;
    }): Promise<void>;

    /**
     * @description Reads a formatted message from the given cached stream object and parses and fills the object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. The HTTP implementations require a
     *      BufferedStream (ERR_INVALID_STATE otherwise); the HttpResponse options may contain header_only
     *      (parse the status line and the headers without the body, default false).
     *      @param stm the stream object from which the formatted message is read
     *      @param options the reading options
     *
     */
    readFrom(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
    }): void;

    readFrom(stm: Class_Stream | Class_StreamPromise, callback: (err: Error | undefined | null)=>any): void;

    readFrom(stm: Class_Stream | Class_StreamPromise, options: {
        header_only?: boolean;
    }, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Reads a formatted message from the given cached stream object and parses and fills the object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. The HTTP implementations require a
     *      BufferedStream (ERR_INVALID_STATE otherwise); the HttpResponse options may contain header_only
     *      (parse the status line and the headers without the body, default false).
     *      @param stm the stream object from which the formatted message is read
     *      @param options the reading options
     *
     */
    readFromSync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
    }): void;

    /**
     * @description Reads a formatted message from the given cached stream object and parses and fills the object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. The HTTP implementations require a
     *      BufferedStream (ERR_INVALID_STATE otherwise); the HttpResponse options may contain header_only
     *      (parse the status line and the headers without the body, default false).
     *      @param stm the stream object from which the formatted message is read
     *      @param options the reading options
     *
     */
    readFromAsync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
    }): Promise<void>;

    /**
     * @description Queries the stream object used when the message was read from
     *
     *      The base Message throws 20009; on an HttpMessage and a WebSocketMessage it is the buffered
     *      stream the message was parsed from, and null when the message was built in memory. It is
     *      distinct from socket, the underlying device stream of an HTTP message.
     *
     */
    readonly stream: Class_Stream;

    /**
     * @description Queries and sets the last error of message processing
     *
     *      A free-form string, empty by default; the base message never writes it, handler layers
     *      such as Chain record a failure here. clear() preserves it.
     *
     */
    lastError: string;

    /**
     * @description Copies the current message object
     *
     *      The base Message and HttpMessage are not cloneable directly and throw 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage return a deep copy with its own body, headers and
     *      metadata, so the copy can be read and modified independently.
     *
     *      Example — clone a response and read both copies:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.statusCode = 201;
     *      res.appendHeader('X-Id', '7');
     *      res.write('created');
     *
     *      const copy = res.clone();
     *      console.log(copy.statusCode, copy.firstHeader('X-Id'), copy.text()); // 201 7 created
     *      console.log(res.text()); // created (the original is unchanged)
     *      ```
     *      @return returns the copied message object
     *
     */
    clone(): Class_Message;

    /**
     * @description Switches the message body stream to flowing read mode
     *
     *      The body starts emitting `data` events and pipe destinations receive data; a buffered body
     *      is read from its current position. Returns the message itself, so the call can be chained.
     *      @return returns the message object
     *
     */
    resume(): Class_Message;

    /**
     * @description Pauses the automatic reading mode of the message body stream
     *
     *      Like Stream.pause it currently has no effect. The method
     *      still returns the message so chainable code keeps working.
     *      @return returns the message object
     *
     */
    pause(): Class_Message;

    /**
     * @description Pipes the message body stream data to a destination stream
     *
     *      Data is forwarded through the `data` events of the body, so a streaming body flows
     *      automatically while a buffered body is copied from its current position (rewind it first
     *      when it was just written). The options are handed to the underlying pipe helper; end:
     *      false leaves the destination open when the body ends. Returns the destination.
     *
     *      Example — copy a buffered body into another stream:
     *      ```JavaScript
     *      const mq = require('mq');
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const ms = new io.MemoryStream();
     *      ms.write('piped data');
     *      ms.rewind();
     *
     *      const msg = new mq.Message();
     *      msg.body = ms;
     *
     *      const dst = new io.MemoryStream();
     *      console.log(msg.pipe(dst) === dst); // true
     *      coroutine.sleep(20);
     *
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // piped data
     *      ```
     *      @param destination the destination stream object: a native Stream or a node:stream compatible object
     *      @param options pipe options, optional
     *      @return returns the destination stream object
     *
     */
    pipe(destination: any, options?: {
        end?: boolean;
    }): any;

    /**
     * @description Removes all pipe destinations of the message body stream
     *
     *      Like Stream.unpipe it currently has no effect on the pipes
     *      already established.
     *      @param destination a specific writable destination to unpipe
     *
     */
    unpipe(destination?: Class_Stream | Class_StreamPromise): void;

    /**
     * @description Queries and binds the stream data event, equivalent to on("data", func);
     *
     *      Forwarded from the message body stream; it fires while the body is flowing (`resume`,
     *      `pipe`, or a listener attached before the data is produced). The argument is a Buffer, or a
     *      String once setEncoding was called.
     *      @param data the data read
     *
     */
    on(event: "data", listener: (data: Class_Buffer)=>void): this;

    once(event: "data", listener: (data: Class_Buffer)=>void): this;

    off(event: "data", listener: (data: Class_Buffer)=>void): this;

    addListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    removeListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    addEventListener(event: "data", listener: (data: Class_Buffer)=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(event: "data", listener: (data: Class_Buffer)=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    prependOnceListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    /**
     * @description Queries and binds the stream data event, equivalent to on("data", func);
     *
     *      Forwarded from the message body stream; it fires while the body is flowing (`resume`,
     *      `pipe`, or a listener attached before the data is produced). The argument is a Buffer, or a
     *      String once setEncoding was called.
     *      @param data the data read
     *
     */
    ondata: ((data: Class_Buffer)=>void) | null;

    /**
     * @description Queries and binds the stream close event, equivalent to on("close", func);
     *
     *      Forwarded from the body stream when it is closed; a message built in memory does not emit
     *      it by itself.
     *
     */
    on(event: "close", listener: ()=>void): this;

    once(event: "close", listener: ()=>void): this;

    off(event: "close", listener: ()=>void): this;

    addListener(event: "close", listener: ()=>void): this;

    removeListener(event: "close", listener: ()=>void): this;

    addEventListener(event: "close", listener: ()=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(event: "close", listener: ()=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(event: "close", listener: ()=>void): this;

    prependOnceListener(event: "close", listener: ()=>void): this;

    /**
     * @description Queries and binds the stream close event, equivalent to on("close", func);
     *
     *      Forwarded from the body stream when it is closed; a message built in memory does not emit
     *      it by itself.
     *
     */
    onclose: (()=>void) | null;

    /**
     * @description Queries and binds the stream error event, equivalent to on("error", func);
     *
     *      Forwarded from the body stream; the listener receives the error payload of the stream,
     *      whose code is the error number.
     *      @param code error code
     *
     */
    on(event: "error", listener: (code: number)=>void): this;

    once(event: "error", listener: (code: number)=>void): this;

    off(event: "error", listener: (code: number)=>void): this;

    addListener(event: "error", listener: (code: number)=>void): this;

    removeListener(event: "error", listener: (code: number)=>void): this;

    addEventListener(event: "error", listener: (code: number)=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(event: "error", listener: (code: number)=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(event: "error", listener: (code: number)=>void): this;

    prependOnceListener(event: "error", listener: (code: number)=>void): this;

    /**
     * @description Queries and binds the stream error event, equivalent to on("error", func);
     *
     *      Forwarded from the body stream; the listener receives the error payload of the stream,
     *      whose code is the error number.
     *      @param code error code
     *
     */
    onerror: ((code: number)=>void) | null;

    on(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    on(map: FIBJS.EventMap): FIBJS.GeneralObject;

    once(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    once(map: FIBJS.EventMap): FIBJS.GeneralObject;

    off(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    off(ev: any): FIBJS.GeneralObject;

    off(map: FIBJS.EventMap): FIBJS.GeneralObject;

    addListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    addListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    removeListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    removeListener(ev: any): FIBJS.GeneralObject;

    removeListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    addEventListener(ev: any, func: (...args: any[])=>void, options?: {
        once?: boolean;
    }): FIBJS.GeneralObject;

    removeEventListener(ev: any, func: (...args: any[])=>void, options?: {
        once?: boolean;
    }): FIBJS.GeneralObject;

    prependListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    prependListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

    prependOnceListener(ev: any, func: (...args: any[])=>void): FIBJS.GeneralObject;

    prependOnceListener(map: FIBJS.EventMap): FIBJS.GeneralObject;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Stream.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/Blob.d.ts" />
/**
 * The promise variant of the Message class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_MessagePromise extends Class_EventEmitter {
    /**
     * @description Message type 1, representing a text type
     *
     *      Set `type` to this value on messages whose payload is text: WebSocketMessage then delivers
     *      `data` as a String, and application handlers can decode the body as text. The default type
     *      of a new message is BINARY.
     *
     */
    static readonly TEXT: 1;

    /**
     * @description Message type 2, representing a binary type
     *
     *      The default type of a new message. The payload is treated as raw bytes; a WebSocketMessage
     *      with this type delivers `data` as a Buffer.
     *
     */
    static readonly BINARY: 2;

    /**
     * @description Message object constructor
     *
     *      Creates an empty in-memory message with type BINARY, an empty value and params, no body and
     *      the end flag unset. The constructor is reachable as `mq.Message` (the class is not a
     *      global); for a serializable message use the concrete subclasses instead.
     *
     */
    constructor();

    /**
     * @description Whether the current message has been sent
     *
     *      The base Message and WebSocketMessage always report false; HttpMessage reports the real
     *      flag, which sendTo and send set when the message was written to a stream.
     *
     */
    readonly sent: boolean;

    /**
     * @description The basic content of the message
     *
     *      A free-form string that carries the value a handler dispatches on: mq.Routing stores the
     *      matched path or the captured value in it, and an HttpRequest mirrors its path. Default is
     *      an empty string.
     *
     */
    value: string;

    /**
     * @description The basic parameters of the message
     *
     *      Holds the capture groups that mq.Routing fills when a pattern with capture groups matches;
     *      the handler receives them here and as extra function arguments. The array is a read view:
     *      writing into it from JavaScript does not change the message.
     *
     */
    readonly params: any[];

    /**
     * @description Message type
     *
     *      TEXT (1) or BINARY (2), BINARY by default; any integer is accepted. WebSocketMessage uses
     *      the value to decide whether `data` is a String or a Buffer, and HttpResponse overrides the
     *      property with the Fetch response type string ('basic', 'cors', 'error').
     *
     */
    type: number;

    /**
     * @description The stream object containing the data part of the message
     *
     *      A buffered body is seekable and can be read from the beginning more than once; assigning a
     *      non-seekable stream makes the body streaming, so it can be consumed only once. The getter
     *      returns null when the message has no body or when the buffered body is empty (size 0).
     *
     */
    body: Class_StreamPromise;

    /**
     * @description Queries whether the body of the message has been consumed
     *
     *      Set by the consuming readers (text, json, pack, bytes, arrayBuffer, blob and, on an
     *      HttpMessage, formData). A buffered body can still be read again after the flag is set; a
     *      streaming body rejects a second consume with TypeERR_INVALID_STATE "body has already been
     *      consumed". read and readAll do not set the flag.
     *
     */
    readonly bodyUsed: boolean;

    /**
     * @description Reads the specified amount of data from the stream; this method is an alias of the corresponding body method
     *
     *      Reads from the current position of the body: a freshly written message is positioned at the
     *      end and returns null until the body is rewound, while a message parsed with readFrom is
     *      rewound and can be read sequentially. Reading a streaming body consumes it. Use readAll to
     *      rewind a buffered body and take everything.
     *      @param bytes the amount of data to read; the default is to read a data block of random size, and the size of the data read depends on the device
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    read(bytes?: number): Promise<Class_Buffer>;

    /**
     * @description Reads the specified amount of data from the stream; this method is an alias of the corresponding body method
     *
     *      Reads from the current position of the body: a freshly written message is positioned at the
     *      end and returns null until the body is rewound, while a message parsed with readFrom is
     *      rewound and can be read sequentially. Reading a streaming body consumes it. Use readAll to
     *      rewind a buffered body and take everything.
     *      @param bytes the amount of data to read; the default is to read a data block of random size, and the size of the data read depends on the device
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readSync(bytes?: number): Class_Buffer;

    /**
     * @description Reads the specified amount of data from the stream; this method is an alias of the corresponding body method
     *
     *      Reads from the current position of the body: a freshly written message is positioned at the
     *      end and returns null until the body is rewound, while a message parsed with readFrom is
     *      rewound and can be read sequentially. Reading a streaming body consumes it. Use readAll to
     *      rewind a buffered body and take everything.
     *      @param bytes the amount of data to read; the default is to read a data block of random size, and the size of the data read depends on the device
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAsync(bytes?: number): Promise<Class_Buffer>;

    /**
     * @description Reads all remaining data from the stream; this method is an alias of the corresponding body method
     *
     *      A buffered body is rewound first, so the call returns the whole body even after it was
     *      read; a streaming body is read to the end and returns null on a second call. Returns null
     *      when the message has no body.
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAll(): Promise<Class_Buffer>;

    /**
     * @description Reads all remaining data from the stream; this method is an alias of the corresponding body method
     *
     *      A buffered body is rewound first, so the call returns the whole body even after it was
     *      read; a streaming body is read to the end and returns null on a second call. Returns null
     *      when the message has no body.
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAllSync(): Class_Buffer;

    /**
     * @description Reads all remaining data from the stream; this method is an alias of the corresponding body method
     *
     *      A buffered body is rewound first, so the call returns the whole body even after it was
     *      read; a streaming body is read to the end and returns null on a second call. Returns null
     *      when the message has no body.
     *      @return returns the data read from the stream, or null if no data is available or the connection is interrupted
     *
     */
    readAllAsync(): Promise<Class_Buffer>;

    /**
     * @description Sets the encoding of the message body; this method is an alias of the corresponding body method
     *
     *      The encoding is handed to the body stream, so the `data` event then delivers strings
     *      instead of Buffers; for the built-in memory-backed bodies `read` still returns a Buffer. Passing null
     *      or an unsupported encoding throws a TypeError.
     *
     *      Example — the data event decodes after setEncoding:
     *      ```JavaScript
     *      const mq = require('mq');
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const msg = new mq.Message();
     *      const ms = new io.MemoryStream();
     *      ms.write('hello');
     *      ms.rewind();
     *      msg.body = ms;
     *
     *      const chunks = [];
     *      msg.setEncoding('utf8');
     *      msg.on('data', (chunk) => chunks.push(chunk));
     *      msg.resume();
     *      coroutine.sleep(10);
     *
     *      console.log(chunks.length, typeof chunks[0], chunks[0]); // 1 string hello
     *      ```
     *      @param encoding the encoding to use, such as 'utf8', 'ascii', 'hex', etc.
     *      @return returns the current message object
     *
     */
    setEncoding(encoding: string): Class_Message;

    /**
     * @description Writes the given data; this method is an alias of the corresponding body method; a string data is encoded as utf8
     *
     *      Appends to the buffered body, creating an empty one when needed; it does not replace the
     *      existing content and does not mark the message ended. The count returned for a buffered
     *      body is not filled reliably by the current implementation, so use length for the body
     *      size.
     *
     *      Example — write appends and readAll rewinds:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.write('hello');
     *      msg.write(' world');
     *      console.log(msg.length); // 11
     *
     *      msg.body.rewind();
     *      console.log(msg.read(5).toString()); // hello
     *      console.log(msg.readAll().toString()); // hello world (readAll rewinds again)
     *      ```
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<boolean>;

    /**
     * @description Writes the given data; this method is an alias of the corresponding body method; a string data is encoded as utf8
     *
     *      Appends to the buffered body, creating an empty one when needed; it does not replace the
     *      existing content and does not mark the message ended. The count returned for a buffered
     *      body is not filled reliably by the current implementation, so use length for the body
     *      size.
     *
     *      Example — write appends and readAll rewinds:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.write('hello');
     *      msg.write(' world');
     *      console.log(msg.length); // 11
     *
     *      msg.body.rewind();
     *      console.log(msg.read(5).toString()); // hello
     *      console.log(msg.readAll().toString()); // hello world (readAll rewinds again)
     *      ```
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike): boolean;

    /**
     * @description Writes the given data; this method is an alias of the corresponding body method; a string data is encoded as utf8
     *
     *      Appends to the buffered body, creating an empty one when needed; it does not replace the
     *      existing content and does not mark the message ended. The count returned for a buffered
     *      body is not filled reliably by the current implementation, so use length for the body
     *      size.
     *
     *      Example — write appends and readAll rewinds:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.write('hello');
     *      msg.write(' world');
     *      console.log(msg.length); // 11
     *
     *      msg.body.rewind();
     *      console.log(msg.read(5).toString()); // hello
     *      console.log(msg.readAll().toString()); // hello world (readAll rewinds again)
     *      ```
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: string | Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<boolean>;

    /**
     * @description Writes the given text data
     *
     *      Replaces the body with the utf8 bytes of the string (write appends instead). The method
     *      returns no data; it is the writing counterpart of text() and follows the Fetch Body mixin
     *      shape.
     *      @param data the data to write
     *
     */
    text(data: string): Promise<void>;

    /**
     * @description Writes the given text data
     *
     *      Replaces the body with the utf8 bytes of the string (write appends instead). The method
     *      returns no data; it is the writing counterpart of text() and follows the Fetch Body mixin
     *      shape.
     *      @param data the data to write
     *
     */
    textSync(data: string): void;

    /**
     * @description Writes the given text data
     *
     *      Replaces the body with the utf8 bytes of the string (write appends instead). The method
     *      returns no data; it is the writing counterpart of text() and follows the Fetch Body mixin
     *      shape.
     *      @param data the data to write
     *
     */
    textAsync(data: string): Promise<void>;

    /**
     * @description Parses the data in the message as text encoding
     *
     *      Decodes the body as utf8 and consumes it (a buffered body is rewound first); an empty or
     *      missing body returns an empty string. A second call on a streaming body throws TypeError
     *      ERR_INVALID_STATE.
     *      @return returns the parsing result
     *
     */
    text(): Promise<string>;

    /**
     * @description Parses the data in the message as text encoding
     *
     *      Decodes the body as utf8 and consumes it (a buffered body is rewound first); an empty or
     *      missing body returns an empty string. A second call on a streaming body throws TypeError
     *      ERR_INVALID_STATE.
     *      @return returns the parsing result
     *
     */
    textSync(): string;

    /**
     * @description Parses the data in the message as text encoding
     *
     *      Decodes the body as utf8 and consumes it (a buffered body is rewound first); an empty or
     *      missing body returns an empty string. A second call on a streaming body throws TypeError
     *      ERR_INVALID_STATE.
     *      @return returns the parsing result
     *
     */
    textAsync(): Promise<string>;

    /**
     * @description Returns the data part of the message in binary form
     *
     *      Consumes the body and returns its bytes as an ArrayBuffer; a missing or empty body returns
     *      a zero-length ArrayBuffer. A second call on a streaming body throws TypeERR_INVALID_STATE.
     *      Matches the Fetch Body mixin (MDN Body.arrayBuffer()).
     *      @return returns an ArrayBuffer object containing the data part of the message
     *
     */
    arrayBuffer(): Promise<ArrayBuffer>;

    /**
     * @description Returns the data part of the message in binary form
     *
     *      Consumes the body and returns its bytes as an ArrayBuffer; a missing or empty body returns
     *      a zero-length ArrayBuffer. A second call on a streaming body throws TypeERR_INVALID_STATE.
     *      Matches the Fetch Body mixin (MDN Body.arrayBuffer()).
     *      @return returns an ArrayBuffer object containing the data part of the message
     *
     */
    arrayBufferSync(): ArrayBuffer;

    /**
     * @description Returns the data part of the message in binary form
     *
     *      Consumes the body and returns its bytes as an ArrayBuffer; a missing or empty body returns
     *      a zero-length ArrayBuffer. A second call on a streaming body throws TypeERR_INVALID_STATE.
     *      Matches the Fetch Body mixin (MDN Body.arrayBuffer()).
     *      @return returns an ArrayBuffer object containing the data part of the message
     *
     */
    arrayBufferAsync(): Promise<ArrayBuffer>;

    /**
     * @description Returns the data part of the message as a Blob
     *
     *      Consumes the body; a missing or empty body returns an empty Blob. The argument is the MIME
     *      type of the result and is not taken from the Content-Type header (fibjs extension: MDN
     *      Body.blob() falls back to the header when the type is omitted).
     *      @param type the MIME type of the Blob, default is an empty string
     *      @return returns a Blob object containing the data part of the message
     *
     */
    blob(type?: string): Promise<Class_BlobPromise>;

    /**
     * @description Returns the data part of the message as a Blob
     *
     *      Consumes the body; a missing or empty body returns an empty Blob. The argument is the MIME
     *      type of the result and is not taken from the Content-Type header (fibjs extension: MDN
     *      Body.blob() falls back to the header when the type is omitted).
     *      @param type the MIME type of the Blob, default is an empty string
     *      @return returns a Blob object containing the data part of the message
     *
     */
    blobSync(type?: string): Class_Blob;

    /**
     * @description Returns the data part of the message as a Blob
     *
     *      Consumes the body; a missing or empty body returns an empty Blob. The argument is the MIME
     *      type of the result and is not taken from the Content-Type header (fibjs extension: MDN
     *      Body.blob() falls back to the header when the type is omitted).
     *      @param type the MIME type of the Blob, default is an empty string
     *      @return returns a Blob object containing the data part of the message
     *
     */
    blobAsync(type?: string): Promise<Class_BlobPromise>;

    /**
     * @description Returns the data part of the message as a Buffer
     *
     *      Consumes the body; a missing or empty body returns a zero-length Buffer. A second call on a
     *      streaming body throws TypeERR_INVALID_STATE, while a buffered body can be read again.
     *      @return returns a Buffer containing the data part of the message, or an empty Buffer if there is no data
     *
     */
    bytes(): Promise<Class_Buffer>;

    /**
     * @description Returns the data part of the message as a Buffer
     *
     *      Consumes the body; a missing or empty body returns a zero-length Buffer. A second call on a
     *      streaming body throws TypeERR_INVALID_STATE, while a buffered body can be read again.
     *      @return returns a Buffer containing the data part of the message, or an empty Buffer if there is no data
     *
     */
    bytesSync(): Class_Buffer;

    /**
     * @description Returns the data part of the message as a Buffer
     *
     *      Consumes the body; a missing or empty body returns a zero-length Buffer. A second call on a
     *      streaming body throws TypeERR_INVALID_STATE, while a buffered body can be read again.
     *      @return returns a Buffer containing the data part of the message, or an empty Buffer if there is no data
     *
     */
    bytesAsync(): Promise<Class_Buffer>;

    /**
     * @description Writes the given data with JSON encoding
     *
     *      Replaces the body with the JSON text produced by the json module (see json.encode) and,
     *      on an HttpMessage, sets the Content-Type header to application/json. Throws when the value
     *      cannot be encoded (for example a circular object). Returns no data.
     *      @param data the data to write
     *
     */
    json(data: any): Promise<void>;

    /**
     * @description Writes the given data with JSON encoding
     *
     *      Replaces the body with the JSON text produced by the json module (see json.encode) and,
     *      on an HttpMessage, sets the Content-Type header to application/json. Throws when the value
     *      cannot be encoded (for example a circular object). Returns no data.
     *      @param data the data to write
     *
     */
    jsonSync(data: any): void;

    /**
     * @description Writes the given data with JSON encoding
     *
     *      Replaces the body with the JSON text produced by the json module (see json.encode) and,
     *      on an HttpMessage, sets the Content-Type header to application/json. Throws when the value
     *      cannot be encoded (for example a circular object). Returns no data.
     *      @param data the data to write
     *
     */
    jsonAsync(data: any): Promise<void>;

    /**
     * @description Parses the data in the message as JSON
     *
     *      Consumes the body and parses it with the json module; a missing body returns null and
     *      invalid JSON throws a SyntaxError. On an HttpMessage the Content-Type header must contain
     *      "json", otherwise ERR_INVALID_STATE is raised ("Content-Type is missing." or "Invalid content
     *      type.").
     *      @return returns the parsing result
     *
     */
    json(): Promise<any>;

    /**
     * @description Parses the data in the message as JSON
     *
     *      Consumes the body and parses it with the json module; a missing body returns null and
     *      invalid JSON throws a SyntaxError. On an HttpMessage the Content-Type header must contain
     *      "json", otherwise ERR_INVALID_STATE is raised ("Content-Type is missing." or "Invalid content
     *      type.").
     *      @return returns the parsing result
     *
     */
    jsonSync(): any;

    /**
     * @description Parses the data in the message as JSON
     *
     *      Consumes the body and parses it with the json module; a missing body returns null and
     *      invalid JSON throws a SyntaxError. On an HttpMessage the Content-Type header must contain
     *      "json", otherwise ERR_INVALID_STATE is raised ("Content-Type is missing." or "Invalid content
     *      type.").
     *      @return returns the parsing result
     *
     */
    jsonAsync(): Promise<any>;

    /**
     * @description Writes the given data with msgpack encoding
     *
     *      Replaces the body with the msgpack encoding produced by the msgpack module and, on an
     *      HttpMessage, sets the Content-Type header to application/msgpack. Throws when the value
     *      cannot be encoded. Returns no data.
     *      @param data the data to write
     *
     */
    pack(data: any): Promise<void>;

    /**
     * @description Writes the given data with msgpack encoding
     *
     *      Replaces the body with the msgpack encoding produced by the msgpack module and, on an
     *      HttpMessage, sets the Content-Type header to application/msgpack. Throws when the value
     *      cannot be encoded. Returns no data.
     *      @param data the data to write
     *
     */
    packSync(data: any): void;

    /**
     * @description Writes the given data with msgpack encoding
     *
     *      Replaces the body with the msgpack encoding produced by the msgpack module and, on an
     *      HttpMessage, sets the Content-Type header to application/msgpack. Throws when the value
     *      cannot be encoded. Returns no data.
     *      @param data the data to write
     *
     */
    packAsync(data: any): Promise<void>;

    /**
     * @description Parses the data in the message as msgpack
     *
     *      Consumes the body and decodes it with the msgpack module; a missing body returns null and
     *      invalid data throws. On an HttpMessage the Content-Type header must be
     *      application/msgpack (parameters such as charset are ignored), otherwise ERR_INVALID_STATE is
     *      raised.
     *      @return returns the parsing result
     *
     */
    pack(): Promise<any>;

    /**
     * @description Parses the data in the message as msgpack
     *
     *      Consumes the body and decodes it with the msgpack module; a missing body returns null and
     *      invalid data throws. On an HttpMessage the Content-Type header must be
     *      application/msgpack (parameters such as charset are ignored), otherwise ERR_INVALID_STATE is
     *      raised.
     *      @return returns the parsing result
     *
     */
    packSync(): any;

    /**
     * @description Parses the data in the message as msgpack
     *
     *      Consumes the body and decodes it with the msgpack module; a missing body returns null and
     *      invalid data throws. On an HttpMessage the Content-Type header must be
     *      application/msgpack (parameters such as charset are ignored), otherwise ERR_INVALID_STATE is
     *      raised.
     *      @return returns the parsing result
     *
     */
    packAsync(): Promise<any>;

    /**
     * @description The length of the data part of the message
     *
     *      The size in bytes of the buffered body, 0 when the message has no body. It is also 0 for a
     *      streaming body (a response body received from a client), whose size is unknown until it is
     *      read.
     *
     */
    readonly length: number;

    /**
     * @description Marks the message as ended
     *
     *      Sets the end flag; it writes nothing and does not stop handler chains, the
     *      flag is a state marker for application code, readable with isEnded. An HttpRequest reports
     *      the state of its response when one is attached. Returns the message itself, so calls can
     *      be chained.
     *      @return returns the current message object
     *
     */
    end(): Promise<Class_MessagePromise>;

    /**
     * @description Marks the message as ended
     *
     *      Sets the end flag; it writes nothing and does not stop handler chains, the
     *      flag is a state marker for application code, readable with isEnded. An HttpRequest reports
     *      the state of its response when one is attached. Returns the message itself, so calls can
     *      be chained.
     *      @return returns the current message object
     *
     */
    endSync(): Class_Message;

    /**
     * @description Marks the message as ended
     *
     *      Sets the end flag; it writes nothing and does not stop handler chains, the
     *      flag is a state marker for application code, readable with isEnded. An HttpRequest reports
     *      the state of its response when one is attached. Returns the message itself, so calls can
     *      be chained.
     *      @return returns the current message object
     *
     */
    endAsync(): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Appends the buffer to the buffered body (like write) and marks the message as ended; no
     *      data is sent.
     *      @param data the data to write
     *      @return returns the current message object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Appends the buffer to the buffered body (like write) and marks the message as ended; no
     *      data is sent.
     *      @param data the data to write
     *      @return returns the current message object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Class_Message;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Appends the buffer to the buffered body (like write) and marks the message as ended; no
     *      data is sent.
     *      @param data the data to write
     *      @return returns the current message object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Same as end(data) for a Buffer; the encoding parameter is ignored because the data is
     *      already binary and is kept for overload compatibility.
     *      @param data the data to write
     *      @param encoding the encoding to use; since data is a Buffer, this parameter is ignored
     *      @return returns the current message object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Same as end(data) for a Buffer; the encoding parameter is ignored because the data is
     *      already binary and is kept for overload compatibility.
     *      @param data the data to write
     *      @param encoding the encoding to use; since data is a Buffer, this parameter is ignored
     *      @return returns the current message object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Class_Message;

    /**
     * @description Writes the given data and sets the end of current message processing
     *
     *      Same as end(data) for a Buffer; the encoding parameter is ignored because the data is
     *      already binary and is kept for overload compatibility.
     *      @param data the data to write
     *      @param encoding the encoding to use; since data is a Buffer, this parameter is ignored
     *      @return returns the current message object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given string data and sets the end of current message processing
     *
     *      Encodes the string with the given encoding (utf8 by default), appends it to the buffered
     *      body and marks the message as ended; end('616263', 'hex') appends the bytes of 'abc'.
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current message object
     *
     */
    end(data: string, encoding?: string): Promise<Class_MessagePromise>;

    /**
     * @description Writes the given string data and sets the end of current message processing
     *
     *      Encodes the string with the given encoding (utf8 by default), appends it to the buffered
     *      body and marks the message as ended; end('616263', 'hex') appends the bytes of 'abc'.
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current message object
     *
     */
    endSync(data: string, encoding?: string): Class_Message;

    /**
     * @description Writes the given string data and sets the end of current message processing
     *
     *      Encodes the string with the given encoding (utf8 by default), appends it to the buffered
     *      body and marks the message as ended; end('616263', 'hex') appends the bytes of 'abc'.
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current message object
     *
     */
    endAsync(data: string, encoding?: string): Promise<Class_MessagePromise>;

    /**
     * @description Queries whether the current message has ended
     *
     *      True after any end() overload. It is not used by Chain or Routing to decide whether to
     *      continue; HttpRequest.isEnded reports the state of its response when one is attached,
     *      otherwise the request message state.
     *      @return returns true if ended
     *
     */
    isEnded(): boolean;

    /**
     * @description Clears the content of the message
     *
     *      Resets the value, params, body and the end flag; type and lastError are preserved. An
     *      HttpMessage additionally resets protocol (back to HTTP/1.1), keepAlive, headers, trailers,
     *      stream and socket state.
     *
     */
    clear(): void;

    /**
     * @description Sends a formatted message to the given stream object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. For an HttpResponse the options may contain
     *      header_only (write the start line and the headers only, default false) and content_length
     *      (add the Content-Length header when header_only is true, default true; it is an error
     *      otherwise). HttpRequest ignores the options and always writes the complete request.
     *
     *      Example — serialize a request and parse it back (on http.Request, which implements the
     *      member; the same round trip works on http.Response):
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const req = new http.Request();
     *      req.address = '/ping';
     *      req.appendHeader('X-Trace', 'demo');
     *
     *      const wire = new io.MemoryStream();
     *      req.sendTo(wire);
     *      console.log(req.headersSent); // true
     *
     *      wire.rewind();
     *      const bs = new io.BufferedStream(wire);
     *      bs.EOL = '\r\n';
     *      const parsed = new http.Request();
     *      parsed.readFrom(bs);
     *      console.log(parsed.address, parsed.firstHeader('X-Trace')); // /ping demo
     *      ```
     *      @param stm the stream object that receives the formatted message
     *      @param options the sending options
     *
     */
    sendTo(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
        content_length?: boolean;
    }): Promise<void>;

    /**
     * @description Sends a formatted message to the given stream object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. For an HttpResponse the options may contain
     *      header_only (write the start line and the headers only, default false) and content_length
     *      (add the Content-Length header when header_only is true, default true; it is an error
     *      otherwise). HttpRequest ignores the options and always writes the complete request.
     *
     *      Example — serialize a request and parse it back (on http.Request, which implements the
     *      member; the same round trip works on http.Response):
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const req = new http.Request();
     *      req.address = '/ping';
     *      req.appendHeader('X-Trace', 'demo');
     *
     *      const wire = new io.MemoryStream();
     *      req.sendTo(wire);
     *      console.log(req.headersSent); // true
     *
     *      wire.rewind();
     *      const bs = new io.BufferedStream(wire);
     *      bs.EOL = '\r\n';
     *      const parsed = new http.Request();
     *      parsed.readFrom(bs);
     *      console.log(parsed.address, parsed.firstHeader('X-Trace')); // /ping demo
     *      ```
     *      @param stm the stream object that receives the formatted message
     *      @param options the sending options
     *
     */
    sendToSync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
        content_length?: boolean;
    }): void;

    /**
     * @description Sends a formatted message to the given stream object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. For an HttpResponse the options may contain
     *      header_only (write the start line and the headers only, default false) and content_length
     *      (add the Content-Length header when header_only is true, default true; it is an error
     *      otherwise). HttpRequest ignores the options and always writes the complete request.
     *
     *      Example — serialize a request and parse it back (on http.Request, which implements the
     *      member; the same round trip works on http.Response):
     *      ```JavaScript
     *      const http = require('http');
     *      const io = require('io');
     *
     *      const req = new http.Request();
     *      req.address = '/ping';
     *      req.appendHeader('X-Trace', 'demo');
     *
     *      const wire = new io.MemoryStream();
     *      req.sendTo(wire);
     *      console.log(req.headersSent); // true
     *
     *      wire.rewind();
     *      const bs = new io.BufferedStream(wire);
     *      bs.EOL = '\r\n';
     *      const parsed = new http.Request();
     *      parsed.readFrom(bs);
     *      console.log(parsed.address, parsed.firstHeader('X-Trace')); // /ping demo
     *      ```
     *      @param stm the stream object that receives the formatted message
     *      @param options the sending options
     *
     */
    sendToAsync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
        content_length?: boolean;
    }): Promise<void>;

    /**
     * @description Reads a formatted message from the given cached stream object and parses and fills the object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. The HTTP implementations require a
     *      BufferedStream (ERR_INVALID_STATE otherwise); the HttpResponse options may contain header_only
     *      (parse the status line and the headers without the body, default false).
     *      @param stm the stream object from which the formatted message is read
     *      @param options the reading options
     *
     */
    readFrom(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
    }): Promise<void>;

    /**
     * @description Reads a formatted message from the given cached stream object and parses and fills the object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. The HTTP implementations require a
     *      BufferedStream (ERR_INVALID_STATE otherwise); the HttpResponse options may contain header_only
     *      (parse the status line and the headers without the body, default false).
     *      @param stm the stream object from which the formatted message is read
     *      @param options the reading options
     *
     */
    readFromSync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
    }): void;

    /**
     * @description Reads a formatted message from the given cached stream object and parses and fills the object
     *
     *      The base Message does not implement the wire format and throws 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage override it. The HTTP implementations require a
     *      BufferedStream (ERR_INVALID_STATE otherwise); the HttpResponse options may contain header_only
     *      (parse the status line and the headers without the body, default false).
     *      @param stm the stream object from which the formatted message is read
     *      @param options the reading options
     *
     */
    readFromAsync(stm: Class_Stream | Class_StreamPromise, options?: {
        header_only?: boolean;
    }): Promise<void>;

    /**
     * @description Queries the stream object used when the message was read from
     *
     *      The base Message throws 20009; on an HttpMessage and a WebSocketMessage it is the buffered
     *      stream the message was parsed from, and null when the message was built in memory. It is
     *      distinct from socket, the underlying device stream of an HTTP message.
     *
     */
    readonly stream: Class_StreamPromise;

    /**
     * @description Queries and sets the last error of message processing
     *
     *      A free-form string, empty by default; the base message never writes it, handler layers
     *      such as Chain record a failure here. clear() preserves it.
     *
     */
    lastError: string;

    /**
     * @description Copies the current message object
     *
     *      The base Message and HttpMessage are not cloneable directly and throw 20009; HttpRequest,
     *      HttpResponse and WebSocketMessage return a deep copy with its own body, headers and
     *      metadata, so the copy can be read and modified independently.
     *
     *      Example — clone a response and read both copies:
     *      ```JavaScript
     *      const http = require('http');
     *
     *      const res = new http.Response();
     *      res.statusCode = 201;
     *      res.appendHeader('X-Id', '7');
     *      res.write('created');
     *
     *      const copy = res.clone();
     *      console.log(copy.statusCode, copy.firstHeader('X-Id'), copy.text()); // 201 7 created
     *      console.log(res.text()); // created (the original is unchanged)
     *      ```
     *      @return returns the copied message object
     *
     */
    clone(): Class_Message;

    /**
     * @description Switches the message body stream to flowing read mode
     *
     *      The body starts emitting `data` events and pipe destinations receive data; a buffered body
     *      is read from its current position. Returns the message itself, so the call can be chained.
     *      @return returns the message object
     *
     */
    resume(): Class_Message;

    /**
     * @description Pauses the automatic reading mode of the message body stream
     *
     *      Like Stream.pause it currently has no effect. The method
     *      still returns the message so chainable code keeps working.
     *      @return returns the message object
     *
     */
    pause(): Class_Message;

    /**
     * @description Pipes the message body stream data to a destination stream
     *
     *      Data is forwarded through the `data` events of the body, so a streaming body flows
     *      automatically while a buffered body is copied from its current position (rewind it first
     *      when it was just written). The options are handed to the underlying pipe helper; end:
     *      false leaves the destination open when the body ends. Returns the destination.
     *
     *      Example — copy a buffered body into another stream:
     *      ```JavaScript
     *      const mq = require('mq');
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const ms = new io.MemoryStream();
     *      ms.write('piped data');
     *      ms.rewind();
     *
     *      const msg = new mq.Message();
     *      msg.body = ms;
     *
     *      const dst = new io.MemoryStream();
     *      console.log(msg.pipe(dst) === dst); // true
     *      coroutine.sleep(20);
     *
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // piped data
     *      ```
     *      @param destination the destination stream object: a native Stream or a node:stream compatible object
     *      @param options pipe options, optional
     *      @return returns the destination stream object
     *
     */
    pipe(destination: any, options?: {
        end?: boolean;
    }): any;

    /**
     * @description Removes all pipe destinations of the message body stream
     *
     *      Like Stream.unpipe it currently has no effect on the pipes
     *      already established.
     *      @param destination a specific writable destination to unpipe
     *
     */
    unpipe(destination?: Class_Stream | Class_StreamPromise): void;

    /**
     * @description Queries and binds the stream data event, equivalent to on("data", func);
     *
     *      Forwarded from the message body stream; it fires while the body is flowing (`resume`,
     *      `pipe`, or a listener attached before the data is produced). The argument is a Buffer, or a
     *      String once setEncoding was called.
     *      @param data the data read
     *
     */
    ondata: ((data: Class_Buffer)=>void) | null;

    /**
     * @description Queries and binds the stream close event, equivalent to on("close", func);
     *
     *      Forwarded from the body stream when it is closed; a message built in memory does not emit
     *      it by itself.
     *
     */
    onclose: (()=>void) | null;

    /**
     * @description Queries and binds the stream error event, equivalent to on("error", func);
     *
     *      Forwarded from the body stream; the listener receives the error payload of the stream,
     *      whose code is the error number.
     *      @param code error code
     *
     */
    onerror: ((code: number)=>void) | null;

}


declare namespace Class_Message {
    const promises: FIBJS.GeneralObject;
}
