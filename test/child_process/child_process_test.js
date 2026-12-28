var { describe, it, before, after } = require('node:test');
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

// `cat`, `tr` and `true` are POSIX tools: a plain Windows box (and the Windows
// runner used for the suite) has no Git usr/bin on PATH, so the stdin cases are
// driven through the fibjs binary itself instead of a system command.
const stdinEcho = path.join(__dirname, '..', '_helpers', 'process', 'exec.stdin_echo.js');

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

describe("spawn, exec and stdio", () => {
    var cmd;

    before(() => {
        cmd = process.execPath;
    });

    after(test_util.cleanup);

    it("failed spawn has no killable pid", () => {
        var p = child_process.spawn('/nonexistent/fibjs-child-test', []);
        p.on('error', () => { });

        assert.equal(p.pid, -1);
        assert.equal(p.kill('SIGKILL'), false);
    });

    it("fibjs --version output via pipe (not TTY)", () => {
        // When stdout is a pipe (not TTY), printf/puts use full buffering.
        // If --version or --help calls _exit() without fflush(stdout),
        // the output buffer is lost and the command produces no output.
        var ret = child_process.execFileSync(cmd, ["--version"]);
        var version = ret.toString().trim();
        assert.ok(version.length > 0, "fibjs --version should output version via pipe, got: " + JSON.stringify(version));
        assert.ok(version.startsWith("v"), "fibjs --version output should start with 'v', got: " + version);
    });

    it("fibjs -v output via pipe (not TTY)", () => {
        var ret = child_process.execFileSync(cmd, ["-v"]);
        var version = ret.toString().trim();
        assert.ok(version.length > 0, "fibjs -v should output version via pipe, got: " + JSON.stringify(version));
        assert.ok(version.startsWith("v"), "fibjs -v output should start with 'v', got: " + version);
    });

    it("fibjs --help output via pipe (not TTY)", () => {
        var ret = child_process.execFileSync(cmd, ["--help"]);
        var help = ret.toString().trim();
        assert.ok(help.length > 0, "fibjs --help should output help text via pipe, got: " + JSON.stringify(help));
        assert.ok(help.indexOf("Usage") >= 0, "fibjs --help should contain 'Usage'");
    });

    it("stdout", () => {
        var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')]);
        var stdout = new io.BufferedStream(bs.stdout);

        assert.equal(stdout.readLine(), "exec testing....");

        var t0 = new Date().getTime();

        stdout.readLine();
        assert.equal(stdout.readLine(), "console.print....");
        assert.closeTo(new Date().getTime() - t0, 1000, 500);

        stdout.readLine();
        assert.equal(stdout.readLine(), "console.print....");
        assert.closeTo(new Date().getTime() - t0, 2000, 500);

        var stderr = new io.BufferedStream(bs.stderr);
        assert.deepEqual(stderr.readLines(), [
            "warn exec testing....",
            "error exec testing...."
        ]);
    });

    it("stdio streams stay valid across spawn/exit/kill stress", { skip: isWin32 || isIOS }, () => {
        for (var i = 0; i < 50; i++) {
            var p = child_process.spawn(cmd, ['-e', 'console.log("ok")'], {
                stdio: 'pipe'
            });
            p.on('error', () => { });

            var stdout = p.stdout;
            var stderr = p.stderr;
            var stdin = p.stdin;
            assert.ok(stdout && stderr && stdin);

            if (i % 2)
                p.kill('SIGKILL');

            var out = stdout.readAll();
            p.join();

            assert.ok(p.exitCode === 0 || p.signalCode === 'SIGKILL');
            if (i % 2 === 0)
                assert.equal(out.toString(), 'ok\n');
        }
    });

    describe("ChildProcess::std[xx].fd", () => {
        it("ChildProcess::stdin.fd", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')]);
            var stdin = new io.BufferedStream(bs.stdin);

            assert.isDefined(stdin.fd);
            assert.ok(stdin.fd > 2 || stdin.fd < 0);
        });

        it("ChildProcess::stdout.fd", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')]);
            var stdout = new io.BufferedStream(bs.stdout);

            assert.isDefined(stdout.fd);
            assert.ok(stdout.fd > 2 || stdout.fd < 0);
        });

        it("ChildProcess::stderr.fd", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')]);
            var stderr = new io.BufferedStream(bs.stderr);

            assert.isDefined(stderr.fd);
            assert.ok(stderr.fd > 2 || stderr.fd < 0);
        });
    });

    describe("stdout/stderr", () => {
        it("SubProcess::stderr/stdout exist", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')]);

            assert.exist(bs.stdout);
            assert.exist(bs.stderr);
        });

        it("stdout output", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdout.js')]);
            var stdout = new io.BufferedStream(bs.stdout);

            assert.equal(stdout.readLine(), "exec testing....");

            var t0 = new Date().getTime();

            stdout.readLine();
            var offsets = []
            offsets[0] = new Date().getTime() - t0;
            assert.closeTo(offsets[0], 1000, 500);

            // The helper writes `console.print....` and a blank line after the
            // first timestamp; the second timestamp is two lines later.
            stdout.readLine();
            stdout.readLine();
            stdout.readLine();
            offsets[1] = new Date().getTime() - t0;
            assert.closeTo(offsets[1], 2000, 1000);
        });

        it("stderr output", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stderr.js')]);
            var stderr = new io.BufferedStream(bs.stderr);

            assert.equal(stderr.readLine(), "exec testing....");

            var t0 = new Date().getTime();

            stderr.readLine();
            var offsets = []
            offsets[0] = new Date().getTime() - t0;
            assert.closeTo(offsets[0], 1000, 500);

            // The helper writes a blank line after the first timestamp; the
            // second timestamp follows it.
            stderr.readLine();
            stderr.readLine();
            offsets[1] = new Date().getTime() - t0;
            assert.closeTo(offsets[1], 2000, 1000);
        });

        it("console stdout output", () => {
            var status = child_process.run(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdout.js')]);
            assert.equal(status, 0);
        });

        it("sequential stdin write", () => {
            // Tests: parent writes 10 chunks with delay between each, child reads all synchronously
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdin_seq_write.js')]);
            var str = "";
            coroutine.sleep(100);
            for (var i = 0; i < 10; i++) {
                coroutine.sleep(10);
                var id = test_util.makeid(10);
                str += id;
                bs.stdin.write(id);
            }
            var str1 = bs.stdout.read(100).toString();
            assert.equal(str, str1);
        });

        it("bulk write with parallel read", () => {
            // Tests: parent writes all data at once, child reads via 10 parallel read(10) calls
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdin_parallel_read.js')]);
            var str = "";
            for (var i = 0; i < 10; i++) {
                str += test_util.makeid(10);
            }
            coroutine.sleep(100);
            bs.stdin.write(str);
            var str1 = bs.stdout.read(100).toString();
            assert.equal(str, str1);
        });

        it("rapid stdin write", () => {
            // Tests: parent writes 10 chunks without sleep, child reads all synchronously
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdin_seq_write.js')]);
            var str = "";
            coroutine.sleep(100);
            for (var i = 0; i < 10; i++) {
                var id = test_util.makeid(10);
                str += id;
                bs.stdin.write(id);
            }
            var str1 = bs.stdout.read(100).toString();
            assert.equal(str, str1);
        })
    });

    if (!isWin32)
        describe("pty", () => {
            it("basic pty functionality", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdout.js')], {
                    stdio: 'pty'
                });
                var stdout = new io.BufferedStream(bs.stdout);

                // Function to strip ANSI escape sequences for ConPTY compatibility
                function stripAnsi(str) {
                    return str.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
                }

                if (isWin32) {
                    var line = stdout.readLine();
                    var cleanLine = stripAnsi(line);
                    assert.equal(cleanLine, "exec testing....");
                } else
                    assert.equal(stdout.readLine(), "exec testing....");

                var t0 = new Date().getTime();

                stdout.readLine();
                var offsets = []
                offsets[0] = new Date().getTime() - t0;
                assert.closeTo(offsets[0], 1000, 500);

                stdout.readLine();
                offsets[1] = new Date().getTime() - t0;
                assert.closeTo(offsets[1], 2000, 1000);
            });

            it("pty with custom initial size", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_simple_test.js')], {
                    stdio: 'pty',
                    cols: 100,
                    rows: 30
                });

                // Check that the process has the specified dimensions
                assert.equal(bs.cols, 100);
                assert.equal(bs.rows, 30);

                var stdout = new io.BufferedStream(bs.stdout);

                // Function to strip ANSI escape sequences for ConPTY compatibility
                function stripAnsi(str) {
                    return str.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
                }

                if (isWin32) {
                    var line = stdout.readLine();
                    var cleanLine = stripAnsi(line);
                    assert.equal(cleanLine, "PTY_TEST_OUTPUT");
                } else {
                    assert.equal(stdout.readLine(), "PTY_TEST_OUTPUT");
                }

                bs.join();
                assert.equal(bs.exitCode, 42);
            });

            it("pty default size", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_simple_test.js')], {
                    stdio: 'pty'
                });

                // Default size should be 80x24
                assert.equal(bs.cols, 80);
                assert.equal(bs.rows, 24);

                bs.join();
            });

            it("pty resize functionality", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_resize_test.js')], {
                    stdio: 'pty',
                    cols: 80,
                    rows: 24
                });
                try {
                    var stdout = new io.BufferedStream(bs.stdout);
                    function cleanLine(line) {
                        // Strip ANSI sequences for Windows ConPTY; remove
                        // carriage return for Unix PTY.
                        return isWin32
                            ? line.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
                            : line.replace(/\r$/, '');
                    }

                    // Check initial size
                    assert.equal(bs.cols, 80);
                    assert.equal(bs.rows, 24);

                    // Read initial size output
                    assert.equal(cleanLine(stdout.readLine()), "RESIZE:80x24");

                    // Resize the PTY
                    bs.resize(120, 40);

                    // Check that resize was successful
                    assert.equal(bs.cols, 120);
                    assert.equal(bs.rows, 40);

                    // Read resize notification on a helper fiber so a slow
                    // emulated CI target cannot leave the main fiber blocked
                    // in readLine() past the test budget.
                    var resizeLine = null;
                    var readerDone = new coroutine.Event();
                    coroutine.start(function () {
                        try {
                            while (true) {
                                var line = stdout.readLine();
                                if (line === null)
                                    break;
                                line = cleanLine(line);
                                if (line.includes("RESIZE:120x40")) {
                                    resizeLine = line;
                                    break;
                                }
                            }
                        } catch (e) { }
                        readerDone.set();
                    });

                    // Should have received resize notification
                    assert.ok(test_util.waitUntil(function () { return readerDone.isSet(); }, 20000),
                        'timed out waiting for the resize notification');
                    assert.ok(resizeLine, `Expected resize notification, got: ${resizeLine}`);

                    // Test another resize
                    bs.resize(60, 20);
                    assert.equal(bs.cols, 60);
                    assert.equal(bs.rows, 20);
                } finally {
                    // Clean up
                    try { bs.kill(); } catch (_) { }
                    try { bs.join(); } catch (_) { }
                }
            });

            it("pty resize with invalid parameters", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_simple_test.js')], {
                    stdio: 'pty',
                    cols: 80,
                    rows: 24
                });

                // Test invalid resize parameters
                // invalid resize -> RangeError (out of the value range)
                assert.throws(() => {
                    bs.resize(0, 24);
                }, { name: 'RangeError', code: 'ERR_OUT_OF_RANGE', number: 20013 });

                assert.throws(() => {
                    bs.resize(80, 0);
                }, { name: 'RangeError', code: 'ERR_OUT_OF_RANGE', number: 20013 });

                assert.throws(() => {
                    bs.resize(-10, 24);
                }, { name: 'RangeError', code: 'ERR_OUT_OF_RANGE', number: 20013 });

                assert.throws(() => {
                    bs.resize(80, -5);
                }, { name: 'RangeError', code: 'ERR_OUT_OF_RANGE', number: 20013 });

                // Valid resize should work
                assert.doesNotThrow(() => {
                    bs.resize(80, 24);
                });

                bs.join();
            });

            it("pty resize on non-pty process should fail", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_simple_test.js')], {
                    stdio: 'pipe'
                });

                // Resize should fail on non-PTY process
                // resize on a non-PTY process -> PTY-only error
                assert.throws(() => {
                    bs.resize(80, 24);
                }, { message: 'resize() only available in PTY mode' });

                bs.join();
            });

            it("cols and rows getters", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_simple_test.js')], {
                    stdio: 'pty',
                    cols: 90,
                    rows: 35
                });

                // Check getter properties
                assert.equal(bs.cols, 90);
                assert.equal(bs.rows, 35);

                // Resize and check again
                bs.resize(110, 50);
                assert.equal(bs.cols, 110);
                assert.equal(bs.rows, 50);

                bs.join();
            });

            it("cols and rows getters on non-pty process", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'pty_simple_test.js')], {
                    stdio: 'pipe'
                });

                // cols and rows should throw error for non-PTY processes
                // cols on a non-PTY process -> PTY-only error
                assert.throws(() => {
                    var cols = bs.cols;
                }, { message: 'cols property only available in PTY mode' });

                // rows on a non-PTY process -> PTY-only error
                assert.throws(() => {
                    var rows = bs.rows;
                }, { message: 'rows property only available in PTY mode' });

                bs.join();
            });

            it("console.log and stdout.write ordering", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.stdout_console_order.js')], {
                    stdio: 'pty'
                });
                var stdout = new io.BufferedStream(bs.stdout);

                // Strip ANSI escape sequences and trailing \r from pty output
                function cleanLine(str) {
                    return str.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\r$/, '');
                }

                var lines = [];
                for (var i = 0; i < 40; i++) {
                    var line = stdout.readLine();
                    if (line !== null)
                        lines.push(cleanLine(line));
                }

                // Verify console.log always appears before its paired stdout.write
                for (var i = 0; i < 20; i++) {
                    assert.equal(lines[i * 2], 'console-' + i, 'console-' + i + ' order wrong');
                    assert.equal(lines[i * 2 + 1], 'stdout-' + i, 'stdout-' + i + ' order wrong');
                }

                bs.join();
            });
        });

    it("stdin/stdout", () => {
        var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec1.js')]);
        var stdout = new io.BufferedStream(bs.stdout);

        bs.stdin.write("hello, exec1" + os.EOL);
        assert.equal(stdout.readLine(), "hello, exec1");
    });

    it("fork", () => {
        var bs = child_process.fork(path.join(__dirname, '..', '_helpers', 'process', 'exec1.js'), {
            stdio: "pipe"
        });
        var stdout = new io.BufferedStream(bs.stdout);

        bs.stdin.write("hello, exec1" + os.EOL);
        assert.equal(stdout.readLine(), "hello, exec1");
    });

    it("spawn error carries node compatible fields", (ctx, done) => {
        const cp = child_process.spawn('definitely-not-a-command-xyz', ['--flag']);
        let gotError = false;

        cp.on('error', (err) => {
            try {
                assert.ok(err instanceof Error);
                assert.equal(err.code, 'ENOENT');
                assert.equal(err.errno, ENOENT_ERRNO);
                assert.equal(err.syscall, 'spawn definitely-not-a-command-xyz');
                assert.equal(err.path, 'definitely-not-a-command-xyz');
                assert.equal(err.args.command, 'definitely-not-a-command-xyz');
                assert.equal(err.args.argv, '["--flag"]');
                gotError = true;
            } catch (e) {
                done(e);
            }
        });

        cp.on('close', (code, signal) => {
            try {
                assert.equal(gotError, true, 'spawn failure must emit an error event');
                assert.equal(signal, null);
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("spawnSync error carries node compatible fields", () => {
        var r = child_process.spawnSync('definitely-not-a-command-xyz', ['--flag']);

        assert.ok(r.error);
        assert.equal(r.error.code, 'ENOENT');
        assert.equal(r.error.errno, ENOENT_ERRNO);
        assert.equal(r.error.syscall, 'spawn definitely-not-a-command-xyz');
        assert.equal(r.error.path, 'definitely-not-a-command-xyz');
        assert.equal(r.error.args.argv, '["--flag"]');
    });

    it("execFile callback error carries node compatible fields", (ctx, done) => {
        child_process.execFile('definitely-not-a-command-xyz', ['--flag'], (err) => {
            try {
                assert.ok(err instanceof Error);
                assert.equal(err.code, 'ENOENT');
                assert.equal(err.syscall, 'spawn definitely-not-a-command-xyz');
                assert.equal(err.path, 'definitely-not-a-command-xyz');
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFile callback spawn failure emits error and close events", (ctx, done) => {
        var events = [];
        var cp = child_process.execFile('definitely-not-a-command-xyz', ['--flag'], (err) => {
            events.push('callback:' + err.code);
        });

        cp.on('error', (err) => {
            events.push('error:' + err.code);
        });
        cp.on('close', (code, signal) => {
            events.push('close:' + code + ':' + signal);
            try {
                assert.deepEqual(events, [
                    'callback:ENOENT',
                    'error:ENOENT',
                    'close:' + ENOENT_ERRNO + ':null'
                ]);
                assert.equal(cp.exitCode, ENOENT_ERRNO);
                assert.equal(cp.signalCode, null);
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFile gives empty strings, not null, for empty output", (ctx, done) => {
        child_process.execFile(cmd, ['-e', '0'], (err, stdout, stderr) => {
            try {
                assert.ok(!err);
                assert.strictEqual(stdout, '');
                assert.strictEqual(stderr, '');
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFile gives empty Buffers for empty output with encoding:'buffer'", (ctx, done) => {
        child_process.execFile(cmd, ['-e', '0'], { encoding: 'buffer' }, (err, stdout, stderr) => {
            try {
                assert.ok(!err);
                assert.ok(Buffer.isBuffer(stdout), 'stdout is a Buffer: ' + typeof stdout);
                assert.ok(Buffer.isBuffer(stderr), 'stderr is a Buffer: ' + typeof stderr);
                assert.strictEqual(stdout.length, 0);
                assert.strictEqual(stderr.length, 0);
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFile callback receives Node ExecException fields on non-zero exit", (ctx, done) => {
        child_process.execFile(cmd, ['-e', 'console.log("out"); console.error("err"); process.exit(4)'],
            function (err, stdout, stderr) {
                try {
                    assert.equal(arguments.length, 3);
                    assert.ok(err instanceof Error);
                    assert.equal(err.code, 4);
                    assert.equal(err.killed, false);
                    assert.equal(err.signal, null);
                    assert.equal(err.cmd, cmd);
                    assert.equal(stdout, "out\n");
                    assert.equal(stderr, "err\n");
                    done();
                } catch (e) {
                    done(e);
                }
            });
    });

    // Windows has no POSIX signal death: killing a child yields an exit code
    // and signal stays null, so signal reporting is a POSIX-only contract.
    it("execFile callback reports signal death", { skip: isWin32 }, (ctx, done) => {
        child_process.execFile(cmd, ['-e', 'process.kill(process.pid, "SIGKILL")'], (err) => {
            try {
                assert.ok(err instanceof Error);
                assert.equal(err.signal, "SIGKILL");
                assert.equal(err.code, null);
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFile maxBuffer kills the child and reports the Node error", (ctx, done) => {
        child_process.execFile(cmd, ['-e', 'console.log("x".repeat(2000))'], { maxBuffer: 64 }, (err, stdout, stderr) => {
            try {
                assert.ok(err instanceof Error);
                assert.equal(err.code, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
                assert.equal(err.message, 'maxBuffer length exceeded');
                assert.equal(err.killed, true);
                assert.strictEqual(stdout, '');
                assert.strictEqual(stderr, '');
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFile shell option runs through the shell", (ctx, done) => {
        child_process.execFile("echo", ["hello"], { shell: true, encoding: 'utf8' }, (err, stdout, stderr) => {
            try {
                assert.equal(err, null);
                assert.equal(stdout, "hello" + os.EOL);
                assert.equal(stderr, "");
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFileSync maxBuffer throws ERR_CHILD_PROCESS_STDIO_MAXBUFFER", () => {
        assert.throws(() => {
            child_process.execFileSync(cmd, ['-e', 'console.log("x".repeat(2000))'], { maxBuffer: 64 });
        }, (err) => {
            assert.equal(err.code, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
            assert.equal(err.killed, true);
            return true;
        });
    });

    // The child exits before the grandchild overflows stdout, so the kill
    // requested by the collector fails with ESRCH (deterministically on
    // Windows, where the exit event can be handled before the pipe data).
    it("execFile maxBuffer reports killed when the child already exited", (ctx, done) => {
        var helper = path.join(__dirname, '..', '_helpers', 'process', 'exec_bg_output.js');
        child_process.execFile(cmd, [helper], { maxBuffer: 64 }, (err) => {
            try {
                assert.equal(err.code, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
                assert.equal(err.killed, true);
                done();
            } catch (e) {
                done(e);
            }
        });
    });

    it("execFileSync maxBuffer reports killed when the child already exited", () => {
        var helper = path.join(__dirname, '..', '_helpers', 'process', 'exec_bg_output.js');
        assert.throws(() => {
            child_process.execFileSync(cmd, [helper], { maxBuffer: 64 });
        }, (err) => {
            assert.equal(err.code, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
            assert.equal(err.killed, true);
            return true;
        });
    });

    it("spawnSync shell option keeps Node result shape", () => {
        var r = child_process.spawnSync("echo hello", { shell: true, encoding: "utf8" });
        assert.equal(r.status, 0);
        assert.equal(r.signal, null);
        assert.equal(r.stdout, "hello" + os.EOL);
    });

    it("execFileSync returns an empty Buffer for empty output", () => {
        var out = child_process.execFileSync(cmd, ['-e', '0']);
        assert.ok(Buffer.isBuffer(out));
        assert.strictEqual(out.length, 0);
    });

    it("spawnSync gives empty strings or Buffers for empty output", () => {
        var out = child_process.spawnSync(cmd, ['-e', '0']);
        assert.ok(Buffer.isBuffer(out.stdout));
        assert.strictEqual(out.stdout.length, 0);
        assert.strictEqual(out.stderr.length, 0);

        var text = child_process.spawnSync(cmd, ['-e', '0'], { encoding: 'utf8' });
        assert.strictEqual(text.stdout, '');
        assert.strictEqual(text.stderr, '');
    });

    describe("fork silent option", () => {
        var silentChild = path.join(__dirname, '..', '_helpers', 'process', 'exec_silent.js');
        var silentHarness = path.join(__dirname, '..', '_helpers', 'process', 'exec_silent_harness.js');

        // inherit 模式的用例不需要子进程打印，加静默标记避免污染套件日志
        function quietEnv() {
            var env = {};
            Object.keys(process.env).forEach(k => env[k] = process.env[k]);
            env.CP_SILENT_QUIET = '1';
            return env;
        }

        it("silent:true pipes child stdio", () => {
            var p = child_process.fork(silentChild, { silent: true });

            // silent:true 时 stdin/stdout/stderr 都是管道
            assert.exist(p.stdin);
            assert.exist(p.stdout);
            assert.exist(p.stderr);

            var stdout = new io.BufferedStream(p.stdout);
            var stderr = new io.BufferedStream(p.stderr);

            assert.deepEqual(stdout.readLines(), [
                "silent-out-1",
                "silent-out-2"
            ]);
            assert.deepEqual(stderr.readLines(), [
                "silent-err-1",
                "silent-err-2"
            ]);

            p.join();
            assert.equal(p.exitCode, 0);
        });

        it("silent:true child output is not written to parent stdio", () => {
            // 通过 harness 监控父进程侧的输出：harness 以 silent:true fork 子进程，
            // 若 silent 失效，子进程的输出会原样泄漏到 harness 的 stdout/stderr，
            // 外层 spawnSync 捕获后即可发现。harness 自身只上报 base64 编码的
            // 管道内容（HARNESS-OUT/HARNESS-ERR），因此任何非 HARNESS- 行都
            // 只能是泄漏的子进程输出。
            var r = child_process.spawnSync(cmd, [silentHarness]);
            assert.equal(r.status, 0, "harness 应正常退出（silent 失效时退出码为 2）");

            // fibjs 同步 API 的空输出为 null（node 为 ''），统一按空串处理
            var out = r.stdout == null ? '' : r.stdout.toString('utf8');
            var err = r.stderr == null ? '' : r.stderr.toString('utf8');

            // stderr 必须为空：子进程的任何 stderr 泄漏都会出现在这里
            assert.equal(err, '', "子进程 stderr 泄漏到了父进程 stderr: " + JSON.stringify(err));

            // stdout 只允许 HARNESS-OUT:/HARNESS-ERR: 两行报告
            var lines = out.split('\n').filter(l => l.length > 0);
            var leaked = lines.filter(l => !/^HARNESS-(OUT|ERR):[A-Za-z0-9+/=]*$/.test(l));
            assert.deepEqual(leaked, [], "子进程输出泄漏到了父进程 stdout: " + JSON.stringify(leaked));

            // 管道内容应完整到达（base64 解码后与预期一致）
            var payload = { OUT: '', ERR: '' };
            lines.forEach(l => {
                var m = /^HARNESS-(OUT|ERR):(.*)$/.exec(l);
                if (m)
                    payload[m[1]] += m[2];
            });
            var outText = Buffer.from(payload.OUT, 'base64').toString('utf8');
            var errText = Buffer.from(payload.ERR, 'base64').toString('utf8');
            assert.deepEqual(outText.split('\n').filter(l => l.length > 0), ["silent-out-1", "silent-out-2"]);
            assert.deepEqual(errText.split('\n').filter(l => l.length > 0), ["silent-err-1", "silent-err-2"]);
        });

        it("default fork inherits stdio", () => {
            var p = child_process.fork(silentChild, { env: quietEnv() });

            assert.equal(p.stdin, null);
            assert.equal(p.stdout, null);
            assert.equal(p.stderr, null);

            p.join();
            assert.equal(p.exitCode, 0);
        });

        it("silent:false inherits stdio", () => {
            var p = child_process.fork(silentChild, { silent: false, env: quietEnv() });

            assert.equal(p.stdin, null);
            assert.equal(p.stdout, null);
            assert.equal(p.stderr, null);

            p.join();
            assert.equal(p.exitCode, 0);
        });

        it("explicit stdio overrides silent", () => {
            var p = child_process.fork(silentChild, {
                silent: true,
                stdio: 'inherit',
                env: quietEnv()
            });

            // Node 语义：提供 stdio 时 silent 不生效
            assert.equal(p.stdin, null);
            assert.equal(p.stdout, null);
            assert.equal(p.stderr, null);

            p.join();
            assert.equal(p.exitCode, 0);
        });

        it("silent:true keeps ipc channel working", () => {
            var p = child_process.fork(silentChild, { silent: true });
            var got = false;

            p.on('message', m => {
                if (m === 'ready')
                    got = true;
            });

            for (var i = 0; i < 2000 && !got; i++)
                coroutine.sleep(1);

            assert.equal(got, true);

            p.join();
            assert.equal(p.exitCode, 0);
        });
    });

    const isAndroid = process.platform === 'android';
    
    if (!process.env.QEMU_LD_PREFIX && !isAndroid) {
        it("exec with input", () => {
            // POSIX only: the shell form needs `cat` and `tr`. The {input}
            // plumbing itself is covered on Windows by execFileSync below,
            // which reads stdin through the fibjs binary.
            if (isWin32)
                return;

            var ret = child_process.execSync("cat", { input: "hello from exec\n", encoding: "utf8" });
            assert.equal(ret, "hello from exec\n");

            var ret = child_process.execSync("cat | tr a-z A-Z", { input: "lowercase\n", encoding: "utf8" });
            assert.equal(ret, "LOWERCASE\n");
        });

        it("exec", () => {
            var ret = child_process.execSync(isWin32 ? "set a=100" : "export a=100", { encoding: "utf8" });
            assert.equal(ret, "");

            var ret = child_process.execSync("echo hello", { encoding: "utf8" });
            assert.equal(ret, "hello" + os.EOL);

            if (isWin32) {
                var ret = child_process.execSync(`echo "hello world"`, { encoding: "utf8" });
                assert.equal(ret, `"hello world"\r\n`);

                var ret = child_process.execSync(`echo "hello "world""`, { encoding: "utf8" });
                assert.equal(ret, `"hello "world""\r\n`);
            } else {
                var ret = child_process.execSync(`echo "hello world"`, { encoding: "utf8" });
                assert.equal(ret, `hello world\n`);

                var ret = child_process.execSync(`echo "hello "world""`, { encoding: "utf8" });
                assert.equal(ret, `hello world\n`);
            }
        });

        it("exec returns ChildProcess immediately and reports through callback", (ctx, done) => {
            var cp = child_process.exec("echo hello", function (err, stdout, stderr) {
                try {
                    assert.equal(arguments.length, 3);
                    assert.equal(err, null);
                    assert.equal(stdout, "hello" + os.EOL);
                    assert.equal(stderr, "");
                    assert.ok(cp instanceof child_process.ChildProcess);
                    done();
                } catch (e) {
                    done(e);
                }
            });
            assert.ok(cp instanceof child_process.ChildProcess);
        });

        it("sh", () => {
            const $ = child_process.sh;

            var ret = $`echo hello`;
            assert.equal(ret, "hello");

            var word = "world";
            var ret = $`echo ${word}`;
            assert.equal(ret, "world");

            var hello = "hello";
            var ret = $`echo ${hello} ${word}`;
            assert.equal(ret, "hello world");

            var o = { a: 1, b: 2 };
            var ret = $`echo ${o}`;
            assert.equal(ret, '[object Object]');

            var a = [1, 2, 3];
            var ret = $`echo ${a}`;
            assert.equal(ret, '1 2 3');

            // unknown command through the shell tag -> the shell's error surfaces
            assert.throws(() => {
                $`echo1 100`;
            }, { code: 'ERR_CHILD_PROCESS_STDIO', number: 20011 });
        });

        it("execSync with input", () => {
            // POSIX only, same reason as "exec with input".
            if (isWin32)
                return;

            // string input
            var ret = child_process.execSync("cat", { input: "hello from execSync\n" });
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "hello from execSync\n");

            // Buffer input
            var ret = child_process.execSync("cat", { input: Buffer.from("buffer execSync\n") });
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "buffer execSync\n");

            // input to shell command via stdin
            var ret = child_process.execSync("cat | tr a-z A-Z", { input: "lowercase\n" });
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "LOWERCASE\n");
        });

        it("execSync", () => {
            // Test successful execSync
            var ret = child_process.execSync("echo hello");
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "hello" + os.EOL);

            // Test execSync with encoding
            var ret = child_process.execSync("echo world", { encoding: 'utf8' });
            assert.equal(ret, "world" + os.EOL);

            // Test execSync error case
            // execSync non-zero exit -> Node-style "Command failed" error object
            assert.throws(() => {
                child_process.execSync("exit 1");
            }, (error) => {
                assert.equal(error.name, 'Error');
                assert.ok(String(error.message).indexOf('Command failed:') === 0, 'message: ' + error.message);
                assert.equal(error.status, 1);
                assert.equal(error.signal, null);
                assert.ok(error.hasOwnProperty('stdout'));
                assert.ok(error.hasOwnProperty('stderr'));
                assert.ok(error.hasOwnProperty('output'));
                assert.equal(error.output.length, 3);
                assert.equal(error.output[0], null);
                return true;
            });

            // Test execSync with command not found
            assert.throws(() => {
                child_process.execSync("nonexistent_command_12345");
            }, (error) => {
                assert.equal(error.name, 'Error');
                assert.ok(String(error.message).indexOf('Command failed:') === 0, 'message: ' + error.message);
                if (isWin32) {
                    assert.equal(error.status, 1);
                } else {
                    assert.equal(error.status, 127);
                }
                assert.equal(error.signal, null);
                assert.ok(Buffer.isBuffer(error.stderr));
                var stderrStr = error.stderr.toString();
                assert.ok(stderrStr.includes("command not found") ||
                    stderrStr.includes("not found") ||
                    stderrStr.includes("not recognized"));
                return true;
            });

            if (isWin32) {
                var ret = child_process.execSync(`echo "hello world"`);
                assert.ok(Buffer.isBuffer(ret));
                assert.equal(ret.toString(), `"hello world"\r\n`);
            } else {
                var ret = child_process.execSync(`echo "hello world"`);
                assert.ok(Buffer.isBuffer(ret));
                assert.equal(ret.toString(), `hello world\n`);
            }
        });

        it("execFileSync with input", () => {
            // string input
            var ret = child_process.execFileSync(cmd, [stdinEcho], { input: "hello from execFileSync\n" });
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "hello from execFileSync\n");

            // Buffer input
            var ret = child_process.execFileSync(cmd, [stdinEcho], { input: Buffer.from("buffer execFileSync\n") });
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "buffer execFileSync\n");

            // empty input
            var ret = child_process.execFileSync(cmd, [stdinEcho], { input: "" });
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.length, 0);

            // input without args array (options as the second argument) needs an
            // executable that echoes stdin by itself, which `cmd` has no
            // equivalent for.
            if (!isWin32) {
                var ret = child_process.execFileSync("cat", { input: "no args array\n" });
                assert.ok(Buffer.isBuffer(ret));
                assert.equal(ret.toString(), "no args array\n");
            }
        });

        it("execFileSync", () => {
            // Test successful execFileSync
            var ret = child_process.execFileSync(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_sync_success.js")
            ]);
            assert.ok(Buffer.isBuffer(ret));
            assert.equal(ret.toString(), "execSync success output\n");

            // Test execFileSync with encoding
            var ret = child_process.execFileSync(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_sync_success.js")
            ], { encoding: 'utf8' });
            assert.equal(ret, "execSync success output\n");

            // Test execFileSync with arguments
            var ret = child_process.execFileSync(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_file_sync.js"),
                "arg1", "arg2"
            ]);
            assert.ok(Buffer.isBuffer(ret));
            assert.ok(ret.toString().includes('["arg1","arg2"]'));

            // Test execFileSync error case
            assert.throws(() => {
                child_process.execFileSync(cmd, [
                    path.join(__dirname, "..", "_helpers", "process", "exec_sync_error.js")
                ]);
            }, (error) => {
                assert.equal(error.status, 1);
                assert.equal(error.signal, null);
                assert.ok(Buffer.isBuffer(error.stdout));
                assert.ok(Buffer.isBuffer(error.stderr));
                assert.ok(error.stdout.toString().includes("execSync stdout before error"));
                assert.ok(error.stderr.toString().includes("execSync stderr error message"));
                assert.ok(error.hasOwnProperty('output'));
                assert.equal(error.output.length, 3);
                assert.equal(error.output[0], null);
                return true;
            });

            // Test execFileSync with different exit code
            assert.throws(() => {
                child_process.execFileSync(cmd, [
                    path.join(__dirname, "..", "_helpers", "process", "exec_file_sync_error.js")
                ]);
            }, (error) => {
                assert.equal(error.name, 'Error');
                assert.ok(String(error.message).indexOf('Command failed:') === 0, 'message: ' + error.message);
                assert.equal(error.status, 42);
                assert.equal(error.signal, null);
                assert.ok(Buffer.isBuffer(error.stdout));
                assert.ok(Buffer.isBuffer(error.stderr));
                assert.ok(error.stdout.toString().includes("execFileSync stdout"));
                assert.ok(error.stderr.toString().includes("execFileSync stderr"));
                return true;
            });

            // Test execFileSync with stdio inherit
            var ret = child_process.execFileSync(cmd, [
                path.join(__dirname, "..", "_helpers", "process", "exec_sync_success.js")
            ], {
                stdio: "inherit"
            });
            assert.equal(ret, null);

            // Test execFileSync with env option
            assert.throws(() => {
                child_process.execFileSync(cmd, [
                    path.join(__dirname, "..", "_helpers", "process", "exec4.js")
                ], {
                    env: {
                        QEMU_LD_PREFIX: process.env.QEMU_LD_PREFIX,
                        test_env_var: "test_value"
                    }
                });
            }, (error) => {
                assert.equal(error.name, 'Error');
                assert.ok(String(error.message).indexOf('Command failed:') === 0, 'message: ' + error.message);
                // iOS returns different exit status
                if (!isIOS) {
                    assert.equal(error.status, 4);
                    assert.ok(Buffer.isBuffer(error.stdout));
                    var env = json.decode(error.stdout.toString());
                    assert.equal(env.test_env_var, "test_value");
                }
                return true;
            });
        });
    }

    if (!isWin32 && !process.env.QEMU_LD_PREFIX && !isAndroid) {
        describe("timeout", () => {
            it("execFile with timeout", () => {
                var t = Date.now();
                assert.throws(() => {
                    child_process.execFileSync("sleep", ["10"], { timeout: 500 });
                }, (err) => {
                    assert.equal(err.signal, "SIGTERM");
                    assert.equal(err.code, "ETIMEDOUT");
                    return true;
                });
                var elapsed = Date.now() - t;
                assert.ok(elapsed < 10000);
            });

            it("execFile without timeout completes normally", () => {
                var result = child_process.execFileSync("echo", ["hello"], { timeout: 0, encoding: "utf8" });
                assert.equal(result.trim(), "hello");
            });

            it("exec with timeout", () => {
                var t = Date.now();
                assert.throws(() => {
                    child_process.execSync("sleep 10", { timeout: 500 });
                }, (err) => {
                    assert.equal(err.signal, "SIGTERM");
                    assert.equal(err.code, "ETIMEDOUT");
                    return true;
                });
                var elapsed = Date.now() - t;
                assert.ok(elapsed < 10000);
            });

            it("spawnSync with timeout", () => {
                var t = Date.now();
                var result = child_process.spawnSync("sleep", ["10"], { timeout: 500 });
                var elapsed = Date.now() - t;
                assert.equal(result.signal, "SIGTERM");
                assert.equal(result.status, null);
                assert.equal(result.error.code, "ETIMEDOUT");
                assert.ok(result.error.errno < 0);
                assert.ok(elapsed < 10000);
            });

            it("execSync with timeout throws", () => {
                assert.throws(() => {
                    child_process.execSync("sleep 10", { timeout: 500 });
                }, (err) => {
                    assert.equal(err.code, "ETIMEDOUT");
                    assert.equal(err.signal, "SIGTERM");
                    assert.equal(err.status, null);
                    return true;
                });
            });

            it("execFileSync with timeout throws", () => {
                assert.throws(() => {
                    child_process.execFileSync("sleep", ["10"], { timeout: 500 });
                }, (err) => {
                    assert.equal(err.code, "ETIMEDOUT");
                    assert.equal(err.signal, "SIGTERM");
                    assert.equal(err.status, null);
                    return true;
                });
            });

            it("custom killSignal", () => {
                assert.throws(() => {
                    child_process.execFileSync("sleep", ["10"], {
                        timeout: 500,
                        killSignal: "SIGKILL"
                    });
                }, (err) => {
                    assert.equal(err.signal, "SIGKILL");
                    return true;
                });
            });

            it("process completes before timeout", () => {
                var result = child_process.execFileSync("echo", ["done"], { timeout: 5000, encoding: "utf8" });
                assert.equal(result.trim(), "done");
            });

            it("run with timeout", () => {
                var t = Date.now();
                var exitCode = child_process.run("sleep", ["10"], { timeout: 500 });
                var elapsed = Date.now() - t;
                assert.equal(exitCode, -15);
                assert.ok(elapsed < 10000);
            });

            it("run with custom killSignal", () => {
                var exitCode = child_process.run("sleep", ["10"], {
                    timeout: 500,
                    killSignal: "SIGKILL"
                });
                assert.equal(exitCode, -9);
            });

            it("run completes before timeout", () => {
                var exitCode = child_process.run("echo", ["done"], { timeout: 5000 });
                assert.equal(exitCode, 0);
            });

            it("spawn with timeout", () => {
                var t = Date.now();
                var cp = child_process.spawn("sleep", ["10"], { timeout: 500 });
                cp.join();
                var elapsed = Date.now() - t;
                assert.equal(cp.exitCode, null);
                assert.equal(cp.signalCode, "SIGTERM");
                assert.equal(cp.join(), -15);
                assert.ok(elapsed < 10000);
            });

            it("spawn with custom killSignal", () => {
                var cp = child_process.spawn("sleep", ["10"], {
                    timeout: 500,
                    killSignal: "SIGKILL"
                });
                cp.join();
                assert.equal(cp.exitCode, null);
                assert.equal(cp.signalCode, "SIGKILL");
                assert.equal(cp.join(), -9);
            });

            it("spawn completes before timeout", () => {
                var cp = child_process.spawn("echo", ["done"], { timeout: 5000 });
                cp.join();
                assert.equal(cp.exitCode, 0);
            });
        });
    }

    it("stdin/stdout stream", () => {
        var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.chargeable.js')]);
        var stdout = new io.BufferedStream(bs.stdout);
        var outputs = [];
        var readerDone = new coroutine.Event();

        // Read on a helper fiber so writing and reading overlap. join() only
        // waits for process exit, not for stdout to be drained: on a busy CI
        // runner the process exit can wake join() before the reader fiber has
        // consumed the last line, so wait for the reader explicitly.
        coroutine.start(() => {
            try {
                while (true) {
                    var oline = stdout.readLine();
                    if (oline === null || oline === 'exit')
                        break;

                    if (oline)
                        outputs.push(oline);
                }
            } finally {
                readerDone.set();
            }
        });

        bs.stdin.write('line1' + os.EOL);
        bs.stdin.write('line2' + os.EOL);
        bs.stdin.write('.exit' + os.EOL);

        bs.join();

        assert.ok(test_util.waitUntil(() => readerDone.isSet(), 10000),
            'timed out waiting for child stdout to be drained');

        assert.deepEqual(
            outputs,
            [
                `> your input is: line1`,
                `> your input is: line2`,
            ]
        )
    });

    it("run", () => {
        assert.equal(child_process.run(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')]), 100);
    });

    it("exitCode", () => {
        assert.equal(child_process.run(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec13.js')]), 100);
        assert.equal(child_process.run(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec14.js')]), 101);
    });

    it("run throw error", () => {
        // spawn ENOENT -> Node-shaped SystemError fields
        assert.throws(() => {
            child_process.run("not_exists_exec_file");
        }, { code: 'ENOENT', errno: ENOENT_ERRNO, syscall: 'spawn not_exists_exec_file' });
    });

    it("multi run", () => {
        coroutine.parallel([1, 2, 3, 4, 5, 6], (n) => {
            assert.equal(child_process.run(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec6.js'), n]), n);
        });
    });

    it("FIX: crash when bad stdio array", () => {
        child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')], {
            stdio: ['pipe', ,]
        });
    });

    // A running child keeps the parent alive until it exits; unref() drops that
    // hold so the parent can exit without waiting, ref() restores it.
    describe("liveness", () => {
        function liveChildren() {
            return process.getActiveResourcesInfo()
                .filter((name) => name === 'ChildProcess').length;
        }

        it("unref() and ref() control the parent lifetime", () => {
            var before = liveChildren();
            var child = child_process.spawn(cmd,
                ['-e', 'setTimeout(() => {}, 10000)'], { stdio: 'ignore' });

            try {
                var deadline = Date.now() + 2000;
                while (liveChildren() !== before + 1 && Date.now() < deadline)
                    coroutine.sleep(10);
                assert.equal(liveChildren(), before + 1,
                    'a running child is a live resource');

                assert.strictEqual(child.unref(), child);
                assert.equal(liveChildren(), before);

                assert.strictEqual(child.ref(), child);
                assert.equal(liveChildren(), before + 1);
            } finally {
                child.kill();
                child.join();
            }

            assert.equal(liveChildren(), before,
                'an exited child cannot keep the parent alive');
        });
    });

});
