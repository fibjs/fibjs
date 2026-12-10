// Map value conversion is lenient by design: the map itself is the plain-object
// form, and each value keeps its own converter. These cases pin the conversions
// that are observable from JS: HeaderMap accepts Date/Number/array/Buffer
// values, KVMap accepts Buffer/string values, and a value that no alternative
// accepts rejects the whole map.
var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http = require('http');
var db = require('db');
var os = require('os');
var fs = require('fs');
var path = require('path');

describe('map value conversion', () => {
    describe('HeaderMap', () => {
        it('accepts a Date value', () => {
            var headers = new http.Headers({ 'x-date': new Date(0) });
            assert.equal(headers.get('x-date'), new Date(0).toISOString());
        });

        it('accepts a Number value', () => {
            var headers = new http.Headers({ 'x-number': 42 });
            assert.equal(headers.get('x-number'), '42');
        });

        it('accepts an array value', () => {
            var headers = new http.Headers({ 'x-list': ['a', 'b'] });
            assert.deepEqual(headers.all('x-list'), ['a', 'b']);
        });

        it('converts a Buffer value', () => {
            var headers = new http.Headers({ 'x-buffer': new Buffer('abc') });
            assert.equal(headers.get('x-buffer'), 'abc');
        });

        it('rejects a plain object value', () => {
            assert.throws(() => {
                new http.Headers({ 'x-object': { a: 1 } });
            }, (err) => {
                assert.equal(err.name, 'TypeError');
                return true;
            });
        });
    });

    describe('KVMap', () => {
        var dir;
        var conn;

        before(() => {
            dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-kvmap-'));
            conn = db.openLevelDB(path.join(dir, 'db'));
        });

        after(() => {
            conn.close();
            fs.rm(dir, { recursive: true, force: true });
        });

        it('accepts Buffer and string values', () => {
            conn.mset({
                'buffer-key': new Buffer('buffer-value'),
                'string-key': 'string-value'
            });

            assert.equal(conn.get('buffer-key').toString(), 'buffer-value');
            assert.equal(conn.get('string-key').toString(), 'string-value');
        });

        it('rejects a plain object value', () => {
            assert.throws(() => {
                conn.mset({ 'object-key': { a: 1 } });
            }, (err) => {
                assert.equal(err.name, 'TypeError');
                assert.equal(err.code, 'ERR_INVALID_ARG_TYPE');
                return true;
            });
        });
    });
});
