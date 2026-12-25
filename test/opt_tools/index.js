// npm installer/opt_tools suites. The install lifecycle remains CI-gated.
if (process.env.CI && process.platform != "android")
    run(__dirname + "/install_lifecycle_test.js");
run(__dirname + "/opt_tools_test.js");
run(__dirname + "/opt_tools_tree_test.js");
run(__dirname + "/opt_tools_shadow_test.js");
run(__dirname + "/opt_tools_tree_resolve_test.js");
run(__dirname + "/opt_tools_peer_set_test.js");
run(__dirname + "/npx_test.js");
