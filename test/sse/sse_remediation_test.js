var { describe, it } = require('node:test');
var assert = require('assert');

var sse = require('sse');
var http = require('http');
var http2 = require('http2');
var net = require('net');
var mq = require('mq');
var coroutine = require('coroutine');
var crypto = require('crypto');
var tls = require('tls');
var signCertificate = require('../_helpers/certificate').signCertificate;

var pk = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
var pk1 = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
var crt = signCertificate(crypto.createCertificateRequest({
    key: pk1.privateKey,
    subject: { CN: 'localhost' }
}), {
    key: pk.privateKey,
    issuer: { CN: 'fibjs.org' }
});
var connectOpts = { rejectUnauthorized: false, rejectUnverified: false };

function makeServerContext(alpn) {
    return tls.createSecureContext({
        key: pk1.privateKey.export(),
        cert: crt.toString(),
        requestCert: false,
        alpnProtocols: alpn || ['h2']
    }, true);
}

const H = 'HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitUntil(fn, ms = 2000) {
    const deadline = Date.now() + ms;
    while (!fn()) {
        if (Date.now() >= deadline)
            return false;
        await sleep(10);
    }
    return true;
}

function ck(s) {
    const b = Buffer.from(s, 'utf8');
    return b.length.toString(16) + '\r\n' + s + '\r\n';
}

function startRaw(handler) {
    let stopped = false;
    const conns = [];
    const srv = new net.Server(0, (conn) => {
        conns.push(conn);
        try {
            handler(conn);
        } catch (e) {
            // ignore client-disconnect write failures
        }
        while (!stopped)
            coroutine.sleep(10);
    });
    srv.start();
    return {
        port: srv.socket.localPort,
        stop() {
            stopped = true;
            for (const c of conns) {
                try { c.close(); } catch (_) { }
            }
            try { srv.stop(); } catch (_) { }
        }
    };
}

function startSSE(chunks, header = H) {
    return startRaw((conn) => {
        conn.write(header);
        for (const c of chunks)
            conn.write(c);
    });
}

function record(url, options) {
    const rec = {
        events: [],
        opens: 0,
        closes: 0,
        errors: [],
        es: null
    };
    const es = new sse.EventSource(url, options || {});
    rec.es = es;
    es.on('open', () => { rec.opens++; });
    es.on('message', (e) => {
        rec.events.push({
            data: e.data,
            id: e.id,
            lastEventId: e.lastEventId,
            retry: e.retry,
            type: e.type
        });
    });
    es.on('close', () => { rec.closes++; });
    es.on('error', (e) => { rec.errors.push(e); });
    return rec;
}

async function stopRecord(rec) {
    try { await rec.es.close(); } catch (_) { }
}

