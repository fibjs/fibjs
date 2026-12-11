'use strict';

// Scratch space for every test that needs to write something.
//
// The root lives in the project's own ignored temp tree
// (<repo>/temp/test) rather than os.tmpdir():
//
//   * Windows has no /tmp, and a hard-coded path silently means
//     "C:\\tmp\\..." which usually does not exist;
//   * the tests here rely on symlink/hardlink/rename/cp semantics, so the
//     scratch tree has to be on the same filesystem as the fixtures (the
//     opt_tools installer links local packages, the fs suite links to its
//     fixtures);
//   * os.tmpdir() is not guaranteed to exist on every target the suite runs
//     on (the Android CI image reports /data/local/tmp before it is created).
//
// Each test process gets its own run directory, removed on exit. A killed
// process cannot run its exit hook, so install({ sweep: true }) also removes
// run directories left by earlier crashed runs.

var fs = require('fs');
var path = require('path');

var REPO_ROOT = path.resolve(__dirname, '..', '..');
var TEMP_BASE = process.env.FIBJS_TEST_TMP
    ? path.resolve(process.env.FIBJS_TEST_TMP)
    : path.join(REPO_ROOT, 'temp', 'test');

var MARKER = '.owner';
var MAGIC = 'fibjs-test-root-v1';
var KEEP = !!process.env.FIBJS_TEST_TMP_KEEP;
var RUN_ID = 'r-' + process.pid + '-' + Date.now().toString(36) + '-' + random(4);
var RUN_ROOT = path.join(TEMP_BASE, RUN_ID);

var installed = false;
var swept = false;
var rootReady = false;
var leftovers = [];

function random(n) {
    var alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var out = '';

    while (out.length < n)
        out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));

    return out;
}

function sanitize(name) {
    var text = String(name === undefined || name === null ? 'tmp' : name);

    text = text.replace(/[^A-Za-z0-9._-]/g, '_').replace(/-+$/, '').slice(0, 40);

    return text || 'tmp';
}

function sleep(ms) {
    try {
        if (typeof coroutine !== 'undefined' && coroutine && coroutine.sleep)
            coroutine.sleep(ms);
        else
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    } catch (e) {
        // A platform without Atomics still gets the retry; it just spins
        // between attempts instead of sleeping.
    }
}

function collectGarbage() {
    try {
        if (typeof gc === 'function')
            gc();
    } catch (e) {
        // gc() is an optional runtime function.
    }
}

function exists(target) {
    try {
        return fs.existsSync(target);
    } catch (e) {
        return false;
    }
}

function ensureBase() {
    fs.mkdirSync(TEMP_BASE, { recursive: true });
    return TEMP_BASE;
}

function writeMarker() {
    try {
        fs.writeFileSync(path.join(RUN_ROOT, MARKER), JSON.stringify({
            magic: MAGIC,
            pid: process.pid,
            time: Date.now(),
            platform: process.platform
        }));
    } catch (e) {
        // A missing marker only means sweep() falls back to the directory
        // mtime; it must not fail the test that happens to create the root.
    }
}

function root() {
    if (!rootReady) {
        ensureBase();
        fs.mkdirSync(RUN_ROOT, { recursive: true });
        writeMarker();
        rootReady = true;
    }

    return RUN_ROOT;
}

function base() {
    return ensureBase();
}

function dir(prefix) {
    return fs.mkdtempSync(path.join(root(), sanitize(prefix)) + '-');
}

function fullPath(name) {
    return path.join(root(), name);
}

function file(prefix, content) {
    var target = path.join(root(), sanitize(prefix) + '-' + random(8));

    if (content !== undefined)
        fs.writeFileSync(target, content);

    return target;
}

// Remove a file or directory tree. Every removal goes through rmSync so a
// symbolic link is removed as a link; a hand-written stat()/rmdir() walk would
// follow the link and delete the target's contents.
function remove(target) {
    if (!target)
        return true;

    var attempt;

    for (attempt = 0; attempt < 20; attempt++) {
        try {
            fs.rmSync(target, { recursive: true, force: true });
            return true;
        } catch (err) {
            var code = err && err.code;

            // Windows releases file and directory handles asynchronously
            // (a watcher, a worker, a closed stream), and antivirus scanners
            // can briefly hold a new file. Drain the handles with a GC and
            // try again. Any other error is a real cleanup failure.
            if (code !== 'EBUSY' && code !== 'EPERM' && code !== 'EACCES'
                && code !== 'ENOTEMPTY' && code !== 'EEXIST') {
                leftovers.push(target + ': ' + (err && err.message || err));
                return false;
            }

            collectGarbage();
            sleep(Math.min(20 * (attempt + 1), 200));
        }
    }

    try {
        fs.rmSync(target, { recursive: true, force: true });
        return true;
    } catch (err) {
        leftovers.push(target + ': ' + (err && err.message || err));
        return false;
    }
}

