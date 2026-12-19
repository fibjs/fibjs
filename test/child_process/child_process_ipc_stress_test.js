var { describe, it } = require('node:test');
var assert = require('assert');

var child_process = require('child_process');
var coroutine = require('coroutine');
var path = require('path');

var test_util = require('../test_util');

var helper = path.join(__dirname, '..', '_helpers', 'process', 'exec_ipc_stress.js');

function waitFor(fn, ms) {
    var start = Date.now();
    var limit = ms || 5000;
    while (!fn() && Date.now() - start < limit)
        coroutine.sleep(1);
    return fn();
}

function expectClosedError(p) {
    var called = false;
    var err = null;
    var ret = p.send('closed', function (e) {
        called = true;
        err = e;
    });
    assert.equal(ret, false);
    assert.ok(waitFor(() => called), 'closed send callback');
    assert.equal(err && err.code, 'ERR_IPC_CHANNEL_CLOSED');
}

describe('child_process IPC handoff stress', () => {
    it('fork/send/disconnect/exit races stay stable across 50 rounds', () => {
        for (var i = 0; i < 50; i++) {
            var mode = i % 4;
            var p = child_process.fork(helper, [String(mode)], { silent: true });
            var joined = false;
            var messages = [];
            var disconnectCount = 0;
            var errors = [];

            p.on('message', function (m) {
                messages.push(m);
            });
            p.on('disconnect', function () {
                disconnectCount++;
            });
            p.on('error', function (e) {
                errors.push(e);
            });

            try {
                assert.ok(waitFor(() => messages.some(m => m && m.cmd === 'ready')),
                    'round ' + i + ': helper ready');
                assert.equal(p.connected, true);
                assert.exist(p.channel);

                if (mode === 0 || mode === 1) {
                    assert.equal(p.send({ cmd: 'echo', seq: i }), true);
                    assert.ok(waitFor(() => messages.some(m => m && m.cmd === 'echo' && m.seq === i)),
                        'round ' + i + ': echo');

                    if (mode === 0) {
                        assert.equal(p.send({ cmd: 'exit' }), true);
                        p.join();
                        joined = true;
                        assert.ok(waitFor(() => p.connected === false));
                        assert.ok(waitFor(() => disconnectCount >= 1));
                        assert.isNull(p.channel);
                        expectClosedError(p);
                    } else {
                        p.disconnect();
                        assert.equal(p.connected, false);
                        assert.isNull(p.channel);
                        assert.throws(() => p.disconnect(), { code: 'ERR_IPC_DISCONNECTED' });
                        expectClosedError(p);
                        assert.ok(waitFor(() => disconnectCount >= 1));
                        p.kill();
                        p.join();
                        joined = true;
                    }
                } else if (mode === 2) {
                    assert.equal(p.send({ cmd: 'disconnect' }), true);
                    assert.ok(waitFor(() => disconnectCount >= 1),
                        'round ' + i + ': child-side disconnect event');
                    assert.equal(p.connected, false);
                    assert.isNull(p.channel);
                    expectClosedError(p);
                    p.join();
                    joined = true;
                    assert.equal(disconnectCount, 1);
                } else {
                    p.send({ cmd: 'exit' });
                    p.send('race', function () { });
                    p.join();
                    joined = true;
                    assert.ok(waitFor(() => p.connected === false));
                    assert.ok(waitFor(() => disconnectCount >= 1));
                    assert.isNull(p.channel);
                    expectClosedError(p);
                }

                assert.ok(errors.every(e => e && e.code === 'ERR_IPC_CHANNEL_CLOSED'),
                    'round ' + i + ': unexpected send error');
            } finally {
                if (!joined) {
                    try { p.kill(); } catch (e) { }
                    try {
                        p.join();
                        joined = true;
                    } catch (e) { }
                }
            }
        }
        test_util.cleanup();
    });
});
