var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var coroutine = require('coroutine');

var v8 = require("v8");
var fs = require("fs");
var path = require("path");
var util = require("util");
var crypto = require("crypto");
var tmp = require('../_helpers/tmp');
var workerThreads = require("worker_threads");

var vmid = coroutine.vmid;

function unlink(pathname) {
    try {
        fs.unlink(pathname);
    } catch (e) { }
}

// The snapshots are tens of MB. Reading both into strings to compare them
// doubles that in the isolate and, on the 32-bit build, the run dies with
// std::bad_alloc by the time the full suite has grown the heap. Compare the
// files a chunk at a time; the result is the same, the peak is one chunk.
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

function roundTrip(s) {
    return util.format('%s', s);
}

function checkRoundTrip(s, label) {
    const out = roundTrip(s);
    assert.strictEqual(out.length, s.length, label + ': code units');
    assert.strictEqual(out, s, label + ': content');
    return out;
}

// Stronger check: the native round trip must produce exactly the same UTF-8
// bytes as Buffer's encoder.
function checkUtf8(s, label) {
    const out = roundTrip(s);
    assert.strictEqual(Buffer.byteLength(out, 'utf8'), Buffer.byteLength(s, 'utf8'),
        label + ': utf8 length');
    assert.ok(Buffer.from(out, 'utf8').equals(Buffer.from(s, 'utf8')),
        label + ': utf8 bytes');
}
function sameFileContent(a, b) {
    const chunk = 1024 * 1024;
    const first = fs.open(a, 'r');
    const second = fs.open(b, 'r');
    const firstBuf = Buffer.alloc(chunk);
    const secondBuf = Buffer.alloc(chunk);

    try {
        while (true) {
            const firstRead = first.read(firstBuf, 0, chunk, -1);
            const secondRead = second.read(secondBuf, 0, chunk, -1);

            if (firstRead.bytesRead !== secondRead.bytesRead)
                return false;

            if (firstRead.bytesRead === 0)
                return true;

            if (Buffer.compare(firstBuf.slice(0, firstRead.bytesRead),
                secondBuf.slice(0, secondRead.bytesRead)) !== 0)
                return false;
        }
    } finally {
        first.close();
        second.close();
    }
}

// A heap snapshot captures the whole isolate heap, so taking one in the main
// test-runner isolate allocates a graph whose size scales with every suite and
// module loaded so far. In the full suite that transient graph reaches
// hundreds of megabytes or more, which is enough to get the process killed on
// memory-constrained CI targets (the iOS simulator job). Run the snapshot
// operations in a fresh worker isolate instead: they still exercise the same
// v8 APIs on a small heap, and the isolate is torn down before the next case.
function runInIsolatedHeap(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    var source = [
        "const { parentPort } = require('worker_threads');",
        "try {",
        "  const fn = (" + fn.toString() + ");",
        "  const value = fn.apply(null, " + JSON.stringify(args) + ");",
        "  parentPort.postMessage({ ok: true, value: value === undefined ? null : value });",
        "} catch (e) {",
        "  parentPort.postMessage({ ok: false, error: String((e && e.message) || e) });",
        "}"
    ].join("\n");

    return new Promise(function (resolve, reject) {
        var worker = new workerThreads.Worker(source, { eval: true });
        var outcome = null;

        worker.on("message", function (message) {
            outcome = message;
        });
        worker.on("error", function (err) {
            reject(err);
        });
        worker.on("exit", function (code) {
            if (code !== 0) {
                reject(new Error("snapshot worker exited with code " + code));
                return;
            }
            if (!outcome || !outcome.ok) {
                reject(new Error((outcome && outcome.error) || "snapshot worker failed"));
                return;
            }
            resolve(outcome.value);
        });
    });
}

