//
// worker terminate 的 vm 场景压力循环 —— 复现 windows ia32 CI 失败
//
// CI 失败签名（fibjs/fibjs#2999，job 149885998400，windows-latest / ia32 / release）：
//   √ terminates a worker stuck in a crypto randomBytes loop (158ms)
//   1) terminates a worker stuck in a vm.SandBox nested script loop     ← 5s 未收敛
//   2) terminates a worker stuck in a vm.runInNewContext loop           ← 5s 未收敛
//   # Fatal JavaScript out of memory: MemoryChunk allocation failed during deserialization.
//
// 两条 vm 用例与其它场景的区别：
//   · 每次迭代都会新建 V8 context / SandBox，并在新 context 里加载
//     internal/buffer 与 internal/sandbox_init；
//   · 实测（arm64）单次迭代 ~15ms，长跑 worker 的 RSS 每轮增长 ~1.3MB；
//     ia32 没有 64 位虚拟地址兜底，这些分配很快把 2GB 用户地址空间推到边缘；
//   · terminate() 落在这段 native 加载里时可能收敛不了（与 zlib/SQLite
//     记录的「同步 native 调用里 V8 不派发中断」同类），5s 看门狗先失败；
//     遗留的 worker isolate 占着地址空间，随后新建 isolate 在快照反序列化时
//     申请 MemoryChunk 失败 → 进程被 V8 以 exit code 3 终止。
//
// 本脚本提供两种循环：
//
//   direct（默认，推荐先跑）：把两条用例的 worker body 原样搬过来，
//     每个 attempt = 新建一个 worker isolate + ready → terminate() → 5s 内 exit 1。
//     一批 attempt 全过才换子进程；失败/超时/崩溃时把现场写入 report。
//     连续新建 isolate 比跑整个套件快得多，也更容易复现 ia32 的地址空间问题。
//
//   suite：直接循环跑真实用例（fibjs --test --test-name-pattern=...），
//     与 CI 完全同一条路径，用来确认 direct 复现的结果。
//
// 已经在本机（darwin/arm64）测到的事实，决定了 direct 的默认值：
//   · worker 创建 → terminate → exit 之后，进程 RSS 不会回落：
//     纯 busy loop worker 约 +3MB/次，两种 vm 场景约 +10MB/次，空闲 6s 也不回收；
//   · 所以 direct 默认一批跑 50 次 × 场景数，让 RSS 推到 ~1GB；
//     ia32 上实际复现 AV 用的是 --iterations=100（RSS 到 ~1.1GB）；
//     在 2GB 用户地址空间的 ia32 上更容易撞到 CI 的 MemoryChunk 反序列化失败；
//   · --scenario=control 是基线：如果它也能把 ia32 跑崩，说明问题不在 vm 循环，
//     而在 worker isolate 的创建/销毁本身。
//
// 用法：
//   fibjs test/worker_threads/loop.js                    # 无限 direct 循环，直到再现
//   fibjs test/worker_threads/loop.js 100                # 最多 100 批
//   fibjs test/worker_threads/loop.js 100 --iterations=50
//   fibjs test/worker_threads/loop.js --scenario=sandbox # 只跑 vm.SandBox 场景
//   fibjs test/worker_threads/loop.js --scenario=control # 基线：纯 JS busy loop
//   fibjs test/worker_threads/loop.js --timeout=2000 --delay=2 --jitter=3
//   fibjs test/worker_threads/loop.js --gap=500 --iterations=150  # 区分真泄漏/延迟销毁
//   fibjs test/worker_threads/loop.js --suite 20         # 真实用例跑 20 遍
//   fibjs test/worker_threads/loop.js --suite --pattern='vm\\.(SandBox|runInNewContext)'
//
// 失败判定（任一即退出码 1）：
//   · worker 在 timeout 内没有 exit（ready 前/后都算，附当前阶段）；
//   · terminate() 后 worker 报 error / 又发消息 / 退出码不是 1；
//   · 子进程非 0 退出或被信号杀死（Windows 上 exit code 3 即 V8 fatal OOM，
//     与 CI 一致；0xC0000005 = STATUS_ACCESS_VIOLATION，native 崩溃；
//     POSIX 上通常表现为 SIGABRT）；
//   · suite 模式：用例失败、输出含 OOM/崩溃标记、或匹配到的用例数不足。
//
// 注意：复现后**不要**在同一进程里继续跑 —— 卡住的 worker 线程收不回来，
// 脚本会先写 report 再 process.exit()，由父进程记录后退出。
//
// 2026-12-11 本机（Windows ia32，--iterations=100）实测：
//   vm.SandBox   100 次全过（RSS 42 → 645MB，约 +6MB/worker）；
//   vm.runInNewContext 跑到 ~75/100 时子进程 0xC0000005（RSS ~1.1GB）；
//   即地址空间耗尽型的 native 崩溃。CI 上同一组场景先 5s 超时、再以 V8 OOM
//   (exit code 3) 结束 —— 同一压力下的两种表现。
//   对照判断：--scenario=control 若也能在同一 RSS 区间崩，说明与 vm 分配无关，
//   问题在 worker isolate 的创建/销毁本身。
//
// 噪音说明：terminate() 打断 vm 的 installBuffer/require 时，worker 的 stderr 里
// 可能打印 internal/buffer.cjs 的 "Cannot destructure property 'Uint8Array'"。
// 那是中断清理期的 require 产物，attempt 仍会以 exit code 1 通过；
// 复现判定只看 exit code / 超时 / error 事件 / 崩溃，不要被这行误导。
//
const child_process = require('child_process');
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');

