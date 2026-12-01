#!/usr/local/bin/fibjs

global.full_test = process.argv.indexOf('--full') >= 0;

const CI_SUBPROCESS_CHECK = !!process.env.CI_SUBPROCESS_CHECK;

// Every suite writes its scratch files under temp/test and shares one run
// directory. Install the exit hook before the first suite loads, and record
// what was already there so a developer's old leftovers are not attributed to
// this run.
const test_tmp = require('./_helpers/tmp');
const test_residue = require('./_helpers/residue');

test_tmp.install({ sweep: true });
global.__fibjs_test_tmp_baseline = test_tmp.snapshot();
global.__fibjs_test_residue_baseline = test_residue.scan();

run("./assert/index.js");
run("./test_runner/index.js");

// CLI regression suites: they spawn the binary through process.execPath and
// assert the command line contract and the behavior of the --test runner.
run("./internal_test/index.js");
run("./types/index.js");

run("./class/index.js");
run("./error/index.js");

run("./event/index.js");
run("./async/index.js");
run("./headers/index.js");
run("./structuredClone/index.js");
run("./webstream/index.js");
run("./stream/index.js");

run("./perf/index.js");
run("./console/index.js");
run("./punycode/index.js");
run("./buffer/index.js");
run("./encoding/index.js");
run("./path/index.js");
run("./util/index.js");
run("./semver/index.js");
run("./ts_strip/index.js");
run("./promise/index.js");
run("./xml/index.js");

run("./addons/index.js");

// The blocking pool must keep a worker when the OS refuses to create one (the
// regression behind the ia32 timeout); the case is skipped where a thread
// budget cannot be applied.

run("./coroutine/index.js");
run("./fs/index.js");
run("./timer/index.js");
run("./os/index.js");
run("./process/index.js");
run("./child_process/index.js");
run("./eval/index.js");
run("./json/index.js");
run("./module/index.js");
run("./esm/index.js");
run("./net/index.js");
run("./io/index.js");
run("./crypto/index.js");
run("./tls/index.js");
run("./readline/index.js");
run("./blob/index.js");
run("./formdata/index.js");
run("./url/index.js");
run("./worker_threads/index.js");
run("./querystring/index.js");
run("./mime/index.js");
run("./http/index.js");
run("./http2/index.js");
run("./fetch/index.js");
run("./sse/index.js");
run("./mq/index.js");
run("./rtc/index.js");

// iOS has no GUI: the gui module is a stub (no_gui.cpp) and every webview call
// just throws "Webview not supported in this platform".
if (process.platform != "linux" && process.platform != "android" && process.platform != "ios")
    run("./gui/index.js");

run("./uuid/index.js");
run("./zlib/index.js");
run("./zip/index.js");
run("./ws/index.js");
run("./vm/index.js");
run("./db/index.js");
run("./vec/index.js");
run("./wasm/index.js");

if (process.platform != "android") {
    run("./ts/index.js");
    run("./icu/index.js");
    run("./workspaces/index.js");
    run("./opt_tools/index.js");


}

if (global.full_test) {
    // huge_test 需要约 6 GB 峰值内存（几条用例各分配 1~1.7 GB 的 Buffer），
    // 常规 CI 跑不动，所以只在 --full 下执行。
    //
    // 但它此前**完全不在任何套件里**，于是 2021 年那批 IDL 收紧（把"数字隐式
    // 当 Buffer 长度"的转换移除）之后，其中两条用例已经在没有报错的情况下
    // 变成了 "TypeError: 参数无法转换"，长期没人发现。放进 --full 至少让它
    // 在 nightly / 本地全量跑时被覆盖。
}

run("./v8/index.js");
run("./tty/index.js");

// WASI preview1 host: the wasm syscalls suspend the fiber and resume it from
// the uv completion without blocking the isolate.
run("./wasi/index.js");

// `.wasm` modules: require()/import() compile, link and instantiate a binary,
// with WASI (or any other import namespace) injected explicitly.


run("./internal_test/helpers.js")

// Must stay last: it removes the per-run temp root and reports any file a
// suite left behind in the source tree.
run("./internal_test/temp_guard_test.js");