describe("v8", () => {
    var snapshot = tmp.path('v8-test-' + vmid);
    var snapshot1 = tmp.path('v8-test1-' + vmid);
    var snapshot2 = tmp.path('v8-test2-' + vmid);

    after(() => {
        unlink(snapshot);
        unlink(snapshot1);
        unlink(snapshot2);
    });

    it("take snapshot & dispose", async () => {
        var ok = await runInIsolatedHeap(function () {
            var v8 = require("v8");
            var ss = v8.takeSnapshot();
            return !!ss;
        });
        assert.strictEqual(ok, true);
    });

    it("crash when double take", async () => {
        var ok = await runInIsolatedHeap(function () {
            var v8 = require("v8");
            v8.takeSnapshot();
            v8.takeSnapshot();
            return true;
        });
        assert.strictEqual(ok, true);
    });

    it("serialize", async () => {
        await runInIsolatedHeap(function (file, file1, file2) {
            var v8 = require("v8");
            v8.saveSnapshot(file);

            var ss = v8.loadSnapshot(file);
            ss.save(file1);

            ss = v8.loadSnapshot(file1);
            ss.save(file2);
        }, snapshot, snapshot1, snapshot2);

        assert.equal(sameFileContent(snapshot1, snapshot2), true);
    });

    it("diff", async () => {
        var change = await runInIsolatedHeap(function (file) {
            var v8 = require("v8");
            var ss = v8.loadSnapshot(file);
            var ss1 = v8.loadSnapshot(file);
            return ss.diff(ss1).change;
        }, snapshot);

        assert.deepEqual(change, {
            "size_bytes": 0,
            "size": "0 bytes",
            "freed_nodes": 0,
            "allocated_nodes": 0,
            "details": []
        });
    });

    it("rejects a snapshot with malformed counts or an out-of-bounds edge target", () => {
        // 5 * (-858993459) wraps to 1 in int32, matching a one-element nodes
        // array; the negative count used to slip past the size check.
        var bad = tmp.path('v8-bad-snapshot-' + vmid);
        var meta = {
            node_fields: ["type", "name", "id", "self_size", "edge_count"],
            node_types: [["hidden", "array", "string", "object", "code",
                "closure", "regexp", "number", "native", "synthetic",
                "concatenated string", "sliced string"]],
            edge_fields: ["type", "name_or_index", "to_node"],
            edge_types: [["context", "element", "property", "internal",
                "hidden", "shortcut", "weak"]]
        };
        try {
            fs.writeFile(bad, JSON.stringify({
                snapshot: { node_count: -858993459, edge_count: 0, meta: meta },
                nodes: [1],
                edges: [],
                strings: [""]
            }));
            assert.throws(() => v8.loadSnapshot(bad),
                { message: /Invalid input data/ });

            // The old bound compared the edge target against edges.size()
            // instead of nodes.size(), so 5 passed with 6 edge entries and
            // read nodes[7] out of bounds.
            fs.writeFile(bad, JSON.stringify({
                snapshot: { node_count: 1, edge_count: 2, meta: meta },
                nodes: [0, 0, 1, 0, 1],
                edges: [0, 0, 5, 0, 0, 0],
                strings: [""]
            }));
            assert.throws(() => v8.loadSnapshot(bad),
                { message: /Invalid input data/ });
        } finally {
            unlink(bad);
        }
    });

    it("getHeapCodeStatistics", () => {
        var hcs = v8.getHeapCodeStatistics();

        assert.property(hcs, "code_and_metadata_size");
        assert.property(hcs, "bytecode_and_metadata_size");
        assert.property(hcs, "external_script_source_size");
    });

    it("getHeapSpaceStatistics", () => {
        var hss = v8.getHeapSpaceStatistics();

        assert.property(hss[0], "space_name");
        assert.property(hss[0], "space_size");
        assert.property(hss[0], "space_used_size");
        assert.property(hss[0], "space_available_size");
        assert.property(hss[0], "physical_space_size");
    });

    it("getHeapStatistics", () => {
        var hs = v8.getHeapStatistics();

        assert.property(hs, "total_heap_size");
        assert.property(hs, "total_heap_size_executable");
        assert.property(hs, "total_physical_size");
        assert.property(hs, "total_available_size");
        assert.property(hs, "used_heap_size");
        assert.property(hs, "heap_size_limit");
        assert.property(hs, "malloced_memory");
        assert.property(hs, "external_memory");
        assert.property(hs, "peak_malloced_memory");
        assert.property(hs, "number_of_native_contexts");
        assert.property(hs, "number_of_detached_contexts");
    });

    describe("serialize/deserialize", () => {
        it("serialize primitives", () => {
            assert.strictEqual(v8.deserialize(v8.serialize(undefined)), undefined);
            assert.strictEqual(v8.deserialize(v8.serialize(null)), null);
            assert.strictEqual(v8.deserialize(v8.serialize(true)), true);
            assert.strictEqual(v8.deserialize(v8.serialize(false)), false);
            assert.strictEqual(v8.deserialize(v8.serialize('')), '');
            assert.strictEqual(v8.deserialize(v8.serialize('hello')), 'hello');
            assert.strictEqual(v8.deserialize(v8.serialize(42)), 42);
            assert.strictEqual(v8.deserialize(v8.serialize(-3.14)), -3.14);
            assert.strictEqual(v8.deserialize(v8.serialize(Infinity)), Infinity);
            assert.ok(Number.isNaN(v8.deserialize(v8.serialize(NaN))));
            assert.ok(Object.is(v8.deserialize(v8.serialize(-0)), -0));
        });

        it("serialize BigInt", () => {
            assert.strictEqual(v8.deserialize(v8.serialize(0n)), 0n);
            assert.strictEqual(v8.deserialize(v8.serialize(9007199254740993n)), 9007199254740993n);
            assert.strictEqual(v8.deserialize(v8.serialize(-9007199254740993n)), -9007199254740993n);
        });

        it("serialize objects", () => {
            const obj = { a: 1, b: 'hello', c: true };
            assert.deepStrictEqual(v8.deserialize(v8.serialize(obj)), obj);

            const nested = { a: { b: { c: 1 } } };
            assert.deepStrictEqual(v8.deserialize(v8.serialize(nested)), nested);
        });

        it("serialize arrays", () => {
            const arr = [1, 2, 3, 'hello', true, null];
            assert.deepStrictEqual(v8.deserialize(v8.serialize(arr)), arr);
        });

        it("serialize Date", () => {
            const date = new Date('2025-12-21T00:00:00Z');
            const result = v8.deserialize(v8.serialize(date));
            assert.ok(result instanceof Date);
            assert.strictEqual(result.getTime(), date.getTime());
        });

        it("serialize RegExp", () => {
            const regex = /foo/gim;
            const result = v8.deserialize(v8.serialize(regex));
            assert.ok(result instanceof RegExp);
            assert.strictEqual(result.source, regex.source);
            assert.strictEqual(result.flags, regex.flags);
        });

        it("serialize Map", () => {
            const map = new Map([['a', 1], ['b', 2]]);
            const result = v8.deserialize(v8.serialize(map));
            assert.ok(result instanceof Map);
            assert.strictEqual(result.get('a'), 1);
            assert.strictEqual(result.get('b'), 2);
        });

        it("serialize Set", () => {
            const set = new Set([1, 2, 3]);
            const result = v8.deserialize(v8.serialize(set));
            assert.ok(result instanceof Set);
            assert.ok(result.has(1));
            assert.ok(result.has(2));
            assert.strictEqual(result.size, 3);
        });

        it("serialize TypedArrays", () => {
            const uint8 = new Uint8Array([1, 2, 3, 255]);
            const result1 = v8.deserialize(v8.serialize(uint8));
            assert.ok(result1 instanceof Uint8Array);
            assert.deepStrictEqual([...result1], [...uint8]);

            const int32 = new Int32Array([-2147483648, 0, 2147483647]);
            const result2 = v8.deserialize(v8.serialize(int32));
            assert.ok(result2 instanceof Int32Array);
            assert.deepStrictEqual([...result2], [...int32]);

            const float64 = new Float64Array([Math.PI, Math.E]);
            const result3 = v8.deserialize(v8.serialize(float64));
            assert.ok(result3 instanceof Float64Array);
            assert.deepStrictEqual([...result3], [...float64]);

            const bigint64 = new BigInt64Array([0n, 9223372036854775807n]);
            const result4 = v8.deserialize(v8.serialize(bigint64));
            assert.ok(result4 instanceof BigInt64Array);
            assert.deepStrictEqual([...result4], [...bigint64]);
        });

        it("serialize ArrayBuffer", () => {
            const buffer = new ArrayBuffer(8);
            new Uint8Array(buffer).set([1, 2, 3, 4, 5, 6, 7, 8]);
            const result = v8.deserialize(v8.serialize(buffer));
            assert.ok(result instanceof ArrayBuffer);
            assert.strictEqual(result.byteLength, 8);
            assert.deepStrictEqual([...new Uint8Array(result)], [1, 2, 3, 4, 5, 6, 7, 8]);
        });

        it("serialize circular references", () => {
            const obj = { name: 'test' };
            obj.self = obj;
            const result = v8.deserialize(v8.serialize(obj));
            assert.strictEqual(result.name, 'test');
            assert.strictEqual(result.self, result);
        });

        it("serialize shared references", () => {
            const shared = { value: 42 };
            const obj = { a: shared, b: shared };
            const result = v8.deserialize(v8.serialize(obj));
            assert.strictEqual(result.a.value, 42);
            assert.strictEqual(result.a, result.b);
        });

        it("serialize Error objects", () => {
            const err = new Error('test message');
            const result = v8.deserialize(v8.serialize(err));
            assert.ok(result instanceof Error);
            assert.strictEqual(result.message, 'test message');

            const typeErr = new TypeError('type error');
            const result2 = v8.deserialize(v8.serialize(typeErr));
            assert.ok(result2 instanceof TypeError);
            assert.strictEqual(result2.message, 'type error');
        });

        it("serialize returns Buffer", () => {
            const buf = v8.serialize({ test: 1 });
            assert.ok(Buffer.isBuffer(buf));
        });

        it("throw for non-serializable values", () => {
            assert.throws(() => v8.serialize(() => {}), { message: '() => {} could not be cloned.' });
            assert.throws(() => v8.serialize(Symbol('test')), { message: 'Symbol(test) could not be cloned.' });
            assert.throws(() => v8.serialize(new WeakMap()), { message: '#<WeakMap> could not be cloned.' });
            assert.throws(() => v8.serialize(new WeakSet()), { message: '#<WeakSet> could not be cloned.' });
        });
    });

    describe("regressions", () => {
        it("not hangup", () => {
            for (var i = 0; i < 100; i++)
                coroutine.sleep(1);
        });

        it('local variable error', () => {
            function find(data) {
                var rs = {
                    billmoney: 0
                };

                if (rs.billmoney)
                    return rs.billmoney;

                rs.billmoney = data * 0.1;
                return 0;
            }

            assert.equal(find(99), 0);
            assert.equal(find(99), 0);
            assert.equal(find(99), 0);
        });

        it('toLocaleDateString', () => {
            new Date().toLocaleDateString();
        });

        // The fixed-notation branch of Number.prototype.toPrecision calls
        // SimpleStringBuilder::AddPadding('0', count), and count can be negative
        // when the significand is longer than the integer part: 1.5 with p = 3
        // gives decimal_point = 1, decimal_rep_length = 3, so count = -2.
        // The helper is documented to add nothing for a non-positive count, but it
        // used to hand the count to std::fill_n. libstdc++ 9 - the aarch64 cross
        // toolchain - computes the end iterator as `__first + __n` in its char
        // specialization, so the negative count becomes a huge size_t length for
        // memset and the process dies with SIGSEGV on linux/arm64.
        // Crash condition: the result matches /^-?[1-9]\d*\.\d+$/ (fixed notation,
        // fraction digits, non-zero integer part).
        it('toPrecision fixed notation with fraction digits', () => {
            var cases = [
                // fixed notation with fraction digits: the crashing shape
                [1, 2, '1.0'],
                [1.5, 3, '1.50'],
                [42.5, 3, '42.5'],
                [46327, 6, '46327.0'],
                [100.5, 5, '100.50'],
                [1234.5678, 9, '1234.56780'],
                [10, 3, '10.0'],
                [0.9999, 2, '1.0'],
                [-42.5, 3, '-42.5'],
                // fixed notation without fraction digits: no padding
                [1, 1, '1'],
                [46327, 5, '46327'],
                [9.99, 2, '10'],
                [42.5, 2, '43'],
                // zero integer part / exponential notation
                [0.5, 3, '0.500'],
                [0.000123, 21, '0.000123000000000000008198'],
                [1e21, 3, '1.00e+21'],
            ];

            for (var i = 0; i < cases.length; i++) {
                var value = cases[i][0];
                var precision = cases[i][1];
                assert.equal(value.toPrecision(precision), cases[i][2],
                    value + '.toPrecision(' + precision + ')');
            }
        });

        it('snapshot', () => {
            assert.isTrue(util.buildInfo().vender['v8-snapshot']);
        });

        it('for (var n in {}) {}', () => {
            for (var n in {}) { }
        });
    });

    describe("Atomics.wait timeout", () => {
        // fibjs used to pass V8's microsecond TimeDelta straight to exlib's
        // millisecond wait API (vender/v8/patch/src/base/platform/condition-variable.cc),
        // so every Atomics.wait timeout was 1000x longer: 50ms became ~50s.
        //
        // The upper bound is deliberately far above a real 50ms wait (slow and
        // emulated CI can jitter) but far below the broken 1000x value, so this locks
        // the unit conversion without pinning scheduler precision.
        it('honours the millisecond timeout', () => {
            const timeout = 50;
            const ta = new Int32Array(new SharedArrayBuffer(4));

            const started = Date.now();
            const result = Atomics.wait(ta, 0, 0, timeout);
            const elapsed = Date.now() - started;

            assert.strictEqual(result, 'timed-out');
            assert.ok(elapsed >= timeout - 10,
                `woke up too early: ${elapsed}ms for ${timeout}ms`);
            assert.ok(elapsed < 3000,
                `timeout scaled by ~1000x: ${elapsed}ms for ${timeout}ms`);
        });

        it('returns immediately when the value does not match', () => {
            const ta = new Int32Array(new SharedArrayBuffer(4));
            ta[0] = 1;

            const started = Date.now();
            const result = Atomics.wait(ta, 0, 0, 10000);
            const elapsed = Date.now() - started;

            assert.strictEqual(result, 'not-equal');
            assert.ok(elapsed < 1000, `not-equal path blocked: ${elapsed}ms`);
        });
    });

    // Native string conversion regression coverage. fibjs/src/base/string.cpp
    // converts between v8::String and exlib::string through several size- and
    // encoding-dependent fast paths; util.format('%s', s) is the most direct
    // native round trip and the sizes below cross every branch on at least one
    // side.
    describe('string conversion: ASCII one-byte paths', () => {
        const sizes = [0, 1, 8, 15, 16, 17, 32, 63, 64, 65, 128, 512, 1023, 1024, 1025, 4096, 70000];

        it('round trips across the 16/64/1024 size boundaries', () => {
            for (const n of sizes)
                checkUtf8('a'.repeat(n), 'ascii ' + n);
        });

        it('reads back external one-byte resources fibjs created', () => {
            // NewString switches to ExternalOneByte at 1024 bytes; feeding the
            // result back makes ToString take the ExtString::str() branch.
            for (const n of [1024, 4096, 70000]) {
                const ext = checkRoundTrip('a'.repeat(n), 'ascii external create ' + n);
                checkRoundTrip(ext, 'ascii external read ' + n);
            }
        });
    });

    describe('string conversion: Latin-1 one-byte paths', () => {
        it('round trips short and long Latin-1 without replacement', () => {
            for (const n of [1, 8, 16, 32, 63, 64, 65, 300, 4096, 65536]) {
                const s = '\u00e9'.repeat(n);
                const out = roundTrip(s);
                assert.strictEqual(out.length, n, 'latin1 ' + n + ': code units');
                assert.strictEqual(out, s, 'latin1 ' + n + ': content');
                assert.strictEqual(out.charCodeAt(0), 0xe9, 'latin1 ' + n + ': code unit');
                assert.strictEqual(out.indexOf('\ufffd'), -1, 'latin1 ' + n + ': no replacement');
                assert.strictEqual(Buffer.byteLength(out, 'utf8'), n * 2,
                    'latin1 ' + n + ': one code unit becomes two utf8 bytes');
            }
        });

        it('round trips mixed ASCII and Latin-1', () => {
            for (const n of [10, 64, 512])
                checkUtf8('a\u00e9\u00ffb'.repeat(n), 'mixed latin1 ' + n);
        });

        it('keeps raw Latin-1 bytes from Buffer.toString("latin1")', () => {
            // NewStringOneByte marks >= 1024-byte buffers as latin1 external
            // resources; ToString must expand them back to UTF-8 instead of
            // treating the bytes as UTF-8 and emitting U+FFFD.
            for (const n of [16, 64, 1024, 4096]) {
                const s = Buffer.alloc(n, 0xff).toString('latin1');
                assert.strictEqual(s.length, n, 'buffer latin1 ' + n + ': length');
                assert.strictEqual(s.charCodeAt(0), 0xff, 'buffer latin1 ' + n + ': code unit');
                const out = checkRoundTrip(s, 'buffer latin1 ' + n);
                assert.strictEqual(out.charCodeAt(0), 0xff, 'buffer latin1 ' + n + ': value');
                assert.strictEqual(out.indexOf('\ufffd'), -1, 'buffer latin1 ' + n + ': no replacement');
                assert.strictEqual(Buffer.byteLength(out, 'utf8'), n * 2,
                    'buffer latin1 ' + n + ': utf8 length');
            }
        });
    });

    describe('string conversion: two-byte UTF-8 paths', () => {
        it('round trips BMP text on both ToString branches', () => {
            for (const n of [1, 4, 8, 16, 32, 63, 64, 65, 128, 512, 2048, 20480])
                checkUtf8('中文'.repeat(n), 'cjk ' + n);
        });

        it('round trips Latin-1 code points held in a two-byte string', () => {
            // U+0100 forces V8 to keep the whole string two-byte; the é/ÿ code
            // units must still become two-byte UTF-8 sequences.
            for (const n of [4, 2000])
                checkUtf8('\u0100a\u00e9\u00ff'.repeat(n), 'two-byte latin1 ' + n);
        });

        it('round trips valid surrogate pairs', () => {
            for (const n of [1, 4, 32, 1000])
                checkUtf8('😀'.repeat(n), 'emoji ' + n);
        });

        it('round trips mixed scripts', () => {
            const mixed = 'aé中😀Ā';
            for (const n of [1, 10, 100, 2000])
                checkUtf8(mixed.repeat(n), 'mixed ' + n);
        });

        it('reads back external two-byte resources fibjs created', () => {
            for (const n of [512, 2048]) {
                const ext = checkRoundTrip('中文'.repeat(n), 'cjk external create ' + n);
                checkUtf8(ext, 'cjk external read ' + n);
            }
        });

        it('crosses the 8M-code-unit exact-length branch', () => {
            // Above 8M UTF-16 code units ToString stops using the 3x buffer and
            // switches to validate_utf16 + utf8_length_from_utf16. About 68 ms
            // and 82 MB peak on an M2.
            const n = (8 << 20) + 1;
            checkRoundTrip('中'.repeat(n), 'cjk 8M+1');
        });
    });

    describe('string conversion: byte-length boundaries', () => {
        // A non-ASCII string with exactly `n` UTF-8 bytes (n >= 3).
        function nonAsciiBytes(n) {
            const cjk = Math.floor(n / 3);
            return 'a'.repeat(n - cjk * 3) + '中'.repeat(cjk);
        }

        it('crosses the 16/17-byte and 1024-byte NewString branches', () => {
            for (const n of [3, 6, 12, 15, 16, 17, 24, 48, 63, 64, 65, 96, 512, 1023, 1024, 1025]) {
                const s = nonAsciiBytes(n);
                assert.strictEqual(Buffer.byteLength(s, 'utf8'), n, 'fixture ' + n);
                checkUtf8(s, 'utf8 bytes ' + n);
            }
        });
    });

    describe('string conversion: embedded NUL', () => {
        it('preserves NUL code units instead of stopping at them', () => {
            for (const n of [1, 16, 64, 300, 4000])
                checkRoundTrip('a\0b'.repeat(n), 'nul ' + n);
        });
    });

    describe('string conversion: invalid Unicode', { skip: !isFibjs }, () => {
        it('replaces each lone surrogate with one U+FFFD', () => {
            for (const [s, lone] of [
                ['a\ud800b', 1],
                ['\ud800', 1],
                ['\udc00', 1],
                ['a\ud800b'.repeat(6), 6], // 18 units, two-byte short branch
                ['a\ud800b'.repeat(21), 21], // 63 units, still the short branch
                ['a\ud800b'.repeat(22), 22], // 66 units, WriteV2 branch
                ['a\ud800b'.repeat(400), 400] // 1200 units, WriteV2 branch
            ]) {
                const expected = Buffer.from(s, 'utf8').toString('utf8');
                const out = roundTrip(s);
                assert.strictEqual(out, expected, 'lone surrogate content');
                assert.strictEqual(out.length, s.length, 'lone surrogate length');
                assert.strictEqual(out.match(/\ufffd/g).length, lone,
                    'lone surrogate replacement count');
            }
        });

        it('keeps valid surrogate pairs intact', () => {
            const s = 'a😀b'.repeat(500);
            const out = roundTrip(s);
            assert.strictEqual(out, s);
            assert.strictEqual(out.indexOf('\ufffd'), -1, 'valid pairs are not replaced');
        });
    });

    describe('string conversion: argument coercion', { skip: !isFibjs }, () => {
        it('accepts a String object', () => {
            assert.strictEqual(path.posix.normalize(new String('a/./中é.txt')), 'a/中é.txt');
            assert.strictEqual(path.posix.basename(new String('/a/中é.txt')), '中é.txt');
        });

        it('accepts an object with its own toString', () => {
            // GetArgumentValue's second pass looks the method up with
            // Isolate::NewStringLiteral("toString") and then converts the returned
            // string back through ToString.
            assert.strictEqual(path.posix.normalize({ toString() { return 'a/./中é.txt'; } }),
                'a/中é.txt');
            assert.strictEqual(path.posix.basename({ toString() { return '/a/中é.txt'; } }),
                '中é.txt');
        });
    });

    describe('string conversion: generated record property names', () => {
        const keys = ['root', 'dir', 'base', 'ext', 'name'];

        it('path.parse/format round trips ASCII, Latin-1, CJK and emoji records', () => {
            // to_value emits Isolate::NewStringLiteral(...) for these names; the
            // record values keep going through NewString.
            for (const p of ['/a/b.txt', '/a/é.txt', '/目录/文件.txt', '/a/中é😀.txt']) {
                const parsed = path.posix.parse(p);
                assert.deepStrictEqual(Object.keys(parsed), keys, 'keys for ' + p);
                assert.strictEqual(path.posix.format(parsed), p, 'format for ' + p);
                assert.strictEqual(JSON.parse(JSON.stringify(parsed)).base, parsed.base,
                    'json for ' + p);
            }
        });

        it('path.win32.parse/format round trips a drive record', () => {
            const p = 'C:\\a\\b.txt';
            const parsed = path.win32.parse(p);
            assert.deepStrictEqual(Object.keys(parsed), keys);
            assert.strictEqual(path.win32.format(parsed), p);
        });
    });

    describe('string conversion: UTF-8 byte equality', () => {
        it('hashes string arguments like their UTF-8 bytes', () => {
            const hash = (v) => crypto.createHash('sha256').update(v).digest('hex');
            for (const s of [
                'a'.repeat(4096),
                'é'.repeat(4096),
                '中文'.repeat(2048),
                'aé中😀'.repeat(1000)
            ])
                assert.strictEqual(hash(s), hash(Buffer.from(s, 'utf8')), 'sha256 ' + s.length);
        });
    });
});
