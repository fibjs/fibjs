var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var tls = require('tls');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var PREFACE = helpers.PREFACE;
var beFrame = helpers.beFrame;
var hpackInt = helpers.hpackInt;
var hpackString = helpers.hpackString;
var hpackLiteral = helpers.hpackLiteral;
var settingsFrame = helpers.settingsFrame;

function requestHeaderBlock(extra) {
    var parts = [
        hpackLiteral(':method', 'GET'),
        hpackLiteral(':path', '/ok'),
        hpackLiteral(':scheme', 'https'),
        hpackLiteral(':authority', 'localhost')
    ];
    if (extra) {
        for (var name in extra)
            parts.push(hpackLiteral(name, extra[name]));
    }
    return Buffer.concat(parts);
}

describe('http2 stress and protocol fuzz', () => {
    var svr;
    var port;

    before(() => {
        var ctx = helpers.makeServerContext();

        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            session.on('stream', function (stream, headers) {
                try {
                    var path = headers[':path'] || '';
                    if (path.indexOf('/bytes/') === 0) {
                        var n = parseInt(path.split('/')[2]) || 0;
                        stream.respond({ ':status': 200 });
                        var block = Buffer.alloc(Math.min(n, 65536), 0x42);
                        while (n > 0) {
                            var m = Math.min(n, block.length);
                            stream.write(m === block.length ? block : block.slice(0, m));
                            n -= m;
                        }
                        stream.end();
                    } else if (path === '/slow-delay') {
                        coroutine.sleep(80);
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    } else {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    }
                } catch (e) {
                    // Client may reset/cancel the stream mid-response.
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

    function sendRaw(payload, sleepMs) {
        var clientCtx = tls.createSecureContext({
            alpnProtocols: ['h2'],
            rejectUnauthorized: false,
            rejectUnverified: false
        }, false);
        var sock = tls.connect(`ssl://localhost:${port}`, clientCtx);
        try {
            sock.write(payload);
            coroutine.sleep(sleepMs || 30);
        } finally {
            try { sock.close(); } catch (e) { }
        }
        coroutine.sleep(20);
    }

    function assertServerAlive() {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/ok' });
        assert.strictEqual(stream.readAll().toString(), 'ok');
        session.close();
    }

    it('survives garbage preface, invalid SETTINGS and truncated frames', () => {
        sendRaw(Buffer.from('GET / HTTP/1.1\r\nHost: localhost\r\n\r\n'));
        assertServerAlive();

        // INITIAL_WINDOW_SIZE > 2^31-1 is a connection error.
        sendRaw(Buffer.concat([
            PREFACE,
            beFrame(4, 0, 0, Buffer.from([0])),
            settingsFrame([[4, 0x80000000]])
        ]));
        assertServerAlive();

        // Truncated frame header/payload.
        sendRaw(Buffer.concat([PREFACE, settingsFrame([]), Buffer.from([0, 0, 10, 0])]));
        assertServerAlive();

        // Illegal SETTINGS values: MAX_FRAME_SIZE below minimum and ENABLE_PUSH=2.
        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            settingsFrame([[5, 1], [2, 2]])
        ]));
        assertServerAlive();
    });

    it('survives zero-length DATA, WINDOW_UPDATE abuse, fragmented HEADERS and invalid HPACK', () => {
        var zero = [PREFACE, settingsFrame([])];
        zero.push(beFrame(1, 0x04, 1, requestHeaderBlock())); // END_HEADERS, no END_STREAM
        for (var i = 0; i < 200; i++)
            zero.push(beFrame(0, 0, 1, Buffer.alloc(0)));
        zero.push(beFrame(0, 0x01, 1, Buffer.alloc(0))); // empty DATA + END_STREAM
        sendRaw(Buffer.concat(zero), 50);
        assertServerAlive();

        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(8, 0, 0, Buffer.alloc(4, 0)), // WINDOW_UPDATE increment 0
            beFrame(8, 0, 1, Buffer.from([0x7f, 0xff, 0xff, 0xff])),
            beFrame(8, 0, 1, Buffer.from([0xff, 0xff, 0xff, 0xff]))
        ]), 40);
        assertServerAlive();

        var block = requestHeaderBlock();
        var cut = Math.floor(block.length / 2);
        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(1, 0x01, 1, block.slice(0, cut)), // HEADERS without END_HEADERS
            beFrame(9, 0x04, 1, block.slice(cut)) // CONTINUATION with END_HEADERS
        ]), 50);
        assertServerAlive();

        // Invalid HPACK: indexed header field with index 0.
        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(1, 0x05, 1, Buffer.from([0x80]))
        ]), 40);
        assertServerAlive();
    });

    it('survives deterministic random frame fuzz', () => {
        var seed = 0x12345678;
        function rnd() {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed;
        }
        for (var round = 0; round < 8; round++) {
            var frames = [PREFACE, settingsFrame([])];
            for (var i = 0; i < 32; i++) {
                var type = rnd() % 10;
                var sid = rnd() % 4;
                var len = rnd() % 64;
                var payload = Buffer.alloc(len);
                for (var j = 0; j < len; j++)
                    payload[j] = rnd() & 0xff;
                frames.push(beFrame(type, rnd() & 0xff, sid, payload));
            }
            sendRaw(Buffer.concat(frames), 30);
            assertServerAlive();
        }
    });

    it('rejects forbidden request headers and oversized header blocks', () => {
        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(1, 0x05, 1, requestHeaderBlock({ connection: 'close' }))
        ]));
        assertServerAlive();

        var parts = [
            hpackLiteral(':method', 'GET'),
            hpackLiteral(':path', '/ok'),
            hpackLiteral(':scheme', 'https'),
            hpackLiteral(':authority', 'localhost')
        ];
        for (var i = 0; i < 125; i++)
            parts.push(hpackLiteral('x-fuzz-' + i, 'v'));
        var block = Buffer.concat(parts);
        assert.ok(block.length > 1000);
        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(1, 0x05, 1, block)
        ]), 80);
        assertServerAlive();
    });

    it('closes connections on CONTINUATION flood', () => {
        var parts = [];
        for (var i = 0; i < 9; i++)
            parts.push(beFrame(9, 0, 1, Buffer.alloc(0))); // CONTINUATION, no END_HEADERS
        var payload = Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(1, 0x01, 1, requestHeaderBlock()), // HEADERS without END_HEADERS
        ].concat(parts));
        sendRaw(payload, 50);
        assertServerAlive();
    });

    it('survives PING flood, RST flood, GOAWAY and invalid PUSH_PROMISE', () => {
        var chunk = [PREFACE, settingsFrame([])];
        var pingPayload = Buffer.alloc(8, 0x55);
        for (var i = 0; i < 64; i++)
            chunk.push(beFrame(6, 0, 0, pingPayload));
        for (var i = 0; i < 64; i++)
            chunk.push(beFrame(3, 0, 1 + i * 2, Buffer.alloc(4, 0)));
        chunk.push(beFrame(5, 0x04, 1, Buffer.from([0, 0, 0, 2]))); // PUSH_PROMISE stream 1
        chunk.push(beFrame(7, 0, 0, Buffer.from([0, 0, 0, 0, 0, 0, 0, 0])));
        sendRaw(Buffer.concat(chunk), 60);
        assertServerAlive();

        // HEADERS truncated without END_HEADERS, then transport close.
        sendRaw(Buffer.concat([
            PREFACE,
            settingsFrame([]),
            beFrame(1, 0x01, 1, requestHeaderBlock())
        ]), 30);
        assertServerAlive();
    });

    it('handles a burst of canceled streams and keeps session usable', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        for (var i = 0; i < 200; i++) {
            var stream = session.request({ ':method': 'GET', ':path': '/ok' });
            stream.destroy();
        }
        coroutine.sleep(30);
        var probe = session.request({ ':method': 'GET', ':path': '/ok' });
        assert.strictEqual(probe.readAll().toString(), 'ok');
        session.close();
    });

    it('handles many concurrent streams with correct bodies', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var fibers = [];
        var errors = [];
        var total = 48;

        for (var i = 0; i < total; i++) {
            (function (idx) {
                fibers.push(coroutine.start(() => {
                    try {
                        var size = 65536 + idx * 1024;
                        var stream = session.request({
                            ':method': 'GET',
                            ':path': '/bytes/' + size
                        });
                        var body = stream.readAll();
                        assert.strictEqual(body.length, size);
                        assert.strictEqual(body[0], 0x42);
                        assert.strictEqual(stream.headers[':status'], '200');
                    } catch (e) {
                        errors.push(e);
                    }
                }));
            })(i);
        }
        fibers.forEach(f => f.join());
        assert.strictEqual(errors.length, 0, errors[0] && (errors[0].stack || errors[0].message));
        session.close();
    });

    it('applies backpressure with a slow reader on a large response', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/bytes/' + (6 * 1024 * 1024) });
        var first = stream.read(1024);
        assert.strictEqual(first.length, 1024);
        coroutine.sleep(80);
        var rest = stream.readAll();
        assert.strictEqual(first.length + (rest ? rest.length : 0), 6 * 1024 * 1024);
        session.close();
    });

    it('drains active streams during close() before closing the transport', () => {
        var session = http2.connect(`https://localhost:${port}`, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/slow-delay' });
        var t1 = Date.now();
        session.close();
        var elapsed = Date.now() - t1;
        var body = stream.readAll();
        assert.ok(body);
        assert.strictEqual(body.toString(), 'ok');
        assert.ok(elapsed < 2000, 'close() took ' + elapsed + 'ms');
        assert.strictEqual(session.closed, true);
    });
});
