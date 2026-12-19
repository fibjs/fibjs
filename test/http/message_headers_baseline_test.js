// Baseline behavior for header/trailer ownership boundaries before the 7b
// Headers snapshot work. These tests pin the currently observable semantics:
//   - headers is a live collection shared with the message before sending;
//   - late mutations in a handler after write()/end() are still serialized
//     because the response is sent after the handler returns;
//   - explicit sendTo() snapshots the header block once sending starts;
//   - trailers are appended in order, are case-insensitive, lowercase when
//     parsed, and are emptied by clear();
//   - clone/copyTo preserves header and trailer order and repeated values.
var {
    describe, it, after, assert, test_util, io, http, base_port
} = require('./_helpers');

describe("message headers baseline", () => {
    after(test_util.cleanup);

    describe("header collection identity and pre-send mutation", () => {
        it("request headers is a stable live object", () => {
            var req = new http.Request();
            var headers = req.headers;

            assert.strictEqual(req.headers, headers);

            headers.set('X-From-Headers', 'yes');
            assert.equal(req.headers.get('X-From-Headers'), 'yes');
            assert.equal(req.firstHeader('X-From-Headers'), 'yes');

            req.setHeader('X-From-Message', 'also');
            assert.equal(headers.get('X-From-Message'), 'also');

            var ms = new io.MemoryStream();
            req.sendTo(ms);
            ms.rewind();

            var wire = ms.readAll().toString();
            assert.equal(wire,
                'GET / HTTP/1.1\r\n'
                + 'X-From-Headers: yes\r\n'
                + 'X-From-Message: also\r\n'
                + 'Connection: keep-alive\r\n'
                + '\r\n');
        });

        it("response headers is a stable live object and sends pre-send changes", () => {
            var res = new http.Response();
            var headers = res.headers;

            assert.strictEqual(res.headers, headers);

            headers.set('X-Pre', 'value');
            headers.append('X-Multi', 'one');
            headers.append('X-Multi', 'two');
            assert.equal(res.headers.get('X-Pre'), 'value');

            var ms = new io.MemoryStream();
            res.sendTo(ms);
            ms.rewind();

            var wire = ms.readAll().toString();
            assert.equal(wire,
                'HTTP/1.1 200 OK\r\n'
                + 'X-Pre: value\r\n'
                + 'X-Multi: one\r\n'
                + 'X-Multi: two\r\n'
                + 'Connection: keep-alive\r\n'
                + 'Content-Length: 0\r\n'
                + '\r\n');
        });

        it("removing a header before send removes it from the wire", () => {
            var req = new http.Request();
            req.setHeader('X-Remove', 'gone');
            req.setHeader('X-Keep', 'kept');
            req.removeHeader('X-Remove');

            var ms = new io.MemoryStream();
            req.sendTo(ms);
            ms.rewind();

            var wire = ms.readAll().toString();
            assert.ok(wire.indexOf('X-Remove') < 0);
            assert.ok(wire.indexOf('X-Keep: kept\r\n') >= 0);
        });
    });

    describe("header mutation visibility around write/end and sendTo", () => {
        var svr;

        after(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("mutations after write()/end() in a handler are visible on the wire", () => {
            svr = new http.Server(0, (r) => {
                if (r.address === '/after-write') {
                    r.response.setHeader('X-Phase', 'before');
                    r.response.write('body');
                    r.response.setHeader('X-Phase', 'after');
                    r.response.setHeader('X-Late', 'write');
                } else if (r.address === '/after-end') {
                    r.response.setHeader('X-Phase', 'before');
                    r.response.end('body');
                    r.response.setHeader('X-Phase', 'after');
                    r.response.setHeader('X-Late', 'end');
                }
            });
            svr.start();
            var port = svr.socket.localPort;

            ['/after-write', '/after-end'].forEach((path) => {
                var resp = http.getSync('http://127.0.0.1:' + port + path, {
                    headers: { Connection: 'close' }
                });
                assert.equal(resp.text(), 'body', path);
                assert.equal(resp.firstHeader('X-Phase'), 'after', path);
                assert.equal(resp.firstHeader('X-Late'), path === '/after-end' ? 'end' : 'write', path);
            });
        });

        it("mutations after an explicit sendTo() do not change the written bytes", () => {
            var res = new http.Response();
            res.setHeader('X-Phase', 'before');

            var ms = new io.MemoryStream();
            res.sendTo(ms);

            res.setHeader('X-Phase', 'after');
            res.setHeader('X-Late', 'late');

            ms.rewind();
            var wire = ms.readAll().toString();
            assert.ok(wire.indexOf('X-Phase: before\r\n') >= 0);
            assert.ok(wire.indexOf('X-Phase: after') < 0);
            assert.ok(wire.indexOf('X-Late') < 0);
        });
    });

    describe("trailers creation, parsing and clear", () => {
        it("addTrailers appends in order, preserves duplicates and is case-insensitive", () => {
            var msg = new http.Request();
            var trailers = msg.trailers;

            assert.strictEqual(msg.trailers, trailers);

            msg.addTrailers({ 'X-Z': 'z', 'X-A': 'a' });
            msg.addTrailers({ 'X-A': 'a2' });
            msg.trailers.append('X-A', 'a3');
            assert.deepEqual(Object.keys(msg.trailers.toJSON()), ['x-z', 'x-a']);
            assert.deepEqual(Array.from(msg.trailers), [
                ['x-a', 'a'],
                ['x-a', 'a2'],
                ['x-a', 'a3'],
                ['x-z', 'z']
            ]);
            assert.deepEqual(msg.trailers.all('X-A'), ['a', 'a2', 'a3']);
            assert.deepEqual(msg.trailers.all('x-a'), ['a', 'a2', 'a3']);
            assert.equal(msg.trailers.get('X-A'), 'a, a2, a3');
        });

        it("clear() empties the trailers seen through both the message and a held reference", () => {
            var msg = new http.Response();
            msg.addTrailers({ 'X-Keep': 'value' });
            var held = msg.trailers;
            assert.equal(held.get('x-keep'), 'value');

            msg.clear();

            assert.deepEqual(msg.trailers.toJSON(), {});
            assert.deepEqual(held.toJSON(), {});
        });

        it("parses chunked trailers in order with lowercase names and repeated values", () => {
            var raw = 'HTTP/1.1 200 OK\r\n'
                + 'Connection: close\r\n'
                + 'Transfer-Encoding: chunked\r\n'
                + 'Trailer: X-A, X-B\r\n'
                + '\r\n'
                + '4\r\n'
                + 'data\r\n'
                + '0\r\n'
                + 'X-A: first\r\n'
                + 'X-B: b1\r\n'
                + 'X-A: second\r\n'
                + '\r\n';

            var ms = new io.MemoryStream();
            var bs = new io.BufferedStream(ms);
            bs.EOL = '\r\n';
            bs.writeText(raw);
            ms.rewind();

            var resp = new http.Response();
            resp.readFrom(bs);

            assert.equal(resp.text(), 'data');
            assert.deepEqual(Array.from(resp.trailers), [
                ['x-a', 'first'],
                ['x-a', 'second'],
                ['x-b', 'b1']
            ]);
            assert.deepEqual(resp.trailers.all('X-A'), ['first', 'second']);
            assert.deepEqual(resp.trailers.all('x-a'), ['first', 'second']);
            assert.equal(resp.trailers.get('X-B'), 'b1');
        });

        it("parses an empty trailer section as an empty collection", () => {
            var raw = 'HTTP/1.1 200 OK\r\n'
                + 'Connection: close\r\n'
                + 'Transfer-Encoding: chunked\r\n'
                + '\r\n'
                + '5\r\n'
                + 'hello\r\n'
                + '0\r\n'
                + '\r\n';

            var ms = new io.MemoryStream();
            var bs = new io.BufferedStream(ms);
            bs.EOL = '\r\n';
            bs.writeText(raw);
            ms.rewind();

            var resp = new http.Response();
            resp.readFrom(bs);

            assert.equal(resp.text(), 'hello');
            assert.deepEqual(resp.trailers.toJSON(), {});
        });
    });

    describe("copyTo/clone header and trailer order", () => {
        it("clone preserves request header order and repeated values", () => {
            var req = new http.Request();
            req.appendHeader('x-first', '1');
            req.appendHeader('x-multi', 'm1');
            req.appendHeader('x-multi', 'm2');
            req.appendHeader('x-last', '3');

            var cloned = req.clone();

            assert.deepEqual(Object.keys(cloned.getHeaders()), ['x-first', 'x-multi', 'x-last']);
            assert.deepEqual(cloned.allHeader('x-multi'), ['m1', 'm2']);

            var ms = new io.MemoryStream();
            cloned.sendTo(ms);
            ms.rewind();
            assert.equal(ms.readAll().toString(),
                'GET / HTTP/1.1\r\n'
                + 'x-first: 1\r\n'
                + 'x-multi: m1\r\n'
                + 'x-multi: m2\r\n'
                + 'x-last: 3\r\n'
                + 'Connection: keep-alive\r\n'
                + '\r\n');

            cloned.setHeader('x-first', 'changed');
            assert.equal(req.firstHeader('x-first'), '1');
        });

        it("clone preserves response header order and repeated values", () => {
            var res = new http.Response();
            res.appendHeader('x-first', '1');
            res.appendHeader('x-multi', 'm1');
            res.appendHeader('x-multi', 'm2');
            res.appendHeader('x-last', '3');

            var cloned = res.clone();

            assert.deepEqual(Object.keys(cloned.getHeaders()), ['x-first', 'x-multi', 'x-last']);
            assert.deepEqual(cloned.allHeader('x-multi'), ['m1', 'm2']);

            var ms = new io.MemoryStream();
            cloned.sendTo(ms);
            ms.rewind();
            assert.equal(ms.readAll().toString(),
                'HTTP/1.1 200 OK\r\n'
                + 'x-first: 1\r\n'
                + 'x-multi: m1\r\n'
                + 'x-multi: m2\r\n'
                + 'x-last: 3\r\n'
                + 'Connection: keep-alive\r\n'
                + 'Content-Length: 0\r\n'
                + '\r\n');
        });

        it("clone preserves trailer order and repeated values independently", () => {
            var req = new http.Request();
            req.addTrailers({ 'x-t1': 'a' });
            req.trailers.append('x-t1', 'b');
            req.addTrailers({ 'x-t2': 'c' });

            var cloned = req.clone();

            assert.deepEqual(Array.from(cloned.trailers), [
                ['x-t1', 'a'],
                ['x-t1', 'b'],
                ['x-t2', 'c']
            ]);
            assert.deepEqual(cloned.trailers.all('x-t1'), ['a', 'b']);

            cloned.trailers.set('x-t1', 'changed');
            assert.deepEqual(req.trailers.all('x-t1'), ['a', 'b']);
        });
    });
});
