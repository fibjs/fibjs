// worker_threads.getWorkers(): the fibjs extension that exposes the live worker
// isolates without asking any of them for anything. The snapshot must stay
// correct while a worker is busy or blocked, so the assertions here never rely
// on the worker's cooperation either: every value is polled from the parent.
const { describe, it } = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const worker_threads = require('worker_threads');
const { Worker, getWorkers } = worker_threads;

const WAIT_TIMEOUT = 5000;

// A worker that never completes: it listens on its port, so it stays alive
// until the parent terminates it.
const LISTEN_SOURCE = [
    "const { parentPort } = require('worker_threads');",
    "parentPort.on('message', () => {});"
].join('\n');

function findWorker(threadId) {
    return getWorkers().find((info) => info.threadId === threadId);
}

function doneOnce(done) {
    let finished = false;

    return (err) => {
        if (finished)
            return;

        finished = true;
        done(err);
    };
}

// Best-effort teardown from an assertion or timeout path: the failure itself is
// what the test reports, so a rejected terminate() must not become an
// unhandled rejection on the way out.
function stopWorker(worker) {
    try {
        const p = worker.terminate();
        if (p && typeof p.catch === 'function')
            p.catch(function () {});
    } catch (e) {
    }
}

// Polls fn until it returns a truthy value; the worker's own thread makes the
// finishing steps asynchronous, so a busy wait on the snapshot is not reliable.
function waitFor(fn, done) {
    const start = Date.now();

    (function poll() {
        let value;
        try {
            value = fn();
        } catch (err) {
            return done(err);
        }

        if (value)
            return done(null, value);

        if (Date.now() - start > WAIT_TIMEOUT)
            return done(new Error('timed out waiting for the worker snapshot'));

        setTimeout(poll, 10);
    })();
}

