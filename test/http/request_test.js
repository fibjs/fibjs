/*
 * Guards the request side of the header/body handling:
 *   - the header reader now also hands back the body bytes that came in the
 *     same packet, and decides there whether an interim 100 response is due;
 *   - a body that has not arrived yet must still be read from the stream (both
 *     Content-Length and chunked), and must not swallow the next pipelined
 *     request;
 *   - a header block split across packets must still be parsed.
 */
var { describe, it } = require('node:test');
var assert = require('assert');

var http = require('http');
var net = require('net');

// Writes parts[0] on connect and parts[1] (if any) after a short delay, then
// collects everything the server sends until it closes the connection.
function rawExchange(port, parts, gapMs) {
    return new Promise(function (resolve) {
        var s = new net.Socket();
        var chunks = [];
        var done = false;

        function finish() {
            if (done)
                return;
            done = true;
            try { s.close(); } catch (e) { }
            resolve(Buffer.concat(chunks));
        }

        s.connect(port, '127.0.0.1', function () {
            s.write(parts[0]);
            if (parts.length > 1) {
                setTimeout(function () {
                    try { s.write(parts[1]); } catch (e) { }
                }, gapMs || 30);
            }
        });
        s.on('data', function (d) { chunks.push(d); });
        s.on('end', finish);
        setTimeout(finish, 2000);
    });
}

// Splits a raw response stream into { status, body } entries using the
// Content-Length of each header block. The handlers below answer with
// "got:<body>", so the parsed request body is visible in the response body.
function splitResponses(buf) {
    var out = [];
    var pos = 0;

    while (pos < buf.length) {
        var idx = buf.indexOf('\r\n\r\n', pos);
        if (idx < 0)
            break;

        var lines = buf.slice(pos, idx).toString().split('\r\n');
        var len = 0;

        for (var i = 1; i < lines.length; i++) {
            var c = lines[i].indexOf(':');
            if (c > 0 && lines[i].slice(0, c).toLowerCase() === 'content-length')
                len = parseInt(lines[i].slice(c + 1).trim(), 10);
        }

        var start = idx + 4;
        out.push({
            status: lines[0],
            body: buf.slice(start, start + len).toString()
        });

        pos = start + len;
        if (lines[0].indexOf(' 100 ') > 0)
            continue;
        if (lines.some(function (l) { return /^connection:\s*close$/i.test(l); }))
            break;
    }

    return out;
}

function lastBody(buf) {
    var rs = splitResponses(buf);
    return rs.length ? rs[rs.length - 1].body : '';
}

function echoServer() {
    var seen = [];
    var svr = new http.Server(0, function (req) {
        var body = req.readAll();
        var text = body ? body.toString() : '';
        seen.push({ url: req.address, body: text, expect: req.headers['expect'] || null });
        req.response.end('got:' + text);
    });
    svr.start();
    return { server: svr, seen: seen };
}

describe('http request body', () => {
    it('reads a body sent in the same packet as the headers', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /p HTTP/1.1\r\nHost: h\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello'
            ]);
            assert.equal(lastBody(buf), 'got:hello');
            assert.equal(h.seen.length, 1);
            assert.equal(h.seen[0].body, 'hello');
        } finally {
            h.server.stop();
        }
    });

    it('waits for a body that arrives after the headers', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /s HTTP/1.1\r\nHost: h\r\nContent-Length: 5\r\nConnection: close\r\n\r\n',
                'hello'
            ]);
            assert.equal(lastBody(buf), 'got:hello');
        } finally {
            h.server.stop();
        }
    });

    it('parses a header block split across packets', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /h HTTP/1.1\r\nHost: h\r\nContent-Le',
                'ngth: 2\r\nConnection: close\r\n\r\nok'
            ]);
            assert.equal(lastBody(buf), 'got:ok');
        } finally {
            h.server.stop();
        }
    });

    it('reads chunked bodies split across packets', async () => {
        var h = echoServer();
        try {
            var port = h.server.socket.localPort;
            var inline = await rawExchange(port, [
                'POST /c2 HTTP/1.1\r\nHost: h\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n5\r\nhello\r\n0\r\n\r\n'
            ]);
            assert.equal(lastBody(inline), 'got:hello');

            var split = await rawExchange(port, [
                'POST /c HTTP/1.1\r\nHost: h\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n3\r\nabc\r\n',
                '2\r\nde\r\n0\r\n\r\n'
            ]);
            assert.equal(lastBody(split), 'got:abcde');
        } finally {
            h.server.stop();
        }
    });
});

describe('http request 100-continue', () => {
    it('answers Expect: 100-continue and then reads the body', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /e HTTP/1.1\r\nHost: h\r\nContent-Length: 3\r\nExpect: 100-continue\r\nConnection: close\r\n\r\n',
                'abc'
            ]);
            var text = buf.toString();
            assert.ok(text.indexOf('HTTP/1.1 100 Continue\r\n\r\n') === 0);
            assert.equal(text.split('100 Continue').length - 1, 1);
            assert.equal(lastBody(buf), 'got:abc');
        } finally {
            h.server.stop();
        }
    });

    it('answers the interim response once when the body is already there', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /e2 HTTP/1.1\r\nHost: h\r\nContent-Length: 3\r\nExpect: 100-continue\r\nConnection: close\r\n\r\nabc'
            ]);
            var text = buf.toString();
            assert.ok(text.indexOf('HTTP/1.1 100 Continue\r\n\r\n') === 0);
            assert.equal(text.split('100 Continue').length - 1, 1);
            assert.equal(lastBody(buf), 'got:abc');
        } finally {
            h.server.stop();
        }
    });
});

describe('http request pipelining', () => {
    it('keeps the bodies of two pipelined POSTs apart', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /a HTTP/1.1\r\nHost: h\r\nContent-Length: 2\r\n\r\nAA'
                + 'POST /b HTTP/1.1\r\nHost: h\r\nContent-Length: 2\r\nConnection: close\r\n\r\nBB'
            ]);
            var rs = splitResponses(buf);
            assert.equal(rs.length, 2);
            assert.equal(rs[0].body, 'got:AA');
            assert.equal(rs[1].body, 'got:BB');

            assert.equal(h.seen.length, 2);
            assert.equal(h.seen[0].url, '/a');
            assert.equal(h.seen[0].body, 'AA');
            assert.equal(h.seen[1].url, '/b');
            assert.equal(h.seen[1].body, 'BB');
        } finally {
            h.server.stop();
        }
    });

    it('a request with a body does not consume the next one', async () => {
        var h = echoServer();
        try {
            var buf = await rawExchange(h.server.socket.localPort, [
                'POST /g2 HTTP/1.1\r\nHost: h\r\nContent-Length: 1\r\n\r\nZ'
                + 'GET /g1 HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n'
            ]);
            var rs = splitResponses(buf);
            assert.equal(rs.length, 2);
            assert.equal(rs[0].body, 'got:Z');
            assert.equal(rs[1].body, 'got:');

            assert.equal(h.seen.length, 2);
            assert.equal(h.seen[0].url, '/g2');
            assert.equal(h.seen[0].body, 'Z');
            assert.equal(h.seen[1].url, '/g1');
            assert.equal(h.seen[1].body, '');
        } finally {
            h.server.stop();
        }
    });
});
