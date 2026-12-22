var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;

describe('http2 regression', () => {
    var svr;
    var port;
    var serverPings = [];
    var lastSession = null;

    before(() => {
        var ctx = helpers.makeServerContext();

        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            lastSession = session;
            session.on('ping', function (payload) {
                serverPings.push(payload.length);
            });
            session.on('stream', function (stream, headers) {
                var path = headers[':path'];
                if (path === '/multi') {
                    stream.respond({
                        ':status': 200,
                        'x-a': ['v1', 'v2', 'v3'],
                        'set-cookie': ['a=1', 'b=2']
                    });
                    stream.write('body');
                    stream.sendTrailers({ 'x-tr': 't' });
                    stream.end();
                } else if (path === '/informational') {
                    stream.additionalHeaders({ ':status': 103, 'link': '</x>' });
                    stream.respond({ ':status': 200, 'x-final': 'yes' });
                    stream.write('ok');
                    stream.end();
                } else if (path === '/echo') {
                    var body = stream.readAll();
                    stream.respond({ ':status': 200 });
                    stream.write(body || 'empty');
                    stream.end();
                } else if (path === '/chunks') {
                    stream.respond({ ':status': 200 });
                    stream.write('abc');
                    coroutine.start(function () {
                        try {
                            coroutine.sleep(5);
                            if (!stream.closed && !stream.destroyed)
                                stream.write('defgh');
                            coroutine.sleep(5);
                            if (!stream.closed && !stream.destroyed)
                                stream.write('ijklmnopq');
                            if (!stream.closed && !stream.destroyed)
                                stream.end();
                        } catch (_) { }
                    });
                } else if (path === '/bad-header') {
                    try {
                        stream.respond({ ':status': 200, connection: 'close' });
                        stream.end();
                    } catch (e) {
                        stream.respond({ ':status': 200 });
                        stream.write(e.code || 'error');
                        stream.end();
                    }
                } else if (path === '/goaway') {
                    stream.respond({ ':status': 200 });
                    stream.write('go');
                    stream.end();
                    session.goaway(0, stream.id);
                } else if (path === '/ping-goaway') {
                    stream.respond({ ':status': 200 });
                    stream.end('pong');
                } else if (path === '/drain') {
                    var body = stream.readAll();
                    stream.respond({ ':status': 200 });
                    stream.end(String(body ? body.length : 0));
                } else {
                    stream.respond({ ':status': 200 });
                    stream.end('ok');
                }
            });
        });
        svr.start();
        port = svr.address().port;
    });

    after(() => {
        if (svr)
            svr.stop();
    });

    it('preserves duplicate response headers as arrays', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/multi' });
        var trailers = [];
        stream.on('trailers', h => trailers.push(h['x-tr']));
        var body = stream.readAll();
        assert.ok(waitUntil(function () { return trailers.length === 1; }, 500),
            'trailers event missing');

        assert.strictEqual(body.toString(), 'body');
        assert.deepStrictEqual(stream.headers['x-a'], ['v1', 'v2', 'v3']);
        assert.deepStrictEqual(stream.headers['set-cookie'], ['a=1', 'b=2']);
        assert.deepStrictEqual(trailers, ['t']);
        session.close();
    });

    it('handles 1xx informational headers before final response', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/informational' });
        var statuses = [];
        stream.on('headers', h => statuses.push(h[':status']));
        var body = stream.read();
        assert.ok(waitUntil(function () { return statuses.length === 2; }, 500),
            'informational headers missing: ' + statuses.join(','));

        assert.strictEqual(body.toString(), 'ok');
        assert.strictEqual(stream.headers[':status'], '200');
        assert.strictEqual(stream.headers['x-final'], 'yes');
        assert.deepStrictEqual(statuses, ['103', '200']);
        session.close();
    });

    it('supports end() half-close and still reads the response', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'POST', ':path': '/echo' });
        stream.write('abc');
        stream.end();
        var body = stream.readAll();
        assert.strictEqual(body.toString(), 'abc');
        assert.strictEqual(stream.headers[':status'], '200');
        session.close();
    });

    it('reports destroyed/closed immediately after stream.destroy()', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/goaway' });
        assert.strictEqual(stream.destroyed, false);
        assert.strictEqual(stream.closed, false);
        stream.destroy();
        assert.strictEqual(stream.destroyed, true);
        assert.strictEqual(stream.closed, true);
        session.close();
    });

    it('preserves exact read(n) across DATA chunks', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/chunks' });
        var chunks = [];
        var b;
        while ((b = stream.read(10)) !== null)
            chunks.push(b.toString());
        assert.deepStrictEqual(chunks, ['abcdefghij', 'klmnopq']);
        session.close();
    });

    it('measures ping RTT, emits ping events and GOAWAY events', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var goaway = null;
        session.on('goaway', (code, last, opaque) => {
            goaway = { code, last, opaque };
        });

        serverPings.length = 0;
        var rtt = session.ping();
        assert.strictEqual(typeof rtt, 'number');
        assert.ok(waitUntil(function () { return serverPings.length === 1; }, 500),
            'server ping event missing');
        assert.deepStrictEqual(serverPings, [8]);

        var stream = session.request({ ':method': 'GET', ':path': '/goaway' });
        assert.strictEqual(stream.read().toString(), 'go');
        assert.ok(waitUntil(function () { return !!goaway; }, 1000),
            'goaway event missing');
        assert.ok(waitUntil(function () { return session.closed; }, 500),
            'session did not mark closed after GOAWAY');
        assert.ok(goaway);
        assert.strictEqual(goaway.code, 0);
        assert.strictEqual(goaway.last, stream.id);
        assert.strictEqual(session.closed, true);
        assert.throws(() => session.request({ ':method': 'GET', ':path': '/' }),
            { code: 'ERR_HTTP2_INVALID_SESSION' });
        session.close();
    });

    it('rejects invalid outgoing headers', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        assert.throws(() => session.request({
            ':method': 'GET',
            ':path': '/',
            connection: 'close'
        }), { code: 'ERR_HTTP2_INVALID_HEADER_NAME' });

        var stream = session.request({ ':method': 'GET', ':path': '/bad-header' });
        assert.strictEqual(stream.readAll().toString(), 'ERR_HTTP2_INVALID_HEADER_NAME');
        session.close();
    });

    it('rejects ALPN mismatch on connect', () => {
        var badCtx = helpers.makeServerContext(['http/1.1']);
        var badSvr = new http2.Server(badCtx, 0, function () { });
        badSvr.start();
        try {
            // The server advertises only http/1.1 and now rejects the
            // no-overlap ClientHello with the fatal no_application_protocol
            // TLS alert, so the failure surfaces from the handshake.
            assert.throws(() => {
                http2.connect(`https://localhost:${badSvr.address().port}`, connectOpts);
            }, { code: 'ERR_OSSL_TLSV1_ALERT_NO_APPLICATION_PROTOCOL' });
        } finally {
            badSvr.stop();
        }
    });

    it('does not destroy shared H2 sessions when one HttpClient is destroyed', () => {
        var http = require('http');
        var hc1 = new http.Client(connectOpts);
        var hc2 = new http.Client(connectOpts);

        var r1 = hc1.getSync(`https://localhost:${port}/a`);
        r1.body.readAll();
        var r2 = hc2.getSync(`https://localhost:${port}/b`);
        r2.body.readAll();

        hc1.destroy();

        var r3 = hc2.getSync(`https://localhost:${port}/c`);
        assert.strictEqual(r3.statusCode, 200);
        assert.strictEqual(r3.body.readAll().toString(), 'ok');
        hc2.destroy();
    });

    it('completes concurrent flush waiters and keeps other fibers running', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var st = session.request({ ':method': 'POST', ':path': '/drain' }, { endStream: false });
        var bodySize = 512 * 1024;
        st.write(Buffer.alloc(bodySize, 0x42));

        var done = 0;
        var errors = [];
        var ticked = false;
        coroutine.start(function () {
            coroutine.sleep(0);
            ticked = true;
        });
        for (var i = 0; i < 8; i++) {
            coroutine.start(function () {
                try {
                    st.flush();
                } catch (e) {
                    errors.push(e);
                }
                done++;
            });
        }
        assert.ok(waitUntil(function () { return done === 8 && ticked; }, 2000),
            'flush waiters/fiber progress incomplete: done=' + done + ' ticked=' + ticked);
        assert.strictEqual(errors.length, 0,
            'flush failed: ' + (errors[0] && (errors[0].code || errors[0].message)));

        st.end();
        var body = st.readAll();
        assert.ok(body && body.toString() === String(bodySize),
            'server drain mismatch: ' + (body && body.toString()) + '/' + bodySize);
        session.close();
    });
});
