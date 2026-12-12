// worker_threads.getWorkers(): the fibjs extension that exposes the live worker
// isolates without asking any of them for anything. The snapshot must stay
// correct while a worker is busy or blocked, so the assertions here never rely
// on the worker's cooperation either: every value is polled from the parent.
const { describe, it } = require('node:test');
const assert = require('assert');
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
            assert.isNumber(info.activity);
            assert.isNumber(info.resources);
            assert.isBoolean(info.referenced);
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
});