const SUITE_FILE = path.join(__dirname, 'fibjs_terminate_test.js');

// 与 fibjs_terminate_test.js 的 computeScenarios 保持一致（逐字复制）。
const SCENARIOS = {
    sandbox: {
        name: 'vm.SandBox nested script loop',
        body: [
            "const vm = require('vm');",
            "const sbox = new vm.SandBox({});",
            "while (true) sbox.addScript('loop.js', 'var a = 0; for (var i = 0; i < 1000; i++) a += i; a;');"
        ]
    },
    newcontext: {
        name: 'vm.runInNewContext loop',
        body: [
            "const vm = require('vm');",
            "while (true) vm.runInNewContext('var a = 0; for (var i = 0; i < 1000; i++) a += i; a;');"
        ]
    },
    // 基线：不含 vm/context 分配，只验证「worker isolate 反复创建 + 硬中断」
    // 本身是否也会在 ia32 上耗尽地址空间。
    control: {
        name: 'control JS busy loop',
        body: ['while (true) {}']
    }
};

const DEFAULT_SCENARIOS = ['sandbox', 'newcontext'];
// 真实用例里两条目标用例的 it 名称，作为 --test-name-pattern。
const DEFAULT_PATTERN = 'vm\\.(SandBox nested script loop|runInNewContext loop)';

const TEMP_DIR = path.join(__dirname, '..', '..', 'temp');

function toInt(value, fallback) {
    var n = parseInt(value, 10);
    return isNaN(n) ? fallback : n;
}

