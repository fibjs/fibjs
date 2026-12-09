/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Message.d.ts" />
/// <reference path="../interface/HttpHandler.d.ts" />
/// <reference path="../interface/Handler.d.ts" />
/// <reference path="../interface/Chain.d.ts" />
/// <reference path="../interface/Routing.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * The promise variant of the mq module: async members return a Promise as their primary form.
 */
declare module 'mq/promises' {
    /**
     * @description Creates a message object, see Message
     *
     *      The static exposes the Message class, so `new mq.Message()` builds the
     *      generic message used by routing and chains: the value carries the matched
     *      address, params carries the captured groups, and the body carries the
     *      payload.
     *
     *      Example — build a message and feed it to the pipeline:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.value = '/hello';
     *      console.log(msg.value); // /hello
     *      console.log(msg.params.length); // 0
     *      ```
     *
     */
    const Message: typeof Class_Message;

    type Message = Class_MessagePromise;

    /**
     * @description Creates an http protocol handler object, see HttpHandler
     *
     *      The static exposes the HttpHandler class, the same object as
     *      `http.Handler`; it wraps a handler and runs the HTTP server side of a
     *      stream (request parsing, keep-alive, response sending and the response
     *      options).
     *
     *      Example — build one and read its default limits:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const hdlr = new mq.HttpHandler((req, res) => res.write('ok'));
     *      hdlr.maxBodySize = 8;
     *      console.log(hdlr.maxBodySize); // 8
     *      console.log(hdlr.isRouting()); // false
     *      ```
     *
     */
    const HttpHandler: typeof Class_HttpHandler;

    type HttpHandler = Class_HttpHandlerPromise;

    /**
     * @description Creates a message handler object from any accepted form
     *
     *      The constructor converts its argument and returns the concrete handler of
     *      the matching form:
     *      - Function: a JavaScript handler, called with the message; its return
     *        value is ignored;
     *      - array: a Chain, run in order;
     *      - routing map object: a Routing (see Routing);
     *      - path/address string: a file handler (a directory) or an
     *        HttpRepeater (an `http(s)://` address).
     *      The declared union also accepts a Handler object in parameter positions,
     *      but constructing from one is not a supported conversion; build the
     *      concrete class directly instead.
     *
     *      Example — convert a handling function and run it:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const hdlr = new mq.Handler((v) => console.log('called with ' + v.value));
     *
     *      const msg = new mq.Message();
     *      msg.value = 'data';
     *      mq.invoke(hdlr, msg);
     *      ```
     *
     */
    const Handler: typeof Class_Handler;

    type Handler = Class_HandlerPromise;

    /**
     * @description Creates a message handler chain processing object, see Chain
     *
     *      The static exposes the Chain class: `new mq.Chain([...])` links the
     *      handlers and runs them in order, each of them receiving the same message.
     *
     *      Example — append a handler and run the chain:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const chain = new mq.Chain([(v) => console.log('first')]);
     *      chain.append((v) => console.log('second'));
     *
     *      mq.invoke(chain, new mq.Message());
     *      ```
     *
     */
    const Chain: typeof Class_Chain;

    type Chain = Class_ChainPromise;

    /**
     * @description Creates a message handler routing object, see Routing
     *
     *      The static exposes the Routing class: `new mq.Routing(map)` turns a map of
     *      patterns into a router, `new mq.Routing()` builds an empty one and the
     *      method helpers (get/post/...) add rules one by one.
     *
     *      Example — a map with one rule:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.value = '/ping';
     *
     *      mq.invoke(new mq.Routing({ '/ping': (req) => console.log('pong') }), msg);
     *      ```
     *
     */
    const Routing: typeof Class_Routing;

    type Routing = Class_RoutingPromise;

    /**
     * @description Creates an empty handler object; this handler does nothing and returns directly
     *
     *      The returned handler has no routing behavior and no side effects: it is
     *      useful as a placeholder in a chain, as the fallback of a routing. It does
     *      not terminate a Chain by itself; call msg.end()/res.end() to stop the
     *      pipeline.
     *
     *      Example — an empty handler is a no-op:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const empty = mq.nullHandler();
     *      console.log(empty.isRouting()); // false
     *      ```
     *      @return returns the empty handling function
     *
     */
    function nullHandler(): Class_Handler;