describe('worker_threads.getWorkers()', () => {
    it('returns an array of records', () => {
        let workers = getWorkers();
        assert.isTrue(Array.isArray(workers));
        workers.forEach((info) => {
            assert.isNumber(info.threadId);
            assert.isNumber(info.parentThreadId);
            assert.isString(info.script);
            assert.isNumber(info.age);
            assert.isString(info.state);
            assert.isString(info.disposeBlocked);
            assert.isNumber(info.activity);
            assert.isNumber(info.resources);
            assert.isNumber(info.waiters);
            assert.isBoolean(info.referenced);
        });
    });

    // A parked wait is not a resource (it owns no isolate reference), so it has
    // to be counted on its own: a worker whose waiters do not drop is the one a
    // teardown could not complete.
    it('counts the waits a worker is parked on', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            "const coroutine = require('coroutine');",
            // one parked wait that only the teardown can complete
            'coroutine.start(() => { new coroutine.Event().wait(); });',
            'parentPort.on("message", () => {});'
        ].join('\n'), { eval: true });

        worker.once('error', (err) => finish(err));

        waitFor(() => {
            const info = findWorker(worker.threadId);
            // The script's own module loads park on transient waits before the
            // port is started, so wait for a snapshot where both the started
            // port (a resource) and the parked fiber (a wait) are visible.
            return info && info.waiters >= 1 && info.resources >= 1 ? info : null;
        }, (err, info) => {
            if (err) {
                stopWorker(worker);
                return finish(err);
            }

            let failure;
            try {
                assert.isTrue(info.resources >= 1,
                    'the started port is a resource, the parked fiber is a wait');
                assert.isNumber(info.activity);
                assert.equal(info.disposeBlocked, '',
                    'a running worker has no dispose refusal');
            } catch (e) {
                failure = e;
            }

            stopWorker(worker);

            // The wait is completed by the teardown, so the record leaves once
            // the worker disposes
            waitFor(() => !findWorker(worker.threadId),
                (err) => finish(failure || err));
        });
    });

    it('reports a live worker and forgets it after terminate()', (ctx, done) => {
        const worker = new Worker(LISTEN_SOURCE, { eval: true });
        worker.once('error', done);

        worker.once('online', () => {
            let info = findWorker(worker.threadId);
            assert.ok(info, 'the worker must be listed while it runs');

            assert.equal(info.threadId, worker.threadId);
            // created by the main thread
            assert.equal(info.parentThreadId, 0);
            // an eval worker has no source file, only the generated name
            assert.equal(info.script, path.join(process.cwd(), '[worker eval].js'));
            assert.equal(info.state, 'running');
            assert.isTrue(info.age >= 0);
            assert.isTrue(info.activity >= 0);
            assert.isTrue(info.resources >= 0);
            assert.isTrue(info.referenced);

            worker.terminate().then(() => {
                waitFor(() => !findWorker(worker.threadId), (err) => {
                    if (err)
                        return done(err);

                    assert.equal(findWorker(worker.threadId), undefined);
                    done();
                });
            }, done);
        });
    });

    it('follows ref() and unref() of the worker handle', (ctx, done) => {
        const worker = new Worker(LISTEN_SOURCE, { eval: true });
        worker.once('error', done);

        worker.once('online', () => {
            assert.isTrue(findWorker(worker.threadId).referenced);

            worker.unref();
            assert.isFalse(findWorker(worker.threadId).referenced);

            worker.ref();
            assert.isTrue(findWorker(worker.threadId).referenced);

            worker.terminate().then(() => {
                waitFor(() => !findWorker(worker.threadId), (err) => done(err ? err : undefined));
            }, done);
        });
    });

    it('is readable from inside a worker', (ctx, done) => {
        const worker = new Worker([
            "const { parentPort, threadId, getWorkers } = require('worker_threads');",
            "const process = require('process');",
            'parentPort.postMessage({',
            '    ids: getWorkers().map((info) => info.threadId),',
            '    self: threadId,',
            '    info: getWorkers().find((item) => item.threadId === threadId),',
            '    active: process.getActiveResourcesInfo()',
            '});'
        ].join('\n'), { eval: true });

        worker.once('error', done);
        worker.once('message', (message) => {
            try {
                // the worker sees itself in the same process-wide snapshot
                assert.isTrue(message.ids.includes(message.self));
                assert.equal(message.info.threadId, message.self);
                assert.equal(message.info.parentThreadId, 0);
                assert.equal(message.info.state, 'running');

                // getActiveResourcesInfo() is per thread: inside the worker it
                // reports that worker and still returns a plain array
                assert.isTrue(Array.isArray(message.active));
            } catch (err) {
                return done(err);
            }

            worker.terminate().then(() => {
                waitFor(() => !findWorker(worker.threadId), (err) => done(err ? err : undefined));
            }, done);
        });
    });

    it('reports the script path of a file worker', (ctx, done) => {
        const finish = doneOnce(done);
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-worker-info-'));
        const script = path.join(root, 'idle.js');
        fs.writeFileSync(script, 'setInterval(() => {}, 1000);');

        const cleanup = () => {
            try {
                fs.rmSync(root, { recursive: true, force: true });
            } catch (e) {
            }
        };

        const worker = new Worker(script);
        worker.once('error', (err) => {
            cleanup();
            finish(err);
        });

        worker.once('online', () => {
            let failure;
            try {
                const info = findWorker(worker.threadId);
                assert.ok(info, 'the file worker must be listed');
                // a worker loaded from a file reports that file; only eval
                // workers fall back to the generated [worker eval].js name
                assert.strictEqual(info.script, script);
            } catch (err) {
                failure = err;
            }

            worker.terminate().then(() => {
                waitFor(() => !findWorker(worker.threadId), (err) => {
                    cleanup();
                    finish(failure || err);
                });
            }, (err) => {
                cleanup();
                finish(err);
            });
        });
    });

    it('reports a nested worker under the worker that created it', (ctx, done) => {
        const finish = doneOnce(done);

        // The child exits by itself: a terminated isolate cannot clean up the
        // worker it created, so the test must not leave an orphan behind. The
        // delay leaves a wide window for the parent to observe the record on a
        // slow (emulated) CI machine.
        const childBody = 'setTimeout(() => process.exit(0), 2000);';
        const worker = new Worker([
            "const { Worker, parentPort } = require('worker_threads');",
            'new Worker(' + JSON.stringify(childBody) + ', { eval: true });',
            'parentPort.postMessage("spawned");',
            'setInterval(() => {}, 1000);'
        ].join('\n'), { eval: true });

        worker.once('error', finish);

        worker.once('message', () => {
            waitFor(() => getWorkers().find((info) => info.parentThreadId === worker.threadId),
                (err, child) => {
                    if (err) {
                        stopWorker(worker);
                        return finish(err);
                    }

                    let failure;
                    try {
                        assert.notStrictEqual(child.threadId, worker.threadId);
                        // the creator is listed as well, not replaced by it
                        assert.ok(findWorker(worker.threadId));
                    } catch (e) {
                        failure = e;
                    }

                    // wait for the child to go away on its own before the
                    // creator is torn down
                    waitFor(() => !findWorker(child.threadId), (childErr) => {
                        stopWorker(worker);
                        waitFor(() => !findWorker(worker.threadId), (err) => {
                            finish(failure || childErr || err);
                        });
                    });
                });
        });
    });

    it('forgets a worker that finishes its script', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(
            'require("worker_threads").parentPort.postMessage("done");',
            { eval: true });

        let listedWhileOnline = false;

        worker.once('error', finish);
        worker.once('online', () => {
            listedWhileOnline = !!findWorker(worker.threadId);
        });
        worker.once('exit', () => {
            waitFor(() => !findWorker(worker.threadId), (err) => {
                if (err)
                    return finish(err);

                if (!listedWhileOnline)
                    return finish(new Error('the worker must be listed while it runs'));

                finish();
            });
        });
    });

    it('lists every live worker at once', (ctx, done) => {
        const finish = doneOnce(done);
        const first = new Worker(LISTEN_SOURCE, { eval: true });
        const second = new Worker(LISTEN_SOURCE, { eval: true });

        first.once('error', finish);
        second.once('error', finish);

        let online = 0;
        let failure = null;

        function check() {
            if (++online < 2)
                return;

            try {
                assert.notStrictEqual(first.threadId, second.threadId);
                assert.ok(findWorker(first.threadId));
                assert.ok(findWorker(second.threadId));
            } catch (err) {
                failure = err;
            }

            Promise.all([first.terminate(), second.terminate()]).then(() => {
                waitFor(() => !findWorker(first.threadId) && !findWorker(second.threadId),
                    (err) => finish(failure || err));
            }, finish);
        }

        first.once('online', check);
        second.once('online', check);
    });

    it('answers while a worker is stuck in a compute loop', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'parentPort.postMessage("busy");',
            'while (true) {}'
        ].join('\n'), { eval: true });

        worker.once('error', finish);
        worker.once('message', () => {
            let failure;
            try {
                const start = Date.now();
                const info = findWorker(worker.threadId);
                const elapsed = Date.now() - start;

                // The snapshot never asks the worker for anything: it is read
                // from the isolate's own atomics, so a compute loop cannot
                // delay it.
                assert.ok(info, 'a busy worker must still be listed');
                assert.strictEqual(info.state, 'running');
                assert.isTrue(elapsed < 1000, 'the snapshot took ' + elapsed + 'ms');
            } catch (err) {
                failure = err;
            }

            worker.terminate().then(() => {
                waitFor(() => !findWorker(worker.threadId), (err) => finish(failure || err));
            }, finish);
        });
    });

    it('counts the work a worker keeps active', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker([
            "const { parentPort } = require('worker_threads');",
            'const timer = setInterval(() => {}, 1000);',
            'parentPort.on("message", (message) => {',
            '    if (message === "clear") clearInterval(timer);',
            '});'
        ].join('\n'), { eval: true });

        worker.once('error', finish);

        // The interval and the started port are both registered for teardown
        // cancellation, so the parent can see the worker has work in flight
        // without asking it.
        waitFor(() => {
            const info = findWorker(worker.threadId);
            return info && info.resources >= 2 ? info : null;
        }, (err, before) => {
            if (err) {
                stopWorker(worker);
                return finish(err);
            }

            let failure;
            try {
                assert.isTrue(before.activity >= 2);
            } catch (e) {
                failure = e;
            }

            worker.postMessage('clear');

            waitFor(() => {
                const info = findWorker(worker.threadId);
                // the interval is the only entry that ends here, so exactly one
                // resource (and its activity) has to disappear
                return info && info.resources === before.resources - 1
                        && info.activity === before.activity - 1
                    ? info
                    : null;
            }, (err, after) => {
                if (!failure && err)
                    failure = err;

                worker.terminate().then(() => {
                    waitFor(() => !findWorker(worker.threadId), (err) => finish(failure || err));
                }, (err) => finish(failure || err));
            });
        });
    });

    // ref()/unref() decide whether a running worker keeps the process alive.
    // The worker runs either way, so the record keeps naming it; only the
    // referenced flag (and the isolate keepalive behind it) changes.
    it('moves a running worker in and out of the process lifetime', (ctx, done) => {
        const finish = doneOnce(done);
        const before = process.getActiveResourcesInfo()
            .filter((name) => name === 'Worker').length;
        const liveWorkers = () => process.getActiveResourcesInfo()
            .filter((name) => name === 'Worker').length;

        const worker = new Worker(LISTEN_SOURCE, { eval: true });
        worker.once('error', (err) => finish(err));

        worker.once('online', () => {
            let failure;
            const check = (fn) => {
                try {
                    fn();
                } catch (err) {
                    failure = failure || err;
                }
            };

            check(() => assert.equal(liveWorkers(), before + 1));
            check(() => assert.isTrue(findWorker(worker.threadId).referenced));

            worker.unref();
            check(() => assert.equal(liveWorkers(), before));
            check(() => assert.isFalse(findWorker(worker.threadId).referenced));

            worker.ref();
            check(() => assert.equal(liveWorkers(), before + 1));
            check(() => assert.isTrue(findWorker(worker.threadId).referenced));

            stopWorker(worker);
            waitFor(() => !findWorker(worker.threadId),
                (err) => finish(failure || err));
        });
    });
});
