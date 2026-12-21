// D1 regression: a terminated worker must release its V8 heap.
//
// D1 is default-on (FIBJS_DISPOSE_WORKER_ISOLATE=0 opts out); the child pins
// the flag explicitly so the assertion also holds when the surrounding suite
// runs with the opt-out. The suite measures RSS, so its margins are generous
// and it is registered last in index.js to keep the memory samples isolated.
// Run manually with:
//
//   fibjs --test test/worker_threads/isolate_recycle_test.js
const { describe, it } = require('node:test');
const assert = require('assert');
const child_process = require('child_process');
const coroutine = require('coroutine');

const MB = 1024 * 1024;
const PAYLOAD_MB = 64;
// PACKED_DOUBLE_ELEMENTS: 1<<19 slots * 8 bytes = 4MB per array.
const CHUNKS = PAYLOAD_MB / 4;
const CHUNK_LEN = 1 << 19;

// Keep the child's main isolate free of extra state: only the worker under
// test, its payload and the three RSS samples.  The payload deliberately lives
// in the V8 heap: Buffer backing stores are external and jemalloc keeps their
// pages in RSS even after free (verified in the main isolate), so a Buffer
// payload cannot distinguish "isolate disposed" from "allocator keeps pages".
const CHILD_SOURCE = [
    "const { Worker } = require('worker_threads');",
    'const before = process.memoryUsage().rss;',
    'const worker = new Worker([',
    "  'const { parentPort } = require(\"worker_threads\");',",
    "  'const chunks = [];',",
    `  'for (let i = 0; i < ${CHUNKS}; i++) chunks.push(new Array(${CHUNK_LEN}).fill(1.5 + i));',`,
    "  'chunks[0][0] = 1;',",
    "  'parentPort.postMessage(\"ready\");',",
    "  'while (true) {}'",
    "].join('\\n'), { eval: true });",
    'let peak = 0;',
    "worker.once('error', function () { process.exit(3); });",
    "worker.once('message', function (message) {",
    "  if (message !== 'ready') return;",
    '  peak = process.memoryUsage().rss;',
    '  worker.terminate().then(function () {',
    '    setTimeout(function () {',
    '      const after = process.memoryUsage().rss;',
    '      console.log(JSON.stringify({ before: before, peak: peak, after: after }));',
    '      process.exit(0);',
    '    }, 500);',
    '  });',
    '});'
].join('\n');

// Repeated create/terminate in one process: this is the shape of the CI
// windows ia32 failure (address space / V8 heap exhaustion after ~150 worker
// lifetimes). Without disposal RSS grows by roughly the per-isolate footprint
// (~20MB even with an 8MB payload); with D1 the same run stays far below the
// bound below.
const CHURN_WORKERS = 30;
const CHURN_MB = 8;
const CHURN_CHUNKS = CHURN_MB / 4;

const CHURN_SOURCE = [
    "const { Worker } = require('worker_threads');",
    'const N = ' + CHURN_WORKERS + ';',
    'const chunks = ' + CHURN_CHUNKS + ';',
    'const before = process.memoryUsage().rss;',
    'let peak = before;',
    'const body = [',
    "  'const { parentPort } = require(\"worker_threads\");',",
    "  'const data = [];',",
    "  'for (let i = 0; i < ' + chunks + '; i++) data.push(new Array(1 << 19).fill(1.5 + i));',",
    "  'parentPort.postMessage(\"ready\");',",
    "  'while (true) {}'",
    "].join('\\n');",
    'function once(w) {',
    '  return new Promise(function (resolve, reject) {',
    "    w.once('message', resolve);",
    "    w.once('error', reject);",
    '  });',
    '}',
    '(async function () {',
    '  for (let i = 0; i < N; i++) {',
    '    const w = new Worker(body, { eval: true });',
    '    await once(w);',
    '    const rss = process.memoryUsage().rss;',
    '    if (rss > peak) peak = rss;',
    '    const code = await w.terminate();',
    '    if (code !== 1) throw new Error("unexpected terminate code: " + code);',
    '  }',
    '  console.log(JSON.stringify({',
    '    workers: N, before: before, peak: peak, after: process.memoryUsage().rss',
    '  }));',
    '  process.exit(0);',
    '})().catch(function (e) {',
    '  console.error(e && e.stack ? e.stack : e);',
    '  process.exit(4);',
    '});'
].join('\n');

// P1 regression: at script end the worker's only remaining handle is an
// unref()ed interval.  .unref() removes it from liveness but NOT from the
// activity registry; teardown must still cancel it (activity -> 0) so V8 can
// be disposed.  A retained heap here means the timer was leaked as active.
const UNREF_TIMER_MB = 32;
const UNREF_TIMER_CHUNKS = UNREF_TIMER_MB / 4;

