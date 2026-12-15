// CommonJS loaders: require resolution, package.json, builtins, Module/cache.
var { describe } = require('node:test');

describe('module', () => {
    run(__dirname + "/module_test.js");
    run(__dirname + "/module_cache_test.js");
});
run(__dirname + "/require_compat_test.js");
