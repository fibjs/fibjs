/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * @description RTCDataChannel is one bidirectional data channel of an RTCPeerConnection
 *
 *  A channel carries text and binary messages between the two peers of a session. The application
 *  obtains it by creating it locally with `RTCPeerConnection.createDataChannel` or from the
 *  `datachannel` event when the peer creates one; it cannot be constructed directly
 *  (`new RTCDataChannel()` throws a TypeError). `readyState` reports the state of the channel and
 *  the `open`, `message` and `close` events announce its transitions.
 *
 *  Concepts:
 *
 *  - **Transport and ordering**: a channel is an SCTP stream over the DTLS transport of its
 *    connection. The default channel is ordered and reliable; the creation options trade ordering
 *    (`ordered: false`) or retransmission (`maxPacketLifeTime`, `maxRetransmits`) for latency, as
 *    in the WebRTC standard, and `negotiated`/`id` create the same channel on both sides without an
 *    in-band announcement.
 *  - **Message forms**: `send` takes a `String`, which travels as utf8 text, or a `Buffer`, which
 *    travels as binary; the receiver gets a string or a Buffer in `ev.data` respectively, so binary
 *    payloads stay binary and are not re-encoded.
 *  - **Buffering**: `send` queues the message and returns immediately; `bufferedAmount` reports the
 *    bytes still queued and `bufferedAmountLowThreshold` sets the queue level at which the
 *    `bufferedamountlow` event is emitted.
 *  - **Life cycle**: a channel exists before the transport is ready, opens only after ICE and DTLS
 *    complete, and closes by `close()`, by the peer, or by closing the connection. Sending outside
 *    the open state throws ERR_INVALID_STATE, and the `close` event reports either side closing;
 *    `readyState` reports the same states as a value.
 *
 *  Obtained from:
 *  - `RTCPeerConnection#createDataChannel` — the local side creates the channel;
 *  - the `channel` property of the `datachannel` event of RTCPeerConnection — the peer created it.
 *
 *  Example 1 — echo a text message between two peers:
 *  ```JavaScript
 *  const rtc = require('rtc');
 *  const coroutine = require('coroutine');
 *
 *  const pc1 = new rtc.RTCPeerConnection({ iceServers: [] });
 *  const pc2 = new rtc.RTCPeerConnection({ iceServers: [] });
 *  const toPc1 = [];
 *  const toPc2 = [];
 *  pc1.onicecandidate = (ev) => { if (ev.candidate) toPc2.push(ev.candidate); };
 *  pc2.onicecandidate = (ev) => { if (ev.candidate) toPc1.push(ev.candidate); };
 *
 *  const dc1 = pc1.createDataChannel('chat');
 *  pc2.ondatachannel = (ev) => {
 *      const dc2 = ev.channel;
 *      console.log('peer channel:', dc2.label, dc2.id); // peer channel: chat 1
 *      dc2.onmessage = (mev) => dc2.send('echo: ' + mev.data);
 *  };
 *
 *  let reply = null;
 *  dc1.onopen = () => dc1.send('hello');
 *  dc1.onmessage = (ev) => { reply = ev.data; };
 *
 *  pc1.createOffer()
 *      .then((offer) => pc1.setLocalDescription(offer).then(() => pc2.setRemoteDescription(offer)))
 *      .then(() => pc2.createAnswer())
 *      .then((answer) => pc2.setLocalDescription(answer)
 *          .then(() => pc1.setRemoteDescription(answer)))
 *      .then(() => {
 *          const deadline = Date.now() + 8000;
 *          while (reply === null && Date.now() < deadline) {
 *              while (toPc1.length) pc1.addIceCandidate(toPc1.shift());
 *              while (toPc2.length) pc2.addIceCandidate(toPc2.shift());
 *              coroutine.sleep(10);
 *          }
 *          pc1.close();
 *          pc2.close();
 *          if (reply !== 'echo: hello') {
 *              console.error('the peers did not exchange a message');
 *              process.exit(1);
 *          }
 *          console.log(reply); // echo: hello
 *      })
 *      .catch((err) => {
 *          console.error(err.message);
 *          process.exit(1);
 *      });
 *  ```
 *
 *  Example 2 — binary messages and the close handshake:
 *  ```JavaScript
 *  const rtc = require('rtc');
 *  const coroutine = require('coroutine');
 *
 *  const pc1 = new rtc.RTCPeerConnection({ iceServers: [] });
 *  const pc2 = new rtc.RTCPeerConnection({ iceServers: [] });
 *  const toPc1 = [];
 *  const toPc2 = [];
 *  pc1.onicecandidate = (ev) => { if (ev.candidate) toPc2.push(ev.candidate); };
 *  pc2.onicecandidate = (ev) => { if (ev.candidate) toPc1.push(ev.candidate); };
 *
 *  const dc1 = pc1.createDataChannel('blob');
 *  let closed = false;
 *  dc1.onclose = () => { closed = true; };
 *  pc2.ondatachannel = (ev) => {
 *      const dc2 = ev.channel;
 *      dc2.onmessage = (mev) => {
 *          console.log('receiver got a Buffer:', Buffer.isBuffer(mev.data));
 *          dc2.send(Buffer.from('ack'));
 *          dc2.close();
 *      };
 *  };
 *
 *  let ack = false;
 *  dc1.onopen = () => dc1.send(Buffer.from([0, 1, 2]));
 *  dc1.onmessage = () => { ack = true; };
 *
 *  pc1.createOffer()
 *      .then((offer) => pc1.setLocalDescription(offer).then(() => pc2.setRemoteDescription(offer)))
 *      .then(() => pc2.createAnswer())
 *      .then((answer) => pc2.setLocalDescription(answer)
 *          .then(() => pc1.setRemoteDescription(answer)))
 *      .then(() => {
 *          const deadline = Date.now() + 8000;
 *          while (!closed && Date.now() < deadline) {
 *              while (toPc1.length) pc1.addIceCandidate(toPc1.shift());
 *              while (toPc2.length) pc2.addIceCandidate(toPc2.shift());
 *              coroutine.sleep(10);
 *          }
 *          pc1.close();
 *          pc2.close();
 *          if (!ack || !closed) {
 *              console.error('the channel did not carry the binary message');
 *              process.exit(1);
 *          }
 *          console.log('the peer closed the channel'); // the peer closed the channel
 *      })
 *      .catch((err) => {
 *          console.error(err.message);
 *          process.exit(1);
 *      });
 *  ```
 *
 *  Notes:
 *
 *  - The channel exposes the creation options back through `ordered`, `maxPacketLifeTime`,
 *    `maxRetransmits` and `negotiated`; there is no `binaryType`, because a fibjs `Buffer` is a real
 *    `Uint8Array`, so received binary data is already usable as an ArrayBuffer view.
 *
 */
