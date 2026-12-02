var {
    describe, it, assert, strip, normalize, itBothImpl, itDiff, itThrowsDiff,
    rejects, assertLayout, USE_AMARO, amaroStrip, fibjsStrip, stripImpl
} = require('./_helpers');

describe('TypeScript Type Erasure Tests', () => {

    describe('Real World Issues', () => {
        describe('Function Parameter Types', () => {

            it('should strip function parameter type in regular function', () => {
                const input = 'function getAppName(type: string): string { return type; }';
                const expected = 'function getAppName(type        )         { return type; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip multiple function parameter types', () => {
                const input = 'function add(a: number, b: number): number { return a + b; }';
                const expected = 'function add(a        , b        )         { return a + b; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function parameter type', () => {
                const input = 'const fn = (x: number) => x * 2;';
                const expected = 'const fn = (x        ) => x * 2;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function parameter type with return type', () => {
                const input = 'const fn = (x: number): number => x * 2;';
                const expected = 'const fn = (x        )         => x * 2;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function parameter type with default value and return type', () => {
                const input = 'const avatar = (options: AvatarPluginOptions = {}): BetterAuthPlugin => {}';
                const expected = 'const avatar = (options                      = {})                   => {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip function-type parameter and return types', () => {
                const input = 'export function addScrollListener(handler: () => void): () => void { return handler; }';
                const out = strip(input);
                // No type-level `=>` should remain.
                assert.ok(!out.includes('=> void'), out);
                assert.ok(out.includes('addScrollListener(handler'), out);
            });

            it('should strip string-literal union type in parameter', () => {
                const input = "function f(x: 'unhealthy' | 'unreachable') { return x; }";
                const out = strip(input);
                assert.ok(!out.includes("'unhealthy'"), out);
                assert.ok(!out.includes("'unreachable'"), out);
                assert.ok(out.includes('function f(x'), out);
            });

            it('should strip string-literal type in optional parameter', () => {
                const input = "function g(kind?: 'Job') { return kind; }";
                const out = strip(input);
                assert.ok(!out.includes("'Job'"), out);
                assert.ok(out.includes('function g(kind'), out);
            });

            it('should strip string-literal union type in variable declaration', () => {
                const input = "let statusType: 'notready' | 'scheduling-disabled' | 'pressure' = 'ready';";
                const out = strip(input);
                assert.ok(!out.includes("'notready'"), out);
                assert.ok(!out.includes("'scheduling-disabled'"), out);
                assert.ok(!out.includes("'pressure'"), out);
                assert.ok(out.includes("= 'ready'"), out);
            });

        });

        describe('Class Access Modifiers', () => {

            it('should strip private modifier', () => {
                const input = 'class A { private x = 1; }';
                const expected = 'class A {         x = 1; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip public modifier', () => {
                const input = 'class A { public x = 1; }';
                const expected = 'class A {        x = 1; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip protected modifier', () => {
                const input = 'class A { protected x = 1; }';
                const expected = 'class A {           x = 1; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip private static', () => {
                const input = 'class A { private static instance: A; }';
                const expected = 'class A {         static instance   ; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip private constructor', () => {
                const input = 'class A { private constructor() {} }';
                const expected = 'class A {         constructor() {} }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip private async method after nested class', () => {
                const input =
                    'class A {\n'
                    + '  m() { class Inner {} }\n'
                    + '  private async loadLanguageFile(langPath: string): Promise<any> { return 1; }\n'
                    + '}';

                const out = strip(input);
                assert.ok(!out.includes('private async'), out);
                assert.ok(out.includes('async loadLanguageFile(langPath        )'), out);
                assert.ok(!out.includes('): Promise'), out);
            });

            it('should strip private async method after template literal expression', () => {
                const input =
                    'class A {\n'
                    + '  m(a: string) { const x = `${a}/${a}.js`; return x; }\n'
                    + '  private async loadLanguageFile(langPath: string): Promise<any> { return 1; }\n'
                    + '}';

                const out = strip(input);
                assert.ok(!out.includes('private async'), out);
                assert.ok(out.includes('async loadLanguageFile(langPath        )'), out);
            });

            it('should strip public static method return type', () => {
                const input = 'class A { public static getInstance(): A { return new A(); } }';
                const expected = 'class A {        static getInstance()    { return new A(); } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip class method union return type', () => {
                const input = 'class A { getRenderer(language: string): Foo | null { return null; } }';
                const out = strip(input);
                assert.ok(out.includes('getRenderer(language        )'), out);
                assert.ok(!out.includes('): Foo'), out);
            });

        });

        describe('Object Literal Type Annotations', () => {

            it('should strip type annotation in object property shorthand context', () => {
                const input = 'const obj = { display: "flex", justifyContent: "center" };';
                const expected = 'const obj = { display: "flex", justifyContent: "center" };';
                assert.strictEqual(strip(input), expected);
            });

            it('should not confuse object property with type annotation', () => {
                const input = 'const style = { display: value, color: "red" };';
                const expected = 'const style = { display: value, color: "red" };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object property with contextual keyword name and newline value', () => {
                const input = 'const obj = {\n    type:\n        libMap,\n};';
                assert.strictEqual(strip(input), input);
            });

            it('should preserve object literal boolean value inside call args', () => {
                const input = 'use({ nonRecursive: true, dir: rootDir });';
                assert.strictEqual(strip(input), input);
            });

            it('should preserve computed property key in object literal', () => {
                const input = 'const obj = { [k]: v };';
                assert.strictEqual(strip(input), input);
            });

            it('should preserve object destructuring rename', () => {
                const input = 'const { fileNames: projects, errors } = x;';
                assert.strictEqual(strip(input), input);
            });

            it('should preserve object property value with bracket indexing', () => {
                const input = 'const obj = { path: match[0] };';
                assert.strictEqual(strip(input), input);
            });

            it('should preserve object literal after logical operators', () => {
                const input = 'const x = cond && { a: value, computedWithoutCache: false } || { a: other };';
                const out = strip(input);
                assert.strictEqual(normalize(out), normalize(input));
            });

            it('should preserve object literal after nullish coalescing assignment', () => {
                const input = 'x ??= { facts: ClassFacts.None, y: 1 };';
                const out = strip(input);
                assert.strictEqual(normalize(out), normalize(input));
            });

        });

        describe('Ternary Operator vs Type Annotation', () => {

            it('should not strip ternary colon before array literal', () => {
                const input = 'function reg(languages: string | string[]) { const languageList = Array.isArray(languages) ? languages : [languages]; }';
                const out = strip(input);
                // Ensure ternary ':' is preserved; otherwise it becomes `? languages ;` and breaks JS parsing.
                assert.ok(out.includes('? languages : [languages];'), out);
            });

        });

        describe('Export with Types', () => {

            it('should strip export interface', () => {
                assert.strictEqual(strip('export interface Props { name: string; }'), '                                        ');
            });

            it('should strip export type', () => {
                assert.strictEqual(strip('export type ID = string | number;'), '                                 ');
            });

            it('should keep export const with type', () => {
                const input = 'export const x: number = 1;';
                const expected = 'export const x         = 1;';
                assert.strictEqual(strip(input), expected);
            });

            it('should keep export function with types stripped', () => {
                const input = 'export function foo(x: number): string { return String(x); }';
                const expected = 'export function foo(x        )         { return String(x); }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip abstract keyword in export abstract class', () => {
                const input = 'export abstract class BaseChartTool { abstract run(): void; }';
                const out = strip(input);
                assert.ok(!out.includes('export abstract class'), out);
                assert.ok(out.includes('export          class BaseChartTool'), out);
            });

        });

        describe('Async Functions with Types', () => {

            it('should strip async function parameter and return types', () => {
                const input = 'async function fetch(url: string): Promise<Response> { }';
                const expected = 'async function fetch(url        )                    { }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip async function parameter types after template literal with regex', () => {
                const input =
                    'function shellQuote(value) {\n' +
                    '    return `\'${value.replace(/\'/g, `"\'"\'"`)}\'`;\n' +
                    '}\n\n' +
                    'async function sendSessionFsFile(req: SessionRequest, id: string, sid: string, forceDownload = false) {\n' +
                    '    return req.session.user.id + id + sid + forceDownload;\n' +
                    '}';

                const expected =
                    'function shellQuote(value) {\n' +
                    '    return `\'${value.replace(/\'/g, `"\'"\'"`)}\'`;\n' +
                    '}\n\n' +
                    'async function sendSessionFsFile(req                , id        , sid        , forceDownload = false) {\n' +
                    '    return req.session.user.id + id + sid + forceDownload;\n' +
                    '}';

                assert.strictEqual(normalize(strip(input)), normalize(expected));
            });

            it('should strip async function parameter types after template literal with regex replacement string', () => {
                const input =
                    'function shellQuote(value) {\n' +
                    '    return `\'${value.replace(/\'/g, "x")}\'`;\n' +
                    '}\n\n' +
                    'async function sendSessionFsFile(req: SessionRequest, id: string, sid: string, forceDownload = false) {\n' +
                    '    return req.session.user.id + id + sid + forceDownload;\n' +
                    '}';

                const expected =
                    'function shellQuote(value) {\n' +
                    '    return `\'${value.replace(/\'/g, "x")}\'`;\n' +
                    '}\n\n' +
                    'async function sendSessionFsFile(req                , id        , sid        , forceDownload = false) {\n' +
                    '    return req.session.user.id + id + sid + forceDownload;\n' +
                    '}';

                assert.strictEqual(normalize(strip(input)), normalize(expected));
            });

            it('should strip async function parameter types after regex inside template expression', () => {
                const input =
                    'function shellQuote(value) {\n' +
                    '    return `\'${/\'/.test(value)}\'`;\n' +
                    '}\n\n' +
                    'async function sendSessionFsFile(req: SessionRequest, id: string, sid: string, forceDownload = false) {\n' +
                    '    return req.session.user.id + id + sid + forceDownload;\n' +
                    '}';

                const expected =
                    'function shellQuote(value) {\n' +
                    '    return `\'${/\'/.test(value)}\'`;\n' +
                    '}\n\n' +
                    'async function sendSessionFsFile(req                , id        , sid        , forceDownload = false) {\n' +
                    '    return req.session.user.id + id + sid + forceDownload;\n' +
                    '}';

                assert.strictEqual(normalize(strip(input)), normalize(expected));
            });

            it('should strip async arrow function types', () => {
                const input = 'const fetch = async (url: string): Promise<Response> => { };';
                const expected = 'const fetch = async (url        )                    => { };';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip async arrow function with multiline return type (no LineTerminator before =>)', () => {
                // JavaScript requires [no LineTerminator here] between ArrowParameters and =>
                // When return type spans multiple lines, => is moved to right after ) to avoid
                // line terminators while preserving all newlines in the stripped region
                const input =
                    'const fn = async (input: {\n' +
                    '    a: string;\n' +
                    '    b: string;\n' +
                    '}): Promise<{\n' +
                    '    x?: string;\n' +
                    '    y?: string;\n' +
                    '} | null> => {\n' +
                    '    return null;\n' +
                    '};';
                const expected =
                    'const fn = async (input   \n' +
                    '              \n' +
                    '              \n' +
                    ' )=>         \n' +
                    '               \n' +
                    '               \n' +
                    '             {\n' +
                    '    return null;\n' +
                    '};';
                assertLayout(strip(input), input, expected);
            });

            it('should strip non-async arrow with multiline return type', () => {
                const input =
                    'const fn = (input: {\n' +
                    '    a: string;\n' +
                    '}): {\n' +
                    '    x: string;\n' +
                    '} => {\n' +
                    '    return input;\n' +
                    '};';
                const expected =
                    'const fn = (input   \n' +
                    '              \n' +
                    ' )=> \n' +
                    '              \n' +
                    '     {\n' +
                    '    return input;\n' +
                    '};';
                assertLayout(strip(input), input, expected);
            });

            it('should strip async generic arrow with multiline return type', () => {
                const input =
                    'const fn = async <T extends { id: string }>(input: T): Promise<\n' +
                    '    T\n' +
                    '> => {\n' +
                    '    return input;\n' +
                    '};';
                const expected =
                    'const fn = async                           (input   )=>        \n' +
                    '     \n' +
                    '     {\n' +
                    '    return input;\n' +
                    '};';
                assertLayout(strip(input), input, expected);
            });

            it('should strip arrow with multiline params and multiline return type', () => {
                const input =
                    'const fn = (\n' +
                    '    a: string,\n' +
                    '    b: number\n' +
                    '): Promise<\n' +
                    '    string\n' +
                    '> => a;';
                const expected =
                    'const fn = (\n' +
                    '    a        ,\n' +
                    '    b        \n' +
                    ')=>        \n' +
                    '          \n' +
                    '     a;';
                assertLayout(strip(input), input, expected);
            });

            it('should NOT move => for single-line return type', () => {
                const input = 'const fn = async (x: string): string => x;';
                const expected = 'const fn = async (x        )         => x;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow in ternary with multiline return type', () => {
                const input =
                    'const fn = cond ? (x: {\n' +
                    '    a: string;\n' +
                    '}): {\n' +
                    '    b: string;\n' +
                    '} => x : y;';
                const expected =
                    'const fn = cond ? (x   \n' +
                    '              \n' +
                    ' )=> \n' +
                    '              \n' +
                    '     x : y;';
                assertLayout(strip(input), input, expected);
            });

            it('should strip async arrow with deeply nested multiline return type', () => {
                const input =
                    'const fn = async (): Promise<{\n' +
                    '    data: Array<{\n' +
                    '        id: string;\n' +
                    '        name: string;\n' +
                    '    }>;\n' +
                    '}> => { return {}; };';
                const expected =
                    'const fn = async ()=>         \n' +
                    '                 \n' +
                    '                   \n' +
                    '                     \n' +
                    '       \n' +
                    '      { return {}; };';
                assertLayout(strip(input), input, expected);
            });

            it('should strip empty parens arrow with multiline return type', () => {
                const input =
                    'const fn = (): {\n' +
                    '    x: string;\n' +
                    '    y: number;\n' +
                    '} => ({ x: "", y: 0 });';
                const expected =
                    'const fn = ()=> \n' +
                    '              \n' +
                    '              \n' +
                    '     ({ x: "", y: 0 });';
                assertLayout(strip(input), input, expected);
            });

            it('should keep the line break when `):` ends the line', () => {
                // There is no room on the `)` line for `=>` here - the `:` is the
                // last byte before the newline - so the arrow has to go somewhere
                // else. Overwriting the newline would delete it and move every
                // following line up by one, which is what used to happen to
                // openai/src/_vendor/zod-to-json-schema/parseDef.ts.
                //
                // The assertions are the two things that must hold whatever the
                // implementation does with the bytes; amaro lays this out
                // differently and still satisfies both.
                const input =
                    'const get = (\n' +
                    '    item: Seen,\n' +
                    '):\n' +
                    '  | {\n' +
                    '      $ref: string;\n' +
                    '    }\n' +
                    '  | undefined => {\n' +
                    '    return item;\n' +
                    '};';
                const out = strip(input);
                const lines = out.split('\n');

                assert.strictEqual(lines.length, input.split('\n').length,
                    'line count changed: ' + JSON.stringify(out));

                // `=>` must sit on the line the `)` is on: JavaScript has a
                // [no LineTerminator here] restriction between the parameters and
                // the arrow.
                const closeParen = lines.findIndex(l => l.includes(')'));
                assert.ok(closeParen >= 0, 'no closing paren in ' + JSON.stringify(out));
                assert.match(lines[closeParen], /\)\s*=>/,
                    'line ' + (closeParen + 1) + ' is ' + JSON.stringify(lines[closeParen]));

                // And the result has to be a working arrow function.
                const get = new Function(out + '\nreturn get;')();
                assert.deepEqual(get({ a: 1 }), { a: 1 });
            });

            it('should not grow the output when the `)` line has room', () => {
                // `): {` has a space after the `:` to put the `>` in, so nothing
                // needs to be inserted.
                const input =
                    'const fn = (): {\n' +
                    '    x: string;\n' +
                    '} => ({ x: "" });';
                const out = strip(input);
                const lines = out.split('\n');

                assert.strictEqual(out.length, input.length, JSON.stringify(out));
                assert.strictEqual(lines.length, input.split('\n').length);

                const closeParen = lines.findIndex(l => l.includes(')'));
                assert.ok(closeParen >= 0, 'no closing paren in ' + JSON.stringify(out));
                assert.match(lines[closeParen], /\)\s*=>/,
                    'line ' + (closeParen + 1) + ' is ' + JSON.stringify(lines[closeParen]));
            });

            it('should strip multiline async class method parameter and return types', () => {
                const input =
                    'class A { async listAttachments(\n' +
                    '    workspaceId: number,\n' +
                    '    filetype?: string,\n' +
                    '    startId: number = Number.MAX_SAFE_INTEGER,\n' +
                    '    limit: number = 100\n' +
                    '): Promise<AttachmentsResponse> { return 1; } }';

                const expected =
                    'class A { async listAttachments(\n' +
                    '    workspaceId        ,\n' +
                    '    filetype         ,\n' +
                    '    startId         = Number.MAX_SAFE_INTEGER,\n' +
                    '    limit         = 100\n' +
                    ')                               { return 1; } }';

                assert.strictEqual(strip(input), expected);
            });

            it('should not break type stripping after template literals in previous method body', () => {
                const input =
                    'class A {\n' +
                    '    async uploadAttachment(workspaceId: number, data: UploadData): Promise<Resp> {\n' +
                    '        const response = await fetch(`/api/${workspaceId}`, {\n' +
                    '            headers: {\n' +
                    '                \'X\': encodeURIComponent(data.name)\n' +
                    '            }\n' +
                    '        });\n' +
                    '        return response;\n' +
                    '    }\n' +
                    '\n' +
                    '    async listAttachments(\n' +
                    '        workspaceId: number,\n' +
                    '        filetype?: string,\n' +
                    '        startId: number = Number.MAX_SAFE_INTEGER,\n' +
                    '        limit: number = 100\n' +
                    '    ): Promise<AttachmentsResponse> { return 1; }\n' +
                    '}';

                const expected =
                    'class A {\n' +
                    '    async uploadAttachment(workspaceId        , data            )                {\n' +
                    '        const response = await fetch(`/api/${workspaceId}`, {\n' +
                    '            headers: {\n' +
                    '                \'X\': encodeURIComponent(data.name)\n' +
                    '            }\n' +
                    '        });\n' +
                    '        return response;\n' +
                    '    }\n' +
                    '\n' +
                    '    async listAttachments(\n' +
                    '        workspaceId        ,\n' +
                    '        filetype         ,\n' +
                    '        startId         = Number.MAX_SAFE_INTEGER,\n' +
                    '        limit         = 100\n' +
                    '    )                               { return 1; }\n' +
                    '}';

                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Variable Declarations without Initializer', () => {

            it('should strip type from uninitialized variable', () => {
                const input = 'let x: number;';
                const expected = 'let x        ;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type from class property without initializer', () => {
                const input = 'class A { x: number; }';
                const expected = 'class A { x        ; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip union type from class property without initializer', () => {
                const input = 'class A { agent: Agent | null; }';
                const expected = 'class A { agent              ; }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Readonly and Other Modifiers', () => {

            it('should strip readonly in class', () => {
                const input = 'class A { readonly x: number = 1; }';
                const expected = 'class A {          x         = 1; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip private readonly', () => {
                const input = 'class A { private readonly x: number = 1; }';
                const expected = 'class A {                  x         = 1; }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Contextual Keywords as Method Names with Generics', () => {

            it('should strip get method generic parameter', () => {
                // 'get' is a keyword but can be used as method name
                const input = 'class A { get<T>(key: string): T { return null; } }';
                const expected = 'class A { get   (key        )    { return null; } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip set method generic parameter', () => {
                const input = 'class A { set<T>(key: string, value: T): void { } }';
                const expected = 'class A { set   (key        , value   )       { } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type method generic parameter', () => {
                // 'type' as method name
                const input = 'class A { type<T>(value: T): string { return ""; } }';
                const expected = 'class A { type   (value   )         { return ""; } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip async method generic parameter', () => {
                const input = 'class A { async fetch<T>(url: string): Promise<T> { } }';
                const expected = 'class A { async fetch   (url        )             { } }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Contextual Keywords as Function Names', () => {

            it('should preserve satisfies as function name', () => {
                // 'satisfies' is a contextual keyword but can be used as function name
                const input = 'function satisfies(a, b) { return a === b; }';
                const expected = 'function satisfies(a, b) { return a === b; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve satisfies as function name with types', () => {
                const input = 'function satisfies(a: number, b: number): boolean { return a === b; }';
                const expected = 'function satisfies(a        , b        )          { return a === b; }';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Contextual Keywords in Object Binding Pattern', () => {

            it('should preserve get in object destructuring parameter', () => {
                const input = 'function f({ get }) {}';
                const expected = 'function f({ get }) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve set in object destructuring parameter', () => {
                const input = 'function f({ set }) {}';
                const expected = 'function f({ set }) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve multiple contextual keywords in destructuring', () => {
                const input = 'function f({ get, set }) {}';
                const expected = 'function f({ get, set }) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve mixed identifiers and contextual keywords', () => {
                const input = 'function f({ a, get, b }) {}';
                const expected = 'function f({ a, get, b }) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve contextual keywords with type annotation', () => {
                const input = 'function f({ get, set }: { get: number, set: number }) {}';
                const expected = 'function f({ get, set }                              ) {}';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Type as Identifier in Import/Export', () => {

            it('should preserve type as identifier in export', () => {
                // In JS, 'type' can be a variable name
                const input = 'export { pool, exec_pool, type };';
                const expected = 'export { pool, exec_pool, type };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve type as identifier in import', () => {
                const input = 'import { exec_pool, type } from "./db.js";';
                const expected = 'import { exec_pool, type } from "./db.js";';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve type with as clause in export', () => {
                const input = 'export { type as myType };';
                const expected = 'export { type as myType };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve type with as clause in import', () => {
                const input = 'import { type as myType } from "./mod.js";';
                const expected = 'import { type as myType } from "./mod.js";';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve a value import of type aliased to as', () => {
                const input = 'import { type as as } from "./mod.js";';
                assert.strictEqual(strip(input), input);
            });

            it('should erase a type-only specifier named as', () => {
                // `import { type as }` is a type-only specifier for the export
                // named `as`, not a value import of `type`.
                assert.strictEqual(
                    strip('import { type as } from "./mod.js";'),
                    'import {' + ' '.repeat(9) + '} from "./mod.js";');
            });

            it('should erase a type-only specifier named as with an alias', () => {
                // `type as as X`: the modifier, then `as` imported as `X`.
                assert.strictEqual(
                    strip('import { type as as X } from "./mod.js";'),
                    'import {' + ' '.repeat(14) + '} from "./mod.js";');
            });

            it('should erase a type-only specifier whose local name is as', () => {
                assert.strictEqual(
                    strip('import { type as as as } from "./mod.js";'),
                    'import {' + ' '.repeat(15) + '} from "./mod.js";');
            });

            it('should preserve a value export of type aliased to as', () => {
                const input = 'export { type as as };';
                assert.strictEqual(strip(input), input);
            });

            it('should erase a type-only export specifier named as', () => {
                assert.strictEqual(strip('export { type as };'),
                    'export {' + ' '.repeat(9) + '};');
            });

            it('should erase a type-only export specifier whose local name is as', () => {
                assert.strictEqual(strip('export { type as as as };'),
                    'export {' + ' '.repeat(15) + '};');
            });

            it('should strip TypeScript type modifier in export', () => {
                // TypeScript: export { type X } means type-only export
                const input = 'export { type User, getData };';
                const expected = 'export {            getData };';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip TypeScript type modifier in import', () => {
                const input = 'import { type User, getData } from "./mod";';
                const expected = 'import {            getData } from "./mod";';
                assert.strictEqual(strip(input), expected);
            });

            it('should keep an import whose specifiers are all inline types', () => {
                // `import { type User } from './mod'` is still a value import: the
                // module is resolved and evaluated even though every binding it
                // brings in is a type. Only a statement-level `import type` makes
                // the declaration as a whole erasable. amaro and ts-blank-space
                // both keep the statement here.
                const input = 'import { type User } from "./mod";';
                const expected = 'import {           } from "./mod";';
                assert.strictEqual(strip(input), expected);
            });

            it('should keep an import that is an empty binding list', () => {
                const input = 'import {} from "./mod";';
                assert.strictEqual(strip(input), input);
            });

            it('should keep a default import alongside type-only specifiers', () => {
                // The default binding is a value; erasing it would delete a real
                // import and leave the name undefined.
                const input = 'import Foo, { type Bar } from "./mod";';
                const expected = 'import Foo, {          } from "./mod";';
                assert.strictEqual(strip(input), expected);
            });

            it('should still erase a statement-level import type', () => {
                const input = 'import type { User } from "./mod";';
                assert.strictEqual(strip(input), ' '.repeat(input.length));
            });

            it('should keep an export whose specifiers are all inline types', () => {
                // `export {}` and `export { type X }` are what mark the file as a
                // module, so erasing them would change the meaning of every
                // top-level `var` and of `this`.
                const input = 'export { type User };';
                const expected = 'export {           };';
                assert.strictEqual(strip(input), expected);
            });

            it('should keep an empty export', () => {
                const input = 'export {};';
                assert.strictEqual(strip(input), input);
            });

            it('should keep a re-export whose specifiers are all inline types', () => {
                const input = 'export { type User } from "./mod";';
                const expected = 'export {           } from "./mod";';
                assert.strictEqual(strip(input), expected);
            });

            it('should handle mixed type identifiers and type modifiers', () => {
                // 'type' alone is identifier, 'type X' is modifier
                const input = 'export { type, type User };';
                const expected = 'export { type,           };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve type as default import name', () => {
                // import type from './type.js' - 'type' is the default import name
                const input = "import type from './type.js';";
                const expected = "import type from './type.js';";
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve type as default import with named imports', () => {
                // import type, { foo } from './mod.js'
                const input = "import type, { foo } from './mod.js';";
                const expected = "import type, { foo } from './mod.js';";
                assert.strictEqual(strip(input), expected);
            });

            it('should strip TypeScript import type (not default import)', () => {
                // import type X from '...' - TS type import
                const input = "import type X from './types';";
                const expected = "                             ";
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Shebang Preservation', () => {

            it('should preserve shebang at start of file', () => {
                const input = "#!/usr/bin/env node\nconsole.log(1);";
                const expected = "#!/usr/bin/env node\nconsole.log(1);";
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve shebang with TypeScript code', () => {
                const input = "#!/usr/bin/env ts-node\nconst x: number = 1;";
                const expected = "#!/usr/bin/env ts-node\nconst x         = 1;";
                assert.strictEqual(strip(input), expected);
            });

            it('should handle shebang with U+2028 line separator', () => {
                const input = "#!/usr/bin/env ts-node\u2028const x: number = 1;";
                const expected = "#!/usr/bin/env ts-node\u2028const x         = 1;";
                assert.strictEqual(strip(input), expected);
            });

            it('should handle shebang with U+2029 paragraph separator', () => {
                const input = "#!/usr/bin/env ts-node\u2029const x: number = 1;";
                const expected = "#!/usr/bin/env ts-node\u2029const x         = 1;";
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('Contextual Keywords as Parameter Names', () => {

            it('should preserve override as parameter name', () => {
                const input = 'function simple(node, visitors, baseVisitor, state, override) {}';
                const expected = 'function simple(node, visitors, baseVisitor, state, override) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve readonly as parameter name', () => {
                const input = 'function test(readonly) { return readonly; }';
                const expected = 'function test(readonly) { return readonly; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve public as parameter name', () => {
                const input = 'const fn = (public) => public + 1;';
                const expected = 'const fn = (public) => public + 1;';
                assert.strictEqual(strip(input), expected);
            });

            // Parameter properties are lowered (see Parameter Property Lowering)
            itDiff('should lower public as constructor parameter modifier',
                'class A { constructor(public name: string) {} }',
                'class A { constructor(       name        ) {this.name=name;} }',
                null);

            itDiff('should lower override as constructor parameter modifier',
                'class A { constructor(override name: string) {} }',
                'class A { constructor(         name        ) {this.name=name;} }',
                null);

        });

        describe('Export Interface and Type Complete Erasure', () => {

            it('should erase export interface completely', () => {
                assert.strictEqual(strip('export interface User { name: string; }'), '                                       ');
            });

            it('should erase export type alias completely', () => {
                assert.strictEqual(strip('export type ID = string | number;'), '                                 ');
            });

            it('should erase export interface with generics completely', () => {
                assert.strictEqual(strip('export interface List<T> { items: T[]; }'), '                                        ');
            });

        });

        describe('Object Literal vs Type Annotation Disambiguation', () => {

            it('should preserve object property with identifier value', () => {
                // { key: value } is object literal, not type annotation
                const input = 'const obj = { name: userName, age: userAge };';
                const expected = 'const obj = { name: userName, age: userAge };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object property with string value', () => {
                const input = 'const style = { display: "flex", color: "red" };';
                const expected = 'const style = { display: "flex", color: "red" };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object property with number value', () => {
                const input = 'const config = { timeout: 1000, retries: 3 };';
                const expected = 'const config = { timeout: 1000, retries: 3 };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve nested object literal', () => {
                const input = 'const obj = { outer: { inner: value } };';
                const expected = 'const obj = { outer: { inner: value } };';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type annotation in function parameter but preserve object in body', () => {
                const input = 'function f(x: number) { return { result: x }; }';
                const expected = 'function f(x        ) { return { result: x }; }';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function return type in object property value', () => {
                // onActivate: (): void => { ... } - the `: void` should be stripped
                const input = 'const obj = { onClick: (): void => { doSomething(); } };';
                const expected = 'const obj = { onClick: ()       => { doSomething(); } };';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function with params return type in object property value', () => {
                const input = 'const obj = { handler: (e: Event): void => { process(e); } };';
                const expected = 'const obj = { handler: (e       )       => { process(e); } };';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function return type in nested callback object literal', () => {
                // Real world case: object literal inside map callback
                // The outer paren depth > 0 due to map(), but the inner object property should still work
                const input = 'items.map(x => { return { onActivate: (): void => { run(); } }; });';
                const expected = 'items.map(x => { return { onActivate: ()       => { run(); } }; });';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve multiple object properties with member access in callback', () => {
                // Regression test: multiple properties with dot notation values should not be erased
                const input = 'items.map(x => { return { title: childItem.title, name: childItem.name }; });';
                const expected = 'items.map(x => { return { title: childItem.title, name: childItem.name }; });';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip arrow function return type in deeply nested object literal', () => {
                // Bug: two levels of object nesting, inner arrow function return type not stripped
                // Single level works: { b: () => { return { f: (): void => {} }; } }
                // Double level fails: { a: { b: () => { return { f: (): void => {} }; } } }
                const input = '{ a: { b: () => { return { f: (): void => {} }; } } }';
                const expected = '{ a: { b: () => { return { f: ()       => {} }; } } }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve shorthand arrow function parameter in object literal', () => {
                // Bug: { fn: x => x + 1 } - the `: x` was being stripped as type annotation
                // but this is actually shorthand arrow function: fn: (x) => x + 1
                const input = 'const obj = { fn: x => x + 1 };';
                const expected = 'const obj = { fn: x => x + 1 };';
                assert.strictEqual(strip(input), expected);
            });

            itDiff('should preserve shorthand arrow function in return object literal',
                // Real world case from TypeScript source
                // amaro doesn't allow return statement outside function
                'return { hasResult: path => check(path) };',
                'return { hasResult: path => check(path) };', // fibjs: preserves
                null); // amaro: throws

            it('should preserve multiple shorthand arrow functions in function call object literal', () => {
                // Bug: second arrow function parameter was being stripped
                // f({ a: x => x, b: y => y }) was becoming f({ a: x => x, b    => y })
                const input = 'f({ a: x => x, b: y => y });';
                const expected = 'f({ a: x => x, b: y => y });';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve shorthand arrow function in nested function call', () => {
                // Inside parentheses (m_parenDepth > 0) with object literal
                const input = 'doSomething({ resolve: name => doResolve(name), retry: res => res.ok });';
                const expected = 'doSomething({ resolve: name => doResolve(name), retry: res => res.ok });';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object property with simple identifier value', () => {
                // Most basic case: { key: value } should NOT be treated as type annotation
                const input = 'const obj = { foo: bar };';
                const expected = 'const obj = { foo: bar };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object property with undefined value', () => {
                // Bug: { performance: undefined } was erased to { performance            }
                const input = 'const obj = { performance: undefined };';
                const expected = 'const obj = { performance: undefined };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object destructuring assignment with renamed property', () => {
                // Bug: { helperFactory: emitHelpers } was erased incorrectly
                const input = 'const { helperFactory: emitHelpers } = context;';
                const expected = 'const { helperFactory: emitHelpers } = context;';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve object property with true/false value', () => {
                const input = 'const opts = { nonRecursive: true, enabled: false };';
                const expected = 'const opts = { nonRecursive: true, enabled: false };';
                assert.strictEqual(strip(input), expected);
            });

            itDiff('should preserve object property with member access value',
                // Bug: { dirPath: rootPath } was erased
                // amaro rejects return statement outside function
                'return { dirPath: rootPath, name: config.name };',
                'return { dirPath: rootPath, name: config.name };', // fibjs: preserves
                null); // amaro: throws

            it('should preserve object property with array value', () => {
                // Bug: { fixIds: [fixId] } was erased to { fixIds         }
                const input = 'const obj = { fixIds: [fixId], items: [] };';
                const expected = 'const obj = { fixIds: [fixId], items: [] };';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve shorthand arrow function with type keyword as parameter name', () => {
                // Bug: { fn: symbol => {...} } was erased because 'symbol' is a type keyword
                // but here it's used as a parameter name
                const input = '{\n    walkSymbol: symbol => { }\n}';
                const expected = '{\n    walkSymbol: symbol => { }\n}';
                assert.strictEqual(strip(input), expected);
            });

        });

        describe('For Loop Less-Than Operator vs Type Arguments', () => {

            it('should preserve < as comparison operator in for loop', () => {
                // Bug: `i < array.length` was incorrectly parsed as type arguments
                // because `array` looks like a type identifier
                const input = 'for (let i = 0; i < array.length; i++) { console.log(i); }';
                const expected = 'for (let i = 0; i < array.length; i++) { console.log(i); }';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve < in simple for loop', () => {
                const input = 'for (let i = 0; i < n; i++) {}';
                const expected = 'for (let i = 0; i < n; i++) {}';
                assert.strictEqual(strip(input), expected);
            });

            it('should preserve < in while loop', () => {
                const input = 'while (i < arr.length) { i++; }';
                const expected = 'while (i < arr.length) { i++; }';
                assert.strictEqual(strip(input), expected);
            });

            // amaro throws "Return statement is not allowed here" for this input
            itDiff('should preserve < comparison after identifier',
                'if (value < limit) { return true; }',
                'if (value < limit) { return true; }',  // fibjs: works
                null  // amaro: throws
            );

            it('should preserve < in conditional expression', () => {
                const input = 'const result = a < b ? a : b;';
                const expected = 'const result = a < b ? a : b;';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip actual type arguments in function call', () => {
                // Real type arguments should still be stripped
                const input = 'func<string>(arg);';
                const expected = 'func        (arg);';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip type arguments followed by open paren', () => {
                const input = 'new Map<string, number>();';
                const expected = 'new Map                ();';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip literal type arguments in function call', () => {
                // Type arguments can be literal types like numbers
                const input = 'f11<1>();';
                const expected = 'f11   ();';
                assert.strictEqual(strip(input), expected);
            });

            it('should strip complex literal type arguments', () => {
                const input = 'f<1, 2, 3, 4>();';
                const expected = 'f            ();';
                assert.strictEqual(strip(input), expected);
            });

        });

    });
});
