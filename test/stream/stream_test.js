var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');
var coroutine = require('coroutine');
var path = require('path');
var fs = require('fs');
var net = require('net');
var io = require('io');
var stream = require('stream');
var test_util = require('../test_util');
var tmp = require('../_helpers/tmp');

var vmid = coroutine.vmid;

describe('state and events', () => {
    after(() => {
        test_util.cleanup();
    });

    describe("predicates", () => {
        it("answers null for a value that is not a stream", () => {
            for (const v of [undefined, null, {}, 1, 'str', []]) {
                assert.strictEqual(stream.isReadable(v), null);
                assert.strictEqual(stream.isWritable(v), null);
            }
        });

        it("recognises a JS readable and a JS writable", () => {
            const r = new stream.Readable({ read() {} });
            const w = new stream.Writable({ write(c, e, cb) { cb(); } });

            assert.strictEqual(stream.isReadable(r), true);
            assert.strictEqual(stream.isWritable(w), true);

            // the other side answers null, not false: a Readable has no
            // writable state at all, which is a different claim from "not
            // writable"
            assert.strictEqual(stream.isWritable(r), null);
            assert.strictEqual(stream.isReadable(w), null);
        });

        it("recognises a native stream", async () => {
            const fr = fs.openFile(__filename, 'r');

            assert.strictEqual(stream.isReadable(fr), true);
            assert.strictEqual(stream.isWritable(fr), true);
            assert.strictEqual(stream.isDestroyed(fr), false);

            fr.destroy();
            assert.strictEqual(stream.isReadable(fr), false);
        });

        it("recognises wrapped fs streams", async () => {
            const fr = fs.createReadStream(__filename);

            assert.strictEqual(stream.isReadable(fr), true);
            assert.strictEqual(stream.isWritable(fr), null);
            assert.strictEqual(stream.isDestroyed(fr), false);

            await new Promise(function (resolve, reject) {
                fr.on('open', resolve);
                fr.on('error', reject);
            });

            fr.destroy();
            assert.strictEqual(stream.isReadable(fr), false);
        });

        it("reports a destroyed stream", () => {
            const r = new stream.Readable({ read() {} });

            assert.strictEqual(stream.isDestroyed(r), false);
            r.destroy();
            assert.strictEqual(stream.isDestroyed(r), true);
            assert.strictEqual(stream.isReadable(r), false);
        });

        it("never returns null from isDisturbed or isErrored", () => {
            for (const v of [undefined, null, {}, 1]) {
                assert.strictEqual(stream.isDisturbed(v), false);
                assert.strictEqual(stream.isErrored(v), false);
            }

            assert.strictEqual(stream.isDisturbed(new stream.Readable({ read() {} })), false);
        });
    });

    describe("read/write state getters", () => {
        it("reports the read state of a fresh, filled and read stream", () => {
            const r = new stream.Readable({ read() {} });

            assert.strictEqual(r.readableEnded, false);
            assert.strictEqual(r.readableAborted, false);
            assert.strictEqual(r.readableDidRead, false);
            assert.strictEqual(r.readableFlowing, null);
            assert.strictEqual(r.readableLength, 0);
            assert.strictEqual(r.readableObjectMode, false);
            assert.strictEqual(r.readableEncoding, null);
            assert.strictEqual(r.errored, null);
            assert.strictEqual(r.closed, false);

            r.push('abc');
            assert.strictEqual(r.readableLength, 3);
            assert.strictEqual(r.readableDidRead, false);

            // a byte stream hands a Buffer back, as Node does
            assert.strictEqual(r.read().toString(), 'abc');
            assert.strictEqual(r.readableDidRead, true);
            assert.strictEqual(r.readableLength, 0);
        });

        it("reports object mode and the encoding", () => {
            assert.strictEqual(
                new stream.Readable({ objectMode: true, read() {} }).readableObjectMode, true);
            assert.strictEqual(
                new stream.Readable({ encoding: 'utf8', read() {} }).readableEncoding, 'utf8');
        });

        it("reports an aborted read and the error", () => {
            const r = new stream.Readable({ read() {} });
            r.on('error', () => {});
            r.destroy(new Error('boom'));

            assert.strictEqual(r.readableAborted, true);
            assert.ok(r.errored instanceof Error);
            assert.strictEqual(r.errored.message, 'boom');
        });

        it("reports the write state of a fresh, corked and ended stream", () => {
            const w = new stream.Writable({ write(c, e, cb) { cb(); } });

            assert.strictEqual(w.writableEnded, false);
            assert.strictEqual(w.writableFinished, false);
            assert.strictEqual(w.writableLength, 0);
            assert.strictEqual(w.writableCorked, 0);
            assert.strictEqual(w.writableNeedDrain, false);
            assert.strictEqual(w.writableObjectMode, false);

            w.cork();
            assert.strictEqual(w.writableCorked, 1);
            w.uncork();

            w.end();
            assert.strictEqual(w.writableEnded, true);
        });

        it("advances the write length while a chunk is pending", () => {
            let release;
            const w = new stream.Writable({
                write(c, e, cb) { release = cb; }
            });

            w.write('pending');
            assert.ok(w.writableLength > 0);
            release();
            assert.strictEqual(w.writableLength, 0);
            w.end();
        });

        it("marks the writable side finished once flushed", async () => {
            const w = new stream.Writable({ write(c, e, cb) { cb(); } });

            await new Promise((resolve) => {
                w.on('finish', resolve);
                w.end('data');
            });

            assert.strictEqual(w.writableFinished, true);
        });
    });

    describe("default highWaterMark", () => {
        it("reports the value new streams are created with", () => {
            assert.strictEqual(stream.getDefaultHighWaterMark(), 16384);
            assert.strictEqual(stream.getDefaultHighWaterMark(true), 16);

            assert.strictEqual(new stream.Readable({ read() {} }).readableHighWaterMark, 16384);
            assert.strictEqual(
                new stream.Readable({ objectMode: true, read() {} }).readableHighWaterMark, 16);
        });

        it("changes only the streams created afterwards", () => {
            const before = new stream.Readable({ read() {} });

            stream.setDefaultHighWaterMark(false, 1024);
            try {
                assert.strictEqual(stream.getDefaultHighWaterMark(), 1024);
                assert.strictEqual(new stream.Readable({ read() {} }).readableHighWaterMark, 1024);
                assert.strictEqual(before.readableHighWaterMark, 16384);
            } finally {
                stream.setDefaultHighWaterMark(false, 16384);
            }

            assert.strictEqual(new stream.Readable({ read() {} }).readableHighWaterMark, 16384);
        });

        it("rejects a bad value", () => {
            assert.throws(() => stream.setDefaultHighWaterMark(false, -1), TypeError);
            assert.throws(() => stream.setDefaultHighWaterMark(false, 'x'), TypeError);
        });
    });

    it("file data event", () => {
        var fn = tmp.path('stream-data-event-' + vmid);
        var testFile = fs.openFile(fn, 'w+');
        var receivedData = [];
        var dataEventCount = 0;
        var events = [];
        var done = new coroutine.Event();

        // Write data to trigger data events
        testFile.write('Hello, ');
        testFile.write('World!');
        testFile.write(' Test file data event.');
        testFile.rewind();

        // Register event handlers. Reading to EOF in flowing mode triggers
        // autoDestroy: the stream emits end, then close, and closes the fd.
        testFile.on('data', (data) => {
            receivedData.push(data.toString());
            dataEventCount++;
        });
        testFile.on('close', () => {
            events.push('close');
            done.set();
        });

        done.wait();

        // Verify that data events were triggered
        assert.equal(dataEventCount, 1);
        assert.deepEqual(receivedData, ['Hello, World! Test file data event.']);
        assert.deepEqual(events, ['close']);

        // The fd has been closed by autoDestroy, the handle is no longer usable
        assert.throws(() => testFile.rewind(), /file is closed/);

        // Reopen the file to verify the complete content
        assert.equal(fs.readFile(fn).toString(), 'Hello, World! Test file data event.');

        fs.unlink(fn);
    });

    it("stream setEncoding and read", () => {
        var fn = tmp.path('stream-enc-' + vmid);

        // Write UTF-8 content with multibyte characters
        var content = 'Hello, 世界! 🌍 café';
        fs.writeFile(fn, content);

        // read without encoding returns Buffer
        var f = fs.openFile(fn);
        var result = f.read();
        assert.ok(Buffer.isBuffer(result));
        assert.equal(result.toString(), content);
        f.close();

        // read with setEncoding returns string
        f = fs.openFile(fn);
        f.setEncoding('utf8');
        result = f.read();
        assert.equal(typeof result, 'string');
        assert.equal(result, content);
        f.close();

        // readBuffer always returns Buffer regardless of encoding
        f = fs.openFile(fn);
        f.setEncoding('utf8');
        result = f.readBuffer();
        assert.ok(Buffer.isBuffer(result));
        assert.equal(result.toString(), content);
        f.close();

        fs.unlink(fn);
    });

    it("stream setEncoding with data event", () => {
        var fn = tmp.path('stream-enc-event-' + vmid);
        var content = 'Hello, 世界!';
        fs.writeFile(fn, content);

        var f = fs.openFile(fn);
        f.setEncoding('utf8');

        var receivedData = [];
        f.on('data', (data) => {
            // data event should emit strings when encoding is set
            assert.equal(typeof data, 'string');
            receivedData.push(data);
        });

        assert.ok(test_util.waitUntil(() => receivedData.join('') === content, 1000));

        assert.equal(receivedData.join(''), content);

        f.close();
        fs.unlink(fn);
    });

    it("stream write with encoding", () => {
        var fn = tmp.path('stream-enc-write-' + vmid);

        // write string with default utf8 encoding
        var f = fs.openFile(fn, 'w+');
        f.write('Hello, 世界!');
        f.rewind();
        var result = f.read();
        assert.ok(Buffer.isBuffer(result));
        assert.equal(result.toString(), 'Hello, 世界!');

        // write string with hex encoding
        f.rewind();
        f.truncate(0);
        f.write('48656c6c6f', 'hex');
        f.rewind();
        result = f.read();
        assert.equal(result.toString(), 'Hello');

        // write string with base64 encoding
        f.rewind();
        f.truncate(0);
        f.write('SGVsbG8=', 'base64');
        f.rewind();
        result = f.read();
        assert.equal(result.toString(), 'Hello');

        f.close();
        fs.unlink(fn);
    });

    it("stream read with setEncoding on MemoryStream", () => {
        var stm = new io.MemoryStream();

        // Write multibyte UTF-8 content: "Hi中!🌍"
        // "中" = E4 B8 AD, "🌍" = F0 9F 8C 8D
        stm.write(Buffer.from([0x48, 0x69, 0xE4, 0xB8, 0xAD, 0x21,
            0xF0, 0x9F, 0x8C, 0x8D]));
        stm.rewind();

        // Without encoding, read returns Buffer
        var result = stm.read();
        assert.ok(Buffer.isBuffer(result));
        assert.equal(result.toString(), 'Hi中!🌍');

        // With encoding, read returns string
        stm.rewind();
        stm.setEncoding('utf-8');
        result = stm.read();
        assert.equal(typeof result, 'string');
        assert.equal(result, 'Hi中!🌍');

        // readBuffer always returns Buffer
        stm.rewind();
        result = stm.readBuffer();
        assert.ok(Buffer.isBuffer(result));
        assert.equal(result.toString(), 'Hi中!🌍');
    });

    it("stream setEncoding data event on MemoryStream", () => {
        var stm = new io.MemoryStream();
        var content = 'Hello, 世界!🌍';
        stm.write(Buffer.from(content));
        stm.rewind();

        stm.setEncoding('utf-8');

        var receivedData = [];
        stm.on('data', (data) => {
            assert.equal(typeof data, 'string');
            receivedData.push(data);
        });

        assert.ok(test_util.waitUntil(() => receivedData.join('') === content, 1000));
        assert.equal(receivedData.join(''), content);
    });

    it("stream setEncoding with incomplete multibyte fragments over TCP", () => {
        var port = 28900 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();

        client.setEncoding('utf-8');

        var received = [];
        var closeEvent = new coroutine.Event();

        client.on('data', function (data) {
            assert.equal(typeof data, 'string');
            received.push(data);
        });

        client.on('close', function () {
            closeEvent.set();
        });

        // "中" = E4 B8 AD, "🌍" = F0 9F 8C 8D
        // Send "Hi" + first 2 bytes of "中"
        serverConn.send(Buffer.from([0x48, 0x69, 0xE4, 0xB8]));
        // The incomplete sequence is held back: only "Hi" is decoded so far.
        assert.ok(test_util.waitUntil(() => received.join('') === 'Hi', 1000));

        // Send last byte of "中" + "!" + first byte of 🌍
        serverConn.send(Buffer.from([0xAD, 0x21, 0xF0]));
        assert.ok(test_util.waitUntil(() => received.join('') === 'Hi中!', 1000));

        // Send remaining 3 bytes of 🌍
        serverConn.send(Buffer.from([0x9F, 0x8C, 0x8D]));
        assert.ok(test_util.waitUntil(() => received.join('') === 'Hi中!🌍', 1000));

        serverConn.close();
        closeEvent.wait();

        // Decoder should reassemble incomplete multibyte fragments across chunks
        assert.equal(received.join(''), 'Hi中!🌍');

    });

    it("stream setEncoding with incomplete GBK fragments over TCP", () => {
        var port = 28910 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();

        client.setEncoding('gbk');

        var received = [];
        var closeEvent = new coroutine.Event();

        client.on('data', function (data) {
            assert.equal(typeof data, 'string');
            received.push(data);
        });

        client.on('close', function () {
            closeEvent.set();
        });

        // GBK: "中" = D6 D0, "国" = B9 FA, "人" = C8 CB
        // Send "A" + half of "中"
        serverConn.send(Buffer.from([0x41, 0xD6]));
        // The incomplete GBK lead byte is held back: only "A" is decoded.
        assert.ok(test_util.waitUntil(() => received.join('') === 'A', 1000));

        // Send complete "中" + half of "国"
        serverConn.send(Buffer.from([0xD0, 0xB9]));
        assert.ok(test_util.waitUntil(() => received.join('') === 'A中', 1000));

        // Send complete "国" + complete "人"
        serverConn.send(Buffer.from([0xFA, 0xC8, 0xCB]));
        assert.ok(test_util.waitUntil(() => received.join('') === 'A中国人', 1000));

        serverConn.close();
        closeEvent.wait();

        assert.equal(received.join(''), 'A中国人');

    });

    it("stream readable event on MemoryStream", () => {
        var stm = new io.MemoryStream();
        stm.write("hello world");
        stm.rewind();
        stm.setEncoding("utf8");

        var chunks = [];
        var readableCount = 0;
        var readableDone = new coroutine.Event();

        stm.on("readable", () => {
            readableCount++;
            var chunk;
            while ((chunk = stm.read()) !== null) {
                chunks.push(chunk);
            }
            readableDone.set();
        });

        readableDone.wait();
        assert.equal(chunks.join(""), "hello world");
        assert.equal(typeof chunks[0], "string");
    });

    it("stream readable read(n) on MemoryStream", () => {
        var stm = new io.MemoryStream();
        stm.write("abcdefghij"); // 10 bytes
        stm.rewind();

        var chunks = [];
        var readableDone = new coroutine.Event();

        stm.on("readable", () => {
            var chunk;
            while ((chunk = stm.read(3)) !== null) {
                chunks.push(chunk);
            }
            // remaining 1 byte, read(3) returns null, read() gets it
            chunk = stm.read();
            if (chunk !== null)
                chunks.push(chunk);
            readableDone.set();
        });

        readableDone.wait();

        // Should get: [abc], [def], [ghi], [j]
        assert.equal(chunks.length, 4);
        assert.deepEqual(chunks[0], Buffer.from("abc"));
        assert.deepEqual(chunks[1], Buffer.from("def"));
        assert.deepEqual(chunks[2], Buffer.from("ghi"));
        assert.deepEqual(chunks[3], Buffer.from("j"));
    });

    it("stream readable raw buffer on MemoryStream", () => {
        var stm = new io.MemoryStream();
        stm.write("raw data");
        stm.rewind();

        var chunks = [];
        var readableDone = new coroutine.Event();

        stm.on("readable", () => {
            var chunk;
            while ((chunk = stm.read()) !== null) {
                chunks.push(chunk);
            }
            readableDone.set();
        });

        readableDone.wait();
        assert.ok(Buffer.isBuffer(chunks[0]));
        assert.equal(chunks[0].toString(), "raw data");
    });

    it("stream readable with incomplete multibyte over TCP", () => {
        var port = 28920 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();

        client.setEncoding('utf8');

        var received = [];
        var closeEvent = new coroutine.Event();

        client.on("readable", () => {
            var chunk;
            while ((chunk = client.read()) !== null) {
                assert.equal(typeof chunk, "string");
                received.push(chunk);
            }
        });

        client.on("close", () => {
            closeEvent.set();
        });

        // "中" = E4 B8 AD, send split across packets
        serverConn.send(Buffer.from([0x48, 0x69, 0xE4])); // "Hi" + half of "中"
        assert.ok(test_util.waitUntil(() => received.join('') === 'Hi', 1000));
        serverConn.send(Buffer.from([0xB8, 0xAD, 0x21])); // rest of "中" + "!"
        assert.ok(test_util.waitUntil(() => received.join('') === 'Hi中!', 1000));

        serverConn.close();
        closeEvent.wait();

        assert.equal(received.join(''), 'Hi中!');

    });

    it("stream pause stops data events over TCP", () => {
        var port = 28930 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        var received = [];
        var pauseAfterSecond = false;

        client.on('data', function (data) {
            received.push(data.toString());
            // Pause inside the data handler after receiving chunk2
            // This ensures the reader is not in readBuffer when we pause,
            // so subsequent reads are truly stopped.
            if (received.length === 2) {
                client.pause();
                pauseAfterSecond = true;
            }
        });

        // Send first chunk
        serverConn.send(Buffer.from("chunk1"));
        assert.ok(test_util.waitUntil(() => received.length === 1, 1000));

        // Send second chunk - pause will be called in data handler
        serverConn.send(Buffer.from("chunk2"));
        assert.ok(test_util.waitUntil(() => pauseAfterSecond, 1000));

        assert.ok(pauseAfterSecond);
        assert.equal(received.length, 2);
        assert.equal(received[0], 'chunk1');
        assert.equal(received[1], 'chunk2');

        // Send third chunk while paused - should NOT trigger data event
        serverConn.send(Buffer.from("chunk3"));
        // Negative observation window: give a paused reader a chance to
        // deliver if it were still reading.
        coroutine.sleep(50);

        // No new data events should have been received
        assert.equal(received.length, 2);

        // Resume the stream
        client.resume();

        // Wait for the buffered data to be delivered
        assert.ok(test_util.waitUntil(() => received.join('').indexOf('chunk3') >= 0, 1000));

        // After resume, chunk3 should be delivered
        assert.ok(received.length >= 3);
        assert.ok(received.join('').indexOf('chunk3') >= 0);

    });

    it("stream pause/resume on MemoryStream", () => {
        var stm = new io.MemoryStream();
        stm.write("hello world, this is a test for pause and resume");
        stm.rewind();

        var received = [];
        var firstDataEvent = new coroutine.Event();

        stm.on('data', (data) => {
            received.push(data.toString());
            firstDataEvent.set();
        });

        // Wait for first data event
        firstDataEvent.wait();
        var countAfterFirst = received.length;
        assert.ok(countAfterFirst >= 1);

        // Pause should stop further events
        stm.pause();

        // Resume
        stm.resume();
        assert.ok(test_util.waitUntil(
            () => received.join('') === 'hello world, this is a test for pause and resume', 1000));

        // All data should have been received
        assert.equal(received.join(''), 'hello world, this is a test for pause and resume');
    });

    it("stream readable mode backpressure (drain)", () => {
        var port = 28940 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();

        var allData = '';
        var readableCount = 0;

        client.on("readable", () => {
            readableCount++;
            var chunk;
            while ((chunk = client.read()) !== null) {
                allData += chunk.toString();
            }
        });

        // Send data exceeding the default highWaterMark (16384)
        var bigChunk = Buffer.alloc(8192, 0x41); // 'A' * 8192
        for (var i = 0; i < 3; i++) {
            serverConn.send(bigChunk);
            assert.ok(test_util.waitUntil(() => allData.length >= 8192 * (i + 1), 1000));
        }

        serverConn.close();

        assert.ok(test_util.waitUntil(() => allData.length === 8192 * 3, 1000));

        // All data should eventually be received through readable events
        assert.equal(allData.length, 8192 * 3);
        assert.ok(readableCount >= 1);

    });

    it("pause in data handler stops next data immediately", () => {
        var port = 28950 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        var received = [];

        client.on('data', function (data) {
            received.push(data.toString());
            // Pause after first data event, like Node.js readline does
            client.pause();
        });

        // Send chunk, handler will pause immediately
        serverConn.send(Buffer.from("first"));
        assert.ok(test_util.waitUntil(() => received.length === 1, 1000));

        assert.equal(received.length, 1);
        assert.equal(received[0], 'first');

        // Send more while paused
        serverConn.send(Buffer.from("second"));
        // Negative observation window: paused stream must not deliver.
        coroutine.sleep(50);

        // Should still be 1 - no data events while paused
        assert.equal(received.length, 1);

        // Resume - handler will pause again after receiving
        client.resume();
        assert.ok(test_util.waitUntil(() => received.length === 2, 1000));

        assert.equal(received.length, 2);
        assert.equal(received[1], 'second');

        // Still paused after second handler ran
        serverConn.send(Buffer.from("third"));
        // Negative observation window: paused stream must not deliver.
        coroutine.sleep(50);
        assert.equal(received.length, 2);

        // Resume again
        client.resume();
        assert.ok(test_util.waitUntil(() => received.length === 3, 1000));

        assert.equal(received.length, 3);
        assert.equal(received[2], 'third');

    });

    it("data events are sequential, not concurrent", () => {
        var port = 28960 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        var inHandler = false;
        var concurrentCount = 0;
        var totalCount = 0;
        var chunks = [];

        client.on('data', (data) => {
            if (inHandler) concurrentCount++;
            inHandler = true;

            totalCount++;
            chunks.push(data.toString());

            inHandler = false;
        });

        // Send one chunk at a time and wait for its data event before sending
        // the next, so each chunk must be delivered in its own handler turn.
        for (var i = 0; i < 5; i++) {
            serverConn.send(Buffer.from("chunk" + i));
            assert.ok(test_util.waitUntil(() => totalCount === i + 1, 1000));
        }

        assert.equal(concurrentCount, 0);
        assert.equal(totalCount, 5);
        assert.deepEqual(chunks, ['chunk0', 'chunk1', 'chunk2', 'chunk3', 'chunk4']);

    });

    it("multiple pause/resume cycles over TCP", () => {
        var port = 28970 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        var received = [];
        var pauseCount = 0;

        // Pause inside handler so reader is guaranteed to stop
        client.on('data', function (data) {
            received.push(data.toString());
            client.pause();
        });

        // Cycle 1: send, handler pauses after receiving
        serverConn.send(Buffer.from("a1"));
        assert.ok(test_util.waitUntil(() => received.length === 1, 1000));
        assert.equal(received.length, 1);
        assert.equal(received[0], 'a1');

        // Cycle 2: send while paused, verify nothing, resume
        serverConn.send(Buffer.from("b1"));
        // Negative observation window: paused stream must not deliver.
        coroutine.sleep(50);
        assert.equal(received.length, 1);
        client.resume();
        assert.ok(test_util.waitUntil(() => received.length === 2, 1000));
        assert.equal(received.length, 2);
        assert.equal(received[1], 'b1');

        // Cycle 3: send multiple while paused, resume gets them
        serverConn.send(Buffer.from("c1"));
        serverConn.send(Buffer.from("c2"));
        // Negative observation window: paused stream must not deliver.
        coroutine.sleep(50);
        assert.equal(received.length, 2);
        client.resume();
        assert.ok(test_util.waitUntil(() => received.join('').indexOf('c1') >= 0, 1000));
        // Handler pauses after first recv, so c1 received, c2 pending
        assert.equal(received.length, 3);
        client.resume();
        assert.ok(test_util.waitUntil(() => received.join('').indexOf('c2') >= 0, 1000));
        var all = received.join('');
        assert.ok(all.indexOf('c1') >= 0);
        assert.ok(all.indexOf('c2') >= 0);

        // Cycle 4: rapid pause/resume (resume undoes the handler's pause)
        serverConn.send(Buffer.from("d1"));
        assert.ok(test_util.waitUntil(() => received.join('').indexOf('d1') >= 0, 1000));
        // Handler received d1 and paused
        assert.ok(received.join('').indexOf('d1') >= 0);
        client.resume();

    });

    it("readable mode: read() drains buffer and resumes reader", () => {
        var port = 28980 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        var chunks = [];
        var readableEvents = 0;

        client.on("readable", () => {
            readableEvents++;
            var chunk;
            while ((chunk = client.read()) !== null) {
                chunks.push(chunk.toString());
            }
        });

        // Send small data - should buffer and emit readable
        serverConn.send(Buffer.from("hello"));
        assert.ok(test_util.waitUntil(() => chunks.join('') === 'hello', 1000));
        assert.ok(readableEvents >= 1);
        assert.ok(chunks.length >= 1);
        assert.equal(chunks.join(''), 'hello');

        // Send more data - reader should have resumed after drain
        serverConn.send(Buffer.from(" world"));
        assert.ok(test_util.waitUntil(() => chunks.join('') === 'hello world', 1000));
        assert.equal(chunks.join(''), 'hello world');

    });

    it("readable mode: read(n) partial reads", () => {
        var port = 28990 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        var chunks = [];

        client.on("readable", () => {
            // Read exactly 3 bytes at a time
            var chunk;
            while ((chunk = client.read(3)) !== null) {
                chunks.push(chunk.toString());
            }
        });

        // Send 9 bytes - should be readable as 3 x 3-byte chunks
        serverConn.send(Buffer.from("abcdefghi"));
        assert.ok(test_util.waitUntil(() => chunks.length === 3, 1000));

        assert.equal(chunks.length, 3);
        assert.equal(chunks[0], 'abc');
        assert.equal(chunks[1], 'def');
        assert.equal(chunks[2], 'ghi');

    });

    it("readable mode: highWaterMark causes drain, read() resumes", () => {
        var port = 29000 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();

        var totalRead = 0;
        var readableEvents = 0;

        client.on("readable", () => {
            readableEvents++;
            var chunk;
            while ((chunk = client.read()) !== null) {
                totalRead += chunk.length;
            }
        });

        // Send much more than highWaterMark (16384): two chunks fill the
        // buffer, and read() must resume the reader for the rest.
        var chunk = Buffer.alloc(8192, 0x42); // 'B' * 8192
        serverConn.send(chunk);
        serverConn.send(chunk);
        assert.ok(test_util.waitUntil(() => totalRead >= 8192 * 2, 1000));

        for (var i = 0; i < 3; i++)
            serverConn.send(chunk);

        serverConn.close();
        assert.ok(test_util.waitUntil(() => totalRead === 8192 * 5, 1000));

        // All data must eventually be received despite drain pauses
        assert.equal(totalRead, 8192 * 5);
        // Should have multiple readable events (drain + resume cycles)
        assert.ok(readableEvents >= 2);

    });

    it("pause does not lose data on MemoryStream", () => {
        var stm = new io.MemoryStream();
        stm.write("abcdefghijklmnopqrstuvwxyz");
        stm.rewind();

        var received = [];
        var pauseOnce = false;

        stm.on('data', (data) => {
            received.push(data.toString());
            if (!pauseOnce) {
                pauseOnce = true;
                stm.pause();
            }
        });

        // Wait for first data event + pause
        assert.ok(test_util.waitUntil(() => received.length === 1, 1000));
        assert.equal(received.length, 1);

        // Resume to get remaining data
        stm.resume();
        assert.ok(test_util.waitUntil(
            () => received.join('') === 'abcdefghijklmnopqrstuvwxyz', 1000));

        // All data should be received, nothing lost
        assert.equal(received.join(''), 'abcdefghijklmnopqrstuvwxyz');
    });

    it("ref/unref controls process exit behavior", () => {
        var port = 29010 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        // Start flowing mode
        var received = '';
        client.on('data', (data) => received += data.toString());

        // unref()/ref() only change whether the stream keeps the process
        // alive; the stream itself keeps working either way.
        assert.strictEqual(client.unref(), client);
        serverConn.write('still flowing');
        assert.ok(test_util.waitUntil(() => received === 'still flowing', 1000));
        assert.equal(received, 'still flowing');

        // ref should work
        assert.strictEqual(client.ref(), client);

        // pause should unref implicitly
        client.pause();

        // resume should ref implicitly
        client.resume();

    });

    it("pause/resume with setEncoding", () => {
        var port = 29020 + vmid;
        var serverConn = null;
        var serverReady = new coroutine.Event();

        var s = new net.Socket(net.AF_INET);
        s.bind(port);
        s.listen();
        test_util.push(s);

        coroutine.start(function () {
            try {
                serverConn = s.accept();
                serverReady.set();
            } catch (e) { }
        });

        var client = new net.Socket(net.AF_INET);
        client.connect(port, '127.0.0.1');
        test_util.push(client);
        serverReady.wait();
        test_util.push(serverConn);

        client.setEncoding('utf8');

        var received = [];

        client.on('data', (data) => {
            assert.equal(typeof data, 'string');
            received.push(data);
            // Pause after first chunk
            if (received.length === 1) {
                client.pause();
            }
        });

        // Send first chunk with multibyte chars
        serverConn.send(Buffer.from('Hello, 世界!'));
        assert.ok(test_util.waitUntil(() => received.length === 1, 1000));
        assert.equal(received.length, 1);
        assert.equal(received[0], 'Hello, 世界!');

        // Send second chunk while paused
        serverConn.send(Buffer.from('你好'));
        // Negative observation window: paused stream must not deliver.
        coroutine.sleep(50);
        // Should not have received it yet
        assert.equal(received.length, 1);

        // Resume
        client.resume();
        assert.ok(test_util.waitUntil(() => received.length === 2, 1000));

        assert.equal(received.length, 2);
        assert.equal(received[1], '你好');

    });

});
