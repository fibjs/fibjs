var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

// Every non-newline byte becomes a space; the newlines stay. Spelling out "this
// whole declaration is erased, in place".
const erased = (s) => s.replace(/[^\n]/g, ' ');

describe('TypeScript Type Erasure Tests', () => {

    describe('Basic Type Annotations', () => {

        it('should strip variable type annotation', () => {
            assert.strictEqual(strip('const x: string = "hello";'), 'const x         = "hello";');
        });

        it('should strip number type annotation', () => {
            assert.strictEqual(strip('let count: number = 42;'), 'let count         = 42;');
        });

        it('should strip boolean type annotation', () => {
            assert.strictEqual(strip('var flag: boolean = true;'), 'var flag          = true;');
        });

        it('should strip union type annotation', () => {
            assert.strictEqual(strip('const value: string | number = "test";'), 'const value                  = "test";');
        });

        it('should strip array type annotation', () => {
            assert.strictEqual(strip('const arr: number[] = [1, 2, 3];'), 'const arr           = [1, 2, 3];');
        });

        it('should strip generic array type annotation', () => {
            assert.strictEqual(strip('const arr: Array<string> = ["a", "b"];'), 'const arr                = ["a", "b"];');
        });

        it('should strip qualified name type annotation', () => {
            assert.strictEqual(strip('const x: A.B = 1;'), 'const x      = 1;');
        });

        it('should strip qualified name type in block', () => {
            assert.strictEqual(strip('{ const x: A.B = 1; }'), '{ const x      = 1; }');
        });

        it('should strip qualified name array type in block', () => {
            assert.strictEqual(strip('{ const x: A.B[] = []; }'), '{ const x        = []; }');
        });

        it('should strip qualified name type in function body', () => {
            assert.strictEqual(strip('function f() { const x: ts.Node = null; }'), 'function f() { const x          = null; }');
        });

        it('should strip constructor type annotation', () => {
            assert.strictEqual(strip('let x: new () => T;'), 'let x             ;');
        });

        it('should strip constructor type with parameters', () => {
            assert.strictEqual(strip('let x: new (a: number) => T;'), 'let x                      ;');
        });

        it('should strip function type annotation', () => {
            assert.strictEqual(strip('let x: () => T;'), 'let x         ;');
        });

        it('should strip function type with parameters', () => {
            assert.strictEqual(strip('let x: (a: number) => T;'), 'let x                  ;');
        });

    });

    describe('Function Type Annotations', () => {

        it('should strip function parameter types', () => {
            assert.strictEqual(strip('function greet(name: string) { return name; }'), 'function greet(name        ) { return name; }');
        });

        it('should strip function return type', () => {
            assert.strictEqual(strip('function add(a: number, b: number): number { return a + b; }'), 'function add(a        , b        )         { return a + b; }');
        });

        it('should strip type predicate return type', () => {
            assert.strictEqual(strip('function isString(x: any): x is string { return typeof x === "string"; }'), 'function isString(x     )              { return typeof x === "string"; }');
        });

        it('should strip type predicate with generic type', () => {
            assert.strictEqual(strip('function isArray(x): x is Array<any> { return true; }'), 'function isArray(x)                  { return true; }');
        });

        it('should strip type predicate in arrow function', () => {
            assert.strictEqual(strip('const isNum = (x: any): x is number => typeof x === "number";'), 'const isNum = (x     )              => typeof x === "number";');
        });

        it('should strip arrow function types', () => {
            assert.strictEqual(strip('const fn = (x: number): string => x.toString();'), 'const fn = (x        )         => x.toString();');
        });

        it('should strip optional parameter', () => {
            assert.strictEqual(strip('function test(a: string, b?: number) { return a; }'), 'function test(a        , b         ) { return a; }');
        });

        it('should strip optional parameter with contextual keyword name', () => {
            // 'type' is a contextual keyword but can be used as parameter name
            assert.strictEqual(strip('function f(type?: string) {}'), 'function f(type         ) {}');
        });

        it('should strip multiple optional parameters with keyword names', () => {
            assert.strictEqual(strip('function f(get?: number, set?: string) {}'), 'function f(get         , set         ) {}');
        });

        it('should strip default parameter with type', () => {
            assert.strictEqual(strip('function test(x: number = 10) { return x; }'), 'function test(x         = 10) { return x; }');
        });

        it('should strip parameter types inside arrow function body block', () => {
            const input = '(() => { function test(description: string, source: string, verifier: (file: ts.SourceFile, checker: ts.TypeChecker, program: ts.Program) => void) { return source; } })();';
            const out = strip(input);
            assert.strictEqual(
                normalize(out),
                '(() => { function test(description , source , verifier ) { return source; } })();'
            );
        });

    });

    describe('Generic Types', () => {

        it('should strip generic function declaration', () => {
            assert.strictEqual(strip('function identity<T>(arg: T): T { return arg; }'), 'function identity   (arg   )    { return arg; }');
        });

        it('should strip multiple generic parameters', () => {
            assert.strictEqual(strip('function pair<K, V>(key: K, value: V): [K, V] { return [key, value]; }'), 'function pair      (key   , value   )         { return [key, value]; }');
        });

        it('should strip generic constraint', () => {
            assert.strictEqual(strip('function longest<T extends { length: number }>(a: T, b: T): T { return a.length > b.length ? a : b; }'), 'function longest                              (a   , b   )    { return a.length > b.length ? a : b; }');
        });

        it('should strip generic class', () => {
            assert.strictEqual(strip('class Box<T> { value: T; }'), 'class Box    { value   ; }');
        });

    });

    describe('Interface and Type Alias', () => {

        it('should erase interface declaration completely', () => {
            assert.strictEqual(strip('interface User { name: string; age: number; }'), '                                             ');
        });

        it('should erase interface with generics completely', () => {
            assert.strictEqual(strip('interface List<T> { items: T[]; }'), '                                 ');
        });

        it('should erase interface with multiple generics completely', () => {
            assert.strictEqual(strip('interface Map<K, V> {}'), '                      ');
        });

        it('should erase interface with extends completely', () => {
            assert.strictEqual(strip('interface Child extends Parent {}'), '                                 ');
        });

        it('should erase interface with multiple extends completely', () => {
            assert.strictEqual(strip('interface Mixed extends A, B, C {}'), '                                  ');
        });

        it('should erase multiline interface completely', () => {
            assert.strictEqual(strip('interface Person {\n  name: string;\n  age: number;\n}'), '                  \n               \n              \n ');
        });

        it('should remove type alias completely', () => {
            assert.strictEqual(strip('type Status = "active" | "inactive";'), '                                    ');
        });

        it('should remove complex type alias', () => {
            assert.strictEqual(strip('type Callback<T> = (data: T) => void;'), '                                     ');
        });

    });

    describe('Type Assertions', () => {

        it('should strip as assertion', () => {
            assert.strictEqual(strip('const x = value as string;'), 'const x = value          ;');
        });

        it('should preserve trailing comment after as assertion', () => {
            const input = 'const x = 1 as number /*c*/ + 1;';
            const expected = 'const x = 1           /*c*/ + 1;';
            assert.strictEqual(strip(input), expected);
        });

        it('should strip as assertion inside parenthesized comparison operand', () => {
            const input = 'for (let index = 0; index < (value as unknown[]).length; index++) {}';
            const out = strip(input);
            assert.strictEqual(normalize(out), 'for (let index = 0; index < (value ).length; index++) {}');
        });

        it('should strip as assertion in parens', () => {
            assert.strictEqual(strip('const x = (value as string);'), 'const x = (value          );');
        });

        it('should strip non-null assertion', () => {
            assert.strictEqual(strip('const x = value!;'), 'const x = value ;');
        });

        it('should strip satisfies expression', () => {
            assert.strictEqual(strip('const x = { name: "test" } satisfies User;'), 'const x = { name: "test" }               ;');
        });

        it('should preserve trailing comment after satisfies', () => {
            const input = 'const x = 1 satisfies number /*c*/ + 1;';
            const expected = 'const x = 1                  /*c*/ + 1;';
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Class Members', () => {

        it('should strip class property type', () => {
            assert.strictEqual(strip('class Test { name: string = ""; }'), 'class Test { name         = ""; }');
        });

        it('should strip access modifiers with types', () => {
            assert.strictEqual(strip('class Test { private name: string = ""; public age: number = 0; }'), 'class Test {         name         = "";        age         = 0; }');
        });

        it('should strip readonly modifier with type', () => {
            assert.strictEqual(strip('class Test { readonly id: number = 1; }'), 'class Test {          id         = 1; }');
        });

        // TypeScript declares the field and assigns it in the constructor, so the
        // modifiers are erased and `this.name = name;` is lowered into the body.
        // (amaro rejects parameter properties in strip-only mode instead.)
        itDiff('should lower constructor parameter properties',
            'class Test { constructor(public name: string, private age: number) {} }',
            'class Test { constructor(       name        ,         age        ) {this.name=name;this.age=age;} }',
            null);

        it('should strip class method with three parameters', () => {
            // Bug: second parameter type was not stripped
            const input = 'class A { parse(a: string, b: HTMLElement, c: HTMLElement) {} }';
            const out = strip(input);
            assert.ok(!out.includes(':'), out);
            assert.doesNotThrow(() => new Function(out), out);
        });

        it('should strip class method with protected async and three parameters', () => {
            const input = 'class A { protected async parse(a: string, b: HTMLElement, c: HTMLElement): Promise<void> {} }';
            const out = strip(input);
            assert.ok(!out.includes(':'), out);
            assert.doesNotThrow(() => new Function(out), out);
        });

        it('should strip abstract class members', () => {
            const input = 'abstract class Animal { abstract speak(): void; }';
            const out = strip(input);
            assert.ok(out.includes('class Animal'), out);
            assert.ok(!out.includes('abstract'), out);
            assert.ok(!out.includes('speak()'), out);
            assert.doesNotThrow(() => new Function(out), out);
        });

        it('should strip abstract keyword in class declaration', () => {
            const input = 'abstract class Animal { speak(): void { return; } }';
            const out = strip(input);
            assert.ok(!out.includes('abstract class'), out);
            assert.ok(out.includes('class Animal'), out);
        });

        it('should strip implements clause', () => {
            assert.strictEqual(strip('class Dog implements Animal { speak() {} }'), 'class Dog                   { speak() {} }');
        });

        it('should strip implements clause with generic type parameters', () => {
            assert.strictEqual(strip('class testClass8 implements IFoo<{ x: V }> { }'), 'class testClass8                           { }');
        });

        it('should strip implements clause with multiple interfaces', () => {
            assert.strictEqual(strip('class Test implements Foo, Bar<T> {}'), 'class Test                        {}');
        });

        it('should strip constructor overload signature without body', () => {
            const input = `class A {
    constructor(x: string);
    constructor(x: string) { this.x = x; }
}`;
            const out = strip(input);
            // No constructor signature should remain.
            assert.ok(!/constructor\([^)]*\)\s*;/.test(out), out);
            assert.doesNotThrow(() => new Function(out), out);
        });

        it('should strip class property type with decorated export class', () => {
            const input = `@deco
export class ClassA {
    array: SomeClass[];
}`;
            const out = strip(input);
            assert.ok(!out.includes('SomeClass'), 'should not contain SomeClass type');
            assert.ok(out.includes('array'), 'should contain property name');
        });

    });

    describe('Line and Column Preservation', () => {

        it('should preserve line count', () => {
            const input = `const x: string = "a";
const y: number = 1;
const z: boolean = true;`;
            const output = strip(input);
            assert.strictEqual(input.split('\n').length, output.split('\n').length);
        });

        it('should preserve position with spaces', () => {
            const input = 'const x: string = "hello";';
            const output = strip(input);
            assert.strictEqual(input.indexOf('"hello"'), output.indexOf('"hello"'));
        });

    });

    describe('Complex Cases', () => {

        it('should handle nested generics', () => {
            assert.strictEqual(strip('const data: Map<string, Array<Promise<number>>> = new Map();'), 'const data                                      = new Map();');
        });

        it('should handle conditional types (in type alias)', () => {
            assert.strictEqual(strip('type IsString<T> = T extends string ? true : false;'), '                                                   ');
        });

        it('should handle mapped types (in type alias)', () => {
            assert.strictEqual(strip('type Readonly<T> = { readonly [K in keyof T]: T[K] };'), '                                                     ');
        });

        // Type alias with template literal type should be completely removed
        it('should handle template literal types (in type alias)', () => {
            assert.strictEqual(strip('type EventName = `on${string}`;'), '                               ');
        });

        it('should handle mixed code with interface erasure', () => {
            const input = `
interface Config {
    debug: boolean;
}

function setup(config: Config): void {
    console.log(config);
}

const cfg: Config = { debug: true };
setup(cfg);
`;
            const expected = `
                  
                   
 

function setup(config        )       {
    console.log(config);
}

const cfg         = { debug: true };
setup(cfg);
`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Numeric Separators', () => {
        // `1_000` is one literal, not `1` followed by an identifier. Getting that
        // wrong leaves stray identifiers behind when a type is erased.

        itDiff('should strip a separated number in a type position',
            'const x: 1_000 = 1;',
            'const x        = 1;',
            'const x        = 1;');

        itDiff('should erase a type alias holding a separated number',
            'type T = 1_000;',
            ' '.repeat('type T = 1_000;'.length),
            ' '.repeat('type T = 1_000;'.length));

        itDiff('should strip a separated number in an interface member',
            'interface I { a: 0b0000_0010 }',
            ' '.repeat('interface I { a: 0b0000_0010 }'.length),
            ' '.repeat('interface I { a: 0b0000_0010 }'.length));

        itDiff('should leave separated numbers in values alone',
            'const a = 1_000; const b = 0xfc_00; const c = 0b1_01;',
            'const a = 1_000; const b = 0xfc_00; const c = 0b1_01;',
            'const a = 1_000; const b = 0xfc_00; const c = 0b1_01;');

        itDiff('should leave a separated number in an expression alone',
            'const d = (c.charCodeAt(i) & 0xfc_00) === 0xd8_00;',
            'const d = (c.charCodeAt(i) & 0xfc_00) === 0xd8_00;',
            'const d = (c.charCodeAt(i) & 0xfc_00) === 0xd8_00;');

    });

    describe('Shift Operators', () => {        // The scanner splits `>>` into two `>` tokens (the type-argument code needs
        // them separate to close `A<B<C>>`), so the expression parser has to merge
        // them back. Without that `a >> 1` parses as `a > (> 1)` and the expression
        // ends early, which leaves whatever follows it unstripped.

        it('should keep a type annotation that follows a shift', () => {
            const input = 'const x = a >> 1, y: number = 3;';
            assert.strictEqual(strip(input), 'const x = a >> 1, y         = 3;');
        });

        it('should keep a type annotation that follows an unsigned shift', () => {
            const input = 'const x = a >>> 1, y: number = 3;';
            assert.strictEqual(strip(input), 'const x = a >>> 1, y         = 3;');
        });

        it('should still erase a type assertion after a shift', () => {
            assert.strictEqual(strip('const x = a >> 1 as number;'),
                'const x = a >> 1          ;');
        });

        it('should handle the shift assignment operators', () => {
            assert.strictEqual(strip('x >>= 1;'), 'x >>= 1;');
            assert.strictEqual(strip('x >>>= 1;'), 'x >>>= 1;');
            assert.strictEqual(strip('x >>= 1 as number;'), 'x >>= 1          ;');
        });

        it('should not mistake a comparison for a shift', () => {
            assert.strictEqual(strip('const r = a < b >> c;'), 'const r = a < b >> c;');
            assert.strictEqual(strip('const r = a > b >> c;'), 'const r = a > b >> c;');
        });

        it('should still consume type arguments that end in `>>`', () => {
            // The two `>` here close two type argument lists, not a shift.
            assert.strictEqual(strip('const y = f<A<B>>(x);'), 'const y = f      (x);');
            assert.strictEqual(strip('const z: A<B<C>> = q;'), 'const z          = q;');
        });

        it('should not merge non-adjacent greater-than tokens', () => {
            if (USE_AMARO) return; // amaro rejects `a > > b` as invalid syntax
            // A space between the characters means these are comparisons (and
            // invalid JavaScript), not shifts; leave them as written.
            assert.strictEqual(strip('const x = a > > b;'), 'const x = a > > b;');
            assert.strictEqual(strip('const x = a > >= b;'), 'const x = a > >= b;');
        });

    });

    describe('RegExp After Less-Than', () => {
        // `x </re/` is a comparison against a regular-expression literal. JSX is
        // not part of the `.ts` grammar, so `</` must not merge into one token:
        // doing that left the regex body as loose tokens and erased its `!` as
        // if it were a non-null assertion.

        it('should keep a regex literal that follows a less-than sign', () => {
            assert.strictEqual(strip('x </!a/u;\n'), 'x </!a/u;\n');
            assert.strictEqual(strip('x </a!/u;\n'), 'x </a!/u;\n');
            assert.strictEqual(strip('x </!/;\n'), 'x </!/;\n');
        });

        it('should still erase the annotation around such a regex', () => {
            assert.strictEqual(strip('const v: boolean = x </!a/u.test(y);\n'),
                'const v          = x </!a/u.test(y);\n');
        });

        it('should stay in sync on the following line', () => {
            assert.strictEqual(strip('x </!a/u;\nconst y: number = 1;\n'),
                'x </!a/u;\nconst y         = 1;\n');
        });

        it('should keep a comment that follows a less-than in a type list', () => {
            assert.strictEqual(strip('f</*c*/ T>();\n'), 'f         ();\n');
        });
    });

});

describe('TypeScript Type Erasure Tests', () => {

    describe('Import/Export Types', () => {

        it('should remove type-only import entirely', () => {
            // import type { ... } is a type-only import, should be entirely removed
            const input = 'import type { User } from "./types";';
            const expected = '                                    ';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove multiline type-only import entirely', () => {
            const input = `import type {
    A,
    B,
    C
} from "./x";`;
            const result = strip(input);
            assert.ok(!result.includes('A'), 'should not contain A');
            assert.ok(!result.includes('B'), 'should not contain B');
            assert.ok(!result.includes('C'), 'should not contain C');
            assert.ok(!result.includes('from'), 'should not contain from');
        });

        it('should remove type-only namespace import', () => {
            const input = 'import type * as Types from "./types";';
            const expected = '                                      ';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove type-only export entirely', () => {
            // export type { ... } is a type-only export, should be entirely removed
            const input = 'export type { User };';
            const expected = '                     ';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove type-only re-export entirely', () => {
            // export type { ... } from '...' is a type-only re-export, should be entirely removed
            const input = "export type { A, B, C } from './types';";
            const expected = '                                       ';
            assert.strictEqual(strip(input), expected);
        });

        itDiff('should erase export as namespace (UMD declaration)',
            // It only tells the type checker about a global, so there is nothing to
            // emit - and leaving it behind is JavaScript the engine rejects. amaro
            // still leaves it in place, so the outputs differ here.
            'export as namespace MyLib;',
            ' '.repeat('export as namespace MyLib;'.length),
            'export as namespace MyLib;');

        // Both fibjs and amaro completely remove type-only imports including the identifier
        it('should handle inline type import', () => {
            assert.strictEqual(strip('import { type User, getData } from "./module";'), 'import {            getData } from "./module";');
        });

        it('should erase export type alias with arrow function type completely', () => {
            const input = 'export type Fn = (x: T) => R;';
            const expected = '                             ';
            const out = strip(input);
            assert.strictEqual(out, expected);
            assert.ok(!out.includes('=>'), 'Arrow should not leak: ' + out);
        });

        it('should erase export type alias with generic arrow function type completely', () => {
            const input = 'export type GetResult<T extends Base, R extends Result> = (resolution: T) => R | undefined;';
            const out = strip(input);
            assert.ok(/^\s*$/.test(out), 'Should be completely erased: ' + out);
            assert.ok(!out.includes('=>'), 'Arrow should not leak: ' + out);
        });

        it('should remove import type with dotted access', () => {
            // import("module").Foo.Bar should be fully stripped
            const input = 'let x: import("mocha").reporters.XUnit | undefined;';
            const expected = 'let x                                             ;';
            assert.strictEqual(strip(input), expected);
        });

        // `<const>expr` is a const assertion: `const` starts no JSX in a `.ts`
        // file, and TypeScript erases it (`tsc` emits plain `expr`). amaro and
        // ts-blank-space leave it in place, so there is nothing to compare.
        it('should erase a const assertion <const>', () => {
            if (USE_AMARO) return;
            assert.strictEqual(strip('let q1 = <const> 10;'), 'let q1 =         10;');
            assert.strictEqual(strip('f(<const>[1]);'), 'f(       [1]);');
            assert.strictEqual(strip('const a = <const>{a:1};'), 'const a =        {a:1};');
        });

        it('should erase const assertions in a declaration list', () => {
            if (USE_AMARO) return;
            const input = `let q1 = <const> 10;
let q2 = <const> 'abc';
let q3 = <const> true;
let q4 = <const> [1, 2, 3];`;
            const expected = `let q1 =         10;
let q2 =         'abc';
let q3 =         true;
let q4 =         [1, 2, 3];`;
            assert.strictEqual(strip(input), expected);
        });

        // amaro doesn't support angle-bracket syntax for type assertions
        itDiff('should remove a plain type assertion and a const assertion',
            `let v1 = <string>'abc';
let v2 = <const> 'abc';`,
            `let v1 =         'abc';
let v2 =         'abc';`,  // fibjs: removes both
            null  // amaro: throws (angle-bracket syntax not supported)
        );

        it('should remove import type with deeply nested dotted access', () => {
            const input = 'let x: import("foo").a.b.c.d;';
            const expected = 'let x                       ;';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove decorator and this parameter from function', () => {
            // Decorators are a Stage 3 proposal, not part of JavaScript yet, so
            // amaro leaves `@dec` in place and the result does not parse. Stripping
            // it is fibjs's own behaviour, with nothing to compare against.
            if (USE_AMARO) return;
            // Decorator on this parameter should be removed along with the this parameter
            const input = 'function direct(@dec this: C) { return this.n; }';
            const expected = 'function direct(            ) { return this.n; }';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove this parameter with type from function', () => {
            const input = 'function foo(this: C, x: number) { return x; }';
            const expected = 'function foo(         x        ) { return x; }';
            assert.strictEqual(strip(input), expected);
        });

        it('should preserve parameter decorators', () => {
            // Parameter decorators are preserved (matches amaro behavior)
            const input = 'function foo(@dec x: number) { return x; }';
            const out = strip(input);
            assert.ok(out.includes('@dec'), 'Should preserve parameter decorator');
            assert.ok(!out.includes(': number'), 'Should remove type annotation');
        });

        it('should handle static as property name', () => {
            // Second 'static' is a property name, not a modifier
            const input = 'class C { static static m() {} }';
            const expected = 'class C { static static m() {} }';
            assert.strictEqual(strip(input), expected);
        });

        // fibjs preserves 'static static', amaro erases both
        itDiff('should handle static static with type annotation',
            'class C { static static [x: string]: string; }',
            'class C { static static                      }',  // fibjs: preserves static static
            'class C {                                    }'   // amaro: erases entirely
        );

        it('should remove decorator from this parameter in class method', () => {
            // amaro leaves the decorator in place, so there is nothing to compare.
            if (USE_AMARO) return;
            const input = 'class C { method(@dec this: C) {} }';
            const expected = 'class C { method(            ) {} }';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove decorator from this parameter with other parameters', () => {
            // The input puts `this` second, which TypeScript does not allow - amaro
            // refuses it outright. fibjs treats the name as an ordinary parameter
            // there, and that is what this case pins.
            if (USE_AMARO) return;
            // When 'this' is not the first parameter, it's treated as a regular identifier
            const input = 'class C { method(@dec allowed: C, @dec this: C) {} }';
            const out = strip(input);
            assert.ok(out.includes('@dec allowed'), 'Should preserve decorator on regular param');
            assert.ok(out.includes('@dec this'), 'Should preserve this as regular param name in non-first position');
            assert.ok(!out.includes(': C'), 'Should remove type annotations');
        });

        // amaro throws for override without extends
        itDiff('should handle static override static',
            'class C { static override static }',
            'class C { static          static }',  // fibjs: removes override
            null  // amaro: throws (override requires extends)
        );

        it('should remove abstract on same line', () => {
            const input = 'abstract class A {}';
            const out = strip(input);
            assert.ok(!out.includes('abstract'), 'Should remove abstract modifier');
            assert.ok(out.includes('class A'), 'Should keep class');
        });

        it('should preserve abstract with line break (ASI)', () => {
            const input = 'abstract\nclass B {}';
            const out = strip(input);
            assert.ok(out.includes('abstract'), 'Should preserve abstract as identifier due to ASI');
            assert.ok(out.includes('class B'), 'Should keep class');
        });

        it('should handle type alias with double less-than', () => {
            // ReturnType<<T> where << is tokenized as LessThanLessThanToken
            const input = 'type Bar = ReturnType<<T>(x: T) => number>;';
            const out = strip(input);
            assert.ok(!out.includes('type'), 'Should remove type alias');
            assert.ok(!out.includes('ReturnType'), 'Should remove everything');
            assert.ok(!out.includes('<<T>'), 'Should not leave << behind');
        });

        it('should handle call expression with double less-than type args', () => {
            // foo<<T>(x: T) => number>() where << is tokenized as LessThanLessThanToken
            const input = 'function foo<T>(_x: T) {}\nconst b = foo<<T>(x: T) => number>(() => 1);';
            const out = strip(input);
            assert.ok(out.includes('function foo'), 'Should keep function');
            assert.ok(out.includes('const b = foo'), 'Should keep const');
            assert.ok(!out.includes('<T>'), 'Should remove all type arguments');
            assert.ok(!out.includes('<<T>'), 'Should remove double less-than type arguments');
            assert.ok(out.includes('_x'), 'Should keep parameter name');
            assert.ok(out.includes('() => 1'), 'Should keep callback');
        });

        it('should remove type annotations in parameter decorator arguments', () => {
            // Arrow function with type annotation inside parameter decorator
            const input = 'class C { m(@dec((x: T) => x) p) {} }';
            const out = strip(input);
            assert.ok(out.includes('class C'), 'Should keep class');
            assert.ok(out.includes('@dec'), 'Should keep decorator');
            assert.ok(!out.includes(': T'), 'Should remove type annotation');
            assert.ok(out.includes('(x   ) => x'), 'Should keep arrow function with type removed');
        });

        it('should remove instantiation expression before optional chain', () => {
            // a<b>?.() where <b> is an instantiation expression
            const input = 'a<b>?.();';
            const out = strip(input);
            assert.ok(!out.includes('<b>'), 'Should remove type arguments');
            assert.ok(out.includes('a'), 'Should keep identifier');
            assert.ok(out.includes('?.()'), 'Should keep optional chain call');
        });

        it('should erase interface with complex extends clause completely', () => {
            assert.strictEqual(strip('interface B extends A<{}, { x: {} }> {}'), '                                       ');
        });

        it('should handle duplicate modifier keywords as property names', () => {
            // protected protected: any - first is modifier, second is property name
            const input = 'class A { protected protected: any; }';
            const out = strip(input);
            assert.ok(out.includes('protected'), 'Should keep second protected as property name');
            assert.ok(!out.includes('any'), 'Should remove type annotation');
            const protectedCount = (out.match(/protected/g) || []).length;
            assert.strictEqual(protectedCount, 1, 'Should have exactly one protected (as property name)');
        });

        it('should remove export type with assert clause', () => {
            // export type {} from './0' assert { type: "json" }
            const input = 'export type {} from "./0" assert { type: "json" }';
            const out = strip(input);
            assert.ok(!out.includes('export'), 'Should remove export');
            assert.ok(!out.includes('assert'), 'Should remove assert clause');
            assert.ok(!out.includes('type'), 'Should remove type keyword');
        });

        it('should remove import type with assert clause', () => {
            // import type { I } from './0' assert { type: "json" }
            const input = 'import type { I } from "./0" assert { type: "json" }';
            const out = strip(input);
            assert.ok(!out.includes('import'), 'Should remove import');
            assert.ok(!out.includes('assert'), 'Should remove assert clause');
            assert.ok(!out.includes('type'), 'Should remove type keyword');
        });

        it('should remove abstract modifier in type', () => {
            // type Foo = abstract new(...args: any) => any
            const input = 'type Foo = abstract new(...args: any) => any;';
            const out = strip(input);
            assert.ok(!out.includes('abstract'), 'Should remove abstract modifier');
            assert.ok(!out.includes('new'), 'Should remove constructor signature');
            assert.ok(!out.includes('Foo'), 'Should remove type alias');
        });

        it('should remove typeof this.member type', () => {
            const input = 'class Foo { foo: number; bar: typeof this.foo }';
            const expected = 'class Foo { foo        ; bar                  }';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove typeof with nested member access', () => {
            const input = 'let x: typeof this.foo.bar.baz;';
            const expected = 'let x                         ;';
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Declare and Ambient', () => {

        it('should remove declare variable', () => {
            assert.strictEqual(strip('declare const VERSION: string;'), '                              ');
        });

        it('should remove declare function', () => {
            assert.strictEqual(strip('declare function alert(message: string): void;'), '                                              ');
        });

        it('should remove declare module', () => {
            assert.strictEqual(strip('declare module "lodash" { export function get(obj: any, path: string): any; }'), '                                                                             ');
        });

        it('should remove declare module without body', () => {
            const input = 'declare module "foo";\n\nexport default Array;';
            const expected = '                     \n\nexport default Array;';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove declare module without body at file start', () => {
            const input = 'declare module "path";\nimport path from "path";';
            const expected = '                      \nimport path from "path";';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove declare namespace with dotted name', () => {
            const input = 'declare namespace Foo.Bar { export var foo; };\nFoo.Bar.foo = 5;';
            const expected = '                                             ;\nFoo.Bar.foo = 5;';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove declare namespace with deeply nested dotted name', () => {
            const input = 'declare namespace A.B.C.D { }';
            const expected = '                             ';
            assert.strictEqual(strip(input), expected);
        });

        it('should preserve declare as identifier', () => {
            // 'declare' can be a variable name
            const input = 'var declare; declare instanceof C;';
            const expected = 'var declare; declare instanceof C;';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove declare class field with computed property', () => {
            const input = `export class IterableWeakMap {
    declare readonly [Symbol.toStringTag]: "IterableWeakMap";

    #weakMap = new WeakMap();
}`;
            const expected = `export class IterableWeakMap {
                                                             

    #weakMap = new WeakMap();
}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should remove declare field without extra semicolon', () => {
            const input = 'class A { declare foo: string; bar = 1; }';
            const expected = 'class A {                      bar = 1; }';
            assert.strictEqual(strip(input), expected);
        });

        it('should remove abstract method without extra semicolon', () => {
            const input = 'abstract class A { abstract foo(): void; bar() {} }';
            const expected = '         class A {                       bar() {} }';
            assert.strictEqual(strip(input), expected);
        });

        it('should preserve private method call in class field initializer', () => {
            const input = 'class C { static s = C.#method(); static #method() { return 42; } }';
            const expected = 'class C { static s = C.#method(); static #method() { return 42; } }';
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Declaration Merging', () => {
        // TypeScript merges declarations that share a name and emits one
        // binding; fibjs lowers each declaration where it stands. A second one
        // therefore collides, or - for enums, where both become `var E = {...}`
        // and redeclaring a var is legal - silently replaces the first and its
        // members are gone. Refusing is the only honest answer.
        itThrowsDiff('should refuse two enums of the same name',
            'enum E { A = 1 }\nenum E { B = 2 }',
            /declaration merging/i,
            /TypeScript enum.*not supported/i);

        itThrowsDiff('should refuse two namespaces of the same name',
            'namespace N { var x; }\nnamespace N { var y; }',
            /declaration merging/i,
            /TypeScript namespace.*not supported/i);

        itThrowsDiff('should refuse an enum and a namespace of the same name',
            'enum E { A = 1 }\nnamespace E { export const x = 1 }',
            /declaration merging/i,
            /not supported in strip-only/i);

        it('should not confuse same-named enums in different scopes', () => {
            if (USE_AMARO) return; // amaro rejects enums outright
            // Each of these declares `E` twice, in scopes that have nothing to
            // do with each other, so none of them is a merge.
            const cases = [
                'function a() { enum E { X } }\nfunction b() { enum E { Y } }',
                'namespace A { enum E { X } }\nnamespace B { enum E { Y } }',
                '{ enum E { X } }\n{ enum E { Y } }',
                'namespace A { enum E { X } }\nfunction b() { enum E { Y } }',
            ];
            for (const input of cases) {
                const out = strip(input);
                assert.strictEqual(out.split('\n').length, input.split('\n').length,
                    'line count changed for ' + JSON.stringify(input));
            }
        });

        it('should not confuse same-named namespaces in different scopes', () => {
            if (USE_AMARO) return; // amaro rejects namespaces outright
            const input =
                'namespace Outer {\n' +
                '    namespace N { export const x = 1; }\n' +
                '}\n' +
                'namespace N { export const y = 2; }';
            const out = strip(input);
            assert.strictEqual(out.split('\n').length, input.split('\n').length);
        });

    });

    describe('Namespace Handling', () => {
        // A namespace with runtime members becomes the IIFE TypeScript emits; the
        // body stays where it is and only the wrapper and the member assignments
        // are inserted. amaro rejects these outright.

        itDiff('should wrap a namespace with a value',
            'namespace MyLib { export const version = "1.0"; }',
            '                let MyLib;(function(_MyLib){        const version = _MyLib.version = "1.0"; })(MyLib||(MyLib={}));',
            null);

        itDiff('should attach an exported function',
            'namespace N { export function f() { return 1 } }',
            '            let N;(function(_N){        function f() { return 1 }_N.f = f; })(N||(N={}));',
            null);

        itDiff('should attach an exported class',
            'namespace N { export class C {} }',
            '            let N;(function(_N){        class C {}_N.C = C; })(N||(N={}));',
            null);

        itDiff('should attach every declarator of an exported variable',
            'namespace N { export const a = 1, b = 2 }',
            '            let N;(function(_N){        const a = _N.a = 1, b = _N.b = 2 })(N||(N={}));',
            null);

        itDiff('should keep a non-exported member private',
            'namespace N { const hidden = 1; export const k = hidden }',
            '            let N;(function(_N){ const hidden = 1;        const k = _N.k = hidden })(N||(N={}));',
            null);

        itDiff('should mount an exported nested namespace on its parent',
            'namespace A { export namespace B { export const k = 1 } }',
            '            let A;(function(_A){                    let B;(function(_B){        const k = _B.k = 1 })(B||(B=_A.B||(_A.B={}))); })(A||(A={}));',
            null);

        itDiff('should keep a plain nested namespace private',
            'namespace A { namespace B { export const k = 1 } export const v = B.k }',
            '            let A;(function(_A){             let B;(function(_B){        const k = _B.k = 1 })(B||(B={}));        const v = _A.v = B.k })(A||(A={}));',
            null);

        itDiff('should keep an exported namespace exported',
            'export namespace N { export const k = 1 }',
            '                   export var N;(function(_N){        const k = _N.k = 1 })(N||(N={}));',
            null);

        it('should build the namespace object TypeScript builds', () => {
            if (USE_AMARO) return; // amaro rejects namespaces with a body
            const out = strip('namespace A { export const k = 1; export function f() { return 2 } }');
            const A = new Function(out + '\nreturn A;')();
            assert.strictEqual(A.k, 1);
            assert.strictEqual(A.f(), 2);
            assert.deepEqual(Object.keys(A).sort(), ['f', 'k']);
        });

        it('should keep a non-exported member out of the namespace object', () => {
            if (USE_AMARO) return;
            const out = strip('namespace A { const hidden = 1; export const k = hidden }');
            const A = new Function(out + '\nreturn A;')();
            assert.strictEqual(A.k, 1);
            assert.deepEqual(Object.keys(A), ['k']);
        });

        it('should not change the line count', () => {
            if (USE_AMARO) return;
            const inputs = [
                'namespace N { export const k = 1 }',
                'namespace N\n{\n  export const k = 1;\n}',
                'namespace N {\n  export const k = 1;\n  export function f() { return 2 }\n}',
                'namespace A {\n  export namespace B {\n    export const k = 1;\n  }\n}',
            ];
            for (const input of inputs) {
                const out = strip(input);
                assert.strictEqual(out.split('\n').length, input.split('\n').length,
                    'line count changed for ' + JSON.stringify(input) + ' -> ' + JSON.stringify(out));
            }
        });

        it('should reject a dotted namespace with a body', () => {
            // Synthesising the enclosing namespace for `namespace A.B { ... }` is a
            // different shape; nothing in practice needs it.
            assert.throws(() => strip('namespace A.B { export const k = 1 }'),
                rejects(/namespace.*not supported/i));
        });

        itThrowsDiff('should reject a namespace member it cannot rewrite',
            'namespace N { export { a } }',
            /namespace member.*not supported/i,
            /namespace.*not supported/i);

    });

    describe('Declare Enum', () => {

        it('should remove declare enum', () => {
            assert.strictEqual(strip('declare enum Foo { A, B }'), '                         ');
        });

        it('should remove declare const enum', () => {
            assert.strictEqual(strip('declare const enum Color { Red = 1, Green = 2 }'), '                                               ');
        });

    });

    describe('Non-Instantiated Namespace', () => {
        // A namespace whose members are all types declares nothing at runtime, so
        // TypeScript, oxc and amaro all drop the whole declaration - fibjs erases it
        // the same way, to spaces, which keeps every position intact.

        itDiff('should erase a type-only namespace',
            `namespace NotInstantiated {
    export interface JustAType { }
    export type ATypeInANamespace = {};
}`,
            `namespace NotInstantiated {
    export interface JustAType { }
    export type ATypeInANamespace = {};
}`.replace(/[^\n]/g, ' '),
            `namespace NotInstantiated {
    export interface JustAType { }
    export type ATypeInANamespace = {};
}`.replace(/[^\n]/g, ' '));

        itDiff('should erase a one-line type-only namespace',
            'namespace N { export interface I { a: number } }',
            erased('namespace N { export interface I { a: number } }'),
            erased('namespace N { export interface I { a: number } }'));

        itDiff('should erase a nested type-only namespace',
            'namespace A { export interface I {} export namespace B { export type T = I } }',
            erased('namespace A { export interface I {} export namespace B { export type T = I } }'),
            erased('namespace A { export interface I {} export namespace B { export type T = I } }'));

        itDiff('should erase non-exported type members too',
            'namespace A { type T = number; interface I { a: T } }',
            erased('namespace A { type T = number; interface I { a: T } }'),
            erased('namespace A { type T = number; interface I { a: T } }'));

        itDiff('should erase a type-only namespace with a dotted name',
            'export namespace A.B { export interface I {} }',
            erased('export namespace A.B { export interface I {} }'),
            erased('export namespace A.B { export interface I {} }'));

        // A nested namespace with a runtime member makes the whole chain runtime, so
        // the outer one is lowered rather than erased - and B stays private to A.
        itDiff('should lower a nested namespace with a value',
            'namespace A { export namespace B { export const k = 1 } }',
            '            let A;(function(_A){                    let B;(function(_B){        const k = _B.k = 1 })(B||(B=_A.B||(_A.B={}))); })(A||(A={}));',
            null);
    });

    describe('Namespace Instantiated By Ambient Members', () => {
        // A `declare` member still makes the namespace a value: TypeScript emits
        // `var N; (function (N) { })(N || (N = {}));` and only drops the member, so
        // `N` exists at run time as an empty object. Erasing the namespace instead
        // would turn `N.x` into a ReferenceError - which is what the ambient form
        // without `declare` (`const x: T;`, the declaration-file shape) gets, since
        // nothing can be lowered into valid JavaScript for it.

        itDiff('should instantiate a namespace holding only an ambient const',
            'namespace N { export declare const x: number }',
            '            let N;(function(_N){                                })(N||(N={}));',
            null);

        itDiff('should instantiate a namespace holding only an ambient function',
            'namespace N { declare function f(): void }',
            '            let N;(function(_N){                            })(N||(N={}));',
            null);

        itDiff('should instantiate a namespace holding only an ambient class',
            'namespace N { declare abstract class C {} }',
            '            let N;(function(_N){                             })(N||(N={}));',
            null);

        itDiff('should instantiate the module keyword form the same way',
            'module N { export declare const x: number }',
            '         let N;(function(_N){                                })(N||(N={}));',
            null);

        itDiff('should keep the export of an instantiated namespace',
            'export namespace N { export declare let y: number }',
            '                   export var N;(function(_N){                              })(N||(N={}));',
            null);

        itDiff('should instantiate both levels of a nested ambient namespace',
            'namespace A { export namespace B { declare const k: number } }',
            '            let A;(function(_A){                    let B;(function(_B){                         })(B||(B=_A.B||(_A.B={}))); })(A||(A={}));',
            null);

        // A preceding `declare interface` leaves the statement tracking inside its
        // braces, which used to hide the ambient value member after it.
        itDiff('should find an ambient value after an ambient interface',
            'namespace N { declare interface I {} export declare const b: number }',
            '            let N;(function(_N){                                                       })(N||(N={}));',
            null);

        // Interfaces and type aliases declare no value even behind `declare`, so the
        // namespace stays a pure type container and is erased like any other.
        itDiff('should still erase a namespace with only ambient types',
            'namespace N { declare interface I {} declare type T = number }',
            '                                                              ',
            erased('namespace N { declare interface I {} declare type T = number }'));

        // `declare global` inside a namespace adds types only, so it does not
        // instantiate either.
        itDiff('should still erase a namespace holding only declare global',
            'namespace N { declare global { interface I {} } }',
            erased('namespace N { declare global { interface I {} } }'),
            erased('namespace N { declare global { interface I {} } }'));

        it('should create the namespace object TypeScript creates', () => {
            if (USE_AMARO) return; // amaro rejects namespaces with a body
            const out = strip('namespace N { export declare const x: number }');
            const N = new Function(out + '\nreturn N;')();
            assert.deepEqual(N, {});
        });

        it('should not add the erased member to the namespace object', () => {
            if (USE_AMARO) return;
            const out = strip('namespace N { export declare const x: number; export const y = 1 }');
            const N = new Function(out + '\nreturn N;')();
            assert.strictEqual(N.x, undefined);
            assert.strictEqual(N.y, 1);
            assert.deepEqual(Object.keys(N), ['y']);
        });
    });

    describe('Type-only Statements in Control Flow', () => {
        // Type declarations in control flow should be replaced with semicolon to prevent ASI issues

        it('should handle type in if body', () => {
            const input = `if (false) type Foo = string
console.log("Hello");`;
            const expected = `if (false) ;                
console.log("Hello");`;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle interface in while body', () => {
            const input = `while (false)
    interface X { }
console.log("Done");`;
            const expected = `while (false)
    ;              
console.log("Done");`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Export Function Overload', () => {
        // Both fibjs and amaro erase function overload without body

        it('should erase export function overload signature without body', () => {
            const input = 'export function f();';
            const output = strip(input);
            assert.strictEqual(output.length, input.length);
            assert.strictEqual(output.trim(), '');
        });

    });

    describe('Declare Class', () => {

        it('should remove declare class', () => {
            const input = `declare class MyClass {
    constructor();
    method(): void;
}`;
            const expected = `                       
                  
                   
 `;
            assert.strictEqual(strip(input), expected);
        });

        // Ambient declarations are erased as a whole, so parameter properties in
        // them have no runtime meaning and are still accepted; amaro rejects them
        // ("A parameter property is only allowed in a constructor implementation").
        itDiff('should erase ambient class with parameter properties',
            'declare class A { constructor(private x: number); }',
            ' '.repeat('declare class A { constructor(private x: number); }'.length),
            null);

    });

    describe('Import/Export Equals (CommonJS)', () => {
        // `import X = <ref>` keeps the statement's shape, so it lowers in place:
        // `import` is six bytes and both replacement keywords are six bytes, which
        // means nothing after it moves. amaro rejects these in strip-only mode.

        itDiff('should lower import equals with require',
            'import foo = require("foo");\nfoo();',
            'const  foo = require("foo");\nfoo();',
            null);

        itDiff('should lower import equals with a qualified name',
            'import Foo = A.B.C;\nFoo.x();',
            'var    Foo = A.B.C;\nFoo.x();',
            null);

        itDiff('should lower import equals whose binding is named `type`',
            'import type = require("m");',
            'const  type = require("m");',
            null);

        itDiff('should lower import equals whose binding is named `from`',
            'import from = require("m");',
            'const  from = require("m");',
            null);

        // `import type X = require(...)` is type-only (the modifier, not the name),
        // and TypeScript erases the whole statement. amaro agrees.
        itDiff('should erase a type-only import equals',
            'import type X = require("m");\nexport const k = 1;',
            '                             \nexport const k = 1;',
            '                             \nexport const k = 1;');

        it('should reject export equals (needs transform)', () => {
            assert.throws(() => strip('export = 1;'),
                rejects(/export assignment.*not supported/i));
        });

    });

    describe('Unicode White Space', () => {
        // U+FEFF (BOM) and the Unicode space separators are ECMAScript white
        // space, not identifier characters. The scanner used to start a token on
        // them, so a declaration behind a BOM was never parsed as one and its
        // annotations stayed in the output.

        itDiff('should erase types after a leading BOM',
            '\ufeffconst a: number = 1;\n',
            '\ufeffconst a         = 1;\n',
            'const a         = 1;\n');

        itDiff('should erase an interface after a leading BOM',
            '\ufeffinterface I { a: number }\nconst b = 1;\n',
            '\ufeff                         \nconst b = 1;\n',
            '                         \nconst b = 1;\n');

        itDiff('should erase parameter types after a leading BOM',
            '\ufefffunction f(a: number) { return a }\n',
            '\ufefffunction f(a        ) { return a }\n',
            'function f(a        ) { return a }\n');

        itDiff('should treat a BOM between statements as white space',
            'const a: number = 1;\ufeffconst b = 2;\n',
            'const a         = 1;\ufeffconst b = 2;\n',
            'const a         = 1;\ufeffconst b = 2;\n');

        itDiff('should treat U+3000 as white space',
            'const\u3000a: number = 1;\n',
            'const\u3000a         = 1;\n',
            'const\u3000a         = 1;\n');

        itDiff('should treat U+2003 as white space',
            'const\u2003a: number = 1;\n',
            'const\u2003a         = 1;\n',
            'const\u2003a         = 1;\n');

        itDiff('should treat U+1680 as white space',
            'const\u1680a: number = 1;\n',
            'const\u1680a         = 1;\n',
            'const\u1680a         = 1;\n');

        itDiff('should treat U+205F as white space',
            'const\u205fa: number = 1;\n',
            'const\u205fa         = 1;\n',
            'const\u205fa         = 1;\n');

        itDiff('should treat U+202F as white space',
            'const\u202fa: number = 1;\n',
            'const\u202fa         = 1;\n',
            'const\u202fa         = 1;\n');

        itDiff('should treat U+00A0 as white space',
            'const a\u00a0: number = 1;\n',
            'const a\u00a0         = 1;\n',
            'const a\u00a0         = 1;\n');

        // A NBSP between the return type and the body used to be swallowed by the
        // identifier scan, which lost the whole declaration. fibjs erases through
        // the trailing trivia up to the next token, so it leaves one more space
        // than amaro does - both keep the declaration and the body.
        itDiff('should keep a function whose return type ends in a U+00A0',
            'function hasNonMathcingGenericType<T>(a: string): a is T[]\u00a0{\n    return true;\n}\n',
            'function hasNonMathcingGenericType   (a        )            {\n    return true;\n}\n',
            'function hasNonMathcingGenericType   (a        )          \u00a0{\n    return true;\n}\n');

    });

    describe('Comments After Erased Syntax', () => {
        // TypeScript erases a type, a type-argument list or an import/export
        // specifier, not the comments around it. The erased span ends where the
        // next token starts (a rescan can leave part of the fragment inside that
        // token), except that a comment in the trivia between them stays.

        itDiff('should keep the comment after a variable annotation',
            'const a: number /* c */ = 1;\n',
            'const a         /* c */ = 1;\n',
            'const a         /* c */ = 1;\n');

        itDiff('should keep several comments',
            'const a: number /* a */ /* b */ = 1;\n',
            'const a         /* a */ /* b */ = 1;\n',
            'const a         /* a */ /* b */ = 1;\n');

        itDiff('should keep the comment after a line comment',
            'const a: number // c\n = 1;\n',
            'const a         // c\n = 1;\n',
            'const a         // c\n = 1;\n');

        itDiff('should keep the comment after a class field',
            'class C { a: number /* c */ = 1; }\n',
            'class C { a         /* c */ = 1; }\n',
            'class C { a         /* c */ = 1; }\n');

        itDiff('should keep the comment after a definite assignment',
            'let x!: number /* c */;\n',
            'let x          /* c */;\n',
            'let x          /* c */;\n');

        itDiff('should keep the comment after a destructured binding',
            'const { a }: T /* c */ = o;\n',
            'const { a }    /* c */ = o;\n',
            'const { a }    /* c */ = o;\n');

        itDiff('should keep the comment after a parameter',
            'function f(a: number /* c */) { return a }\n',
            'function f(a         /* c */) { return a }\n',
            'function f(a         /* c */) { return a }\n');

        itDiff('should keep the comment after a return type',
            'function f(): string /* c */ { return \'\' }\n',
            'function f()         /* c */ { return \'\' }\n',
            'function f()         /* c */ { return \'\' }\n');

        itDiff('should keep the comment after a method',
            'class C { m(a: number /* c */): void /* c2 */ {} }\n',
            'class C { m(a         /* c */)       /* c2 */ {} }\n',
            'class C { m(a         /* c */)       /* c2 */ {} }\n');

        itDiff('should keep the comment after an accessor',
            'class C { get a(): number /* c */ { return 1 } }\n',
            'class C { get a()         /* c */ { return 1 } }\n',
            'class C { get a()         /* c */ { return 1 } }\n');

        itDiff('should keep the comment after a function type parameters',
            'function f<T> /* c */() {}\n',
            'function f    /* c */() {}\n',
            'function f    /* c */() {}\n');

        itDiff('should keep the comment after a class type parameters',
            'class C<T> /* c */ {}\n',
            'class C    /* c */ {}\n',
            'class C    /* c */ {}\n');

        itDiff('should keep the comment after arrow type parameters',
            'const f = <T,> /* c */(a: T) => a;\n',
            'const f =      /* c */(a   ) => a;\n',
            'const f =      /* c */(a   ) => a;\n');

        itDiff('should keep the comment after extends type arguments',
            'class C extends B<T> /* c */ {}\n',
            'class C extends B    /* c */ {}\n',
            'class C extends B    /* c */ {}\n');

        itDiff('should keep the comment after an implements clause',
            'class C implements I /* c */ {}\n',
            'class C              /* c */ {}\n',
            'class C              /* c */ {}\n');

        itDiff('should keep the comment after an import type specifier',
            'import { type A /* c */ } from \'x\';\n',
            'import {        /* c */ } from \'x\';\n',
            'import {        /* c */ } from \'x\';\n');

        itDiff('should keep the comment after an export type specifier',
            'export { type A /* c */ };\n',
            'export {        /* c */ };\n',
            'export {        /* c */ };\n');

        itDiff('should keep the comment after a public member modifier',
            'class C { public /* c */ a: number; }\n',
            'class C {        /* c */ a        ; }\n',
            'class C {        /* c */ a        ; }\n');

        itDiff('should keep the comment after a readonly member modifier',
            'class C { readonly /* c */ a: number; }\n',
            'class C {          /* c */ a        ; }\n',
            'class C {          /* c */ a        ; }\n');

        itDiff('should keep the comment after two member modifiers',
            'class C { public /* c1 */ readonly /* c2 */ a: number; }\n',
            'class C {        /* c1 */          /* c2 */ a        ; }\n',
            'class C {        /* c1 */          /* c2 */ a        ; }\n');

        itDiff('should keep the comment after an override member',
            'class C extends B { override /* c */ m() {} }\n',
            'class C extends B {          /* c */ m() {} }\n',
            'class C extends B {          /* c */ m() {} }\n');

        itDiff('should keep the comment after parameter property modifiers',
            'class C { constructor(public /* c */ readonly a: number) {} }\n',
            'class C { constructor(       /* c */          a        ) {this.a=a;} }\n',
            null);

        itDiff('should keep the comment after an optional parameter',
            'function f(a? /* c */: number) { return a }\n',
            'function f(a  /* c */        ) { return a }\n',
            'function f(a  /* c */        ) { return a }\n');

        itDiff('should keep the comment after an optional member',
            'class C { a? /* c */: number; }\n',
            'class C { a  /* c */        ; }\n',
            'class C { a  /* c */        ; }\n');

        itDiff('should keep the comment after a definite member',
            'class C { a! /* c */: number; }\n',
            'class C { a  /* c */        ; }\n',
            'class C { a  /* c */        ; }\n');

        itDiff('should keep the comment after a non-null value',
            'const y = x! /* c */;\n',
            'const y = x  /* c */;\n',
            'const y = x  /* c */;\n');

        itDiff('should keep the comment after a non-null chain',
            'const y = a! /* c */ .b;\n',
            'const y = a  /* c */ .b;\n',
            'const y = a  /* c */ .b;\n');

        itDiff('should keep the comment after a non-null call argument',
            'f(x! /* c */);\n',
            'f(x  /* c */);\n',
            'f(x  /* c */);\n');

        itDiff('should keep the comment after an abstract class modifier',
            'abstract /* c */ class C {}\n',
            '         /* c */ class C {}\n',
            '         /* c */ class C {}\n');

        itDiff('should keep the comment after a `this` parameter',
            'function f(this: C, /* c */ a: number) { return a }\n',
            'function f(         /* c */ a        ) { return a }\n',
            'function f(         /* c */ a        ) { return a }\n');

        itDiff('should keep the comment after a type-only import',
            'import type { A } from \'x\'; /* c */\n',
            '                            /* c */\n',
            '                            /* c */\n');

        itDiff('should keep the comment after a declare function',
            'declare function f(): void; /* c */\n',
            '                            /* c */\n',
            '                            /* c */\n');

        itDiff('should keep the comment after a function overload',
            'function f(): void; /* c */\nfunction f() {}\n',
            '                    /* c */\nfunction f() {}\n',
            '                    /* c */\nfunction f() {}\n');

        itDiff('should keep the comment after a method overload',
            'class C { m(): void; /* c */ m() {} }\n',
            'class C {            /* c */ m() {} }\n',
            'class C {            /* c */ m() {} }\n');

        itDiff('should keep the comment after an index signature',
            'class C { [k: string]: number; /* c */ }\n',
            'class C {                      /* c */ }\n',
            'class C {                      /* c */ }\n');

        itDiff('should keep the comment after an abstract member',
            'abstract class C { abstract m(): void; /* c */ }\n',
            '         class C {                     /* c */ }\n',
            '         class C {                     /* c */ }\n');

        itDiff('should keep a doc comment that follows an erased declaration',
            'type T = number;\n/** doc */\nexport const x = 1;\n',
            '                \n/** doc */\nexport const x = 1;\n',
            '                \n/** doc */\nexport const x = 1;\n');

        itDiff('should keep a doc comment that follows an erased overload',
            'class C { m(): void;\n/** doc */\nn() {}\n}\n',
            'class C {           \n/** doc */\nn() {}\n}\n',
            'class C {           \n/** doc */\nn() {}\n}\n');

        itDiff('should keep the comment after a namespace export prefix',
            'namespace N { export /* c */ const a = 1 }\n',
            '            let N;(function(_N){        /* c */ const a = _N.a = 1 })(N||(N={}));\n',
            null);

        itDiff('should keep the comment after a type-only import equals',
            'import type X = require("m"); /* c */\n',
            '                              /* c */\n',
            '                              /* c */\n');

        itDiff('should keep the comment after a type-only import equals without a semicolon',
            'import type X = require("m") /* c */\n',
            '                             /* c */\n',
            '                             /* c */\n');

    });

});
