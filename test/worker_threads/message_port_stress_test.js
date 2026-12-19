// Cross-isolate MessagePort stress: worker message/close/terminate cycles
// across 50 rounds must not crash, hang or double-close the paired ports.
const { describe, it } = require('node:test');
const assert = require('assert');
const { Worker } = require('worker_threads');

const WORKER_SRC = [
    "const { parentPort } = require('worker_threads');",
    "parentPort.on('message', (m) => {",
    "  if (m && m.cmd === 'close') { parentPort.close(); return; }",
    "  if (m && m.cmd === 'echo') { parentPort.postMessage(m.value); }",
    "});"
].join('\n');

function waitExit(worker, timeout) {
    return new Promise((resolve, reject) => {
        let done = false;
        const timer = setTimeout(() => {
            if (done)
                return;
            done = true;
            reject(new Error('worker exit timeout'));
        }, timeout || 5000);
        worker.once('error', (e) => {
            if (done)
                return;
            done = true;
            clearTimeout(timer);
            reject(e);
        });
        worker.once('exit', (code) => {
            if (done)
                return;
            done = true;
            clearTimeout(timer);
            resolve(code);
        });
    });
}

describe('MessagePort worker thread-model stress', () => {
    it('worker message/close/terminate cycles stay stable across 50 rounds', async () => {
        for (let round = 0; round < 50; round++) {
            const worker = new Worker(WORKER_SRC, { eval: true });
            const exitP = waitExit(worker);

            if (round % 2 === 0) {
                for (let i = 0; i < 3; i++)
                    worker.postMessage({ cmd: 'echo', value: round * 100 + i });
                const term = worker.terminate();
                if (term && typeof term.catch === 'function')
                    term.catch(() => { });
                const code = await exitP;
                assert.strictEqual(typeof code, 'number', 'round ' + round);
            } else {
                await new Promise((resolve, reject) => {
                    let done = false;
                    const timer = setTimeout(() => {
                        if (done)
                            return;
                        done = true;
                        reject(new Error('round ' + round + ': no echo'));
                    }, 5000);
                    worker.on('message', (m) => {
                        if (done || m !== round)
                            return;
                        done = true;
                        clearTimeout(timer);
                        resolve();
                    });
                    worker.postMessage({ cmd: 'echo', value: round });
                });
                worker.postMessage({ cmd: 'close' });
                const code = await exitP;
                assert.strictEqual(code, 0, 'round ' + round);
            }
        }
    });

    it('worker process.exit delivers the pre-exit message across 50 rounds', async () => {
        for (let round = 0; round < 50; round++) {
            const worker = new Worker([
                "const { parentPort } = require('worker_threads');",
                'parentPort.postMessage(' + round + ');',
                'process.exit(3);'
            ].join('\n'), { eval: true });
            const exitP = waitExit(worker);
            const messages = [];
            worker.on('message', (m) => messages.push(m));

            const code = await exitP;
            await new Promise((r) => setTimeout(r, 20));
            assert.strictEqual(code, 3, 'round ' + round);
            assert.deepStrictEqual(messages, [round], 'round ' + round);
        }
    });
});
