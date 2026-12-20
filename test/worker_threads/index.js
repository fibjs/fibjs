// Worker suites. node_test covers the Node.js-compatible surface first, then
// fibjs_runtime/fibjs_terminate exercise the fibjs-specific extensions and
// lifecycle, and worker_info covers the getWorkers() introspection extension.
// exec_ipc_hold.js, exec_sleep.js and worker_threads_files/ are the local
// helpers these suites spawn.
run(__dirname + "/node_test.js");
run(__dirname + "/message_port_stress_test.js");
run(__dirname + "/fibjs_runtime_test.js");
run(__dirname + "/fibjs_terminate_test.js");
run(__dirname + "/acpool_test.js");
run(__dirname + "/worker_info_test.js");
run(__dirname + "/gui_isolate_test.js");
run(__dirname + "/isolate_recycle_test.js");
