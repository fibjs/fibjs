// Regression tests for the int32 size/offset audit (MemoryStream/BufferedStream).
var { describe, it } = require('node:test');
var assert = require('assert');

var io = require('io');

describe('io int32 regression', () => {
    it('rejects a negative MemoryStream.truncate length', () => {
        var ms = new io.MemoryStream();
        assert.throws(() => ms.truncate(-1), { name: 'TypeError' });
    });

    it('BufferedStream readLine accepts an INT32_MAX max length', () => {
        // maxlen + mklen used to overflow in int32 and reject every line.
        var ms = new io.MemoryStream();
        ms.write('hello\n');
        ms.rewind();

        var bs = new io.BufferedStream(ms);
        assert.strictEqual(bs.readLine(0x7fffffff), 'hello');
    });
});
