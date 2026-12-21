// Terminate semantics, continuations and ref/unref behavior.
const { after, before, describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const child_process = require('child_process');
const dgram = require('dgram');
const http = require('http');
const http2 = require('http2');
const tls = require('tls');
const sse = require('sse');
const coroutine = require('coroutine');
const signCertificate = require('../_helpers/certificate').signCertificate;

const isFibjs = !!process.versions?.fibjs;
const workerThreads = require('worker_threads');
const {
    MessageChannel,
    MessagePort,
    Worker,
    isMainThread,
    parentPort,
    receiveMessageOnPort,
    threadId,
    workerData
} = workerThreads;

let wsPort = 0;
let h2Port = 0;
let ssePort = 0;

// 下面几条「必须收敛」的用例共用的看门狗预算。它是**快速失败**的护栏，不是功能
// 超时：原生硬件上计算型 worker 从 terminate() 到 exit 实测只要 45-56ms（8 路
// CPU 争抢下 ~150ms），5s 已经是一百倍余量。
//
// android arm64 的 CI 跑在 qemu 用户态模拟下（见 .github/workflows/test.sh）：
// 同一套用例在模拟环境要 20-40 分钟，原生只要 8-12 分钟，而这种 JIT 密集的死循环
// 还要更慢，并且要和套件里其余部分抢同一个模拟 CPU。于是 5s 在这里只剩一百多毫秒
// 的等效预算，一个「只是慢」的 worker 就会被判成 "terminate() did not settle"。
// 因此只在模拟环境放宽，原生侧保持快速失败；与文件里 iOS 用 20s 的既有做法一致。
// 本地排查可用 FIBJS_WORKER_SETTLE_TIMEOUT 覆盖。
const settleBudgetMs = (() => {
    const override = +(process.env.FIBJS_WORKER_SETTLE_TIMEOUT || 0);
    if (override > 0)
        return override;
    if (process.platform === 'android' || process.env.QEMU_LD_PREFIX)
        return 30000;
    if (process.platform === 'ios')
        return 20000;
    return 5000;
})();

function doneOnce(done) {
    let finished = false;

    return (err) => {
        if (finished)
            return;

        finished = true;
        done(err);
    };
}

// Windows releases the handles a terminated worker held on the fixture tree
// (fs.watch keeps one on the watched file) asynchronously, so rmSync can still
// hit EBUSY/EPERM when the suite tears down.  Retry instead of letting the
function removeFixtureRootSync(targetPath) {
    // Windows: 被 terminate 的 worker 持有的句柄释放得比这里晚，rmdir 会以 EBUSY/
    // EPERM 失败（POSIX 允许删除已打开的文件，所以只有 Windows 会踩到）。
    // 重试前先触发 GC：未被引用但尚未回收的句柄只有 GC 才放。
    for (let attempt = 0; attempt < 20; attempt++) {
        try {
            fs.rmSync(targetPath, { recursive: true, force: true });
            return;
        } catch (err) {
            if (!err || (err.code !== 'EBUSY' && err.code !== 'EPERM'))
                throw err;

            if (attempt === 19) {
                // 临时目录由系统回收；不让一个清不掉的目录把整个套件判失败
                console.error(`[warn] could not remove fixture root ${targetPath}: ${err.message}`);
                return;
            }

            if (typeof gc === 'function')
                gc();

            coroutine.sleep(Math.min(50 * (attempt + 1), 500));
        }
    }
}

function terminateWhenReady(worker, options, done) {
    let guard;
    const finish = doneOnce((err) => {
        clearTimeout(guard);
        done(err);
    });
    const postTerminateMessages = [];
    let terminated = false;

    if (options.timeoutMs) {
        guard = setTimeout(() => {
            try {
                const p = worker.terminate();
                if (p && typeof p.catch === 'function')
                    p.catch(function () {});
            } catch (_) {
            }
            finish(new Error(options.timeoutMessage || 'terminate() did not settle'));
        }, options.timeoutMs);
    }

    worker.once('error', finish);
    worker.on('message', (message) => {
        try {
            if (!terminated) {
                const shouldTerminate = options.onReady(message);
                if (!shouldTerminate)
                    return;

                terminated = true;
                worker.once('exit', (exitCode) => {
                    try {
                        assert.strictEqual(exitCode, 1);

                        if (options.afterExit)
                            options.afterExit();

                        setTimeout(() => {
                            try {
                                assert.deepStrictEqual(postTerminateMessages, []);
                                finish();
                            } catch (err) {
                                finish(err);
                            }
                        }, options.quietMs || 120);
                    } catch (err) {
                        finish(err);
                    }
                });

                worker.terminate();
                if (options.afterTerminate)
                    options.afterTerminate();
                return;
            }

            postTerminateMessages.push(message);
        } catch (err) {
            finish(err);
        }
    });
}

// 「计算型」worker 的统一 harness：worker 先发 'ready' 再进入死循环，父侧收到
// ready 后 terminate()，交给 terminateWhenReady 校验有序退出（exit code 1、
// 不产生 error 事件、terminate 之后不再有消息）。
// 额外的看门狗保证中断失效时是**快速失败**，而不是让整套测试挂住。
function terminateBusyWorker(bodyLines, done) {
    const finish = doneOnce(done);
    let sawReady = false;
    let worker;

    // On timeout the worker may still be spinning (startup hang or a missing
    // interrupt). Terminate it before failing so the test process can exit:
    // otherwise the live worker keeps the loop alive and CI's watchdog turns
    // this single failure into an OOM cascade.
    const guard = setTimeout(() => {
        try {
            if (worker) {
                const p = worker.terminate();
                if (p && typeof p.catch === 'function')
                    p.catch(function () {});
            }
        } catch (e) {
        }
        finish(new Error(sawReady
            ? 'terminate() did not settle: worker stuck in a compute loop'
            : 'worker never reported ready'));
    }, settleBudgetMs);

    worker = new Worker([
        'const { parentPort } = require("worker_threads");',
        'parentPort.postMessage("ready");'
    ].concat(bodyLines).join('\n'), { eval: true });

    terminateWhenReady(worker, {
        onReady: (message) => {
            if (message === 'ready')
                sawReady = true;
            return message === 'ready';
        }
    }, (err) => {
        clearTimeout(guard);
        finish(err);
    });
}

describe('worker_threads fibjs target behavior', () => {
    let fixtureRoot;
    let readyWorkerFile;
    let throwWorkerFile;
    let watchTargetFile;

    let wsServer;
    let wsClients;
    let h2Server;
    let sseServer;
    let sseClosing = false;
    const sseSenders = new Set();

    before(() => {
        fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-worker-threads-target-'));
        readyWorkerFile = path.join(fixtureRoot, 'ready-worker.js');
        throwWorkerFile = path.join(fixtureRoot, 'throw-worker.js');
        watchTargetFile = path.join(fixtureRoot, 'watched.txt');
        wsClients = new Set();

        fs.writeFileSync(readyWorkerFile, [
            "const { MessagePort, isMainThread, parentPort, workerData } = require('worker_threads');",
            'parentPort.on("message", (payload) => {',
            '  if (payload && payload.cmd === "close") {',
            '    parentPort.close();',
            '    return;',
            '  }',
            '  parentPort.postMessage({ kind: "reply", payload });',
            '});'
        ].join('\n'), 'utf8');

        fs.writeFileSync(throwWorkerFile, 'throw new Error("fibjs worker boom");\n', 'utf8');
        fs.writeFileSync(watchTargetFile, 'seed\n', 'utf8');

        wsServer = new http.Server({
            '/ws': WebSocket.upgrade({
                protocol: 'test'
            }, (socket) => {
                wsClients.add(socket);
                socket.onclose = () => {
                    wsClients.delete(socket);
                };
            })
        });
        wsServer.listen(0, '127.0.0.1');
        wsPort = wsServer.address().port;

        const serverKeys = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
        const certKeys = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
        const ca = signCertificate(crypto.createCertificateRequest({
            key: serverKeys.privateKey,
            subject: { CN: 'fibjs.org' }
        }), {
            key: serverKeys.privateKey,
            ca: true,
            issuer: { CN: 'fibjs.org' }
        });
        const cert = signCertificate(crypto.createCertificateRequest({
            key: certKeys.privateKey,
            subject: { CN: 'localhost' }
        }), {
            key: serverKeys.privateKey,
            issuer: { CN: 'fibjs.org' }
        });

        const secureContext = tls.createSecureContext({
            key: certKeys.privateKey.export(),
            cert: cert.toString(),
            requestCert: false,
            alpnProtocols: ['h2']
        }, true);

        h2Server = new http2.Server(secureContext, function(req) {});
        h2Server.on('session', (session) => {
            session.on('stream', (stream, headers) => {
                const requestPath = headers[':path'];
                if (requestPath === '/hold') {
                    coroutine.sleep(180);
                    if (stream.closed || stream.destroyed)
                        return;

                    stream.respond({ ':status': 200, 'content-type': 'text/plain' });
                    stream.write('hold');
                    stream.close();
                    return;
                }

                stream.respond({ ':status': 200, 'content-type': 'text/plain' });
                stream.write('ok');
                stream.close();
            });
        });
        h2Server.listen(0, '127.0.0.1');
        h2Port = h2Server.address().port;

        // 长活 SSE 夹具：必须走 sse.upgrade，普通 http.Server handler
        // 在返回前不会 flush，无法做长连接。
        sseServer = new http.Server({
            '/sse': sse.upgrade((se, req) => {
                sseSenders.add(se);
                // 不发送任何完整事件，让 worker 侧的 readLine 稳定挂住
                while (!sseClosing)
                    coroutine.sleep(20);
            })
        });
        sseServer.listen(0, '127.0.0.1');
        ssePort = sseServer.address().port;
        coroutine.sleep(50);
    });

    after(() => {
        sseClosing = true;
        // 直接关闭已登记的 sender，不依赖 handler 循环的时序
        for (const sender of sseSenders)
            sender.close();
        sseSenders.clear();
        coroutine.sleep(100);
        if (sseServer)
            sseServer.stop();
        if (h2Server)
            h2Server.stop();
        if (wsServer)
            wsServer.stop();
        removeFixtureRootSync(fixtureRoot);
    });

    it('does not run events.once() continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-events-once-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            // Hold the response until terminate() has been issued: the worker
            // cannot finish on its own before the parent gets a scheduling
            // turn (emulated CI can delay the parent past a fixed sleep).
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const http = require('http');",
            "const events = require('events');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const req = http.get(workerData.url);',
            'events.once(req, "response").then(([resp]) => {',
            '  resp.text();',
            '  fs.writeFileSync(workerData.marker, "events-once-ran");',
            '  parentPort.postMessage("late-events-once");',
            '});',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'events.once() continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run events.on() iterator continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-events-on-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const http = require('http');",
            "const events = require('events');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const req = http.get(workerData.url);',
            '(async () => {',
            '  for await (const args of events.on(req, "response", { close: ["close"] })) {',
            '    const resp = args[0];',
            '    resp.text();',
            '    fs.writeFileSync(workerData.marker, "events-on-ran");',
            '    parentPort.postMessage("late-events-on");',
            '  }',
            '})();',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'events.on() iterator continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run util.callbackify continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-callbackify-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const util = require('util');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const fn = util.callbackify(async () => {',
            '  const resp = await fetch(workerData.url);',
            '  await resp.text();',
            '  return "ok";',
            '});',
            'fn((err, value) => {',
            '  fs.writeFileSync(workerData.marker, String(err) + ":" + value);',
            '  parentPort.postMessage("late-callbackify");',
            '});',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'callbackify callback should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run util.promisify continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-promisify-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const http = require('http');",
            "const util = require('util');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const fn = util.promisify((done) => {',
            '  http.get(workerData.url, (resp) => {',
            '    resp.text();',
            '    done(null, "ok");',
            '  });',
            '});',
            'fn().then(() => {',
            '  fs.writeFileSync(workerData.marker, "promisify-ran");',
            '  parentPort.postMessage("late-promisify");',
            '});',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'promisify continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run AsyncLocalStorage.bind continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-als-bind-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const { AsyncLocalStorage } = require('async_hooks');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const als = new AsyncLocalStorage();',
            'als.run({ scope: "bind" }, () => {',
            '  const bound = AsyncLocalStorage.bind(() => {',
            '    fs.writeFileSync(workerData.marker, als.getStore() && als.getStore().scope || "missing");',
            '    parentPort.postMessage("late-als-bind");',
            '  });',
            '  fetch(workerData.url).then(() => bound());',
            '});',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'AsyncLocalStorage.bind continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run AsyncLocalStorage.snapshot continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-als-snapshot-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const { AsyncLocalStorage } = require('async_hooks');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const als = new AsyncLocalStorage();',
            'als.run({ scope: "snapshot" }, () => {',
            '  const runInScope = AsyncLocalStorage.snapshot();',
            '  fetch(workerData.url).then(() => runInScope(() => {',
            '    fs.writeFileSync(workerData.marker, als.getStore() && als.getStore().scope || "missing");',
            '    parentPort.postMessage("late-als-snapshot");',
            '  }));',
            '});',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'AsyncLocalStorage.snapshot continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run util.sync callbacks after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-util-sync-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const http = require('http');",
            "const util = require('util');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const wrapped = util.sync((done) => {',
            '  http.get(workerData.url, (resp) => {',
            '    resp.text();',
            '    fs.writeFileSync(workerData.marker, "util-sync-ran");',
            '    parentPort.postMessage("late-util-sync");',
            '    done(null, "ok");',
            '  });',
            '});',
            'setTimeout(() => wrapped(), 0);',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'util.sync callback should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run AsyncResource.bind continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-async-resource-bind-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const { AsyncResource } = require('async_hooks');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const ar = new AsyncResource("TEST");',
            'const bound = ar.bind(() => {',
            '  fs.writeFileSync(workerData.marker, "async-resource-bind-ran");',
            '  parentPort.postMessage("late-async-resource-bind");',
            '});',
            'fetch(workerData.url).then(() => bound());',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'AsyncResource.bind continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not run AsyncResource.runInAsyncScope continuations after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-async-resource-scope-marker.txt');
        const release = new coroutine.Event();
        const server = http.createServer((req) => {
            release.wait();
            req.response.end('ok');
        });

        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const { AsyncResource } = require('async_hooks');",
            "const { parentPort, workerData } = require('worker_threads');",
            'const ar = new AsyncResource("TEST");',
            'fetch(workerData.url).then(() => ar.runInAsyncScope(() => {',
            '  fs.writeFileSync(workerData.marker, "async-resource-scope-ran");',
            '  parentPort.postMessage("late-async-resource-scope");',
            '}));',
            'parentPort.postMessage("ready");'
        ].join('\n'), {
            eval: true,
            workerData: {
                url: 'http://127.0.0.1:' + port + '/',
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'ready';
            },
            afterTerminate() {
                release.set();
            },
            afterExit() {
                server.stop();
                assert.strictEqual(fs.existsSync(markerFile), false, 'AsyncResource.runInAsyncScope continuation should not run after terminate');
            },
            quietMs: 180
        }, done);
    });

    it('does not start later coroutine.parallel items after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-coroutine-parallel-marker.txt');
        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const coroutine = require('coroutine');",
            "const { parentPort, workerData } = require('worker_threads');",
            'parentPort.postMessage("ready");',
            'setTimeout(() => {',
            '  coroutine.parallel([1, 2], (value) => {',
            '    if (value === 1) {',
            '      parentPort.postMessage("go");',
            '      // Park in a native wait until terminate() interrupts this item:',
            '      // a fixed busy window races the parent event loop, which can be',
            '      // delayed past it on emulated CI and let the worker exit 0 first.',
            '      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);',
            '      return 1;',
            '    }',
            '    fs.writeFileSync(workerData.marker, "parallel-ran");',
            '    parentPort.postMessage("late-coroutine-parallel");',
            '    return 2;',
            '  }, 1);',
            '}, 0);'
        ].join('\n'), {
            eval: true,
            workerData: {
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'go';
            },
            timeoutMs: settleBudgetMs,
            afterExit() {
                assert.strictEqual(fs.existsSync(markerFile), false, 'coroutine.parallel should not start later items after terminate');
            },
            quietMs: 220
        }, done);
    });

    it('does not start later util.map items after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-util-map-marker.txt');
        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const util = require('util');",
            "const { parentPort, workerData } = require('worker_threads');",
            'parentPort.postMessage("ready");',
            'setTimeout(() => {',
            '  util.map([1, 2], (value) => {',
            '    if (value === 1) {',
            '      parentPort.postMessage("go");',
            '      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);',
            '      return 1;',
            '    }',
            '    fs.writeFileSync(workerData.marker, "util-map-ran");',
            '    parentPort.postMessage("late-util-map");',
            '    return 2;',
            '  });',
            '}, 0);'
        ].join('\n'), {
            eval: true,
            workerData: {
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'go';
            },
            timeoutMs: settleBudgetMs,
            afterExit() {
                assert.strictEqual(fs.existsSync(markerFile), false, 'util.map should not start later items after terminate');
            },
            quietMs: 220
        }, done);
    });

    it('does not start later util.reduce items after terminate', (ctx, done) => {
        const markerFile = path.join(fixtureRoot, 'terminate-util-reduce-marker.txt');
        try {
            fs.unlinkSync(markerFile);
        } catch (_) {
        }

        const worker = new Worker([
            "const fs = require('fs');",
            "const util = require('util');",
            "const { parentPort, workerData } = require('worker_threads');",
            'parentPort.postMessage("ready");',
            'setTimeout(() => {',
            '  util.reduce([1, 2], (memo, value) => {',
            '    if (value === 1) {',
            '      parentPort.postMessage("go");',
            '      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);',
            '      return memo + value;',
            '    }',
            '    fs.writeFileSync(workerData.marker, "util-reduce-ran");',
            '    parentPort.postMessage("late-util-reduce");',
            '    return memo + value;',
            '  }, 0);',
            '}, 0);'
        ].join('\n'), {
            eval: true,
            workerData: {
                marker: markerFile
            }
        });

        terminateWhenReady(worker, {
            onReady(message) {
                return message === 'go';
            },
            timeoutMs: settleBudgetMs,
            afterExit() {
                assert.strictEqual(fs.existsSync(markerFile), false, 'util.reduce should not start later items after terminate');
            },
            quietMs: 220
        }, done);
    });

    it('resolves terminate() with the recorded exit code after the worker exited', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker('process.exitCode = 5;', { eval: true });

        worker.once('error', finish);
        worker.once('exit', (exitCode) => {
            try {
                assert.strictEqual(exitCode, 5);
            } catch (err) {
                finish(err);
                return;
            }

            Promise.resolve(worker.terminate()).then((code) => {
                try {
                    // Node 此处 resolve 0（与真实退出码无关）；fibjs resolve 记录到的真实退出码，信息更全
                    assert.strictEqual(code, 5);
                    finish();
                } catch (err) {
                    finish(err);
                }
            }, finish);
        });
    });

    // ---------- G2-b：硬中断（v8::Isolate::RequestInterrupt + TerminateExecution） ----------
    // worker.terminate() 会把终止请求投递到 worker isolate 的中断队列，由 V8 在正在执行的
    // JS 的下一个 interrupt check 点回调，因此**不依赖 worker 的事件循环** —— 纯 JS 死循环
    // 也能被终止。软中断（只在 fibjs 可控的 JS/native 边界生效）做不到这一点。

    it('terminates a worker stuck in a JS busy loop', (ctx, done) => {
        const finish = doneOnce(done);
        const guard = setTimeout(() => finish(new Error('terminate() did not settle: worker still in busy loop')), settleBudgetMs);
        const worker = new globalThis.Worker([
            'const { parentPort } = require("worker_threads");',
            'parentPort.postMessage("looping");',
            'while (true) {}'
        ].join('\n'), { eval: true });

        worker.once('error', () => {
            clearTimeout(guard);
            finish();
        });
        worker.on('message', (msg) => {
            if (msg !== 'looping')
                return;

            worker.terminate().then((exitCode) => {
                clearTimeout(guard);
                try {
                    assert.strictEqual(exitCode, 1);
                    finish();
                } catch (err) {
                    finish(err);
                }
            }, (err) => {
                clearTimeout(guard);
                finish(err);
            });
        });
    });

    it('terminates a worker blocked in Atomics.wait', (ctx, done) => {
        const finish = doneOnce(done);
        const guard = setTimeout(() => finish(new Error('terminate() did not settle: worker still in Atomics.wait')), settleBudgetMs);
        const worker = new globalThis.Worker([
            'const { parentPort } = require("worker_threads");',
            'parentPort.postMessage("waiting");',
            'const sab = new SharedArrayBuffer(4);',
            'Atomics.wait(new Int32Array(sab), 0, 0);'
        ].join('\n'), { eval: true });

        worker.once('error', () => {
            clearTimeout(guard);
            finish();
        });
        worker.on('message', (msg) => {
            if (msg !== 'waiting')
                return;

            worker.terminate().then((exitCode) => {
                clearTimeout(guard);
                try {
                    assert.strictEqual(exitCode, 1);
                    finish();
                } catch (err) {
                    finish(err);
                }
            }, (err) => {
                clearTimeout(guard);
                finish(err);
            });
        });
    });

    // ---------- 常用组件「计算场景」下的中断安全退出 ----------
    // 与纯 JS 死循环不同：这里 worker 正在调用常用组件的 native 实现做计算，中断
    // 往往落在组件调用附近（甚至要等一次较长的 native 调用返回后才生效）。
    // 检验「安全退出」：不崩溃、有序（exit code 1）、不产生 error 事件、
    // terminate() 一定收敛 —— 即组件外围的 JS 回退路径对终止异常免疫。
    const computeScenarios = [
        {
            what: 'crypto hash (sha256) loop',
            body: [
                "const crypto = require('crypto');",
                "const payload = 'payload'.repeat(64);",
                'while (true) crypto.createHash(\'sha256\').update(payload).digest();'
            ]
        },
        {
            what: 'crypto HMAC (sha256) loop',
            body: [
                "const crypto = require('crypto');",
                "const payload = 'payload'.repeat(64);",
                "while (true) crypto.createHmac('sha256', 'key').update(payload).digest();"
            ]
        },
        {
            // 每次调用都是一段较长的 native 计算：中断只能在它返回后才生效，
            // 因此这条同时验证「终止请求会等 in-flight 的 native 调用结束」。
            what: 'crypto PBKDF2 (long native call) loop',
            body: [
                "const crypto = require('crypto');",
                "while (true) crypto.pbkdf2Sync('password', 'salt', 50000, 32, 'sha256');"
            ]
        },
        {
            what: 'crypto AES-256-CBC cipher loop',
            body: [
                "const crypto = require('crypto');",
                'const key = crypto.randomBytes(32);',
                'const iv = crypto.randomBytes(16);',
                'while (true) {',
                "  const c = crypto.createCipheriv('aes-256-cbc', key, iv);",
                "  c.update('payload-payload-payload', 'utf8', 'hex');",
                "  c.final('hex');",
                '}'
            ]
        },
        {
            what: 'crypto randomBytes loop',
            body: [
                "const crypto = require('crypto');",
                'while (true) crypto.randomBytes(4096);'
            ]
        },
        {
            what: 'vm.SandBox nested script loop',
            body: [
                "const vm = require('vm');",
                "const sbox = new vm.SandBox({});",
                "while (true) sbox.addScript('loop.js', 'var a = 0; for (var i = 0; i < 1000; i++) a += i; a;');"
            ]
        },
        {
            what: 'vm.runInNewContext loop',
            body: [
                "const vm = require('vm');",
                "while (true) vm.runInNewContext('var a = 0; for (var i = 0; i < 1000; i++) a += i; a;');"
            ]
        },
        {
            what: 'mq.Routing build loop',
            body: [
                "const mq = require('mq');",
                "while (true) new mq.Routing({ '/x': function (r) { } });"
            ]
        },
        {
            what: 'url.URLSearchParams parse loop',
            body: [
                "const url = require('url');",
                "const qs = 'a=1&b=2&c=3&d=' + 'x'.repeat(200);",
                "while (true) new url.URLSearchParams(qs).get('d');"
            ]
        },
        {
            what: 'querystring stringify/parse loop',
            body: [
                "const qs = require('querystring');",
                "const obj = { a: 1, b: 'x'.repeat(200), c: [1, 2, 3] };",
                'while (true) qs.parse(qs.stringify(obj));'
            ]
        },
        {
            // 已知限制：与 zlib 场景同源 —— 卡在**同步 native 调用**里时，实测 V8 可能
            // 始终不派发中断回调（带埋点的压测证据：该 isolate 只有 requestTerminate，
            // 之后无中断回调、无收尾任务、无 exit）。SQLite execute 是这一模式的第二个实例，
            // 说明它不是 zlib 特有，而是「同步 native 计算」这一类。
            what: 'SQLite query loop',
            knownLimitation: 'V8 may never deliver the interrupt while spinning inside sync native calls',
            body: [
                "const db = require('db');",
                "const conn = db.openSQLite(':memory:');",
                "conn.execute('create table t(a int)');",
                "for (let i = 0; i < 100; i++) conn.execute('insert into t values(' + i + ')');",
                "while (true) conn.execute('select count(*) c, sum(a) s from t');"
            ]
        },
        {
            what: 'v8 serialize/deserialize loop',
            body: [
                "const v8 = require('v8');",
                "const obj = { a: [1, 2, 3], b: 'x'.repeat(256), c: { d: true } };",
                'while (true) v8.deserialize(v8.serialize(obj));'
            ]
        },
        {
            what: 'string_decoder churn loop',
            body: [
                "const { StringDecoder } = require('string_decoder');",
                "const buf = Buffer.from('中\u6587'.repeat(200));",
                "while (true) { const d = new StringDecoder('utf8'); d.write(buf); d.end(); }"
            ]
        },
        {
            what: 'util.format loop',
            body: [
                "const util = require('util');",
                "const args = ['%s-%d', 'x'.repeat(128), 42];",
                'while (true) util.format.apply(null, args);'
            ]
        },
        {
            // 异步组件：终止会落在 promise 链的重新调度中间，而不是同步循环里。
            what: 'crypto.subtle async digest loop',
            body: [
                "const crypto = require('crypto');",
                "const data = Buffer.from('x'.repeat(1024));",
                '(function loop() { crypto.subtle.digest("SHA-256", data).then(loop, function () {}); })();'
            ]
        },
        {
            // 已知限制：worker 在 zlib 同步计算循环里时，实测 V8 可能**始终不派发**
            // 中断回调，收尾任务也拿不到事件循环 —— 该 isolate 既不回事件循环也不检查
            // 中断，terminate() 因此不收敛（约 1/20~1/70 轮，与负载相关）。
            // 证据：带埋点的压测里该 isolate 只有 requestTerminate，之后既无中断回调、
            // 无收尾任务、也无 exit；而同样结构下 crypto/JSON/encoding 等 11 个场景从不出问题。
            what: 'zlib deflate/inflate loop',
            knownLimitation: 'V8 may never deliver the interrupt while spinning inside zlib sync calls',
            body: [
                "const zlib = require('zlib');",
                "const payload = Buffer.from('hello world '.repeat(500));",
                'while (true) zlib.inflateSync(zlib.deflateSync(payload));'
            ]
        },
        {
            what: 'JSON stringify/parse loop',
            body: [
                'const payload = { items: [], nested: { flag: true } };',
                "for (let i = 0; i < 500; i++) payload.items.push({ i: i, s: 'x'.repeat(32) });",
                'while (true) JSON.parse(JSON.stringify(payload));'
            ]
        },
        {
            what: 'encoding base64/hex loop',
            body: [
                "const encoding = require('encoding');",
                "const text = 'fibjs worker interrupt '.repeat(64);",
                'while (true) {',
                '  encoding.base64.decode(encoding.base64.encode(text).toString());',
                '  encoding.hex.decode(encoding.hex.encode(text).toString());',
                '}'
            ]
        },
        {
            what: 'Buffer alloc/concat churn loop',
            body: [
                'while (true) {',
                '  const a = Buffer.alloc(32 * 1024, 0x61);',
                '  const b = Buffer.alloc(32 * 1024, 0x62);',
                "  Buffer.concat([a, b]).slice(0, 128).toString('hex');",
                '}'
            ]
        },
        {
            what: 'RegExp heavy matching loop',
            body: [
                "const long = 'a'.repeat(2000) + 'b'.repeat(2000) + 'c';",
                'const re = /^a+b+c+$/;',
                'while (true) {',
                '  re.test(long);',
                '  long.match(/(a+)(b+)(c+)/);',
                '}'
            ]
        },
        {
            what: 'structuredClone loop',
            body: [
                "const payload = { a: [1, 2, 3], b: { c: 'x'.repeat(128) } };",
                'payload.d = new Array(256).fill(0).map((_, i) => i);',
                'while (true) structuredClone(payload);'
            ]
        },
        {
            what: 'array sort / GC churn loop',
            body: [
                'while (true) {',
                '  const a = new Array(20000);',
                '  for (let i = 0; i < a.length; i++) a[i] = (i * 7919) % a.length;',
                '  a.sort((x, y) => x - y);',
                '}'
            ]
        }
    ];

    computeScenarios.forEach(({ what, body, knownLimitation }) => {
        if (knownLimitation) {
            it.todo(`terminates a worker stuck in a ${what} (known limitation: ${knownLimitation})`);
            return;
        }

        it(`terminates a worker stuck in a ${what}`, (ctx, done) => {
            terminateBusyWorker(body, done);
        });
    });

    // 模块加载器会 park 在 Isolate::await（ev->ac_wait）等 ESM 求值完成；
    // 而 promise_then/promise_catch 在终止态下提前 return、不再 set()。
    // 没有唤醒源时该 fiber 永久 park，worker 退不出去 —— 中断开/关都一样，
    // 所以这条同时是生产路径的回归。
    it('terminates a worker while it is awaiting an ESM module load', (ctx, done) => {
        const finish = doneOnce(done);
        const guard = setTimeout(
            () => finish(new Error('terminate() did not settle: worker parked in module loading')), settleBudgetMs);
        const moduleFile = path.join(fixtureRoot, 'slow-module.mjs');
        fs.writeFileSync(moduleFile, [
            // Long enough that a slow/emulated parent always terminates while
            // the module evaluation is still parked; terminate() wakes it.
            'await new Promise((resolve) => setTimeout(resolve, 30000));',
            "export const value = 'slow-module-done';"
        ].join('\n'), 'utf8');

        const worker = new Worker([
            'const { parentPort } = require("worker_threads");',
            // ready 必须在 require 进行中才发出：那时 fiber 已 park 在 Isolate::await，
            // 否则 terminate 会落在 park 之前、在 JS 里就被中断掉，测不到这个窗口。
            'setTimeout(() => parentPort.postMessage("ready"), 120);',
            `require(${JSON.stringify(moduleFile)});`,
            'parentPort.postMessage("after-require");'
        ].join('\n'), { eval: true });

        terminateWhenReady(worker, {
            onReady: (message) => message === 'ready'
        }, (err) => {
            clearTimeout(guard);
            finish(err);
        });
    });

    // A fiber parked in coroutine.sleep runs no JavaScript, so the V8 interrupt
    // posted by terminate() is never delivered to it and the worker used to keep
    // sleeping until the deadline. The isolate now cancels the deadline of every
    // registered sleep, so the wait completes and the fiber unwinds.
    it('terminates a worker parked in coroutine.sleep', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'coroutine.sleep(30000);'
        ], done);
    });

    // The wait primitives park in native code too, and none of them holds an
    // isolate reference: the fiber's job is what keeps the isolate alive. A
    // teardown therefore has to complete the wait itself (Isolate::WaitEntry),
    // otherwise terminate() never settles and the worker thread leaks.
    it('terminates a worker parked in Event.wait', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'new coroutine.Event().wait();'
        ], done);
    });

    it('terminates a worker parked in Semaphore.wait', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'new coroutine.Semaphore(0).wait();'
        ], done);
    });

    it('terminates a worker parked in Condition.wait', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'new coroutine.Condition().wait();'
        ], done);
    });

    // CondVar::wait re-acquires the condition's lock before returning, and that
    // re-acquire is an ordinary Locker wait. When another fiber still owns the
    // lock at teardown, a plain notify would leave the woken waiter parked on
    // the lock forever (the owner is being terminated and never unlocks). The
    // teardown wake is abort_waiters(): the waiter returns without the mutex.
    it('terminates a worker whose condition waiter cannot re-acquire its lock', (ctx, done) => {
        const finish = doneOnce(done);
        let worker;
        const guard = setTimeout(() => {
            try {
                if (worker) {
                    const p = worker.terminate();
                    if (p && typeof p.catch === 'function')
                        p.catch(function () {});
                }
            } catch (e) {
            }
            finish(new Error('terminate() did not settle with a contended condition lock'));
        }, settleBudgetMs);

        worker = new Worker([
            'const { parentPort } = require("worker_threads");',
            "const coroutine = require('coroutine');",
            'const c = new coroutine.Condition();',
            // main holds the lock, the waiter queues for it
            'c.acquire();',
            'coroutine.start(() => { c.acquire(); c.wait(30000); });',
            'coroutine.sleep(50);',
            // hand the lock over so the waiter parks on the condition
            'c.release();',
            'coroutine.sleep(50);',
            // re-take it: the waiter cannot re-acquire after being woken
            'c.acquire();',
            'parentPort.postMessage("ready");',
            'coroutine.sleep(30000);'
        ].join('\n'), { eval: true });

        worker.once('error', (err) => {
            clearTimeout(guard);
            finish(err);
        });
        worker.once('message', (message) => {
            if (message !== 'ready')
                return;

            worker.terminate().then((code) => {
                clearTimeout(guard);
                try {
                    assert.strictEqual(code, 1);
                    finish();
                } catch (err) {
                    finish(err);
                }
            }, (err) => {
                clearTimeout(guard);
                finish(err);
            });
        });
    });

    // A lock wait cannot be completed by resuming the waiter: Locker transfers
    // ownership in unlock(), so the teardown has to take the waiter out of the
    // queue (Locker::abort) and the aborted acquire reports an error.
    it('terminates a worker parked in Lock.acquire', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'var l = new coroutine.Lock();',
            'coroutine.start(() => { l.acquire(); coroutine.sleep(30000); });',
            'coroutine.sleep(50);',
            'try { l.acquire(); } catch (e) {}'
        ], done);
    });

    it('terminates a worker parked in a sibling fiber join', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'coroutine.start(() => coroutine.sleep(30000)).join();'
        ], done);
    });

    it('terminates a worker parked in a sibling fiber Event.wait', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'coroutine.start(() => new coroutine.Event().wait());',
            'coroutine.sleep(30000);'
        ], done);
    });

    // A fiber that wakes from a park and registers the next wait must still be
    // terminated. The teardown closure cancels the V8 interrupt to make its own
    // V8 calls; a worker that was idle when terminate() posted it never saw it,
    // so a fresh interrupt has to be posted for the JS that resumes afterwards.
    it('terminates a worker that re-parks in a wait loop', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'while (true) { new coroutine.Event().wait(); }'
        ], done);
    });

    it('terminates a worker that loops back into coroutine.sleep', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'while (true) { coroutine.sleep(10); }'
        ], done);
    });

    // A message posted after the last 'message' listener (a once()) was removed
    // stays queued. terminate() closes the parent-side port from its async phase
    // on a pool thread; the close used to read the listener count there, which
    // builds a V8 handle from a null Isolate::current() and crashed.
    it('terminates a worker with an undelivered message queued', (ctx, done) => {
        const finish = doneOnce(done);
        let worker;
        let delay;
        let guard;

        const stopTimers = () => {
            clearTimeout(guard);
            clearTimeout(delay);
        };
        const stopWorker = () => {
            try {
                if (worker) {
                    const p = worker.terminate();
                    if (p && typeof p.catch === 'function')
                        p.catch(function () {});
                }
            } catch (e) {
            }
        };
        const fail = (err) => {
            stopTimers();
            stopWorker();
            finish(err);
        };

        guard = setTimeout(() => {
            fail(new Error('terminate() did not settle with a queued message'));
        }, settleBudgetMs);

        worker = new Worker([
            'const { parentPort } = require("worker_threads");',
            'setInterval(() => parentPort.postMessage("tick"), 30);'
        ].join('\n'), { eval: true });

        worker.once('error', fail);

        // The once() listener is removed before its callback runs, so the
        // following 30ms ticks queue behind it with no listener. Wait for the
        // first tick rather than assuming worker startup fits a fixed delay,
        // then give a few more ticks time to queue before terminate().
        worker.once('message', () => {
            delay = setTimeout(() => {
                worker.terminate().then((code) => {
                    stopTimers();
                    try {
                        assert.strictEqual(code, 1);
                        finish();
                    } catch (err) {
                        finish(err);
                    }
                }, (err) => {
                    stopTimers();
                    finish(err);
                });
            }, 100);
        });
    });

    // A JavaScript timer holds an activity entry, so the worker stays alive
    // until its deadline. The teardown has to end that transaction and release
    // the timer's V8 handles on a JS thread (the timer thread only cancels the
    // deadline), and the callback must not run after terminate().
    it('terminates a worker that still has a pending timer', (ctx, done) => {
        const finish = doneOnce(done);
        let worker;
        const guard = setTimeout(() => {
            try {
                if (worker) {
                    const p = worker.terminate();
                    if (p && typeof p.catch === 'function')
                        p.catch(function () {});
                }
            } catch (e) {
            }
            finish(new Error('terminate() did not settle with a pending timer'));
        }, settleBudgetMs);

        const wrapped = (err) => {
            clearTimeout(guard);
            finish(err);
        };

        // timer first, then 'ready': the parent terms only once the deadline
        // is armed inside the worker
        worker = new Worker([
            'const { parentPort } = require("worker_threads");',
            'setTimeout(() => parentPort.postMessage("fired"), 30000);',
            'parentPort.postMessage("ready");'
        ].join('\n'), { eval: true });

        terminateWhenReady(worker, {
            onReady: (message) => message === 'ready'
        }, wrapped);
    });

    // The timeout form of Semaphore.wait parks on a deadline token instead of
    // the bare semaphore; the teardown posts the permit that completes it.
    it('terminates a worker parked in a timed Semaphore.wait', (ctx, done) => {
        terminateBusyWorker([
            "const coroutine = require('coroutine');",
            'new coroutine.Semaphore(0).wait(30000);'
        ], done);
    });

    // process.exit() tears the isolate down from the worker thread itself
    // (exitFromInside) and goes through the same quiesce: the waits of every
    // sibling fiber must complete, otherwise the worker thread never unwinds
    // and the exit event never arrives.
    it('exits a worker that parks sibling fibers before process.exit', (ctx, done) => {
        const finish = doneOnce(done);
        let worker;
        const guard = setTimeout(() => {
            try {
                if (worker) {
                    const p = worker.terminate();
                    if (p && typeof p.catch === 'function')
                        p.catch(function () {});
                }
            } catch (e) {
            }
            finish(new Error('process.exit() did not settle with parked siblings'));
        }, settleBudgetMs);

        worker = new Worker([
            'const { parentPort } = require("worker_threads");',
            "const coroutine = require('coroutine');",
            'coroutine.start(() => coroutine.sleep(30000));',
            'coroutine.start(() => new coroutine.Event().wait());',
            'coroutine.sleep(50);',
            'parentPort.postMessage("ready");',
            'process.exit(0);'
        ].join('\n'), { eval: true });

        worker.once('error', (err) => {
            clearTimeout(guard);
            finish(err);
        });
        worker.once('exit', (code) => {
            clearTimeout(guard);
            try {
                // process.exit(N) keeps N; it is not the terminated code 1
                assert.strictEqual(code, 0);
                finish();
            } catch (err) {
                finish(err);
            }
        });
    });

    // P1: an unref()ed activity is still registered for teardown cancellation
    // but no longer keeps the process alive. Once the script returns the
    // worker must go idle and exit on its own, and the teardown cancels the
    // pending interval.
    it('exits a worker whose remaining activity is unref()ed', (ctx, done) => {
        const finish = doneOnce(done);
        let worker;
        const guard = setTimeout(() => {
            try {
                if (worker) {
                    const p = worker.terminate();
                    if (p && typeof p.catch === 'function')
                        p.catch(function () {});
                }
            } catch (e) {
            }
            finish(new Error('the unref()ed activity kept the worker alive'));
        }, settleBudgetMs);

        worker = new Worker([
            'const { parentPort } = require("worker_threads");',
            'setInterval(() => {}, 1000).unref();',
            'parentPort.postMessage("ready");'
        ].join('\n'), { eval: true });

        worker.once('error', (err) => {
            clearTimeout(guard);
            finish(err);
        });
        worker.once('exit', (code) => {
            clearTimeout(guard);
            try {
                assert.strictEqual(code, 0);
                finish();
            } catch (err) {
                finish(err);
            }
        });
    });

    // ---------- G4：worker.ref() / unref() 与父进程存活 ----------
    // Node 语义：ref'd worker 阻止父进程退出（父进程等它）；unref() 之后父进程不再等它
    // （worker 线程随进程退出被直接回收，不发 exit 事件）。ref()/unref() 幂等，重复调用无副作用。

    it('keeps the message channel working across unref() and ref()', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker(readyWorkerFile);

        worker.once('error', finish);

        const reply = (payload) => {
            worker.postMessage({ cmd: payload });
        };

        let step = 0;
        worker.on('message', (message) => {
            try {
                assert.strictEqual(message.kind, 'reply');
                step++;

                if (step === 1) {
                    // unref 只解除「父进程存活」的持有，不影响通道
                    worker.unref();
                    reply('after-unref');
                } else if (step === 2) {
                    // ref 恢复持有；重复 unref/ref 必须幂等
                    worker.ref();
                    worker.unref();
                    worker.unref();
                    worker.ref();
                    reply('after-ref');
                } else {
                    Promise.resolve(worker.terminate()).then(() => finish(), finish);
                }
            } catch (err) {
                finish(err);
            }
        });

        reply('first');
    });

    it('treats unref() on an exited worker as a no-op', (ctx, done) => {
        const finish = doneOnce(done);
        const worker = new Worker('process.exitCode = 0;', { eval: true });

        worker.once('error', finish);
        worker.once('exit', () => {
            try {
                // 已退出 → hold 已由 emitExit() 释放；此处 unref() 不得重复释放（refcount 不得下溢）
                worker.unref();
                worker.ref();
                worker.unref();
            } catch (err) {
                finish(err);
                return;
            }

            setTimeout(() => finish(), 50);
        });
    });

    it('does not make the parent wait for an unref()ed worker', (ctx, done) => {
        const finish = doneOnce(done);
        const liveFile = path.join(fixtureRoot, 'unref-live.js');
        const childFile = path.join(fixtureRoot, 'unref-parent.js');

        // worker 存活 10s：父进程若等待它，子进程不可能在预算内退出
        fs.writeFileSync(liveFile, 'setInterval(() => {}, 10000);\n', 'utf8');
        fs.writeFileSync(childFile, [
            "const { Worker } = require('worker_threads');",
            'const w = new Worker(process.argv[2]);',
            'w.on("exit", (code) => console.log("WORKER_EXIT:" + code));',
            'w.unref();',
            'process.on("beforeExit", () => console.log("BEFORE_EXIT"));',
            'console.log("PARENT_END");'
        ].join('\n'), 'utf8');

        const startedAt = Date.now();
        const child = child_process.spawn(process.execPath, [childFile, liveFile], { stdio: ['ignore', 'pipe', 'pipe'] });

        let stdout = '';
        let stderr = '';
        let settled = false;

        const settle = (err) => {
            if (settled)
                return;

            settled = true;
            clearTimeout(watchdog);
            try {
                child.kill();
            } catch (_) {
                // 已退出
            }
            finish(err);
        };

        const watchdog = setTimeout(() => {
            settle(new Error('parent process did not exit while only an unref()ed worker was left'));
        }, settleBudgetMs);

        child.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        child.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        child.on('error', (err) => settle(err));
        // 'close', not 'exit': the assertions read the collected stdout, and
        // 'exit' can fire while the tail of the output is still in the pipe
        // (visible on loaded/emulated runners; fibjs also emits 'close' only
        // after the process exited and stdout closed).
        child.on('close', (code) => {
            const elapsed = Date.now() - startedAt;

            try {
                assert.strictEqual(code, 0, 'child exit code (stderr: ' + stderr.trim() + ')');
                assert.ok(elapsed < 4000, 'parent should exit without waiting for the unref()ed worker, took ' + elapsed + 'ms');
                assert.ok(stdout.indexOf('PARENT_END') >= 0, 'parent finished its script: ' + stdout);
                assert.ok(stdout.indexOf('BEFORE_EXIT') >= 0, 'beforeExit must fire once only unref()ed workers are left: ' + stdout);
                // 进程退出直接回收 worker 线程：不发 exit 事件（与 Node 一致）
                assert.strictEqual(stdout.indexOf('WORKER_EXIT'), -1, 'unref()ed worker must not be waited for: ' + stdout);
                settle();
            } catch (err) {
                settle(err);
            }
        });
    });

    it('makes the parent wait again after ref() and observes the worker exit', (ctx, done) => {
        const finish = doneOnce(done);
        const liveFile = path.join(fixtureRoot, 'ref-live.js');
        const childFile = path.join(fixtureRoot, 'ref-parent.js');

        // worker 自然存活 ~900ms：ref'd 时父进程必须等它退出后才结束
        fs.writeFileSync(liveFile, 'setTimeout(() => {}, 900);\n', 'utf8');
        fs.writeFileSync(childFile, [
            "const { Worker } = require('worker_threads');",
            'const w = new Worker(process.argv[2]);',
            'w.on("exit", (code) => console.log("WORKER_EXIT:" + code));',
            'w.unref();',
            'w.ref();',
            'console.log("PARENT_END");'
        ].join('\n'), 'utf8');

        const startedAt = Date.now();
        const child = child_process.spawn(process.execPath, [childFile, liveFile], { stdio: ['ignore', 'pipe', 'pipe'] });

        let stdout = '';
        let stderr = '';
        let settled = false;

        const settle = (err) => {
            if (settled)
                return;

            settled = true;
            clearTimeout(watchdog);
            try {
                child.kill();
            } catch (_) {
                // 已退出
            }
            finish(err);
        };

        const watchdog = setTimeout(() => {
            settle(new Error('parent process did not exit after the ref()ed worker finished'));
        }, 6000);

        child.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        child.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        child.on('error', (err) => settle(err));
        child.on('close', (code) => {
            const elapsed = Date.now() - startedAt;

            try {
                assert.strictEqual(code, 0, 'child exit code (stderr: ' + stderr.trim() + ')');
                assert.ok(stdout.indexOf('PARENT_END') >= 0, 'parent finished its script: ' + stdout);
                // ref'd：父进程等到 worker 退出，且 exit 事件在脚本结束之后到达
                assert.ok(stdout.indexOf('WORKER_EXIT:0') >= 0, 'parent must wait for the ref()ed worker: ' + stdout);
                assert.ok(stdout.indexOf('PARENT_END') < stdout.indexOf('WORKER_EXIT'), 'worker exit must arrive after the parent script ended: ' + stdout);
                assert.ok(elapsed >= 800, 'parent must not exit before the ref()ed worker finished, took ' + elapsed + 'ms');
                settle();
            } catch (err) {
                settle(err);
            }
        });
    });

    it('re-runs beforeExit while an unref()ed worker stays alive', (ctx, done) => {
        const finish = doneOnce(done);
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

        const child = child_process.spawn(process.execPath, [childFile, liveFile], { stdio: ['ignore', 'pipe', 'pipe'] });

        let stdout = '';
        let stderr = '';
        let settled = false;

        const settle = (err) => {
            if (settled)
                return;

            settled = true;
            clearTimeout(watchdog);
            try {
                child.kill();
            } catch (_) {
                // 已退出
            }
            finish(err);
        };

        const watchdog = setTimeout(() => {
            settle(new Error('parent process did not exit after beforeExit re-armed new work'));
        }, settleBudgetMs);

        child.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        child.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        child.on('error', (err) => settle(err));
        // 'close' drains stdout before the text is asserted, see the note on
        // the first spawn test above.
        child.on('close', (code) => {
            try {
                assert.strictEqual(code, 0, 'child exit code (stderr: ' + stderr.trim() + ')');
                // Node 循环语义：unref'd worker 不阻止退出，但 beforeExit 里新安排的工作必须跑完
                const order = ['BEFORE_EXIT:1', 'TIMER', 'BEFORE_EXIT:2', 'EXIT:0:2'];
                let cursor = -1;
                for (const marker of order) {
                    const at = stdout.indexOf(marker);
                    assert.ok(at > cursor, 'expected ' + marker + ' in order, got: ' + stdout);
                    cursor = at;
                }
                settle();
            } catch (err) {
                settle(err);
            }
        });
    });
});
