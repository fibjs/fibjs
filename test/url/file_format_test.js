// URL file paths and the legacy/WHATWG format conversion.
const { describe, it, todo } = require('node:test');
const assert = require('node:assert');

const isWindows = process.platform === 'win32';
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

var url = require('url');


describe("file format", () => {
    it("domain to ascii", () => {
        const domainWithASCII = [
            ['ıíd', 'xn--d-iga7r'],
            ['يٴ', 'xn--mhb8f'],
            ['www.ϧƽəʐ.com', 'www.xn--cja62apfr6c.com'],
            ['новини.com', 'xn--b1amarcd.com'],
            ['名がドメイン.com', 'xn--v8jxj3d1dzdz08w.com'],
            ['افغانستا.icom.museum', 'xn--mgbaal8b0b9b2b.icom.museum'],
            ['الجزائر.icom.fake', 'xn--lgbbat1ad8j.icom.fake'],
            ['भारत.org', 'xn--h2brj9c.org'],
        ];

        domainWithASCII.forEach((pair) => {
            const domain = pair[0];
            const ascii = pair[1];
            const domainConvertedToASCII = url.domainToASCII(domain);
            assert.strictEqual(domainConvertedToASCII, ascii);
            const asciiConvertedToUnicode = url.domainToUnicode(ascii);
            assert.strictEqual(asciiConvertedToUnicode, domain);
        });
    });

    describe('file url', () => {
        it("file url to path", () => {
            function testInvalidArgs(...args) {
                for (const arg of args) {
                    // Node-aligned code (message keeps fibjs' own wording)
                    assert.throws(() => url.fileURLToPath(arg), { name: 'TypeError', code: 'ERR_INVALID_URL_SCHEME' });
                }
            }

            // Input must be string or URL
            testInvalidArgs(null, undefined, 1, {}, true);

            // Input must be a file URL
            assert.throws(() => url.fileURLToPath('https://a/b/c'), { name: 'TypeError', code: 'ERR_INVALID_URL_SCHEME' });

            // a UrlObject, a URL instance and a parsed url object are accepted as well
            // (the URL has to carry a path the platform can read: Windows needs
            // the drive letter)
            const file_url = isWindows ? 'file:///C:/tmp/x' : 'file:///tmp/x';
            const file_path = isWindows ? 'C:\\tmp\\x' : '/tmp/x';
            assert.strictEqual(url.fileURLToPath({ protocol: 'file:', pathname: isWindows ? '/C:/tmp/x' : '/tmp/x' }), file_path);
            assert.strictEqual(url.fileURLToPath(new URL(file_url)), file_path);
            assert.strictEqual(url.fileURLToPath(url.parse(file_url)), file_path);

            {
                const withHost = new URL('file://host/a');

                if (isWindows) {
                    assert.strictEqual(url.fileURLToPath(withHost), '\\\\host\\a');
                } else {
                    assert.throws(() => url.fileURLToPath(withHost), { name: 'TypeError', code: 'ERR_INVALID_FILE_URL_HOST' });
                }
            }

            {
                if (isWindows) {
                    // windows-only case
                    assert.throws(() => url.fileURLToPath('file:///C:/a%2F/'), { name: 'TypeError', code: 'ERR_INVALID_FILE_URL_PATH' });
                    assert.throws(() => url.fileURLToPath('file:///C:/a%5C/'), { name: 'TypeError', code: 'ERR_INVALID_FILE_URL_PATH' });
                    assert.throws(() => url.fileURLToPath('file:///?:/'), { name: 'TypeError', code: 'ERR_INVALID_FILE_URL_PATH' });
                } else {
                    assert.throws(() => url.fileURLToPath('file:///a%2F/'), { name: 'TypeError', code: 'ERR_INVALID_FILE_URL_PATH' });
                }
            }

            const windowsTestCases = [
                // Lowercase ascii alpha
                { path: 'C:\\foo', fileURL: 'file:///C:/foo' },
                // Uppercase ascii alpha
                { path: 'C:\\FOO', fileURL: 'file:///C:/FOO' },
                // dir
                { path: 'C:\\dir\\foo', fileURL: 'file:///C:/dir/foo' },
                // trailing separator
                { path: 'C:\\dir\\', fileURL: 'file:///C:/dir/' },
                // dot
                { path: 'C:\\foo.mjs', fileURL: 'file:///C:/foo.mjs' },
                // space
                { path: 'C:\\foo bar', fileURL: 'file:///C:/foo%20bar' },
                // question mark
                { path: 'C:\\foo?bar', fileURL: 'file:///C:/foo%3Fbar' },
                // number sign
                { path: 'C:\\foo#bar', fileURL: 'file:///C:/foo%23bar' },
                // ampersand
                { path: 'C:\\foo&bar', fileURL: 'file:///C:/foo&bar' },
                // equals
                { path: 'C:\\foo=bar', fileURL: 'file:///C:/foo=bar' },
                // colon
                { path: 'C:\\foo:bar', fileURL: 'file:///C:/foo:bar' },
                // semicolon
                { path: 'C:\\foo;bar', fileURL: 'file:///C:/foo;bar' },
                // percent
                { path: 'C:\\foo%bar', fileURL: 'file:///C:/foo%25bar' },
                // backslash
                { path: 'C:\\foo\\bar', fileURL: 'file:///C:/foo/bar' },
                // backspace
                { path: 'C:\\foo\bbar', fileURL: 'file:///C:/foo%08bar' },
                // tab
                { path: 'C:\\foo\tbar', fileURL: 'file:///C:/foo%09bar' },
                // newline
                { path: 'C:\\foo\nbar', fileURL: 'file:///C:/foo%0Abar' },
                // carriage return
                { path: 'C:\\foo\rbar', fileURL: 'file:///C:/foo%0Dbar' },
                // latin1
                { path: 'C:\\fóóbàr', fileURL: 'file:///C:/f%C3%B3%C3%B3b%C3%A0r' },
                // Euro sign (BMP code point)
                { path: 'C:\\€', fileURL: 'file:///C:/%E2%82%AC' },
                // Rocket emoji (non-BMP code point)
                { path: 'C:\\🚀', fileURL: 'file:///C:/%F0%9F%9A%80' },
                // UNC path (see https://docs.microsoft.com/en-us/archive/blogs/ie/file-uris-in-windows)
                { path: '\\\\nas\\My Docs\\File.doc', fileURL: 'file://nas/My%20Docs/File.doc' },
            ];
            const posixTestCases = [
                // Lowercase ascii alpha
                { path: '/foo', fileURL: 'file:///foo' },
                // Uppercase ascii alpha
                { path: '/FOO', fileURL: 'file:///FOO' },
                // dir
                { path: '/dir/foo', fileURL: 'file:///dir/foo' },
                // trailing separator
                { path: '/dir/', fileURL: 'file:///dir/' },
                // dot
                { path: '/foo.mjs', fileURL: 'file:///foo.mjs' },
                // space
                { path: '/foo bar', fileURL: 'file:///foo%20bar' },
                // question mark
                { path: '/foo?bar', fileURL: 'file:///foo%3Fbar' },
                // number sign
                { path: '/foo#bar', fileURL: 'file:///foo%23bar' },
                // ampersand
                { path: '/foo&bar', fileURL: 'file:///foo&bar' },
                // equals
                { path: '/foo=bar', fileURL: 'file:///foo=bar' },
                // colon
                { path: '/foo:bar', fileURL: 'file:///foo:bar' },
                // semicolon
                { path: '/foo;bar', fileURL: 'file:///foo;bar' },
                // percent
                { path: '/foo%bar', fileURL: 'file:///foo%25bar' },
                // backslash
                { path: '/foo\\bar', fileURL: 'file:///foo%5Cbar' },
                // backspace
                { path: '/foo\bbar', fileURL: 'file:///foo%08bar' },
                // tab
                { path: '/foo\tbar', fileURL: 'file:///foo%09bar' },
                // newline
                { path: '/foo\nbar', fileURL: 'file:///foo%0Abar' },
                // carriage return
                { path: '/foo\rbar', fileURL: 'file:///foo%0Dbar' },
                // latin1
                { path: '/fóóbàr', fileURL: 'file:///f%C3%B3%C3%B3b%C3%A0r' },
                // Euro sign (BMP code point)
                { path: '/€', fileURL: 'file:///%E2%82%AC' },
                // Rocket emoji (non-BMP code point)
                { path: '/🚀', fileURL: 'file:///%F0%9F%9A%80' },
            ];

            for (const { path, fileURL } of windowsTestCases) {
                const fromString = url.fileURLToPath(fileURL, { windows: true });
                assert.strictEqual(fromString, path);
                const fromURL = url.fileURLToPath(new URL(fileURL), { windows: true });
                assert.strictEqual(fromURL, path);
            }

            for (const { path, fileURL } of posixTestCases) {
                const fromString = url.fileURLToPath(fileURL, { windows: false });
                assert.strictEqual(fromString, path);
                const fromURL = url.fileURLToPath(new URL(fileURL), { windows: false });
                assert.strictEqual(fromURL, path);
            }

            const defaultTestCases = isWindows ? windowsTestCases : posixTestCases;

            // Test when `options` is null
            const whenNullActual = url.fileURLToPath(new URL(defaultTestCases[0].fileURL), null);
            assert.strictEqual(whenNullActual, defaultTestCases[0].path);

            for (const { path, fileURL } of defaultTestCases) {
                const fromString = url.fileURLToPath(fileURL);
                assert.strictEqual(fromString, path);
                const fromURL = url.fileURLToPath(new URL(fileURL));
                assert.strictEqual(fromURL, path);
            }
        });

        it("file url short format", () => {
            const shortFormatTests = [
                // Short format lowercase
                { fileURL: 'file://d/foo', path: 'd:\\foo' },
                // Short format uppercase
                { fileURL: 'file://D/FOO', path: 'd:\\FOO' },
                // Short format with subdirectories
                { fileURL: 'file://e/dir/foo', path: 'e:\\dir\\foo' },
                // Short format with special characters
                { fileURL: 'file://f/foo bar/baz', path: 'f:\\foo bar\\baz' },
                // Short format with query and hash
                { fileURL: 'file://g/test/file?query#hash', path: 'g:\\test\\file' }
            ];

            for (const { fileURL, path } of shortFormatTests) {
                const actual = url.fileURLToPath(fileURL, { windows: true });
                assert.strictEqual(actual, path);
            }
        });

        it("path to file url", () => {

            {
                const fileURL = url.pathToFileURL('test/').href;
                assert.ok(fileURL.startsWith('file:///'));
                assert.ok(fileURL.endsWith('/'));
            }

            {
                const fileURL = url.pathToFileURL('test\\').href;
                assert.ok(fileURL.startsWith('file:///'));
                if (isWindows)
                    assert.ok(fileURL.endsWith('/'));
                else
                    assert.ok(fileURL.endsWith('%5C'));
            }

            {
                const fileURL = url.pathToFileURL('test/%').href;
                assert.ok(fileURL.includes('%25'));
            }

            {
                if (isWindows) {
                    // UNC path: \\server\share\resource

                    // Missing server:
                    assert.throws(() => url.pathToFileURL('\\\\\\no-server'));

                    // Missing share or resource:
                    assert.throws(() => url.pathToFileURL('\\\\host'));
                } else {
                    // UNC paths on posix are considered a single path that has backslashes:
                    const fileURL = url.pathToFileURL('\\\\nas\\share\\path.txt').href;
                    assert.isTrue(/file:\/\/.+%5C%5Cnas%5Cshare%5Cpath\.txt$/.test(fileURL));
                }
            }

            const windowsTestCases = [
                // Lowercase ascii alpha
                { path: 'C:\\foo', expected: 'file:///C:/foo' },
                // Uppercase ascii alpha
                { path: 'C:\\FOO', expected: 'file:///C:/FOO' },
                // dir
                { path: 'C:\\dir\\foo', expected: 'file:///C:/dir/foo' },
                // trailing separator
                { path: 'C:\\dir\\', expected: 'file:///C:/dir/' },
                // dot
                { path: 'C:\\foo.mjs', expected: 'file:///C:/foo.mjs' },
                // space
                { path: 'C:\\foo bar', expected: 'file:///C:/foo%20bar' },
                // question mark
                { path: 'C:\\foo?bar', expected: 'file:///C:/foo%3Fbar' },
                // number sign
                { path: 'C:\\foo#bar', expected: 'file:///C:/foo%23bar' },
                // ampersand
                { path: 'C:\\foo&bar', expected: 'file:///C:/foo&bar' },
                // equals
                { path: 'C:\\foo=bar', expected: 'file:///C:/foo=bar' },
                // colon
                { path: 'C:\\foo:bar', expected: 'file:///C:/foo:bar' },
                // semicolon
                { path: 'C:\\foo;bar', expected: 'file:///C:/foo;bar' },
                // percent
                { path: 'C:\\foo%bar', expected: 'file:///C:/foo%25bar' },
                // backslash
                { path: 'C:\\foo\\bar', expected: 'file:///C:/foo/bar' },
                // backspace
                { path: 'C:\\foo\bbar', expected: 'file:///C:/foo%08bar' },
                // tab
                { path: 'C:\\foo\tbar', expected: 'file:///C:/foo%09bar' },
                // newline
                { path: 'C:\\foo\nbar', expected: 'file:///C:/foo%0Abar' },
                // carriage return
                { path: 'C:\\foo\rbar', expected: 'file:///C:/foo%0Dbar' },
                // latin1
                { path: 'C:\\fóóbàr', expected: 'file:///C:/f%C3%B3%C3%B3b%C3%A0r' },
                // Euro sign (BMP code point)
                { path: 'C:\\€', expected: 'file:///C:/%E2%82%AC' },
                // Rocket emoji (non-BMP code point)
                { path: 'C:\\🚀', expected: 'file:///C:/%F0%9F%9A%80' },
                // UNC path (see https://docs.microsoft.com/en-us/archive/blogs/ie/file-uris-in-windows)
                { path: '\\\\nas\\My Docs\\File.doc', expected: 'file://nas/My%20Docs/File.doc' },
            ];
            const posixTestCases = [
                // Lowercase ascii alpha
                { path: '/foo', expected: 'file:///foo' },
                // Uppercase ascii alpha
                { path: '/FOO', expected: 'file:///FOO' },
                // dir
                { path: '/dir/foo', expected: 'file:///dir/foo' },
                // trailing separator
                { path: '/dir/', expected: 'file:///dir/' },
                // dot
                { path: '/foo.mjs', expected: 'file:///foo.mjs' },
                // space
                { path: '/foo bar', expected: 'file:///foo%20bar' },
                // question mark
                { path: '/foo?bar', expected: 'file:///foo%3Fbar' },
                // number sign
                { path: '/foo#bar', expected: 'file:///foo%23bar' },
                // ampersand
                { path: '/foo&bar', expected: 'file:///foo&bar' },
                // equals
                { path: '/foo=bar', expected: 'file:///foo=bar' },
                // colon
                { path: '/foo:bar', expected: 'file:///foo:bar' },
                // semicolon
                { path: '/foo;bar', expected: 'file:///foo;bar' },
                // percent
                { path: '/foo%bar', expected: 'file:///foo%25bar' },
                // backslash
                { path: '/foo\\bar', expected: 'file:///foo%5Cbar' },
                // backspace
                { path: '/foo\bbar', expected: 'file:///foo%08bar' },
                // tab
                { path: '/foo\tbar', expected: 'file:///foo%09bar' },
                // newline
                { path: '/foo\nbar', expected: 'file:///foo%0Abar' },
                // carriage return
                { path: '/foo\rbar', expected: 'file:///foo%0Dbar' },
                // latin1
                { path: '/fóóbàr', expected: 'file:///f%C3%B3%C3%B3b%C3%A0r' },
                // Euro sign (BMP code point)
                { path: '/€', expected: 'file:///%E2%82%AC' },
                // Rocket emoji (non-BMP code point)
                { path: '/🚀', expected: 'file:///%F0%9F%9A%80' },
            ];

            for (const { path, expected } of windowsTestCases) {
                const actual = url.pathToFileURL(path, { windows: true }).href;
                assert.strictEqual(actual, expected);
            }

            for (const { path, expected } of posixTestCases) {
                const actual = url.pathToFileURL(path, { windows: false }).href;
                assert.strictEqual(actual, expected);
            }

            const testCases = isWindows ? windowsTestCases : posixTestCases;

            // Test when `options` is null
            const whenNullActual = url.pathToFileURL(testCases[0].path, null);
            assert.strictEqual(whenNullActual.href, testCases[0].expected);

            for (const { path, expected } of testCases) {
                const actual = url.pathToFileURL(path).href;
                assert.strictEqual(actual, expected);
            }
        });

    });

    describe('format', () => {
        it('legacy format', () => {
            // Formatting tests to verify that it'll format slightly wonky content to a
            // valid URL.
            const formatTests = {
                "http://example.com": {
                    "href": "http://example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "search": "?",
                    "query": {},
                    "pathname": "/"
                },
                "http://example.com?foo=bar#frag": {
                    "href": "http://example.com/?foo=bar#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?foo=bar",
                    "query": "foo=bar",
                    "pathname": "/"
                },
                "http://example.com?foo=@bar#frag": {
                    "href": "http://example.com/?foo=@bar#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?foo=@bar",
                    "query": "foo=@bar",
                    "pathname": "/"
                },
                "http://example.com?foo=/bar/#frag": {
                    "href": "http://example.com/?foo=/bar/#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?foo=/bar/",
                    "query": "foo=/bar/",
                    "pathname": "/"
                },
                "http://example.com?foo=?bar/#frag": {
                    "href": "http://example.com/?foo=?bar/#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?foo=?bar/",
                    "query": "foo=?bar/",
                    "pathname": "/"
                },
                "http://example.com#frag=?bar/#frag": {
                    "href": "http://example.com/#frag=?bar/#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "hash": "#frag=?bar/#frag",
                    "pathname": "/"
                },
                "http://a.com/a/b/c?s#h": {
                    "href": "http://a.com/a/b/c?s#h",
                    "protocol": "http",
                    "slashes": true,
                    "host": "a.com",
                    "pathname": "a/b/c",
                    "hash": "h",
                    "search": "s"
                },
                "xmpp:isaacschlueter@jabber.org": {
                    "href": "xmpp:isaacschlueter@jabber.org",
                    "protocol": "xmpp:",
                    "host": "jabber.org",
                    "auth": "isaacschlueter",
                    "hostname": "jabber.org"
                },
                "http://atpass:foo%40bar@127.0.0.1/": {
                    "href": "http://atpass:foo%40bar@127.0.0.1/",
                    "auth": "atpass:foo@bar",
                    "hostname": "127.0.0.1",
                    "protocol": "http:",
                    "slashes": true,
                    "pathname": "/"
                },
                "http://atslash%2F%40:%2F%40@foo/": {
                    "href": "http://atslash%2F%40:%2F%40@foo/",
                    "auth": "atslash/@:/@",
                    "hostname": "foo",
                    "protocol": "http:",
                    "slashes": true,
                    "pathname": "/"
                },
                "svn+ssh://foo/bar": {
                    "href": "svn+ssh://foo/bar",
                    "hostname": "foo",
                    "protocol": "svn+ssh:",
                    "pathname": "/bar",
                    "slashes": true
                },
                "dash-test://foo/bar": {
                    "href": "dash-test://foo/bar",
                    "hostname": "foo",
                    "protocol": "dash-test:",
                    "pathname": "/bar",
                    "slashes": true
                },
                "dash-test:foo/bar": {
                    "href": "dash-test:foo/bar",
                    "hostname": "foo",
                    "protocol": "dash-test:",
                    "pathname": "/bar"
                },
                "dot.test://foo/bar": {
                    "href": "dot.test://foo/bar",
                    "hostname": "foo",
                    "protocol": "dot.test:",
                    "pathname": "/bar",
                    "slashes": true
                },
                "dot.test:foo/bar": {
                    "href": "dot.test:foo/bar",
                    "hostname": "foo",
                    "protocol": "dot.test:",
                    "pathname": "/bar"
                },
                "coap:u:p@[::1]:61616/.well-known/r?n=Temperature": {
                    "href": "coap:u:p@[::1]:61616/.well-known/r?n=Temperature",
                    "protocol": "coap:",
                    "auth": "u:p",
                    "hostname": "::1",
                    "port": "61616",
                    "pathname": "/.well-known/r",
                    "search": "n=Temperature"
                },
                "coap:[fedc:ba98:7654:3210:fedc:ba98:7654:3210]:61616/s/stopButton": {
                    "href": "coap:[fedc:ba98:7654:3210:fedc:ba98:7654:3210]:61616/s/stopButton",
                    "protocol": "coap",
                    "host": "[fedc:ba98:7654:3210:fedc:ba98:7654:3210]:61616",
                    "pathname": "/s/stopButton"
                },
                "http://[::]/": {
                    "href": "http://[::]/",
                    "protocol": "http:",
                    "slashes": true,
                    "hostname": "[::]",
                    "pathname": "/"
                },
                "http://ex.com/foo%3F100%m%23r?abc=the%231?&foo=bar#frag": {
                    "href": "http://ex.com/foo%3F100%m%23r?abc=the%231?&foo=bar#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "hostname": "ex.com",
                    "hash": "#frag",
                    "search": "?abc=the#1?&foo=bar",
                    "pathname": "/foo?100%m#r"
                },
                "http://ex.com/fooA100%mBr?abc=the%231?&foo=bar#frag": {
                    "href": "http://ex.com/fooA100%mBr?abc=the%231?&foo=bar#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "hostname": "ex.com",
                    "hash": "#frag",
                    "search": "?abc=the#1?&foo=bar",
                    "pathname": "/fooA100%mBr"
                },
                "http://example.com/?foo=bar%231%232%233&abc=%234%23%235#frag": {
                    "href": "http://example.com/?foo=bar%231%232%233&abc=%234%23%235#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?foo=bar#1#2#3&abc=#4##5",
                    "query": {},
                    "pathname": "/"
                },
                "http://www.zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzexample.com/node": {
                    "href": "http://www.zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzexample.com/node",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "www.zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzexample.com",
                    "hostname": "www.zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzexample.com",
                    "pathname": "/node",
                    "path": "/node"
                },
                "file:///home/user": {
                    "href": "file:///home/user",
                    "protocol": "file",
                    "slashes": true,
                    "pathname": "/home/user",
                    "path": "/home/user"
                },
                "http://%F0%9F%98%80@www.example.com/": {
                    "href": "http://%F0%9F%98%80@www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "auth": "😀",
                    "hostname": "www.example.com",
                    "pathname": "/"
                },
                "http://xn--v8jxj3d1dzdz08w.com/test": {
                    "href": "http://xn--v8jxj3d1dzdz08w.com/test",
                    "protocol": "http:",
                    "slashes": true,
                    "hostname": "名がドメイン.com",
                    "pathname": "/test"
                },
                "HTTP://www.example.com/": {
                    "href": "http://www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "www.example.com",
                    "hostname": "www.example.com",
                    "pathname": "/",
                    "path": "/"
                },
                "http://www.ExAmPlE.com/": {
                    "href": "http://www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "www.example.com",
                    "hostname": "www.example.com",
                    "pathname": "/",
                    "path": "/"
                },
                "http://user:pw@www.ExAmPlE.com/": {
                    "href": "http://user:pw@www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "username": "user",
                    "password": "pw",
                    "host": "www.example.com",
                    "hostname": "www.example.com",
                    "pathname": "/",
                    "path": "/"
                },
                "http://USER:PW@www.ExAmPlE.com/": {
                    "href": "http://USER:PW@www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "username": "USER",
                    "password": "PW",
                    "host": "www.example.com",
                    "hostname": "www.example.com",
                    "pathname": "/",
                    "path": "/"
                },
                "http://user@www.example.com/": {
                    "href": "http://user@www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "username": "user",
                    "host": "www.example.com",
                    "hostname": "www.example.com",
                    "pathname": "/",
                    "path": "/"
                },
                "http://user:pw@www.example.com/": {
                    "href": "http://user:pw@www.example.com/",
                    "protocol": "http:",
                    "slashes": true,
                    "username": "user",
                    "password": "pw",
                    "host": "www.example.com",
                    "hostname": "www.example.com",
                    "pathname": "/",
                    "path": "/"
                },
                "http://x.com/path?that's#all, folks": {
                    "href": "http://x.com/path?that%27s#all,%20folks",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "x.com",
                    "hostname": "x.com",
                    "search": "?that%27s",
                    "query": "that%27s",
                    "pathname": "/path",
                    "hash": "#all,%20folks",
                    "path": "/path?that%27s"
                },
                "HTTP://X.COM/Y": {
                    "href": "http://x.com/Y",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "x.com",
                    "hostname": "x.com",
                    "pathname": "/Y",
                    "path": "/Y"
                },
                "http://x...y...#p": {
                    "href": "http://x...y.../#p",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "x...y...",
                    "hostname": "x...y...",
                    "hash": "#p",
                    "pathname": "/",
                    "path": "/"
                },
                "http://x/p/\"quoted\"": {
                    "href": "http://x/p/%22quoted%22",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "x",
                    "hostname": "x",
                    "pathname": "/p/%22quoted%22",
                    "path": "/p/%22quoted%22"
                },
                "http://www.narwhaljs.org/blog/categories?id=news": {
                    "href": "http://www.narwhaljs.org/blog/categories?id=news",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "www.narwhaljs.org",
                    "hostname": "www.narwhaljs.org",
                    "search": "?id=news",
                    "query": "id=news",
                    "pathname": "/blog/categories",
                    "path": "/blog/categories?id=news"
                },
                "http://mt0.google.com/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s=": {
                    "href": "http://mt0.google.com/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s=",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "mt0.google.com",
                    "hostname": "mt0.google.com",
                    "pathname": "/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s=",
                    "path": "/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s="
                },
                "http://mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=": {
                    "href": "http://mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "mt0.google.com",
                    "hostname": "mt0.google.com",
                    "search": "???&hl=en&src=api&x=2&y=2&z=3&s=",
                    "query": "??&hl=en&src=api&x=2&y=2&z=3&s=",
                    "pathname": "/vt/lyrs=m@114",
                    "path": "/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s="
                },
                "http://user:pass@mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=": {
                    "href": "http://user:pass@mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "mt0.google.com",
                    "username": "user",
                    "password": "pass",
                    "hostname": "mt0.google.com",
                    "search": "???&hl=en&src=api&x=2&y=2&z=3&s=",
                    "query": "??&hl=en&src=api&x=2&y=2&z=3&s=",
                    "pathname": "/vt/lyrs=m@114",
                    "path": "/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s="
                },
                "file:///etc/passwd": {
                    "href": "file:///etc/passwd",
                    "slashes": true,
                    "protocol": "file:",
                    "pathname": "/etc/passwd",
                    "hostname": "",
                    "host": "",
                    "path": "/etc/passwd"
                },
                "file://foo/etc/passwd": {
                    "href": "file://foo/etc/passwd",
                    "protocol": "file:",
                    "slashes": true,
                    "pathname": "/etc/passwd",
                    "hostname": "foo",
                    "host": "foo",
                    "path": "/etc/passwd"
                },
                "file:///etc/node/": {
                    "href": "file:///etc/node/",
                    "slashes": true,
                    "protocol": "file:",
                    "pathname": "/etc/node/",
                    "hostname": "",
                    "host": "",
                    "path": "/etc/node/"
                },
                "file://foo/etc/node/": {
                    "href": "file://foo/etc/node/",
                    "protocol": "file:",
                    "slashes": true,
                    "pathname": "/etc/node/",
                    "hostname": "foo",
                    "host": "foo",
                    "path": "/etc/node/"
                },
                "http://user:pass@example.com:8000/foo/bar?baz=quux#frag": {
                    "href": "http://user:pass@example.com:8000/foo/bar?baz=quux#frag",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com:8000",
                    "username": "user",
                    "password": "pass",
                    "port": "8000",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?baz=quux",
                    "query": "baz=quux",
                    "pathname": "/foo/bar",
                    "path": "/foo/bar?baz=quux"
                },
                "//user:pass@example.com:8000/foo/bar?baz=quux#frag": {
                    "href": "//user:pass@example.com:8000/foo/bar?baz=quux#frag",
                    "slashes": true,
                    "host": "example.com:8000",
                    "username": "user",
                    "password": "pass",
                    "port": "8000",
                    "hostname": "example.com",
                    "hash": "#frag",
                    "search": "?baz=quux",
                    "query": "baz=quux",
                    "pathname": "/foo/bar",
                    "path": "/foo/bar?baz=quux"
                },
                "http://localhost:8081/api/cluster/status?x=1": {
                    "href": "http://localhost:8081/api/cluster/status?x=1",
                    "host": "localhost:8081",
                    "path": "/api/cluster/status?x=1"
                },
                "http://127.0.0.1:8081/api/cluster/status?x=1": {
                    "href": "http://127.0.0.1:8081/api/cluster/status?x=1",
                    "hostname": "127.0.0.1",
                    "port": "8081",
                    "path": "/api/cluster/status?x=1"
                },
                "mailto:foo@bar.com?subject=hello": {
                    "href": "mailto:foo@bar.com?subject=hello",
                    "protocol": "mailto:",
                    "host": "bar.com",
                    "username": "foo",
                    "hostname": "bar.com",
                    "search": "?subject=hello",
                    "query": "subject=hello",
                    "path": "?subject=hello"
                },
                "javascript:alert('hello');": {
                    "href": "javascript:alert('hello');",
                    "protocol": "javascript:",
                    "pathname": "alert('hello');",
                    "path": "alert('hello');"
                },
                "http://atpass:foo%40bar@127.0.0.1:8080/path?search=foo#bar": {
                    "href": "http://atpass:foo%40bar@127.0.0.1:8080/path?search=foo#bar",
                    "protocol": "http:",
                    "slashes": true,
                    "host": "127.0.0.1:8080",
                    "username": "atpass",
                    "password": "foo@bar",
                    "hostname": "127.0.0.1",
                    "port": "8080",
                    "pathname": "/path",
                    "search": "?search=foo",
                    "query": "search=foo",
                    "hash": "#bar",
                    "path": "/path?search=foo"
                },
                "git+http://github.com/joyent/node.git": {
                    "protocol": "git+http:",
                    "slashes": true,
                    "host": "github.com",
                    "hostname": "github.com",
                    "pathname": "/joyent/node.git",
                    "path": "/joyent/node.git",
                    "href": "git+http://github.com/joyent/node.git"
                },
                "coap://[FEDC:BA98:7654:3210:FEDC:BA98:7654:3210]/": {
                    "protocol": "coap:",
                    "slashes": true,
                    "host": "[fedc:ba98:7654:3210:fedc:ba98:7654:3210]",
                    "hostname": "fedc:ba98:7654:3210:fedc:ba98:7654:3210",
                    "href": "coap://[fedc:ba98:7654:3210:fedc:ba98:7654:3210]/",
                    "pathname": "/",
                    "path": "/"
                },
                "coap://[1080::8:800:200C:417A]:61616/": {
                    "protocol": "coap:",
                    "slashes": true,
                    "host": "[1080::8:800:200c:417a]:61616",
                    "port": "61616",
                    "hostname": "1080::8:800:200c:417a",
                    "href": "coap://[1080::8:800:200c:417a]:61616/",
                    "pathname": "/",
                    "path": "/"
                },
                "http://user:password@[3ffe:2a00:100:7031::1]:8080": {
                    "protocol": "http:",
                    "slashes": true,
                    "username": "user",
                    "password": "password",
                    "host": "[3ffe:2a00:100:7031::1]:8080",
                    "port": "8080",
                    "hostname": "3ffe:2a00:100:7031::1",
                    "href": "http://user:password@[3ffe:2a00:100:7031::1]:8080/",
                    "pathname": "/",
                    "path": "/"
                },
                "coap://u:p@[::c009:505]:61616/.well-known/r?n=Temperature": {
                    "protocol": "coap:",
                    "slashes": true,
                    "username": "u",
                    "password": "p",
                    "host": "[::c009:505]:61616",
                    "port": "61616",
                    "hostname": "::c009:505",
                    "href": "coap://u:p@[::c009:505]:61616/.well-known/r?n=Temperature",
                    "search": "?n=Temperature",
                    "query": "n=Temperature",
                    "pathname": "/.well-known/r",
                    "path": "/.well-known/r?n=Temperature"
                },
                "http://example.com:": {
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "href": "http://example.com/",
                    "pathname": "/",
                    "path": "/"
                },
                "http://example.com:/a/b.html": {
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "href": "http://example.com/a/b.html",
                    "pathname": "/a/b.html",
                    "path": "/a/b.html"
                },
                "http://example.com:?a=b": {
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "href": "http://example.com/?a=b",
                    "search": "?a=b",
                    "query": "a=b",
                    "pathname": "/",
                    "path": "/?a=b"
                },
                "http://example.com:#abc": {
                    "protocol": "http:",
                    "slashes": true,
                    "host": "example.com",
                    "hostname": "example.com",
                    "href": "http://example.com/#abc",
                    "hash": "#abc",
                    "pathname": "/",
                    "path": "/"
                },
                "http://[fe80::1]:/a/b?a=b#abc": {
                    "protocol": "http:",
                    "slashes": true,
                    "host": "[fe80::1]",
                    "hostname": "fe80::1",
                    "href": "http://[fe80::1]/a/b?a=b#abc",
                    "search": "?a=b",
                    "query": "a=b",
                    "hash": "#abc",
                    "pathname": "/a/b",
                    "path": "/a/b?a=b"
                },
                "https://a.com:447/a/b/c?s#h": {
                    "href": "https://a.com:447/a/b/c?s#h",
                    "protocol": "https",
                    "slashes": true,
                    "hostname": "a.com",
                    "pathname": "a/b/c",
                    "port": 447,
                    "hash": "h",
                    "query": "s"
                },
                "\t\r\n\f http://test.com\\r?n=t": {
                    "href": "http://test.com/r?n=t",
                    "protocol": "http",
                    "slashes": true,
                    "hostname": "test.com",
                    "pathname": "/r",
                    "path": "/r?n=t",
                    "query": "n=t"
                },
                "http://中文.com": {
                    "pathname": "/",
                    "path": "/",
                    "hostname": "xn--fiq228c.com",
                    "host": "xn--fiq228c.com",
                    "protocol": "http:",
                    "slashes": true,
                    "href": "http://xn--fiq228c.com/"
                }
            };

            for (const u in formatTests) {
                const expect = formatTests[u].href;
                delete formatTests[u].href;
                const actual = url.format(u);
                const actualObj = url.format(formatTests[u]);
                assert.strictEqual(actual, expect);
                assert.strictEqual(actualObj, expect);
            }
        });

        it('whatwg format', () => {
            const myURL = new URL('http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c');

            assert.strictEqual(url.format(myURL), 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c');
            assert.strictEqual(url.format(myURL, {}), 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c');

            {
                [true, 1, 'test', Infinity].forEach((value) => {
                    assert.throws(
                        () => url.format(myURL, value),
                        {
                            code: 'ERR_INVALID_ARG_TYPE',
                            name: 'TypeError'
                        }
                    );
                });
            }

            const opt_tests = [
                [{ auth: false }, 'http://xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ auth: '' }, 'http://xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ auth: 0 }, 'http://xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ auth: 1 }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ auth: {} }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ fragment: false }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b'],
                [{ fragment: '' }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b'],
                [{ fragment: 0 }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b'],
                [{ fragment: 1 }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ fragment: {} }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ search: false }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a#c'],
                [{ search: '' }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a#c'],
                [{ search: 0 }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a#c'],
                [{ search: 1 }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ search: {} }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ unicode: true }, 'http://user:pass@理容ナカムラ.com/a?a=b#c'],
                [{ unicode: 1 }, 'http://user:pass@理容ナカムラ.com/a?a=b#c'],
                [{ unicode: {} }, 'http://user:pass@理容ナカムラ.com/a?a=b#c'],
                [{ unicode: false }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c'],
                [{ unicode: 0 }, 'http://user:pass@xn--lck1c3crb1723bpq4a.com/a?a=b#c']
            ];

            for (const [opt, expect] of opt_tests)
                assert.strictEqual(url.format(myURL, opt), expect);

            assert.strictEqual(url.format(new URL('http://user:pass@xn--0zwm56d.com:8080/path'), { unicode: true }), 'http://user:pass@测试.com:8080/path');
            assert.strictEqual(url.format(new URL('tel:123')), url.format(new URL('tel:123'), { unicode: true }));
        });

        // A string input is already formatted, so Node ignores the options in
        // that case and returns the text unchanged.
        it('whatwg format ignores options for a string input', () => {
            assert.strictEqual(
                url.format('https://x/a?b=1#c', { fragment: false }),
                'https://x/a?b=1#c');
            assert.strictEqual(
                url.format('https://u:p@x/a?b=1#c', { auth: false }),
                'https://u:p@x/a?b=1#c');
            assert.strictEqual(
                url.format('https://x/a?b=1#c', { search: false }),
                'https://x/a?b=1#c');
        });
    });
});
