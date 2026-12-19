// Concurrency stress for the header freeze and parser/trailer publication
// boundaries: send snapshots are independent at 50 rounds, chunked parsing can
// run alongside header/trailer readers and writers, and a concurrent clear
// leaves the message reusable.
var {
    describe, it, after, assert, test_util, io, http, net, coroutine
} = require('./_helpers');

describe("header freeze and parser publication stress", () => {
    after(test_util.cleanup);

    it("send snapshots stay isolated from later header mutations across 50 rounds", () => {
        for (var round = 0; round < 50; round++) {
            var res = new http.Response();
            res.appendHeader('x-one', 'before');
            res.appendHeader('x-multi', 'a');
            res.appendHeader('x-multi', 'b');
            res.write('body-' + round);

            var ms1 = new io.MemoryStream();
            res.sendTo(ms1);

            res.setHeader('x-one', 'after');
            res.setHeader('x-added', 'late');
            res.removeHeader('x-multi');

            var ms2 = new io.MemoryStream();
            res.sendTo(ms2);

            ms1.rewind();
            var wire1 = ms1.readAll().toString();
            ms2.rewind();
            var wire2 = ms2.readAll().toString();

            assert.ok(wire1.indexOf('x-one: before\r\n') >= 0, 'round ' + round);
            assert.ok(wire1.indexOf('x-multi: a\r\nx-multi: b\r\n') >= 0, 'round ' + round);
            assert.ok(wire1.indexOf('x-added') < 0, 'round ' + round);
            assert.ok(wire1.endsWith('body-' + round), 'round ' + round);

            assert.ok(wire2.indexOf('x-one: after\r\n') >= 0, 'round ' + round);
            assert.ok(wire2.indexOf('x-added: late\r\n') >= 0, 'round ' + round);
            assert.ok(wire2.indexOf('x-multi') < 0, 'round ' + round);
            assert.ok(wire2.endsWith('body-' + round), 'round ' + round);
        }
    });

    it("chunked parse publishes headers/trailers safely with concurrent readers/writers (50 rounds)", () => {
        var srv = new net.Server(0, (conn) => {
            try {
                conn.write("HTTP/1.1 200 OK\r\nX-Parse: v\r\nTransfer-Encoding: chunked\r\n\r\n");
                coroutine.sleep(1);
                conn.write("4\r\ndata\r\n");
                coroutine.sleep(1);
                conn.write("0\r\nX-T1: a\r\nX-T2: b\r\nX-T1: c\r\n\r\n");
            } catch (e) { }
        });
        srv.start();
        try {
            var port = srv.address().port;
            for (var round = 0; round < 50; round++) {
                var sock = new net.Socket();
                sock.connect(port, '127.0.0.1');
                var bs = new io.BufferedStream(sock);
                bs.EOL = '\r\n';
                var resp = new http.Response();

                var results = coroutine.parallel([0, 1], (n) => {
                    if (n === 0) {
                        try {
                            resp.readFrom(bs);
                            return { ok: true, text: resp.text() };
                        } catch (e) {
                            return { error: e };
                        }
                    }
                    for (var i = 0; i < 5; i++) {
                        try {
                            resp.headers;
                            resp.firstHeader('X-Parse');
                            resp.trailers;
                            resp.headers.set('X-Client-' + i, String(round));
                            resp.trailers.append('X-Client-Trailer', 'v' + i);
                        } catch (e) {
                            return { readError: e };
                        }
                        coroutine.sleep(0);
                    }
                    return { reads: true };
                });

                assert.ok(!results[1].readError, 'round ' + round);
                assert.ok(results[0].ok, 'round ' + round + ': '
                    + (results[0].error && results[0].error.message));
                assert.equal(results[0].text, 'data', 'round ' + round);
                assert.equal(resp.firstHeader('X-Parse'), 'v', 'round ' + round);
                assert.deepEqual(resp.trailers.all('X-T1'), ['a', 'c'], 'round ' + round);
                assert.equal(resp.trailers.get('X-T2'), 'b', 'round ' + round);

                resp.clear();
                assert.deepEqual(resp.trailers.toJSON(), {}, 'round ' + round);
                assert.deepEqual(Object.keys(resp.getHeaders()), [], 'round ' + round);

                sock.close();
                bs.close();
            }
        } finally {
            srv.stop();
        }
    });

    it("concurrent clear during chunked parse leaves the message reusable (50 rounds)", () => {
        var srv = new net.Server(0, (conn) => {
            try {
                conn.write("HTTP/1.1 200 OK\r\nX-Parse: v\r\nTransfer-Encoding: chunked\r\n\r\n");
                coroutine.sleep(1);
                conn.write("4\r\ndata\r\n0\r\nX-T1: a\r\nX-T1: b\r\n\r\n");
            } catch (e) { }
        });
        srv.start();
        try {
            var port = srv.address().port;
            for (var round = 0; round < 50; round++) {
                var sock = new net.Socket();
                sock.connect(port, '127.0.0.1');
                var bs = new io.BufferedStream(sock);
                bs.EOL = '\r\n';
                var resp = new http.Response();

                var results = coroutine.parallel([0, 1], (n) => {
                    if (n === 0) {
                        try {
                            resp.readFrom(bs);
                            return { ok: true };
                        } catch (e) {
                            return { error: e };
                        }
                    }
                    coroutine.sleep(1);
                    resp.clear();
                    return { cleared: true };
                });

                assert.ok(results[1].cleared, 'round ' + round);
                resp.clear();
                sock.close();
                bs.close();

                sock = new net.Socket();
                sock.connect(port, '127.0.0.1');
                bs = new io.BufferedStream(sock);
                bs.EOL = '\r\n';
                resp.clear();
                resp.readFrom(bs);
                assert.equal(resp.text(), 'data', 'round ' + round);
                assert.equal(resp.firstHeader('X-Parse'), 'v', 'round ' + round);
                assert.deepEqual(resp.trailers.all('X-T1'), ['a', 'b'], 'round ' + round);
                sock.close();
                bs.close();
            }
        } finally {
            srv.stop();
        }
    });
});
