// Guards the registration graph. The runner does not discover files by
// directory, so a suite that is not reachable from main.js simply never runs.
// This test follows the run() calls in main.js and the directory indexes and
// compares the result with the files on disk.

var { describe, it } = require('node:test');
var assert = require('assert');
var fs = require('fs');

var registry = require('../../tools/test_registry');

function formatList(files) {
    return files.map(registry.relative).join('\n');
}

describe('test registration', () => {
    it('registers every suite exactly once', () => {
        var result = registry.collectRegistered();

        assert.deepStrictEqual(result.missing,
            [], 'registered paths that do not exist:\n' + formatList(result.missing));
        assert.deepStrictEqual(result.duplicates,
            [], 'suites registered more than once:\n' + formatList(result.duplicates));

        var missing = registry.unregistered();
        assert.deepStrictEqual(missing,
            [], 'suites on disk that main.js/index.js never register:\n' + formatList(missing));
    });

    it('does not register a suite through require()', () => {
        var offenders = [];

        registry.discoverSuites().forEach(function (file) {
            if (registry.isAllowlisted(file))
                return;

            var text = fs.readFileSync(file, 'utf8');
            if (/require\s*\(\s*['"][^'"]*_test\.js['"]\s*\)/.test(text))
                offenders.push(registry.relative(file));
        });

        assert.deepStrictEqual(offenders, [],
            'use run() from an index instead of requiring suite files:\n' + offenders.join('\n'));
    });
});
