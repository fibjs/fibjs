// MessagePort thread-model stress: D2 close delivery, close-event idempotence,
// receiveMessageOnPort/close races and ref/unref/GC cycles across 50 rounds.
var { describe, it, after } = require('node:test');
var assert = require('assert');
var test_util = require('../test_util');
var { receiveMessageOnPort } = require('worker_threads');

describe('MessagePort thread model stress', () => {
    after(test_util.cleanup);

    function waitFor(pred, timeout) {
        return new Promise((resolve) => {
            var start = Date.now();
            function check() {
                if (pred() || Date.now() - start >= timeout)
                    return resolve();
                setTimeout(check, 5);
            }
            check();
        });
    }

    it('close/post D2 and close-event idempotence stay stable across 50 rounds', async () => {
        for (var round = 0; round < 50; round++) {
            var mc = new MessageChannel();
            var p1 = mc.port1;
            var p2 = mc.port2;
            var received = [];
            var closeCount = 0;

            p2.onmessage = (ev) => received.push(ev.data);
            p2.addEventListener('close', () => closeCount++);

            p1.postMessage('a-' + round);
            p1.postMessage('b-' + round);
            p2.close();
            p1.postMessage('after-' + round);

            await waitFor(() => received.length >= 2 && closeCount >= 1, 1000);
            await new Promise((r) => setTimeout(r, 5));

            assert.deepStrictEqual(received, ['a-' + round, 'b-' + round],
                'round ' + round);
            assert.equal(closeCount, 1, 'round ' + round);

            p1.close();
            assert.equal(closeCount, 1, 'round ' + round);

            if (round % 25 === 0)
                test_util.gc();
        }
    });

    it('receiveMessageOnPort and peer close races stay stable across 50 rounds', () => {
        for (var round = 0; round < 50; round++) {
            var mc = new MessageChannel();
            var p1 = mc.port1;
            var p2 = mc.port2;

            p2.postMessage({ round: round });
            var msg = receiveMessageOnPort(p1);
            assert.ok(msg && msg.message, 'round ' + round);
            assert.deepStrictEqual(msg.message, { round: round }, 'round ' + round);

            p2.postMessage({ round: round, queued: true });
            p1.close();
            var none = receiveMessageOnPort(p1);
            assert.strictEqual(none, undefined, 'round ' + round);

            p2.close();
            if (round % 25 === 0)
                test_util.gc();
        }
    });

    it('ref/unref and wrapper GC cycles stay stable across 50 rounds', async () => {
        for (var round = 0; round < 50; round++) {
            var mc = new MessageChannel();
            var p1 = mc.port1;
            var p2 = mc.port2;

            p1.onmessage = function () { };
            for (var i = 0; i < 4; i++) {
                p1.unref();
                p1.ref();
            }
            p2.postMessage(round);
            p1.unref();
            p1.close();
            p2.close();

            if (round % 25 === 0)
                test_util.gc();
        }
        await new Promise((r) => setTimeout(r, 20));
    });
});
