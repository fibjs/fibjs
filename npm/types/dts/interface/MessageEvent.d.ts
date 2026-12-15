/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/DOMEvent.d.ts" />
/// <reference path="../interface/MessagePort.d.ts" />
/**
 * @description MessageEvent is the object a MessagePort delivers for a received message; the payload is available in its `data` property
 *
 *  Instances are produced by `MessageChannel` ports when they receive a message, and the constructor
 *  `new MessageEvent('message', { data })` creates one directly for tests or synthetic events.
 *  MessageEvent extends DOMEvent, so it carries the event flags and methods of Event; fibjs
 *  implements the part of the MDN MessageEvent that messages use: `data` and `type` carry the real
 *  values, while `origin`, `lastEventId`, `source` and `ports` exist but hold their defaults.
 *
 *  Concepts:
 *
 *  - **Payload only**: `data` holds the value produced by the sender's structured clone when the
 *    event comes from a port, or the value passed to the constructor as-is (no clone).
 *  - **DOM event subclass**: the object is a DOMEvent (`instanceof Event` is true),
 *    so the inherited `bubbles`, `cancelable`, `composed`, `target` and
 *    `preventDefault()` members work; fibjs has no DOM dispatch pipeline, so
 *    `target` is null unless an emitting object fills it.
 *  - **Worker parent ports do not use it**: they deliver the raw payload instead (see MessagePort).
 *
 *  Example 1 — create an event and read its payload:
 *  ```JavaScript
 *  const event = new MessageEvent('message', { data: { id: 1 } });
 *  console.log(event.data.id); // 1
 *  ```
 *
 *  Example 2 — receive a MessageEvent from a channel:
 *  ```JavaScript
 *  const { MessageChannel } = require('worker_threads');
 *
 *  const { port1, port2 } = new MessageChannel();
 *  port2.onmessage = (ev) => {
 *      console.log(ev instanceof MessageEvent, ev.data); // true received
 *      port1.close();
 *      port2.close();
 *  };
 *  port1.postMessage('received');
 *  ```
 *
 *  Example 3 — listen with addEventListener and start:
 *  ```JavaScript
 *  const { MessageChannel } = require('worker_threads');
 *
 *  const { port1, port2 } = new MessageChannel();
 *  port2.addEventListener('message', (ev) => {
 *      console.log(ev.data); // 99
 *      port1.close();
 *      port2.close();
 *  });
 *  port2.start();
 *  port1.postMessage(99);
 *  ```
 *
 *  Notes:
 *
 *  - The constructor `type` argument is required; `new MessageEvent()` throws
 *    `TypeError [20002] Parameter not optional.` and the value is stored on the
 *    instance.
 *  - `ports` for transferred MessagePorts is not supported, so a received message never has
 *    attached ports and the property is always an empty array.
 *
 */
declare class Class_MessageEvent extends Class_DOMEvent {
    /**
     * @description MessageEvent constructor
     *
     *      `type` is mandatory and is stored on the instance, as it is in the Web API.
     *      The payload is kept by reference, not cloned; structured cloning only happens
     *      when a value travels through a MessagePort. The remaining MessageEvent fields
     *      (`origin`, `lastEventId`, `source`, `ports`) exist for interface compatibility
     *      but carry their defaults, and a `ports` list of transferred MessagePorts is not
     *      supported: they are accepted in the dictionary and ignored. The inherited
     *      EventInit flags (bubbles, cancelable, composed) are read from the same
     *      dictionary.
     *      @param type The type of the event
     *      @param eventInitDict Optional event initialization dictionary containing data
     *      and the EventInit flags
     *
     */
    constructor(type: string, eventInitDict?: {
        bubbles?: boolean;
        cancelable?: boolean;
        composed?: boolean;
        data?: any | null;
    });

    /**
     * @description The origin of the message emitter
     *
     *      fibjs does not track an origin for port messages, so the property is always the
     *      empty string. The Web API fills it with the origin of the sender.
     *
     */
    readonly origin: string;

    /**
     * @description The last event ID of the message emitter
     *
     *      fibjs does not send or track event IDs, so the property is always the empty
     *      string.
     *
     */
    readonly lastEventId: string;

    /**
     * @description The message emitter
     *
     *      Always `null`: fibjs delivers messages between MessagePorts, and those are not
     *      exposed as an event source the way a Window or Worker is on the Web.
     *
     */
    readonly source: any;

    /**
     * @description The MessagePorts transferred with the message
     *
     *      Always an empty array: fibjs does not support transferring ports inside a
     *      message, so a received message never carries any.
     *
     */
    readonly ports: Class_MessagePort[];

    /**
     * @description The data sent by the message emitter
     *
     *      The value is whatever the sender posted (a structured clone) or whatever was passed as
     *      `eventInitDict.data` when the event was constructed; it is `undefined` when no data was
     *      provided. The property is read-only.
     *
     *      Example — construct an event and read the payload:
     *      ```JavaScript
     *      const event = new MessageEvent('message', { data: { id: 1 } });
     *      console.log(event.data.id); // 1
     *      ```
     *
     */
    readonly data: any;

}

