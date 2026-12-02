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
                assert.strictEqual(
                    strip('namespace N { export async function f() { return 1 } }'),
                    '            let N;(function(_N){        async function f() { return 1 }_N.f = f; })(N||(N={}));');
            });

            it('lowers an exported async generator', () => {
                assert.strictEqual(
                    strip('namespace N { export async function* g() { yield 1 } }'),
                    '            let N;(function(_N){        async function* g() { yield 1 }_N.g = g; })(N||(N={}));');
            });

            it('lowers an exported abstract class', () => {
                assert.strictEqual(
                    strip('namespace N { export abstract class C {} }'),
                    '            let N;(function(_N){                 class C {}_N.C = C; })(N||(N={}));');
            });

            it('lowers an exported enum', () => {
                assert.strictEqual(
                    strip('namespace N { export enum E { A } }'),
                    '            let N;(function(_N){        var  E={ A:0 };E[E.A]="A";_N.E = E; })(N||(N={}));');
            });

            it('lowers an exported const enum', () => {
                assert.strictEqual(
                    strip('namespace N { export const enum E { A = 1 } }'),
                    '            let N;(function(_N){        const      E={ A : 1 };E[E.A]="A";_N.E = E; })(N||(N={}));');
            });
        });

        // A namespace merging with a class or function shares the existing
        // binding; emitting `let C;` after `class C {}` is a SyntaxError.
        describe('namespace merged with a class or function', () => {
            it('does not redeclare a class binding', () => {
                assert.strictEqual(
                    strip('class C {}\nnamespace C { export const x = 1 }'),
                    'class C {}\n            (function(_C){        const x = _C.x = 1 })(C||(C={}));');
            });

            it('does not redeclare a function binding', () => {
                assert.strictEqual(
                    strip('function f() {}\nnamespace f { export const x = 1 }'),
                    'function f() {}\n            (function(_f){        const x = _f.x = 1 })(f||(f={}));');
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
                const input = 'import type * as type from "x";\nconsole.log(1);';
                assert.strictEqual(strip(input),
                    ' '.repeat('import type * as type from "x";'.length) + '\nconsole.log(1);');
            });

            it('erases a type-only import with a keyword binding', () => {
                const input = 'import type type from "x";\nconsole.log(1);';
                assert.strictEqual(strip(input),
                    ' '.repeat('import type type from "x";'.length) + '\nconsole.log(1);');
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
                assert.strictEqual(strip('let z: keyof string.X;'),
                    'let z' + ' '.repeat(16) + ';');
            });
        });

        // ts-blank-space's fixture suite (temp/tsrs-compare/corpus/ts-blank-space)
        // found these: a parenthesised return type that is not a parameter list
        // used to swallow the outer arrow, and a type-only prefix after throw/
        // return used to leave the line break that ASI treats as the end of the
        // statement.
        describe('ts-blank-space regressions', () => {
            it('does not let a parenthesised union return type eat the arrow', () => {
                const input = 'var t1 = (): (void | string) => { }\n' +
                    'var t2 = (): void => { }';
                // `: (void | string) ` is 18 bytes and `: void ` is 7; types are
                // blanked, line breaks and the arrows stay put.
                assert.strictEqual(strip(input),
                    'var t1 = ()' + ' '.repeat(18) + '=> { }\n' +
                    'var t2 = ()' + ' '.repeat(7) + '=> { }');
            });

            it('does not let a parenthesised named union eat the following code', () => {
                const input = 'var a = (): (Foo | Bar) => { }\n' +
                    'var b = 1;';
                assert.strictEqual(strip(input),
                    'var a = ()' + ' '.repeat(14) + '=> { }\n' +
                    'var b = 1;');
            });

            it('does not let a parenthesised array type eat the arrow', () => {
                const input = 'var a = (): (string[]) => { }\n' +
                    'var b = 1;';
                assert.strictEqual(strip(input),
                    'var a = ()' + ' '.repeat(13) + '=> { }\n' +
                    'var b = 1;');
            });

            it('keeps a generic arrow operand on the throw line', () => {
                // `<T>` and the removed newline become spaces; the line break is
                // put back after the statement, so the blank line is deliberate.
                assert.strictEqual(
                    strip('(function* () {\n    throw<T>\n(v: T)=>v;\n});'),
                    '(function* () {\n    throw    (v   )=>v;\n\n});');
            });

            it('keeps a type assertion operand on the throw line', () => {
                assert.strictEqual(
                    strip('function f() {\n    throw<T>\n    foo;\n}'),
                    'function f() {\n    throw        foo;\n\n}');
            });

            it('keeps a type-only return operand after return', () => {
                assert.strictEqual(
                    strip('function f() {\n    return<T>\n    foo;\n}'),
                    'function f() {\n    return        foo;\n\n}');
            });

            it('terminates a field before an erased overload followed by *', () => {
                // The 14-byte signature is blanked and fixASI() writes `;` at its
                // first byte, so the preceding `j = 5` field cannot swallow `*`.
                assert.strictEqual(
                    strip('class C {\n' +
                        '    j = 5\n' +
                        '    method(): void\n' +
                        '    *[Symbol.iterator]() {}\n' +
                        '}'),
                    'class C {\n    j = 5\n    ;' + ' '.repeat(13) + '\n' +
                    '    *[Symbol.iterator]() {}\n}');
            });

            it('terminates a field before an erased index signature followed by *', () => {
                // Same hazard, but the erased member is an index signature.
                assert.strictEqual(
                    strip('class C {\n' +
                        '    p = 11\n' +
                        '    readonly [key: number]: any\n' +
                        '    *generator() {}\n' +
                        '}'),
                    'class C {\n    p = 11\n    ;' + ' '.repeat(26) + '\n' +
                    '    *generator() {}\n}');
            });

            it('terminates a field before an erased index signature followed by [', () => {
                assert.strictEqual(
                    strip('class C {\n' +
                        '    o = 10\n' +
                        '    static [key: string]: any\n' +
                        '    ["computed-field-2"] = 1\n' +
                        '}'),
                    'class C {\n    o = 10\n    ;' + ' '.repeat(24) + '\n' +
                    '    ["computed-field-2"] = 1\n}');
            });
        });
    });
});