function parseArgs(argv) {
    var opts = {
        rounds: Infinity,
        // 每个场景默认 50 个 worker；vm 场景约 +10MB RSS/次（见文件头），
        // 一批就能把 32 位进程推到接近 2GB 地址空间上限。
        iterations: 50,
        timeout: 5000,
        quiet: 120,
        delay: 0,
        jitter: 0,
        gap: 0,
        reportEvery: 5,
        childTimeout: 0,
        suite: false,
        pattern: DEFAULT_PATTERN,
        log: path.join(TEMP_DIR, 'worker_vm_loop_fail.log'),
        verbose: false,
        trace: false,
        child: false,
        scenarioKeys: DEFAULT_SCENARIOS.slice(),
        reportFile: path.join(TEMP_DIR, 'worker_vm_loop_report.json')
    };

    var positional = [];
    for (var i = 0; i < argv.length; i++) {
        var arg = argv[i];

        if (arg === '--suite') {
            opts.suite = true;
            continue;
        }
        if (arg === '--verbose') {
            opts.verbose = true;
            continue;
        }
        if (arg === '--trace') {
            opts.trace = true;
            continue;
        }
        if (arg === '--child') {
            opts.child = true;
            continue;
        }

        var m = arg.match(/^--([a-z-]+)(?:=(.*))?$/i);
        if (!m) {
            positional.push(arg);
            continue;
        }

        var name = m[1];
        var value = m[2] === undefined ? '' : m[2];

        switch (name) {
            case 'iterations':
                opts.iterations = toInt(value, opts.iterations);
                break;
            case 'timeout':
                opts.timeout = toInt(value, opts.timeout);
                break;
            case 'quiet':
                opts.quiet = toInt(value, opts.quiet);
                break;
            case 'delay':
                opts.delay = toInt(value, opts.delay);
                break;
            case 'jitter':
                opts.jitter = toInt(value, opts.jitter);
                break;
            case 'gap':
                opts.gap = toInt(value, opts.gap);
                break;
            case 'report-every':
                opts.reportEvery = toInt(value, opts.reportEvery);
                break;
            case 'child-timeout':
                opts.childTimeout = toInt(value, opts.childTimeout);
                break;
            case 'pattern':
                opts.pattern = value;
                break;
            case 'log':
                opts.log = value;
                break;
            case 'report-file':
                opts.reportFile = value;
                break;
            case 'scenario':
            case 'scenarios':
                opts.scenarioKeys = value.split(',').map(function (s) {
                    return s.trim();
                }).filter(function (s) {
                    return s.length > 0;
                });
                break;
            case 'help':
                console.log(usage());
                process.exit(0);
                break;
            default:
                throw new Error('unknown option: --' + name);
        }
    }

    if (positional.length > 0) {
        var rounds = toInt(positional[0], 0);
        if (rounds > 0)
            opts.rounds = rounds;
    }

    if (!(opts.iterations > 0))
        opts.iterations = 1;
    if (!(opts.timeout > 0))
        opts.timeout = 5000;
    if (!(opts.quiet >= 0))
        opts.quiet = 0;
    if (!(opts.delay >= 0))
        opts.delay = 0;
    if (!(opts.jitter >= 0))
        opts.jitter = 0;
    if (!(opts.gap >= 0))
        opts.gap = 0;
    if (!(opts.reportEvery > 0))
        opts.reportEvery = 1;
    if (opts.scenarioKeys.length === 0)
        opts.scenarioKeys = DEFAULT_SCENARIOS.slice();

    opts.scenarioKeys.forEach(function (key) {
        if (!SCENARIOS[key])
            throw new Error('unknown scenario: ' + key + ' (available: ' + Object.keys(SCENARIOS).join(', ') + ')');
    });

    if (!opts.childTimeout) {
        // direct：每批 attempts = iterations × 场景数；即使每次都慢到 1s 也够用。
        // 单个 attempt 卡死时子进程会自己按 timeout 退出，这里只是兜底。
        opts.childTimeout = opts.suite
            ? 180000
            : Math.max(60000, opts.iterations * 2000 + 60000);
    }

    return opts;
}

function usage() {
    return [
        'usage: fibjs test/worker_threads/loop.js [rounds] [options]',
        '',
        '  rounds                     direct: 批次数; suite: 运行遍数; 缺省无限',
        '  --iterations=N             每批每个场景的 attempt 数 (default 50)',
        '  --timeout=MS               单个 attempt 的收敛预算 (default 5000, 与用例一致)',
        '  --quiet=MS                 exit 之后等待迟到消息的窗口 (default 120)',
        '  --delay=MS                 ready 之后延迟多久 terminate (default 0)',
        '  --jitter=MS                在 delay 上叠加 [0, jitter] 随机延迟 (default 0)',
        '  --gap=MS                   两个 attempt 之间空等多长时间 (default 0)',
        '  --scenario=NAME            sandbox | newcontext | control，逗号分隔',
        '  --report-every=N           每 N 个 attempt 打一行进度 (default 5)',
        '  --child-timeout=MS         父进程看门狗，超时杀子进程 (default 自动)',
        '  --log=FILE                 失败日志路径 (default temp/worker_vm_loop_fail.log)',
        '  --verbose                  额外输出',
        '  --trace                    每个 attempt 打印 created/ready/terminate/exit 阶段',
        '  --suite                    循环跑真实用例而不是 direct harness',
        '  --pattern=REGEX            suite 模式的 --test-name-pattern',
        '  --report-file=FILE         (internal) 子进程失败 report 路径',
        '  --child                    (internal) 子进程模式'
    ].join('\n');
}

function mb(bytes) {
    return (bytes / 1048576).toFixed(1) + 'MB';
}

