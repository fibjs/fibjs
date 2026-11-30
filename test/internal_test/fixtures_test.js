// Guards fixture locality. A suite registered from test/<group>/index.js may
// only read files under test/<group>/ (plus the shared test/_helpers/ code).
// This catches a split that leaves a `../old_fixture` path behind, and a root
// suite that reaches into a group directory.

var { describe, it } = require('node:test');
var assert = require('assert');

var fixtures = require('../../tools/test_fixtures');

describe('test fixtures', () => {
    it('keeps fixture access inside the suite group', () => {
        var result = fixtures.audit();
        var violations = result.violations.map(fixtures.formatViolation);

        assert.deepStrictEqual(result.errors, [],
            'fixture exception configuration:\n' + result.errors.join('\n'));
        assert.deepStrictEqual(violations, [],
            'fixture access outside the suite group:\n' + violations.join('\n'));
    });
});
