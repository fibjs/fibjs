// mq suites: message/handler basics, routing/async handlers, and the
// parameter-union/pipe/memory-stream cases.
run(__dirname + "/mq_test.js");
run(__dirname + "/mq_routing_test.js");
run(__dirname + "/mq_arguments_test.js");
run(__dirname + "/handler_map_test.js");
