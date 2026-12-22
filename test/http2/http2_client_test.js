var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http = require('http');
var http2 = require('http2');
var tls = require('tls');
var net = require('net');
var io = require('io');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;
var makeServerContext = helpers.makeServerContext;

describe('http2 client', () => {
    var svr;
    var port;
    var baseUrl;
    var serverSeq = 0;
    var serverStreams = 0;
    var slowStream = null;
    var holdStream = null;
    var redirStream = null;
    var redirWriteErr = null;
    var localSlowStarted = false;
    var slowFirstSent = false;
    var slowBodyRelease = null;
    var lateBodyGate = null;
    var sseGate = null;
    var eventBodyGate = null;
    var eventResetGate = null;
    var serverEvents = [];
    var serverPaths = [];
    var rawConns = [];
    var rawServers = [];
    var tcpConns = [];
    var extraServers = [];

    before(() => {
        var ctx = makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            var sid = ++serverSeq;
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    serverStreams++;
                    var path = headers[':path'] || '';
                    serverPaths.push(path);
                    stream.on('close', function (hadError) {
                        serverEvents.push(path + ':close:' + !!hadError);
                    });
                    if (path === '/warm') {
                        stream.respond({ ':status': 200 });
                        stream.end('warm');
                    } else if (path.indexOf('/slow-headers/') === 0) {
                        var hs = parseInt(path.split('/')[2], 10) || 0;
                        coroutine.start(function () {
                            try {
                                coroutine.sleep(hs);
                                if (!stream.closed && !stream.destroyed) {
                                    stream.respond({ ':status': 200 });
                                    stream.end('slow');
                                }
                            } catch (_) { }
                        });
                    } else if (path === '/slow-body') {
                        slowStream = stream;
                        stream.respond({ ':status': 200 });
                        stream.write('first');
                        slowFirstSent = true;
                        coroutine.start(function () {
                            try {
                                if (slowBodyRelease)
                                    slowBodyRelease.wait();
                                if (!stream.closed && !stream.destroyed) {
                                    stream.write('second');
                                    stream.end();
                                }
                            } catch (_) { }
                        });
                    } else if (path === '/slow-body-gated') {
                        stream.respond({ ':status': 200 });
                        coroutine.start(function () {
                            try {
                                if (lateBodyGate)
                                    lateBodyGate.wait();
                                if (!stream.closed && !stream.destroyed)
                                    stream.end('late');
                            } catch (_) { }
                        });
                    } else if (path === '/sse') {
                        stream.respond({ ':status': 200 });
                        stream.write('first');
                        coroutine.start(function () {
                            try {
                                if (sseGate)
                                    sseGate.wait();
                                if (!stream.closed && !stream.destroyed) {
                                    stream.write('second');
                                    stream.end();
                                }
                            } catch (_) { }
                        });
                    } else if (path === '/hold') {
                        holdStream = stream;
                    } else if (path === '/event-body') {
                        stream.respond({ ':status': 200 });
                        stream.write('first');
                        coroutine.start(function () {
                            try {
                                if (eventBodyGate)
                                    eventBodyGate.wait();
                                if (!stream.closed && !stream.destroyed) {
                                    stream.write('second');
                                    stream.end();
                                }
                            } catch (_) { }
                        });
                    } else if (path === '/event-small') {
                        stream.respond({ ':status': 200 });
                        stream.end('hello');
                    } else if (path === '/event-empty') {
                        stream.respond({ ':status': 200 });
                        stream.end();
                    } else if (path === '/event-reset') {
                        stream.respond({ ':status': 200 });
                        coroutine.start(function () {
                            try {
                                if (eventResetGate)
                                    eventResetGate.wait();
                                if (!stream.closed && !stream.destroyed)
                                    stream.rstStream(http2.constants.NGHTTP2_INTERNAL_ERROR);
                            } catch (_) { }
                        });
                    } else if (path === '/redir') {
                        redirStream = stream;
                        stream.respond({ ':status': 302, 'location': '/target' });
                        var chunk = Buffer.alloc(65536, 0x41);
                        try {
                            for (var i = 0; i < 32; i++)
                                stream.write(chunk);
                            stream.end();
                        } catch (e) {
                            redirWriteErr = e.code || String(e);
                        }
                    } else if (path === '/target') {
                        stream.respond({ ':status': 200 });
                        stream.end('target-ok');
                    } else if (path === '/sid') {
                        stream.respond({ ':status': 200 });
                        stream.end(String(sid));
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
        for (var k = 0; k < tcpConns.length; k++) {
            try { tcpConns[k].close(); } catch (_) { }
        }
        for (var m = 0; m < extraServers.length; m++) {
            try { extraServers[m].stop(); } catch (_) { }
        }
    });

    it('resets prefetched H2 body on fetch abort and keeps session usable', async () => {
        var agent = new http.Client(connectOpts);

        var warm = await fetch(baseUrl + '/warm', { agent: agent });
        assert.strictEqual(warm.status, 200);
        assert.strictEqual(await warm.text(), 'warm');

        slowStream = null;
        slowFirstSent = false;
        slowBodyRelease = new coroutine.Event();
        var controller = new AbortController();
        var resp = await fetch(baseUrl + '/slow-body', {
            agent: agent,
            signal: controller.signal
        });
        assert.strictEqual(resp.status, 200);

        var textPromise = resp.text();
        try {
            assert.ok(waitUntil(() => slowFirstSent, 5000),
                'server did not send the first body chunk');
            controller.abort();
            await assert.rejects(() => textPromise);
            assert.ok(waitUntil(() => slowStream && slowStream.destroyed, 5000),
                'server did not observe stream reset after abort');
        } finally {
            slowBodyRelease.set();
        }

        var follow = await fetch(baseUrl + '/warm', { agent: agent });
        assert.strictEqual(follow.status, 200);
        assert.strictEqual(await follow.text(), 'warm');
    });

    it('H2 HttpClient timeout covers headers, body and TLS handshake', async () => {
        var freshAgent = new http.Client(connectOpts);
        var err = null;
        try {
            await fetch(baseUrl + '/slow-headers/600', { agent: freshAgent, timeout: 150 });
        } catch (e) {
            err = e;
        }
        assert.ok(err, 'slow headers request must time out');
        assert.strictEqual(err.name, 'TimeoutError');
        assert.strictEqual(err.code, 'TIMEOUT_ERR');

        var warm = await fetch(baseUrl + '/warm', { agent: freshAgent });
        assert.strictEqual(warm.status, 200);
        assert.strictEqual(await warm.text(), 'warm');

        lateBodyGate = new coroutine.Event();
        try {
            var resp = await fetch(baseUrl + '/slow-body-gated', { agent: freshAgent, timeout: 150 });
            assert.strictEqual(resp.status, 200);
            err = null;
            try {
                await resp.text();
            } catch (e) {
                err = e;
            }
            assert.ok(err, 'slow body read must time out');
            assert.strictEqual(err.name, 'TimeoutError');
            assert.strictEqual(err.code, 'TIMEOUT_ERR');
        } finally {
            lateBodyGate.set();
        }

        var follow = await fetch(baseUrl + '/warm', { agent: freshAgent });
        assert.strictEqual(follow.status, 200);
        assert.strictEqual(await follow.text(), 'warm');

        var blackhole = net.createServer(function (sock) {
            tcpConns.push(sock);
            try { while (sock.read() !== null) { } } catch (_) { }
        });
        rawServers.push(blackhole);
        blackhole.listen(0);
        var bhPort = blackhole.socket.localPort;
        var tlsAgent = new http.Client(connectOpts);
        err = null;
        try {
            await fetch(`https://localhost:${bhPort}/`, { agent: tlsAgent, timeout: 200 });
        } catch (e) {
            err = e;
        }
        assert.ok(err, 'TLS handshake must time out');
        assert.strictEqual(err.name, 'TimeoutError');
        assert.strictEqual(err.code, 'TIMEOUT_ERR');
    });

    it('reused H2 GET resolves response headers before the first body chunk', async () => {
        var agent = new http.Client(connectOpts);
        var warm = await fetch(baseUrl + '/warm', { agent: agent });
        assert.strictEqual(await warm.text(), 'warm');

        lateBodyGate = new coroutine.Event();
        try {
            var resp = null;
            var respErr = null;
            var respReady = false;
            coroutine.start(async function () {
                try {
                    resp = await fetch(baseUrl + '/slow-body-gated', { agent: agent });
                } catch (e) {
                    respErr = e;
                }
                respReady = true;
            });
            assert.ok(waitUntil(function () { return respReady; }, 5000),
                'reused GET response headers were blocked by the body');
            assert.ifError(respErr);
            assert.strictEqual(resp.status, 200);
            lateBodyGate.set();
            assert.strictEqual(await resp.text(), 'late');
        } finally {
            lateBodyGate.set();
        }

        sseGate = new coroutine.Event();
        try {
            var sse = null;
            var sseErr = null;
            var sseReady = false;
            coroutine.start(async function () {
                try {
                    sse = await fetch(baseUrl + '/sse', { agent: agent });
                } catch (e) {
                    sseErr = e;
                }
                sseReady = true;
            });
            assert.ok(waitUntil(function () { return sseReady; }, 5000),
                'SSE response headers were blocked by the body');
            assert.ifError(sseErr);
            assert.strictEqual(sse.status, 200);
            sseGate.set();
            assert.strictEqual(await sse.text(), 'firstsecond');
        } finally {
            sseGate.set();
        }
    });

    it('abort during header wait sends RST and keeps shared session usable', async () => {
        var agent = new http.Client(connectOpts);
        var warm = await fetch(baseUrl + '/warm', { agent: agent });
        assert.strictEqual(await warm.text(), 'warm');

        holdStream = null;
        serverEvents = [];

        var slowPromise = fetch(baseUrl + '/slow-headers/200', { agent: agent });
        var controller = new AbortController();
        var abortErr = null;
        var holdDone = false;
        coroutine.start(async function () {
            try {
                await fetch(baseUrl + '/hold', { agent: agent, signal: controller.signal });
            } catch (e) {
                abortErr = e;
            }
            holdDone = true;
        });
        assert.ok(waitUntil(function () { return !!holdStream; }, 5000),
            'server did not receive /hold request');
        controller.abort();
        assert.ok(waitUntil(function () { return holdDone; }, 5000),
            'aborted request did not settle');
        assert.ok(abortErr, 'aborted request must reject');
        assert.strictEqual(abortErr.name, 'AbortError');
        assert.strictEqual(abortErr.code, 'ABORT_ERR');

        assert.ok(waitUntil(function () {
            return holdStream && holdStream.destroyed;
        }, 1000), 'server did not observe RST_STREAM for aborted stream');
        assert.ok(waitUntil(function () {
            return serverEvents.indexOf('/hold:close:true') >= 0;
        }, 1000), 'server stream close event missing: ' + serverEvents.join(','));

        var slow = await slowPromise;
        assert.strictEqual(slow.status, 200);
        assert.strictEqual(await slow.text(), 'slow');

        var follow = await fetch(baseUrl + '/warm', { agent: agent });
        assert.strictEqual(follow.status, 200);
        assert.strictEqual(await follow.text(), 'warm');
    });

    it('abort cancels a queued H2 handshake waiter', async () => {
        var blackhole = net.createServer(function (sock) {
            tcpConns.push(sock);
            try { while (sock.read() !== null) { } } catch (_) { }
        });
        rawServers.push(blackhole);
        blackhole.listen(0);
        var bhPort = blackhole.socket.localPort;
        var agent = new http.Client(connectOpts);
        var baseTcpCount = tcpConns.length;

        var leaderDone = false;
        var leaderErr = null;
        var waiterDone = false;
        var waiterErr = null;
        var controller = new AbortController();

        coroutine.start(async function () {
            try {
                await fetch(`https://localhost:${bhPort}/`, {
                    agent: agent,
                    timeout: 600
                });
            } catch (e) {
                leaderErr = e;
            }
            leaderDone = true;
        });

        assert.ok(waitUntil(function () {
            return tcpConns.length - baseTcpCount === 1;
        }, 5000), 'leader request did not open a connection');

        var waiterRegistered = false;
        coroutine.start(async function () {
            try {
                var p = fetch(`https://localhost:${bhPort}/`, {
                    agent: agent,
                    timeout: 600,
                    signal: controller.signal
                });
                waiterRegistered = true;
                await p;
            } catch (e) {
                waiterErr = e;
            }
            waiterDone = true;
        });

        assert.ok(waitUntil(function () { return waiterRegistered; }, 5000),
            'waiter request did not start');
        controller.abort();

        assert.ok(waitUntil(function () { return waiterDone; }, 5000),
            'aborted waiter was not woken');
        assert.ok(waiterErr, 'waiter must reject');
        assert.strictEqual(waiterErr.name, 'AbortError');
        assert.strictEqual(waiterErr.code, 'ABORT_ERR');
        assert.strictEqual(leaderDone, false,
            'abort of waiter should not cancel the leader');

        assert.ok(waitUntil(function () { return leaderDone; }, 5000),
            'leader did not time out');
        assert.ok(leaderErr, 'leader must fail');
        assert.strictEqual(leaderErr.name, 'TimeoutError');
        assert.strictEqual(leaderErr.code, 'TIMEOUT_ERR');
        assert.strictEqual(tcpConns.length - baseTcpCount, 1,
            'cancelled waiter must not create its own connection');
    });

    it('isolates H2 pool by TLS verification policy and real ALPN list', () => {
        var insecure = new http.Client(connectOpts);
        var sidInsecure = insecure.getSync(baseUrl + '/sid').body.read(-1).toString();
        assert.strictEqual(sidInsecure.length > 0, true);

        var verifying = new http.Client({});
        var verifyErr = null;
        try {
            verifying.getSync(baseUrl + '/sid');
        } catch (e) {
            verifyErr = e;
        }
        assert.ok(verifyErr, 'verifying client bypassed certificate validation');

        var h2Ctx = tls.createSecureContext(Object.assign({}, connectOpts, {
            alpnProtocols: ['h2']
        }), false);
        var hcH2 = new http.Client(Object.assign({}, connectOpts, {
            secureContext: h2Ctx
        }));
        var sidH2 = hcH2.getSync(baseUrl + '/sid').body.read(-1).toString();
        assert.ok(sidH2.length > 0);

        var h1Path = '/sid-h1-only';
        var h1Ctx = tls.createSecureContext(Object.assign({}, connectOpts, {
            alpnProtocols: ['http/1.1']
        }), false);
        var hcH1 = new http.Client(Object.assign({}, connectOpts, {
            secureContext: h1Ctx
        }));
        var h1Err = null;
        try {
            hcH1.getSync(baseUrl + h1Path);
        } catch (e) {
            h1Err = e;
        }
        assert.ok(h1Err, 'alpn=http/1.1 client unexpectedly reused an H2 session');
        assert.strictEqual(serverPaths.indexOf(h1Path), -1,
            'http/1.1 client request arrived on an H2 stream');

        insecure.destroy();
        verifying.destroy();
        hcH2.destroy();
        hcH1.destroy();
    });

    it('H2 redirect cancels the old stream and keeps the session usable', () => {
        redirStream = null;
        redirWriteErr = null;
        var agent = new http.Client(connectOpts);
        var resp = agent.getSync(baseUrl + '/redir');
        assert.strictEqual(resp.statusCode, 200);
        assert.strictEqual(resp.body.read(-1).toString(), 'target-ok');
        assert.ok(redirStream, 'redirect server stream was not captured');
        assert.ok(waitUntil(function () {
            return redirStream.closed && redirStream.destroyed;
        }, 500), 'redirect stream stayed open: closed=' + redirStream.closed
            + ' destroyed=' + redirStream.destroyed);
        resp = agent.getSync(baseUrl + '/warm');
        assert.strictEqual(resp.body.read(-1).toString(), 'warm');
        agent.destroy();
    });

    it('concurrent stream retry keeps shared session ownership for destroy', () => {
        var ctx = makeServerContext();
        var localSessions = [];
        var rstOnce = false;
        var localSvr = new http2.Server(ctx, 0, function () { });
        localSvr.on('session', function (s) {
            localSessions.push(s);
            s.on('stream', function (stream, headers) {
                var path = headers[':path'] || '';
                try {
                    if (path === '/slow') {
                        localSlowStarted = true;
                        stream.respond({ ':status': 200 });
                        coroutine.start(function () {
                            try {
                                coroutine.sleep(150);
                                if (!stream.closed && !stream.destroyed)
                                    stream.end('slow');
                            } catch (_) { }
                        });
                    } else if (path === '/rst-once') {
                        if (!rstOnce) {
                            rstOnce = true;
                            stream.rstStream(http2.constants.NGHTTP2_CANCEL);
                        } else {
                            stream.respond({ ':status': 200 });
                            stream.end('ok');
                        }
                    } else {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    }
                } catch (_) { }
            });
        });
        localSvr.start();
        extraServers.push(localSvr);
        var localPort = localSvr.address().port;
        var base = `https://localhost:${localPort}`;
        var agent = new http.Client(connectOpts);
        assert.strictEqual(agent.getSync(base + '/warm').body.read(-1).toString(), 'ok');

        var slowResult = null;
        var slowErr = null;
        localSlowStarted = false;
        var fiber = coroutine.start(function () {
            try {
                slowResult = agent.getSync(base + '/slow').body.read(-1).toString();
            } catch (e) {
                slowErr = e;
            }
        });
        assert.ok(waitUntil(function () { return localSlowStarted; }, 500),
            'server did not receive /slow before retry');
        var retryBody = null;
        var retryErr = null;
        try {
            retryBody = agent.getSync(base + '/rst-once').body.read(-1).toString();
        } catch (e) {
            retryErr = e;
        }
        fiber.join();
        assert.ifError(retryErr);
        assert.strictEqual(retryBody, 'ok');
        assert.ifError(slowErr);
        assert.strictEqual(slowResult, 'slow');
        assert.strictEqual(localSessions.length, 1,
            'expected both requests to share one session');

        agent.destroy();
        assert.ok(waitUntil(function () {
            return localSessions[0].closed && localSessions[0].destroyed;
        }, 500), 'HttpClient.destroy leaked shared H2 session after stream retry');
    });

    it('enableH2:false never uses HTTP/2 even with custom ALPN h2', () => {
        var h2Ctx = tls.createSecureContext({
            alpnProtocols: ['h2', 'http/1.1'],
            rejectUnauthorized: false,
            rejectUnverified: false
        }, false);

        var before = serverStreams;
        var hcH2 = new http.Client({ secureContext: h2Ctx, enableH2: true });
        var resH2 = hcH2.getSync(baseUrl + '/enableh2-control');
        assert.strictEqual(resH2.statusCode, 200);
        assert.ok(serverStreams > before, 'control client did not use H2');
        hcH2.destroy();

        var hcH1 = new http.Client({ secureContext: h2Ctx, enableH2: false });
        var beforeH1 = serverStreams;
        var err = null;
        try {
            hcH1.getSync(baseUrl + '/enableh2-disabled');
        } catch (e) {
            err = e;
        }
        assert.ok(err, 'enableH2:false unexpectedly reached the H2 server');
        assert.strictEqual(serverStreams, beforeH1, 'enableH2:false created an H2 stream');
        hcH1.destroy();

        var dualSvr = tls.createServer(makeServerContext(['h2', 'http/1.1']), function (conn) {
            rawConns.push(conn);
            try {
                var req = conn.read();
                while (req && req.toString().indexOf('\r\n\r\n') < 0)
                    req = Buffer.concat([req, conn.read()]);
                conn.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
                coroutine.start(function () {
                    try {
                        coroutine.sleep(20);
                        conn.close();
                    } catch (_) { }
                });
            } catch (_) { }
        });
        rawServers.push(dualSvr);
        dualSvr.listen(0);
        var dualPort = dualSvr.socket.localPort;

        var hcDual = new http.Client({ secureContext: h2Ctx, enableH2: false });
        var resDual = hcDual.getSync('https://localhost:' + dualPort + '/');
        assert.strictEqual(resDual.statusCode, 200);
        assert.strictEqual(resDual.body.read(-1).toString(), 'ok');
        hcDual.destroy();
    });

    it('aborts promptly while waiting for peer SETTINGS', () => {
        var rawEnded = 0;
        var rawSvr = tls.createServer(makeServerContext(), function (conn) {
            rawConns.push(conn);
            conn.on('error', function () { });
            try { while (conn.read() !== null) { } } catch (_) { }
            rawEnded++;
            try { conn.close(); } catch (_) { }
        });
        rawServers.push(rawSvr);
        rawSvr.listen(0);
        var rawPort = rawSvr.socket.localPort;

        var ac = new AbortController();
        var hc = new http.Client(connectOpts);
        var err = null;
        var resp = null;
        var done = false;
        var beforeConns = rawConns.length;
        var req = hc.request('GET', 'https://localhost:' + rawPort + '/stall', {
            signal: ac.signal
        }, function (r) {
            resp = r;
            done = true;
        });
        req.on('error', function (e) {
            err = e;
            done = true;
        });
        req.end();

        assert.ok(waitUntil(function () {
            return rawConns.length > beforeConns;
        }, 5000), 'raw server did not receive the connection');
        ac.abort();

        assert.ok(waitUntil(function () { return done; }, 5000),
            'abort during SETTINGS wait did not settle');
        assert.strictEqual(resp, null, 'aborted request unexpectedly got a response');
        assert.ok(err, 'aborted request did not emit error');
        assert.ok(err.code === 'ABORT_ERR' || /abort/i.test(err.message || err.name || ''),
            'unexpected abort error: ' + (err.code || err.message));

        assert.ok(waitUntil(function () { return rawEnded > 0; }, 5000),
            'stalled session socket remained open after abort');
        hc.destroy();
    });

    it('aborts promptly while reading a blocked request-body stream', () => {
        var tcpSvr = new net.Server(0, function (conn) {
            tcpConns.push(conn);
            conn.on('error', function () { });
            try { while (conn.read() !== null) { } } catch (_) { }
        });
        tcpSvr.start();
        var sock = new net.Socket();
        var hcBody = new http.Client(connectOpts);
        try {
            sock.connect(tcpSvr.address().port, '127.0.0.1');
            var bodyRange = new io.RangeStream(sock, 1000000);
            var bodyAc = new AbortController();
            var bodyErr = null;
            var bodyDone = false;
            var beforeCount = serverStreams;
            var p = fetch(baseUrl + '/body-abort', {
                method: 'POST',
                body: bodyRange,
                signal: bodyAc.signal,
                agent: hcBody
            });
            p.then(function () {
                bodyDone = true;
            }, function (e) {
                bodyErr = e;
                bodyDone = true;
            });
            coroutine.sleep(60);
            bodyAc.abort();
            assert.ok(waitUntil(function () { return bodyDone; }, 5000),
                'abort during blocked body read did not settle');
            assert.ok(bodyErr, 'aborted body upload unexpectedly succeeded');
            assert.ok(bodyErr.code === 'ABORT_ERR' || /abort/i.test(bodyErr.message || bodyErr.name || ''),
                'unexpected body abort error: ' + (bodyErr.code || bodyErr.message));
            assert.strictEqual(serverStreams, beforeCount,
                'aborted body upload still reached the server');
        } finally {
            try { sock.close(); } catch (_) { }
            try { tcpSvr.stop(); } catch (_) { }
            hcBody.destroy();
        }
    });

    it('internal H2 response body delivers full event lifecycle for streaming body', async () => {
        var hc = new http.Client(connectOpts);
        eventBodyGate = new coroutine.Event();
        var events = [];
        var body = '';
        try {
            var resp = await fetch(baseUrl + '/event-body', { agent: hc });
            var st = resp.body;
            st.on('data', function (d) {
                body += d.toString();
                events.push('D');
            });
            st.on('end', function () { events.push('E'); });
            st.on('finish', function () { events.push('F'); });
            st.on('error', function (e) { events.push('X:' + (e.code || e.message)); });
            st.on('close', function (he) { events.push('C:' + (!!he)); });
            eventBodyGate.set();
            assert.ok(waitUntil(function () {
                return events.indexOf('C:true') >= 0 || events.indexOf('C:false') >= 0;
            }, 5000), 'internal body stream did not close: ' + events.join(','));
            assert.strictEqual(body, 'firstsecond');
            assert.strictEqual(events.filter(function (e) { return e === 'E'; }).length, 1,
                'end count: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e === 'F'; }).length, 1,
                'finish count: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1,
                'close count: ' + events.join(','));
            assert.strictEqual(events[events.length - 1], 'C:false',
                'close must be last and clean: ' + events.join(','));
            assert.ok(events.indexOf('E') < events.indexOf('C:false'),
                'end must precede close: ' + events.join(','));
            assert.ok(events.indexOf('F') < events.indexOf('C:false'),
                'finish must precede close: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'X'; }).length, 0,
                'unexpected error: ' + events.join(','));
        } finally {
            if (eventBodyGate)
                eventBodyGate.set();
            hc.destroy();
        }
    });

    it('internal H2 response body delivers end/close for small and empty bodies', async () => {
        for (var ci = 0; ci < 2; ci++) {
            var path = ci === 0 ? '/event-small' : '/event-empty';
            var hc = new http.Client(connectOpts);
            var events = [];
            var body = '';
            try {
                var resp = await fetch(baseUrl + path, { agent: hc });
                var st = resp.body;
                st.on('data', function (d) {
                    body += d.toString();
                    events.push('D');
                });
                st.on('end', function () { events.push('E'); });
                st.on('finish', function () { events.push('F'); });
                st.on('error', function (e) { events.push('X:' + (e.code || e.message)); });
                st.on('close', function (he) { events.push('C:' + (!!he)); });
                assert.ok(waitUntil(function () {
                    return events.indexOf('C:true') >= 0 || events.indexOf('C:false') >= 0;
                }, 5000), path + ' did not close: ' + events.join(','));
                assert.strictEqual(body, ci === 0 ? 'hello' : '', path + ' data mismatch');
                assert.strictEqual(events.filter(function (e) { return e === 'E'; }).length, 1,
                    path + ' end count: ' + events.join(','));
                assert.strictEqual(events.filter(function (e) { return e === 'F'; }).length, 1,
                    path + ' finish count: ' + events.join(','));
                assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1,
                    path + ' close count: ' + events.join(','));
                assert.strictEqual(events[events.length - 1], 'C:false',
                    path + ' close must be last and clean: ' + events.join(','));
                assert.ok(events.indexOf('E') < events.indexOf('C:false'),
                    path + ' end before close: ' + events.join(','));
                assert.ok(events.indexOf('F') < events.indexOf('C:false'),
                    path + ' finish before close: ' + events.join(','));
                assert.strictEqual(events.filter(function (e) { return e[0] === 'X'; }).length, 0,
                    path + ' unexpected error: ' + events.join(','));
            } finally {
                hc.destroy();
            }
        }
    });

    it('internal H2 response body emits error then close on reset in event mode', async () => {
        var hc = new http.Client(connectOpts);
        eventResetGate = new coroutine.Event();
        var events = [];
        try {
            var resp = await fetch(baseUrl + '/event-reset', { agent: hc });
            var st = resp.body;
            st.on('data', function () { events.push('D'); });
            st.on('end', function () { events.push('E'); });
            st.on('error', function (e) { events.push('X:' + (e.code || e.message)); });
            st.on('close', function (he) { events.push('C:' + (!!he)); });
            eventResetGate.set();
            assert.ok(waitUntil(function () {
                return events.indexOf('C:true') >= 0 || events.indexOf('C:false') >= 0;
            }, 5000), 'reset stream did not close: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'X'; }).length, 1,
                'error count: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1,
                'close count: ' + events.join(','));
            assert.strictEqual(events[events.length - 1], 'C:true',
                'close must be last and hadError: ' + events.join(','));
            assert.ok(events.indexOf('X:' + 'ERR_HTTP2_STREAM_ERROR') >= 0,
                'reset error code missing: ' + events.join(','));
        } finally {
            if (eventResetGate)
                eventResetGate.set();
            hc.destroy();
        }
    });
});
