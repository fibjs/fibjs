// Regression tests for the int32 size/offset audit (util.inspect).
var { describe, it } = require('node:test');
var assert = require('assert');

var util = require('util');

describe('util int32 regression', () => {
    it('inspects a huge sparse array without scanning every slot', () => {
        // Above INT32_MAX the length used to truncate to a negative int32 and
        // the inspect loop never reached maxArrayLength.
        var out = util.inspect(new Array(0x80000000));
        assert.equal(typeof out, 'string');
        assert.ok(out[0] === '[');
        assert.ok(out.indexOf('more items') >= 0);
    });

    it('does not crash on a negative maxStringLength', () => {
        // A maxStringLength larger than the string, or INT32_MIN, used to
        // underflow the int32 count/resize and corrupt the heap.
        var out = util.inspect('abc', { maxStringLength: -5 });
        assert.equal(typeof out, 'string');
        assert.ok(out.indexOf('8 more characters') >= 0);

        out = util.inspect('abc', { maxStringLength: -2147483648 });
        assert.ok(out.indexOf('2147483651 more characters') >= 0);
    });
});
