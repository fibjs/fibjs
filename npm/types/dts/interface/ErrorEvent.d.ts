/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/DOMEvent.d.ts" />
/**
 * @description ErrorEvent is the DOM event carrying an error description
 *
 *  ErrorEvent extends the DOM Event class with `message`, `filename`, `lineno`,
 *  `colno` and `error`. Construct one with `new ErrorEvent(type, eventInitDict)`
 *  for synthetic errors; WebSocket and EventSource listeners receive one as their
 *  `error` payload, where `message` carries the readable failure description,
 *  `error` is a real Error constructed from the failure description and code, and
 *  the runtime keeps the additional protocol or transport fields available on the
 *  event object (for example `code`, `reason`, `errno`, `syscall` and `hostname`).
 *
 *  Concepts:
 *
 *  - **Event semantics**: `type` is required and the `bubbles`, `cancelable` and
 *    `composed` flags come from ErrorEventInit (or the inherited EventInit
 *    fields); `preventDefault()` updates `defaultPrevented` only when the event
 *    is cancelable.
 *  - **Error value**: for a constructed event, `error` holds the value supplied in
 *    the init dictionary, including an explicit null, and defaults to null when
 *    the key is omitted. Runtime-emitted WebSocket and EventSource error events
 *    populate `error` with a real Error whose `message` is the failure description
 *    (or a code-based message when the description is empty) and whose `code`
 *    matches the event code; the other fields are read-only.
 *  - **Emitted events**: WebSocket and EventSource error events are instances of
 *    ErrorEvent whose `target` is the emitting object, so `instanceof ErrorEvent`
 *    and `instanceof Event` identify them while the real `error` value and the
 *    legacy extension fields remain readable.
 *
 *  Example 1 — construct an error event and read its fields:
 *  ```JavaScript
 *  const ev = new ErrorEvent('error', { message: 'failed', lineno: 7, colno: 2 });
 *  console.log(ev.type, ev.message, ev.lineno, ev.colno); // error failed 7 2
 *  ```
 *
 *  Example 2 — the default fields of a constructed error event:
 *  ```JavaScript
 *  const ev = new ErrorEvent('error');
 *  console.log(JSON.stringify(ev.message), ev.lineno, ev.error); // "" 0 null
 *  ```
 *
 *  Example 3 — flags inherited from Event:
 *  ```JavaScript
 *  const ev = new ErrorEvent('error', { bubbles: true, cancelable: true });
 *  ev.preventDefault();
 *  console.log(ev.bubbles, ev.cancelable, ev.defaultPrevented); // true true true
 *  ```
 *
 */
declare class Class_ErrorEvent extends Class_DOMEvent {
    /**
     * @description Creates an error event
     *
     *      `type` is the event name, usually `error`; `eventInitDict` supplies the
     *      message, optional source location and the error value in addition to the
     *      inherited EventInit flags. A non-string `type` or a non-object dictionary
     *      throws TypeError [20005].
     *
     *      Example — construct an error event with a message:
     *      ```JavaScript
     *      const ev = new ErrorEvent('error', { message: 'bad input' });
     *      console.log(ev.type, ev.message); // error bad input
     *      ```
     *
     *      @param type event type, a required string
     *      @param eventInitDict optional error event initialization dictionary
     *
     */
    constructor(type: string, eventInitDict?: {
        bubbles?: boolean;
        cancelable?: boolean;
        composed?: boolean;
        message?: string;
        filename?: string;
        lineno?: number;
        colno?: number;
        error?: any | null;
    });

    /**
     * @description The readable description of the error
     *
     *      The message supplied in the init dictionary, or the failure description of
     *      an emitted WebSocket or EventSource error event. The property is read-only
     *      and defaults to the empty string.
     *
     *      Example — read the error message:
     *      ```JavaScript
     *      const ev = new ErrorEvent('error', { message: 'network down' });
     *      console.log(ev.message); // network down
     *      ```
     *
     */
    readonly message: string;

    /**
     * @description The source file associated with the error
     *
     *      The script file name supplied in the init dictionary; emitted protocol and
     *      transport errors leave it empty. The property is read-only and defaults to
     *      "".
     *
     *      Example — read the source filename:
     *      ```JavaScript
     *      const ev = new ErrorEvent('error', { filename: 'main.js' });
     *      console.log(ev.filename); // main.js
     *      ```
     *
     */
    readonly filename: string;

    /**
     * @description The line number of the error
     *
     *      The line coordinate supplied in the init dictionary, or 0 when none was
     *      provided. The property is read-only.
     *
     *      Example — read the line number:
     *      ```JavaScript
     *      const ev = new ErrorEvent('error', { lineno: 42 });
     *      console.log(ev.lineno); // 42
     *      ```
     *
     */
    readonly lineno: number;

    /**
     * @description The column number of the error
     *
     *      The column coordinate supplied in the init dictionary, or 0 when none was
     *      provided. The property is read-only.
     *
     *      Example — read the column number:
     *      ```JavaScript
     *      const ev = new ErrorEvent('error', { colno: 3 });
     *      console.log(ev.colno); // 3
     *      ```
     *
     */
    readonly colno: number;

    /**
     * @description The error value associated with the event
     *
     *      The value passed as `eventInitDict.error` (an explicit null is preserved),
     *      or null when the key was omitted on a constructed event. WebSocket and
     *      EventSource emitted error events populate it with a real Error built from
     *      their failure reason and code. The property is read-only.
     *
     *      Example — carry an Error instance:
     *      ```JavaScript
     *      const cause = new Error('cause');
     *      const ev = new ErrorEvent('error', { error: cause });
     *      console.log(ev.error === cause); // true
     *      ```
     *
     */
    readonly error: any;

}

