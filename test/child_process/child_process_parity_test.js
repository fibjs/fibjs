var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var child_process = require('child_process');
var coroutine = require('coroutine');
var fs = require('fs');
var os = require('os');
var path = require('path');

const isWin32 = process.platform === 'win32';
const isIOS = process.platform === 'ios';

function waitFor(fn, ms) {
    var start = Date.now();
    var limit = ms || 5000;
    while (!fn() && Date.now() - start < limit)
        coroutine.sleep(1);
    return fn();
}

describe('child_process Node parity', () => {
    var tmpDir;
    var childScript;

    before(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-cp-parity-'));
        childScript = path.join(tmpDir, 'child.js');
        fs.writeFileSync(childScript, [
            "process.on('message', function (msg) {",
            "    if (msg && msg.cmd === 'info') {",
            "        process.send({ argv: process.argv, execArgv: process.execArgv, argv0: process.argv[0] });",
            "    } else if (msg && msg.cmd === 'echo') {",
            "        process.send({ value: msg.value });",
            "    }",
            "});"
        ].join('\n'));
    });

    after(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        test_util.cleanup();
    });

    it('spawn incomplete stdio array defaults missing entries to pipe', () => {
        var p = child_process.spawn(process.execPath,
            ['-e', 'console.log("OUT"); console.error("ERR")'],
            { stdio: ['pipe'] });

        assert.equal(p.stdio.length, 3);
        assert.exist(p.stdin);
        assert.exist(p.stdout);
        assert.exist(p.stderr);

        var out = p.stdout.readAll().toString();
        var err = p.stderr.readAll().toString();
        p.join();

        assert.equal(out, 'OUT\n');
        assert.equal(err, 'ERR\n');
        assert.equal(p.exitCode, 0);
    });

    it('spawn stdio array keeps the configured descriptor count beyond five', () => {
        var p = child_process.spawn(process.execPath, ['-e', '0'], {
            stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe', 'pipe', 'pipe', 'pipe']
        });

        assert.equal(p.stdio.length, 8);
        assert.isNull(p.stdio[0]);
        assert.isNull(p.stdio[2]);
        for (var i = 3; i < 8; i++)
            assert.exist(p.stdio[i]);

        p.join();
        assert.equal(p.exitCode, 0);
    });

    it('spawn accepts stdio channel and fd objects', { skip: isWin32 || isIOS }, () => {
        var tmp = path.join(tmpDir, 'fd-object.txt');
        var handle = fs.openSync(tmp, 'w');
        var fd = typeof handle === 'number' ? handle : handle.fd;
        var p;

        try {
            p = child_process.spawn(process.execPath,
                ['-e', 'console.log("fd-object")'],
                { stdio: ['ignore', { fd: fd }, 'pipe'] });
            p.join();
        } finally {
            if (typeof handle === 'number')
                fs.closeSync(handle);
            else
                handle.closeSync();
        }

        assert.equal(p.exitCode, 0);
        assert.equal(fs.readFileSync(tmp, 'utf8'), 'fd-object\n');
    });

    it('spawn rejects unknown stdio descriptors', () => {
        assert.throws(() => {
            child_process.spawn(process.execPath, ['-e', '0'], {
                stdio: ['bogus', 'pipe', 'pipe']
            });
        }, { code: 'ERR_INVALID_ARG_VALUE' });
    });

    it('spawn validates serialization and stdio fd values', () => {
        for (var options of [
            { serialization: 'bogus' },
            { stdio: 'ipc' },
            { stdio: [-1, 'ignore', 'ignore'] },
            { stdio: [{ fd: -1 }, 'ignore', 'ignore'] },
            { stdio: [{}, 'ignore', 'ignore'] }
        ]) {
            assert.throws(() => {
                child_process.spawn(process.execPath, ['-e', '0'], options);
            }, { code: 'ERR_INVALID_ARG_VALUE' });
        }
    });

    it('spawn exposes spawnfile, spawnargs and argv0', () => {
        var p = child_process.spawn(process.execPath, ['-e', 'console.log("argv0")'], {
            argv0: 'CUSTOM_ARGV0'
        });

        assert.equal(p.spawnfile, process.execPath);
        assert.deepEqual(p.spawnargs, ['CUSTOM_ARGV0', '-e', 'console.log("argv0")']);
        assert.equal(p.signalCode, null);
        assert.equal(p.channel, null);

        var out = p.stdout.readAll().toString();
        p.join();
        assert.equal(out, 'argv0\n');
        assert.equal(p.exitCode, 0);
    });

    it('spawn abort emits AbortError and sends killSignal', { skip: isWin32 || isIOS }, (ctx, done) => {
        var ac = new AbortController();
        ac.abort();

        var p = child_process.spawn(process.execPath,
            ['-e', 'setTimeout(() => {}, 500)'],
            { signal: ac.signal, killSignal: 'SIGKILL', stdio: 'ignore' });
        var events = [];

        p.on('spawn', () => events.push('spawn'));
        p.on('error', (err) => events.push('error:' + err.name + ':' + err.code));
        p.on('exit', (code, signal) => events.push('exit:' + code + ':' + signal));
        p.on('close', (code, signal) => {
            events.push('close:' + code + ':' + signal);
            try {
                assert.deepEqual(events, [
                    'spawn',
                    'error:AbortError:ABORT_ERR',
                    'exit:null:SIGKILL',
                    'close:null:SIGKILL'
                ]);
                assert.equal(p.killed, true);
                assert.equal(p.exitCode, null);
                assert.equal(p.signalCode, 'SIGKILL');
                done();
            } catch (err) {
                done(err);
            }
        });
    });

    it('spawn abort kills a running child and emits AbortError', { skip: isWin32 || isIOS }, (ctx, done) => {
        var ac = new AbortController();
        var p = child_process.spawn(process.execPath,
            ['-e', 'setTimeout(() => {}, 500)'],
            { signal: ac.signal, killSignal: 'SIGKILL', stdio: 'ignore' });
        var spawned = false;
        var error = null;
        var closed = false;
        var closeCode;
        var closeSignal;

        function finish() {
            if (!closed || !error)
                return;
            try {
                assert.equal(spawned, true);
                assert.equal(error.name, 'AbortError');
                assert.equal(error.code, 'ABORT_ERR');
                assert.equal(closeCode, null);
                assert.equal(closeSignal, 'SIGKILL');
                assert.equal(p.killed, true);
                assert.equal(p.exitCode, null);
                assert.equal(p.signalCode, 'SIGKILL');
                done();
            } catch (err) {
                done(err);
            }
        }

        p.on('spawn', () => {
            spawned = true;
            ac.abort();
        });
        p.on('error', (err) => {
            error = err;
            finish();
        });
        p.on('close', (code, signal) => {
            closed = true;
            closeCode = code;
            closeSignal = signal;
            finish();
        });
    });

    it('exec callback reports AbortError when the signal is already aborted', (ctx, done) => {
        var ac = new AbortController();
        ac.abort();
        var called = false;
        var closed = false;
        var callbackError = null;
        var eventError = null;

        var p = child_process.exec('echo abort', { signal: ac.signal }, (err) => {
            called = true;
            callbackError = err;
            finish();
        });

        p.on('error', (err) => {
            eventError = err;
            finish();
        });
        p.on('close', () => {
            closed = true;
            finish();
        });

        function finish() {
            if (!called || !closed || !eventError)
                return;
            try {
                assert.equal(callbackError.name, 'AbortError');
                assert.equal(callbackError.code, 'ABORT_ERR');
                assert.equal(eventError.name, 'AbortError');
                assert.equal(eventError.code, 'ABORT_ERR');
                done();
            } catch (err) {
                done(err);
            }
        }
    });

    it('sync APIs ignore an aborted signal', () => {
        var ac = new AbortController();
        ac.abort();

        var r = child_process.spawnSync(process.execPath,
            ['-e', 'console.log("sync-ok")'],
            { signal: ac.signal, encoding: 'utf8' });

        assert.equal(r.status, 0);
        assert.equal(r.signal, null);
        assert.equal(r.error, undefined);
        assert.equal(r.stdout, 'sync-ok\n');
    });

    it('sync APIs reject ipc and report ETIMEDOUT for timeouts', () => {
        assert.throws(() => {
            child_process.spawnSync(process.execPath, ['-e', '0'], {
                stdio: ['ignore', 'ignore', 'ignore', 'ipc']
            });
        }, { code: 'ERR_IPC_SYNC_FORK' });

        var r = child_process.spawnSync(process.execPath,
            ['-e', 'setTimeout(() => {}, 500)'],
            { timeout: 100 });
        assert.equal(r.status, null);
        assert.equal(r.signal, 'SIGTERM');
        assert.equal(r.error.code, 'ETIMEDOUT');
        assert.equal(r.error.path, process.execPath);

        assert.throws(() => {
            child_process.execFileSync(process.execPath,
                ['-e', 'setTimeout(() => {}, 500)'],
                { timeout: 100 });
        }, (err) => {
            assert.equal(err.code, 'ETIMEDOUT');
            assert.equal(err.status, null);
            assert.equal(err.signal, 'SIGTERM');
            return true;
        });
    });

    it('ssh helper decodes utf8 output and reports remote failures', { skip: isWin32 || isIOS }, () => {
        var fakeSsh = path.join(tmpDir, 'ssh');
        fs.writeFileSync(fakeSsh, [
            '#!/bin/sh',
            'if [ "$4" = "fail" ]; then',
            '    echo "remote fail" >&2',
            '    exit 2',
            'fi',
            'echo "remote: $4"'
        ].join('\n') + '\n');
        fs.chmodSync(fakeSsh, 0o755);

        var oldPath = process.env.PATH;
        process.env.PATH = tmpDir + (oldPath ? path.delimiter + oldPath : '');
        try {
            var run = child_process.ssh('user@host');
            assert.equal(run`echo hi`, 'remote: echo hi');
            assert.throws(() => {
                run`fail`;
            }, (err) => {
                assert.equal(err.code, 'ERR_CHILD_PROCESS_STDIO');
                assert.equal(err.message, 'remote fail');
                return true;
            });
        } finally {
            if (oldPath === undefined)
                delete process.env.PATH;
            else
                process.env.PATH = oldPath;
        }
    });

    it('sh callback runs asynchronously and reports command failures', () => {
        var called = false;
        var result = null;
        var ret = child_process.sh(['echo ', ''], 'hi', (err, out) => {
            called = true;
            result = { err: err, out: out };
        });

        assert.ok(ret instanceof child_process.ChildProcess);
        assert.equal(called, false);
        assert.ok(waitFor(() => called));
        assert.equal(result.err, null);
        assert.equal(result.out, 'hi');

        var errorCalled = false;
        var errorInfo = null;
        var ret2 = child_process.sh(['exit ', ''], '3', (err, out) => {
            errorCalled = true;
            errorInfo = { err: err, out: out };
        });

        assert.ok(ret2 instanceof child_process.ChildProcess);
        assert.ok(waitFor(() => errorCalled));
        assert.equal(errorInfo.err.code, 'ERR_CHILD_PROCESS_STDIO');
    });

    it('spawnSync captures extra piped stdio descriptors in output', () => {
        var script = 'var fs=require("fs");fs.writeSync(1,"out\\n");fs.writeSync(2,"err\\n");fs.writeSync(3,"fd3\\n");fs.writeSync(4,"fd4\\n");';
        var r = child_process.spawnSync(process.execPath, ['-e', script], {
            stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe']
        });

        assert.equal(r.status, 0);
        assert.equal(r.stderr.toString(), 'err\n');
        assert.equal(r.output.length, 5);
        assert.isNull(r.output[0]);
        assert.equal(r.output[1].toString(), 'out\n');
        assert.equal(r.output[2].toString(), 'err\n');
        assert.equal(r.output[3].toString(), 'fd3\n');
        assert.equal(r.output[4].toString(), 'fd4\n');

        var r2 = child_process.spawnSync(process.execPath,
            ['-e', 'var fs=require("fs");fs.writeSync(1,"out\\n");fs.writeSync(2,"err\\n");fs.writeSync(3,"fd3\\n");'], {
                stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
                encoding: 'utf8'
            });
        assert.equal(r2.status, 0);
        assert.equal(r2.stdout, 'out\n');
        assert.deepEqual(r2.output, [null, 'out\n', 'err\n', 'fd3\n']);

        var r3 = child_process.spawnSync(process.execPath,
            ['-e', 'require("fs").writeSync(1,"only\\n")'], {
                stdio: ['ignore', 'pipe', 'pipe', 'ignore'],
                encoding: 'utf8'
            });
        assert.equal(r3.status, 0);
        assert.equal(r3.output.length, 4);
        assert.equal(r3.output[1], 'only\n');
        assert.isNull(r3.output[3]);
    });

    it('spawnSync drains large extra descriptor output without deadlock', () => {
        var script = 'require("fs").writeSync(3,"x".repeat(200000));';
        var r = child_process.spawnSync(process.execPath, ['-e', script], {
            stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
            encoding: 'utf8',
            timeout: 5000
        });

        assert.equal(r.status, 0);
        assert.equal(r.error, undefined);
        assert.equal(r.output.length, 4);
        assert.isNull(r.output[1]);
        assert.isNull(r.output[2]);
        assert.equal(r.output[3].length, 200000);
    });

    it('spawnSync enforces maxBuffer on extra descriptor output', () => {
        var script = 'require("fs").writeSync(3,"x".repeat(4096));';
        var r = child_process.spawnSync(process.execPath, ['-e', script], {
            stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
            encoding: 'utf8',
            maxBuffer: 1024
        });

        assert.equal(r.error.code, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
        assert.equal(r.output.length, 4);
        assert.equal(typeof r.output[3], 'string');
        assert.ok(r.output[3].length <= 1024);
    });

    it('execFileSync command error output includes extra descriptors', () => {
        var script = 'var fs=require("fs");fs.writeSync(1,"out\\n");fs.writeSync(2,"err\\n");fs.writeSync(3,"fd3\\n");process.exit(4);';

        assert.throws(() => {
            child_process.execFileSync(process.execPath, ['-e', script], {
                stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
                encoding: 'utf8'
            });
        }, (err) => {
            assert.equal(err.status, 4);
            assert.equal(err.stdout, 'out\n');
            assert.equal(err.stderr, 'err\n');
            assert.equal(err.output.length, 4);
            assert.deepEqual(err.output, [null, 'out\n', 'err\n', 'fd3\n']);
            return true;
        });
    });

    it('sync helpers give EOF on stdin when no input is given', () => {
        var reader = 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log("eof:"+s.length));';

        var r = child_process.spawnSync(process.execPath, ['-e', reader], {
            encoding: 'utf8',
            timeout: 2000
        });
        assert.equal(r.status, 0);
        assert.equal(r.error, undefined);
        assert.equal(r.stdout, 'eof:0\n');

        var out = child_process.execFileSync(process.execPath, ['-e', reader], {
            encoding: 'utf8',
            timeout: 2000
        });
        assert.equal(out, 'eof:0\n');
    });

    it('run honors shell, ignores sync signal and reports callback abort', () => {
        assert.equal(child_process.run('exit 0', [], { shell: true }), 0);
        if (!isWin32)
            assert.equal(child_process.run('exit 0', [], { shell: '/bin/sh' }), 0);

        var ac = new AbortController();
        ac.abort();
        assert.equal(child_process.run(process.execPath, ['-e', '0'], {
            signal: ac.signal
        }), 0);
    });

    it('run callback reports AbortError and returns a ChildProcess', (ctx, done) => {
        var ac = new AbortController();
        ac.abort();

        var child = child_process.run(process.execPath, ['-e', '0'], {
            signal: ac.signal
        }, (err) => {
            try {
                assert.ok(child instanceof child_process.ChildProcess);
                assert.equal(err.name, 'AbortError');
                assert.equal(err.code, 'ABORT_ERR');
                done();
            } catch (e) {
                done(e);
            }
        });
        assert.ok(child instanceof child_process.ChildProcess);
    });

    it('run callback spawn failure returns ChildProcess and emits error/close', (ctx, done) => {
        var callbackErr = null;
        var errorEvent = null;
        var closeEvent = null;

        function finish() {
            if (!callbackErr || !errorEvent || !closeEvent)
                return;
            try {
                assert.equal(callbackErr.code, 'ENOENT');
                assert.equal(errorEvent.code, 'ENOENT');
                assert.equal(closeEvent.code, callbackErr.errno);
                assert.equal(closeEvent.signal, null);
                assert.equal(child.exitCode, callbackErr.errno);
                assert.equal(child.signalCode, null);
                done();
            } catch (e) {
                done(e);
            }
        }

        var child = child_process.run('definitely-not-a-command-xyz', [], (err) => {
            callbackErr = err;
            finish();
        });
        assert.ok(child instanceof child_process.ChildProcess);
        child.on('error', (err) => {
            errorEvent = err;
            finish();
        });
        child.on('close', (code, signal) => {
            closeEvent = { code: code, signal: signal };
            finish();
        });
    });

    it('fork supports execArgv, execPath and channel metadata', () => {
        var p = child_process.fork(childScript, ['a'], {
            silent: true,
            execPath: process.execPath,
            execArgv: ['--no-deprecation']
        });

        assert.equal(p.spawnfile, process.execPath);
        assert.deepEqual(p.spawnargs, [
            process.execPath,
            '--no-deprecation',
            childScript,
            'a'
        ]);
        assert.equal(p.stdio.length, 4);
        assert.isNull(p.stdio[3]);
        assert.exist(p.channel);

        var info = null;
        var disconnected = false;
        p.on('message', (msg) => info = msg);
        p.on('disconnect', () => disconnected = true);
        assert.equal(p.send({ cmd: 'info' }), true);
        assert.ok(waitFor(() => info));

        assert.deepEqual(info.execArgv, ['--no-deprecation']);
        assert.deepEqual(info.argv, [process.execPath, childScript, 'a']);

        assert.equal(p.kill(), true);
        p.join();
        assert.equal(p.channel, null);
        assert.ok(waitFor(() => disconnected));
        assert.equal(p.exitCode, null);
        assert.equal(p.signalCode, 'SIGTERM');
    });

    it('fork validates stdio ipc and serialization synchronously', () => {
        assert.throws(() => {
            child_process.fork(childScript, { stdio: ['ignore', 'ignore', 'ignore'] });
        }, { code: 'ERR_CHILD_PROCESS_IPC_REQUIRED' });

        assert.throws(() => {
            child_process.fork(childScript, { stdio: 'ipc' });
        }, { code: 'ERR_INVALID_ARG_VALUE' });

        assert.throws(() => {
            child_process.fork(childScript, { serialization: 'bogus' });
        }, { code: 'ERR_INVALID_ARG_VALUE' });
    });

    it('fork spawn failure is delivered as an asynchronous error event', () => {
        var err = null;
        var closed = false;
        var p = child_process.fork(childScript, {
            silent: true,
            execPath: path.join(tmpDir, 'no-such-executable')
        });

        p.on('error', (e) => err = e);
        p.on('close', () => closed = true);

        assert.ok(waitFor(() => err && closed));
        assert.equal(err.code, 'ENOENT');
        assert.equal(p.exitCode, err.errno);
        assert.equal(p.signalCode, null);
    });

    it('fork serialization advanced supports structured values', () => {
        var p = child_process.fork(childScript, {
            silent: true,
            serialization: 'advanced'
        });
        var received = null;
        p.on('message', (msg) => received = msg);

        var value = {
            map: new Map([['a', 1]]),
            set: new Set([1, 2]),
            big: 123n
        };
        value.self = value;

        assert.equal(p.send({ cmd: 'echo', value: value }), true);
        assert.ok(waitFor(() => !!received));

        var v = received.value;
        assert.ok(v.map instanceof Map);
        assert.equal(v.map.get('a'), 1);
        assert.ok(v.set instanceof Set);
        assert.equal(v.set.has(2), true);
        assert.equal(v.big, 123n);
        assert.strictEqual(v.self, v);

        p.kill();
        p.join();
    });

    it('fork ignores inherited NODE_CHANNEL_FD and FIBJS_IPC_SERIALIZATION', () => {
        var p = child_process.fork(childScript, {
            silent: true,
            serialization: 'advanced',
            env: Object.assign({}, process.env, {
                NODE_CHANNEL_FD: '99',
                FIBJS_IPC_SERIALIZATION: 'x'.repeat(100)
            })
        });
        var received = null;
        p.on('message', (msg) => received = msg);

        var value = new Map([['k', 1]]);
        assert.equal(p.send({ cmd: 'echo', value: value }), true);
        assert.ok(waitFor(() => !!received));
        assert.ok(received.value instanceof Map);
        assert.equal(received.value.get('k'), 1);

        p.kill();
        p.join();
    });

    it('kill returns a boolean and rejects unknown signal names', () => {
        var p = child_process.spawn(process.execPath,
            ['-e', 'setTimeout(() => {}, 500)'],
            { stdio: 'ignore' });

        assert.equal(p.kill('SIGTERM'), true);
        p.join();
        assert.equal(p.kill(), false);
        assert.throws(() => p.kill('SIGBOGUS'), { code: 'ERR_UNKNOWN_SIGNAL' });

        if (!isWin32) {
            assert.equal(p.exitCode, null);
            assert.equal(p.signalCode, 'SIGTERM');
            assert.equal(p.join(), -15);
        }
    });

    it('send returns a boolean, calls back asynchronously and reports closed channels', () => {
        var p = child_process.fork(childScript, { silent: true });
        var errorCodes = [];
        var callbackDone = false;
        var callbackError = 'unset';

        p.on('error', (err) => errorCodes.push(err.code));

        assert.equal(p.send({ cmd: 'info' }, (err) => {
            callbackDone = true;
            callbackError = err;
        }), true);
        assert.ok(waitFor(() => callbackDone));
        assert.equal(callbackError, null);

        assert.equal(p.connected, true);
        assert.exist(p.channel);
        p.disconnect();
        assert.equal(p.connected, false);
        assert.equal(p.channel, null);

        assert.equal(p.send('closed'), false);
        assert.ok(waitFor(() => errorCodes.indexOf('ERR_IPC_CHANNEL_CLOSED') >= 0));

        var secondCallback = false;
        var secondError = null;
        assert.equal(p.send('closed2', (err) => {
            secondCallback = true;
            secondError = err;
        }), false);
        assert.ok(waitFor(() => secondCallback));
        assert.equal(secondError.code, 'ERR_IPC_CHANNEL_CLOSED');

        p.kill();
        p.join();
    });

    it('send reports JSON serialization errors asynchronously', () => {
        var p = child_process.fork(childScript, { silent: true });
        var events = [];
        var callbackError = null;
        var callbackCalled = false;

        p.on('error', (err) => events.push(err));
        var cyclic = {};
        cyclic.self = cyclic;

        var ret;
        assert.doesNotThrow(() => {
            ret = p.send(cyclic, (err) => {
                callbackCalled = true;
                callbackError = err;
            });
        });
        assert.equal(ret, false);
        assert.ok(waitFor(() => callbackCalled && events.length > 0));
        assert.equal(callbackError.name, 'TypeError');
        assert.equal(events[0].name, 'TypeError');

        p.kill();
        p.join();
    });
});
