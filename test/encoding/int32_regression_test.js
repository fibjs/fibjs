// Regression tests for the int32 size/offset audit (StringDecoder).
var { describe, it } = require('node:test');
var assert = require('assert');

var { StringDecoder } = require('string_decoder');

describe('string_decoder int32 regression', () => {
    it('rejects a negative text offset', () => {
        var decoder = new StringDecoder('utf8');
        assert.throws(() => decoder.text(Buffer.from([0x41]), -1), { name: 'TypeError' });
    });

    it('handles an empty buffer in fillLast', () => {
        var decoder = new StringDecoder('utf8');
        assert.strictEqual(decoder.fillLast(Buffer.alloc(0)), '');
    });
});
