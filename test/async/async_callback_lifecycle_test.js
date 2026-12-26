// Regression test for the AsyncCallBack lifecycle fix.
//
// Promise-mode async methods that complete synchronously (for example
// crypto.subtle.importKey/sign) used to deliver their promise as soon as
// post_result() ran inside invoke().  check_result() then returned from
// invoke(), re-locked V8, and touched `this` in end_check_result() after the
// completion path had already run on another job fiber and deleted it.  The
// stress below runs the same HTTP + fetch + crypto pattern as the reported
// deadlock/SIGSEGV repro in isolated child processes, so a hung or crashed
// child cannot take down the test runner.
var { describe, it } = require('node:test');
var assert = require('assert');
var child_process = require('child_process');

var WORKERS = 24;
var ITERATIONS = 200;
var RUNS = 6;
// qemu-emulated CI targets (android/arm64 and friends) run this workload about
// 20x slower than native x64; give each child a generous budget while keeping
// the child's own watchdog slightly shorter so it can print TIMEOUT before the
// parent kills it.
var CHILD_TIMEOUT = 120000; // ms
var CHILD_WATCHDOG = 115000; // ms

var CHILD_SOURCE = `
const coroutine = require('coroutine');
const http = require('http');

const secret = Buffer.alloc(32, 7);
const algorithm = { name: 'HMAC', hash: 'SHA-256' };

// The handler must be an async function (so fibjs awaits its returned
// promise) and must not start a detached async IIFE: a handler that returns
// before crypto completes makes the server send the response immediately,
// racing res.writeHead() on the JS fiber against the send snapshot on a pool
// fiber (SIGSEGV in Headers::clone_snapshot / corrupted response framing).
const server = http.createServer(async (req, res) => {
    try {
        const key = await crypto.subtle.importKey('raw', secret, algorithm, false, ['sign', 'verify']);
        const sig = await crypto.subtle.sign(algorithm.name, key, Buffer.from('payload'));
        if (sig.byteLength !== 32)
            throw new Error('bad signature length: ' + sig.byteLength);
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('ok');
    } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(String(err && err.message));
    }
});

server.listen(0, () => {
    const port = server.socket.localPort;
    let left = ${WORKERS};
    for (let w = 0; w < ${WORKERS}; w++) {
        coroutine.start(async () => {
            try {
                for (let i = 0; i < ${ITERATIONS}; i++) {
                    const r = await fetch('http://127.0.0.1:' + port + '/test');
                    const body = await r.text();
                    if (r.status !== 200 || body !== 'ok')
                        throw new Error('unexpected response: ' + r.status + ' ' + JSON.stringify(body));
                }
            } catch (err) {
                console.error('FAILED: ' + (err && err.stack || err));
                process.exit(3);
            }
            if (--left === 0) {
                console.log('OK');
                process.exit(0);
            }
        });
    }
    setTimeout(() => {
        console.error('TIMEOUT left=' + left);
        process.exit(2);
    }, ${CHILD_WATCHDOG});
});
`;

function runChild() {
    return child_process.spawnSync(process.execPath, ['-e', CHILD_SOURCE], {
        encoding: 'utf8',
        timeout: CHILD_TIMEOUT,
        killSignal: 'SIGKILL',
        stdio: ['pipe', 'pipe', 'pipe']
    });
}

function childDetail(attempt, r) {
    return 'attempt ' + attempt + '/' + RUNS +
        ': status=' + r.status +
        ', signal=' + r.signal +
        ', error=' + (r.error ? r.error.code || r.error.message : 'none') +
        '\nstdout:\n' + (r.stdout || '') +
        '\nstderr:\n' + (r.stderr || '');
}

describe('async callback lifecycle', () => {
    it('keeps promise-mode sync completions alive across V8 lock handoffs', () => {
        // A single child usually catches the pre-fix race, but the trigger is a
        // scheduling window; repeat with fresh processes so a pre-fix build
        // fails reliably while a fixed build stays deterministic.
        for (var i = 0; i < RUNS; i++) {
            var r = runChild();
            var detail = childDetail(i + 1, r);

            assert.ok(!r.error, 'child did not finish (deadlock/timeout)' + detail);
            assert.ok(!r.signal, 'child crashed with signal ' + r.signal + detail);
            assert.strictEqual(r.status, 0, 'child exited with status ' + r.status + detail);
            assert.strictEqual((r.stdout || '').trim(), 'OK',
                'child did not complete the crypto workload' + detail);
        }
    });
});
