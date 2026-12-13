// FormData API, split by constructor/parsing, methods, File/Blob and standards.
var { describe } = require('node:test');

describe('FormData', () => {
    run(__dirname + "/construct_parse_test.js");
    run(__dirname + "/methods_test.js");
    run(__dirname + "/file_blob_test.js");
    run(__dirname + "/binary_standards_test.js");
});
