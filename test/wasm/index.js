// WebAssembly modules: require/import and WASI imports.
var { describe } = require('node:test');

describe('wasm', () => {
    run(__dirname + "/wasm_module_test.js");
    run(__dirname + "/wasm_test.js");
});
