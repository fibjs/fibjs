// Static registry for the test tree.
//
// The runner entry is test/main.js. It may load directory indexes, and the
// indexes load the actual suites with run(__dirname + "/..."). This module
// follows that graph without executing it, so tests and tooling can verify
// that no suite silently disappears from the registration list.

const fs = require('fs');
const path = require('path');

const TEST_ROOT = path.resolve(__dirname, '..', 'test');
const MAIN = path.join(TEST_ROOT, 'main.js');

// Files ending in _test.js that are fixtures or subprocess scripts rather
// than suites. New entries should be rare: prefer renaming the fixture.
const ALLOWLIST = [
    /^_helpers\//,
    /^tty\/fixtures\//,
    /^module\/fixtures\//,
    /^accept_test\.js$/,
    /^style_test\.js$/,
    /^v8_seed_test\.js$/,
    /^_subprocess_check\//,
    /^manual\//,
    /^perf\//,
    /^[^/]+_files\//,
    /^fixtures\//,
    /^crypto_case\//,
    /^(?:cert|req|bbs)_files\//
];

function relative(file) {
    return path.relative(TEST_ROOT, file).split(path.sep).join('/');
}

function stripComments(text) {
    return text
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

// Returns absolute paths passed to run() in a file.
function readRunTargets(file) {
    const text = stripComments(fs.readFileSync(file, 'utf8'));
    const dir = path.dirname(file);
    const targets = [];

    // run("./suite_test.js") in main.js and the indexes.
    for (const match of text.matchAll(/\brun\s*\(\s*(["'])([^"']+)\1\s*\)/g))
        targets.push(path.resolve(dir, match[2]));

    // run(__dirname + "/suite_test.js") in directory indexes.
    for (const match of text.matchAll(/\brun\s*\(\s*__dirname\s*\+\s*(["'])\/([^"']+)\1\s*\)/g))
        targets.push(path.resolve(dir, match[2]));

    return targets;
}

// Walk the run() graph starting at main.js. Directory indexes are followed;
// every other target is a suite.
function collectRegistered(entry) {
    entry = entry || MAIN;
    const suites = new Set();
    const indexes = new Set();
    const duplicates = [];
    const missing = [];
    const stack = [entry];
    const visited = new Set();

    while (stack.length) {
        const file = stack.pop();
        if (visited.has(file))
            continue;
        visited.add(file);

        if (!fs.existsSync(file)) {
            missing.push(relative(file));
            continue;
        }

        for (const target of readRunTargets(file)) {
            if (path.basename(target) === 'index.js') {
                indexes.add(target);
                stack.push(target);
                continue;
            }

            if (suites.has(target))
                duplicates.push(relative(target));
            else
                suites.add(target);
        }
    }

    return { suites, indexes, duplicates, missing };
}

function walk(dir, out) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules')
            continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory())
            walk(full, out);
        else if (entry.isFile() && entry.name.endsWith('_test.js'))
            out.push(full);
    }
}

function discoverSuites() {
    const out = [];
    walk(TEST_ROOT, out);
    return out.sort();
}

function isAllowlisted(file) {
    const rel = relative(file);
    return ALLOWLIST.some((re) => re.test(rel));
}

function unregistered() {
    const registered = collectRegistered();
    return discoverSuites().filter((file) =>
        !registered.suites.has(file) && !isAllowlisted(file));
}

module.exports = {
    TEST_ROOT,
    MAIN,
    ALLOWLIST,
    relative,
    stripComments,
    readRunTargets,
    collectRegistered,
    discoverSuites,
    isAllowlisted,
    unregistered
};

if (require.main === module) {
    const registered = collectRegistered();
    const list = unregistered();
    console.log(`registered suites: ${registered.suites.size}`);
    console.log(`indexes: ${registered.indexes.size}`);
    console.log(`unregistered suites: ${list.length}`);
    list.forEach((file) => console.log(relative(file)));
    if (registered.missing.length || registered.duplicates.length || list.length)
        process.exitCode = 1;
}