const UNREF_TIMER_SOURCE = [
    "const { Worker } = require('worker_threads');",
    "const coroutine = require('coroutine');",
    'const before = process.memoryUsage().rss;',
    'let peak = before;',
    'const w = new Worker([',
    "  'const { parentPort } = require(\"worker_threads\");',",
    "  'const coroutine = require(\"coroutine\");',",
    "  'const timers = require(\"timers\");',",
    "  'const data = [];',",
    `  'for (let i = 0; i < ${UNREF_TIMER_CHUNKS}; i++) data.push(new Array(1 << 19).fill(1.5 + i));',`,
    "  'const t = timers.setInterval(function () {}, 1000);',",
    "  't.unref();',",
    "  'parentPort.postMessage(\"ready\");',",
    "  'coroutine.sleep(200);',",
    "  '// return: only the unref()ed interval remains'",
    "].join('\\n'), { eval: true });",
    "w.once('error', function (e) { console.error(e); process.exit(3); });",
    "w.once('message', function () { peak = process.memoryUsage().rss; });",
    "w.once('exit', function () {",
    '  setTimeout(function () {',
    '    console.log(JSON.stringify({',
    '      before: before, peak: peak, after: process.memoryUsage().rss',
    '    }));',
    '    process.exit(0);',
    '  }, 300);',
    '});'
].join('\n');

// The three memory cases below can only assert on a payload they can observe.
// The qemu-user cross-arch CI jobs report rss = 0 from process.memoryUsage()
// (arm64: before=0 peak=0 at isolate_recycle_test.js:147), so on those hosts the
// sample says nothing about the isolate; skip instead of reporting a false
// regression. The parent and the children use the same binary, so probing once
// is enough.
const RSS_REPORTED = (function () {
    try {
        return process.memoryUsage().rss > 0;
    } catch (e) {
        return false;
    }
})();

const RSS_ONLY = RSS_REPORTED ? {} : {
    skip: 'process.memoryUsage().rss is not reported on this platform'
};

// A child that cannot report rss still has to skip rather than fail: the
// sample is parsed before the assertion, so the values are available here.
function unobserved(ctx, sample) {
    if (sample.before > 0 && sample.peak > 0)
        return false;
    ctx.skip('process.memoryUsage().rss was not reported: before=' +
        sample.before + ' peak=' + sample.peak);
    return true;
}

