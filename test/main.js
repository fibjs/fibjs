#!/usr/local/bin/fibjs

global.full_test = process.argv.indexOf('--full') >= 0;

const CI_SUBPROCESS_CHECK = !!process.env.CI_SUBPROCESS_CHECK;

run("./assert_test.js");
run("./assertion_error_test.js");
run("./test_test.js");
run("./test_proc_test.js");

// CLI regression suites: they spawn the binary through process.execPath and
// assert the command line contract and the behavior of the --test runner.
run("./runner_filter_test.js");
run("./runner_hook_test.js");
run("./cli_help_test.js");
run("./cli_run_test.js");
run("./man_test.js");
run("./types/check_builtin_test.js");
run("./types/idl_check_test.js");
run("./types/idl_examples_test.js");

run("./class_test.js");
run("./error/types_test.js");
run("./error/payload_test.js");
run("./error/codes_test.js");

run("./abortcontroller_test.js");
run("./async_local_storage_test.js");
run("./async_resource_test.js");
run("./headers_test.js");
run("./structuredClone_test.js");
run("./message_channel_test.js");
run("./webstream_test.js");
run("./stream_test.js");

run("./perf_test.js");
run("./console_test.js");
run("./punycode_test.js");
run("./timer_test.js");
run("./buffer/basic_test.js");
run("./buffer/node_compat_test.js");
run("./buffer/encoding_semantics_test.js");
run("./encoding_test.js");
run("./atob_btoa_test.js");
run("./path_test.js");
run("./path_match_test.js");
run("./util_test.js");
run("./semver_test.js");
run("./ts_strip/basic_test.js");
run("./ts_strip/imports_test.js");
run("./ts_strip/syntax_test.js");
run("./ts_strip/tolerance_test.js");
run("./ts_strip/real_world_1_test.js");
run("./ts_strip/real_world_2_test.js");
run("./ts_strip/regressions_test.js");
run("./types/types_test.js");
run("./types/declarations_test.js");
run("./promise_test.js");
run("./unhandled_rejection_test.js");
run("./microtask_test.js");
run("./xml/dom_test.js");
run("./xml/xml_dom_test.js");
run("./xml/namespace_test.js");
run("./xml/html_test.js");
run("./xml/html_fibjs_test.js");
run("./xml/parse_test.js");
run("./xml/serialization_test.js");
run("./xml/query_test.js");
run("./xml/selector_test.js");

if (process.env.CI)
    run("./xml/xml_suite.js");

run("./addons_test.js");

// The blocking pool must keep a worker when the OS refuses to create one (the
// regression behind the ia32 timeout); the case is skipped where a thread
// budget cannot be applied.
run("./acpool_test.js");

run("./coroutine_test.js");
run("./stack_test.js");
run("./fibmod_test.js");
run("./trigger_test.js");
run("./lock_test.js");
run("./fs_test.js");
run("./fs_stream_test.js");
run("./fs_glob_test.js");
run("./fswatch_test.js");
run("./ms_test.js");
run("./io_test.js");
run("./os_test.js");
run("./process_test.js");
run("./child_process_test.js");
run("./eval_test.js");
run("./json_test.js");
run("./module_test.js");
run("./module_cache_test.js");
run("./esm_test.js");
run("./net_test.js");
run("./dgram_test.js");
run("./buffered_test.js");
run("./hash_test.js");
run("./crypto_test.js");
run("./webcrypto_test.js");
run("./bbs_test.js");
run("./tls_test.js");
run("./string_decoder_test.js");
run("./readline_test.js");
run("./url_search_params_test.js");
run("./blob_test.js");
run("./formdata_test.js");
run("./url_test.js");
run("./file_url_support_test.js");
run("./worker_threads/node_test.js");
run("./worker_threads/fibjs_test.js");
run("./querystring_test.js");
run("./mime_test.js");
run("./http/message_test.js");
run("./http/server_test.js");
run("./http/file_handler_test.js");
run("./http/client_test.js");
run("./http/callback_test.js");
run("./http/response_test.js");
run("./http/request_test.js");
run("./http2_test.js");
run("./fetch_test.js");
run("./sse_test.js");
run("./mq_test.js");
run("./rtc_test.js");
run("./rtc_listener_test.js");

// iOS has no GUI: the gui module is a stub (no_gui.cpp) and every webview call
// just throws "Webview not supported in this platform".
if (process.platform != "linux" && process.platform != "android" && process.platform != "ios")
    run("./gui_test.js");

run("./registry_test.js");
run("./uuid_test.js");
run("./zlib_test.js");
run("./unzip_test.js");
run("./ws_test.js");
run("./vm_test.js");
run("./db_test.js");
run("./vec_test.js");
run("./wasm_test.js");

if (process.platform != "android") {
    run("./dns_test.js");
    run("./ts_test.js");
    run("./icu_test.js");
    run("./workspaces_test.js");
    run("./cov_test.js");
    run("./opt_tools_test.js");
    run("./opt_tools_tree_test.js");
    run("./opt_tools_shadow_test.js");
    run("./opt_tools_tree_resolve_test.js");
    run("./scripts_test.js");
    run("./npx_test.js");

    // Redis needs a live server; db-test.sh does not start one, so the suite
    // is opt-in through FIBJS_TEST_REDIS (e.g. redis://127.0.0.1).
    if (process.env.FIBJS_TEST_REDIS)
        run("./redis_test.js");

    // selfzip repackages the running binary and loads a prebuilt helper addon
    // (fib-inject) to do it; that addon has no iOS build, and iOS does not
    // allow loading dylibs from outside the bundle anyway.
    if (process.platform != "ios")
        run("./selfzip_test.js");
}

if (global.full_test) {
    run("./tty_test.js");

    // huge_test 需要约 6 GB 峰值内存（几条用例各分配 1~1.7 GB 的 Buffer），
    // 常规 CI 跑不动，所以只在 --full 下执行。
    //
    // 但它此前**完全不在任何套件里**，于是 2021 年那批 IDL 收紧（把"数字隐式
    // 当 Buffer 长度"的转换移除）之后，其中两条用例已经在没有报错的情况下
    // 变成了 "TypeError: 参数无法转换"，长期没人发现。放进 --full 至少让它
    // 在 nightly / 本地全量跑时被覆盖。
    run("./huge_test.js");
}

run("./v8_test.js");

// WASI preview1 host: the wasm syscalls suspend the fiber and resume it from
// the uv completion without blocking the isolate.
run("./wasi_test.js");

// `.wasm` modules: require()/import() compile, link and instantiate a binary,
// with WASI (or any other import namespace) injected explicitly.
run("./wasm_module_test.js");

run("./getter_throw.js")

run("./internal_test/helpers.js")

if (process.env.CI && process.platform != "android") {
    run("./opt_tools_test/index.js")
}
