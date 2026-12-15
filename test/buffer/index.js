// Buffer suites. basic covers the core API, encoding_semantics pins the
// conversion rules, node_compat the Node.js-shaped surface.
var { describe } = require('node:test');

describe('Buffer', () => {
    run(__dirname + "/basic_test.js");
    run(__dirname + "/basic_encoding_test.js");
    run(__dirname + "/node_compat_test.js");
    run(__dirname + "/file_compat_test.js");
    run(__dirname + "/encoding_semantics_test.js");
    run(__dirname + "/encoding_quirks_test.js");
    if (global.full_test)
        run(__dirname + "/huge_test.js");
});
