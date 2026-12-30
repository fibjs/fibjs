// XML/DOM suites. The browser-agnostic DOM tests come first; selector tests
// are shared with the browser page harness. The full corpus sweep is CI-only.
run(__dirname + "/dom_test.js");
run(__dirname + "/xml_dom_test.js");
run(__dirname + "/namespace_test.js");
run(__dirname + "/html_test.js");
run(__dirname + "/html_fibjs_basic_test.js");
run(__dirname + "/html_fibjs_advanced_test.js");
run(__dirname + "/parse_test.js");
run(__dirname + "/serialization_test.js");
run(__dirname + "/query_test.js");
run(__dirname + "/selector_basic_test.js");
run(__dirname + "/selector_advanced_test.js");
run(__dirname + "/int32_regression_test.js");

if (process.env.CI)
    run(__dirname + "/xml_suite.js");
