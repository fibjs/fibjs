// Error suites. Keep the registration order stable: later suites assume the
// constructors and helpers registered by the earlier ones only through globals.
run(__dirname + "/types_test.js");
run(__dirname + "/payload_test.js");
run(__dirname + "/codes_test.js");
run(__dirname + "/stack_test.js");
run(__dirname + "/getter_throw_test.js");
