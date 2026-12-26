// Async-local context suites: the AsyncLocalStorage API, its propagation and
// Node-compat cases, and AsyncResource.
var { describe } = require('node:test');

describe('async', () => {
    run(__dirname + "/local_storage_test.js");
    run(__dirname + "/local_storage_propagation_test.js");
    run(__dirname + "/async_resource_test.js");
    run(__dirname + "/microtask_test.js");
    run(__dirname + "/weak_ref_test.js");
    run(__dirname + "/async_callback_lifecycle_test.js");
    run(__dirname + "/undefined_return_test.js");
});
