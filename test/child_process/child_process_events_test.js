// Process-holding, Event and IPC cases moved out of child_process_test.js
// to keep the files under the line budget.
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
var tmp = require('../_helpers/tmp');

const isWin32 = process.platform === "win32";
const isIOS = process.platform === "ios";
const isAndroid = process.platform === 'android';

// An ENOENT system error carries the libuv number on Windows and the POSIX
// errno everywhere else (Node reports the same values).
const ENOENT_ERRNO = isWin32 ? -4058 : -2;
const supportsPosixStdioFd = !isWin32 && !isIOS;

// `cat`, `true` and `sleep` are POSIX tools: a plain Windows box (and the
// Windows runner used for the suite) has no Git usr/bin on PATH, so these
// cases run through the fibjs binary itself.
const stdinEcho = path.join(__dirname, '..', '_helpers', 'process', 'exec.stdin_echo.js');
const silentExit = path.join(__dirname, '..', '_helpers', 'process', 'exec.empty.js');
const slowExit = path.join(__dirname, '..', '_helpers', 'process', 'exec.sleep.js');

var envKeys = require('../_helpers/process/const.env_keys.js');

// Node's execFileSync throws when the child exits non-zero, but carries the
// captured stdout on the error. Several helpers below deliberately exit with
// status 2/3/4 while printing their argv/env, so read the stdout from either
// the return value or the ExecException.
function execFileStdout(file, args, options) {
    try {
        return child_process.execFileSync(file, args,
            Object.assign({ encoding: "utf8" }, options));
    } catch (e) {
        if (e && e.stdout !== undefined)
            return e.stdout;
        throw e;
    }
}

function getFdCount() {
    if (isWin32 || isIOS)
        return null;

    try {
        return fs.readdir('/dev/fd').length;
    } catch (e) {
        return null;
    }
}

