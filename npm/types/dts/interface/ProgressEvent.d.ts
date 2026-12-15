/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/DOMEvent.d.ts" />
/**
 * @description ProgressEvent is the DOM event reporting the progress of an operation
 *
 *  ProgressEvent extends the DOM Event class with `lengthComputable`, `loaded`
 *  and `total`. It is constructed directly with `new ProgressEvent(type,
 *  eventInitDict)` and carries the progress counters as read-only properties,
 *  together with the inherited event type, flags and cancellation methods.
 *
 *  Concepts:
 *
 *  - **Event semantics**: `type` is required and the `bubbles`, `cancelable` and
 *    `composed` flags come from ProgressEventInit (or the inherited EventInit
 *    fields); `preventDefault()` updates `defaultPrevented` only when the event
 *    is cancelable.
 *  - **Progress fields**: `lengthComputable` is true only when the init
 *    dictionary sets it to true, `loaded` counts the units transferred so far and
 *    `total` is the total size (0 when not computable). All three are read-only.
 *  - **Target**: a directly constructed event has a null `target`; emitted events
 *    carry the object that dispatched them.
 *
 *  Example 1 — construct a progress event and read its counters:
 *  ```JavaScript
 *  const ev = new ProgressEvent('progress', { lengthComputable: true, loaded: 5, total: 10 });
 *  console.log(ev.type, ev.loaded, ev.total, ev.lengthComputable); // progress 5 10 true
 *  ```
 *
 *  Example 2 — the default fields of a constructed progress event:
 *  ```JavaScript
 *  const ev = new ProgressEvent('progress');
 *  console.log(ev.lengthComputable, ev.loaded, ev.total); // false 0 0
 *  ```
 *
 *  Example 3 — flags inherited from Event:
 *  ```JavaScript
 *  const ev = new ProgressEvent('load', { bubbles: true, loaded: 1 });
 *  console.log(ev.bubbles, ev.loaded); // true 1
 *  ```
 *
 */
declare class Class_ProgressEvent extends Class_DOMEvent {
    /**
     * @description Creates a progress event
     *
     *      `type` is the event name, such as progress or load; `eventInitDict`
     *      provides the progress counters and the inherited EventInit flags. A
     *      non-string `type` or a non-object dictionary throws TypeError [20005].
     *
     *      Example — construct a progress event:
     *      ```JavaScript
     *      const ev = new ProgressEvent('load', { loaded: 3 });
     *      console.log(ev.type, ev.loaded); // load 3
     *      ```
     *
     *      @param type event type, a required string
     *      @param eventInitDict optional progress event initialization dictionary
     *
     */
    constructor(type: string, eventInitDict?: {
        bubbles?: boolean;
        cancelable?: boolean;
        composed?: boolean;
        lengthComputable?: boolean;
        loaded?: number;
        total?: number;
    });

    /**
     * @description Whether the total number of units is known
     *
     *      True when the init dictionary sets `lengthComputable` to true, meaning
     *      `total` is meaningful; false otherwise. The property is read-only and
     *      defaults to false.
     *
     *      Example — check whether the total is known:
     *      ```JavaScript
     *      const ev = new ProgressEvent('progress', { lengthComputable: true, total: 8 });
     *      console.log(ev.lengthComputable); // true
     *      ```
     *
     */
    readonly lengthComputable: boolean;

    /**
     * @description The number of units transferred so far
     *
     *      The loaded counter supplied in the init dictionary, or 0 when omitted.
     *      The property is read-only.
     *
     *      Example — read the loaded count:
     *      ```JavaScript
     *      const ev = new ProgressEvent('progress', { loaded: 12 });
     *      console.log(ev.loaded); // 12
     *      ```
     *
     */
    readonly loaded: number;

    /**
     * @description The total number of units when known
     *
     *      The total counter supplied in the init dictionary, or 0 when omitted or
     *      unknown. The property is read-only.
     *
     *      Example — read the total count:
     *      ```JavaScript
     *      const ev = new ProgressEvent('progress', { total: 100 });
     *      console.log(ev.total); // 100
     *      ```
     *
     */
    readonly total: number;

}

