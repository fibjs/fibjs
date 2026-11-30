// Worker suites. node_test covers the Node.js-compatible surface first, then
// fibjs_test exercises the fibjs-specific extensions and lifecycle.
run(__dirname + "/node_test.js");
run(__dirname + "/fibjs_runtime_test.js");
run(__dirname + "/fibjs_terminate_test.js");
