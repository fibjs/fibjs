// HttpClient asyncRequest state snapshots and H2PendingWaiter handoff stress:
// HTTP/1 and HTTP/2 complete/abort/destroy cycles, H2 session waiter fan-out,
// and queued-handshake waiter cancellation across 50 rounds.
var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http = require('http');
var http2 = require('http2');
var net = require('net');
var coroutine = require('coroutine');
var test_util = require('../test_util');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;

describe('http asyncRequest state handoff stress', () => {
    var h1Svr;
    var h1Base;
    var h2Svr;
    var h2Base;
    var blackhole;
    var blackholeConns = [];

    before(() => {
        h1Svr = new http.Server(0, function (req) {
            if (req.address === '/slow') {
                coroutine.sleep(60);
                try {
                    req.response.end('slow');
                } catch (e) { }
                return;
            }
            req.response.end('ok');
        });
        h1Svr.start();
        h1Base = 'http://127.0.0.1:' + h1Svr.socket.localPort;

        var ctx = helpers.makeServerContext();
        h2Svr = new http2.Server(ctx, 0, function () { });
        h2Svr.on('session', function (session) {
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    var path = headers[':path'] || '';
                    if (path === '/slow') {
                        coroutine.start(function () {
                            coroutine.sleep(60);
                            try {
                                if (!stream.closed && !stream.destroyed) {
                                    stream.respond({ ':status': 200 });
                                    stream.end('slow');
                                }
                            } catch (_) { }
                        });
                    } else {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    }
                } catch (_) { }
            });
        });
        h2Svr.start();
        h2Base = 'https://localhost:' + h2Svr.address().port;

        blackhole = new net.Server(0, function (conn) {
            blackholeConns.push(conn);
            conn.on('error', function () { });
            try {
                while (conn.read() !== null) { }
            } catch (_) { }
        });
        blackhole.start();
    });

    after(() => {
        if (h1Svr) {
            try { h1Svr.stop(); } catch (_) { }
        }
        if (h2Svr) {
            try { h2Svr.stop(); } catch (_) { }
        }
        if (blackhole) {
            try { blackhole.stop(); } catch (_) { }
        }
        for (var i = 0; i < blackholeConns.length; i++) {
            try { blackholeConns[i].close(); } catch (_) { }
        }
        test_util.cleanup();
    });

    it('HTTP/1 complete/abort/destroy stay stable across 50 rounds', () => {
        for (var round = 0; round < 50; round++) {
            var agent = new http.Client();
            try {
                var resp = agent.getSync(h1Base + '/ok');
                assert.equal(resp.statusCode, 200, 'round ' + round);
                assert.equal(resp.body.read(-1).toString(), 'ok', 'round ' + round);

                var ac = new AbortController();
                var abortErr = null;
                var fiber = coroutine.start(function () {
                    try {
                        agent.getSync(h1Base + '/slow', { signal: ac.signal });
                    } catch (e) {
                        abortErr = e;
                    }
                });
                coroutine.sleep(5);
                ac.abort();
                fiber.join();
                assert.ok(abortErr, 'round ' + round + ': abort did not fail');
                assert.equal(abortErr.code, 'ABORT_ERR', 'round ' + round);
            } finally {
                agent.destroy();
            }
        }
    });

    it('HTTP/2 concurrent completion and abort/destroy stay stable across 50 rounds', () => {
        for (var round = 0; round < 50; round++) {
            var agent = new http.Client(connectOpts);
            try {
                var fibers = [];
                var errors = [];
                for (var j = 0; j < 3; j++) {
                    fibers.push(coroutine.start(function () {
                        try {
                            var resp = agent.getSync(h2Base + '/ok');
                            if (resp.statusCode !== 200 || resp.body.read(-1).toString() !== 'ok')
                                errors.push('bad response');
                        } catch (e) {
                            errors.push(e);
                        }
                    }));
                }
                for (var f = 0; f < fibers.length; f++)
                    fibers[f].join();
                assert.equal(errors.length, 0, 'round ' + round + ': '
                    + (errors[0] && (errors[0].message || String(errors[0]))));

                var ac = new AbortController();
                var abortErr = null;
                var slow = coroutine.start(function () {
                    try {
                        agent.getSync(h2Base + '/slow', { signal: ac.signal });
                    } catch (e) {
                        abortErr = e;
                    }
                });
                coroutine.sleep(5);
                ac.abort();
                slow.join();
                assert.ok(abortErr, 'round ' + round + ': abort did not fail');
                assert.equal(abortErr.code, 'ABORT_ERR', 'round ' + round);

                var follow = agent.getSync(h2Base + '/ok');
                assert.equal(follow.statusCode, 200, 'round ' + round);
                assert.equal(follow.body.read(-1).toString(), 'ok', 'round ' + round);
            } finally {
                agent.destroy();
            }
        }
    });

    it('HTTP/2 queued waiter cancel and leader abort stay stable across 50 rounds', () => {
        var bhPort = blackhole.address().port;
        var url = 'https://localhost:' + bhPort + '/';

        for (var round = 0; round < 50; round++) {
            var agent = new http.Client(connectOpts);
            var leaderAc = new AbortController();
            var leaderErr = null;
            var waiterAc = new AbortController();
            var waiterErr = null;
            var acceptedBefore = blackholeConns.length;

            try {
                var leader = coroutine.start(function () {
                    try {
                        agent.getSync(url, { signal: leaderAc.signal, timeout: 500 });
                    } catch (e) {
                        leaderErr = e;
                    }
                });
                assert.ok(waitUntil(function () {
                    return blackholeConns.length > acceptedBefore;
                }, 500), 'round ' + round + ': leader did not connect');

                var waiter = coroutine.start(function () {
                    try {
                        agent.getSync(url, { signal: waiterAc.signal, timeout: 500 });
                    } catch (e) {
                        waiterErr = e;
                    }
                });
                coroutine.sleep(5);
                waiterAc.abort();
                waiter.join();
                assert.ok(waiterErr, 'round ' + round + ': waiter did not fail');
                assert.equal(waiterErr.code, 'ABORT_ERR',
                    'round ' + round + ': waiter error ' + (waiterErr.code || waiterErr.name));

                leaderAc.abort();
                leader.join();
                assert.ok(leaderErr, 'round ' + round + ': leader did not fail');
                assert.ok(leaderErr.code === 'ABORT_ERR',
                    'round ' + round + ': leader error ' + (leaderErr.code || leaderErr.name));
                assert.equal(blackholeConns.length, acceptedBefore + 1,
                    'round ' + round + ': cancelled waiter opened a second transport');
            } finally {
                leaderAc.abort();
                waiterAc.abort();
                agent.destroy();
            }
        }
    });
});
