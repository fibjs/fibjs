/**
 * TypeScript Type Erasure Test Cases
 * 
 * This file tests the util.stripTypeScript function to understand
 * the expected behavior of TypeScript type stripping.
 * 
 * Run with fibjs:  fibjs test (see test/main.js)
 * Run with node:   node --test test/ts_strip/*_test.js
 */

const { describe, it } = require('node:test');
const assert = require('assert');

// Detect runtime: if running in fibjs, use util.stripTypeScript; otherwise use amaro
const USE_AMARO = !process.versions.fibjs;

let stripImpl;
let amaroStrip = null;
let fibjsStrip = null;

if (USE_AMARO) {
    const amaro = require('amaro');
    stripImpl = (code) => amaro.transformSync(code, { mode: 'strip-only' }).code;
    amaroStrip = stripImpl;
    console.log('Using amaro for TypeScript stripping');
} else {
    const util = require('util');
    stripImpl = util.stripTypeScript;
    fibjsStrip = stripImpl;
    console.log('Using util.stripTypeScript for TypeScript stripping');
}

/**
 * Helper function to strip TypeScript types
 * @param {string} code - TypeScript code
 * @returns {string} - JavaScript code with types removed
 */
function strip(code) {
    return stripImpl(code);
}

/**
 * Helper to normalize whitespace for comparison
 * @param {string} code 
 * @returns {string}
 */
function normalize(code) {
    return code.replace(/\s+/g, ' ').trim();
}

/**
 * Test both implementations separately for comparison
 * In fibjs mode: runs fibjs test
 * In amaro mode: runs amaro test  
 * This allows reviewing differences between implementations
 * @param {string} name - Test name
 * @param {object} opts - Test options
 * @param {string} opts.input - Input TypeScript code
 * @param {string|Function} [opts.fibjs] - Expected output for fibjs, or test function
 * @param {string|Function} [opts.amaro] - Expected output for amaro, or test function
 * @param {string} [opts.expectedBoth] - Expected output if both should match
 * @param {boolean} [opts.amaroThrows] - Whether amaro should throw
 * @param {boolean} [opts.fibjsThrows] - Whether fibjs should throw
 */
function itBothImpl(name, opts) {
    const { input, fibjs: fibjsExpected, amaro: amaroExpected, expectedBoth, amaroThrows, fibjsThrows } = opts;
    
    if (USE_AMARO) {
        // Running in amaro mode
        it(`${name} [amaro]`, () => {
            if (amaroThrows) {
                assert.throws(() => strip(input), amaroThrows === true ? undefined : amaroThrows);
                return;
            }
            const output = strip(input);
            const expected = expectedBoth || amaroExpected;
            if (typeof expected === 'function') {
                expected(output, input);
            } else if (expected !== undefined) {
                assert.strictEqual(output, expected);
            }
        });
    } else {
        // Running in fibjs mode
        it(`${name} [fibjs]`, () => {
            if (fibjsThrows) {
                assert.throws(() => strip(input), fibjsThrows === true ? undefined : fibjsThrows);
                return;
            }
            const output = strip(input);
            const expected = expectedBoth || fibjsExpected;
            if (typeof expected === 'function') {
                expected(output, input);
            } else if (expected !== undefined) {
                assert.strictEqual(output, expected);
            }
        });
    }
}

/**
 * Test with different expected values for fibjs and amaro
 * @param {string} name - Test name
 * @param {string} input - Input TypeScript code
 * @param {string} expectedFibjs - Expected output for fibjs
 * @param {string} expectedAmaro - Expected output for amaro (use null if amaro throws)
 */
function itDiff(name, input, expectedFibjs, expectedAmaro) {
    it(name, () => {
        if (USE_AMARO && expectedAmaro === null) {
            // amaro throws for this input
            assert.throws(() => strip(input));
        } else {
            const expected = USE_AMARO ? expectedAmaro : expectedFibjs;
            assert.strictEqual(strip(input), expected);
        }
    });
}

/**
 * Test that throws with different error handling for fibjs and amaro
 * @param {string} name - Test name
 * @param {string} input - Input TypeScript code
 * @param {RegExp} fibjsErrorPattern - Error pattern for fibjs (use null if no throw)
 * @param {RegExp|null} amaroErrorPattern - Error pattern for amaro (use null if no throw)
 */
function itThrowsDiff(name, input, fibjsErrorPattern, amaroErrorPattern) {
    it(name, () => {
        if (USE_AMARO) {
            if (amaroErrorPattern === null) {
                strip(input); // should not throw
            } else {
                let threw = false;
                try {
                    strip(input);
                } catch (e) {
                    threw = true;
                    // amaro throws objects with .message, not Error instances
                    const message = e && (e.message || String(e));
                    assert.ok(amaroErrorPattern.test(message), 
                        `Expected error message to match ${amaroErrorPattern}, got: ${message}`);
                }
                assert.ok(threw, `Expected strip() to throw for input: ${input}`);
            }
        } else {
            if (fibjsErrorPattern === null) {
                strip(input); // should not throw
            } else {
                assert.throws(() => strip(input), fibjsErrorPattern);
            }
        }
    });
}

/**
 * Validation function for assert.throws that matches on the thrown message.
 * amaro throws plain objects (with .message) rather than Error instances, which
 * assert.throws(/regexp/) would stringify to '[object Object]'.
 * @param {RegExp} pattern - Pattern the error message must match
 */
function rejects(pattern) {
    return (e) => pattern.test(String(e && e.message));
}

/**
 * Assert the parts of a multi-line arrow return type that hold for any
 * implementation, and pin the exact bytes for fibjs.
 *
 * Where the arrow ends up is a choice - fibjs writes `=>` into the bytes the `:`
 * and the return type start with, amaro moves the `)` up to it instead - so the
 * two lay the same input out differently and comparing their output byte for
 * byte only ever tests the layout. What both must get right is that the arrow
 * ends up on the line the `)` is on, because JavaScript has a [no LineTerminator
 * here] restriction between the parameters and `=>`, and that no line break
 * moves.
 *
 * @param {string} output - What the stripper produced
 * @param {string} input - The TypeScript it came from
 * @param {string} expectedFibjs - Exact bytes fibjs should produce
 */
function assertLayout(output, input, expectedFibjs) {
    const lines = output.split('\n');
    assert.strictEqual(lines.length, input.split('\n').length,
        'line count changed: ' + JSON.stringify(output));

    const close = lines.findIndex(l => l.includes(')'));
    assert.ok(close >= 0, 'no closing paren in ' + JSON.stringify(output));
    assert.match(lines[close], /\)\s*=>/,
        'line ' + (close + 1) + ' is ' + JSON.stringify(lines[close]));

    if (!USE_AMARO) {
        assert.strictEqual(output, expectedFibjs);
    }
}


module.exports = {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
};
