var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

describe('TypeScript Type Erasure Tests', () => {

    describe('Enum Handling', () => {
        // An enum becomes an object literal plus the reverse mapping TypeScript
        // emits for numeric members. amaro rejects every enum form, so these use
        // itDiff with `null` to say "amaro throws here".

        itDiff('should transform an enum with initializers',
            'const enum Color { Red = 1, Green = 2, Blue = 4 }',
            'const      Color={ Red : 1, Green : 2, Blue : 4 };Color[Color.Red]="Red";Color[Color.Green]="Green";Color[Color.Blue]="Blue";',
            null);

        itDiff('should continue the counter for members without an initializer',
            'enum Direction { Up, Down, Left, Right }',
            'var  Direction={ Up:0, Down:1, Left:2, Right:3 };Direction[Direction.Up]="Up";Direction[Direction.Down]="Down";Direction[Direction.Left]="Left";Direction[Direction.Right]="Right";',
            null);

        itDiff('should not reverse-map a string-valued member',
            'enum E { A = "a", B = "b" }',
            'var  E={ A : "a", B : "b" }',
            null);

        itDiff('should give members after a string `void 0` and still reverse-map them',
            'enum E { A, B = "b", C }',
            'var  E={ A:0, B : "b", C:void 0 };E[E.A]="A";E[E.C]="C";',
            null);

        itDiff('should keep counting from a negative initializer',
            'enum E { A = -1, B, C }',
            'var  E={ A : -1, B:0, C:1 };E[E.A]="A";E[E.B]="B";E[E.C]="C";',
            null);

        itDiff('should understand hex and binary numbers',
            'enum E { A = 0x10, B }',
            'var  E={ A : 0x10, B:17 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should understand numeric separators',
            'enum E { A = 1_000, B }',
            'var  E={ A : 1_000, B:1001 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should stop counting after a value it cannot evaluate',
            'enum E { A = f(), B, C }',
            'var  E={ A : f(), B:void 0, C:void 0 };E[E.A]="A";E[E.B]="B";E[E.C]="C";',
            null);

        // TypeScript folds a constant initializer before asking either of the
        // two questions it decides - "does the counter continue?" and "is this
        // known to be a string, so it gets no reverse mapping?". Skipping the
        // fold is silent: the enum keeps the right shape and the values drift.
        // Every expectation below was taken from tsc's own emit.

        itDiff('should fold a constant numeric initializer before continuing the counter',
            'enum E { A = 1 + 2, B }',
            'var  E={ A : 1 + 2, B:4 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should fold shift and power operators',
            'enum E { A = 1 << 3, B = 2 ** 33, C }',
            'var  E={ A : 1 << 3, B : 2 ** 33, C:8589934593 };E[E.A]="A";E[E.B]="B";E[E.C]="C";',
            null);

        itDiff('should respect operator precedence while folding',
            'enum E { A = 1 + 2 * 3, B }',
            'var  E={ A : 1 + 2 * 3, B:8 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should fold through parentheses',
            'enum E { A = (1 + 2) * 3, B }',
            'var  E={ A : (1 + 2) * 3, B:10 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should spell out Infinity and NaN the way JavaScript does',
            'enum E { A = 1 / 0, B, C = 0 / 0, D }',
            'var  E={ A : 1 / 0, B:Infinity, C : 0 / 0, D:NaN };E[E.A]="A";E[E.B]="B";E[E.C]="C";E[E.D]="D";',
            null);

        itDiff('should let a numeric initializer restart a counter that was broken',
            'enum E { A = f(), B = 3, C }',
            'var  E={ A : f(), B : 3, C:4 };E[E.A]="A";E[E.B]="B";E[E.C]="C";',
            null);

        itDiff('should let a numeric initializer restart after a string member',
            'enum E { A = "x", B = 5, C }',
            'var  E={ A : "x", B : 5, C:6 };E[E.B]="B";E[E.C]="C";',
            null);

        itDiff('should not treat a bigint as a number',
            'enum E { A = 1n, B }',
            'var  E={ A : 1n, B:void 0 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should see a concatenated string constant as a string',
            'enum E { A = "1" + "2", B }',
            'var  E={ A : "1" + "2", B:void 0 };E[E.B]="B";',
            null);

        itDiff('should see a template literal as a string',
            'enum E { A = `x` + `y`, B }',
            'var  E={ A : `x` + `y`, B:void 0 };E[E.B]="B";',
            null);

        itDiff('should still reverse-map a value whose type it cannot tell',
            // `typeof x` is a string at run time, but TypeScript does not fold it,
            // so the member keeps its reverse mapping - matching tsc, not JS.
            'enum E { A = typeof x, B }',
            'var  E={ A : typeof x, B:void 0 };E[E.A]="A";E[E.B]="B";',
            null);

        it('should produce the values TypeScript produces', () => {
            if (USE_AMARO) return; // amaro rejects enums outright
            // The object, not the text: this is what a mis-folded counter shows up in.
            const cases = [
                ['enum E { A = 1 + 2, B }', { A: 3, B: 4 }],
                ['enum E { A = 1 + 2 * 3, B }', { A: 7, B: 8 }],
                ['enum E { A = (1 + 2) * 3, B }', { A: 9, B: 10 }],
                ['enum E { A = 10 % 3, B }', { A: 1, B: 2 }],
                ['enum E { A = f(), B = 3, C }', { A: 0, B: 3, C: 4 }],
                ['enum E { A = "x", B = 5, C }', { A: 'x', B: 5, C: 6 }],
                ['enum E { A = 1 + 2, B = "s", C = 9, D }', { A: 3, B: 's', C: 9, D: 10 }],
            ];
            for (const [input, expected] of cases) {
                const out = strip(input);
                const E = new Function('f', out + '\nreturn E;')(() => 0);
                for (const [key, want] of Object.entries(expected)) {
                    assert.strictEqual(E[key], want, key + ' in ' + JSON.stringify(input));
                }
            }
            // A constant string keeps the counter stopped and adds no numeric
            // key. The member that got `void 0` is still reverse-mapped, which
            // is how the key `"undefined"` appears - tsc does the same.
            const E = new Function(strip('enum E { A = "1" + "2", B }') + '\nreturn E;')();
            assert.deepEqual(Object.keys(E).sort(), ['A', 'B', 'undefined']);
            assert.strictEqual(E.A, '12');
            assert.strictEqual(E.B, undefined);
            assert.strictEqual(E['undefined'], 'B');
        });

        it('should give Infinity and NaN the JavaScript spelling', () => {
            if (USE_AMARO) return;
            const E = new Function(strip('enum E { A = 1 / 0, B, C = 0 / 0, D }') + '\nreturn E;')();
            assert.strictEqual(E.B, Infinity);
            assert.ok(Number.isNaN(E.D), 'D should be NaN, got ' + E.D);
            // C never got a value, so the counter is NaN from there on.
            assert.ok(Number.isNaN(E.D));
        });

        itDiff('should reverse-map a string-literal member name',
            'enum E { "a-b" = 1 }',
            'var  E={ "a-b" : 1 };E[E["a-b"]]="a-b";',
            null);

        itDiff('should terminate the statement so a following `(` is not swallowed',
            'enum E { A = 1 }\n(function () {})()',
            'var  E={ A : 1 };E[E.A]="A";\n(function () {})()',
            null);

        itThrowsDiff('should reject an initializer that names a sibling member',
            // The object literal cannot express it: the member name is not in scope
            // there, so the output would throw at run time.
            'enum E { A = 1, B = A * 3 }',
            /enum member referencing another member/i,
            /TypeScript enum.*not supported/i);

        it('should not change the line count', () => {
            if (USE_AMARO) return; // amaro rejects enums outright
            // Whatever the layout, the line breaks stay where they are: the erasing
            // leaves them alone and nothing inserted contains one.
            const inputs = [
                'enum E { A = 1, B = 2 }',
                'enum E\n{\n  A,\n  B,\n}',
                'enum\nE { A = 1 }',
                'const enum E\n{\n  A = 1\n}',
                'enum E {\n  A = 1,\n}\n(function () {})()',
            ];
            for (const input of inputs) {
                const out = strip(input);
                assert.strictEqual(out.split('\n').length, input.split('\n').length,
                    'line count changed for ' + JSON.stringify(input) + ' -> ' + JSON.stringify(out));
            }
        });

        it('should build the same object TypeScript builds', () => {
            if (USE_AMARO) return; // amaro rejects enums outright
            const out = strip('enum E { A = 1, B = 2 }');
            const E = new Function(out + '\nreturn E;')();
            assert.deepEqual(Object.keys(E).sort(), ['1', '2', 'A', 'B']);
            assert.strictEqual(E.A, 1);
            assert.strictEqual(E[1], 'A');
            assert.strictEqual(E.B, 2);
            assert.strictEqual(E[2], 'B');
        });

        // The scanner emits one `>` per character, so the shift operators have to
        // be put back together by whoever consumes them. Missing that in the enum
        // folder left `8 >> 1` unfolded, which stops the counter.

        itDiff('should fold a shift in an initializer',
            'enum E { A = 8 >> 1, B }',
            'var  E={ A : 8 >> 1, B:5 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should fold an unsigned shift with the JavaScript result',
            // `-8 >>> 1` is 2147483644: the operator is defined on ToUint32, not on
            // the signed value.
            'enum E { A = -8 >>> 1, B }',
            'var  E={ A : -8 >>> 1, B:2147483645 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should fold a chain of shifts',
            'enum E { A = 1 << 3 >> 1, B }',
            'var  E={ A : 1 << 3 >> 1, B:5 };E[E.A]="A";E[E.B]="B";',
            null);

        itDiff('should fold bitwise operators',
            'enum E { A = 5 & 3, B = 5 | 3, C = 5 ^ 3, D }',
            'var  E={ A : 5 & 3, B : 5 | 3, C : 5 ^ 3, D:7 };E[E.A]="A";E[E.B]="B";E[E.C]="C";E[E.D]="D";',
            null);

    });

    describe('Parenthesised Return Types', () => {
        // A return type that is written in parentheses used to be read as a
        // function type, so skipType() swallowed the arrow and the body with it:
        // `var t = (): (void) => { }` became `var t = ()` and did not parse.
        //
        // `(void)` cannot be a parameter list - `void` cannot name a parameter -
        // so the `=>` belongs to the arrow being annotated. That is also how
        // TypeScript reads it. The rule only applies while skipping an arrow's
        // return type: in `type F = (void) => void;` the arrow really is part of
        // the type.

        it('should keep the arrow when the return type is a parenthesised type', () => {
            // amaro lays this out the same way, so it is a plain comparison.
            assert.strictEqual(strip('var t = (): (void) => { }'), 'var t = ()         => { }');
        });

        itDiff('should keep the arrow for the other primitive keywords too',
            // `(string)` and `(never)` are not parameter lists either, but amaro
            // refuses both - a keyword there does not name a parameter for it.
            'var t = (): (string) => { }',
            'var t = ()           => { }',
            null);

        it('should keep the arrow when the parenthesised type is nested', () => {
            assert.strictEqual(strip('var t = (): Promise<(void)> => { }'),
                'var t = ()                  => { }');
        });

        itDiff('should still treat an arrow inside a type as part of the type',
            // No arrow function here: `(void) => void` is a function type, so the
            // whole annotation is erased. amaro refuses the file.
            'type F = (void) => void;',
            '                        ',
            null);

        itDiff('should treat a parenthesised function type in an annotation as a type',
            'var t: (void) => void;',
            'var t                ;',
            null);

        it('should leave a plain return type alone', () => {
            assert.strictEqual(strip('var t = (): void => { }'), 'var t = ()       => { }');
            assert.strictEqual(strip('function f(): (void) { }'), 'function f()         { }');
        });

    });

    describe('Async Generic Arrows', () => {
        // JavaScript has a [no LineTerminator here] restriction between `async`
        // and the parameter list of an async arrow. Erasing a type parameter list
        // that spans lines leaves a line break exactly there, and the result is
        // "Malformed arrow function parameter list". The fix is to put the `(`
        // where the `<` was and blank the original, so `async (` stays together
        // and neither the length nor the line count changes.
        //
        // Seen in @better-auth/core/src/context/transaction.ts.

        it('should keep `async` and the parameter list on one line', () => {
            const input =
                'export const f = async <\n' +
                '    T extends object = object,\n' +
                '>(\n' +
                '    a: T,\n' +
                '): Promise<T> => a;';
            const out = strip(input);

            assert.strictEqual(out.split('\n').length, input.split('\n').length,
                'line count changed: ' + JSON.stringify(out));
            assert.strictEqual(out.length, input.length, 'length changed');

            const first = out.split('\n')[0];
            assert.match(first, /async\s*\(/, 'line 1 is ' + JSON.stringify(first));
        });

        it('should handle type parameters that span lines without a return type', () => {
            const input = 'const f = async <\n  T\n>(a: T) => a;';
            const out = strip(input);
            assert.strictEqual(out.split('\n').length, input.split('\n').length);
            assert.match(out.split('\n')[0], /async\s*\(/);
            assert.ok(!/async\s*\n/.test(out), 'async still ends a line: ' + JSON.stringify(out));
        });

        it('should handle a comma-separated type parameter list across lines', () => {
            const input = 'const f = async <T,\n  U\n>(a: T, b: U) => a;';
            const out = strip(input);
            assert.strictEqual(out.split('\n').length, input.split('\n').length);
            assert.ok(!/async\s*\n/.test(out), 'async still ends a line: ' + JSON.stringify(out));
        });

        it('should leave a single-line type parameter list alone', () => {
            // Nothing to move: `async <T>(` already has the `(` on the same line.
            const input = 'const f = async <T>(a: T): Promise<T> => a;';
            const out = strip(input);
            assert.strictEqual(out, 'const f = async    (a   )             => a;');
        });

    });

    describe('Keyword Type Names', () => {
        // A keyword can name a type - `constructor` is the type of `Object`, and
        // it turns up in declaration files. skipType() handled an identifier type
        // name (qualified names and type arguments) but for a keyword it consumed
        // one token and stopped, so `constructor<T, U>` left `<T, U>` behind and
        // the declaration that followed was cut in half. `constructor<T>` only
        // looked fine because the leftover parsed as a type assertion.

        it('should skip type arguments after a keyword type name', () => {
            assert.strictEqual(strip('let x: constructor<T, U>;'), 'let x                   ;');
        });

        itDiff('should not choke on a primitive given type arguments',
            // `string<T, U>` is not valid TypeScript - a primitive takes no type
            // arguments - so amaro refuses the file. fibjs skips it and erases the
            // annotation, which is the lenient answer and the one worth pinning.
            'let x: string<T, U>;',
            'let x              ;',
            null);

        it('should skip a qualified keyword type name', () => {
            assert.strictEqual(strip('let x: constructor.A.B<T>;'), 'let x                    ;');
        });

        it('should erase a declaration whose parameter type uses one', () => {
            // The real shape, from tsyringe's lazy-helpers.d.ts.
            const input = 'declare function f(x: () => constructor<T>): D<T>;';
            assert.strictEqual(strip(input), ' '.repeat(input.length));
        });

        it('should erase the return type of a function that uses one', () => {
            assert.strictEqual(strip('function f(x: constructor<T>): D<T> {}'),
                'function f(x                )       {}');
        });

        it('should still skip type arguments after an identifier type name', () => {
            assert.strictEqual(strip('let x: Other<T, U>;'), 'let x             ;');
            assert.strictEqual(strip('let x: A<constructor<T, U>>;'), 'let x                      ;');
        });

    });

    describe('This Parameter', () => {

        it('should strip this parameter in function', () => {
            assert.strictEqual(strip('function foo(this: number) {}'), 'function foo(            ) {}');
        });

        it('should strip this parameter in method', () => {
            assert.strictEqual(strip('const obj = { method(this: MyClass, x: number) { return x; } };'), 'const obj = { method(               x        ) { return x; } };');
        });

        // `this?:` is not something a `this` parameter is allowed to be, so amaro
        // refuses the file while fibjs erases it. Pinning fibjs's answer, with
        // amaro throwing, is the honest form.
        itDiff('should strip this parameter with optional type annotation',
            'function foo(this?: MyClass) {}',
            'function foo(              ) {}',
            null);

        it('should erase this parameter even without type annotation', () => {
            // TypeScript this parameter as first parameter should always be erased
            // because JavaScript does not allow 'this' as a parameter name
            const input = '({ method(this) {} })';
            const output = strip(input);
            // 'this' should be erased
            assert.strictEqual(output, '({ method(    ) {} })');
        });

        it('should erase this parameter with following parameters', () => {
            const input = 'function f(this, a, b) {}';
            const output = strip(input);
            assert.strictEqual(output, 'function f(      a, b) {}');
        });

    });

    describe('Instantiation Expression', () => {

        // Instantiation expression without semicolon should still strip the generic
        it('should handle instantiation expression without semicolon', () => {
            assert.strictEqual(strip('const foo = call<string>'), 'const foo = call        ');
        });

        it('should strip instantiation expression with semicolon', () => {
            assert.strictEqual(strip('const fn = genericFn<string, number>;'), 'const fn = genericFn                ;');
        });

        it('should strip instantiation expression followed by instanceof', () => {
            assert.strictEqual(strip('Box<number> instanceof Object;'), 'Box         instanceof Object;');
        });

        it('should strip instantiation expression followed by in', () => {
            assert.strictEqual(strip('x = f<number> in obj;'), 'x = f         in obj;');
        });

    });

    describe('As Const Assertion', () => {

        it('should strip as const assertion', () => {
            assert.strictEqual(strip('const foo = [1, 3, 5] as const;'), 'const foo = [1, 3, 5]         ;');
        });

        it('should strip as const on object', () => {
            assert.strictEqual(strip('const obj = { a: 1, b: 2 } as const;'), 'const obj = { a: 1, b: 2 }         ;');
        });

    });

    describe('Satisfies Expression', () => {

        it('should strip satisfies expression', () => {
            assert.strictEqual(strip('const foo = 1 satisfies number;'), 'const foo = 1                 ;');
        });

        it('should strip complex satisfies expression', () => {
            const input = `const foo = {
    foo: 1 as number,
    bar: "bar" as any as number,
} satisfies number;`;
            const expected = `const foo = {
    foo: 1          ,
    bar: "bar"                 ,
}                 ;`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Function Overload', () => {

        it('should strip function overload signatures', () => {
            const input = `function add(a: string, b: string): string;
function add(a: number, b: number): number;
function add(a: string | number, b: string | number): string | number {
    return a as any + b;
}`;
            // Function overload signatures (without body) should be completely erased
            const expected = `                                           
                                           
function add(a                 , b                 )                  {
    return a        + b;
}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should strip method overload signatures in class', () => {
            const input = `class Test {
    foo(bar: string): string;
    foo(bar: number): number;
    foo(bar: string | number): string | number {
        return bar;
    }
}`;
            // Class method overload signatures should be completely erased
            const expected = `class Test {
                             
                             
    foo(bar                 )                  {
        return bar;
    }
}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should strip optional method overload with keyword name in class', () => {
            const input = `class Iterator {
    return?(): void;
    [Symbol.iterator]() { return this; }
}`;
            const out = strip(input);
            assert.ok(!out.includes('return?()'), out);
            assert.strictEqual(normalize(out), normalize(`class Iterator {
    [Symbol.iterator]() { return this; }
}`));
        });

        it('should strip export function overload signatures', () => {
            const input = `export function create(a: string): string;
export function create(a: number): number;
export function create(a: string | number): string | number {
    return a;
}`;
            // Export function overload signatures should be completely erased
            const expected = `                                          
                                          
export function create(a                 )                  {
    return a;
}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should strip function overload signatures without return type', () => {
            const input = `function f(x: string);
function f(x: string) { return x; }`;
            const out = strip(input);
            // No overload signature should remain.
            assert.ok(!/function\s+f\([^)]*\)\s*;/.test(out), out);
            assert.doesNotThrow(() => new Function(out), out);
        });

    });

    describe('Destructuring Parameter Types', () => {

        it('should strip destructuring parameter type annotation', () => {
            assert.strictEqual(strip('function typeAnn({ a, b, c }: { a: number; b: number; c?: number }) {}'), 'function typeAnn({ a, b, c }                                      ) {}');
        });

        it('should strip array destructuring type', () => {
            assert.strictEqual(strip('function test([first, second]: [string, number]) {}'), 'function test([first, second]                  ) {}');
        });

    });

    describe('Async Arrow Function Generic', () => {

        it('should strip async arrow function generic', () => {
            assert.strictEqual(strip('let f = async <T>(v: T) => v;'), 'let f = async    (v   ) => v;');
        });

        it('should strip async arrow with return type', () => {
            assert.strictEqual(strip('let g = async <T>(v: T): Promise<T> => v;'), 'let g = async    (v   )             => v;');
        });

    });

    describe('Override Keyword', () => {

        it('should strip override keyword (TypeScript-only)', () => {
            const input = `class Child extends Parent {
    override method() { return 1; }
}`;
            const expected = `class Child extends Parent {
             method() { return 1; }
}`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Definite Assignment Assertion', () => {

        it('should strip definite assignment assertion on property', () => {
            assert.strictEqual(strip('class Test { name!: string; }'), 'class Test { name         ; }');
        });

        it('should strip definite assignment assertion on variable', () => {
            assert.strictEqual(strip('let x!: number;'), 'let x         ;');
        });

    });

    describe('Comments in Type Positions', () => {

        // Both fibjs and amaro preserve comments
        it('should handle comments in optional parameter', () => {
            assert.strictEqual(strip('function foo(id/** Why? */?: string) {}'), 'function foo(id/** Why? */         ) {}');
        });

        it('should strip class type parameters when comment follows <', () => {
            const input = 'class C</**doc*/ T> { }';
            const expected = 'class C             { }';
            assert.strictEqual(strip(input), expected);
        });

        it('should strip method type parameters when comment follows <', () => {
            const input = 'class C { method</**doc*/ U extends T>(a: U) { } }';
            const expected = 'class C { method                      (a   ) { } }';
            assert.strictEqual(strip(input), expected);
        });

        it('should strip function type parameters when comment follows <', () => {
            const input = 'function compare</**type*/T>(a: T, b: T) { return a === b; }';
            const expected = 'function compare            (a   , b   ) { return a === b; }';
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Unicode Identifiers in Types', () => {
        // fibjs uses UTF-8 byte count, amaro uses character count

        it('should handle unicode type alias', () => {
            const input = 'type 任意 = any;';
            const output = strip(input);
            // fibjs: UTF-8 byte count (任意 = 6 bytes), amaro: character count
            const expectedLen = USE_AMARO ? 14 : 18; // 18 bytes for UTF-8
            assert.strictEqual(output.length, expectedLen);
            // Content should be only whitespace
            assert.ok(/^\s*$/.test(output), 'Expected only whitespace');
        });

    });

    describe('Invalid Unicode Escape Sequences', () => {
        // Invalid unicode escapes should not cause infinite loops
        // fibjs is tolerant of invalid escapes; amaro throws errors

        itDiff('should handle invalid unicode escape with incomplete hex digits',
            'var arg\\u003%',
            'var arg\\u003%',  // fibjs: preserves as-is
            null  // amaro: throws (bad escape sequence)
        );

        itDiff('should handle invalid unicode escape at end of file',
            'var x\\u',
            'var x\\u',  // fibjs: preserves as-is
            null  // amaro: throws
        );

        itDiff('should handle invalid unicode escape with only 2 hex digits',
            'var x\\u00;',
            'var x\\u00;',  // fibjs: preserves as-is
            null  // amaro: throws
        );

        it('should handle valid unicode escape in identifier', () => {
            const input = 'var \\u0061bc: number = 1;';
            const output = strip(input);
            assert.strictEqual(output, 'var \\u0061bc         = 1;');
        });

        it('should handle unicode escape with braces', () => {
            const input = 'var \\u{61}bc: string = "a";';
            const output = strip(input);
            assert.strictEqual(output, 'var \\u{61}bc         = "a";');
        });

    });

    describe('Class Computed Properties with Modifiers', () => {
        // Semicolon insertion is needed to prevent ASI issues with computed property

        it('should handle computed property after regular property', () => {
            const input = `class A {
    foo = 1
    private ["bar"] = 2;
}`;
            const expected = `class A {
    foo = 1
    ;       ["bar"] = 2;
}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should insert semicolon for public getter with computed property', () => {
            // public get [Symbol.toStringTag]() -> ; get [Symbol.toStringTag]()
            const input = 'class A { public get [Symbol.toStringTag]() { return "A"; } }';
            const expected = 'class A { ;      get [Symbol.toStringTag]() { return "A"; } }';
            assert.strictEqual(strip(input), expected);
        });

        it('should insert semicolon for public setter with computed property', () => {
            const input = 'class A { public set [key](v) { } }';
            const expected = 'class A { ;      set [key](v) { } }';
            assert.strictEqual(strip(input), expected);
        });

        it('should not insert semicolon for static getter with computed property', () => {
            // static is JS valid, no semicolon needed
            const input = 'class A { public static get [key]() { return 1; } }';
            const expected = 'class A {        static get [key]() { return 1; } }';
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Static Keyword Context', () => {
        // Semicolon is needed after property named "static/get/set" to prevent ASI issues

        it('should handle static as property name', () => {
            const input = `class foo {
    static: any
    foo() { }
}`;
            const expected = `class foo {
    static;    
    foo() { }
}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle get as property name', () => {
            const input = `class A { get: any }`;
            const expected = `class A { get;     }`;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle set as property name', () => {
            const input = `class A { set: any }`;
            const expected = `class A { set;     }`;
            assert.strictEqual(strip(input), expected);
        });

        it('should not insert semicolon for regular property names', () => {
            const input = `class A { bar: T\n}`;
            const expected = `class A { bar   \n}`;
            assert.strictEqual(strip(input), expected);
        });

        it('should insert semicolon at type position even when property already has one', () => {
            // When property name is static/get/set, semicolon is inserted at type position
            // Original semicolon is preserved, resulting in two semicolons
            const input = `class A { static: any; }`;
            const expected = `class A { static;    ; }`;
            assert.strictEqual(strip(input), expected);
        });

        it('should not insert semicolon when property has initializer', () => {
            const input = `class A { static: any = 1 }`;
            const expected = `class A { static      = 1 }`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Parameter Property Lowering', () => {
        // The assignment TypeScript generates cannot be erased, so it is inserted at
        // the top of the constructor body - after a leading `super(...)` call, because
        // touching `this` before it throws. amaro rejects parameter properties instead.

        itDiff('should assign after a leading super() call',
            'class B extends A { constructor(private x: number) { super(); this.y = x; } }',
            'class B extends A { constructor(        x        ) { super();this.x=x; this.y = x; } }',
            null);

        itDiff('should lower parameter properties with defaults',
            'class A { constructor(private a: number, public b = 2) {} }',
            'class A { constructor(        a        ,        b = 2) {this.a=a;this.b=b;} }',
            null);

        itDiff('should lower readonly parameter properties',
            'class A { constructor(private readonly n: number) {} }',
            'class A { constructor(                 n        ) {this.n=n;} }',
            null);

        it('should assign parameter properties at runtime', () => {
            if (USE_AMARO)
                return; // amaro rejects parameter properties

            const out = strip('class A { constructor(private x, public y = 5) {} sum() { return this.x + this.y; } }');
            assert.strictEqual(new Function(out + '; return new A(3).sum();')(), 8);
        });

    });

    describe('Angle Bracket Type Assertion (Not Supported)', () => {
        // amaro rejects angle bracket assertions in strip-only mode

        itThrowsDiff('should preserve angle bracket assertion (not erasable without transform)',
            'const foo = <number>1;',
            null, // fibjs: succeeds (preserves it)
            /angle-bracket syntax.*not supported/); // amaro: throws

    });

    describe('Private Class Fields', () => {

        it('should strip private field method overloads', () => {
            const input = `class Private {
    #foo(bar: string): string;
    #foo(bar: number): number;
    #foo(bar: string | number): string | number {
        return bar;
    }
}`;
            // Private method overload signatures should be completely erased
            const expected = `class Private {
                              
                              
    #foo(bar                 )                  {
        return bar;
    }
}`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Accessor Keyword', () => {

        it('should strip accessor keyword type annotation', () => {
            assert.strictEqual(strip('class Test { accessor name: string = ""; }'), 'class Test { accessor name         = ""; }');
        });

    });

    describe('Index Signature', () => {
        // Both fibjs and amaro strip index signatures in class

        it('should strip index signature in class', () => {
            assert.strictEqual(strip('class Test { [key: string]: any; }'), 'class Test {                     }');
        });

        it('should strip readonly index signature in class', () => {
            // readonly [x: string]: Object should be entirely removed without extra semicolon
            const input = 'class C { readonly [x: string]: Object; }';
            const expected = 'class C {                               }';
            assert.strictEqual(strip(input), expected);
        });

        // amaro doesn't support index signature with multiple modifiers
        itDiff('should strip index signature with multiple modifiers',
            'class C { public readonly [x: string]: any; }',
            'class C {                                   }',  // fibjs: strips it
            null  // amaro: throws error
        );

    });

});