// Windows 上 fibjs 把 NTSTATUS 原样作为退出码交给父进程（不会截断成信号）。
// 这些码是「native 层就死了」的信号，与 runAttempt 判定出的失败不同。
const WINDOWS_EXIT_CODES = {
    3: 'exit code 3 (V8 fatal OOM, the CI signature)',
    3221225477: '0xC0000005 STATUS_ACCESS_VIOLATION (native crash / bad pointer)',
    3221225495: '0xC0000017 STATUS_NO_MEMORY',
    3221225725: '0xC00000FD STATUS_STACK_OVERFLOW',
    3221225781: '0xC0000135 STATUS_DLL_NOT_FOUND',
    3221226505: '0xC0000409 STATUS_STACK_BUFFER_OVERRUN (abort/fastfail)'
};

function describeExitCode(code) {
    if (typeof code !== 'number')
        return 'no exit code';

    if (WINDOWS_EXIT_CODES[code])
        return WINDOWS_EXIT_CODES[code];

    if (code >= 0xC0000000)
        return 'exit code ' + code + ' = 0x' + (code >>> 0).toString(16).toUpperCase() +
            ' (Windows NTSTATUS crash)';

    return 'exit code ' + code;
}

function isNativeCrashCode(code) {
    return code === 3 || (typeof code === 'number' && code >= 0xC0000000);
}

// 从子进程输出里取最后一条进度：崩溃是 native 层直接带走进程的，
// report 来不及写，只能靠这一行定位「死在第几个 attempt / 多大 RSS」。
function lastProgressLine(output) {
    var re = /\[loop\] (.+?) (\d+)\/(\d+) ok (\d+)ms rss=([\d.]+MB)/g;
    var m;
    var last = null;

    while ((m = re.exec(output)) !== null)
        last = m;

    if (!last)
        return null;

    return {
        scenario: last[1],
        attempt: parseInt(last[2], 10),
        iterations: parseInt(last[3], 10),
        elapsed: parseInt(last[4], 10),
        rss: last[5]
    };
}

function describeLastProgress(output) {
    var p = lastProgressLine(output);
    if (!p)
        return '';

    return ' after ' + p.scenario + ' ' + p.attempt + '/' + p.iterations +
        ' (rss=' + p.rss + ')';
}

function ensureTempDir() {
    try {
        fs.mkdirSync(TEMP_DIR, { recursive: true });
    } catch (e) {
        // 目录已存在或不可写；后面的 writeFileSync 会给出真正的原因
    }
}

function saveFailureLog(opts, text) {
    try {
        ensureTempDir();
        fs.writeFileSync(opts.log, text);
        console.error('[loop] full log written to ' + opts.log);
    } catch (e) {
        console.error('[loop] cannot write failure log: ' + e);
    }
}

function workerSource(body) {
    return [
        'const { parentPort } = require("worker_threads");',
        'parentPort.postMessage("ready");'
    ].concat(body).join('\n');
}

