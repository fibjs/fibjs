var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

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

    });

});
