const { after, before, describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('node:url');

const workerThreads = require('worker_threads');

// Starting a child process is much slower on iOS simulators (the JIT-less build
// needs a couple of seconds just to reach main), so the fixture gets more room
// there before it is considered hung.
const CHILD_TIMEOUT = process.platform === 'ios' ? 20000 : 5000;
const {
    MessageChannel,
    MessagePort,
    Worker,
    isMainThread,
    parentPort,
    receiveMessageOnPort,
    threadId,
    workerData,
    markAsUncloneable,
    markAsUntransferable,
    isMarkedAsUntransferable
} = workerThreads;

function doneOnce(done) {
    let finished = false;

    return (err) => {
        if (finished)
            return;

        finished = true;
        done(err);
    };
}

describe('worker_threads node baseline', () => {
    let fixtureRoot;
    let echoWorkerFile;
    let replyWorkerFile;
    let throwWorkerFile;
    let cwdRoot;
    let cwdChild;
    let originalCwd;

    before(() => {
        fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-worker-threads-'));
        echoWorkerFile = path.join(fixtureRoot, 'echo-worker.js');
        replyWorkerFile = path.join(fixtureRoot, 'reply-worker.js');
        throwWorkerFile = path.join(fixtureRoot, 'throw-worker.js');
        cwdRoot = path.join(fixtureRoot, 'cwd-root');
        cwdChild = path.join(cwdRoot, 'child');
        originalCwd = process.cwd();

        fs.mkdirSync(cwdChild, { recursive: true });

        fs.writeFileSync(echoWorkerFile, [
            "const { parentPort, workerData } = require('worker_threads');",
            'parentPort.postMessage({',
            '  kind: "echo",',
            '  value: workerData.value,',
            '  hasPort: !!parentPort',
            '});'
        ].join('\n'), 'utf8');

        fs.writeFileSync(replyWorkerFile, [
            "const { parentPort, workerData } = require('worker_threads');",
            'parentPort.on("message", (message) => {',
            '  if (message && message.cmd === "close") {',
            '    parentPort.close();',
            '    return;',
            '  }',
            '  parentPort.postMessage({ kind: "reply", payload: message });',
            '});'
        ].join('\n'), 'utf8');

        fs.writeFileSync(throwWorkerFile, 'throw new Error("worker boom");\n', 'utf8');
    });

    after(() => {
        process.chdir(originalCwd);
        fs.rmSync(fixtureRoot, { recursive: true, force: true });
    });

    it('exports the expected module surface in the main thread', () => {
        assert.strictEqual(typeof Worker, 'function');
        assert.strictEqual(typeof MessagePort, 'function');
        assert.strictEqual(typeof MessageChannel, 'function');
        assert.strictEqual(typeof receiveMessageOnPort, 'function');
        assert.strictEqual(isMainThread, true);
        assert.strictEqual(parentPort, null);
        assert.strictEqual(threadId, 0);
        assert.strictEqual(workerData, null);
        assert.strictEqual(typeof workerThreads.threadId, 'number');
    });

    it('accepts an absolute worker path', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(echoWorkerFile, {
            workerData: { value: 'absolute-path' }
        });

        let messageSeen = false;

        worker.once('error', finish);
        worker.once('message', (message) => {
            try {
                assert.deepStrictEqual(message, {
                    kind: 'echo',
                    value: 'absolute-path',
                    hasPort: true
                });
                messageSeen = true;
            } catch (err) {
                finish(err);
            }
        });
        worker.once('exit', (exitCode) => {
            try {
                assert.strictEqual(messageSeen, true);
                assert.strictEqual(exitCode, 0);
                finish();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('accepts a file URL worker path', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(pathToFileURL(echoWorkerFile), {
            workerData: { value: 'file-url' }
        });

        worker.once('error', finish);
        worker.once('message', (message) => {
            try {
                assert.strictEqual(message.value, 'file-url');
                worker.once('exit', () => finish());
                worker.terminate();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('accepts ./ and ../ worker paths relative to process.cwd()', (ctx, done) => {
        // The worker paths are resolved against process.cwd(), so the test has
        // to move the process into the fixture.  Restore it as soon as the test
        // settles: a leaked cwd leaves the following tests running inside a
        // temp directory that after() deletes, and on the emulated
        // architectures a changed cwd also breaks the guest /proc/self/exe
        // resolution (process.execPath), which the child_process tests below
        // depend on.
        const finish = doneOnce((err) => {
            process.chdir(originalCwd);
            done(err);
        });

        process.chdir(cwdRoot);
        const workerFromDot = new Worker('./../echo-worker.js', {
            workerData: { value: 'dot-path' }
        });

        workerFromDot.once('error', finish);
        workerFromDot.once('message', (dotMessage) => {
            try {
                assert.strictEqual(dotMessage.value, 'dot-path');
                workerFromDot.once('exit', () => {
                    process.chdir(cwdChild);

                    const workerFromDotDot = new Worker('.././../reply-worker.js', {
                        workerData: { value: 'dotdot-path' }
                    });

                    workerFromDotDot.once('error', finish);
                    workerFromDotDot.once('online', () => {
                        try {
                            workerFromDotDot.once('exit', () => finish());
                            workerFromDotDot.terminate();
                        } catch (err) {
                            finish(err);
                        }
                    });
                });
                workerFromDot.terminate();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('rejects bare relative paths', () => {
        assert.throws(() => {
            new Worker('echo-worker.js');
        }, {
            name: 'TypeError',
            code: 'ERR_WORKER_PATH'
        });
    });

    it('supports eval workers', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort, workerData } = require('worker_threads');",
            'parentPort.postMessage(workerData.value);'
        ].join('\n'), {
            eval: true,
            workerData: { value: 'eval-ok' }
        });

        worker.once('error', finish);
        worker.once('message', (message) => {
            try {
                assert.strictEqual(message, 'eval-ok');
                worker.once('exit', () => finish());
                worker.terminate();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('keeps parentPort alive across multiple messages', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'parentPort.postMessage({ step: "ready" });',
            'parentPort.on("message", (message) => {',
            '  if (message.cmd === "step1") {',
            '    parentPort.postMessage({ step: "step1" });',
            '    return;',
            '  }',
            '  if (message.cmd === "step2") {',
            '    parentPort.postMessage({ step: "step2" });',
            '    parentPort.close();',
            '  }',
            '});'
        ].join('\n'), {
            eval: true
        });

        const steps = [];

        worker.once('error', finish);
        worker.on('message', (message) => {
            try {
                steps.push(message.step);

                if (message.step === 'ready') {
                    worker.postMessage({ cmd: 'step1' });
                    return;
                }

                if (message.step === 'step1') {
                    setTimeout(() => worker.postMessage({ cmd: 'step2' }), 10);
                    return;
                }

                if (message.step === 'step2')
                    return;
            } catch (err) {
                finish(err);
            }
        });
        worker.once('exit', (exitCode) => {
            try {
                assert.deepStrictEqual(steps, ['ready', 'step1', 'step2']);
                assert.strictEqual(exitCode, 0);
                finish();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('exposes a stable logical threadId for each worker isolate', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort, threadId } = require('worker_threads');",
            'parentPort.postMessage({ threadId });'
        ].join('\n'), {
            eval: true
        });

        worker.once('error', finish);
        worker.once('message', (message) => {
            try {
                assert.strictEqual(typeof worker.threadId, 'number');
                assert.ok(worker.threadId > 0);
                assert.deepStrictEqual(message, { threadId: worker.threadId });
                worker.once('exit', () => finish());
                worker.terminate();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('emits online before exit for a normal worker lifecycle', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(replyWorkerFile, {
            workerData: { phase: 'lifecycle' }
        });

        let onlineSeen = false;

        worker.once('error', finish);
        worker.once('online', () => {
            onlineSeen = true;
            try {
                assert.strictEqual(onlineSeen, true);
                worker.once('exit', (exitCode) => {
                    try {
                        assert.strictEqual(exitCode, 1);
                        finish();
                    } catch (err) {
                        finish(err);
                    }
                });
                worker.terminate();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('quiesces active interval callbacks after terminate', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'let tick = 0;',
            'setInterval(() => {',
            '  tick++;',
            '  parentPort.postMessage({ tick });',
            '}, 20);'
        ].join('\n'), {
            eval: true
        });

        let ticksBeforeTerminate = 0;
        let ticksAfterTerminate = 0;
        let terminated = false;

        worker.once('error', finish);
        worker.on('message', (message) => {
            try {
                assert.ok(message.tick > 0);

                if (!terminated)
                    ticksBeforeTerminate++;
                else
                    ticksAfterTerminate++;

                if (ticksBeforeTerminate === 3 && !terminated) {
                    terminated = true;
                    worker.once('exit', (exitCode) => {
                        try {
                            assert.strictEqual(exitCode, 1);
                            setTimeout(() => {
                                try {
                                    assert.strictEqual(ticksBeforeTerminate, 3);
                                    assert.strictEqual(ticksAfterTerminate, 0);
                                    finish();
                                } catch (err) {
                                    finish(err);
                                }
                            }, 100);
                        } catch (err) {
                            finish(err);
                        }
                    });
                    worker.terminate();
                }
            } catch (err) {
                finish(err);
            }
        });
    });

    it('supports parent to worker and worker to parent messaging with direct payloads', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(replyWorkerFile, {
            workerData: { phase: 'roundtrip' }
        });

        let onlineSeen = false;

        worker.once('error', finish);
        worker.once('online', () => {
            onlineSeen = true;
            try {
                assert.strictEqual(onlineSeen, true);
                worker.once('message', (replyMessage) => {
                    try {
                        assert.deepStrictEqual(replyMessage, {
                            kind: 'reply',
                            payload: { seq: 1, text: 'hello' }
                        });
                        worker.once('exit', () => finish());
                        worker.terminate();
                    } catch (err) {
                        finish(err);
                    }
                });

                worker.postMessage({ seq: 1, text: 'hello' });
            } catch (err) {
                finish(err);
            }
        });
    });

    it('accepts a postMessage immediately after construction', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(replyWorkerFile, {
            workerData: { phase: 'immediate-post' }
        });

        let onlineSeen = false;
        let replySeen = false;

        worker.once('error', finish);
        worker.once('online', () => {
            onlineSeen = true;
        });
        worker.on('message', (message) => {
            try {
                assert.deepStrictEqual(message, {
                    kind: 'reply',
                    payload: { seq: 1, text: 'early' }
                });
                replySeen = true;
                worker.postMessage({ cmd: 'close' });
            } catch (err) {
                finish(err);
            }
        });
        worker.once('exit', (exitCode) => {
            try {
                assert.strictEqual(exitCode, 0);
                assert.strictEqual(onlineSeen, true);
                assert.strictEqual(replySeen, true);
                finish();
            } catch (err) {
                finish(err);
            }
        });

        worker.postMessage({ seq: 1, text: 'early' });
    });

    it('emits uncaught worker exceptions on the error event', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(throwWorkerFile);

        worker.once('error', (error) => {
            try {
                assert.ok(error instanceof Error);
                assert.match(error.message, /worker boom/);
            } catch (err) {
                finish(err);
            }
        });
        worker.once('exit', (exitCode) => {
            try {
                assert.strictEqual(exitCode, 1);
                finish();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('supports receiveMessageOnPort with FIFO dequeue semantics', () => {
        const { port1, port2 } = new MessageChannel();
        const first = { order: 1 };
        const second = { order: 2 };

        assert.strictEqual(receiveMessageOnPort(port2), undefined);
        port1.postMessage(first);
        port1.postMessage(second);
        assert.deepStrictEqual(receiveMessageOnPort(port2), { message: first });
        assert.deepStrictEqual(receiveMessageOnPort(port2), { message: second });
        assert.strictEqual(receiveMessageOnPort(port2), undefined);

        port2.on('message', () => {
            throw new Error('message listener should not fire during receiveMessageOnPort test');
        });
        port1.postMessage(first);
        assert.deepStrictEqual(receiveMessageOnPort(port2), { message: first });

        port1.close();
        port2.close();
    });

    it('rejects invalid receiveMessageOnPort arguments', () => {
        for (const value of [null, 0, -1, {}, []]) {
            assert.throws(() => receiveMessageOnPort(value), {
                name: 'TypeError',
                code: 'ERR_INVALID_ARG_TYPE'
            });
        }
    });

    it('returns the worker from ref() and unref()', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(replyWorkerFile, {
            workerData: { phase: 'ref' }
        });

        worker.once('error', finish);
        worker.once('online', () => {
            worker.once('exit', () => finish());
            worker.terminate();
        });

        try {
            assert.strictEqual(worker.ref(), undefined);
            assert.strictEqual(worker.unref(), undefined);
        } catch (err) {
            finish(err);
        }
    });

    it('does not run worker beforeExit or exit handlers during terminate()', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'process.on("beforeExit", () => parentPort.postMessage("beforeExit"));',
            'process.on("exit", () => parentPort.postMessage("exit"));',
            'parentPort.postMessage("ready");',
            'setInterval(() => {}, 1000);'
        ].join('\n'), {
            eval: true
        });

        const seen = [];

        worker.once('error', finish);
        worker.on('message', (message) => {
            seen.push(message);
            if (message !== 'ready')
                return;

            worker.terminate().then((code) => {
                setTimeout(() => {
                    try {
                        assert.strictEqual(code, 1);
                        assert.deepStrictEqual(seen, ['ready']);
                        finish();
                    } catch (err) {
                        finish(err);
                    }
                }, 120);
            }, finish);
        });
    });

    it('re-runs beforeExit while an unref()ed worker stays alive', () => {
        const child_process = require('child_process');
        const liveFile = path.join(fixtureRoot, 'beforeexit-live.js');
        const childFile = path.join(fixtureRoot, 'beforeexit-parent.js');

        fs.writeFileSync(liveFile, 'setInterval(() => {}, 10000);\n', 'utf8');
        fs.writeFileSync(childFile, [
            "const { Worker } = require('worker_threads');",
            'const w = new Worker(process.argv[2]);',
            'w.unref();',
            'let n = 0;',
            'process.on("beforeExit", () => {',
            '  n++;',
            '  console.log("BEFORE_EXIT:" + n);',
            '  if (n === 1) setTimeout(() => console.log("TIMER"), 200);',
            '});',
            'process.on("exit", (code) => console.log("EXIT:" + code + ":" + n));'
        ].join('\n'), 'utf8');

        const stdout = child_process.execFileSync(process.execPath, [childFile, liveFile], {
            timeout: CHILD_TIMEOUT,
            encoding: 'utf8'
        });

        const order = ['BEFORE_EXIT:1', 'TIMER', 'BEFORE_EXIT:2', 'EXIT:0:2'];
        let cursor = -1;
        for (const marker of order) {
            const at = stdout.indexOf(marker);
            assert.ok(at > cursor, 'expected ' + marker + ' in order, got: ' + stdout);
            cursor = at;
        }
    });

    it('does not schedule new fibers from timers after terminate', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const coroutine = require('coroutine');",
            "const { parentPort } = require('worker_threads');",
            'let tick = 0;',
            'setInterval(() => {',
            '  tick++;',
            '  coroutine.start(() => { parentPort.postMessage({ tick }); });',
            '}, 20);'
        ].join('\n'), {
            eval: true
        });

        let ticksBeforeTerminate = 0;
        let ticksAfterTerminate = 0;
        let terminated = false;

        worker.once('error', finish);
        worker.on('message', (message) => {
            try {
                assert.ok(message.tick > 0);

                if (!terminated)
                    ticksBeforeTerminate++;
                else
                    ticksAfterTerminate++;

                if (ticksBeforeTerminate === 3 && !terminated) {
                    terminated = true;
                    worker.once('exit', (exitCode) => {
                        try {
                            assert.strictEqual(exitCode, 1);
                            setTimeout(() => {
                                try {
                                    assert.strictEqual(ticksBeforeTerminate, 3);
                                    assert.strictEqual(ticksAfterTerminate, 0);
                                    finish();
                                } catch (err) {
                                    finish(err);
                                }
                            }, 100);
                        } catch (err) {
                            finish(err);
                        }
                    });
                    worker.terminate();
                }
            } catch (err) {
                finish(err);
            }
        });
    });

    it('drops messages queued before terminate() is called from a listener', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'let tick = 0;',
            'setInterval(() => parentPort.postMessage({ tick: ++tick }), 20);'
        ].join('\n'), {
            eval: true
        });

        let beforeTerminate = 0;
        let afterTerminate = 0;
        let terminated = false;

        worker.once('error', finish);
        worker.on('message', (message) => {
            try {
                assert.ok(message.tick > 0);

                if (!terminated) {
                    beforeTerminate++;

                    // Pause the parent so several ticks pile up in the port's
                    // queue and are drained by the same flush task as the
                    // message that calls terminate().
                    if (beforeTerminate === 1) {
                        const until = Date.now() + 250;
                        while (Date.now() < until) {}
                    }

                    if (beforeTerminate === 3) {
                        terminated = true;
                        worker.once('exit', (exitCode) => {
                            try {
                                assert.strictEqual(exitCode, 1);
                                setTimeout(() => {
                                    try {
                                        assert.strictEqual(beforeTerminate, 3);
                                        assert.strictEqual(afterTerminate, 0);
                                        finish();
                                    } catch (err) {
                                        finish(err);
                                    }
                                }, 100);
                            } catch (err) {
                                finish(err);
                            }
                        });
                        worker.terminate();
                    }
                } else {
                    afterTerminate++;
                }
            } catch (err) {
                finish(err);
            }
        });
    });

    it('does not keep a worker alive with an unconsumed parentPort message', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'parentPort.postMessage({ step: "queued" });',
            'parentPort.close();'
        ].join('\n'), {
            eval: true
        });

        worker.once('error', finish);
        worker.once('exit', (exitCode) => {
            try {
                assert.strictEqual(exitCode, 0);
                finish();
            } catch (err) {
                finish(err);
            }
        });
    });

    it('does not pin the main isolate with an unstarted MessagePort queue', () => {
        const child_process = require('child_process');

        // 未 start（无监听路径）的 port 即使队列里有消息，也不应对 isolate 持有引用，
        // 否则主脚本结束后进程永远不退出（R6）。
        const script = [
            "const { MessageChannel } = require('worker_threads');",
            'const { port1, port2 } = new MessageChannel();',
            'port2.postMessage("queued");',
            'port1.postMessage("queued back");',
            'console.log("done");'
        ].join('\n');

        let out;
        assert.doesNotThrow(() => {
            // 若子进程被 pin 住，execFileSync 会因 timeout 抛错
            out = child_process.execFileSync(process.execPath, ['-e', script], {
                timeout: 10000,
                encoding: 'utf8'
            });
        });

        assert.strictEqual(out.trim(), 'done');
    });
});

describe('worker_threads markAsUncloneable / markAsUntransferable compatibility', () => {
    // These APIs are required by packages such as undici 8.x which import
    // `markAsUncloneable` from `node:worker_threads` and call it in Web API
    // constructors (CacheStorage, Headers, Response, ...). fibjs provides
    // them as no-op stubs for Node.js compatibility — fibjs's postMessage
    // uses V8 ValueSerializer which does not honor Node.js's transfer mode
    // private symbols, so the marker has no behavioral effect in fibjs.

    it('markAsUncloneable is a function', () => {
        assert.strictEqual(typeof markAsUncloneable, 'function');
    });

    it('markAsUntransferable is a function', () => {
        assert.strictEqual(typeof markAsUntransferable, 'function');
    });

    it('isMarkedAsUntransferable is a function', () => {
        assert.strictEqual(typeof isMarkedAsUntransferable, 'function');
    });

    it('markAsUncloneable accepts an object and returns undefined', () => {
        const obj = { foo: 'bar' };
        assert.strictEqual(markAsUncloneable(obj), undefined);
        // Object should be unchanged
        assert.deepStrictEqual(obj, { foo: 'bar' });
    });

    it('markAsUncloneable accepts a function', () => {
        const fn = function () {};
        assert.strictEqual(markAsUncloneable(fn), undefined);
    });

    it('markAsUncloneable is a no-op for primitives', () => {
        assert.strictEqual(markAsUncloneable(42), undefined);
        assert.strictEqual(markAsUncloneable('hello'), undefined);
        assert.strictEqual(markAsUncloneable(null), undefined);
        assert.strictEqual(markAsUncloneable(undefined), undefined);
        assert.strictEqual(markAsUncloneable(true), undefined);
    });

    it('markAsUntransferable accepts an object and returns undefined', () => {
        const obj = { foo: 'bar' };
        assert.strictEqual(markAsUntransferable(obj), undefined);
        assert.deepStrictEqual(obj, { foo: 'bar' });
    });

    it('markAsUntransferable is a no-op for primitives', () => {
        assert.strictEqual(markAsUntransferable(42), undefined);
        assert.strictEqual(markAsUntransferable(null), undefined);
    });

    it('isMarkedAsUntransferable returns false for any value in fibjs', () => {
        const obj = { foo: 'bar' };
        markAsUntransferable(obj);
        assert.strictEqual(isMarkedAsUntransferable(obj), false);

        assert.strictEqual(isMarkedAsUntransferable({}), false);
        assert.strictEqual(isMarkedAsUntransferable(42), false);
        assert.strictEqual(isMarkedAsUntransferable(null), false);
        assert.strictEqual(isMarkedAsUntransferable(undefined), false);
    });

    it('can be destructured from worker_threads module (undici pattern)', () => {
        // Verifies the exact import pattern used by undici 8.x's
        // lib/web/webidl/index.js:
        //   const { markAsUncloneable } = require('node:worker_threads')
        const { markAsUncloneable: m } = require('worker_threads');
        assert.strictEqual(typeof m, 'function');
        assert.strictEqual(m({}), undefined);
    });
});