// 单个 attempt：与 terminateBusyWorker/terminateWhenReady 的判定一致。
// resolve 的 kind 非 null 即失败。失败后 worker 线程可能已经收不回来，
// 调用方必须立即退出子进程，不能再创建新 worker。
function runAttempt(scenario, opts, label) {
    var trace = function (msg) {
        if (opts.trace)
            console.log('[trace] ' + label + ' ' + msg);
    };

    return new Promise(function (resolve) {
        var started = Date.now();
        var readyAt = 0;
        var terminateAt = 0;
        var terminated = false;
        var settled = false;
        var postMessages = 0;
        var guardTimer = null;
        var quietTimer = null;
        var delayTimer = null;

        function settle(kind, detail) {
            if (settled)
                return;
            settled = true;

            clearTimeout(guardTimer);
            clearTimeout(quietTimer);
            clearTimeout(delayTimer);

            resolve({
                kind: kind || null,
                detail: detail || null,
                elapsed: Date.now() - started,
                readyAt: readyAt ? readyAt - started : -1,
                terminateAt: terminateAt ? terminateAt - started : -1,
                postMessages: postMessages,
                rss: process.memoryUsage().rss
            });
        }

        guardTimer = setTimeout(function () {
            var phase = !readyAt ? 'before ready' : (terminated ? 'after terminate' : 'before terminate');
            settle('timeout', 'no exit within ' + opts.timeout + 'ms (' + phase + ')');
        }, opts.timeout);

        var worker;
        try {
            worker = new Worker(workerSource(scenario.body), { eval: true });
        } catch (err) {
            settle('worker-construct-threw', String(err && err.stack || err));
            return;
        }

        trace('created');

        function doTerminate() {
            if (settled || terminated)
                return;

            terminated = true;
            terminateAt = Date.now();
            trace('terminate');

            try {
                var p = worker.terminate();
                if (p && typeof p.then === 'function')
                    p.then(function () { }, function (err) {
                        settle('terminate-rejected', String(err && err.stack || err));
                    });
            } catch (err) {
                settle('terminate-threw', String(err && err.stack || err));
            }
        }

        worker.on('message', function (message) {
            if (settled)
                return;

            if (!readyAt) {
                if (message !== 'ready') {
                    settle('unexpected-message', 'got ' + JSON.stringify(message) + ' before ready');
                    return;
                }

                readyAt = Date.now();
                trace('ready');

                var delay = opts.delay;
                if (opts.jitter > 0)
                    delay += Math.floor(Math.random() * (opts.jitter + 1));

                if (delay > 0)
                    delayTimer = setTimeout(doTerminate, delay);
                else
                    doTerminate();
                return;
            }

            if (terminated)
                postMessages++;
            else
                settle('unexpected-message', 'got ' + JSON.stringify(message) + ' after ready');
        });

        worker.once('error', function (err) {
            settle(terminated ? 'error-after-terminate' : 'error-before-terminate',
                String(err && err.stack || err));
        });

        worker.once('exit', function (exitCode) {
            trace('exit ' + exitCode);

            if (settled)
                return;

            if (!terminated) {
                settle('exit-before-terminate', 'exit code ' + exitCode);
                return;
            }

            if (exitCode !== 1) {
                settle('bad-exit-code', 'expected exit code 1, got ' + exitCode);
                return;
            }

            // 与用例一致：exit 后再等一个安静窗口，终止之后不允许再有消息。
            quietTimer = setTimeout(function () {
                if (postMessages > 0)
                    settle('message-after-terminate', postMessages + ' message(s) after terminate');
                else
                    settle(null, null);
            }, opts.quiet);
        });
    });
}

function writeReport(opts, payload) {
    try {
        ensureTempDir();
        fs.writeFileSync(opts.reportFile, JSON.stringify(payload, null, 2));
    } catch (e) {
        console.error('[loop] cannot write report: ' + e);
    }
}

async function runChild(opts) {
    var scenarios = opts.scenarioKeys.map(function (key) {
        return SCENARIOS[key];
    });

    var rssStart = process.memoryUsage().rss;

    console.log('[loop] child pid=' + process.pid + ' fibjs=' + process.versions.fibjs +
        ' ' + process.platform + '/' + process.arch +
        ' scenarios=' + opts.scenarioKeys.join(',') + ' iterations=' + opts.iterations +
        ' timeout=' + opts.timeout + 'ms rss=' + mb(rssStart));

    for (var s = 0; s < scenarios.length; s++) {
        var scenario = scenarios[s];
        var batchStart = Date.now();
        var scenarioRssStart = process.memoryUsage().rss;
        var min = Infinity;
        var max = 0;
        var total = 0;

        for (var i = 1; i <= opts.iterations; i++) {
            var r = await runAttempt(scenario, opts, opts.scenarioKeys[s] + '#' + i);

            if (r.kind) {
                var report = {
                    ts: new Date().toISOString(),
                    scenario: scenario.name,
                    scenarioKey: opts.scenarioKeys[s],
                    attempt: i,
                    iterations: opts.iterations,
                    kind: r.kind,
                    detail: r.detail,
                    elapsed: r.elapsed,
                    readyAt: r.readyAt,
                    terminateAt: r.terminateAt,
                    postMessages: r.postMessages,
                    rss: r.rss,
                    platform: process.platform,
                    arch: process.arch,
                    versions: process.versions,
                    argv: process.argv.slice(),
                    env: {
                        FIBJS_WORKER_SETTLE_TIMEOUT: process.env.FIBJS_WORKER_SETTLE_TIMEOUT
                    }
                };

                console.error('[FAIL] ' + scenario.name + ' attempt ' + i + '/' + opts.iterations +
                    ' kind=' + r.kind +
                    ' elapsed=' + r.elapsed + 'ms' +
                    (r.readyAt >= 0 ? ' readyAt=' + r.readyAt + 'ms' : '') +
                    (r.terminateAt >= 0 ? ' terminateAt=' + r.terminateAt + 'ms' : '') +
                    ' rss=' + mb(r.rss));
                if (r.detail)
                    console.error('[FAIL]   ' + r.detail);

                writeReport(opts, report);
                // worker 线程可能还卡在 native 调用里，terminate 收不回来；
                // 直接退出，由父进程记录并停止循环。
                process.exit(2);
            }

            min = Math.min(min, r.elapsed);
            max = Math.max(max, r.elapsed);
            total += r.elapsed;

            // 可选：在两次 worker 创建之间让出时间，用来区分「真泄漏」与
            // 「isolate 销毁在后台还没跑完」。CI 的用例之间几乎不留空隙。
            if (opts.gap > 0)
                await new Promise(function (resolve) {
                    setTimeout(resolve, opts.gap);
                });

            if (i % opts.reportEvery === 0 || i === opts.iterations) {
                console.log('[loop] ' + scenario.name + ' ' + i + '/' + opts.iterations +
                    ' ok ' + r.elapsed + 'ms rss=' + mb(r.rss));

                if (process.arch === 'ia32' && r.rss > 1400 * 1048576)
                    console.log('[loop] warning: rss ' + mb(r.rss) +
                        ' -- ia32 user address space is ~2GB, the CI OOM is close');
            }
        }

        var scenarioRssEnd = process.memoryUsage().rss;
        console.log('[batch] ' + scenario.name + ': ' + opts.iterations + ' attempts in ' +
            (Date.now() - batchStart) + 'ms, min=' + min + 'ms max=' + max + 'ms avg=' +
            Math.round(total / opts.iterations) + 'ms, rss ' + mb(scenarioRssStart) + ' -> ' +
            mb(scenarioRssEnd) + ' (+' + mb(scenarioRssEnd - scenarioRssStart) + ')');
    }

    var rssEnd = process.memoryUsage().rss;
    console.log('[loop] child OK (' + scenarios.length + ' scenario(s) × ' +
        opts.iterations + ' attempts), rss ' + mb(rssStart) + ' -> ' + mb(rssEnd) +
        ' (+' + mb(rssEnd - rssStart) + ')')
    process.exit(0);
}

