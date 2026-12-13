var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('node:assert');
var readline = require('node:readline');
var { Readable, PassThrough, Writable } = require('node:stream');
var { EventEmitter } = require('node:events');

// FakeInput: EventEmitter-based mock input (matches Node.js test pattern)
class FakeInput extends EventEmitter {
    resume() { }
    pause() { }
    write() { }
    end() { }
}

// Helper: create a Readable from string
function createInput(str) {
    const r = new Readable({
        read() {
            this.push(str);
            this.push(null);
        }
    });
    return r;
}

// Helper: create a Writable that collects output
function createOutput() {
    const chunks = [];
    const w = new Writable({
        write(chunk, encoding, cb) {
            chunks.push(chunk.toString());
            cb();
        }
    });
    w.getOutput = () => chunks.join('');
    return w;
}

// TestWritable: collects written data as string
class TestWritable extends Writable {
    constructor() {
        super();
        this.data = '';
    }
    _write(chunk, encoding, callback) {
        this.data += chunk.toString();
        callback();
    }
}

// Helper: create interface with FakeInput
function getInterface(options) {
    const fi = new FakeInput();
    const rli = new readline.Interface({
        input: fi,
        output: fi,
        ...options,
    });
    return [rli, fi];
}

// Helper: collect lines from readline interface
function collectLines(rl) {
    return new Promise((resolve, reject) => {
        const lines = [];
        rl.on('line', (line) => lines.push(line));
        rl.on('close', () => resolve(lines));
        rl.on('error', reject);
    });
}

