var { describe, it } = require('node:test');
var assert = require('assert');
var child_process = require('child_process');

var fibjsEntry = process.execPath;

function runChild(source) {
    return child_process.execFileSync(fibjsEntry, ['-e', source], {
        encoding: 'utf8',
        timeout: 10000,
        stdio: ['pipe', 'pipe', 'pipe']
    }).trim();
}

describe('weak ref', () => {
    it('keeps the target alive until the current job ends', () => {
        var target = { p: new Array(4000).fill(1) };
        var ref = new WeakRef(target);
        target = null;

        global.gc();
        global.gc();

        assert.notStrictEqual(ref.deref(), undefined);
    });

    it('releases WeakRef targets when a job ends with an empty microtask queue', () => {
        var out = runChild(`
            const refs = [];
            (function () {
                for (let i = 0; i < 20; i++) {
                    const o = { i, p: new Array(4000).fill(i) };
                    refs.push(new WeakRef(o));
                }
            })();
            setImmediate(() => {
                global.gc();
                global.gc();
                console.log(refs.filter(r => r.deref() !== undefined).length + '/' + refs.length);
            });
        `);

        assert.strictEqual(out, '0/20');
    });

    it('releases WeakRef targets after an inline microtask checkpoint', () => {
        var out = runChild(`
            const refs = [];
            (function () {
                for (let i = 0; i < 20; i++) {
                    const o = { i, p: new Array(4000).fill(i) };
                    refs.push(new WeakRef(o));
                }
            })();
            Promise.resolve().then(() => {
                setImmediate(() => {
                    global.gc();
                    global.gc();
                    console.log(refs.filter(r => r.deref() !== undefined).length + '/' + refs.length);
                });
            });
        `);

        assert.strictEqual(out, '0/20');
    });

    it('keeps WeakRef targets alive across microtasks in one checkpoint', async () => {
        var target = { p: new Array(4000).fill(1) };
        var ref = new WeakRef(target);
        var observed = null;
        target = null;

        Promise.resolve().then(() => {
            ref.deref();
        });
        Promise.resolve().then(() => {
            global.gc();
            global.gc();
            observed = ref.deref() !== undefined;
        });

        await new Promise((resolve) => setTimeout(resolve, 20));
        assert.strictEqual(observed, true);
    });

    it('pumps foreground tasks for async GC', () => {
        var out = runChild(`
            const p = global.gc({ execution: 'async' });
            if (!p || typeof p.then !== 'function') process.exit(2);
            p.then(() => console.log('resolved'));
        `);

        assert.strictEqual(out, 'resolved');
    });

    it('pumps foreground tasks for Atomics.waitAsync notifications', () => {
        var out = runChild(`
            const sab = new SharedArrayBuffer(4);
            const ia = new Int32Array(sab);
            const w = Atomics.waitAsync(ia, 0, 0);
            w.value.then(v => console.log(v));
            setTimeout(() => {
                Atomics.store(ia, 0, 1);
                Atomics.notify(ia, 0);
            }, 10);
        `);

        assert.strictEqual(out, 'ok');
    });

    it('pumps delayed foreground tasks without waiting for another JS job', () => {
        var out = runChild(`
            const sab = new SharedArrayBuffer(4);
            const ia = new Int32Array(sab);
            const w = Atomics.waitAsync(ia, 0, 0, 30);
            let state = 'pending';
            w.value.then(v => {
                state = v;
            });
            setTimeout(() => console.log(state), 120);
        `);

        assert.strictEqual(out, 'timed-out');
    });

    it('keeps MessagePort message listeners alive across GC in workers', () => {
        var out = runChild(`
            const { Worker } = require('worker_threads');
            const w = new Worker([
                "const { parentPort } = require('worker_threads');",
                "parentPort.on('message', (m) => parentPort.postMessage('echo:' + m));",
                "global.gc(); global.gc();",
                "parentPort.postMessage('ready');"
            ].join('\\n'), { eval: true });
            w.on('message', (m) => {
                if (m === 'ready') {
                    w.postMessage('step');
                } else {
                    console.log(m);
                    w.terminate();
                    process.exit(0);
                }
            });
            setTimeout(() => {
                console.log('timeout');
                process.exit(1);
            }, 1500);
        `);

        assert.strictEqual(out, 'echo:step');
    });

    it('keeps Worker listeners alive when the worker handle is not referenced', () => {
        var out = runChild(`
            const { Worker } = require('worker_threads');
            (function () {
                new Worker([
                    "const { parentPort } = require('worker_threads');",
                    "setTimeout(() => parentPort.postMessage('late'), 30);"
                ].join('\\n'), { eval: true }).on('message', (m) => {
                    console.log(m);
                    process.exit(0);
                });
            })();
            global.gc();
            global.gc();
            setTimeout(() => {
                console.log('timeout');
                process.exit(1);
            }, 1500);
        `);

        assert.strictEqual(out, 'late');
    });

    it('does not keep a worker alive for a pending delayed foreground task', () => {
        var out = runChild(`
            const { Worker } = require('worker_threads');
            const w = new Worker([
                "const sab = new SharedArrayBuffer(4);",
                "const ia = new Int32Array(sab);",
                "Atomics.waitAsync(ia, 0, 0, 2000);"
            ].join('\\n'), { eval: true });
            w.on('exit', () => {
                console.log('fast');
                process.exit(0);
            });
            setTimeout(() => {
                console.log('slow');
                process.exit(1);
            }, 1500);
        `);

        assert.strictEqual(out, 'fast');
    });

    it('keeps MessageChannel listeners alive across GC', () => {
        var out = runChild(`
            const { MessageChannel } = require('worker_threads');
            let port2;
            (function () {
                const { port1, port2: p2 } = new MessageChannel();
                port1.on('message', (ev) => {
                    console.log('got:' + ev.data);
                    process.exit(0);
                });
                port2 = p2;
            })();
            setTimeout(() => {
                global.gc();
                global.gc();
                port2.postMessage('x');
            }, 30);
            setTimeout(() => {
                console.log('timeout');
                process.exit(1);
            }, 400);
        `);

        assert.strictEqual(out, 'got:x');
    });

    it('releases pinned wrappers after MessagePort close and Worker exit', () => {
        var out = runChild(`
            const { MessageChannel, Worker } = require('worker_threads');
            let portRef;
            (function () {
                const { port1, port2 } = new MessageChannel();
                port1.on('message', () => {});
                port2.on('message', () => {});
                portRef = new WeakRef(port1);
                port1.close();
                port2.close();
            })();

            let workerRef;
            (function () {
                const w = new Worker([
                    "const { parentPort } = require('worker_threads');",
                    "parentPort.postMessage('bye');"
                ].join('\\n'), { eval: true });
                workerRef = new WeakRef(w);
                w.on('message', (m) => {
                    if (m === 'bye') {
                        setImmediate(() => {
                            global.gc();
                            global.gc();
                            console.log('port:' +
                                (portRef.deref() === undefined ? 'collected' : 'pinned'));
                        });
                    }
                });
                w.on('exit', () => {
                    setImmediate(() => {
                        global.gc();
                        global.gc();
                        setImmediate(() => {
                            global.gc();
                            global.gc();
                            console.log('worker:' +
                                (workerRef.deref() === undefined ? 'collected' : 'pinned'));
                            process.exit(0);
                        });
                    });
                });
            })();
            setTimeout(() => {
                console.log('timeout');
                process.exit(1);
            }, 800);
        `);

        assert.strictEqual(out, 'port:collected\nworker:collected');
    });

    it('releases WeakRef targets when a fiber suspends on await', () => {
        var out = runChild(`
            const coroutine = require('coroutine');
            (async () => {
                let target = { p: new Array(4000).fill(1) };
                let ref = new WeakRef(target);
                target = null;
                await coroutine.sleepAsync(1);
                global.gc();
                global.gc();
                console.log(ref.deref() === undefined ? 'released' : 'kept');
            })();
        `);

        assert.strictEqual(out, 'released');
    });

    it('runs FinalizationRegistry cleanup callbacks after GC', async () => {
        var cleaned = [];
        var registry = new FinalizationRegistry((token) => {
            cleaned.push(Buffer.from(String(token)).toString());
        });

        (function () {
            for (let i = 0; i < 10; i++) {
                (function (i) {
                    var o = { i, p: new Array(4000).fill(i) };
                    registry.register(o, 'tok' + i);
                })(i);
            }
        })();

        // Let the creating job (and its microtask checkpoint) finish first.
        await new Promise((resolve) => setTimeout(resolve, 10));

        for (let i = 0; i < 10 && cleaned.length < 10; i++) {
            global.gc();
            global.gc();
            await new Promise((resolve) => setTimeout(resolve, 10));
        }

        assert.strictEqual(cleaned.length, 10);
        assert.deepStrictEqual(
            cleaned.slice().sort(),
            Array.from({ length: 10 }, (_, i) => 'tok' + i)
        );
    });
});
