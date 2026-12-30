// util suites, split by API family.
var { describe } = require('node:test');

describe('util', () => {
    run(__dirname + "/base_test.js");
    run(__dirname + "/format_test.js");
    run(__dirname + "/async_test.js");
    run(__dirname + "/parse_args_test.js");
    run(__dirname + "/text_test.js");
    run(__dirname + "/int32_regression_test.js");
});
