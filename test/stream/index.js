// stream suites: state/predicates and file/network events, then the
// write-queue/backpressure and pipe-destination cases.
var { describe } = require('node:test');

describe('stream', () => {
    run(__dirname + "/stream_test.js");
    run(__dirname + "/stream_backpressure_test.js");
    run(__dirname + "/stream_options_test.js");
});
