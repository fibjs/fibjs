// Write-queue/backpressure and pipe destination cases moved out of
// stream_test.js to keep the file under the line budget.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');
var coroutine = require('coroutine');
var path = require('path');
var fs = require('fs');
var net = require('net');
var io = require('io');
var stream = require('stream');
var test_util = require('../test_util');

var vmid = coroutine.vmid;

describe('backpressure and pipe', () => {
    after(() => {
        test_util.cleanup();
    });

    describe("write queue and backpressure", () => {
        it("write queue preserves order", () => {
            var port = 29100 + vmid;
            var receivedData = '';
            var serverReady = new coroutine.Event();
            var serverDone = new coroutine.Event();

            var s = new net.Socket(net.AF_INET);
            s.bind(port);
            s.listen();
            test_util.push(s);

            coroutine.start(() => {
                try {
                    var conn = s.accept();
                    serverReady.set();
                    var buf;
                    while ((buf = conn.read()) !== null)
                        receivedData += buf.toString();
                    serverDone.set();
                } catch (e) { }
            });

            var client = new net.Socket(net.AF_INET);
            client.connect(port, '127.0.0.1');
            test_util.push(client);
            serverReady.wait();

            // Rapid writes — write queue must preserve FIFO order
            for (var i = 0; i < 100; i++)
                client.write(String(i).padStart(4, '0'));

            client.close();
            serverDone.wait();

            for (var i = 0; i < 100; i++)
                assert.equal(receivedData.substr(i * 4, 4), String(i).padStart(4, '0'));
        });

        it("write returns false when buffer reaches highWaterMark", () => {
            var port = 29110 + vmid;
            var serverReady = new coroutine.Event();

            var s = new net.Socket(net.AF_INET);
            s.bind(port);
            s.listen();
            test_util.push(s);

            coroutine.start(() => {
                try {
                    var conn = s.accept();
                    serverReady.set();
                    while (conn.read() !== null);
                } catch (e) { }
            });

            var client = new net.Socket(net.AF_INET);
            client.connect(port, '127.0.0.1');
            test_util.push(client);
            serverReady.wait();

            // Small write below highWaterMark (16384): should return true
            var small = Buffer.alloc(100, 0x41);
            assert.strictEqual(client.write(small), true);

            // Write exactly at highWaterMark: should return false (backpressure)
            var big = Buffer.alloc(16384, 0x42);
            assert.strictEqual(client.write(big), false);

            // After drain, write below threshold returns true again
            var drainEvent = new coroutine.Event();
            client.on('drain', () => drainEvent.set());
            drainEvent.wait();
            assert.strictEqual(client.write(small), true);

            client.close();
        });

        it("drain event fires after backpressure clears", () => {
            var port = 29120 + vmid;
            var serverReady = new coroutine.Event();
            var drainFired = false;
            var drainEvent = new coroutine.Event();

            var s = new net.Socket(net.AF_INET);
            s.bind(port);
            s.listen();
            test_util.push(s);

            coroutine.start(() => {
                try {
                    var conn = s.accept();
                    serverReady.set();
                    while (conn.read() !== null);
                } catch (e) { }
            });

            var client = new net.Socket(net.AF_INET);
            client.connect(port, '127.0.0.1');
            test_util.push(client);
            serverReady.wait();

            client.on('drain', () => {
                drainFired = true;
                drainEvent.set();
            });

            var chunk = Buffer.alloc(16384, 0x42);
            var ret = client.write(chunk);
            assert.strictEqual(ret, false);

            drainEvent.wait();
            assert.ok(drainFired);

            client.close();
        });

        it("all writes complete without data loss", () => {
            var port = 29130 + vmid;
            var serverBufs = [];
            var serverReady = new coroutine.Event();
            var serverDone = new coroutine.Event();

            var s = new net.Socket(net.AF_INET);
            s.bind(port);
            s.listen();
            test_util.push(s);

            coroutine.start(() => {
                try {
                    var conn = s.accept();
                    serverReady.set();
                    var buf;
                    while ((buf = conn.read()) !== null)
                        serverBufs.push(buf);
                    serverDone.set();
                } catch (e) { }
            });

            var client = new net.Socket(net.AF_INET);
            client.connect(port, '127.0.0.1');
            test_util.push(client);
            serverReady.wait();

            // Write 1000 chunks of varying content
            var expectedBufs = [];
            for (var i = 0; i < 1000; i++) {
                var chunk = Buffer.from('msg_' + String(i).padStart(6, '0') + '_');
                expectedBufs.push(chunk);
                client.write(chunk);
            }
            var expected = Buffer.concat(expectedBufs);

            client.close();
            serverDone.wait();

            var serverBuf = Buffer.concat(serverBufs);
            assert.strictEqual(serverBuf.length, expected.length);
            assert.strictEqual(serverBuf.compare(expected), 0);
        });

        it("manual pipe with backpressure pause/resume", () => {
            var port1 = 29140 + vmid;
            var port2 = 29141 + vmid;
            var totalBytes = 0;
            var serverReady1 = new coroutine.Event();
            var serverReady2 = new coroutine.Event();
            var done = new coroutine.Event();

            // Destination server: consumer
            var s2 = new net.Socket(net.AF_INET);
            s2.bind(port2);
            s2.listen();
            test_util.push(s2);

            coroutine.start(() => {
                try {
                    var conn = s2.accept();
                    serverReady2.set();
                    var buf;
                    while ((buf = conn.read()) !== null)
                        totalBytes += buf.length;
                    done.set();
                } catch (e) { }
            });

            // Source server: fast producer
            var s1 = new net.Socket(net.AF_INET);
            s1.bind(port1);
            s1.listen();
            test_util.push(s1);

            coroutine.start(() => {
                try {
                    var conn = s1.accept();
                    serverReady1.set();
                    var chunk = Buffer.alloc(8192, 0x43);
                    for (var i = 0; i < 16; i++)
                        conn.write(chunk);
                    conn.close();
                } catch (e) { }
            });

            var src = new net.Socket(net.AF_INET);
            src.connect(port1, '127.0.0.1');
            test_util.push(src);
            serverReady1.wait();

            var dest = new net.Socket(net.AF_INET);
            dest.connect(port2, '127.0.0.1');
            test_util.push(dest);
            serverReady2.wait();

            // Manual pipe with backpressure: pause src when write returns false
            var pauseCount = 0;
            src.on('data', (chunk) => {
                if (false === dest.write(chunk)) {
                    pauseCount++;
                    src.pause();
                }
            });

            dest.on('drain', () => {
                src.resume();
            });

            src.on('end', () => {
                dest.close();
            });

            src.on('close', () => {
                if (!done.isSet())
                    dest.close();
            });

            done.wait();

            assert.strictEqual(totalBytes, 8192 * 16);
        });

        it("legacy stream errors carry code and type", async () => {
            const nextError = (emitter, trigger) => new Promise((resolve) => {
                emitter.once('error', resolve);
                trigger();
            });

            var writable = new stream.Writable({
                write(chunk, encoding, cb) {
                    cb();
                }
            });

            var err = await nextError(writable, () => writable.pipe());
            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ERR_STREAM_CANNOT_PIPE');

            var writeAfterEnd = new stream.Writable({
                write(chunk, encoding, cb) {
                    cb();
                }
            });
            writeAfterEnd.end();
            var writeAfterEndEvent = nextError(writeAfterEnd, () => {
                writeAfterEnd.write('x', (cbErr) => {
                    assert.ok(cbErr instanceof Error);
                    assert.equal(cbErr.code, 'ERR_STREAM_WRITE_AFTER_END');
                });
            });
            err = await writeAfterEndEvent;
            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ERR_STREAM_WRITE_AFTER_END');

            var nullChunk = new stream.Writable({
                write(chunk, encoding, cb) {
                    cb();
                }
            });
            err = await nextError(nullChunk, () => {
                nullChunk.write(null, (cbErr) => {
                    assert.ok(cbErr instanceof TypeError);
                    assert.equal(cbErr.code, 'ERR_STREAM_NULL_VALUES');
                });
            });
            assert.ok(err instanceof TypeError);
            assert.equal(err.code, 'ERR_STREAM_NULL_VALUES');

            var invalidChunk = new stream.Writable({
                write(chunk, encoding, cb) {
                    cb();
                }
            });
            err = await nextError(invalidChunk, () => {
                invalidChunk.write({}, (cbErr) => {
                    assert.ok(cbErr instanceof TypeError);
                    assert.equal(cbErr.code, 'ERR_INVALID_ARG_TYPE');
                });
            });
            assert.ok(err instanceof TypeError);
            assert.equal(err.code, 'ERR_INVALID_ARG_TYPE');

            assert.throws(() => writable.setDefaultEncoding('bogus'), (e) => {
                assert.ok(e instanceof TypeError);
                assert.equal(e.code, 'ERR_UNKNOWN_ENCODING');
                return true;
            });

            var readable = new stream.Readable({
                read() {}
            });
            err = await nextError(readable, () => readable.push({}));
            assert.ok(err instanceof TypeError);
            assert.equal(err.code, 'ERR_INVALID_ARG_TYPE');

            var endedReadable = new stream.Readable({
                read() {}
            });
            endedReadable.push(null);
            err = await nextError(endedReadable, () => endedReadable.push('x'));
            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ERR_STREAM_PUSH_AFTER_EOF');
        });

        it("legacy transform stream errors carry code and type", async () => {
            assert.throws(() => {
                new stream.Transform()._transform(Buffer.from('a'), 'buffer', function () {});
            }, (e) => {
                assert.ok(e instanceof Error);
                assert.equal(e.code, 'ERR_METHOD_NOT_IMPLEMENTED');
                return true;
            });

            var err = await new Promise((resolve) => {
                var tr = new stream.Transform({
                    transform(chunk, encoding, cb) {
                        cb(null, chunk);
                        cb(null, chunk);
                    }
                });

                tr.once('error', resolve);
                tr.resume();
                tr.write(Buffer.from('x'));
            });

            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ERR_MULTIPLE_CALLBACK');
        });
    });

    describe("pipe destination (union call forms)", () => {
        it("pipe copies into the destination and returns it", () => {
            var src = new io.MemoryStream();
            src.write(Buffer.from('piped'));
            src.rewind();

            var dst = new io.MemoryStream();
            assert.strictEqual(src.pipe(dst), dst);

            assert.ok(test_util.waitUntil(() => dst.size() === 5, 1000));
            dst.rewind();
            assert.strictEqual(dst.readAll().toString(), 'piped');
        });

        it("pipe accepts a node:stream destination", () => {
            // the node:stream layer produces pure-JS objects without a native
            // instance, so the destination parameter stays untyped and the
            // copy duck-types write()/on()/emit() (the MCP stdio shape)
            var src = new io.MemoryStream();
            src.write(Buffer.from('piped'));
            src.rewind();

            var dst = new stream.PassThrough();
            var chunks = [];
            dst.on('data', (data) => chunks.push(data.toString()));

            assert.strictEqual(src.pipe(dst), dst);

            assert.ok(test_util.waitUntil(() => chunks.join('') === 'piped', 1000));
            assert.strictEqual(chunks.join(''), 'piped');
        });

        it("pipe rejects a destination without the stream face", () => {
            var src = new io.MemoryStream();

            assert.throws(() => src.pipe('not-a-stream'), { name: 'TypeError' });
            assert.throws(() => src.pipe({}), { name: 'TypeError' });
            assert.throws(() => src.pipe(), { name: 'TypeError' });
        });
    });
});
