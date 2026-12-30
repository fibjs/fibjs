// io suites.
var { describe } = require('node:test');

describe('io', () => {
    run(__dirname + "/buffered_test.js");
    run(__dirname + "/io_test.js");
    run(__dirname + "/int32_regression_test.js");
});
