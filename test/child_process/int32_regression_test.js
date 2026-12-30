// Regression tests for the int32 size/offset audit (child_process).
var { describe, it } = require('node:test');
var assert = require('assert');

var child_process = require('child_process');

describe('child_process int32 regression', () => {
    it('rejects huge sparse args and stdio arrays before scanning them', () => {
        // Just over the 65536-entry limit: the pre-fix build accepted these.
        assert.throws(() => child_process.spawnSync(process.execPath, new Array(70000)),
            { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
        assert.throws(() => child_process.spawnSync(process.execPath, [], { stdio: new Array(70000) }),
            { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });

        // Far over INT32_MAX: the pre-fix build scanned these sparse arrays.
        assert.throws(() => child_process.spawnSync(process.execPath, new Array(0x7fffffff)),
            { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
        assert.throws(() => child_process.spawnSync(process.execPath, [], { stdio: new Array(0x7fffffff) }),
            { name: 'RangeError', code: 'ERR_OUT_OF_RANGE' });
    });
});
