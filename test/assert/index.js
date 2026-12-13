// assert suites.
var { describe } = require('node:test');

describe('assert', () => {
    run(__dirname + "/assert_test.js");
    run(__dirname + "/assertion_error_test.js");
});
