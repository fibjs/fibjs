var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

describe('TypeScript Type Erasure Tests', () => {

    describe('Real World Issues', () => {
        describe('Non-null Assertion Position', () => {

            it('should erase non-null assertion without adding extra space', () => {
                // Bug: fibjs preserves expr! while amaro converts to expr + space
                // The space placement differs between implementations
                const input = 'const x = obj!.prop;';
                // fibjs should erase the ! but match amaro behavior
                const expected = 'const x = obj .prop;';
                assert.strictEqual(strip(input), expected);
            });

            it('should erase non-null assertion in function call', () => {
                const input = 'getValue(data!);';
                const expected = 'getValue(data );';
                assert.strictEqual(strip(input), expected);
            });

            it('should erase non-null assertion before method call', () => {
                const input = 'arr!.push(1);';
                const expected = 'arr .push(1);';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Ternary Operator in Parentheses', () => {

            it('should preserve ternary operator in parentheses', () => {
                const input = '(a ? b : c)';
                const expected = '(a ? b : c)';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary operator with property access', () => {
                const input = '(parentNode ? parentNode.end : -1)';
                const expected = '(parentNode ? parentNode.end : -1)';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary in comparison', () => {
                const input = 'x !== (a ? b : c)';
                const expected = 'x !== (a ? b : c)';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary with complex expressions', () => {
                const input = '(text ? GeneratedIdentifierFlags.Unique : GeneratedIdentifierFlags.Auto)';
                const expected = '(text ? GeneratedIdentifierFlags.Unique : GeneratedIdentifierFlags.Auto)';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary with array literal', () => {
                const input = '(referenceRedirect ? [referenceRedirect] : emptyArray)';
                const expected = '(referenceRedirect ? [referenceRedirect] : emptyArray)';
                assert.strictEqual(strip(input), expected);
            });

            it('should still strip optional parameter marker', () => {
                const input = '(a?) => a';
                const expected = '(a ) => a';
                assert.strictEqual(strip(input), expected);
            });

            it('should still strip optional parameter with type', () => {
                const input = '(a?: number) => a';
                const expected = '(a         ) => a';
                assert.strictEqual(strip(input), expected);
            });

            it('should still strip optional parameter in multi-param arrow', () => {
                const input = '(a, b?) => a + b';
                const expected = '(a, b ) => a + b';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Contextual Keyword as Variable Name', () => {

            it('should strip type annotation when variable name is symbol keyword', () => {
                const input = 'let symbol: Symbol | undefined;';
                const expected = 'let symbol                    ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type annotation when variable name is type keyword', () => {
                const input = 'let type: string;';
                const expected = 'let type        ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type annotation when variable name is any type keyword', () => {
                const input = 'let any: number = 1;';
                const expected = 'let any         = 1;';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Non-null Assertion After Call Expression', () => {

            it('should strip non-null assertion after function call', () => {
                const input = 'func()!';
                const expected = 'func() ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip non-null assertion after method call', () => {
                const input = 'obj.method()!';
                const expected = 'obj.method() ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip non-null assertion after call with property access', () => {
                const input = 'func()!.prop';
                const expected = 'func() .prop';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip non-null assertion after chained calls', () => {
                const input = 'arr.get(0)!.value';
                const expected = 'arr.get(0) .value';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Union Type with Leading Bar', () => {

            it('should strip type alias with leading bar', () => {
                const input = 'type X = | A | B;';
                const expected = '                 ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type alias with leading bar and object types', () => {
                const input = 'type X = | { a: number } | { b: string };';
                const expected = '                                         ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip multiline union type with leading bar', () => {
                const input = `type Result =
    | { success: true; value: number }
    | { success: false; error: string };`;
                const expected = [
                    ' '.repeat('type Result ='.length),
                    ' '.repeat('    | { success: true; value: number }'.length),
                    ' '.repeat('    | { success: false; error: string };'.length)
                ].join('\n');
                assert.strictEqual(strip(input), expected);
            });

            it('should strip intersection type with leading ampersand', () => {
                const input = 'type X = & A & B;';
                const expected = '                 ';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Arrow Function in Ternary Expression', () => {

            it('should preserve ternary else branch after typed arrow function', () => {
                const input = 'x ? ((n: T) => d) : e';
                const expected = 'x ? ((n   ) => d) : e';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary else branch with complex arrow function', () => {
                const input = 'const x = a ? ((n: T) => b ? c : d) : e;';
                const expected = 'const x = a ? ((n   ) => b ? c : d) : e;';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary else branch with arrow function returning call', () => {
                const input = 'const f = isExport ? ((node: ModifierLike) => foo(node)) : defaultVisitor;';
                const expected = 'const f = isExport ? ((node              ) => foo(node)) : defaultVisitor;';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle nested parentheses with arrow function', () => {
                const input = 'const x = (((n: T) => n));';
                const expected = 'const x = (((n   ) => n));';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary else branch after comma expression', () => {
                const input = 'x ? (a = b, c) : d';
                const expected = 'x ? (a = b, c) : d';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve ternary else branch after complex comma expression', () => {
                const input = 'p.name === "new" ? (newTypeNode = p.type, undefined) : factory.create()';
                const expected = 'p.name === "new" ? (newTypeNode = p.type, undefined) : factory.create()';
                assert.strictEqual(strip(input), expected);
            });

            // Tests for ternary operator vs arrow function return type ambiguity
            // Key insight: `cond ? (a) : v => v` - the `:` is ternary separator, NOT return type
            // But `cond ? (a): T => a : b` - the first `:` is return type, second is ternary separator

            it('should preserve ternary with arrow in false branch (space before colon)', () => {
                // `cond ? (a) : v => v` - `:` is ternary separator, `v => v` is false branch
                const input = 'cond ? (a) : v => v';
                const expected = 'cond ? (a) : v => v';
                assert.strictEqual(strip(input), expected);

            it('should strip arrow return type inside ternary true branch when nested in call', () => {
                const input = 'const r = cond ? foo((x: any): x is number => x > 0) : 0;';
                const expected = 'const r = cond ? foo((x     )              => x > 0) : 0;';
                assert.strictEqual(strip(input), expected);
            });
            });

            it('should preserve ternary with arrow in false branch (no space before colon)', () => {
                // `cond ? (a): v => v` - same as above, just no space
                const input = 'cond ? (a): v => v';
                const expected = 'cond ? (a): v => v';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip return type in standalone arrow function', () => {
                // `(a): v => a` - this is arrow function with return type, should strip `: v`
                const input = '(a): v => a';
                const expected = '(a)    => a';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve simple ternary without arrow', () => {
                const input = 'x ? (y) : z';
                const expected = 'x ? (y) : z';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve complex ternary with arrow in false branch', () => {
                // `x ? (a, b) : (c, d) => c + d` - `:` is ternary, `(c, d) => c + d` is false branch
                const input = 'x ? (a, b) : (c, d) => c + d';
                const expected = 'x ? (a, b) : (c, d) => c + d';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip return type in arrow when followed by ternary false branch', () => {
                // `foo ? (bar): baz => qux : other` - `: baz` is return type, `: other` is ternary false
                const input = 'foo ? (bar): baz => qux : other';
                const expected = 'foo ? (bar)      => qux : other';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip return type in nested parens arrow when followed by ternary false branch', () => {
                // `foo ? ((bar): baz => qux) : other` - inner `(bar): baz => qux` is arrow function
                const input = 'foo ? ((bar): baz => qux) : other';
                const expected = 'foo ? ((bar)      => qux) : other';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip return type in arrow with explicit type annotation', () => {
                // `foo ? (a): T => a : b` - `: T` is return type, `: b` is ternary false
                const input = 'foo ? (a): T => a : b';
                const expected = 'foo ? (a)    => a : b';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle deeply nested parentheses in ternary', () => {
                const input = 'foo ? (((bar): baz => qux)) : other';
                const expected = 'foo ? (((bar)      => qux)) : other';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle nested ternary expressions', () => {
                const input = 'a ? b ? c : d : e';
                const expected = 'a ? b ? c : d : e';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle nested ternary in false branch', () => {
                const input = 'a ? b : c ? d : e';
                const expected = 'a ? b : c ? d : e';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle nested ternary with parentheses', () => {
                const input = 'a ? (b ? c : d) : e';
                const expected = 'a ? (b ? c : d) : e';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip return type in nested ternary arrow', () => {
                // Inner ternary `b ? (c): T => c : d` has arrow with return type
                const input = 'a ? b ? (c): T => c : d : e';
                const expected = 'a ? b ? (c)    => c : d : e';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle arrow returning ternary with return type', () => {
                // `(a): T => a ? b : c` is arrow function returning a ternary
                const input = 'x ? (a): T => a ? b : c : d';
                const expected = 'x ? (a)    => a ? b : c : d';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle arrow returning parenthesized ternary', () => {
                const input = 'x ? (a): T => (a ? b : c) : d';
                const expected = 'x ? (a)    => (a ? b : c) : d';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle multi-param arrow in ternary', () => {
                const input = 'cond ? (a, b): T => a + b : fallback';
                const expected = 'cond ? (a, b)    => a + b : fallback';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle typed multi-param arrow in ternary', () => {
                const input = 'cond ? (a: string, b: number): T => a : fallback';
                const expected = 'cond ? (a        , b        )    => a : fallback';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve comma expression in ternary', () => {
                const input = 'x ? (a = 1, b) : c';
                const expected = 'x ? (a = 1, b) : c';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle arrow with comma expression in false branch', () => {
                const input = 'x ? (a, b): T => a : (c, d)';
                const expected = 'x ? (a, b)    => a : (c, d)';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle generic arrow function in ternary', () => {
                const input = 'x ? <T>(a: T): T => a : fallback';
                const expected = 'x ?    (a   )    => a : fallback';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle method call condition with typed arrow', () => {
                const input = 'obj.method() ? (x): T => x : y';
                const expected = 'obj.method() ? (x)    => x : y';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle array access condition with typed arrow', () => {
                const input = 'arr[0] ? (x): number => x : 0';
                const expected = 'arr[0] ? (x)         => x : 0';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Module Keyword as Variable Name', () => {

            it('should preserve module as variable with property access', () => {
                const input = 'module.x = true;';
                const expected = 'module.x = true;';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve module.exports pattern', () => {
                const input = 'module.exports = foo;';
                const expected = 'module.exports = foo;';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve module with bracket access', () => {
                const input = 'module["key"] = value;';
                const expected = 'module["key"] = value;';
                assert.strictEqual(strip(input), expected);
            });

            // amaro throws "module keyword is not supported"
            itDiff('should strip declare module declaration',
                'declare module X { }',
                '                    ',  // fibjs: erases declare module
                null  // amaro: throws UnsupportedSyntax
            );

        });

        describe('Template Literal with Regex containing Quote', () => {

            it('should preserve // in template after regex with quote in interpolation', () => {
                // Minimal reproduction: regex /"/ inside ${} followed by }" and // in next template
                const input = '`${/"/}">`\n`// comment`';
                const expected = '`${/"/}">`\n`// comment`';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve // in template after complex regex interpolation', () => {
                const input = 'const a = `${x.replace(/"/g, "y")}">`;const b = `// comment`;';
                const expected = 'const a = `${x.replace(/"/g, "y")}">`;const b = `// comment`;';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve // in template after HTML-like template with regex', () => {
                const input = 'const a = `<div data-x="${y.replace(/"/g, \'&quot;\')}"></div>`;\nconst b = `// comment`;';
                const expected = 'const a = `<div data-x="${y.replace(/"/g, \'&quot;\')}"></div>`;\nconst b = `// comment`;';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('String with Line Continuation (backslash)', () => {

            it('should handle string with CRLF line continuation', () => {
                const input = 'const x = "a;\\\r\n\\\r\nclass A {\\\r\n}";';
                const expected = 'const x = "a;\\\r\n\\\r\nclass A {\\\r\n}";';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle string with LF line continuation', () => {
                const input = 'const x = "a;\\\n\\\nclass A {\\\n}";';
                const expected = 'const x = "a;\\\n\\\nclass A {\\\n}";';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle string with mixed continuation patterns', () => {
                const input = 'const source = "alert(100);\\\r\n\\\r\nclass OverloadedMonster {\\\r\nconstructor();\\\r\nconstructor(name) { }\\\r\n}";';
                const expected = 'const source = "alert(100);\\\r\n\\\r\nclass OverloadedMonster {\\\r\nconstructor();\\\r\nconstructor(name) { }\\\r\n}";';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Syntax Error in Import', () => {
            // fibjs is tolerant of syntax errors; amaro throws

            itDiff('should handle syntax error with semicolon in import braces',
                'import { F1; } from "lib";',
                'import { F1; } from "lib";',  // fibjs: preserves as-is
                null  // amaro: throws
            );

            itDiff('should handle syntax error with class keyword in import',
                'import { F1, F2 class class class; } from "lib";',
                'import { F1, F2 class class class; } from "lib";',  // fibjs: preserves as-is
                null  // amaro: throws
            );

        });

        describe('Syntax Error in Class Body', () => {
            // fibjs is tolerant of syntax errors; amaro throws

            itDiff('should handle unrecognized token in class body',
                'class A {\n  x: number\n  ~~\n}',
                'class A {\n  x        \n  ~~\n}',  // fibjs: strips type, preserves invalid token
                null  // amaro: throws
            );

        });

        describe('Syntax Error in Export Type', () => {
            // fibjs is tolerant of syntax errors; amaro throws

            itDiff('should handle unrecognized token in export type braces',
                'export type { ~ };',
                '                  ',  // fibjs: erases type export
                null  // amaro: throws
            );

            itDiff('should handle semicolon in export type braces',
                'export type { ; };',
                '                  ',  // fibjs: erases type export
                null  // amaro: throws
            );

            itDiff('should handle number literal in export type braces',
                'export type { 123 };',
                '                    ',  // fibjs: erases type export
                null  // amaro: throws
            );

        });

        describe('Syntax Error in Export Named', () => {
            // fibjs is tolerant of syntax errors; amaro throws

            itDiff('should handle unrecognized token in export braces',
                'export { ~ };',
                'export { ~ };',  // fibjs: preserves as-is
                null  // amaro: throws
            );

            itDiff('should handle semicolon in export braces',
                'export { ; };',
                'export { ; };',  // fibjs: preserves as-is
                null  // amaro: throws
            );

            itDiff('should handle number literal in export braces',
                'export { 123 };',
                'export { 123 };',  // fibjs: preserves as-is
                null  // amaro: throws
            );

        });

        describe('Keyword as Type/Interface Name', () => {
            // In TypeScript, reserved keywords can be used as type alias or interface names
            // This tests that the type stripper correctly handles these cases

            it('should strip type alias with default as name', () => {
                const input = 'type default = string;';
                const expected = '                      ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type alias with class as name', () => {
                const input = 'type class = number;';
                const expected = '                    ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type alias with function as name', () => {
                const input = 'type function = boolean;';
                const expected = '                        ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type alias with abstract as name', () => {
                const input = 'type abstract = string;';
                const expected = '                       ';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle interface with default as name', () => {
                assert.strictEqual(strip('interface default { x: number }'), '                               ');
            });

            it('should handle interface with class as name', () => {
                assert.strictEqual(strip('interface class { value: string }'), '                                 ');
            });

            it('should handle interface with function as name', () => {
                assert.strictEqual(strip('interface function { call(): void }'), '                                   ');
            });

            it('should handle interface with abstract as name', () => {
                assert.strictEqual(strip('interface abstract { x: number }'), '                                ');
            });

        });

        describe('Constructor Type with Type Parameters', () => {
            // Constructor types like `new <T>() => T` should be fully stripped

            it('should strip constructor type with type parameters', () => {
                const input = 'var anotherVar: new <T>() => number;';
                const expected = 'var anotherVar                     ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip constructor type without type parameters', () => {
                const input = 'var x: new () => number;';
                const expected = 'var x                  ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip constructor type with multiple type parameters', () => {
                const input = 'type Ctor = new <T, U extends T>() => U;';
                const expected = '                                        ';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Array Type Suffix vs Array Literal on New Line', () => {
            // When [ is on a new line after a type, it should NOT be treated as array type suffix
            // It should be treated as the start of a new statement (array literal)

            it('should not treat array literal on new line as type suffix', () => {
                const input = 'declare const stat: any\n[].push.apply(props);';
                const expected = '                       \n[].push.apply(props);';
                assert.strictEqual(strip(input), expected);
            });

            it('should still strip array type suffix on same line', () => {
                const input = 'declare const arr: number[];';
                const expected = '                            ';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle declare with semicolon followed by array on new line', () => {
                const input = 'declare const props: any[];\n[].push(1);';
                const expected = '                           \n[].push(1);';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Object Literal Computed Property Methods', () => {
            // Computed property methods like { [key](params) { } } should have their types stripped

            it('should strip type from computed property method parameter', () => {
                const input = 'const x = { [k](a: number) { } }';
                const expected = 'const x = { [k](a        ) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type from generator computed property method', () => {
                const input = 'const x = { *[k](a: number) { } }';
                const expected = 'const x = { *[k](a        ) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type from async computed property method', () => {
                const input = 'const x = { async [k](a: number) { } }';
                const expected = 'const x = { async [k](a        ) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type from async generator computed property method', () => {
                const input = 'const x = { async *[k](a: number) { } }';
                const expected = 'const x = { async *[k](a        ) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type from Symbol.asyncIterator method', () => {
                const input = 'const iter = { async *[Symbol.asyncIterator](_: number) { yield 0; } }';
                const expected = 'const iter = { async *[Symbol.asyncIterator](_        ) { yield 0; } }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Object Method Type Parameters', () => {
            // Object literal method shorthand can have type parameters like { method<T>(param) { } }

            it('should strip type parameters from method shorthand', () => {
                const input = 'const x = { method<T>(param) { } }';
                const expected = 'const x = { method   (param) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type parameters from async method', () => {
                const input = 'const x = { async method<T>(param) { } }';
                const expected = 'const x = { async method   (param) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type parameters from generator method', () => {
                const input = 'const x = { *gen<T>(param) { } }';
                const expected = 'const x = { *gen   (param) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type parameters from computed property method', () => {
                const input = 'const x = { [key]<T>(param) { } }';
                const expected = 'const x = { [key]   (param) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type parameters from thenable', () => {
                const input = 'const thenable = { then<V>(onFulfilled) { } }';
                const expected = 'const thenable = { then   (onFulfilled) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type parameters with constraints', () => {
                const input = 'const x = { method<T extends string>(param: T) { } }';
                const expected = 'const x = { method                  (param   ) { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip multiple type parameters', () => {
                const input = 'const x = { method<T, U>(a: T, b: U) { } }';
                const expected = 'const x = { method      (a   , b   ) { } }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Export Default Interface/Type', () => {
            // export default interface/type should be completely erased

            it('should handle export default interface', () => {
                assert.strictEqual(strip('export default interface zzz { x: string; }'), '                                           ');
            });

            itDiff('should erase export default type',
                'export default type Foo = string;',
                '                                 ',  // fibjs: complete erasure
                null  // amaro: throws error
            );

        });

        describe('Keyword as Property Name in Destructuring', () => {
            // In JavaScript, reserved keywords can be used as property names in object destructuring
            // e.g., `function f({ enum: x }) { return x; }` is valid JS
            // The `enum` here is NOT an enum declaration, it's just a property name

            it('should preserve enum as property name in arrow destructuring', () => {
                const input = '({ enum: x }) => x';
                const expected = '({ enum: x }) => x';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve enum as property name in function parameter', () => {
                const input = 'function f({ enum: _enum, ...rest }) { return rest; }';
                const expected = 'function f({ enum: _enum, ...rest }) { return rest; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve function as property name in destructuring', () => {
                const input = 'function f({ function: x }) { return x; }';
                const expected = 'function f({ function: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve class as property name in destructuring', () => {
                const input = 'function f({ class: x }) { return x; }';
                const expected = 'function f({ class: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve const as property name in destructuring', () => {
                const input = 'function f({ const: x }) { return x; }';
                const expected = 'function f({ const: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve var as property name in destructuring', () => {
                const input = 'function f({ var: x }) { return x; }';
                const expected = 'function f({ var: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve if as property name in destructuring', () => {
                const input = 'function f({ if: x }) { return x; }';
                const expected = 'function f({ if: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve return as property name in destructuring', () => {
                const input = 'function f({ return: x }) { return x; }';
                const expected = 'function f({ return: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve import as property name in destructuring', () => {
                const input = 'function f({ import: x }) { return x; }';
                const expected = 'function f({ import: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve export as property name in destructuring', () => {
                const input = 'function f({ export: x }) { return x; }';
                const expected = 'function f({ export: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve default as property name in destructuring', () => {
                const input = 'function f({ default: x }) { return x; }';
                const expected = 'function f({ default: x }) { return x; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle multiple keyword property names', () => {
                const input = 'function f({ enum: e, function: fn, class: c }) { return [e, fn, c]; }';
                const expected = 'function f({ enum: e, function: fn, class: c }) { return [e, fn, c]; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle keyword property with type annotation', () => {
                const input = 'function f({ enum: e }: { enum: boolean }) { return e; }';
                const expected = 'function f({ enum: e }                   ) { return e; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle keyword property with default value', () => {
                const input = 'function f({ enum: e = true }) { return e; }';
                const expected = 'function f({ enum: e = true }) { return e; }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Generic Arrow Function Edge Cases', () => {

            it('should strip generic with default type parameter', () => {
                const input = '<T = undefined>(value: T): T => value';
                const expected = '               (value   )    => value';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip generic arrow in object literal property', () => {
                const input = '({ test: <T>(v: T) => v })';
                const expected = '({ test:    (v   ) => v })';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip generic with default in object literal', () => {
                const input = '({ test: <T = undefined>(value: T): T => value })';
                const expected = '({ test:                (value   )    => value })';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip generic arrow in nested object return', () => {
                const input = 'const fn = () => ({ test: <T = undefined>(value: T): T => value })';
                const expected = 'const fn = () => ({ test:                (value   )    => value })';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Instantiation Expression with Assignment', () => {

            it('should strip type args when instantiation is assigned', () => {
                const input = 'fn<number> = () => 1';
                const expected = 'fn         = () => 1';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type args on member expression assignment', () => {
                const input = 'obj.fn<T> = x';
                const expected = 'obj.fn    = x';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type args in complex assignment', () => {
                const input = 'getValue<number> = () => 123';
                const expected = 'getValue         = () => 123';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Recursion Depth Limit', () => {

            it('should handle normal nesting depth', () => {
                const depth = 100;
                const input = '('.repeat(depth) + '1' + ')'.repeat(depth);
                const result = strip(input);
                assert.strictEqual(result, input);
            });

            // fibjs throws for excessive nesting depth; amaro handles it without error
            itThrowsDiff('should throw error for excessive nesting depth',
                '('.repeat(600) + '1' + ')'.repeat(600),
                /Maximum recursion depth exceeded/,  // fibjs's own guard
                /call stack|recursion/i              // amaro hits the engine's limit
            );

        });

        describe('Namespace Global', () => {

            it('should strip empty namespace global', () => {
                const input = 'namespace global { }';
                const expected = '                    ';
                assert.strictEqual(strip(input), expected);
            });

            itDiff('should lower a non-empty namespace global',
                'namespace global { const x = 1; }',
                '                 let global;(function(_global){ const x = 1; })(global||(global={}));',
                null);

            it('should strip empty namespace Foo', () => {
                const input = 'namespace Foo { }';
                const expected = '                 ';
                assert.strictEqual(strip(input), expected);
            });

            // amaro doesn't support 'module' keyword at all
            itDiff('should strip empty module Bar',
                'module Bar { }',
                '              ',  // fibjs: strips empty module
                null  // amaro: throws ('module' keyword not supported)
            );

            it('should strip global scope augmentation', () => {
                const input = 'global { interface Array<T> { x } }';
                const expected = '                                   ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip empty namespace with keyword name', () => {
                const input = 'namespace string { }';
                const expected = ' '.repeat(input.length);
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Keyword Identifier Edge Cases', () => {

            it('should erase export type with typeof default completely', () => {
                const input = 'export type X = typeof default;';
                const expected = '                               ';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve class named global', () => {
                const input = 'function b() { class global {} }';
                assert.strictEqual(strip(input), input);
            });

            // Regression: the keyword lookup hashes the two ends of a name. A
            // cheaper key that kept only the first two bytes, the last byte and
            // the length is not injective - "region" and "return" both reduced to
            // 0x066e6572 - so `region` was read as `return` and everything after
            // it in the parameter list survived as TypeScript. Every name here
            // collides with a keyword under that broken key.
            it('should keep identifiers that share a keyword prefix and suffix', () => {
                const names = [
                    'region',   // return
                    'consts',   // const
                    'clas',     // class
                    'function1',// function
                    'stringy',  // string
                    'numbers',  // number
                    'exports',  // export
                    'imports',  // import
                ];
                for (const name of names) {
                    const input = `function f(${name}, b: string) {}`;
                    const expected = `function f(${name}, b        ) {}`;
                    assert.strictEqual(strip(input), expected, name);
                }
            });

            it('should still recognise the keyword that shares its ends', () => {
                const input = 'function f() { return 1; }';
                assert.strictEqual(strip(input), input);
            });

        });

        describe('Export Default Function Overloads', () => {

            it('should strip export default function overload signatures', () => {
                const input = 'export default function foo(value: number): number\nexport default function foo(value: string): string\nexport default function foo(value: string | number): string | number {\n    return 1\n}';
                const expected = '                                                  \n                                                  \nexport default function foo(value                 )                  {\n    return 1\n}';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle export default interface after function', () => {
                assert.strictEqual(strip('export default function foo() { }\nexport default interface Foo { }'), 'export default function foo() { }\n                                ');
            });

        });

        describe('Arrow Function with Function Type Return', () => {

            it('should strip arrow function with function type as return type', () => {
                const input = 'const fn = <T>(): (() => T) => null as any;';
                const expected = 'const fn =    ()            => null       ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function with complex function type return', () => {
                const input = 'const fn = (): ((a: number) => void) => null;';
                const expected = 'const fn = ()                        => null;';
                assert.strictEqual(strip(input), expected);
            });

            it('should still strip simple function types correctly', () => {
                const input = 'type F = (x: number) => string;';
                const expected = '                               ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip declare function with complex return type', () => {
                const input = 'declare function fn2(): (cb: () => any) => void;';
                const expected = '                                                ';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip empty parameter function type in variable', () => {
                const input = 'let x: () => T;';
                const expected = 'let x         ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle keywords as property names in type references', () => {
                // Keywords like 'default' can be used as property names in type references
                const input = 'declare const x: Q4.default.A;';
                const expected = '                              ';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle import type with member access and type arguments', () => {
                // import("module").Member<...> with << token
                const input = 'export declare const x: import("m").Modifier<<T>(x: T) => T>;';
                const expected = '                                                             ';
                assert.strictEqual(strip(input), expected);
            });

            it('should remove non-null assertions in decorators', () => {
                // Non-null assertions (!) are type-level and should be removed from decorators
                const input1 = '{ @x! class C {} }';
                const expected1 = '{ @x  class C {} }';
                assert.strictEqual(strip(input1), expected1);
                
                const input2 = '{ @x.y! class C {} }';
                const expected2 = '{ @x.y  class C {} }';
                assert.strictEqual(strip(input2), expected2);
                
                const input3 = '{ @x!.y class C {} }';
                const expected3 = '{ @x .y class C {} }';
                assert.strictEqual(strip(input3), expected3);
            });

            it('should handle interleaved non-null and member access in decorators', () => {
                // Test that @x!.y followed by @g<number> works correctly
                const input = '{ @x!.y class C {} }\n\n{ @g<number>() class C {} }';
                const expected = '{ @x .y class C {} }\n\n{ @g        () class C {} }';
                assert.strictEqual(strip(input), expected);
            });

            it('should remove type arguments in decorators', () => {
                // Type arguments in decorators should be removed
                const input1 = '{ @g<number>() class C {} }';
                const expected1 = '{ @g        () class C {} }';
                assert.strictEqual(strip(input1), expected1);
                
                // Also in parenthesized decorator expressions
                const input2 = '{ @(g<number>) class C {} }';
                const expected2 = '{ @(g        ) class C {} }';
                assert.strictEqual(strip(input2), expected2);
            });

            it('should handle typeof import type correctly', () => {
                // typeof import(...) should be completely erased in type positions
                const input1 = "let x: typeof import('./a');";
                const expected1 = "let x                      ;";
                assert.strictEqual(strip(input1), expected1);
                
                // With member access
                const input2 = "type T1 = typeof import('./input.js').myFunction;";
                const expected2 = "                                                 ";
                assert.strictEqual(strip(input2), expected2);
                
                // With type arguments (instantiation expression)
                const input3 = "type T2 = typeof import('./input.js').myFunction<any>;";
                const expected3 = "                                                      ";
                assert.strictEqual(strip(input3), expected3);
            });

            it('should handle import type with from as import name', () => {
                // import type from from '...' - 'type' is modifier, first 'from' is import name
                const input1 = "import type from from './a';";
                const expected1 = "                            ";
                assert.strictEqual(strip(input1), expected1);
                
                // import type from = require('..') - 'type' is modifier, 'from' is alias
                const input2 = "import type from = require('./a');";
                const expected2 = "                                  ";
                assert.strictEqual(strip(input2), expected2);
                
                // import type from '...' - 'type' is default import name (not erased)
                const input3 = "import type from './a';";
                const expected3 = "import type from './a';";
                assert.strictEqual(strip(input3), expected3);
            });

            it('should handle import type with defer modifier', () => {
                // import type defer * as ns from '...' - should be completely erased
                const input1 = 'import type defer * as ns from "./a";';
                const expected1 = '                                     ';
                assert.strictEqual(strip(input1), expected1);
            });

            it('should handle decorated class expression in function parameter', () => {
                // Decorated class expression as default parameter value
                const input = 'function f(C = @dec class {}) {}';
                const expected = 'function f(C = @dec class {}) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should not treat binary operators as type arguments', () => {
                // a < b || b > should not be parsed as generic type arguments
                const input1 = 'if (a < b || b > (c + 1)) { }';
                const expected1 = 'if (a < b || b > (c + 1)) { }';
                assert.strictEqual(strip(input1), expected1);

                // a < b && b > should not be parsed as generic type arguments  
                const input2 = 'if (a < b && b > (c + 1)) { }';
                const expected2 = 'if (a < b && b > (c + 1)) { }';
                assert.strictEqual(strip(input2), expected2);

                // Mixed with actual generics
                const input3 = 'const x = a < b || foo<T>();';
                const expected3 = 'const x = a < b || foo   ();';
                assert.strictEqual(strip(input3), expected3);
            });

            it('should handle module keyword as variable with in operator', () => {
                // 'module in {}' is valid JS expression, not TypeScript module declaration
                const input1 = 'let module = 10;\nmodule in {}';
                const expected1 = 'let module = 10;\nmodule in {}';
                assert.strictEqual(strip(input1), expected1);

                // 'module in' should not be confused with module declaration
                const input2 = 'if (module in obj) { }';
                const expected2 = 'if (module in obj) { }';
                assert.strictEqual(strip(input2), expected2);

                // 'namespace in' should also work
                const input3 = 'let namespace = {};\nnamespace in obj';
                const expected3 = 'let namespace = {};\nnamespace in obj';
                assert.strictEqual(strip(input3), expected3);
            });

            it('should handle >= token after type arguments in variable declaration', () => {
                // When there's no space between > and =, the lexer produces >= token
                // The parser must rescan >= as > followed by = to correctly parse type annotation
                const input1 = 'var v : Foo<T>= 1;';
                const expected1 = 'var v         = 1;';
                assert.strictEqual(strip(input1), expected1);

                // With space - normal case for comparison
                const input2 = 'var v : Foo<T> = 1;';
                const expected2 = 'var v          = 1;';
                assert.strictEqual(strip(input2), expected2);

                // Multiple type parameters
                const input3 = 'let x: Map<string, number>= new Map();';
                const expected3 = 'let x                     = new Map();';
                assert.strictEqual(strip(input3), expected3);
            });

            it('should handle unicode escape sequences in property names with type annotations', () => {
                // \\uXXXX format
                const input1 = 'class C { \\u0078: number; }';
                const expected1 = 'class C { \\u0078        ; }';
                assert.strictEqual(strip(input1), expected1);

                // \\u{XXXX} format (extended unicode escape)
                const input2 = 'class C { \\u{78}: number; }';
                const expected2 = 'class C { \\u{78}        ; }';
                assert.strictEqual(strip(input2), expected2);

                // Mixed with regular identifier
                const input3 = 'class C { x\\u{78}y: string; }';
                const expected3 = 'class C { x\\u{78}y        ; }';
                assert.strictEqual(strip(input3), expected3);
            });

            it('should preserve regex patterns that look like comments', () => {
                // Regex with /* */ pattern
                const input1 = 'const ML_COMMENT = /\\/\\*[\\s\\S]*?\\*\\//;';
                const expected1 = 'const ML_COMMENT = /\\/\\*[\\s\\S]*?\\*\\//;';
                assert.strictEqual(strip(input1), expected1);

                // Regex with // pattern
                const input2 = 'const SL_COMMENT = /\\/\\//;';
                const expected2 = 'const SL_COMMENT = /\\/\\//;';
                assert.strictEqual(strip(input2), expected2);

                // Combined in object
                const input3 = `const obj = {
    ML_COMMENT: /\\/\\*[\\s\\S]*?\\*\\//,
    SL_COMMENT: /\\/\\/[^\\n\\r]*/,
};`;
                const expected3 = `const obj = {
    ML_COMMENT: /\\/\\*[\\s\\S]*?\\*\\//,
    SL_COMMENT: /\\/\\/[^\\n\\r]*/,
};`;
                assert.strictEqual(strip(input3), expected3);
            });

            it('should preserve abstract as property name', () => {
                // abstract as property name
                const input1 = 'class C { abstract = false; }';
                const expected1 = 'class C { abstract = false; }';
                assert.strictEqual(strip(input1), expected1);
            });

            it('should preserve override as property name with type', () => {
                // override as property name with type
                const input2 = 'class C { override: string; }';
                const expected2 = 'class C { override        ; }';
                assert.strictEqual(strip(input2), expected2);
            });

            // amaro throws for override without extends
            itDiff('should strip abstract and override as modifiers',
                'class C { override foo(): void {} abstract bar(): void; }',
                'class C {          foo()       {}                       }',  // fibjs: strips modifiers
                null  // amaro: throws (override requires extends)
            );

            // amaro throws for override without extends
            itDiff('should handle mixed abstract property and override method',
                'class C { abstract = false; override foo() {} }',
                'class C { abstract = false;          foo() {} }',  // fibjs: strips override
                null  // amaro: throws (override requires extends)
            );

            it('should strip template literal types in type arguments', () => {
                // Simple template literal type
                const input1 = 'test<`hello`>();';
                const expected1 = 'test         ();';
                assert.strictEqual(strip(input1), expected1);

                // Empty template literal type
                const input2 = 'test<``>();';
                const expected2 = 'test    ();';
                assert.strictEqual(strip(input2), expected2);
            });

            // amaro has issues with template literal types containing expressions
            itDiff('should strip template literal types with expression in type arguments',
                'test<`hello ${x as number} world`>();',
                'test                              ();',  // fibjs: strips correctly
                null  // amaro: throws (empty parenthesized expression)
            );

            it('should strip complex type arguments with template literal', () => {
                // Nested type arguments with template literal
                const input4 = 'expectTypeOf<z.infer<typeof empty>>().toEqualTypeOf<``>();';
                const expected4 = 'expectTypeOf                       ().toEqualTypeOf    ();';
                assert.strictEqual(strip(input4), expected4);

                // Union type with template literals (leading |)
                const input5 = 'test< | `${number}` | `${number}px`>();';
                const expected5 = 'test                                ();';
                assert.strictEqual(strip(input5), expected5);

                // Intersection type (leading &)
                const input6 = 'test< & { a: string } & { b: number }>();';
                const expected6 = 'test                                  ();';
                assert.strictEqual(strip(input6), expected6);
            });

            // amaro has issues with nested template literal types
            itDiff('should strip complex nested template literal types',
                'test<`outer ${`inner ${x as number}`} end`>();',
                'test                                       ();',  // fibjs: strips correctly
                null  // amaro: throws
            );

            // amaro has issues with template literal types containing multiple expressions
            itDiff('should strip template literal types with multiple expressions',
                'test<`a ${x as string} b ${y as number} c`>();',
                'test                                       ();',  // fibjs: strips correctly
                null  // amaro: throws
            );

            // amaro has issues with template literal types containing expressions
            itDiff('should strip template literal types with object and function',
                'test<`value: ${obj as { a: number }}`>();',
                'test                                  ();',  // fibjs: strips correctly
                null  // amaro: throws
            );

            // amaro has issues with complex template literal types
            itDiff('should strip more template literal types',
                'test<`result: ${fn<T>() as string}`>();',
                'test                                ();',  // fibjs: strips correctly
                null  // amaro: throws
            );

            // amaro has issues with template literal types containing complex expressions
            itDiff('should strip template literal types with ternary and array',
                'test<`${x ? (a as string) : (b as number)}`>();',
                'test                                        ();',  // fibjs: strips correctly
                null  // amaro: throws
            );

            // amaro has issues with template literal types containing generics
            itDiff('should strip template literal types with array generics',
                'test<`items: ${arr as Array<string>}`>();',
                'test                                  ();',  // fibjs: strips correctly
                null  // amaro: throws
            );

            it('should preserve template string values while stripping embedded types', () => {
                // Pure template string with embedded type arguments
                const input1 = 'console.log(`result: ${fn<T>() as string}`);';
                const expected1 = 'console.log(`result: ${fn   ()          }`);';
                assert.strictEqual(strip(input1), expected1);

                // Multiple expressions with types
                const input2 = 'const msg = `a: ${x as number}, b: ${y as string}`;';
                const expected2 = 'const msg = `a: ${x          }, b: ${y          }`;';
                assert.strictEqual(strip(input2), expected2);

                // Nested template strings with types
                const input3 = 'const nested = `outer ${`inner ${getValue<T>()}`}`;';
                const expected3 = 'const nested = `outer ${`inner ${getValue   ()}`}`;';
                assert.strictEqual(strip(input3), expected3);

                // Template with conditional and types
                const input4 = 'const cond = `value: ${x ? (a as string) : (b as number)}`;';
                const expected4 = 'const cond = `value: ${x ? (a          ) : (b          )}`;';
                assert.strictEqual(strip(input4), expected4);

                // Template with object literal types
                const input5 = 'const obj = `data: ${o as { x: number }}`;';
                const expected5 = 'const obj = `data: ${o                 }`;';
                assert.strictEqual(strip(input5), expected5);

                // Template with array types
                const input6 = 'const arr = `items: ${list as Array<string>}`;';
                const expected6 = 'const arr = `items: ${list                 }`;';
                assert.strictEqual(strip(input6), expected6);

                // Complex expression with multiple type operations
                const input7 = 'const complex = `result: ${fn<T, U>(x as T) + (y as U)}`;';
                const expected7 = 'const complex = `result: ${fn      (x     ) + (y     )}`;';
                assert.strictEqual(strip(input7), expected7);
            });

            it('should handle deeply nested template strings with types', () => {
                // Multiple template strings in one expression (no types)
                const input1 = 'console.log(`result: ${`string1 ${exp1}` + `string2 ${exp2}`}`);';
                const expected1 = 'console.log(`result: ${`string1 ${exp1}` + `string2 ${exp2}`}`);';
                assert.strictEqual(strip(input1), expected1);

                // Multiple templates with type annotations
                const input2 = 'console.log(`result: ${`string1 ${exp1 as number}` + `string2 ${exp2 as string}`}`);';
                const expected2 = 'console.log(`result: ${`string1 ${exp1          }` + `string2 ${exp2          }`}`);';
                assert.strictEqual(strip(input2), expected2);
            });

            // Both fibjs and amaro handle triple nested templates correctly
            it('should handle triple nested template strings with types', () => {
                const input = 'const msg = `outer: ${`mid1: ${`inner1: ${x as number}`}` + `mid2: ${`inner2: ${y as string}`}`}`;';
                const expected = 'const msg = `outer: ${`mid1: ${`inner1: ${x          }`}` + `mid2: ${`inner2: ${y          }`}`}`;';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle complex template with types', () => {
                // Multiple operations with templates and generic types
                const input4 = 'const complex = `value: ${`a ${x as T}` + `b ${y as U}` + `c ${z as V}`}`;';
                const expected4 = 'const complex = `value: ${`a ${x     }` + `b ${y     }` + `c ${z     }`}`;';
                assert.strictEqual(strip(input4), expected4);

                // Function calls with template arguments
                const input5 = 'const fn = `result: ${foo(`arg1 ${a as number}`) + bar(`arg2 ${b as string}`)}`;';
                const expected5 = 'const fn = `result: ${foo(`arg1 ${a          }`) + bar(`arg2 ${b          }`)}`;';
                assert.strictEqual(strip(input5), expected5);

                // Nested ternary with templates
                const input6 = 'const tern = `outer: ${x ? `true: ${a as string}` : `false: ${b as number}`}`;';
                const expected6 = 'const tern = `outer: ${x ? `true: ${a          }` : `false: ${b          }`}`;';
                assert.strictEqual(strip(input6), expected6);

                // Array of templates with types
                const input7 = 'const arr = `items: ${[`first ${x as number}`, `second ${y as string}`].join(\', \')}`;';
                const expected7 = 'const arr = `items: ${[`first ${x          }`, `second ${y          }`].join(\', \')}`;';
                assert.strictEqual(strip(input7), expected7);
            });

        });

    });
});
