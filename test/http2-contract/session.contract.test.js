'use strict';

// FROZEN CONTRACT SUITE (Tier 1) — session lifecycle ordering.
// Derived from Node.js http2 semantics (see plans/http2-event-timing-audit-and-refactor-2026-12-22.md §3.6).
// Do not weaken expectations to accommodate an implementation; contract changes
// require review and a re-run against Node.

var { describe, it } = require('node:test');
var assert = require('assert');
var h = require('./_helpers');

function assertOnce(rec, names, label) {
    names.forEach(function (name) {
        assert.strictEqual(rec.count(name), 1,
            (label || '') + ' event "' + name + '" count=' + rec.count(name)
            + '; events=' + rec.state.events.join(','));
    });
}

function assertCloseLast(rec, label) {
    assert.strictEqual(rec.count('close'), 1,
        (label || '') + ' close count=' + rec.count('close') + '; events=' + rec.state.events.join(','));
    assert.strictEqual(rec.indexOf('close'), rec.state.events.length - 1,
        (label || '') + ' close is not last: ' + rec.state.events.join(','));
}

describe('T1 session contract', function () {
    it('C-SES-01 session.close() is graceful and closes after active streams', async function () {
        var held = [];
        await h.withServer(function (session, stream, headers) {
            if (!session.__goawayHooked) {
                session.__goawayHooked = true;
                session.on('goaway', function () {
                    held.forEach(function (s) {
                        try { s.end('tail'); } catch (_) { }
                    });
                });
            }
            stream.respond({ ':status': 200 });
            stream.write('part');
            held.push(stream);
        }, async function (api) {
            var session = api.connect();
            var srec = h.recordSession(session);

            var st1 = h.request(session, 'GET', '/a');
            var rec1 = h.recordStream(st1);
            var st2 = h.request(session, 'GET', '/b');
            var rec2 = h.recordStream(st2);

            await Promise.all([rec1.waitFor('data'), rec2.waitFor('data')]);
            assert.strictEqual(rec1.state.data, 'part');
            assert.strictEqual(rec2.state.data, 'part');

            var order = [];
            st1.on('close', function () { order.push('stream-a'); });
            st2.on('close', function () { order.push('stream-b'); });
            session.on('close', function () { order.push('session'); });

            assert.strictEqual(session.closed, false);
            session.close();
            assert.strictEqual(session.closed, true);

            await Promise.all([rec1.waitForClose(), rec2.waitForClose()]);
            await srec.waitForClose();
            await h.waitUntil(function () { return order.length === 3; }, 8000, 'close listeners');

            assert.strictEqual(rec1.state.data, 'parttail');
            assert.strictEqual(rec2.state.data, 'parttail');
            [rec1, rec2].forEach(function (rec, i) {
                assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-SES-01 stream ' + i);
                assert.ok(rec.indexOf('end') < rec.indexOf('close'));
                assert.ok(rec.indexOf('finish') < rec.indexOf('close'));
                assertCloseLast(rec, 'C-SES-01 stream ' + i);
            });

            assert.strictEqual(srec.state.closeCalls, 1);
            assert.strictEqual(srec.state.errors.length, 0);
            assert.strictEqual(order.length, 3, 'close order=' + order.join(','));
            assert.strictEqual(order[order.length - 1], 'session',
                'session close must be last: ' + order.join(','));
        });
    });

    it('C-SES-02 session.destroy() closes streams without end/finish before session close', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200 });
            stream.write('part');
        }, async function (api) {
            var session = api.connect();
            var srec = h.recordSession(session);
            var st = h.request(session, 'POST', '/hold', { endStream: false });
            var rec = h.recordStream(st, { mode: 'passive' });

            await rec.waitFor('final-headers');
            await h.barrier(session);

            var order = [];
            st.on('close', function () { order.push('stream'); });
            session.on('close', function () { order.push('session'); });

            assert.strictEqual(session.destroyed, false);
            session.destroy();
            assert.strictEqual(session.destroyed, true);

            await rec.waitForClose();
            await srec.waitForClose();
            await h.waitUntil(function () { return order.length === 2; }, 8000, 'close listeners');

            assert.strictEqual(rec.count('close'), 1);
            assert.ok(!rec.has('end'), 'session.destroy() must not emit stream end; events=' + rec.state.events.join(','));
            assert.ok(!rec.has('finish'), 'session.destroy() must not emit stream finish; events=' + rec.state.events.join(','));
            assert.strictEqual(rec.state.errors.length, 0, 'session.destroy() must not emit stream error');
            assertCloseLast(rec, 'C-SES-02 stream');

            assert.strictEqual(srec.state.closeCalls, 1);
            assert.strictEqual(srec.state.errors.length, 0);
            assert.deepStrictEqual(order, ['stream', 'session']);
        });
    });

    it('C-SES-03 GOAWAY with error code propagates to streams and session', async function () {
        var firstStream = null;
        await h.withServer(function (session, stream, headers) {
            var p = headers[':path'];
            if (p === '/err') {
                firstStream = stream;
                stream.respond({ ':status' : 200 });
                stream.write('part');
            } else if (p === '/trigger-goaway') {
                session.goaway(2, firstStream.id);
                stream.respond({ ':status': 200 });
                stream.end('ok');
            } else {
                stream.respond({ ':status': 200 });
                stream.end('ok');
            }
        }, async function (api) {
            var session = api.connect();
            var srec = h.recordSession(session);
            var st = h.request(session, 'GET', '/err');
            var rec = h.recordStream(st);

            await rec.waitFor('data');
            assert.strictEqual(rec.state.data, 'part');

            var order = [];
            st.on('close', function () { order.push('stream'); });
            session.on('close', function () { order.push('session'); });

            var trigger = h.request(session, 'GET', '/trigger-goaway');
            var triggerRec = h.recordStream(trigger);
            await triggerRec.waitForClose();

            await rec.waitForClose();
            await srec.waitForClose();
            await h.waitUntil(function () { return order.length === 2; }, 8000, 'close listeners');

            assert.ok(rec.has('error'), 'stream must emit error; events=' + rec.state.events.join(','));
            assert.strictEqual(rec.state.errors[0].code, 'ERR_HTTP2_SESSION_ERROR');
            assert.ok(!rec.has('end'), 'GOAWAY error must not emit end; events=' + rec.state.events.join(','));
            assert.ok(rec.indexOf('data') < rec.indexOf('error'),
                'DATA must precede error; events=' + rec.state.events.join(','));
            assert.ok(rec.indexOf('error') < rec.indexOf('close'), 'error before close');
            assert.strictEqual(rec.count('error'), 1);
            assertCloseLast(rec, 'C-SES-03 stream');

            assert.ok(srec.indexOf('goaway') >= 0, 'goaway event missing; events=' + srec.state.events.join(','));
            assert.strictEqual(srec.state.goaway.code, 2);
            assert.ok(srec.state.goaway.lastStreamID >= st.id);
            assert.ok(srec.indexOf('goaway') < srec.indexOf('close'), 'goaway before session close');
            assert.strictEqual(srec.state.errors.length, 1);
            assert.strictEqual(srec.state.errors[0].code, 'ERR_HTTP2_SESSION_ERROR');
            assert.ok(srec.indexOf('error') < srec.indexOf('close'), 'session error before close');
            assert.strictEqual(srec.state.closeCalls, 1);
            assert.deepStrictEqual(order, ['stream', 'session']);
        });
    });

    it('C-SES-04 GOAWAY(NO_ERROR) refuses streams beyond lastStreamId', async function () {
        var firstStream = null;
        await h.withServer(function (session, stream, headers) {
            var p = headers[':path'];
            if (p === '/first') {
                firstStream = stream;
                stream.respond({ ':status': 200 });
                stream.end('first');
            } else if (p === '/second') {
                session.goaway(0, firstStream.id);
                // never respond to the second stream; drop the local stream so
                // the connection can finish closing once the client refuses it
                stream.destroy();
            }
        }, async function (api) {
            var session = api.connect();
            var srec = h.recordSession(session);

            var st1 = h.request(session, 'GET', '/first');
            var rec1 = h.recordStream(st1);
            var st2 = h.request(session, 'GET', '/second');
            var rec2 = h.recordStream(st2);

            var order = [];
            st1.on('close', function () { order.push('first'); });
            st2.on('close', function () { order.push('second'); });
            session.on('close', function () { order.push('session'); });

            await Promise.all([rec1.waitForClose(), rec2.waitForClose()]);

            assert.strictEqual(rec1.state.data, 'first');
            assertOnce(rec1, ['final-headers', 'end', 'finish', 'close'], 'C-SES-04 first');
            assert.ok(rec1.indexOf('end') < rec1.indexOf('close'));
            assert.ok(rec1.indexOf('finish') < rec1.indexOf('close'));
            assertCloseLast(rec1, 'C-SES-04 first');

            assert.strictEqual(rec2.state.data, '');
            assert.ok(rec2.has('error'), 'refused stream must emit error; events=' + rec2.state.events.join(','));
            assert.strictEqual(rec2.state.errors[0].code, 'ERR_HTTP2_STREAM_ERROR');
            assert.ok(String(rec2.state.errors[0].message).indexOf('NGHTTP2_REFUSED_STREAM') >= 0,
                'refused stream error details: ' + rec2.state.errors[0].message);
            assert.ok(!rec2.has('end'), 'refused stream must not emit end; events=' + rec2.state.events.join(','));
            assert.ok(rec2.indexOf('error') < rec2.indexOf('close'), 'refused error before close');
            assertCloseLast(rec2, 'C-SES-04 second');

            assert.ok(srec.indexOf('goaway') >= 0, 'goaway event missing');
            assert.strictEqual(srec.state.goaway.code, 0);
            assert.strictEqual(srec.state.goaway.lastStreamID, st1.id);
            assert.strictEqual(srec.state.errors.length, 0);
            assert.ok(srec.state.closeCalls <= 1);

            // Receiving GOAWAY(NO_ERROR) puts the session into closing state.
            await h.waitUntil(function () { return session.closed === true; }, 8000, 'session closed');
            // Wait monotonically for both stream listeners first: the optional
            // session close (delivered asynchronously on fibjs) may appear at
            // any time and a non-monotonic exact count would miss its window.
            await h.waitUntil(function () {
                return order.indexOf('first') >= 0 && order.indexOf('second') >= 0;
            }, 8000, 'close listeners');
            if (srec.indexOf('close') >= 0)
                await h.waitUntil(function () { return order.indexOf('session') >= 0; }, 8000, 'close listeners');

            // Node v23 marks the session destroyed after GOAWAY(NO_ERROR) but
            // does not dispatch session 'close' (Node 27 does). Require the
            // close event ordering only when it is delivered.
            if (srec.indexOf('close') >= 0) {
                assert.strictEqual(srec.state.closeCalls, 1);
                assert.ok(srec.indexOf('goaway') < srec.indexOf('close'));
                assert.strictEqual(order.length, 3, 'close order=' + order.join(','));
                assert.strictEqual(order[order.length - 1], 'session',
                    'session close must be last: ' + order.join(','));
            } else {
                assert.strictEqual(order.length, 2, 'close order=' + order.join(','));
                assert.ok(order.indexOf('first') >= 0 && order.indexOf('second') >= 0,
                    'both streams must close: ' + order.join(','));
            }
        });
    });

    it('C-SES-05 server stream event precedes stream data/end and finish precedes close', async function () {
        var serverRecs = [];
        var serverOrder = [];
        await h.withServer(function (session, stream, headers) {
            serverOrder.push('stream');
            var rec = h.recordStream(stream);
            serverRecs.push(rec);
            stream.on('end', function () {
                serverOrder.push('end');
                stream.respond({ ':status': 200 });
                stream.end('done');
            });
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'POST', '/srv', { endStream: false });
            var rec = h.recordStream(st);
            st.write('abc');
            st.end();

            await rec.waitForClose();
            assert.strictEqual(rec.state.data, 'done');
            assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-SES-05 client');
            assertCloseLast(rec, 'C-SES-05 client');

            assert.strictEqual(serverRecs.length, 1);
            var srec = serverRecs[0];
            await srec.waitForClose();
            assert.strictEqual(srec.state.data, 'abc');
            assertOnce(srec, ['data', 'end', 'close'], 'C-SES-05 server');
            assert.ok(srec.indexOf('end') < srec.indexOf('close'));
            // Node v23 may omit server-side finish when the readable is flowing;
            // Node 27 emits it. Enforce ordering only when present.
            assert.ok(srec.count('finish') <= 1);
            if (srec.has('finish'))
                assert.ok(srec.indexOf('finish') < srec.indexOf('close'));
            assert.strictEqual(srec.state.errors.length, 0);
            assertCloseLast(srec, 'C-SES-05 server');
            assert.strictEqual(serverOrder[0], 'stream',
                'server stream event must precede stream events: ' + serverOrder.join(','));
        });
    });

    it('C-SES-06 session close without streams is once and idempotent', async function () {
        await h.withServer(function () { }, async function (api) {
            var session = api.connect();
            var srec = h.recordSession(session);
            assert.strictEqual(session.closed, false);
            session.close();
            assert.strictEqual(session.closed, true);
            await srec.waitForClose();
            assert.strictEqual(srec.state.closeCalls, 1);
            assert.strictEqual(srec.state.errors.length, 0);

            assert.doesNotThrow(function () { session.close(); });
            assert.doesNotThrow(function () { session.destroy(); });
            await h.sleep(30);
            assert.strictEqual(srec.state.closeCalls, 1, 'close event must not repeat');
        });
    });
});
