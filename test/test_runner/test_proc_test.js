/*
 * test_proc_test.js
 *
 * Process-level behavior tests for the test framework: run standalone fixture
 * processes via child_process and observe exit code / stdout / stderr for
 * behaviors that cannot be verified in-process:
 *
 *   - pass -> exit 0
 *   - fail -> exit 1 (not the failure count, see plans/test-run-watchdog.md §4.4)
 *   - leaked resources hang -> watchdog exit 124 + diagnostic report (§4.2/§4.4)
 *   - hook errors no longer abort the rest of the run (§2.5, P1)
 *   - top-level before/after support (§2.5, P1)
 *
 * Cases depending on P0/P1 fixes were initially marked xit and enabled one by
 * one as the fixes landed.
 */
var { describe, it, xit, before, after } = require('node:test');
var assert = require('assert');

var child_process = require('child_process');
var path = require('path');
var os = require('os');
var util = require('util');
var io = require('io');
var fs = require('fs');
var coroutine = require('coroutine');
var test_util = require('../test_util');

const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'test_proc');

// Scene -> fixture file (one file per scene; add a new scene by adding a file)
const FIXTURES = {
    'pass': 'pass.js',
    'fail': 'fail.js',
    'leak': 'leak.js',
    'leak_socket': 'leak_socket.js',
    'leak_worker': 'leak_worker.js',
    'leak_fswatcher': 'leak_fswatcher.js',
    'leak_child': 'leak_child.js',
    'leak_wait': 'leak_wait.js',
    'fail_hang': 'fail_hang.js',
    'hook_before_error': 'hook_before_error.js',
    'top_hook': 'top_hook.js',
    'promise_body': 'promise_body.js',
    'json_report': 'json_report.js',
    'name_filter': 'name_filter.js'
};

const DEFAULT_TIMEOUT = 20000; // protective timeout (ms) when the subprocess hangs

function stripAnsi(s) {
    return s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
}

// A filtered child must not leave a hole in a JSON tests array: v8 holes
// serialize as null and make the array shape depend on the match position.
function assertNoNullEntries(node) {
    if (!node.tests)
        return;

    node.tests.forEach((child) => {
        assert.ok(child, "result tree must not contain null placeholders");
        assertNoNullEntries(child);
    });
}

// Parse the summary lines emitted by the test framework on stdout
// (result info is produced by the framework itself)
function testSummary(stdout) {
    var s = { completed: 0, passed: 0, failed: 0, todo: 0, skipped: 0 };

    var line = stdout.find(l => /\d+ tests completed/.test(l));
    if (line) {
        var m = /(\d+) tests completed/.exec(line);
        s.completed = parseInt(m[1]);
    }
    line = stdout.find(l => /\d+ tests passed/.test(l));
    if (line) {
        var m = /(\d+) tests passed/.exec(line);
        s.passed = parseInt(m[1]);
    }
    line = stdout.find(l => /\d+ tests failed/.test(l));
    if (line) {
        var m = /(\d+) tests failed/.exec(line);
        s.failed = parseInt(m[1]);
    }
    line = stdout.find(l => /\d+ todo tests/.test(l));
    if (line) {
        var m = /(\d+) todo tests/.exec(line);
        s.todo = parseInt(m[1]);
    }
    line = stdout.find(l => /\d+ tests skipped/.test(l));
    if (line) {
        var m = /(\d+) tests skipped/.exec(line);
        s.skipped = parseInt(m[1]);
    }

    return s;
}

