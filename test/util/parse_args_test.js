// util.parseArgs options-object form: Node-compatible argv parsing.
var { describe, it } = require('node:test');
var assert = require('assert');

var util = require('util');

function parseError(fn) {
    try {
        fn();
    } catch (e) {
        return e;
    }
    assert.fail('expected parseArgs to throw');
}

describe('util.parseArgs options form', () => {
    it('parses long and short options, clusters and inline values', () => {
        var report = util.parseArgs({
            args: ['-v', '--output', 'out.txt', '-abc', '--foo=bar'],
            options: {
                verbose: { type: 'boolean', short: 'v' },
                output: { type: 'string', short: 'o' },
                a: { type: 'boolean', short: 'a' },
                b: { type: 'boolean', short: 'b' },
                c: { type: 'boolean', short: 'c' },
                foo: { type: 'string' }
            }
        });

        assert.deepEqual(report.values, {
            verbose: true,
            output: 'out.txt',
            a: true,
            b: true,
            c: true,
            foo: 'bar'
        });
        assert.deepEqual(report.positionals, []);
        assert.strictEqual(report.tokens, undefined);
    });

    it('reports tokens in argv order', () => {
        var report = util.parseArgs({
            args: ['-v', '--foo=bar', '--', '-x', 'tail'],
            options: {
                verbose: { type: 'boolean', short: 'v' },
                foo: { type: 'string' }
            },
            allowPositionals: true,
            tokens: true
        });

        assert.deepEqual(report.tokens, [
            { kind: 'option', name: 'verbose', rawName: '-v', index: 0 },
            { kind: 'option', name: 'foo', rawName: '--foo', index: 1, value: 'bar', inlineValue: true },
            { kind: 'option-terminator', index: 2 },
            { kind: 'positional', index: 3, value: '-x' },
            { kind: 'positional', index: 4, value: 'tail' }
        ]);
        assert.deepEqual(report.positionals, ['-x', 'tail']);
    });

    it('applies defaults and multiplies repeated values', () => {
        assert.deepEqual(util.parseArgs({
            args: [],
            options: {
                x: { type: 'string', default: 'D' },
                flag: { type: 'boolean' }
            }
        }), { values: { x: 'D' }, positionals: [] });

        assert.deepEqual(util.parseArgs({
            args: ['--x', '1', '--x', '2'],
            options: { x: { type: 'string', multiple: true } }
        }).values, { x: ['1', '2'] });

        assert.deepEqual(util.parseArgs({
            args: [],
            options: { x: { type: 'string', multiple: true, default: ['a'] } }
        }).values, { x: ['a'] });
    });

    it('handles short option inline values and empty values', () => {
        assert.deepEqual(util.parseArgs({
            args: ['-f=bar'],
            options: { f: { type: 'string', short: 'f' } },
            tokens: true
        }).tokens[0], { kind: 'option', name: 'f', rawName: '-f', index: 0, value: '=bar', inlineValue: true });

        assert.equal(util.parseArgs({
            args: ['-a='],
            options: { a: { type: 'string', short: 'a' } }
        }).values.a, '=');

        assert.equal(util.parseArgs({
            args: ['-ab'],
            options: { a: { type: 'string', short: 'a' } }
        }).values.a, 'b');
    });

    it('supports non-strict mode and positional collection', () => {
        assert.deepEqual(util.parseArgs({
            args: ['--unknown', '-z', 'pos'],
            options: {},
            strict: false,
            allowPositionals: true
        }), { values: { unknown: true, z: true }, positionals: ['pos'] });

        assert.deepEqual(util.parseArgs({
            args: ['--', '-x'],
            options: { x: { type: 'boolean' } },
            allowPositionals: true
        }), { values: {}, positionals: ['-x'] });
    });

    it('rejects unknown options, unexpected positionals and missing values in strict mode', () => {
        assert.equal(parseError(() => util.parseArgs({
            args: ['--unknown'],
            options: {}
        })).code, 'ERR_PARSE_ARGS_UNKNOWN_OPTION');

        assert.equal(parseError(() => util.parseArgs({
            args: ['pos'],
            options: {}
        })).code, 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL');

        assert.equal(parseError(() => util.parseArgs({
            args: ['--x', '-y'],
            options: { x: { type: 'string' }, y: { type: 'boolean' } }
        })).code, 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE');

        assert.equal(parseError(() => util.parseArgs({
            args: ['--flag=true'],
            options: { flag: { type: 'boolean' } }
        })).code, 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE');
    });

    it('validates option definitions', () => {
        assert.equal(parseError(() => util.parseArgs({
            args: [],
            options: { x: {} }
        })).code, 'ERR_INVALID_ARG_TYPE');

        assert.equal(parseError(() => util.parseArgs({
            args: [],
            options: { x: { type: 'string', multiple: true, default: 'a' } }
        })).code, 'ERR_INVALID_ARG_TYPE');
    });

    it('keeps the string tokenizer form', () => {
        assert.deepEqual(util.parseArgs('-a b "c d" e\\ f'), ['-a', 'b', 'c d', 'e f']);
    });
});
