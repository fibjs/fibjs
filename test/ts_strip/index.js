// TypeScript stripping suites. The files are split by input shape; keep this
// order so failures point at the same feature area as before.
run(__dirname + "/basic_test.js");
run(__dirname + "/syntax_test.js");
run(__dirname + "/real_world_1_test.js");
run(__dirname + "/real_world_2_test.js");
run(__dirname + "/regressions_test.js");
run(__dirname + "/conformance_test.js");
