// zip/unzip suites; selfzip needs the fib-inject addon and is skipped on iOS/android.
var { describe } = require('node:test');

describe('zip', () => {
    run(__dirname + "/unzip_test.js");
    if (process.platform != "ios" && process.platform != "android")
        run(__dirname + "/selfzip_test.js");
});
