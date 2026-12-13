// addons api suites, split by the addon case family. The addon binaries are
// loaded from the fibjs bin directory, so the suites have no local fixtures.
var { describe } = require('node:test');

describe('addons', () => {
    run(__dirname + "/addons_test.js");
    run(__dirname + "/addons_constructor_test.js");
    run(__dirname + "/addons_general_test.js");
    run(__dirname + "/addons_api_test.js");
});
