// stream suites: state/predicates and file/network events, then the
// write-queue/backpressure and pipe-destination cases.
run(__dirname + "/stream_test.js");
run(__dirname + "/stream_backpressure_test.js");
