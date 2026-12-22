var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;

describe('http2 stream lifecycle', () => {
    var svr;
    var port;
    var baseUrl;
    var holdBodyStream = null;
    var serverEvents = [];
    var writeErrors = {};
    var orderEvents = {};
    var apiErrors = {};
    var info101Error = null;
    var noBodyOps = {};
    var noBodyWrite = {};
    var serverCloseEvents = {};

    before(() => {
        var ctx = helpers.makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    var path = headers[':path'] || '';
                    stream.on('close', function (hadError) {
                        serverEvents.push(path + ':close:' + !!hadError);
                    });
                    if (path === '/events') {
                        stream.respond({ ':status': 200 });
                        stream.end('abcdef');
                    } else if (path === '/no-respond') {
                        stream.end('ok');
                    } else if (path === '/no-respond-close') {
                        stream.write('ok');
                        stream.close();
                    } else if (path === '/normal') {
                        stream.respond({ ':status': 200 });
                        stream.write('body');
                        stream.end();
                    } else if (path === '/server-close') {
                        stream.respond({ ':status': 200 });
                        stream.write('body');
                        stream.close();
                    } else if (path === '/server-rst' || path === '/data-rst' || path === '/rst-error') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        stream.rstStream(http2.constants.NGHTTP2_CANCEL);
                    } else if (path === '/rst-internal') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        stream.rstStream(http2.constants.NGHTTP2_INTERNAL_ERROR);
                    } else if (path === '/rst-noerror') {
                        stream.respond({ ':status': 200 });
                        stream.write('part');
                        stream.rstStream(http2.constants.NGHTTP2_NO_ERROR);
                    } else if (path === '/end-then-rst-clean'
                        || path === '/end-then-rst-internal') {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                        stream.rstStream(path === '/end-then-rst-clean'
                            ? http2.constants.NGHTTP2_CANCEL
                            : http2.constants.NGHTTP2_INTERNAL_ERROR);
                    } else if (path === '/end-then-rst-noerror') {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                        stream.rstStream(http2.constants.NGHTTP2_NO_ERROR);
                    } else if (path === '/hold-body') {
                        holdBodyStream = stream;
                        stream.respond({ ':status': 200 });
                        stream.write('hold');
                    } else if (path === '/hold' || path === '/never') {
                        // Leave the stream unanswered.
                    } else if (path === '/status100' || path === '/status103') {
                        var code = path === '/status100' ? 100 : 103;
                        var errCode = 'none';
                        try {
                            stream.respond({ ':status': code });
                        } catch (e) {
                            errCode = e.code || String(e);
                        }
                        try {
                            stream.respond({ ':status': 200 });
                            stream.end(errCode);
                        } catch (e2) { }
                    } else if (path === '/204' || path === '/304') {
                        var st = path === '/204' ? 204 : 304;
                        stream.respond({ ':status': st });
                        try {
                            stream.write('body');
                        } catch (e) {
                            writeErrors[path] = e.code || String(e);
                        }
                    } else if (path === '/head') {
                        stream.respond({ ':status': 200 });
                        try {
                            stream.write('body');
                        } catch (e) {
                            writeErrors[path] = e.code || String(e);
                        }
                    } else if (path === '/order') {
                        var key = headers['x-id'] || '';
                        orderEvents[key] = [];
                        stream.on('finish', function () { orderEvents[key].push('finish'); });
                        stream.on('close', function () { orderEvents[key].push('close'); });
                        stream.respond({ ':status': 200 });
                        stream.end('body');
                    } else if (path === '/api-errors') {
                        var errs = {};
                        stream.respond({ ':status': 200 });
                        try {
                            stream.respond({ ':status': 201 });
                        } catch (e3) {
                            errs.dupRespond = e3.code || String(e3);
                        }
                        try {
                            stream.additionalHeaders({ ':status': 103 });
                        } catch (e4) {
                            errs.infoAfterRespond = e4.code || String(e4);
                        }
                        apiErrors = errs;
                        stream.end('ok');
                    } else if (path === '/api-info101') {
                        try {
                            stream.additionalHeaders({ ':status': 101 });
                        } catch (e5) {
                            info101Error = e5.code || String(e5);
                        }
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    } else if (path.indexOf('/no-body/') === 0) {
                        var noBodyKey = path;
                        var ops = noBodyOps[noBodyKey] = [];
                        stream.on('error', function (e) { ops.push('error:' + e.code); });
                        stream.on('finish', function () { ops.push('finish'); });
                        stream.on('close', function (he) { ops.push('close:' + (!!he)); });

                        var status = 200;
                        if (path === '/no-body/204' || path === '/no-body/204-end')
                            status = 204;
                        else if (path === '/no-body/304')
                            status = 304;
                        else if (path === '/no-body/205' || path === '/no-body/205-end')
                            status = 205;
                        stream.respond({ ':status': status });

                        if (path === '/no-body/205' || path === '/no-body/205-end') {
                            var w = null;
                            try {
                                stream.write('body');
                            } catch (e) {
                                w = e.code || String(e);
                            }
                            noBodyWrite[path] = w;
                        }
                        if (path === '/no-body/204-end' || path === '/no-body/205-end')
                            stream.end();
                    } else if (path === '/close-after' || path === '/close-only'
                        || path === '/trailers-close' || path === '/end-close'
                        || path.indexOf('/close-many/') === 0) {
                        var closeKey = path.indexOf('/close-many/') === 0
                            ? path + ':' + headers['x-id'] : path;
                        var ev = serverCloseEvents[closeKey] = [];
                        stream.on('finish', function () { ev.push('finish'); });
                        stream.on('close', function (he) { ev.push('close:' + (!!he)); });
                        stream.respond({ ':status': 200 });
                        if (path === '/close-after') {
                            stream.write('ok');
                            stream.close();
                        } else if (path === '/close-only') {
                            stream.close();
                        } else if (path === '/trailers-close') {
                            stream.write('abc');
                            stream.sendTrailers({ 'x-t': '1' });
                            stream.close();
                        } else if (path === '/end-close') {
                            stream.write('ok');
                            stream.end();
                            stream.close();
                        } else {
                            stream.write('ok');
                            stream.close();
                        }
                    } else if (path === '/end-stream') {
                        stream.respond({ ':status': 200 });
                        if (headers[':method'] !== 'HEAD')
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
    });

    it('sends an implicit 200 response when server writes without respond()', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/no-respond' });
        var body = stream.readAll();
        assert.strictEqual(body.toString(), 'ok');
        assert.strictEqual(stream.headers[':status'], '200');

        var closeStream = session.request({ ':method': 'GET', ':path': '/no-respond-close' });
        var closeBody = closeStream.readAll();
        assert.strictEqual(closeBody.toString(), 'ok');
        assert.strictEqual(closeStream.headers[':status'], '200');
        session.close();
    });

    it('emits data/end/finish/close once in order for normal stream completion', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/events' });
        var events = [];
        var text = '';
        stream.on('data', function (d) {
            text += d.toString();
            events.push('data');
        });
        stream.on('end', function () { events.push('end'); });
        stream.on('finish', function () { events.push('finish'); });
        stream.on('close', function () { events.push('close'); });
        assert.ok(waitUntil(() => events.indexOf('close') >= 0, 1000),
            'close was not emitted: ' + events.join(','));
        assert.strictEqual(text, 'abcdef');
        assert.strictEqual(events.filter(e => e === 'end').length, 1);
        assert.strictEqual(events.filter(e => e === 'finish').length, 1);
        assert.strictEqual(events.filter(e => e === 'close').length, 1);
        var endIdx = events.indexOf('end');
        var finishIdx = events.indexOf('finish');
        var closeIdx = events.indexOf('close');
        assert.ok(events.indexOf('data') >= 0 && events.indexOf('data') < endIdx
            && endIdx < closeIdx && finishIdx < closeIdx,
        'unexpected event order: ' + events.join(','));
        session.close();
    });

    it('stream close event matrix covers server, pull, RST and session.destroy', () => {
        serverEvents = [];
        var session = http2.connect(baseUrl, connectOpts);
        var pullEvents = [];
        var st = session.request({ ':method': 'GET', ':path': '/normal' });
        st.on('close', function (hadError) { pullEvents.push(!!hadError); });
        assert.strictEqual(st.readAll().toString(), 'body');
        assert.ok(waitUntil(function () { return pullEvents.length === 1; }, 500),
            'pull-mode close event missing');
        assert.deepStrictEqual(pullEvents, [false]);
        assert.ok(waitUntil(function () {
            return serverEvents.indexOf('/normal:close:false') >= 0;
        }, 500), 'server normal stream close event missing: ' + serverEvents.join(','));
        session.close();

        session = http2.connect(baseUrl, connectOpts);
        var events = [];
        st = session.request({ ':method': 'GET', ':path': '/normal' });
        st.on('headers', function () { events.push('H'); });
        st.on('data', function () { events.push('D'); });
        st.on('end', function () { events.push('E'); });
        st.on('finish', function () { events.push('F'); });
        st.on('close', function (hadError) { events.push('C:' + !!hadError); });
        assert.ok(waitUntil(function () { return events.indexOf('C:false') >= 0; }, 1000),
            'event-mode close missing: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1);
        assert.ok(events.indexOf('E') < events.indexOf('C:false'),
            'unexpected event order: ' + events.join(','));
        session.close();

        serverEvents = [];
        session = http2.connect(baseUrl, connectOpts);
        pullEvents = [];
        st = session.request({ ':method': 'GET', ':path': '/server-close' });
        st.on('close', function (hadError) { pullEvents.push(!!hadError); });
        var closeBody = st.readAll();
        assert.ok(closeBody);
        assert.strictEqual(closeBody.toString(), 'body');
        assert.ok(waitUntil(function () { return pullEvents.length === 1; }, 1000),
            'server-close pull close event missing');
        assert.deepStrictEqual(pullEvents, [false]);
        assert.ok(waitUntil(function () {
            return serverEvents.indexOf('/server-close:close:false') >= 0;
        }, 1000), 'server close() stream close event missing: ' + serverEvents.join(','));
        session.close();

        session = http2.connect(baseUrl, connectOpts);
        events = [];
        st = session.request({ ':method': 'GET', ':path': '/server-rst' });
        st.on('error', function () { events.push('X'); });
        st.on('close', function (hadError) { events.push('C:' + !!hadError); });
        try {
            st.readAll();
        } catch (e) { }
        assert.ok(waitUntil(function () { return events.indexOf('C:true') >= 0; }, 1000),
            'RST close event missing: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1);
        session.close();

        holdBodyStream = null;
        session = http2.connect(baseUrl, connectOpts);
        events = [];
        st = session.request({ ':method': 'GET', ':path': '/hold-body' });
        st.on('headers', function () { events.push('H'); });
        st.on('data', function () { events.push('D'); });
        st.on('end', function () { events.push('E'); });
        st.on('finish', function () { events.push('F'); });
        st.on('close', function (hadError) { events.push('C:' + !!hadError); });
        assert.ok(waitUntil(function () { return events.indexOf('D') >= 0; }, 1000),
            'hold-body data not delivered: ' + events.join(','));
        session.destroy();
        assert.ok(waitUntil(function () { return events.indexOf('C:false') >= 0; }, 1000),
            'destroy close event missing: ' + events.join(','));
        assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1);
        assert.ok(events.indexOf('C:false') >= 0,
            'destroy close had error: ' + events.join(','));
        // session.destroy() only closes: it must not synthesize end.
        assert.strictEqual(events.indexOf('E'), -1,
            'destroy synthesized end: ' + events.join(','));
        session.close();
    });

    it('validates final response status and HEAD/204/304 auto-end', () => {
        writeErrors = {};
        var session = http2.connect(baseUrl, connectOpts);
        var s100 = session.request({ ':method': 'GET', ':path': '/status100' });
        assert.strictEqual(s100.readAll().toString(), 'ERR_HTTP2_STATUS_INVALID');
        var s103 = session.request({ ':method': 'GET', ':path': '/status103' });
        assert.strictEqual(s103.readAll().toString(), 'ERR_HTTP2_STATUS_INVALID');

        var s204 = session.request({ ':method': 'GET', ':path': '/204' });
        var body204 = s204.readAll();
        assert.ok(body204 === null || body204.length === 0,
            '204 returned a body');
        assert.strictEqual(s204.headers[':status'], '204');

        var s304 = session.request({ ':method': 'GET', ':path': '/304' });
        var body304 = s304.readAll();
        assert.ok(body304 === null || body304.length === 0,
            '304 returned a body');
        assert.strictEqual(s304.headers[':status'], '304');

        var sHead = session.request({ ':method': 'HEAD', ':path': '/head' });
        var bodyHead = sHead.readAll();
        assert.ok(bodyHead === null || bodyHead.length === 0,
            'HEAD returned a body');
        assert.strictEqual(sHead.headers[':status'], '200');

        assert.ok(waitUntil(function () {
            return writeErrors['/204'] && writeErrors['/304'] && writeErrors['/head'];
        }, 500), 'server write errors were not recorded: ' + JSON.stringify(writeErrors));
        assert.strictEqual(writeErrors['/204'], 'ERR_STREAM_WRITE_AFTER_END');
        assert.strictEqual(writeErrors['/304'], 'ERR_STREAM_WRITE_AFTER_END');
        assert.strictEqual(writeErrors['/head'], 'ERR_STREAM_WRITE_AFTER_END');
        session.close();
    });

    it('orders server stream finish before close', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var N = 100;
        for (var i = 0; i < N; i++) {
            var st = session.request({
                ':method': 'GET',
                ':path': '/order',
                'x-id': String(i)
            });
            assert.strictEqual(st.readAll().toString(), 'body');
        }
        assert.ok(waitUntil(function () {
            for (var j = 0; j < N; j++) {
                var ev = orderEvents[String(j)];
                if (!ev || ev.length < 2)
                    return false;
            }
            return true;
        }, 1000), 'server stream order events incomplete');
        for (var k = 0; k < N; k++) {
            var evs = orderEvents[String(k)];
            assert.deepStrictEqual(evs, ['finish', 'close'],
                'server stream ' + k + ' order: ' + evs.join(','));
        }
        session.close();
    });

    it('DATA received with RST is always delivered before error/close', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var bad = [];
        var N = 200;
        for (var i = 0; i < N; i++) {
            var events = [];
            var body = '';
            var st = session.request({ ':method': 'GET', ':path': '/data-rst' });
            st.on('data', function (d) { body += d.toString(); events.push('D'); });
            st.on('error', function () { events.push('X'); });
            st.on('close', function (hadError) { events.push('C' + (!!hadError ? '1' : '0')); });
            assert.ok(waitUntil(function () { return events.indexOf('C1') >= 0; }, 5000),
                'stream ' + i + ' did not error-close: ' + events.join(','));
            var dPos = events.indexOf('D');
            var xPos = events.indexOf('X');
            var cPos = events.indexOf('C1');
            if (body !== 'part' || events.length !== 3 || dPos < 0 || xPos < 0
                || cPos < 0 || !(dPos < xPos && xPos < cPos))
                bad.push(i + ':' + body + '/' + events.join(','));
        }
        assert.strictEqual(bad.length, 0,
            'DATA lost before RST: ' + bad.slice(0, 5).join(' | '));
        session.close();
    });

    it('settles RST_STREAM before and after END_STREAM once across read modes', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var cases = [
            { path: '/rst-noerror', code: 'ERR_HTTP2_STREAM_ABORTED', readError: true },
            { path: '/rst-error', code: 'ERR_HTTP2_STREAM_ABORTED', readError: true },
            { path: '/rst-internal', code: 'ERR_HTTP2_STREAM_ERROR', readError: true },
            { path: '/end-then-rst-clean', code: 'ERR_HTTP2_STREAM_ERROR', readError: false },
            { path: '/end-then-rst-internal', code: 'ERR_HTTP2_STREAM_ERROR', readError: false }
        ];
        var modes = ['pull', 'event', 'passive'];
        for (var ci = 0; ci < cases.length; ci++) {
            var path = cases[ci].path;
            var expected = cases[ci].code;
            for (var mi = 0; mi < modes.length; mi++) {
                var mode = modes[mi];
                var events = [];
                var readErr = null;
                var st;
                if (cases[ci].readError)
                    st = session.request({ ':method': 'GET', ':path': path });
                else
                    st = session.request({ ':method': 'POST', ':path': path }, { endStream: false });
                st.on('error', function (e) { events.push('X:' + e.code); });
                st.on('close', function (he) { events.push('C:' + !!he); });
                if (mode === 'event') {
                    st.on('data', function () { events.push('D'); });
                    st.on('end', function () { events.push('E'); });
                }
                if (mode === 'pull') {
                    try {
                        st.readAll();
                    } catch (e) {
                        readErr = e;
                    }
                }
                assert.ok(waitUntil(function () {
                    return events.indexOf('C:true') >= 0;
                }, 5000), path + '/' + mode + ' did not error-close: ' + events.join(','));
                if (mode === 'pull' && cases[ci].readError) {
                    assert.ok(readErr, path + '/pull read did not throw: ' + events.join(','));
                    assert.strictEqual(readErr.code, expected, path + '/pull read error');
                }
                assert.strictEqual(events.filter(function (e) {
                    return e.indexOf('X:') === 0;
                }).length, 1, path + '/' + mode + ' error count: ' + events.join(','));
                assert.strictEqual(events.filter(function (e) {
                    return e[0] === 'C';
                }).length, 1, path + '/' + mode + ' close count: ' + events.join(','));
                assert.ok(events.indexOf('X:' + expected) >= 0,
                    path + '/' + mode + ' error code: ' + events.join(','));
                assert.ok(events.indexOf('X:' + expected) < events.indexOf('C:true'),
                    path + '/' + mode + ' error after close: ' + events.join(','));
                assert.strictEqual(events[events.length - 1], 'C:true',
                    path + '/' + mode + ' close not last: ' + events.join(','));
            }
        }
        session.close();
    });

    it('matches destroy and response error-code semantics', () => {
        var session = http2.connect(baseUrl, connectOpts);

        var st = session.request({ ':method': 'GET', ':path': '/hold' });
        var ev = [];
        st.on('error', function (e) { ev.push('X:' + e.message); });
        st.on('close', function (he) { ev.push('C:' + (!!he)); });
        var thrown = null;
        try { st.destroy(new Error('boom')); } catch (e) { thrown = e; }
        assert.strictEqual(thrown, null);
        assert.strictEqual(st.read(), null);
        assert.ok(waitUntil(function () { return ev.length >= 2; }, 500),
            'destroy(err) events missing: ' + ev.join(','));
        assert.strictEqual(ev[0], 'X:boom');
        assert.strictEqual(ev[1], 'C:true');

        var st2 = session.request({ ':method': 'GET', ':path': '/hold' });
        var ev2 = [];
        st2.on('error', function (e) { ev2.push('X:' + e.message); });
        st2.on('close', function (he) { ev2.push('C:' + (!!he)); });
        thrown = null;
        try { st2.destroy(); } catch (e2) { thrown = e2; }
        assert.strictEqual(thrown, null);
        assert.strictEqual(st2.read(), null);
        assert.ok(waitUntil(function () { return ev2.indexOf('C:false') >= 0; }, 500),
            'destroy() close missing: ' + ev2.join(','));
        assert.strictEqual(ev2.filter(function (e) { return e[0] === 'X'; }).length, 0);

        var st3 = session.request({ ':method': 'GET', ':path': '/hold' });
        thrown = null;
        try { st3.destroy(new Error('late')); } catch (e3) { thrown = e3; }
        assert.strictEqual(thrown, null);
        assert.strictEqual(st3.read(), null);

        apiErrors = {};
        info101Error = null;
        var sApi = session.request({ ':method': 'GET', ':path': '/api-errors' });
        assert.strictEqual(sApi.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return apiErrors.dupRespond; }, 500),
            'response error codes missing');
        assert.strictEqual(apiErrors.dupRespond, 'ERR_HTTP2_HEADERS_SENT');
        assert.strictEqual(apiErrors.infoAfterRespond, 'ERR_HTTP2_HEADERS_AFTER_RESPOND');

        var sInfo = session.request({ ':method': 'GET', ':path': '/api-info101' });
        assert.strictEqual(sInfo.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return info101Error; }, 500), '101 error missing');
        assert.strictEqual(info101Error, 'ERR_HTTP2_STATUS_101');

        var sClient = session.request({ ':method': 'GET', ':path': '/hold' });
        assert.throws(function () { sClient.respond({ ':status': 200 }); },
            { code: 'ERR_HTTP2_INVALID_STREAM' });
        assert.throws(function () { sClient.additionalHeaders({ ':status': 103 }); },
            { code: 'ERR_HTTP2_INVALID_STREAM' });
        sClient.destroy();
        session.close();
    });

    it('auto-ends HEAD/204/304/205 responses with finish before close', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var paths = ['/no-body/204', '/no-body/304', '/no-body/205', '/no-body/204-end', '/no-body/205-end'];
        for (var i = 0; i < paths.length; i++) {
            var p = paths[i];
            var st = session.request({ ':method': 'GET', ':path': p });
            var body = st.readAll();
            assert.ok(body === null || body.length === 0,
                p + ' returned a body: ' + (body && body.toString()));
            assert.strictEqual(st.headers[':status'], p.indexOf('204') >= 0 ? '204'
                : p.indexOf('304') >= 0 ? '304' : '205');
        }
        var hst = session.request({ ':method': 'HEAD', ':path': '/no-body/head' });
        var hb = hst.readAll();
        assert.ok(hb === null || hb.length === 0, 'HEAD returned a body');
        assert.strictEqual(hst.headers[':status'], '200');

        assert.ok(waitUntil(function () {
            var keys = paths.concat(['/no-body/head']);
            for (var j = 0; j < keys.length; j++) {
                var ops = noBodyOps[keys[j]];
                if (!ops || ops.indexOf('close:false') < 0)
                    return false;
            }
            return true;
        }, 1000), 'server no-body close events incomplete: ' + JSON.stringify(noBodyOps));

        var allKeys = paths.concat(['/no-body/head']);
        for (var k = 0; k < allKeys.length; k++) {
            var key = allKeys[k];
            var ops = noBodyOps[key];
            assert.strictEqual(ops[0], 'finish',
                key + ' did not emit finish first: ' + ops.join(','));
            assert.strictEqual(ops.filter(function (e) { return e === 'finish'; }).length, 1,
                key + ' emitted finish more than once: ' + ops.join(','));
            assert.strictEqual(ops.filter(function (e) { return e === 'close:false'; }).length, 1,
                key + ' close event wrong: ' + ops.join(','));
            assert.ok(ops.indexOf('finish') < ops.indexOf('close:false'),
                key + ' close preceded finish: ' + ops.join(','));
        }
        assert.strictEqual(noBodyWrite['/no-body/205'], 'ERR_STREAM_WRITE_AFTER_END');
        assert.strictEqual(noBodyWrite['/no-body/205-end'], 'ERR_STREAM_WRITE_AFTER_END');
        session.close();
    });

    it('emits finish before close when a server stream closes gracefully', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var cases = ['/close-after', '/close-only', '/trailers-close', '/end-close'];
        for (var i = 0; i < cases.length; i++) {
            var path = cases[i];
            var st = session.request({ ':method': 'GET', ':path': path });
            var body = st.readAll();
            if (path !== '/close-only')
                assert.ok(body && body.length > 0, path + ' body missing');
        }

        for (var j = 0; j < 20; j++) {
            var stMany = session.request({
                ':method': 'GET',
                ':path': '/close-many/' + j,
                'x-id': String(j)
            });
            assert.strictEqual(stMany.readAll().toString(), 'ok');
        }

        assert.ok(waitUntil(function () {
            for (var k = 0; k < cases.length; k++) {
                var caseEvents = serverCloseEvents[cases[k]];
                if (!caseEvents || caseEvents.length < 2)
                    return false;
            }
            for (var m = 0; m < 20; m++) {
                var manyEvents = serverCloseEvents['/close-many/' + m + ':' + m];
                if (!manyEvents || manyEvents.length < 2)
                    return false;
            }
            return true;
        }, 1000), 'server close events incomplete');

        for (var a = 0; a < cases.length; a++) {
            var evs = serverCloseEvents[cases[a]];
            assert.strictEqual(evs.filter(function (e) { return e === 'close:false'; }).length, 1,
                cases[a] + ' close event missing: ' + evs.join(','));
            assert.ok(evs.filter(function (e) { return e === 'finish'; }).length <= 1,
                cases[a] + ' finish emitted more than once: ' + evs.join(','));
            if (evs.indexOf('finish') >= 0)
                assert.ok(evs.indexOf('finish') < evs.indexOf('close:false'),
                    cases[a] + ' close preceded finish: ' + evs.join(','));
        }
        for (var b = 0; b < 20; b++) {
            var key = '/close-many/' + b + ':' + b;
            var keyEvs = serverCloseEvents[key];
            assert.strictEqual(keyEvs.filter(function (e) { return e === 'close:false'; }).length, 1,
                key + ' close event missing: ' + keyEvs.join(','));
            assert.ok(keyEvs.filter(function (e) { return e === 'finish'; }).length <= 1,
                key + ' finish emitted more than once: ' + keyEvs.join(','));
            if (keyEvs.indexOf('finish') >= 0)
                assert.ok(keyEvs.indexOf('finish') < keyEvs.indexOf('close:false'),
                    key + ' close preceded finish: ' + keyEvs.join(','));
        }
        session.close();
    });

    it('emits finish once for default endStream client requests in pull and event modes', () => {
        var pullSession = http2.connect(baseUrl, connectOpts);
        var pullEvents = [];
        var pull = pullSession.request({ ':method': 'GET', ':path': '/end-stream' });
        pull.on('headers', function () { pullEvents.push('H'); });
        pull.on('finish', function () { pullEvents.push('F'); });
        pull.on('close', function (he) { pullEvents.push('C:' + (!!he)); });
        assert.strictEqual(pull.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return pullEvents.indexOf('C:false') >= 0; }, 1000),
            'pull close missing: ' + pullEvents.join(','));
        assert.strictEqual(pullEvents.filter(function (e) { return e === 'F'; }).length, 1,
            'pull finish count: ' + pullEvents.join(','));
        assert.ok(pullEvents.indexOf('F') < pullEvents.indexOf('C:false'),
            'pull finish not before close: ' + pullEvents.join(','));
        pullSession.close();

        var eventSession = http2.connect(baseUrl, connectOpts);
        var methods = ['GET', 'HEAD', 'DELETE'];
        for (var i = 0; i < methods.length; i++) {
            var method = methods[i];
            var events = [];
            var body = '';
            var st = eventSession.request({ ':method': method, ':path': '/end-stream' });
            st.on('headers', function () { events.push('H'); });
            st.on('data', function (d) { body += d.toString(); events.push('D'); });
            st.on('end', function () { events.push('E'); });
            st.on('finish', function () { events.push('F'); });
            st.on('close', function (he) { events.push('C:' + (!!he)); });
            assert.ok(waitUntil(function () { return events.indexOf('C:false') >= 0; }, 1000),
                method + ' close missing: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e === 'F'; }).length, 1,
                method + ' finish count: ' + events.join(','));
            assert.ok(events.indexOf('E') < events.indexOf('C:false')
                && events.indexOf('F') < events.indexOf('C:false'),
            method + ' unexpected event order: ' + events.join(','));
            if (method !== 'HEAD') {
                assert.strictEqual(body, 'ok');
            } else {
                assert.strictEqual(body, '');
            }
        }

        var postEvents = [];
        var post = eventSession.request({
            ':method': 'POST',
            ':path': '/end-stream'
        }, { endStream: true });
        post.on('headers', function () { postEvents.push('H'); });
        post.on('data', function () { postEvents.push('D'); });
        post.on('end', function () { postEvents.push('E'); });
        post.on('finish', function () { postEvents.push('F'); });
        post.on('close', function (he) { postEvents.push('C:' + (!!he)); });
        assert.ok(waitUntil(function () { return postEvents.indexOf('C:false') >= 0; }, 1000),
            'explicit endStream POST close missing: ' + postEvents.join(','));
        assert.strictEqual(postEvents.filter(function (e) { return e === 'F'; }).length, 1,
            'explicit endStream POST finish count: ' + postEvents.join(','));
        assert.ok(postEvents.indexOf('E') < postEvents.indexOf('C:false')
            && postEvents.indexOf('F') < postEvents.indexOf('C:false'),
            'explicit endStream POST finish order: ' + postEvents.join(','));

        var bodyEvents = [];
        var postBody = eventSession.request({
            ':method': 'POST',
            ':path': '/end-stream'
        }, { endStream: false });
        postBody.on('headers', function () { bodyEvents.push('H'); });
        postBody.on('data', function () { bodyEvents.push('D'); });
        postBody.on('end', function () { bodyEvents.push('E'); });
        postBody.on('finish', function () { bodyEvents.push('F'); });
        postBody.on('close', function (he) { bodyEvents.push('C:' + (!!he)); });
        postBody.end('body');
        assert.ok(waitUntil(function () { return bodyEvents.indexOf('C:false') >= 0; }, 1000),
            'POST end close missing: ' + bodyEvents.join(','));
        assert.strictEqual(bodyEvents.filter(function (e) { return e === 'F'; }).length, 1,
            'POST end finish count: ' + bodyEvents.join(','));
        assert.ok(bodyEvents.indexOf('E') < bodyEvents.indexOf('C:false')
            && bodyEvents.indexOf('F') < bodyEvents.indexOf('C:false'),
        'POST end finish order: ' + bodyEvents.join(','));
        eventSession.close();
    });

    it('client close keeps passive and event mode ordering consistent', () => {
        for (var round = 0; round < 20; round++) {
            var modes = ['passive', 'event'];
            for (var mi = 0; mi < modes.length; mi++) {
                var mode = modes[mi];
                var session = http2.connect(baseUrl, connectOpts);
                var events = [];
                session.on('close', function () { events.push('SC'); });
                var st = session.request({ ':method': 'POST', ':path': '/hold-body' }, { endStream: false });
                st.on('headers', function () { events.push('H'); });
                st.on('finish', function () { events.push('F'); });
                st.on('end', function () { events.push('E'); });
                st.on('error', function () { events.push('X'); });
                if (mode === 'event')
                    st.on('data', function () { events.push('D'); });
                st.on('close', function (he) { events.push('C:' + !!he); });
                assert.ok(waitUntil(function () { return events.indexOf('H') >= 0; }, 1000),
                    mode + ' headers missing: ' + events.join(','));
                st.close();
                assert.ok(waitUntil(function () { return events.indexOf('C:false') >= 0; }, 1000),
                    mode + ' close missing: ' + events.join(','));
                assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1,
                    mode + ' duplicate close: ' + events.join(','));
                assert.strictEqual(events.indexOf('E'), -1, mode + ' synthesized end: ' + events.join(','));
                assert.strictEqual(events.indexOf('X'), -1, mode + ' unexpected error: ' + events.join(','));
                assert.strictEqual(events[events.length - 1], 'C:false',
                    mode + ' close not last stream event: ' + events.join(','));
                session.close();
                assert.ok(waitUntil(function () { return events.indexOf('SC') >= 0; }, 1000),
                    mode + ' session close missing: ' + events.join(','));
                assert.strictEqual(events[events.length - 1], 'SC',
                    mode + ' session close not last: ' + events.join(','));
            }
        }
    });

    it('settles clean RST_STREAM(NO_ERROR) after END_STREAM across read modes', () => {
        function runEvent(method, endStream, lateWrite) {
            var session = http2.connect(baseUrl, connectOpts);
            var st = session.request({ ':method': method, ':path': '/end-then-rst-noerror' },
                { endStream: endStream });
            var events = [];
            var body = '';
            var apiErr = null;
            st.on('data', function (d) {
                body += d.toString();
                events.push('D');
            });
            st.on('end', function () {
                events.push('E');
                if (lateWrite) {
                    try {
                        st.write('late');
                        events.push('W');
                    } catch (e) {
                        apiErr = 'write:' + (e.code || e.message);
                    }
                    try {
                        st.end();
                        events.push('EN');
                    } catch (e) {
                        apiErr = 'end:' + (e.code || e.message);
                    }
                }
            });
            st.on('finish', function () { events.push('F'); });
            st.on('error', function (e) { events.push('X:' + (e.code || e.message)); });
            st.on('close', function (he) { events.push('C:' + (!!he)); });
            assert.ok(waitUntil(function () {
                return events.indexOf('C:true') >= 0 || events.indexOf('C:false') >= 0;
            }, 2000), method + '/' + (endStream ? 'end' : 'open') + ' did not close: ' + events.join(','));
            assert.strictEqual(body, 'ok');
            assert.strictEqual(events.filter(function (e) { return e === 'E'; }).length, 1,
                'end count: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1,
                'close count: ' + events.join(','));
            assert.strictEqual(events[events.length - 1], 'C:false',
                'close must be last and clean: ' + events.join(','));
            assert.ok(events.indexOf('E') < events.indexOf('C:false'),
                'end before close: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'X'; }).length, 0,
                'unexpected error: ' + events.join(','));
            if (lateWrite) {
                assert.strictEqual(apiErr, null, 'late write/end failed: ' + apiErr);
                assert.ok(events.indexOf('W') >= 0 && events.indexOf('EN') >= 0,
                    'late write/end events missing: ' + events.join(','));
            }
            session.close();
        }

        function runPull(method, endStream) {
            var session = http2.connect(baseUrl, connectOpts);
            var st = session.request({ ':method': method, ':path': '/end-then-rst-noerror' },
                { endStream: endStream });
            var events = [];
            var readErr = null;
            var body = null;
            st.on('error', function (e) { events.push('X:' + (e.code || e.message)); });
            st.on('close', function (he) { events.push('C:' + (!!he)); });
            try {
                body = st.readAll();
            } catch (e) {
                readErr = e;
            }
            assert.ok(waitUntil(function () {
                return events.indexOf('C:true') >= 0 || events.indexOf('C:false') >= 0;
            }, 2000), method + '/' + (endStream ? 'end' : 'open') + ' pull did not close: ' + events.join(','));
            assert.strictEqual(readErr, null, 'pull read failed: ' + (readErr && readErr.code));
            assert.strictEqual(body ? body.toString() : null, 'ok');
            assert.strictEqual(events.filter(function (e) { return e[0] === 'X'; }).length, 0,
                'unexpected error: ' + events.join(','));
            assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 1,
                'close count: ' + events.join(','));
            assert.strictEqual(events[events.length - 1], 'C:false',
                'close must be last and clean: ' + events.join(','));
            session.close();
        }

        runEvent('GET', true, false);
        runEvent('POST', false, true);
        runPull('GET', true);
        runPull('POST', false);

        // Passive consumer: buffered response stays readable until consumed,
        // then closes cleanly once.
        var session = http2.connect(baseUrl, connectOpts);
        var st = session.request({ ':method': 'POST', ':path': '/end-then-rst-noerror' },
            { endStream: false });
        var events = [];
        var consumed = false;
        st.on('error', function (e) { events.push('X:' + (e.code || e.message)); });
        st.on('close', function (he) {
            events.push('C:' + (!!he));
            assert.ok(consumed, 'passive stream closed before consuming buffered data: ' + events.join(','));
        });
        assert.ok(waitUntil(function () { return st.closed; }, 2000),
            'clean reset did not close stream state');
        assert.strictEqual(events.filter(function (e) { return e[0] === 'C'; }).length, 0,
            'passive stream closed early: ' + events.join(','));
        consumed = true;
        var body = st.readAll();
        assert.ok(waitUntil(function () {
            return events.indexOf('C:false') >= 0 || events.indexOf('C:true') >= 0;
        }, 2000), 'passive stream did not close after consume: ' + events.join(','));
        assert.strictEqual(body.toString(), 'ok');
        assert.strictEqual(events.filter(function (e) { return e[0] === 'X'; }).length, 0,
            'unexpected error: ' + events.join(','));
        assert.strictEqual(events[events.length - 1], 'C:false',
            'passive close must be clean: ' + events.join(','));
        session.close();
    });

    it('blocked read returns null after local destroy(err)', () => {
        var session = http2.connect(baseUrl, connectOpts);

        function run(mode) {
            var st = session.request({ ':method': 'GET', ':path': '/never' });
            var ev = [];
            st.on('error', function (e) { ev.push('X:' + (e.message || e.code)); });
            st.on('close', function (he) { ev.push('C:' + (!!he)); });
            var readRes = 'PENDING';
            var readStarted = false;
            coroutine.start(function () {
                readStarted = true;
                try {
                    var b = st.read();
                    readRes = b === null ? 'null' : (b ? b.toString() : String(b));
                } catch (e) {
                    readRes = 'THROW:' + (e.code || e.message);
                }
            });
            assert.ok(waitUntil(function () { return readStarted; }, 500),
                'blocked read fiber did not start');
            coroutine.sleep(0);
            if (mode === 'err')
                st.destroy(new Error('boom'));
            else
                st.destroy();
            assert.ok(waitUntil(function () { return readRes !== 'PENDING'; }, 500),
                mode + ' blocked read remained pending');
            assert.strictEqual(readRes, 'null', mode + ' blocked read result: ' + readRes);
            if (mode === 'err') {
                assert.ok(waitUntil(function () { return ev.indexOf('C:true') >= 0; }, 500),
                    'destroy(err) close missing: ' + ev.join(','));
                assert.ok(ev.indexOf('X:boom') >= 0, 'destroy(err) error missing: ' + ev.join(','));
            } else {
                assert.ok(waitUntil(function () { return ev.indexOf('C:false') >= 0; }, 500),
                    'destroy() close missing: ' + ev.join(','));
            }
        }

        run('err');
        run('plain');
        session.close();
    });
});
