// fs read/write and file handle coverage.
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
var ROOT = tmp.copyDir(__dirname, tmp.dir('fs-read-write-'));
var homedir = tmp.dir('fs-read-write-home-');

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

describe('read and write', () => {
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

    describe('read', () => {
        var fd;
        before(() => fd = fs.open(path.join(ROOT, 'fs_files', 'read.txt')));
        after(() => fs.close(fd));

        describe('fiber sync', () => {
            it('zero read', () => {
                const buf = Buffer.alloc(1);
                let bytes = fs.read(fd, buf);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));

                bytes = fs.read(fd, buf, 0);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));

                bytes = fs.read(fd, buf, 0, 0);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));

                bytes = fs.read(fd, buf, 0, 0, 0);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));
            });

            it('full read', () => {
                const buf = Buffer.alloc(15);
                const bytes = fs.read(fd, buf, 0, 15, 0);
                assert.equal(bytes, 15);
                assert.deepEqual(buf, new Buffer('abcdefg\nhijklmn'));
            });

            it('repeat read', () => {
                const buf1 = Buffer.alloc(15);
                const buf2 = Buffer.alloc(15);
                const buf3 = Buffer.alloc(1);
                const bytes1 = fs.read(fd, buf1, 0, 15, 0);
                const bytes2 = fs.read(fd, buf2, 0, 15, 0);
                const bytes3 = fs.read(fd, buf3, 0, 1);
                assert.equal(bytes1, 15);
                assert.equal(bytes2, 15);
                assert.equal(bytes3, 0);
                assert.deepEqual(buf1, new Buffer('abcdefg\nhijklmn'));
                assert.deepEqual(buf2, new Buffer('abcdefg\nhijklmn'));
                assert.deepEqual(buf3, Buffer.alloc(1));
            });

            it('offset error read', () => {
                const buf = Buffer.alloc(1);
                assert.throws(() => fs.read(fd, buf, 1, 1, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.read(fd, buf, 2, 1, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.read(fd, buf, -1, 1, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.doesNotThrow(() => fs.read(fd, buf, 0, 1, 0));
            });

            it('beyond buffer error read', () => {
                const buf = Buffer.alloc(4);
                assert.throws(() => fs.read(fd, buf, 2, 3, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.read(fd, buf, 3, 2, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.read(fd, buf, 0, -1, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.doesNotThrow(() => fs.read(fd, buf, 2, 2, 0));
            });

            it('spec offset read', () => {
                const buf = Buffer.alloc(16);
                buf.write('x');
                let bytes = fs.read(fd, buf, 1, 15, 0);
                assert.equal(bytes, 15);
                assert.deepEqual(buf, new Buffer('xabcdefg\nhijklmn'));
            });

            it('spec position read', () => {
                const buf = Buffer.alloc(14);
                let bytes = fs.read(fd, buf, 0, 14, 1);
                assert.equal(bytes, 14);
                assert.deepEqual(buf, new Buffer('bcdefg\nhijklmn'));
            });
        });

        describe('block sync', () => {
            it('zero read', () => {
                const buf = Buffer.alloc(1);
                let bytes = fs.read(fd, buf);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));

                bytes = fs.read(fd, buf, 0);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));

                bytes = fs.read(fd, buf, 0, 0);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));

                bytes = fs.read(fd, buf, 0, 0, 0);
                assert.equal(bytes, 0);
                assert.deepEqual(buf, Buffer.alloc(1));
            });

            it('full read', () => {
                const buf = Buffer.alloc(15);
                const bytes = fs.readSync(fd, buf, 0, 15, 0);
                assert.equal(bytes, 15);
                assert.deepEqual(buf, new Buffer('abcdefg\nhijklmn'));
            });

            it('repeat read', () => {
                const buf1 = Buffer.alloc(15);
                const buf2 = Buffer.alloc(15);
                const buf3 = Buffer.alloc(1);
                const bytes1 = fs.readSync(fd, buf1, 0, 15, 0);
                const bytes2 = fs.readSync(fd, buf2, 0, 15, 0);
                const bytes3 = fs.readSync(fd, buf3, 0, 1);
                assert.equal(bytes1, 15);
                assert.equal(bytes2, 15);
                assert.equal(bytes3, 0);
                assert.deepEqual(buf1, new Buffer('abcdefg\nhijklmn'));
                assert.deepEqual(buf2, new Buffer('abcdefg\nhijklmn'));
                assert.deepEqual(buf3, Buffer.alloc(1));
            });

            it('offset error read', () => {
                const buf = Buffer.alloc(1);
                assert.throws(() => fs.readSync(fd, buf, 1, 15, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.readSync(fd, buf, 2, 15, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.readSync(fd, buf, -1, 1, 0), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.doesNotThrow(() => fs.readSync(fd, buf, 0, 1, 0));
            });

            it('beyond buffer error read', () => {
                const buf = Buffer.alloc(4);
                assert.throws(() => fs.readSync(fd, buf, 2, 3, 0));
                assert.throws(() => fs.readSync(fd, buf, 3, 2, 0));
                assert.doesNotThrow(() => fs.readSync(fd, buf, 2, 2, 0));
            });

            it('spec offset read', () => {
                const buf = Buffer.alloc(16);
                buf.write('x');
                let bytes = fs.readSync(fd, buf, 1, 15, 0);
                assert.equal(bytes, 15);
                assert.deepEqual(buf, new Buffer('xabcdefg\nhijklmn'));
            });

            it('spec position read', () => {
                const buf = Buffer.alloc(14);
                let bytes = fs.readSync(fd, buf, 0, 14, 1);
                assert.equal(bytes, 14);
                assert.deepEqual(buf, new Buffer('bcdefg\nhijklmn'));
            });
        });

        describe('event callback', () => {
            it('zero read', (ctx, done) => {
                const buf = Buffer.alloc(1);
                fs.read(fd, buf, (err, bytes) => {
                    if (err) done(err)
                    else {
                        assert.equal(bytes, 0);
                        assert.deepEqual(buf, Buffer.alloc(1));
                        fs.read(fd, buf, 0, (err, bytes) => {
                            if (err) done(err)
                            else {
                                assert.equal(bytes, 0);
                                assert.deepEqual(buf, Buffer.alloc(1));
                                fs.read(fd, buf, 0, 0, (err, bytes) => {
                                    if (err) done(err)
                                    else {
                                        assert.equal(bytes, 0);
                                        assert.deepEqual(buf, Buffer.alloc(1));
                                        fs.read(fd, buf, 0, 0, 0, (err, bytes) => {
                                            if (err) done(err)
                                            else {
                                                assert.equal(bytes, 0);
                                                assert.deepEqual(buf, Buffer.alloc(1));
                                                done();
                                            }
                                        });
                                    }
                                });
                            }
                        });
                    }
                });
            });

            it('full read', (ctx, done) => {
                const buf = Buffer.alloc(15);
                fs.read(fd, buf, 0, 15, 0, (err, bytes) => {
                    if (err) done(err)
                    else {
                        assert.equal(bytes, 15);
                        assert.deepEqual(buf, new Buffer('abcdefg\nhijklmn'));
                        done();
                    }
                });
            });

            it('repeat read', (ctx, done) => {
                const buf1 = Buffer.alloc(15);
                const buf2 = Buffer.alloc(15);
                const buf3 = Buffer.alloc(1);
                fs.read(fd, buf1, 0, 15, 0, (err, bytes1) => {
                    if (err) done(err)
                    else {
                        fs.read(fd, buf2, 0, 15, 0, (err, bytes2) => {
                            if (err) done(err)
                            else {
                                fs.read(fd, buf2, 3, 1, (err, bytes3) => {
                                    if (err) done(err)
                                    else {
                                        assert.equal(bytes1, 15);
                                        assert.equal(bytes2, 15);
                                        assert.equal(bytes3, 0);
                                        assert.deepEqual(buf1, new Buffer('abcdefg\nhijklmn'));
                                        assert.deepEqual(buf2, new Buffer('abcdefg\nhijklmn'));
                                        assert.deepEqual(buf3, Buffer.alloc(1));
                                        done();
                                    }
                                });
                            }
                        });
                    }
                });
            });

            it('offset error read', (ctx, done) => {
                const buf = Buffer.alloc(1);
                fs.read(fd, buf, 1, 1, 0, (err, bytes) => {
                    if (err) {
                        fs.read(fd, buf, 2, 1, 0, (err, bytes) => {
                            if (err) {
                                fs.read(fd, buf, -1, 1, 0, (err, byts) => {
                                    if (err) {
                                        fs.read(fd, buf, 0, 1, 0, (err, byts) => {
                                            if (err) done(err)
                                            else
                                                done();
                                        });
                                    } else done(new Error('should throws'));
                                });
                            } else done(new Error('should throws'));
                        });
                    } else done(new Error('should throws'));
                });
            });

            it('beyond buffer error read', (ctx, done) => {
                const buf = Buffer.alloc(4);
                fs.read(fd, buf, 2, 3, 0, (err, bytes) => {
                    if (err) {
                        fs.read(fd, buf, 3, 2, 0, (err, bytes) => {
                            if (err) {
                                fs.read(fd, buf, 2, 2, 0, (err, byts) => {
                                    if (err) done(err)
                                    else
                                        done();
                                });
                            } else done(new Error('should throws'));
                        });
                    } else done(new Error('should throws'));
                });
            });

            it('spec offset read', (ctx, done) => {
                const buf = Buffer.alloc(16);
                buf.write('x');
                fs.read(fd, buf, 1, 15, 0, (err, bytes) => {
                    if (err) done(err)
                    else {
                        assert.equal(bytes, 15);
                        assert.deepEqual(buf, new Buffer('xabcdefg\nhijklmn'));
                        done();
                    }
                });
            });

            it('spec position read', (ctx, done) => {
                const buf = Buffer.alloc(14);
                fs.read(fd, buf, 0, 14, 1, (err, bytes) => {
                    if (err) done(err)
                    else {
                        assert.equal(bytes, 14);
                        assert.deepEqual(buf, new Buffer('bcdefg\nhijklmn'));
                        done();
                    }
                });
            });
        });
    });


    describe('write', () => {
        var fd;

        beforeEach(() => fd = fs.open(path.join(homedir, 'test.txt'), 'w+'));
        afterEach(() => fs.close(fd));
        after(() => {
            try {
                fs.unlink(path.join(homedir, 'test.txt'));
            } catch (e) { }
        });

        it("normal write", () => {
            var buf = Buffer.alloc(3);
            fs.write(fd, 'abc');
            fs.read(fd, buf, 0, 3, 0);
            assert.deepEqual(buf, new Buffer('abc'));
        });

        it("multi write", () => {
            var buf = Buffer.alloc(6);
            fs.write(fd, 'abc');
            fs.write(fd, 'abc');
            fs.read(fd, buf, 0, 6, 0);
            assert.deepEqual(buf, new Buffer('abcabc'));
        });

        it("spec offset", () => {
            var buf = Buffer.from("abc");
            fs.write(fd, buf, 1);
            fs.write(fd, 'd');
            fs.read(fd, buf, 0, 3, 0);
            assert.deepEqual(buf, new Buffer('bcd'));

            assert.throws(() => {
                fs.write(fd, buf, -1);
            });

            assert.throws(() => {
                fs.write(fd, buf, 4);
            });
        });

        it("spec length", () => {
            var buf = Buffer.from("abc");
            fs.write(fd, buf, 0, 2);
            fs.write(fd, 'd');
            fs.read(fd, buf, 0, 3, 0);
            assert.deepEqual(buf, new Buffer('abd'));

            var buf = Buffer.from("abc");
            fs.write(fd, buf, 1, 2, 0);
            fs.write(fd, 'd');
            fs.read(fd, buf, 0, 3, 0);
            assert.deepEqual(buf, new Buffer('bcd'));

            assert.throws(() => {
                fs.write(fd, buf, 0, 4);
            });
        });

        it("spec position", () => {
            var buf = Buffer.from("abc");
            fs.write(fd, buf, 0, 3, 10);
            fs.read(fd, buf, 0, 3, 10);
            assert.deepEqual(buf, new Buffer('abc'));
        });
    });

    it("readdir", () => {
        var fl = fs.readdir(path.join(ROOT, 'dir_test'));
        assert.deepEqual(fl.sort(), ["dir1", "file1", "file2"]);

        var fl = fs.readdir(path.join(ROOT, 'dir_test'), { recursive: true });

        if (win)
            assert.deepEqual(fl.sort(), ["dir1", "dir1\\file3", "file1", "file2"]);
        else
            assert.deepEqual(fl.sort(), ["dir1", "dir1/file3", "file1", "file2"]);
    });

    it("readdir missing path keeps syscall/path", () => {
        var missing = path.join(homedir, 'missing_readdir_' + vmid + Date.now());

        assert.throws(() => {
            fs.readdir(missing);
        }, (err) => {
            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ENOENT');
            assert.equal(err.syscall, 'scandir');
            assert.equal(err.path, missing);
            return true;
        });
    });

    it("readdir with withFileTypes", () => {
        var entries = fs.readdir(path.join(ROOT, 'dir_test'), { withFileTypes: true });
        assert.equal(entries.length, 3);

        // Check entries are DirEntry objects
        entries.forEach(entry => {
            assert.ok(entry.name);
            assert.ok(entry.parentPath);
            assert.equal(typeof entry.isDirectory, 'function');
            assert.equal(typeof entry.isFile, 'function');
        });

        // Sort entries by name for consistent testing
        entries.sort((a, b) => a.name.localeCompare(b.name));

        // Check first entry (dir1)
        assert.equal(entries[0].name, "dir1");
        assert.equal(entries[0].parentPath, path.join(ROOT, 'dir_test'));
        assert.ok(entries[0].isDirectory());
        assert.ok(!entries[0].isFile());

        // Check second entry (file1)
        assert.equal(entries[1].name, "file1");
        assert.equal(entries[1].parentPath, path.join(ROOT, 'dir_test'));
        assert.ok(!entries[1].isDirectory());
        assert.ok(entries[1].isFile());

        // Check third entry (file2)
        assert.equal(entries[2].name, "file2");
        assert.equal(entries[2].parentPath, path.join(ROOT, 'dir_test'));
        assert.ok(!entries[2].isDirectory());
        assert.ok(entries[2].isFile());

        // Test with recursive option
        var recursiveEntries = fs.readdir(path.join(ROOT, 'dir_test'), {
            recursive: true,
            withFileTypes: true
        });
        assert.equal(recursiveEntries.length, 4);

        // All should be DirEntry objects
        recursiveEntries.forEach(entry => {
            assert.ok(entry.name);
            assert.ok(entry.parentPath);
        });
    });

    it("readdir with withFileTypes using relative path", () => {
        // Save current directory and switch to test directory
        var cwd = process.cwd();
        process.chdir(ROOT);

        try {
            // Test relative path with withFileTypes option
            var entries = fs.readdir('./dir_test', { withFileTypes: true });
            assert.equal(entries.length, 3);

            // Check entries are DirEntry objects
            entries.forEach(entry => {
                assert.ok(entry.name);
                assert.ok(entry.parentPath);
                assert.equal(typeof entry.isDirectory, 'function');
                assert.equal(typeof entry.isFile, 'function');
            });

            // Sort entries by name for consistent testing
            entries.sort((a, b) => a.name.localeCompare(b.name));

            // Check first entry (dir1)
            assert.equal(entries[0].name, "dir1");
            assert.ok(entries[0].isDirectory());
            assert.ok(!entries[0].isFile());

            // Check second entry (file1)
            assert.equal(entries[1].name, "file1");
            assert.ok(!entries[1].isDirectory());
            assert.ok(entries[1].isFile());

            // Check third entry (file2)
            assert.equal(entries[2].name, "file2");
            assert.ok(!entries[2].isDirectory());
            assert.ok(entries[2].isFile());
        } finally {
            // Restore original directory
            process.chdir(cwd);
        }
    });

    it("writeFile & appendFile", () => {
        var fn = path.join(ROOT, 'fs_test_fixture.js' + vmid);

        fs.writeFile(fn, 'data to be written');
        assert.equal(fs.readFile(fn), 'data to be written');

        fs.writeFile(fn, 'data to be written', "utf8");
        assert.equal(fs.readFile(fn), 'data to be written');

        fs.writeFile(fn, 'data to be written', {
            encoding: "utf8"
        });
        assert.equal(fs.readFile(fn), 'data to be written');

        fs.appendFile(fn, 'data to be appended');
        assert.equal(fs.readFile(fn), 'data to be writtendata to be appended');

        fs.unlink(fn);
    });

    it("link", () => {
        var fn = path.join(ROOT, 'fs_test_fixture.js' + vmid);
        var fn1 = path.join(ROOT, 'fs_test.js.link' + vmid);
        fs.writeFile(fn, 'link test');
        fs.link(fn, fn1);
        assert.deepEqual(fs.stat(fn).ctime, fs.stat(fn1).ctime);
        assert.deepEqual(fs.stat(fn).atime, fs.stat(fn1).atime);
        assert.deepEqual(fs.stat(fn).mtime, fs.stat(fn1).mtime);
        assert.equal(fs.stat(fn).mode, fs.stat(fn1).mode);
        assert.equal(fs.stat(fn).size, fs.stat(fn1).size);
        fs.unlink(fn);
        assert.equal(fs.readFile(fn1), 'link test');
        fs.unlink(fn1);
    });

    it("truncate", () => {
        var fn = path.join(ROOT, 'fs_test_fixture.js' + vmid);
        fs.writeFile(fn, 'truncate test');
        assert.equal(fs.stat(fn).size, 13);
        fs.truncate(fn, 100);
        assert.equal(fs.stat(fn).size, 100);
        fs.truncate(fn, 10);
        assert.equal(fs.stat(fn).size, 10);
        fs.unlink(fn);
    });

    it("truncate missing path keeps syscall/path", () => {
        var missing = path.join(homedir, 'missing_truncate_' + vmid + Date.now());

        assert.throws(() => {
            fs.truncate(missing, 1);
        }, (err) => {
            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ENOENT');
            assert.equal(err.syscall, 'ftruncate');
            assert.equal(err.path, missing);
            return true;
        });
    });

});
