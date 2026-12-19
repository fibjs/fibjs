// Signal option/signal-death/command-runner cases moved out of
// child_process_test.js to keep the files under the line budget.
var { describe, it, xit, before, after } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

const child_process = require('child_process');
var coroutine = require("coroutine");
var fs = require('fs');
var path = require('path');
var json = require('json');
var net = require('net');
var http = require('http');
var io = require('io');
var os = require('os');

const isWin32 = process.platform === "win32";
const isIOS = process.platform === "ios";
const isAndroid = process.platform === 'android';

// An ENOENT system error carries the libuv number on Windows and the POSIX
// errno everywhere else (Node reports the same values).
const ENOENT_ERRNO = isWin32 ? -4058 : -2;
const supportsPosixStdioFd = !isWin32 && !isIOS;

var envKeys = require('../_helpers/process/const.env_keys.js');

function getFdCount() {
    if (isWin32 || isIOS)
        return null;

    try {
        return fs.readdir('/dev/fd').length;
    } catch (e) {
        return null;
    }
}

describe("signals", () => {
    var cmd;

    before(() => {
        cmd = process.execPath;
    });

    after(test_util.cleanup);


    describe("signal option", { skip: isIOS }, () => {
        it("spawn with already aborted signal", () => {
            var controller = new AbortController();
            controller.abort();

            var result = child_process.spawn(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_signal_test.js")
            ], {
                signal: controller.signal
            });

            assert.notEqual(result.pid, 0);
            result.join();
            assert.strictEqual(result.killed, true);
        });

        it("spawn with signal aborted during execution", () => {
            var controller = new AbortController();

            // Abort the signal after a short delay
            setTimeout(() => {
                controller.abort();
            }, 100);

            var result = child_process.spawn(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_long_running.js")
            ], {
                signal: controller.signal
            });

            assert.notEqual(result.pid, 0);
            assert.strictEqual(result.exitCode, null);
            result.join();
            assert.strictEqual(result.killed, true);
        });

        it("spawn with signal never aborted", () => {
            var controller = new AbortController();

            var result = child_process.spawn(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
                "arg1",
                "arg2"
            ], {
                signal: controller.signal
            });

            // Normal execution should work fine
            assert.notEqual(result.pid, 0);
            assert.strictEqual(result.exitCode, null);
            result.join();
            assert.strictEqual(result.killed, false);
            assert.deepEqual(JSON.parse(result.stdout.read().toString()), [
                cmd, path.join(__dirname, "..", "_helpers", "process", "exec2.js"), "arg1", "arg2"
            ]);
        });

        it("spawn signal abort sends SIGTERM to child process", () => {
            var controller = new AbortController();

            // Start a long-running process and abort it
            setTimeout(() => {
                controller.abort();
            }, 100);

            var result = child_process.spawn(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_long_running.js")
            ], {
                signal: controller.signal,
                encoding: 'utf8'
            });

            assert.notEqual(result.pid, 0);
            assert.strictEqual(result.exitCode, null);
            result.join();
            assert.strictEqual(result.killed, true);
        });

        it("spawn with signal option encoding", () => {
            var controller = new AbortController();
            controller.abort();

            var result = child_process.spawn(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_signal_test.js")
            ], {
                signal: controller.signal,
                encoding: 'utf8'
            });

            assert.notEqual(result.pid, 0);
            result.join();
            assert.strictEqual(result.killed, true);
        });

        it("spawn with immediate abort stress", { skip: isWin32 || isIOS }, () => {
            for (var i = 0; i < 50; i++) {
                var controller = new AbortController();
                var p = child_process.spawn(cmd, [
                    '-e', 'setTimeout(() => {}, 200)'
                ], {
                    signal: controller.signal,
                    killSignal: 'SIGKILL',
                    stdio: 'ignore'
                });
                p.on('error', () => { });

                controller.abort();
                p.join();

                assert.strictEqual(p.killed, true);
                assert.strictEqual(p.exitCode, null);
                assert.strictEqual(p.signalCode, 'SIGKILL');
            }
        });
    });

    // Node-compatible exit/close event args when the child is killed by a signal.
    // Node baseline: both events emit (null, signalName). fibjs used to emit
    // (0, signalName) on 'exit' (code 0 masked the crash) and (-11, signalName)
    // on 'close' (negative signal value as code).
    describe("signal death", { skip: process.platform == "win32" || isIOS }, () => {
        function spawnKillMe() {
            return child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_kill_me.js')], {
                stdio: 'ignore'
            });
        }

        function captureEvents(p) {
            var events = [];
            p.on('exit', (code, signal) => events.push(['exit', code, signal]));
            p.on('close', (code, signal) => events.push(['close', code, signal]));
            return events;
        }

        function waitBothEvents(events) {
            for (var i = 0; i < 100 && events.length < 2; i++)
                coroutine.sleep(10);
            return events;
        }

        it("normal exit 0 reports (0, null) on exit and close", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_spawn_event.js')], {
                stdio: 'ignore'
            });
            var events = captureEvents(p);
            p.join();
            assert.deepEqual(waitBothEvents(events), [
                ['exit', 0, null],
                ['close', 0, null]
            ]);
        });

        it("custom exit code 124 reports (124, null) on exit and close", () => {
            var p = child_process.spawn(cmd, ['-e', 'process.exit(124)'], {
                stdio: 'ignore'
            });
            var events = captureEvents(p);
            p.join();
            assert.deepEqual(waitBothEvents(events), [
                ['exit', 124, null],
                ['close', 124, null]
            ]);
        });

        it("killed by SIGKILL reports (null, SIGKILL) on exit and close", () => {
            var p = spawnKillMe();
            var events = captureEvents(p);
            coroutine.sleep(200); // Ensure the child is running
            p.kill('SIGKILL');
            p.join();
            assert.deepEqual(waitBothEvents(events), [
                ['exit', null, 'SIGKILL'],
                ['close', null, 'SIGKILL']
            ]);
        });

        // The android arm64 CI runs the bionic binary under qemu emulation.
        // There the crash path cannot complete: bionic's crash handler fails
        // to spawn its debuggerd dispatch thread ("failed to spawn debuggerd
        // dispatch thread: Invalid argument") and exits the process with code
        // 1 instead of dying by the signal, so the parent side cannot observe
        // SIGSEGV (the native android x64 runner dies by the signal as usual).
        // The SIGKILL case above still covers the signal-death reporting.
        it("killed by SIGSEGV reports (null, SIGSEGV) on exit and close", { skip: isAndroid && process.arch === 'arm64' }, () => {
            var p = spawnKillMe();
            var events = captureEvents(p);
            coroutine.sleep(200); // Ensure the child is running
            p.kill('SIGSEGV');
            p.join();
            assert.deepEqual(waitBothEvents(events), [
                ['exit', null, 'SIGSEGV'],
                ['close', null, 'SIGSEGV']
            ]);
        });

        it("join returns negative signal code for signal death", () => {
            var p = spawnKillMe();
            coroutine.sleep(200); // Ensure the child is running
            p.kill('SIGKILL');
            assert.equal(p.join(), -9);
        });
    });

    // The command runner (`fibjs <script>`) behaves like a shell wrapper: the
    // exit status of the script decides ours, and a termination signal sent to
    // the wrapper has to be forwarded to the script instead of killing fibjs
    // behind its back. See plans/npm-cli-alignment-2026-10-10.md (A5).
    describe("command runner and signals", { skip: isWin32 || isIOS }, () => {
        var runnerDir;

        function captureEvents(p) {
            var events = [];
            p.on('exit', (code, signal) => events.push(['exit', code, signal]));
            p.on('close', (code, signal) => events.push(['close', code, signal]));
            return events;
        }

        function waitBothEvents(events) {
            for (var i = 0; i < 100 && events.length < 2; i++)
                coroutine.sleep(50);
            return events;
        }

        // `pgrep` exits 1 when nothing matches: an empty result means no leftover.
        // The pattern's first character becomes a bracket expression, otherwise
        // the shell running pgrep matches its own command line (it contains the
        // pattern text: `sh -c 'pgrep -f "sleep 25"'`) and the check can never
        // come back empty.
        function leftovers(pattern) {
            var out;
            try {
                out = child_process.execSync('pgrep -f "[' + pattern[0] + ']' + pattern.slice(1) + '"');
            } catch (e) {
                return '';
            }
            return String(out).trim();
        }

        before(() => {
            runnerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-runner-signal-'));

            fs.writeFileSync(path.join(runnerDir, 'package.json'), json.encode({
                name: 'fibjs-runner-signal',
                version: '1.0.0',
                scripts: {
                    // the script kills itself, the wrapper has to die the same way
                    killself: 'node killself.js',
                    // a script the wrapper only survives by forwarding the signal
                    hold: 'sleep 25'
                }
            }));

            fs.writeFileSync(path.join(runnerDir, 'killself.js'),
                'process.kill(process.pid, "SIGTERM");\n');
        });

        after(() => {
            try {
                fs.rmSync(runnerDir, { recursive: true, force: true });
            } catch (e) {
                // best effort
            }
        });

        it("wrapper dies by the signal that killed its script", () => {
            var p = child_process.spawn(cmd, ['killself'], { cwd: runnerDir, stdio: 'ignore' });
            var events = captureEvents(p);
            p.join();

            assert.deepEqual(waitBothEvents(events), [
                ['exit', null, 'SIGTERM'],
                ['close', null, 'SIGTERM']
            ]);
        });

        it("SIGTERM sent to the wrapper reaches the script it runs", () => {
            var p = child_process.spawn(cmd, ['hold'], { cwd: runnerDir, stdio: 'ignore' });
            var events = captureEvents(p);

            // wait until the script really is inside `sleep 25`: the wrapper
            // has to boot first (an emulated target needs more than a second,
            // a fixed sleep would race)
            var t0 = Date.now();
            while (leftovers('sleep 25') === '' && Date.now() - t0 < 20000)
                coroutine.sleep(50);
            assert.notEqual(leftovers('sleep 25'), '', "the script's sleep should be running");

            p.kill('SIGTERM');
            p.join();

            assert.deepEqual(waitBothEvents(events), [
                ['exit', null, 'SIGTERM'],
                ['close', null, 'SIGTERM']
            ]);

            // the shell's process group dies with it; a slow target may need a
            // moment to reap the sleep
            t0 = Date.now();
            while (leftovers('sleep 25') !== '' && Date.now() - t0 < 5000)
                coroutine.sleep(50);
            assert.equal(leftovers('sleep 25'), '', "the script's sleep must be gone");
        });
    });

    it("unref", { skip: isIOS }, () => {
        var t1 = new Date().getTime();
        // Start the main script that will spawn child process and call unref
        var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.unref_main.js')], {
            stdio: 'pipe'
        });

        var stdout = new io.BufferedStream(p.stdout);
        var output = stdout.readLines();

        // Find "main process exit" message
        var mainExitIndex = -1;
        for (var i = 0; i < output.length; i++) {
            if (output[i] === "main process exit") {
                mainExitIndex = i;
                break;
            }
        }

        // Verify that "main process exit" message exists
        assert.notEqual(mainExitIndex, -1, "main process exit message should be found");

        // Verify that "main process exit" is not the first output
        assert.greaterThan(mainExitIndex, 0, "main process exit should not be the first output");

        // Verify that "main process exit" is not the last output
        assert.lessThan(mainExitIndex, output.length - 1, "main process exit should not be the last output");

        var hasChildOutput = false;
        for (var i = 0; i < output.length; i++) {
            if (output[i].includes("sub process running")) {
                hasChildOutput = true;
                break;
            }
        }
        assert.isTrue(hasChildOutput, "should have child process output");
    });
});

