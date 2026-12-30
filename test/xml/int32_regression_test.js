// Regression tests for the int32 size/offset audit (XML negative lengths).
var { describe, it } = require('node:test');
var assert = require('assert');

var xml = require('xml');

describe('xml int32 regression', () => {
    it('rejects negative substringData and mutation lengths', () => {
        var doc = xml.parse('<root><a>hello</a></root>', 'text/xml');
        var node = doc.getElementsByTagName('a')[0].firstChild;

        assert.throws(() => node.substringData(-1, 1), { name: 'RangeError' });
        assert.throws(() => node.substringData(0, -1), { name: 'RangeError' });
        assert.throws(() => node.deleteData(-1, 1), { name: 'RangeError' });
        assert.throws(() => node.deleteData(0, -1), { name: 'RangeError' });
        assert.throws(() => node.replaceData(-1, 1, 'x'), { name: 'RangeError' });
        assert.throws(() => node.insertData(-1, 'x'), { name: 'RangeError' });
    });
});
