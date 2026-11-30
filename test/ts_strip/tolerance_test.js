var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

describe('TypeScript Type Erasure Tests', () => {

    describe('ASI Edge Cases', () => {
        // Semicolon insertion is needed to prevent ASI issues when type annotation is followed by parenthesis

        it('should handle as expression followed by parenthesis', () => {
            const input = `const x1 = 10 as any
(1)`;
            const expected = `const x1 = 10 ;     
(1)`;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle satisfies followed by operator', () => {
            const input = `const y = 10 satisfies any
    + 1`;
            const expected = `const y = 10              
    + 1`;
            assert.strictEqual(strip(input), expected);
        });

        it('should not insert semicolon when next line has no line break', () => {
            // Same line - no ASI needed
            const input = `const x = 1 as any; (2)`;
            const expected = `const x = 1       ; (2)`;
            assert.strictEqual(strip(input), expected);
        });

        it('should not insert semicolon when previous token is already semicolon', () => {
            const input = `f();
declare const x: number;`;
            const expected = `f();
                        `;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle as expression followed by bracket', () => {
            const input = `const arr = foo as any
[0]`;
            const expected = `const arr = foo ;     
[0]`;
            assert.strictEqual(strip(input), expected);
        });

        // amaro cannot correctly parse regex after type erasure
        itDiff('should handle as expression followed by slash',
            `const x = 1 as any
/regex/`,
            `const x = 1      ;
/regex/`,  // fibjs: insert semicolon to disambiguate regex
            null   // amaro: throws (cannot determine / is regex start or division)
        );

        it('should handle as expression followed by plus', () => {
            // Plus is safe - continues the expression
            const input = `const x = 1 as number
+1`;
            const expected = `const x = 1          
+1`;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle as expression followed by minus', () => {
            // Minus is safe - continues the expression
            const input = `const x = 1 as number
-1`;
            const expected = `const x = 1          
-1`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Control Flow Statement Body ASI', () => {
        // When a control flow statement body is a TypeScript declaration, insert semicolon
        // fibjs converts interface to var; amaro completely erases interface

        it('should insert semicolon for while with interface body', () => {
            assert.strictEqual(strip(`while (false) interface X {}`), `while (false) ;             `);
        });

        it('should insert semicolon for if with type body', () => {
            const input = `if (false) type T = number;`;
            const expected = `if (false) ;               `;
            assert.strictEqual(strip(input), expected);
        });

        it('should insert semicolon for while with type body', () => {
            const input = `while (false) type T = number;`;
            const expected = `while (false) ;               `;
            assert.strictEqual(strip(input), expected);
        });

        it('should insert semicolon for for with interface body', () => {
            assert.strictEqual(strip(`for (;;) interface X {}`), `for (;;) ;             `);
        });

        // amaro doesn't support 'with' statement
        itDiff('should insert semicolon for with with type body',
            `with (obj) type T = number;`,
            `with (obj) ;               `,  // fibjs: strips type with semicolon
            null  // amaro: throws error ('with' not supported)
        );

        it('should not insert semicolon for function call before declare', () => {
            // Function call f() should not trigger control flow ASI
            const input = `f()
declare const x: number;`;
            const expected = `f()
                        `;
            assert.strictEqual(strip(input), expected);
        });

        it('should preserve semicolon from previous declare when followed by array', () => {
            // When consecutive declares are removed and followed by [, preserve the ; from first declare
            const input = `foo();
declare const props: any[];
declare const stat: any;
[].push(1);`;
            const expected = `foo();
                          ;
                        
[].push(1);`;
            assert.strictEqual(strip(input), expected);
        });

        it('should not insert semicolon for normal while loop', () => {
            const input = `while (true) { break; }`;
            const expected = `while (true) { break; }`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('JavaScript Syntax Tolerance', () => {
        // amaro is stricter about syntax

        itDiff('should handle incomplete code',
            'const x: number =',
            'const x         =',  // fibjs: strips type, preserves structure
            null);  // amaro: throws

        it('should handle missing semicolons', () => {
            assert.strictEqual(strip('const x: number = 1\nconst y: string = "a"'), 'const x         = 1\nconst y         = "a"');
        });

        it('should handle trailing comma', () => {
            assert.strictEqual(strip('function foo(a: number,) {}'), 'function foo(a        ,) {}');
        });

        it('should handle empty object', () => {
            assert.strictEqual(strip('const obj: {} = {}'), 'const obj     = {}');
        });

        it('should handle empty array', () => {
            assert.strictEqual(strip('const arr: [] = []'), 'const arr     = []');
        });

        it('should handle nested template literals', () => {
            const input = 'const x: string = `hello ${`nested ${a}`}`';
            const expected = 'const x         = `hello ${`nested ${a}`}`';
            assert.strictEqual(strip(input), expected);
        });

        it('should handle regex that looks like division', () => {
            assert.strictEqual(strip('const re: RegExp = /a/g'), 'const re         = /a/g');
        });

        it('should handle regex with special chars', () => {
            assert.strictEqual(strip('const re: RegExp = /[<>]/g'), 'const re         = /[<>]/g');
        });

        it('should handle multiple statements on one line', () => {
            assert.strictEqual(strip('let a: number = 1; let b: string = "x"'), 'let a         = 1; let b         = "x"');
        });

        it('should handle spread operator', () => {
            assert.strictEqual(strip('const arr: number[] = [...other]'), 'const arr           = [...other]');
        });

        it('should handle rest parameters', () => {
            assert.strictEqual(strip('function foo(...args: number[]) {}'), 'function foo(...args          ) {}');
        });

        it('should handle computed property names', () => {
            assert.strictEqual(strip('const obj = { [key]: value as string }'), 'const obj = { [key]: value           }');
        });

        it('should handle shorthand property', () => {
            assert.strictEqual(strip('const obj: Obj = { x, y }'), 'const obj      = { x, y }');
        });

        it('should handle method shorthand', () => {
            assert.strictEqual(strip('const obj = { foo(): void {} }'), 'const obj = { foo()       {} }');
        });

        it('should handle getter/setter', () => {
            assert.strictEqual(strip('const obj = { get x(): number { return 1; } }'), 'const obj = { get x()         { return 1; } }');
        });

        it('should handle async method', () => {
            assert.strictEqual(strip('const obj = { async foo(): Promise<void> {} }'), 'const obj = { async foo()                {} }');
        });

        it('should handle generator function', () => {
            assert.strictEqual(strip('function* gen(): Generator<number> { yield 1; }'), 'function* gen()                    { yield 1; }');
        });

        it('should handle async generator', () => {
            assert.strictEqual(strip('async function* gen(): AsyncGenerator<number> { yield 1; }'), 'async function* gen()                         { yield 1; }');
        });

        it('should handle nullish coalescing', () => {
            assert.strictEqual(strip('const x: number = a ?? b'), 'const x         = a ?? b');
        });

        it('should handle optional chaining', () => {
            assert.strictEqual(strip('const x: number = obj?.foo?.bar'), 'const x         = obj?.foo?.bar');
        });

        it('should handle logical assignment', () => {
            assert.strictEqual(strip('let x: number; x ||= 1'), 'let x        ; x ||= 1');
        });

        it('should handle class with static block', () => {
            const input = 'class Foo { static { console.log(1); } value: number = 0; }';
            const expected = 'class Foo { static { console.log(1); } value         = 0; }';
            assert.strictEqual(strip(input), expected);
        });

        it('should handle private field', () => {
            assert.strictEqual(strip('class Foo { #value: number = 0; }'), 'class Foo { #value         = 0; }');
        });

        it('should handle decorators (preserved)', () => {
            const input = '@decorator class Foo { @prop value: number = 0; }';
            const expected = '@decorator class Foo { @prop value         = 0; }';
            assert.strictEqual(strip(input), expected);
        });

        it('should strip type assertions in decorator arguments', () => {
            const input = '@y(1 as T, () => C) class C<T> {}';
            const expected = '@y(1     , () => C) class C    {}';
            assert.strictEqual(strip(input), expected);
        });

        it('should strip type assertions in method decorator arguments', () => {
            const input = `class C {
    @y(null as T)
    method() {}
}`;
            const expected = `class C {
    @y(null     )
    method() {}
}`;
            assert.strictEqual(strip(input), expected);
        });

    });

    describe('Edge Cases and Unusual Patterns', () => {

        it('should not strip comparison operators that look like generics', () => {
            // Bug: a < b && c > d was being stripped as if < b && c > was a generic
            const input = 'if (a < b && c > d) {}';
            const expected = 'if (a < b && c > d) {}';
            assert.strictEqual(strip(input), expected);
        });

        it('should not strip less than followed by identifier and greater than', () => {
            // More complex comparison expressions should be preserved
            const input = 'if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {}';
            const expected = 'if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {}';
            assert.strictEqual(strip(input), expected);
        });

        it('should handle type annotation after line break', () => {
            const input = `const x
: number = 1`;
            const expected = `const x
         = 1`;
            assert.strictEqual(strip(input), expected);
        });

        it('should handle multiple colons in ternary', () => {
            assert.strictEqual(strip('const x: number = a ? b : c'), 'const x         = a ? b : c');
        });

        it('should handle nested ternary', () => {
            assert.strictEqual(strip('const x: number = a ? b ? c : d : e'), 'const x         = a ? b ? c : d : e');
        });

        it('should handle object with type-like property names', () => {
            // Note: 'interface' and 'as' are TypeScript keywords, parser may treat them specially
            // This is a known limitation - use quoted property names if needed
            assert.strictEqual(strip('const obj = { type: 1, "interface": 2, "as": 3 }'), 'const obj = { type: 1, "interface": 2, "as": 3 }');
        });

        it('should handle label statement', () => {
            assert.strictEqual(strip('outer: for (let i: number = 0;;) break outer'), 'outer: for (let i         = 0;;) break outer');
        });

        it('should handle switch case with colon', () => {
            const input = 'switch (x as number) { case 1: break; }';
            const expected = 'switch (x          ) { case 1: break; }';
            assert.strictEqual(strip(input), expected);
        });

        it('should not strip switch case label colon', () => {
            const input = 'switch (x) { case Foo.Bar: break; default: break; }';
            assert.strictEqual(strip(input), input);
        });

        it('should handle object destructuring with rename and type', () => {
            // Destructuring with rename { a: b } - correctly preserves rename, strips only type annotation
            assert.strictEqual(strip('const { a: b }: Obj = obj'), 'const { a: b }      = obj');
        });

        it('should handle object destructuring with default and type', () => {
            // Destructuring { a = 1 }: Obj - correctly strips type annotation after }
            assert.strictEqual(strip('const { a = 1 }: Obj = obj'), 'const { a = 1 }      = obj');
        });

        it('should handle array destructuring with skip', () => {
            assert.strictEqual(strip('const [, second]: [number, number] = arr'), 'const [, second]                   = arr');
        });

        itDiff('should handle for-of with type',
            'for (const x: number of arr) {}',
            'for (const x         of arr) {}', // fibjs: strips type
            null); // amaro: throws

        itDiff('should handle for-in with type',
            'for (const k: string in obj) {}',
            'for (const k         in obj) {}', // fibjs: strips type
            null); // amaro: throws

        it('should handle arrow function without parens', () => {
            assert.strictEqual(strip('const fn = x => x as number'), 'const fn = x => x          ');
        });

        it('should handle class expression', () => {
            assert.strictEqual(strip('const C = class implements I {}'), 'const C = class              {}');
        });

        it('should handle IIFE with type', () => {
            assert.strictEqual(strip('(function(): void {})()'), '(function()       {})()');
        });

        it('should handle empty source', () => {
            assert.strictEqual(strip(''), '');
        });

        it('should handle whitespace only', () => {
            assert.strictEqual(strip('   \n\t  '), '   \n\t  ');
        });

        // Both fibjs and amaro preserve comments
        it('should handle comments only', () => {
            assert.strictEqual(strip('// comment\n/* block */'), '// comment\n/* block */');
        });

        it('should handle string with type-like content', () => {
            assert.strictEqual(strip('const s: string = "const x: number = 1"'), 'const s         = "const x: number = 1"');
        });

        it('should handle template literal with type-like content', () => {
            assert.strictEqual(strip('const s: string = `type Foo = ${bar}`'), 'const s         = `type Foo = ${bar}`');
        });

        it('should handle consecutive type annotations', () => {
            // All type annotations are stripped, including the last one
            assert.strictEqual(strip('let a: A, b: B, c: C'), 'let a   , b   , c   ');
        });

        it('should handle function with many parameters', () => {
            const input = 'function f(a: A, b: B, c: C, d: D): R {}';
            const expected = 'function f(a   , b   , c   , d   )    {}';
            assert.strictEqual(strip(input), expected);
        });

        it('should handle deeply nested generics', () => {
            assert.strictEqual(strip('const x: A<B<C<D<E>>>> = v'), 'const x                = v');
        });

        it('should handle union with many types', () => {
            // Type annotation is correctly stripped even at end of input
            assert.strictEqual(strip('let x: A | B | C | D | E'), 'let x                   ');
        });

        it('should handle intersection with many types', () => {
            assert.strictEqual(strip('let x: A & B & C & D & E'), 'let x                   ');
        });

    });

    describe('Malformed Code Tolerance', () => {
        // These tests use intentionally malformed syntax that amaro rejects
        // fibjs tolerates them and strips types where possible, preserving length

        itDiff('should handle unclosed brace (partial class)',
            'class Foo { x: number',
            'class Foo { x        ',  // fibjs: strips type annotation
            null);  // amaro: throws

        itDiff('should handle unclosed paren (partial function)',
            'function foo(x: number',
            '                      ',  // fibjs: erases as incomplete function signature
            null);  // amaro: throws

        itDiff('should handle extra closing brace',
            'const x: number = 1; }',
            'const x         = 1; }',  // fibjs: strips type, keeps extra brace
            null);  // amaro: throws

        itDiff('should handle mismatched brackets',
            'const x: number = [1, 2)',
            'const x         = [1, 2)',  // fibjs: strips type, keeps mismatched bracket
            null);  // amaro: throws

        itDiff('should handle double colon (invalid but tolerated)',
            'const x:: number = 1',
            'const x : number = 1',  // fibjs: erases first colon only
            null);  // amaro: throws

        itDiff('should handle consecutive operators',
            'const x: number = 1 ++ --',
            'const x         = 1 ++ --',  // fibjs: strips type, keeps invalid operators
            null);  // amaro: throws

        itDiff('should handle random keywords',
            'const x: number = class function',
            'const x         = class         ',  // fibjs: strips type, erases dangling function
            null);  // amaro: throws

        itDiff('should handle truncated type alias',
            'type T =',
            '        ',  // fibjs: erases entire type alias
            null);  // amaro: throws

        itDiff('should handle truncated interface',
            'interface A {',
            '             ',  // fibjs: erases entire interface
            null);  // amaro: throws

        itDiff('should handle truncated object type annotation',
            'const x: { a: number = 1',
            'const x                 ',  // fibjs: erases type annotation including truncated object type
            null);  // amaro: throws

        itDiff('should handle missing identifier before type annotation',
            'const : number = 1',
            'const          = 1',  // fibjs: strips type annotation
            null);  // amaro: throws

        itDiff('should handle unterminated string literal',
            'const s: string = "unterminated',
            'const s         = "unterminated',  // fibjs: strips type, keeps unterminated string
            null);  // amaro: throws

        itDiff('should handle unterminated template literal',
            'const s: string = `unterminated ${x}',
            'const s         = `unterminated ${x}',  // fibjs: strips type, keeps unterminated template
            null);  // amaro: throws

        // fibjs preserves unterminated block comment, amaro throws
        itDiff('should handle unterminated block comment',
            'const x: number = 1; /* unterminated',
            'const x         = 1; /* unterminated',  // fibjs: strips type, keeps unterminated comment
            null);  // amaro: throws

        itDiff('should handle unterminated regex literal',
            'const re: RegExp = /unterminated',
            'const re         = /unterminated',  // fibjs: strips type, keeps unterminated regex
            null);  // amaro: throws

        itDiff('should handle incomplete hex escape in string',
            'const s: string = "\\x";',
            'const s         = "\\x";',  // fibjs: strips type, keeps invalid escape
            null);  // amaro: throws

        itDiff('should handle incomplete unicode escape in string',
            'const s: string = "\\u{";',
            'const s         = "\\u{";',  // fibjs: strips type, keeps invalid escape
            null);  // amaro: throws

        // Both fibjs and amaro preserve as-is (not recognized as type args)
        it('should handle truncated generic call (missing >)', () => {
            const input = 'foo<string(1);';
            const expected = 'foo<string(1);';
            assert.strictEqual(strip(input), expected);
        });

        itDiff('should handle truncated arrow function (missing >)',
            'const fn: (x: number) => number = (x: number) = x;',
            'const fn                        = (x        ) = x;',  // fibjs: strips type annotations
            null);  // amaro: throws

        itDiff('should handle truncated tuple type',
            'const t: [number, string = [1, "a"];',
            'const t                             ',  // fibjs: erases entire type annotation
            null);  // amaro: throws

        itDiff('should handle truncated conditional type',
            'type X<T> = T extends string ? 1 :',
            '                                  ',  // fibjs: erases entire type alias
            null);  // amaro: throws

        itDiff('should handle truncated mapped type',
            'type M<T> = { [K in keyof T]:',
            '                             ',  // fibjs: erases entire type alias
            null);  // amaro: throws

        // Both fibjs and amaro preserve valid import (just missing semicolon)
        it('should handle truncated import statement', () => {
            const input = 'import { a } from "mod"';
            const expected = 'import { a } from "mod"';
            assert.strictEqual(strip(input), expected);
        });

        itDiff('should handle truncated export statement',
            'export { a',
            'export { a',  // fibjs: preserves as-is (incomplete but no types)
            null);  // amaro: throws

        itDiff('should handle truncated object literal after as assertion',
            'const x = ({ a: 1 } as { a: number',
            'const x = ({ a: 1 }               ',  // fibjs: strips as assertion including truncated type
            null);  // amaro: throws

    });

    describe('Comments Handling', () => {
        // Both fibjs and amaro preserve comments (only erase type annotations)
        // Both fibjs and amaro completely erase interface declarations

        it('should handle comment after interface', () => {
            assert.strictEqual(strip('interface A { x: number }\n\n// comment'), '                         \n\n// comment');
        });

        it('should handle Chinese comment after interface', () => {
            assert.strictEqual(strip('interface A { x: number }\n\n// 中文注释'), '                         \n\n// 中文注释');
        });

        it('should handle comment after type alias', () => {
            assert.strictEqual(strip('type A = string;\n\n// comment'), '                \n\n// comment');
        });

        it('should handle comment after declare', () => {
            assert.strictEqual(strip('declare const x: number;\n\n// comment'), '                        \n\n// comment');
        });

        it('should handle block comment after interface', () => {
            assert.strictEqual(strip('interface A {}\n\n/* block comment */'), '              \n\n/* block comment */');
        });

        it('should handle comment between interfaces', () => {
            assert.strictEqual(strip('interface A {}\n// comment\ninterface B {}'), '              \n// comment\n              ');
        });

        it('should handle multiple comments after interface', () => {
            assert.strictEqual(strip('interface A {}\n// line1\n// line2\nconst x = 1;'), '              \n// line1\n// line2\nconst x = 1;');
        });

        it('should handle comment after interface with body', () => {
            assert.strictEqual(strip('interface Foo {\n    x: number;\n}\n// This comment'), '               \n              \n \n// This comment');
        });

    });

});
