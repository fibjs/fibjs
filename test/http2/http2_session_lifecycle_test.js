var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http = require('http');
var http2 = require('http2');
var tls = require('tls');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;
var makeServerContext = helpers.makeServerContext;
var PREFACE = helpers.PREFACE;
var HEADERS_200 = helpers.HEADERS_200;
var beFrame = helpers.beFrame;
var settingsFrame = helpers.settingsFrame;
var goawayFrame = helpers.goawayFrame;
var parseFrames = helpers.parseFrames;
var hpackLiteral = helpers.hpackLiteral;

describe('http2 session lifecycle', () => {
    var svr;
    var port;
    var baseUrl;
    var sessions = [];
    var lastServerSession = null;
    var holdServerStream = null;
    var slowStarted = false;
    var slowRelease = null;
    var rawConns = [];
    var rawServers = [];
    var extraServers = [];

    before(() => {
        var ctx = makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            sessions.push(session);
            lastServerSession = session;
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    var path = headers[':path'] || '';
                    if (path === '/slow') {
                        slowStarted = true;
                        coroutine.start(function () {
                            try {
                                if (slowRelease)
                                    slowRelease.wait();
                                if (!stream.closed && !stream.destroyed) {
                                    stream.respond({ ':status': 200 });
                                    stream.end('slow-ok');
                                }
                            } catch (_) { }
                        });
                    } else if (path === '/warm') {
                        stream.respond({ ':status': 200 });
                        stream.end('warm');
                    } else if (path === '/hold') {
                        holdServerStream = stream;
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                    } else if (path === '/goaway-err') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        coroutine.start(function () {
                            try {
                                coroutine.sleep(20);
                                session.goaway(2, stream.id);
                            } catch (_) { }
                        });
                    } else if (path === '/goaway-zero') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        coroutine.start(function () {
                            try {
                                coroutine.sleep(50);
                                session.goaway(0, stream.id);
                            } catch (_) { }
                        });
                    } else if (path === '/goaway-first') {
                        coroutine.start(function () {
                            try {
                                coroutine.sleep(40);
                                session.goaway(0, stream.id);
                                coroutine.sleep(20);
                                stream.respond({ ':status': 200 });
                                stream.end('first');
                            } catch (e) {
                                try { stream.destroy(e); } catch (_) { }
                            }
                        });
                    } else if (path === '/goaway-second') {
                        // Never respond: the GOAWAY from /goaway-first must
                        // refuse this stream.
                    } else if (path === '/goaway-then-respond') {
                        session.goaway(0, stream.id);
                        coroutine.start(function () {
                            try {
                                coroutine.sleep(50);
                                stream.respond({ ':status': 200 });
                                stream.end('after-goaway');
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
        for (var i = 0; i < rawConns.length; i++) {
            try { rawConns[i].close(); } catch (_) { }
        }
        for (var j = 0; j < rawServers.length; j++) {
            try { rawServers[j].stop(); } catch (_) { }
        }
        for (var k = 0; k < extraServers.length; k++) {
            try { extraServers[k].stop(); } catch (_) { }
        }
    });

    it('drains active streams during close() before tearing down transport', () => {
        slowStarted = false;
        slowRelease = new coroutine.Event();
        var session = http2.connect(baseUrl, connectOpts);
        var closeErr = null;
        var closeDone = false;
        try {
            var stream = session.request({ ':method': 'GET', ':path': '/slow' });
            assert.ok(waitUntil(function () { return slowStarted; }, 5000),
                'server did not receive /slow request');
            var closeFiber = coroutine.start(function () {
                try {
                    session.close();
                } catch (e) {
                    closeErr = e;
                }
                closeDone = true;
            });
            assert.ok(waitUntil(function () { return session.closed; }, 5000),
                'close did not start');
            slowRelease.set();
            closeFiber.join();
            assert.ifError(closeErr);
            assert.strictEqual(closeDone, true);
            var body = stream.readAll();
            assert.ok(body);
            assert.strictEqual(body.toString(), 'slow-ok');
        } finally {
            slowRelease.set();
            session.destroy();
        }
    });

    it('rejects invalid session settings values', () => {
        var session = http2.connect(baseUrl, connectOpts);
        assert.throws(() => session.settings({ headerTableSize: -1 }), {
            code: 'ERR_HTTP2_INVALID_SETTINGS'
        });
        assert.throws(() => session.settings({ maxConcurrentStreams: -1 }), {
            code: 'ERR_HTTP2_INVALID_SETTINGS'
        });
        assert.throws(() => session.settings({ maxHeaderListSize: -1 }), {
            code: 'ERR_HTTP2_INVALID_SETTINGS'
        });
        assert.throws(() => session.settings({ enablePush: 2 }), {
            code: 'ERR_HTTP2_INVALID_SETTINGS'
        });
        session.close();
    });

    it('times out bounded when peer never sends SETTINGS', () => {
        var rawCtx = makeServerContext();
        var rawSvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            // Keep the TLS connection open and read client bytes without ever
            // sending a server SETTINGS frame.
            try {
                while (conn.read() !== null) { }
            } catch (_) { }
        });
        rawServers.push(rawSvr);
        rawSvr.listen(0);
        var rawPort = rawSvr.socket.localPort;

        var agent = new http.Client(connectOpts);
        var err = null;
        var t1 = Date.now();
        try {
            agent.getSync(`https://localhost:${rawPort}/`, { timeout: 250 });
        } catch (e) {
            err = e;
        }
        var elapsed = Date.now() - t1;
        assert.ok(err, 'request should fail when peer sends no SETTINGS');
        assert.strictEqual(err.code, 'ERR_HTTP2_SETTINGS_TIMEOUT');
        assert.ok(elapsed < 2000, 'settings wait took ' + elapsed + 'ms');

        try { rawSvr.stop(); } catch (_) { }
    });

    it('SETTINGS timeout removes the dead session from the pool', () => {
        var rawCtx = makeServerContext();
        var conns = [];
        var rawSvr = tls.createServer(rawCtx, function (conn) {
            conns.push(conn);
            rawConns.push(conn);
            try { while (conn.read() !== null) { } } catch (_) { }
        });
        rawServers.push(rawSvr);
        rawSvr.listen(0);
        var rawPort = rawSvr.socket.localPort;
        var agent = new http.Client(connectOpts);

        var times = [];
        var codes = [];
        for (var i = 0; i < 2; i++) {
            var t = Date.now();
            var err = null;
            try {
                agent.getSync(`https://localhost:${rawPort}/`, { timeout: 150 });
            } catch (e) {
                err = e;
            }
            times.push(Date.now() - t);
            codes.push(err && err.code);
            assert.ok(err, 'request ' + i + ' must fail without peer SETTINGS');
            assert.strictEqual(err.code, 'ERR_HTTP2_SETTINGS_TIMEOUT');
            assert.ok(times[i] < 1000, 'settings timeout ' + times[i] + 'ms');
        }
        // Each request must use a fresh connection instead of reusing the dead
        // session left in the shared pool.
        assert.strictEqual(conns.length, 2,
            'second request reused dead session (connections=' + conns.length + ')');

        try { rawSvr.stop(); } catch (_) { }
    });

    it('server rejects enablePush=true settings without breaking the session', () => {
        lastServerSession = null;
        var session = http2.connect(baseUrl, connectOpts);
        var warm = session.request({ ':method': 'GET', ':path': '/warm' });
        assert.strictEqual(warm.readAll().toString(), 'warm');
        assert.ok(waitUntil(function () { return !!lastServerSession; }, 1000),
            'server session was not created');

        assert.throws(function () {
            lastServerSession.settings({ enablePush: true });
        }, { code: 'ERR_HTTP2_INVALID_SETTINGS' });

        assert.doesNotThrow(function () {
            lastServerSession.settings({ enablePush: false });
        });

        var follow = session.request({ ':method': 'GET', ':path': '/warm' });
        assert.strictEqual(follow.readAll().toString(), 'warm');
        session.close();
    });

    it('GOAWAY does not discard an already accepted stream before headers', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var st = session.request({ ':method': 'GET', ':path': '/goaway-then-respond' });
        var body = st.readAll();
        assert.ok(body, 'accepted stream should still receive its response');
        assert.strictEqual(body.toString(), 'after-goaway');
        assert.strictEqual(session.closed, true);
        session.close();
    });

    it('detects nghttp2 protocol termination and fails session/active stream', () => {
        var rawCtx = makeServerContext();

        // Session with no active stream: invalid server SETTINGS(ENABLE_PUSH=1).
        var rawSvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            coroutine.start(function () {
                try { while (conn.read() !== null) { } } catch (_) { }
            });
            try {
                conn.write(settingsFrame([[5, 32768]]));
                coroutine.sleep(50);
                conn.write(settingsFrame([[2, 1]]));
                coroutine.sleep(300);
            } catch (_) { }
        });
        rawServers.push(rawSvr);
        rawSvr.listen(0);
        var rawPort = rawSvr.socket.localPort;

        var events = [];
        var session = http2.connect(`https://localhost:${rawPort}`, connectOpts);
        session.on('error', function (e) { events.push('E:' + e.code); });
        session.on('close', function () { events.push('C'); });
        assert.ok(waitUntil(function () { return events.indexOf('C') >= 0; }, 500),
            'session did not close after invalid SETTINGS: ' + events.join(','));
        assert.ok(events.indexOf('E:ERR_HTTP2_ERROR') >= 0,
            'missing protocol error: ' + events.join(','));
        assert.strictEqual(session.closed, true);
        assert.strictEqual(session.destroyed, true);

        // Active stream receives response data first, then protocol failure.
        var rawSvr2 = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            coroutine.start(function () {
                try { while (conn.read() !== null) { } } catch (_) { }
            });
            try {
                conn.write(settingsFrame([[5, 32768]]));
                coroutine.sleep(40);
                var hdr = hpackLiteral(':status', '200');
                conn.write(beFrame(1, 0x04, 1, hdr));
                conn.write(beFrame(0, 0x00, 1, Buffer.from('part')));
                coroutine.sleep(40);
                conn.write(settingsFrame([[2, 1]]));
                coroutine.sleep(300);
            } catch (_) { }
        });
        rawServers.push(rawSvr2);
        rawSvr2.listen(0);
        var rawPort2 = rawSvr2.socket.localPort;

        var sevents = [];
        var stEvents = [];
        var session2 = http2.connect(`https://localhost:${rawPort2}`, connectOpts);
        session2.on('error', function (e) { sevents.push('E:' + e.code); });
        session2.on('close', function () { sevents.push('C'); });
        var st = session2.request({ ':method': 'GET', ':path': '/x' });
        st.on('data', function (d) { stEvents.push('D:' + d.toString()); });
        st.on('error', function (e) { stEvents.push('X:' + e.code); });
        st.on('close', function (hadError) { stEvents.push('C:' + (!!hadError)); });
        assert.ok(waitUntil(function () { return sevents.indexOf('C') >= 0; }, 500),
            'session2 did not close: ' + sevents.join(','));
        assert.ok(stEvents.indexOf('D:part') >= 0,
            'buffered DATA lost on protocol error: ' + stEvents.join(','));
        assert.ok(stEvents.indexOf('X:ERR_HTTP2_ERROR') >= 0,
            'stream missing protocol error: ' + stEvents.join(','));
        assert.ok(stEvents.indexOf('C:true') >= 0,
            'stream missing error close: ' + stEvents.join(','));
        assert.ok(stEvents.indexOf('D:part') < stEvents.indexOf('X:ERR_HTTP2_ERROR')
            && stEvents.indexOf('X:ERR_HTTP2_ERROR') < stEvents.indexOf('C:true'),
            'bad stream order: ' + stEvents.join(','));
        assert.strictEqual(session2.destroyed, true);

        // Server side: invalid client SETTINGS must also fail the server
        // session and emit error + close.
        var localSvr = new http2.Server(makeServerContext(), 0, function () { });
        var svEvents = [];
        localSvr.on('session', function (s) {
            s.on('error', function (e) { svEvents.push('E:' + e.code); });
            s.on('close', function () { svEvents.push('C'); });
        });
        localSvr.start();
        extraServers.push(localSvr);
        var svPort = localSvr.address().port;
        var clientCtx = tls.createSecureContext({
            alpnProtocols: ['h2'],
            rejectUnauthorized: false,
            rejectUnverified: false
        }, false);
        var sock = tls.connect(`ssl://localhost:${svPort}`, clientCtx);
        try {
            sock.write(Buffer.concat([
                PREFACE,
                settingsFrame([]),
                settingsFrame([[2, 2]])
            ]));
            assert.ok(waitUntil(function () { return svEvents.indexOf('C') >= 0; }, 500),
                'server session did not close after invalid SETTINGS: ' + svEvents.join(','));
            assert.ok(svEvents.indexOf('E:ERR_HTTP2_ERROR') >= 0,
                'server missing protocol error: ' + svEvents.join(','));
        } finally {
            try { sock.close(); } catch (_) { }
        }
    });

    it('destroy closes the underlying transport for session and HttpClient', () => {
        var beforeCount = sessions.length;
        var session = http2.connect(baseUrl, connectOpts);
        assert.ok(waitUntil(function () { return sessions.length > beforeCount; }, 500),
            'server session was not created');
        var serverSession = sessions[sessions.length - 1];
        var serverClosed = false;
        serverSession.on('close', function () { serverClosed = true; });
        session.destroy();
        assert.ok(waitUntil(function () {
            return serverClosed || (serverSession.closed && serverSession.destroyed);
        }, 500), 'peer session did not observe destroy/close');

        var ctx = makeServerContext();
        var localSessions = [];
        var localSvr = new http2.Server(ctx, 0, function () { });
        localSvr.on('session', function (s) {
            localSessions.push(s);
            s.on('stream', function (stream) {
                stream.respond({ ':status': 200 });
                stream.end('warm');
            });
        });
        localSvr.start();
        extraServers.push(localSvr);
        var localPort = localSvr.address().port;
        var agent = new http.Client(connectOpts);
        var resp = agent.getSync(`https://localhost:${localPort}/warm`);
        assert.strictEqual(resp.body.read(-1).toString(), 'warm');
        assert.ok(waitUntil(function () { return localSessions.length > 0; }, 500),
            'local server session was not created');
        var ls = localSessions[0];
        agent.destroy();
        assert.ok(waitUntil(function () {
            return (ls.closed && ls.destroyed);
        }, 500), 'HttpClient.destroy did not close peer H2 session');
    });

    it('session errors propagate to active streams', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var events = [];
        var st = session.request({ ':method': 'GET', ':path': '/goaway-err' });
        st.on('data', function (d) { events.push('D:' + d.toString()); });
        st.on('error', function (e) { events.push('X:' + e.code); });
        st.on('close', function (hadError) { events.push('C:' + (!!hadError)); });
        assert.ok(waitUntil(function () { return events.indexOf('C:true') >= 0; }, 1000),
            'stream did not close with error: ' + events.join(','));
        assert.ok(events.indexOf('D:part') >= 0, 'missing data: ' + events.join(','));
        assert.ok(events.indexOf('X:ERR_HTTP2_SESSION_ERROR') >= 0,
            'missing session error on stream: ' + events.join(','));
        assert.ok(events.indexOf('D:part') < events.indexOf('X:ERR_HTTP2_SESSION_ERROR')
            && events.indexOf('X:ERR_HTTP2_SESSION_ERROR') < events.indexOf('C:true'),
            'bad event order: ' + events.join(','));
        session.close();

        session = http2.connect(baseUrl, connectOpts);
        var readErr = null;
        var readDone = false;
        var s2 = session.request({ ':method': 'GET', ':path': '/goaway-err' });
        coroutine.start(function () {
            try {
                s2.readAll();
            } catch (e) {
                readErr = e;
            }
            readDone = true;
        });
        assert.ok(waitUntil(function () { return readDone; }, 1000),
            'pull read did not finish');
        assert.ok(readErr && readErr.code === 'ERR_HTTP2_SESSION_ERROR',
            'pull read error mismatch: ' + (readErr && readErr.code));
        session.close();
    });

    it('GOAWAY(NO_ERROR) tears down after last stream closes', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var closed = false;
        session.on('close', function () { closed = true; });
        var st = session.request({ ':method': 'GET', ':path': '/goaway-zero' });
        var events = [];
        st.on('headers', function () { events.push('H'); });
        st.on('data', function (d) { events.push('D:' + d.toString()); });
        st.on('close', function () { events.push('C'); });
        assert.ok(waitUntil(function () { return events.indexOf('D:part') >= 0; }, 5000),
            'goaway-zero data missing: ' + events.join(','));
        assert.ok(waitUntil(function () { return session.closed; }, 5000),
            'session did not mark closed after GOAWAY(0)');
        st.close();
        assert.ok(waitUntil(function () { return closed; }, 5000),
            'session close event not emitted after last stream closed');
        assert.strictEqual(session.closed, true);
        assert.strictEqual(session.destroyed, true);
    });

    it('server closes after GOAWAY(NO_ERROR) and last stream closes', () => {
        var before = sessions.length;
        holdServerStream = null;
        var session = http2.connect(baseUrl, connectOpts);
        var st = session.request({ ':method': 'GET', ':path': '/hold' });
        var data = '';
        st.on('data', function (d) { data += d.toString(); });
        assert.ok(waitUntil(function () { return data === 'part'; }, 5000),
            'hold data missing: ' + data);
        assert.ok(waitUntil(function () {
            return sessions.length > before && holdServerStream;
        }, 5000), 'server hold stream not created');
        var ss = sessions[sessions.length - 1];
        var ssClosed = false;
        ss.on('close', function () { ssClosed = true; });
        session.goaway(0, 0);
        assert.ok(waitUntil(function () { return ss.closed; }, 5000),
            'server session did not observe GOAWAY');
        holdServerStream.close();
        assert.ok(waitUntil(function () { return ssClosed; }, 5000),
            'server session did not close after last stream closed');
        session.destroy();
    });

    it('emits active stream end/close before session close on EOF and GOAWAY', () => {
        var rawCtx = makeServerContext();
        var rawData = [];
        var eofSvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            coroutine.start(function () {
                try { while (conn.read() !== null) { } } catch (_) { }
            });
            coroutine.sleep(80);
            try {
                conn.write(Buffer.concat([
                    settingsFrame([]),
                    beFrame(1, 0x04, 1, HEADERS_200),
                    beFrame(0, 0x00, 1, Buffer.from('part'))
                ]));
            } catch (_) { }
            coroutine.sleep(80);
            try { conn.close(); } catch (_) { }
        });
        rawServers.push(eofSvr);
        eofSvr.listen(0);
        var eofPort = eofSvr.socket.localPort;

        var events = [];
        var session = http2.connect(`https://localhost:${eofPort}`, connectOpts);
        session.on('close', function () { events.push('SC'); });
        var st = session.request({ ':method': 'GET', ':path': '/' });
        st.on('headers', function () { events.push('H'); });
        st.on('data', function (d) { events.push('D:' + d.toString()); });
        st.on('end', function () { events.push('END'); });
        st.on('close', function (he) { events.push('C:' + (!!he)); });
        assert.ok(waitUntil(function () { return events.indexOf('SC') >= 0; }, 1000),
            'EOF session did not close: ' + events.join(','));
        assert.ok(events.indexOf('D:part') >= 0, 'missing data: ' + events.join(','));
        // Transport EOF without END_STREAM closes the stream without
        // synthesizing an end event (Node-compatible).
        assert.strictEqual(events.indexOf('END'), -1,
            'EOF synthesized end: ' + events.join(','));
        assert.ok(events.indexOf('C:false') >= 0 && events.indexOf('C:false') < events.indexOf('SC'),
            'session close preceded stream close: ' + events.join(','));
        assert.strictEqual(events[events.length - 1], 'SC', 'session close must be last: ' + events.join(','));

        var goawaySvr = tls.createServer(makeServerContext(), function (conn) {
            rawConns.push(conn);
            coroutine.start(function () {
                try { while (conn.read() !== null) { } } catch (_) { }
            });
            coroutine.sleep(80);
            try {
                conn.write(Buffer.concat([
                    settingsFrame([]),
                    beFrame(1, 0x04, 1, HEADERS_200),
                    beFrame(0, 0x00, 1, Buffer.from('part')),
                    goawayFrame(1, 0)
                ]));
                coroutine.sleep(60);
                conn.write(beFrame(0, 0x01, 1, Buffer.from('end')));
            } catch (_) { }
            coroutine.sleep(100);
            try { conn.close(); } catch (_) { }
        });
        rawServers.push(goawaySvr);
        goawaySvr.listen(0);
        var goawayPort = goawaySvr.socket.localPort;

        var events2 = [];
        var session2 = http2.connect(`https://localhost:${goawayPort}`, connectOpts);
        session2.on('close', function () { events2.push('SC'); });
        var st2 = session2.request({ ':method': 'GET', ':path': '/' });
        st2.on('data', function (d) { events2.push('D:' + d.toString()); });
        st2.on('end', function () { events2.push('END'); });
        st2.on('close', function (he) { events2.push('C:' + (!!he)); });
        assert.ok(waitUntil(function () { return events2.indexOf('SC') >= 0; }, 1000),
            'GOAWAY session did not close: ' + events2.join(','));
        assert.ok(events2.indexOf('END') >= 0
            && events2.indexOf('C:false') >= 0
            && events2.indexOf('END') < events2.indexOf('SC')
            && events2.indexOf('C:false') < events2.indexOf('SC'),
        'GOAWAY close order mismatch: ' + events2.join(','));
        assert.strictEqual(events2[events2.length - 1], 'SC',
            'GOAWAY session close must be last: ' + events2.join(','));
    });

    it('emits error and close for passive streams refused beyond GOAWAY lastStreamId', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var sessionEvents = [];
        session.on('close', function () { sessionEvents.push('SC'); });
        var firstBody = '';
        var firstEvents = [];
        var s1 = session.request({ ':method': 'GET', ':path': '/goaway-first' });
        s1.on('data', function (d) { firstBody += d.toString(); });
        s1.on('end', function () { firstEvents.push('E'); });
        s1.on('close', function () { firstEvents.push('C'); });

        var s3 = session.request({ ':method': 'GET', ':path': '/goaway-second' });
        var ev3 = [];
        s3.on('error', function (e) { ev3.push('X:' + e.code + ':' + e.message); });
        s3.on('close', function (he) { ev3.push('C:' + (!!he)); });

        assert.ok(waitUntil(function () {
            return ev3.length >= 2 && firstEvents.length >= 2
                && sessionEvents.indexOf('SC') >= 0;
        }, 1500), 'refused stream events/session close missing: ev3=' + ev3.join(',')
            + ' first=' + firstEvents.join(',') + ' session=' + sessionEvents.join(','));
        assert.ok(ev3[0].indexOf('X:ERR_HTTP2_STREAM_ERROR:') === 0,
            'unexpected refused stream error: ' + ev3.join(','));
        assert.ok(ev3[0].indexOf('NGHTTP2_REFUSED_STREAM') >= 0,
            'refused stream error lost details: ' + ev3.join(','));
        assert.strictEqual(ev3.filter(function (e) { return e.indexOf('C:') === 0; }).length, 1,
            'close must be emitted once: ' + ev3.join(','));
        assert.strictEqual(ev3[1], 'C:true');
        assert.strictEqual(s3.closed, true);
        assert.strictEqual(s3.destroyed, true);
        assert.strictEqual(firstBody, 'first');
        session.close();
    });

    it('replies to GOAWAY and clamps invalid goaway lastStreamId', () => {
        var rawCtx = makeServerContext();

        var rawData = Buffer.alloc(0);
        var replySvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            coroutine.start(function () {
                try {
                    while (true) {
                        var d = conn.read();
                        if (d === null)
                            break;
                        rawData = Buffer.concat([rawData, d]);
                    }
                } catch (_) { }
            });
            coroutine.sleep(50);
            try {
                conn.write(Buffer.concat([settingsFrame([]), goawayFrame(0, 0, Buffer.from('dbg'))]));
            } catch (_) { }
            coroutine.sleep(150);
            try { conn.close(); } catch (_) { }
        });
        rawServers.push(replySvr);
        replySvr.listen(0);
        var replyPort = replySvr.socket.localPort;

        var replyEvents = [];
        var session = http2.connect(`https://localhost:${replyPort}`, connectOpts);
        session.on('goaway', function (code, last, opaque) {
            replyEvents.push('G:' + code + ':' + last + ':' + (opaque ? opaque.toString() : ''));
        });
        session.on('close', function () { replyEvents.push('SC'); });
        assert.ok(waitUntil(function () { return replyEvents.indexOf('SC') >= 0; }, 1500),
            'client did not close after GOAWAY: ' + replyEvents.join(','));
        assert.ok(replyEvents.indexOf('G:0:0:dbg') >= 0,
            'GOAWAY opaque data missing: ' + replyEvents.join(','));
        assert.ok(waitUntil(function () {
            return parseFrames(rawData).some(function (f) { return f.type === 7; });
        }, 500), 'client did not send reciprocal GOAWAY');
        var clientGoaway = parseFrames(rawData).filter(function (f) { return f.type === 7; })[0];
        assert.strictEqual(clientGoaway.length, 8);
        assert.strictEqual(clientGoaway.payload[0] & 0x7f, 0);
        assert.strictEqual(clientGoaway.payload[1], 0);
        assert.strictEqual(clientGoaway.payload[2], 0);
        assert.strictEqual(clientGoaway.payload[3], 0);
        assert.deepStrictEqual(clientGoaway.payload.slice(4, 8), Buffer.from([0, 0, 0, 0]));

        // Client goaway() with its own odd stream id is clamped.
        var clamps = Buffer.alloc(0);
        var clampSvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            coroutine.start(function () {
                try {
                    while (true) {
                        var d = conn.read();
                        if (d === null)
                            break;
                        clamps = Buffer.concat([clamps, d]);
                    }
                } catch (_) { }
            });
            coroutine.sleep(250);
            try { conn.close(); } catch (_) { }
        });
        rawServers.push(clampSvr);
        clampSvr.listen(0);
        var clampPort = clampSvr.socket.localPort;

        var s2 = http2.connect(`https://localhost:${clampPort}`, connectOpts);
        var thrown = null;
        try {
            s2.goaway(0, 1, Buffer.from('bye'));
        } catch (e) {
            thrown = e;
        }
        assert.strictEqual(thrown, null, 'goaway(0, oddId) threw: ' + (thrown && thrown.code));
        assert.ok(waitUntil(function () {
            return parseFrames(clamps).some(function (f) { return f.type === 7; });
        }, 1000), 'client goaway() frame missing');
        var frame = parseFrames(clamps).filter(function (f) { return f.type === 7; })[0];
        assert.strictEqual(frame.length, 11);
        assert.strictEqual(frame.payload[0] & 0x7f, 0);
        assert.strictEqual(frame.payload[3], 0);
        assert.strictEqual(frame.payload.slice(8).toString(), 'bye');
        s2.destroy();
    });

    it('destroys session when pending SETTINGS ACK limit is exceeded', () => {
        var rawCtx = makeServerContext();
        var settingsSvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            // Keep the TLS connection open and drain client bytes without
            // ever sending a server SETTINGS frame. The read loop must stay
            // inline: returning from the handler closes the accepted socket,
            // which would destroy the session while the limit loop below runs.
            try { while (conn.read() !== null) { } } catch (_) { }
        });
        rawServers.push(settingsSvr);
        settingsSvr.listen(0);
        var settingsPort = settingsSvr.socket.localPort;

        var events = [];
        var session = http2.connect(`https://localhost:${settingsPort}`, connectOpts);
        session.on('error', function (e) { events.push('E:' + e.code); });
        session.on('close', function () { events.push('C'); });
        var thrown = null;
        try {
            for (var i = 0; i < 15 && !session.destroyed; i++)
                session.settings({ maxConcurrentStreams: 100 + i });
        } catch (e) {
            thrown = e;
        }
        assert.strictEqual(thrown, null, 'settings() threw on limit: ' + (thrown && thrown.code));
        assert.ok(waitUntil(function () { return events.indexOf('C') >= 0; }, 1000),
            'session did not expect pending settings limit: ' + events.join(','));
        assert.ok(events.indexOf('E:ERR_HTTP2_MAX_PENDING_SETTINGS_ACK') >= 0,
            'missing settings limit error: ' + events.join(','));
        assert.throws(() => session.settings({ maxConcurrentStreams: 200 }), {
            code: 'ERR_HTTP2_INVALID_SESSION'
        });
    });

    it('rejects settings on destroyed sessions and clamps wrong-parity GOAWAY', () => {
        var session = http2.connect(baseUrl, connectOpts);
        session.destroy();
        assert.throws(function () {
            session.settings({ maxConcurrentStreams: 10 });
        }, { code: 'ERR_HTTP2_INVALID_SESSION' });
        assert.throws(function () { return session.remoteSettings; },
            { code: 'ERR_HTTP2_INVALID_SESSION' });
        assert.throws(function () { return session.localSettings; },
            { code: 'ERR_HTTP2_INVALID_SESSION' });

        // Server last_proc is 3 (client streams 1 and 3); goaway(0, 2) has the
        // wrong (server-side) parity and must clamp to 3 instead of throwing.
        var gSvr = new http2.Server(makeServerContext(), 0, function () { });
        var gSessions = [];
        gSvr.on('session', function (s) {
            gSessions.push(s);
            s.on('error', function () { });
            s.on('stream', function (st) {
                st.respond({ ':status': 200 });
                st.end('ok');
            });
        });
        gSvr.start();
        var gPort = gSvr.address().port;
        var gSession = http2.connect('https://localhost:' + gPort, connectOpts);
        var gEvents = [];
        gSession.on('goaway', function (code, last) {
            gEvents.push('G:' + code + ':' + last);
        });
        gSession.on('close', function () { });
        var a = gSession.request({ ':method': 'GET', ':path': '/a' });
        assert.strictEqual(a.readAll().toString(), 'ok');
        var b = gSession.request({ ':method': 'GET', ':path': '/b' });
        assert.strictEqual(b.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return gSessions.length > 0; }, 500),
            'server session missing');
        var thrown = null;
        try {
            gSessions[0].goaway(0, 2);
        } catch (e) {
            thrown = e;
        }
        assert.strictEqual(thrown, null,
            'wrong-parity goaway threw: ' + (thrown && thrown.code));
        assert.ok(waitUntil(function () { return gEvents.indexOf('G:0:3') >= 0; }, 1000),
            'wrong-parity goaway did not clamp to 3: ' + gEvents.join(','));
        gSession.destroy();
        gSvr.stop();
    });

    it('refuses inbound request headers after the session stops accepting streams', () => {
        function reqHdrs(path) {
            return Buffer.concat([
                hpackLiteral(':method', 'GET'),
                hpackLiteral(':path', path),
                hpackLiteral(':scheme', 'https'),
                hpackLiteral(':authority', 'localhost')
            ]);
        }

        var localSvr = new http2.Server(makeServerContext(), 0, function () { });
        var localStreams = [];
        var localSession = null;
        var localClosed = false;
        localSvr.on('session', function (s) {
            localSession = s;
            s.on('error', function () { });
            s.on('close', function () { localClosed = true; });
            s.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                localStreams.push(headers[':path']);
                if (headers[':path'] === '/hold') {
                    stream.respond({ ':status': 200 });
                    stream.write('part');
                }
            });
        });
        localSvr.start();
        extraServers.push(localSvr);
        var localPort = localSvr.address().port;
        var clientCtx = tls.createSecureContext({
            alpnProtocols: ['h2'],
            rejectUnauthorized: false,
            rejectUnverified: false
        }, false);
        var sock = tls.connect(`ssl://localhost:${localPort}`, clientCtx);
        rawConns.push(sock);
        var rawData = Buffer.alloc(0);
        sock.on('data', function (d) { rawData = Buffer.concat([rawData, d]); });
        try {
            sock.write(Buffer.concat([
                PREFACE,
                settingsFrame([]),
                beFrame(1, 0x05, 1, reqHdrs('/hold'))
            ]));
            assert.ok(waitUntil(function () {
                return localStreams.indexOf('/hold') >= 0;
            }, 1000), 'initial request was not accepted');

            // Received GOAWAY makes the server stop accepting new streams; a
            // request already in flight in the same receive buffer must be
            // refused without creating a JS stream.
            sock.write(Buffer.concat([
                goawayFrame(0, 0),
                beFrame(1, 0x05, 3, reqHdrs('/new'))
            ]));
            assert.ok(waitUntil(function () {
                return parseFrames(rawData).some(function (f) { return f.type === 7; });
            }, 1000), 'server did not reply to GOAWAY');
            assert.strictEqual(localStreams.indexOf('/new'), -1,
                'new stream was accepted after GOAWAY: ' + localStreams.join(','));
            var rsts = parseFrames(rawData).filter(function (f) { return f.type === 3; });
            for (var i = 0; i < rsts.length; i++) {
                if (rsts[i].streamId === 3) {
                    assert.strictEqual(rsts[i].payload.readUInt32BE(0),
                        http2.constants.NGHTTP2_REFUSED_STREAM,
                        'refused stream error code mismatch');
                }
            }
        } finally {
            try { sock.close(); } catch (_) { }
            assert.ok(waitUntil(function () {
                return localClosed || (localSession && localSession.closed);
            }, 1000), 'local server session did not close after transport end');
            localSvr.stop();
        }
    });
});
