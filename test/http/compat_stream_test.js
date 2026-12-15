// HTTP server/request/response stream compatibility members.
var { describe, it } = require('node:test');
var assert = require('assert');

var http = require('http');
var net = require('net');
var coroutine = require('coroutine');

function waitFor(pred, label) {
    var deadline = Date.now() + 3000;
    while (!pred()) {
        if (Date.now() > deadline)
            assert.fail('timed out waiting for ' + label);
        coroutine.sleep(10);
    }
}

describe('HttpServer stream compatibility', () => {
    it('reports listening/connections and closes connections', () => {
        var srv = http.createServer((req) => req.response.end('ok'));

        try {
            assert.strictEqual(srv.listening, false);
            assert.strictEqual(typeof srv.connections, 'number');
            assert.strictEqual(typeof srv.setTimeout, 'function');
            assert.strictEqual(typeof srv.closeAllConnections, 'function');
            assert.strictEqual(typeof srv.closeIdleConnections, 'function');
            assert.strictEqual(srv.setTimeout(2000, () => { }), srv);

            srv.listen(0, '127.0.0.1');
            assert.strictEqual(srv.listening, true);

            var port = srv.address().port;
            assert.strictEqual(http.getSync('http://127.0.0.1:' + port + '/').text(), 'ok');
            assert.ok(srv.connections >= 1);

            var sock = net.connect(port, '127.0.0.1');
            try {
                waitFor(() => srv.connections >= 2, 'a second accepted connection');
                srv.closeAllConnections();
                waitFor(() => srv.connections === 0, 'connections to close');
                assert.strictEqual(srv.listening, true);
            } finally {
                sock.close();
            }

            srv.closeIdleConnections();
            assert.strictEqual(srv.listening, true);

            srv.stop();
            assert.strictEqual(srv.listening, false);
        } finally {
            try {
                srv.stop();
            } catch (e) { }
        }
    });

    it('supports request async iteration, complete and response flags', () => {
        var seen = {};
        var srv = http.createServer(async (req) => {
            var res = req.response;

            seen.method = req.method;
            seen.complete = req.complete;
            seen.iterType = typeof req[Symbol.asyncIterator];
            seen.before = {
                destroyed: res.destroyed,
                writable: res.writable,
                writableEnded: res.writableEnded,
                writableFinished: res.writableFinished,
                headersSent: res.headersSent
            };

            var chunks = [];
            for await (const chunk of req)
                chunks.push(chunk);
            seen.body = Buffer.concat(chunks).toString();
            seen.completeAfter = req.complete;

            seen.flushSelf = res.flushHeaders() === res;
            seen.headersSentAfterFlush = res.headersSent;

            res.end('echo:' + seen.body);

            seen.afterEnd = {
                destroyed: res.destroyed,
                writable: res.writable,
                writableEnded: res.writableEnded,
                writableFinished: res.writableFinished,
                headersSent: res.headersSent
            };
        });

        try {
            srv.listen(0, '127.0.0.1');
            var url = 'http://127.0.0.1:' + srv.address().port + '/echo';
            var resp = http.requestSync('POST', url, { body: 'payload' });

            assert.strictEqual(resp.statusCode, 200);
            assert.strictEqual(resp.text(), 'echo:payload');
            assert.strictEqual(seen.method, 'POST');
            assert.strictEqual(seen.complete, true);
            assert.strictEqual(seen.completeAfter, true);
            assert.strictEqual(seen.iterType, 'function');
            assert.deepEqual(seen.before, {
                destroyed: false,
                writable: true,
                writableEnded: false,
                writableFinished: false,
                headersSent: false
            });
            assert.strictEqual(seen.flushSelf, true);
            assert.strictEqual(seen.headersSentAfterFlush, true);
            assert.deepEqual(seen.afterEnd, {
                destroyed: false,
                writable: false,
                writableEnded: true,
                writableFinished: true,
                headersSent: true
            });
        } finally {
            srv.stop();
        }
    });

    it('reports response flags on a standalone response', () => {
        var res = new http.Response('abc');

        assert.deepEqual({
            destroyed: res.destroyed,
            writable: res.writable,
            writableEnded: res.writableEnded,
            writableFinished: res.writableFinished,
            headersSent: res.headersSent
        }, {
            destroyed: false,
            writable: true,
            writableEnded: false,
            writableFinished: false,
            headersSent: false
        });

        assert.strictEqual(res.flushHeaders(), res);
        assert.strictEqual(res.headersSent, true);

        assert.strictEqual(res.destroy(new Error('stop')), res);
        assert.strictEqual(res.destroyed, true);
        assert.strictEqual(res.writable, false);
        assert.strictEqual(res.writableEnded, false);
        assert.strictEqual(res.writableFinished, false);
        assert.strictEqual(res.headersSent, true);

        var ended = new http.Response('abc');
        ended.end();
        assert.strictEqual(ended.writableEnded, true);
        assert.strictEqual(ended.writable, false);
        assert.strictEqual(ended.writableFinished, true);
        assert.strictEqual(ended.destroyed, false);
    });
});
