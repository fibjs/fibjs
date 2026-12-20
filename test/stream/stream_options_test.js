'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const stream = require('stream');

function waitClose(streamToWait, ms = 1000) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('close timeout')), ms);
        streamToWait.once('close', () => {
            clearTimeout(timer);
            resolve();
        });
    });
}

describe('stream options: autoDestroy and signal', () => {
    it('autoDestroy defaults to true and emits close after finish', async () => {
        const events = [];
        const w = new stream.Writable({
            write(chunk, encoding, callback) { callback(); },
        });
        w.on('finish', () => events.push('finish'));
        w.on('close', () => events.push('close'));

        const closed = waitClose(w);
        w.end('x');
        await closed;

        assert.deepStrictEqual(events, ['finish', 'close']);
        assert.strictEqual(w.destroyed, true);
    });

    it('autoDestroy: false keeps the stream alive after finish', async () => {
        const events = [];
        const w = new stream.Writable({
            autoDestroy: false,
            write(chunk, encoding, callback) { callback(); },
        });
        w.on('finish', () => events.push('finish'));
        w.on('close', () => events.push('close'));

        w.end('x');
        await new Promise((resolve) => setTimeout(resolve, 30));

        assert.deepStrictEqual(events, ['finish']);
        assert.strictEqual(w.destroyed, false);
        w.destroy();
    });

    it('autoDestroy emits close after end for Readable', async () => {
        const r = new stream.Readable({
            read() { this.push('x'); this.push(null); },
        });
        const chunks = [];
        r.on('data', (chunk) => chunks.push(chunk.toString()));

        await waitClose(r);
        assert.deepStrictEqual(chunks, ['x']);
        assert.strictEqual(r.destroyed, true);
    });

    it('autoDestroy for Duplex waits for both sides to finish', async () => {
        const d = new stream.Duplex({
            read() { this.push(null); },
            write(chunk, encoding, callback) { callback(); },
        });
        const closed = waitClose(d);
        d.resume();
        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.strictEqual(d.destroyed, false);
        d.end('x');
        await closed;
        assert.strictEqual(d.destroyed, true);
    });

    it('options.signal destroys the stream when aborted', async () => {
        const ac = new AbortController();
        const r = new stream.Readable({
            signal: ac.signal,
            read() {},
        });
        r.on('error', () => { });
        const closed = waitClose(r);
        ac.abort();
        await closed;
        assert.strictEqual(r.destroyed, true);
    });

    it('options.signal on Duplex subscribes once and destroys once', async () => {
        const ac = new AbortController();
        let destroys = 0;
        const d = new stream.Duplex({
            signal: ac.signal,
            read() {},
            write(chunk, encoding, callback) { callback(); },
        });
        d.on('error', () => { });
        const originalDestroy = d._destroy;
        d._destroy = function (err, cb) {
            destroys++;
            originalDestroy.call(this, err, cb);
        };
        const closed = waitClose(d);
        ac.abort();
        await closed;
        assert.strictEqual(destroys, 1);
    });

    it('stream.addAbortSignal still works as a module function', async () => {
        const ac = new AbortController();
        const w = new stream.Writable({
            write(chunk, encoding, callback) { callback(); },
        });
        w.on('error', () => { });
        assert.strictEqual(stream.addAbortSignal(ac.signal, w), w);
        const closed = waitClose(w);
        ac.abort();
        await closed;
        assert.strictEqual(w.destroyed, true);
    });
});
