/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * @description RTCIceCandidate holds one ICE candidate of a WebRTC session: a transport address at which a peer can be reached during the connectivity checks
 *
 *  Candidates are one half of WebRTC signaling: each side gathers them and passes them to the peer,
 *  which feeds them to its own connection with `RTCPeerConnection.addIceCandidate`. The class wraps
 *  one candidate string; the plain objects delivered by the `icecandidate` event carry the same
 *  fields and are accepted wherever an instance is.
 *
 *  Concepts:
 *
 *  - **Candidate string**: the text `candidate:<foundation> <component> <transport> <priority>
 *    <address> <port> typ <type> ...` describes one address of one transport component. The `type`
 *    is `host` (an interface of this host), `srflx` (the reflexive address reported by a STUN
 *    server), `prflx` (a reflexive address learned from a connectivity check) or `relay` (a TURN
 *    relay address). Sessions between reachable peers only need host candidates.
 *  - **Parsed and resolved fields**: `candidate`, `sdpMid`, `priority` and `type` are taken straight
 *    from the text, while `transport`, `address` and `port` exist only on candidates resolved by the
 *    ICE agent, so they are always `undefined` on an instance built from a string. The plain objects
 *    of the `icecandidate` event carry all of them.
 *  - **sdpMid and sdpMLineIndex**: the standard pairs a candidate with its media line through
 *    `sdpMid` or `sdpMLineIndex`. Both are optional here: without `sdpMid` the candidate belongs to
 *    the bundle media line (`0`), the only one a data-channel-only session has, and
 *    `sdpMLineIndex` is accepted and ignored.
 *  - **fibjs extension**: `priority`, `transport` and `type` are fibjs additions; MDN's
 *    RTCIceCandidate exposes `protocol`, `foundation`, `component`, `relatedAddress`/`relatedPort`
 *    and other fields instead, which fibjs does not implement.
 *
 *  Obtained from:
 *  - `new rtc.RTCIceCandidate({ candidate, sdpMid })` — wraps one candidate string; both fields are
 *    optional, an empty `candidate` being the end-of-candidates marker;
 *  - the `candidate` property of the `icecandidate` event — a plain object with the same fields plus
 *    `transport`, `address` and `port` for resolved candidates.
 *
 *  Example 1 — compare an event object with the instance wrapping it:
 *  ```JavaScript
 *  const rtc = require('rtc');
 *  const coroutine = require('coroutine');
 *
 *  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
 *  pc.createDataChannel('candidates');
 *  let reported = false;
 *  pc.onicecandidate = (ev) => {
 *      if (!ev.candidate || reported) return;
 *      reported = true;
 *      const wrapped = new rtc.RTCIceCandidate(ev.candidate);
 *      console.log('event object address:', ev.candidate.address); // an IP address of this host
 *      console.log('wrapped instance address:', wrapped.address);  // undefined
 *  };
 *
 *  pc.createOffer()
 *      .then((offer) => pc.setLocalDescription(offer))
 *      .then(() => {
 *          const deadline = Date.now() + 5000;
 *          while (!reported && Date.now() < deadline) coroutine.sleep(10);
 *          pc.close();
 *          if (!reported) {
 *              console.error('no candidate was gathered');
 *              process.exit(1);
 *          }
 *      })
 *      .catch((err) => {
 *          console.error(err.message);
 *          process.exit(1);
 *      });
 *  ```
 *
 *  Example 2 — forward the peer's candidates as RTCIceCandidate instances:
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
 *  const dc1 = pc1.createDataChannel('candidates');
 *  let opened = false;
 *  dc1.onopen = () => { opened = true; };
 *  pc2.ondatachannel = () => {};
 *
 *  pc1.createOffer()
 *      .then((offer) => pc1.setLocalDescription(offer).then(() => pc2.setRemoteDescription(offer)))
 *      .then(() => pc2.createAnswer())
 *      .then((answer) => pc2.setLocalDescription(answer)
 *          .then(() => pc1.setRemoteDescription(answer)))
 *      .then(() => {
 *          const deadline = Date.now() + 8000;
 *          let wrapped = 0;
 *          while (!opened && Date.now() < deadline) {
 *              while (toPc1.length) {
 *                  pc1.addIceCandidate(new rtc.RTCIceCandidate(toPc1.shift()));
 *                  wrapped++;
 *              }
 *              while (toPc2.length) pc2.addIceCandidate(toPc2.shift());
 *              coroutine.sleep(10);
 *          }
 *          pc1.close();
 *          pc2.close();
 *          if (!opened) {
 *              console.error('the peers did not connect');
 *              process.exit(1);
 *          }
 *          console.log('wrapped candidates accepted:', wrapped > 0);
 *          // wrapped candidates accepted: true
 *      })
 *      .catch((err) => {
 *          console.error(err.message);
 *          process.exit(1);
 *      });
 *  ```
 *
 *  Notes:
 *
 *  - An instance is immutable: `candidate` is regenerated by the library from its parsed fields.
 *  - The constructor rejects text that is not a candidate with ERR_INVALID_STATE (`Invalid candidate
 *    format`). An object without a `candidate`, or with an empty one, is the end-of-candidates
 *    marker of the standard: it has an empty `candidate` and a null `sdpMid`.
 *
 */
declare class Class_RTCIceCandidate extends Class_object {
    /**
     * @description constructs a candidate object from a description object
     *
     *      Both fields of `RTCIceCandidateInit` are optional: `candidate` defaults to an empty string,
     *      the end-of-candidates marker, and `sdpMid` defaults to null, which pairs the candidate with
     *      the bundle media line (`0`) of a data-channel-only session. A string that cannot be parsed
     *      throws ERR_INVALID_STATE (`Invalid candidate format`), and the other fields of the standard
     *      dictionary (`sdpMLineIndex`, `usernameFragment`) are accepted and ignored.
     *
     *      Example — build a candidate and read the parsed fields:
     *      ```JavaScript
     *      const rtc = require('rtc');
     *
     *      const candidate = new rtc.RTCIceCandidate({
     *          candidate: 'candidate:1467250027 1 UDP 1467250027 192.168.1.2 3478 typ srflx'
     *      });
     *      console.log(candidate.type);      // srflx
     *      console.log(candidate.priority);  // 1467250027
     *      console.log(candidate.sdpMid);    // 0: the bundle media line
     *      console.log(candidate.transport); // undefined: not resolved by the ICE agent
     *      ```
     *
     *      @param description initialization parameter
     *
     */
    constructor(description?: {
        candidate?: string;
        sdpMid?: string;
    });

    /**
     * @description gets the candidate string
     *
     *      Returns the textual candidate as regenerated by the library from its parsed fields, for
     *      example `candidate:1467250027 1 UDP 1467250027 192.168.1.2 3478 typ srflx`. This is the
     *      string that must be carried by the signaling channel to the peer; see the class Concepts
     *      for its format.
     *
     */
    readonly candidate: string;

    /**
     * @description gets the media line identification
     *
     *      Returns the `sdpMid` given at construction, which pairs the candidate with the media line
     *      (`m=` section) of the session description; when none was given, the candidate belongs to the
     *      bundle media line and `0` is reported. The standard alternative `sdpMLineIndex` is not
     *      supported. An end-of-candidates object (no `candidate`) reports null.
     *
     */
    readonly sdpMid: string | null;

    /**
     * @description gets the priority of the candidate
     *
     *      Returns the integer priority parsed from the candidate string (RFC 5245): a larger value
     *      means a more preferred candidate. It is available on every instance, including one built
     *      from a string, unlike `address` and `port`.
     *
     */
    readonly priority: number;

    /**
     * @description gets the transport protocol of the candidate
     *
     *      Returns `udp`, `tcp-active`, `tcp-passive`, `tcp-so` or `tcp-unknown` for a candidate that
     *      the ICE agent resolved, and `undefined` for a candidate built from a string. MDN exposes the
     *      same information as `protocol`.
     *
     */
    readonly transport: string | undefined;

    /**
     * @description gets the address of the candidate
     *
     *      Returns the address (IPv4, IPv6 or host name) of a candidate that the ICE agent resolved,
     *      and `undefined` for a candidate built from a string - use the plain objects of the
     *      `icecandidate` event when the address of a local candidate is needed.
     *
     */
    readonly address: string | undefined;

    /**
     * @description gets the port of the candidate
     *
     *      Returns the transport port of a candidate that the ICE agent resolved, and `undefined` for a
     *      candidate built from a string. Together with `address` and `transport` it is only filled in
     *      by the connectivity checks, not by parsing the candidate text.
     *
     */
    readonly port: number | undefined;

    /**
     * @description gets the type of the candidate
     *
     *      Returns `host`, `srflx`, `prflx`, `relay` or `unknown`; see the class Concepts for the
     *      meaning of the types. It is parsed from the candidate string and available on every
     *      instance.
     *
     */
    readonly type: string;

}

