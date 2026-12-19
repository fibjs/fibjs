// HttpClient abort lifecycle stress: completed/delayed abort must not poison
// pooled connections, body-read aborts must be prompt and repeatable, and
// pending request aborts stay stable across 50 rounds.
var { describe, it, after, assert, test_util, http, net, coroutine } = require('./_helpers');

describe("HttpClient abort lifecycle stress", () => {
    var stallSvr;
    var base;

    it("completed fetch delayed abort keeps the keep-alive pool usable across 50 rounds", async () => {
        var srv = new http.Server(0, (r) => {
            r.response.end('ok');
        });
        srv.start();
        var url = 'http://127.0.0.1:' + srv.socket.localPort;
        var agent = new http.Client();
        try {
            for (var round = 0; round < 50; round++) {
                var ac = new AbortController();
                var resp = await fetch(url + '/ok?round=' + round, {
                    agent: agent,
                    signal: ac.signal
                });
                assert.equal(resp.status, 200, 'round ' + round);
                assert.equal(await resp.text(), 'ok', 'round ' + round);

                // Body is consumed and the connection has returned to the
                // pool; aborting now must not close the reused socket.
                ac.abort();

                var follow = await fetch(url + '/follow?round=' + round, {
                    agent: agent
                });
                assert.equal(follow.status, 200, 'round ' + round);
                assert.equal(await follow.text(), 'ok', 'round ' + round);
            }
        } finally {
            agent.destroy();
            srv.stop();
        }
    });

    it("abort during HTTP/1 fetch body read is prompt and repeatable across 50 rounds", async () => {
        stallSvr = new net.Server(0, (conn) => {
            conn.on('error', () => { });
            var heads = '';
            try {
                while (heads.indexOf('\r\n\r\n') < 0) {
                    var chunk = conn.read();
                    if (chunk === null)
                        return;
                    heads += chunk.toString();
                }
            } catch (_) {
                return;
            }
            var path = (heads.split(' ')[1] || '');
            if (path.indexOf('/stall') === 0) {
                try {
                    conn.write('HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nConnection: keep-alive\r\n\r\n5\r\nhello\r\n');
                } catch (_) { return; }
                coroutine.sleep(300);
                try {
                    conn.write('0\r\n\r\n');
                } catch (_) { }
            } else if (path.indexOf('/slow-headers') === 0) {
                coroutine.sleep(300);
                try {
                    conn.write('HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\nslow');
                } catch (_) { }
            } else {
                try {
                    conn.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
                } catch (_) { }
            }
        });
        stallSvr.start();
        base = 'http://127.0.0.1:' + stallSvr.address().port;
        var agent = new http.Client();
        try {
            for (var round = 0; round < 50; round++) {
                var ac = new AbortController();
                var resp = await fetch(base + '/stall?round=' + round, {
                    agent: agent,
                    signal: ac.signal
                });
                assert.equal(resp.status, 200, 'round ' + round);

                var bodyPromise = resp.text();
                coroutine.start(() => {
                    coroutine.sleep(5);
                    ac.abort();
                });
                var bodyErr = null;
                try {
                    await bodyPromise;
                } catch (e) {
                    bodyErr = e;
                }
                assert.ok(bodyErr, 'round ' + round
                    + ': aborted body read did not fail');

                var follow = await fetch(base + '/ok?round=' + round, {
                    agent: agent
                });
                assert.equal(follow.status, 200, 'round ' + round);
                assert.equal(await follow.text(), 'ok', 'round ' + round);
            }
        } finally {
            agent.destroy();
        }
    });

    it("pending header-wait abort and GC cycles stay stable across 50 rounds", async () => {
        for (var round = 0; round < 50; round++) {
            var agent = new http.Client();
            var ac = new AbortController();
            try {
                var p = fetch(base + '/slow-headers?round=' + round, {
                    agent: agent,
                    signal: ac.signal
                });
                coroutine.start(() => {
                    coroutine.sleep(5);
                    ac.abort();
                });
                var reqErr = null;
                try {
                    await p;
                } catch (e) {
                    reqErr = e;
                }
                assert.ok(reqErr, 'round ' + round
                    + ': request abort did not fail');

                // Reusing an aborted signal rejects immediately; the agent
                // must remain usable after the cancellation/GC cycle.
                var reusedErr = null;
                try {
                    await fetch(base + '/ok', {
                        agent: agent,
                        signal: ac.signal
                    });
                } catch (e) {
                    reusedErr = e;
                }
                assert.ok(reusedErr, 'round ' + round
                    + ': aborted signal reused');

                if (round % 10 === 0)
                    test_util.gc();

                var follow = await fetch(base + '/ok?round=' + round, {
                    agent: agent
                });
                assert.equal(follow.status, 200, 'round ' + round);
                assert.equal(await follow.text(), 'ok', 'round ' + round);
            } finally {
                agent.destroy();
            }
        }
    });

    after(() => {
        if (stallSvr) {
            try {
                stallSvr.stop();
            } catch (_) { }
        }
        test_util.cleanup();
    });
});
