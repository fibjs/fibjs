// coroutine suites.
var { describe } = require('node:test');

describe('coroutine', () => {
    run(__dirname + "/coroutine_test.js");
    run(__dirname + "/lock_test.js");
});
