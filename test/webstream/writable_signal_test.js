'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { WritableStream } = require('stream/web');

describe('WritableStreamDefaultController.signal', () => {
    it('exposes an AbortSignal aborted by stream.abort()', async () => {
        let controller;
        const stream = new WritableStream({
            start(c) { controller = c; },
        });

        assert.ok(controller.signal instanceof AbortSignal);
        assert.strictEqual(controller.signal.aborted, false);

        let abortEvent = null;
        controller.signal.addEventListener('abort', (e) => { abortEvent = e; });

        await stream.abort('stop-now');

        assert.strictEqual(controller.signal.aborted, true);
        assert.strictEqual(controller.signal.reason, 'stop-now');
        assert.ok(abortEvent);
        assert.strictEqual(abortEvent.type, 'abort');
    });

    it('does not abort the signal on controller.error() or close()', async () => {
        let errorController;
        const errored = new WritableStream({
            start(c) { errorController = c; },
        });
        errorController.error('boom');
        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.strictEqual(errorController.signal.aborted, false);

        let closeController;
        const closed = new WritableStream({
            start(c) { closeController = c; },
        });
        await closed.close();
        assert.strictEqual(closeController.signal.aborted, false);
    });

    it('runs the underlying sink abort callback and rejects the abort promise if it throws', async () => {
        let seen;
        const stream = new WritableStream({
            abort(reason) {
                seen = reason;
            },
        });
        await stream.abort('sink-reason');
        assert.strictEqual(seen, 'sink-reason');

        const failing = new WritableStream({
            abort() {
                throw new Error('abort failed');
            },
        });
        await assert.rejects(() => failing.abort('x'), /abort failed/);
    });
});
