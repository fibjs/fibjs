// db suites. _helpers.js holds the shared SQL test body and fixture cleanup.
var { describe } = require('node:test');

describe('db', () => {
    run(__dirname + "/open_test.js");
    run(__dirname + "/sqlite_test.js");
    run(__dirname + "/sqlite_encrypt_test.js");
    run(__dirname + "/leveldb_test.js");
    // Redis needs a live server; opt-in through FIBJS_TEST_REDIS.
    if (process.platform != "android" && process.env.FIBJS_TEST_REDIS)
        run(__dirname + "/redis_test.js");
});
