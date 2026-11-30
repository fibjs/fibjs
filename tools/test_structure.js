// Structure audit for the suites registered by test/main.js.
//
// This is intentionally static: it measures the files that actually run, not
// every helper or fixture under test/. Use it before/after a split:
//
//   node tools/test_structure.js
//   node tools/test_structure.js --check
//
// Exceptions live in test/structure_exceptions.json. An exception records why
// a file is allowed to exceed the budget; it is not a replacement for a split.

const fs = require('fs');
const path = require('path');
const registry = require('./test_registry');

const DEFAULT_MAX_LINES = 1500;
const DEFAULT_MAX_TESTS = 150;
const EXCEPTIONS = path.join(registry.TEST_ROOT, 'structure_exceptions.json');

function loadExceptions() {
    if (!fs.existsSync(EXCEPTIONS))
        return {};
    const data = JSON.parse(fs.readFileSync(EXCEPTIONS, 'utf8'));
    return data.files || {};
}

function measure(file) {
    const text = fs.readFileSync(file, 'utf8');
    const root = text.match(/^describe\s*\(\s*(['"])(.*?)\1/m);
    return {
        file: registry.relative(file),
        lines: text.split('\n').length,
        tests: (text.match(/\bit\s*\(/g) || []).length,
        root: root ? root[2] : null
    };
}

function main() {
    const check = process.argv.indexOf('--check') >= 0;
    const exceptions = loadExceptions();
    const result = registry.collectRegistered();
    const rows = [...result.suites]
        .filter((file) => fs.existsSync(file))
        .map(measure)
        .sort((a, b) => b.lines - a.lines || b.tests - a.tests);

    const violations = [];
    const excepted = [];

    console.log('lines  tests  root describe                         file');
    console.log('-----  -----  ------------------------------------  ----');
    for (const row of rows) {
        const exception = exceptions[row.file] || {};
        const maxLines = exception.maxLines || DEFAULT_MAX_LINES;
        const maxTests = exception.maxTests || DEFAULT_MAX_TESTS;
        const over = row.lines > maxLines || row.tests > maxTests;
        if (over && exception.reason)
            excepted.push(row);
        else if (over)
            violations.push(row);

        const root = row.root || '(missing)';
        console.log(
            String(row.lines).padStart(5) + '  ' +
            String(row.tests).padStart(5) + '  ' +
            root.padEnd(34).slice(0, 34) + '  ' +
            row.file
        );
    }

    console.log('');
    console.log('registered suites: ' + rows.length);
    console.log('over ' + DEFAULT_MAX_LINES + ' lines or ' + DEFAULT_MAX_TESTS + ' tests: ' +
        (violations.length + excepted.length));
    if (excepted.length)
        console.log('excepted: ' + excepted.map((row) => row.file + ' (' + (exceptions[row.file].reason || '') + ')').join(', '));

    if (violations.length) {
        console.log('');
        console.log('violations:');
        violations.forEach((row) => {
            console.log('  ' + row.file + ' (' + row.lines + ' lines, ' + row.tests + ' tests)');
        });
    }

    if (check && violations.length)
        process.exitCode = 1;
}

main();