function childArgs(opts) {
    var args = [
        __filename,
        '--child',
        '--iterations=' + opts.iterations,
        '--timeout=' + opts.timeout,
        '--quiet=' + opts.quiet,
        '--delay=' + opts.delay,
        '--jitter=' + opts.jitter,
        '--report-every=' + opts.reportEvery,
        '--scenarios=' + opts.scenarioKeys.join(','),
        '--report-file=' + opts.reportFile
    ];

    if (opts.verbose)
        args.push('--verbose');
    if (opts.trace)
        args.push('--trace');

    return args;
}

function runDirectBatch(opts, batch) {
    return new Promise(function (resolve) {
        var output = '';
        var killedByWatchdog = false;
        var exited = false;
        var stdoutClosed = false;
        var stderrClosed = false;
        var finished = false;

        try {
            fs.unlinkSync(opts.reportFile);
        } catch (e) {
            // 不存在即可
        }

        var child = child_process.spawn(process.execPath, childArgs(opts), {
            stdio: ['ignore', 'pipe', 'pipe']
        });

        var watchdog = setTimeout(function () {
            killedByWatchdog = true;
            output += '\n[loop] child produced no exit within ' + opts.childTimeout +
                'ms, killing it (pid=' + child.pid + ')\n';
            try {
                child.kill();
            } catch (e) {
                output += '[loop] kill failed: ' + e + '\n';
            }
        }, opts.childTimeout);

        function relay(chunk) {
            var text = chunk.toString();
            output += text;
            process.stdout.write(text);
        }

        child.stdout.on('data', relay);
        child.stderr.on('data', relay);
        child.stdout.on('close', function () {
            stdoutClosed = true;
            done();
        });
        child.stderr.on('close', function () {
            stderrClosed = true;
            done();
        });
        child.on('exit', function (code, signal) {
            exited = true;
            child.exitInfo = { code: code, signal: signal };
            done();
        });

        function done() {
            if (finished || !exited || !stdoutClosed || !stderrClosed)
                return;

            finished = true;
            clearTimeout(watchdog);

            var report = null;
            try {
                report = JSON.parse(fs.readFileSync(opts.reportFile, 'utf8'));
            } catch (e) {
                // 没有 report：不是 runAttempt 判定出的失败
            }

            var info = child.exitInfo || {};
            resolve({
                batch: batch,
                output: output,
                code: info.code,
                signal: info.signal,
                killedByWatchdog: killedByWatchdog,
                report: report
            });
        }
    });
}

