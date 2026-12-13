// readline suites: the interface/line/close basics and the advanced
// AbortSignal/history/terminal cases.
var { describe } = require('node:test');

describe('readline', () => {
    run(__dirname + "/readline_test.js");
    run(__dirname + "/readline_advanced_test.js");
});
