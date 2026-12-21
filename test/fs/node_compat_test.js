// Node.js fs compatibility surface.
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
var ROOT = tmp.copyDir(__dirname, tmp.dir('fs-node-'));
var homedir = tmp.dir('fs-node-home-');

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

describe('node compat', () => {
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
                var notdir = path.join(ROOT, 'fs_test_fixture.js', 'child');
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
                assert.throws(() => fs.openSync(path.join(ROOT, 'fs_test_fixture.js'), 'zz'));
            });

            it("rejects 'x' (Node requires 'wx')", () => {
                assert.throws(() => fs.openSync(path.join(ROOT, 'fs_test_fixture.js'), 'x'));
            });

            it("rejects 'wr' (Node requires 'w+' or 'r+')", () => {
                assert.throws(() => fs.openSync(path.join(ROOT, 'fs_test_fixture.js'), 'wr'));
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
                    w.on('open', () => w.end('x'));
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

            it("builds a readable stream that an instanceof check accepts", async () => {
                var stm = new fs.ReadStream(rsFile);

                try {
                    assert.ok(stm instanceof fs.ReadStream);
                    assert.ok(stm instanceof require('stream').Readable);
                    await new Promise((resolve, reject) => {
                        stm.on('open', resolve);
                        stm.on('error', reject);
                    });
                    assert.equal(stm.readAll().toString(), 'hello world');
                } finally {
                    await stm.close();
                }
            });

            it("returns the same class the factory returns", async () => {
                var a = new fs.ReadStream(rsFile);
                var b = fs.createReadStream(rsFile);

                try {
                    assert.equal(a.constructor, b.constructor);
                    assert.ok(b instanceof fs.ReadStream);
                    await new Promise((resolve, reject) => {
                        b.on('open', resolve);
                        b.on('error', reject);
                    });
                } finally {
                    await b.close();
                    await a.close();
                }
            });

            it("starts reading at the given offset", async () => {
                var stm = new fs.ReadStream(rsFile, { start: 6 });

                try {
                    await new Promise((resolve, reject) => {
                        stm.on('open', resolve);
                        stm.on('error', reject);
                    });
                    assert.equal(stm.readAll().toString(), 'world');
                } finally {
                    await stm.close();
                }
            });

            it("honours the flags option", async () => {
                var out = path.join(rsBase, 'written.txt');

                var w = new fs.WriteStream(out, { flags: 'w' });
                w.write(Buffer.from('via write stream'));
                await new Promise((resolve, reject) => {
                    w.on('error', reject);
                    w.on('close', resolve);
                    w.end();
                });

                try {
                    assert.equal(fs.readFileSync(out).toString(), 'via write stream');
                } finally {
                    if (fs.exists(out))
                        fs.unlink(out);
                }
            });

            it("defaults to reading, so writing on it fails", async () => {
                var stm = new fs.ReadStream(rsFile);

                try {
                    assert.throws(() => stm.write(Buffer.from('x')));
                } finally {
                    await stm.close();
                }
            });

            it("emits ENOENT asynchronously for a missing file", async () => {
                var stm;
                assert.doesNotThrow(() => {
                    stm = new fs.ReadStream(path.join(rsBase, 'no-such-file'));
                });

                var err = await new Promise((resolve) => {
                    stm.on('error', resolve);
                });
                assert.equal(err.code, 'ENOENT');
                await new Promise((resolve) => {
                    if (stm.closed)
                        resolve();
                    else
                        stm.on('close', resolve);
                });
            });

            it("supports the end option like createReadStream", async () => {
                var fromClass = new fs.ReadStream(rsFile, { start: 0, end: 4 });
                try {
                    await new Promise((resolve, reject) => {
                        fromClass.on('open', resolve);
                        fromClass.on('error', reject);
                    });
                    assert.equal(fromClass.start, 0);
                    assert.equal(fromClass.end, 4);
                    assert.equal(fromClass.readAll().toString(), 'hello');
                } finally {
                    await fromClass.close();
                }

                // readAll() stops at the end of the range but leaves the
                // descriptor open, and Windows then refuses to remove the
                // directory in the after hook (EBUSY): close it here.
                var bounded = fs.createReadStream(rsFile, { start: 0, end: 4 });
                try {
                    await new Promise((resolve, reject) => {
                        bounded.on('open', resolve);
                        bounded.on('error', reject);
                    });
                    assert.equal(bounded.readAll().toString(), 'hello');
                } finally {
                    await bounded.close();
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

            it("creates the file it writes to", async () => {
                // Node's WriteStream defaults to flags 'w'; the native
                // constructor defaults to 'r', which cannot create a file.
                try {
                    fs.unlink(wsFile);
                } catch (e) {}

                var out = new fs.WriteStream(wsFile);
                out.write(Buffer.from('hello'));
                await new Promise((resolve, reject) => {
                    out.on('error', reject);
                    out.on('close', resolve);
                    out.end();
                });

                assert.equal(fs.readTextFile(wsFile), 'hello');
            });

            it("keeps an explicit flags value", async () => {
                fs.writeTextFile(wsFile, 'abc');

                var out = new fs.WriteStream(wsFile, { flags: 'a' });
                out.write(Buffer.from('!'));
                await new Promise((resolve, reject) => {
                    out.on('error', reject);
                    out.on('close', resolve);
                    out.end();
                });

                assert.equal(fs.readTextFile(wsFile), 'abc!');
            });

            it("is a distinct name but the same stream family", async () => {
                // ReadStream and WriteStream are separate Node.js stream
                // subclasses over the same native file stream implementation.
                assert.notStrictEqual(fs.WriteStream, fs.ReadStream);

                var out = new fs.WriteStream(wsFile, { flags: 'a' });
                assert.ok(out instanceof fs.WriteStream);
                assert.ok(out instanceof require('stream').Writable);
                assert.ok(!(out instanceof fs.ReadStream));
                await out.close();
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
                // the typed String|Number union rejects NaN before the range
                // check (Node reports ERR_OUT_OF_RANGE for NaN; the union has
                // no number the call site could see)
                assert.throws(() => fs.chmodSync(f, NaN),
                    { name: 'TypeError', code: 'ERR_INVALID_ARG_TYPE' });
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
