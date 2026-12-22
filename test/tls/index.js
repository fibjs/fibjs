// tls suites: the secure-context/socket/server matrix and the handler unions.
// Certificates are in tls_files/.
var { describe } = require('node:test');

describe('tls', () => {
    run(__dirname + "/tls_test.js");
    run(__dirname + "/tls_lifecycle_test.js");
    run(__dirname + "/tls_verify_test.js");
    run(__dirname + "/tls_error_test.js");
    run(__dirname + "/tls_perf_test.js");
    run(__dirname + "/tls_bio_lock_stress_test.js");
    run(__dirname + "/pqc_test.js");
    run(__dirname + "/tls_arguments_test.js");
    run(__dirname + "/tls_generate_test.js");
});
