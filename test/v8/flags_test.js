// v8.setFlagsFromString compatibility entry point.
var { describe, it } = require('node:test');
var assert = require('assert');

var v8 = require('v8');

describe('v8.setFlagsFromString', () => {
    it('is exposed and accepts an empty flag string', () => {
        assert.strictEqual(typeof v8.setFlagsFromString, 'function');
        assert.strictEqual(v8.setFlagsFromString(''), undefined);
    });
});
