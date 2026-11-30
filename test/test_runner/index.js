// Test-runner, CLI entry and reporter regression suites.
run(__dirname + "/test_test.js");
run(__dirname + "/test_proc_test.js");
run(__dirname + "/runner_filter_test.js");
run(__dirname + "/runner_hook_test.js");
run(__dirname + "/cli_help_test.js");
run(__dirname + "/cli_run_test.js");
run(__dirname + "/man_test.js");
run(__dirname + "/registry_test.js");
if (process.platform != "android") {
    run(__dirname + "/cov_test.js");
    run(__dirname + "/scripts_test.js");
}