function directFailureReason(res) {
    var text = res.output;
    var where = describeLastProgress(text);

    if (res.killedByWatchdog)
        return 'parent watchdog killed the child (harness hung?)';
    if (/Fatal JavaScript out of memory|MemoryChunk allocation failed/.test(text))
        return 'V8 fatal OOM (matches the CI signature)' + where;
    if (res.signal)
        return 'killed by signal ' + res.signal + where;
    if (res.code === 2)
        return 'worker terminate did not settle (see report)' + where;
    if (res.code !== 0)
        return describeExitCode(res.code) + where;

    return null;
}

function printReport(report) {
    if (!report)
        return;

    console.error('[loop] report: scenario=' + report.scenario +
        ' attempt=' + report.attempt + '/' + report.iterations +
        ' kind=' + report.kind +
        ' elapsed=' + report.elapsed + 'ms' +
        (report.readyAt >= 0 ? ' readyAt=' + report.readyAt + 'ms' : '') +
        (report.terminateAt >= 0 ? ' terminateAt=' + report.terminateAt + 'ms' : '') +
        ' rss=' + mb(report.rss));
    if (report.detail)
        console.error('[loop] report detail: ' + report.detail);
}

async function runDirectLoop(opts) {
    console.log('[loop] mode=direct pid=' + process.pid + ' fibjs=' + process.versions.fibjs +
        ' ' + process.platform + '/' + process.arch);
    console.log('[loop] execPath=' + process.execPath);
    console.log('[loop] scenarios=' + opts.scenarioKeys.join(',') +
        ' iterations=' + opts.iterations +
        ' timeout=' + opts.timeout + 'ms' +
        ' childTimeout=' + opts.childTimeout + 'ms');

    var batch = 0;
    var attempts = 0;

    while (batch < opts.rounds) {
        batch++;
        console.log('\n========== Batch ' + batch + ' ==========');

        var res = await runDirectBatch(opts, batch);
        var reason = directFailureReason(res);

        if (reason) {
            console.error('[loop] REPRODUCED: ' + reason);
            printReport(res.report);

            if (isNativeCrashCode(res.code)) {
                console.error('[loop] hint: this is a native crash under memory pressure. ' +
                    'ia32 user address space is ~2GB; check the RSS in the last progress line. ' +
                    'Run --scenario=control to tell whether plain worker churn alone reproduces it.');
            }

            var header = '===== Batch ' + batch + ' failed: ' + reason +
                ' (code=' + res.code + ', signal=' + res.signal +
                ', watchdog=' + res.killedByWatchdog + ') =====\n';
            var reportText = res.report ? '\n===== report =====\n' + JSON.stringify(res.report, null, 2) + '\n' : '';
            saveFailureLog(opts, header + res.output + reportText);
            process.exit(1);
        }

        attempts += opts.iterations * opts.scenarioKeys.length;
        console.log('[loop] Batch ' + batch + ' OK (' + attempts + ' attempts total)');
    }

    console.log('\n[loop] no reproduction after ' + batch + ' batch(es), ' +
        attempts + ' attempt(s)');
    process.exit(0);
}

// ---------------------------------------------------------------------------
// suite 模式：真实用例 + --test-name-pattern
// ---------------------------------------------------------------------------

