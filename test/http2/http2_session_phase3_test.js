var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;
var makeServerContext = helpers.makeServerContext;

var BIG_SIZE = 131072;

describe('http2 session phase 3 lifecycle', () => {
    var svr;
    var port;
    var baseUrl;
    var serverSessions = [];

    before(() => {
        var ctx = makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            serverSessions.push(session);
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    var path = headers[':path'] || '';
                    if (path === '/stall') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        coroutine.start(function () {
                            try {
                                waitUntil(function () {
                                    return session.closed || stream.closed || stream.destroyed;
                                }, 2000);
                                if (!stream.closed && !stream.destroyed)
                                    stream.end('done');
                            } catch (_) { }
                        });
                    } else if (path === '/hold') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                    } else if (path === '/big') {
                        stream.respond({ ':status': 200 });
                        var block = Buffer.alloc(16384, 0x42);
                        for (var off = 0; off < BIG_SIZE; off += block.length)
                            stream.write(block);
                        stream.end();
                    } else if (path === '/goaway-err') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        coroutine.start(function () {
                            try {
                                session.goaway(2, stream.id);
                            } catch (_) { }
                        });
                    } else {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    }
                } catch (e) {
                    try { stream.destroy(e); } catch (_) { }
                }
            });
        });
        svr.start();
        port = svr.address().port;
        baseUrl = 'https://localhost:' + port;
    });

    after(() => {
        if (svr) {
            svr.stop();
            svr = null;
        }
    });

    it('destroy without streams emits close once and no error', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var errors = [];
        var closes = 0;
        session.on('error', function (e) { errors.push(e.code); });
        session.on('close', function () { closes++; });

        session.destroy();
        assert.strictEqual(session.destroyed, true);
        assert.strictEqual(session.closed, true);
        assert.ok(waitUntil(function () { return closes === 1; }, 1000),
            'close event missing');
        session.destroy();
        session.close();
        coroutine.sleep(20);
        assert.strictEqual(closes, 1);
        assert.strictEqual(errors.length, 0);
    });

    it('destroy with an active passive stream closes stream before session', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var events = [];
        session.on('error', function (e) { events.push('SE:' + e.code); });
        session.on('close', function () { events.push('SC'); });

        var stream = session.request({ ':method': 'GET', ':path': '/hold' });
        stream.on('data', function (d) { events.push('D:' + d.toString()); });
        stream.on('end', function () { events.push('E'); });
        stream.on('error', function (e) { events.push('X:' + e.code); });
        stream.on('close', function (he) { events.push('C:' + (!!he)); });

        assert.ok(waitUntil(function () {
            return events.indexOf('D:part') >= 0;
        }, 1000), 'hold data missing: ' + events.join(','));

        session.destroy();
        assert.ok(waitUntil(function () {
            return events.indexOf('SC') >= 0;
        }, 1000), 'session close missing: ' + events.join(','));

        var closes = events.filter(function (e) { return e === 'C:false'; }).length;
        var errors = events.filter(function (e) { return e.indexOf('SE:') === 0 || e === 'E' || e.indexOf('X:') === 0; });
        assert.strictEqual(closes, 1, 'stream close count: ' + events.join(','));
        assert.strictEqual(errors.length, 0, 'unexpected end/error: ' + events.join(','));
        assert.ok(events.indexOf('C:false') < events.indexOf('SC'),
            'stream close must precede session close: ' + events.join(','));
        assert.strictEqual(events[events.length - 1], 'SC',
            'session close must be last: ' + events.join(','));
        assert.strictEqual(session.closed, true);
        assert.strictEqual(session.destroyed, true);
    });

    it('concurrent close() and destroy() stay idempotent and ordered', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var events = [];
        session.on('error', function (e) { events.push('SE:' + e.code); });
        session.on('close', function () { events.push('SC'); });

        var stream = session.request({ ':method': 'GET', ':path': '/hold' });
        stream.on('data', function (d) { events.push('D:' + d.toString()); });
        stream.on('close', function (he) { events.push('C:' + (!!he)); });
        assert.ok(waitUntil(function () {
            return events.indexOf('D:part') >= 0;
        }, 1000), 'hold data missing: ' + events.join(','));

        var closeStarted = false;
        var closeError = null;
        var fiber = coroutine.start(function () {
            closeStarted = true;
            try {
                session.close();
            } catch (e) {
                closeError = e;
            }
        });
        assert.ok(waitUntil(function () { return closeStarted; }, 1000),
            'close fiber did not start');
        session.destroy();
        fiber.join();

        assert.strictEqual(closeError, null, closeError && closeError.message);
        assert.ok(waitUntil(function () {
            return events.indexOf('SC') >= 0;
        }, 1000), 'session close missing: ' + events.join(','));
        coroutine.sleep(20);

        assert.strictEqual(events.filter(function (e) { return e === 'SC'; }).length, 1,
            'session close duplicated: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e === 'C:false'; }).length, 1,
            'stream close duplicated: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e.indexOf('SE:') === 0; }).length, 0,
            'unexpected session error: ' + events.join(','));
        assert.ok(events.indexOf('C:false') < events.indexOf('SC'),
            'stream close must precede session close: ' + events.join(','));
        assert.strictEqual(events[events.length - 1], 'SC',
            'session close must be last: ' + events.join(','));
    });

    it('GOAWAY(NO_ERROR) concurrent with close settles cleanly once', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var events = [];
        var goaways = [];
        session.on('goaway', function (code, last) { goaways.push(code + ':' + last); });
        session.on('error', function (e) { events.push('SE:' + e.code); });
        session.on('close', function () { events.push('SC'); });

        var stream = session.request({ ':method': 'GET', ':path': '/stall' });
        stream.on('data', function (d) { events.push('D:' + d.toString()); });
        stream.on('close', function (he) { events.push('C:' + (!!he)); });
        assert.ok(waitUntil(function () {
            return events.indexOf('D:part') >= 0;
        }, 1000), 'stall data missing: ' + events.join(','));

        var closeError = null;
        var fiber = coroutine.start(function () {
            try {
                session.close();
            } catch (e) {
                closeError = e;
            }
        });
        fiber.join();

        assert.strictEqual(closeError, null, closeError && closeError.message);
        assert.ok(waitUntil(function () {
            return events.indexOf('SC') >= 0 && goaways.length > 0;
        }, 1000), 'close/goaway missing: ' + events.join(',') + ' goaways=' + goaways.join(','));

        assert.strictEqual(goaways.length, 1, 'unexpected goaway count: ' + goaways.join(','));
        assert.ok(goaways[0].indexOf('0:') === 0, 'unexpected goaway: ' + goaways.join(','));
        assert.strictEqual(events.filter(function (e) { return e === 'SC'; }).length, 1,
            'session close duplicated: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e === 'C:false'; }).length, 1,
            'stream close count: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e.indexOf('SE:') === 0; }).length, 0,
            'unexpected session error: ' + events.join(','));
        assert.ok(events.indexOf('C:false') < events.indexOf('SC'),
            'stream close must precede session close: ' + events.join(','));
        assert.strictEqual(session.closed, true);
        assert.strictEqual(session.destroyed, true);
    });

    it('GOAWAY(error) concurrent with close fails exactly once', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var sessionEvents = [];
        var streamEvents = [];
        session.on('error', function (e) { sessionEvents.push('E:' + e.code); });
        session.on('close', function () { sessionEvents.push('C'); });

        var stream = session.request({ ':method': 'GET', ':path': '/goaway-err' });
        stream.on('data', function (d) { streamEvents.push('D:' + d.toString()); });
        stream.on('error', function (e) { streamEvents.push('X:' + e.code); });
        stream.on('end', function () { streamEvents.push('END'); });
        stream.on('close', function (he) { streamEvents.push('C:' + (!!he)); });

        var closeError = null;
        var fiber = coroutine.start(function () {
            try {
                session.close();
            } catch (e) {
                closeError = e;
            }
        });
        fiber.join();

        assert.strictEqual(closeError, null, closeError && closeError.message);
        assert.ok(waitUntil(function () {
            return sessionEvents.indexOf('C') >= 0 && streamEvents.indexOf('C:true') >= 0;
        }, 1500), 'error close missing: session=' + sessionEvents.join(',')
            + ' stream=' + streamEvents.join(','));

        coroutine.sleep(20);
        assert.strictEqual(sessionEvents.filter(function (e) { return e === 'C'; }).length, 1,
            'session close duplicated: ' + sessionEvents.join(','));
        assert.strictEqual(sessionEvents.filter(function (e) { return e === 'E:ERR_HTTP2_SESSION_ERROR'; }).length, 1,
            'session error mismatch: ' + sessionEvents.join(','));
        assert.strictEqual(streamEvents.filter(function (e) { return e === 'C:true'; }).length, 1,
            'stream close duplicated: ' + streamEvents.join(','));
        assert.strictEqual(streamEvents.filter(function (e) { return e === 'X:ERR_HTTP2_SESSION_ERROR'; }).length, 1,
            'stream error mismatch: ' + streamEvents.join(','));
        assert.strictEqual(streamEvents.indexOf('END'), -1,
            'error path must not emit end: ' + streamEvents.join(','));
        assert.strictEqual(sessionEvents[sessionEvents.length - 1], 'C',
            'session close must be last: ' + sessionEvents.join(','));
        assert.ok(streamEvents.indexOf('C:true') >= 0);
        assert.strictEqual(session.destroyed, true);
    });

    it('20 rounds of close/destroy/GOAWAY stress stay ordered and single-shot', () => {
        for (var round = 0; round < 20; round++) {
            var mode = round % 4;
            var session = http2.connect(baseUrl, connectOpts);
            var events = [];
            var bigBytes = 0;
            var streams = [];
            session.on('error', function (e) { events.push('SE:' + e.code); });
            session.on('close', function () { events.push('SC'); });

            try {
                if (mode === 0) {
                    // Graceful close drains a large response and an active stream.
                    var big = session.request({ ':method': 'GET', ':path': '/big' });
                    streams.push(big);
                    big.on('data', function (d) { bigBytes += d.length; });
                    big.on('close', function (he) { events.push('BC:' + (!!he)); });

                    var stall = session.request({ ':method': 'GET', ':path': '/stall' });
                    streams.push(stall);
                    stall.on('data', function (d) { events.push('SD:' + d.toString()); });
                    stall.on('close', function (he) { events.push('C:' + (!!he)); });

                    assert.ok(waitUntil(function () {
                        return events.indexOf('SD:part') >= 0 && bigBytes === BIG_SIZE;
                    }, 3000), 'round ' + round + ' setup missing: ' + events.join(','));

                    session.close();
                    assert.ok(waitUntil(function () {
                        return events.indexOf('SC') >= 0;
                    }, 3000), 'round ' + round + ' session close missing: ' + events.join(','));
                    assert.strictEqual(bigBytes, BIG_SIZE, 'round ' + round + ' big body truncated');
                    assert.strictEqual(events.filter(function (e) { return e === 'BC:false'; }).length, 1,
                        'round ' + round + ' big close mismatch: ' + events.join(','));
                } else if (mode === 1) {
                    // Destroy with an active stream (TransportEof).
                    var hold = session.request({ ':method': 'GET', ':path': '/hold' });
                    streams.push(hold);
                    hold.on('data', function (d) { events.push('HD:' + d.toString()); });
                    hold.on('close', function (he) { events.push('C:' + (!!he)); });
                    assert.ok(waitUntil(function () {
                        return events.indexOf('HD:part') >= 0;
                    }, 3000), 'round ' + round + ' hold data missing: ' + events.join(','));
                    session.destroy();
                    assert.ok(waitUntil(function () {
                        return events.indexOf('SC') >= 0;
                    }, 3000), 'round ' + round + ' destroy close missing: ' + events.join(','));
                    assert.strictEqual(events.filter(function (e) { return e === 'C:false'; }).length, 1,
                        'round ' + round + ' stream close mismatch: ' + events.join(','));
                } else if (mode === 2) {
                    // Non-zero GOAWAY racing local close must fail once.
                    var bad = session.request({ ':method': 'GET', ':path': '/goaway-err' });
                    streams.push(bad);
                    bad.on('data', function (d) { events.push('BD:' + d.toString()); });
                    bad.on('error', function (e) { events.push('BX:' + e.code); });
                    bad.on('close', function (he) { events.push('BC:' + (!!he)); });

                    var closeErr = null;
                    var fiber = coroutine.start(function () {
                        try {
                            session.close();
                        } catch (e) {
                            closeErr = e;
                        }
                    });
                    fiber.join();
                    assert.strictEqual(closeErr, null,
                        'round ' + round + ' close threw: ' + (closeErr && closeErr.message));
                    assert.ok(waitUntil(function () {
                        return events.indexOf('SC') >= 0 && events.indexOf('BC:true') >= 0;
                    }, 3000), 'round ' + round + ' error close missing: ' + events.join(','));
                    assert.strictEqual(events.filter(function (e) { return e === 'SE:ERR_HTTP2_SESSION_ERROR'; }).length, 1,
                        'round ' + round + ' session error mismatch: ' + events.join(','));
                    assert.strictEqual(events.filter(function (e) { return e === 'BC:true'; }).length, 1,
                        'round ' + round + ' stream close mismatch: ' + events.join(','));
                    assert.strictEqual(events.filter(function (e) { return e === 'BX:ERR_HTTP2_SESSION_ERROR'; }).length, 1,
                        'round ' + round + ' stream error mismatch: ' + events.join(','));
                } else {
                    // Multiple active streams + GOAWAY burst from close.
                    for (var k = 0; k < 4; k++) {
                        (function (idx) {
                            var st = session.request({ ':method': 'GET', ':path': '/stall' });
                            streams.push(st);
                            st.on('data', function (d) { events.push('S' + idx + ':' + d.toString()); });
                            st.on('close', function (he) { events.push('C' + idx + ':' + (!!he)); });
                        })(k);
                    }
                    for (var j = 0; j < 4; j++)
                        assert.ok(waitUntil(function () {
                            return events.indexOf('S' + j + ':part') >= 0;
                        }, 3000), 'round ' + round + ' burst stream ' + j + ' stalled: ' + events.join(','));
                    session.close();
                    assert.ok(waitUntil(function () {
                        return events.indexOf('SC') >= 0;
                    }, 3000), 'round ' + round + ' burst close missing: ' + events.join(','));
                    for (var m = 0; m < 4; m++)
                        assert.strictEqual(events.filter(function (e) {
                            return e === 'C' + m + ':false';
                        }).length, 1, 'round ' + round + ' burst stream close mismatch: ' + events.join(','));
                }

                var scCount = events.filter(function (e) { return e === 'SC'; }).length;
                assert.strictEqual(scCount, 1, 'round ' + round + ' session close count: ' + events.join(','));
                assert.strictEqual(events[events.length - 1], 'SC',
                    'round ' + round + ' session close must be last: ' + events.join(','));

                if (mode === 0 || mode === 3) {
                    assert.strictEqual(events.filter(function (e) { return e.indexOf('SE:') === 0; }).length, 0,
                        'round ' + round + ' unexpected session error: ' + events.join(','));
                }
                assert.strictEqual(session.closed, true, 'round ' + round + ' not closed');
                assert.strictEqual(session.destroyed, true, 'round ' + round + ' not destroyed');
            } finally {
                for (var s = 0; s < streams.length; s++) {
                    try { if (!streams[s].closed)
                        streams[s].destroy(); } catch (_) { }
                }
            }
        }
    });
});
