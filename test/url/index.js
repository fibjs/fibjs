// url suites, split by API area. The parameter unions stay top-level.
var { describe } = require('node:test');

describe('url', () => {
    run(__dirname + "/file_format_test.js");
    run(__dirname + "/parse_test.js");
    run(__dirname + "/whatwg_test.js");
    run(__dirname + "/domain_auth_test.js");
    run(__dirname + "/unions_test.js");
    run(__dirname + "/url_search_params_test.js");
    run(__dirname + "/file_url_support_test.js");
});
