'use strict';

// Node.js-compatible fs.ReadStream / fs.WriteStream wrappers, their legacy
// fibjs delegation, and the native stream unwrap bridge.
var { describe, it, before, after } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var stream = require('stream');
var io = require('io');
var zlib = require('zlib');
var http = require('http');
var readline = require('readline');
var Console = require('console').Console;
var child_process = require('child_process');
var Worker = require('worker_threads').Worker;
var tmp = require('../_helpers/tmp');

var dir = tmp.dir('fs-stream-wrapper-');
var content = '0123456789abcdefghijklmnopqrstuvwxyz';

before(function () {
    fs.writeFileSync(path.join(dir, 'source.txt'), content);
});

after(function () {
    tmp.remove(dir);
});

function file(name) {
    return path.join(dir, name);
}

function waitOpen(stm) {
    if (!stm.pending)
        return Promise.resolve(stm);
    return new Promise(function (resolve, reject) {
        stm.once('open', function () { resolve(stm); });
        stm.once('error', reject);
    });
}

function waitClose(stm) {
    if (stm.closed)
        return Promise.resolve();
    return new Promise(function (resolve) {
        stm.once('close', resolve);
    });
}

function readAllData(stm) {
    return new Promise(function (resolve, reject) {
        var chunks = [];
        stm.on('data', function (chunk) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        stm.on('end', function () { resolve(Buffer.concat(chunks)); });
        stm.on('error', reject);
    });
}

function assertCode(fn, code) {
    var caught = null;
    try {
        fn();
    } catch (err) {
        caught = err;
    }
    assert.ok(caught, 'expected an error');
    assert.strictEqual(caught.code, code);
    return caught;
}

function asAsyncIterable(parts) {
    return {
        [Symbol.asyncIterator]: function () {
            var index = 0;
            return {
                next: function () {
                    if (index >= parts.length)
                        return Promise.resolve({ value: undefined, done: true });
                    return Promise.resolve({ value: parts[index++], done: false });
                }
            };
        }
    };
}

describe('fs stream wrappers', function () {
    describe('type surface and exports', function () {
        it('returns Readable/Writable wrappers and exposes them on fs and fs.promises', async function () {
            assert.strictEqual(typeof fs.ReadStream, 'function');
            assert.strictEqual(typeof fs.WriteStream, 'function');
            assert.notStrictEqual(fs.ReadStream, fs.WriteStream);
            assert.strictEqual(fs.promises.ReadStream, fs.ReadStream);
            assert.strictEqual(fs.promises.WriteStream, fs.WriteStream);
            assert.strictEqual(fs.promises.createReadStream, fs.createReadStream);
            assert.strictEqual(fs.promises.createWriteStream, fs.createWriteStream);

            var r = fs.createReadStream(file('source.txt'));
            var w = fs.createWriteStream(file('type-surface.txt'));
            try {
                assert.ok(r instanceof fs.ReadStream);
                assert.ok(r instanceof stream.Readable);
                assert.ok(r instanceof stream.Stream);
                assert.ok(!(r instanceof fs.WriteStream));
                assert.ok(!(r instanceof stream.Writable));
                assert.strictEqual(stream.isReadable(r), true);
                assert.strictEqual(stream.isWritable(r), null);

                assert.ok(w instanceof fs.WriteStream);
                assert.ok(w instanceof stream.Writable);
                assert.ok(w instanceof stream.Stream);
                assert.ok(!(w instanceof fs.ReadStream));
                assert.ok(!(w instanceof stream.Readable));
                assert.strictEqual(stream.isReadable(w), null);
                assert.strictEqual(stream.isWritable(w), true);

                var directRead = new fs.ReadStream(file('source.txt'));
                var directWrite = new fs.WriteStream(file('type-surface-new.txt'));
                assert.ok(directRead instanceof fs.ReadStream);
                assert.ok(directWrite instanceof fs.WriteStream);

                var pending1 = waitClose(r);
                var pending2 = waitClose(w);
                var pending3 = waitClose(directRead);
                var pending4 = waitClose(directWrite);
                r.destroy();
                w.destroy();
                directRead.destroy();
                directWrite.destroy();
                await pending1;
                await pending2;
                await pending3;
                await pending4;
            } finally {
                r.destroy();
                w.destroy();
            }
        });
    });

    describe('read lifecycle', function () {
        it('opens asynchronously and emits open/ready/data/end/close in order', async function () {
            var r = fs.createReadStream(file('source.txt'));
            var events = [];
            var fdSeen = null;
            var pendingAtOpen = null;
            var chunks = [];

            assert.strictEqual(r.pending, true);
            assert.strictEqual(r.fd, null);
            assert.strictEqual(r.path, file('source.txt'));
            assert.strictEqual(r.flags, 'r');
            assert.strictEqual(r.start, undefined);
            assert.strictEqual(r.end, Infinity);
            assert.strictEqual(r.readableHighWaterMark, 65536);

            var closed = new Promise(function (resolve, reject) {
                r.on('error', reject);
                r.on('close', resolve);
            });
            r.on('open', function (fd) {
                fdSeen = fd;
                pendingAtOpen = r.pending;
                events.push('open');
            });
            r.on('ready', function () { events.push('ready'); });
            r.on('data', function (chunk) {
                if (events.indexOf('data') < 0)
                    events.push('data');
                chunks.push(chunk);
            });
            r.on('end', function () { events.push('end'); });

            await closed;

            assert.strictEqual(typeof fdSeen, 'number');
            assert.ok(fdSeen >= 0);
            assert.strictEqual(pendingAtOpen, false);
            assert.strictEqual(Buffer.concat(chunks).toString(), content);
            assert.ok(events.indexOf('open') >= 0);
            assert.ok(events.indexOf('open') < events.indexOf('ready'));
            assert.ok(events.indexOf('ready') < events.indexOf('data'));
            assert.ok(events.indexOf('data') < events.indexOf('end'));
            assert.strictEqual(r.bytesRead, Buffer.byteLength(content));
            assert.strictEqual(r.fd, null);
            assert.strictEqual(r.closed, true);
        });

        it('supports inclusive start/end ranges and legacy range properties', async function () {
            var r = fs.createReadStream(file('source.txt'), { start: 2, end: 5 });
            assert.strictEqual(r.start, 2);
            assert.strictEqual(r.end, 5);

            await waitOpen(r);
            assert.strictEqual(r.rangeBegin, 2);
            // The native RangeStream stores an exclusive end, so inclusive
            // option end=5 is reported as rangeEnd=6.
            assert.strictEqual(r.rangeEnd, 6);
            assert.strictEqual(r.readAll().toString(), content.slice(2, 6));
            await r.close();
        });

        it('accepts the flags string shorthand, fd:null and rejects unsupported options', function () {
            var r = fs.createReadStream(file('source.txt'), 'r');
            assert.strictEqual(r.flags, 'r');
            var p = waitClose(r);
            r.destroy();

            var r2 = fs.createReadStream(file('source.txt'), { fd: null });
            var p2 = waitClose(r2);
            r2.destroy();

            assertCode(function () {
                fs.createReadStream(file('source.txt'), { fd: 0 });
            }, 'ERR_INVALID_ARG_VALUE');
            assertCode(function () {
                fs.createWriteStream(file('invalid-auto-close.txt'), { autoClose: false });
            }, 'ERR_INVALID_ARG_VALUE');
            assertCode(function () {
                fs.createReadStream(file('source.txt'), { mode: 0o600 });
            }, 'ERR_INVALID_ARG_VALUE');
            assertCode(function () {
                fs.createReadStream(file('source.txt'), { start: -1 });
            }, 'ERR_OUT_OF_RANGE');
            assertCode(function () {
                fs.createReadStream(file('source.txt'), { start: 5, end: 2 });
            }, 'ERR_OUT_OF_RANGE');
            assertCode(function () {
                fs.createReadStream(file('source.txt'), { start: '1' });
            }, 'ERR_INVALID_ARG_TYPE');
            assertCode(function () {
                fs.createReadStream(file('source.txt'), { start: null });
            }, 'ERR_INVALID_ARG_TYPE');
            assertCode(function () {
                fs.createWriteStream(file('invalid-encoding.txt'), { encoding: 'bad' });
            }, 'ERR_INVALID_ARG_VALUE');
            return Promise.all([p, p2]);
        });

        it('emits ENOENT asynchronously for a missing file', async function () {
            var missing = file('missing.read.txt');
            var events = [];
            var r = fs.createReadStream(missing);

            var result = await new Promise(function (resolve) {
                r.on('open', function () { events.push('open'); });
                r.on('ready', function () { events.push('ready'); });
                r.on('error', function (err) {
                    events.push('error');
                    resolve(err);
                });
                r.on('close', function () { events.push('close'); });
            });
            await waitClose(r);

            assert.strictEqual(result.code, 'ENOENT');
            assert.strictEqual(result.path, missing);
            assert.deepStrictEqual(events, ['error', 'close']);
            assert.strictEqual(r.pending, true);
            assert.strictEqual(r.fd, null);
        });
    });

    describe('write lifecycle', function () {
        it('buffers writes before open and emits open/ready/finish/close in order', async function () {
            var out = file('write-lifecycle.txt');
            var w = fs.createWriteStream(out, { flags: 'w' });
            var events = [];
            var pendingAtOpen = null;
            var endCallback = false;

            assert.strictEqual(w.pending, true);
            assert.strictEqual(w.fd, null);
            assert.strictEqual(w.path, out);
            assert.strictEqual(w.flags, 'w');
            assert.strictEqual(w.writableHighWaterMark, 65536);

            var closed = new Promise(function (resolve, reject) {
                w.on('error', reject);
                w.on('close', function () {
                    events.push('close');
                    resolve();
                });
            });
            w.on('open', function (fd) {
                assert.strictEqual(typeof fd, 'number');
                pendingAtOpen = w.pending;
                events.push('open');
            });
            w.on('ready', function () { events.push('ready'); });
            w.on('finish', function () { events.push('finish'); });

            w.write('hello');
            w.write(Buffer.from(' world'));
            w.end(function () {
                endCallback = true;
                events.push('endcb');
            });

            await closed;

            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'hello world');
            assert.strictEqual(pendingAtOpen, false);
            assert.strictEqual(w.bytesWritten, 11);
            assert.strictEqual(w.writableFinished, true);
            assert.strictEqual(endCallback, true);
            assert.ok(events.indexOf('open') >= 0);
            assert.ok(events.indexOf('open') < events.indexOf('ready'));
            assert.ok(events.indexOf('ready') < events.indexOf('finish'));
            assert.ok(events.indexOf('finish') < events.indexOf('close'));
            assert.strictEqual(w.fd, null);
        });

        it('passes start offsets through to the native write stream', async function () {
            var out = file('write-start.txt');
            fs.writeFileSync(out, 'abcdef');
            var w = fs.createWriteStream(out, { flags: 'r+', start: 2 });
            w.end('XY');
            await waitClose(w);
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'abXYef');
            assert.strictEqual(w.bytesWritten, 2);
            assert.strictEqual(w.pos, 4);
        });

        it('decodes string writes with the encoding option', async function () {
            var out = file('write-encoding.txt');
            var w = fs.createWriteStream(out, { encoding: 'hex' });
            w.end('deadbeef');
            await waitClose(w);
            assert.strictEqual(fs.readFileSync(out).toString('hex'), 'deadbeef');
        });

        it('delivers write and end callback errors when opening fails', async function () {
            var out = path.join(dir, 'missing-dir', 'out.txt');
            var w = fs.createWriteStream(out);
            var callbacks = [];
            var errorEvent = null;

            var closed = new Promise(function (resolve) {
                w.on('close', resolve);
            });
            w.on('error', function (err) { errorEvent = err; });
            w.write('abc', function (err) { callbacks.push(['write', err && err.code]); });
            w.end(function (err) { callbacks.push(['end', err && err.code]); });

            await closed;
            await new Promise(function (resolve) { process.nextTick(resolve); });

            assert.ok(errorEvent);
            assert.strictEqual(errorEvent.code, 'ENOENT');
            assert.deepStrictEqual(callbacks, [['write', 'ENOENT'], ['end', 'ENOENT']]);
            assert.strictEqual(w.fd, null);
        });
    });

    describe('destroy and abort', function () {
        it('fails queued write/end callbacks on pre-open destroy without an error event', async function () {
            var out = file('destroy-preopen.txt');
            var w = fs.createWriteStream(out);
            var errorEvents = 0;
            var callbacks = [];

            var closed = new Promise(function (resolve) {
                w.on('close', function () { callbacks.push(['event', 'close']); resolve(); });
            });
            w.on('error', function () { errorEvents++; });
            w.write('abc', function (err) { callbacks.push(['write', err && err.code]); });
            w.end(function (err) { callbacks.push(['end', err && err.code]); });
            w.destroy();
            await closed;
            await new Promise(function (resolve) { process.nextTick(resolve); });

            assert.strictEqual(errorEvents, 0);
            assert.deepStrictEqual(callbacks, [
                ['write', 'ERR_STREAM_DESTROYED'],
                ['end', 'ERR_STREAM_DESTROYED'],
                ['event', 'close'],
            ]);
        });

        it('reports ERR_STREAM_DESTROYED to writes issued after destroy', async function () {
            var out = file('destroy-write-after.txt');
            var w = fs.createWriteStream(out);
            await waitOpen(w);

            var errorEvents = 0;
            w.on('error', function () { errorEvents++; });
            var closed = waitClose(w);
            w.destroy();

            var callbackError = null;
            var ret = w.write(Buffer.from('x'), function (err) {
                callbackError = err;
            });
            assert.strictEqual(ret, false);

            await closed;
            await new Promise(function (resolve) { process.nextTick(resolve); });

            assert.strictEqual(errorEvents, 0);
            assert.ok(callbackError);
            assert.strictEqual(callbackError.code, 'ERR_STREAM_DESTROYED');
        });

        it('destroys a stream when its signal aborts', async function () {
            var controller = new AbortController();
            var r = fs.createReadStream(file('source.txt'), { signal: controller.signal });
            var opened = false;
            r.on('open', function () { opened = true; });

            var closed = new Promise(function (resolve) {
                var error = null;
                r.on('error', function (err) { error = err; });
                r.on('close', function () { resolve(error); });
            });
            controller.abort();

            var error = await closed;
            assert.ok(error);
            assert.strictEqual(opened, false);
            assert.strictEqual(r.destroyed, true);
        });

        it('matches fs auto-destroy and emitClose behavior', async function () {
            var r1 = fs.createReadStream(file('source.txt'), { autoDestroy: false });
            var events1 = [];
            await new Promise(function (resolve, reject) {
                r1.on('end', function () { events1.push('end'); });
                r1.on('close', function () { events1.push('close'); resolve(); });
                r1.on('error', reject);
                r1.resume();
            });
            assert.deepStrictEqual(events1, ['end', 'close']);
            assert.strictEqual(r1.fd, null);
            assert.strictEqual(r1.destroyed, true);

            var r2 = fs.createReadStream(file('source.txt'), { emitClose: false });
            var closeEvents = 0;
            r2.on('close', function () { closeEvents++; });
            await new Promise(function (resolve, reject) {
                r2.on('end', resolve);
                r2.on('error', reject);
                r2.resume();
            });
            await new Promise(function (resolve) { setTimeout(resolve, 20); });
            assert.strictEqual(closeEvents, 0);
            assert.strictEqual(r2.fd, null);
            assert.strictEqual(r2.destroyed, true);
            assert.strictEqual(r2.closed, true);
        });
    });

    describe('stream integration', function () {
        it('pipes to a JS Writable and supports pipeline', async function () {
            var { pipeline } = require('stream/promises');
            var out = file('pipeline.txt');
            await pipeline(
                fs.createReadStream(file('source.txt')),
                fs.createWriteStream(out)
            );
            assert.strictEqual(fs.readFileSync(out, 'utf8'), content);

            var collected = [];
            var dest = new stream.Writable({
                write: function (chunk, encoding, cb) {
                    collected.push(Buffer.from(chunk));
                    cb();
                }
            });
            await pipeline(
                fs.createReadStream(file('source.txt'), { highWaterMark: 7 }),
                dest
            );
            assert.strictEqual(Buffer.concat(collected).toString(), content);
        });

        it('honours highWaterMark and backpressure while reading a large file', async function () {
            var big = Buffer.alloc(128 * 1024, 0);
            for (var i = 0; i < big.length; i++)
                big[i] = i & 0xff;
            var bigPath = file('large-read.bin');
            fs.writeFileSync(bigPath, big);

            var r = fs.createReadStream(bigPath, { highWaterMark: 1024 });
            assert.strictEqual(r.readableHighWaterMark, 1024);

            var chunks = 0;
            var data = await new Promise(function (resolve, reject) {
                var out = [];
                r.on('data', function (chunk) {
                    chunks++;
                    out.push(chunk);
                    if (chunks === 2)
                        r.pause();
                    if (chunks === 2) {
                        process.nextTick(function () {
                            r.resume();
                        });
                    }
                });
                r.on('end', function () { resolve(Buffer.concat(out)); });
                r.on('error', reject);
            });
            assert.ok(chunks > 2);
            assert.strictEqual(data.length, big.length);
            assert.strictEqual(Buffer.compare(data, big), 0);
        });

        it('pipes to a native stream and reads from a native stream', async function () {
            var mem = new io.MemoryStream();
            var r = fs.createReadStream(file('source.txt'));
            await waitOpen(r);
            r.pipe(mem);
            await new Promise(function (resolve, reject) {
                r.on('error', reject);
                r.on('end', resolve);
            });
            await new Promise(function (resolve) { process.nextTick(resolve); });
            mem.rewind();
            assert.strictEqual(mem.readAll().toString(), content);

            var src = new io.MemoryStream();
            src.write(Buffer.from('native-pipe-data'));
            src.rewind();
            var out = file('native-pipe-out.txt');
            var w = fs.createWriteStream(out);
            await waitOpen(w);
            var closed = waitClose(w);
            src.pipe(w);
            await closed;
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'native-pipe-data');
        });
    });

    describe('native unwrap bridge', function () {
        it('lets io and zlib accept wrappers as native Stream arguments', async function () {
            var r = fs.createReadStream(file('source.txt'));
            await waitOpen(r);
            var buffered = new io.BufferedStream(r);
            assert.strictEqual(buffered.readAll().toString(), content);
            await r.close();

            var r2 = fs.createReadStream(file('source.txt'));
            await waitOpen(r2);
            var range = new io.RangeStream(r2, 2, 4);
            assert.strictEqual(range.rangeBegin, 2);
            assert.strictEqual(range.rangeEnd, 4);
            assert.strictEqual(range.readAll().toString(), content.slice(2, 4));
            await r2.close();

            var r3 = fs.createReadStream(file('source.txt'));
            await waitOpen(r3);
            var gz = new io.MemoryStream();
            await zlib.gzipTo(r3, gz);
            gz.rewind();
            var plain = new io.MemoryStream();
            await zlib.gunzipTo(gz, plain);
            plain.rewind();
            assert.strictEqual(plain.readAll().toString(), content);
            await r3.close();
        });

        it('lets io.copyStream copy wrapper streams', async function () {
            var out = file('copy-stream.txt');
            var r = fs.createReadStream(file('source.txt'));
            var w = fs.createWriteStream(out);
            await waitOpen(r);
            await waitOpen(w);
            await io.copyStream(r, w);
            await new Promise(function (resolve, reject) {
                w.on('error', reject);
                w.end(resolve);
            });
            await waitClose(w);
            assert.strictEqual(fs.readFileSync(out, 'utf8'), content);
            await r.close();
        });

        it('lets http.Response accept a wrapper stream as its body', async function () {
            var r = fs.createReadStream(file('source.txt'));
            await waitOpen(r);
            try {
                var res = new http.Response(r);
                assert.strictEqual(res.body.readAll().toString(), content);
            } finally {
                await r.close();
            }
        });

        it('accepts wrappers as zlib targets, http.requestSync bodies and fetch bodies', async function () {
            var gzPath = file('target.gz');
            var w = fs.createWriteStream(gzPath);
            await waitOpen(w);
            var gz = zlib.createGzip(w);
            await new Promise(function (resolve, reject) {
                gz.on('close', resolve);
                gz.on('error', reject);
                gz.end('compress-me');
            });
            var closed = waitClose(w);
            w.destroy();
            await closed;

            var gzData = fs.readFileSync(gzPath);
            var gzMs = new io.MemoryStream();
            gzMs.write(gzData);
            gzMs.rewind();
            var plain = new io.MemoryStream();
            await zlib.gunzipTo(gzMs, plain);
            plain.rewind();
            assert.strictEqual(plain.readAll().toString(), 'compress-me');

            var srv = http.createServer(function (req) {
                var buf = req.body && req.body.readAll();
                req.response.end('echo:' + (buf ? buf.toString() : ''));
            });
            srv.listen(0, '127.0.0.1');
            try {
                var port = srv.address().port;
                var r = fs.createReadStream(file('source.txt'));
                await waitOpen(r);
                try {
                    var resp = await http.requestSync('POST', 'http://127.0.0.1:' + port + '/', { body: r });
                    assert.strictEqual(resp.statusCode, 200);
                    assert.strictEqual(resp.text(), 'echo:' + content);
                } finally {
                    await r.close();
                }

                var r2 = fs.createReadStream(file('source.txt'));
                await waitOpen(r2);
                try {
                    var fres = await fetch('http://127.0.0.1:' + port + '/', {
                        method: 'POST',
                        body: r2,
                        duplex: 'half',
                    });
                    assert.strictEqual(fres.status, 200);
                    assert.strictEqual(await fres.text(), 'echo:' + content);
                } finally {
                    await r2.close();
                }
            } finally {
                srv.stop();
            }
        });
    });

    describe('Node ecosystem interop', function () {
        it('feeds readline input and console.Console output', async function () {
            var linesPath = file('lines.txt');
            fs.writeFileSync(linesPath, 'first\nsecond\n');
            var lines = [];
            await new Promise(function (resolve, reject) {
                var input = fs.createReadStream(linesPath);
                input.once('error', reject);
                var rl = readline.createInterface({ input: input, crlfDelay: Infinity });
                rl.on('line', function (line) { lines.push(line); });
                rl.on('close', resolve);
            });
            assert.deepStrictEqual(lines, ['first', 'second']);

            var out = file('console.txt');
            var w = fs.createWriteStream(out);
            await waitOpen(w);
            var closed = waitClose(w);
            var consoleObj = new Console({ stdout: w, stderr: w });
            consoleObj.log('console-line');
            w.end();
            await closed;
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'console-line\n');
        });

        it('passes the wrapper fd to child_process stdio', async function () {
            var out = file('spawn-stdout.txt');
            var w = fs.createWriteStream(out);
            await waitOpen(w);
            // Write through the inherited descriptor directly: on Windows the
            // child's process.stdout cannot wrap a file-backed stdio handle in
            // a libuv pipe, while fs.writeSync exercises the inherited fd.
            var child = child_process.spawn(process.execPath, [
                '-e', 'require("fs").writeSync(1, "spawn-wrapper-data")'
            ], { stdio: ['ignore', w, 'pipe'] });
            await new Promise(function (resolve, reject) {
                child.once('close', resolve);
                child.once('error', reject);
            });
            var closed = waitClose(w);
            w.destroy();
            await closed;
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'spawn-wrapper-data');
        });

        it('installs wrapper classes inside worker isolates', async function () {
            var workerOut = file('worker-out.txt');
            var script = [
                "const { parentPort } = require('worker_threads');",
                "const fs = require('fs');",
                "const stream = require('stream');",
                'const src = ' + JSON.stringify(file('source.txt')) + ';',
                'const dst = ' + JSON.stringify(workerOut) + ';',
                '(async () => {',
                '  const r = fs.createReadStream(src);',
                '  const w = fs.createWriteStream(dst);',
                "  if (!(r instanceof fs.ReadStream) || !(r instanceof stream.Readable))",
                "    throw new Error('read wrapper class check failed');",
                "  if (!(w instanceof fs.WriteStream) || !(w instanceof stream.Writable))",
                "    throw new Error('write wrapper class check failed');",
                '  await new Promise((res, rej) => {',
                '    let opened = 0;',
                '    const onOpen = () => { if (++opened === 2) res(); };',
                "    r.once('open', onOpen);",
                "    w.once('open', onOpen);",
                "    r.once('error', rej);",
                "    w.once('error', rej);",
                '  });',
                '  await new Promise((res, rej) => {',
                '    r.pipe(w);',
                "    w.once('finish', res);",
                "    r.once('error', rej);",
                "    w.once('error', rej);",
                '  });',
                // Close both streams before the parent terminates the worker:
                // on Windows an unclosed file handle blocks temp cleanup.
                '  await Promise.all([',
                "    new Promise((res) => r.closed ? res() : r.once('close', res)),",
                "    new Promise((res) => w.closed ? res() : w.once('close', res)),",
                '  ]);',
                "  parentPort.postMessage({ ok: true, content: fs.readFileSync(dst, 'utf8') });",
                "})().catch((e) => parentPort.postMessage({ error: e.message }));",
            ].join('\n');
            var worker = new Worker(script, { eval: true });
            try {
                var message = await new Promise(function (resolve, reject) {
                    worker.once('message', resolve);
                    worker.once('error', reject);
                });
                assert.ok(!message.error, message.error);
                assert.strictEqual(message.ok, true);
                assert.strictEqual(message.content, content);
            } finally {
                var exitPromise = new Promise(function (resolve) {
                    worker.once('exit', resolve);
                });
                worker.terminate();
                await exitPromise;
            }
        });
    });

    describe('promise writeFile/appendFile stream input', function () {
        it('accepts wrapper streams and async iterables', async function () {
            var out = file('promise-write.txt');
            await fs.promises.writeFile(out, fs.createReadStream(file('source.txt')));
            assert.strictEqual(fs.readFileSync(out, 'utf8'), content);

            await fs.promises.writeFile(out, asAsyncIterable([Buffer.from('abc'), 'def']));
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'abcdef');

            await fs.promises.appendFile(out, fs.createReadStream(file('source.txt')));
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'abcdef' + content);

            await fs.promises.appendFile(out, asAsyncIterable(['!']));
            assert.strictEqual(fs.readFileSync(out, 'utf8'), 'abcdef' + content + '!');
        });

        it('accepts stream data in FileHandle writeFile/appendFile', async function () {
            var out = file('handle-write.txt');
            var handle = await fs.promises.open(out, 'w+');
            try {
                await handle.writeFile(fs.createReadStream(file('source.txt')));
                await handle.appendFile(asAsyncIterable([Buffer.from('++'), 'tail']));
            } finally {
                await handle.close();
            }
            assert.strictEqual(fs.readFileSync(out, 'utf8'), content + '++tail');
        });

        it('rejects with the source error when a writeFile input stream fails', async function () {
            var error = null;
            try {
                await fs.promises.writeFile(
                    file('failed-write.txt'),
                    fs.createReadStream(file('missing-source.txt'))
                );
            } catch (err) {
                error = err;
            }
            assert.ok(error);
            assert.strictEqual(error.code, 'ENOENT');
        });
    });

    describe('legacy fibjs delegation', function () {
        it('delegates readAll/seek/tell/size and close after open', async function () {
            var r = fs.createReadStream(file('source.txt'));
            await waitOpen(r);
            assert.strictEqual(r.tell(), 0);
            assert.strictEqual(r.size(), Buffer.byteLength(content));
            assert.strictEqual(r.readAll().toString(), content);
            r.seek(2);
            assert.strictEqual(r.readAll().toString(), content.slice(2));
            assert.strictEqual(r.name, file('source.txt'));
            await r.close();
            assert.strictEqual(r.fd, null);
        });

        it('keeps the legacy EBADF error before open', function () {
            var r = fs.createReadStream(file('source.txt'));
            var err = assertCode(function () {
                r.readAll();
            }, 'EBADF');
            assert.strictEqual(err.number, 20009);
            var closed = waitClose(r);
            r.destroy();
            return closed;
        });
    });
});
