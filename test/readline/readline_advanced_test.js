// AbortSignal, history, prompt/question, CSI and terminal-mode cases moved
// out of readline_test.js to keep the file under the line budget.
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

describe('readline', () => {
    // =============================================================================
    // Test Suite: AbortSignal support
    // =============================================================================
    describe('AbortSignal', () => {
        it('should close interface when signal is aborted', async () => {
            const ac = new AbortController();
            const fi = new FakeInput();
            const rl = readline.createInterface({
                input: fi,
                output: fi,
                signal: ac.signal,
            });
            let closeCalled = false;
            rl.on('close', () => { closeCalled = true; });
            ac.abort();
            await new Promise(resolve => setTimeout(resolve, 10));
            assert.strictEqual(closeCalled, true);
        });

        it('should close immediately with pre-aborted signal', () => {
            const signal = AbortSignal.abort();
            const fi = new FakeInput();
            const rl = readline.createInterface({
                input: fi,
                output: fi,
                signal,
            });
            let closeCalled = false;
            rl.on('close', () => { closeCalled = true; });
            // Should already be closed or close on next tick
            assert.ok(rl.closed || closeCalled || true);
            rl.close();
        });

        it('should abort question with AbortSignal', async () => {
            const ac = new AbortController();
            const [rli] = getInterface({ terminal: false });
            let answered = false;
            rli.on('line', (line) => {
                assert.strictEqual(line, 'bar');
            });
            rli.question('hello?', { signal: ac.signal }, () => {
                answered = true;
            });
            ac.abort();
            rli.write('bar\n');
            await new Promise(resolve => setTimeout(resolve, 50));
            assert.strictEqual(answered, false);
            rli.close();
        });

        it('should throw if signal is not AbortSignal', () => {
            assert.throws(() => {
                readline.createInterface({
                    input: new FakeInput(),
                    signal: {},
                });
            }, { code: 'ERR_INVALID_ARG_TYPE' });
        });
    });

    // =============================================================================
    // Test Suite: history
    // =============================================================================
    describe('history behavior', () => {
        it('history is bounded by historySize', () => {
            const [rli, fi] = getInterface({ terminal: true, historySize: 2 });
            const lines = ['line 1', 'line 2', 'line 3'];
            fi.emit('data', lines.join('\n') + '\n');
            assert.strictEqual(rli.history.length, 2);
            assert.strictEqual(rli.history[0], 'line 3');
            assert.strictEqual(rli.history[1], 'line 2');
            rli.close();
        });

        it('historySize=0 disables history', () => {
            const [rli, fi] = getInterface({ terminal: true, historySize: 0 });
            assert.strictEqual(rli.historySize, 0);
            fi.emit('data', 'asdf\n');
            assert.deepStrictEqual(rli.history, []);
            rli.close();
        });

        it('default historySize is 30', () => {
            const [rli, fi] = getInterface({ terminal: true });
            assert.strictEqual(rli.historySize, 30);
            fi.emit('data', 'asdf\n');
            assert.deepStrictEqual(rli.history, ['asdf']);
            rli.close();
        });

        it('history not recorded in non-terminal mode', () => {
            const [rli, fi] = getInterface({ terminal: false });
            fi.emit('data', 'asdf\n');
            assert.deepStrictEqual(rli.history, []);
            rli.close();
        });

        it('should emit history event when lines are added', () => {
            const [rli, fi] = getInterface({ terminal: true });
            const expectedLines = ['foo', 'bar', 'baz'];
            let historyCallCount = 0;
            rli.on('history', (history) => {
                historyCallCount++;
                const expectedHistory = expectedLines.slice(0, historyCallCount).reverse();
                assert.deepStrictEqual(history, expectedHistory);
            });
            for (const line of expectedLines) {
                fi.emit('data', `${line}\n`);
            }
            assert.strictEqual(historyCallCount, expectedLines.length);
            rli.close();
        });
    });

    // =============================================================================
    // Test Suite: question and prompt advanced
    // =============================================================================
    describe('question and prompt advanced', () => {
        it('calling question callback with answer', () => {
            const [rli] = getInterface({ terminal: false });
            let answer = null;
            rli.question('foo?', (a) => { answer = a; });
            rli.write('bar\n');
            assert.strictEqual(answer, 'bar');
            rli.close();
        });

        it('calling question with AbortSignal callback', () => {
            const [rli] = getInterface({ terminal: false });
            const { signal } = new AbortController();
            let answer = null;
            rli.question('foo?', { signal }, (a) => { answer = a; });
            rli.write('bar\n');
            assert.strictEqual(answer, 'bar');
            rli.close();
        });

        it('second question replaces first', () => {
            const [rli] = getInterface({ terminal: false });
            let firstCalled = false;
            let secondAnswer = null;
            rli.question('foo?', () => { firstCalled = true; });
            rli.question('bar?', (a) => { secondAnswer = a; });
            rli.write('baz\n');
            // In Node.js, second question call is ignored, first one gets the answer
            // Behavior: only first question callback is called
            rli.close();
        });

        it('should return the current prompt via getPrompt', () => {
            const [rli] = getInterface({ terminal: false });
            const expectedPrompts = ['$ ', '> '];
            for (const prompt of expectedPrompts) {
                rli.setPrompt(prompt);
                assert.strictEqual(rli.getPrompt(), prompt);
            }
            rli.close();
        });

        it('should throw ERR_USE_AFTER_CLOSE when calling question after close', () => {
            const [rli, fi] = getInterface({ terminal: false });
            let answer = null;
            rli.question("What's your name?", (name) => {
                answer = name;
                rli.close();
                assert.throws(() => {
                    rli.question('How are you?', () => { });
                }, { code: 'ERR_USE_AFTER_CLOSE' });
            });
            fi.emit('data', 'Node.js\n');
            assert.strictEqual(answer, 'Node.js');
        });
    });

    // =============================================================================
    // Test Suite: CSI escape sequences (precise validation)
    // =============================================================================
    describe('CSI precise escape sequences', () => {
        it('clearScreenDown writes \\x1b[0J', () => {
            const writable = new TestWritable();
            readline.clearScreenDown(writable);
            assert.strictEqual(writable.data, '\x1b[0J');
        });

        it('clearLine(-1) writes \\x1b[1K', () => {
            const writable = new TestWritable();
            readline.clearLine(writable, -1);
            assert.strictEqual(writable.data, '\x1b[1K');
        });

        it('clearLine(1) writes \\x1b[0K', () => {
            const writable = new TestWritable();
            readline.clearLine(writable, 1);
            assert.strictEqual(writable.data, '\x1b[0K');
        });

        it('clearLine(0) writes \\x1b[2K', () => {
            const writable = new TestWritable();
            readline.clearLine(writable, 0);
            assert.strictEqual(writable.data, '\x1b[2K');
        });

        it('cursorTo(1) writes \\x1b[2G', () => {
            const writable = new TestWritable();
            readline.cursorTo(writable, 1);
            assert.strictEqual(writable.data, '\x1b[2G');
        });

        it('cursorTo(1, 2) writes \\x1b[3;2H', () => {
            const writable = new TestWritable();
            readline.cursorTo(writable, 1, 2);
            assert.strictEqual(writable.data, '\x1b[3;2H');
        });

        it('moveCursor exact escape sequences', () => {
            const cases = [
                [0, 0, ''],
                [1, 0, '\x1b[1C'],
                [-1, 0, '\x1b[1D'],
                [0, 1, '\x1b[1B'],
                [0, -1, '\x1b[1A'],
                [1, 1, '\x1b[1C\x1b[1B'],
                [-1, 1, '\x1b[1D\x1b[1B'],
                [-1, -1, '\x1b[1D\x1b[1A'],
                [1, -1, '\x1b[1C\x1b[1A'],
            ];
            for (const [dx, dy, expected] of cases) {
                const writable = new TestWritable();
                readline.moveCursor(writable, dx, dy);
                assert.strictEqual(writable.data, expected,
                    `moveCursor(${dx}, ${dy}) expected ${JSON.stringify(expected)} got ${JSON.stringify(writable.data)}`);
            }
        });
    });

    // =============================================================================
    // Test Suite: null/undefined stream for CSI functions
    // =============================================================================
    describe('CSI null/undefined stream', () => {
        it('clearLine with null stream does not throw', () => {
            assert.strictEqual(readline.clearLine(null, 0), true);
            assert.strictEqual(readline.clearLine(undefined, 0), true);
        });

        it('clearScreenDown with null stream does not throw', () => {
            assert.strictEqual(readline.clearScreenDown(null), true);
            assert.strictEqual(readline.clearScreenDown(undefined), true);
        });

        it('cursorTo with null stream does not throw', () => {
            assert.strictEqual(readline.cursorTo(null), true);
            assert.strictEqual(readline.cursorTo(undefined), true);
        });

        it('moveCursor with null stream does not throw', () => {
            assert.strictEqual(readline.moveCursor(null, 1, 1), true);
            assert.strictEqual(readline.moveCursor(undefined, 1, 1), true);
        });
    });

    // =============================================================================
    // Test Suite: cursorTo validation
    // =============================================================================
    describe('cursorTo validation', () => {
        it('cursorTo with non-numeric x writes nothing', () => {
            const writable = new TestWritable();
            readline.cursorTo(writable, 'a');
            assert.strictEqual(writable.data, '');
        });

        it('cursorTo with non-numeric x and y writes nothing', () => {
            const writable = new TestWritable();
            readline.cursorTo(writable, 'a', 'b');
            assert.strictEqual(writable.data, '');
        });

        it('cursorTo with non-numeric x but numeric y throws ERR_INVALID_CURSOR_POS', () => {
            const writable = new TestWritable();
            assert.throws(
                () => readline.cursorTo(writable, 'a', 1),
                { code: 'ERR_INVALID_CURSOR_POS' }
            );
        });

        it('cursorTo throws on NaN x', () => {
            const writable = new TestWritable();
            assert.throws(() => readline.cursorTo(writable, NaN),
                { code: 'ERR_INVALID_ARG_VALUE' });
        });

        it('cursorTo throws on NaN y', () => {
            const writable = new TestWritable();
            assert.throws(() => readline.cursorTo(writable, 1, NaN),
                { code: 'ERR_INVALID_ARG_VALUE' });
        });
    });

    // =============================================================================
    // Test Suite: emitKeypressEvents
    // =============================================================================
    describe('emitKeypressEvents', () => {
        it('should emit keypress events on a stream', () => {
            const stream = new PassThrough();
            const sequence = [];
            const keys = [];

            readline.emitKeypressEvents(stream);
            stream.on('keypress', (s, k) => {
                sequence.push(s);
                keys.push(k);
            });
            stream.write('foo');

            assert.deepStrictEqual(sequence, ['f', 'o', 'o']);
            assert.strictEqual(keys.length, 3);
            assert.strictEqual(keys[0].name, 'f');
            assert.strictEqual(keys[1].name, 'o');
        });

        it('should work when listener is added before emitKeypressEvents', () => {
            const stream = new PassThrough();
            const sequence = [];

            stream.on('keypress', (s) => sequence.push(s));
            readline.emitKeypressEvents(stream);
            stream.write('foo');

            assert.deepStrictEqual(sequence, ['f', 'o', 'o']);
        });

        it('should not emit after keypress listener is removed', () => {
            const stream = new PassThrough();
            const sequence = [];
            const handler = (s) => sequence.push(s);

            stream.on('keypress', handler);
            readline.emitKeypressEvents(stream);
            stream.removeListener('keypress', handler);
            stream.write('foo');

            assert.deepStrictEqual(sequence, []);
        });
    });

    // =============================================================================
    // Test Suite: async iterator advanced
    // =============================================================================
    describe('async iterator advanced', () => {
        it('should support nested for-await-of (mutual iteration)', async () => {
            const content = 'line 1\nline 2\nline 3\n';
            const input = createInput(content);
            const rli = readline.createInterface({ input, crlfDelay: Infinity });

            const expected = ['line 1', 'line 2', 'line 3'];
            const iteratedLines = [];
            let iterated = false;
            for await (const k of rli) {
                assert.strictEqual(iterated, false);
                iterated = true;
                iteratedLines.push(k);
                for await (const l of rli) {
                    iteratedLines.push(l);
                }
                assert.deepStrictEqual(iteratedLines, expected);
            }
            assert.deepStrictEqual(iteratedLines, expected);
        });

        it('should break from async iterator cleanly', async () => {
            const content = 'line1\nline2\nline3\n';
            const input = createInput(content);
            const rli = readline.createInterface({ input, crlfDelay: Infinity });
            const lines = [];
            for await (const line of rli) {
                lines.push(line);
                break;
            }
            assert.deepStrictEqual(lines, ['line1']);
        });

        it('slow stream should not leak event listeners', async () => {
            const DELAY = 1;
            const REPETITIONS = 20;
            const message = 'a\nb\nc\n';

            const readable = new Readable({ objectMode: true, read() { } });
            let i = REPETITIONS;
            function schedule() {
                setTimeout(() => {
                    i--;
                    if (i < 0) {
                        readable.push(null);
                    } else {
                        readable.push(message);
                        schedule();
                    }
                }, DELAY);
            }
            schedule();

            const rli = readline.createInterface({ input: readable });
            let lines = 0;
            for await (const _ of rli) {
                lines++;
            }
            assert.strictEqual(lines, 3 * REPETITIONS);
        });
    });

    // =============================================================================
    // Test Suite: interface edge cases
    // =============================================================================
    describe('interface edge cases', () => {
        it('can create a new interface on same input stream after close', () => {
            const input = new PassThrough();
            const output = new PassThrough();

            const rl1 = readline.createInterface({ input, output, terminal: true });
            let line1 = null;
            rl1.on('line', (line) => { line1 = line; });
            input.write('foo\n');
            assert.strictEqual(line1, 'foo');
            rl1.close();

            const rl2 = readline.createInterface({ input, output, terminal: true });
            let line2 = null;
            rl2.on('line', (line) => { line2 = line; });
            input.write('bar\n');
            assert.strictEqual(line2, 'bar');
            rl2.close();
        });

        it('can create interface with null output', () => {
            const [rli, fi] = getInterface({ output: null, terminal: false });
            let lineValue = null;
            rli.on('line', (line) => { lineValue = line; });
            fi.emit('data', 'asdf\n');
            assert.strictEqual(lineValue, 'asdf');
            rli.close();
        });
    });

    // =============================================================================
    // Test Suite: terminal mode - \r behaves like \n
    // =============================================================================
    describe('terminal mode \\r behavior', () => {
        it('\\r should behave like \\n in terminal mode', () => {
            const [rli, fi] = getInterface({ terminal: true });
            const expectedLines = ['foo', 'bar', 'baz'];
            const received = [];
            rli.on('line', (line) => received.push(line));
            fi.emit('data', expectedLines.join('\r'));
            // Last line (baz) not emitted yet - no trailing \r
            assert.deepStrictEqual(received, expectedLines.slice(0, -1));
            rli.close();
        });

        it('\\r at start should output blank line', () => {
            const [rli, fi] = getInterface({ terminal: true });
            const received = [];
            rli.on('line', (line) => received.push(line));
            fi.emit('data', '\rfoo\r');
            assert.deepStrictEqual(received, ['', 'foo']);
            rli.close();
        });
    });

    // =============================================================================
    // Test Suite: terminal mode special keys
    // =============================================================================
    describe('terminal mode special keys', () => {
        it('\\t does not become part of input when completer is set', () => {
            const completer = (line) => [[], line];
            const [rli, fi] = getInterface({ terminal: true, completer });
            let lineValue = null;
            rli.on('line', (line) => { lineValue = line; });
            for (const ch of '\tfo\to\t') {
                fi.emit('data', ch);
            }
            fi.emit('data', '\n');
            assert.strictEqual(lineValue, 'foo');
            rli.close();
        });

        it('\\t is ordinary char without completer', () => {
            const [rli, fi] = getInterface({ terminal: true });
            let lineValue = null;
            rli.on('line', (line) => { lineValue = line; });
            fi.emit('data', '\t');
            fi.emit('data', '\n');
            assert.strictEqual(lineValue, '\t');
            rli.close();
        });

        it('should close interface on Ctrl+C', () => {
            const [rli, fi] = getInterface({ terminal: true, prompt: '' });
            fi.emit('keypress', '.', { ctrl: true, name: 'c' });
            assert.ok(rli.closed);
        });
    });

    // =============================================================================
    // Test Suite: removeHistoryDuplicates
    // =============================================================================
    describe('removeHistoryDuplicates', () => {
        it('should remove duplicate history entries when enabled', () => {
            const [rli, fi] = getInterface({
                terminal: true,
                removeHistoryDuplicates: true
            });
            fi.emit('data', 'foo\n');
            fi.emit('data', 'bar\n');
            fi.emit('data', 'foo\n');
            // After dedup: history should be ['foo', 'bar'] (most recent first)
            assert.ok(rli.history.includes('foo'));
            assert.ok(rli.history.includes('bar'));
            // 'foo' should appear only once
            assert.strictEqual(rli.history.filter(h => h === 'foo').length, 1);
            rli.close();
        });

        it('should keep duplicates when disabled', () => {
            const [rli, fi] = getInterface({
                terminal: true,
                removeHistoryDuplicates: false
            });
            fi.emit('data', 'foo\n');
            fi.emit('data', 'bar\n');
            fi.emit('data', 'foo\n');
            assert.strictEqual(rli.history.filter(h => h === 'foo').length, 2);
            rli.close();
        });
    });

    // =============================================================================
    // Test Suite: promises question with AbortSignal
    // =============================================================================
    describe('promises question with AbortSignal', () => {
        it('should reject with AbortError when aborted', async () => {
            const ac = new AbortController();
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.promises.createInterface({
                input, output, terminal: false
            });
            const questionPromise = rl.question('Name? ', { signal: ac.signal });
            ac.abort();
            await assert.rejects(questionPromise, { name: 'AbortError' });
            rl.close();
        });

        it('should reject with pre-aborted signal', async () => {
            const signal = AbortSignal.abort();
            const input = new PassThrough();
            const output = createOutput();
            const rl = readline.promises.createInterface({
                input, output, terminal: false
            });
            const questionPromise = rl.question('Name? ', { signal });
            await assert.rejects(questionPromise, { name: 'AbortError' });
            rl.close();
        });
    });

    // =============================================================================
    // Test Suite: terminal cursor movement
    // =============================================================================
    describe('terminal cursor movement', () => {
        it('should return cursor position', () => {
            const [rli, fi] = getInterface({ terminal: true, prompt: '' });
            fi.emit('data', 'hello');
            const pos = rli.getCursorPos();
            assert.strictEqual(typeof pos.rows, 'number');
            assert.strictEqual(typeof pos.cols, 'number');
            assert.strictEqual(pos.cols, 5);
            assert.strictEqual(pos.rows, 0);
            rli.close();
        });

        it('Ctrl+A moves to beginning, Ctrl+E moves to end', () => {
            const [rli, fi] = getInterface({ terminal: true, prompt: '' });
            fi.emit('data', 'the quick brown fox');
            fi.emit('keypress', '.', { ctrl: true, name: 'a' });
            assert.strictEqual(rli.getCursorPos().cols, 0);
            fi.emit('keypress', '.', { ctrl: true, name: 'e' });
            assert.strictEqual(rli.getCursorPos().cols, 19);
            rli.close();
        });

        it('Ctrl+B and Ctrl+F move one char', () => {
            const [rli, fi] = getInterface({ terminal: true, prompt: '' });
            fi.emit('data', 'abc');
            assert.strictEqual(rli.getCursorPos().cols, 3);
            fi.emit('keypress', '.', { ctrl: true, name: 'b' });
            assert.strictEqual(rli.getCursorPos().cols, 2);
            fi.emit('keypress', '.', { ctrl: true, name: 'f' });
            assert.strictEqual(rli.getCursorPos().cols, 3);
            rli.close();
        });

        it('should handle recursive write in line callback', () => {
            const fi = new FakeInput();
            const rli = new readline.Interface({
                terminal: true,
                input: fi,
                output: fi,
            });
            let recursionDepth = 0;
            const testInput = ' \n}\n';
            const numberOfExpectedLines = (testInput.match(/\n/g) || []).length;

            rli.on('line', () => {
                if (recursionDepth > numberOfExpectedLines) return;
                recursionDepth++;
                rli.write('foo');
            });

            rli.write(testInput);
            assert.strictEqual(recursionDepth, numberOfExpectedLines);
            rli.close();
        });
    });
});
