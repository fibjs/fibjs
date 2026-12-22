var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;

describe('http2 trailers', () => {
    var svr;
    var port;
    var baseUrl;
    var trailerDupError = null;
    var trailerLateWriteError = null;
    var reqTrailer = null;
    var reqTrailerBody = null;
    var serverReqTrailers = {};

    before(() => {
        var ctx = helpers.makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    var path = headers[':path'] || '';
                    if (path === '/trailers') {
                        stream.respond({ ':status': 200 });
                        stream.write('a');
                        stream.sendTrailers({ 'x-t': '1' });
                        stream.end();
                    } else if (path === '/trailers-big') {
                        stream.respond({ ':status': 200 });
                        stream.write(Buffer.alloc(2 * 1024 * 1024, 0x42));
                        stream.sendTrailers({ 'x-t': '1' });
                        try {
                            stream.sendTrailers({ 'x-t2': '2' });
                        } catch (e) {
                            trailerDupError = e.code || String(e);
                        }
                        try {
                            stream.write('late');
                        } catch (e2) {
                            trailerLateWriteError = e2.code || String(e2);
                        }
                        stream.end();
                    } else if (path === '/trailers-close') {
                        stream.respond({ ':status': 200 });
                        stream.write('abc');
                        stream.sendTrailers({ 'x-close': '1' });
                        stream.close();
                    } else if (path === '/req-trailers') {
                        stream.on('trailers', function (t) { reqTrailer = t; });
                        var body = stream.readAll();
                        reqTrailerBody = body ? body.toString() : '';
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    } else if (path === '/trailers-pull') {
                        stream.respond({ ':status': 200 });
                        stream.write('abc');
                        stream.sendTrailers({ 'x-tr': '1' });
                        stream.end();
                    } else if (path === '/req-trailers-pull') {
                        var obj = serverReqTrailers[path] = { ev: [], body: null };
                        stream.on('error', function () { });
                        stream.on('headers', function () { obj.ev.push('H'); });
                        stream.on('trailers', function (t) {
                            obj.trailer = t['x-req'];
                            obj.ev.push('T');
                        });
                        stream.on('close', function () { obj.ev.push('C'); });
                        coroutine.start(function () {
                            try {
                                var b = stream.readAll();
                                obj.body = b ? b.toString() : '';
                                stream.respond({ ':status': 200 });
                                stream.end('ok');
                            } catch (e) {
                                obj.err = e.code || String(e);
                            }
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

    it('trailers event order is stable and serialized', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var orders = {};
        var bad = [];

        for (var i = 0; i < 200; i++) {
            var st = session.request({ ':method': 'GET', ':path': '/trailers' });
            var events = [];
            var body = '';
            var trailerVal = null;
            st.on('headers', function () { events.push('H'); });
            st.on('data', function (d) { body += d.toString(); events.push('D'); });
            st.on('trailers', function (h) {
                trailerVal = h['x-t'];
                events.push('T');
            });
            st.on('end', function () { events.push('E'); });
            st.on('finish', function () { events.push('F'); });
            st.on('close', function () { events.push('C'); });

            assert.ok(waitUntil(function () { return events.indexOf('C') >= 0; }, 1000),
                'stream ' + i + ' did not close: ' + events.join(','));
            var key = events.join('');
            orders[key] = (orders[key] || 0) + 1;
            var hPos = events.indexOf('H');
            var dPos = events.indexOf('D');
            var tPos = events.indexOf('T');
            var ePos = events.indexOf('E');
            var cPos = events.indexOf('C');
            var fCount = events.filter(function (e) { return e === 'F'; }).length;
            var ordered = hPos >= 0 && dPos > hPos && tPos > dPos && ePos > tPos && cPos > ePos;
            var finishOk = fCount <= 1 && (fCount === 0 || events.indexOf('F') < cPos);
            if (!ordered || !finishOk || body !== 'a' || trailerVal !== '1')
                bad.push(key + '/' + body + '/' + trailerVal);
        }

        assert.strictEqual(bad.length, 0,
            'unexpected trailers order/body: ' + bad.slice(0, 5).join(' | ')
            + ' orders=' + JSON.stringify(orders));
        session.close();
    });

    it('defers trailers until body is flushed and supports client request trailers', () => {
        trailerDupError = null;
        trailerLateWriteError = null;
        reqTrailer = null;
        reqTrailerBody = null;

        var session = http2.connect(baseUrl, connectOpts);
        var st = session.request({ ':method': 'GET', ':path': '/trailers-big' });
        var trailers = null;
        st.on('trailers', function (t) { trailers = t; });
        var body = st.readAll();
        assert.ok(body, 'missing body');
        assert.strictEqual(body.length, 2 * 1024 * 1024);
        assert.strictEqual(body[0], 0x42);
        assert.strictEqual(body[body.length - 1], 0x42);
        assert.ok(waitUntil(function () { return trailers && trailers['x-t'] === '1'; }, 500),
            'big trailers missing');
        assert.strictEqual(trailerDupError, 'ERR_HTTP2_TRAILERS_ALREADY_SENT');

        var st2 = session.request({ ':method': 'GET', ':path': '/trailers-close' });
        var trailers2 = null;
        st2.on('trailers', function (t) { trailers2 = t; });
        assert.strictEqual(st2.readAll().toString(), 'abc');
        assert.ok(waitUntil(function () { return trailers2 && trailers2['x-close'] === '1'; }, 500),
            'close trailers missing');

        var rq = session.request({ ':method': 'POST', ':path': '/req-trailers' }, { endStream: false });
        rq.write('hello');
        rq.sendTrailers({ 'x-req': '1' });
        assert.strictEqual(rq.readAll().toString(), 'ok');
        assert.ok(waitUntil(function () { return reqTrailer && reqTrailer['x-req'] === '1'; }, 500),
            'request trailers missing: ' + JSON.stringify(reqTrailer));
        assert.strictEqual(reqTrailerBody, 'hello');
        session.close();
    });

    it('delivers pull-reader trailers before close and server request trailers', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var bad = [];
        var N = 120;
        for (var i = 0; i < N; i++) {
            var st = session.request({ ':method': 'GET', ':path': '/trailers-pull' });
            var ev = [];
            var tr = null;
            st.on('headers', function () { ev.push('H'); });
            st.on('trailers', function (h) { tr = h['x-tr']; ev.push('T'); });
            st.on('close', function () { ev.push('C'); });
            var body = st.readAll();
            assert.ok(waitUntil(function () { return ev.indexOf('C') >= 0; }, 1000),
                'stream ' + i + ' did not close: ' + ev.join(','));
            var order = ev.join('');
            if (order !== 'HTC' || (body && body.toString() !== 'abc') || tr !== '1')
                bad.push(i + ':' + order + '/' + (body && body.toString()) + '/' + tr);
        }
        assert.strictEqual(bad.length, 0,
            'pull trailers/close order failures: ' + bad.slice(0, 5).join(' | '));

        // Exact read path: read(3) consumes the whole body, trailers/close
        // must still arrive in order without a second read call.
        for (var m = 0; m < 20; m++) {
            var exact = session.request({ ':method': 'GET', ':path': '/trailers-pull' });
            var eev = [];
            var etr = null;
            exact.on('headers', function () { eev.push('H'); });
            exact.on('trailers', function (h) { etr = h['x-tr']; eev.push('T'); });
            exact.on('close', function () { eev.push('C'); });
            var eb = exact.read(3);
            assert.ok(eb && eb.toString() === 'abc', 'exact read body mismatch');
            assert.ok(waitUntil(function () { return eev.indexOf('C') >= 0; }, 1000),
                'exact stream did not close: ' + eev.join(','));
            assert.strictEqual(eev.join(''), 'HTC',
                'exact read order: ' + eev.join(','));
            assert.strictEqual(etr, '1');
        }

        // Server-side pull reader receiving request body + trailers.
        for (var r = 0; r < 20; r++) {
            var key = '/req-trailers-pull';
            serverReqTrailers[key] = null;
            var rq = session.request({ ':method': 'POST', ':path': key }, { endStream: false });
            rq.write('hello');
            rq.sendTrailers({ 'x-req': '1' });
            assert.strictEqual(rq.readAll().toString(), 'ok');
            var rec = serverReqTrailers[key];
            assert.ok(rec, 'server request trailers record missing');
            assert.ok(waitUntil(function () { return rec.ev.indexOf('C') >= 0; }, 1000),
                'server request trailers stream did not close: ' + rec.ev.join(',') + '/' + rec.err);
            assert.strictEqual(rec.ev.join(''), 'HTC',
                'server request trailer order: ' + rec.ev.join(','));
            assert.strictEqual(rec.body, 'hello');
            assert.strictEqual(rec.trailer, '1');
        }
        session.close();
    });

    it('delivers passive trailers before close', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var bad = 0;
        for (var m = 0; m < 100; m++) {
            var stream = session.request({ ':method': 'GET', ':path': '/trailers' });
            var ev = [];
            stream.on('headers', function () { ev.push('H'); });
            stream.on('trailers', function () { ev.push('T'); });
            stream.on('close', function () { ev.push('C'); });
            assert.ok(waitUntil(function () { return ev.indexOf('T') >= 0; }, 1000),
                'passive stream did not receive trailers: ' + ev.join(','));
            // Unread buffered body keeps the stream open until consumed.
            assert.ok(ev.indexOf('C') < 0,
                'passive stream closed before consumption: ' + ev.join(','));
            var chunk;
            while ((chunk = stream.read()) !== null) { }
            assert.ok(waitUntil(function () { return ev.indexOf('C') >= 0; }, 1000),
                'passive stream did not close after consumption: ' + ev.join(','));
            if (ev.join('') !== 'HTC')
                bad++;
        }
        assert.strictEqual(bad, 0, 'passive trailers/close order failures: ' + bad);
        session.close();
    });
});
