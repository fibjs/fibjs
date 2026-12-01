var { describe, it } = require('node:test');
var assert = require('assert');

var tmp = require('../_helpers/tmp');
var residue = require('../_helpers/residue');

// Registered at the very end of test/main.js. Everything before it has run,
// so this is the last chance to report a suite that forgot to clean up.
describe('test tree cleanliness', () => {
    it('removes the per-run temp directory', () => {
        if (process.env.FIBJS_TEST_TMP_KEEP)
            return;

        var baseline = global.__fibjs_test_tmp_baseline || [];
        var leftovers = tmp.cleanup();

        assert.deepStrictEqual(leftovers, [],
            'temp cleanup failed:\n  ' + leftovers.join('\n  '));

        var extra = tmp.snapshot().filter(function (name) {
            return baseline.indexOf(name) < 0;
        });

        assert.deepStrictEqual(extra, [],
            'directories left in ' + tmp.base() + ':\n  ' + extra.join('\n  '));
    });

    it('leaves no generated files in the source tree', () => {
        var baseline = global.__fibjs_test_residue_baseline || [];
        var extra = residue.scan().filter(function (file) {
            return baseline.indexOf(file) < 0;
        });

        assert.deepStrictEqual(extra, [],
            'test run left files in the source tree:\n  ' + extra.join('\n  '));
    });
});