declare class Class_RTCDataChannel extends Class_EventEmitter {
    /**
     * @description sends data to the remote end
     *
     *      A `Buffer` is sent as binary data and a `String` is encoded as utf8 and sent as text data;
     *      the peer receives the same kind in the `data` property of the `message` event. The message is
     *      queued on the channel and the call returns immediately; `bufferedAmount` reports how much is
     *      still queued. Sending before the channel is open throws ERR_INVALID_STATE (`DataChannel not open`),
     *      sending after it is closed throws ERR_INVALID_STATE (`DataChannel is closed`), and an argument of any
     *      other type throws 20005.
     *
     *      Example — walk the states of a fresh channel:
     *      ```JavaScript
     *      const rtc = require('rtc');
     *
     *      const pc = new rtc.RTCPeerConnection({ iceServers: [] });
     *      const dc = pc.createDataChannel('chat');
     *      console.log(dc.id); // 65535: not negotiated yet
     *      try {
     *          dc.send('too early');
     *      } catch (err) {
     *          console.log('rejected:', err.message); // rejected: DataChannel not open
     *      }
     *      dc.close();
     *      try {
     *          dc.send('too late');
     *      } catch (err) {
     *          console.log('rejected:', err.message); // rejected: DataChannel is closed
     *      }
     *      pc.close();
     *      ```
     *
     *      @param data the data to send
     *
     */
    send(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): void;

    /**
     * @description closes the channel
     *
     *      Closes the channel in both directions: data already queued may still be delivered, the peer
     *      sees its `close` event and afterwards `send` throws ERR_INVALID_STATE. Closing an already closed channel
     *      is a no-op, and closing a channel does not close its connection or the other channels.
     *
     */
    close(): void;

