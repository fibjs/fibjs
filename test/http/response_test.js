/*
 * Guards the HTTP response hot paths:
 *   - the response is assembled in one buffer and the body length is taken
 *     once (getDataWithLength), so Content-Length must match the bytes on the
 *     wire for memory and file bodies, and must stay absent where it is not
 *     allowed;
 *   - an in-memory body is reused across the keep-alive requests of a
 *     connection, so every response must still carry only its own body;
 *   - the default-header decisions are made in a single pass over the header
 *     list, with firstHeader() semantics (custom headers win);
 *   - a header value cannot smuggle a second header into the response.
 */
var { describe, it } = require('node:test');
var assert = require('assert');

var http = require('http');
var net = require('net');
var fs = require('fs');
var path = require('path');

function rawRequest(port, text, timeoutMs) {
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
            s.write(text);
        });
        s.on('data', function (d) {
            chunks.push(d);
        });
        s.on('end', finish);
        setTimeout(finish, timeoutMs || 2000);
    });
}

// Splits a raw response stream into { status, headers, body } entries. The
// bodies are exact Buffer slices, so binary responses compare byte for byte.
function splitResponses(buf) {
    var out = [];
    var pos = 0;

    while (pos < buf.length) {
        var idx = buf.indexOf('\r\n\r\n', pos);
        if (idx < 0)
            break;

        var lines = buf.slice(pos, idx).toString().split('\r\n');
        var headers = {};

        for (var i = 1; i < lines.length; i++) {
            var c = lines[i].indexOf(':');
            if (c > 0)
                headers[lines[i].slice(0, c).toLowerCase()] = lines[i].slice(c + 1).trim();
        }

        var len = parseInt(headers['content-length'] || '0', 10);
        var start = idx + 4;
        out.push({
            status: lines[0],
            headers: headers,
            body: buf.slice(start, start + len)
        });

        pos = start + len;
        if (headers['connection'] === 'close')
            break;
    }

    return out;
}

function requestText(method, target, extra, close) {
    return method + ' ' + target + ' HTTP/1.1\r\nHost: h\r\n'
        + (extra || '') + (close ? 'Connection: close\r\n' : '') + '\r\n';
}

describe('http response bodies over keep-alive', () => {
    it('write(): each response carries only its own body', async () => {
        var svr = new http.Server(0, function (req) {
            req.response.write('body-' + req.address.slice(1));
        });
        svr.start();
        try {
            var port = svr.socket.localPort;
            var buf = await rawRequest(port,
                requestText('GET', '/a')
                + requestText('GET', '/b')
                + requestText('GET', '/c', '', true));

            var rs = splitResponses(buf);
            assert.equal(rs.length, 3);
            assert.equal(rs[0].body.toString(), 'body-a');
            assert.equal(rs[1].body.toString(), 'body-b');
            assert.equal(rs[2].body.toString(), 'body-c');
            rs.forEach(function (r) {
                assert.equal(parseInt(r.headers['content-length'], 10), 6);
            });
        } finally {
            svr.stop();
        }
    });

    it('end(): each response carries only its own body', async () => {
        var svr = new http.Server(0, function (req) {
            req.response.end('E-' + req.address.slice(1));
        });
        svr.start();
        try {
            var port = svr.socket.localPort;
            var buf = await rawRequest(port,
                requestText('GET', '/x')
                + requestText('GET', '/y')
                + requestText('GET', '/z', '', true));

            var rs = splitResponses(buf);
            assert.equal(rs.length, 3);
            assert.equal(rs[0].body.toString(), 'E-x');
            assert.equal(rs[1].body.toString(), 'E-y');
            assert.equal(rs[2].body.toString(), 'E-z');
        } finally {
            svr.stop();
        }
    });

    it('binary bodies survive write() and end() byte for byte', async () => {
        var data = Buffer.from([0, 1, 255, 254, 0x41, 0x00, 0x42]);
        var svr = new http.Server(0, function (req) {
            if (req.address === '/write')
                req.response.write(data);
            else
                req.response.end(data);
        });
        svr.start();
        try {
            var port = svr.socket.localPort;
            var buf = await rawRequest(port,
                requestText('GET', '/write')
                + requestText('GET', '/end', '', true));

            var rs = splitResponses(buf);
            assert.equal(rs.length, 2);
            rs.forEach(function (r) {
                assert.equal(parseInt(r.headers['content-length'], 10), data.length);
                assert.deepEqual(Array.from(r.body), Array.from(data));
            });
        } finally {
            svr.stop();
        }
    });

    it('a large body followed by a short one on one connection', async () => {
        var big = 'x'.repeat(20000);
        var svr = new http.Server(0, function (req) {
            req.response.write(req.address === '/big' ? big : 'tiny');
        });
        svr.start();
        try {
            var port = svr.socket.localPort;
            var buf = await rawRequest(port,
                requestText('GET', '/big')
                + requestText('GET', '/small', '', true));

            var rs = splitResponses(buf);
            assert.equal(rs.length, 2);
            assert.equal(rs[0].body.length, 20000);
            assert.equal(rs[1].body.toString(), 'tiny');
        } finally {
            svr.stop();
        }
    });
});

