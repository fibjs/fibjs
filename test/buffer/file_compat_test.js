// node:buffer.File export.
var { describe, it } = require('node:test');
var assert = require('assert');

var buffer = require('buffer');

describe('buffer.File', () => {
    it('exports the runtime File constructor', () => {
        assert.strictEqual(typeof buffer.File, 'function');
        assert.strictEqual(buffer.File, globalThis.File);
    });

    it('constructs a File with name, size, type and blob content', () => {
        var file = new buffer.File(['hello'], 'greeting.txt', { type: 'text/plain' });

        assert.ok(file instanceof buffer.File);
        assert.ok(file instanceof File);
        assert.strictEqual(file.name, 'greeting.txt');
        assert.strictEqual(file.size, 5);
        assert.strictEqual(file.type, 'text/plain');
        assert.strictEqual(typeof file.text, 'function');
    });
});
