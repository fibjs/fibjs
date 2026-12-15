/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/DOMEvent.d.ts" />
/**
 * @description CloseEvent is the DOM event carrying the result of a WebSocket close handshake
 *
 *  CloseEvent extends the DOM Event class with `code`, `reason` and `wasClean`.
 *  `new CloseEvent(type, eventInitDict)` builds one explicitly and WebSocket
 *  listeners receive one as the `close` payload: `code` is 1000 for a normal
 *  closure, 1006 for a lost connection and 3000-4999 for application codes;
 *  `reason` is the text sent by the peer; `wasClean` is true when the closing
 *  handshake completed and false for abnormal closures.
 *
 *  Concepts:
 *
 *  - **Event semantics**: `type` is required and the `bubbles`, `cancelable` and
 *    `composed` flags come from the CloseEventInit dictionary (which also carries
 *    the inherited EventInit flags); `preventDefault()` latches `defaultPrevented`
 *    only when `cancelable` is true.
 *  - **Read-only fields**: `code`, `reason` and `wasClean` reflect the init
 *    dictionary and cannot be changed after construction; assigning to them is
 *    ignored.
 *  - **Emitted events**: WebSocket listeners receive a CloseEvent whose `target`
 *    is the WebSocket instance, so `event.target` identifies the connection.
 *
 *  Example 1 — construct a close event and read its fields:
 *  ```JavaScript
 *  const ev = new CloseEvent('close', { code: 1000, reason: 'normal', wasClean: true });
 *  console.log(ev.type, ev.code, ev.reason, ev.wasClean); // close 1000 normal true
 *  ```
 *
 *  Example 2 — the default fields of a constructed close event:
 *  ```JavaScript
 *  const ev = new CloseEvent('close');
 *  console.log(ev.code, JSON.stringify(ev.reason), ev.wasClean); // 0 "" false
 *  ```
 *
 *  Example 3 — flags inherited from Event:
 *  ```JavaScript
 *  const ev = new CloseEvent('close', { bubbles: true, cancelable: true, code: 1000 });
 *  ev.preventDefault();
 *  console.log(ev.bubbles, ev.cancelable, ev.defaultPrevented); // true true true
 *  ```
 *
 */
declare class Class_CloseEvent extends Class_DOMEvent {
    /**
     * @description Creates a close event
     *
     *      `type` is the event name, usually `close`; `eventInitDict` carries the
     *      close code, reason and cleanliness plus the inherited EventInit flags. A
     *      non-string `type` or a non-object dictionary throws TypeError [20005].
     *
     *      Example — construct a close event:
     *      ```JavaScript
     *      const ev = new CloseEvent('close', { code: 1001, reason: 'going away' });
     *      console.log(ev.type, ev.code, ev.reason); // close 1001 going away
     *      ```
     *
     *      @param type event type, a required string
     *      @param eventInitDict optional close event initialization dictionary
     *
     */
    constructor(type: string, eventInitDict?: {
        bubbles?: boolean;
        cancelable?: boolean;
        composed?: boolean;
        code?: number;
        reason?: string;
        wasClean?: boolean;
    });

    /**
     * @description The close status code
     *
     *      The numeric close code carried by the event: 1000 for a normal closure,
     *      1006 for an abnormal closure without a handshake and 3000-4999 for
     *      application-defined codes. The property is read-only and defaults to 0.
     *
     *      Example — read the close code:
     *      ```JavaScript
     *      const ev = new CloseEvent('close', { code: 1000 });
     *      console.log(ev.code); // 1000
     *      ```
     *
     */
    readonly code: number;

    /**
     * @description The close reason text
     *
     *      The UTF-8 reason sent with the closing frame, or the empty string when the
     *      peer supplied no reason. The property is read-only and defaults to "".
     *
     *      Example — read the close reason:
     *      ```JavaScript
     *      const ev = new CloseEvent('close', { reason: 'done' });
     *      console.log(ev.reason); // done
     *      ```
     *
     */
    readonly reason: string;

    /**
     * @description Whether the connection closed cleanly
     *
     *      True when the closing handshake completed and the close frame was received
     *      as expected; false for an abnormal closure such as code 1006. The property
     *      is read-only and defaults to false.
     *
     *      Example — check the clean-close flag:
     *      ```JavaScript
     *      const ev = new CloseEvent('close', { wasClean: true });
     *      console.log(ev.wasClean); // true
     *      ```
     *
     */
    readonly wasClean: boolean;

}