describe('sse remediation', () => {
    it('closes an HTTP/2 EventSource without crashing', async () => {
        const ctx = makeServerContext();
        const svr = new http2.Server(ctx, 0, function () { });
        const streams = [];
        let release = false;
        svr.on('session', (session) => {
            session.on('error', () => { });
            session.on('stream', (stream, headers) => {
                stream.on('error', () => { });
                if (headers[':path'] === '/sse') {
                    streams.push(stream);
                    stream.respond({ ':status': 200, 'content-type': 'text/event-stream' });
                    stream.write('data: hi\n\n');
                    coroutine.start(() => {
                        while (!release && !stream.closed && !stream.destroyed)
                            coroutine.sleep(10);
                    });
                }
            });
        });
        svr.start();
        const port = svr.address().port;
        const agent = new http.Client(connectOpts);
        const rec = record('https://localhost:' + port + '/sse', { httpClient: agent });
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 1, 3000), 'H2 message not received');
            assert.equal(rec.events[0].data, 'hi');
            await rec.es.close();
            assert.strictEqual(rec.es.readyState, sse.CLOSED);
            release = true;
            await waitUntil(() => streams.length > 0 && (streams[0].closed || streams[0].destroyed), 1000);
        } finally {
            release = true;
            await stopRecord(rec);
            agent.destroy();
            svr.stop();
        }
    });

    it('close() in CONNECTING becomes CLOSED and suppresses late response events', async () => {
        const srv = startRaw((conn) => {
            coroutine.sleep(180);
            conn.write(H);
            conn.write(ck('data: late\n\n'));
        });
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        try {
            assert.strictEqual(rec.es.readyState, sse.CONNECTING);
            await rec.es.close();
            assert.strictEqual(rec.es.readyState, sse.CLOSED);
            await sleep(300);
            assert.strictEqual(rec.opens, 0);
            assert.strictEqual(rec.events.length, 0);
            assert.strictEqual(rec.errors.length, 0);
            assert.strictEqual(rec.es.readyState, sse.CLOSED);
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('close() inside first message drops already queued events', async () => {
        let body = '';
        for (let i = 0; i < 100; i++)
            body += 'data: ev' + i + '\n\n';
        const srv = startSSE([ck(body)]);
        let count = 0;
        const es = new sse.EventSource('http://127.0.0.1:' + srv.port + '/sse');
        es.onmessage = () => {
            count++;
            es.close();
        };
        try {
            // Wait for the first message instead of a fixed delay: under a
            // loaded CI runner a GC pause can push delivery past a short sleep.
            assert.ok(await waitUntil(() => count >= 1, 3000), 'first message not received');
            // Let any queued events that survived close() finish dispatching.
            await sleep(50);
            assert.strictEqual(count, 1);
            assert.strictEqual(es.readyState, sse.CLOSED);
        } finally {
            await es.close();
            srv.stop();
        }
    });

    it('supports LF, CRLF and CR line endings and ignores blank groups', async () => {
        const srv = startSSE([
            ck('\n\n'),
            ck('data: a\r\n\r\n'),
            ck('data: b\r\r'),
            ck('data: c\n\n'),
            ck('\n\n'),
            ck('data: d\n\n')
        ]);
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 4, 2000), 'mixed line endings events missing');
            assert.deepStrictEqual(rec.events.map(e => e.data), ['a', 'b', 'c', 'd']);
            assert.strictEqual(rec.closes, 0, 'blank groups must not close the stream');
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('ignores comments and comment-only heartbeats', async () => {
        const srv = startSSE([
            ck(': ping\n\n'),
            ck(': keepalive\n\n'),
            ck('data: real\n\n')
        ]);
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 1, 2000));
            assert.deepStrictEqual(rec.events.map(e => e.data), ['real']);
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('preserves empty data lines, one leading space, empty event and BOM', async () => {
        const srv = startSSE([
            ck('\uFEFFdata:\ndata: x\n\n'),
            ck('data:  two-spaces\n\n'),
            ck('event:\ndata: msg\n\n'),
            ck('Data: ignored\ndata: lower\n\n')
        ]);
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 4, 2000));
            assert.deepStrictEqual(rec.events.map(e => e.data), ['\nx', ' two-spaces', 'msg', 'lower']);
            assert.strictEqual(rec.events[2].type, 'message');
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('persists lastEventId and keeps ev.id per group; validates retry', async () => {
        const srv = startSSE([
            ck('id: 7\nretry: 1000\ndata: one\n\n'),
            ck('retry: 12x\ndata: two\n\n'),
            ck('id:\ndata: three\n\n')
        ]);
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 3, 2000));
            assert.strictEqual(rec.events[0].id, '7');
            assert.strictEqual(rec.events[0].lastEventId, '7');
            assert.strictEqual(rec.events[0].retry, '1000');
            assert.strictEqual(rec.events[1].id, undefined);
            assert.strictEqual(rec.events[1].lastEventId, '7');
            assert.strictEqual(rec.events[1].retry, '');
            assert.strictEqual(rec.events[2].id, undefined);
            assert.strictEqual(rec.events[2].lastEventId, '');
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('discards an incomplete event at EOF and emits close', async () => {
        const srv = startRaw((conn) => {
            conn.write(H);
            conn.write(ck('data: incomplete'));
            conn.write('0\r\n\r\n');
            coroutine.sleep(50);
            conn.close();
        });
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.closes >= 1, 2000));
            assert.strictEqual(rec.events.length, 0);
            assert.strictEqual(rec.es.readyState, sse.CLOSED);
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('accepts large default lines and enforces maxLineSize/maxEventSize options', async () => {
        const big = 'a'.repeat(5000);
        const srv1 = startSSE([ck('data: ' + big + '\n\n')]);
        const rec1 = record('http://127.0.0.1:' + srv1.port + '/sse');
        try {
            assert.ok(await waitUntil(() => rec1.events.length >= 1, 2000));
            assert.strictEqual(rec1.events[0].data.length, 5000);
        } finally {
            await stopRecord(rec1);
            srv1.stop();
        }

        const srv2 = startSSE([ck('data: ' + 'b'.repeat(120) + '\n\n')]);
        const rec2 = record('http://127.0.0.1:' + srv2.port + '/sse', { maxLineSize: 64 });
        try {
            assert.ok(await waitUntil(() => rec2.errors.length >= 1, 2000));
            assert.match(rec2.errors[0].reason, /maxLineSize/);
            assert.strictEqual(rec2.es.readyState, sse.CLOSED);
        } finally {
            await stopRecord(rec2);
            srv2.stop();
        }

        const srv3 = startSSE([ck('data: ' + 'c'.repeat(30) + '\ndata: ' + 'd'.repeat(30) + '\n\n')]);
        const rec3 = record('http://127.0.0.1:' + srv3.port + '/sse', { maxEventSize: 40 });
        try {
            assert.ok(await waitUntil(() => rec3.errors.length >= 1, 2000));
            assert.match(rec3.errors[0].reason, /maxEventSize/);
            assert.strictEqual(rec3.es.readyState, sse.CLOSED);
        } finally {
            await stopRecord(rec3);
            srv3.stop();
        }
    });

    it('sets CLOSED and preserves details on HTTP, content-type and stream errors', async () => {
        async function expectError(port, check) {
            const rec = record('http://127.0.0.1:' + port + '/sse');
            try {
                assert.ok(await waitUntil(() => rec.errors.length >= 1, 2000));
                assert.strictEqual(rec.es.readyState, sse.CLOSED);
                check(rec.errors[0]);
            } finally {
                await stopRecord(rec);
            }
        }

        const srvBad = startRaw((conn) => {
            conn.write('HTTP/1.1 200 OK\r\nContent-Type: text/event-streamx\r\nTransfer-Encoding: chunked\r\n\r\n');
            conn.write(ck('data: x\n\n'));
        });
        try {
            await expectError(srvBad.port, e => {
                assert.match(e.reason, /Invalid Content-Type/);
                assert.strictEqual(e.code, 0);
            });
        } finally {
            srvBad.stop();
        }

        const srvParam = startRaw((conn) => {
            conn.write('HTTP/1.1 200 OK\r\nContent-Type: text/event-stream; charset=utf-8\r\nTransfer-Encoding: chunked\r\n\r\n');
            conn.write(ck('data: param\n\n'));
        });
        const recParam = record('http://127.0.0.1:' + srvParam.port + '/sse');
        try {
            assert.ok(await waitUntil(() => recParam.events.length >= 1, 2000));
            assert.equal(recParam.events[0].data, 'param');
        } finally {
            await stopRecord(recParam);
            srvParam.stop();
        }

        const srvDrop = startRaw((conn) => {
            conn.write(H);
            conn.write(ck('data: one\n\n'));
            coroutine.sleep(30);
            conn.close();
        });
        try {
            await expectError(srvDrop.port, e => {
                assert.ok(e.reason && e.reason.length > 0);
            });
        } finally {
            srvDrop.stop();
        }
    });

    it('sends default headers, respects keepAlive:false and does not modify user Headers', async () => {
        const state = {};
        const svr = new http.Server(0, {
            '/sse': sse.upgrade((se, req) => {
                state.headers = req.headers;
                state.keepAlive = req.keepAlive;
                se.send('ok');
                se.close();
            })
        });
        svr.start();
        const userHeaders = new Headers({ 'X-Test': '1' });
        const rec = record('http://127.0.0.1:' + svr.socket.localPort + '/sse', {
            headers: userHeaders,
            keepAlive: false
        });
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 1, 2000));
            assert.equal(state.headers['accept'], 'text/event-stream');
            assert.equal(state.headers['cache-control'], 'no-cache');
            assert.equal(state.headers['accept-encoding'], 'identity');
            assert.equal(state.headers['x-test'], '1');
            assert.strictEqual(state.keepAlive, false);
            assert.strictEqual(userHeaders.get('accept'), null);
            assert.strictEqual(userHeaders.get('accept-encoding'), null);
            assert.strictEqual(userHeaders.get('x-test'), '1');
        } finally {
            await stopRecord(rec);
            svr.stop();
        }
    });

    it('hardens server send(): validation, newline normalization, return value and headers', async () => {
        const state = {};
        const svr = new http.Server(0, {
            '/sse': sse.upgrade((se, req) => {
                state.ret = se.send('abc');
                state.eventErr = null;
                state.idErr = null;
                try { se.send('x', { event: 'foo\ndata: injected' }); } catch (e) { state.eventErr = e; }
                try { se.send('x', { id: 'bad\r\nid: injected' }); } catch (e) { state.idErr = e; }
                se.send('a\r\nb\rc\nd');
                se.close();
            })
        });
        svr.start();
        const res = http.getSync('http://127.0.0.1:' + svr.socket.localPort + '/sse');
        try {
            const body = res.body.readAll().toString();
            assert.strictEqual(state.ret, 16);
            assert.ok(state.eventErr && state.eventErr.code === 'ERR_INVALID_ARG_VALUE');
            assert.ok(state.idErr && state.idErr.code === 'ERR_INVALID_ARG_VALUE');
            assert.strictEqual(body, 'data: abc\n\ndata: a\ndata: b\ndata: c\ndata: d\n\n');
            const cc = res.headers.get ? res.headers.get('cache-control') : res.headers['cache-control'];
            assert.strictEqual(cc, 'no-cache');
        } finally {
            svr.stop();
        }
    });

    it('round-trips CR/CRLF server data as normalized LF events', async () => {
        const svr = new http.Server(0, {
            '/sse': sse.upgrade((se, req) => {
                se.send('a\r\nb\rc\nd');
                se.close();
            })
        });
        svr.start();
        const rec = record('http://127.0.0.1:' + svr.socket.localPort + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 1, 2000));
            assert.equal(rec.events[0].data, 'a\nb\nc\nd');
        } finally {
            await stopRecord(rec);
            svr.stop();
        }
    });

    it('rejects HTTP/1.0 upgrade requests with 505', async () => {
        const svr = new http.Server(0, {
            '/sse': sse.upgrade((se, req) => {
                se.send('should-not-run');
                se.close();
            })
        });
        svr.start();
        const sock = new net.Socket();
        try {
            sock.connect(svr.socket.localPort, '127.0.0.1');
            sock.write('GET /sse HTTP/1.0\r\nHost: localhost\r\n\r\n');
            let data = '';
            const deadline = Date.now() + 1500;
            while (data.indexOf('\r\n\r\n') < 0 && Date.now() < deadline) {
                await sleep(10);
                try {
                    const b = sock.read();
                    if (b) data += b.toString();
                } catch (_) { break; }
            }
            assert.match(data, /^HTTP\/1\.0 505 /);
            assert.match(data, /HTTP Version Not Supported/);
        } finally {
            try { sock.close(); } catch (_) { }
            svr.stop();
        }
    });

    it('does not crash when sse.upgrade is invoked with an unbound HttpRequest', () => {
        const h = sse.upgrade(() => { });
        assert.throws(() => mq.invoke(h, new http.Request()), /not attached to an HTTP stream/);
    });

    it('bounds pending events for a slow consumer and resumes without loss', async () => {
        let body = '';
        const total = 3000;
        for (let i = 0; i < total; i++)
            body += 'data: ' + i + '\n\n';
        const srv = startSSE([ck(body), '0\r\n\r\n']);
        const rec = record('http://127.0.0.1:' + srv.port + '/sse');
        let blockedInOpen = false;
        rec.es.on('open', () => {
            blockedInOpen = true;
            const end = Date.now() + 120;
            while (Date.now() < end) { }
        });
        try {
            assert.ok(await waitUntil(() => rec.closes >= 1, 5000), 'stream did not close');
            assert.ok(blockedInOpen, 'open handler did not run');
            assert.strictEqual(rec.errors.length, 0);
            assert.strictEqual(rec.events.length, total);
            assert.equal(rec.events[0].data, '0');
            assert.equal(rec.events[total - 1].data, String(total - 1));
        } finally {
            await stopRecord(rec);
            srv.stop();
        }
    });

    it('serializes concurrent sends and close without interleaving frames', async () => {
        const svr = new http.Server(0, {
            '/sse': sse.upgrade((se, req) => {
                const done = [];
                for (let i = 0; i < 20; i++) {
                    done.push(coroutine.start(() => {
                        for (let j = 0; j < 10; j++)
                            se.send('fiber' + i + '-' + j);
                    }));
                }
                for (const f of done)
                    f.join();
                se.close();
            })
        });
        svr.start();
        const rec = record('http://127.0.0.1:' + svr.socket.localPort + '/sse');
        try {
            assert.ok(await waitUntil(() => rec.events.length >= 200, 3000), 'expected 200 events');
            assert.strictEqual(rec.errors.length, 0);
            assert.strictEqual(new Set(rec.events.map(e => e.data)).size, 200);
        } finally {
            await stopRecord(rec);
            svr.stop();
        }
    });
});