// Parse the watchdog report (stderr text lines), returns { fibers, holders,
// waits, workers, handles, weak }, matching the report format (see
// report_watchdog). The report is one tagged header line plus an untagged body
// (the watchdog writes it in one block and exits right after), with sections:
//
//   [test-watchdog] process alive 10000ms after test run ended
//   fibers: N
//     fiber #<id> (stack_usage=<n>):
//       at <frame> (file:line:col)          <- indented by the stack formatter
//   holders (total=<n> live=<n> m_ref=<n> activity=<n> handles=<n> weak=<n>):
//     Timer: live 1 / total 1
//     Socket: live 1 / total 3
//   waits (total=<n>):
//     waiter:<type>: <n>
//   workers (total=<n>):
//     #<id> parent=<id> state=<s> activity=<n> resources=<n> waiters=<n>
//       referenced=<bool> age=<n>ms disposeBlocked=<reason|-> script=<path>
//   memory: rss=... heapTotal=... heapUsed=... external=... ExtStrings=...
//
// `holders` is the isolate's teardown registry aggregated per class: `total` is
// how many objects of that class a teardown would cancel, `live` how many of
// them still hold an isolate ref - the entries that actually keep the process
// alive. A class with live 0 is an in-flight transaction that was .unref()ed.
// `handles` counts objects that still own a V8 global (they are detached before
// Dispose), `weak` the pending-delete list the GC callback drains.
// `waits` are the parked waits: they hold no isolate reference, so a hang caused
// by a parked fiber shows up here and nowhere else.
// `workers` are the process's worker isolates that a teardown could not release,
// with the reason in `disposeBlocked`.
function parseWatchdogReport(r) {
    var stderr = r.stderr;
    var report = { fibers: [], holders: [], waits: [], workers: [], handles: 0, weak: 0 };

    var start = stderr.findIndex(l => l.startsWith('[test-watchdog]'));
    if (start < 0)
        return report;

    var section = '';
    var curFiber = null;

    stderr.slice(start + 1).forEach(l => {
        if (/^fibers: \d+$/.test(l)) {
            section = 'fibers';
            return;
        }

        if (/^holders \(/.test(l)) {
            section = 'holders';
            var hh = /handles=(\d+) weak=(\d+)/.exec(l);
            if (hh) {
                report.handles = parseInt(hh[1]);
                report.weak = parseInt(hh[2]);
            }
            return;
        }

        if (/^waits \(/.test(l)) {
            section = 'waits';
            return;
        }

        if (/^workers \(/.test(l)) {
            section = 'workers';
            return;
        }

        if (/^memory: /.test(l)) {
            section = '';
            return;
        }

        if (section === 'fibers') {
            var m = /^ {2}fiber #(\d+) \(stack_usage=(\d+)\):$/.exec(l);

            if (m) {
                curFiber = { id: parseInt(m[1]), stackUsage: parseInt(m[2]), stack: '' };
                report.fibers.push(curFiber);
            } else if (curFiber && /^ {4}/.test(l)) {
                // stack frames come pre-indented (4 spaces) from traceInfo
                curFiber.stack += (curFiber.stack ? '\n' : '') + l.substring(4);
            } else
                curFiber = null;
            return;
        }

        if (section === 'holders') {
            var h = /^ {2}(\S+): live (\d+) \/ total (\d+)$/.exec(l);
            if (!h)
                return; // the "(none)" line

            report.holders.push({ class: h[1], live: parseInt(h[2]), total: parseInt(h[3]) });
            return;
        }

        if (section === 'waits') {
            var w = /^ {2}(waiter:\S+): (\d+)$/.exec(l);
            if (!w)
                return; // the "(none)" line

            report.waits.push({ type: w[1], count: parseInt(w[2]) });
            return;
        }

        if (section === 'workers') {
            var k = /^ {2}#(\d+) parent=(\d+) state=(\S+) activity=(-?\d+) resources=(-?\d+) waiters=(-?\d+) referenced=(true|false) age=(\d+)ms disposeBlocked=(\S+) script=(.*)$/.exec(l);
            if (!k)
                return; // the "(none)" line

            report.workers.push({
                threadId: parseInt(k[1]),
                parentThreadId: parseInt(k[2]),
                state: k[3],
                activity: parseInt(k[4]),
                resources: parseInt(k[5]),
                waiters: parseInt(k[6]),
                referenced: k[7] === 'true',
                age: parseInt(k[8]),
                disposeBlocked: k[9],
                script: k[10]
            });
        }
    });

    return report;
}

// Liveness probe: process.kill(pid, 0) throws when the pid is gone. On Linux a
// zombie (state Z in /proc/pid/stat) is treated as gone too: the process is
// dead and merely awaits reaping by init (container PID 1 may not reap).
function pidAlive(pid) {
    try {
        process.kill(pid, 0);
    } catch (e) {
        return false;
    }

    if (process.platform === 'linux') {
        try {
            // state is the first field after "comm)" — comm itself may contain
            // ')', so read from the LAST occurrence
            var stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
            var idx = stat.lastIndexOf(') ');
            var state = idx >= 0 ? stat.charAt(idx + 2) : '';
            return state !== 'Z';
        } catch (e) {
            // /proc entry already gone
            return false;
        }
    }

    return true;
}

// Run a fixture subprocess and wait for it to exit.
// If the subprocess hangs (e.g. a leak scenario), a setTimeout kill backs us up
// and the returned timedout flag tells the caller apart, so the parent test
// never gets stuck.
function runFixture(scene, opts) {
    opts = opts || {};

    var fixture = FIXTURES[scene];
    assert.ok(fixture, "unknown scene: " + scene);

    var env = util.pick(process.env, [
        "HOME",
        "TMPDIR",
        "PATH",
        // Keys without which a spawned child cannot run: the iOS simulator
        // bootstrap variables and the qemu-user loader prefix used by the
        // cross-arch CI images (see test_util.js).
        ...test_util.childEnvKeys,
        "SYSTEMROOT",
        "SystemRoot",
        "TEMP",
        "TMP",
        "CommonProgramFiles",
        "CommonProgramFiles(x86)",
        "CommonProgramW6432",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "ProgramW6432"
    ]);

    // Watchdog duration is configurable (FIBJS_TEST_WATCHDOG_MS, P0 implementation)
    if (opts.watchdogMs)
        env.FIBJS_TEST_WATCHDOG_MS = String(opts.watchdogMs);

    if (opts.env)
        Object.assign(env, opts.env);

    var bs = child_process.spawn(process.execPath, opts.args || [path.join(FIXTURE_DIR, fixture)], { env: env });
    var stdout = new io.BufferedStream(bs.stdout);
    var stderr = new io.BufferedStream(bs.stderr);

    var timedout = false;
    var timer = setTimeout(() => {
        timedout = true;
        bs.kill();
    }, opts.timeoutMs || DEFAULT_TIMEOUT);

    bs.join();
    clearTimeout(timer);

    return {
        exitCode: bs.exitCode,
        timedout: timedout,
        stdout: stdout.readLines().map(stripAnsi),
        stderr: stderr.readLines().map(stripAnsi)
    };
}

describe("test framework process-level behavior", () => {
    it("pass: exit 0", () => {
        var r = runFixture('pass');

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 0);
        assert.ok(r.stdout.some(l => l.includes('2 tests completed')),
            "expect test summary in stdout, got: " + JSON.stringify(r.stdout));
        assert.ok(r.stdout.some(l => l.includes('2 tests passed')),
            "expect passed summary in stdout, got: " + JSON.stringify(r.stdout));
    });

    // === Cases below depend on the P0/P1 fixes in plans/test-run-watchdog.md ===
    //
    // P0: exit code fix (failure = 1, not the failure count)
    it("fail: exit 1 (P0: exit code fix)", () => {
        var r = runFixture('fail');

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 1);
        assert.ok(r.stdout.some(l => l.includes('2 tests failed')),
            "expect failed summary in stdout, got: " + JSON.stringify(r.stdout));
    });

    // P0: post-run watchdog (hang -> exit 124 + diagnostic report after 10s)
    // FIBJS_TEST_WATCHDOG_MS shortens the watchdog so the case does not wait 10s
    it("leak: watchdog exit 124 + report (P0: watchdog)", () => {
        var r = runFixture('leak', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124);
        assert.ok(r.stdout.some(l => l.includes('1 tests completed')),
            "expect test summary in stdout, got: " + JSON.stringify(r.stdout));

        var report = parseWatchdogReport(r);

        // Result: summary from the test framework on stdout (1 total / 1 passed)
        var s = testSummary(r.stdout);
        assert.deepEqual({ completed: s.completed, passed: s.passed },
            { completed: 1, passed: 1 }, "expect test summary, got: " + JSON.stringify(s));

        // Leaked timer: the watchdog's own timer is excluded (a plain
        // exlib timer task is not registered in the teardown registry), so this
        // is the leaked setInterval (>= 1) and it is still live
        assert.ok(report.holders.some(o => o.class === 'Timer' && o.live >= 1),
            "expect leaked Timer in report, got: " + JSON.stringify(report.holders));

        // Residual fibers: watchdog itself is excluded, no leaked fiber in this scene
        assert.equal(report.fibers.length, 0,
            "expect no residual fiber, got: " + JSON.stringify(report.fibers));
    });

    // P0: leaked TCP connection
    it("leak socket: watchdog reports Socket + TcpServer (P0: watchdog)", () => {
        var r = runFixture('leak_socket', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124);

        var report = parseWatchdogReport(r);

        var s = testSummary(r.stdout);
        assert.deepEqual({ completed: s.completed, passed: s.passed },
            { completed: 1, passed: 1 }, "expect test summary, got: " + JSON.stringify(s));
        assert.ok(report.holders.some(o => o.class === 'TcpServer' && o.live >= 1),
            "expect leaked TcpServer class, got: " + JSON.stringify(report.holders));

        // A connected socket without a reader has no activity entry: only the
        // listening server is registered for teardown cancellation, so the
        // socket itself must not appear here (Node behaves the same way - the
        // server handle is what keeps the loop alive, the idle socket is not a
        // handle until I/O is started).
        assert.ok(!report.holders.some(o => o.class === 'Socket' && o.live > 0),
            "a socket without pending I/O must not be a live holder, got: " + JSON.stringify(report.holders));

        // The registry lists the objects a teardown would cancel, so a leaked
        // connection shows up as a holder while unrelated heap objects do not.
        assert.ok(report.holders.every(o => o.total >= o.live),
            "expect consistent holder counts, got: " + JSON.stringify(report.holders));
    });

    // P0: leaked worker_threads Worker
    it("leak worker: watchdog reports Worker (P0: watchdog)", () => {
        var r = runFixture('leak_worker', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124);

        var report = parseWatchdogReport(r);
        assert.ok(report.holders.some(o => o.class === 'Worker'),
            "expect leaked Worker class, got: " + JSON.stringify(report.holders));

        // The worker registry answers the same question from the other side:
        // the worker is listed with its live counters, without asking its thread
        assert.equal(report.workers.length, 1,
            "expect one worker in the report, got: " + JSON.stringify(report.workers));

        var info = report.workers[0];
        assert.ok(info.threadId > 0, "expect a worker thread id, got: " + JSON.stringify(info));
        assert.equal(info.parentThreadId, 0, "the leaked worker belongs to the main thread");
        assert.equal(info.state, 'running',
            "expect a running worker, got: " + JSON.stringify(info));
        assert.isNumber(info.activity);
        assert.isNumber(info.resources);
        assert.isNumber(info.waiters);
        assert.isBoolean(info.referenced);
        assert.ok(info.script.endsWith('leak_worker_child.js'),
            "expect the worker script, got: " + JSON.stringify(info));
        // A running worker has no refusal recorded
        assert.equal(info.disposeBlocked, '-',
            "expect no dispose reason while running, got: " + JSON.stringify(info));
    });

    // P0: a hang caused by a parked wait: the wait owns no isolate reference,
    // so the holder list cannot explain it - the wait section has to
    it("leak wait: watchdog reports the parked waits (P0: watchdog)", () => {
        var r = runFixture('leak_wait', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124);

        var report = parseWatchdogReport(r);

        assert.ok(report.waits.some(w => w.type === 'waiter:event' && w.count >= 1),
            "expect waiter:event in the report, got: " + JSON.stringify(report.waits));

        // The parked fiber is still there, its stack points at the wait
        assert.equal(report.fibers.length, 1,
            "expect 1 residual fiber, got: " + JSON.stringify(report.fibers));
        assert.ok(report.fibers[0].stack.includes('Event.wait'),
            "expect the residual fiber to point at Event.wait, got: " + JSON.stringify(report.fibers));

        // No holder keeps it alive: the wait table is the only ownership
        assert.ok(report.holders.every(o => o.live === 0),
            "expect no live holder for a parked wait, got: " + JSON.stringify(report.holders));
    });

    // P0: leaked FSWatcher
    it("leak fswatcher: watchdog reports FSWatcher (P0: watchdog)", () => {        var r = runFixture('leak_fswatcher', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124);

        var report = parseWatchdogReport(r);
        assert.ok(report.holders.some(o => o.class === 'FSWatcher'),
            "expect leaked FSWatcher class, got: " + JSON.stringify(report.holders));
    });

    // P0: leaked ChildProcess (subprocess never exits) + residual join fiber
    it("leak child: watchdog reports ChildProcess + residual fiber (P0: watchdog)", () => {
        var r = runFixture('leak_child', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124);

        var report = parseWatchdogReport(r);
        assert.ok(report.holders.some(o => o.class === 'ChildProcess'),
            "expect leaked ChildProcess class, got: " + JSON.stringify(report.holders));

        // Residual fiber: watchdog itself is excluded, only the fiber blocked in
        // ChildProcess.join remains, and its stack points at the hang point
        assert.equal(report.fibers.length, 1,
            "expect 1 residual fiber (blocked join), got: " + JSON.stringify(report.fibers));
        assert.ok(report.fibers[0].stack.includes('ChildProcess.join'),
            "expect residual fiber stack to point at ChildProcess.join, got: " + JSON.stringify(report.fibers));

        // The blocked join is a native wait inside the ChildProcess handle, not
        // a fiber-level wait: it owns an activity entry (the process handle),
        // so it is reported as a holder and not in the wait section. A wait only
        // appears there when a fiber blocks on a user-level primitive.
        assert.deepEqual(report.waits, [],
            "a native join is a holder, not a parked wait, got: " + JSON.stringify(report.waits));

        // The watchdog must kill the leaked child before exiting 124: without
        // this cleanup the child is orphaned and keeps running (holding ports,
        // consuming CPU) and can interfere with later test runs.
        var pidLine = r.stdout.find(l => l.startsWith('LEAKED_CHILD_PID='));
        assert.ok(pidLine, "expect leaked child pid line in stdout, got: " + JSON.stringify(r.stdout));
        var childPid = parseInt(pidLine.split('=')[1]);
        assert.ok(childPid > 0, "expect a valid leaked child pid, got: " + JSON.stringify(pidLine));

        assert.ok(r.stderr.some(l => l.includes('killed 1 leaked child process(es)')),
            "expect watchdog child-cleanup line in stderr, got: " + JSON.stringify(r.stderr));

        // Poll briefly: the SIGKILLed child must disappear (zombie tolerated,
        // it is dead and only awaits reaping)
        var deadline = Date.now() + 3000;
        var stillAlive = true;
        while (Date.now() < deadline && (stillAlive = pidAlive(childPid)))
            coroutine.sleep(50);
        assert.equal(stillAlive, false,
            "leaked child process " + childPid + " must be killed by the watchdog");
    });

    // P0: when failure and hang coexist, watchdog exit code 124 wins over failure code 1
    it("fail + hang: watchdog exit 124 takes precedence (P0: watchdog)", () => {
        var r = runFixture('fail_hang', { watchdogMs: 800 });

        assert.equal(r.timedout, false, "watchdog must fire before protective timeout");
        assert.equal(r.exitCode, 124, "watchdog exit code must take precedence");

        var report = parseWatchdogReport(r);
        var s = testSummary(r.stdout);

        assert.equal(s.completed, 2, "expect 2 tests in summary, got: " + JSON.stringify(s));
        assert.equal(s.failed, 1, "expect 1 failed in summary, got: " + JSON.stringify(s));
        assert.equal(s.passed, 1, "expect 1 passed in summary, got: " + JSON.stringify(s));
    });

    // P1: hook errors no longer abort the rest of the run
    it("hook before error: other suites keep running (P1)", () => {
        var r = runFixture('hook_before_error');

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 1);
        assert.ok(r.stdout.some(l => l.includes('[b RAN]')),
            "suite d2 must still run after d1.before error, got: " + JSON.stringify(r.stdout));
        assert.ok(!r.stdout.some(l => l.includes('[a RAN]')),
            "it of failed suite must be skipped, got: " + JSON.stringify(r.stdout));
    });

    // P1: top-level before/after support
    it("top-level before/after works (P1)", () => {
        var r = runFixture('top_hook');

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 0);
        assert.ok(r.stdout.some(l => l.includes('[top before RAN]')),
            "expect top-level before to run, got: " + JSON.stringify(r.stdout));
        assert.ok(r.stdout.some(l => l.includes('[top after RAN]')),
            "expect top-level after to run, got: " + JSON.stringify(r.stdout));
    });

    // A plain body returning a promise is awaited (Node's PromiseResolve), so a
    // late rejection fails its case instead of passing in 0ms and surfacing as
    // post-run asynchronous activity.
    it("promise body: a returned promise is awaited", () => {
        var r = runFixture('promise_body');

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 1);

        var s = testSummary(r.stdout);
        assert.deepEqual({ completed: s.completed, passed: s.passed, failed: s.failed },
            { completed: 3, passed: 1, failed: 2 },
            "expect the resolved case to pass and both rejections to fail, got: " + JSON.stringify(s));

        var resolved = r.stdout.findIndex(l => l.includes('[RESOLVED RAN]'));
        var summary = r.stdout.findIndex(l => l.includes('tests completed'));
        assert.ok(resolved >= 0 && resolved < summary,
            "the resolved promise must settle during its case, got: " + JSON.stringify(r.stdout));
        assert.ok(!r.stdout.some(l => l.includes('asynchronous activity after the tests ended')),
            "the rejection must be reported as the case failure, got: " + JSON.stringify(r.stdout));
    });

    // The built-in json reporter writes the same result tree the spec reporter
    // uses, including skipped/todo/cancelled cases and their defining file.
    it("json reporter: per-case status and file in the document", () => {
        var outPath = path.join(os.tmpdir(), 'fibjs-test-report-' + process.pid + '.json');
        try { fs.unlink(outPath); } catch (e) { }

        var r = runFixture('json_report', {
            args: ['--test', '--test-reporter=json',
                '--test-reporter-destination=' + outPath,
                path.join(FIXTURE_DIR, 'json_report.js')],
            env: { FIBJS_TEST_PROC_FIXTURE: '1' }
        });

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 1, "the failing before hook must fail the run");
        assert.ok(r.stdout.some(l => l.includes('tests completed')),
            "a file destination keeps the spec output, got: " + JSON.stringify(r.stdout));

        var report = JSON.parse(fs.readTextFile(outPath));
        fs.unlink(outPath);

        assert.equal(report.title, '<root>');
        assert.equal(report.total, 6);
        assert.equal(report.passed, 1);
        assert.equal(report.failed || 0, 0);
        assert.equal(report.skipped, 2);
        assert.equal(report.todo, 1);
        assert.equal(report.cancelled, 2);
        assert.equal(report.status, 'failed');

        var leaves = [];
        (function collect(node) {
            (node.tests || []).forEach((t) => {
                if (t.tests)
                    collect(t);
                else
                    leaves.push(t);
            });
        })(report);

        var byTitle = {};
        leaves.forEach((c) => { byTitle[c.title] = c; });

        assert.equal(byTitle['ok'].status, 'passed');
        assert.equal(byTitle['declarative skip'].status, 'skipped');
        assert.equal(byTitle['declarative todo'].status, 'todo');
        assert.equal(byTitle['runtime skip'].status, 'skipped');
        assert.equal(byTitle['cancelled case'].status, 'cancelled');
        assert.equal(byTitle['nested cancelled case'].status, 'cancelled');

        leaves.forEach((c) => {
            assert.ok(c.file && c.file.endsWith('json_report.js'),
                c.title + " must carry its defining file, got: " + JSON.stringify(c));
        });

        var failing = report.tests.find((t) => t.title === 'failing before');
        assert.ok(failing, "expect the failing suite, got: " + JSON.stringify(report.tests));
        assert.equal(failing.status, 'failed');
        assert.ok(/boom before/.test(failing.trace), failing.trace);
        assert.ok(failing.file.endsWith('json_report.js'));

        var skipped = report.tests.find((t) => t.title === 'skipped suite');
        assert.ok(skipped, "expect the skipped suite, got: " + JSON.stringify(report.tests));
        assert.equal(skipped.status, 'skipped');
        assert.equal(skipped.total || 0, 0);
        assert.deepEqual(skipped.tests, []);

        var nested = failing.tests.find((t) => t.title === 'nested suite');
        assert.ok(nested, "expect the nested suite, got: " + JSON.stringify(failing.tests));
        assert.equal(nested.status, 'cancelled');
        assert.equal(nested.cancelled, 1);
        assert.equal(nested.tests[0].status, 'cancelled');
    });

    it("json reporter: stdout mode emits only the document", () => {
        var r = runFixture('json_report', {
            args: ['--test', '--test-reporter=json',
                path.join(FIXTURE_DIR, 'json_report.js')],
            env: { FIBJS_TEST_PROC_FIXTURE: '1' }
        });

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 1);

        var report = JSON.parse(r.stdout.join('\n'));
        assert.equal(report.total, 6);
        assert.equal(report.skipped, 2);
        assert.equal(report.cancelled, 2);
    });

    it("json reporter: name filtering leaves no null placeholders", () => {
        var outPath = path.join(os.tmpdir(), 'fibjs-test-filter-' + process.pid + '.json');
        try { fs.unlink(outPath); } catch (e) { }

        var r = runFixture('name_filter', {
            args: ['--test', '--test-name-pattern=/BBB/',
                '--test-reporter=json', '--test-reporter-destination=' + outPath,
                path.join(FIXTURE_DIR, 'name_filter.js')],
            env: { FIBJS_TEST_PROC_FIXTURE: '1' }
        });

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 0);

        var report = JSON.parse(fs.readTextFile(outPath));
        fs.unlink(outPath);

        assert.equal(report.total, 2);
        assert.equal(report.tests.length, 1);
        assert.equal(report.tests[0].title, 'BBB matched');
        assert.deepEqual(report.tests[0].tests.map((t) => t.title), ['b-1', 'b-2']);
        assertNoNullEntries(report);
    });

    it("json reporter: a filtered case match keeps arrays compact", () => {
        var outPath = path.join(os.tmpdir(), 'fibjs-test-filter-leaf-' + process.pid + '.json');
        try { fs.unlink(outPath); } catch (e) { }

        var r = runFixture('name_filter', {
            args: ['--test', '--test-name-pattern=/b-2/',
                '--test-reporter=json', '--test-reporter-destination=' + outPath,
                path.join(FIXTURE_DIR, 'name_filter.js')],
            env: { FIBJS_TEST_PROC_FIXTURE: '1' }
        });

        assert.equal(r.timedout, false, "subprocess must exit normally");
        assert.equal(r.exitCode, 0);

        var report = JSON.parse(fs.readTextFile(outPath));
        fs.unlink(outPath);

        assert.equal(report.total, 1);
        assert.equal(report.tests.length, 1);
        assert.equal(report.tests[0].title, 'BBB matched');
        assert.equal(report.tests[0].tests.length, 1);
        assert.equal(report.tests[0].tests[0].title, 'b-2');
        assertNoNullEntries(report);
    });
});
