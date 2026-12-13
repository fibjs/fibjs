// fs stat, symlink, close and rmSync coverage.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');
var coroutine = require('coroutine');
var path = require('path');
var fs = require('fs');
var net = require('net');
var zip = require('zip');
var io = require('io');
var {
    ensureDirectoryExisted
} = require('../_helpers/process');

var vmid = coroutine.vmid;
var tmp = require('../_helpers/tmp');

// Work on a copy of the fixture tree and in a temp home: the suite creates
// files, symlinks and permissions next to its fixtures, and the source tree
// stays read-only.
var ROOT = tmp.copyDir(__dirname, tmp.dir('fs-stat-'));
var homedir = tmp.dir('fs-stat-home-');

after(() => {
    tmp.remove(ROOT);
    tmp.remove(homedir);
});

function rmdir(pathname) {
    try {
        fs.rmdir(pathname);
    } catch (e) { }
}

// Windows releases some handles asynchronously (a stream that dropped its last
// reference closes the descriptor on a background fiber), so a recursive remove
// can still see EBUSY/EPERM right after the owning object is gone. Retry with a
// GC + short sleep, like the fixture helpers in worker_threads_fibjs_test.js
// and file_url_support_test.js.
function rmSyncRetry(target) {
    for (var attempt = 0; attempt < 10; attempt++) {
        try {
            fs.rmSync(target, { recursive: true, force: true });
            return;
        } catch (err) {
            if (!err || (err.code !== 'EBUSY' && err.code !== 'EPERM'))
                throw err;

            if (typeof gc == 'function')
                gc();

            coroutine.sleep(Math.min(20 * (attempt + 1), 200));
        }
    }

    // The handles never drained: let the removal report the real error.
    fs.rmSync(target, { recursive: true, force: true });
}

var pathname = path.join(homedir, 'test_dir' + vmid);
var pathname1 = path.join(homedir, 'test1_dir' + vmid);
var pathname2 = path.join(homedir, 'test2_dir' + vmid);

var win = process.platform === 'win32';
var linux = process.platform === 'linux';
var android = process.platform === 'android';
var isIOS = process.platform === 'ios';

// Writing a handle that was opened read-only is EBADF on POSIX; Windows refuses
// the write with EPERM (libuv maps ERROR_ACCESS_DENIED to it).
var write_denied = win ? 'EPERM' : 'EBADF';

function assert_stat_property(statObj) {
    assert.isNumber(statObj.dev)
    assert.isNumber(statObj.mode)
    assert.isNumber(statObj.nlink)
    assert.isNumber(statObj.uid)
    assert.isNumber(statObj.gid)
    assert.isNumber(statObj.rdev)
    assert.isNumber(statObj.blksize)
    assert.isNumber(statObj.ino)
    assert.isNumber(statObj.size)
    assert.isNumber(statObj.blocks)
    assert.isNumber(statObj.atimeMs)
    assert.isNumber(statObj.mtimeMs)
    assert.isNumber(statObj.ctimeMs)
    assert.isNumber(statObj.birthtimeMs)

    assert.ok(statObj.atime instanceof Date)
    assert.ok(statObj.mtime instanceof Date)
    assert.ok(statObj.ctime instanceof Date)
    assert.ok(statObj.birthtime instanceof Date)
}

function rmdir_recursive(pathname) {
    if (!fs.exists(pathname)) return;
    var files = fs.readdir(pathname);
    for (var i = 0; i < files.length; i++) {
        var file = path.join(pathname, files[i]);
        if (fs.stat(file).isDirectory()) {
            rmdir_recursive(file);
        } else {
            fs.unlink(file);
        }
    }
    fs.rmdir(pathname);
}

