// Response.body Web compatibility: cancel(), async iteration and bodyUsed.
var { describe, it } = require('node:test');
var assert = require('assert');

describe('Response.body compatibility', () => {
    it('exposes cancel() and marks the body as used', async () => {
        var res = new Response('abc');

        assert.strictEqual(typeof res.body.cancel, 'function');
        assert.strictEqual(res.bodyUsed, false);

        var value = await res.body.cancel();
        assert.strictEqual(value, undefined);
        assert.strictEqual(res.bodyUsed, true);

        // Cancelling an already cancelled/closed body stays a no-op.
        assert.strictEqual(await res.body.cancel(), undefined);
    });

    it('iterates body chunks with Symbol.asyncIterator', async () => {
        var res = new Response('hello world');
        var chunks = [];

        assert.strictEqual(res.bodyUsed, false);
        assert.strictEqual(typeof res.body[Symbol.asyncIterator], 'function');

        for await (const chunk of res.body)
            chunks.push(chunk);

        assert.strictEqual(chunks.length > 0, true);
        assert.strictEqual(chunks.every((chunk) => Buffer.isBuffer(chunk)), true);
        assert.strictEqual(Buffer.concat(chunks).toString(), 'hello world');
        assert.strictEqual(res.bodyUsed, true);
    });

    it('returns done after the stream is consumed', async () => {
        var res = new Response('once');
        var iterator = res.body[Symbol.asyncIterator]();
        var first = await iterator.next();

        assert.strictEqual(first.done, false);
        assert.strictEqual(first.value.toString(), 'once');
        assert.strictEqual(res.bodyUsed, true);

        var second = await iterator.next();
        assert.strictEqual(second.done, true);
        assert.strictEqual(second.value, undefined);
    });
});
