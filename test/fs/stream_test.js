// fs.createReadStream and fs.cp coverage.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');
var coroutine = require('coroutine');
var path = require('path');
var fs = require('fs');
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
var ROOT = tmp.copyDir(__dirname, tmp.dir('fs-stream-'));
var homedir = tmp.dir('fs-stream-home-');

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

function waitOpen(stm) {
    return new Promise(function (resolve, reject) {
        stm.on('open', function () { resolve(stm); });
        stm.on('error', reject);
    });
}

describe('stream', () => {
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

    describe("createReadStream", () => {
        var testFile = path.join(ROOT, 'fs_test_fixture.js');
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

        it("basic read", async () => {
            var stm = fs.createReadStream(tmpFile);
            assert.throws(() => stm.readAll());
            assert.throws(() => stm.size());
            await waitOpen(stm);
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

        it("with start and end (end is inclusive)", async () => {
            var stm = fs.createReadStream(tmpFile, { start: 7, end: 22 });
            await waitOpen(stm);
            assert.equal(stm.readAll().toString(), "createReadStream");
            stm.close();
        });

        // ref() takes a keepalive and close() releases it again. A file stream
        // is opened by resetting whatever descriptor the object still holds, so
        // the reset must not leave it marked as closed: that would make ref() a
        // silent no-op for the whole life of the stream.
        it("ref() takes a keepalive and close() releases it", async () => {
            var liveStreams = () => process.getActiveResourcesInfo()
                .filter((name) => name === 'FileStream').length;
            var before = liveStreams();

            var stm = fs.createReadStream(tmpFile);
            assert.strictEqual(stm.ref(), stm);
            assert.equal(liveStreams(), before + 1);

            await waitOpen(stm);
            stm.close();
            assert.equal(liveStreams(), before);

            // a closed stream has no descriptor left, so neither a second
            // close() nor a later ref() revives it
            stm.close();
            stm.ref();
            assert.equal(liveStreams(), before);
        });

        it("with start only", async () => {
            var stm = fs.createReadStream(tmpFile, { start: 7 });
            await waitOpen(stm);
            assert.equal(stm.readAll().toString(), "createReadStream!");
            stm.close();
        });

        it("with end only", async () => {
            var stm = fs.createReadStream(tmpFile, { end: 4 });
            await waitOpen(stm);
            assert.equal(stm.readAll().toString(), "Hello");
            stm.close();
        });

        it("start=0, end=0 reads one byte", async () => {
            var stm = fs.createReadStream(tmpFile, { start: 0, end: 0 });
            await waitOpen(stm);
            assert.equal(stm.readAll().toString(), "H");
            stm.close();
        });

        it("returned stream supports seek/tell/size", async () => {
            var stm = fs.createReadStream(tmpFile, { start: 7, end: 22 });
            await waitOpen(stm);
            assert.equal(stm.size(), 16);
            assert.equal(stm.tell(), 0);

            stm.seek(6, fs.SEEK_SET);
            assert.equal(stm.tell(), 6);
            assert.equal(stm.readAll().toString(), "ReadStream");
            stm.close();
        });

        it("returned stream without range is a plain file stream", async () => {
            var stm = fs.createReadStream(tmpFile);
            await waitOpen(stm);
            var sz = stm.size();
            assert.equal(sz, testContent.length);
            stm.seek(0, fs.SEEK_SET);
            assert.equal(stm.tell(), 0);
            stm.close();
        });

        it("returns synchronously and emits open asynchronously", (ctx, done) => {
            var stm = fs.createReadStream(tmpFile, { start: 0, end: 4 });
            assert.isObject(stm);
            assert.throws(() => stm.readAll());

            var opened = false;
            stm.on('open', () => {
                opened = true;
                done(() => {
                    assert.isTrue(opened);
                    assert.equal(stm.readAll().toString(), "Hello");
                    stm.close();
                });
            });
            assert.isFalse(opened);
        });

        it("read existing file without options", async () => {
            var stm = fs.createReadStream(testFile);
            await waitOpen(stm);
            var buf = stm.readAll();
            assert.ok(buf.length > 0);
            assert.equal(buf.length, fs.stat(testFile).size);
            stm.close();
        });

        it("zip_fs stream reads and reports open", async () => {
            var mount = '/unzip_stream_' + vmid + '.zip';
            var ms = new io.MemoryStream();
            var zf = zip.open(ms, 'w');
            zf.write(new Buffer('zip stream data'), 'data.txt');
            zf.close();
            ms.rewind();
            fs.setZipFS(mount, ms.readAll());
            try {
                var stm = fs.createReadStream(mount + '$/data.txt');
                assert.throws(() => stm.readAll());
                await waitOpen(stm);
                assert.equal(stm.readAll().toString(), 'zip stream data');
                stm.close();

                var range = fs.createReadStream(mount + '$/data.txt', { start: 4, end: 8 });
                await waitOpen(range);
                assert.equal(range.readAll().toString(), 'strea');
                range.close();
            } finally {
                fs.clearZipFS(mount);
                ms.close();
            }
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
        var base = path.join(ROOT, 'dir_test');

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
        fs.mkdir(path.join(ROOT, "fs_files"), {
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
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
        assert.equal(st.size, f.size());
        f.close();
    });

    if (!win) {
        it("fs.chmod", () => {
            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            var oldm = st.mode;

            fs.chmod(path.join(ROOT, 'fs_test_fixture.js'), 511);
            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            assert.equal(st.mode & 511, 511);

            fs.chmod(path.join(ROOT, 'fs_test_fixture.js'), oldm);
            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            assert.equal(st.mode & 511, oldm & 511);
        });

        it("file.chmod", () => {
            var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            var oldm = st.mode;

            f.chmod(511);
            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            assert.equal(st.mode & 511, 511);

            f.chmod(oldm);
            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            assert.equal(st.mode & 511, oldm & 511);

            f.close();
        });

        it("fs.lchmod", () => {
            if (linux || android)
                return;
            var fn = path.join(ROOT, 'fs_test.js.symlink');
            try {
                fs.unlink(fn);
            } catch (e) { }

            fs.symlink(path.join(ROOT, 'fs_test_fixture.js'), fn);
            fs.lchmod(fn, 511);

            var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
            var oldm = st.mode;
            var st = fs.lstat(fn);

            assert.notEqual(st.mode & 511, oldm & 511);
            assert.equal(st.mode & 511, 511);

            fs.unlink(fn);
        });

        it("fs.chown", { skip: isIOS }, () => {
            var fn = path.join(ROOT, 'fs_test_fixture.js' + vmid);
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
            var fn = path.join(ROOT, 'fs_test.js.symlink');

            if (fs.exists(fn))
                fs.unlink(fn);
            fs.symlink(path.join(ROOT, 'fs_test_fixture.js'), fn);
            if (require('os').userInfo().username != 'root')
                assert.throws(() => {
                    fs.lchown(fn, 23, 45)
                });
            else {
                assert.doesNotThrow(() => fs.lchown(fn, 23, 45));
                var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));
                var lst = fs.lstat(fn);
                assert.notEqual(st.uid, 23);
                assert.notEqual(st.gid, 45);
                assert.equal(lst.uid, 23);
                assert.equal(lst.gid, 45);
            }
            fs.unlink(fn);
        });

        it("fs.utimes", () => {
            var fn = path.join(ROOT, 'fs_test.js.utimes' + vmid);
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
            var fn = path.join(ROOT, 'fs_test.js.lutimes' + vmid);
            var target = path.join(ROOT, 'fs_test_fixture.js');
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
            var fn = path.join(ROOT, 'fs_test.js.futimes' + vmid);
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
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));

        var f1 = fs.openFile(path.join(ROOT, 'fs_test.js.bak' + vmid), 'w+');
        f1.write(f.read(f.size()));

        f1.rewind();
        var b = f1.read(f1.size() + 100);
        assert.equal(true, f1.eof());
        assert.equal(f1.size(), b.length);

        f.close();
        f1.close();
        fs.unlink(path.join(ROOT, 'fs_test.js.bak' + vmid));
    });

    it("readFile", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        var d = f.readAll();

        var s = fs.readFile(path.join(ROOT, 'fs_test_fixture.js'));
        assert.deepEqual(s, d);

        s = fs.readFile(path.join(ROOT, 'fs_test_fixture.js'), "utf8");
        assert.deepEqual(s, d.toString());

        s = fs.readFile(path.join(ROOT, 'fs_test_fixture.js'), {
            encoding: "utf8"
        });
        assert.deepEqual(s, d.toString());

        f.close();
    });

    it("readFile/writeFile/appendFile with a FileHandle", () => {
        var target = path.join(ROOT, 'fs_test.fd' + vmid + '.txt');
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
        var target = path.join(ROOT, 'fs_test_fixture.js');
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
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));

        var s = fs.readTextFile(path.join(ROOT, 'fs_test_fixture.js'));
        assert.equal(s, f.read(f.size()).toString());

        f.close();
    });

    it("openTextStream", () => {
        var f = fs.openTextStream(path.join(ROOT, 'fs_test_fixture.js'));
        f.EOL = '\n';

        var a = fs.readTextFile(path.join(ROOT, 'fs_test_fixture.js')).replace(/\r/g, "").split("\n");
        var b = f.readLines();
        assert.deepEqual(a, b);

        f.close();
    });

    it("tell", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        var st = fs.stat(path.join(ROOT, 'fs_test_fixture.js'));

        f.read(f.size());

        assert.equal(st.size, f.tell());
        f.rewind();
        assert.equal(0, f.tell());

        f.close();
    });

    it("seek", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        f.seek(f.size() + 10, fs.SEEK_SET);
        assert.equal(f.tell(), f.size() + 10);
        f.seek(10, fs.SEEK_SET);
        var b = f.read(f.size());
        assert.equal(f.size() - 10, b.length);
        f.close();
    });

    it("seek 64 bits", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        f.seek(f.size() + 8589934592, fs.SEEK_SET);
        assert.equal(f.tell(), f.size() + 8589934592);
        f.close();
    });

    it("copyTo", () => {
        var f = fs.openFile(path.join(ROOT, 'fs_test_fixture.js'));
        var f1 = fs.openFile(path.join(ROOT, 'fs_test.js.bak' + vmid), 'w');

        var s = f.copyTo(f1, 100);
        assert.equal(s, 100);
        assert.equal(f1.size(), 100);
        f.copyTo(f1);
        assert.equal(f1.size(), f.size());

        f.close();
        f1.close();

        fs.unlink(path.join(ROOT, 'fs_test.js.bak' + vmid));
    });

    it("zip folder", () => {
        function save_zip(n) {
            var zipfile = zip.open(path.join(ROOT, 'unzip_test.zip'), "w");
            zipfile.write(new Buffer('test ' + n), 'test.txt');
            zipfile.write(new Buffer(`module.exports = "fibjs-test-require-${n}"`), 'test.js');
            zipfile.close();
        }

        function test_zip(n, first_test_n = n) {
            assert.equal(fs.readTextFile(path.join(ROOT, "unzip_test.zip$", "test.txt")),
                "test " + n);
            assert.equal(require(path.join(ROOT, 'unzip_test.zip$/test.js')), `fibjs-test-require-${first_test_n}`)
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
        var archive = path.join(ROOT, 'unzip_test_miss.zip' + vmid);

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

});