    /**
     * @description gets the id that uniquely identifies the data channel
     *
     *      Returns the SCTP stream id between 0 and 65534, or 65535 while no id has been assigned, that
     *      is before the channel is negotiated; a channel created with an explicit `id` option reports
     *      it immediately. The id is the same on both peers, which makes it usable for out-of-band
     *      signaling. See the `id` option of `RTCPeerConnection.createDataChannel`.
     *
     */
    readonly id: number;

    /**
     * @description gets the name of the data channel
     *
     *      Returns the label passed to `RTCPeerConnection.createDataChannel`; it is informational and
     *      identical on both sides, the peer sees it on the channel delivered by the `datachannel`
     *      event.
     *
     */
    readonly label: string;

    /**
     * @description gets the name of the sub-protocol in use
     *
     *      Returns the `protocol` string given at creation, empty by default. The value is not
     *      negotiated on the wire: both sides must agree on it out of band.
     *
     */
    readonly protocol: string;

    /**
     * @description gets the number of bytes of data currently queued to be sent
     *
     *      Reports the size in bytes of the send queue of the channel: it grows while messages wait for
     *      the transport and returns to 0 when everything has been handed over. `send` returns as soon
     *      as the message is queued, so this is the way to apply backpressure: wait for it to fall below
     *      `bufferedAmountLowThreshold` (or for the `bufferedamountlow` event) before sending more.
     *
     */
    readonly bufferedAmount: number;

    /**
     * @description gets the send queue level considered low by the bufferedamountlow event
     *
     *      The threshold in bytes of `bufferedAmount` at or below which the `bufferedamountlow` event
     *      is emitted; it defaults to 0, which means the event fires when the queue fully drains. Set a
     *      positive value to be notified while the queue still holds data, then send more when it fires.
     *
     */
    bufferedAmountLowThreshold: number;

    /**
     * @description gets the state of the channel
     *
     *      Returns `connecting` while the transport is not ready, `open` once the channel can carry
     *      messages and `closed` after it was closed by either side. The standard `closing` state is
     *      never reported because the underlying library closes the channel in one step.
     *
     */
    readonly readyState: string;

    /**
     * @description reports whether the channel guarantees in-order delivery
     *
     *      True by default; false when the channel was created with `ordered: false`, which allows
     *      out-of-order delivery and lowers latency.
     *
     */
    readonly ordered: boolean;

    /**
     * @description gets the retransmission time limit of a message in milliseconds
     *
     *      Returns the `maxPacketLifeTime` the channel was created with, or null when no limit is set
     *      and messages are retransmitted until they arrive.
     *
     */
    readonly maxPacketLifeTime: number | null;

    /**
     * @description gets the retransmission limit of a message
     *
     *      Returns the `maxRetransmits` the channel was created with, or null when retransmission is
     *      unlimited.
     *
     */
    readonly maxRetransmits: number | null;

    /**
     * @description reports whether the channel was created without in-band negotiation
     *
     *      True when the channel was created with `negotiated: true`; the peer then creates the same
     *      channel with the same id instead of receiving a `datachannel` event.
     *
     */
    readonly negotiated: boolean;

    /**
     * @description channel open event, emitted when the channel is opened
     *
     *      Fired when the channel becomes usable: the SCTP association is established and, for a
     *      channel created locally, the peer has acknowledged it. `send` is only valid from this point
     *      on. The event carries no payload.
     *
     */
    on(event: "open", listener: ()=>void): this;

    once(event: "open", listener: ()=>void): this;

    off(event: "open", listener: ()=>void): this;

    addListener(event: "open", listener: ()=>void): this;

    removeListener(event: "open", listener: ()=>void): this;

    addEventListener(event: "open", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "open", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "open", listener: ()=>void): this;

    prependOnceListener(event: "open", listener: ()=>void): this;

    /**
     * @description channel open event, emitted when the channel is opened
     *
     *      Fired when the channel becomes usable: the SCTP association is established and, for a
     *      channel created locally, the peer has acknowledged it. `send` is only valid from this point
     *      on. The event carries no payload.
     *
     */
    onopen: (()=>void) | null;

