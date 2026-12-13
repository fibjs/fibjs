// path suites: the core path API, the normalize/join/relative cases split out
// for the line budget, and path.matchesGlob.
var { describe } = require('node:test');

describe('path', () => {
    run(__dirname + "/path_test.js");
    run(__dirname + "/path_join_test.js");
    run(__dirname + "/path_match_test.js");
});
