/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/// <reference path="../interface/HttpClient.d.ts" />
/// <reference path="../interface/HttpResponse.d.ts" />
/// <reference path="../interface/DOMEvent.d.ts" />
/// <reference path="../interface/ErrorEvent.d.ts" />
/// <reference path="../interface/MessageEvent.d.ts" />
/**
 * @description A client for the Server-Sent Events protocol, the fibjs EventSource implementation
 *
 *  An EventSource keeps one HTTP response open and reads a `text/event-stream`
 *  body pushed by the server. Unlike WebSocket the channel is one-way: the
 *  server keeps sending events and the client only reads them. Use it for live
 *  feeds that travel over plain HTTP, such as notifications, logs or token
 *  streams.
 *
 *  This class is exported by the sse module as `sse.EventSource`, it is not a
 *  global variable; the same module provides `sse.upgrade` for the server side.
 *
 *  Concepts:
 *  - Stream format: the server sends UTF-8 text; lines may end with LF, CRLF or CR,
 *    and one event is a group of lines terminated by an empty line. Comment lines
 *    start with ":" and are ignored. Field names are case-sensitive and a single
 *    leading space after the colon is not part of the value. `data:` lines are
 *    joined with "\n" (empty data lines are preserved), an empty `event:` value
 *    means "message", `id:` sets the persistent last event id, and `retry:`
 *    accepts only ASCII digits.
 *  - Dispatching: a group without any `data:` field is not dispatched (comment-only
 *    heartbeats produce no event). A group with `event: <name>` is delivered to
 *    listeners of <name> registered with addEventListener, otherwise to onmessage.
 *    The event object carries `data`, the standard `lastEventId`, the fibjs
 *    extension `id` only when the group carried a non-empty `id:` field, and
 *    `retry` as a string ("" when absent or invalid).
 *  - readyState: CONNECTING (0) while the request is being made, OPEN (1) once
 *    a response with Content-Type "text/event-stream" has been accepted, and
 *    CLOSED (2) after the stream ended or any fatal error occurred. The server
 *    side of `sse.upgrade` starts in SENDER (3). The constants live in the sse
 *    module, so they are read as `sse.OPEN` and so on.
 *  - Reconnection: this implementation does not reconnect and never sends the
 *    Last-Event-ID request header; `retry` is parsed and reported but not
 *    acted upon. A finished stream raises `close`, a fatal response or a
 *    network failure raises `error`, and the application decides whether to
 *    create a new EventSource. MDN EventSource reconnects on its own, so
 *    porting code must add that logic explicitly.
 *  - Errors: a non-200 response reports the status as `code` and
 *    "Invalid status: ..." as `reason`; a response with a different
 *    Content-Type reports no code and "Invalid Content-Type: ..." as `reason`;
 *    transport, parse-limit and other failures report the underlying failure
 *    description in `reason`. Every fatal error leaves readyState as CLOSED.
 *  - Line and event limits: `maxLineSize` (default 1 MiB) and `maxEventSize`
 *    (default 64 MiB) bound a single line and a single event's data; 0 disables
 *    the corresponding limit. Exceeding a limit reports an ErrorEvent and closes
 *    the source.
 *  - Server side: `sse.upgrade(accept)` upgrades an HTTP request and hands the
 *    callback an EventSource in SENDER state whose `send(data, opts)` writes
 *    `event:`, `id:`, `retry:` and `data:` fields; `close()` terminates the
 *    chunked response so that client-side readers see the end of the stream.
 *  - withCredentials is read only and always false in fibjs, and `response`
 *    exposes the underlying HttpResponse as a fibjs extension.
 *
 *  Obtained from:
 *  - `new (require('sse').EventSource)(url, options)` — client connection;
 *  - `sse.upgrade(accept)` — server handler; the accept callback receives the
 *    connected EventSource in SENDER state.
 *
 *  Example 1 — receive one event and observe the end of the stream:
 *  ```JavaScript
 *  const http = require('http');
 *  const sse = require('sse');
 *
 *  const server = new http.Server(0, {
 *      '/events': sse.upgrade((sender) => {
 *          sender.send('first event', { id: '1' });
 *          sender.close(); // ends the stream
 *      })
 *  });
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const es = new sse.EventSource('http://127.0.0.1:' + port + '/events');
 *  es.onmessage = (ev) => console.log(ev.data, ev.id); // first event 1
 *  es.onclose = () => {
 *      console.log(es.readyState === sse.CLOSED); // true
 *      server.stop();
 *  };
 *  es.onerror = (ev) => console.log('error', ev.reason);
 *  ```
 *
 *  Example 2 — a named event with id and retry fields and multi-line data:
 *  ```JavaScript
 *  const http = require('http');
 *  const sse = require('sse');
 *
 *  const server = new http.Server(0, {
 *      '/feed': sse.upgrade((sender) => {
 *          sender.send('line one\nline two', {
 *              event: 'tick',
 *              id: '42',
 *              retry: 3000
 *          });
 *          sender.close();
 *      })
 *  });
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const es = new sse.EventSource('http://127.0.0.1:' + port + '/feed');
 *  es.addEventListener('tick', (ev) => {
 *      console.log(ev.data); // line one\nline two
 *      console.log(ev.id, ev.retry); // 42 3000
 *  });
 *  es.onclose = () => server.stop();
 *  es.onerror = (ev) => console.log(ev.reason);
 *  ```
 *
 *  Example 3 — a rejected response reported through the error event:
 *  ```JavaScript
 *  const http = require('http');
 *  const sse = require('sse');
 *
 *  const server = new http.Server(0, (req) => {
 *      req.response.status = 404;
 *      req.response.write('missing');
 *  });
 *  server.start();
 *  const port = server.socket.localPort;
 *
 *  const es = new sse.EventSource('http://127.0.0.1:' + port + '/');
 *  es.onmessage = (ev) => console.log('never fires');
 *  es.onerror = (ev) => {
 *      console.log(ev.code, ev.reason); // 404 Invalid status: File Not Found
 *      console.log(es.readyState === sse.CLOSED); // true
 *      server.stop();
 *  };
 *  ```
 *
 */
