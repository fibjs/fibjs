/**
 * Regressions found by running TypeScript's own conformance suite and oxc's
 * transform fixtures against util.stripTypeScript (see temp/tsrs-compare).
 *
 * Each case below produced invalid JavaScript or a duplicate declaration
 * before the fix, so the assertion describes the tsc-compatible output, not
 * the historical behavior.
 */
var {
    describe, it, assert, strip, itThrowsDiff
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

            it('lowers an exported generator', () => {
                assert.strictEqual(
                    strip('namespace N { export function* g() { yield 1 } }'),
                    '            let N;(function(_N){        function* g() { yield 1 }_N.g = g; })(N||(N={}));');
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

            it('erases a bigint literal type', () => {
                assert.strictEqual(strip('const g = <1n>1;'), 'const g =     1;');
            });

            it('erases a tuple type', () => {
                assert.strictEqual(strip('const h = <[A, B]>1;'), 'const h =         1;');
            });

            it('erases an object type', () => {
                assert.strictEqual(strip('const i = <{ a: 1 }>1;'), 'const i =           1;');
            });

            it('leaves comparisons with literal-like operands alone', () => {
                // Only an expression that starts with `<` can be an assertion;
                // these are all binary comparisons.
                for (const input of [
                    'const x = a < 1;',
                    'const x = a < -1;',
                    'const x = a < "s";',
                    'const x = a < b > c;',
                ]) {
                    assert.strictEqual(strip(input), input, input);
                }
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

            it('does not let a parenthesised keyof type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (keyof T) => { };'),
                    'var t = ()' + ' '.repeat(12) + '=> { };');
            });

            it('does not let a parenthesised typeof type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (typeof x) => { };'),
                    'var t = ()' + ' '.repeat(13) + '=> { };');
            });

            it('does not let a parenthesised constructor type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (new () => T) => { };'),
                    'var t = ()' + ' '.repeat(16) + '=> { };');
            });

            it('does not let an abstract constructor type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (abstract new () => T) => { };'),
                    'var t = ()' + ' '.repeat(25) + '=> { };');
            });

            it('does not let a parenthesised import type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (import("x").T) => { };'),
                    'var t = ()' + ' '.repeat(18) + '=> { };');
            });

            it('does not let a parenthesised readonly array type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (readonly string[]) => { };'),
                    'var t = ()' + ' '.repeat(22) + '=> { };');
            });

            it('does not let a parenthesised unique symbol type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (unique symbol) => { };'),
                    'var t = ()' + ' '.repeat(18) + '=> { };');
            });

            it('does not let a parenthesised asserts type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (asserts x is T) => { };'),
                    'var t = ()' + ' '.repeat(19) + '=> { };');
            });

            it('does not let a parenthesised boolean literal type eat the arrow', () => {
                assert.strictEqual(strip('var t = (): (true) => { };'),
                    'var t = ()' + ' '.repeat(9) + '=> { };');
            });

            it('treats a standalone contextual primitive group as a function type', () => {
                // A parameter may be named `string`, `any`, ...: TypeScript reads
                // `(string) => T` as a function type, so the arrow and `T` belong
                // to the return type, not to the arrow body.
                const cases = [
                    ['string', 16], ['number', 16], ['boolean', 17],
                    ['any', 13], ['unknown', 17], ['never', 15],
                    ['object', 16], ['undefined', 19], ['symbol', 16],
                    ['bigint', 16],
                ];
                for (const [name, width] of cases) {
                    assert.strictEqual(
                        strip('var t = (): (' + name + ') => T => x => 0;'),
                        'var t = ()' + ' '.repeat(width) + '=> x => 0;',
                        name);
                }
            });

            it('keeps a standalone void or null group as a type', () => {
                // `void` and `null` cannot name a parameter, so the group is a
                // parenthesised type and the arrow body starts after `(null) =>`.
                for (const name of ['void', 'null']) {
                    assert.strictEqual(
                        strip('var t = (): (' + name + ') => T => x => 0;'),
                        'var t = ()' + ' '.repeat(9) + '=> T => x => 0;',
                        name);
                }
            });

            it('consumes a function type in a conditional return-type branch', () => {
                // Inside a type, `(Foo) => C` is always a function type; the
                // second `=>` is the arrow body.
                assert.strictEqual(
                    strip('var f = (): A extends B ? (Foo) => C : D => body;'),
                    'var f = ()' + ' '.repeat(31) + '=> body;');
            });

            it('consumes a function type in a generic return type', () => {
                assert.strictEqual(
                    strip('var f = (): Promise<(string) => T> => null;'),
                    'var f = ()' + ' '.repeat(25) + '=> null;');
            });

            it('consumes a nested function type in a function return type', () => {
                assert.strictEqual(
                    strip('var f = (): (a: string) => (Foo) => C => body;'),
                    'var f = ()' + ' '.repeat(28) + '=> body;');
            });

            it('keeps a typed parameter list as the arrow return type', () => {
                // `(a: number) => string` is the return type; only the outer
                // arrow's own parameters/body may be touched.
                assert.strictEqual(
                    strip('var t = (): (a: number) => string => x => "";'),
                    'var t = ()' + ' '.repeat(24) + '=> x => "";');
            });

            it('keeps an optional parameter list as the arrow return type', () => {
                assert.strictEqual(
                    strip('var t = (): (a?) => string => x => "";'),
                    'var t = ()' + ' '.repeat(17) + '=> x => "";');
            });

            it('keeps a rest parameter list as the arrow return type', () => {
                assert.strictEqual(
                    strip('var t = (): (...a: number[]) => string => x => "";'),
                    'var t = ()' + ' '.repeat(29) + '=> x => "";');
            });

            it('keeps the line breaks of a CRLF throw operand', () => {
                const input = 'function f() {\r\n' +
                    '    throw<T>\r\n' +
                    '    foo;\r\n' +
                    '}\r\n';
                assert.strictEqual(strip(input),
                    'function f() {\r\n' +
                    '    throw' + ' '.repeat(9) + 'foo;\n\r\n' +
                    '}\r\n');
                assert.strictEqual(input.split('\n').length,
                    strip(input).split('\n').length);
            });

            it('keeps every removed line break after a throw operand', () => {
                const input = 'function f() {\n' +
                    '    throw<T>\n' +
                    '\n' +
                    '    foo;\n' +
                    '}\n';
                assert.strictEqual(strip(input),
                    'function f() {\n' +
                    '    throw' + ' '.repeat(9) + 'foo;\n\n\n' +
                    '}\n');
            });

            it('does not join a return whose assertion starts on the next line', () => {
                // `return` followed by a line break is ASI: the line break must
                // stay, and the assertion on the next statement is just erased.
                assert.strictEqual(
                    strip('function f() {\n    return\n<T>foo;\n}'),
                    'function f() {\n    return\n' + ' '.repeat(3) + 'foo;\n}');
            });

            it('erases a same-line generic arrow after throw', () => {
                assert.strictEqual(
                    strip('(function* () {\n    throw <T>(v: T) => v;\n});'),
                    '(function* () {\n    throw' + ' '.repeat(4) + '(v' +
                    ' '.repeat(3) + ') => v;\n});');
            });

            it('does not prefix an erased first class member with a semicolon', () => {
                assert.strictEqual(
                    strip('class C { m(): void\n*[Symbol.iterator]() {} }'),
                    'class C {' + ' '.repeat(10) + '\n*[Symbol.iterator]() {} }');
            });

            it('does not prefix an erased first index signature with a semicolon', () => {
                assert.strictEqual(
                    strip('class C { [k: string]: any\n*gen() {} }'),
                    'class C {' + ' '.repeat(17) + '\n*gen() {} }');
            });

            it('does not prefix an erased first class member after a comment', () => {
                assert.strictEqual(
                    strip('class C { /* c */ m(): void\n*gen() {} }'),
                    'class C { /* c */' + ' '.repeat(10) + '\n*gen() {} }');
            });

            it('terminates a field before an erased abstract member followed by *', () => {
                assert.strictEqual(
                    strip('class C {\n' +
                        '    o = 1\n' +
                        '    abstract m(): void\n' +
                        '    *gen() {}\n' +
                        '}'),
                    'class C {\n    o = 1\n    ;' + ' '.repeat(17) + '\n' +
                    '    *gen() {}\n}');
            });

            it('does not terminate a field before an identifier member', () => {
                // No ASI hazard: `next` cannot continue `j = 5`.
                assert.strictEqual(
                    strip('class C {\n' +
                        '    j = 5\n' +
                        '    method(): void\n' +
                        '    next() {}\n' +
                        '}'),
                    'class C {\n    j = 5\n' + ' '.repeat(18) + '\n' +
                    '    next() {}\n}');
            });

            it('terminates the previous statement before an erased overload followed by (', () => {
                assert.strictEqual(
                    strip('a = 0\nfunction f(x: string): void;\n(function() {})();'),
                    'a = 0\n;' + ' '.repeat(27) + '\n(function() {})();');
            });

            it('terminates the previous statement before an erased overload followed by a template', () => {
                assert.strictEqual(
                    strip('a = 0\nfunction f(x: string): void;\n`x`;'),
                    'a = 0\n;' + ' '.repeat(27) + '\n`x`;');
            });

            it('terminates the previous statement before an erased overload followed by a regex', () => {
                assert.strictEqual(
                    strip('a = 0\nfunction f(x: string): void;\n/x/.test("y");'),
                    'a = 0\n;' + ' '.repeat(27) + '\n/x/.test("y");');
            });

            it('terminates the previous statement before an erased type alias followed by +', () => {
                assert.strictEqual(strip('a = 0\ntype T = A;\n+1;'),
                    'a = 0\n;' + ' '.repeat(10) + '\n+1;');
            });

            it('terminates the previous statement before an erased interface followed by +', () => {
                assert.strictEqual(strip('a = 0\ninterface I { }\n+1;'),
                    'a = 0\n;' + ' '.repeat(14) + '\n+1;');
            });

            it('keeps an empty statement as the body of if after an erased declaration', () => {
                assert.strictEqual(strip('if (x) type T = A;\n(foo)();'),
                    'if (x) ;' + ' '.repeat(10) + '\n(foo)();');
            });
        });

        // Bun's transpiler suite (test/bundler/transpiler/transpiler.test.js)
        // and the complete test/ tree added these. Expected values are exact
        // stripped layouts, checked against tsc where applicable.
        describe('Bun corpus regressions', () => {
            it('erases a type-only export star after a newline', () => {
                const input = "export type\n* from 'foo';\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat('export type'.length) + '\n' +
                    ' '.repeat("* from 'foo';".length) + '\nx;');
            });

            it('erases a type-only export star alias after a newline', () => {
                const input = "export type\n* as ns from 'foo';\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat('export type'.length) + '\n' +
                    ' '.repeat("* as ns from 'foo';".length) + '\nx;');
            });

            it('erases typeof this.#private in a getter return type', () => {
                assert.strictEqual(
                    strip('class C { get d(): typeof this.#d {} }'),
                    'class C { get d()' + ' '.repeat(17) + '{} }');
            });

            it('erases typeof this.#private in a variable annotation', () => {
                assert.strictEqual(strip('const a: typeof this.#a = 1;'),
                    'const a' + ' '.repeat(17) + '= 1;');
            });

            it('erases an export import type-equals declaration', () => {
                const input = "export import type from = require('mod');\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat("export import type from = require('mod');".length) + '\nx;');
            });

            it('keeps interface as an identifier before =', () => {
                assert.strictEqual(strip('interface = t => 0;'), 'interface = t => 0;');
            });

            it('erases the postfix ! after a variable type', () => {
                assert.strictEqual(strip('let n: number! = y;'),
                    'let n' + ' '.repeat(10) + '= y;');
            });

            it('does not let unique eat the initializer =', () => {
                assert.strictEqual(strip('const u: unique = y;'),
                    'const u' + ' '.repeat(9) + '= y;');
            });

            it('parenthesises async in a for-of initializer after as', () => {
                assert.strictEqual(strip('for (async as any of [7]);'),
                    'for ((async)' + ' '.repeat(8) + 'of [7]);');
            });

            it('parenthesises async in a for-of initializer after satisfies', () => {
                assert.strictEqual(strip('for (async satisfies T of [7]);'),
                    'for ((async)' + ' '.repeat(13) + 'of [7]);');
            });

            it('parenthesises async in a for-of initializer after !', () => {
                assert.strictEqual(strip('for (async! of [7]);'),
                    'for ((async)' + ' '.repeat(2) + 'of [7]);');
            });

            it('leaves a ternary async call untouched when : is the separator', () => {
                assert.strictEqual(strip('x = a ? async (b) : c => d;'),
                    'x = a ? async (b) : c => d;');
            });

            it('erases an async arrow return type when a false branch follows', () => {
                assert.strictEqual(strip('x = a ? async (b) : c => d : e;'),
                    'x = a ? async (b)' + ' '.repeat(5) + '=> d : e;');
            });

            it('erases as inside dynamic import options', () => {
                assert.strictEqual(strip('import("./x", {} as any);'),
                    'import("./x", {}' + ' '.repeat(7) + ');');
            });

            it('erases inner and outer as in dynamic import options', () => {
                assert.strictEqual(
                    strip('import("./x", { with: {} as any } as any);'),
                    'import("./x", { with: {}' + ' '.repeat(8) + '}' +
                    ' '.repeat(7) + ');');
            });

            it('keeps an as chain after a parenthesised parameter default', () => {
                assert.strictEqual(
                    strip('const F = function (id: number = (a = 1, b.c, 40)) {} as any;'),
                    'const F = function (id' + ' '.repeat(9) +
                    '= (a = 1, b.c, 40)) {}' + ' '.repeat(7) + ';');
            });

            it('erases an exported type-only import equals with any name', () => {
                const input = "export import type Foo = require('mod');\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat("export import type Foo = require('mod');".length) + '\nx;');
            });

            it('erases an exported type-only import equals with a qualified name', () => {
                const input = 'export import type Foo = A.B.C;\nx;';
                assert.strictEqual(strip(input),
                    ' '.repeat('export import type Foo = A.B.C;'.length) + '\nx;');
            });

            it('erases a type-only import equals with a qualified name', () => {
                const input = 'import type Foo = A.B.C;\nx;';
                assert.strictEqual(strip(input),
                    ' '.repeat('import type Foo = A.B.C;'.length) + '\nx;');
            });

            itThrowsDiff('rejects an exported value import equals',
                "export import Foo = require('mod');",
                /import equals declaration is not supported/i,
                /not supported in strip-only/i);

            it('erases a type-only export star with a with clause', () => {
                const input = "export type * from 'm' with { type: 'json' };\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat("export type * from 'm' with { type: 'json' };".length) + '\nx;');
            });

            it('erases a type-only export star with an assert clause', () => {
                const input = "export type * from 'm' assert { type: 'json' };\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat("export type * from 'm' assert { type: 'json' };".length) + '\nx;');
            });

            it('erases a type-only export star alias on one line', () => {
                const input = "export type * as ns from 'm';\nx;";
                assert.strictEqual(strip(input),
                    ' '.repeat("export type * as ns from 'm';".length) + '\nx;');
            });

            it('erases typeof this.#private in a static method', () => {
                assert.strictEqual(
                    strip('class C {\n' +
                        '    static #a = 1;\n' +
                        '    static m() { let x: typeof this.#a; return x; }\n' +
                        '}'),
                    'class C {\n' +
                    '    static #a = 1;\n' +
                    '    static m() { let x' + ' '.repeat(16) + '; return x; }\n' +
                    '}');
            });

            it('erases an interface whose body starts on the next line', () => {
                assert.strictEqual(
                    strip('interface Foo\n{ a: string }\nx;'),
                    ' '.repeat('interface Foo'.length) + '\n' +
                    ' '.repeat('{ a: string }'.length) + '\nx;');
            });

            it('erases an exported interface', () => {
                const input = 'export interface Foo { a: string }\nx;';
                assert.strictEqual(strip(input),
                    ' '.repeat('export interface Foo { a: string }'.length) + '\nx;');
            });

            it('parenthesises async in a for-in initializer after as', () => {
                assert.strictEqual(strip('for (async as any in obj);'),
                    'for ((async)' + ' '.repeat(8) + 'in obj);');
            });

            it('parenthesises async in a for-of initializer after as const', () => {
                assert.strictEqual(strip('for (async as const of [7]);'),
                    'for ((async)' + ' '.repeat(10) + 'of [7]);');
            });

            it('keeps a plain async for-of initializer untouched', () => {
                assert.strictEqual(strip('for (async of [7]);'),
                    'for (async of [7]);');
            });

            it('erases as inside the dynamic import options object', () => {
                assert.strictEqual(strip('import("./x", { with: {} as any });'),
                    'import("./x", { with: {}' + ' '.repeat(8) + '});');
            });

            it('erases satisfies on dynamic import options', () => {
                assert.strictEqual(strip('import("./x", {} satisfies T);'),
                    'import("./x", {}' + ' '.repeat(12) + ');');
            });

            it('keeps plain dynamic import options untouched', () => {
                assert.strictEqual(strip('import("./x", {});'),
                    'import("./x", {});');
            });

            it('keeps a parenthesised parameter default without a cast', () => {
                assert.strictEqual(
                    strip('const F = function (id: number = (a = 1, b.c, 40)) {};'),
                    'const F = function (id' + ' '.repeat(9) + '= (a = 1, b.c, 40)) {};');
            });

            it('keeps a parenthesised parameter default in a plain arrow', () => {
                assert.strictEqual(strip('const g = (id = (a = 1, b.c, 40)) => id;'),
                    'const g = (id = (a = 1, b.c, 40)) => id;');
            });
        });

        // A ternary's true branch parses with allowReturnTypeInArrowFunction
        // set to false so that `a ? async (b) : c => d` keeps its call and
        // false branch. That flag must not leak into nested expression
        // contexts: object literals, array elements and argument lists start
        // a fresh assignment expression where a return type is always valid.
        describe('Arrow return types in nested ternary contexts', () => {
            it('erases an async arrow return type in an object literal', () => {
                const input = 'const x = { ...(cond ? { f: async (a: { b: string }): Promise<string[]> => [] } : {}) };';
                const expected = 'const x = { ...(cond ? { f: async (a' +
                    ' '.repeat(15) + ')' + ' '.repeat(20) + '=> [] } : {}) };';
                assert.strictEqual(strip(input), expected);
            });

            it('erases an arrow return type in an object literal', () => {
                const input = 'const x = { ...(cond ? { f: (a: { b: string }): Promise<string[]> => [] } : {}) };';
                const expected = 'const x = { ...(cond ? { f: (a' +
                    ' '.repeat(15) + ')' + ' '.repeat(20) + '=> [] } : {}) };';
                assert.strictEqual(strip(input), expected);
            });

            it('erases an async arrow return type in an array element', () => {
                const input = 'const x = cond ? [async (a: { b: string }): Promise<string[]> => [], 1] : null;';
                const expected = 'const x = cond ? [async (a' +
                    ' '.repeat(15) + ')' + ' '.repeat(20) + '=> [], 1] : null;';
                assert.strictEqual(strip(input), expected);
            });

            it('erases an async arrow return type in an argument list', () => {
                const input = 'const x = cond ? foo(async (a: { b: string }): Promise<string[]> => [], 1) : null;';
                const expected = 'const x = cond ? foo(async (a' +
                    ' '.repeat(15) + ')' + ' '.repeat(20) + '=> [], 1) : null;';
                assert.strictEqual(strip(input), expected);
            });

            it('erases an async arrow return type in an object argument', () => {
                const input = 'const x = cond ? foo({ f: async (a: { b: string }): Promise<string[]> => [] }) : null;';
                const expected = 'const x = cond ? foo({ f: async (a' +
                    ' '.repeat(15) + ')' + ' '.repeat(20) + '=> [] }) : null;';
                assert.strictEqual(strip(input), expected);
            });

            it('erases an async arrow return type in a nested object literal', () => {
                const input = 'const m = {\n' +
                    '    ...(st ? {\n' +
                    '        read: async (input: { id: string }): Promise<string[]> => {\n' +
                    '            return [];\n' +
                    '        },\n' +
                    '    } : {}),\n' +
                    '};';
                const expected = 'const m = {\n' +
                    '    ...(st ? {\n' +
                    '        read: async (input' + ' '.repeat(16) + ')' +
                    ' '.repeat(20) + '=> {\n' +
                    '            return [];\n' +
                    '        },\n' +
                    '    } : {}),\n' +
                    '};';
                assert.strictEqual(strip(input), expected);
            });
        });
    });
});