describe('stat', () => {
    before(() => {
        rmdir_recursive(pathname);
        rmdir_recursive(pathname1);
        rmdir_recursive(pathname2);
    });

    after(() => {
        try {
            fs.unlink(path.join(ROOT, 'unzip_test.zip'));
        } catch (e) { }
    });

    describe("stat", () => {
        it('file', () => {
            var st = fs.stat('.');

            assert_stat_property(st);

            assert.equal(st.isDirectory(), true);
            assert.equal(st.isFile(), false);
            if (win) {
                assert.equal(st.isExecutable(), false);
            } else {
                assert.equal(st.isExecutable(), true);
            }
            assert.equal(st.isReadable(), true);
            assert.equal(st.isWritable(), true);


            st = fs.stat(path.join(ROOT, 'abc', '../'));

            assert.equal(st.isDirectory(), true);
            assert.equal(st.isFile(), false);
            if (win) {
                assert.equal(st.isExecutable(), false);
            } else {
                assert.equal(st.isExecutable(), true);
            }
            assert.equal(st.isReadable(), true);
            assert.equal(st.isWritable(), true);
        });

        it('directory', () => {
            var test_dir = path.resolve(ROOT, `./fs_files/dir${coroutine.vmid}`);

            rmdir(test_dir);
            ensureDirectoryExisted(test_dir);
            var st = fs.stat(test_dir);
            rmdir(test_dir);

            assert_stat_property(st);

            assert.equal(st.isDirectory(), true);
            assert.equal(st.isFile(), false);
            if (win) {
                assert.equal(st.isExecutable(), false);
            } else {
                assert.equal(st.isExecutable(), true);
            }
            assert.equal(st.isReadable(), true);
            assert.equal(st.isWritable(), true);
        });

        it('error.code', () => {
            var code;

            try {
                fs.stat('aaaa');
            } catch (e) {
                code = e.code;
            }

            assert.equal(code, "ENOENT");
        });

        it('stat missing path keeps syscall/path', () => {
            var missing = path.join(homedir, 'missing_stat_' + vmid + Date.now());

            assert.throws(() => {
                fs.stat(missing);
            }, (err) => {
                assert.ok(err instanceof Error);
                assert.equal(err.code, 'ENOENT');
                assert.equal(err.syscall, 'stat');
                assert.equal(err.path, missing);
                return true;
            });
        });

        it('lstat missing path keeps syscall/path', () => {
            var missing = path.join(homedir, 'missing_lstat_' + vmid + Date.now());

            assert.throws(() => {
                fs.lstat(missing);
            }, (err) => {
                assert.ok(err instanceof Error);
                assert.equal(err.code, 'ENOENT');
                assert.equal(err.syscall, 'lstat');
                assert.equal(err.path, missing);
                return true;
            });
        });

        it('stat with options', () => {
            // note: the `bigint` option is not implemented; only the option object itself is accepted
            var st = fs.stat('.', {});
            assert_stat_property(st);
            assert.equal(st.isDirectory(), true);

            // Test nanosecond properties
            assert.isNumber(st.mtimeNs);
            assert.isNumber(st.atimeNs);
            assert.isNumber(st.ctimeNs);
            assert.isNumber(st.birthtimeNs);
        });

        it('lstat with options', () => {
            // note: the `bigint` option is not implemented; only the option object itself is accepted
            var st = fs.lstat('.', {});
            assert_stat_property(st);
            assert.equal(st.isDirectory(), true);

            // Test nanosecond properties
            assert.isNumber(st.mtimeNs);
            assert.isNumber(st.atimeNs);
            assert.isNumber(st.ctimeNs);
            assert.isNumber(st.birthtimeNs);
        });

        it('fstat with options', () => {
            var fd = fs.open(path.join(ROOT, 'fs_test_fixture.js'));
            // note: the `bigint` option is not implemented; only the option object itself is accepted
            var st = fs.fstat(fd, {});
            fs.close(fd);

            assert_stat_property(st);
            assert.equal(st.isFile(), true);

            // Test nanosecond properties
            assert.isNumber(st.mtimeNs);
            assert.isNumber(st.atimeNs);
            assert.isNumber(st.ctimeNs);
            assert.isNumber(st.birthtimeNs);
        });

        it('stat nanosecond properties', () => {
            var st = fs.stat('.');

            // Nanosecond properties should be numbers (int64)
            assert.isNumber(st.mtimeNs);
            assert.isNumber(st.atimeNs);
            assert.isNumber(st.ctimeNs);
            assert.isNumber(st.birthtimeNs);

            // Nanosecond values should be valid (non-negative)
            assert.ok(st.mtimeNs >= 0, 'mtimeNs should be non-negative');
            assert.ok(st.atimeNs >= 0, 'atimeNs should be non-negative');
            assert.ok(st.ctimeNs >= 0, 'ctimeNs should be non-negative');
            assert.ok(st.birthtimeNs >= 0, 'birthtimeNs should be non-negative');
        });
    });

    it("file open & close", () => {
        var fd = fs.open(path.join(ROOT, 'fs_test_fixture.js'));

        assert.isNumber(fd.fd);
        assert.greaterThan(fd.fd, -1);
        assert.doesNotThrow(() => {
            fs.close(fd);
        });

        // Node.js compatibility: closing an already closed handle reports EBADF
        assert.throws(() => {
            fs.close(fd);
        }, { code: 'EBADF' });

        var fd1 = fs.open(path.join(ROOT, 'fs_test_fixture.js'));
        var fd2 = fs.open(path.join(ROOT, 'fs_test_fixture.js'));

        assert.greaterThan(fd2.fd, fd1.fd);
        fs.close(fd1);
        fs.close(fd2);
    });

    it("fs.open with integer flags (fs.constants compatibility)", () => {
        var tmpFile = path.join(homedir, 'test_open_intflags_' + vmid + '.txt');
        try {
            // O_WRONLY | O_CREAT | O_TRUNC using fibjs portable constants
            var flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC;
            var fd = fs.open(tmpFile, flags, 0o644);
            assert.greaterThan(fd.fd, -1);
            fs.close(fd);
            assert.ok(fs.exists(tmpFile), 'file should be created with integer flags');

            // Re-open with O_RDONLY to verify the file was created
            var fdRead = fs.open(tmpFile, fs.constants.O_RDONLY);
            assert.greaterThan(fdRead.fd, -1);
            fs.close(fdRead);

            // O_WRONLY | O_APPEND using fibjs portable constants
            var appendFlags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_APPEND;
            var fdAppend = fs.open(tmpFile, appendFlags, 0o644);
            assert.greaterThan(fdAppend.fd, -1);
            fs.close(fdAppend);
        } finally {
            if (fs.exists(tmpFile))
                fs.unlink(tmpFile);
        }
    });

    it("fs.open with a null or undefined mode uses the default", () => {
        var fd = fs.open(__filename, 'r', null);
        assert.greaterThan(fd.fd, -1);
        fs.close(fd);

        var fd2 = fs.open(__filename, 'r', undefined);
        assert.greaterThan(fd2.fd, -1);
        fs.close(fd2);
    });

    it("file openSync & closeSync", () => {
        var fd = fs.openSync(path.join(ROOT, 'fs_test_fixture.js'));
        assert.greaterThan(fd.fd, -1);
        assert.doesNotThrow(() => {
            fs.closeSync(fd);
        });

        // Node.js compatibility: closing an already closed handle reports EBADF
        assert.throws(() => {
            fs.closeSync(fd);
        }, { code: 'EBADF' });

        var fd1 = fs.openSync(path.join(ROOT, 'fs_test_fixture.js'));
        var fd2 = fs.openSync(path.join(ROOT, 'fs_test_fixture.js'));

        assert.greaterThan(fd2.fd, fd1.fd);
        fs.closeSync(fd1);
        fs.closeSync(fd2);
    });

    it("file openFile & close", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        assert.doesNotThrow(() => {
            f.read(100);
        });
        f.close();
        assert.throws(() => {
            f.read(100);
        });

        assert.ok(fs.exists(path.join(ROOT, 'fs_test_fixture.js')));
    });

    it("file.stat", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));

        assert.deepEqual(f.stat().toJSON(), fs.stat(path.join(ROOT, 'fs_test_fixture.js')).toJSON());
    });

    describe("symlink & lstat & readlink & realpath", () => {
        function proc() {
            var fn = path.join(ROOT, 'fs_test_fixture.js');
            var fn1 = path.join(ROOT, 'fs_test.js.symlink' + vmid);
            fs.symlink(fn, fn1);
            var _lstat = fs.lstat(fn1);

            assert_stat_property(_lstat);

            assert.ok(_lstat.isSymbolicLink());
            assert.equal(fs.readlink(fn1), fn);
            assert.equal(fs.realpath(fn1), fn);
            assert.equal(fs.readFile(fn).toString(), fs.readFile(fn1).toString());
            if (win) {
                var dir = path.join(ROOT, 'dirtest');
                var dir1 = path.join(ROOT, 'dirtestsymlink');
                var file = path.join(dir, 'file');
                var file1 = path.join(dir1, 'file');
                fs.mkdir(dir, 511);
                fs.writeFile(file, 'symlink test');
                fs.symlink(dir, dir1, 'junction');
                assert.equal(fs.readFile(file1).toString(), 'symlink test');
                fs.unlink(file1);
                fs.rmdir(dir1);
                fs.rmdir(dir);
            }
            fs.unlink(fn1);
        }
        it("number version", () => {
            proc(false);
        });

        it("realpath should resolve symlink in middle of path", () => {
            // Create test directory structure
            var realDir = path.join(ROOT, 'realpath_test_real' + vmid);
            var linkDir = path.join(ROOT, 'realpath_test_link' + vmid);
            var realFile = path.join(realDir, 'test.txt');
            var linkFile = path.join(linkDir, 'test.txt');

            // cleanup first in case of previous failed test
            try { fs.unlink(linkDir); } catch (e) { }
            try { fs.unlink(realFile); } catch (e) { }
            try { fs.rmdir(realDir); } catch (e) { }

            fs.mkdir(realDir);
            fs.writeFile(realFile, 'realpath test');
            fs.symlink(realDir, linkDir);

            // realpath should resolve symlink in the middle of path
            assert.equal(fs.realpath(linkFile), realFile);

            // cleanup
            fs.unlink(linkDir);
            fs.unlink(realFile);
            fs.rmdir(realDir);
        });
    })

    it("access", () => {
        var fn = path.join(ROOT, 'fs_test_fixture.js');
        var fn1 = path.join(ROOT, 'fs_test.js.access' + vmid);
        assert.doesNotThrow(() => {
            fs.access(fn, fs.constants.F_OK | fs.constants.W_OK | fs.constants.R_OK);
        });
        assert.throws(() => {
            fs.access(fn1, fs.constants.F_OK);
        }, { code: 'ENOENT' })
    })

    it("promises", async () => {
        var f = await fs.promises.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        assert.isTrue(f.stat() instanceof Promise);
        assert.property(await f.stat(), 'size');
        await f.close();

        var f = await fs.promises.open(path.join(ROOT, 'fs_test_fixture.js'));
        assert.isTrue(f.stat() instanceof Promise);
        assert.property(await f.stat(), 'size');
        await f.close();
    });

    it("promises missing file keeps syscall/path", async () => {
        var missing = path.join(ROOT, '__missing_fs_promises_' + vmid);

        await assert.rejects(() => fs.promises.open(missing, 'r'), (err) => {
            assert.equal(err.code, 'ENOENT');
            assert.equal(err.syscall, 'open');
            assert.equal(err.path, missing);
            return true;
        });
    });

    it("callback missing file keeps syscall/path", (ctx, done) => {
        var missing = path.join(ROOT, '__missing_fs_callback_' + vmid);

        fs.open(missing, 'r', (err) => {
            try {
                assert.ok(err instanceof Error);
                assert.equal(err.code, 'ENOENT');
                assert.equal(err.syscall, 'open');
                assert.equal(err.path, missing);
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("promises.constants", () => {
        var fsp = require('fs/promises');
        assert.isObject(fsp.constants);
        assert.equal(fsp.constants.F_OK, 0);
        assert.equal(fsp.constants.R_OK, 4);
        assert.equal(fsp.constants.W_OK, 2);
        assert.equal(fsp.constants.X_OK, 1);
        assert.equal(fsp.constants.O_RDONLY, 0);
        assert.equal(fsp.constants.O_WRONLY, 1);
        assert.equal(fsp.constants.O_RDWR, 2);
        assert.equal(fsp.constants.O_CREAT, 512);
        assert.equal(fsp.constants.O_TRUNC, 1024);
        assert.equal(fsp.constants.O_APPEND, 8);
        // Also verify fs.promises.constants === fs.constants (same shape)
        assert.equal(fsp.constants.F_OK, fs.constants.F_OK);
        assert.equal(fsp.constants.R_OK, fs.constants.R_OK);
        assert.equal(fsp.constants.W_OK, fs.constants.W_OK);
    });

    it("FileHandle.read returns {bytesRead, buffer}", async () => {
        var fn = path.join(ROOT, '_test_fh_read_' + vmid);
        fs.writeFile(fn, 'hello world');
        try {
            var fh = await fs.promises.open(fn, 'r');
            var buf = Buffer.alloc(1024);
            var result = await fh.read(buf, 0, 1024, 0);

            assert.isObject(result);
            assert.property(result, 'bytesRead');
            assert.property(result, 'buffer');
            assert.equal(result.bytesRead, 11);
            assert.deepEqual(result.buffer, buf);
            assert.equal(buf.slice(0, 11).toString(), 'hello world');
            await fh.close();

            // read with object argument
            fh = await fs.promises.open(fn, 'r');
            var buf2 = Buffer.alloc(1024);
            var result2 = await fh.read({ buffer: buf2, offset: 0, length: 1024, position: 0 });
            assert.isObject(result2);
            assert.equal(result2.bytesRead, 11);
            assert.equal(result2.buffer.slice(0, 11).toString(), 'hello world');
            await fh.close();
        } finally {
            fs.unlink(fn);
        }
    });

    it("FileHandle.readFile", async () => {
        var fn = path.join(ROOT, '_test_fh_readfile_' + vmid);
        fs.writeFile(fn, 'readFile test content');
        try {
            var fh = await fs.promises.open(fn, 'r');
            var data = await fh.readFile();
            assert.isTrue(Buffer.isBuffer(data));
            assert.equal(data.toString(), 'readFile test content');
            await fh.close();

            // readFile with encoding
            fh = await fs.promises.open(fn, 'r');
            var str = await fh.readFile('utf8');
            assert.isString(str);
            assert.equal(str, 'readFile test content');
            await fh.close();

            fh = await fs.promises.open(fn, 'a');
            await assert.rejects(() => fh.readFile('utf8'), (err) => {
                assert.equal(err.code, 'EBADF');
                assert.equal(err.syscall, 'read');
                return true;
            });
            await fh.close();
        } finally {
            fs.unlink(fn);
        }
    });

    it("FileHandle.writeFile", async () => {
        var fn = path.join(ROOT, '_test_fh_writefile_' + vmid);
        try {
            // writeFile with Buffer
            var fh = await fs.promises.open(fn, 'w+');
            var n = await fh.writeFile(Buffer.from('buffer data'));
            assert.equal(n, 11);
            await fh.close();
            assert.equal(fs.readFile(fn).toString(), 'buffer data');

            // writeFile with string
            fh = await fs.promises.open(fn, 'w+');
            n = await fh.writeFile('string data');
            assert.equal(n, 11);
            await fh.close();
            assert.equal(fs.readFile(fn).toString(), 'string data');

            fh = await fs.promises.open(fn, 'r');
            try {
                await assert.rejects(() => fh.writeFile('x'), (err) => {
                    assert.equal(err.code, write_denied);
                    assert.equal(err.syscall, 'write');
                    return true;
                });
            } finally {
                // close before the unlink: Windows cannot unlink an open file,
                // and the EBUSY would hide the error the assertions report
                await fh.close();
            }
        } finally {
            fs.unlink(fn);
        }
    });

    it("FileHandle.write keeps syscall on readonly handle", async () => {
        var fn = path.join(ROOT, '_test_fh_write_error_' + vmid);
        fs.writeFile(fn, 'hello world');
        try {
            var fh = await fs.promises.open(fn, 'r');
            try {
                await assert.rejects(() => fh.write('x'), (err) => {
                    assert.equal(err.code, write_denied);
                    assert.equal(err.syscall, 'write');
                    assert.equal(err.args.buffer, '<Buffer len=1>');
                    assert.equal(err.args.length, '1');
                    assert.equal(err.args.position, '-1');
                    return true;
                });

                await assert.rejects(() => fh.write(new Buffer(2048)), (err) => {
                    assert.equal(err.code, write_denied);
                    assert.equal(err.args.buffer, '<Buffer len=2048>');
                    assert.equal(err.args.length, '2048');
                    return true;
                });
            } finally {
                // close before the unlink: Windows cannot unlink an open file,
                // and the EBUSY would hide the error the assertions report
                await fh.close();
            }
        } finally {
            fs.unlink(fn);
        }
    });

    it("fs.readSync with numeric fd", () => {
        var fn = path.join(ROOT, '_test_readSync_fd_' + vmid);
        fs.writeFile(fn, 'numeric fd test');
        try {
            var fh = fs.openSync(fn, 'r');
            var buf = Buffer.alloc(1024);
            var n = fs.readSync(fh.fd, buf, 0, 1024, 0);
            assert.equal(n, 15);
            assert.equal(buf.slice(0, 15).toString(), 'numeric fd test');
            fs.closeSync(fh);
        } finally {
            fs.unlink(fn);
        }
    });

    it("write methods return value validation", () => {
        var fn = path.join(ROOT, 'fs_write_test' + vmid);

        try {
            // Test fs.writeFile return value
            var testContent = 'File write test content';
            var result = fs.writeFile(fn, testContent);
            assert.equal(result, 23);

            // Verify file was written
            var readContent = fs.readFile(fn).toString();
            assert.equal(readContent, testContent);

            // Test fs.appendFile return value
            result = fs.appendFile(fn, ' appended');
            assert.equal(result, 9);

            // Test file handle write return value (write now returns Boolean)
            var f = fs.openFile(fn, 'w+');
            var writeData = 'Handle write test';
            var bytesWritten = f.write(writeData);
            assert.equal(bytesWritten, true);

            // Test write with Buffer
            f.rewind();
            f.truncate(0);
            var bufferData = new Buffer('Buffer write test');
            bytesWritten = f.write(bufferData);
            assert.equal(bytesWritten, true);

            // Test write with empty string
            f.rewind();
            f.truncate(0);
            bytesWritten = f.write('');
            assert.equal(bytesWritten, true);

            f.close();
        } finally {
            try {
                fs.unlink(fn);
            } catch (e) { }
        }
    });


    describe("stream close event", () => {
        it("EOF autoDestroy triggers close", () => {
            var fn = path.join(ROOT, '_test_close_fs_' + coroutine.vmid);
            fs.writeFile(fn, 'hello world');
            try {
                var f = fs.openFile(fn);
                var events = [];
                var done = new coroutine.Event();
                f.on('data', () => { events.push('data'); });
                f.on('end', () => { events.push('end'); });
                f.on('close', () => { events.push('close'); done.set(); });
                done.wait();
                assert.ok(events.indexOf('end') >= 0);
                assert.ok(events.indexOf('close') >= 0);
                assert.ok(events.indexOf('end') < events.indexOf('close'));
            } finally {
                fs.unlink(fn);
            }
        });

        it("destroy() triggers close", () => {
            var fn = path.join(ROOT, '_test_close_fs2_' + coroutine.vmid);
            fs.writeFile(fn, 'hello world');
            try {
                var f = fs.openFile(fn);
                var done = new coroutine.Event();
                var closed = false;
                f.on('close', () => { closed = true; done.set(); });
                f.destroy();
                done.wait();
                assert.strictEqual(closed, true);
            } finally {
                fs.unlink(fn);
            }
        });

        it("destroy(err) emits error then close", () => {
            var fn = path.join(ROOT, '_test_close_fs3_' + coroutine.vmid);
            fs.writeFile(fn, 'hello world');
            try {
                var f = fs.openFile(fn);
                var events = [];
                var done = new coroutine.Event();
                f.on('error', () => { events.push('error'); });
                f.on('close', () => { events.push('close'); done.set(); });
                f.destroy(new Error('test'));
                done.wait();
                assert.deepStrictEqual(events, ['error', 'close']);
            } finally {
                fs.unlink(fn);
            }
        });
    });


    describe("rmSync (Node.js compatibility)", () => {
        var rm_base = path.join(homedir, 'rm_sync_compat_test' + vmid);

        function rmBase() {
            fs.rmSync(rm_base, { recursive: true, force: true });
            fs.mkdir(rm_base, { recursive: true });
            return rm_base;
        }

        function catchError(fn) {
            try {
                fn();
                return null;
            } catch (e) {
                return e;
            }
        }

        it("rmSync removes a single file", () => {
            var base = rmBase();
            var f = path.join(base, 'a.txt');
            fs.writeFile(f, 'x');
            fs.rmSync(f);
            assert.equal(fs.exists(f), false);
        });

        it("rmSync with recursive removes a file too", () => {
            var base = rmBase();
            var f = path.join(base, 'b.txt');
            fs.writeFile(f, 'x');
            fs.rmSync(f, { recursive: true });
            assert.equal(fs.exists(f), false);
        });

        it("rmSync with recursive removes a directory tree", () => {
            var base = rmBase();
            var d = path.join(base, 'tree');
            fs.mkdir(path.join(d, 'a', 'b'), { recursive: true });
            fs.writeFile(path.join(d, 'a', 'b', 'c.txt'), 'x');
            fs.writeFile(path.join(d, 'root.txt'), 'x');
            fs.rmSync(d, { recursive: true });
            assert.equal(fs.exists(d), false);
        });

        it("rmSync with recursive removes empty directory", () => {
            var base = rmBase();
            var d = path.join(base, 'emptydir_rec');
            fs.mkdir(d);
            fs.rmSync(d, { recursive: true });
            assert.equal(fs.exists(d), false);
        });

        it("rmSync without recursive throws ERR_FS_EISDIR on empty directory", () => {
            var base = rmBase();
            var d = path.join(base, 'emptydir');
            fs.mkdir(d);
            var err = catchError(() => fs.rmSync(d));
            assert.ok(err, 'should throw');
            assert.equal(err.code, 'ERR_FS_EISDIR');
            assert.equal(err.name, 'SystemError');
            assert.equal(fs.exists(d), true);
        });

        it("rmSync without recursive throws ERR_FS_EISDIR on non-empty directory", () => {
            var base = rmBase();
            var d = path.join(base, 'nonemptydir');
            fs.mkdir(d);
            fs.writeFile(path.join(d, 'f.txt'), 'x');
            var err = catchError(() => fs.rmSync(d));
            assert.ok(err, 'should throw');
            assert.equal(err.code, 'ERR_FS_EISDIR');
            assert.equal(err.name, 'SystemError');
            assert.equal(fs.exists(d), true);
        });

        it("rmSync throws ENOENT for nonexistent path", () => {
            var base = rmBase();
            var err = catchError(() => fs.rmSync(path.join(base, 'nope')));
            assert.ok(err, 'should throw');
            assert.equal(err.code, 'ENOENT');
        });

        it("rmSync with force ignores nonexistent path", () => {
            var base = rmBase();
            fs.rmSync(path.join(base, 'nope'), { force: true });
        });

        it("rmSync with force and recursive ignores nonexistent path", () => {
            var base = rmBase();
            fs.rmSync(path.join(base, 'nope'), { force: true, recursive: true });
        });

        if (!win) {
            it("rmSync removes symlink to file and keeps target", () => {
                var base = rmBase();
                var target = path.join(base, 'real.txt');
                var link = path.join(base, 'link.txt');
                fs.writeFile(target, 'x');
                fs.symlink(target, link);
                fs.rmSync(link);
                assert.equal(fs.exists(link), false);
                assert.equal(fs.exists(target), true);
            });

            it("rmSync recursive removes only the symlink, not the target directory contents", () => {
                var base = rmBase();
                var target = path.join(base, 'linktarget');
                var link = path.join(base, 'linkdir');
                var precious = path.join(target, 'precious.txt');
                fs.mkdir(target);
                fs.writeFile(precious, 'x');
                fs.symlink(target, link);
                fs.rmSync(link, { recursive: true });
                assert.equal(fs.exists(link), false);
                assert.equal(fs.exists(precious), true);
            });

            it("rmSync recursive removes dangling symlink", () => {
                var base = rmBase();
                var link = path.join(base, 'dangling');
                fs.symlink(path.join(base, 'does-not-exist'), link);
                fs.rmSync(link, { recursive: true });
                assert.equal(fs.exists(link), false);
            });

            it("rmSync recursive does not follow symlinks inside a directory", () => {
                var base = rmBase();
                var outside = path.join(base, 'outside');
                var inside = path.join(base, 'inside');
                fs.mkdir(outside);
                fs.mkdir(inside);
                fs.writeFile(path.join(outside, 'precious.txt'), 'x');
                fs.symlink(outside, path.join(inside, 'mylink'));
                fs.rmSync(inside, { recursive: true });
                assert.equal(fs.exists(inside), false);
                assert.equal(fs.exists(path.join(outside, 'precious.txt')), true);
            });
        }

    });

});
