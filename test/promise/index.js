// Promise rejection/channel behaviour and unhandled-rejection process cases.
var { describe } = require('node:test');

describe('promise', () => {
    run(__dirname + "/promise_test.js");
    run(__dirname + "/unhandled_rejection_test.js");
});
