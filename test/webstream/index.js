// Web Streams suites. readable_test covers the constructor/reader/controller
// surface; readable_edge_test covers from()/pull/cancel and BYOB edge cases.
run(__dirname + "/readable_test.js");
run(__dirname + "/readable_edge_test.js");
run(__dirname + "/writable_signal_test.js");
