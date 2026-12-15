// EventTarget / addEventListener option compatibility (boolean capture form).
var { describe, it } = require('node:test');
var assert = require('assert');

describe('EventTarget options compatibility', () => {
    it('accepts a boolean capture option on add and remove', () => {
        var target = new EventTarget();
        var calls = 0;

        function listener() {
            calls++;
        }

        assert.doesNotThrow(() => target.addEventListener('ping', listener, true));
        target.removeEventListener('ping', listener, true);
        target.emit('ping');
        assert.strictEqual(calls, 0);

        target.addEventListener('ping', listener, false);
        target.emit('ping');
        assert.strictEqual(calls, 1);
        target.removeEventListener('ping', listener, false);
        target.emit('ping');
        assert.strictEqual(calls, 1);
    });

    it('keeps the options object once form working', () => {
        var target = new EventTarget();
        var calls = 0;

        target.addEventListener('ping', () => calls++, { once: true });
        target.emit('ping');
        target.emit('ping');
        assert.strictEqual(calls, 1);
    });

    it('accepts boolean options on AbortSignal listeners', () => {
        var controller = new AbortController();
        var calls = 0;

        function listener() {
            calls++;
        }

        controller.signal.addEventListener('abort', listener, true);
        controller.abort();
        assert.strictEqual(calls, 1);

        var second = new AbortController();
        var removedCalls = 0;
        function removed() {
            removedCalls++;
        }

        second.signal.addEventListener('abort', removed, { once: true });
        second.signal.removeEventListener('abort', removed, true);
        second.abort();
        assert.strictEqual(removedCalls, 0);
    });
});
