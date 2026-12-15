// Global require compatibility helpers exposed by the sandbox bootstrap.
var { describe, it } = require('node:test');
var assert = require('assert');

describe('global require helpers', () => {
    it('exposes resolve, cache and main', () => {
        var req = globalThis.require;

        assert.strictEqual(typeof req, 'function');
        assert.strictEqual(typeof req.resolve, 'function');
        assert.strictEqual(typeof req.resolve('fs'), 'string');
        assert.strictEqual(typeof req.cache, 'object');
        assert.ok(Object.keys(req.cache).length > 0);
        assert.ok(req.main !== undefined);
    });
});