    /**
     * @description channel message event, emitted when a message is received
     *
     *      Fired for every message received from the peer. The event object carries the payload in its
     *      `data` property: a string for a text message and a Buffer for a binary one. Delivery is
     *      ordered for a channel created with `ordered: true`, which is the default.
     *
     *      @param ev the event object, carrying the received data in its data property
     *
     */
    on(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    once(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    off(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    addListener(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    removeListener(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    addEventListener(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    prependOnceListener(event: "message", listener: (ev: {
        data: string | Class_Buffer;
    })=>void): this;

    /**
     * @description channel message event, emitted when a message is received
     *
     *      Fired for every message received from the peer. The event object carries the payload in its
     *      `data` property: a string for a text message and a Buffer for a binary one. Delivery is
     *      ordered for a channel created with `ordered: true`, which is the default.
     *
     *      @param ev the event object, carrying the received data in its data property
     *
     */
    onmessage: ((ev: {
        data: string | Class_Buffer;
    })=>void) | null;

    /**
     * @description channel close event, emitted when the channel is closed
     *
     *      Fired when the channel is closed, whether by the local `close()` call or by the peer. The
     *      event carries no payload; after it, `send` throws ERR_INVALID_STATE.
     *
     */
    on(event: "close", listener: ()=>void): this;

    once(event: "close", listener: ()=>void): this;

    off(event: "close", listener: ()=>void): this;

    addListener(event: "close", listener: ()=>void): this;

    removeListener(event: "close", listener: ()=>void): this;

    addEventListener(event: "close", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "close", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "close", listener: ()=>void): this;

    prependOnceListener(event: "close", listener: ()=>void): this;

    /**
     * @description channel close event, emitted when the channel is closed
     *
     *      Fired when the channel is closed, whether by the local `close()` call or by the peer. The
     *      event carries no payload; after it, `send` throws ERR_INVALID_STATE.
     *
     */
    onclose: (()=>void) | null;

    /**
     * @description channel error event, emitted when an error occurs on the channel
     *
     *      Fired when the underlying SCTP stack reports an error on the channel. The event object
     *      carries the message in its `error` property as a string; it is not an RTCErrorEvent or a
     *      DOMException as in the standard.
     *
     *      @param ev the event object, carrying the error message in its error property
     *
     */
    on(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    once(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    off(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    addListener(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    removeListener(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    addEventListener(event: "error", listener: (ev: {
        error: string;
    })=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "error", listener: (ev: {
        error: string;
    })=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    prependOnceListener(event: "error", listener: (ev: {
        error: string;
    })=>void): this;

    /**
     * @description channel error event, emitted when an error occurs on the channel
     *
     *      Fired when the underlying SCTP stack reports an error on the channel. The event object
     *      carries the message in its `error` property as a string; it is not an RTCErrorEvent or a
     *      DOMException as in the standard.
     *
     *      @param ev the event object, carrying the error message in its error property
     *
     */
    onerror: ((ev: {
        error: string;
    })=>void) | null;

    /**
     * @description channel buffered amount low event, emitted when the queue falls to the threshold
     *
     *      Fired when `bufferedAmount` falls to or below `bufferedAmountLowThreshold` (0 by default,
     *      which means the queue drained). Use it to resume sending after applying backpressure; it
     *      carries no payload.
     *
     */
    on(event: "bufferedamountlow", listener: ()=>void): this;

    once(event: "bufferedamountlow", listener: ()=>void): this;

    off(event: "bufferedamountlow", listener: ()=>void): this;

    addListener(event: "bufferedamountlow", listener: ()=>void): this;

    removeListener(event: "bufferedamountlow", listener: ()=>void): this;

    addEventListener(event: "bufferedamountlow", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    removeEventListener(event: "bufferedamountlow", listener: ()=>void, options?: FIBJS.EventListenerOptions | boolean): this;

    prependListener(event: "bufferedamountlow", listener: ()=>void): this;

    prependOnceListener(event: "bufferedamountlow", listener: ()=>void): this;

    /**
     * @description channel buffered amount low event, emitted when the queue falls to the threshold
     *
     *      Fired when `bufferedAmount` falls to or below `bufferedAmountLowThreshold` (0 by default,
     *      which means the queue drained). Use it to resume sending after applying backpressure; it
     *      carries no payload.
     *
     */
    onbufferedamountlow: (()=>void) | null;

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

