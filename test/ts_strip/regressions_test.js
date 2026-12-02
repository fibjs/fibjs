var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

describe('TypeScript Type Erasure Tests', () => {

    describe('Bug Reproductions', () => {
        
        describe('Async arrow + spread in object literal deletes last property value', () => {
            // Bug: When async arrow function is followed by spread property in object literal,
            // the LAST property's value gets deleted (replaced with spaces).
            // Trigger: async () => ... + {...spread} + any following properties
            // The last property value disappears regardless of whether async has typed params.
            
            it('should preserve last property value: async + spread + value', () => {
                const input = 'const x = { fn: async () => 1, d: {...x}, y: 1 };';
                const expected = 'const x = { fn: async () => 1, d: {...x}, y: 1 };';
                assert.strictEqual(strip(input), expected);
            });
            
            it('should preserve last property value: async(a) + spread + value', () => {
                const input = 'const x = { fn: async (a) => a, d: {...x}, y: 1 };';
                const expected = 'const x = { fn: async (a) => a, d: {...x}, y: 1 };';
                assert.strictEqual(strip(input), expected);
            });
            
            it('should preserve last property value: typed async + spread + value', () => {
                const input = 'const x = { fn: async (a: T) => a, d: {...x}, y: 1 };';
                const expected = 'const x = { fn: async (a   ) => a, d: {...x}, y: 1 };';
                assert.strictEqual(strip(input), expected);
            });
            
            it('should preserve multiple property values after spread', () => {
                const input = 'const x = { fn: async (a: T) => a, d: {...x}, a, b, y: 1 };';
                const expected = 'const x = { fn: async (a   ) => a, d: {...x}, a, b, y: 1 };';
                assert.strictEqual(strip(input), expected);
            });
            
            it('should preserve complex last property value', () => {
                const input = 'const x = { fn: async (a: T) => a, data: {...d}, type, status: initialStatus };';
                const expected = 'const x = { fn: async (a   ) => a, data: {...d}, type, status: initialStatus };';
                assert.strictEqual(strip(input), expected);
            });
            
            it('should preserve arrow function as last property value', () => {
                const input = 'const x = { fn: async (a: T) => a, d: {...d}, type, setReady: () => 1 };';
                const expected = 'const x = { fn: async (a   ) => a, d: {...d}, type, setReady: () => 1 };';
                assert.strictEqual(strip(input), expected);
            });
            
            // Control: these should work (sync arrow + spread is fine)
            it('should work with sync arrow + spread (control)', () => {
                const input = 'const x = { fn: (a: T) => a, d: {...x}, y: 1 };';
                const expected = 'const x = { fn: (a   ) => a, d: {...x}, y: 1 };';
                assert.strictEqual(strip(input), expected);
            });
            
            // Control: async without spread is fine  
            it('should work with async arrow without spread (control)', () => {
                const input = 'const x = { fn: async (a: T) => a, y: 1 };';
                const expected = 'const x = { fn: async (a   ) => a, y: 1 };';
                assert.strictEqual(strip(input), expected);
            });
        });
        
        describe('This keyword deleted after method with arrow type param', () => {
            // Bug: When a method has function type parameters, 'this' keyword in 
            // the next method's if condition gets deleted.
            // Trigger: method1(cb: (x: T) => void) then method2 with if(this.x)
            // NOTE: These must be inside a class - standalone method definitions are invalid syntax!
            
            it('should preserve this in if condition after method with arrow type param', () => {
                const input = `class C { fn1(cb: (x: T) => void): R { } fn2(): void { if (this.x) {} } }`;
                const expected = 'class C { fn1(cb                )    { } fn2()       { if (this.x) {} } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve this after complex function type params', () => {
                const input = `class C { fn(cb: ((a: number, b: number) => void) | null = null): R { } fn2(): void { if (this.x) {} } }`;
                const expected = 'class C { fn(cb                                          = null)    { } fn2()       { if (this.x) {} } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve this in processAll pattern', () => {
                const input = `
class TaskProcessor {
  createTask(
    callback: (data: TaskData, context: TaskContext) => Promise<void>
  ): { task: AsyncTask } {
    const x = 1;
  }
  async processAll(
    onProgress: ((completed: number, total: number) => void) | null = null
  ): Promise<boolean> {
    if (this.queue.length === 0) {
      return true;
    }
  }
}
`;
                const output = strip(input);
                assert.ok(output.includes('this.queue'), `Expected 'this.queue' in output but got: ${output}`);
            });
        });

        describe('Private methods with multiline template strings', () => {
            // Bug: When a class has multiple private methods returning multiline template strings,
            // the 'private' keyword in subsequent methods may not be stripped correctly.
            // This was discovered in jsoncanvas-renderer.ts where getArrowMarkerStart's 'private'
            // was not being stripped after getArrowMarker which returns a multiline template string.

            it('should strip private keyword in method after multiline template string', () => {
                const input = `class C {
  private getArrowMarker(id: string, color: string): string {
    return \`<marker id="\${id}" markerWidth="\${ARROW_WIDTH}" markerHeight="\${ARROW_HEIGHT}" refX="\${ARROW_WIDTH}" refY="\${ARROW_HEIGHT / 2}" orient="auto">
      <polygon points="0 0, \${ARROW_WIDTH} \${ARROW_HEIGHT / 2}, 0 \${ARROW_HEIGHT}" fill="\${color}"/>
    </marker>\`;
  }

  private getArrowMarkerStart(id: string, color: string): string {
    return \`<marker id="\${id}" markerWidth="\${ARROW_WIDTH}" markerHeight="\${ARROW_HEIGHT}" refX="0" refY="\${ARROW_HEIGHT / 2}" orient="auto">
      <polygon points="\${ARROW_WIDTH} 0, 0 \${ARROW_HEIGHT / 2}, \${ARROW_WIDTH} \${ARROW_HEIGHT}" fill="\${color}"/>
    </marker>\`;
  }
}`;
                const output = strip(input);
                // Check that 'private' keywords are stripped (replaced with spaces)
                assert.ok(!output.includes('private'), `Expected 'private' to be stripped but got: ${output}`);
                // Check that method names are preserved
                assert.ok(output.includes('getArrowMarker'), `Expected 'getArrowMarker' in output`);
                assert.ok(output.includes('getArrowMarkerStart'), `Expected 'getArrowMarkerStart' in output`);
            });

            it('should strip private keyword in third method after two multiline templates', () => {
                const input = `class C {
  private method1(id: string): string {
    return \`line1
    line2\`;
  }

  private method2(id: string): string {
    return \`line1
    line2\`;
  }

  private method3(side: string | undefined): { x: number; y: number } {
    return { x: 0, y: -1 };
  }
}`;
                const output = strip(input);
                assert.ok(!output.includes('private'), `Expected all 'private' keywords to be stripped but got: ${output}`);
                assert.ok(output.includes('method1'), `Expected 'method1' in output`);
                assert.ok(output.includes('method2'), `Expected 'method2' in output`);
                assert.ok(output.includes('method3'), `Expected 'method3' in output`);
            });

            it('should handle template with multiple interpolations across lines', () => {
                const input = `class C {
  private render(a: number, b: number): string {
    return \`<svg width="\${a}" height="\${b}">
      <rect x="\${a / 2}" y="\${b / 2}"/>
    </svg>\`;
  }

  private nextMethod(x: string): void {
    console.log(x);
  }
}`;
                const output = strip(input);
                assert.ok(!output.includes('private'), `Expected 'private' to be stripped but got: ${output}`);
                assert.ok(output.includes('render(a'), `Expected 'render(a' in output`);
                assert.ok(output.includes('nextMethod(x'), `Expected 'nextMethod(x' in output`);
            });
        });

        describe('Regex with backtick character', () => {
            it('should strip type annotation after regex containing backtick', () => {
                const input = `interface T { name: string; }
const a: T = { f: () => /^\\\`/.test("x") };
const b: T = { name: "b" };`;
                const output = strip(input);
                // Both type annotations should be stripped
                assert.ok(!output.includes('const a: T'), `Expected 'const a: T' to be stripped but got: ${output}`);
                assert.ok(!output.includes('const b: T'), `Expected 'const b: T' to be stripped but got: ${output}`);
                assert.ok(output.includes('const a    ='), `Expected 'const a    =' in output`);
                assert.ok(output.includes('const b    ='), `Expected 'const b    =' in output`);
            });

            it('should handle fenced code detector pattern with backtick in regex', () => {
                const input = `interface BlockDetector {
  name: string;
  isStart: (lines: string[], index: number) => boolean;
}

const fencedCodeDetector: BlockDetector = {
  name: 'fenced-code',
  isStart: (lines, index) => {
    const trimmed = lines[index].trim();
    return /^(\\\`{3,}|~{3,})/.test(trimmed);
  }
};

const mathBlockDetector: BlockDetector = {
  name: 'math',
  isStart: (lines, index) => lines[index].trim() === '$$'
};`;
                const output = strip(input);
                // Both type annotations should be stripped
                assert.ok(!output.includes('const fencedCodeDetector: BlockDetector'), 
                    `Expected fencedCodeDetector type annotation to be stripped but got: ${output}`);
                assert.ok(!output.includes('const mathBlockDetector: BlockDetector'), 
                    `Expected mathBlockDetector type annotation to be stripped but got: ${output}`);
                // Variable names should be preserved
                assert.ok(output.includes('const fencedCodeDetector'), `Expected 'const fencedCodeDetector' in output`);
                assert.ok(output.includes('const mathBlockDetector'), `Expected 'const mathBlockDetector' in output`);
            });

            it('should handle multiple regexes with backticks', () => {
                const input = `interface T { x: number; }
const a: T = { f: () => /\\\`{3,}/.test("x") };
const b: T = { f: () => /~{3,}/.test("x") };
const c: T = { f: () => /\\\`+/.test("x") };
const d: T = { x: 1 };`;
                const output = strip(input);
                // All type annotations should be stripped
                assert.ok(!output.includes(': T ='), `Expected all ': T' type annotations to be stripped but got: ${output}`);
                assert.ok(output.includes('const d    ='), `Expected 'const d    =' in output but got: ${output}`);
            });
        });

        describe('Regular Expression Recognition Tests', () => {

            describe('Basic Regular Expression Literals', () => {
                it('should recognize simple regex', () => {
                    const input = `const pattern = /test/;`;
                    const expected = `const pattern = /test/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex with flags', () => {
                    const input = `const pattern = /test/gi;`;
                    const expected = `const pattern = /test/gi;`;
                    assert.strictEqual(strip(input), expected);
                });

                // fibjs preserves regex with all flags; amaro validates flags and throws
                itDiff('should recognize regex with all valid flags',
                    'const pattern = /test/dgimsuvyor;',
                    'const pattern = /test/dgimsuvyor;',  // fibjs: preserves as-is
                    null  // amaro: throws (Unknown regular expression flags)
                );

                it('should handle empty regex', () => {
                    const input = `const pattern = /(?:)/;`;
                    const expected = `const pattern = /(?:)/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Regular Expression with Character Classes', () => {
                it('should handle simple character class', () => {
                    const input = `const pattern = /[abc]/;`;
                    const expected = `const pattern = /[abc]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle negated character class', () => {
                    const input = `const pattern = /[^abc]/;`;
                    const expected = `const pattern = /[^abc]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle character range', () => {
                    const input = `const pattern = /[a-zA-Z0-9]/;`;
                    const expected = `const pattern = /[a-zA-Z0-9]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle escaped slash in character class', () => {
                    const input = `const pattern = /[a\\/b]/;`;
                    const expected = `const pattern = /[a\\/b]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle escaped backslash in character class', () => {
                    const input = `const pattern = /[\\\\]/;`;
                    const expected = `const pattern = /[\\\\]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle closing bracket in character class', () => {
                    const input = `const pattern = /[\\]]/;`;
                    const expected = `const pattern = /[\\]]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle empty character class', () => {
                    const input = `const pattern = /[]/;`;
                    const expected = `const pattern = /[]/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle dash in character class', () => {
                    const input = `const pattern = /[-abc]/;`;
                    const expected = `const pattern = /[-abc]/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Regular Expression with Escape Sequences', () => {
                it('should handle escaped special characters', () => {
                    const input = `const pattern = /\\./;`;
                    const expected = `const pattern = /\\./;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle multiple escaped characters', () => {
                    const input = `const pattern = /\\n\\r\\t/;`;
                    const expected = `const pattern = /\\n\\r\\t/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle character class escapes', () => {
                    const input = `const pattern = /\\d\\w\\s/;`;
                    const expected = `const pattern = /\\d\\w\\s/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle unicode escape', () => {
                    const input = `const pattern = /\\u0041/;`;
                    const expected = `const pattern = /\\u0041/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle unicode escape with braces', () => {
                    const input = `const pattern = /\\u{1F600}/u;`;
                    const expected = `const pattern = /\\u{1F600}/u;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle hex escape', () => {
                    const input = `const pattern = /\\x41/;`;
                    const expected = `const pattern = /\\x41/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle escaped forward slash', () => {
                    const input = `const pattern = /\\//;`;
                    const expected = `const pattern = /\\//;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle backslash before closing slash', () => {
                    const input = `const pattern = /test\\\\/;`;
                    const expected = `const pattern = /test\\\\/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Context Detection - After Operators', () => {
                it('should recognize regex after equals', () => {
                    const input = `const x = /test/;`;
                    const expected = `const x = /test/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after open paren', () => {
                    const input = `console.log(/test/);`;
                    const expected = `console.log(/test/);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after comma', () => {
                    const input = `const arr = [1, /test/, 2];`;
                    const expected = `const arr = [1, /test/, 2];`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after colon in object', () => {
                    const input = `const obj = { pattern: /test/ };`;
                    const expected = `const obj = { pattern: /test/ };`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after return', () => {
                    const input = `function f() { return /test/; }`;
                    const expected = `function f() { return /test/; }`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after throw', () => {
                    const input = `throw /error/;`;
                    const expected = `throw /error/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after negation', () => {
                    const input = `const x = !/test/.test(str);`;
                    const expected = `const x = !/test/.test(str);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize regex after ternary colon', () => {
                    const input = `const x = cond ? /a/ : /b/;`;
                    const expected = `const x = cond ? /a/ : /b/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Context Detection - Division vs Regex', () => {
                it('should recognize division after identifier', () => {
                    const input = `const result = x / 2;`;
                    const expected = `const result = x / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize division after closing paren', () => {
                    const input = `const result = (x + y) / 2;`;
                    const expected = `const result = (x + y) / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize division after number', () => {
                    const input = `const result = 100 / 2;`;
                    const expected = `const result = 100 / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize division after string', () => {
                    const input = `const result = "10" / 2;`;
                    const expected = `const result = "10" / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize division after closing bracket', () => {
                    const input = `const result = arr[0] / 2;`;
                    const expected = `const result = arr[0] / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should recognize division after this', () => {
                    const input = `const result = this.value / 2;`;
                    const expected = `const result = this.value / 2;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('TypeScript Type Syntax + Regular Expression', () => {
                it('should handle regex after removing type annotation', () => {
                    const input = `const x: number = 10; /test/.test(str);`;
                    const expected = `const x         = 10; /test/.test(str);`;
                    assert.strictEqual(strip(input), expected);
                });

                // fibjs supports angle-bracket type assertions; amaro does not in strip mode
                itDiff('should handle regex after type assertion removal',
                    'const x = <RegExp>/test/;',
                    'const x =         /test/;',  // fibjs: strips <RegExp>
                    null  // amaro: throws (angle-bracket syntax not supported)
                );

                it('should handle regex with as type assertion', () => {
                    const input = `const pattern = /test/ as RegExp;`;
                    const expected = `const pattern = /test/          ;`;
                    assert.strictEqual(strip(input), expected);
                });

                // fibjs correctly treats 'as' as keyword after regex; amaro sees it as invalid flags
                itDiff('should not treat invalid regex flags as flags',
                    'const x = /test/as number;',
                    'const x = /test/         ;',  // fibjs: strips 'as number'
                    null  // amaro: throws (Unknown regular expression flags)
                );

                it('should handle division after as removal', () => {
                    const input = `const x = (10 as number) / 2;`;
                    const expected = `const x = (10          ) / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex after interface type parameter', () => {
                    const input = `function test<T>(x: T) { return /test/; }`;
                    const expected = `function test   (x   ) { return /test/; }`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Edge Cases - Ambiguous Slash After Type Removal', () => {
                // fibjs inserts ASI semicolon after stripping 'as number'; amaro can't handle this
                itDiff('should insert semicolon when as followed by regex on new line',
                    'const x = 1 as number\n/regex/.test(str)',
                    'const x = 1         ;\n/regex/.test(str)',  // fibjs: inserts semicolon
                    null  // amaro: throws (Expression expected)
                );

                // fibjs handles U+2028/U+2029 as line breaks; amaro doesn't
                itDiff('should treat U+2028 line separator as line break for regex',
                    'const x = 1 as number\u2028/regex/',
                    'const x = 1         ;\u2028/regex/',  // fibjs: inserts semicolon
                    null  // amaro: throws (Expression expected)
                );

                itDiff('should treat U+2029 paragraph separator as line break for regex',
                    'const x = 1 as number\u2029/regex/',
                    'const x = 1         ;\u2029/regex/',  // fibjs: inserts semicolon
                    null  // amaro: throws (Expression expected)
                );

                itDiff('should end single-line comment on U+2028',
                    'const x = 1 as number //c\u2028/regex/',
                    'const x = 1         ; //c\u2028/regex/',  // fibjs: ends comment at U+2028
                    null  // amaro: throws (Expression expected)
                );

                itDiff('should end single-line comment on U+2029',
                    'const x = 1 as number //c\u2029/regex/',
                    'const x = 1         ; //c\u2029/regex/',  // fibjs: ends comment at U+2029
                    null  // amaro: throws (Expression expected)
                );

                it('should handle slash-equals after type removal', () => {
                    const input = `let x = 10 as number\nx /= 2`;
                    const expected = `let x = 10          \nx /= 2`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle multiple slashes in expression', () => {
                    const input = `const x = a / b / c;`;
                    const expected = `const x = a / b / c;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex followed by division', () => {
                    const input = `const x = /test/.test(str) / 2;`;
                    const expected = `const x = /test/.test(str) / 2;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Complex Regular Expression Patterns', () => {
                it('should handle regex with groups', () => {
                    const input = `const pattern = /(abc)(def)/;`;
                    const expected = `const pattern = /(abc)(def)/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with alternation', () => {
                    const input = `const pattern = /abc|def|ghi/;`;
                    const expected = `const pattern = /abc|def|ghi/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with quantifiers', () => {
                    const input = `const pattern = /a+b*c?d{2}e{3,}f{4,6}/;`;
                    const expected = `const pattern = /a+b*c?d{2}e{3,}f{4,6}/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with lookahead', () => {
                    const input = `const pattern = /foo(?=bar)/;`;
                    const expected = `const pattern = /foo(?=bar)/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with negative lookahead', () => {
                    const input = `const pattern = /foo(?!bar)/;`;
                    const expected = `const pattern = /foo(?!bar)/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with lookbehind', () => {
                    const input = `const pattern = /(?<=foo)bar/;`;
                    const expected = `const pattern = /(?<=foo)bar/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with named groups', () => {
                    const input = `const pattern = /(?<year>\\d{4})-(?<month>\\d{2})/;`;
                    const expected = `const pattern = /(?<year>\\d{4})-(?<month>\\d{2})/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with backreference', () => {
                    const input = `const pattern = /(\\w)\\1/;`;
                    const expected = `const pattern = /(\\w)\\1/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with word boundary', () => {
                    const input = `const pattern = /\\bword\\b/;`;
                    const expected = `const pattern = /\\bword\\b/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Regular Expression Method Calls', () => {
                it('should handle regex.test() call', () => {
                    const input = `/test/.test(str);`;
                    const expected = `/test/.test(str);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex.exec() call', () => {
                    const input = `const match = /test/.exec(str);`;
                    const expected = `const match = /test/.exec(str);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle String.match() with regex', () => {
                    const input = `const match = str.match(/test/g);`;
                    const expected = `const match = str.match(/test/g);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle String.replace() with regex', () => {
                    const input = `const result = str.replace(/test/g, 'TEST');`;
                    const expected = `const result = str.replace(/test/g, 'TEST');`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle String.split() with regex', () => {
                    const input = `const parts = str.split(/\\s+/);`;
                    const expected = `const parts = str.split(/\\s+/);`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Regular Expression in Different Contexts', () => {
                it('should handle regex in array', () => {
                    const input = `const patterns = [/a/, /b/, /c/];`;
                    const expected = `const patterns = [/a/, /b/, /c/];`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex in object literal', () => {
                    const input = `const obj = { pattern: /test/, flags: 'gi' };`;
                    const expected = `const obj = { pattern: /test/, flags: 'gi' };`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex as function argument', () => {
                    const input = `validate(/^\\d+$/, input);`;
                    const expected = `validate(/^\\d+$/, input);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex as function return value', () => {
                    const input = `function getPattern() { return /test/; }`;
                    const expected = `function getPattern() { return /test/; }`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex in ternary expression', () => {
                    const input = `const pattern = strict ? /^test$/ : /test/;`;
                    const expected = `const pattern = strict ? /^test$/ : /test/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex in logical expression', () => {
                    const input = `const pattern = custom || /default/;`;
                    const expected = `const pattern = custom || /default/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Problematic Cases - Real World Bugs', () => {
                it('should handle regex that looks like comment', () => {
                    const input = `const pattern = /\\/\\*/;`;
                    const expected = `const pattern = /\\/\\*/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with template-like content', () => {
                    const input = `const pattern = /\${test}/;`;
                    const expected = `const pattern = /\${test}/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with quote characters', () => {
                    const input = `const pattern = /["']/;`;
                    const expected = `const pattern = /["']/;`;
                    assert.strictEqual(strip(input), expected);
                });

                // fibjs inserts ASI semicolon; amaro can't handle this
                itDiff('should handle regex starting new line after type',
                    'const getValue = () => 1 as number\n/test/',
                    'const getValue = () => 1         ;\n/test/',  // fibjs: inserts semicolon
                    null  // amaro: throws (Expression expected)
                );

                it('should not treat division in complex expression as regex', () => {
                    const input = `const result = (a + b as number) / (c + d);`;
                    const expected = `const result = (a + b          ) / (c + d);`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex-like division operators', () => {
                    // This should be division, not regex
                    const input = `const x = y /= 2;`;
                    const expected = `const x = y /= 2;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Special Characters in Regex', () => {
                it('should handle regex with newline escape', () => {
                    const input = `const pattern = /\\n/;`;
                    const expected = `const pattern = /\\n/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with tab escape', () => {
                    const input = `const pattern = /\\t/;`;
                    const expected = `const pattern = /\\t/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with carriage return', () => {
                    const input = `const pattern = /\\r/;`;
                    const expected = `const pattern = /\\r/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with vertical tab', () => {
                    const input = `const pattern = /\\v/;`;
                    const expected = `const pattern = /\\v/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with form feed', () => {
                    const input = `const pattern = /\\f/;`;
                    const expected = `const pattern = /\\f/;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle regex with null character', () => {
                    const input = `const pattern = /\\0/;`;
                    const expected = `const pattern = /\\0/;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

            describe('Satisfies Operator + Slash', () => {
                it('should handle division after satisfies removal', () => {
                    const input = `const x = (10 satisfies number) / 2;`;
                    const expected = `const x = (10                 ) / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                // fibjs inserts ASI semicolon after stripping 'satisfies number'; amaro can't handle this
                itDiff('should insert semicolon when satisfies followed by regex on new line',
                    'const x = 1 satisfies number\n/regex/',
                    'const x = 1                ;\n/regex/',  // fibjs: inserts semicolon
                    null  // amaro: throws (Expression expected)
                );
            });

            describe('Generic Functions + Division', () => {
                it('should handle division after generic function call', () => {
                    const input = `const x = fn<T>() / 2;`;
                    const expected = `const x = fn   () / 2;`;
                    assert.strictEqual(strip(input), expected);
                });

                it('should handle multiple divisions after generic', () => {
                    const input = `const x = getValue<number>() / 2 / 3;`;
                    const expected = `const x = getValue        () / 2 / 3;`;
                    assert.strictEqual(strip(input), expected);
                });
            });

        });
        
    });

});
