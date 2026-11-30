// String width, control stripping, styleText and error names.
var { describe, it, xit } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var util = require('util');
var fs = require('fs');
var crypto = require('crypto');
var mq = require('mq');
var coroutine = require('coroutine');


describe('util', () => {
    describe("getStringWidth", () => {
        it("should return correct width for ASCII strings", () => {
            assert.strictEqual(util.getStringWidth('hello'), 5);
            assert.strictEqual(util.getStringWidth(''), 0);
            assert.strictEqual(util.getStringWidth('a'), 1);
            assert.strictEqual(util.getStringWidth('abc'), 3);
        });

        it("should return width 2 for fullwidth CJK characters", () => {
            assert.strictEqual(util.getStringWidth('你好'), 4);
            assert.strictEqual(util.getStringWidth('中'), 2);
            assert.strictEqual(util.getStringWidth('日本語'), 6);
            assert.strictEqual(util.getStringWidth('한국어'), 6);
        });

        it("should return width 2 for emoji with presentation", () => {
            assert.strictEqual(util.getStringWidth('👋'), 2);
        });

        it("should handle mixed ASCII and fullwidth characters", () => {
            assert.strictEqual(util.getStringWidth('hello你好'), 9);
            assert.strictEqual(util.getStringWidth('abc中def'), 8);
        });

        it("should skip ANSI escape sequences", () => {
            assert.strictEqual(util.getStringWidth('\x1b[31mhello\x1b[0m'), 5);
            assert.strictEqual(util.getStringWidth('\x1b[1m\x1b[31mbold red\x1b[0m'), 8);
            assert.strictEqual(util.getStringWidth('\x1b[32m你好\x1b[0m'), 4);
        });

        it("should return 0 for control characters", () => {
            assert.strictEqual(util.getStringWidth('\x00'), 0);
            assert.strictEqual(util.getStringWidth('\x01'), 0);
        });
    });

    describe("stripVTControlCharacters", () => {
        it("should strip SGR (color) escape sequences", () => {
            assert.strictEqual(util.stripVTControlCharacters('\x1b[31mhello\x1b[0m'), 'hello');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[1m\x1b[31mbold red\x1b[0m'), 'bold red');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[38;5;196mcolor\x1b[0m'), 'color');
        });

        it("should strip CSI cursor/screen sequences", () => {
            assert.strictEqual(util.stripVTControlCharacters('\x1b[2Jhello'), 'hello');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[Hhello'), 'hello');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[3Aup'), 'up');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[5Bdown'), 'down');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[10Cright'), 'right');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[2Dleft'), 'left');
            assert.strictEqual(util.stripVTControlCharacters('\x1b[Kline'), 'line');
        });

        it("should strip OSC sequences", () => {
            assert.strictEqual(util.stripVTControlCharacters('\x1b]0;title\x07hello'), 'hello');
            assert.strictEqual(util.stripVTControlCharacters('\x1b]0;title\x1b\\hello'), 'hello');
        });

        it("should strip two-byte ESC sequences", () => {
            assert.strictEqual(util.stripVTControlCharacters('\x1b(Bhello'), 'hello');
        });

        it("should return string unchanged if no escape sequences", () => {
            assert.strictEqual(util.stripVTControlCharacters('hello'), 'hello');
            assert.strictEqual(util.stripVTControlCharacters(''), '');
            assert.strictEqual(util.stripVTControlCharacters('no escapes here'), 'no escapes here');
        });

        it("should handle nested/multiple escape sequences", () => {
            assert.strictEqual(
                util.stripVTControlCharacters('\x1b[1m\x1b[31m\x1b[4mhello\x1b[0m world'),
                'hello world'
            );
        });

        it("should handle string with only escape sequences", () => {
            assert.strictEqual(util.stripVTControlCharacters('\x1b[31m\x1b[0m'), '');
        });
    });

    describe("styleText", () => {
        // styleText output depends on whether the terminal supports colors.
        // We test the structure: with colors the result wraps text with ANSI
        // sequences; without colors the original text is returned unchanged.
        const colors = util.colors;

        it("should return text unchanged when colors are not supported", () => {
            if (colors.hasColors)
                return; // skip: terminal is a TTY, color path tested separately
            assert.strictEqual(util.styleText('red', 'hello'), 'hello');
            assert.strictEqual(util.styleText(['bold', 'green'], 'world'), 'world');
        });

        it("should wrap text with ANSI codes when colors are supported", () => {
            if (!colors.hasColors)
                return; // skip: no TTY, no-color path tested above
            assert.strictEqual(util.styleText('red', 'hi'), '\x1b[31mhi\x1b[39m');
            assert.strictEqual(util.styleText(['bold', 'green'], 'hi'),
                '\x1b[1m\x1b[32mhi\x1b[39m\x1b[22m');
        });

        it("should produce ANSI codes matching known code table", () => {
            // Verify the output can be stripped back to the plain text
            assert.strictEqual(
                util.stripVTControlCharacters(util.styleText('red', 'hello')),
                'hello'
            );
            assert.strictEqual(
                util.stripVTControlCharacters(util.styleText(['bold', 'underline'], 'test')),
                'test'
            );
        });

        it("should return text unchanged for unknown format names", () => {
            // Unknown format: no ANSI wrapping applied, but no error thrown
            const result = util.styleText('notacolor', 'text');
            assert.strictEqual(util.stripVTControlCharacters(result), 'text');
        });

        it("should handle empty format array", () => {
            const result = util.styleText([], 'text');
            assert.strictEqual(util.stripVTControlCharacters(result), 'text');
        });

        it("should handle all documented format names without throwing", () => {
            const formats = [
                'bold', 'italic', 'underline', 'strikethrough', 'hidden',
                'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
                'bgBlack', 'bgRed', 'bgGreen', 'bgYellow', 'bgBlue', 'bgMagenta', 'bgCyan', 'bgWhite',
                'gray', 'grey', 'blackBright', 'redBright', 'greenBright',
                'yellowBright', 'blueBright', 'magentaBright', 'cyanBright', 'whiteBright',
            ];
            for (const fmt of formats)
                assert.strictEqual(util.stripVTControlCharacters(util.styleText(fmt, 'x')), 'x');
        });
    });

    describe('system error names', () => {
        // The numeric key is platform-dependent: libuv encodes a POSIX errno as
        // its negative value only off Windows, and on Windows the table uses its
        // own numbering (ENOENT is -4058). os.constants.errno reports the host
        // <errno.h> value, so `-os.constants.errno.ENOENT` is not a table key
        // there. The only portable route is to look the name up in the map.
        const keyOf = (name) => {
            let found = null;
            util.getSystemErrorMap().forEach((value, key) => {
                if (value[0] === name)
                    found = key;
            });
            return found;
        };

        it('names the common POSIX codes', () => {
            ['ENOENT', 'EACCES', 'EADDRINUSE'].forEach((name) => {
                const key = keyOf(name);
                assert.notStrictEqual(key, null, 'no key for ' + name);
                assert.strictEqual(util.getSystemErrorName(key), name);
            });
        });

        it('describes the common POSIX codes', () => {
            assert.strictEqual(util.getSystemErrorMessage(keyOf('ENOENT')),
                'no such file or directory');
            assert.strictEqual(util.getSystemErrorMessage(keyOf('EADDRINUSE')),
                'address already in use');
        });

        it('covers the resolver codes that os.constants omits', () => {
            // The EAI_* block uses the same negative values on every platform.
            assert.strictEqual(util.getSystemErrorName(-3008), 'EAI_NONAME');
            assert.strictEqual(util.getSystemErrorMessage(-3008), 'unknown node or service');
            assert.strictEqual('EAI_NONAME' in require('os').constants.errno, false);
        });

        it('rejects zero and positive values', () => {
            assert.throws(() => util.getSystemErrorName(0), { code: 'ERR_OUT_OF_RANGE' });
            assert.throws(() => util.getSystemErrorName(2), { code: 'ERR_OUT_OF_RANGE' });
            assert.throws(() => util.getSystemErrorMessage(0), { code: 'ERR_OUT_OF_RANGE' });
        });

        it('reports an unknown negative code instead of throwing', () => {
            // -4096 is outside every named range: UV__EOF is -4095 and
            // UV__UNKNOWN is -4094, and neither is a UV_ERRNO_MAP entry, so no
            // platform can name -4096.
            assert.strictEqual(util.getSystemErrorName(-4096), 'Unknown system error -4096');
            assert.strictEqual(util.getSystemErrorMessage(-4096), 'Unknown system error -4096');
        });

        it('returns a fresh Map keyed by the negative errno', () => {
            var m1 = util.getSystemErrorMap();
            var m2 = util.getSystemErrorMap();

            assert.ok(m1 instanceof Map);
            assert.notStrictEqual(m1, m2);
            assert.deepStrictEqual(m1.get(keyOf('ENOENT')),
                ['ENOENT', 'no such file or directory']);

            // The map follows libuv's errno table, so it covers exactly what
            // util.getSystemErrorName can name. Node behaves the same way, and
            // both tables omit a handful of POSIX codes that os.constants still
            // exports (EBADMSG, ECHILD, EDOM, ...). The contract is therefore
            // "whatever the map holds round-trips", not "every errno name is
            // present", and the entry count itself is platform-dependent (85 on
            // Linux, 84 on macOS, fewer on Windows where there are no POSIX
            // aliases), so it is not asserted.
            assert.ok(m1.size > 0, 'the map must not be empty, saw ' + m1.size);

            var seen = new Set();
            m1.forEach((value, key) => {
                assert.ok(key < 0, 'key must be negative: ' + key);
                assert.ok(!seen.has(key), 'duplicate key: ' + key);
                seen.add(key);

                assert.equal(value.length, 2, 'entry must be [name, message]');
                assert.equal(typeof value[0], 'string');
                assert.equal(typeof value[1], 'string');
                assert.strictEqual(util.getSystemErrorName(key), value[0]);
                assert.strictEqual(util.getSystemErrorMessage(key), value[1]);
            });

            // The codes a program actually branches on are all there.
            ['ENOENT', 'EACCES', 'EEXIST', 'EISDIR', 'EMFILE',
                'ENOSPC', 'EPIPE', 'ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET'].forEach((name) => {
                assert.notStrictEqual(keyOf(name), null, 'missing entry for ' + name);
            });
        });

        it('round-trips the errno of a real failure', () => {
            var fs = require('fs');
            var err = null;
            try {
                fs.readFileSync('/definitely/missing/path');
            } catch (e) {
                err = e;
            }
            assert.ok(err);

            // err.errno is already the negative libuv-domain value on every
            // platform, so it has to name the same code that err.code reports.
            // This is what broke on Windows: LastError() returned the raw Win32
            // code (-3) instead of the libuv value (-4058), so the table had no
            // entry for it.
            assert.ok(err.errno < 0, 'errno must be negative, saw ' + err.errno);
            assert.strictEqual(util.getSystemErrorName(err.errno), err.code);
            assert.strictEqual(util.getSystemErrorMap().get(err.errno)[0], err.code);
        });

        // Several independent failure paths, so the errno domain is checked from
        // more than one direction (open, readdir, spawn).
        it('every real system error names itself', () => {
            var fs = require('fs');
            var attempts = [
                () => fs.readFileSync('/definitely/missing/file'),
                () => fs.readdirSync('/definitely/missing/dir'),
                () => fs.statSync('/definitely/missing/stat'),
                () => fs.unlinkSync('/definitely/missing/unlink')
            ];

            attempts.forEach((attempt, i) => {
                var err = null;
                try {
                    attempt();
                } catch (e) {
                    err = e;
                }

                assert.ok(err, 'attempt ' + i + ' should fail');
                assert.ok(err.errno < 0, 'attempt ' + i + ' errno ' + err.errno);
                assert.strictEqual(util.getSystemErrorName(err.errno), err.code,
                    'attempt ' + i + ': errno ' + err.errno + ' vs code ' + err.code);
            });
        });
    });

    // The customization hooks are registry symbols, so the same key resolves from
    // another realm and `Symbol.keyFor` reports the documented name.
    describe('customization symbols', () => {
        it('exposes util.inspect.custom', () => {
            assert.equal(typeof util.inspect.custom, 'symbol');
            assert.equal(util.inspect.custom, Symbol.for('nodejs.util.inspect.custom'));
            assert.equal(Symbol.keyFor(util.inspect.custom), 'nodejs.util.inspect.custom');
        });

        it('exposes util.promisify.custom', () => {
            assert.equal(typeof util.promisify.custom, 'symbol');
            assert.equal(util.promisify.custom, Symbol.for('nodejs.util.promisify.custom'));
            assert.equal(Symbol.keyFor(util.promisify.custom), 'nodejs.util.promisify.custom');
        });

        it('reports the inspect defaults through defaultOptions', () => {
            var opts = util.inspect.defaultOptions;

            assert.equal(typeof opts, 'object');
            assert.equal(typeof opts.depth, 'number');
            assert.equal(typeof opts.colors, 'boolean');
            assert.equal(typeof opts.maxArrayLength, 'number');
            assert.equal(typeof opts.maxStringLength, 'number');
        });
    });

    describe('aborted', () => {
        // util.aborted(signal) is the promise that settles when the signal
        // aborts. It never rejects because of the abort itself - the caller
        // reads the reason from the signal - and a bad argument rejects rather
        // than throwing, so `await util.aborted(x)` reports it.
        it('resolves when the signal aborts', () => {
            var controller = new AbortController();

            return new Promise((resolve, reject) => {
                var settled = false;

                util.aborted(controller.signal).then(() => {
                    settled = true;
                    try {
                        assert.isTrue(controller.signal.aborted);
                        resolve();
                    } catch (e) {
                        reject(e);
                    }
                }, reject);

                // Give the subscription a tick to be in place before aborting.
                setTimeout(() => {
                    assert.isFalse(settled, 'must not settle before the abort');
                    controller.abort();
                }, 10);
            });
        });

        it('resolves for an already-aborted signal', () => {
            var controller = new AbortController();

            controller.abort();

            return util.aborted(controller.signal).then(() => {
                assert.isTrue(controller.signal.aborted);
            });
        });

        it('keeps the abort reason on the signal', () => {
            var controller = new AbortController();
            var reason = new Error('custom reason');

            var pending = util.aborted(controller.signal);

            controller.abort(reason);

            return pending.then(() => {
                assert.strictEqual(controller.signal.reason, reason);
            });
        });

        it('accepts the optional resource argument', () => {
            var controller = new AbortController();
            var pending = util.aborted(controller.signal, { keep: true });

            controller.abort();

            return pending;
        });

        it('rejects (rather than throws) for a bad signal', () => {
            // The validation happens inside the promise: a synchronous throw
            // would surface at the call site, where the caller is not expecting
            // an error, so the first await would miss it.
            var pending;

            assert.doesNotThrow(() => {
                pending = util.aborted(null);
            });

            assert.ok(pending instanceof Promise);

            return pending.then(() => {
                assert.fail('a null signal must not resolve');
            }, (e) => {
                assert.equal(e.name, 'TypeError');
                assert.equal(e.code, 'ERR_INVALID_ARG_TYPE');
            });
        });
    });
});
