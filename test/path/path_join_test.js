// normalize/join/relative cases moved out of path_test.js to keep the
// file under the line budget. The root group keeps the same title.
const { describe, it } = require('node:test');
const assert = require('assert');

var path = require('path');

var isWindows = process.platform === 'win32';
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;


describe('normalize, join and relative', () => {
    describe('normalize', () => {
        it('basic path normalization', () => {
            // Test basic empty and current directory cases
            assert.equal(path.win32.normalize(''), '.');
            assert.equal(path.win32.normalize('.'), '.');
            assert.equal(path.posix.normalize(''), '.');
            assert.equal(path.posix.normalize('.'), '.');
        });

        it('current and parent directory navigation', () => {
            // Test dot navigation
            assert.equal(path.win32.normalize('.\\'), '.\\');
            assert.equal(path.win32.normalize('..\\'), '..\\');
            assert.equal(path.win32.normalize('\\.\\'), '\\');
            assert.equal(path.win32.normalize('\\.'), '\\');
            assert.equal(path.win32.normalize('\\aaa\\.\\'), '\\aaa\\');
            assert.equal(path.win32.normalize('\\aaa\\.'), '\\aaa');

            assert.equal(path.posix.normalize('./'), './');
            assert.equal(path.posix.normalize('../'), '../');
            assert.equal(path.posix.normalize('/./'), '/');
            assert.equal(path.posix.normalize('/.'), '/');
            assert.equal(path.posix.normalize('/aaa/./'), '/aaa/');
            assert.equal(path.posix.normalize('/aaa/.'), '/aaa');
        });

        it('multiple slashes and mixed separators', () => {
            // Test multiple consecutive slashes
            assert.equal(path.win32.normalize('a//b//../b'), 'a\\b');
            assert.equal(path.win32.normalize('a//b//./c'), 'a\\b\\c');
            assert.equal(path.win32.normalize('a//b//.'), 'a\\b');

            assert.equal(path.posix.normalize('a//b//../b'), 'a/b');
            assert.equal(path.posix.normalize('a//b//./c'), 'a/b/c');
            assert.equal(path.posix.normalize('a//b//.'), 'a/b');
        });

        it('complex relative path resolution', () => {
            // Test complex relative paths with parent directory navigation
            assert.equal(path.win32.normalize('./fixtures///b/../b/c.js'), 'fixtures\\b\\c.js');
            assert.equal(path.win32.normalize('/foo/../../../bar'), '\\bar');
            assert.equal(path.win32.normalize('/a/b/c/../../../x/y/z'), '\\x\\y\\z');

            assert.equal(path.posix.normalize('./fixtures///b/../b/c.js'), 'fixtures/b/c.js');
            assert.equal(path.posix.normalize('/foo/../../../bar'), '/bar');
            assert.equal(path.posix.normalize('foo/../../../bar'), '../../bar');
            assert.equal(path.posix.normalize('/a/b/c/../../../x/y/z'), '/x/y/z');
        });

        it('drive paths (Windows)', () => {
            // Test Windows drive paths
            assert.equal(path.win32.normalize('c:/foo/../../../bar'), 'c:\\bar');
            assert.equal(path.win32.normalize('f:/'), 'f:\\');
            assert.equal(path.win32.normalize('f:path/to/../../../../path1'), 'f:..\\..\\path1');
            assert.strictEqual(path.win32.normalize('C:'), 'C:.');
            assert.strictEqual(path.win32.normalize('C:..\\abc'), 'C:..\\abc');
            assert.strictEqual(path.win32.normalize('C:..\\..\\abc\\..\\def'), 'C:..\\..\\def');
            assert.strictEqual(path.win32.normalize('C:\\.'), 'C:\\');
            assert.strictEqual(path.win32.normalize('file:stream'), 'file:stream');

            // Drive-relative segments start after the drive prefix, so the
            // "." here is a directory segment, not part of the drive name.
            assert.strictEqual(path.win32.normalize('a:.\\b'), 'a:b');
            assert.strictEqual(path.win32.normalize('a:..\\b'), 'a:..\\b');
            assert.strictEqual(path.win32.normalize('C:a'), 'C:a');
        });

        it('trailing path components with dots', () => {
            // Test paths with trailing dot components
            assert.strictEqual(path.win32.normalize('bar\\foo..\\..\\'), 'bar\\');
            assert.strictEqual(path.win32.normalize('bar\\foo..\\..'), 'bar');
            assert.strictEqual(path.win32.normalize('bar\\foo..\\..\\baz'), 'bar\\baz');
            assert.strictEqual(path.win32.normalize('bar\\foo..\\'), 'bar\\foo..\\');
            assert.strictEqual(path.win32.normalize('bar\\foo..'), 'bar\\foo..');
            assert.strictEqual(path.win32.normalize('..\\foo..\\..\\..\\bar'), '..\\..\\bar');
            assert.strictEqual(path.win32.normalize('..\\...\\..\\.\\...\\..\\..\\bar'), '..\\..\\bar');
        });

        it('UNC paths basic', () => {
            // Test basic UNC path normalization
            assert.equal(path.win32.normalize('\\\\unc\\share\\'), '\\\\unc\\share\\');
            assert.equal(path.win32.normalize('\\\\unc\\share'), '\\\\unc\\share\\');
            assert.equal(path.win32.normalize('\\\\unc\\\\folder'), '\\\\unc\\folder\\');
            assert.equal(path.win32.normalize('\\\\unc\\\\'), '\\unc\\');
            assert.equal(path.win32.normalize('\\\\\\unc\\\\folder'), '\\unc\\folder');
        });

        it('UNC paths with navigation', () => {
            // Test UNC paths with dot navigation
            assert.equal(path.win32.normalize('\\\\unc\\..\\folder'), '\\\\unc\\..\\folder');
            assert.equal(path.win32.normalize('\\\\unc\\.\\folder'), '\\\\unc\\.\\folder');
            assert.equal(path.win32.normalize('\\\\..\\\\folder'), '\\\\..\\folder\\');
        });

        it('UNC paths with complex navigation', () => {
            // Test UNC paths with complex relative path resolution
            assert.equal(path.win32.normalize('\\\\unc\\share\/foo/..//.///../../bar\\'), '\\\\unc\\share\\bar\\');
            assert.strictEqual(path.win32.normalize('//server/share/dir/file.ext'), '\\\\server\\share\\dir\\file.ext');
        });

        it('device namespace paths - dot domain', () => {
            // Test device namespace paths with dot domain (\\.\)
            if (isWindows) {
                assert.equal(path.win32.normalize('\\\\.\\folder'), '\\\\.\\folder\\');
                assert.strictEqual(path.win32.normalize('\\\\.\\C:'), '\\\\.\\C:\\');
                assert.strictEqual(path.win32.normalize('\\\\.\\COM1'), '\\\\.\\COM1\\');
                assert.strictEqual(path.win32.normalize('\\\\.\\DISPLAY1'), '\\\\.\\DISPLAY1\\');
            } else {
                assert.equal(path.win32.normalize('\\\\.\\folder'), '\\\\.\\folder');
                assert.strictEqual(path.win32.normalize('\\\\.\\C:'), '\\\\.\\C:');
                assert.strictEqual(path.win32.normalize('\\\\.\\COM1'), '\\\\.\\COM1');
                assert.strictEqual(path.win32.normalize('\\\\.\\DISPLAY1'), '\\\\.\\DISPLAY1');
            }
        });

        it('device namespace paths - question domain', () => {
            // Test device namespace paths with question domain (\\?\)
            if (isWindows) {
                assert.strictEqual(path.win32.normalize('\\\\?\\folder'), '\\\\?\\folder\\');
            } else {
                assert.strictEqual(path.win32.normalize('\\\\?\\folder'), '\\\\?\\folder');
            }

            assert.strictEqual(path.win32.normalize('\\\\?\\folder\\'), '\\\\?\\folder\\');
            assert.strictEqual(path.win32.normalize('\\\\?\\C:\\'), '\\\\?\\C:\\');
        });

        it('device namespace paths with mixed separators', () => {
            // Test device namespace paths with mixed forward/back slashes
            if (isWindows) {
                assert.strictEqual(path.win32.normalize('\\\\.//folder'), '\\\\.\\folder\\');
                assert.strictEqual(path.win32.normalize('\\\\?//folder'), '\\\\?\\folder\\');
            } else {
                assert.strictEqual(path.win32.normalize('\\\\.//folder'), '\\\\.\\folder');
                assert.strictEqual(path.win32.normalize('\\\\?//folder'), '\\\\?\\folder');
            }

            assert.strictEqual(path.win32.normalize('\\\\.\\folder//subfolder'), '\\\\.\\folder\\subfolder');
            assert.strictEqual(path.win32.normalize('\\\\?\\folder//subfolder'), '\\\\?\\folder\\subfolder');
        });

        it('device namespace paths with navigation', () => {
            // Test device namespace paths with dot navigation
            if (isWindows) {
                assert.strictEqual(path.win32.normalize('\\\\.\\folder\\..\\other'), '\\\\.\\folder\\other');
                assert.strictEqual(path.win32.normalize('\\\\?\\folder\\..\\other'), '\\\\?\\folder\\other');
            } else {
                assert.strictEqual(path.win32.normalize('\\\\.\\folder\\..\\other'), '\\\\.\\other');
                assert.strictEqual(path.win32.normalize('\\\\?\\folder\\..\\other'), '\\\\?\\other');
            }

            assert.strictEqual(path.win32.normalize('\\\\.\\folder\\subfolder'), '\\\\.\\folder\\subfolder');
            assert.strictEqual(path.win32.normalize('\\\\.\\folder\\'), '\\\\.\\folder\\');
            assert.strictEqual(path.win32.normalize('\\\\?\\folder\\subfolder'), '\\\\?\\folder\\subfolder');
            assert.strictEqual(path.win32.normalize('\\\\?\\UNC\\server\\share'), '\\\\?\\UNC\\server\\share');
            assert.strictEqual(path.win32.normalize('\\\\.\\folder\\.\\subfolder'), '\\\\.\\folder\\subfolder');
            assert.strictEqual(path.win32.normalize('\\\\?\\folder\\.\\subfolder'), '\\\\?\\folder\\subfolder');
        });

        it('posix trailing path components with dots', () => {
            // Test POSIX paths with trailing dot components  
            assert.strictEqual(path.posix.normalize('bar/foo../../'), 'bar/');
            assert.strictEqual(path.posix.normalize('bar/foo../..'), 'bar');
            assert.strictEqual(path.posix.normalize('bar/foo../../baz'), 'bar/baz');
            assert.strictEqual(path.posix.normalize('bar/foo../'), 'bar/foo../');
            assert.strictEqual(path.posix.normalize('bar/foo..'), 'bar/foo..');
            assert.strictEqual(path.posix.normalize('../foo../../../bar'), '../../bar');
            assert.strictEqual(path.posix.normalize('../.../.././.../../../bar'), '../../bar');
        });

        it('posix special path navigation', () => {
            // Test special POSIX path navigation patterns
            assert.equal(path.posix.normalize('/a/b/../'), '/a/');
            assert.equal(path.posix.normalize('/a/b/..'), '/a');
            assert.strictEqual(path.posix.normalize('///..//./foo/.//bar'), '/foo/bar');
        });

        it('current platform behavior', () => {
            // Test behavior matches current platform
            if (isWindows) {
                // On Windows, should behave like win32
                assert.equal(path.normalize('\\\\.\\folder'), '\\\\.\\folder\\');
                assert.equal(path.normalize('a//b//../b'), 'a\\b');
                assert.equal(path.normalize('c:/foo/../bar'), 'c:\\bar');
            } else {
                // On non-Windows, should behave like posix
                assert.equal(path.normalize('a//b//../b'), 'a/b');
                assert.equal(path.normalize('./fixtures///b/../b/c.js'), 'fixtures/b/c.js');
                assert.equal(path.normalize('/foo/../../../bar'), '/bar');
            }
        });

        it('already-normalized inputs take the fast path unchanged', () => {
            // _is_normalized_posix / _is_normalized_win32 return the input
            // verbatim when no segment needs rewriting. Each pair is the same
            // path written clean (fast path) and with redundant separators or
            // "." segments (rebuild path); both forms must agree.
            const posixPairs = [
                ['a/b', 'a/./b'],
                ['a/b', 'a//b'],
                ['/a/b/', '/a/./b/'],
                ['a/b/c', 'a//b//c'],
                ['a/b/..', 'a/b/./..'],
                ['/', '//']
            ];
            for (const [clean, noisy] of posixPairs)
                assert.strictEqual(path.posix.normalize(clean), path.posix.normalize(noisy),
                    'posix ' + JSON.stringify(clean) + ' vs ' + JSON.stringify(noisy));

            for (const clean of ['a/b', '/a/b/', 'a/b/c', '.', '..', '/'])
                assert.strictEqual(path.posix.normalize(clean), clean);

            const win32Pairs = [
                ['C:\\a\\b', 'C:\\a\\.\\b'],
                ['C:\\a\\b', 'C://a//b'],
                ['C:\\a\\b\\', 'C:\\a\\.\\b\\'],
                ['C:\\a\\b\\', 'C:\\a\\b\\.\\'],
                ['\\a\\b', '\\a\\.\\b'],
                ['\\\\server\\share\\a', '\\\\server\\share\\.\\a']
            ];
            for (const [clean, noisy] of win32Pairs)
                assert.strictEqual(path.win32.normalize(clean), path.win32.normalize(noisy),
                    'win32 ' + JSON.stringify(clean) + ' vs ' + JSON.stringify(noisy));

            for (const clean of ['C:\\a\\b', 'C:\\a\\b\\', '\\a\\b'])
                assert.strictEqual(path.win32.normalize(clean), clean);

            // resolve() calls _normalize(..., removeSlash=true, root=true), a
            // different fast-path condition: a trailing separator must be
            // dropped and the root form must survive.
            assert.strictEqual(path.posix.resolve('/a/b/'), path.posix.resolve('/a/./b/'));
            assert.strictEqual(path.posix.resolve('/a/b/'), '/a/b');
            assert.strictEqual(path.win32.resolve('C:\\a\\b\\'), path.win32.resolve('C:\\a\\.\\b\\'));
            assert.strictEqual(path.win32.resolve('C:\\a\\b\\'), 'C:\\a\\b');
        });
    });

    it('isAbsolute', () => {
        function testPosix(fn) {
            assert.strictEqual(fn('/foo/bar'), true);
            assert.strictEqual(fn('/baz/..'), true);
            assert.strictEqual(fn('qux/'), false);
            assert.strictEqual(fn('.'), false);
            assert.strictEqual(fn('./foo'), false);
        }

        function testWin32(fn) {
            assert.strictEqual(fn('/'), true);
            assert.strictEqual(fn('//'), true);
            assert.strictEqual(fn('//server'), true);
            assert.strictEqual(fn('//server/file'), true);
            assert.strictEqual(fn('\\\\server\\file'), true);
            assert.strictEqual(fn('\\\\server'), true);
            assert.strictEqual(fn('\\\\'), true);
            assert.strictEqual(fn('c'), false);
            assert.strictEqual(fn('c:'), false);
            assert.strictEqual(fn('c:\\'), true);
            assert.strictEqual(fn('c:/'), true);
            assert.strictEqual(fn('c://'), true);
            assert.strictEqual(fn('C:/Users/'), true);
            assert.strictEqual(fn('C:\\Users\\'), true);
            assert.strictEqual(fn('C:cwd/another'), false);
            assert.strictEqual(fn('C:cwd\\another'), false);
            assert.strictEqual(fn('directory/directory'), false);
            assert.strictEqual(fn('directory\\directory'), false);
        }

        testPosix(path.posix.isAbsolute.bind(path.posix));
        testWin32(path.win32.isAbsolute.bind(path.win32));

        if (isWindows) {
            testWin32(path.isAbsolute.bind(path));
        } else {
            testPosix(path.isAbsolute.bind(path));
        }
    });

    describe('join', () => {
        it('basic path joining', () => {
            // Test basic path joining scenarios
            assert.strictEqual(path.join('.', 'x/b', '..', '/b/c.js'),
                isWindows ? 'x\\b\\c.js' : 'x/b/c.js');
            assert.strictEqual(path.join('foo/x', './bar'),
                isWindows ? 'foo\\x\\bar' : 'foo/x/bar');
            assert.strictEqual(path.join('foo/x/', './bar'),
                isWindows ? 'foo\\x\\bar' : 'foo/x/bar');
            assert.strictEqual(path.join('foo/x/', '.', 'bar'),
                isWindows ? 'foo\\x\\bar' : 'foo/x/bar');
        });

        it('empty and single path cases', () => {
            // Test empty arrays and single paths
            assert.strictEqual(path.join(), '.');
            assert.strictEqual(path.join('.'), '.');
            assert.strictEqual(path.join(''), '.');
            assert.strictEqual(path.join('', ''), '.');
        });

        it('relative path resolution', () => {
            // Test relative path handling
            assert.strictEqual(path.join('/foo', '../../../bar'),
                isWindows ? '\\bar' : '/bar');
            assert.strictEqual(path.join('foo', '../../../bar'),
                isWindows ? '..\\..\\bar' : '../../bar');
            assert.strictEqual(path.join('foo/', '../../../bar'),
                isWindows ? '..\\..\\bar' : '../../bar');
            assert.strictEqual(path.join('foo/x', '../../../bar'),
                isWindows ? '..\\bar' : '../bar');
            assert.strictEqual(path.join('./', '..', '/foo'),
                isWindows ? '..\\foo' : '../foo');
            assert.strictEqual(path.join('./', '..', '..', '/foo'),
                isWindows ? '..\\..\\foo' : '../../foo');
            assert.strictEqual(path.join('.', '..', '..', '/foo'),
                isWindows ? '..\\..\\foo' : '../../foo');
            assert.strictEqual(path.join('', '..', '..', '/foo'),
                isWindows ? '..\\..\\foo' : '../../foo');
        });

        it('dot and current directory handling', () => {
            // Test dot and current directory cases
            assert.strictEqual(path.join('./'),
                isWindows ? '.\\' : './');
            assert.strictEqual(path.join('.', './'),
                isWindows ? '.\\' : './');
            assert.strictEqual(path.join('.', '.', '.'), '.');
            assert.strictEqual(path.join('.', './', '.'), '.');
            assert.strictEqual(path.join('.', '/./', '.'), '.');
            assert.strictEqual(path.join('.', '/////./', '.'), '.');
        });

        it('absolute path handling', () => {
            // Test absolute path handling
            assert.strictEqual(path.join('/.', 'x/b', '..', '/b/c.js'),
                isWindows ? '\\x\\b\\c.js' : '/x/b/c.js');
            assert.strictEqual(path.join('', '/foo'),
                isWindows ? '\\foo' : '/foo');
            assert.strictEqual(path.join('', '', '/foo'),
                isWindows ? '\\foo' : '/foo');
            assert.strictEqual(path.join('foo', '/bar'),
                isWindows ? 'foo\\bar' : 'foo/bar');
        });

        it('root path cases', () => {
            // Test root path handling
            assert.strictEqual(path.join('/'),
                isWindows ? '\\' : '/');
            assert.strictEqual(path.join('/', '.'),
                isWindows ? '\\' : '/');
            assert.strictEqual(path.join('/', '..'),
                isWindows ? '\\' : '/');
            assert.strictEqual(path.join('/', '..', '..'),
                isWindows ? '\\' : '/');
            assert.strictEqual(path.join('/', 'foo'),
                isWindows ? '\\foo' : '/foo');
            assert.strictEqual(path.join('/', '/foo'),
                isWindows ? '\\foo' : '/foo');
            assert.strictEqual(path.join('/', '//foo'),
                isWindows ? '\\foo' : '/foo');
        });

        it('empty string handling', () => {
            // Test empty string handling
            assert.strictEqual(path.join('', '.'), '.');
            assert.strictEqual(path.join('', 'foo'), 'foo');
            assert.strictEqual(path.join('', '', 'foo'), 'foo');
            assert.strictEqual(path.join('foo', ''), 'foo');
            assert.strictEqual(path.join('foo/', ''),
                isWindows ? 'foo\\' : 'foo/');
            assert.strictEqual(path.join('foo', '', '/bar'),
                isWindows ? 'foo\\bar' : 'foo/bar');
            assert.strictEqual(path.join('/', '', '/foo'),
                isWindows ? '\\foo' : '/foo');
            assert.strictEqual(path.join('', '/', 'foo'),
                isWindows ? '\\foo' : '/foo');
            assert.strictEqual(path.join('', '/', '/foo'),
                isWindows ? '\\foo' : '/foo');
        });

        it('space handling', () => {
            // Test paths with spaces
            assert.strictEqual(path.join(' /foo'),
                isWindows ? ' \\foo' : ' /foo');
            assert.strictEqual(path.join(' ', 'foo'),
                isWindows ? ' \\foo' : ' /foo');
            assert.strictEqual(path.join(' ', '.'), ' ');
            assert.strictEqual(path.join(' ', '/'),
                isWindows ? ' \\' : ' /');
            assert.strictEqual(path.join(' ', ''), ' ');
        });

        it('posix specific tests', () => {
            // Test posix specific behavior
            const failures = [];
            const joinTests = [
                [['.', 'x/b', '..', '/b/c.js'], 'x/b/c.js'],
                [[], '.'],
                [['/.', 'x/b', '..', '/b/c.js'], '/x/b/c.js'],
                [['/foo', '../../../bar'], '/bar'],
                [['foo', '../../../bar'], '../../bar'],
                [['foo/', '../../../bar'], '../../bar'],
                [['foo/x', '../../../bar'], '../bar'],
                [['foo/x', './bar'], 'foo/x/bar'],
                [['foo/x/', './bar'], 'foo/x/bar'],
                [['foo/x/', '.', 'bar'], 'foo/x/bar'],
                [['./'], './'],
                [['.', './'], './'],
                [['.', '.', '.'], '.'],
                [['.', './', '.'], '.'],
                [['.', '/./', '.'], '.'],
                [['.', '/////./', '.'], '.'],
                [['.'], '.'],
                [['', '.'], '.'],
                [['', 'foo'], 'foo'],
                [['foo', '/bar'], 'foo/bar'],
                [['', '/foo'], '/foo'],
                [['', '', '/foo'], '/foo'],
                [['', '', 'foo'], 'foo'],
                [['foo', ''], 'foo'],
                [['foo/', ''], 'foo/'],
                [['foo', '', '/bar'], 'foo/bar'],
                [['./', '..', '/foo'], '../foo'],
                [['./', '..', '..', '/foo'], '../../foo'],
                [['.', '..', '..', '/foo'], '../../foo'],
                [['', '..', '..', '/foo'], '../../foo'],
                [['/'], '/'],
                [['/', '.'], '/'],
                [['/', '..'], '/'],
                [['/', '..', '..'], '/'],
                [[''], '.'],
                [['', ''], '.'],
                [[' /foo'], ' /foo'],
                [[' ', 'foo'], ' /foo'],
                [[' ', '.'], ' '],
                [[' ', '/'], ' /'],
                [[' ', ''], ' '],
                [['/', 'foo'], '/foo'],
                [['/', '/foo'], '/foo'],
                [['/', '//foo'], '/foo'],
                [['/', '', '/foo'], '/foo'],
                [['', '/', 'foo'], '/foo'],
                [['', '/', '/foo'], '/foo']
            ];

            joinTests.forEach((test) => {
                var actual = path.posix.join.apply(path.posix, test[0]);
                var expected = test[1];
                var message = 'path.posix.join(' + test[0].map(JSON.stringify).join(',') + ')' + '\n  expect=' + JSON.stringify(expected) + '\n  actual=' + JSON.stringify(actual);
                if (actual !== expected)
                    failures.push('\n' + message);
            });
            assert.equal(failures.length, 0, failures.join(''));
        });

        it('win32 specific UNC paths', () => {
            // Test Win32 UNC paths
            const failures = [];
            const joinTestsWin32 = [
                // UNC path expected
                [['//foo/bar'], '\\\\foo\\bar\\'],
                [['\\\\foo/bar'], '\\\\foo\\bar\\'],
                // UNC path expected - server and share separate
                [['//foo', 'bar'], '\\\\foo\\bar\\'],
                [['//foo/', 'bar'], '\\\\foo\\bar\\'],
                [['//foo', '/bar'], '\\\\foo\\bar\\'],
                // UNC path expected - questionable
                [['//foo', '', 'bar'], '\\\\foo\\bar\\'],
                [['//foo/', '', 'bar'], '\\\\foo\\bar\\'],
                [['//foo/', '', '/bar'], '\\\\foo\\bar\\'],
                // UNC path expected - even more questionable
                [['', '//foo', 'bar'], '\\\\foo\\bar\\'],
                [['', '//foo/', 'bar'], '\\\\foo\\bar\\'],
                [['', '//foo/', '/bar'], '\\\\foo\\bar\\'],
            ];

            joinTestsWin32.forEach((test) => {
                var actual = path.win32.join.apply(path.win32, test[0]);
                var expected = test[1];
                var message = 'path.win32.join(' + test[0].map(JSON.stringify).join(',') + ')' + '\n  expect=' + JSON.stringify(expected) + '\n  actual=' + JSON.stringify(actual);
                if (actual !== expected)
                    failures.push('\n' + message);
            });
            assert.equal(failures.length, 0, failures.join(''));
        });

        it('win32 specific non-UNC paths', () => {
            // Test Win32 non-UNC paths
            const failures = [];
            const joinTestsWin32NonUNC = [
                // No UNC path expected (no double slash in first component)
                [['\\', 'foo/bar'], '\\foo\\bar'],
                [['\\', '/foo/bar'], '\\foo\\bar'],
                [['', '/', '/foo/bar'], '\\foo\\bar'],
                // No UNC path expected (no non-slashes in first component - questionable)
                [['//', 'foo/bar'], '\\foo\\bar'],
                [['//', '/foo/bar'], '\\foo\\bar'],
                [['\\\\', '/', '/foo/bar'], '\\foo\\bar'],
                [['//'], '\\'],  // Fixed: Node.js returns '\\' not '/'
                // No UNC path expected (share name missing - questionable).
                [['//foo'], '\\foo'],  // Fixed: Not UNC without share
                [['//foo/'], '\\foo\\'],  // Fixed: Not UNC without share
                [['//foo', '/'], '\\foo\\'],  // Fixed: Not UNC without share
                [['//foo', '', '/'], '\\foo\\'],  // Fixed: Not UNC without share
                // No UNC path expected (too many leading slashes - questionable)
                [['///foo/bar'], '\\foo\\bar'],
                [['////foo', 'bar'], '\\foo\\bar'],
                [['\\\\\\//foo/bar'], '\\foo\\bar'],
            ];

            joinTestsWin32NonUNC.forEach((test) => {
                var actual = path.win32.join.apply(path.win32, test[0]);
                var expected = test[1];
                var message = 'path.win32.join(' + test[0].map(JSON.stringify).join(',') + ')' + '\n  expect=' + JSON.stringify(expected) + '\n  actual=' + JSON.stringify(actual);
                if (actual !== expected)
                    failures.push('\n' + message);
            });
            assert.equal(failures.length, 0, failures.join(''));
        });

        it('win32 drive paths', () => {
            // Test Win32 drive-relative vs drive-absolute paths
            const failures = [];
            const driveTests = [
                [['c:'], 'c:.'],
                [['c:.'], 'c:.'],
                [['c:', ''], 'c:.'],
                [['', 'c:'], 'c:.'],
                [['c:.', '/'], 'c:.\\'],
                [['c:.', 'file'], 'c:file'],
                [['c:', '/'], 'c:\\'],
                [['c:', 'file'], 'c:\\file']
            ];

            driveTests.forEach((test) => {
                var actual = path.win32.join.apply(path.win32, test[0]);
                var expected = test[1];
                var message = 'path.win32.join(' + test[0].map(JSON.stringify).join(',') + ')' + '\n  expect=' + JSON.stringify(expected) + '\n  actual=' + JSON.stringify(actual);
                if (actual !== expected)
                    failures.push('\n' + message);
            });
            assert.equal(failures.length, 0, failures.join(''));
        });

        it('current platform comprehensive test', () => {
            // Test comprehensive scenarios for current platform
            const failures = [];
            const joinTests = [
                [['.', 'x/b', '..', '/b/c.js'], 'x/b/c.js'],
                [[], '.'],
                [['/.', 'x/b', '..', '/b/c.js'], '/x/b/c.js'],
                [['/foo', '../../../bar'], '/bar'],
                [['foo', '../../../bar'], '../../bar'],
                [['foo/', '../../../bar'], '../../bar'],
                [['foo/x', '../../../bar'], '../bar'],
                [['foo/x', './bar'], 'foo/x/bar'],
                [['foo/x/', './bar'], 'foo/x/bar'],
                [['foo/x/', '.', 'bar'], 'foo/x/bar'],
                [['./'], './'],
                [['.', './'], './'],
                [['.', '.', '.'], '.'],
                [['.', './', '.'], '.'],
                [['.', '/./', '.'], '.'],
                [['.', '/////./', '.'], '.'],
                [['.'], '.'],
                [['', '.'], '.'],
                [['', 'foo'], 'foo'],
                [['foo', '/bar'], 'foo/bar'],
                [['', '/foo'], '/foo'],
                [['', '', '/foo'], '/foo'],
                [['', '', 'foo'], 'foo'],
                [['foo', ''], 'foo'],
                [['foo/', ''], 'foo/'],
                [['foo', '', '/bar'], 'foo/bar'],
                [['./', '..', '/foo'], '../foo'],
                [['./', '..', '..', '/foo'], '../../foo'],
                [['.', '..', '..', '/foo'], '../../foo'],
                [['', '..', '..', '/foo'], '../../foo'],
                [['/'], '/'],
                [['/', '.'], '/'],
                [['/', '..'], '/'],
                [['/', '..', '..'], '/'],
                [[''], '.'],
                [['', ''], '.'],
                [[' /foo'], ' /foo'],
                [[' ', 'foo'], ' /foo'],
                [[' ', '.'], ' '],
                [[' ', '/'], ' /'],
                [[' ', ''], ' '],
                [['/', 'foo'], '/foo'],
                [['/', '/foo'], '/foo'],
                [['/', '//foo'], '/foo'],
                [['/', '', '/foo'], '/foo'],
                [['', '/', 'foo'], '/foo'],
                [['', '/', '/foo'], '/foo']
            ];

            // path.join
            joinTests.forEach((test) => {
                var actual = path.join.apply(path, test[0]);
                var expected = isWindows ? test[1].replace(/\//g, '\\') : test[1];
                var message = 'path.join(' + test[0].map(JSON.stringify).join(',') + ')' + '\n  expect=' + JSON.stringify(expected) + '\n  actual=' + JSON.stringify(actual);
                if (actual !== expected)
                    failures.push('\n' + message);
            });
            assert.equal(failures.length, 0, failures.join(''));
        });

        it('drive mixing edge cases', () => {
            // Test drive mixing on Windows
            if (isWindows) {
                assert.equal(path.join('c:/path1', 'c:path2'), 'c:\\path1\\c:path2');
                assert.equal(path.join('c:/path1', 'd:path2'), 'c:\\path1\\d:path2');
            }

            assert.equal(path.win32.join('c:/path1', 'c:path2'), 'c:\\path1\\c:path2');
            assert.equal(path.win32.join('c:/path1', 'd:path2'), 'c:\\path1\\d:path2');
        });
    });

    it('resolve', () => {
        const failures = [];
        const slashRE = /\//g;
        const backslashRE = /\\/g;

        const resolveTests = [
            [path.win32.resolve,
            // arguments                               result
            [
                [
                    ['c:/blah\\blah', 'd:/games', 'c:../a'], 'c:\\blah\\a'
                ],
                [
                    ['c:/ignore', 'd:\\a/b\\c/d', '\\e.exe'], 'd:\\e.exe'
                ],
                [
                    ['c:/ignore', 'c:/some/file'], 'c:\\some\\file'
                ],
                [
                    ['d:/ignore', 'd:some/dir//'], 'd:\\ignore\\some\\dir'
                ],
                [
                    ['.'], process.cwd()
                ],
                [
                    ['//server/share', '..', 'relative\\'], '\\\\server\\share\\relative'
                ],
                [
                    ['c:/', '//'], 'c:\\'
                ],
                [
                    ['c:/', '//dir'], 'c:\\dir'
                ],
                [
                    ['c:/', '//server/share'], '\\\\server\\share\\'
                ],
                [
                    ['c:/', '//server//share'], '\\\\server\\share\\'
                ],
                [
                    ['c:/', '///some//dir'], 'c:\\some\\dir'
                ],
                [
                    ['C:\\foo\\tmp.3\\', '..\\tmp.3\\cycles\\root.js'],
                    'C:\\foo\\tmp.3\\cycles\\root.js'
                ]
            ],
            [
                ['c:/', 'C://'], 'C:\\'
            ],
            [
                ['C:/', 'c://'], 'c:\\'
            ],
            ],
            [path.posix.resolve,
            // arguments                    result
            [
                [
                    ['/var/lib', '../', 'file/'], '/var/file'
                ],
                [
                    ['/var/lib', '/../', 'file/'], '/file'
                ],
                [
                    ['a/b/c/', '../../..'],
                    // On Windows, posix.resolve will return Unix-style paths without drive letter
                    isWindows ? process.cwd().replace(/\\/g, '/').replace(/^[A-Z]:/, '') : process.cwd()
                ],
                [
                    ['.'],
                    // On Windows, posix.resolve will return Unix-style paths without drive letter
                    isWindows ? process.cwd().replace(/\\/g, '/').replace(/^[A-Z]:/, '') : process.cwd()
                ],
                [
                    ['/some/dir', '.', '/absolute/'], '/absolute'
                ],
                [
                    ['/foo/tmp.3/', '../tmp.3/cycles/root.js'], '/foo/tmp.3/cycles/root.js'
                ]
            ]
            ]
        ];
        resolveTests.forEach((test) => {
            const resolve = test[0];
            test[1].forEach((test) => {
                const actual = resolve.apply(null, test[0]);
                let actualAlt;
                const os = resolve === path.win32.resolve ? 'win32' : 'posix';
                if (resolve === path.win32.resolve && !isWindows)
                    actualAlt = actual.replace(backslashRE, '/');
                else if (resolve !== path.win32.resolve && isWindows)
                    actualAlt = actual.replace(slashRE, '\\');

                const expected = test[1];
                const message =
                    `path.${os}.resolve(${test[0].map(JSON.stringify).join(',')})\n  expect=${JSON.stringify(expected)}\n  actual=${JSON.stringify(actual)}`;
                if (actual !== expected && actualAlt !== expected)
                    failures.push(`\n${message}`);
            });
        });
        assert.strictEqual(failures.length, 0, failures.join(''));
    });

    it('root resolve', () => {
        const cwd = process.cwd();
        process.chdir('/');
        assert.equal(path.resolve('a/b/c/', '../../..'), process.cwd());
        process.chdir(cwd);
    });

    describe('relative', () => {
        it('win32 basic cases', () => {
            // Test basic Win32 relative path calculations
            assert.strictEqual(path.win32.relative('c:/aaaa/bbbb', 'c:/aaaa'), '..');
            assert.strictEqual(path.win32.relative('c:/aaaa/bbbb', 'c:/aaaa/bbbb'), '');
            assert.strictEqual(path.win32.relative('c:/aaaa/bbbb', 'c:/aaaa/cccc'), '..\\cccc');
            assert.strictEqual(path.win32.relative('c:/aaaa/', 'c:/aaaa/cccc'), 'cccc');
            assert.strictEqual(path.win32.relative('c:/', 'c:\\aaaa\\bbbb'), 'aaaa\\bbbb');
        });

        it('win32 paths that need resolving before they can be compared', () => {
            // Resolving prepends the working directory (and the current drive for
            // a drive-less absolute path), so the strings compared are longer than
            // the ones passed in. The relative tail is cut by offsets from the
            // resolved strings: cutting the original spelling at them returned a
            // suffix of the wrong length (`ckages/m` for the last case on win32)
            assert.strictEqual(path.win32.relative('proj', 'proj/packages/m'), 'packages\\m');
            assert.strictEqual(path.win32.relative('proj', 'proj/packages/x'), 'packages\\x');
            assert.strictEqual(path.win32.relative('C:/AaAa', 'C:/AaAa/BbBb'), 'BbBb');
        });

        it('win32 cross drive cases', () => {
            // Test cross-drive relative paths
            assert.strictEqual(path.win32.relative('c:/blah\\blah', 'd:/games'), 'd:\\games');
            assert.strictEqual(path.win32.relative('c:/aaaa/bbbb', 'd:\\'), 'd:\\');
        });

        it('win32 case insensitive paths', () => {
            // Test case insensitive behavior
            assert.strictEqual(path.win32.relative('c:/AaAa/bbbb', 'c:/aaaa/bbbb'), '');
        });

        it('win32 complex nested paths', () => {
            // Test complex nested path scenarios
            assert.strictEqual(path.win32.relative('c:/aaaa/bbbb', 'c:/cccc'), '..\\..\\cccc');
            assert.strictEqual(path.win32.relative('c:/aaaaa/', 'c:/aaaa/cccc'), '..\\aaaa\\cccc');
            assert.strictEqual(path.win32.relative('C:\\foo\\bar\\baz\\quux', 'C:\\'), '..\\..\\..\\..');
            assert.strictEqual(path.win32.relative('C:\\foo\\test', 'C:\\foo\\test\\bar\\package.json'), 'bar\\package.json');
        });

        it('win32 similar path names', () => {
            // Test paths with similar names
            assert.strictEqual(path.win32.relative('C:\\foo\\bar\\baz-quux', 'C:\\foo\\bar\\baz'), '..\\baz');
            assert.strictEqual(path.win32.relative('C:\\foo\\bar\\baz', 'C:\\foo\\bar\\baz-quux'), '..\\baz-quux');
            assert.strictEqual(path.win32.relative('C:\\baz-quux', 'C:\\baz'), '..\\baz');
            assert.strictEqual(path.win32.relative('C:\\baz', 'C:\\baz-quux'), '..\\baz-quux');
        });

        it('win32 UNC paths', () => {
            // Test UNC path scenarios
            assert.strictEqual(path.win32.relative('\\\\foo\\bar', '\\\\foo\\bar\\baz'), 'baz');
            assert.strictEqual(path.win32.relative('\\\\foo\\bar\\baz', '\\\\foo\\bar'), '..');
            assert.strictEqual(path.win32.relative('\\\\foo\\bar\\baz-quux', '\\\\foo\\bar\\baz'), '..\\baz');
            assert.strictEqual(path.win32.relative('\\\\foo\\bar\\baz', '\\\\foo\\bar\\baz-quux'), '..\\baz-quux');
            assert.strictEqual(path.win32.relative('\\\\foo\\baz-quux', '\\\\foo\\baz'), '..\\baz');
            assert.strictEqual(path.win32.relative('\\\\foo\\baz', '\\\\foo\\baz-quux'), '..\\baz-quux');
        });

        it('win32 cross filesystem types', () => {
            // Test cross filesystem type scenarios
            assert.strictEqual(path.win32.relative('C:\\baz', '\\\\foo\\bar\\baz'), '\\\\foo\\bar\\baz');
            assert.strictEqual(path.win32.relative('\\\\foo\\bar\\baz', 'C:\\baz'), 'C:\\baz');
        });

        it('posix basic cases', () => {
            // Test basic POSIX relative path calculations
            assert.strictEqual(path.posix.relative('/var/lib', '/var'), '..');
            assert.strictEqual(path.posix.relative('/var/lib', '/var/lib'), '');
            assert.strictEqual(path.posix.relative('/var/lib', '/var/apache'), '../apache');
            assert.strictEqual(path.posix.relative('/var/', '/var/lib'), 'lib');
            assert.strictEqual(path.posix.relative('/', '/var/lib'), 'var/lib');
        });

        it('posix complex nested paths', () => {
            // Test complex nested path scenarios
            assert.strictEqual(path.posix.relative('/var/lib', '/bin'), '../../bin');
            assert.strictEqual(path.posix.relative('/foo/test', '/foo/test/bar/package.json'), 'bar/package.json');
            assert.strictEqual(path.posix.relative('/Users/a/web/b/test/mails', '/Users/a/web/b'), '../..');
        });

        it('posix similar path names', () => {
            // Test paths with similar names
            assert.strictEqual(path.posix.relative('/foo/bar/baz-quux', '/foo/bar/baz'), '../baz');
            assert.strictEqual(path.posix.relative('/foo/bar/baz', '/foo/bar/baz-quux'), '../baz-quux');
            assert.strictEqual(path.posix.relative('/baz-quux', '/baz'), '../baz');
            assert.strictEqual(path.posix.relative('/baz', '/baz-quux'), '../baz-quux');
        });

        it('comprehensive test matrix', () => {
            // Test comprehensive matrix for both platforms
            const failures = [];

            const relativeTests = [
                [path.win32.relative, [
                    ['c:/blah\\blah', 'd:/games', 'd:\\games'],
                    ['c:/aaaa/bbbb', 'c:/aaaa', '..'],
                    ['c:/aaaa/bbbb', 'c:/cccc', '..\\..\\cccc'],
                    ['c:/aaaa/bbbb', 'c:/aaaa/bbbb', ''],
                    ['c:/aaaa/bbbb', 'c:/aaaa/cccc', '..\\cccc'],
                    ['c:/aaaa/', 'c:/aaaa/cccc', 'cccc'],
                    ['c:/', 'c:\\aaaa\\bbbb', 'aaaa\\bbbb'],
                    ['c:/aaaa/bbbb', 'd:\\', 'd:\\'],
                    ['c:/AaAa/bbbb', 'c:/aaaa/bbbb', ''],
                    ['c:/aaaaa/', 'c:/aaaa/cccc', '..\\aaaa\\cccc'],
                    ['C:\\foo\\bar\\baz\\quux', 'C:\\', '..\\..\\..\\..'],
                    ['C:\\foo\\test', 'C:\\foo\\test\\bar\\package.json', 'bar\\package.json'],
                    ['C:\\foo\\bar\\baz-quux', 'C:\\foo\\bar\\baz', '..\\baz'],
                    ['C:\\foo\\bar\\baz', 'C:\\foo\\bar\\baz-quux', '..\\baz-quux'],
                    ['\\\\foo\\bar', '\\\\foo\\bar\\baz', 'baz'],
                    ['\\\\foo\\bar\\baz', '\\\\foo\\bar', '..'],
                    ['\\\\foo\\bar\\baz-quux', '\\\\foo\\bar\\baz', '..\\baz'],
                    ['\\\\foo\\bar\\baz', '\\\\foo\\bar\\baz-quux', '..\\baz-quux'],
                    ['C:\\baz-quux', 'C:\\baz', '..\\baz'],
                    ['C:\\baz', 'C:\\baz-quux', '..\\baz-quux'],
                    ['\\\\foo\\baz-quux', '\\\\foo\\baz', '..\\baz'],
                    ['\\\\foo\\baz', '\\\\foo\\baz-quux', '..\\baz-quux'],
                    ['C:\\baz', '\\\\foo\\bar\\baz', '\\\\foo\\bar\\baz'],
                    ['\\\\foo\\bar\\baz', 'C:\\baz', 'C:\\baz']
                ]],
                [path.posix.relative, [
                    ['/var/lib', '/var', '..'],
                    ['/var/lib', '/bin', '../../bin'],
                    ['/var/lib', '/var/lib', ''],
                    ['/var/lib', '/var/apache', '../apache'],
                    ['/var/', '/var/lib', 'lib'],
                    ['/', '/var/lib', 'var/lib'],
                    ['/foo/test', '/foo/test/bar/package.json', 'bar/package.json'],
                    ['/Users/a/web/b/test/mails', '/Users/a/web/b', '../..'],
                    ['/foo/bar/baz-quux', '/foo/bar/baz', '../baz'],
                    ['/foo/bar/baz', '/foo/bar/baz-quux', '../baz-quux'],
                    ['/baz-quux', '/baz', '../baz'],
                    ['/baz', '/baz-quux', '../baz-quux']
                ]]
            ];

            relativeTests.forEach((test) => {
                const relative = test[0];
                test[1].forEach((test) => {
                    const actual = relative(test[0], test[1]);
                    const expected = test[2];
                    const os = relative === path.win32.relative ? 'win32' : 'posix';
                    const message = `path.${os}.relative(${test.slice(0, 2).map(JSON.stringify).join(',')})\n  expect=${JSON.stringify(expected)}\n  actual=${JSON.stringify(actual)}`;
                    if (actual !== expected)
                        failures.push(`\n${message}`);
                });
            });
            assert.strictEqual(failures.length, 0, failures.join(''));
        });
    });

    if (isFibjs)
        it("fullpath", () => {
            assert.equal(path.join(process.cwd(), "not_exists"), path.fullpath("not_exists"));
            assert.equal(path.join(process.cwd(), "not_exists"), path.posix.fullpath("not_exists"));
            if (isWindows) {
                assert.equal(path.join(process.cwd(), "not_exists"), path.win32.fullpath("not_exists"));
            }
        });



    it('zero', () => {
        const pwd = process.cwd();

        // join will internally ignore all the zero-length strings and it will return
        // '.' if the joined string is a zero-length string.
        assert.strictEqual(path.posix.join(''), '.');
        assert.strictEqual(path.posix.join('', ''), '.');
        assert.strictEqual(path.win32.join(''), '.');
        assert.strictEqual(path.win32.join('', ''), '.');
        assert.strictEqual(path.join(pwd), pwd);
        assert.strictEqual(path.join(pwd, ''), pwd);

        // normalize will return '.' if the input is a zero-length string
        assert.strictEqual(path.posix.normalize(''), '.');
        assert.strictEqual(path.win32.normalize(''), '.');
        assert.strictEqual(path.normalize(pwd), pwd);

        // Since '' is not a valid path in any of the common environments, return false
        assert.strictEqual(path.posix.isAbsolute(''), false);
        assert.strictEqual(path.win32.isAbsolute(''), false);

        // resolve, internally ignores all the zero-length strings and returns the
        // current working directory
        assert.strictEqual(path.resolve(''), pwd);
        assert.strictEqual(path.resolve('', ''), pwd);

        // relative, internally calls resolve. So, '' is actually the current directory
        assert.strictEqual(path.relative('', pwd), '');
        assert.strictEqual(path.relative(pwd, ''), '');
        assert.strictEqual(path.relative(pwd, pwd), '');
    });

    it("toNamespacedPath", () => {
        const file1 = '\\\\psf\\Home\\Documents\\workspace';
        const file2 = 'c:\\Home\\Documents\\workspace';
        const resolvedFile1 = path.resolve(file1);
        const resolvedFile2 = path.resolve(file2);

        if (isWindows) {
            assert.strictEqual(`\\\\?\\UNC${resolvedFile1.slice(1)}`,
                path.toNamespacedPath(file1));
            assert.strictEqual(`\\\\?\\${resolvedFile2}`,
                path.toNamespacedPath(`\\\\?\\${file2}`));
            assert.strictEqual('\\\\?\\UNC\\someserver\\someshare\\somefile',
                path.toNamespacedPath(
                    '\\\\someserver\\someshare\\somefile'));
            assert.strictEqual('\\\\?\\UNC\\someserver\\someshare\\somefile', path
                .toNamespacedPath('\\\\?\\UNC\\someserver\\someshare\\somefile'));
            assert.strictEqual('\\\\.\\pipe\\somepipe',
                path.toNamespacedPath('\\\\.\\pipe\\somepipe'));
        }

        assert.strictEqual(path.toNamespacedPath(null), isFibjs ? undefined : null);
        assert.strictEqual(path.toNamespacedPath(100), 100);
        assert.strictEqual(path.toNamespacedPath(path), path);
        assert.strictEqual(path.toNamespacedPath(false), false);
        assert.strictEqual(path.toNamespacedPath(true), true);

        const emptyObj = {};
        assert.strictEqual(path.posix.toNamespacedPath('/foo/bar'), '/foo/bar');
        assert.strictEqual(path.posix.toNamespacedPath('foo/bar'), 'foo/bar');
        assert.strictEqual(path.posix.toNamespacedPath(null), isFibjs ? undefined : null);
        assert.strictEqual(path.posix.toNamespacedPath(true), true);
        assert.strictEqual(path.posix.toNamespacedPath(1), 1);
        assert.strictEqual(path.posix.toNamespacedPath(), undefined);
        assert.strictEqual(path.posix.toNamespacedPath(emptyObj), emptyObj);
        if (isWindows) {
            // These tests cause resolve() to insert the cwd, so we cannot test them from
            // non-Windows platforms (easily)
            assert.strictEqual(path.win32.toNamespacedPath('foo\\bar').toLowerCase(),
                `\\\\?\\${process.cwd().toLowerCase()}\\foo\\bar`);
            assert.strictEqual(path.win32.toNamespacedPath('foo/bar').toLowerCase(),
                `\\\\?\\${process.cwd().toLowerCase()}\\foo\\bar`);
            // const currentDeviceLetter = path.parse(process.cwd()).root.substring(0, 2);
            // assert.strictEqual(
            //     path.win32.toNamespacedPath(currentDeviceLetter).toLowerCase(),
            //     `\\\\?\\${process.cwd().toLowerCase()}`);
            // assert.strictEqual(path.win32.toNamespacedPath('C').toLowerCase(),
            //     `\\\\?\\${process.cwd().toLowerCase()}\\c`);
        }
        assert.strictEqual(path.win32.toNamespacedPath('C:\\foo'), '\\\\?\\C:\\foo');
        assert.strictEqual(path.win32.toNamespacedPath('C:/foo'), '\\\\?\\C:\\foo');
        assert.strictEqual(path.win32.toNamespacedPath('\\\\foo\\bar'),
            '\\\\?\\UNC\\foo\\bar\\');
        assert.strictEqual(path.win32.toNamespacedPath('//foo//bar'),
            '\\\\?\\UNC\\foo\\bar\\');
        assert.strictEqual(path.win32.toNamespacedPath('\\\\?\\foo'),
            isWindows ? '\\\\?\\foo\\' : '\\\\?\\foo');
        assert.strictEqual(path.win32.toNamespacedPath('\\\\?\\c:\\Windows/System'), '\\\\?\\c:\\Windows\\System');
        assert.strictEqual(path.win32.toNamespacedPath(null), isFibjs ? undefined : null);
        assert.strictEqual(path.win32.toNamespacedPath(true), true);
        assert.strictEqual(path.win32.toNamespacedPath(1), 1);
        assert.strictEqual(path.win32.toNamespacedPath(), undefined);
        assert.strictEqual(path.win32.toNamespacedPath(emptyObj), emptyObj);
    });

    it('separator and delimiter', () => {
        // Test path separators
        assert.strictEqual(path.win32.sep, '\\');
        assert.strictEqual(path.posix.sep, '/');

        // Test path delimiters
        assert.strictEqual(path.win32.delimiter, ';');
        assert.strictEqual(path.posix.delimiter, ':');

        // Test current platform matches
        if (isWindows) {
            assert.strictEqual(path, path.win32);
        } else {
            assert.strictEqual(path, path.posix);
        }
    });

    it('posix/win32 exists', () => {
        // Test that path.posix and path.win32 exist and are accessible
        assert.strictEqual(require('path').posix, path.posix);
        assert.strictEqual(require('path').win32, path.win32);

        // Test alternative import methods (Node.js compatibility)
        assert.strictEqual(require('path/posix'), path.posix);
        assert.strictEqual(require('node:path/posix'), path.posix);
        assert.strictEqual(require('path/win32'), path.win32);
        assert.strictEqual(require('node:path/win32'), path.win32);

        // On each platform the default path module is the matching flavor
        if (isWindows) {
            assert.strictEqual(require('path'), path.win32);
            assert.strictEqual(require('path/win32'), require('path'));
        } else {
            assert.strictEqual(require('path'), path.posix);
            assert.strictEqual(require('path/posix'), require('path'));
        }
    });

    it('posix relative on windows edge case', () => {
        // Refs: https://github.com/nodejs/node/issues/13683
        const relativePath = path.posix.relative('a/b/c', '../../x');
        assert.match(relativePath, /^(\.\.\/){3,5}x$/);
    });

    it('path.sep and path.delimiter', () => {
        // Test path.sep 
        assert.strictEqual(path.win32.sep, '\\');
        assert.strictEqual(path.posix.sep, '/');

        // Test path.delimiter
        assert.strictEqual(path.win32.delimiter, ';');
        assert.strictEqual(path.posix.delimiter, ':');

        // Test current platform
        if (isWindows) {
            assert.strictEqual(path.sep, '\\');
            assert.strictEqual(path.delimiter, ';');
        } else {
            assert.strictEqual(path.sep, '/');
            assert.strictEqual(path.delimiter, ':');
        }
    });

    it('additional edge cases', () => {
        // Test some edge cases found in Node.js tests

        // Empty path segments in join
        assert.strictEqual(path.posix.join('a', '', 'b'), 'a/b');
        assert.strictEqual(path.win32.join('a', '', 'b'), 'a\\b');

        // Multiple separators
        assert.strictEqual(path.posix.normalize('a//b//c'), 'a/b/c');
        assert.strictEqual(path.win32.normalize('a\\\\b\\\\c'), 'a\\b\\c');

        // Root directory handling
        assert.strictEqual(path.posix.resolve('/'), '/');
        assert.strictEqual(path.win32.resolve('C:\\'), 'C:\\');

        // Relative with same paths
        assert.strictEqual(path.posix.relative('/a', '/a'), '');
        assert.strictEqual(path.win32.relative('C:\\a', 'C:\\a'), '');
    });
});