declare class Class_EventSource extends Class_EventEmitter {
    /**
     * @description Creates a client and starts reading a text/event-stream response
     *
     *      The constructor returns with readyState CONNECTING and the request runs
     *      in the background; `open` fires after a response with Content-Type
     *      "text/event-stream" is received. `error` fires on an HTTP error, a wrong
     *      content type, a parse-limit failure or a connection failure, and `close`
     *      fires when the server ends the stream. By default the request adds
     *      `Accept: text/event-stream`, `Cache-Control: no-cache` and
     *      `Accept-Encoding: identity` unless the caller sets those headers. The
     *      identity request lets the HTTP client pass the event stream through
     *      without a decompressor, so events arrive as they are written; if the
     *      caller explicitly asks for gzip or another compressed encoding, the
     *      client may buffer the response until EOF instead of delivering events
     *      incrementally, so live SSE clients should keep the default identity
     *      encoding.
     *
     *      options contains additional options for the request, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "method": "GET", // request method, inferred as POST when body/json/pack is used
     *          "headers": {}, // extra request headers
     *          "body": null, // request body for methods that carry one
     *          "json": null, // JSON body, implies POST and sets Content-Type
     *          "pack": null, // msgpack body, implies POST and sets Content-Type
     *          "query": {}, // query string parameters
     *          "keepAlive": true, // connection keep-alive setting
     *          "timeout": 0, // request timeout in milliseconds
     *          "httpClient": null, // HttpClient used for the request, the global one by default
     *          "maxLineSize": 1048576, // maximum SSE line size in bytes, 0 disables the limit
     *          "maxEventSize": 67108864 // maximum SSE event data size in bytes, 0 disables the limit
     *      })
     *      ```
     *      The URL and the remaining options are resolved the same way `http.request`
     *      resolves them.
     *
     *      @param url the server address
     *      @param options request options, {} by default
     *
     */
    constructor(url: string, options?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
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
        maxLineSize?: number;
        maxEventSize?: number;
    });

    /**
     * @description Closes the connection and stops reading events
     *
     *      After close() the readyState is CLOSED and no further events are read or
     *      dispatched; events still queued for delivery are cancelled and the HTTP
     *      connection to the server is released. Calling close() during CONNECTING
     *      also closes the source (a late response is discarded and its body closed).
     *      On a server-side sender, close() terminates the chunked stream so that the
     *      client sees the end of the response and raises its `close` event. Closing
     *      an already closed object is harmless, and close() never raises `error`.
     *
     */
    close(): void;

    close(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Closes the connection and stops reading events
     *
     *      After close() the readyState is CLOSED and no further events are read or
     *      dispatched; events still queued for delivery are cancelled and the HTTP
     *      connection to the server is released. Calling close() during CONNECTING
     *      also closes the source (a late response is discarded and its body closed).
     *      On a server-side sender, close() terminates the chunked stream so that the
     *      client sees the end of the response and raises its `close` event. Closing
     *      an already closed object is harmless, and close() never raises `error`.
     *
     */
    closeSync(): void;

    /**
     * @description Closes the connection and stops reading events
     *
     *      After close() the readyState is CLOSED and no further events are read or
     *      dispatched; events still queued for delivery are cancelled and the HTTP
     *      connection to the server is released. Calling close() during CONNECTING
     *      also closes the source (a late response is discarded and its body closed).
     *      On a server-side sender, close() terminates the chunked stream so that the
     *      client sees the end of the response and raises its `close` event. Closing
     *      an already closed object is harmless, and close() never raises `error`.
     *
     */
    closeAsync(): Promise<void>;

    /**
     * @description Sends one event to the client; available on a server-side sender only
     *
     *      The object must be in SENDER state, which is how `sse.upgrade` hands it
     *      to the accept callback; calling send() on a client EventSource throws.
     *
     *      options contains additional options for the event, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "event": "message", // event name, "message" by default
     *          "id": "", // event id; the id line is written only when provided
     *          "retry": 0 // suggested reconnect delay in ms; written only when provided
     *      })
     *      ```
     *      The payload is written as UTF-8: every line of data becomes its own
     *      `data:` line and the event is terminated by an empty line, so a
     *      multi-line string is delivered as one event whose data contains
     *      newlines. LF, CRLF and CR are accepted as line breaks and normalized to
     *      LF in the transmitted `data:` lines. `id` and `event` must not contain CR,
     *      LF or NUL. retry must not be negative. The returned value is the total
     *      number of bytes queued to the connection, including HTTP chunk framing;
     *      a frame is limited to 64 MiB.
     *
     *      Example — sending several named events on one connection:
     *      ```JavaScript
     *      const http = require('http');
     *      const sse = require('sse');
     *
     *      const server = new http.Server(0, {
     *          '/progress': sse.upgrade((sender) => {
     *              sender.send('start', { event: 'status', id: 's1' });
     *              sender.send('half', { event: 'progress' }); // no id, no retry
     *              sender.send('end', { event: 'status', id: 's2' });
     *              sender.close();
     *          })
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const es = new sse.EventSource('http://127.0.0.1:' + port + '/progress');
     *      // status events print "start s1" and "end s2"
     *      es.addEventListener('status', (ev) => console.log('status', ev.data, ev.id));
     *      es.addEventListener('progress', (ev) => console.log('progress', ev.data)); // half
     *      es.onclose = () => server.stop();
     *      es.onerror = (ev) => console.log(ev.reason);
     *      ```
     *
     *      @param data the event data, sent as one or more data lines
     *      @param options event options, {} by default; `id` sets the SSE id field,
     *      `event` sets the event name and `retry` sets the reconnection delay in
     *      milliseconds
     *      @return the byte length of the encoded SSE frame that was queued to the stream
     *
     */
    send(data: string, options?: {
        id?: string;
        event?: string;
        retry?: number;
    }): number;

    send(data: string, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    send(data: string, options: {
        id?: string;
        event?: string;
        retry?: number;
    }, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Sends one event to the client; available on a server-side sender only
     *
     *      The object must be in SENDER state, which is how `sse.upgrade` hands it
     *      to the accept callback; calling send() on a client EventSource throws.
     *
     *      options contains additional options for the event, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "event": "message", // event name, "message" by default
     *          "id": "", // event id; the id line is written only when provided
     *          "retry": 0 // suggested reconnect delay in ms; written only when provided
     *      })
     *      ```
     *      The payload is written as UTF-8: every line of data becomes its own
     *      `data:` line and the event is terminated by an empty line, so a
     *      multi-line string is delivered as one event whose data contains
     *      newlines. LF, CRLF and CR are accepted as line breaks and normalized to
     *      LF in the transmitted `data:` lines. `id` and `event` must not contain CR,
     *      LF or NUL. retry must not be negative. The returned value is the total
     *      number of bytes queued to the connection, including HTTP chunk framing;
     *      a frame is limited to 64 MiB.
     *
     *      Example — sending several named events on one connection:
     *      ```JavaScript
     *      const http = require('http');
     *      const sse = require('sse');
     *
     *      const server = new http.Server(0, {
     *          '/progress': sse.upgrade((sender) => {
     *              sender.send('start', { event: 'status', id: 's1' });
     *              sender.send('half', { event: 'progress' }); // no id, no retry
     *              sender.send('end', { event: 'status', id: 's2' });
     *              sender.close();
     *          })
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const es = new sse.EventSource('http://127.0.0.1:' + port + '/progress');
     *      // status events print "start s1" and "end s2"
     *      es.addEventListener('status', (ev) => console.log('status', ev.data, ev.id));
     *      es.addEventListener('progress', (ev) => console.log('progress', ev.data)); // half
     *      es.onclose = () => server.stop();
     *      es.onerror = (ev) => console.log(ev.reason);
     *      ```
     *
     *      @param data the event data, sent as one or more data lines
     *      @param options event options, {} by default; `id` sets the SSE id field,
     *      `event` sets the event name and `retry` sets the reconnection delay in
     *      milliseconds
     *      @return the byte length of the encoded SSE frame that was queued to the stream
     *
     */
    sendSync(data: string, options?: {
        id?: string;
        event?: string;
        retry?: number;
    }): number;

    /**
     * @description Sends one event to the client; available on a server-side sender only
     *
     *      The object must be in SENDER state, which is how `sse.upgrade` hands it
     *      to the accept callback; calling send() on a client EventSource throws.
     *
     *      options contains additional options for the event, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "event": "message", // event name, "message" by default
     *          "id": "", // event id; the id line is written only when provided
     *          "retry": 0 // suggested reconnect delay in ms; written only when provided
     *      })
     *      ```
     *      The payload is written as UTF-8: every line of data becomes its own
     *      `data:` line and the event is terminated by an empty line, so a
     *      multi-line string is delivered as one event whose data contains
     *      newlines. LF, CRLF and CR are accepted as line breaks and normalized to
     *      LF in the transmitted `data:` lines. `id` and `event` must not contain CR,
     *      LF or NUL. retry must not be negative. The returned value is the total
     *      number of bytes queued to the connection, including HTTP chunk framing;
     *      a frame is limited to 64 MiB.
     *
     *      Example — sending several named events on one connection:
     *      ```JavaScript
     *      const http = require('http');
     *      const sse = require('sse');
     *
     *      const server = new http.Server(0, {
     *          '/progress': sse.upgrade((sender) => {
     *              sender.send('start', { event: 'status', id: 's1' });
     *              sender.send('half', { event: 'progress' }); // no id, no retry
     *              sender.send('end', { event: 'status', id: 's2' });
     *              sender.close();
     *          })
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const es = new sse.EventSource('http://127.0.0.1:' + port + '/progress');
     *      // status events print "start s1" and "end s2"
     *      es.addEventListener('status', (ev) => console.log('status', ev.data, ev.id));
     *      es.addEventListener('progress', (ev) => console.log('progress', ev.data)); // half
     *      es.onclose = () => server.stop();
     *      es.onerror = (ev) => console.log(ev.reason);
     *      ```
     *
     *      @param data the event data, sent as one or more data lines
     *      @param options event options, {} by default; `id` sets the SSE id field,
     *      `event` sets the event name and `retry` sets the reconnection delay in
     *      milliseconds
     *      @return the byte length of the encoded SSE frame that was queued to the stream
     *
     */
    sendAsync(data: string, options?: {
        id?: string;
        event?: string;
        retry?: number;
    }): Promise<number>;

    /**
     * @description Queries the connection state: CONNECTING, OPEN, CLOSED or SENDER
     *
     *      CONNECTING (0) while the request is being made, OPEN (1) after a
     *      text/event-stream response has been accepted, CLOSED (2) after the
     *      stream ended, a fatal error occurred or close() was called. The
     *      constants come from the sse module (`sse.OPEN` and so on), not from the
     *      instance.
     *
     */
    readonly readyState: number;

    /**
     * @description Queries the URL the client connected to
     *
     *      The value is the resolved request URL, including the query string, and
     *      is available immediately after construction.
     *
     */
    readonly url: string;

    /**
     * @description Reports whether the request carries credentials; always false in fibjs
     *
     *      fibjs does not implement the withCredentials behaviour of the browser
     *      EventSource: the property exists for API compatibility, is read only and
     *      is always false, so cookies are handled by the HttpClient that performs
     *      the request.
     *
     */
    readonly withCredentials: boolean;

    /**
     * @description Queries the HttpResponse of the connection
     *
     *      The response is null before the response headers are received and is
     *      available from the `open` event on; it exposes the status, the headers
     *      and the body stream of the text/event-stream response.
     *
     */
    readonly response: Class_HttpResponse | null;

    /**
     * @description Queries and binds the open event, equivalent to on("open", func)
     *
     *      The listener receives a DOMEvent with `type` "open" and `target` set to
     *      this source; the response is available as `es.response` and readyState is
     *      OPEN. The event itself carries no argument data.
     *
     *      @param ev the DOMEvent of the opened connection
     *
     */
    on(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    once(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    off(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    addListener(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    removeListener(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    addEventListener(event: "open", listener: (ev: Class_DOMEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "open", listener: (ev: Class_DOMEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    prependOnceListener(event: "open", listener: (ev: Class_DOMEvent)=>void): this;

    /**
     * @description Queries and binds the open event, equivalent to on("open", func)
     *
     *      The listener receives a DOMEvent with `type` "open" and `target` set to
     *      this source; the response is available as `es.response` and readyState is
     *      OPEN. The event itself carries no argument data.
     *
     *      @param ev the DOMEvent of the opened connection
     *
     */
    onopen: ((ev: Class_DOMEvent)=>void) | null;

    /**
     * @description Queries and binds the error event, equivalent to on("error", func)
     *
     *      The listener receives an ErrorEvent with `type` "error" and `target` set
     *      to this source: `ev.error` is a real Error built from the failure
     *      description and code, `ev.message` and the fibjs extension `ev.reason`
     *      carry "Invalid status: ..." for a non-200 response, "Invalid
     *      Content-Type: ..." for a different content type, or the underlying
     *      transport/parse failure description, and `ev.code` carries the HTTP status
     *      when one was rejected (0 when the failure has no status). Every fatal
     *      error leaves readyState as CLOSED.
     *
     *      @param ev the ErrorEvent carrying the failure code and description
     *
     */
    on(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    once(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    off(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    addListener(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    removeListener(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    addEventListener(event: "error", listener: (ev: Class_ErrorEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "error", listener: (ev: Class_ErrorEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    prependOnceListener(event: "error", listener: (ev: Class_ErrorEvent)=>void): this;

    /**
     * @description Queries and binds the error event, equivalent to on("error", func)
     *
     *      The listener receives an ErrorEvent with `type` "error" and `target` set
     *      to this source: `ev.error` is a real Error built from the failure
     *      description and code, `ev.message` and the fibjs extension `ev.reason`
     *      carry "Invalid status: ..." for a non-200 response, "Invalid
     *      Content-Type: ..." for a different content type, or the underlying
     *      transport/parse failure description, and `ev.code` carries the HTTP status
     *      when one was rejected (0 when the failure has no status). Every fatal
     *      error leaves readyState as CLOSED.
     *
     *      @param ev the ErrorEvent carrying the failure code and description
     *
     */
    onerror: ((ev: Class_ErrorEvent)=>void) | null;

    /**
     * @description Queries and binds the message event, equivalent to on("message", func)
     *
     *      The listener receives a MessageEvent with `type` "message" and `target`
     *      set to this source: `ev.data` is the payload with data lines joined by
     *      "\n" (empty data lines are preserved), `ev.lastEventId` is the persistent
     *      last event id, the fibjs extension `ev.id` is present when the group
     *      carried a non-empty `id:` field and `ev.retry` is the parsed retry value
     *      string or "". Groups without any `data:` field, including comment-only
     *      heartbeats, do not dispatch a message. A group with an `event:` field does
     *      not fire this event; register the named type with addEventListener(name,
     *      func) and receive a MessageEvent with `type` set to that name.
     *
     *      @param ev the MessageEvent carrying the message data and legacy id/retry fields
     *
     */
    on(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    once(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    off(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    addListener(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    removeListener(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    addEventListener(event: "message", listener: (ev: Class_MessageEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "message", listener: (ev: Class_MessageEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    prependOnceListener(event: "message", listener: (ev: Class_MessageEvent)=>void): this;

    /**
     * @description Queries and binds the message event, equivalent to on("message", func)
     *
     *      The listener receives a MessageEvent with `type` "message" and `target`
     *      set to this source: `ev.data` is the payload with data lines joined by
     *      "\n" (empty data lines are preserved), `ev.lastEventId` is the persistent
     *      last event id, the fibjs extension `ev.id` is present when the group
     *      carried a non-empty `id:` field and `ev.retry` is the parsed retry value
     *      string or "". Groups without any `data:` field, including comment-only
     *      heartbeats, do not dispatch a message. A group with an `event:` field does
     *      not fire this event; register the named type with addEventListener(name,
     *      func) and receive a MessageEvent with `type` set to that name.
     *
     *      @param ev the MessageEvent carrying the message data and legacy id/retry fields
     *
     */
    onmessage: ((ev: Class_MessageEvent)=>void) | null;

    /**
     * @description Queries and binds the close event, equivalent to on("close", func)
     *
     *      The listener receives a DOMEvent with `type` "close" and `target` set to
     *      this source; this event fires when the server ends the stream and
     *      readyState becomes CLOSED. Fatal errors are reported through the `error`
     *      event instead and do not raise `close`, and calling close() does not raise
     *      it either.
     *
     *      @param ev the DOMEvent of the closed connection
     *
     */
    on(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    once(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    off(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    addListener(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    removeListener(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    addEventListener(event: "close", listener: (ev: Class_DOMEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "close", listener: (ev: Class_DOMEvent)=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    prependOnceListener(event: "close", listener: (ev: Class_DOMEvent)=>void): this;

    /**
     * @description Queries and binds the close event, equivalent to on("close", func)
     *
     *      The listener receives a DOMEvent with `type` "close" and `target` set to
     *      this source; this event fires when the server ends the stream and
     *      readyState becomes CLOSED. Fatal errors are reported through the `error`
     *      event instead and do not raise `close`, and calling close() does not raise
     *      it either.
     *
     *      @param ev the DOMEvent of the closed connection
     *
     */
    onclose: ((ev: Class_DOMEvent)=>void) | null;

    on(ev: any, func: (...args: any[])=>void): this;

    on(map: FIBJS.EventMap): this;

    once(ev: any, func: (...args: any[])=>void): this;

    once(map: FIBJS.EventMap): this;

    off(ev: any, func: (...args: any[])=>void): this;

    off(ev: any): this;

    off(map: FIBJS.EventMap): this;

    addListener(ev: any, func: (...args: any[])=>void): this;

    addListener(map: FIBJS.EventMap): this;

    removeListener(ev: any, func: (...args: any[])=>void): this;

    removeListener(ev: any): this;

    removeListener(map: FIBJS.EventMap): this;

    addEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(ev: any, func: (...args: any[])=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(ev: any, func: (...args: any[])=>void): this;

    prependListener(map: FIBJS.EventMap): this;

    prependOnceListener(ev: any, func: (...args: any[])=>void): this;

    prependOnceListener(map: FIBJS.EventMap): this;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/AbortSignal.d.ts" />
/// <reference path="../interface/HttpClient.d.ts" />
/// <reference path="../interface/HttpResponse.d.ts" />
/// <reference path="../interface/DOMEvent.d.ts" />
/// <reference path="../interface/ErrorEvent.d.ts" />
/// <reference path="../interface/MessageEvent.d.ts" />
/**
 * The promise variant of the EventSource class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_EventSourcePromise extends Class_EventEmitter {
    /**
     * @description Creates a client and starts reading a text/event-stream response
     *
     *      The constructor returns with readyState CONNECTING and the request runs
     *      in the background; `open` fires after a response with Content-Type
     *      "text/event-stream" is received. `error` fires on an HTTP error, a wrong
     *      content type, a parse-limit failure or a connection failure, and `close`
     *      fires when the server ends the stream. By default the request adds
     *      `Accept: text/event-stream`, `Cache-Control: no-cache` and
     *      `Accept-Encoding: identity` unless the caller sets those headers. The
     *      identity request lets the HTTP client pass the event stream through
     *      without a decompressor, so events arrive as they are written; if the
     *      caller explicitly asks for gzip or another compressed encoding, the
     *      client may buffer the response until EOF instead of delivering events
     *      incrementally, so live SSE clients should keep the default identity
     *      encoding.
     *
     *      options contains additional options for the request, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "method": "GET", // request method, inferred as POST when body/json/pack is used
     *          "headers": {}, // extra request headers
     *          "body": null, // request body for methods that carry one
     *          "json": null, // JSON body, implies POST and sets Content-Type
     *          "pack": null, // msgpack body, implies POST and sets Content-Type
     *          "query": {}, // query string parameters
     *          "keepAlive": true, // connection keep-alive setting
     *          "timeout": 0, // request timeout in milliseconds
     *          "httpClient": null, // HttpClient used for the request, the global one by default
     *          "maxLineSize": 1048576, // maximum SSE line size in bytes, 0 disables the limit
     *          "maxEventSize": 67108864 // maximum SSE event data size in bytes, 0 disables the limit
     *      })
     *      ```
     *      The URL and the remaining options are resolved the same way `http.request`
     *      resolves them.
     *
     *      @param url the server address
     *      @param options request options, {} by default
     *
     */
    constructor(url: string, options?: {
        method?: string;
        protocol?: string;
        host?: string;
        hostname?: string;
        port?: string | number;
        pathname?: string;
        path?: string;
        auth?: string;
        query?: any;
        headers?: FIBJS.HeadersInit | null;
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
        maxLineSize?: number;
        maxEventSize?: number;
    });

    /**
     * @description Closes the connection and stops reading events
     *
     *      After close() the readyState is CLOSED and no further events are read or
     *      dispatched; events still queued for delivery are cancelled and the HTTP
     *      connection to the server is released. Calling close() during CONNECTING
     *      also closes the source (a late response is discarded and its body closed).
     *      On a server-side sender, close() terminates the chunked stream so that the
     *      client sees the end of the response and raises its `close` event. Closing
     *      an already closed object is harmless, and close() never raises `error`.
     *
     */
    close(): Promise<void>;

    /**
     * @description Closes the connection and stops reading events
     *
     *      After close() the readyState is CLOSED and no further events are read or
     *      dispatched; events still queued for delivery are cancelled and the HTTP
     *      connection to the server is released. Calling close() during CONNECTING
     *      also closes the source (a late response is discarded and its body closed).
     *      On a server-side sender, close() terminates the chunked stream so that the
     *      client sees the end of the response and raises its `close` event. Closing
     *      an already closed object is harmless, and close() never raises `error`.
     *
     */
    closeSync(): void;

    /**
     * @description Closes the connection and stops reading events
     *
     *      After close() the readyState is CLOSED and no further events are read or
     *      dispatched; events still queued for delivery are cancelled and the HTTP
     *      connection to the server is released. Calling close() during CONNECTING
     *      also closes the source (a late response is discarded and its body closed).
     *      On a server-side sender, close() terminates the chunked stream so that the
     *      client sees the end of the response and raises its `close` event. Closing
     *      an already closed object is harmless, and close() never raises `error`.
     *
     */
    closeAsync(): Promise<void>;

    /**
     * @description Sends one event to the client; available on a server-side sender only
     *
     *      The object must be in SENDER state, which is how `sse.upgrade` hands it
     *      to the accept callback; calling send() on a client EventSource throws.
     *
     *      options contains additional options for the event, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "event": "message", // event name, "message" by default
     *          "id": "", // event id; the id line is written only when provided
     *          "retry": 0 // suggested reconnect delay in ms; written only when provided
     *      })
     *      ```
     *      The payload is written as UTF-8: every line of data becomes its own
     *      `data:` line and the event is terminated by an empty line, so a
     *      multi-line string is delivered as one event whose data contains
     *      newlines. LF, CRLF and CR are accepted as line breaks and normalized to
     *      LF in the transmitted `data:` lines. `id` and `event` must not contain CR,
     *      LF or NUL. retry must not be negative. The returned value is the total
     *      number of bytes queued to the connection, including HTTP chunk framing;
     *      a frame is limited to 64 MiB.
     *
     *      Example — sending several named events on one connection:
     *      ```JavaScript
     *      const http = require('http');
     *      const sse = require('sse');
     *
     *      const server = new http.Server(0, {
     *          '/progress': sse.upgrade((sender) => {
     *              sender.send('start', { event: 'status', id: 's1' });
     *              sender.send('half', { event: 'progress' }); // no id, no retry
     *              sender.send('end', { event: 'status', id: 's2' });
     *              sender.close();
     *          })
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const es = new sse.EventSource('http://127.0.0.1:' + port + '/progress');
     *      // status events print "start s1" and "end s2"
     *      es.addEventListener('status', (ev) => console.log('status', ev.data, ev.id));
     *      es.addEventListener('progress', (ev) => console.log('progress', ev.data)); // half
     *      es.onclose = () => server.stop();
     *      es.onerror = (ev) => console.log(ev.reason);
     *      ```
     *
     *      @param data the event data, sent as one or more data lines
     *      @param options event options, {} by default; `id` sets the SSE id field,
     *      `event` sets the event name and `retry` sets the reconnection delay in
     *      milliseconds
     *      @return the byte length of the encoded SSE frame that was queued to the stream
     *
     */
    send(data: string, options?: {
        id?: string;
        event?: string;
        retry?: number;
    }): Promise<number>;

    /**
     * @description Sends one event to the client; available on a server-side sender only
     *
     *      The object must be in SENDER state, which is how `sse.upgrade` hands it
     *      to the accept callback; calling send() on a client EventSource throws.
     *
     *      options contains additional options for the event, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "event": "message", // event name, "message" by default
     *          "id": "", // event id; the id line is written only when provided
     *          "retry": 0 // suggested reconnect delay in ms; written only when provided
     *      })
     *      ```
     *      The payload is written as UTF-8: every line of data becomes its own
     *      `data:` line and the event is terminated by an empty line, so a
     *      multi-line string is delivered as one event whose data contains
     *      newlines. LF, CRLF and CR are accepted as line breaks and normalized to
     *      LF in the transmitted `data:` lines. `id` and `event` must not contain CR,
     *      LF or NUL. retry must not be negative. The returned value is the total
     *      number of bytes queued to the connection, including HTTP chunk framing;
     *      a frame is limited to 64 MiB.
     *
     *      Example — sending several named events on one connection:
     *      ```JavaScript
     *      const http = require('http');
     *      const sse = require('sse');
     *
     *      const server = new http.Server(0, {
     *          '/progress': sse.upgrade((sender) => {
     *              sender.send('start', { event: 'status', id: 's1' });
     *              sender.send('half', { event: 'progress' }); // no id, no retry
     *              sender.send('end', { event: 'status', id: 's2' });
     *              sender.close();
     *          })
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const es = new sse.EventSource('http://127.0.0.1:' + port + '/progress');
     *      // status events print "start s1" and "end s2"
     *      es.addEventListener('status', (ev) => console.log('status', ev.data, ev.id));
     *      es.addEventListener('progress', (ev) => console.log('progress', ev.data)); // half
     *      es.onclose = () => server.stop();
     *      es.onerror = (ev) => console.log(ev.reason);
     *      ```
     *
     *      @param data the event data, sent as one or more data lines
     *      @param options event options, {} by default; `id` sets the SSE id field,
     *      `event` sets the event name and `retry` sets the reconnection delay in
     *      milliseconds
     *      @return the byte length of the encoded SSE frame that was queued to the stream
     *
     */
    sendSync(data: string, options?: {
        id?: string;
        event?: string;
        retry?: number;
    }): number;

    /**
     * @description Sends one event to the client; available on a server-side sender only
     *
     *      The object must be in SENDER state, which is how `sse.upgrade` hands it
     *      to the accept callback; calling send() on a client EventSource throws.
     *
     *      options contains additional options for the event, the supported contents are as follows:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "event": "message", // event name, "message" by default
     *          "id": "", // event id; the id line is written only when provided
     *          "retry": 0 // suggested reconnect delay in ms; written only when provided
     *      })
     *      ```
     *      The payload is written as UTF-8: every line of data becomes its own
     *      `data:` line and the event is terminated by an empty line, so a
     *      multi-line string is delivered as one event whose data contains
     *      newlines. LF, CRLF and CR are accepted as line breaks and normalized to
     *      LF in the transmitted `data:` lines. `id` and `event` must not contain CR,
     *      LF or NUL. retry must not be negative. The returned value is the total
     *      number of bytes queued to the connection, including HTTP chunk framing;
     *      a frame is limited to 64 MiB.
     *
     *      Example — sending several named events on one connection:
     *      ```JavaScript
     *      const http = require('http');
     *      const sse = require('sse');
     *
     *      const server = new http.Server(0, {
     *          '/progress': sse.upgrade((sender) => {
     *              sender.send('start', { event: 'status', id: 's1' });
     *              sender.send('half', { event: 'progress' }); // no id, no retry
     *              sender.send('end', { event: 'status', id: 's2' });
     *              sender.close();
     *          })
     *      });
     *      server.start();
     *      const port = server.socket.localPort;
     *
     *      const es = new sse.EventSource('http://127.0.0.1:' + port + '/progress');
     *      // status events print "start s1" and "end s2"
     *      es.addEventListener('status', (ev) => console.log('status', ev.data, ev.id));
     *      es.addEventListener('progress', (ev) => console.log('progress', ev.data)); // half
     *      es.onclose = () => server.stop();
     *      es.onerror = (ev) => console.log(ev.reason);
     *      ```
     *
     *      @param data the event data, sent as one or more data lines
     *      @param options event options, {} by default; `id` sets the SSE id field,
     *      `event` sets the event name and `retry` sets the reconnection delay in
     *      milliseconds
     *      @return the byte length of the encoded SSE frame that was queued to the stream
     *
     */
    sendAsync(data: string, options?: {
        id?: string;
        event?: string;
        retry?: number;
    }): Promise<number>;

    /**
     * @description Queries the connection state: CONNECTING, OPEN, CLOSED or SENDER
     *
     *      CONNECTING (0) while the request is being made, OPEN (1) after a
     *      text/event-stream response has been accepted, CLOSED (2) after the
     *      stream ended, a fatal error occurred or close() was called. The
     *      constants come from the sse module (`sse.OPEN` and so on), not from the
     *      instance.
     *
     */
    readonly readyState: number;

    /**
     * @description Queries the URL the client connected to
     *
     *      The value is the resolved request URL, including the query string, and
     *      is available immediately after construction.
     *
     */
    readonly url: string;

    /**
     * @description Reports whether the request carries credentials; always false in fibjs
     *
     *      fibjs does not implement the withCredentials behaviour of the browser
     *      EventSource: the property exists for API compatibility, is read only and
     *      is always false, so cookies are handled by the HttpClient that performs
     *      the request.
     *
     */
    readonly withCredentials: boolean;

    /**
     * @description Queries the HttpResponse of the connection
     *
     *      The response is null before the response headers are received and is
     *      available from the `open` event on; it exposes the status, the headers
     *      and the body stream of the text/event-stream response.
     *
     */
    readonly response: Class_HttpResponsePromise | null;

    /**
     * @description Queries and binds the open event, equivalent to on("open", func)
     *
     *      The listener receives a DOMEvent with `type` "open" and `target` set to
     *      this source; the response is available as `es.response` and readyState is
     *      OPEN. The event itself carries no argument data.
     *
     *      @param ev the DOMEvent of the opened connection
     *
     */
    onopen: ((ev: Class_DOMEvent)=>void) | null;

    /**
     * @description Queries and binds the error event, equivalent to on("error", func)
     *
     *      The listener receives an ErrorEvent with `type` "error" and `target` set
     *      to this source: `ev.error` is a real Error built from the failure
     *      description and code, `ev.message` and the fibjs extension `ev.reason`
     *      carry "Invalid status: ..." for a non-200 response, "Invalid
     *      Content-Type: ..." for a different content type, or the underlying
     *      transport/parse failure description, and `ev.code` carries the HTTP status
     *      when one was rejected (0 when the failure has no status). Every fatal
     *      error leaves readyState as CLOSED.
     *
     *      @param ev the ErrorEvent carrying the failure code and description
     *
     */
    onerror: ((ev: Class_ErrorEvent)=>void) | null;

    /**
     * @description Queries and binds the message event, equivalent to on("message", func)
     *
     *      The listener receives a MessageEvent with `type` "message" and `target`
     *      set to this source: `ev.data` is the payload with data lines joined by
     *      "\n" (empty data lines are preserved), `ev.lastEventId` is the persistent
     *      last event id, the fibjs extension `ev.id` is present when the group
     *      carried a non-empty `id:` field and `ev.retry` is the parsed retry value
     *      string or "". Groups without any `data:` field, including comment-only
     *      heartbeats, do not dispatch a message. A group with an `event:` field does
     *      not fire this event; register the named type with addEventListener(name,
     *      func) and receive a MessageEvent with `type` set to that name.
     *
     *      @param ev the MessageEvent carrying the message data and legacy id/retry fields
     *
     */
    onmessage: ((ev: Class_MessageEvent)=>void) | null;

    /**
     * @description Queries and binds the close event, equivalent to on("close", func)
     *
     *      The listener receives a DOMEvent with `type` "close" and `target` set to
     *      this source; this event fires when the server ends the stream and
     *      readyState becomes CLOSED. Fatal errors are reported through the `error`
     *      event instead and do not raise `close`, and calling close() does not raise
     *      it either.
     *
     *      @param ev the DOMEvent of the closed connection
     *
     */
    onclose: ((ev: Class_DOMEvent)=>void) | null;

}


declare namespace Class_EventSource {
    const promises: FIBJS.GeneralObject;
}