describe('http response content-length', () => {
    it('matches the file size and the body, and HEAD sends only the headers', async () => {
        var root = path.join(__dirname, 'http_files', 'mime');
        var size = fs.statSync(path.join(root, 'test.css')).size;

        var svr = new http.Server(0, http.fileHandler(root));
        svr.start();
        try {
            var port = svr.socket.localPort;
            var buf = await rawRequest(port, requestText('GET', '/test.css', '', true));
            var rs = splitResponses(buf);

            assert.equal(rs.length, 1);
            assert.equal(parseInt(rs[0].headers['content-length'], 10), size);
            assert.equal(rs[0].body.length, size);

            var head = await rawRequest(port, requestText('HEAD', '/test.css', '', true));
            var hs = splitResponses(head);

            assert.equal(hs.length, 1);
            assert.equal(parseInt(hs[0].headers['content-length'], 10), size);
            assert.equal(hs[0].body.length, 0);
        } finally {
            svr.stop();
        }
    });

    it('is omitted for a 304', async () => {
        var svr = new http.Server(0, function (req) {
            req.response.statusCode = 304;
            req.response.end();
        });
        svr.start();
        try {
            var buf = await rawRequest(svr.socket.localPort, requestText('GET', '/', '', true));
            var rs = splitResponses(buf);

            assert.equal(rs.length, 1);
            assert.ok(rs[0].status.indexOf(' 304') > 0);
            assert.equal(rs[0].headers['content-length'], undefined);
        } finally {
            svr.stop();
        }
    });
});

describe('http response default headers', () => {
    async function headersFor(setup) {
        var svr = new http.Server(0, function (req) {
            setup(req.response);
            req.response.write('x');
        });
        svr.start();
        try {
            var buf = await rawRequest(svr.socket.localPort, requestText('GET', '/', '', true));
            var rs = splitResponses(buf);
            assert.equal(rs.length, 1);
            return rs[0].headers;
        } finally {
            svr.stop();
        }
    }

    it('a plain 200 gets Server, Cache-Control, Expires and Date', async () => {
        var h = await headersFor(function () { });
        assert.ok(h['server']);
        assert.equal(h['cache-control'], 'no-cache, no-store');
        assert.ok(h['expires']);
        assert.ok(h['date']);
        assert.equal(h['content-length'], '1');
    });

    it('the Date header is current, not a frozen cache entry', async () => {
        // the Date is cached per second on the sending thread; a broken cache
        // would hand out the same (stale) value forever
        var h = await headersFor(function () { });
        var t = new Date(h['date']).getTime();

        assert.ok(/\bGMT$/.test(h['date']));
        assert.ok(Math.abs(Date.now() - t) < 5000, 'Date drifted: ' + h['date']);
    });

    it('a custom Cache-Control suppresses both defaults', async () => {
        var h = await headersFor(function (res) {
            res.setHeader('Cache-Control', 'public, max-age=60');
        });
        assert.equal(h['cache-control'], 'public, max-age=60');
        assert.equal(h['expires'], undefined);
    });

    it('a custom Last-Modified or Expires suppresses both defaults', async () => {
        var h1 = await headersFor(function (res) {
            res.setHeader('Last-Modified', 'Wed, 21 Oct 2015 07:28:00 GMT');
        });
        assert.equal(h1['cache-control'], undefined);
        assert.equal(h1['expires'], undefined);

        var h2 = await headersFor(function (res) {
            res.setHeader('Expires', 'Wed, 21 Oct 2015 07:28:00 GMT');
        });
        assert.equal(h2['cache-control'], undefined);
        assert.equal(h2['expires'], 'Wed, 21 Oct 2015 07:28:00 GMT');
    });

    it('custom Server and Date are not duplicated', async () => {
        var h = await headersFor(function (res) {
            res.setHeader('Server', 'mine/1');
            res.setHeader('Date', 'Wed, 21 Oct 2015 07:28:00 GMT');
        });
        assert.equal(h['server'], 'mine/1');
        assert.equal(h['date'], 'Wed, 21 Oct 2015 07:28:00 GMT');
    });
});

describe('http response header safety', () => {
    it('a header value cannot split the response', () => {
        var res = new http.Response();
        assert.throws(function () {
            res.setHeader('X-Test', 'a\r\nInjected: 1');
        });
    });

    it('a header name cannot carry a line break either', () => {
        var res = new http.Response();
        assert.throws(function () {
            res.setHeader('X-Test\r\nInjected', '1');
        });
    });
});
