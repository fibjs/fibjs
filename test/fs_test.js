var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');
var coroutine = require('coroutine');
var path = require('path');
var fs = require('fs');
var net = require('net');
var os = require('os');
var zip = require('zip');
var io = require('io');
var {
    ensureDirectoryExisted
} = require('./_helpers/process');

var vmid = coroutine.vmid;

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

var homedir = os.homedir();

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

describe('fs', () => {
    before(() => {
        rmdir_recursive(pathname);
        rmdir_recursive(pathname1);
        rmdir_recursive(pathname2);
    });

    after(() => {
        try {
            fs.unlink(path.join(__dirname, 'unzip_test.zip'));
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


            st = fs.stat(path.join(__dirname, 'abc', '../'));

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
            var test_dir = path.resolve(__dirname, `./fs_files/dir${coroutine.vmid}`);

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
            var fd = fs.open(path.join(__dirname, 'fs_test.js'));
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
        var fd = fs.open(path.join(__dirname, 'fs_test.js'));

        assert.isNumber(fd.fd);
        assert.greaterThan(fd.fd, -1);
        assert.doesNotThrow(() => {
            fs.close(fd);
        });

        // Node.js compatibility: closing an already closed handle reports EBADF
        assert.throws(() => {
            fs.close(fd);
        }, { code: 'EBADF' });

        var fd1 = fs.open(path.join(__dirname, 'fs_test.js'));
        var fd2 = fs.open(path.join(__dirname, 'fs_test.js'));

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
        var fd = fs.openSync(path.join(__dirname, 'fs_test.js'));
        assert.greaterThan(fd.fd, -1);
        assert.doesNotThrow(() => {
            fs.closeSync(fd);
        });

        // Node.js compatibility: closing an already closed handle reports EBADF
        assert.throws(() => {
            fs.closeSync(fd);
        }, { code: 'EBADF' });

        var fd1 = fs.openSync(path.join(__dirname, 'fs_test.js'));
        var fd2 = fs.openSync(path.join(__dirname, 'fs_test.js'));

        assert.greaterThan(fd2.fd, fd1.fd);
        fs.closeSync(fd1);
        fs.closeSync(fd2);
    });

    it("file openFile & close", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        assert.doesNotThrow(() => {
            f.read(100);
        });
        f.close();
        assert.throws(() => {
            f.read(100);
        });

        assert.ok(fs.exists(path.join(__dirname, 'fs_test.js')));
    });

    it("file.stat", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));

        assert.deepEqual(f.stat().toJSON(), fs.stat(path.join(__dirname, 'fs_test.js')).toJSON());
    });

    describe("createReadStream", () => {
        var testFile = path.join(__dirname, 'fs_test.js');
        var testContent = "Hello, createReadStream!";
        var tmpFile;

        before(() => {
            tmpFile = path.join(homedir, 'test_createReadStream_' + vmid + '.txt');
            fs.writeFile(tmpFile, testContent);
        });

        after(() => {
            if (fs.exists(tmpFile))
                fs.unlink(tmpFile);
        });

        it("basic read", () => {
            var stm = fs.createReadStream(tmpFile);
            assert.equal(stm.readAll().toString(), testContent);
            stm.close();
        });

        it("missing file error carries the open summaries", (ctx, done) => {
            // The open failure is built on the calling thread and the 'error'
            // event is emitted on the JS thread: the payload (flags) and the
            // description must both travel with the event.
            var missing = path.join(homedir, '__no_such_fs_stream_' + vmid + '.txt');
            var syncErr = null;

            try {
                fs.open(missing, 'r');
            } catch (e) {
                syncErr = e;
            }

            assert.equal(syncErr.code, 'ENOENT');

            var stm = fs.createReadStream(missing);

            stm.on('error', (err) => {
                done(() => {
                    assert.equal(err.code, syncErr.code);
                    assert.equal(err.number, syncErr.number);
                    assert.equal(err.path, missing);
                    assert.deepEqual(err.args, syncErr.args);
                });
            });
        });

        it("with start and end (end is inclusive)", () => {
            var stm = fs.createReadStream(tmpFile, { start: 7, end: 22 });
            assert.equal(stm.readAll().toString(), "createReadStream");
            stm.close();
        });

        it("with start only", () => {
            var stm = fs.createReadStream(tmpFile, { start: 7 });
            assert.equal(stm.readAll().toString(), "createReadStream!");
            stm.close();
        });

        it("with end only", () => {
            var stm = fs.createReadStream(tmpFile, { end: 4 });
            assert.equal(stm.readAll().toString(), "Hello");
            stm.close();
        });

        it("start=0, end=0 reads one byte", () => {
            var stm = fs.createReadStream(tmpFile, { start: 0, end: 0 });
            assert.equal(stm.readAll().toString(), "H");
            stm.close();
        });

        it("returned stream supports seek/tell/size", () => {
            var stm = fs.createReadStream(tmpFile, { start: 7, end: 22 });
            assert.equal(stm.size(), 16);
            assert.equal(stm.tell(), 0);

            stm.seek(6, fs.SEEK_SET);
            assert.equal(stm.tell(), 6);
            assert.equal(stm.readAll().toString(), "ReadStream");
            stm.close();
        });

        it("returned stream without range is a plain file stream", () => {
            var stm = fs.createReadStream(tmpFile);
            var sz = stm.size();
            assert.equal(sz, testContent.length);
            stm.seek(0, fs.SEEK_SET);
            assert.equal(stm.tell(), 0);
            stm.close();
        });

        it("async callback", (ctx, done) => {
            fs.createReadStream(tmpFile, { start: 0, end: 4 }, (err, stm) => {
                done(() => {
                    assert.isNull(err);
                    assert.equal(stm.readAll().toString(), "Hello");
                    stm.close();
                });
            });
        });

        it("read existing file without options", () => {
            var stm = fs.createReadStream(testFile);
            var buf = stm.readAll();
            assert.ok(buf.length > 0);
            assert.equal(buf.length, fs.stat(testFile).size);
            stm.close();
        });

        it("error on non-existent file (Node.js compatibility: emitted, not thrown)", () => {
            var stm = fs.createReadStream('/tmp/non_existent_file_12345.txt');
            assert.isObject(stm);

            var code;
            stm.on('error', (e) => {
                code = e && e.code;
            });

            // wait for the deferred error event
            var waited = 0;
            while (code === undefined && waited < 2000) {
                coroutine.sleep(10);
                waited += 10;
            }

            assert.equal(code, 'ENOENT');
        });
    });

    it("mkdir", () => {
        fs.mkdir(pathname, 0o755);
        assert.equal(fs.exists(pathname), true);

        if (!win) {
            var st = fs.stat(pathname);
            assert.equal(st.mode & 0o777, 0o755);
        }
    });

    it("mkdir with fstat mode", () => {
        const mode = 0o511;
        fs.mkdir(pathname2, mode);
        assert.equal(fs.exists(pathname2), true);

        if (!win) {
            var st = fs.stat(pathname2);
            assert.equal(st.mode & 0o777, mode);
        }

        fs.rmdir(pathname2);
        assert.equal(fs.exists(pathname2), false);
    });

    it("mkdir accepts an octal string and an options object", () => {
        var d1 = path.join(homedir, 'mkdir_octal' + vmid);
        var d2 = path.join(homedir, 'mkdir_recursive' + vmid, 'a', 'b');

        try {
            fs.mkdir(d1, '0700');
            assert.equal(fs.exists(d1), true);
            if (!win)
                assert.equal(fs.stat(d1).mode & 0o777, 0o700);

            fs.mkdir(d2, { recursive: true, mode: 0o700 });
            assert.equal(fs.exists(d2), true);
            if (!win)
                assert.equal(fs.stat(d2).mode & 0o777, 0o700);

            assert.throws(() => fs.mkdir(path.join(homedir, 'mkdir_bad' + vmid), 'not-octal'),
                { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE', number: 20011 });
        } finally {
            fs.rmdir(path.join(homedir, 'mkdir_recursive' + vmid), { recursive: true });
            fs.rmdir(d1);
        }
    });

    it("mkdir with a null or undefined mode uses the default", () => {
        var base = fs.mkdtempSync(path.join(homedir, 'fibjs-mkdir-default-'));

        try {
            var d1 = path.join(base, 'null');
            var d2 = path.join(base, 'undefined');
            fs.mkdir(d1, null);
            fs.mkdir(d2, undefined);
            assert.equal(fs.exists(d1), true);
            assert.equal(fs.exists(d2), true);
        } finally {
            fs.rmdir(base, { recursive: true });
        }
    });

    it("readdir/realpath take an encoding or an options object", () => {
        var base = path.join(__dirname, 'dir_test');

        assert.ok(fs.readdir(base, 'utf8').length > 0);
        assert.ok(fs.readdir(base, {}).length > 0);
        assert.strictEqual(fs.realpath(base, 'utf8'), fs.realpath(base, {}));
    });

    it("openFile takes a flag string or an integer", () => {
        var f1 = fs.openFile(__filename, 'r');
        var s1 = f1.read(4).toString();
        f1.close();

        var f2 = fs.openFile(__filename, fs.constants.O_RDONLY);
        var s2 = f2.read(4).toString();
        f2.close();

        assert.strictEqual(s2, s1);
    });

    it("rename", () => {
        fs.rename(pathname, pathname1);
        assert.equal(fs.exists(pathname), false);
        assert.equal(fs.exists(pathname1), true);
    });

    it("rmdir", () => {
        fs.rmdir(pathname1);
        assert.equal(fs.exists(pathname1), false);
    });

    it("rmdir recursive", () => {
        // Create nested directory structure for testing
        var recursive_test_path = path.join(homedir, 'rmdir_recursive_test' + vmid);
        var nested_path = path.join(recursive_test_path, 'level1', 'level2', 'level3');
        var file_in_nested = path.join(nested_path, 'test_file.txt');
        var file_in_root = path.join(recursive_test_path, 'root_file.txt');

        // Create the nested structure
        fs.mkdir(nested_path, { recursive: true });
        fs.writeFile(file_in_nested, 'nested file content');
        fs.writeFile(file_in_root, 'root file content');

        // Verify structure exists
        assert.equal(fs.exists(recursive_test_path), true);
        assert.equal(fs.exists(nested_path), true);
        assert.equal(fs.exists(file_in_nested), true);
        assert.equal(fs.exists(file_in_root), true);

        // Remove recursively
        fs.rmdir(recursive_test_path, { recursive: true });

        // Verify everything is removed
        assert.equal(fs.exists(recursive_test_path), false);
        assert.equal(fs.exists(nested_path), false);
        assert.equal(fs.exists(file_in_nested), false);
        assert.equal(fs.exists(file_in_root), false);
    });

    it("rmdir recursive should throw error when directory does not exist", () => {
        var non_existent_path = path.join(homedir, 'non_existent_dir' + vmid + Date.now());

        // Should throw error for non-existent directory (following Node.js behavior)
        assert.throws(() => {
            fs.rmdir(non_existent_path, { recursive: true });
        });
    });

    it("rmdir missing path keeps syscall/path", () => {
        var missing = path.join(homedir, 'missing_rmdir_dir_' + vmid + Date.now());

        assert.throws(() => {
            fs.rmdir(missing);
        }, (err) => {
            assert.ok(err instanceof Error);
            assert.equal(err.code, 'ENOENT');
            assert.equal(err.syscall, 'rmdir');
            assert.equal(err.path, missing);
            return true;
        });
    });

    it("rmdir names the invalid option field", () => {
        assert.throws(() => fs.rmdir('unused', { recursive: 'yes' }),
            /"recursive" argument must be of type boolean/);
    });

    it("rmdir recursive should throw error on single file", () => {
        var test_file_path = path.join(homedir, 'test_file_for_rmdir' + vmid + '.txt');

        // Create a test file
        fs.writeFile(test_file_path, 'test content');
        assert.equal(fs.exists(test_file_path), true);

        // rmdir recursive should not delete files, use rm instead
        assert.throws(() => {
            fs.rmdir(test_file_path, { recursive: true });
        });

        // File should still exist
        assert.equal(fs.exists(test_file_path), true);

        // Clean up using rm
        fs.rm(test_file_path);
        assert.equal(fs.exists(test_file_path), false);
    });

    it("rmdir recursive with complex nested structure", () => {
        var base_path = path.join(homedir, 'rmdir_complex_test' + vmid);

        // Create a complex nested structure
        var paths = {
            level1_dir1: path.join(base_path, 'level1_dir1'),
            level1_dir2: path.join(base_path, 'level1_dir2'),
            level1_file: path.join(base_path, 'level1_file.txt'),
            level2_dir1: path.join(base_path, 'level1_dir1', 'level2_dir1'),
            level2_dir2: path.join(base_path, 'level1_dir1', 'level2_dir2'),
            level2_file1: path.join(base_path, 'level1_dir1', 'level2_file1.txt'),
            level2_file2: path.join(base_path, 'level1_dir2', 'level2_file2.txt'),
            level3_dir: path.join(base_path, 'level1_dir1', 'level2_dir1', 'level3_dir'),
            level3_file1: path.join(base_path, 'level1_dir1', 'level2_dir1', 'level3_file1.txt'),
            level3_file2: path.join(base_path, 'level1_dir1', 'level2_dir2', 'level3_file2.txt'),
            level4_file: path.join(base_path, 'level1_dir1', 'level2_dir1', 'level3_dir', 'level4_file.txt')
        };

        // Create directories
        fs.mkdir(paths.level1_dir1, { recursive: true });
        fs.mkdir(paths.level1_dir2, { recursive: true });
        fs.mkdir(paths.level2_dir1, { recursive: true });
        fs.mkdir(paths.level2_dir2, { recursive: true });
        fs.mkdir(paths.level3_dir, { recursive: true });

        // Create files at different levels
        fs.writeFile(paths.level1_file, 'level 1 file content');
        fs.writeFile(paths.level2_file1, 'level 2 file 1 content');
        fs.writeFile(paths.level2_file2, 'level 2 file 2 content');
        fs.writeFile(paths.level3_file1, 'level 3 file 1 content');
        fs.writeFile(paths.level3_file2, 'level 3 file 2 content');
        fs.writeFile(paths.level4_file, 'level 4 file content');

        // Verify structure exists
        assert.equal(fs.exists(base_path), true);
        for (var key in paths) {
            assert.equal(fs.exists(paths[key]), true, 'Path should exist: ' + paths[key]);
        }

        // Remove entire structure recursively
        fs.rmdir(base_path, { recursive: true });

        // Verify everything is removed
        assert.equal(fs.exists(base_path), false);
        for (var key in paths) {
            assert.equal(fs.exists(paths[key]), false, 'Path should be removed: ' + paths[key]);
        }
    });

    it("rmdir recursive with empty directories", () => {
        var base_path = path.join(homedir, 'rmdir_empty_dirs_test' + vmid);

        // Create nested empty directories
        var empty_dirs = [
            path.join(base_path, 'empty1'),
            path.join(base_path, 'empty2'),
            path.join(base_path, 'empty1', 'empty1_1'),
            path.join(base_path, 'empty1', 'empty1_2'),
            path.join(base_path, 'empty1', 'empty1_1', 'empty1_1_1'),
            path.join(base_path, 'empty2', 'empty2_1')
        ];

        // Create all directories
        empty_dirs.forEach(dir => {
            fs.mkdir(dir, { recursive: true });
            assert.equal(fs.exists(dir), true);
        });

        // Remove recursively
        fs.rmdir(base_path, { recursive: true });

        // Verify all removed
        assert.equal(fs.exists(base_path), false);
        empty_dirs.forEach(dir => {
            assert.equal(fs.exists(dir), false);
        });
    });

    it("rmdir recursive with mixed file types", () => {
        var base_path = path.join(homedir, 'rmdir_mixed_types_test' + vmid);

        // Create mixed structure
        fs.mkdir(path.join(base_path, 'subdir'), { recursive: true });

        // Create different types of files
        fs.writeFile(path.join(base_path, 'text.txt'), 'text file');
        fs.writeFile(path.join(base_path, 'data.dat'), 'binary data');
        fs.writeFile(path.join(base_path, 'config.json'), '{"test": true}');
        fs.writeFile(path.join(base_path, 'script.js'), 'console.log("test");');
        fs.writeFile(path.join(base_path, 'subdir', 'nested.txt'), 'nested file');

        // Create some files with special names
        fs.writeFile(path.join(base_path, '.hidden'), 'hidden file');
        fs.writeFile(path.join(base_path, 'file with spaces.txt'), 'spaces in name');
        fs.writeFile(path.join(base_path, '中文文件.txt'), 'chinese filename');

        // Verify all exist
        var files = [
            'text.txt', 'data.dat', 'config.json', 'script.js',
            '.hidden', 'file with spaces.txt', '中文文件.txt',
            path.join('subdir', 'nested.txt')
        ];

        files.forEach(file => {
            assert.equal(fs.exists(path.join(base_path, file)), true, 'File should exist: ' + file);
        });

        // Remove all recursively
        fs.rmdir(base_path, { recursive: true });

        // Verify all removed
        assert.equal(fs.exists(base_path), false);
    });

    it("rmdir recursive with deep nesting", () => {
        var base_path = path.join(homedir, 'rmdir_deep_test' + vmid);

        // Create very deep nested structure (20 levels)
        var current_path = base_path;
        var all_paths = [base_path];

        for (var i = 1; i <= 20; i++) {
            current_path = path.join(current_path, 'level' + i);
            all_paths.push(current_path);
        }

        // Create the deep structure
        fs.mkdir(current_path, { recursive: true });

        // Add files at various depths
        fs.writeFile(path.join(base_path, 'root.txt'), 'root file');
        fs.writeFile(path.join(base_path, 'level1', 'level1.txt'), 'level 1 file');
        fs.writeFile(path.join(base_path, 'level1', 'level2', 'level3', 'level4', 'level5', 'mid.txt'), 'middle file');
        fs.writeFile(current_path + path.sep + 'deep.txt', 'deepest file');

        // Verify structure exists
        all_paths.forEach(p => {
            assert.equal(fs.exists(p), true, 'Deep path should exist: ' + p);
        });

        // Remove entire deep structure
        fs.rmdir(base_path, { recursive: true });

        // Verify all removed
        assert.equal(fs.exists(base_path), false);
        all_paths.forEach(p => {
            assert.equal(fs.exists(p), false, 'Deep path should be removed: ' + p);
        });
    });

    it("rmdir recursive with large number of files", () => {
        var base_path = path.join(homedir, 'rmdir_many_files_test' + vmid);

        // Create structure with many files
        fs.mkdir(base_path, { recursive: true });
        fs.mkdir(path.join(base_path, 'subdir1'), { recursive: true });
        fs.mkdir(path.join(base_path, 'subdir2'), { recursive: true });

        // Create 100 files in root
        for (var i = 0; i < 100; i++) {
            fs.writeFile(path.join(base_path, 'file' + i + '.txt'), 'content ' + i);
        }

        // Create 50 files in each subdirectory
        for (var i = 0; i < 50; i++) {
            fs.writeFile(path.join(base_path, 'subdir1', 'sub1_file' + i + '.txt'), 'sub1 content ' + i);
            fs.writeFile(path.join(base_path, 'subdir2', 'sub2_file' + i + '.txt'), 'sub2 content ' + i);
        }

        // Verify some files exist
        assert.equal(fs.exists(path.join(base_path, 'file0.txt')), true);
        assert.equal(fs.exists(path.join(base_path, 'file99.txt')), true);
        assert.equal(fs.exists(path.join(base_path, 'subdir1', 'sub1_file0.txt')), true);
        assert.equal(fs.exists(path.join(base_path, 'subdir2', 'sub2_file49.txt')), true);

        // Count total items (should be 200 files + 2 subdirs + 1 root = 203 items to remove)
        var root_items = fs.readdir(base_path);
        var sub1_items = fs.readdir(path.join(base_path, 'subdir1'));
        var sub2_items = fs.readdir(path.join(base_path, 'subdir2'));

        assert.equal(root_items.length, 102); // 100 files + 2 subdirs
        assert.equal(sub1_items.length, 50);
        assert.equal(sub2_items.length, 50);

        // Remove all recursively
        fs.rmdir(base_path, { recursive: true });

        // Verify completely removed
        assert.equal(fs.exists(base_path), false);
    });

    it("rm removes single file", () => {
        var test_file = path.join(homedir, 'rm_single_file_test' + vmid + '.txt');

        // Create a test file
        fs.writeFile(test_file, 'test content');
        assert.equal(fs.exists(test_file), true);

        // Remove file using rm
        fs.rm(test_file);

        // Verify file is removed
        assert.equal(fs.exists(test_file), false);
    });

    it("rm names the invalid option field", () => {
        assert.throws(() => fs.rm('unused', { force: 1 }),
            /"force" argument must be of type boolean/);
    });

    it("rm throws EISDIR on empty directory without recursive", () => {
        var test_dir = path.join(homedir, 'rm_empty_dir_test' + vmid);
        // Clean up leftovers from previous runs
        try {
            fs.rmdir(test_dir, { recursive: true });
        } catch (e) { }

        // Create an empty directory
        fs.mkdir(test_dir);
        assert.equal(fs.exists(test_dir), true);

        // Node.js behavior: rm without recursive must not delete directories
        var err = null;
        try {
            fs.rm(test_dir);
        } catch (e) {
            err = e;
        }
        assert.ok(err, 'should throw');
        // Node.js reports ERR_FS_EISDIR (a SystemError with syscall "rm")
        assert.equal(err.code, 'ERR_FS_EISDIR');
        assert.equal(err.name, 'SystemError');
        assert.equal(err.syscall, 'rm');

        // Directory should still exist
        assert.equal(fs.exists(test_dir), true);

        // Clean up
        fs.rm(test_dir, { recursive: true });
    });

    it("rm throws error for non-empty directory without recursive", () => {
        var test_dir = path.join(homedir, 'rm_non_empty_test' + vmid);
        var test_file = path.join(test_dir, 'file.txt');

        // Clean up leftovers from previous runs
        try {
            fs.rmdir(test_dir, { recursive: true });
        } catch (e) { }

        // Create directory with file
        fs.mkdir(test_dir);
        fs.writeFile(test_file, 'content');
        assert.equal(fs.exists(test_dir), true);
        assert.equal(fs.exists(test_file), true);

        // Should throw error when trying to remove non-empty directory without recursive
        assert.throws(() => {
            fs.rm(test_dir);
        });

        // Clean up
        fs.rm(test_dir, { recursive: true });
    });

    it("rm recursive removes directory with contents", () => {
        var base_path = path.join(homedir, 'rm_recursive_test' + vmid);
        var nested_path = path.join(base_path, 'level1', 'level2');
        var file_in_nested = path.join(nested_path, 'test.txt');
        var file_in_root = path.join(base_path, 'root.txt');

        // Create nested structure
        fs.mkdir(nested_path, { recursive: true });
        fs.writeFile(file_in_nested, 'nested content');
        fs.writeFile(file_in_root, 'root content');

        // Verify structure exists
        assert.equal(fs.exists(base_path), true);
        assert.equal(fs.exists(nested_path), true);
        assert.equal(fs.exists(file_in_nested), true);
        assert.equal(fs.exists(file_in_root), true);

        // Remove recursively
        fs.rm(base_path, { recursive: true });

        // Verify everything is removed
        assert.equal(fs.exists(base_path), false);
    });

    it("rm throws error for non-existent path", () => {
        var non_existent = path.join(homedir, 'non_existent_rm_test' + vmid + Date.now());

        assert.throws(() => {
            fs.rm(non_existent);
        }, { code: 'ENOENT' });
    });

    it("rm recursive throws error for non-existent path", () => {
        var non_existent = path.join(homedir, 'non_existent_rm_recursive_test' + vmid + Date.now());

        assert.throws(() => {
            fs.rm(non_existent, { recursive: true });
        }, { code: 'ENOENT' });
    });

    it("rm recursive with complex structure", () => {
        var base_path = path.join(homedir, 'rm_complex_test' + vmid);

        // Create complex structure
        var dirs = [
            path.join(base_path, 'dir1'),
            path.join(base_path, 'dir2'),
            path.join(base_path, 'dir1', 'subdir1'),
            path.join(base_path, 'dir1', 'subdir2'),
            path.join(base_path, 'dir2', 'subdir3')
        ];

        dirs.forEach(dir => fs.mkdir(dir, { recursive: true }));

        // Create files
        fs.writeFile(path.join(base_path, 'root.txt'), 'root');
        fs.writeFile(path.join(base_path, 'dir1', 'file1.txt'), 'file1');
        fs.writeFile(path.join(base_path, 'dir1', 'subdir1', 'deep.txt'), 'deep');
        fs.writeFile(path.join(base_path, 'dir2', 'file2.txt'), 'file2');

        // Verify structure
        assert.equal(fs.exists(base_path), true);
        dirs.forEach(dir => assert.equal(fs.exists(dir), true));

        // Remove all
        fs.rm(base_path, { recursive: true });

        // Verify removed
        assert.equal(fs.exists(base_path), false);
    });

    it("rmdir without recursive should not delete files", () => {
        var test_file = path.join(homedir, 'rmdir_file_test' + vmid + '.txt');

        // Create a test file
        fs.writeFile(test_file, 'test content');
        assert.equal(fs.exists(test_file), true);

        // rmdir should fail on a file (without recursive): POSIX reports
        // ENOTDIR, Windows cannot see the file as a directory at all and
        // reports ENOENT.
        assert.throws(() => {
            fs.rmdir(test_file);
        }, { code: win ? 'ENOENT' : 'ENOTDIR' });

        // File should still exist
        assert.equal(fs.exists(test_file), true);

        // Clean up
        fs.rm(test_file);
    });

    it("mkdir recursive", () => {
        var recursive_path = path.join(pathname, 'test_dir');
        fs.mkdir(recursive_path, {
            recursive: true
        });
        assert.equal(fs.exists(recursive_path), true);
    });

    it("mkdir recursive do not throw error when directory exists", () => {
        fs.mkdir(path.join(__dirname, "fs_files"), {
            recursive: true
        });
    });

    it("mkdir recursive throw error when path is not directory", () => {
        assert.throws(() => {
            fs.mkdir(path.join(__filename, "fs_files"), {
                recursive: true
            });
        });
    });

    it("mkdtemp creates unique temp directory", () => {
        var dir = fs.mkdtempSync(path.join(homedir, 'fibjs-mkdtemp-test-'));
        try {
            assert.ok(fs.exists(dir), "temp dir should exist");
            assert.ok(dir.startsWith(path.join(homedir, 'fibjs-mkdtemp-test-')), "dir should start with prefix");
            var stat = fs.stat(dir);
            assert.ok(stat.isDirectory(), "should be a directory");
        } finally {
            fs.rmdir(dir);
        }
    });

    it("mkdtemp creates unique directories each call", () => {
        var dir1 = fs.mkdtempSync(path.join(homedir, 'fibjs-mkdtemp-'));
        var dir2 = fs.mkdtempSync(path.join(homedir, 'fibjs-mkdtemp-'));
        try {
            assert.notEqual(dir1, dir2, "each call should return a unique path");
        } finally {
            fs.rmdir(dir1);
            fs.rmdir(dir2);
        }
    });

    describe("cp", () => {
        var cpBase = path.join(homedir, 'test_cp_' + vmid);

        beforeEach(() => {
            rmdir_recursive(cpBase);
            fs.mkdir(cpBase);
        });

        afterEach(() => {
            rmdir_recursive(cpBase);
        });

        it("copy single file", () => {
            var src = path.join(cpBase, 'src.txt');
            var dest = path.join(cpBase, 'dest.txt');
            fs.writeFile(src, 'hello cp');
            fs.cp(src, dest);
            assert.equal(fs.readFile(dest).toString(), 'hello cp');
        });

        it("copy names the invalid option field", () => {
            assert.throws(() => fs.cp('unused-src', 'unused-dest', { mode: 'copy' }),
                /"mode" argument must be of type number/);
        });

        it("copy single file overwrites by default", () => {
            var src = path.join(cpBase, 'src.txt');
            var dest = path.join(cpBase, 'dest.txt');
            fs.writeFile(src, 'new content');
            fs.writeFile(dest, 'old content');
            fs.cp(src, dest);
            assert.equal(fs.readFile(dest).toString(), 'new content');
        });

        it("copy single file with force=false skips an existing destination (Node.js compatibility)", () => {
            var src = path.join(cpBase, 'src.txt');
            var dest = path.join(cpBase, 'dest.txt');
            fs.writeFile(src, 'data');
            fs.writeFile(dest, 'existing');
            fs.cp(src, dest, { force: false });
            assert.equal(fs.readFile(dest).toString(), 'existing');
        });

        it("copy single file with force=false and errorOnExist throws", () => {
            var src = path.join(cpBase, 'src.txt');
            var dest = path.join(cpBase, 'dest.txt');
            fs.writeFile(src, 'data');
            fs.writeFile(dest, 'existing');

            // Node.js: SystemError + ERR_FS_CP_EEXIST, syscall "cp"
            assert.throws(() => {
                fs.cp(src, dest, { force: false, errorOnExist: true });
            }, (err) => {
                assert.equal(err.name, 'SystemError');
                assert.equal(err.code, 'ERR_FS_CP_EEXIST');
                assert.equal(err.syscall, 'cp');
                assert.equal(err.path, dest);
                assert.ok(err.message.indexOf('Target already exists: cp returned EEXIST') === 0);
                return true;
            });
            assert.equal(fs.readFile(dest).toString(), 'existing');
        });

        it("copy directory without recursive should throw", () => {
            var srcDir = path.join(cpBase, 'srcdir');
            var destDir = path.join(cpBase, 'destdir');
            fs.mkdir(srcDir);
            fs.writeFile(path.join(srcDir, 'a.txt'), 'aaa');

            // Node.js: plain Error + ERR_FS_EISDIR, no errno/syscall
            assert.throws(() => {
                fs.cp(srcDir, destDir);
            }, (err) => {
                assert.equal(err.name, 'Error');
                assert.equal(err.code, 'ERR_FS_EISDIR');
                assert.equal(err.message,
                    'Recursive option not enabled, cannot copy a directory: ' + srcDir + '/');
                return true;
            });
        });

        it("copy onto itself is refused like Node.js", () => {
            var src = path.join(cpBase, 'same.txt');
            fs.writeFile(src, 'x');

            assert.throws(() => {
                fs.cp(src, src);
            }, (err) => {
                assert.equal(err.code, 'ERR_FS_CP_EINVAL');
                assert.equal(err.message, 'src and dest cannot be the same ' + src);
                return true;
            });
        });

        it("copy directory recursively", () => {
            var srcDir = path.join(cpBase, 'srcdir');
            var destDir = path.join(cpBase, 'destdir');
            fs.mkdir(srcDir);
            fs.writeFile(path.join(srcDir, 'a.txt'), 'aaa');
            fs.writeFile(path.join(srcDir, 'b.txt'), 'bbb');
            fs.cp(srcDir, destDir, { recursive: true });

            assert.ok(fs.stat(destDir).isDirectory());
            assert.equal(fs.readFile(path.join(destDir, 'a.txt')).toString(), 'aaa');
            assert.equal(fs.readFile(path.join(destDir, 'b.txt')).toString(), 'bbb');
        });

        it("copy nested directory structure", () => {
            var srcDir = path.join(cpBase, 'srcdir');
            var destDir = path.join(cpBase, 'destdir');
            fs.mkdir(path.join(srcDir, 'sub1', 'sub2'), { recursive: true });
            fs.writeFile(path.join(srcDir, 'root.txt'), 'root');
            fs.writeFile(path.join(srcDir, 'sub1', 'file1.txt'), 'file1');
            fs.writeFile(path.join(srcDir, 'sub1', 'sub2', 'file2.txt'), 'file2');

            fs.cp(srcDir, destDir, { recursive: true });

            assert.ok(fs.stat(destDir).isDirectory());
            assert.ok(fs.stat(path.join(destDir, 'sub1')).isDirectory());
            assert.ok(fs.stat(path.join(destDir, 'sub1', 'sub2')).isDirectory());
            assert.equal(fs.readFile(path.join(destDir, 'root.txt')).toString(), 'root');
            assert.equal(fs.readFile(path.join(destDir, 'sub1', 'file1.txt')).toString(), 'file1');
            assert.equal(fs.readFile(path.join(destDir, 'sub1', 'sub2', 'file2.txt')).toString(), 'file2');
        });

        it("copy non-existent source should throw", () => {
            var src = path.join(cpBase, 'noexist');
            var dest = path.join(cpBase, 'dest');
            assert.throws(() => {
                fs.cp(src, dest);
            });
        });

        it("copy empty directory recursively", () => {
            var srcDir = path.join(cpBase, 'emptydir');
            var destDir = path.join(cpBase, 'destdir');
            fs.mkdir(srcDir);
            fs.cp(srcDir, destDir, { recursive: true });
            assert.ok(fs.stat(destDir).isDirectory());
            assert.deepStrictEqual(fs.readdir(destDir), []);
        });
    });

    it("file.size", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        var st = fs.stat(path.join(__dirname, 'fs_test.js'));
        assert.equal(st.size, f.size());
        f.close();
    });

    if (!win) {
        it("fs.chmod", () => {
            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            var oldm = st.mode;

            fs.chmod(path.join(__dirname, 'fs_test.js'), 511);
            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            assert.equal(st.mode & 511, 511);

            fs.chmod(path.join(__dirname, 'fs_test.js'), oldm);
            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            assert.equal(st.mode & 511, oldm & 511);
        });

        it("file.chmod", () => {
            var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            var oldm = st.mode;

            f.chmod(511);
            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            assert.equal(st.mode & 511, 511);

            f.chmod(oldm);
            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            assert.equal(st.mode & 511, oldm & 511);

            f.close();
        });

        it("fs.lchmod", () => {
            if (linux || android)
                return;
            var fn = path.join(__dirname, 'fs_test.js.symlink');
            try {
                fs.unlink(fn);
            } catch (e) { }

            fs.symlink(path.join(__dirname, 'fs_test.js'), fn);
            fs.lchmod(fn, 511);

            var st = fs.stat(path.join(__dirname, 'fs_test.js'));
            var oldm = st.mode;
            var st = fs.lstat(fn);

            assert.notEqual(st.mode & 511, oldm & 511);
            assert.equal(st.mode & 511, 511);

            fs.unlink(fn);
        });

        it("fs.chown", { skip: isIOS }, () => {
            var fn = path.join(__dirname, 'fs_test.js' + vmid);
            fs.writeFile(fn, 'chown test');
            if (require('os').userInfo().username != 'root')
                assert.throws(() => {
                    fs.chown(fn, 23, 45)
                });
            else {
                assert.doesNotThrow(() => fs.chown(fn, 23, 45));
                var st = fs.stat(fn);
                assert.equal(st.uid, 23);
                assert.equal(st.gid, 45);
            }
            fs.unlink(fn);
        });

        it("fs.lchown", { skip: isIOS }, () => {
            var fn = path.join(__dirname, 'fs_test.js.symlink');

            if (fs.exists(fn))
                fs.unlink(fn);
            fs.symlink(path.join(__dirname, 'fs_test.js'), fn);
            if (require('os').userInfo().username != 'root')
                assert.throws(() => {
                    fs.lchown(fn, 23, 45)
                });
            else {
                assert.doesNotThrow(() => fs.lchown(fn, 23, 45));
                var st = fs.stat(path.join(__dirname, 'fs_test.js'));
                var lst = fs.lstat(fn);
                assert.notEqual(st.uid, 23);
                assert.notEqual(st.gid, 45);
                assert.equal(lst.uid, 23);
                assert.equal(lst.gid, 45);
            }
            fs.unlink(fn);
        });

        it("fs.utimes", () => {
            var fn = path.join(__dirname, 'fs_test.js.utimes' + vmid);
            fs.writeFile(fn, 'utimes test');
            try {
                var atime = 1000000;
                var mtime = 2000000;
                fs.utimes(fn, atime, mtime);
                var st = fs.stat(fn);
                assert.equal(Math.floor(st.atime / 1000), atime);
                assert.equal(Math.floor(st.mtime / 1000), mtime);
            } finally {
                fs.unlink(fn);
            }
        });

        it("fs.lutimes", () => {
            var fn = path.join(__dirname, 'fs_test.js.lutimes' + vmid);
            var target = path.join(__dirname, 'fs_test.js');
            fs.symlink(target, fn);
            try {
                var atime = 1111111;
                var mtime = 2222222;
                fs.lutimes(fn, atime, mtime);
                // symlink times changed, target NOT changed
                var lst = fs.lstat(fn);
                var st = fs.stat(target);
                assert.equal(Math.floor(lst.atime / 1000), atime);
                assert.equal(Math.floor(lst.mtime / 1000), mtime);
                assert.notEqual(Math.floor(st.mtime / 1000), mtime);
            } finally {
                fs.unlink(fn);
            }
        });

        it("fs.futimes", () => {
            var fn = path.join(__dirname, 'fs_test.js.futimes' + vmid);
            fs.writeFile(fn, 'futimes test');
            var fd = fs.open(fn, 'r+');
            try {
                var atime = 3000000;
                var mtime = 4000000;
                fs.futimes(fd, atime, mtime);
                var st = fs.stat(fn);
                assert.equal(Math.floor(st.atime / 1000), atime);
                assert.equal(Math.floor(st.mtime / 1000), mtime);
            } finally {
                fs.close(fd);
                fs.unlink(fn);
            }
        });
    }

    it("file read & write", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));

        var f1 = fs.openFile(path.join(__dirname, 'fs_test.js.bak' + vmid), 'w+');
        f1.write(f.read(f.size()));

        f1.rewind();
        var b = f1.read(f1.size() + 100);
        assert.equal(true, f1.eof());
        assert.equal(f1.size(), b.length);

        f.close();
        f1.close();
        fs.unlink(path.join(__dirname, 'fs_test.js.bak' + vmid));
    });

    it("readFile", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        var d = f.readAll();

        var s = fs.readFile(path.join(__dirname, "fs_test.js"));
        assert.deepEqual(s, d);

        s = fs.readFile(path.join(__dirname, "fs_test.js"), "utf8");
        assert.deepEqual(s, d.toString());

        s = fs.readFile(path.join(__dirname, "fs_test.js"), {
            encoding: "utf8"
        });
        assert.deepEqual(s, d.toString());

        f.close();
    });

    it("readFile/writeFile/appendFile with a FileHandle", () => {
        var target = path.join(__dirname, 'fs_test.fd' + vmid + '.txt');
        var fd = fs.open(target, 'w+');

        // writeFile(fd) seeks to 0 and truncates first (a fibjs behavior that
        // predates the union merge; node v23 writes at the current position
        // instead). appendFile(fd) writes where the descriptor is positioned.
        fs.writeFile(fd, 'hello');
        assert.equal(fs.readFile(target, 'utf8'), 'hello');

        fs.writeFile(fd, Buffer.from('hello world'));
        assert.equal(fs.readFile(target, 'utf8'), 'hello world');

        fs.appendFile(fd, '!');
        fd.close();
        assert.equal(fs.readFile(target, 'utf8'), 'hello world!');

        // readFile forms: a descriptor returns a Buffer, while an empty
        // options object decodes utf8 (a path returns a Buffer for it)
        var rd = fs.open(target, 'r');
        assert.ok(Buffer.isBuffer(fs.readFile(rd)));
        rd.close();

        rd = fs.open(target, 'r');
        assert.equal(fs.readFile(rd, {}), 'hello world!');
        rd.close();

        rd = fs.open(target, 'r');
        assert.equal(fs.readFile(rd, 'utf8'), 'hello world!');
        rd.close();

        assert.ok(Buffer.isBuffer(fs.readFile(target, {})));

        fs.unlink(target);
    });

    it("FileStream write on readonly handle keeps syscall/path", () => {
        var target = path.join(__dirname, 'fs_test.js');
        var f = fs.openFile(target, 'r');

        try {
            assert.throws(() => {
                f.write('x');
            }, (err) => {
                assert.ok(err instanceof Error);
                assert.equal(err.code, write_denied);
                assert.equal(err.syscall, 'write');
                assert.equal(err.path, target);
                assert.equal(err.args.length, '1');
                return true;
            });

            assert.throws(() => {
                f.write(new Buffer(4096));
            }, (err) => {
                assert.equal(err.code, write_denied);
                assert.equal(err.args.length, '4096');
                assert.equal(err.args.buffer, '<Buffer len=4096>');
                return true;
            });
        } finally {
            f.close();
        }
    });

    it("readTextFile", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));

        var s = fs.readTextFile(path.join(__dirname, "fs_test.js"));
        assert.equal(s, f.read(f.size()).toString());

        f.close();
    });

    it("openTextStream", () => {
        var f = fs.openTextStream(path.join(__dirname, 'fs_test.js'));
        f.EOL = '\n';

        var a = fs.readTextFile(path.join(__dirname, "fs_test.js")).replace(/\r/g, "").split("\n");
        var b = f.readLines();
        assert.deepEqual(a, b);

        f.close();
    });

    it("tell", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        var st = fs.stat(path.join(__dirname, 'fs_test.js'));

        f.read(f.size());

        assert.equal(st.size, f.tell());
        f.rewind();
        assert.equal(0, f.tell());

        f.close();
    });

    it("seek", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        f.seek(f.size() + 10, fs.SEEK_SET);
        assert.equal(f.tell(), f.size() + 10);
        f.seek(10, fs.SEEK_SET);
        var b = f.read(f.size());
        assert.equal(f.size() - 10, b.length);
        f.close();
    });

    it("seek 64 bits", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        f.seek(f.size() + 8589934592, fs.SEEK_SET);
        assert.equal(f.tell(), f.size() + 8589934592);
        f.close();
    });

    it("copyTo", () => {
        var f = fs.openFile(path.join(__dirname, 'fs_test.js'));
        var f1 = fs.openFile(path.join(__dirname, 'fs_test.js.bak' + vmid), 'w');

        var s = f.copyTo(f1, 100);
        assert.equal(s, 100);
        assert.equal(f1.size(), 100);
        f.copyTo(f1);
        assert.equal(f1.size(), f.size());

        f.close();
        f1.close();

        fs.unlink(path.join(__dirname, 'fs_test.js.bak' + vmid));
    });

    it("zip folder", () => {
        function save_zip(n) {
            var zipfile = zip.open(path.join(__dirname, 'unzip_test.zip'), "w");
            zipfile.write(new Buffer('test ' + n), 'test.txt');
            zipfile.write(new Buffer(`module.exports = "fibjs-test-require-${n}"`), 'test.js');
            zipfile.close();
        }

        function test_zip(n, first_test_n = n) {
            assert.equal(fs.readTextFile(path.join(__dirname, "unzip_test.zip$", "test.txt")),
                "test " + n);
            assert.equal(require('./unzip_test.zip$/test.js'), `fibjs-test-require-${first_test_n}`)
        }

        var first_test_n = 1;

        save_zip(first_test_n);
        coroutine.sleep(1000);
        test_zip(first_test_n);

        save_zip(2);
        test_zip(1, first_test_n);

        coroutine.sleep(4000);
        test_zip(2, first_test_n);
    });

    it("zip folder miss revalidates", () => {
        var archive = path.join(__dirname, 'unzip_test_miss.zip' + vmid);

        function save_zip(entries) {
            var zipfile = zip.open(archive, "w");
            entries.forEach(entry => zipfile.write(new Buffer(entry[1]), entry[0]));
            zipfile.close();
        }

        save_zip([['a.txt', 'old-a']]);
        assert.equal(fs.readTextFile(archive + '$/a.txt'), 'old-a');

        save_zip([['a.txt', 'new-a'], ['b.txt', 'new-b']]);

        // a cached hit stays stale until the 3s re-check ...
        assert.equal(fs.readTextFile(archive + '$/a.txt'), 'old-a');

        // ... but a miss validates the archive, so a new member is visible
        // immediately, and the rebuilt index serves the new generation
        assert.equal(fs.readTextFile(archive + '$/b.txt'), 'new-b');
        assert.equal(fs.readTextFile(archive + '$/a.txt'), 'new-a');

        fs.unlink(archive);
    });

    it("zip data", () => {
        function save_zip(n) {
            var stream = new io.MemoryStream();
            var zipfile = zip.open(stream, "w");
            zipfile.write(new Buffer('test ' + n), 'test.txt');
            zipfile.close();

            stream.rewind();
            fs.setZipFS("/unzip_test.zip", stream.readAll());
        }

        function test_zip(n) {
            assert.equal(fs.readTextFile(path.join("/unzip_test.zip$", "test.txt")),
                "test " + n);
        }

        save_zip(1);
        test_zip(1);

        save_zip(2);
        test_zip(2);

        /**
         * content of zip-file(e.g. named with 'safename.zip') would be cached when
         * read by 'fs' module, and expire after 3000ms, so here we sleep 4000ms to
         * wait cached 'unzip_test.zip' expired
         */
        coroutine.sleep(4000);
        test_zip(2);

        fs.clearZipFS("/unzip_test.zip");

        assert.throws(() => {
            test_zip(2);
        });
    });

    describe('read', () => {
        var fd;
        before(() => fd = fs.open(path.join(__dirname, 'fs_files', 'read.txt')));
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
        var fl = fs.readdir(path.join(__dirname, 'dir_test'));
        assert.deepEqual(fl.sort(), ["dir1", "file1", "file2"]);

        var fl = fs.readdir(path.join(__dirname, 'dir_test'), { recursive: true });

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
        var entries = fs.readdir(path.join(__dirname, 'dir_test'), { withFileTypes: true });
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
        assert.equal(entries[0].parentPath, path.join(__dirname, 'dir_test'));
        assert.ok(entries[0].isDirectory());
        assert.ok(!entries[0].isFile());

        // Check second entry (file1)
        assert.equal(entries[1].name, "file1");
        assert.equal(entries[1].parentPath, path.join(__dirname, 'dir_test'));
        assert.ok(!entries[1].isDirectory());
        assert.ok(entries[1].isFile());

        // Check third entry (file2)
        assert.equal(entries[2].name, "file2");
        assert.equal(entries[2].parentPath, path.join(__dirname, 'dir_test'));
        assert.ok(!entries[2].isDirectory());
        assert.ok(entries[2].isFile());

        // Test with recursive option
        var recursiveEntries = fs.readdir(path.join(__dirname, 'dir_test'), {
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
        process.chdir(__dirname);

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
        var fn = path.join(__dirname, 'fs_test.js' + vmid);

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
        var fn = path.join(__dirname, 'fs_test.js' + vmid);
        var fn1 = path.join(__dirname, 'fs_test.js.link' + vmid);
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
        var fn = path.join(__dirname, 'fs_test.js' + vmid);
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

    describe("symlink & lstat & readlink & realpath", () => {
        function proc() {
            var fn = path.join(__dirname, 'fs_test.js');
            var fn1 = path.join(__dirname, 'fs_test.js.symlink' + vmid);
            fs.symlink(fn, fn1);
            var _lstat = fs.lstat(fn1);

            assert_stat_property(_lstat);

            assert.ok(_lstat.isSymbolicLink());
            assert.equal(fs.readlink(fn1), fn);
            assert.equal(fs.realpath(fn1), fn);
            assert.equal(fs.readFile(fn).toString(), fs.readFile(fn1).toString());
            if (win) {
                var dir = path.join(__dirname, 'dirtest');
                var dir1 = path.join(__dirname, 'dirtestsymlink');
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
            var realDir = path.join(__dirname, 'realpath_test_real' + vmid);
            var linkDir = path.join(__dirname, 'realpath_test_link' + vmid);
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
        var fn = path.join(__dirname, 'fs_test.js');
        var fn1 = path.join(__dirname, 'fs_test.js.access' + vmid);
        assert.doesNotThrow(() => {
            fs.access(fn, fs.constants.F_OK | fs.constants.W_OK | fs.constants.R_OK);
        });
        assert.throws(() => {
            fs.access(fn1, fs.constants.F_OK);
        }, { code: 'ENOENT' })
    })

    it("promises", async () => {
        var f = await fs.promises.openFile(path.join(__dirname, 'fs_test.js'));
        assert.isTrue(f.stat() instanceof Promise);
        assert.property(await f.stat(), 'size');
        await f.close();

        var f = await fs.promises.open(path.join(__dirname, 'fs_test.js'));
        assert.isTrue(f.stat() instanceof Promise);
        assert.property(await f.stat(), 'size');
        await f.close();
    });

    it("promises missing file keeps syscall/path", async () => {
        var missing = path.join(__dirname, '__missing_fs_promises_' + vmid);

        await assert.rejects(() => fs.promises.open(missing, 'r'), (err) => {
            assert.equal(err.code, 'ENOENT');
            assert.equal(err.syscall, 'open');
            assert.equal(err.path, missing);
            return true;
        });
    });

    it("callback missing file keeps syscall/path", (ctx, done) => {
        var missing = path.join(__dirname, '__missing_fs_callback_' + vmid);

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
        var fn = path.join(__dirname, '_test_fh_read_' + vmid);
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
        var fn = path.join(__dirname, '_test_fh_readfile_' + vmid);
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
        var fn = path.join(__dirname, '_test_fh_writefile_' + vmid);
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
        var fn = path.join(__dirname, '_test_fh_write_error_' + vmid);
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
        var fn = path.join(__dirname, '_test_readSync_fd_' + vmid);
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
        var fn = path.join(__dirname, 'fs_write_test' + vmid);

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
            var fn = path.join(__dirname, '_test_close_fs_' + coroutine.vmid);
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
            var fn = path.join(__dirname, '_test_close_fs2_' + coroutine.vmid);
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
            var fn = path.join(__dirname, '_test_close_fs3_' + coroutine.vmid);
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

    describe("Node.js compatibility", () => {
        describe("stat/lstat throwIfNoEntry (Node.js compatibility)", () => {
            var missing = path.join(homedir, 'test_no_such_entry_' + vmid);
            var nbase = path.join(homedir, 'test_throw_if_no_entry_' + vmid);

            function prepare() {
                if (!fs.exists(nbase))
                    fs.mkdir(nbase);
                return nbase;
            }

            function hasEntry(p) {
                try {
                    fs.lstatSync(p);
                    return true;
                } catch (e) {
                    return false;
                }
            }

            after(() => {
                if (fs.exists(nbase))
                    fs.rmSync(nbase, { recursive: true, force: true });
            });

            it("statSync returns undefined when throwIfNoEntry is false", () => {
                assert.isUndefined(fs.statSync(missing, { throwIfNoEntry: false }));
            });

            it("lstatSync returns undefined when throwIfNoEntry is false", () => {
                assert.isUndefined(fs.lstatSync(missing, { throwIfNoEntry: false }));
            });

            it("statSync throws by default, and when throwIfNoEntry is true", () => {
                assert.throws(() => fs.statSync(missing), { code: 'ENOENT' });
                assert.throws(() => fs.statSync(missing, { throwIfNoEntry: true }), { code: 'ENOENT' });
            });

            it("statSync on a dangling symlink follows throwIfNoEntry", () => {
                var base = prepare();
                var link = path.join(base, 'dangling_link');
                if (!hasEntry(link))
                    fs.symlink(path.join(base, 'void_target'), link);

                assert.isUndefined(fs.statSync(link, { throwIfNoEntry: false }));
                assert.ok(fs.lstatSync(link, { throwIfNoEntry: false }).isSymbolicLink());
                assert.throws(() => fs.statSync(link), /no such file/);
            });

            it("statSync returns undefined for ENOTDIR when throwIfNoEntry is false", () => {
                var notdir = path.join(__dirname, 'fs_test.js', 'child');
                assert.isUndefined(fs.statSync(notdir, { throwIfNoEntry: false }));

                // the code is what a caller can rely on: Windows reports a path
                // that goes through a file as ENOENT where POSIX says ENOTDIR
                var e;
                try {
                    fs.statSync(notdir);
                } catch (err) {
                    e = err;
                }

                assert.ok(e, 'statSync has to throw');
                assert.ok(e.code === 'ENOTDIR' || (win && e.code === 'ENOENT'),
                    'expected ENOTDIR, got ' + e.code + ' (' + e.message + ')');
            });

            it("async forms still report the error (Node behavior)", async () => {
                var code;
                try {
                    await fs.promises.stat(missing, { throwIfNoEntry: false });
                } catch (e) {
                    code = e.code;
                }
                assert.equal(code, 'ENOENT');
            });
        });

        describe("writeFile/readFile options (Node.js compatibility)", () => {
            var optBase = path.join(homedir, 'test_write_options_' + vmid);

            function optFile(name) {
                if (!fs.exists(optBase))
                    fs.mkdir(optBase);
                return path.join(optBase, name);
            }

            after(() => {
                if (fs.exists(optBase))
                    fs.rmSync(optBase, { recursive: true, force: true });
            });

            it("writeFileSync honors flag 'a' instead of truncating", () => {
                var f = optFile('append.txt');
                fs.writeFileSync(f, 'a');
                fs.writeFileSync(f, 'b', { flag: 'a' });
                assert.equal(fs.readFileSync(f, 'utf8'), 'ab');
            });

            it("writeFileSync honors flag 'wx' and reports EEXIST", () => {
                var f = optFile('excl.txt');
                fs.writeFileSync(f, 'x');

                // the message comes from the platform ("The file exists." on
                // Windows), the code does not
                var e;
                try {
                    fs.writeFileSync(f, 'y', { flag: 'wx' });
                } catch (err) {
                    e = err;
                }

                assert.ok(e, 'writing over an existing file with wx has to fail');
                assert.equal(e.code, 'EEXIST', e.message);
                assert.equal(fs.readFileSync(f, 'utf8'), 'x');
            });

            it("writeFileSync honors mode when the file is created", () => {
                if (win)
                    return;
                var f = optFile('mode.txt');
                fs.writeFileSync(f, 'x', { mode: 0o600 });
                assert.equal((fs.statSync(f).mode & 0o777).toString(8), '600');
            });

            it("readFileSync honors flag (a write-only flag fails to read)", () => {
                var f = optFile('readflag.txt');
                fs.writeFileSync(f, 'x');
                assert.throws(() => fs.readFileSync(f, { encoding: 'utf8', flag: 'a' }), { code: 'EBADF' });
            });
        });

        describe("open flags & close (Node.js compatibility)", () => {
            it("rejects an unknown flag string", () => {
                assert.throws(() => fs.openSync(path.join(__dirname, 'fs_test.js'), 'zz'));
            });

            it("rejects 'x' (Node requires 'wx')", () => {
                assert.throws(() => fs.openSync(path.join(__dirname, 'fs_test.js'), 'x'));
            });

            it("rejects 'wr' (Node requires 'w+' or 'r+')", () => {
                assert.throws(() => fs.openSync(path.join(__dirname, 'fs_test.js'), 'wr'));
            });

            it("still accepts every valid flag string", () => {
                var base = path.join(homedir, 'test_open_flags_' + vmid);
                if (!fs.exists(base))
                    fs.mkdir(base);
                var f = path.join(base, 'flags.txt');
                var flags = ['r', 'r+', 'rs', 'rs+', 'w', 'wx', 'w+', 'wx+', 'a', 'ax', 'a+', 'ax+', 'as', 'as+'];
                try {
                    flags.forEach((flag) => {
                        if (fs.exists(f))
                            fs.unlink(f);
                        // exclusive flags require the file to be absent
                        if (flag.indexOf('x') < 0)
                            fs.writeFileSync(f, 'seed');
                        var fd = fs.openSync(f, flag);
                        fs.closeSync(fd);
                    });
                } finally {
                    if (fs.exists(base))
                        fs.rmSync(base, { recursive: true, force: true });
                }
            });

            it("closeSync on an invalid fd reports EBADF", () => {
                assert.throws(() => fs.closeSync(123456), /bad file descriptor/);
            });

            it("opens a directory read-only, like Node", () => {
                if (win)
                    return; // _wopen still refuses directories; POSIX open(2) allows O_RDONLY

                var dir = fs.mkdtempSync(path.join(homedir, 'fibjs-opendir-'));
                try {
                    var fd = fs.openSync(dir, 'r');
                    var fdnum = typeof fd === 'number' ? fd : fd.fd;
                    try {
                        assert.equal(fs.fstatSync(fdnum).isDirectory(), true);
                        // Reading the directory fd still fails; Node reports EISDIR too.
                        assert.throws(() => fs.readSync(fdnum, Buffer.alloc(1), 0, 1, 0), { code: 'EISDIR' });
                    } finally {
                        fs.closeSync(fdnum);
                    }

                    // Any write intent must still be rejected.
                    assert.throws(() => fs.openSync(dir, 'r+'), { code: 'EISDIR' });
                } finally {
                    fs.rmdirSync(dir);
                }
            });
        });

        describe("createWriteStream start (Node.js compatibility)", () => {
            it("starts writing at the given offset", async () => {
                var f = path.join(homedir, 'test_wstream_start_' + vmid + '.txt');

                await new Promise((resolve, reject) => {
                    var w = fs.createWriteStream(f, { start: 2 });
                    w.on('close', resolve);
                    w.on('error', reject);
                    w.end('x');
                });

                try {
                    assert.equal(fs.readFileSync(f).toString('hex'), '000078');
                } finally {
                    if (fs.exists(f))
                        fs.unlink(f);
                }
            });
        });

        describe("ReadStream/WriteStream classes (Node.js compatibility)", () => {
            // Packages import these by name (`import { ReadStream } from 'node:fs'`)
            // and test instances with instanceof, so the names have to exist and be
            // constructors even though fibjs opens files through openFile or the
            // create*Stream factories.
            var rsBase = path.join(homedir, 'test_readstream_' + vmid);
            var rsFile = path.join(rsBase, 'data.txt');

            before(() => {
                if (!fs.exists(rsBase))
                    fs.mkdir(rsBase);
                fs.writeFile(rsFile, 'hello world');
            });

            after(() => {
                if (fs.exists(rsBase))
                    rmSyncRetry(rsBase);
            });

            it("exports both names as constructors", () => {
                assert.isFunction(fs.ReadStream);
                assert.isFunction(fs.WriteStream);
            });

            it("builds a readable stream that an instanceof check accepts", () => {
                var stm = new fs.ReadStream(rsFile);

                try {
                    assert.ok(stm instanceof fs.ReadStream);
                    assert.equal(stm.readAll().toString(), 'hello world');
                } finally {
                    stm.close();
                }
            });

            it("returns the same class the factory returns", () => {
                var a = new fs.ReadStream(rsFile);
                var b = fs.createReadStream(rsFile);

                try {
                    assert.equal(a.constructor, b.constructor);
                    assert.ok(b instanceof fs.ReadStream);
                } finally {
                    a.close();
                    b.close();
                }
            });

            it("starts reading at the given offset", () => {
                var stm = new fs.ReadStream(rsFile, { start: 6 });

                try {
                    assert.equal(stm.readAll().toString(), 'world');
                } finally {
                    stm.close();
                }
            });

            it("honours the flags option", () => {
                var out = path.join(rsBase, 'written.txt');

                var w = new fs.WriteStream(out, { flags: 'w' });
                w.write(Buffer.from('via write stream'));
                w.close();

                try {
                    assert.equal(fs.readFileSync(out).toString(), 'via write stream');
                } finally {
                    if (fs.exists(out))
                        fs.unlink(out);
                }
            });

            it("defaults to reading, so writing on it fails", () => {
                var stm = new fs.ReadStream(rsFile);

                try {
                    assert.throws(() => stm.write(Buffer.from('x')));
                } finally {
                    stm.close();
                }
            });

            it("throws for a missing file instead of emitting an error", () => {
                // createReadStream delivers the failure through an 'error'
                // event; a constructor has nowhere to report it yet, so it
                // throws with the same code.
                assert.throws(() => new fs.ReadStream(path.join(rsBase, 'no-such-file')),
                    (e) => e.code === 'ENOENT');
            });

            it("rejects the end option, which the class cannot honour", () => {
                // A bounded range needs the RangeStream that createReadStream
                // builds; silently reading past it would hand back more data
                // than the caller asked for.
                assert.throws(() => new fs.ReadStream(rsFile, { end: 4 }),
                    (e) => e.code === 'ERR_INVALID_ARG_VALUE');

                // readAll() stops at the end of the range but leaves the
                // descriptor open, and Windows then refuses to remove the
                // directory in the after hook (EBUSY): close it here.
                var bounded = fs.createReadStream(rsFile, { start: 0, end: 4 });
                try {
                    assert.equal(bounded.readAll().toString(), 'hello');
                } finally {
                    bounded.close();
                }
            });
        });

        describe("WriteStream (Node.js compatibility)", () => {
            var wsFile = path.join(homedir, 'test_write_stream_' + vmid + '.txt');

            after(() => {
                try {
                    fs.unlink(wsFile);
                } catch (e) {}
            });

            it("creates the file it writes to", () => {
                // Node's WriteStream defaults to flags 'w'; the native
                // constructor defaults to 'r', which cannot create a file.
                try {
                    fs.unlink(wsFile);
                } catch (e) {}

                var out = new fs.WriteStream(wsFile);
                out.write(Buffer.from('hello'));
                out.close();

                assert.equal(fs.readTextFile(wsFile), 'hello');
            });

            it("keeps an explicit flags value", () => {
                fs.writeTextFile(wsFile, 'abc');

                var out = new fs.WriteStream(wsFile, { flags: 'a' });
                out.write(Buffer.from('!'));
                out.close();

                assert.equal(fs.readTextFile(wsFile), 'abc!');
            });

            it("is a distinct name but the same stream family", () => {
                // fibjs opens one descriptor whose direction comes from flags,
                // so the two names share an implementation; the subclass only
                // supplies the write default. Both relationships are pinned
                // here so neither drifts unnoticed.
                assert.notStrictEqual(fs.WriteStream, fs.ReadStream);

                var out = new fs.WriteStream(wsFile, { flags: 'a' });
                assert.ok(out instanceof fs.WriteStream);
                assert.ok(out instanceof fs.ReadStream);
                out.close();
            });
        });

        describe("readdir encoding (Node.js compatibility)", () => {
            var encBase = path.join(homedir, 'test_readdir_encoding_' + vmid);

            before(() => {
                if (!fs.exists(encBase))
                    fs.mkdir(encBase);
                fs.writeFileSync(path.join(encBase, 'abc.txt'), 'x');
            });

            after(() => {
                if (fs.exists(encBase))
                    fs.rmSync(encBase, { recursive: true, force: true });
            });

            it("returns Buffers when encoding is 'buffer'", () => {
                var list = fs.readdirSync(encBase, { encoding: 'buffer' });
                assert.equal(list.length, 1);
                assert.ok(Buffer.isBuffer(list[0]));
                assert.equal(list[0].toString(), 'abc.txt');
            });

            it("accepts an explicit utf8 encoding", () => {
                var list = fs.readdirSync(encBase, { encoding: 'utf8' });
                assert.equal(list[0], 'abc.txt');
            });

            it("converts names to other encodings", () => {
                var list = fs.readdirSync(encBase, { encoding: 'latin1' });
                assert.equal(list[0], 'abc.txt');
            });

            it("rejects an unknown encoding", () => {
                // Node.js: TypeError + ERR_INVALID_ARG_VALUE
                assert.throws(() => fs.readdirSync(encBase, { encoding: 'no-such-encoding' }),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                assert.throws(() => fs.readFileSync(path.join(encBase, 'abc.txt'), { encoding: 'no-such-encoding' }),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                assert.throws(() => fs.readFileSync(path.join(encBase, 'abc.txt'), 'no-such-encoding'),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                assert.throws(() => fs.writeFileSync(path.join(encBase, 'tmp.txt'), 'x', { encoding: 'no-such-encoding' }),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                assert.throws(() => fs.appendFileSync(path.join(encBase, 'tmp.txt'), 'x', { encoding: 'no-such-encoding' }),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });

                // Buffer codecs stay valid (Node accepts them in fs as well)
                assert.equal(fs.readFileSync(__filename, 'base64').substring(0, 1).length, 1);
                assert.equal(fs.readFileSync(__filename, 'hex').length >= 0, true);
            });

            it("validates write modes like Node.js", () => {
                var f = path.join(encBase, 'mode_probe.txt');

                assert.throws(() => fs.writeFileSync(f, 'x', { mode: -1 }),
                    { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.appendFileSync(f, 'x', { mode: -1 }),
                    { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
            });

            it("recursive mode also honors encoding", () => {
                var sub = path.join(encBase, 'sub');
                if (!fs.exists(sub))
                    fs.mkdir(sub);
                var list = fs.readdirSync(encBase, { recursive: true, encoding: 'buffer' });
                assert.ok(list.every((item) => Buffer.isBuffer(item)));
            });

            // known gap: Node supports withFileTypes together with a non-utf8 encoding
            it("withFileTypes + non-utf8 encoding reports an invalid argument", () => {
                assert.throws(() => fs.readdirSync(encBase, { withFileTypes: true, encoding: 'buffer' }));
            });
        });

        describe("times, modes and options (Node.js compatibility)", () => {
            var obase = path.join(homedir, 'test_node_compat_' + vmid);

            function ofile(name) {
                if (!fs.exists(obase))
                    fs.mkdir(obase);
                return path.join(obase, name);
            }

            after(() => {
                if (fs.exists(obase))
                    fs.rmSync(obase, { recursive: true, force: true });
            });

            it("utimesSync accepts Date objects", () => {
                var f = ofile('utimes.txt');
                fs.writeFileSync(f, 'x');
                fs.utimesSync(f, new Date(5000), new Date(6000));
                assert.equal(fs.statSync(f).mtimeMs, 6000);
            });

            it("utimesSync still accepts a unix timestamp in seconds", () => {
                var f = ofile('utimes2.txt');
                fs.writeFileSync(f, 'x');
                fs.utimesSync(f, 1000, 2000);
                assert.equal(fs.statSync(f).mtimeMs, 2000000);
            });

            it("futimesSync accepts Date objects", () => {
                var f = ofile('futimes.txt');
                fs.writeFileSync(f, 'x');
                var fd = fs.openSync(f, 'r+');
                fs.futimesSync(fd, new Date(7000), new Date(8000));
                fs.closeSync(fd);
                assert.equal(fs.statSync(f).mtimeMs, 8000);
            });

            it("utimesSync rejects a non time value", () => {
                var f = ofile('utimes3.txt');
                fs.writeFileSync(f, 'x');

                // Node.js: the time argument must be a Date or a number of
                // seconds; everything else is an ERR_INVALID_ARG_TYPE.
                assert.throws(() => fs.utimesSync(f, true, 1),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_TYPE' });
                assert.throws(() => fs.utimesSync(f, '2020-01-01', 1),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_TYPE' });
                assert.throws(() => fs.utimesSync(f, [], 1),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_TYPE' });

                // a numeric string is accepted by Node as well
                assert.doesNotThrow(() => fs.utimesSync(f, '100', 200));
            });

            it("chmodSync accepts an octal string", () => {
                if (win)
                    return;
                var f = ofile('chmod.txt');
                fs.writeFileSync(f, 'x');
                fs.chmodSync(f, '640');
                assert.equal((fs.statSync(f).mode & 0o777).toString(8), '640');
            });

            it("chmodSync rejects invalid modes like Node.js", () => {
                if (win)
                    return;
                var f = ofile('chmod2.txt');
                fs.writeFileSync(f, 'x');

                // Node.js: only /^[0-7]+$/ octal strings, no 0o prefix
                assert.throws(() => fs.chmodSync(f, '0o600'),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                assert.throws(() => fs.chmodSync(f, 'rwx'),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                assert.throws(() => fs.chmodSync(f, '9999'),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });

                // numeric modes are validated as unsigned 32-bit integers
                assert.throws(() => fs.chmodSync(f, -1),
                    { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.chmodSync(f, NaN),
                    { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
                assert.throws(() => fs.mkdirSync(ofile('mkdir_neg'), -1),
                    { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
            });

            it("two-path operations report both paths like Node.js", () => {
                if (win)
                    return;

                var src = ofile('two_path_src.txt');
                var dst = ofile('two_path_dst.txt');
                var link = ofile('two_path_link.txt');

                // rename / copyfile: "<syscall> '<src>' -> '<dst>'"
                assert.throws(() => fs.renameSync(src, dst), (err) => {
                    assert.equal(err.code, 'ENOENT');
                    assert.equal(err.syscall, 'rename');
                    assert.equal(err.path, src);
                    assert.equal(err.message,
                        "ENOENT: no such file or directory, rename '" + src + "' -> '" + dst + "'");
                    return true;
                });

                fs.writeFileSync(src, 'x');
                assert.throws(() => fs.copyFileSync(src + '.missing', dst), (err) => {
                    assert.equal(err.code, 'ENOENT');
                    assert.equal(err.syscall, 'copyfile');
                    assert.equal(err.message,
                        "ENOENT: no such file or directory, copyfile '" + src + ".missing' -> '" + dst + "'");
                    return true;
                });

                // symlink: the target comes first, exactly like Node.js
                fs.symlinkSync(src, link);
                assert.throws(() => fs.symlinkSync(src, link), (err) => {
                    assert.equal(err.code, 'EEXIST');
                    assert.equal(err.syscall, 'symlink');
                    assert.equal(err.path, src);
                    assert.equal(err.message,
                        "EEXIST: file already exists, symlink '" + src + "' -> '" + link + "'");
                    return true;
                });
            });

            it("mkdirSync accepts an octal string", () => {
                if (win)
                    return;
                var d = ofile('mkdir_mode');
                fs.mkdirSync(d, '700');
                assert.equal((fs.statSync(d).mode & 0o777).toString(8), '700');
            });

            it("mkdirSync recursive returns the first created directory", () => {
                var d = ofile('mkdir_rec/a/b');
                var ret = fs.mkdirSync(d, { recursive: true });
                assert.equal(ret, path.join(obase, 'mkdir_rec'));

                // already exists: undefined, like Node.js
                assert.isUndefined(fs.mkdirSync(d, { recursive: true }));
            });

            it("openSync accepts an octal string mode", () => {
                if (win)
                    return;
                var f = ofile('open_mode.txt');
                var fd = fs.openSync(f, 'w', '600');
                fs.closeSync(fd);
                assert.equal((fs.statSync(f).mode & 0o777).toString(8), '600');
            });

            it("appendFileSync accepts an encoding and options", () => {
                var f = ofile('append.txt');
                fs.writeFileSync(f, 'a');
                fs.appendFileSync(f, 'b', 'utf8');
                fs.appendFileSync(f, 'c', { encoding: 'utf8' });
                assert.equal(fs.readFileSync(f, 'utf8'), 'abc');
            });

            it("appendFileSync honors the flag option", () => {
                var f = ofile('append_flag.txt');
                fs.writeFileSync(f, 'old');
                fs.appendFileSync(f, 'new', { flag: 'w' });
                assert.equal(fs.readFileSync(f, 'utf8'), 'new');
            });

            it("readFileSync/writeFileSync/appendFileSync work on a file descriptor", () => {
                var f = ofile('fd.txt');
                var fd = fs.openSync(f, 'w+');
                fs.writeFileSync(fd, 'hello');
                fs.appendFileSync(fd, '!');
                fs.closeSync(fd);
                assert.equal(fs.readFileSync(f, 'utf8'), 'hello!');

                // Node.js: readFileSync(fd) reads from the current position
                var fd2 = fs.openSync(f, 'r');
                assert.equal(fs.readFileSync(fd2, 'utf8'), 'hello!');
                assert.equal(fs.readFileSync(fd2, 'utf8'), '');
                assert.equal(fs.readFileSync(fd2, { encoding: 'utf8' }), '');
                fs.closeSync(fd2);
            });

            it("passing a non path object is not silently used as a file name", () => {
                var f = ofile('guard.txt');
                var fd = fs.openSync(f, 'w');
                // with fd support in place the handle is written through, never as a path
                fs.writeFileSync(fd, 'data');
                fs.closeSync(fd);
                assert.equal(fs.readFileSync(f, 'utf8'), 'data');
                assert.equal(fs.exists(path.join(homedir, '[object FileHandle]')), false);
            });

            it("readdirSync accepts an encoding string", () => {
                var list = fs.readdirSync(obase, 'utf8');
                assert.ok(Array.isArray(list));
            });

            it("readlinkSync/realpathSync accept an encoding", () => {
                var f = ofile('link_target.txt');
                fs.writeFileSync(f, 'x');
                var l = ofile('link.txt');
                if (!fs.exists(l))
                    fs.symlinkSync(f, l, 'file');

                assert.equal(fs.readlinkSync(l, { encoding: 'utf8' }), f);
                assert.ok(Buffer.isBuffer(fs.readlinkSync(l, 'buffer')));
                assert.equal(fs.realpathSync(f, { encoding: 'utf8' }), fs.realpathSync(f));
                assert.ok(Buffer.isBuffer(fs.realpathSync(f, { encoding: 'buffer' })));
            });

            it("existsSync accepts an options argument", () => {
                assert.equal(fs.existsSync(ofile('missing.txt'), { throwIfNoEntry: false }), false);
            });

            it("error objects carry errno, syscall and path", () => {
                var missing = path.join(obase, 'no_such_file.txt');
                var err;
                try {
                    fs.statSync(missing);
                } catch (e) {
                    err = e;
                }
                assert.equal(err.code, 'ENOENT');
                // the number is the platform error code, as Node reports it too
                assert.equal(err.errno, win ? -4058 : -2);
                assert.equal(err.syscall, 'stat');
                assert.equal(err.path, missing);
            });

            it("reading a directory reports EISDIR", () => {
                var err;
                try {
                    fs.readFileSync(obase, 'utf8');
                } catch (e) {
                    err = e;
                }

                assert.equal(err.code, 'EISDIR');

                // The errno has to be in libuv's domain, i.e. the value
                // util.getSystemErrorName can name. The numeric value differs by
                // platform (UV_EISDIR is -21 on POSIX and -4068 on Windows), so
                // the name is asserted rather than the number. On Windows the
                // check that turns a directory into EISDIR compares against
                // UV_EACCES; written against the raw Win32 constant it matched
                // nothing and the open reported EPERM instead.
                assert.equal(require('util').getSystemErrorName(err.errno), 'EISDIR');

                // POSIX allows the read-only open of a directory (fstat/futimes
                // work on the fd) and reports the failure from read(2), as Node
                // does; Windows still refuses the open itself.
                assert.ok(err.syscall === 'read' || err.syscall === 'open', err.syscall);
            });

            it("accessSync rejects an out of range mode", () => {
                assert.throws(() => fs.accessSync(obase, 999), { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
            });

            it("truncateSync treats a negative length as zero", () => {
                var f = ofile('truncate.txt');
                fs.writeFileSync(f, 'abcdef');
                fs.truncateSync(f, -1);
                assert.equal(fs.readFileSync(f, 'utf8'), '');
            });

            it("ftruncateSync truncates by descriptor", () => {
                var f = ofile('ftruncate.txt');
                var fd = fs.openSync(f, 'w');
                fs.writeSync(fd, 'abcdef');
                fs.ftruncateSync(fd, 2);
                fs.closeSync(fd);
                assert.equal(fs.readFileSync(f, 'utf8'), 'ab');
            });

            it("statfsSync returns Node.js compatible fields", () => {
                var st = fs.statfsSync(obase);
                ['type', 'bsize', 'blocks', 'bfree', 'bavail', 'files', 'ffree'].forEach((k) => {
                    assert.isNumber(st[k], k + ' should be a number');
                });
            });

            it("exposes Node.js compatible constants", () => {
                assert.equal(fs.F_OK, fs.constants.F_OK);
                assert.equal(fs.R_OK, fs.constants.R_OK);
                assert.equal(fs.W_OK, fs.constants.W_OK);
                assert.equal(fs.X_OK, fs.constants.X_OK);
                assert.isNumber(fs.constants.EXTENSIONLESS_FORMAT_JAVASCRIPT);
                assert.isNumber(fs.constants.EXTENSIONLESS_FORMAT_WASM);
            });

            it("filehandle.write returns bytesWritten and buffer", async () => {
                var f = ofile('fh_write.txt');
                var fh = await fs.promises.open(f, 'w');
                var ret = await fh.write('abc');
                assert.equal(ret.bytesWritten, 3);
                assert.ok(Buffer.isBuffer(ret.buffer));
                var ret2 = fh.writeSync(Buffer.from('de'));
                assert.equal(ret2.bytesWritten, 2);
                await fh.close();
                assert.equal(fs.readFileSync(f, 'utf8'), 'abcde');
            });
        });

        describe("createReadStream/createWriteStream error events (Node.js compatibility)", () => {
            var sbase = path.join(homedir, 'test_stream_error_' + vmid);

            before(() => {
                if (!fs.exists(sbase))
                    fs.mkdir(sbase);
            });

            after(() => {
                if (fs.exists(sbase))
                    fs.rmSync(sbase, { recursive: true, force: true });
            });

            function waitForCode(stm) {
                var code;
                stm.on('error', (e) => {
                    code = e && e.code;
                });

                var waited = 0;
                while (code === undefined && waited < 2000) {
                    coroutine.sleep(10);
                    waited += 10;
                }
                return code;
            }

            // same, but keeps the error object for the assertions that need it.
            // `consume` starts the flow: a read-time failure (EISDIR from read(2)
            // on a directory) only happens once something reads the stream -
            // Node behaves the same way, an error-only listener never reads.
            function waitForError(stm, consume) {
                var err;
                stm.on('error', (e) => {
                    err = e;
                });

                if (consume)
                    stm.on('data', () => { });

                var waited = 0;
                while (err === undefined && waited < 2000) {
                    coroutine.sleep(10);
                    waited += 10;
                }
                return err;
            }

            it("createReadStream on a missing file emits ENOENT", () => {
                var stm = fs.createReadStream(path.join(sbase, 'nope.txt'));
                assert.equal(waitForCode(stm), 'ENOENT');
            });

            it("createReadStream on a directory emits EISDIR", () => {
                var err = waitForError(fs.createReadStream(sbase), true);

                assert.ok(err, 'the stream must emit an error');
                assert.equal(err.code, 'EISDIR');
                // the same domain check as readFileSync: the name has to resolve
                // (the number differs by platform)
                assert.equal(require('util').getSystemErrorName(err.errno), 'EISDIR');
            });

            it("createWriteStream with flags 'wx' emits EEXIST", () => {
                var f = path.join(sbase, 'exists.txt');
                fs.writeFileSync(f, 'x');
                var stm = fs.createWriteStream(f, { flags: 'wx' });
                assert.equal(waitForCode(stm), 'EEXIST');
            });
        });

        describe("opendir/Dir (Node.js compatibility)", () => {
            var dbase = path.join(homedir, 'test_opendir_' + vmid);

            before(() => {
                if (!fs.exists(dbase))
                    fs.mkdir(dbase);
                fs.writeFileSync(path.join(dbase, 'a.txt'), 'x');
                if (!fs.exists(path.join(dbase, 'sub')))
                    fs.mkdir(path.join(dbase, 'sub'));
            });

            after(() => {
                if (fs.exists(dbase))
                    fs.rmSync(dbase, { recursive: true, force: true });
            });

            it("exports Dir and Dirent", () => {
                assert.equal(typeof fs.Dir, 'function');
                assert.equal(typeof fs.Dirent, 'function');
            });

            it("readSync iterates all entries and returns null at the end", () => {
                var dir = fs.opendirSync(dbase);
                var names = [];
                var entry;
                while ((entry = dir.readSync()) !== null)
                    names.push(entry.name);

                assert.deepEqual(names.sort(), ['a.txt', 'sub']);
                assert.equal(dir.readSync(), null);
                assert.ok(dir.path.indexOf('test_opendir_') >= 0);
                dir.closeSync();
            });

            it("done entries report their type", () => {
                var dir = fs.opendirSync(dbase);
                var entry;
                while ((entry = dir.readSync()) !== null) {
                    if (entry.name === 'sub')
                        assert.equal(entry.isDirectory(), true);
                    else
                        assert.equal(entry.isFile(), true);
                }
                dir.closeSync();
            });

            it("supports for await...of", async () => {
                var dir = await fs.promises.opendir(dbase);
                var names = [];
                for await (var entry of dir)
                    names.push(entry.name);
                assert.deepEqual(names.sort(), ['a.txt', 'sub']);
            });

            it("supports for...of", () => {
                var dir = fs.opendirSync(dbase);
                var names = [];
                for (var entry of dir)
                    names.push(entry.name);
                assert.deepEqual(names.sort(), ['a.txt', 'sub']);
            });

            it("close is idempotent", () => {
                var dir = fs.opendirSync(dbase);
                dir.closeSync();
                dir.closeSync();
                assert.equal(dir.readSync(), null);
            });
        });
    });
});

// The descriptor parameter unions of the IDL (Integer|FileHandle fd,
// FileHandle|String|Integer fname), exercised through the primary, xxxSync,
// xxxAsync and callback call forms. Every form converts through the same path,
// and each alternative keeps its own semantics.
describe('descriptor parameter unions', () => {
    var fs_ = require('fs');
    var path_ = require('path');
    var os_ = require('os');
    var test_util_ = require('./test_util');
    var dir, file, handle, fd;

    before(() => {
        dir = fs_.mkdtempSync(path_.join(os_.tmpdir(), 'fibjs-union-'));
        file = path_.join(dir, 'data.txt');
        fs_.writeFile(file, 'hello world');
        handle = fs_.open(file, 'r+');
        fd = handle.fd;
    });

    after(() => {
        try {
            fs_.close(fd);
        } catch (e) { }
        try {
            fs_.rmdir(dir);
        } catch (e) { }
    });

    function tempFile(name, content) {
        var p = path_.join(dir, name);
        fs_.writeFile(p, content === undefined ? 'hello world' : content);
        return p;
    }

    // The callback/async forms complete on another fiber, so the caller waits
    // for the delivery.
    function callbackForm(invoke) {
        var got;
        invoke(function (err, res) {
            got = { err: err, res: res };
        });
        assert.ok(test_util_.waitUntil(function () { return got !== undefined; }),
            'the callback form did not complete');
        return got;
    }

    function asyncForm(promise) {
        var got;
        promise.then(function (res) {
            got = { res: res };
        }, function (err) {
            got = { err: err };
        });
        assert.ok(test_util_.waitUntil(function () { return got !== undefined; }),
            'the async form did not complete');
        return got;
    }

    it('fstat reads the same descriptor in every call form', () => {
        var expected = fs_.stat(file).size;

        assert.equal(fs_.fstat(fd).size, expected);
        assert.equal(callbackForm(cb => fs_.fstat(fd, cb)).res.size, expected);
        assert.equal(fs_.fstatSync(fd).size, expected);
        assert.equal(asyncForm(fs_.fstatAsync(fd)).res.size, expected);

        // the FileHandle alternative still works the same way
        assert.equal(fs_.fstat(handle).size, expected);
        assert.equal(fs_.fstatSync(handle).size, expected);
    });

    it('read accepts an integer descriptor in every call form', () => {
        var primary = Buffer.alloc(5);
        assert.equal(fs_.read(fd, primary, 0, 5, 0), 5);
        assert.equal(primary.toString(), 'hello');

        var viaCallback = Buffer.alloc(5);
        var r = callbackForm(cb => fs_.read(fd, viaCallback, 0, 5, 0, cb));
        assert.isNull(r.err);
        assert.equal(r.res, 5);
        assert.equal(viaCallback.toString(), 'hello');

        var viaSync = Buffer.alloc(5);
        assert.equal(fs_.readSync(fd, viaSync, 0, 5, 0), 5);
        assert.equal(viaSync.toString(), 'hello');

        var viaAsync = Buffer.alloc(5);
        var a = asyncForm(fs_.readAsync(fd, viaAsync, 0, 5, 0));
        assert.isUndefined(a.err);
        assert.equal(a.res, 5);
        assert.equal(viaAsync.toString(), 'hello');
    });

    it('write accepts an integer descriptor in every call form', () => {
        var p = tempFile('write.txt', '');
        var h = fs_.open(p, 'r+');

        assert.equal(fs_.write(h.fd, Buffer.from('AB'), 0, 2, 0), 2);
        assert.equal(callbackForm(cb => fs_.write(h.fd, Buffer.from('CD'), 0, 2, 2, cb)).res, 2);
        assert.equal(fs_.writeSync(h.fd, Buffer.from('EF'), 0, 2, 4), 2);
        assert.equal(asyncForm(fs_.writeAsync(h.fd, Buffer.from('GH'), 0, 2, 6)).res, 2);

        // the string overload, in every form
        assert.equal(fs_.write(h.fd, 'ij', 8), 2);
        assert.equal(callbackForm(cb => fs_.write(h.fd, 'kl', 10, 'utf8', cb)).res, 2);
        assert.equal(fs_.writeSync(h.fd, 'mn', 12), 2);
        assert.equal(asyncForm(fs_.writeAsync(h.fd, 'op', 14)).res, 2);

        assert.equal(fs_.readFile(p).toString(), 'ABCDEFGHijklmnop');
        fs_.close(h);
    });

    it('close accepts an integer descriptor in every call form', () => {
        fs_.close(fs_.open(file, 'r').fd);
        var r = callbackForm(cb => fs_.close(fs_.open(file, 'r').fd, cb));
        assert.isNull(r.err);
        fs_.closeSync(fs_.open(file, 'r').fd);
        assert.isUndefined(asyncForm(fs_.closeAsync(fs_.open(file, 'r').fd)).err);
    });

    it('fchmod/fchown/futimes/fdatasync/fsync/ftruncate accept an integer descriptor', () => {
        var now = new Date();

        fs_.fchmod(fd, 0o644);
        assert.isNull(callbackForm(cb => fs_.fchmod(fd, 0o644, cb)).err);
        fs_.fchmodSync(fd, 0o644);
        assert.isUndefined(asyncForm(fs_.fchmodAsync(fd, 0o644)).err);

        // -1 leaves the owner unchanged, so it works unprivileged
        fs_.fchown(fd, -1, -1);
        assert.isNull(callbackForm(cb => fs_.fchown(fd, -1, -1, cb)).err);
        fs_.fchownSync(fd, -1, -1);
        assert.isUndefined(asyncForm(fs_.fchownAsync(fd, -1, -1)).err);

        fs_.futimes(fd, now, now);
        assert.isNull(callbackForm(cb => fs_.futimes(fd, now, now, cb)).err);
        fs_.futimesSync(fd, now, now);
        assert.isUndefined(asyncForm(fs_.futimesAsync(fd, now, now)).err);

        fs_.fdatasync(fd);
        assert.isNull(callbackForm(cb => fs_.fdatasync(fd, cb)).err);
        fs_.fdatasyncSync(fd);
        assert.isUndefined(asyncForm(fs_.fdatasyncAsync(fd)).err);

        fs_.fsync(fd);
        assert.isNull(callbackForm(cb => fs_.fsync(fd, cb)).err);
        fs_.fsyncSync(fd);
        assert.isUndefined(asyncForm(fs_.fsyncAsync(fd)).err);

        var trunc = tempFile('trunc.txt');
        var h = fs_.open(trunc, 'r+');
        fs_.ftruncate(h.fd, 5);
        assert.equal(fs_.readFile(trunc).toString(), 'hello');
        assert.isNull(callbackForm(cb => fs_.ftruncate(h.fd, 3, cb)).err);
        assert.equal(fs_.readFile(trunc).toString(), 'hel');
        fs_.ftruncateSync(h.fd, 2);
        assert.equal(fs_.readFile(trunc).toString(), 'he');
        assert.isUndefined(asyncForm(fs_.ftruncateAsync(h.fd, 1)).err);
        assert.equal(fs_.readFile(trunc).toString(), 'h');
        fs_.close(h);
    });

    it('readFile/writeFile/appendFile accept a name, a descriptor and a FileHandle', () => {
        var p = tempFile('rw.txt');

        // name form
        assert.equal(fs_.readFile(p).toString(), 'hello world');
        assert.equal(callbackForm(cb => fs_.readFile(p, cb)).res.toString(), 'hello world');
        assert.equal(fs_.readFileSync(p).toString(), 'hello world');
        assert.equal(asyncForm(fs_.readFileAsync(p)).res.toString(), 'hello world');

        // descriptor form: like Node.js, the read starts at the current
        // position and the descriptor is neither closed nor repositioned,
        // so every form opens its own
        function reopen() {
            return fs_.open(p, 'r+');
        }

        var h = reopen();
        assert.equal(fs_.readFile(h.fd).toString(), 'hello world');
        assert.equal(fs_.readFile(h.fd).length, 0, 'the read consumed the position');
        fs_.close(h);

        h = reopen();
        assert.equal(callbackForm(cb => fs_.readFile(h.fd, cb)).res.toString(), 'hello world');
        fs_.close(h);

        h = reopen();
        assert.equal(fs_.readFileSync(h.fd).toString(), 'hello world');
        fs_.close(h);

        h = reopen();
        assert.equal(asyncForm(fs_.readFileAsync(h.fd)).res.toString(), 'hello world');
        fs_.close(h);

        // FileHandle form
        h = reopen();
        assert.equal(fs_.readFile(h).toString(), 'hello world');
        fs_.close(h);

        h = reopen();
        assert.equal(fs_.readFileSync(h).toString(), 'hello world');

        // writeFile / appendFile: name, descriptor and handle
        fs_.writeFile(p, 'one');
        assert.equal(fs_.readFile(p).toString(), 'one');
        fs_.writeFileSync(p, 'two');
        assert.equal(fs_.readFile(p).toString(), 'two');
        assert.equal(callbackForm(cb => fs_.writeFile(p, 'three', cb)).res, 5);
        assert.equal(fs_.readFile(p).toString(), 'three');
        assert.equal(asyncForm(fs_.writeFileAsync(p, 'four')).res, 4);
        assert.equal(fs_.readFile(p).toString(), 'four');

        fs_.appendFile(p, '!');
        assert.equal(fs_.readFile(p).toString(), 'four!');
        assert.equal(callbackForm(cb => fs_.appendFile(p, '!', cb)).res, 1);
        assert.equal(fs_.readFile(p).toString(), 'four!!');
        assert.equal(fs_.appendFileSync(p, '!'), 1);
        assert.equal(asyncForm(fs_.appendFileAsync(p, '!')).res, 1);
        assert.equal(fs_.readFile(p).toString(), 'four!!!!');

        fs_.writeFile(h.fd, 'ABCDEFGH');
        fs_.appendFile(h.fd, 'ij');
        assert.equal(fs_.readFile(p).toString(), 'ABCDEFGHij');
        fs_.writeFile(h, '12345678');
        fs_.appendFile(h, '90');
        assert.equal(fs_.readFile(p).toString(), '1234567890');
        fs_.close(h);
    });

    it('rejects values no descriptor alternative accepts', () => {
        // a numeric string goes through the lenient Integer rule every
        // Integer parameter uses, so it reaches the same descriptor
        assert.equal(fs_.fstat(String(fd)).size, fs_.fstat(fd).size);

        assert.throws(() => fs_.fstat('abc'));
        assert.throws(() => fs_.fstatSync('abc'));
        assert.throws(() => fs_.fstat({}));
        assert.throws(() => fs_.readFile(fd, 1));

        // the conversion runs in the synchronous phase: the error is
        // thrown, not delivered to the callback
        assert.throws(() => fs_.fstat('abc', function () { }));
    });
});