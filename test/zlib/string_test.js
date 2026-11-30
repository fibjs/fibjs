// String-argument compatibility surface of the zlib one-shot forms.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var zlib = require('zlib');
var io = require('io');
var fs = require('fs');
var path = require('path');
var coroutine = require('coroutine');

var M = 102400;
var b = Buffer.alloc(M);

var i;

for (i = 0; i < M; i++)
    b[i] = Math.random() * 70 + 33;

describe('string arguments (compat surface)', () => {
    const text = 'hello, world';

    it('zlib: sync forms accept string data', () => {
        assert.equal(zlib.gunzipSync(zlib.gzipSync(text)).toString(), text);
        assert.equal(zlib.inflateSync(zlib.deflateSync(text)).toString(), text);
        assert.equal(zlib.inflateRawSync(zlib.deflateRawSync(text)).toString(), text);
        assert.equal(zlib.gunzipSync(zlib.gzipSync(text, { level: 1 })).toString(), text);
        assert.equal(zlib.inflateSync(zlib.deflateSync(text, { level: 1 })).toString(), text);
        assert.equal(zlib.inflateRawSync(zlib.deflateRawSync(text, { level: 1 })).toString(), text);
        assert.equal(zlib.unzipSync(zlib.zipSync(text)).toString(), text);
        assert.equal(zlib.unzipSync(zlib.zipSync(text, { level: 1 })).toString(), text);
    });

    it('zlib: async forms accept string data (sync invocation and callback)', () => {
        assert.equal(zlib.gunzip(zlib.gzip(text)).toString(), text);
        assert.equal(zlib.inflate(zlib.deflate(text)).toString(), text);
        assert.equal(zlib.inflateRaw(zlib.deflateRaw(text)).toString(), text);
        assert.equal(zlib.unzip(zlib.zip(text)).toString(), text);

        var cbData = null;
        zlib.gzip(text, (err, buf) => {
            cbData = buf;
        });

        for (var i = 0; i < 200 && !cbData; i++)
            coroutine.sleep(10);

        assert.ok(cbData, 'the callback form must deliver the compressed data');
        assert.equal(zlib.gunzipSync(cbData).toString(), text);
    });

    it('zlib: *To forms accept string data', () => {
        var stm;

        stm = new io.MemoryStream();
        zlib.deflateTo(text, stm);
        stm.rewind();
        assert.equal(zlib.inflateSync(stm.readAll()).toString(), text);

        stm = new io.MemoryStream();
        zlib.gzipTo(text, stm);
        stm.rewind();
        assert.equal(zlib.gunzipSync(stm.readAll()).toString(), text);

        stm = new io.MemoryStream();
        zlib.zipTo(text, stm);
        stm.rewind();
        assert.equal(zlib.unzipSync(stm.readAll()).toString(), text);

        stm = new io.MemoryStream();
        zlib.deflateRawTo(text, stm);
        stm.rewind();
        assert.equal(zlib.inflateRawSync(stm.readAll()).toString(), text);
    });
});
