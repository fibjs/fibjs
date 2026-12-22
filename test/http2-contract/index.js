// Frozen T1 HTTP/2 contract suites (see README.md).
// Run with:
//   fibjs test/http2-contract/index.js
//   node --test test/http2-contract/stream.contract.test.js test/http2-contract/session.contract.test.js
run(__dirname + "/stream.contract.test.js");
run(__dirname + "/session.contract.test.js");
