'use strict';

// Finds files a test run is known to have created inside the source tree.
//
// The primary fix is to keep test scratch under temp/test (see tmp.js); this
// scanner is the guard against a suite that slips back into writing next to a
// fixture. It is intentionally pattern-based: scanning every tracked fixture
// would make the check depend on the checkout, and a generic "untracked file"
// scan would flag build products and editors' files.

var fs = require('fs');
var path = require('path');

var TEST_ROOT = path.resolve(__dirname, '..');
var REPO_ROOT = path.resolve(TEST_ROOT, '..');

var SKIP_DIRS = [
    'test/_helpers/fib-inject/addon'
];

function relative(target) {
    return path.relative(REPO_ROOT, target).split(path.sep).join('/');
}

function skipDir(fullPath) {
    var rel = relative(fullPath);

    if (path.basename(fullPath) === 'node_modules')
        return true;

    for (var i = 0; i < SKIP_DIRS.length; i++) {
        if (rel === SKIP_DIRS[i] || rel.indexOf(SKIP_DIRS[i] + '/') === 0)
            return true;
    }

    return false;
}

function isGeneratedName(name) {
    return /^test\.db/.test(name)
        || /^testdb/.test(name)
        || /^test_dir/.test(name)
        || /^test1_dir/.test(name)
        || /^test2_dir/.test(name)
        || /^unzip_test\.zip/.test(name)
        || /^unzip_test\.js\.extract/.test(name)
        || /^unzip_test_lookup/.test(name)
        || /^unzip_test_longname/.test(name)
        || /^unzip_test_emptyentry/.test(name)
        || /^test0000/.test(name)
        || /\.heapsnapshot/.test(name)
        || /^vec_test\.db/.test(name)
        || /^fs_test\.js\./.test(name)
        || /^fs_test_fixture\.js\d+$/.test(name)
        || /^__test_ns_mod\.mjs$/.test(name)
        || /^jsc_test_?.*\.jsc$/.test(name)
        || /^realpath_test_/.test(name)
        || /^dirtestsymlink$/.test(name)
        || /^dirtest$/.test(name)
        || /^buffered_write_test/.test(name)
        || /^_test_close_buf/.test(name);
}

function isGeneratedPath(fullPath, name) {
    var rel = relative(fullPath);

    if (rel.indexOf('test/opt_tools/tmp/') === 0)
        return true;

    if (rel.indexOf('test/http/http_files/range_test/') === 0 && /\.mp4$/.test(name))
        return true;

    if (rel.indexOf('test/fs/fswatch_files/') === 0)
        return true;

    if (rel.indexOf('test/fs/fs_watchfile_output/') === 0)
        return true;

    if (rel.indexOf('test/fs/fs_files/') === 0 && /^dir\d+$/.test(name))
        return true;

    if (rel === 'test/module/fixtures/p6_1')
        return true;

    return isGeneratedName(name);
}

function scan() {
    var found = [];

    (function walk(dirPath) {
        var entries;

        try {
            entries = fs.readdirSync(dirPath, { withFileTypes: true });
        } catch (e) {
            return;
        }

        entries.forEach(function (entry) {
            var full = path.join(dirPath, entry.name);

            if (entry.isDirectory()) {
                if (skipDir(full))
                    return;

                walk(full);
                return;
            }

            if (isGeneratedPath(full, entry.name))
                found.push(relative(full));
        });
    })(TEST_ROOT);

    return found.sort();
}

module.exports = {
    TEST_ROOT: TEST_ROOT,
    REPO_ROOT: REPO_ROOT,
    relative: relative,
    scan: scan
};