// =============================================================================
// Test Suite: readline.createInterface
// =============================================================================
describe('interface', () => {

    describe('createInterface', () => {
        it('should create interface with input stream', () => {
            const input = createInput('hello\n');
            const rl = readline.createInterface({ input });
            assert.ok(rl);
            rl.close();
        });

        it('should create interface with input and output', () => {
            const input = createInput('');
            const output = createOutput();
            const rl = readline.createInterface({ input, output });
            assert.ok(rl);
            rl.close();
        });

        it('should create interface with positional args (input, output)', () => {
            const input = createInput('');
            const output = createOutput();
            const rl = readline.createInterface(input, output);
            assert.ok(rl);
            rl.close();
        });

        it('should accept terminal option', () => {
            const input = createInput('');
            const rl = readline.createInterface({ input, terminal: false });
            assert.ok(rl);
            rl.close();
        });

        it('should throw if no input is provided', () => {
            assert.throws(() => {
                readline.createInterface({});
            });
        });
    });

    // =============================================================================
    // Test Suite: line event
    // =============================================================================
    describe('line event', () => {
        it('should emit lines split by LF', async () => {
            const input = createInput('line1\nline2\nline3\n');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['line1', 'line2', 'line3']);
        });

        it('should emit lines split by CRLF', async () => {
            const input = createInput('line1\r\nline2\r\nline3\r\n');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['line1', 'line2', 'line3']);
        });

        it('should emit lines split by CR', async () => {
            const input = createInput('line1\rline2\rline3\r');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['line1', 'line2', 'line3']);
        });

        it('should emit last line without trailing newline', async () => {
            const input = createInput('line1\nline2');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['line1', 'line2']);
        });

        it('should emit empty lines', async () => {
            const input = createInput('a\n\nb\n\n');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['a', '', 'b', '']);
        });

        it('should handle single line without newline', async () => {
            const input = createInput('hello');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['hello']);
        });

        it('should handle empty input', async () => {
            const input = createInput('');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, []);
        });

        it('should handle mixed line endings', async () => {
            const input = createInput('a\nb\r\nc\rd');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['a', 'b', 'c', 'd']);
        });
    });

    // =============================================================================
    // Test Suite: close event
    // =============================================================================
    describe('close event', () => {
        it('should emit close when input ends', (_, done) => {
            const input = createInput('hello\n');
            const rl = readline.createInterface({ input, terminal: false });
            rl.on('close', () => {
                done();
            });
        });

        it('should emit close when rl.close() is called', (_, done) => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            rl.on('close', () => {
                done();
            });
            rl.close();
        });

        it('should emit close only once even if called multiple times', async () => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            let closeCount = 0;
            rl.on('close', () => {
                closeCount++;
            });
            rl.close();
            rl.close();
            // Wait a bit for events to process
            await new Promise(resolve => setTimeout(resolve, 50));
            assert.strictEqual(closeCount, 1);
        });

        it('should stop reading lines after close', async () => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            const lines = [];
            rl.on('line', (line) => lines.push(line));

            input.write('line1\n');
            await new Promise(resolve => setTimeout(resolve, 50));
            rl.close();
            input.write('line2\n');
            await new Promise(resolve => setTimeout(resolve, 50));

            assert.deepStrictEqual(lines, ['line1']);
        });
    });

    // =============================================================================
    // Test Suite: rl.prompt() and rl.setPrompt()
    // =============================================================================
    describe('rl.prompt() and rl.setPrompt()', () => {
        it('should write prompt to output', async () => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.createInterface({
                input,
                output,
                prompt: '> ',
                terminal: false
            });

            rl.prompt();
            await new Promise(resolve => setTimeout(resolve, 50));
            rl.close();

            assert.ok(output.getOutput().includes('> '));
        });

        it('should use default prompt if not specified', async () => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.createInterface({
                input,
                output,
                terminal: false
            });

            rl.prompt();
            await new Promise(resolve => setTimeout(resolve, 50));
            rl.close();

            assert.ok(output.getOutput().includes('> '));
        });

        it('should change the prompt', async () => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.createInterface({
                input,
                output,
                terminal: false
            });

            rl.setPrompt('>> ');
            rl.prompt();
            await new Promise(resolve => setTimeout(resolve, 50));
            rl.close();

            assert.ok(output.getOutput().includes('>> '));
        });
    });

    // =============================================================================
    // Test Suite: rl.question() and rl.write()
    // =============================================================================
    describe('rl.question() and rl.write()', () => {
        it('should simulate user input', async () => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            const lines = [];
            rl.on('line', (line) => lines.push(line));

            rl.write('hello\n');
            await new Promise(resolve => setTimeout(resolve, 50));
            rl.close();

            assert.deepStrictEqual(lines, ['hello']);
        });
        it('should ask a question and get answer via callback', (_, done) => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.createInterface({
                input,
                output,
                terminal: false
            });

            rl.question('What is your name? ', (answer) => {
                assert.strictEqual(answer, 'Alice');
                rl.close();
                done();
            });

            input.write('Alice\n');
        });

        it('should write question text to output', async () => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.createInterface({
                input,
                output,
                terminal: false
            });

            rl.question('Enter value: ', () => {
                rl.close();
            });

            await new Promise(resolve => setTimeout(resolve, 50));
            assert.ok(output.getOutput().includes('Enter value: '));
            input.write('test\n');
            await new Promise(resolve => setTimeout(resolve, 50));
        });
    });

    // =============================================================================
    // Test Suite: rl.pause() and rl.resume()
    // =============================================================================
    describe('pause and resume', () => {
        it('should emit pause event', (_, done) => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            rl.on('pause', () => {
                rl.close();
                done();
            });
            rl.pause();
        });

        it('should emit resume event', (_, done) => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            rl.on('resume', () => {
                rl.close();
                done();
            });
            rl.pause();
            rl.resume();
        });
    });

    // =============================================================================
    // Test Suite: rl[Symbol.asyncIterator]
    // =============================================================================
    describe('async iterator', () => {
        it('should iterate over lines with for-await-of', async () => {
            const input = createInput('foo\nbar\nbaz\n');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = [];
            for await (const line of rl) {
                lines.push(line);
            }
            assert.deepStrictEqual(lines, ['foo', 'bar', 'baz']);
        });

        it('should handle lines without trailing newline', async () => {
            const input = createInput('alpha\nbeta');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = [];
            for await (const line of rl) {
                lines.push(line);
            }
            assert.deepStrictEqual(lines, ['alpha', 'beta']);
        });

        it('should handle empty input', async () => {
            const input = createInput('');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = [];
            for await (const line of rl) {
                lines.push(line);
            }
            assert.deepStrictEqual(lines, []);
        });
    });

    // =============================================================================
    // Test Suite: history
    // =============================================================================
    describe('history', () => {
        it('should respect historySize option', () => {
            const input = new PassThrough();
            const rl = readline.createInterface({
                input,
                terminal: false,
                historySize: 5
            });
            assert.ok(rl);
            rl.close();
        });

        it('should accept historySize of 0', () => {
            const input = new PassThrough();
            const rl = readline.createInterface({
                input,
                terminal: false,
                historySize: 0
            });
            assert.ok(rl);
            rl.close();
        });
    });

    // =============================================================================
    // Test Suite: Streaming input (chunked data)
    // =============================================================================
    describe('streaming chunked input', () => {
        it('should handle data arriving in chunks', async () => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            const linePromise = collectLines(rl);

            input.write('hel');
            input.write('lo\nwor');
            input.write('ld\n');
            input.end();

            const lines = await linePromise;
            assert.deepStrictEqual(lines, ['hello', 'world']);
        });

        it('should handle line split across chunks', async () => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: false });
            const linePromise = collectLines(rl);

            input.write('abc');
            await new Promise(resolve => setTimeout(resolve, 10));
            input.write('def\n');
            await new Promise(resolve => setTimeout(resolve, 10));
            input.write('ghi\n');
            input.end();

            const lines = await linePromise;
            assert.deepStrictEqual(lines, ['abcdef', 'ghi']);
        });
    });

    // =============================================================================
    // Test Suite: Large input
    // =============================================================================
    describe('large input', () => {
        it('should handle many lines', async () => {
            const count = 1000;
            const data = Array.from({ length: count }, (_, i) => `line${i}`).join('\n') + '\n';
            const input = createInput(data);
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.strictEqual(lines.length, count);
            assert.strictEqual(lines[0], 'line0');
            assert.strictEqual(lines[count - 1], `line${count - 1}`);
        });

        it('should handle long lines', async () => {
            const longLine = 'x'.repeat(10000);
            const input = createInput(longLine + '\n');
            const rl = readline.createInterface({ input, terminal: false });
            const lines = await collectLines(rl);
            assert.strictEqual(lines.length, 1);
            assert.strictEqual(lines[0].length, 10000);
        });
    });

    // =============================================================================
    // Test Suite: readline.promises
    // =============================================================================
    describe('readline.promises', () => {
        it('should have createInterface', () => {
            assert.strictEqual(typeof readline.promises.createInterface, 'function');
        });

        it('should create interface via promises API', () => {
            const input = createInput('test\n');
            const rl = readline.promises.createInterface({ input, terminal: false });
            assert.ok(rl);
            rl.close();
        });

        it('should iterate lines via promises interface', async () => {
            const input = createInput('p1\np2\np3\n');
            const rl = readline.promises.createInterface({ input, terminal: false });
            const lines = [];
            for await (const line of rl) {
                lines.push(line);
            }
            assert.deepStrictEqual(lines, ['p1', 'p2', 'p3']);
        });

        it('rl.question should return a promise', async () => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.promises.createInterface({
                input,
                output,
                terminal: false
            });

            const questionPromise = rl.question('Name? ');
            input.write('Bob\n');
            const answer = await questionPromise;
            assert.strictEqual(answer, 'Bob');
            rl.close();
        });
    });

    // =============================================================================
    // Test Suite: readline module exports
    // =============================================================================
    describe('module exports', () => {
        it('should export createInterface', () => {
            assert.strictEqual(typeof readline.createInterface, 'function');
        });

        it('should export Interface constructor', () => {
            assert.strictEqual(typeof readline.Interface, 'function');
        });

        it('should export clearLine', () => {
            assert.strictEqual(typeof readline.clearLine, 'function');
        });

        it('should export clearScreenDown', () => {
            assert.strictEqual(typeof readline.clearScreenDown, 'function');
        });

        it('should export cursorTo', () => {
            assert.strictEqual(typeof readline.cursorTo, 'function');
        });

        it('should export moveCursor', () => {
            assert.strictEqual(typeof readline.moveCursor, 'function');
        });

        it('should export emitKeypressEvents', () => {
            assert.strictEqual(typeof readline.emitKeypressEvents, 'function');
        });

        it('should export promises', () => {
            assert.ok(readline.promises);
            assert.strictEqual(typeof readline.promises.createInterface, 'function');
        });
    });

    // =============================================================================
    // Test Suite: clearLine
    // =============================================================================
    describe('clearLine', () => {
        it('should write escape sequence to clear entire line (0)', (_, done) => {
            const output = createOutput();
            readline.clearLine(output, 0, () => {
                const out = output.getOutput();
                assert.ok(out.includes('\x1b[2K'));
                done();
            });
        });

        it('should write escape sequence to clear to left (-1)', (_, done) => {
            const output = createOutput();
            readline.clearLine(output, -1, () => {
                const out = output.getOutput();
                assert.ok(out.includes('\x1b[1K'));
                done();
            });
        });

        it('should write escape sequence to clear to right (1)', (_, done) => {
            const output = createOutput();
            readline.clearLine(output, 1, () => {
                const out = output.getOutput();
                assert.ok(out.includes('\x1b[0K'));
                done();
            });
        });
    });

    // =============================================================================
    // Test Suite: cursorTo, moveCursor and clearScreenDown
    // =============================================================================
    describe('cursorTo, moveCursor and clearScreenDown', () => {
        it('should move cursor to specified position', (_, done) => {
            const output = createOutput();
            readline.cursorTo(output, 10, 5, () => {
                const out = output.getOutput();
                // ESC[row;colH  (1-indexed in escape, but 0-indexed in API)
                assert.ok(out.includes('\x1b['));
                done();
            });
        });

        it('should accept only x coordinate', (_, done) => {
            const output = createOutput();
            readline.cursorTo(output, 10, () => {
                const out = output.getOutput();
                assert.ok(out.includes('\x1b['));
                done();
            });
        });

        it('should move cursor by dx, dy', (_, done) => {
            const output = createOutput();
            readline.moveCursor(output, 1, -1, () => {
                const out = output.getOutput();
                assert.ok(out.length > 0);
                done();
            });
        });

        it('should write escape sequence to clear screen down', (_, done) => {
            const output = createOutput();
            readline.clearScreenDown(output, () => {
                const out = output.getOutput();
                assert.ok(out.includes('\x1b[0J'));
                done();
            });
        });
    });

    // =============================================================================
    // Test Suite: Interface is EventEmitter
    // =============================================================================
    describe('Interface is EventEmitter', () => {
        it('should support on/emit', () => {
            const input = createInput('');
            const rl = readline.createInterface({ input, terminal: false });
            let called = false;
            rl.on('custom', () => { called = true; });
            rl.emit('custom');
            assert.strictEqual(called, true);
            rl.close();
        });

        it('should support removeListener', () => {
            const input = createInput('');
            const rl = readline.createInterface({ input, terminal: false });
            let count = 0;
            const handler = () => { count++; };
            rl.on('custom', handler);
            rl.emit('custom');
            rl.removeListener('custom', handler);
            rl.emit('custom');
            assert.strictEqual(count, 1);
            rl.close();
        });
    });

    // =============================================================================
    // Test Suite: rl.line and rl.cursor
    // =============================================================================
    describe('rl.line and rl.cursor properties', () => {
        it('should have line property', () => {
            const input = new PassThrough();
            const rl = readline.createInterface({ input, terminal: true });
            assert.strictEqual(typeof rl.line, 'string');
            rl.close();
        });

        it('should have cursor property', () => {
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.createInterface({ input, output, terminal: true });
            assert.strictEqual(typeof rl.cursor, 'number');
            rl.close();
        });
    });

    // =============================================================================
    // Test Suite: crlfDelay normalization
    // =============================================================================
    describe('crlfDelay normalization', () => {
        [undefined, 50, 0, 100.5, 5000].forEach((crlfDelay) => {
            it(`crlfDelay=${crlfDelay} should be normalized`, () => {
                const [rli] = getInterface({ crlfDelay });
                assert.strictEqual(rli.crlfDelay, Math.max(crlfDelay || 100, 100));
                rli.close();
            });
        });

        it('should handle CRLF with Infinity crlfDelay', async () => {
            const input = createInput('line1\r\nline2\r\n');
            const rl = readline.createInterface({
                input,
                terminal: false,
                crlfDelay: Infinity
            });
            const lines = await collectLines(rl);
            assert.deepStrictEqual(lines, ['line1', 'line2']);
        });
    });

    // =============================================================================
    // Test Suite: constructor validation
    // =============================================================================
    describe('constructor validation', () => {
        it('should throw if completer is not function or undefined', () => {
            const input = new FakeInput();
            ['not an array', 123, {}, true, null].forEach((invalid) => {
                assert.throws(() => {
                    readline.createInterface({ input, completer: invalid });
                }, { code: 'ERR_INVALID_ARG_VALUE' });
            });
        });

        it('should throw if historySize is negative', () => {
            const input = new FakeInput();
            [-1, NaN].forEach((historySize) => {
                assert.throws(() => {
                    readline.createInterface({ input, historySize });
                }, { code: 'ERR_OUT_OF_RANGE' });
            });
        });

        it('should throw if historySize is not a number', () => {
            const input = new FakeInput();
            ['not a number', {}, true, null].forEach((historySize) => {
                assert.throws(() => {
                    readline.createInterface({ input, historySize });
                }, { code: 'ERR_INVALID_ARG_TYPE' });
            });
        });

        it('should accept Interface called without new', () => {
            const input = new FakeInput();
            const rl = readline.Interface({ input });
            assert.ok(rl instanceof readline.Interface);
            rl.close();
        });

        it('should accept completer function', () => {
            const fi = new FakeInput();
            const rli = new readline.Interface(
                fi, fi,
                (line) => [[], line],
                true,
            );
            assert.ok(rli instanceof readline.Interface);
            rli.close();
        });
    });

    // =============================================================================
    // Test Suite: FakeInput data events (matching Node.js test style)
    // =============================================================================
    describe('FakeInput data events', () => {
        it('single char with no newline should not emit line', () => {
            const fi = new FakeInput();
            const rli = new readline.Interface(fi, {});
            let lineCalled = false;
            rli.on('line', () => { lineCalled = true; });
            fi.emit('data', 'a');
            assert.strictEqual(lineCalled, false);
            rli.close();
        });

        it('single char then newline should emit line', () => {
            const [rli, fi] = getInterface({ terminal: false });
            let called = false;
            rli.on('line', (line) => {
                called = true;
                assert.strictEqual(line, 'a');
            });
            fi.emit('data', 'a');
            assert.strictEqual(called, false);
            fi.emit('data', '\n');
            assert.strictEqual(called, true);
            rli.close();
        });

        it('multiple newlines at once', () => {
            const [rli, fi] = getInterface({ terminal: false });
            const expectedLines = ['foo', 'bar', 'baz'];
            const received = [];
            rli.on('line', (line) => received.push(line));
            fi.emit('data', `${expectedLines.join('\n')}\n`);
            assert.deepStrictEqual(received, expectedLines);
            rli.close();
        });

        it('multiple newlines without trailing newline', () => {
            const [rli, fi] = getInterface({ terminal: false });
            const expectedLines = ['foo', 'bar', 'baz', 'bat'];
            const received = [];
            rli.on('line', (line) => received.push(line));
            fi.emit('data', expectedLines.join('\n'));
            // Last line (bat) not emitted yet - no trailing newline
            assert.deepStrictEqual(received, expectedLines.slice(0, -1));
            rli.close();
        });

        it('blank line', () => {
            const [rli, fi] = getInterface({ terminal: false });
            let lineValue = null;
            rli.on('line', (line) => { lineValue = line; });
            fi.emit('data', '\n');
            assert.strictEqual(lineValue, '');
            rli.close();
        });

        it('end event triggers close and emits last line', () => {
            const [rli, fi] = getInterface({ terminal: false });
            const expectedLines = ['foo', 'bar', 'baz', ''];
            const received = [];
            rli.on('line', (line) => received.push(line));
            let closeCalled = false;
            rli.on('close', () => { closeCalled = true; });
            fi.emit('data', expectedLines.join('\n'));
            fi.emit('end');
            assert.strictEqual(closeCalled, true);
            rli.close();
        });
    });

    // =============================================================================
    // Test Suite: multi-byte UTF-8 characters
    // =============================================================================
    describe('multi-byte UTF-8', () => {
        it('should handle multi-byte utf8 char sent over multiple writes', () => {
            const buf = Buffer.from('☮', 'utf8');
            const [rli, fi] = getInterface({ terminal: false });
            let callCount = 0;
            rli.on('line', (line) => {
                callCount++;
                assert.strictEqual(line, buf.toString('utf8'));
            });
            for (const byte of buf) {
                fi.emit('data', Buffer.from([byte]));
            }
            assert.strictEqual(callCount, 0);
            fi.emit('data', '\n');
            assert.strictEqual(callCount, 1);
            rli.close();
        });

        it('should handle unicode lines via async iterator', async () => {
            const content = 'line 1\nline 2 南越国是前203年至前111年存在于岭南地区的一个国家\nline 3\ntrailing';
            const input = createInput(content);
            const rl = readline.createInterface({ input, crlfDelay: Infinity });
            const lines = [];
            for await (const line of rl) {
                lines.push(line);
            }
            const expected = content.split('\n');
            assert.deepStrictEqual(lines, expected);
        });
    });

    // =============================================================================
    // Test Suite: crlfDelay behavior with split \r\n
    // =============================================================================
    describe('crlfDelay split across writes', () => {
        it('\\r\\n split across writes should emit one line with crlfDelay=Infinity', () => {
            const [rli, fi] = getInterface({ terminal: false, crlfDelay: Infinity });
            const expectedLines = ['foo', 'bar', 'baz', 'bat'];
            let callCount = 0;
            rli.on('line', (line) => {
                assert.strictEqual(line, expectedLines[callCount]);
                callCount++;
            });
            expectedLines.forEach((line) => {
                fi.emit('data', `${line}\r`);
                fi.emit('data', '\n');
            });
            assert.strictEqual(callCount, expectedLines.length);
            rli.close();
        });

        it('\\r\\n should emit one line event, not two (crlfDelay=Infinity)', () => {
            const [rli, fi] = getInterface({ terminal: false, crlfDelay: Infinity });
            const expectedLines = ['foo', 'bar', 'baz'];
            const received = [];
            rli.on('line', (line) => received.push(line));
            fi.emit('data', expectedLines.join('\r\n') + '\r\n');
            assert.deepStrictEqual(received, expectedLines);
            rli.close();
        });

        it('carriage return between chunks should not produce extra CR', async () => {
            const input = new PassThrough();
            // Write data before iterating - PassThrough buffers it
            input.write('a\nb');
            input.write('\r\n');
            input.end();

            const rl = readline.createInterface({ input, crlfDelay: Infinity });
            let carriageReturns = 0;
            const lines = [];

            for await (const line of rl) {
                lines.push(line);
                if (line.includes('\r')) carriageReturns++;
            }
            assert.strictEqual(carriageReturns, 0);
            assert.deepStrictEqual(lines, ['a', 'b']);
        });
    });

});
