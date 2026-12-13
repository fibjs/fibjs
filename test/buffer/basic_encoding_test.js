const { describe, it } = require("node:test");
const assert = require("assert");

var os = require("os");
var vm = require("vm");

var is_big_endian = os.endianness() === 'BE';


describe('encoding', () => {
    describe('encoding shortcut methods', () => {
        it('utf8Slice / utf8Write', () => {
            const buf = Buffer.alloc(16);
            const written = buf.utf8Write('hello', 0, 5);
            assert.strictEqual(written, 5);
            assert.strictEqual(buf.utf8Slice(0, 5), 'hello');
        });

        it('utf8Write with multi-byte characters', () => {
            const buf = Buffer.alloc(16);
            const written = buf.utf8Write('你好', 0, 16);
            assert.strictEqual(written, 6);
            assert.strictEqual(buf.utf8Slice(0, 6), '你好');
        });

        it('latin1Slice / latin1Write', () => {
            const buf = Buffer.alloc(8);
            const written = buf.latin1Write('café', 0, 8);
            assert.ok(written > 0);
            assert.strictEqual(buf.latin1Slice(0, written), 'café');
        });

        it('asciiSlice / asciiWrite', () => {
            const buf = Buffer.alloc(8);
            const written = buf.asciiWrite('hello', 0, 5);
            assert.strictEqual(written, 5);
            assert.strictEqual(buf.asciiSlice(0, 5), 'hello');
        });

        it('hexSlice / hexWrite', () => {
            const buf = Buffer.from([0x68, 0x65, 0x6c, 0x6c, 0x6f]);
            assert.strictEqual(buf.hexSlice(0, 5), '68656c6c6f');

            const buf2 = Buffer.alloc(4);
            const written = buf2.hexWrite('deadbeef', 0, 4);
            assert.strictEqual(written, 4);
            assert.strictEqual(buf2.hexSlice(0, 4), 'deadbeef');
        });

        it('base64Slice / base64Write', () => {
            const buf = Buffer.from('hello');
            assert.strictEqual(buf.base64Slice(0, 5), Buffer.from('hello').toString('base64'));

            const buf2 = Buffer.alloc(5);
            const written = buf2.base64Write('aGVsbG8=', 0, 5);
            assert.strictEqual(written, 5);
            assert.strictEqual(buf2.toString('utf8'), 'hello');
        });

        it('ucs2Slice / ucs2Write', () => {
            const buf = Buffer.alloc(10);
            const written = buf.ucs2Write('hi', 0, 10);
            assert.strictEqual(written, 4);
            assert.strictEqual(buf.ucs2Slice(0, 4), 'hi');
        });

        it('slice parameters', () => {
            const buf = Buffer.from('abcdefgh');
            assert.strictEqual(buf.utf8Slice(2, 5), 'cde');
            assert.strictEqual(buf.hexSlice(0, 3), '616263');
        });
    });

    describe('value and fill argument dispatch', () => {
        it('indexOf/lastIndexOf take a number, a string, a buffer and a Uint8Array', () => {
            const buf = Buffer.from([0x61, 0x62, 0x63, 0x61]);

            assert.strictEqual(buf.indexOf(0x61), 0);
            assert.strictEqual(buf.lastIndexOf(0x61), 3);
            assert.strictEqual(buf.indexOf('bc'), 1);
            assert.strictEqual(buf.indexOf(Buffer.from('ca')), 2);
            assert.strictEqual(buf.indexOf(new Uint8Array([0x63])), 2);
            assert.strictEqual(buf.lastIndexOf(new Uint8Array([0x61])), 3);
            assert.strictEqual(buf.indexOf(0x7a), -1);

            // an array is not one of the accepted value types, as in node
            assert.throws(() => buf.indexOf([0x63]), (e) => e.code === 'ERR_INVALID_ARG_TYPE');
        });

        it('the native entries take the same value forms', () => {
            const buf = Buffer.from('abc');

            // the native entries are internal, non-enumerable statics
            assert.strictEqual(Buffer.native_indexOf.call(buf, 0x62), 1);
            assert.strictEqual(Buffer.native_lastIndexOf.call(buf, 'c'), 2);
            assert.strictEqual(Buffer.native_indexOf.call(buf, Buffer.from('bc')), 1);
            assert.strictEqual(Buffer.native_indexOf.call(buf, new Uint8Array([0x62])), 1);
        });

        it('fill takes a string, a buffer and an integer', () => {
            assert.strictEqual(Buffer.alloc(4).fill('a').toString(), 'aaaa');
            assert.strictEqual(Buffer.alloc(4).fill(Buffer.from('xy')).toString(), 'xyxy');
            assert.strictEqual(Buffer.alloc(4).fill(new Uint8Array([1, 2])).toString('hex'),
                '01020102');
            assert.strictEqual(Buffer.alloc(4).fill(5, 1, 3).toString('hex'), '00050500');
            assert.strictEqual(Buffer.alloc(4).fill('ab', 'hex').toString('hex'), 'abababab');
        });

        it('alloc takes the same fill forms', () => {
            assert.strictEqual(Buffer.alloc(4).toString('hex'), '00000000');
            assert.strictEqual(Buffer.alloc(4, 5).toString('hex'), '05050505');
            assert.strictEqual(Buffer.alloc(4, Buffer.from('xy')).toString('hex'), '78797879');
            assert.strictEqual(Buffer.alloc(4, 'ab').toString('hex'), '61626162');
        });
    });
});
