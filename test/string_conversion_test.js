// Native string conversion regression coverage.
//
// fibjs/src/base/string.cpp converts between v8::String and exlib::string
// through several size- and encoding-dependent fast paths.  The sizes below
// are chosen so every branch is crossed on at least one side:
//
//   ToString (v8 -> exlib)
//     one-byte, <= 64 units   Utf8Length == Length -> WriteOneByteV2 (ASCII)
//                             otherwise            -> V8 WriteUtf8 (Latin-1)
//     one-byte, >  64 units   WriteOneByteV2 + ASCII check;
//                             Latin-1 -> simdutf latin1_to_utf8
//     two-byte, <  64 units   Utf8Length + WriteUtf8
//     two-byte, >= 64 units   WriteV2 + simdutf utf16_to_utf8
//
//   NewString (exlib -> v8), length < 1024 bytes
//     ASCII     <= 16 bytes   scalar ASCII check, NewFromOneByte
//     ASCII     >  16 bytes   simdutf validate_ascii, NewFromOneByte
//     non-ASCII <= 16 bytes   NewFromUtf8
//     non-ASCII 17..1023      simdutf utf8 -> utf16, NewFromTwoByte
//   NewString, length >= 1024 external one-byte / two-byte resource
//
// util.format('%s', s) is the most direct native round trip: the argument is
// read with GetArgumentValue -> ToString and the result is written back with
// NewString.  Calling it twice also covers the external-resource read paths,
// because the first call returns an external string for large inputs.

var { describe, it } = require('node:test');
var assert = require('assert');
var util = require('util');
var path = require('path');
var crypto = require('crypto');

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
