// fs suites. Fixtures live next to the suites (fs_files/, dir_test/,
// fs_test_fixture.js and workspaces_files/).
var { describe } = require('node:test');

describe('fs', () => {
    run(__dirname + "/stat_test.js");
    run(__dirname + "/stream_test.js");
    run(__dirname + "/read_write_test.js");
    run(__dirname + "/node_compat_test.js");
    run(__dirname + "/descriptor_unions_test.js");
    run(__dirname + "/fs_glob_test.js");
    run(__dirname + "/fs_stream_test.js");
    run(__dirname + "/fs_stream_wrapper_test.js");
    run(__dirname + "/fswatch_test.js");
});
