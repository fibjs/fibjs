const { describe, it } = require('node:test');
const assert = require('assert');

var path = require('path');

var isWindows = process.platform === 'win32';
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

describe('path', () => {
    it('win32/posix', () => {
        if (isWindows)
            assert.equal(path, path.win32);
        else
            assert.equal(path, path.posix);
    });

    describe('basename', () => {
        it('basic functionality', () => {
            // Test basic basename extraction
            assert.strictEqual(path.basename(__filename), 'path_test.js');
            assert.strictEqual(path.basename(__filename, '.js'), 'path_test');
            assert.strictEqual(path.basename('/dir/basename.ext'), 'basename.ext');
            assert.strictEqual(path.basename('/basename.ext'), 'basename.ext');
            assert.strictEqual(path.basename('basename.ext'), 'basename.ext');
            assert.strictEqual(path.basename('/aaa/bbb'), 'bbb');
            assert.strictEqual(path.basename('/aaa/'), 'aaa');
            assert.strictEqual(path.basename('/aaa/b'), 'b');
            assert.strictEqual(path.basename('/a/b'), 'b');
        });

        it('extension removal', () => {
            // Test extension parameter functionality
            assert.strictEqual(path.basename('.js', '.js'), '');
            assert.strictEqual(path.basename('js', '.js'), 'js');
            assert.strictEqual(path.basename('file.js', '.ts'), 'file.js');
            assert.strictEqual(path.basename('file', '.js'), 'file');
            assert.strictEqual(path.basename('file.js.old', '.js.old'), 'file');
            assert.strictEqual(path.basename('a', 'a'), '');
        });

        it('trailing slash handling', () => {
            // Test handling of trailing slashes
            assert.strictEqual(path.basename('basename.ext/'), 'basename.ext');
            assert.strictEqual(path.basename('basename.ext//'), 'basename.ext');
        });

        it('edge cases', () => {
            // Test edge cases and empty inputs
            assert.strictEqual(path.basename(''), '');
            assert.strictEqual(path.basename('//a'), 'a');
        });

        it('extension matching edge cases', () => {
            // Test various extension matching scenarios
            assert.strictEqual(path.basename('aaa/bbb', '/bbb'), 'bbb');
            assert.strictEqual(path.basename('aaa/bbb', 'a/bbb'), 'bbb');
            assert.strictEqual(path.basename('aaa/bbb', 'bbb'), 'bbb');
            assert.strictEqual(path.basename('aaa/bbb//', 'bbb'), 'bbb');
            assert.strictEqual(path.basename('aaa/bbb', 'bb'), 'b');
            assert.strictEqual(path.basename('aaa/bbb', 'b'), 'bb');
            assert.strictEqual(path.basename('/aaa/bbb', '/bbb'), 'bbb');
            assert.strictEqual(path.basename('/aaa/bbb', 'a/bbb'), 'bbb');
            assert.strictEqual(path.basename('/aaa/bbb', 'bbb'), 'bbb');
            assert.strictEqual(path.basename('/aaa/bbb//', 'bbb'), 'bbb');
            assert.strictEqual(path.basename('/aaa/bbb', 'bb'), 'b');
            assert.strictEqual(path.basename('/aaa/bbb', 'b'), 'bb');
        });

        it('posix specific behavior', () => {
            // Test POSIX-specific behavior (backslashes are regular characters)
            function testPosix(fn) {
                assert.strictEqual(fn('\\dir\\basename.ext'),
                    '\\dir\\basename.ext');
                assert.strictEqual(fn('\\basename.ext'), '\\basename.ext');
                assert.strictEqual(fn('basename.ext'), 'basename.ext');
                assert.strictEqual(fn('basename.ext\\'), 'basename.ext\\');
                assert.strictEqual(fn('basename.ext\\\\'), 'basename.ext\\\\');
                assert.strictEqual(fn('foo'), 'foo');
            }

            testPosix(path.posix.basename.bind(path.posix));

            // POSIX filenames may include control characters
            // c.f. http://www.dwheeler.com/essays/fixing-unix-linux-filenames.html
            const controlCharFilename = `Icon${String.fromCharCode(13)}`;
            assert.strictEqual(path.posix.basename(`/a/b/${controlCharFilename}`),
                controlCharFilename);
        });

        it('win32 specific behavior', () => {
            // Test Win32-specific behavior (backslashes are path separators)
            function testWin32(fn) {
                assert.strictEqual(fn('\\dir\\basename.ext'), 'basename.ext');
                assert.strictEqual(fn('\\basename.ext'), 'basename.ext');
                assert.strictEqual(fn('basename.ext'), 'basename.ext');
                assert.strictEqual(fn('basename.ext\\'), 'basename.ext');
                assert.strictEqual(fn('basename.ext\\\\'), 'basename.ext');
                assert.strictEqual(fn('foo'), 'foo');
                assert.strictEqual(fn('aaa\\bbb', '\\bbb'), 'bbb');
                assert.strictEqual(fn('aaa\\bbb', 'a\\bbb'), 'bbb');
                assert.strictEqual(fn('aaa\\bbb', 'bbb'), 'bbb');
                assert.strictEqual(fn('aaa\\bbb\\\\\\\\', 'bbb'), 'bbb');
                assert.strictEqual(fn('aaa\\bbb', 'bb'), 'b');
                assert.strictEqual(fn('aaa\\bbb', 'b'), 'bb');
                assert.strictEqual(fn('C:'), '');
                assert.strictEqual(fn('C:.'), '.');
                assert.strictEqual(fn('C:\\'), '');
                assert.strictEqual(fn('C:\\dir\\base.ext'), 'base.ext');
                assert.strictEqual(fn('C:\\basename.ext'), 'basename.ext');
                assert.strictEqual(fn('C:basename.ext'), 'basename.ext');
                assert.strictEqual(fn('C:basename.ext\\'), 'basename.ext');
                assert.strictEqual(fn('C:basename.ext\\\\'), 'basename.ext');
                assert.strictEqual(fn('C:foo'), 'foo');
                assert.strictEqual(fn('file:stream'), 'file:stream');
            }

            testWin32(path.win32.basename.bind(path.win32));
            assert.strictEqual(path.win32.basename('a', 'a'), '');
        });

        it('current platform behavior', () => {
            // Test current platform behavior
            if (isWindows) {
                function testWin32(fn) {
                    assert.strictEqual(fn('\\dir\\basename.ext'), 'basename.ext');
                    assert.strictEqual(fn('\\basename.ext'), 'basename.ext');
                    assert.strictEqual(fn('basename.ext'), 'basename.ext');
                    assert.strictEqual(fn('basename.ext\\'), 'basename.ext');
                    assert.strictEqual(fn('basename.ext\\\\'), 'basename.ext');
                    assert.strictEqual(fn('foo'), 'foo');
                }
                testWin32(path.basename.bind(path));
            } else {
                function testPosix(fn) {
                    assert.strictEqual(fn('\\dir\\basename.ext'),
                        '\\dir\\basename.ext');
                    assert.strictEqual(fn('\\basename.ext'), '\\basename.ext');
                    assert.strictEqual(fn('basename.ext'), 'basename.ext');
                    assert.strictEqual(fn('basename.ext\\'), 'basename.ext\\');
                    assert.strictEqual(fn('basename.ext\\\\'), 'basename.ext\\\\');
                    assert.strictEqual(fn('foo'), 'foo');
                }
                testPosix(path.basename.bind(path));
            }
        });
    });

    describe('extname', () => {
        it('basic functionality', () => {
            // Test basic extname extraction
            assert.strictEqual(path.extname(__filename), '.js');
            assert.strictEqual(path.extname('file.ext'), '.ext');
            assert.strictEqual(path.extname('/path/to/file.ext'), '.ext');
            assert.strictEqual(path.extname('/path.to/file.ext'), '.ext');
            assert.strictEqual(path.extname('/path/to/f.ext'), '.ext');
            assert.strictEqual(path.extname('file.ext.ext'), '.ext');
            assert.strictEqual(path.extname('/file.ext'), '.ext');
        });

        it('no extension cases', () => {
            // Test cases where there is no extension
            assert.strictEqual(path.extname(''), '');
            assert.strictEqual(path.extname('/path/to/file'), '');
            assert.strictEqual(path.extname('/path.to/file'), '');
            assert.strictEqual(path.extname('file'), '');
            assert.strictEqual(path.extname('/file'), '');
            assert.strictEqual(path.extname('file/'), '');
            assert.strictEqual(path.extname('file//'), '');
        });

        it('dot files and edge cases', () => {
            // Test dotfiles and special cases
            assert.strictEqual(path.extname('.file'), '');
            assert.strictEqual(path.extname('.file.ext'), '.ext');
            assert.strictEqual(path.extname('/.file'), '');
            assert.strictEqual(path.extname('/.file.ext'), '.ext');
            assert.strictEqual(path.extname('/path.to/.file'), '');
            assert.strictEqual(path.extname('/path.to/.file.ext'), '.ext');
            assert.strictEqual(path.extname('.'), '');
            assert.strictEqual(path.extname('./'), '');
        });

        it('double dot cases', () => {
            // Test cases with double dots
            assert.strictEqual(path.extname('/path/to/..ext'), '.ext');
            assert.strictEqual(path.extname('/path/to/..'), '');
            assert.strictEqual(path.extname('..'), '');
            assert.strictEqual(path.extname('../'), '');
            assert.strictEqual(path.extname('..file.ext'), '.ext');
            assert.strictEqual(path.extname('..file'), '.file');
            assert.strictEqual(path.extname('..file.'), '.');
            assert.strictEqual(path.extname('..file..'), '.');
        });

        it('multiple dots and special patterns', () => {
            // Test multiple dots and special patterns
            assert.strictEqual(path.extname('...'), '.');
            assert.strictEqual(path.extname('...ext'), '.ext');
            assert.strictEqual(path.extname('....'), '.');
            assert.strictEqual(path.extname('file.'), '.');
            assert.strictEqual(path.extname('.file.'), '.');
            assert.strictEqual(path.extname('.file..'), '.');
        });

        it('trailing slashes with extensions', () => {
            // Test extensions with trailing slashes
            assert.strictEqual(path.extname('file.ext/'), '.ext');
            assert.strictEqual(path.extname('file.ext//'), '.ext');
            assert.strictEqual(path.extname('file./'), '.');
            assert.strictEqual(path.extname('file.//'), '.');
        });

        it('cross-platform test matrix', () => {
            // Test matrix for both platforms
            const failures = [];
            const slashRE = /\//g;

            const testCases = [
                [__filename, '.js'],
                ['', ''],
                ['/path/to/file', ''],
                ['/path/to/file.ext', '.ext'],
                ['/path.to/file.ext', '.ext'],
                ['/path.to/file', ''],
                ['/path.to/.file', ''],
                ['/path.to/.file.ext', '.ext'],
                ['/path/to/f.ext', '.ext'],
                ['/path/to/..ext', '.ext'],
                ['/path/to/..', ''],
                ['file', ''],
                ['file.ext', '.ext'],
                ['.file', ''],
                ['.file.ext', '.ext'],
                ['/file', ''],
                ['/file.ext', '.ext'],
                ['/.file', ''],
                ['/.file.ext', '.ext'],
                ['.path/file.ext', '.ext'],
                ['file.ext.ext', '.ext'],
                ['file.', '.'],
                ['.', ''],
                ['./', ''],
                ['.file.ext', '.ext'],
                ['.file', ''],
                ['.file.', '.'],
                ['.file..', '.'],
                ['..', ''],
                ['../', ''],
                ['..file.ext', '.ext'],
                ['..file', '.file'],
                ['..file.', '.'],
                ['..file..', '.'],
                ['...', '.'],
                ['...ext', '.ext'],
                ['....', '.'],
                ['file.ext/', '.ext'],
                ['file.ext//', '.ext'],
                ['file/', ''],
                ['file//', ''],
                ['file./', '.'],
                ['file.//', '.'],
            ];

            testCases.forEach((test) => {
                const expected = test[1];
                [path.posix.extname, path.win32.extname].forEach((extname) => {
                    let input = test[0];
                    let os;
                    if (extname === path.win32.extname) {
                        input = input.replace(slashRE, '\\');
                        os = 'win32';
                    } else {
                        os = 'posix';
                    }
                    const actual = extname(input);
                    const message = `path.${os}.extname(${JSON.stringify(input)})\n  expect=${JSON.stringify(expected)}\n  actual=${JSON.stringify(actual)}`;
                    if (actual !== expected)
                        failures.push(`\n${message}`);
                }); {
                    const input = `C:${test[0].replace(slashRE, '\\')}`;
                    const actual = path.win32.extname(input);
                    const message = `path.win32.extname(${JSON.stringify(input)})\n  expect=${JSON.stringify(expected)}\n  actual=${JSON.stringify(actual)}`;
                    if (actual !== expected)
                        failures.push(`\n${message}`);
                }
            });
            assert.strictEqual(failures.length, 0, failures.join(''));
        });

        it('individual platform tests', () => {
            // Test individual platform functionality
            function test(fn) {
                assert.equal(fn('./test.js'), '.js');
                assert.equal(fn(''), '');
                assert.equal(fn('/path/to/file'), '');
                assert.equal(fn('/path/to/file.ext'), '.ext');
                assert.equal(fn('/path.to/file.ext'), '.ext');
                assert.equal(fn('/path.to/file'), '');
                assert.equal(fn('/path.to/.file'), '');
                assert.equal(fn('/path.to/.file.ext'), '.ext');
                assert.equal(fn('/path/to/f.ext'), '.ext');
                assert.equal(fn('/path/to/..ext'), '.ext');
                assert.equal(fn('file'), '');
                assert.equal(fn('file.ext'), '.ext');
                assert.equal(fn('.file'), '');
                assert.equal(fn('.file.ext'), '.ext');
                assert.equal(fn('/file'), '');
                assert.equal(fn('/file.ext'), '.ext');
                assert.equal(fn('/.file'), '');
                assert.equal(fn('/.file.ext'), '.ext');
                assert.equal(fn('.path/file.ext'), '.ext');
                assert.equal(fn('file.ext.ext'), '.ext');
                assert.equal(fn('file.'), '.');
                assert.equal(fn('.'), '');
                assert.equal(fn('./'), '');
                assert.equal(fn('.file.ext'), '.ext');
                assert.equal(fn('.file'), '');
                assert.equal(fn('.file.'), '.');
                assert.equal(fn('.file..'), '.');
                assert.equal(fn('..'), '');
                assert.equal(fn('../'), '');
                assert.equal(fn('..file.ext'), '.ext');
                assert.equal(fn('..file'), '.file');
                assert.equal(fn('..file.'), '.');
                assert.equal(fn('..file..'), '.');
                assert.equal(fn('...'), '.');
                assert.equal(fn('...ext'), '.ext');
                assert.equal(fn('....'), '.');
                assert.equal(fn('file.ext/'), '.ext');
            }

            test(path.extname.bind(path));
            test(path.win32.extname.bind(path.win32));
            test(path.posix.extname.bind(path.posix));
        });

        it('current platform backslash behavior', () => {
            // Test current platform behavior with backslashes
            if (isWindows) {
                // On windows, backspace is a path separator.
                assert.equal(path.extname('.\\'), '');
                assert.equal(path.extname('..\\'), '');
                assert.equal(path.extname('file.ext\\'), '.ext');
            } else {
                // On unix, backspace is a valid name component like any other character.
                assert.equal(path.extname('.\\'), '');
                assert.equal(path.extname('..\\'), '.\\');
                assert.equal(path.extname('file.ext\\'), '.ext\\');
            }
        });

        it('win32 specific backslash handling', () => {
            // On Windows, backslash is a path separator.
            assert.strictEqual(path.win32.extname('.\\'), '');
            assert.strictEqual(path.win32.extname('..\\'), '');
            assert.strictEqual(path.win32.extname('file.ext\\'), '.ext');
            assert.strictEqual(path.win32.extname('file.ext\\\\'), '.ext');
            assert.strictEqual(path.win32.extname('file\\'), '');
            assert.strictEqual(path.win32.extname('file\\\\'), '');
            assert.strictEqual(path.win32.extname('file.\\'), '.');
            assert.strictEqual(path.win32.extname('file.\\\\'), '.');
        });

        it('posix specific backslash handling', () => {
            // On *nix, backslash is a valid name component like any other character.
            assert.strictEqual(path.posix.extname('.\\'), '');
            assert.strictEqual(path.posix.extname('..\\'), '.\\');
            assert.strictEqual(path.posix.extname('file.ext\\'), '.ext\\');
            assert.strictEqual(path.posix.extname('file.ext\\\\'), '.ext\\\\');
            assert.strictEqual(path.posix.extname('file\\'), '');
            assert.strictEqual(path.posix.extname('file\\\\'), '');
            assert.strictEqual(path.posix.extname('file.\\'), '.\\');
            assert.strictEqual(path.posix.extname('file.\\\\'), '.\\\\');
        });
    });

    describe('parse', () => {
        function checkParseFormat(path, paths) {
            paths.forEach(([element, root]) => {
                const output = path.parse(element);
                assert.strictEqual(typeof output.root, 'string');
                assert.strictEqual(typeof output.dir, 'string');
                assert.strictEqual(typeof output.base, 'string');
                assert.strictEqual(typeof output.ext, 'string');
                assert.strictEqual(typeof output.name, 'string');
                assert.strictEqual(path.format(output), element);
                assert.strictEqual(output.root, root);
                assert(output.dir.startsWith(output.root));
                assert.strictEqual(output.dir, output.dir ? path.dirname(element) : '');
                assert.strictEqual(output.base, path.basename(element));
                assert.strictEqual(output.ext, path.extname(element));
            });
        }

        it('parse - win32', () => {
            const winPaths = [
                // [path, root]
                ['C:\\path\\dir\\index.html', 'C:\\'],
                ['C:\\another_path\\DIR\\1\\2\\33\\\\index', 'C:\\'],
                ['another_path\\DIR with spaces\\1\\2\\33\\index', ''],
                ['\\', '\\'],
                ['\\foo\\C:', '\\'],
                ['file', ''],
                ['file:stream', ''],
                ['.\\file', ''],
                ['C:', 'C:'],
                ['C:.', 'C:'],
                ['C:..', 'C:'],
                ['C:abc', 'C:'],
                ['C:\\', 'C:\\'],
                ['C:\\abc', 'C:\\'],
                ['', ''],

                // unc
                ['\\\\server\\share\\file_path', '\\\\server\\share\\'],
                ['\\\\server two\\shared folder\\file path.zip',
                    '\\\\server two\\shared folder\\'],
                ['\\\\teela\\admin$\\system32', '\\\\teela\\admin$\\'],
                ['\\\\?\\UNC\\server\\share', '\\\\?\\UNC\\']
            ];

            checkParseFormat(path.win32, winPaths);
        })

        it('parse - unix', () => {
            const unixPaths = [
                // [path, root]
                ['/home/user/dir/file.txt', '/'],
                ['/home/user/a dir/another File.zip', '/'],
                ['/home/user/a dir//another&File.', '/'],
                ['/home/user/a$$$dir//another File.zip', '/'],
                ['user/dir/another File.zip', ''],
                ['file', ''],
                ['.\\file', ''],
                ['./file', ''],
                ['C:\\foo', ''],
                ['/', '/'],
                ['', ''],
                ['.', ''],
                ['..', ''],
                ['/foo', '/'],
                ['/foo.', '/'],
                ['/foo.bar', '/'],
                ['/.', '/'],
                ['/.foo', '/'],
                ['/.foo.bar', '/'],
                ['/foo/bar.baz', '/']
            ];

            checkParseFormat(path.posix, unixPaths);
        })
    });

    describe('format', () => {
        function checkFormat(path, testCases) {
            testCases.forEach(([element, expect]) => {
                assert.strictEqual(path.format(element), expect);
            });
        }

        it('specialCaseFormat - win32', () => {
            const winSpecialCaseFormatTests = [
                [{ dir: 'some\\dir' }, 'some\\dir\\'],
                [{ base: 'index.html' }, 'index.html'],
                [{ root: 'C:\\' }, 'C:\\'],
                [{ name: 'index', ext: '.html' }, 'index.html'],
                [{ dir: 'some\\dir', name: 'index', ext: '.html' }, 'some\\dir\\index.html'],
                [{ root: 'C:\\', name: 'index', ext: '.html' }, 'C:\\index.html'],
                [{}, '']
            ];

            checkFormat(path.win32, winSpecialCaseFormatTests);
        });

        it('specialCaseFormat - posix', () => {
            const unixSpecialCaseFormatTests = [
                [{ dir: 'some/dir' }, 'some/dir/'],
                [{ base: 'index.html' }, 'index.html'],
                [{ root: '/' }, '/'],
                [{ name: 'index', ext: '.html' }, 'index.html'],
                [{ dir: 'some/dir', name: 'index', ext: '.html' }, 'some/dir/index.html'],
                [{ root: '/', name: 'index', ext: '.html' }, '/index.html'],
                [{}, '']
            ];

            checkFormat(path.posix, unixSpecialCaseFormatTests);
        });
    });

    describe('parse/format', () => {
        function checkSpecialCaseParseFormat(path, testCases) {
            testCases.forEach(([element, expect]) => {
                // assert.deepStrictEqual(path.parse(element), expect);
                assert.deepEqual(path.parse(element), expect);
            });
        }

        it('SpecialCaseParseFormat - win32', () => {
            const winSpecialCaseParseTests = [
                ['t', { base: 't', name: 't', root: '', dir: '', ext: '' }],
                ['/foo/bar', { root: '/', dir: '/foo', base: 'bar', ext: '', name: 'bar' }],
            ];

            checkSpecialCaseParseFormat(path.win32, winSpecialCaseParseTests);
        });

        it('trailing path separators', () => {
            // Test removal of trailing path separators
            const trailingTests = [
                [path.win32.parse,
                [['.\\', { root: '', dir: '', base: '.', ext: '', name: '.' }],
                ['\\\\', { root: '\\', dir: '\\', base: '', ext: '', name: '' }],
                ['c:\\foo\\\\\\',
                    { root: 'c:\\', dir: 'c:\\', base: 'foo', ext: '', name: 'foo' }],
                ['D:\\foo\\\\\\bar.baz',
                    {
                        root: 'D:\\',
                        dir: 'D:\\foo\\\\',
                        base: 'bar.baz',
                        ext: '.baz',
                        name: 'bar'
                    }],
                ],
                ],
                [path.posix.parse,
                [['./', { root: '', dir: '', base: '.', ext: '', name: '.' }],
                ['//', { root: '/', dir: '/', base: '', ext: '', name: '' }],
                ['///', { root: '/', dir: '/', base: '', ext: '', name: '' }],
                ['/foo///', { root: '/', dir: '/', base: 'foo', ext: '', name: 'foo' }],
                ['/foo///bar.baz',
                    { root: '/', dir: '/foo//', base: 'bar.baz', ext: '.baz', name: 'bar' }],
                ],
                ],
            ];

            const failures = [];
            for (const [parse, testList] of trailingTests) {
                const os = parse === path.win32.parse ? 'win32' : 'posix';
                for (const [input, expected] of testList) {
                    const actual = parse(input);
                    const message = `path.${os}.parse(${JSON.stringify(input)})\n  expect=${JSON.stringify(expected)}\n  actual=${JSON.stringify(actual)}`;
                    const actualKeys = Object.keys(actual);
                    const expectedKeys = Object.keys(expected);
                    let failed = (actualKeys.length !== expectedKeys.length);
                    if (!failed) {
                        for (let i = 0; i < actualKeys.length; ++i) {
                            const key = actualKeys[i];
                            if (!expectedKeys.includes(key) || actual[key] !== expected[key]) {
                                failed = true;
                                break;
                            }
                        }
                    }
                    if (failed)
                        failures.push(`\n${message}`);
                }
            }
            assert.strictEqual(failures.length, 0, failures.join(''));
        });
    });

    it('dirname', () => {
        // Test __filename dirname (platform-specific behavior)
        assert.strictEqual(path.dirname(__filename).slice(-4), 'path');

        function testPosix(fn) {
            assert.strictEqual(fn('/a/b/'), '/a');
            assert.strictEqual(fn('/a/b'), '/a');
            assert.strictEqual(fn('/a'), '/');
            assert.strictEqual(fn(''), '.');
            assert.strictEqual(fn('/'), '/');
            assert.strictEqual(fn('////'), '/');
            // assert.strictEqual(fn('//a'), '//');
            assert.strictEqual(fn('foo'), '.');
        }

        function testWin32(fn) {
            assert.strictEqual(fn('c:\\'), 'c:\\');
            assert.strictEqual(fn('c:\\foo'), 'c:\\');
            assert.strictEqual(fn('c:\\foo\\'), 'c:\\');
            assert.strictEqual(fn('c:\\foo\\bar'), 'c:\\foo');
            assert.strictEqual(fn('c:\\foo\\bar\\'), 'c:\\foo');
            assert.strictEqual(fn('c:\\foo\\bar\\baz'), 'c:\\foo\\bar');
            assert.strictEqual(fn('\\'), '\\');
            assert.strictEqual(fn('\\foo'), '\\');
            assert.strictEqual(fn('\\foo\\'), '\\');
            assert.strictEqual(fn('\\foo\\bar'), '\\foo');
            assert.strictEqual(fn('\\foo\\bar\\'), '\\foo');
            assert.strictEqual(fn('\\foo\\bar\\baz'), '\\foo\\bar');
            assert.strictEqual(fn('c:'), 'c:');
            assert.strictEqual(fn('c:foo'), 'c:');
            assert.strictEqual(fn('c:foo\\'), 'c:');
            assert.strictEqual(fn('c:foo\\bar'), 'c:foo');
            assert.strictEqual(fn('c:foo\\bar\\'), 'c:foo');
            assert.strictEqual(fn('c:foo\\bar\\baz'), 'c:foo\\bar');
            assert.strictEqual(fn('file:stream'), '.');
            assert.strictEqual(fn('dir\\file:stream'), 'dir');
            assert.strictEqual(fn('\\\\unc\\share'),
                '\\\\unc\\share');
            assert.strictEqual(fn('\\\\unc\\share\\foo'),
                '\\\\unc\\share\\');
            assert.strictEqual(fn('\\\\unc\\share\\foo\\'),
                '\\\\unc\\share\\');
            assert.strictEqual(fn('\\\\unc\\share\\foo\\bar'),
                '\\\\unc\\share\\foo');
            assert.strictEqual(fn('\\\\unc\\share\\foo\\bar\\'),
                '\\\\unc\\share\\foo');
            assert.strictEqual(fn('\\\\unc\\share\\foo\\bar\\baz'),
                '\\\\unc\\share\\foo\\bar');
            assert.strictEqual(fn('/a/b/'), '/a');
            assert.strictEqual(fn('/a/b'), '/a');
            assert.strictEqual(fn('/a'), '/');
            assert.strictEqual(fn(''), '.');
            assert.strictEqual(fn('/'), '/');
            assert.strictEqual(fn('////'), '/');
            assert.strictEqual(fn('foo'), '.');
        }

        testPosix(path.posix.dirname.bind(path.posix));
        testWin32(path.win32.dirname.bind(path.win32));

        if (isWindows) {
            testWin32(path.dirname.bind(path));
        } else {
            testPosix(path.dirname.bind(path));
        }
    });

    // close the path root group after the format cases
});
