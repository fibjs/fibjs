// fs suites. Fixtures stay at test/fs_files and test level; the files use
// ROOT = ../ to keep the original paths stable after the move.
run(__dirname + "/stat_test.js");
run(__dirname + "/stream_test.js");
run(__dirname + "/read_write_test.js");
run(__dirname + "/node_compat_test.js");
run(__dirname + "/descriptor_unions_test.js");
