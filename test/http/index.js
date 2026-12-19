// HTTP suites. The wire-level suites run first, then the server-side pieces,
// then the client-side pieces.
var { describe } = require('node:test');

describe('http', () => {
    run(__dirname + "/message_headers_test.js");
    run(__dirname + "/message_headers_baseline_test.js");
    run(__dirname + "/message_headers_concurrency_test.js");
    run(__dirname + "/abort_lifecycle_stress_test.js");
    run(__dirname + "/message_parse_test.js");
    run(__dirname + "/message_response_test.js");
    run(__dirname + "/server_basic_test.js");
    run(__dirname + "/compat_stream_test.js");
    run(__dirname + "/server_global_request_test.js");
    run(__dirname + "/server_client_test.js");
    run(__dirname + "/server_rfc_test.js");
    run(__dirname + "/file_handler_test.js");
    run(__dirname + "/client_test.js");
    run(__dirname + "/callback_test.js");
    run(__dirname + "/response_test.js");
    run(__dirname + "/request_test.js");
});