describe('worker isolate recycling (D1)', () => {
    it('releases the V8 heap after terminate', RSS_ONLY, (ctx) => {
        const out = child_process.execFileSync(process.execPath, ['-e', CHILD_SOURCE], {
            env: Object.assign({}, process.env, {
                FIBJS_DISPOSE_WORKER_ISOLATE: '1'
            }),
            stdio: ['ignore', 'pipe', 'pipe']
        }).toString();

        const lines = out.trim().split('\n');
        const sample = JSON.parse(lines[lines.length - 1]);
        if (unobserved(ctx, sample))
            return;

        assert.ok(sample.peak - sample.before >= (PAYLOAD_MB / 2) * MB,
            `worker payload was not observed: before=${sample.before} peak=${sample.peak}`);
        assert.ok(sample.after - sample.before < 32 * MB,
            `worker heap was retained after terminate: before=${sample.before} ` +
            `peak=${sample.peak} after=${sample.after}`);
    });

    it('cancels an unref()ed activity so the V8 heap is released', RSS_ONLY, (ctx) => {
        const out = child_process.execFileSync(process.execPath, ['-e', UNREF_TIMER_SOURCE], {
            env: Object.assign({}, process.env, {
                FIBJS_DISPOSE_WORKER_ISOLATE: '1'
            }),
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 120000
        }).toString();

        const lines = out.trim().split('\n');
        const sample = JSON.parse(lines[lines.length - 1]);
        if (unobserved(ctx, sample))
            return;

        assert.ok(sample.peak - sample.before >= (UNREF_TIMER_MB / 2) * MB,
            `worker payload was not observed: before=${sample.before} peak=${sample.peak}`);
        assert.ok(sample.after - sample.before < 16 * MB,
            `unref()ed activity kept the heap alive: before=${sample.before} ` +
            `peak=${sample.peak} after=${sample.after}`);
    });

    it('keeps RSS bounded across repeated worker lifetimes', RSS_ONLY, (ctx) => {
        const out = child_process.execFileSync(process.execPath, ['-e', CHURN_SOURCE], {
            env: Object.assign({}, process.env, {
                FIBJS_DISPOSE_WORKER_ISOLATE: '1'
            }),
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 120000
        }).toString();

        const lines = out.trim().split('\n');
        const sample = JSON.parse(lines[lines.length - 1]);
        if (unobserved(ctx, sample))
            return;

        assert.strictEqual(sample.workers, CHURN_WORKERS);
        assert.ok(sample.peak - sample.before >= CHURN_MB * MB,
            `worker payload was not observed: before=${sample.before} peak=${sample.peak}`);
        // Without D1 this is ~20MB per worker (~600MB for 30); the bound is
        // deliberately loose so allocator retention on other platforms passes.
        assert.ok(sample.after - sample.before < 256 * MB,
            `RSS grew across worker lifetimes: before=${sample.before} ` +
            `peak=${sample.peak} after=${sample.after}`);
    });

    // The addon guard: per-isolate NAPI cleanup is not implemented, so a worker
    // that loaded an addon keeps its V8 isolate (the safe fallback) instead of
    // disposing it under the addon. The worker itself must still run and exit.
    it('keeps the isolate of a worker that loaded a NAPI addon', (ctx, done) => {
        const path = require('path');
        const fs = require('fs');
        const { Worker, getWorkers } = require('worker_threads');

        const addon = path.join(path.dirname(process.execPath), '1_hello_world.node');
        assert.ok(fs.existsSync(addon), 'the test addon must be part of the build: ' + addon);

        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'const m = { exports: {} };',
            'process.dlopen(m, ' + JSON.stringify(addon) + ');',
            'parentPort.postMessage(m.exports.hello());',
            '// return: the isolate goes idle and the addon fallback keeps V8'
        ].join('\n'), { eval: true });

        let message = null;

        worker.once('error', done);
        worker.once('message', (value) => {
            message = value;
        });
        worker.once('exit', (code) => {
            let failure;
            try {
                assert.strictEqual(message, 'world');
                assert.strictEqual(code, 0);
            } catch (err) {
                failure = err;
            }

            // The teardown runs after the exit event. With disposal enabled the
            // addon gate refuses to release V8 and keeps the record, which has
            // to name the reason: that is what the parent needs instead of
            // re-running with the trace switch.
            if (process.env.FIBJS_DISPOSE_WORKER_ISOLATE !== '0') {
                let info = null;
                const deadline = Date.now() + 5000;

                while (Date.now() < deadline) {
                    info = getWorkers().find((item) => item.threadId === worker.threadId);
                    if (info && info.disposeBlocked === 'addon')
                        break;
                    coroutine.sleep(20);
                }

                try {
                    assert.ok(info, 'an addon worker stays in the snapshot');
                    assert.strictEqual(info.disposeBlocked, 'addon');
                } catch (err) {
                    failure = failure || err;
                }
            }

            done(failure);
        });
    });

    // FIBJS_DISPOSE_WORKER_ISOLATE=0 is the escape hatch that keeps every
    // worker's V8 isolate (the pre-D1 behavior). It has to stay functional:
    // the worker runs, exits, and the process itself still exits.
    it('runs workers with the disposal opt-out', () => {
        const run = (value) => child_process.execFileSync(process.execPath, ['-e', [
            "const { Worker } = require('worker_threads');",
            "const w = new Worker('require(\"worker_threads\").parentPort.postMessage(\"ok\")', { eval: true });",
            "w.once('message', (m) => console.log('MSG:' + m));",
            "w.once('exit', (code) => console.log('EXIT:' + code));"
        ].join('\n')], {
            env: Object.assign({}, process.env, {
                FIBJS_DISPOSE_WORKER_ISOLATE: value
            }),
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 30000
        }).toString();

        // The switch is parsed as a boolean, not by its first character: the
        // documented words have to mean what they say ('false' used to enable
        // disposal because only '0' counted as off).
        ['0', 'false', 'off', 'no'].forEach((value) => {
            const out = run(value);
            assert.match(out, /MSG:ok/);
            assert.match(out, /EXIT:0/);
        });
    });

    it('parses single-character boolean flags', () => {
        const run = (extraEnv) => child_process.spawnSync(process.execPath, ['-e', [
            "const { Worker } = require('worker_threads');",
            "const w = new Worker('1 + 1', { eval: true });",
            "w.once('exit', (code) => console.log('EXIT:' + code));"
        ].join('\n')], {
            env: Object.assign({}, process.env, extraEnv),
            encoding: 'utf8',
            timeout: 30000
        });

        const traced = run({ FIBJS_ISOLATE_TRACE: '1' });
        assert.equal(traced.status, 0, traced.stderr);
        assert.match(traced.stdout, /EXIT:0/);
        assert.match(traced.stderr, /\[isolate\] begin_stop/,
            'FIBJS_ISOLATE_TRACE=1 must enable tracing');
        assert.match(traced.stderr, /dispose v8/);

        const kept = run({
            FIBJS_ISOLATE_TRACE: 'true',
            FIBJS_DISPOSE_WORKER_ISOLATE: '0'
        });
        assert.equal(kept.status, 0, kept.stderr);
        assert.match(kept.stdout, /EXIT:0/);
        assert.doesNotMatch(kept.stderr, /dispose v8/,
            'FIBJS_DISPOSE_WORKER_ISOLATE=0 must disable worker isolate disposal');
    });
});