function runSuiteOnce(opts) {
    return new Promise(function (resolve) {
        var output = '';
        var idleKilled = false;
        var absoluteKilled = false;
        var exited = false;
        var stdoutClosed = false;
        var stderrClosed = false;
        var finished = false;
        var lastOutputAt = Date.now();
        var IDLE_TIMEOUT = 30000;

        var child = child_process.spawn(process.execPath, [
            '--test',
            '--test-name-pattern=' + opts.pattern,
            SUITE_FILE
        ], { stdio: ['ignore', 'pipe', 'pipe'] });

        var idleTimer = setInterval(function () {
            if (Date.now() - lastOutputAt < IDLE_TIMEOUT)
                return;
            idleKilled = true;
            output += '\n[loop] no output for ' + IDLE_TIMEOUT + 'ms, killing child\n';
            clearInterval(idleTimer);
            try {
                child.kill();
            } catch (e) {
                output += '[loop] kill failed: ' + e + '\n';
            }
        }, 1000);

        var absoluteTimer = setTimeout(function () {
            absoluteKilled = true;
            output += '\n[loop] suite run exceeded ' + opts.childTimeout + 'ms, killing child\n';
            try {
                child.kill();
            } catch (e) {
                output += '[loop] kill failed: ' + e + '\n';
            }
        }, opts.childTimeout);

        function relay(chunk) {
            var text = chunk.toString();
            output += text;
            lastOutputAt = Date.now();
            process.stdout.write(text);
        }

        child.stdout.on('data', relay);
        child.stderr.on('data', relay);
        child.stdout.on('close', function () {
            stdoutClosed = true;
            done();
        });
        child.stderr.on('close', function () {
            stderrClosed = true;
            done();
        });
        child.on('exit', function (code, signal) {
            exited = true;
            child.exitInfo = { code: code, signal: signal };
            done();
        });

        function done() {
            if (finished || !exited || !stdoutClosed || !stderrClosed)
                return;

            finished = true;
            clearInterval(idleTimer);
            clearTimeout(absoluteTimer);

            var info = child.exitInfo || {};
            resolve({
                output: output,
                code: info.code,
                signal: info.signal,
                idleKilled: idleKilled,
                absoluteKilled: absoluteKilled
            });
        }
    });
}

function countMatches(text, re) {
    var m = text.match(re);
    return m ? parseInt(m[1], 10) : 0;
}

function suiteFailureReason(res) {
    var text = res.output;

    if (res.idleKilled)
        return 'no output for 30s (a terminate() did not settle?)';
    if (res.absoluteKilled)
        return 'suite watchdog timeout';
    if (/Fatal JavaScript out of memory|MemoryChunk allocation failed/.test(text))
        return 'V8 fatal OOM (matches the CI signature)';
    if (/SIGSEGV|SIGABRT/.test(text))
        return 'crash marker in output';
    if (res.signal)
        return 'killed by signal ' + res.signal;
    if (/tests failed/.test(text))
        return 'test runner reported failures';
    if (/^\s*×\s/m.test(text))
        return 'at least one test failed';
    if (/\b\d+\)\s+\S/.test(text))
        return 'test runner printed a failing test';
    if (res.code !== 0)
        return describeExitCode(res.code);

    var passed = countMatches(text, /(\d+) tests passed/);
    if (passed < 2)
        return 'only ' + passed + ' test(s) passed (pattern broken? expected 2)';

    return null;
}

async function runSuiteLoop(opts) {
    console.log('[loop] mode=suite pid=' + process.pid + ' fibjs=' + process.versions.fibjs +
        ' ' + process.platform + '/' + process.arch);
    console.log('[loop] execPath=' + process.execPath);
    console.log('[loop] pattern=' + JSON.stringify(opts.pattern));
    console.log('[loop] target=' + SUITE_FILE);

    var round = 0;
    while (round < opts.rounds) {
        round++;
        console.log('\n========== Suite round ' + round + ' ==========');

        var res = await runSuiteOnce(opts);
        var reason = suiteFailureReason(res);

        if (reason) {
            console.error('[loop] REPRODUCED: ' + reason);

            var header = '===== Suite round ' + round + ' failed: ' + reason +
                ' (code=' + res.code + ', signal=' + res.signal +
                ', idleKilled=' + res.idleKilled + ', absoluteKilled=' + res.absoluteKilled + ') =====\n';
            saveFailureLog(opts, header + res.output);
            process.exit(1);
        }

        console.log('[loop] Suite round ' + round + ' OK (' +
            countMatches(res.output, /(\d+) tests passed/) + ' tests passed)');
    }

    console.log('\n[loop] no reproduction after ' + round + ' suite round(s)');
    process.exit(0);
}

// ---------------------------------------------------------------------------

var opts;
try {
    opts = parseArgs(process.argv.slice(2));
} catch (err) {
    console.error('[loop] ' + (err && err.message || err));
    console.error(usage());
    process.exit(10);
}

if (opts.child) {
    runChild(opts).catch(function (err) {
        console.error('[loop] child internal error: ' + (err && err.stack || err));
        process.exit(10);
    });
} else if (opts.suite) {
    runSuiteLoop(opts).catch(function (err) {
        console.error('[loop] suite loop internal error: ' + (err && err.stack || err));
        process.exit(10);
    });
} else {
    runDirectLoop(opts).catch(function (err) {
        console.error('[loop] direct loop internal error: ' + (err && err.stack || err));
        process.exit(10);
    });
}
