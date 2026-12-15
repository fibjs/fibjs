// Type-system suites: builtin declarations, IDL tooling, then the TypeScript
// declaration checks.
run(__dirname + "/check_builtin_test.js");
run(__dirname + "/idl_check_test.js");
run(__dirname + "/async_bridge_test.js");
run(__dirname + "/types_test.js");
run(__dirname + "/handler_types_test.js");
run(__dirname + "/declarations_test.js");
run(__dirname + "/map_values_test.js");
run(__dirname + "/disposable_test.js");
