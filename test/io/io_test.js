var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

const io = require("io");
const fs = require("fs");
const os = require("os");
const path = require("path");
const coroutine = require("coroutine");
const test_util = require('../test_util');

const {
    assert_error_msg
} = require('../_helpers/error');

const LF = `\n`
const CRLF = `\r\n`
let EOL = null

describe('streams', () => {
    before(() => {
        const ms = new io.MemoryStream()
        const bs = new io.BufferedStream(ms)
        EOL = os.EOL
    });

    describe('stream state invariants', () => {
        // The whole AsyncStream base (reader start, end() finish/close, event
        // mode) is shared by every concrete stream. The same scenario has to
        // produce the same events on a memory stream, a file stream and a
        // buffered stream: none of them connects, so 'connect' must never fire,
        // and end() must deliver 'finish' and 'close' exactly once.
        //
        // The sequence is taken with a single end(): a memory stream is a
        // buffer whose end(data) appends and finishes per call (mq.Message
        // relies on it), while the streams behind AsyncEndEmitter finish once.
        function runEnd(factory) {
            var s = factory();
            var events = [];

            s.on('connect', () => { events.push('connect'); });
            s.on('finish', () => { events.push('finish'); });
            s.on('close', () => { events.push('close'); });

            s.write('hello');
            s.end();

            assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 2000),
                'close must follow end()');
            coroutine.sleep(10);

            return events;
        }

        it('MemoryStream.clone() returns independent sequential CloneStream handles', () => {
            var ms = new io.MemoryStream();
            ms.write('hello world');
            ms.rewind();

            var a = ms.clone();
            var b = a.clone();

            assert.equal(a.read(5).toString(), 'hello');
            assert.equal(a.tell(), 5);
            assert.equal(b.tell(), 0);
            assert.equal(b.readAll().toString(), 'hello world');

            // Clearing one CloneStream detaches only that view.
            a.clear();
            assert.equal(a.size(), 0);
            assert.equal(b.size(), 11);
            assert.equal(ms.size(), 11);
        });

        it('memory, file and buffered streams emit the same end() sequence', () => {
            var tmpFile = path.join(os.tmpdir(), 'fibjs-stream-state-' + coroutine.vmid);

            try {
                var memory = runEnd(() => new io.MemoryStream());
                var file = runEnd(() => fs.openFile(tmpFile, 'w'));
                var buffered = runEnd(() => new io.BufferedStream(new io.MemoryStream()));

                assert.deepStrictEqual(memory, ['finish', 'close']);
                assert.deepStrictEqual(file, memory);
                assert.deepStrictEqual(buffered, memory);
            } finally {
                try { fs.unlink(tmpFile); } catch (e) { }
            }
        });

        it('a second end() adds no finish on the AsyncEndEmitter streams', () => {
            var tmpFile = path.join(os.tmpdir(), 'fibjs-stream-twice-' + coroutine.vmid);

            try {
                var f = fs.openFile(tmpFile, 'w');
                var events = [];
                f.on('finish', () => { events.push('finish'); });
                f.on('close', () => { events.push('close'); });

                f.write('hello');
                f.end();
                f.end();

                assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 2000));
                coroutine.sleep(10);
                assert.deepStrictEqual(events, ['finish', 'close']);

                var bs = new io.BufferedStream(new io.MemoryStream());
                var events2 = [];
                bs.on('finish', () => { events2.push('finish'); });
                bs.on('close', () => { events2.push('close'); });
                bs.write('hello');
                bs.end();
                bs.end();
                assert.ok(test_util.waitUntil(() => events2.indexOf('close') >= 0, 2000));
                coroutine.sleep(10);
                assert.deepStrictEqual(events2, ['finish', 'close']);
            } finally {
                try { fs.unlink(tmpFile); } catch (e) { }
            }
        });

        it('a reader reaching EOF emits finish and close exactly once', () => {
            var ms = new io.MemoryStream();
            ms.write('hello');
            ms.rewind();

            var events = [];
            var done = new coroutine.Event();

            ms.on('connect', () => { events.push('connect'); });
            ms.on('data', () => { events.push('data'); });
            ms.on('finish', () => { events.push('finish'); });
            ms.on('close', () => { events.push('close'); done.set(); });

            done.wait();

            assert.ok(events.indexOf('data') >= 0);
            assert.equal(events.filter((e) => e === 'finish').length, 1);
            assert.equal(events.filter((e) => e === 'close').length, 1);
            assert.ok(events.indexOf('finish') < events.indexOf('close'));
            assert.equal(events.indexOf('connect'), -1);
        });

        it('a file stream reader keeps the same sequence', () => {
            var tmpFile = path.join(os.tmpdir(), 'fibjs-stream-reader-' + coroutine.vmid);
            fs.writeFile(tmpFile, 'hello world');

            try {
                var f = fs.openFile(tmpFile);
                var events = [];
                var done = new coroutine.Event();

                f.on('connect', () => { events.push('connect'); });
                f.on('data', () => { events.push('data'); });
                f.on('finish', () => { events.push('finish'); });
                f.on('close', () => { events.push('close'); done.set(); });

                done.wait();

                assert.equal(events.filter((e) => e === 'finish').length, 1);
                assert.equal(events.filter((e) => e === 'close').length, 1);
                assert.equal(events.indexOf('connect'), -1);
            } finally {
                try { fs.unlink(tmpFile); } catch (e) { }
            }
        });

        it('pause()/resume() delivers the data once and never connects', () => {            var ms = new io.MemoryStream();
            ms.write('aaaa');
            ms.write('bbbb');
            ms.rewind();

            var received = '';
            var paused = false;
            var events = [];

            ms.on('connect', () => { events.push('connect'); });
            ms.on('data', (d) => {
                received += d.toString();
                if (!paused) {
                    paused = true;
                    ms.pause();
                    setTimeout(() => ms.resume(), 20);
                }
            });
            ms.on('finish', () => { events.push('finish'); });
            ms.on('close', () => { events.push('close'); });

            assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 2000));
            coroutine.sleep(10);

            assert.equal(received, 'aaaabbbb');
            assert.equal(events.filter((e) => e === 'finish').length, 1);
            assert.equal(events.filter((e) => e === 'close').length, 1);
            assert.equal(events.indexOf('connect'), -1);
        });

        it('two fibers ending the same stream finish it once', () => {
            var tmpFile = path.join(os.tmpdir(), 'fibjs-stream-double-end-' + coroutine.vmid);

            try {
                var f = fs.openFile(tmpFile, 'w');
                var events = [];
                var closed = false;

                f.on('connect', () => { events.push('connect'); });
                f.on('finish', () => { events.push('finish'); });
                f.on('close', () => { events.push('close'); closed = true; });

                // both fibers run the end machine: the write side is claimed by
                // the first one, and the autoDestroy transition must be claimed
                // exactly once as well
                coroutine.start(() => { try { f.end('a'); } catch (e) { } });
                coroutine.start(() => { try { f.end('b'); } catch (e) { } });

                assert.ok(test_util.waitUntil(() => closed, 2000),
                    'close must follow end()');
                coroutine.sleep(20);

                assert.deepStrictEqual(events, ['finish', 'close']);
            } finally {
                try { fs.unlink(tmpFile); } catch (e) { }
            }
        });

        it('pipe() copies the data and finishes the destination once', () => {
            var tmpFile = path.join(os.tmpdir(), 'fibjs-stream-pipe-' + coroutine.vmid);
            fs.writeFile(tmpFile, 'piped');

            try {
                var src = fs.openFile(tmpFile);
                var dst = new io.MemoryStream();
                var events = [];

                dst.on('connect', () => { events.push('connect'); });
                dst.on('finish', () => { events.push('finish'); });

                src.pipe(dst);

                assert.ok(test_util.waitUntil(() => events.indexOf('finish') >= 0, 2000),
                    'the destination must be finished by the pipe');
                coroutine.sleep(10);
                assert.equal(events.filter((e) => e === 'finish').length, 1);
                assert.equal(events.indexOf('connect'), -1);

                dst.rewind();
                assert.equal(dst.readAll().toString(), 'piped');
            } finally {
                try { fs.unlink(tmpFile); } catch (e) { }
            }
        });
    });

    describe('io.BufferedStream', () => {
        it('readLines', () => {
            const ms = new io.MemoryStream()
            const bs = new io.BufferedStream(ms)

            ms.write(`line1${os.EOL}`)
            ms.write(`line2${os.EOL}`)
            ms.rewind()

            assert.deepEqual(
                bs.readLines(),
                [
                    `line1`,
                    `line2`,
                ]
            )
        });

        describe('readUntil', () => {
            ;
            [
                ['system EOL', EOL],
                ['LF', LF],
                ['CRLF', CRLF],
                ['\\0', '\0'],
                ['\\r', '\r'],
            ].forEach(([
                desc,
                eol,
            ]) => {
                it(desc, () => {
                    const ms = new io.MemoryStream()
                    const bs = new io.BufferedStream(ms)

                    assert.deepEqual(bs.readUntil(eol), null)

                    ms.write(`line1${eol}`)
                    ms.write(`line2${eol}`)
                    ms.rewind()

                    assert.deepEqual(bs.readUntil(eol), `line1`)
                    assert.deepEqual(bs.readUntil(eol), `line2`)
                    assert.deepEqual(bs.readUntil(eol), null)
                })
            })
        })
    });

    describe('io.StreamReader', () => {
        it('MemoryStream getReader basic read and EOF', async () => {
            var ms = new io.MemoryStream();
            ms.write(Buffer.from('Hello, StreamReader!'));
            ms.rewind();

            var reader = ms.getReader();
            assert.equal(typeof reader, 'object');
            assert.equal(typeof reader.read, 'function');

            var result = await reader.read();
            assert.equal(result.done, false);
            assert.equal(result.value.toString(), 'Hello, StreamReader!');

            var result2 = await reader.read();
            assert.equal(result2.done, true);
            assert.ok(Buffer.isBuffer(result2.value));
            assert.equal(result2.value.length, 0);
        });

        it('MemoryStream getReader multiple reads', async () => {
            var ms = new io.MemoryStream();
            ms.write(Buffer.from('chunk1'));
            ms.write(Buffer.from('chunk2'));
            ms.rewind();

            var reader = ms.getReader();
            var chunks = [];

            while (true) {
                var ret = await reader.read();
                if (ret.done)
                    break;
                chunks.push(ret.value.toString());
            }

            assert.equal(chunks.join(''), 'chunk1chunk2');
        });

        it('MemoryStream getReader releaseLock', () => {
            var ms = new io.MemoryStream();
            ms.write(Buffer.from('test'));
            ms.rewind();

            var reader = ms.getReader();
            reader.releaseLock();
        });

        it('MemoryStream getReader cancel', async () => {
            var ms = new io.MemoryStream();
            ms.write(Buffer.from('test'));
            ms.rewind();

            var reader = ms.getReader();
            await reader.cancel('no longer needed');
        });

        it('MemoryStream getReader releaseLock during pending read', async () => {
            for (var i = 0; i < 50; i++) {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from('race'));
                ms.rewind();

                var reader = ms.getReader();
                var pending = reader.read();
                reader.releaseLock();
                try {
                    await pending;
                } catch (e) {
                }
            }
        });
    });

    describe('io.RangeStream', () => {
        var filePath;
        var file;
        var fsize;

        before(() => {
            filePath = path.join(os.tmpdir(), 'fibjs_io_range_' + coroutine.vmid + '.mp4');
            file = fs.openFile(filePath, 'w');

            var chunk = Buffer.alloc(5 * 1024, 0x61);
            while (file.size() < 5 * 1024 * 1024)
                file.write(chunk);

            file.close();
            file = fs.openFile(filePath);
            fsize = Number(file.size());
        });

        after(() => {
            try {
                file.close();
            } catch (e) { }

            try {
                fs.unlink(filePath);
            } catch (e) { }
        });

        describe('invalid constructor params', () => {
            it('NOT ALLOWED: negative begin', () => {
                assert_error_msg(() => {
                    new io.RangeStream(fs.openFile(filePath), -100, 0);
                }, `'begin' must be non-negative integer!`)
            });

            it('NOT ALLOWED: infinite begin', () => {
                // Infinity is not an int32: the out-of-range error must not be
                // reported as an "invalid number of parameters"
                assert.throws(() => {
                    new io.RangeStream(file, Infinity, file.size());
                }, { name: 'RangeError', number: 20006 })
            });

            it('NOT ALLOWED: infinite end', () => {
                assert.throws(() => {
                    new io.RangeStream(file, 0, Infinity);
                }, { name: 'RangeError', number: 20006 })
            });

            it('NOT ALLOWED: over file size when use range string', () => {
                assert.throws(() => {
                    new io.RangeStream(file, `0-${fsize}`);
                }, { name: 'TypeError', code: 'ERR_INVALID_RANGE', number: 20011 });

                assert_error_msg(() => {
                    new io.RangeStream(file, `0-${fsize}`);
                }, `Parse Range-String Error, invalid range string '0-${fsize}' which is out of file size range!`)
            });

            it('NOT ALLOWED: bad range format', () => {
                assert_error_msg(() => {
                    new io.RangeStream(file, ``);
                }, `Parse Range-String Error, expect next token '-'!`)
            });

            it('NOT ALLOWED: non-numeric range positions', () => {
                assert.throws(() => {
                    new io.RangeStream(file, 'abc-def');
                }, { name: 'TypeError', code: 'ERR_INVALID_RANGE', number: 20011 });
            });

            it('NOT ALLOWED: zero suffix length', () => {
                assert.throws(() => {
                    new io.RangeStream(file, '-0');
                }, { name: 'TypeError', code: 'ERR_INVALID_RANGE', number: 20011 });
            });

            it('NOT ALLOWED: reversed range', () => {
                assert.throws(() => {
                    new io.RangeStream(file, '10-2');
                }, { name: 'TypeError', code: 'ERR_INVALID_RANGE', number: 20011 });
            });
        });

        describe('valid constructor params', () => {
            it("exposes the bounds as rangeBegin/rangeEnd and keeps end() callable", () => {
                // The bounds used to be `begin`/`end`; `end` hid the write
                // terminator inherited from Stream, so a range stream answered
                // a number where every other stream answers a function.
                var stm = new io.RangeStream(fs.openFile(filePath), 2, 10);

                assert.equal(stm.rangeBegin, 2);
                assert.equal(stm.rangeEnd, 10);
                assert.equal(stm.begin, undefined);
                assert.equal(typeof stm.end, 'function');
                stm.close();
            });

            it("accept range string", () => {
                var stm = new io.RangeStream(fs.openFile(filePath), '2-10');

                assert.equal(stm.rangeBegin, 2);
                assert.equal(stm.rangeEnd, 11);

                file.seek(stm.rangeBegin, fs.SEEK_SET);
                stm.rewind();
                assert.equal(0, file.read(stm.rangeEnd - stm.rangeBegin).compare(stm.readAll()));
            });

            it("rejects the bytes= unit", () => {
                // http.fileHandler strips the unit before constructing the
                // stream; the RangeStream string form accepts only the spec.
                assert.throws(() => {
                    new io.RangeStream(fs.openFile(filePath), 'bytes=2-10');
                }, { name: 'TypeError', code: 'ERR_INVALID_RANGE', number: 20011 });
            });

            it("suffix longer than the stream resolves to the whole stream", () => {
                var stm = new io.RangeStream(fs.openFile(filePath), `-${fsize + 10}`);

                assert.equal(stm.rangeBegin, 0);
                assert.equal(stm.rangeEnd, fsize);
                assert.equal(stm.size(), fsize);
                stm.close();
            });

            it("accept numberic begin_pos, end_pos", () => {
                var stm = new io.RangeStream(fs.openFile(filePath), 0, 10);

                assert.equal(stm.rangeBegin, 0);
                assert.equal(stm.rangeEnd, 10);

                file.seek(stm.rangeBegin, fs.SEEK_SET);
                stm.rewind();
                assert.equal(0, file.read(stm.rangeEnd - stm.rangeBegin).compare(stm.readAll()));
            });

            it("readAll immediately after construct with begin > 0", () => {
                // Regression: RangeStream constructed with begin > 0 should be
                // readable immediately without calling rewind() first.
                // Previously real_pos was initialized to get_c_pos() (underlying
                // stream position, typically 0), causing readBuffer to return null
                // because the check (b_pos > real_pos) was true.
                var stm = new io.RangeStream(fs.openFile(filePath), 5, 15);

                assert.equal(stm.tell(), 0);
                assert.equal(stm.size(), 10);

                // This must return data, not null
                var data = stm.readAll();
                assert.ok(data !== null, "readAll() returned null for RangeStream with begin > 0");
                assert.equal(data.length, 10);

                // Verify the data matches the expected range from the file
                file.seek(5, fs.SEEK_SET);
                var expected = file.read(10);
                assert.equal(0, expected.compare(data));
            });

            it("readBuffer immediately after construct with begin > 0", () => {
                var stm = new io.RangeStream(fs.openFile(filePath), 10, 20);

                // Reading a few bytes should work without rewind
                var data = stm.read(5);
                assert.ok(data !== null, "read() returned null for RangeStream with begin > 0");
                assert.equal(data.length, 5);
                assert.equal(stm.tell(), 5);

                // Read remaining
                var rest = stm.readAll();
                assert.ok(rest !== null);
                assert.equal(rest.length, 5);
            });
        });

        describe('robust case', () => {
            var file;
            const ranges = [
                [1, 10],
                [5, 15],
                [10, 20],
            ];

            before(() => {
                file = fs.openFile(filePath)
            });

            it("actions after close RangeStream", () => {
                var file = fs.openFile(filePath);
                var stm = new io.RangeStream(file, 0, file.size());

                // seekable
                stm.seek(0, fs.SEEK_SET);
                // readable
                stm.read(1);
                // query current position
                assert.equal(stm.tell(), 1);
                // get size of range
                assert.equal(stm.size(), file.size());
                // get the real stream's fd
                assert.isDefined(stm.fd);

                // but after close it
                stm.close();

                // you can call `.seek()` still.
                stm.seek(0, fs.SEEK_SET);

                // but you cannot read from it.
                assert_error_msg(() => {
                    stm.read(1);
                }, `[20027] Object closed.`)

                // nor query current positoin
                assert_error_msg(() => {
                    stm.tell();
                }, `[20027] Object closed.`)

                // not allowed to get size of it.
                assert_error_msg(() => {
                    stm.size();
                }, `[20027] Object closed.`)

                // not allowed to get fd of it.
                assert_error_msg(() => {
                    stm.fd;
                }, `[20027] Object closed.`)
            });

            describe("ALLOW: multiple range upon the same file in order", () => {
                ranges.forEach(([begin, end]) => {
                    it(`[${begin}, ${end}]`, () => {
                        var stm = new io.RangeStream(file, begin, end);

                        assert.equal(stm.rangeBegin, begin);
                        assert.equal(stm.rangeEnd, end);

                        file.seek(stm.rangeBegin, fs.SEEK_SET);
                        stm.rewind();
                        assert.equal(0, file.read(stm.rangeEnd - stm.rangeBegin).compare(stm.readAll()));
                    });
                });
            });

            it.skip('BAD CASE: parallel read upon SAME FILE INVALID!!', () => {
                coroutine.parallel(ranges, ([begin, end]) => {
                    var stm = new io.RangeStream(file, begin, end);

                    assert.equal(stm.rangeBegin, begin);
                    assert.equal(stm.rangeEnd, end);

                    file.seek(stm.rangeBegin, fs.SEEK_SET);
                    stm.rewind();
                    assert.equal(0, file.read(stm.rangeEnd - stm.rangeBegin).compare(stm.readAll()));
                });
            });

            it("ALLOW: io.RangeStream::begin > filesize", () => {
                var file = fs.openFile(filePath);
                var stm = new io.RangeStream(file, 0, file.size());

                assert.equal(stm.rangeEnd, file.size());
            });

            it("ALLOW: io.RangeStream::end = filesize", () => {
                var file = fs.openFile(filePath);
                var stm = new io.RangeStream(file, 0, file.size());

                stm.seek(0, fs.SEEK_END);

                assert.equal(null, stm.readAll());
            });

            it("range[begin, end] never change", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var begin = Math.floor(sz / 2);
                var stm = new io.RangeStream(file, begin, sz * 2);

                assert.equal(begin, begin);
                assert.equal(stm.rangeEnd, sz * 2);

                stm.seek(-sz, fs.SEEK_END);
                assert.equal(begin, begin);
                assert.equal(stm.rangeEnd, sz * 2);

                stm.seek(-sz * 2 + begin, fs.SEEK_END);
                assert.equal(begin, begin);
                assert.equal(stm.rangeEnd, sz * 2);

                stm.rewind();
                assert.equal(begin, begin);
                assert.equal(stm.rangeEnd, sz * 2);
            });

            it("range intersect with filesize", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var stm = new io.RangeStream(file, sz / 2, sz * 2);

                stm.seek(0, fs.SEEK_END);

                assert.equal(null, stm.readAll());
            });

            it("allow stream.end > stream.size()", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var begin = Math.floor(sz / 2);
                var stm = new io.RangeStream(file, begin, sz * 2);

                assert.equal(begin, stm.rangeBegin);
                assert.equal(sz * 2, stm.rangeEnd);

                assert.ok(stm.rangeEnd - stm.rangeBegin > Number(stm.size()));
                assert.equal(sz - begin, Number(stm.size()));
            });

            it("seek relative to begin as SEEK_SET", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var begin = Math.floor(sz / 2);
                var stm = new io.RangeStream(file, begin, sz * 2);

                stm.seek(0, fs.SEEK_SET);

                assert.equal(sz - begin, Number(stm.size()));
                assert.equal(sz - begin, stm.readAll().length);
            });

            it("seek relative to end as SEEK_END, but never out range", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var begin = Math.floor(sz / 2);
                var stm = new io.RangeStream(file, begin, sz * 2);

                assert.equal(stm.rangeEnd, sz * 2);
                stm.seek(-sz, fs.SEEK_END);

                assert.equal(stm.tell(), sz / 2);
                assert.equal(file.tell(), 0);

                stm.seek(-sz * 2 + begin, fs.SEEK_END);
                assert.throws(() => {
                    stm.seek(-sz * 2 + begin - 1, fs.SEEK_END);
                }, { name: 'RangeError', number: 20006 })
            });

            it("::stat", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var begin = Math.floor(sz / 2);
                var stm = new io.RangeStream(file, begin, sz * 2);

                assert.ok(stm.stat().size < sz);

                var stm = new io.RangeStream(file, 0, sz * 2);
                assert.ok(stm.stat().size === sz);

                assert.isDefined(stm.stat().name);
                assert.isDefined(stm.stat().size);
                assert.isDefined(stm.stat().ctimeMs);
                assert.isDefined(stm.stat().atimeMs);
                assert.isDefined(stm.stat().mtimeMs);

                assert.strictEqual(stm.stat().size, file.stat().size);
                assert.strictEqual(stm.stat().ctimeMs, file.stat().ctimeMs);
                assert.strictEqual(stm.stat().atimeMs, file.stat().atimeMs);
                assert.strictEqual(stm.stat().mtimeMs, file.stat().mtimeMs);
                assert.strictEqual(stm.stat().isFile(), file.stat().isFile());
                assert.strictEqual(stm.stat().isFile(), true);
            });
        });

        describe('RangeStream(Stream, end) constructor', () => {
            it("SeekableStream passed as Stream uses seekable mode", () => {
                var file = fs.openFile(filePath);
                var sz = Number(file.size());
                var end = Math.min(100, sz);
                var stm = new io.RangeStream(file, end);

                // should be treated as RangeStream(file, 0, end)
                assert.equal(stm.rangeBegin, 0);
                assert.equal(stm.rangeEnd, end);

                // seekable operations should work
                stm.seek(0, fs.SEEK_SET);
                stm.rewind();

                // read data and verify it matches direct file read
                file.seek(0, fs.SEEK_SET);
                var expected = file.read(end);
                stm.rewind();
                var actual = stm.readAll();
                assert.equal(0, expected.compare(actual));

                // stat should work
                assert.isDefined(stm.stat());
            });

            it("SeekableStream: size equals end", () => {
                var file = fs.openFile(filePath);
                var stm = new io.RangeStream(file, 200);

                assert.equal(stm.size(), 200);
            });

            it("SeekableStream: tell works after read", () => {
                var file = fs.openFile(filePath);
                var stm = new io.RangeStream(file, 200);

                stm.rewind();
                stm.read(50);
                assert.equal(stm.tell(), 50);
            });

            it("non-seekable stream: basic read", () => {
                var data = Buffer.from("hello world, this is a test of RangeStream with non-seekable stream");
                var ms = new io.MemoryStream();
                ms.write(data);
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 5);

                assert.equal(stm.rangeBegin, 0);
                assert.equal(stm.rangeEnd, 5);

                var buf = stm.readAll();
                assert.equal(buf.length, 5);
                assert.equal(buf.toString(), "hello");
            });

            it("non-seekable stream: read with limit", () => {
                var data = Buffer.from("abcdefghijklmnopqrstuvwxyz");
                var ms = new io.MemoryStream();
                ms.write(data);
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 10);

                // read 3 bytes at a time
                var b1 = stm.read(3);
                assert.equal(b1.toString(), "abc");
                assert.equal(stm.tell(), 3);

                var b2 = stm.read(3);
                assert.equal(b2.toString(), "def");
                assert.equal(stm.tell(), 6);

                var b3 = stm.read(3);
                assert.equal(b3.toString(), "ghi");
                assert.equal(stm.tell(), 9);

                // only 1 byte left
                var b4 = stm.read(3);
                assert.equal(b4.toString(), "j");
                assert.equal(stm.tell(), 10);

                // EOF
                assert.equal(stm.read(1), null);
            });

            it("non-seekable stream: readAll respects end limit", () => {
                var data = Buffer.from("0123456789ABCDEF");
                var ms = new io.MemoryStream();
                ms.write(data);
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 8);
                var buf = stm.readAll();
                assert.equal(buf.length, 8);
                assert.equal(buf.toString(), "01234567");
            });

            it("non-seekable stream: size returns end", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("test data"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 100);
                assert.equal(stm.size(), 100);
            });

            it("non-seekable stream: tell tracks position", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("abcdefghij"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 10);
                assert.equal(stm.tell(), 0);

                stm.read(4);
                assert.equal(stm.tell(), 4);

                stm.read(3);
                assert.equal(stm.tell(), 7);
            });

            it("non-seekable stream: eof detection", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("abc"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 3);
                assert.equal(stm.eof(), false);

                stm.readAll();
                assert.equal(stm.eof(), true);
            });

            it("non-seekable stream: seek/rewind/stat not allowed", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("test"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 4);

                assert.throws(() => {
                    stm.seek(0, fs.SEEK_SET);
                }, { number: 20009 });

                assert.throws(() => {
                    stm.rewind();
                }, { number: 20009 });

                assert.throws(() => {
                    stm.stat();
                }, { number: 20009 });
            });

            it("non-seekable stream: close then read fails", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("test data"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 5);
                stm.read(2);
                stm.close();

                assert_error_msg(() => {
                    stm.read(1);
                }, `[20027] Object closed.`);

                assert_error_msg(() => {
                    stm.tell();
                }, `[20027] Object closed.`);

                assert_error_msg(() => {
                    stm.size();
                }, `[20027] Object closed.`);
            });

            it("non-seekable stream: end=0 reads nothing", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("data"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 0);
                assert.equal(stm.readAll(), null);
                assert.equal(stm.tell(), 0);
                assert.equal(stm.eof(), true);
            });

            it("invalid: negative end", () => {
                var ms = new io.MemoryStream();
                var bs = new io.BufferedStream(ms);

                assert_error_msg(() => {
                    new io.RangeStream(bs, -1);
                }, `'end' must be non-negative integer!`);
            });

            it("non-seekable stream: end larger than actual data", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("short"));
                ms.rewind();
                var bs = new io.BufferedStream(ms);

                var stm = new io.RangeStream(bs, 1000);
                // should read only available data (5 bytes), not hang
                var buf = stm.readAll();
                assert.equal(buf.length, 5);
                assert.equal(buf.toString(), "short");
            });

            it("MemoryStream passed directly uses seekable mode", () => {
                var ms = new io.MemoryStream();
                ms.write(Buffer.from("hello world"));
                ms.rewind();

                // MemoryStream is SeekableStream, should auto-detect
                var stm = new io.RangeStream(ms, 5);
                assert.equal(stm.rangeBegin, 0);
                assert.equal(stm.rangeEnd, 5);

                // seekable operations should work
                stm.rewind();
                var buf = stm.readAll();
                assert.equal(buf.toString(), "hello");

                // seek should work since it's seekable mode
                stm.seek(0, fs.SEEK_SET);
                var buf2 = stm.read(3);
                assert.equal(buf2.toString(), "hel");
            });
        });
    });

    // ref() takes a keepalive entry and close() gives up the handle, so every
    // close path has to release the entry again - otherwise the process never
    // goes idle after a stream was ref()ed and closed.
    describe('stream liveness', () => {
        function liveStreams(name) {
            return process.getActiveResourcesInfo()
                .filter((n) => n === name).length;
        }

        it('memory stream: ref() is live and close() releases it', () => {
            var before = liveStreams('MemoryStream');

            var stm = new io.MemoryStream();
            stm.write('hello');
            assert.strictEqual(stm.ref(), stm);
            assert.equal(liveStreams('MemoryStream'), before + 1);

            stm.close();
            assert.equal(liveStreams('MemoryStream'), before);

            // a closed stream has no handle left: neither the second close nor a
            // later ref() may take the keepalive back
            stm.close();
            stm.ref();
            assert.equal(liveStreams('MemoryStream'), before);
        });

        it('buffered stream: close() releases its own keepalive', () => {
            var before = liveStreams('BufferedStream');

            var inner = new io.MemoryStream();
            inner.write('hello');
            var stm = new io.BufferedStream(inner);
            assert.strictEqual(stm.ref(), stm);
            assert.equal(liveStreams('BufferedStream'), before + 1);

            stm.close();
            assert.equal(liveStreams('BufferedStream'), before);
            inner.close();
        });

        it('range stream: close() releases its keepalive', () => {
            var before = liveStreams('RangeStream');

            var inner = new io.MemoryStream();
            inner.write('0123456789');
            var stm = new io.RangeStream(inner, 2, 5,
                io.RangeStream.SEEK_ORIGIN);
            assert.strictEqual(stm.ref(), stm);
            assert.equal(liveStreams('RangeStream'), before + 1);

            stm.close();
            assert.equal(liveStreams('RangeStream'), before);
            inner.close();
        });
    });
});

