// Random value APIs: randomInt, randomBytes, randomFillSync, randomUUID.
const { describe, it } = require('node:test');
const {
    assert,
    crypto,
    hex,
    base64,
    fs,
    path,
    isFibjs,
    readKey,
    readSync,
    rsa4096_pem,
    pub_rsa4096_pem,
    ec_pem,
    ec256_pem,
    pub_ec_pem,
    sm2_pem,
    pub_sm2_pem,
    ca1,
    ca2,
    ca3,
    pk,
    req1,
    req2,
    sm2_req,
    rsa_pub_key,
    data,
    art1,
    art2,
    art3,
    publicPem,
    privatePem,
    publicDsa,
    privateDsa,
    jwk,
    publicJwk
} = require('./_helpers');

describe('crypto', () => {
    describe("randomInt", () => {
        it("returns 0 when the range holds a single value", () => {
            assert.strictEqual(crypto.randomInt(1), 0);
        });

        it("stays inside [min, max)", () => {
            for (let i = 0; i < 500; i++) {
                const v = crypto.randomInt(2, 5);
                assert.ok(Number.isInteger(v), 'an integer: ' + v);
                assert.ok(v >= 2 && v < 5, 'in range: ' + v);
            }
        });

        it("stays inside a negative range", () => {
            for (let i = 0; i < 500; i++) {
                const v = crypto.randomInt(-5, -1);
                assert.ok(v >= -5 && v < -1, 'in range: ' + v);
            }
        });

        it("covers a range wider than 32 bits", () => {
            const v = crypto.randomInt(0, Math.pow(2, 40));
            assert.ok(Number.isInteger(v) && v >= 0 && v < Math.pow(2, 40));
        });

        it("rejects an empty or reversed range", () => {
            for (const args of [[0], [1, 1], [5, 2]]) {
                assert.throws(() => crypto.randomInt(...args), (e) => {
                    assert.strictEqual(e.code, 'ERR_OUT_OF_RANGE');
                    return true;
                });
            }
        });

        it("rejects a fractional bound instead of truncating it", () => {
            assert.throws(() => crypto.randomInt(1.5), (e) => {
                assert.strictEqual(e.code, 'ERR_INVALID_ARG_TYPE');
                return true;
            });
            assert.throws(() => crypto.randomInt(1, 2.5));
        });

        it("accepts both call forms", () => {
            assert.ok(crypto.randomInt(5) >= 0);
            assert.ok(crypto.randomInt(0, 5) >= 0);
        });

        it("coerces a numeric string, as every Number parameter does", () => {
            // the module-wide convention for Number parameters (bStrict stays
            // false), which Node.js does not share for this member
            assert.strictEqual(crypto.randomInt('1'), 0);
        });
    });


    describe("getFips", () => {
        it("reports FIPS mode as off", () => {
            assert.strictEqual(crypto.getFips(), 0);
            assert.strictEqual(typeof crypto.getFips(), 'number');
        });
    });

    // A String parameter goes through the lenient pass: a Buffer is its utf8
    // text, a Date its ISO text, and a plain object converts only when it
    // carries its own toString(); numbers, arrays, typed arrays and plain
    // objects without one are rejected (fibjs/src/base/string.cpp).

    it("randomBytes", () => {
        assert.notEqual(crypto.randomBytes(8).toString('hex'), crypto.randomBytes(8).toString('hex'));

        assert.throws(() => {
            crypto.randomBytes(-125);
        }, { name: 'RangeError', number: 20013 });
    });

    it("randomBytes callback form", async () => {
        let returned = false;
        const buf = await new Promise((resolve, reject) => {
            const ret = crypto.randomBytes(8, (err, bytes) => {
                try {
                    assert.strictEqual(returned, true, 'callback must run asynchronously');
                    assert.ifError(err);
                    assert.strictEqual(bytes.length, 8);
                    resolve(bytes);
                } catch (e) {
                    reject(e);
                }
            });
            assert.strictEqual(ret, undefined);
            returned = true;
        });
        assert.strictEqual(buf.length, 8);
    });

    it("randomBytes callback runs in the background", async () => {
        const size = 16 * 1024 * 1024;
        const now = () => performance.now();

        // Baseline: the synchronous form blocks for the whole generation.
        const syncStart = now();
        crypto.randomBytes(size);
        const syncMs = now() - syncStart;

        // A single sample can absorb a GC pause or scheduler preemption on a
        // loaded CI runner; the best of a few attempts measures the call
        // itself.  Collect the previous 16MB result before each sample so the
        // external-memory pressure of the waiting buffer cannot trigger a GC
        // pause inside the timed region, and generating in place is slow on
        // every attempt.
        let callMs = Infinity;
        for (let i = 0; i < 5; i++) {
            if (typeof global.gc === 'function')
                global.gc();
            let returned = false;
            let ms;
            const t0 = now();
            const buf = await new Promise((resolve, reject) => {
                crypto.randomBytes(size, (err, bytes) => {
                    if (err)
                        reject(err);
                    else
                        resolve(bytes);
                });
                ms = now() - t0;
                returned = true;
            });
            assert.strictEqual(returned, true);
            assert.strictEqual(buf.length, size);
            if (ms < callMs)
                callMs = ms;
        }

        assert.ok(callMs < syncMs / 2,
            `callback form must return before generation: call ${callMs.toFixed(2)}ms vs sync ${syncMs.toFixed(2)}ms`);
    });

    it("randomBytes callback leaves the runtime free for other fibers", { skip: !isFibjs }, async () => {
        const coroutine = require('coroutine');
        const size = 16 * 1024 * 1024;

        // Queue the watcher before starting the generation: its job then sits
        // ahead of any completion the pool posts, so it runs while generation
        // is still pending no matter how fast the pool finishes or busy the
        // machine is.
        let callbackDone = false;
        let fiberSawPending = false;
        let watcherFinished;
        const watched = new Promise((resolve) => { watcherFinished = resolve; });
        const watcher = coroutine.start(() => {
            fiberSawPending = !callbackDone;
            watcherFinished();
        });

        const completion = new Promise((resolve, reject) => {
            crypto.randomBytes(size, (err, bytes) => {
                callbackDone = true;
                if (err)
                    reject(err);
                else
                    resolve(bytes);
            });
        });

        await watched;
        const buf = await completion;
        watcher.join();
        assert.strictEqual(buf.length, size);
        assert.strictEqual(fiberSawPending, true,
            'another fiber must run while the callback generation is pending');
    });

    it("promise forms of randomBytes leave the runtime free for other fibers", { skip: !isFibjs }, async () => {
        const coroutine = require('coroutine');
        const util = require('util');
        const size = 16 * 1024 * 1024;
        const now = () => performance.now();

        const syncStart = now();
        crypto.randomBytes(size);
        const syncMs = now() - syncStart;

        const variants = [
            ["util.promisify", (s) => util.promisify(crypto.randomBytes)(s)],
            ["randomBytesAsync", (s) => crypto.randomBytesAsync(s)],
            ["crypto.promises.randomBytes", (s) => crypto.promises.randomBytes(s)]
        ];

        for (const [name, make] of variants) {
            // Queue the watcher before the call so its job sits ahead of any
            // completion the pool posts: it then runs while generation is
            // still pending however fast the pool finishes or busy the machine
            // is.
            let done = false;
            let fiberSawPending = false;
            let watcherFinished;
            const watched = new Promise((resolve) => { watcherFinished = resolve; });
            const watcher = coroutine.start(() => {
                fiberSawPending = !done;
                watcherFinished();
            });

            const p0 = make(size);
            assert.ok(p0 instanceof Promise, name + ' must return a Promise');
            const completion0 = p0.then((bytes) => {
                done = true;
                return bytes;
            });
            await watched;
            const buf0 = await completion0;
            watcher.join();
            assert.strictEqual(buf0.length, size, name + ' result length');
            assert.strictEqual(fiberSawPending, true,
                name + ' must leave the runtime free for other fibers');

            // A single timing sample can absorb a GC pause or scheduler
            // preemption on a loaded CI runner; the best of a few attempts
            // measures the call itself.  Collect the previous 16MB result
            // before each sample so external-memory pressure cannot trigger a
            // GC pause inside the timed region.  Generating in place is slow
            // on every attempt.
            let callMs = Infinity;
            for (let i = 0; i < 5; i++) {
                if (typeof global.gc === 'function')
                    global.gc();
                const start = now();
                const p = make(size);
                const ms = now() - start;
                assert.ok(p instanceof Promise, name + ' must return a Promise');
                if (ms < callMs)
                    callMs = ms;
                const buf = await p;
                assert.strictEqual(buf.length, size, name + ' result length');
            }

            assert.ok(callMs < syncMs / 2,
                `${name} must return before generation: call ${callMs.toFixed(2)}ms vs sync ${syncMs.toFixed(2)}ms`);
        }
    });

    it("promisify(crypto.randomBytes)", async () => {
        const randomBytesAsync = require('util').promisify(crypto.randomBytes);
        const buf = await randomBytesAsync(12);
        assert.strictEqual(buf.length, 12);
    });

    it("randomBytesAsync and crypto.promises.randomBytes", { skip: !isFibjs }, async () => {
        const p = crypto.randomBytesAsync(10);
        assert.ok(p instanceof Promise);
        assert.strictEqual((await p).length, 10);

        const p2 = crypto.promises.randomBytes(10);
        assert.ok(p2 instanceof Promise);
        assert.strictEqual((await p2).length, 10);
    });

    it("randomBytes does not yield to other fibers", { skip: !isFibjs }, () => {
        const coroutine = require('coroutine');
        for (const fn of [
            () => crypto.randomBytes(32),
            () => crypto.randomBytesSync(32)
        ]) {
            let ran = false;
            const f = coroutine.start(() => {
                ran = true;
            });
            const buf = fn();
            assert.strictEqual(buf.length, 32);
            assert.strictEqual(ran, false, 'randomBytes must not switch fibers');
            f.join();
            assert.strictEqual(ran, true);
        }

        assert.throws(() => {
            crypto.randomBytesSync(-125);
        }, { name: 'RangeError', number: 20013 });
    });

    it("randomFillSync", () => {
        var buf = Buffer.alloc(10);
        var before = buf.toString('hex');
        var buf1 = crypto.randomFillSync(buf, 5, 5);
        var after = buf.toString('hex');
        // assert.equal(buf, buf1);
        assert.notStrictEqual(before, after);

        crypto.randomFillSync(buf, 0);
        assert.throws(() => {
            crypto.randomFillSync(buf, -1);
        }, { name: 'RangeError', number: 20013 });

        crypto.randomFillSync(buf, 10);
        assert.throws(() => {
            crypto.randomFillSync(buf, 11);
        }, { name: 'RangeError', number: 20013 });

        crypto.randomFillSync(buf, 9, 1);
        assert.throws(() => {
            crypto.randomFillSync(buf, 9, 2);
        }, { name: 'RangeError', number: 20013 });
    });

    describe('randomUUID', () => {
        it('top-level getRandomValues', () => {
            const array = new Uint8Array(16);
            const result = crypto.getRandomValues(array);

            assert.strictEqual(result, array);
            assert.strictEqual(result.length, 16);
            assert.ok(Array.from(result).some(v => v !== 0));
        });

        it('generates valid UUID v4', () => {
            const last = new Set(['00000000-0000-0000-0000-000000000000']);

            // Generate multiple UUIDs to ensure uniqueness
            for (let n = 0; n < 50; n++) {
                const uuid = crypto.randomUUID();
                assert(!last.has(uuid));
                last.add(uuid);
                assert.strictEqual(typeof uuid, 'string');
                assert.strictEqual(uuid.length, 36);

                // Validate UUID v4 format
                assert.match(
                    uuid,
                    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
                );

                // Check version 4 identifier
                assert.strictEqual(
                    Buffer.from(uuid.slice(14, 16), 'hex')[0] & 0x40, 0x40
                );

                // Check reserved bits
                assert.strictEqual(
                    Buffer.from(uuid.slice(19, 21), 'hex')[0] & 0b1100_0000, 0b1000_0000
                );
            }
        });

        it('disableEntropyCache option', () => {
            const uuid1 = crypto.randomUUID({ disableEntropyCache: true });
            const uuid2 = crypto.randomUUID({ disableEntropyCache: true });

            assert.match(uuid1, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
            assert.match(uuid2, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
            assert.notStrictEqual(uuid1, uuid2);
        });

        it('names the invalid disableEntropyCache field', () => {
            assert.throws(() => crypto.randomUUID({ disableEntropyCache: 1 }),
                /"disableEntropyCache" argument must be of type boolean/);
        });
    });

});
