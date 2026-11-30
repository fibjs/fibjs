// The url parameter unions.
const { describe, it, todo } = require('node:test');
const assert = require('node:assert');

const isWindows = process.platform === 'win32';
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

var url = require('url');


// The URL parameter unions (UrlObject|String|Object) of the URL constructor,
// url.format and url.fileURLToPath.
describe('the url parameter unions', () => {
    var path_ = require('path');

    it('accepts a UrlObject, a string and a components object', () => {
        assert.equal(new URL('/a', 'https://x/').href, 'https://x/a');
        assert.equal(new URL('/a', new URL('https://x/')).href, 'https://x/a');
        assert.equal(new URL('/a', { protocol: 'https:', hostname: 'x' }).href, 'https://x/a');

        // the module-level class is the same union
        assert.equal(new url.URL('/a', new url.URL('https://x/')).href, 'https://x/a');
        assert.equal(new url.URL('/a', { protocol: 'https:', hostname: 'x' }).href, 'https://x/a');
        assert.equal(new url.URL('https://x/a').href, 'https://x/a');

        assert.equal(url.format('https://x/a?b=1#c', { fragment: false }), 'https://x/a?b=1#c');
        assert.equal(url.format({ protocol: 'https:', hostname: 'x' }), 'https://x/');
        assert.equal(url.format(new URL('https://x/a')), 'https://x/a');

        // the path has to be one the platform can read: Windows needs the
        // drive letter
        const file_url = isWindows ? 'file:///C:/tmp/x' : 'file:///tmp/x';
        const file_path = isWindows ? 'C:\\tmp\\x' : path_.normalize('/tmp/x');

        assert.equal(url.fileURLToPath(file_url), file_path);
        assert.equal(url.fileURLToPath(new URL(file_url)), file_path);
        assert.equal(url.fileURLToPath({ protocol: 'file:', pathname: isWindows ? '/C:/tmp/x' : '/tmp/x' }), file_path);

        assert.throws(() => url.fileURLToPath(123));
    });
});