function copyDir(src, dest) {
    dest = dest || dir('copy-');
    fs.mkdirSync(dest, { recursive: true });

    fs.readdirSync(src).forEach(function (name) {
        var from = path.join(src, name);
        var to = path.join(dest, name);
        var stat = fs.lstatSync(from);

        if (stat.isSymbolicLink()) {
            var target = path.resolve(path.dirname(from), fs.readlinkSync(from));

            if (process.platform === 'win32')
                fs.symlinkSync(target, to, 'junction');
            else
                fs.symlinkSync(target, to);

            return;
        }

        if (stat.isDirectory())
            copyDir(from, to);
        else
            fs.writeFileSync(to, fs.readFileSync(from));
    });

    return dest;
}

function runLeftovers() {
    return leftovers.slice();
}

function cleanup() {
    if (KEEP) {
        if (rootReady)
            console.error('[test-tmp] keeping ' + RUN_ROOT + ' (FIBJS_TEST_TMP_KEEP is set)');
        return leftovers.slice();
    }

    if (rootReady || exists(RUN_ROOT)) {
        // Remove the run root even when rootReady no longer describes it (a
        // second module instance in the same process, or an earlier cleanup,
        // can leave the flag out of sync).  Leaving it here would make
        // temp_guard_test report a directory this process owns.
        remove(RUN_ROOT);
        rootReady = false;
    }

    // Remove the base as well when this was its only run, but never recurse
    // into a concurrent run's directory.
    try {
        if (exists(TEMP_BASE) && fs.readdirSync(TEMP_BASE).length === 0)
            fs.rmdirSync(TEMP_BASE);
    } catch (e) {
        // Another run is using the base, or the platform refuses to remove
        // an empty directory; either way it is not a leak of this run.
    }

    return leftovers.slice();
}

function snapshot() {
    try {
        return fs.readdirSync(TEMP_BASE).sort();
    } catch (e) {
        return [];
    }
}

function pidAlive(pid) {
    if (!pid || typeof process.kill !== 'function')
        return true;

    try {
        process.kill(pid, 0);
        return true;
    } catch (err) {
        // EPERM means the process exists and belongs to someone else; on
        // Windows a live process can also surface as an unknown error.
        if (err && err.code === 'EPERM')
            return true;

        return !(err && err.code === 'ESRCH');
    }
}

function markerOf(dirPath) {
    try {
        var data = JSON.parse(fs.readFileSync(path.join(dirPath, MARKER), 'utf8'));

        if (data && data.magic === MAGIC)
            return data;
    } catch (e) {
        // A directory without a readable marker may predate this helper or
        // be in the middle of being created; mtime decides below.
    }

    return null;
}

function sweepStale(maxAgeMs) {
    if (KEEP || !exists(TEMP_BASE))
        return;

    maxAgeMs = maxAgeMs || 12 * 60 * 60 * 1000;

    var now = Date.now();
    var entries;

    try {
        entries = fs.readdirSync(TEMP_BASE);
    } catch (e) {
        return;
    }

    entries.forEach(function (name) {
        if (name === RUN_ID || name.charAt(0) !== 'r' || name.charAt(1) !== '-')
            return;

        var target = path.join(TEMP_BASE, name);
        var stat;

        try {
            stat = fs.statSync(target);

            if (!stat.isDirectory())
                return;
        } catch (e) {
            return;
        }

        var marker = markerOf(target);
        var old = now - stat.mtimeMs > maxAgeMs;

        if (marker && marker.pid && pidAlive(marker.pid))
            return;

        // A dead owner is safe to collect immediately; without a marker only
        // an old directory is touched, so a live concurrent run is not raced.
        if (marker || old)
            remove(target);
    });
}

function install(options) {
    if (!installed) {
        installed = true;

        process.on('exit', function () {
            var left = cleanup();

            if (left.length)
                console.error('[test-tmp] cleanup left ' + left.length + ' path(s):\n  ' +
                    left.join('\n  '));
        });
    }

    if (options && options.sweep && !swept) {
        swept = true;
        sweepStale(options.maxAgeMs);
    }
}

module.exports = {
    // The project root is useful to tests that need to rebuild a path that
    // used to be relative to the repository.
    REPO_ROOT: REPO_ROOT,
    base: base,
    root: root,
    dir: dir,
    path: fullPath,
    file: file,
    remove: remove,
    copyDir: copyDir,
    cleanup: cleanup,
    leftovers: runLeftovers,
    sweepStale: sweepStale,
    snapshot: snapshot,
    install: install
};

// Every test file that requires the helper (including a single-file
// `fibjs --test test/<suite>/...` run, which never loads test/main.js) gets
// the exit hook. Creating the run root stays lazy.
install();
