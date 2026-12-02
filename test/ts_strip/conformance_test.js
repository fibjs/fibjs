/**
 * Regressions found by running TypeScript's own conformance suite and oxc's
 * transform fixtures against util.stripTypeScript (see temp/tsrs-compare).
 *
 * Each case below produced invalid JavaScript or a duplicate declaration
 * before the fix, so the assertion describes the tsc-compatible output, not
 * the historical behavior.
 */
var {
    describe, it, assert, strip
} = require('./_helpers');

describe('TypeScript Type Erasure Tests', () => {

    describe('Conformance regressions', () => {

        // `export` has to be erased when a namespace is lowered to an IIFE, and
        // the member has to be attached to the namespace object. Function and
        // class already worked; async functions, abstract classes and enums
        // were missing from the switch in parseExportDeclaration().
        describe('namespace members keep an `export` keyword', () => {
            it('lowers an exported async function', () => {
                const out = strip('namespace N { export async function f() { return 1 } }');
                assert.ok(!/\bexport\b/.test(out), out);
                assert.ok(out.includes('_N.f = f;'), out);
            });

            it('lowers an exported async generator', () => {
                const out = strip('namespace N { export async function* g() { yield 1 } }');
                assert.ok(!/\bexport\b/.test(out), out);
                assert.ok(out.includes('_N.g = g;'), out);
            });

            it('lowers an exported abstract class', () => {
                const out = strip('namespace N { export abstract class C {} }');
                assert.ok(!/\bexport\b/.test(out), out);
                assert.ok(out.includes('_N.C = C;'), out);
            });

            it('lowers an exported enum', () => {
                const out = strip('namespace N { export enum E { A } }');
                assert.ok(!/\bexport\b/.test(out), out);
                assert.ok(out.includes('_N.E = E;'), out);
            });

            it('lowers an exported const enum', () => {
                const out = strip('namespace N { export const enum E { A = 1 } }');
                assert.ok(!/\bexport\b/.test(out), out);
                assert.ok(out.includes('_N.E = E;'), out);
            });
        });

        // A namespace merging with a class or function shares the existing
        // binding; emitting `let C;` after `class C {}` is a SyntaxError.
        describe('namespace merged with a class or function', () => {
            it('does not redeclare a class binding', () => {
                const out = strip('class C {}\nnamespace C { export const x = 1 }');
                assert.ok(!out.includes('let C;'), out);
                assert.ok(out.includes('(function(_C)'), out);
                assert.ok(out.includes('C||(C={})'), out);
            });

            it('does not redeclare a function binding', () => {
                const out = strip('function f() {}\nnamespace f { export const x = 1 }');
                assert.ok(!out.includes('let f;'), out);
                assert.ok(out.includes('(function(_f)'), out);
                assert.ok(out.includes('f||(f={})'), out);
            });
        });

        // The scanner tokenizes `type`/`async` as keywords, so binding
        // positions must accept contextual keywords, not just Identifier.
        describe('contextual keyword used as an import binding', () => {
            it('keeps `import * as type` intact', () => {
                const input = 'import * as type from "x";\ntype;';
                assert.strictEqual(strip(input), input);
            });

            it('keeps `import * as async` intact', () => {
                const input = 'import * as async from "x";\nconsole.log(async);';
                assert.strictEqual(strip(input), input);
            });

            it('keeps `export * as type` intact', () => {
                const input = 'export * as type from "x";\nconsole.log(1);';
                assert.strictEqual(strip(input), input);
            });

            it('erases a type-only namespace import with a keyword binding', () => {
                const out = strip('import type * as type from "x";\nconsole.log(1);');
                assert.strictEqual(out.trim(), 'console.log(1);');
            });

            it('erases a type-only import with a keyword binding', () => {
                const out = strip('import type type from "x";\nconsole.log(1);');
                assert.strictEqual(out.trim(), 'console.log(1);');
            });

            it('still keeps a keyword alias in a named import', () => {
                const input = 'import { A as type } from "x";\nconsole.log(type);';
                assert.strictEqual(strip(input), input);
            });
        });

        // Angle-bracket assertions whose type starts with a literal were only
        // recognized for identifier/keyword types.
        describe('angle-bracket assertion with a literal type', () => {
            it('erases a numeric literal type', () => {
                assert.strictEqual(strip('const a = <1>1;'), 'const a =    1;');
            });

            it('erases a string literal type', () => {
                assert.strictEqual(strip('const b = <"a">1;'), 'const b =      1;');
            });

            it('erases a union of literal types', () => {
                assert.strictEqual(strip('const c = <1 | 2>1;'), 'const c =        1;');
            });

            it('erases a negative numeric literal type', () => {
                assert.strictEqual(strip('const d = <-1>1;'), 'const d =     1;');
            });

            it('erases a template literal type', () => {
                assert.strictEqual(strip('const f = <`x`>1;'), 'const f =      1;');
            });
        });

        // A primitive type name can still be the head of a qualified name
        // (`namespace string { ... }` is valid TypeScript).
        describe('qualified type after a primitive keyword', () => {
            it('erases string.X', () => {
                assert.strictEqual(strip('var x: string.X;'), 'var x          ;');
            });

            it('erases number.X in a declarator with an initializer', () => {
                assert.strictEqual(strip('let y: number.X = 1;'), 'let y           = 1;');
            });

            it('erases keyof string.X', () => {
                const out = strip('let z: keyof string.X;');
                assert.ok(!out.includes('.X'), out);
            });
        });
    });
});
