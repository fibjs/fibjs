var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var tls = require('tls');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;
var makeServerContext = helpers.makeServerContext;

describe('http2 headers', () => {
    var svr;
    var port;
    var baseUrl;
    var rawConns = [];
    var rawServers = [];
    var reqHeadersByPath = {};
    var headerErrors = {};
    var apiErrors = {};
    var connectHeaders = null;

    before(() => {
        var ctx = makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    if (headers[':method'] === 'CONNECT') {
                        connectHeaders = headers;
                        stream.respond({ ':status': 200 });
                        var req = stream.readAll();
                        stream.end('pong:' + (req ? req.toString() : ''));
                        return;
                    }
                    var path = headers[':path'] || '';
                    if (path === '/bad-order') {
                        // Deliberately insert regular fields before :status.
                        stream.respond({ 'x-a': '1', ':status': 200 });
                        stream.end('ok');
                    } else if (path === '/bad-order-info') {
                        stream.additionalHeaders({ 'x-info': '1', ':status': 103 });
                        stream.respond({ 'x-final': 'yes', ':status': 200 });
                        stream.end('ok');
                    } else if (path === '/invalid-status') {
                        var msg = 'no-error';
                        try {
                            stream.respond({ ':status': 101 });
                        } catch (e) {
                            msg = e.code || String(e);
                        }
                        stream.respond({ ':status': 200 });
                        stream.end(msg);
                    } else if (path === '/invalid-value') {
                        var msg2 = 'no-error';
                        try {
                            stream.respond({ ':status': 200, 'x-bad': 'v\x01w' });
                        } catch (e2) {
                            msg2 = e2.code || String(e2);
                        }
                        stream.respond({ ':status': 200 });
                        stream.end(msg2);
                    } else if (path === '/invalid-space') {
                        var msg3 = 'no-error';
                        try {
                            stream.respond({ ':status': 200, 'x-bad': ' lead' });
                        } catch (e3) {
                            msg3 = e3.code || String(e3);
                        }
                        stream.respond({ ':status': 200 });
                        stream.end(msg3);
                    } else if (path === '/invalid-te') {
                        var msg4 = 'no-error';
                        try {
                            stream.respond({ ':status': 200, 'te': 'gzip' });
                        } catch (e4) {
                            msg4 = e4.code || String(e4);
                        }
                        stream.respond({ ':status': 200 });
                        stream.end(msg4);
                    } else if (path.indexOf('/echo-') === 0) {
                        reqHeadersByPath[path] = headers;
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    } else if (path === '/header-errors') {
                        var herrs = {};
                        try {
                            stream.respond({ ':status': 200, 'http2-settings': 'AAM' });
                        } catch (e) {
                            herrs.respSettings = e.code || String(e);
                        }
                        try {
                            stream.respond({ ':status': 200, 'te': 'Trailers' });
                        } catch (e) {
                            herrs.respTe = e.code || String(e);
                        }
                        try {
                            stream.additionalHeaders({ ':status': 103, 'http2-settings': 'AAM' });
                        } catch (e) {
                            herrs.infoSettings = e.code || String(e);
                        }
                        try {
                            stream.additionalHeaders({ ':status': 103, 'te': 'Trailers' });
                        } catch (e) {
                            herrs.infoTe = e.code || String(e);
                        }
                        headerErrors = herrs;
                        stream.respond({ ':status': 200 });
                        try {
                            stream.sendTrailers({ 'http2-settings': 'AAM' });
                        } catch (e) {
                            herrs.trailerSettings = e.code || String(e);
                        }
                        stream.end('ok');
                    } else if (path === '/api-errors') {
                        var errs = {};
                        try {
                            stream.additionalHeaders({ ':status': 200 });
                        } catch (e) {
                            errs.info200 = e.code || String(e);
                        }
                        try {
                            stream.additionalHeaders({ ':status': 99 });
                        } catch (e) {
                            errs.info99 = e.code || String(e);
                        }
                        try {
                            stream.additionalHeaders({ ':status': 101 });
                        } catch (e) {
                            errs.info101 = e.code || String(e);
                        }
                        try {
                            stream.respond({ ':status': 101 });
                        } catch (e) {
                            errs.resp101 = e.code || String(e);
                        }
                        try {
                            stream.respond({ ':foo': 'bar' });
                        } catch (e) {
                            errs.respPseudo = e.code || String(e);
                        }
                        stream.respond({ ':status': 200 });
                        try {
                            stream.sendTrailers({ ':foo': 'bar' });
                        } catch (e) {
                            errs.trailerPseudo = e.code || String(e);
                        }
                        apiErrors = errs;
                        stream.end('ok');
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
    });

    it('emits pseudo-headers before regular response headers', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/bad-order' });
        var body = stream.readAll();
        assert.strictEqual(body.toString(), 'ok');
        assert.strictEqual(stream.headers[':status'], '200');
        assert.strictEqual(stream.headers['x-a'], '1');

        var infoStream = session.request({ ':method': 'GET', ':path': '/bad-order-info' });
        var statuses = [];
        infoStream.on('headers', function (h) { statuses.push(h[':status']); });
        var infoBody = infoStream.readAll();
        assert.ok(waitUntil(function () { return statuses.length === 2; }, 500),
            'informational headers missing: ' + statuses.join(','));
        assert.strictEqual(infoBody.toString(), 'ok');
        assert.deepStrictEqual(statuses, ['103', '200']);
        assert.strictEqual(infoStream.headers['x-final'], 'yes');
        session.close();
    });

    it('validates response headers, status and outgoing header limits', () => {
        var session = http2.connect(baseUrl, connectOpts);

        var s1 = session.request({ ':method': 'GET', ':path': '/invalid-status' });
        assert.strictEqual(s1.readAll().toString(), 'ERR_HTTP2_STATUS_INVALID');

        var s2 = session.request({ ':method': 'GET', ':path': '/invalid-value' });
        assert.strictEqual(s2.readAll().toString(), 'ERR_HTTP2_INVALID_HEADER_VALUE');

        var s3 = session.request({ ':method': 'GET', ':path': '/invalid-space' });
        assert.strictEqual(s3.readAll().toString(), 'ERR_HTTP2_INVALID_HEADER_VALUE');

        var s4 = session.request({ ':method': 'GET', ':path': '/invalid-te' });
        assert.strictEqual(s4.readAll().toString(), 'ERR_HTTP2_INVALID_HEADER_VALUE');

        assert.throws(() => session.request({
            ':method': 'GET',
            ':path': '/ok',
            'te': 'gzip'
        }), { code: 'ERR_HTTP2_INVALID_HEADER_VALUE' });
        var teOk = session.request({
            ':method': 'GET',
            ':path': '/ok',
            'te': 'trailers'
        });
        assert.strictEqual(teOk.readAll().toString(), 'ok');

        // 124 header fields <= 128 count limit, raw name+value < 65535, but
        // with the required 32-byte per-field overhead it must be rejected.
        var headers = {
            ':method': 'GET',
            ':path': '/ok',
            ':scheme': 'https',
            ':authority': 'localhost'
        };
        for (var i = 0; i < 120; i++)
            headers['x-h-' + i] = 'x'.repeat(515);
        assert.throws(() => session.request(headers), {
            code: 'ERR_HTTP2_HEADERS_TOO_LARGE'
        });

        session.close();
    });

    it('supports standard CONNECT and validates pseudo-headers', () => {
        connectHeaders = null;
        var session = http2.connect(baseUrl, connectOpts);
        var st = session.request({ ':method': 'CONNECT', ':authority': 'example.com:443' });
        st.write('ping');
        st.end();
        assert.strictEqual(st.readAll().toString(), 'pong:ping');
        assert.ok(waitUntil(function () { return connectHeaders; }, 500),
            'server did not receive CONNECT stream');
        assert.strictEqual(connectHeaders[':method'], 'CONNECT');
        assert.strictEqual(connectHeaders[':authority'], 'example.com:443');
        assert.strictEqual(connectHeaders[':scheme'], undefined);
        assert.strictEqual(connectHeaders[':path'], undefined);

        assert.throws(function () {
            session.request({ ':method': 'CONNECT' });
        }, { code: 'ERR_HTTP2_CONNECT_AUTHORITY' });
        assert.throws(function () {
            session.request({ ':method': 'CONNECT', ':authority': 'a', ':scheme': 'https' });
        }, { code: 'ERR_HTTP2_CONNECT_SCHEME' });
        assert.throws(function () {
            session.request({ ':method': 'CONNECT', ':authority': 'a', ':path': '/' });
        }, { code: 'ERR_HTTP2_CONNECT_PATH' });

        // Extended CONNECT carries :protocol and the regular pseudo-headers.
        var extSvr = new http2.Server(makeServerContext(), 0, function () { });
        var extHeaders = null;
        extSvr.on('session', function (s) {
            s.settings({ enableConnectProtocol: true });
            s.on('error', function () { });
            s.on('stream', function (st, h) {
                st.on('error', function () { });
                extHeaders = h;
                st.respond({ ':status': 200 });
                st.end('websocket-ok');
            });
        });
        extSvr.start();
        var extPort = extSvr.address().port;
        var extSession = http2.connect('https://localhost:' + extPort, connectOpts);
        assert.ok(waitUntil(function () {
            return extSession.remoteSettings.enableConnectProtocol === true;
        }, 500), 'enableConnectProtocol setting not negotiated');
        var extThrown = null;
        var ext = null;
        try {
            ext = extSession.request({
                ':method': 'CONNECT',
                ':protocol': 'websocket',
                ':scheme': 'https',
                ':authority': 'example.com',
                ':path': '/chat'
            });
            ext.on('error', function () { });
            ext.end();
        } catch (e) {
            extThrown = e;
        }
        assert.strictEqual(extThrown, null, 'extended CONNECT request rejected: ' + (extThrown && extThrown.code));
        assert.strictEqual(ext.readAll().toString(), 'websocket-ok');
        assert.ok(waitUntil(function () { return extHeaders; }, 500),
            'server did not receive extended CONNECT');
        assert.strictEqual(extHeaders[':method'], 'CONNECT');
        assert.strictEqual(extHeaders[':protocol'], 'websocket');
        assert.strictEqual(extHeaders[':scheme'], 'https');
        assert.strictEqual(extHeaders[':authority'], 'example.com');
        assert.strictEqual(extHeaders[':path'], '/chat');
        assert.strictEqual(http2.getDefaultSettings().enableConnectProtocol, false);
        extSession.close();
        extSvr.stop();
        session.close();
    });

    it('rejects http2-settings and case-variant te, and uses host authority fallback', () => {
        var session = http2.connect(baseUrl, connectOpts);

        assert.throws(function () {
            session.request({
                ':method': 'GET', ':path': '/echo-default',
                'http2-settings': 'AAMAAABkAAQAAP__'
            });
        }, { code: 'ERR_HTTP2_INVALID_HEADER_NAME' });
        assert.throws(function () {
            session.request({
                ':method': 'GET', ':path': '/echo-default',
                'te': 'Trailers'
            });
        }, { code: 'ERR_HTTP2_INVALID_HEADER_VALUE' });
        assert.throws(function () {
            session.request({
                ':method': 'GET', ':path': '/echo-default',
                'connection': 'close'
            });
        }, { code: 'ERR_HTTP2_INVALID_HEADER_NAME' });

        var okTe = session.request({
            ':method': 'GET', ':path': '/echo-default', 'te': 'trailers'
        });
        assert.strictEqual(okTe.readAll().toString(), 'ok');
        assert.strictEqual(reqHeadersByPath['/echo-default']['te'], 'trailers');

        // Response/additionalHeaders/trailers enforce the same matrix.
        var he = session.request({ ':method': 'GET', ':path': '/header-errors' });
        assert.strictEqual(he.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return headerErrors.trailerSettings; }, 500),
            'header error matrix missing: ' + JSON.stringify(headerErrors));
        assert.strictEqual(headerErrors.respSettings, 'ERR_HTTP2_INVALID_HEADER_NAME');
        assert.strictEqual(headerErrors.infoSettings, 'ERR_HTTP2_INVALID_HEADER_NAME');
        assert.strictEqual(headerErrors.trailerSettings, 'ERR_HTTP2_INVALID_HEADER_NAME');
        assert.strictEqual(headerErrors.respTe, 'ERR_HTTP2_INVALID_HEADER_VALUE');
        assert.strictEqual(headerErrors.infoTe, 'ERR_HTTP2_INVALID_HEADER_VALUE');

        // host-only request must not get a default :authority alongside host.
        var hostOnly = session.request({
            ':method': 'GET', ':path': '/echo-host', 'host': 'example.com'
        });
        assert.strictEqual(hostOnly.readAll().toString(), 'ok');
        var hh = reqHeadersByPath['/echo-host'];
        assert.strictEqual(hh['host'], 'example.com');
        assert.strictEqual(hh[':authority'], undefined,
            'default :authority added with host: ' + JSON.stringify(hh));

        // Explicit :authority wins and the host header is preserved.
        var both = session.request({
            ':method': 'GET', ':path': '/echo-both',
            ':authority': 'authority.example.com',
            'host': 'host.example.com'
        });
        assert.strictEqual(both.readAll().toString(), 'ok');
        var hb = reqHeadersByPath['/echo-both'];
        assert.strictEqual(hb[':authority'], 'authority.example.com');
        assert.strictEqual(hb['host'], 'host.example.com');

        // Default authority is still filled when neither is present.
        var def = session.request({ ':method': 'GET', ':path': '/echo-default2' });
        assert.strictEqual(def.readAll().toString(), 'ok');
        assert.ok(reqHeadersByPath['/echo-default2'][':authority'], 'missing default :authority');

        assert.throws(function () {
            session.request({ ':method': 'CONNECT', 'host': 'example.com' });
        }, { code: 'ERR_HTTP2_CONNECT_AUTHORITY' });
        session.close();
    });

    it('validates response, informational and trailer error codes', () => {
        var session = http2.connect(baseUrl, connectOpts);

        var st = session.request({ ':method': 'GET', ':path': '/api-errors' });
        assert.strictEqual(st.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return apiErrors.resp101; }, 500),
            'api error record missing: ' + JSON.stringify(apiErrors));
        assert.strictEqual(apiErrors.info200, 'ERR_HTTP2_INVALID_INFO_STATUS');
        assert.strictEqual(apiErrors.info99, 'ERR_HTTP2_INVALID_INFO_STATUS');
        assert.strictEqual(apiErrors.info101, 'ERR_HTTP2_STATUS_101');
        assert.strictEqual(apiErrors.resp101, 'ERR_HTTP2_STATUS_INVALID');
        assert.strictEqual(apiErrors.respPseudo, 'ERR_HTTP2_INVALID_PSEUDOHEADER');
        assert.strictEqual(apiErrors.trailerPseudo, 'ERR_HTTP2_INVALID_PSEUDOHEADER');
        session.close();
    });

    it('rejects invalid raw response headers with a stream error', () => {
        var rawCtx = makeServerContext();
        var releaseRaw = new coroutine.Event();
        var badSvr = tls.createServer(rawCtx, function (conn) {
            rawConns.push(conn);
            var got = Buffer.alloc(0);
            var stop = false;
            coroutine.start(function () {
                try {
                    while (!stop) {
                        var d = conn.read();
                        if (d === null)
                            break;
                        got = Buffer.concat([got, d]);
                    }
                } catch (_) { }
            });
            try {
                conn.write(helpers.settingsFrame([]));
                waitUntil(function () {
                    return helpers.parseFrames(got).some(function (f) {
                        return f.type === 1;
                    });
                }, 5000);
                conn.write(helpers.beFrame(1, 0x05, 1, Buffer.from([0x88, 0x88])));
                releaseRaw.wait();
            } catch (_) { }
            stop = true;
            try { conn.close(); } catch (_) { }
        });
        rawServers.push(badSvr);
        badSvr.listen(0);
        var badPort = badSvr.socket.localPort;
        var badSession = http2.connect(`https://localhost:${badPort}`, connectOpts);
        var badStream = badSession.request({ ':method': 'GET', ':path': '/bad' });
        var badEvents = [];
        badStream.on('error', function (e) { badEvents.push('X:' + e.code); });
        badStream.on('close', function (he) { badEvents.push('C:' + (!!he)); });
        try {
            var badReadErr = null;
            try {
                badStream.readAll();
            } catch (e) {
                badReadErr = e;
            }
            assert.ok(waitUntil(function () {
                return badEvents.some(function (v) { return v.indexOf('C:') === 0; });
            }, 5000), 'raw invalid stream did not close: ' + badEvents.join(','));
            assert.ok(badReadErr, 'raw invalid response read did not throw');
            assert.strictEqual(badReadErr.code, 'ERR_HTTP2_STREAM_ERROR');
            assert.ok(badEvents.indexOf('C:true') >= 0,
                'raw invalid response close missing hadError: ' + badEvents.join(','));
        } finally {
            releaseRaw.set();
            badSession.destroy();
        }
    });
});
