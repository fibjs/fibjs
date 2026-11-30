// Factory and codec defaults: create* destination handling, gzip options,
// crc32, zstd and brotli. Split from zlib_test.js without changing the
// assertions; the shared header keeps the same runtime imports.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var zlib = require('zlib');
var io = require('io');
var fs = require('fs');
var path = require('path');
var coroutine = require('coroutine');

var M = 102400;
var b = Buffer.alloc(M);

var i;

for (i = 0; i < M; i++)
    b[i] = Math.random() * 70 + 33;

describe("zlib factory destination defaults", () => {
    it("createGzip accepts a missing destination", () => {
        var out = new io.MemoryStream();
        var gz = zlib.createGzip(out);
        gz.write('hello');
        gz.close();
        out.rewind();
        assert.equal(zlib.gunzip(out.readAll()).toString(), 'hello');
    });

    it("all create* factories accept a missing destination", () => {
        ['createDeflate', 'createDeflateRaw', 'createGzip', 'createZip',
            'createGunzip', 'createInflate', 'createInflateRaw', 'createUnzip'].forEach((name) => {
                var s = zlib[name]();
                assert.equal(typeof s.write, 'function', name);
                assert.equal(typeof s.close, 'function', name);
            });
    });

    // The one-shot gzip form takes the same options object the Deflate codec
    // does, so strategy and memLevel have to reach deflateInit2.
    describe("gzip one-shot options", () => {
        var data = Buffer.from("a".repeat(2000));

        it("honours strategy", () => {
            var plain = zlib.gzipSync(data).length;
            var huffman = zlib.gzipSync(data, {
                strategy: zlib.constants.Z_HUFFMAN_ONLY
            }).length;

            // a fixed-code strategy cannot exploit the run of equal bytes, so the
            // output is dramatically larger
            assert.notEqual(huffman, plain, 'strategy must change the output');
            assert.ok(huffman > plain, 'Z_HUFFMAN_ONLY should be larger for this input');
        });

        it("still honours level", () => {
            assert.notEqual(zlib.gzipSync(data, { level: 1 }).length,
                zlib.gzipSync(data).length);
        });

        it("accepts memLevel", () => {
            assert.equal(typeof zlib.gzipSync(data, { memLevel: 1 }).length, 'number');
        });

        it("defaults are unchanged", () => {
            assert.equal(zlib.gzipSync(data).length,
                zlib.gzipSync(data, {}).length);
        });

        it("the result still round-trips", () => {
            var out = zlib.gzipSync(data, {
                strategy: zlib.constants.Z_HUFFMAN_ONLY
            });

            assert.equal(zlib.gunzipSync(out).toString(), data.toString());
        });
    });

    describe("Node.js behavioural parity", () => {
        describe("empty input returns an empty Buffer", () => {
            // MemoryStream::readAll reports "no bytes" as null, which leaked
            // out of the round trip; Node.js returns an empty Buffer, so a
            // caller writing `result.length` must not see null.
            it("inflate", () => {
                var v = zlib.inflateSync(zlib.deflateSync(''));

                assert.ok(Buffer.isBuffer(v), 'expected a Buffer, got ' + v);
                assert.equal(v.length, 0);
            });

            it("gunzip", () => {
                var v = zlib.gunzipSync(zlib.gzipSync(''));

                assert.ok(Buffer.isBuffer(v));
                assert.equal(v.length, 0);
            });

            it("inflateRaw", () => {
                var v = zlib.inflateRawSync(zlib.deflateRawSync(''));

                assert.ok(Buffer.isBuffer(v));
                assert.equal(v.length, 0);
            });

            it("unzip", () => {
                var v = zlib.unzipSync(zlib.zipSync(''));

                assert.ok(Buffer.isBuffer(v));
                assert.equal(v.length, 0);
            });
        });

        describe("truncated input is rejected", () => {
            // Node.js reports Z_BUF_ERROR rather than handing back the partial
            // output, so a cut-off message cannot be mistaken for a complete
            // one.
            var text = 'hello world';

            it("inflate", () => {
                var packed = zlib.deflateSync(text);

                assert.throws(() => zlib.inflateSync(packed.slice(0, -4)),
                    { code: 'Z_BUF_ERROR' });
                assert.equal(zlib.inflateSync(packed).toString(), text,
                    'the complete stream must still decode');
            });

            it("gunzip", () => {
                var packed = zlib.gzipSync(text);

                assert.throws(() => zlib.gunzipSync(packed.slice(0, -4)),
                    { code: 'Z_BUF_ERROR' });
                assert.equal(zlib.gunzipSync(packed).toString(), text);
            });

            it("inflateRaw", () => {
                var packed = zlib.deflateRawSync(text);

                assert.throws(() => zlib.inflateRawSync(packed.slice(0, -2)),
                    { code: 'Z_BUF_ERROR' });
                assert.equal(zlib.inflateRawSync(packed).toString(), text);
            });

            it("unzip", () => {
                var packed = zlib.zipSync(text);

                assert.throws(() => zlib.unzipSync(packed.slice(0, -4)),
                    { code: 'Z_BUF_ERROR' });
            });

            it("leaves a partial streaming flush alone", () => {
                // The check belongs to the finish step of a one-shot call: a
                // stream that is only flushed has not seen the end yet, and
                // must still hand back what it has.
                var out = new io.MemoryStream();
                var def = zlib.createDeflate(out);

                def.write('hello');
                def.flush();

                out.rewind();
                assert.ok(out.readAll().length > 0);
            });
        });

        describe("out-of-range level is rejected", () => {
            // Node.js throws ERR_OUT_OF_RANGE instead of clamping: a level the
            // caller did not ask for silently produces a different stream.
            it("one-shot forms", () => {
                assert.throws(() => zlib.deflateSync('x', { level: 10 }),
                    { code: 'ERR_OUT_OF_RANGE', name: 'RangeError' });
                assert.throws(() => zlib.deflateSync('x', { level: -2 }),
                    { code: 'ERR_OUT_OF_RANGE', name: 'RangeError' });
                assert.throws(() => zlib.gzipSync('x', { level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => zlib.deflateRawSync('x', { level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => zlib.zipSync('x', { level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });
            });

            it("accepts the boundary values", () => {
                assert.ok(zlib.deflateSync('x', { level: 0 }).length > 0);
                assert.ok(zlib.deflateSync('x', { level: 9 }).length > 0);
                assert.ok(zlib.deflateSync('x', { level: -1 }).length > 0);
            });

            it("stream forms", () => {
                var stm = new io.MemoryStream();

                assert.throws(() => zlib.deflateToSync('x', stm, 99),
                    { code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => zlib.deflateRawToSync('x', stm, 99),
                    { code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => zlib.zipToSync('x', stm, 99),
                    { code: 'ERR_OUT_OF_RANGE' });
            });

            it("codec constructors", () => {
                assert.throws(() => new zlib.Deflate({ level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => new zlib.Gzip({ level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => new zlib.DeflateRaw({ level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });
                // Node validates the option on every codec, including the
                // inflating ones that never use it.
                assert.throws(() => new zlib.Inflate({ level: 99 }),
                    { code: 'ERR_OUT_OF_RANGE' });

                // ...and a valid level still builds a usable codec.
                var codec = new zlib.Gzip({ level: 9 });
                var packed = codec._processChunk(Buffer.from('ok'),
                    zlib.constants.Z_FINISH);
                assert.equal(zlib.gunzipSync(packed).toString(), 'ok');
            });
        });

        describe("maxOutputLength reports a code", () => {
            // The error number stays fibjs's own 20013, but the code matches
            // Node.js so `err.code` branching behaves the same on both.
            it("carries ERR_BUFFER_TOO_LARGE", () => {
                var packed = zlib.deflateSync('x'.repeat(1000));

                assert.throws(() => zlib.inflateSync(packed, { maxOutputLength: 10 }),
                    { code: 'ERR_BUFFER_TOO_LARGE', name: 'RangeError' });
            });

            it("keeps the historical error number", () => {
                var packed = zlib.deflateSync('x'.repeat(1000));

                assert.throws(() => zlib.inflateSync(packed, { maxOutputLength: 10 }),
                    { number: 20013 });
            });

            it("still decodes when the limit is large enough", () => {
                var packed = zlib.deflateSync('x'.repeat(1000));

                assert.equal(zlib.inflateSync(packed, { maxOutputLength: 2000 }).length, 1000);
            });
        });
    });

    describe("crc32", () => {
        it("computes the reference vector", () => {
            // The standard CRC-32 check value for "123456789".
            assert.equal(zlib.crc32('123456789'), 0xCBF43926);
        });

        it("returns an unsigned 32-bit value", () => {
            var v = zlib.crc32(Buffer.from('q'));

            assert.equal(typeof v, 'number');
            assert.ok(v >= 0 && v <= 0xFFFFFFFF, 'crc32 must not be negative: ' + v);
        });

        it("is 0 for empty input", () => {
            assert.equal(zlib.crc32(''), 0);
            assert.equal(zlib.crc32(Buffer.alloc(0)), 0);
        });

        it("treats a string like its utf8 buffer", () => {
            assert.equal(zlib.crc32('héllo'), zlib.crc32(Buffer.from('héllo', 'utf8')));
        });

        it("accumulates over chunks", () => {
            var a = Buffer.from('hello ');
            var b = Buffer.from('world');

            assert.equal(zlib.crc32(b, zlib.crc32(a)),
                zlib.crc32(Buffer.concat([a, b])));
        });

        it("seeds from the default value", () => {
            assert.equal(zlib.crc32('abc'), zlib.crc32('abc', 0));
        });

        it("rejects a seed that is not a whole number in the 32-bit range", () => {
            // A truncated seed would silently continue a checksum the caller
            // did not ask for, so the value is validated instead, as Node does.
            [1.5, -1, 4294967296, Infinity, -Infinity].forEach((bad) => {
                assert.throws(() => zlib.crc32('a', bad), (e) => {
                    assert.strictEqual(e.code, 'ERR_OUT_OF_RANGE', String(bad));
                    return true;
                });
            });
        });

        it("accepts the whole unsigned 32-bit range", () => {
            assert.strictEqual(typeof zlib.crc32('a', 0), 'number');
            assert.strictEqual(typeof zlib.crc32('a', 0xFFFFFFFF), 'number');
            assert.equal(zlib.crc32('a', 0xFFFFFFFF), 3310005809);
        });

        it("still treats an omitted seed as 0", () => {
            assert.equal(zlib.crc32('abc', undefined), zlib.crc32('abc'));
        });

        it("accepts the byte views a Buffer parameter takes", () => {
            assert.equal(zlib.crc32(new Uint8Array([1, 2])), 3066839698);
            assert.equal(zlib.crc32(new DataView(new ArrayBuffer(2))), 1104745215);
        });
    });

    describe("zstd", () => {
        var C = zlib.constants;

        it("exports the full surface", () => {
            ['zstdCompress', 'zstdDecompress', 'zstdCompressTo', 'zstdDecompressTo',
                'createZstdCompress', 'createZstdDecompress',
                'ZstdCompress', 'ZstdDecompress'].forEach((name) => {
                assert.equal(typeof zlib[name], 'function', name + ' must be exported');
            });
        });

        it("round-trips through the one-shot helpers", () => {
            var text = 'hello, zstd';

            assert.equal(zlib.zstdDecompress(zlib.zstdCompress(text)).toString(), text);
        });

        it("writes the standard frame magic", () => {
            var packed = zlib.zstdCompress('hello');

            assert.equal(packed[0], 0x28);
            assert.equal(packed[1], 0xb5);
        });

        it("takes a string or a buffer", () => {
            var data = Buffer.from('bytes');

            assert.equal(zlib.zstdDecompress(zlib.zstdCompress(data)).toString(), 'bytes');
        });

        it("decodes concatenated frames", () => {
            var two = Buffer.concat([zlib.zstdCompress('aa'), zlib.zstdCompress('bb')]);

            assert.equal(zlib.zstdDecompress(two).toString(), 'aabb');
        });

        it("honours the level", () => {
            // A source file plus its reverse: real data that the high levels
            // can exploit, unlike a single repeated sentence where every level
            // finds the same match.
            var src = fs.readFileSync(__filename, 'utf8');
            var data = Buffer.from(src + src.split('').reverse().join(''));

            assert.ok(zlib.zstdCompress(data, { level: 19 }).length <
                zlib.zstdCompress(data, { level: 1 }).length,
                'a higher level must produce a smaller frame');
        });

        it("accepts any zstd parameter through params", () => {
            var plain = zlib.zstdCompress('hello');
            var sum = zlib.zstdCompress('hello', {
                params: { [C.ZSTD_c_checksumFlag]: 1 }
            });

            assert.ok(sum.length > plain.length, 'a checksum adds bytes');
            assert.equal(zlib.zstdDecompress(sum).toString(), 'hello');
        });

        it("reports the zstd error code", () => {
            assert.throws(() => {
                zlib.zstdDecompress(Buffer.from('not a zstd frame'));
            }, (e) => e.code === 'ZSTD_error_prefix_unknown');
        });

        it("streams into a destination", () => {
            var packed = new io.MemoryStream();

            zlib.zstdCompressTo('streaming data', packed);
            packed.rewind();
            assert.equal(zlib.zstdDecompress(packed.readAll()).toString(), 'streaming data');
        });

        it("decompresses into a destination", () => {
            var out = new io.MemoryStream();

            zlib.zstdDecompressTo(zlib.zstdCompress('to-stream'), out);
            out.rewind();
            assert.equal(out.readAll().toString(), 'to-stream');
        });

        it("builds a write-only compressor stream", () => {
            var packed = new io.MemoryStream();
            var zstd = zlib.createZstdCompress(packed, { level: 5 });

            zstd.write('hello ');
            zstd.write('world');
            zstd.close();

            packed.rewind();
            assert.equal(zlib.zstdDecompress(packed.readAll()).toString(), 'hello world');
        });

        it("builds a decompressor stream", () => {
            var packed = zlib.zstdCompress('stream decompress');
            var out = new io.MemoryStream();
            var unzstd = zlib.createZstdDecompress(out);

            unzstd.write(packed);
            unzstd.close();

            out.rewind();
            assert.equal(out.readAll().toString(), 'stream decompress');
        });

        it("drives a codec with the zlib flush flags", () => {
            var codec = new zlib.ZstdCompress();

            var first = codec._processChunk('hello, ', C.Z_NO_FLUSH);
            var last = codec._processChunk('world', C.Z_FINISH);

            assert.equal(zlib.zstdDecompress(Buffer.concat([first, last])).toString(),
                'hello, world');
        });

        it("reuses a codec for several frames", () => {
            var codec = new zlib.ZstdCompress();

            var a = codec._processChunk('first', C.Z_FINISH);
            var b = codec._processChunk('second', C.Z_FINISH);

            assert.equal(zlib.zstdDecompress(a).toString(), 'first');
            assert.equal(zlib.zstdDecompress(b).toString(), 'second');
        });

        it("decodes through the decompressor codec", () => {
            var packed = zlib.zstdCompress('codec decode');
            var codec = new zlib.ZstdDecompress();

            assert.equal(codec._processChunk(packed, C.Z_FINISH).toString(), 'codec decode');
        });

        it("rejects work on a closed codec", () => {
            var codec = new zlib.ZstdCompress();

            codec.close();
            assert.throws(() => codec._processChunk('x', C.Z_FINISH),
                (e) => e.code === 'ERR_ZLIB_BINDING_CLOSED');
        });

        it("exposes the zstd constants", () => {
            assert.equal(C.ZSTD_e_continue, 0);
            assert.equal(C.ZSTD_e_flush, 1);
            assert.equal(C.ZSTD_e_end, 2);
            assert.equal(C.ZSTD_c_compressionLevel, 100);
            assert.equal(C.ZSTD_c_strategy, 107);
            assert.equal(C.ZSTD_d_windowLogMax, 100);
            assert.equal(C.ZSTD_CLEVEL_DEFAULT, 3);
            assert.equal(C.ZSTD_btultra2, 9);
        });

        it("round-trips an empty buffer", () => {
            var plain = zlib.zstdDecompress(zlib.zstdCompress(''));

            assert.ok(Buffer.isBuffer(plain), 'an empty result is still a buffer');
            assert.equal(plain.length, 0);
        });

        it("stops a decompression that grows too large", () => {
            var packed = zlib.zstdCompress(Buffer.alloc(4096, 'a'.charCodeAt(0)));

            assert.throws(() => zlib.zstdDecompressTo(packed, new io.MemoryStream(), 16),
                (e) => e.code === 'ERR_BUFFER_TOO_LARGE' && e.number === 20013);
        });
    });

    describe("brotli", () => {
        var C = zlib.constants;

        it("exports the full surface", () => {
            ['brotliCompress', 'brotliDecompress', 'brotliCompressTo', 'brotliDecompressTo',
                'createBrotliCompress', 'createBrotliDecompress',
                'BrotliCompress', 'BrotliDecompress'].forEach((name) => {
                assert.equal(typeof zlib[name], 'function', name + ' must be exported');
            });
        });

        it("round-trips through the one-shot helpers", () => {
            var text = 'hello, brotli';

            assert.equal(zlib.brotliDecompress(zlib.brotliCompress(text)).toString(), text);
        });

        it("produces the same bytes as node", () => {
            // The exact encoding of a known input: a different quality ladder or
            // window default would show up here, and any brotli decoder can read
            // it, which is what lets the two runtimes exchange payloads.
            var packed = zlib.brotliCompress('hello, brotli');

            assert.equal(packed.hex(), '0b068068656c6c6f2c2062726f746c6903');
        });

        it("round-trips an empty buffer", () => {
            var packed = zlib.brotliCompress('');
            var plain = zlib.brotliDecompress(packed);

            assert.equal(packed.length, 1);
            assert.ok(Buffer.isBuffer(plain), 'an empty result is still a buffer');
            assert.equal(plain.length, 0);
        });

        it("takes a string or a buffer", () => {
            var data = Buffer.from('bytes');

            assert.equal(zlib.brotliDecompress(zlib.brotliCompress(data)).toString(), 'bytes');
        });

        it("maps level onto the quality parameter", () => {
            var data = Buffer.alloc(8192, 'a'.charCodeAt(0));

            assert.ok(zlib.brotliCompress(data, { level: 11 }).length <
                zlib.brotliCompress(data, { level: 1 }).length,
                'a higher level must produce a smaller payload');
        });

        it("accepts the brotli parameters through params", () => {
            var data = Buffer.alloc(8192, 'a'.charCodeAt(0));
            var packed = zlib.brotliCompress(data, {
                params: { [C.BROTLI_PARAM_LGWIN]: 24 }
            });

            assert.equal(zlib.brotliDecompress(packed).toString(), data.toString());
        });

        it("rejects a params that is not an object", () => {
            assert.throws(() => zlib.brotliCompress('x', { params: 1 }),
                (e) => e.code === 'ERR_INVALID_ARG_TYPE');
        });

        it("streams into a destination", () => {
            var packed = new io.MemoryStream();

            zlib.brotliCompressTo('streaming data', packed);
            packed.rewind();
            assert.equal(zlib.brotliDecompress(packed.readAll()).toString(), 'streaming data');
        });

        it("decompresses into a destination", () => {
            var out = new io.MemoryStream();

            zlib.brotliDecompressTo(zlib.brotliCompress('to-stream'), out);
            out.rewind();
            assert.equal(out.readAll().toString(), 'to-stream');
        });

        it("stops a decompression that grows too large", () => {
            var packed = zlib.brotliCompress(Buffer.alloc(4096, 'a'.charCodeAt(0)));

            assert.throws(() => zlib.brotliDecompressTo(packed, new io.MemoryStream(), 16),
                (e) => e.code === 'ERR_BUFFER_TOO_LARGE' && e.number === 20013);
        });

        it("builds a write-only compressor stream", () => {
            var packed = new io.MemoryStream();
            var br = zlib.createBrotliCompress(packed, { level: 5 });

            br.write('hello ');
            br.write('world');
            br.close();

            packed.rewind();
            assert.equal(zlib.brotliDecompress(packed.readAll()).toString(), 'hello world');
        });

        it("builds a decompressor stream", () => {
            var packed = zlib.brotliCompress('stream decompress');
            var out = new io.MemoryStream();
            var unbr = zlib.createBrotliDecompress(out);

            unbr.write(packed);
            unbr.close();

            out.rewind();
            assert.equal(out.readAll().toString(), 'stream decompress');
        });

        it("drives a codec with the zlib flush flags", () => {
            var codec = new zlib.BrotliCompress();

            var first = codec._processChunk('hello, ', C.Z_NO_FLUSH);
            var last = codec._processChunk('world', C.Z_FINISH);

            assert.equal(zlib.brotliDecompress(Buffer.concat([first, last])).toString(),
                'hello, world');
        });

        it("starts a new stream when a codec is reused", () => {
            var codec = new zlib.BrotliCompress();

            var a = codec._processChunk('first', C.Z_FINISH);
            var b = codec._processChunk('second', C.Z_FINISH);

            assert.equal(zlib.brotliDecompress(a).toString(), 'first');
            assert.equal(zlib.brotliDecompress(b).toString(), 'second');
        });

        it("decodes through the decompressor codec", () => {
            var codec = new zlib.BrotliDecompress();

            assert.equal(codec._processChunk(zlib.brotliCompress('codec'), C.Z_FINISH).toString(),
                'codec');
        });

        it("rejects work on a closed codec", () => {
            var codec = new zlib.BrotliCompress();

            codec.close();
            assert.throws(() => codec._processChunk('x', C.Z_FINISH),
                (e) => e.code === 'ERR_ZLIB_BINDING_CLOSED');
        });

        it("reports the decoder error code", () => {
            assert.throws(() => {
                zlib.brotliDecompress(Buffer.from('not brotli at all'));
            }, (e) => /^BROTLI_DECODER_ERROR_/.test(e.code || ''));
        });

        it("rejects truncated input", () => {
            var packed = zlib.brotliCompress('a longer payload for truncation');

            // Node.js reports a cut-off stream as Z_BUF_ERROR, not as a brotli
            // decoder error: the data was well formed, it just ended early.
            assert.throws(() => {
                zlib.brotliDecompress(packed.slice(0, packed.length - 3));
            }, (e) => e.code === 'Z_BUF_ERROR');
        });

        it("exposes the brotli constants", () => {
            assert.equal(C.BROTLI_PARAM_MODE, 0);
            assert.equal(C.BROTLI_PARAM_QUALITY, 1);
            assert.equal(C.BROTLI_PARAM_LGWIN, 2);
            assert.equal(C.BROTLI_MODE_GENERIC, 0);
            assert.equal(C.BROTLI_MODE_TEXT, 1);
            assert.equal(C.BROTLI_MODE_FONT, 2);
            assert.equal(C.BROTLI_MIN_QUALITY, 0);
            assert.equal(C.BROTLI_MAX_QUALITY, 11);
            assert.equal(C.BROTLI_DEFAULT_QUALITY, 11);
            assert.equal(C.BROTLI_DEFAULT_WINDOW, 22);
        });
    });
});