describe("events", () => {
    var cmd;

    before(() => {
        cmd = process.execPath;
    });

    after(test_util.cleanup);


    describe('process holding', () => {
        it("multi fiber", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec7.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "100");
            p.join();
            assert.equal(p.exitCode, 7);
        });

        it("pendding callback", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec8.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "200");
            p.join();
            assert.equal(p.exitCode, 8);
        });

        it("setTimeout", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec9.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "300");
            p.join();
            assert.equal(p.exitCode, 9);
        });

        it("setTimeout unref", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec9.1.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "301");
            p.join();
            assert.equal(p.exitCode, 0);
        });

        it("setTimeout ref", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec9.2.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "302");
            p.join();
            assert.equal(p.exitCode, 9);
        });

        it("setInterval", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec10.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "400");
            p.join();
            assert.equal(p.exitCode, 10);
        });

        it("setImmediate", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec11.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "500");
            p.join();
            assert.equal(p.exitCode, 11);
        });

        it("websocket connect", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec18.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            p.join();
            assert.equal(p.exitCode, 81);
        });

        it("websocket disconnect", () => {
            var httpd = new http.Server(8899, {
                "/ws": WebSocket.upgrade((s) => {
                    s.onmessage = function (msg) {
                        // the event carries the message in .data
                        s.send(msg.data);
                    };
                })
            });
            test_util.push(httpd.socket);
            httpd.start();

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec19.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "1900");
            p.join();
            assert.equal(p.exitCode, 19);
        });

        it("worker", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec20.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "2000");
            p.join();
            assert.equal(p.exitCode, 20);
        });

        it("bugfix: multi fiber async", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec12.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "600");
            p.join();
            assert.equal(p.exitCode, 12);
        });

        it("tcp server", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec21.js')]);
            assert.isNull(p.exitCode);
            var stdout = new io.BufferedStream(p.stdout);

            for (var i = 0; i < 100; i++) {
                coroutine.sleep(500);
                try {
                    net.connect('tcp://127.0.0.1:28080');
                    break;
                } catch (e) { }
            }

            assert.equal(stdout.readLine(), "700");
            p.join();
            assert.equal(p.exitCode, 21);
        });
    });

    it("spawn", () => {
        var t1 = new Date().getTime();
        child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')], {
            stdio: 'inherit'
        });
        assert.lessThan(new Date().getTime() - t1, 100);
    });

    it("kill", () => {
        var t1 = new Date().getTime();
        var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec.js')], {
            stdio: 'inherit'
        });
        assert.isFalse(p.killed);
        coroutine.sleep(500);
        p.kill(15);
        assert.isTrue(p.killed);
        p.join();
        assert.lessThan(new Date().getTime() - t1, 2000);
    });

    it("usage", { skip: isIOS }, () => {
        var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec22.js')]);
        var o = JSON.parse(p.stdout.read().toString());
        var o1 = p.usage();

        try {
            assert.closeTo(o.user, o1.user, 200000);
            assert.closeTo(o.system, o1.system, 200000);

            if (o.rss > 0)
                assert.closeTo(o.rss, o1.rss, o.rss / 2);
        } finally {
            p.kill(15);
            p.join();
        }
    });

    it("argv", () => {
        assert.deepEqual(json.decode(execFileStdout(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            "arg1",
            "arg2"
        ])), [
            cmd, path.join(__dirname, "..", "_helpers", "process", "exec2.js"), "arg1", "arg2"
        ]);
    });

    it("argument rendering", () => {
        // every argument is rendered with its string form
        var argv = json.decode(execFileStdout(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            42,
            null,
            { a: 1 }
        ]));

        assert.strictEqual(argv[2], "42");
        assert.strictEqual(argv[3], "null");
        assert.strictEqual(argv[4], "[object Object]");
    });

    it("environment rendering", () => {
        // every environment value is rendered with its string form
        var script = 'console.log([process.env.M13_NUM, process.env.M13_BOOL, process.env.M13_OBJ].join("|"))';

        // a filtered env has to keep the keys the platform loader runs a child
        // with: a simulator child started without DYLD_ROOT_PATH dies in dyld
        // and a cross-arch child without QEMU_LD_PREFIX cannot find its loader
        // (both leave an empty stdout behind, see test_util.childEnvKeys)
        var r = execFileStdout(cmd, ['-e', script], {
            env: Object.assign(test_util.pickEnv(process.env, []), {
                M13_NUM: 500, M13_BOOL: true, M13_OBJ: { a: 1 }
            })
        });

        assert.strictEqual(String(r).trim(), "500|true|[object Object]");
    });

    it("environment long value", () => {
        var longValue = "x".repeat(5000);
        var r = execFileStdout(cmd, ["-e", 'console.log(process.env.M13_LONG_ENV.length)'], {
            env: Object.assign(test_util.pickEnv(process.env, []), {
                M13_LONG_ENV: longValue
            })
        });

        assert.strictEqual(String(r).trim(), "5000");
    });

    it("spawnSync", () => {
        var result = child_process.spawnSync(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            "arg1",
            "arg2"
        ]);

        assert.notEqual(result.pid, 0);

        assert.deepEqual(JSON.parse(result.stdout), [
            cmd, path.join(__dirname, "..", "_helpers", "process", "exec2.js"), "arg1", "arg2"
        ]);

        assert.isNull(result.output[0]);
        assert.deepEqual(result.stdout, result.output[1]);
        assert.deepEqual(result.stderr, result.output[2]);
        assert.equal(result.status, 2);
        assert.equal(result.error, undefined);
    });

    it("spawnSync encoding", () => {
        var result = child_process.spawnSync(cmd, [path.join(__dirname, "..", "_helpers", "process", "exec28.js")], {
            encoding: 'utf8'
        });

        assert.equal(result.stdout, result.output[1]);
        assert.equal(result.stderr, result.output[2]);

        assert.equal(result.stdout, "stdout output.\n");
        assert.equal(result.stderr, "stderr output.\n");
    });

    it("spawnSync env option", () => {
        var result = child_process.spawnSync(cmd, [path.join(__dirname, "..", "_helpers", "process", "exec28.js")], {
            env: process.env
        });

        assert.equal(result.error, undefined);
    });

    it("spawnSync numeric stdio fds", { skip: !supportsPosixStdioFd }, () => {
        var tempDir = tmp.dir('spawnsync-fd-');
        var stdoutPath = path.join(tempDir, 'stdout.log');
        var stderrPath = path.join(tempDir, 'stderr.log');
        var stdoutHandle = fs.open(stdoutPath, 'w');
        var stderrHandle = fs.open(stderrPath, 'w');

        try {
            var result = child_process.spawnSync(cmd, [path.join(__dirname, "..", "_helpers", "process", "exec28.js")], {
                stdio: ['ignore', stdoutHandle.fd, stderrHandle.fd]
            });

            assert.equal(result.error, undefined);
            assert.isNull(result.stdout);
            assert.isNull(result.stderr);
            assert.equal(fs.readTextFile(stdoutPath), 'stdout output.\n');
            assert.equal(fs.readTextFile(stderrPath), 'stderr output.\n');
        } finally {
            fs.close(stdoutHandle);
            fs.close(stderrHandle);
            tmp.remove(tempDir);
        }
    });

    it("spawnSync numeric stdio fds do not leak", { skip: !supportsPosixStdioFd }, () => {
        var baseFdCount = getFdCount();
        if (baseFdCount === null)
            return;

        var tempDir = tmp.dir('spawnsync-fd-leak-');

        try {
            for (var i = 0; i < 25; i++) {
                var stdoutPath = path.join(tempDir, 'stdout-' + i + '.log');
                var stderrPath = path.join(tempDir, 'stderr-' + i + '.log');
                var stdoutHandle = fs.open(stdoutPath, 'w');
                var stderrHandle = fs.open(stderrPath, 'w');

                try {
                    var result = child_process.spawnSync(cmd, [path.join(__dirname, "..", "_helpers", "process", "exec28.js")], {
                        stdio: ['ignore', stdoutHandle.fd, stderrHandle.fd]
                    });

                    assert.equal(result.error, undefined);
                } finally {
                    fs.close(stdoutHandle);
                    fs.close(stderrHandle);
                    fs.unlink(stdoutPath);
                    fs.unlink(stderrPath);
                }
            }

            var finalFdCount = getFdCount();
            assert.ok(finalFdCount - baseFdCount <= 4,
                'spawnSync leaked file descriptors: base=' + baseFdCount + ', final=' + finalFdCount);
        } finally {
            tmp.remove(tempDir);
        }
    });

    it("execSync does not leak stdio pipes", { skip: !supportsPosixStdioFd }, () => {
        var baseFdCount = getFdCount();
        if (baseFdCount === null)
            return;

        for (var i = 0; i < 25; i++)
            child_process.execSync("true");

        var finalFdCount = getFdCount();
        assert.ok(finalFdCount - baseFdCount <= 4,
            'execSync leaked file descriptors: base=' + baseFdCount + ', final=' + finalFdCount);
    });

    it("inherit in spawnSync", () => {
        var result = child_process.spawnSync(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            "arg1",
            "arg2"
        ], {
            stdio: "inherit"
        });

        assert.notEqual(result.pid, 0);
        assert.equal(result.stdout, null);
        assert.equal(result.stdout, null);
        assert.equal(result.stderr, result.output[1]);
        assert.equal(result.status, 2);
        assert.equal(result.error, undefined);
    });

    it("error when spawnSync", () => {
        var result = child_process.spawnSync("not_exists_exec_file");

        assert.equal(result.pid, 0);
        assert.equal(result.stdout, null);
        assert.equal(result.stderr, result.output[1]);
        assert.equal(result.status, null);
        assert.notEqual(result.error, undefined);
    });

    it("spawnSync with string input", () => {
        var result = child_process.spawnSync(cmd, [stdinEcho], {
            input: "hello from input\n",
            encoding: "utf8"
        });

        assert.equal(result.status, 0);
        assert.equal(result.signal, null);
        assert.equal(result.stdout, "hello from input\n");
    });

    it("spawnSync with Buffer input", () => {
        var result = child_process.spawnSync(cmd, [stdinEcho], {
            input: Buffer.from("buffer input\n"),
            encoding: "utf8"
        });

        assert.equal(result.status, 0);
        assert.equal(result.stdout, "buffer input\n");
    });

    it("spawnSync with empty input", () => {
        var result = child_process.spawnSync(cmd, [stdinEcho], {
            input: "",
            encoding: "utf8"
        });

        assert.equal(result.status, 0);
        assert.equal(result.stdout, "");
    });

    it("spawnSync input to shell via stdin", () => {
        // POSIX only: feeds commands to `sh` through stdin, and cmd.exe does not
        // read commands from a pipe the same way.
        if (isWin32)
            return;

        var result = child_process.spawnSync("sh", [], {
            input: "echo hello\nexit 42\n",
            encoding: "utf8"
        });

        assert.equal(result.stdout, "hello\n");
        assert.equal(result.status, 42);
        assert.equal(result.signal, null);
    });

    it("spawnSync signal field is null on normal exit", () => {
        var result = child_process.spawnSync(cmd, [silentExit], {
            encoding: "utf8"
        });

        assert.equal(result.status, 0);
        assert.equal(result.signal, null);
    });

    it("spawnSync signal field on timeout kill", () => {
        var result = child_process.spawnSync(cmd, [slowExit], {
            timeout: 500
        });

        assert.equal(result.signal, "SIGTERM");
        assert.equal(result.status, null);
    });

    it("spawnSync empty stdout/stderr with encoding returns empty string", () => {
        var result = child_process.spawnSync(cmd, [silentExit], {
            encoding: "utf8"
        });

        assert.equal(result.status, 0);
        assert.strictEqual(result.stdout, "");
        assert.strictEqual(result.stderr, "");
    });

    it("spawnSync empty stdout/stderr without encoding returns Buffer", () => {
        var result = child_process.spawnSync(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec28.js")
        ]);

        assert.ok(Buffer.isBuffer(result.stdout));
        assert.ok(Buffer.isBuffer(result.stderr));
    });

    it("execFile with string input", () => {
        var ret = child_process.execFileSync(cmd, [stdinEcho], {
            input: "hello from execFile\n",
            encoding: "utf8"
        });
        assert.equal(ret, "hello from execFile\n");
    });

    it("execFile with Buffer input", () => {
        var ret = child_process.execFileSync(cmd, [stdinEcho], {
            input: Buffer.from("buffer execFile\n"),
            encoding: "utf8"
        });
        assert.equal(ret, "buffer execFile\n");
    });

    it("argv 1", () => {
        // Runtime options in front of the script name are consumed by the
        // option parser. They have to be options fibjs knows: an unknown one is
        // reported now instead of being ignored (plans/npm-cli-alignment-2026-10-10.md,
        // item A13/B5), and the script would never run.
        assert.deepEqual(json.decode(execFileStdout(cmd, [
            "--no-deprecation",
            "--prof-interval=2000",
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            "arg1",
            "arg2"
        ])), [
            cmd, path.join(__dirname, "..", "_helpers", "process", "exec2.js"), "arg1", "arg2"
        ]);
    });

    it("argv utf8", () => {
        assert.deepEqual(json.decode(execFileStdout(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            "参数1",
            "参数2"
        ])), [
            cmd, path.join(__dirname, "..", "_helpers", "process", "exec2.js"), "参数1", "参数2"
        ]);
    });

    it("argv relative path resolved to absolute", () => {
        var relPath = path.relative(process.cwd(), path.join(__dirname, "..", "_helpers", "process", "exec2.js"));
        var absPath = path.join(__dirname, "..", "_helpers", "process", "exec2.js");
        assert.deepEqual(json.decode(execFileStdout(cmd, [
            relPath,
            "arg1",
            "arg2"
        ])), [
            cmd, absPath, "arg1", "arg2"
        ]);
    });

    it("inherit in execFile", () => {
        assert.equal(child_process.spawnSync(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec2.js"),
            "参数1",
            "参数2"
        ], {
            stdio: "inherit"
        }).stdout, null);
    });

    it("execArgv", () => {
        assert.deepEqual(json.decode(execFileStdout(cmd, [
            "--use_strict",
            "--test",
            path.join(__dirname, "..", "_helpers", "process", "exec3.js"),
            "arg1",
            "arg2"
        ])), [
            "--use_strict"
        ]);
    });

    it("env", () => {
        process.env.abc = 123;

        assert.equal(json.decode(execFileStdout(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec4.js")
        ])).abc, "123");
    });

    it("env1", { skip: isIOS }, () => {
        var env = json.decode(execFileStdout(cmd, [
            path.join(__dirname, "..", "_helpers", "process", "exec4.js")
        ], {
            env: {
                QEMU_LD_PREFIX: process.env.QEMU_LD_PREFIX,
                abcd: "234"
            }
        }));

        assert.isUndefined(env.abc);
        assert.equal(env.abcd, "234");
    });

    if (process.platform != "win32") {
        it("PATH env", () => {
            assert.equal(child_process.run("ls", [path.join(__dirname, "..", "_helpers", "process")]), 0)
            assert.ok(child_process.execFileSync("ls", ["-a", path.join(__dirname, "..", "_helpers", "process")]));
        });

        it("umask()", () => {
            const mask = '0664';
            const unmask = process.umask();
            // assert.equal(0o777 & ~unmask, 0o755);

            const old = process.umask(mask);
            assert.equal(parseInt(mask, 8), process.umask(old));

            // confirm reading the umask does not modify it.
            // 1. If the test fails, this call will succeed, but the mask will be set to 0
            assert.equal(old, process.umask());
            // 2. If the test fails, process.umask() will return 0
            assert.equal(old, process.umask());
        });
    }

    describe("Event", () => {
        it("beforeExit", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec15.js')]);
            var stdout = new io.BufferedStream(bs.stdout);
            assert.deepEqual(stdout.readLines(), [
                "beforeExit 101",
                "other beforeExit 101",
                "new work 101",
                "beforeExit 101",
                "other beforeExit 101"
            ]);

            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec16.js')]);
            var stdout = new io.BufferedStream(bs.stdout);
            assert.deepEqual(stdout.readLines(), []);
        });

        it("exit", () => {
            var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec17.js')]);
            var stdout = new io.BufferedStream(bs.stdout);
            assert.deepEqual(stdout.readLines(), [
                "exit 101",
                "other exit 101"
            ]);
        });

        it("spawn", () => {
            var spawnEventTriggered = false;
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_spawn_event.js')]);

            p.on('spawn', () => {
                spawnEventTriggered = true;
            });

            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "spawn event test process started");

            p.join();
            assert.equal(p.exitCode, 0);
            assert.equal(spawnEventTriggered, true);
        });

        it("spawn event timing", () => {
            var spawnEventTriggered = false;
            var spawnEventTime = 0;
            var processStartTime = new Date().getTime();

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_spawn_timing.js')]);

            p.on('spawn', () => {
                spawnEventTriggered = true;
                spawnEventTime = new Date().getTime();
            });

            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "process started");

            // spawn event should have been triggered by now
            assert.equal(spawnEventTriggered, true);

            // spawn event should be triggered quickly after process creation
            assert.lessThan(spawnEventTime - processStartTime, 1000);

            assert.equal(stdout.readLine(), "process ending");
            p.join();
            assert.equal(p.exitCode, 42);
        });

        it("spawn event with fork", () => {
            var spawnEventTriggered = false;
            var p = child_process.fork(path.join(__dirname, '..', '_helpers', 'process', 'exec_spawn_event.js'), {
                stdio: "pipe"
            });

            p.on('spawn', () => {
                spawnEventTriggered = true;
            });

            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "spawn event test process started");

            p.join();
            assert.equal(p.exitCode, 0);
            assert.equal(spawnEventTriggered, true);
        });

        it("spawn event with multiple listeners", () => {
            var spawnCount = 0;
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_spawn_event.js')]);

            p.on('spawn', () => {
                spawnCount++;
            });

            p.on('spawn', () => {
                spawnCount++;
            });

            var stdout = new io.BufferedStream(p.stdout);
            assert.equal(stdout.readLine(), "spawn event test process started");

            p.join();
            assert.equal(p.exitCode, 0);
            assert.equal(spawnCount, 2); // Both listeners should be called
        });

        it("spawn event should not trigger on failed spawn", () => {
            var spawnEventTriggered = false;

            try {
                var p = child_process.spawn("non_existent_command");

                p.on('spawn', () => {
                    spawnEventTriggered = true;
                });

                p.join();
            } catch (e) {
                // Expected to fail
            }

            // spawn event should not be triggered for failed process creation
            assert.equal(spawnEventTriggered, false);
        });

        it("close event with pipe stdio", () => {
            var closeEventTriggered = false;
            var closeCode = null;
            var closeSignal = null;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_event.js')], {
                stdio: 'pipe'
            });

            p.on('close', (code, signal) => {
                closeEventTriggered = true;
                closeCode = code;
                closeSignal = signal;
            });

            p.join();
            p.stdout.close(); // Close stdout to trigger close event
            coroutine.sleep(100); // Allow time for close event to be processed

            // close event should be triggered
            assert.equal(closeEventTriggered, true);
            assert.equal(closeCode, 42);
            assert.equal(closeSignal, null);
        });

        it("close event with inherit stdio", () => {
            var closeEventTriggered = false;
            var closeCode = null;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')], {
                stdio: 'inherit'
            });

            p.on('close', (code, signal) => {
                closeEventTriggered = true;
                closeCode = code;
            });

            p.join();
            coroutine.sleep(100); // Allow time for close event to be processed

            // close event should be triggered
            assert.equal(closeEventTriggered, true);
            assert.equal(closeCode, 123);
        });

        it("close event with ipc stdio", () => {
            var closeEventTriggered = false;
            var closeCode = null;
            var messageReceived = false;

            var p = child_process.fork(path.join(__dirname, '..', '_helpers', 'process', 'exec_close_ipc.js'), {
                stdio: 'pipe'
            });

            p.on('close', (code, signal) => {
                closeEventTriggered = true;
                closeCode = code;
            });

            p.on('message', (msg) => {
                if (msg === 'ready') {
                    messageReceived = true;
                    // Send exit message after receiving ready
                    setTimeout(() => {
                        p.send('exit');
                    }, 10);
                }
            });

            p.join();
            p.stdout.close(); // Close stdout to trigger close event
            coroutine.sleep(100); // Allow time for close event to be processed

            assert.equal(messageReceived, true);

            // close event should be triggered
            assert.equal(closeEventTriggered, true);
            assert.equal(closeCode, 0);
        });

        it("close event timing", () => {
            var closeEventTime = 0;
            var processEndTime = 0;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')]);

            p.on('close', () => {
                closeEventTime = new Date().getTime();
            });

            p.join();
            p.stdout.close(); // Close stdout to trigger close event
            coroutine.sleep(100); // Allow time for close event to be processed
            processEndTime = new Date().getTime();

            // close event should be triggered before or at the same time as join() returns
            assert.notGreaterThan(closeEventTime, processEndTime);
        });

        it("close event with multiple listeners", () => {
            var closeCount = 0;
            var totalCode = 0;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')]);

            p.on('close', (code) => {
                closeCount++;
                totalCode += code;
            });

            p.on('close', (code) => {
                closeCount++;
                totalCode += code;
            });

            p.join();
            coroutine.sleep(100); // Allow time for close event to be processed

            // Both listeners should be called
            assert.equal(closeCount, 2);
            assert.equal(totalCode, 246); // 123 * 2
        });

        it("close event without reading stdout", () => {
            // This test verifies that the close event fires even when stdout.on('data') is not listened
            var closeEventTriggered = false;
            var closeCode = null;

            var p = process.platform === 'win32'
                ? child_process.spawn('cmd', ['/c', 'echo', 'hello'])
                : child_process.spawn('echo', ['hello']);

            // Only listen for close event, NOT stdout.on('data')
            p.on('close', (code, signal) => {
                closeEventTriggered = true;
                closeCode = code;
            });

            coroutine.sleep(500); // Allow time for process to complete and close event to fire

            // close event should be triggered even without reading stdout
            assert.equal(closeEventTriggered, true);
            assert.equal(closeCode, 0);
        });


        it("exit event fires without close listener", () => {
            var exitTriggered = false;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')], {
                stdio: 'pipe'
            });

            p.on('exit', (code) => {
                exitTriggered = true;
            });

            // Don't listen to close event

            p.join();
            coroutine.sleep(100);

            // exit event should fire even without close listener
            assert.equal(exitTriggered, true);
        });

        it("stdout readable after join", () => {
            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec2.js'), 'arg1', 'arg2'], {
                stdio: 'pipe'
            });

            p.join();

            // stdout should still be accessible after join
            assert.notEqual(p.stdout, null);

            // Should be able to read data
            var data = p.stdout.read();
            assert.notEqual(data, null);

            var result = JSON.parse(data.toString());
            assert.equal(result.length, 4);
        });

        it("exit and close event order", () => {
            var events = [];

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')], {
                stdio: 'pipe'
            });

            p.on('exit', (code) => {
                events.push('exit');
            });

            p.on('close', (code) => {
                events.push('close');
            });

            // Wait for both events, check every 100ms, up to 30 times (3 seconds)
            for (var i = 0; i < 30 && events.length < 2; i++) {
                coroutine.sleep(100);
            }

            // exit should come before close
            assert.equal(events[0], 'exit');
            assert.equal(events[1], 'close');
        });

        it("close stderr does not trigger close event without close listener", () => {
            var exitTriggered = false;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')], {
                stdio: 'pipe'
            });

            p.on('exit', () => {
                exitTriggered = true;
            });

            p.join();
            p.stderr.close(); // Close stderr instead of stdout
            coroutine.sleep(100);

            // exit event should trigger, but close event was not listened
            assert.equal(exitTriggered, true);
        });

        it("multiple stdout.close calls are safe", () => {
            var closeCount = 0;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')], {
                stdio: 'pipe'
            });

            p.on('close', () => {
                closeCount++;
            });

            p.join();
            coroutine.sleep(100);

            // close event should only fire once
            assert.equal(closeCount, 1);
        });

        it("on data mode triggers close event automatically", () => {
            var dataReceived = false;
            var closeTriggered = false;
            var stdoutClosed = false;

            var p = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec_close_immediate.js')], {
                stdio: 'pipe'
            });

            p.stdout.on('data', (data) => {
                dataReceived = true;
            });

            p.stdout.on('close', () => {
                stdoutClosed = true;
            });

            p.on('close', (code) => {
                closeTriggered = true;
            });

            p.join();
            coroutine.sleep(100);

            // When using on('data'), close events should fire automatically
            assert.equal(stdoutClosed, true);
            assert.equal(closeTriggered, true);
        });

        if (process.platform != "win32")
            it("SIGINT", () => {
                var bs = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'signal1.js')]);
                var stdout = new io.BufferedStream(bs.stdout);

                // signal1.js prints "ready" once its SIGINT handler is
                // installed; wait for it instead of sleeping a fixed amount of
                // time, otherwise the signal can reach a process that is still
                // starting up and kill it with the default action.
                assert.equal(stdout.readLine(), "ready");

                bs.kill('SIGINT');
                assert.equal(stdout.readLine(), "SIGINT received");

                bs.kill('SIGINT');
                assert.equal(stdout.readLine(), "SIGINT received");
            });
    });

    describe("ipc", () => {
        it("init variable", () => {
            var cp = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec25.js')], {
                "stdio": ['inherit', 'inherit', 'inherit']
            });
            cp.join();
            assert.equal(cp.exitCode, 1);
        });

        it("replace stdio", () => {
            var cp = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec25.js')], {
                "stdio": ['ipc', 'inherit', 'inherit']
            });
            assert.equal(cp.stdin, null);

            var cp = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec25.js')], {
                "stdio": ['inherit', 'ipc', 'inherit']
            });
            assert.equal(cp.stdout, null);

            var cp = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec25.js')], {
                "stdio": ['inherit', 'inherit', 'ipc']
            });
            assert.equal(cp.stderr, null);
        });

        it("can have only one IPC pipe", () => {
            // two ipc pipes -> Node-aligned ERR_IPC_ONE_PIPE
            assert.throws(() => {
                var n = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec1.js')], {
                    "stdio": ['ipc', 'ipc', 'inherit']
                });
            }, { code: 'ERR_IPC_ONE_PIPE' });
        });

        it("hold process on message", () => {
            var p = child_process.fork(path.join(__dirname, '..', '_helpers', 'process', 'exec23.js'));
            setTimeout(() => {
                p.send(1);
            }, 1);
            p.join();
            assert.equal(p.exitCode, 12);
        });

        it("send message", () => {
            var k;
            var p = child_process.fork(path.join(__dirname, '..', '_helpers', 'process', 'exec24.js'));
            p.on("message", m => {
                if (m == 100)
                    k = true;
            });

            p.send(100);

            for (var i = 0; i < 10000 && !k; i++)
                coroutine.sleep(1);

            assert.equal(k, true);
        });

        it("disconnect", () => {
            var cp = child_process.spawn(cmd, [path.join(__dirname, '..', '_helpers', 'process', 'exec25.1.js')], {
                "stdio": ['ipc', 'inherit', 'inherit']
            });

            assert.equal(cp.connected, true);

            cp.send(100);

            cp.join();

            for (var i = 0; i < 100 && cp.connected; i++)
                coroutine.sleep(1);

            assert.equal(cp.connected, false);
            assert.equal(cp.exitCode, 1);
        });

        it("grandson process", () => {
            var k;
            var cp = child_process.fork(path.join(__dirname, '..', '_helpers', 'process', 'exec27.js'));
            cp.join();

            assert.equal(cp.exitCode, 1);
        });
    });

});