    /**
     * @description Processes a message or object with the given handler
     *
     *      Unlike invoke of a handler, this method repeatedly follows the next handler
     *      returned by native handlers until null, so a single call runs the whole
     *      native pipeline. The handler may be given in any of the usual forms:
     *      - a built-in Handler object, used as it is;
     *      - an array of handlers, equivalent to `new mq.Chain(hdlr)`, see Chain;
     *      - a handling function `(v, ...params) => void`, called with the message;
     *        its return value is ignored;
     *      - a routing map object, whose values are handlers in these same forms,
     *        equivalent to `new mq.Routing(hdlr)`, see Routing;
     *      - a path/address string, converted through the Handler constructor.
     *
     *      The method is asynchronous: it blocks the current fiber when called
     *      without a callback, or completes through the trailing callback or the
     *      promise form.
     *
     *      Example — the trailing callback form:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.value = 'callback';
     *
     *      mq.invoke((v) => console.log('invoked ' + v.value), msg, (err) => {
     *          console.log('callback: ' + (err ? err.message : 'ok'));
     *      });
     *      ```
     *      @param hdlr the handler to run
     *      @param v specifies the message or object to process
     *
     */
    function invoke(hdlr: Class_Handler | Class_HandlerPromise | FIBJS.HandlerMap | string | ((v: Class_object, ...params: any[])=>void) | (Class_Handler | Class_HandlerPromise | FIBJS.HandlerMap | string | ((v: Class_object, ...params: any[])=>void))[], v: Class_object): Promise<void>;

    /**
     * @description Processes a message or object with the given handler
     *
     *      Unlike invoke of a handler, this method repeatedly follows the next handler
     *      returned by native handlers until null, so a single call runs the whole
     *      native pipeline. The handler may be given in any of the usual forms:
     *      - a built-in Handler object, used as it is;
     *      - an array of handlers, equivalent to `new mq.Chain(hdlr)`, see Chain;
     *      - a handling function `(v, ...params) => void`, called with the message;
     *        its return value is ignored;
     *      - a routing map object, whose values are handlers in these same forms,
     *        equivalent to `new mq.Routing(hdlr)`, see Routing;
     *      - a path/address string, converted through the Handler constructor.
     *
     *      The method is asynchronous: it blocks the current fiber when called
     *      without a callback, or completes through the trailing callback or the
     *      promise form.
     *
     *      Example — the trailing callback form:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.value = 'callback';
     *
     *      mq.invoke((v) => console.log('invoked ' + v.value), msg, (err) => {
     *          console.log('callback: ' + (err ? err.message : 'ok'));
     *      });
     *      ```
     *      @param hdlr the handler to run
     *      @param v specifies the message or object to process
     *
     */
    function invokeSync(hdlr: Class_Handler | Class_HandlerPromise | FIBJS.HandlerMap | string | ((v: Class_object, ...params: any[])=>void) | (Class_Handler | Class_HandlerPromise | FIBJS.HandlerMap | string | ((v: Class_object, ...params: any[])=>void))[], v: Class_object): void;

    /**
     * @description Processes a message or object with the given handler
     *
     *      Unlike invoke of a handler, this method repeatedly follows the next handler
     *      returned by native handlers until null, so a single call runs the whole
     *      native pipeline. The handler may be given in any of the usual forms:
     *      - a built-in Handler object, used as it is;
     *      - an array of handlers, equivalent to `new mq.Chain(hdlr)`, see Chain;
     *      - a handling function `(v, ...params) => void`, called with the message;
     *        its return value is ignored;
     *      - a routing map object, whose values are handlers in these same forms,
     *        equivalent to `new mq.Routing(hdlr)`, see Routing;
     *      - a path/address string, converted through the Handler constructor.
     *
     *      The method is asynchronous: it blocks the current fiber when called
     *      without a callback, or completes through the trailing callback or the
     *      promise form.
     *
     *      Example — the trailing callback form:
     *      ```JavaScript
     *      const mq = require('mq');
     *
     *      const msg = new mq.Message();
     *      msg.value = 'callback';
     *
     *      mq.invoke((v) => console.log('invoked ' + v.value), msg, (err) => {
     *          console.log('callback: ' + (err ? err.message : 'ok'));
     *      });
     *      ```
     *      @param hdlr the handler to run
     *      @param v specifies the message or object to process
     *
     */
    function invokeAsync(hdlr: Class_Handler | Class_HandlerPromise | FIBJS.HandlerMap | string | ((v: Class_object, ...params: any[])=>void) | (Class_Handler | Class_HandlerPromise | FIBJS.HandlerMap | string | ((v: Class_object, ...params: any[])=>void))[], v: Class_object): Promise<void>;


    type HandlerFunction = FIBJS.HandlerFunction;
    type HandlerMap = FIBJS.HandlerMap;
}


declare module "mq" {
    const promises: typeof import("mq/promises");
}
