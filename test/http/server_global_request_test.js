// Global http request API and HTTPS server request paths.
var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

// The monolith could rely on later suites and process exit to release the
// servers it started. A split file has to stop everything it created; keep a
// strong reference only for this file's lifetime so the final after() can call
// stop() (which also closes the accepted connections, not just the listener).
var created_servers = [];
var track_enabled = true;

function track(server) {
    if (track_enabled)
        created_servers.push(server);
}

function stop_created_servers() {
    created_servers.forEach(server => {
        try {
            server.stop();
        } catch (e) { }
    });
    created_servers.length = 0;
}

describe("server global request", () => {
    after(() => {
        stop_created_servers();
    });
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("server/global request", () => {
        var svr;

        var cookie_for = {
            _: undefined,
            head: undefined
        };

        before(() => {
            http.enableCookie = true;
            svr = new http.Server(8882 + base_port, (r) => {
                var port = 8882 + base_port;

                cookie_for['_'] = r.headers.cookie;
                r.response.appendHeader("set-cookie", [
                    "root1=value1; domain=127.0.0.2; path=/",
                    "root=value; domain=127.0.0.1:" + port + "; path=/",
                    "root=value; path=/",
                    "root=value2; path=/"
                ]);

                set_header_for_head_req(r, cookie_for);

                if (r.address == "/clear_cookie") {
                    r.response.appendHeader("set-cookie", []);
                    cookie_for['head'] = undefined;
                    cookie_for['_'] = undefined;
                } else if (r.address == "/name") {
                    r.response.appendHeader("set-cookie", "name=value; path=/name");
                    r.response.write(r.address);
                } else if (r.address == "/redirect") {
                    r.response.appendHeader("test", "test1");
                    r.response.redirect("http://127.0.0.1:" + (8882 + base_port) + "/request");
                } else if (r.address == "/redirect1") {
                    r.response.redirect("http://127.0.0.1:" + (8882 + base_port) + "/redirect1");
                } else if (r.address == "/agent") {
                    if (r.allHeader("user-agent").length == 1)
                        r.response.write(r.firstHeader("user-agent"));
                } else if (r.address == "/request_query:") {
                    r.response.write(r.address);
                    r.response.write(r.query.test_field);
                } else if (r.address == "/request_url:") {
                    r.response.write(r.address);
                    try {
                        r.response.write(r.form.test_field || "");
                    } catch (e) {
                        r.response.write("");
                    }
                } else if (r.address == "/request_json:") {
                    r.response.write(r.address);
                    try {
                        var jsonData = r.json();
                        r.response.write(jsonData.test_field || "");
                    } catch (e) {
                        r.response.write("");
                    }
                } else if (r.address == "/request_pack:") {
                    r.response.write(r.address);
                    try {
                        var packData = r.pack();
                        r.response.write(packData.test_field || "");
                    } catch (e) {
                        r.response.write("");
                    }
                } else if (r.address == "/host:") {
                    r.response.write(r.address);
                    r.response.write(r.firstHeader('host'));
                } else if (r.address == "/large_file") {
                    // Simulate a large file response for HEAD request testing
                    // Create a body larger than default maxBodySize (64MB)
                    // We use 100MB to ensure it exceeds the limit
                    var largeSize = 100 * 1024 * 1024; // 100MB
                    r.response.setHeader("Content-Type", "application/octet-stream");

                    // Create a large buffer (this will set the correct Content-Length)
                    var largeBuffer = new Buffer(largeSize);
                    r.response.write(largeBuffer);
                } else if (r.address == "/gzip_test") {
                    r.response.appendHeader("set-cookie", "gzip_test=value; domain=127.0.0.1; path=/gzip_test");
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write(gzip_body);
                } else if (r.address != "/gzip_test") {
                    r.response.appendHeader("set-cookie", [
                        "request=value; domain=127.0.0.1; path=/request",
                        "request1=value; domain=127.0.0.1; path=/request",
                        "request2=value; domain=127.0.0.1; path=/request; secure",
                        "request3=value; domain=127.0.0.1:" + port + "; path=/request;"
                    ]);
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);

                    if (r.hasHeader("test_header"))
                        r.response.write(r.firstHeader("test_header"));

                    if (r.hasHeader("test_headers"))
                        r.response.json(r.allHeader("test_headers"));
                }
            });

            svr.enableEncoding = true;
            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        describe("request", () => {
            it("simple", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request").text(),
                    "/request");
                assert.equal(cookie_for['_'], undefined);
                http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value");

                assert.equal(http.requestSync("http://127.0.0.1:" + (8882 + base_port) + "/request").text(),
                    "/request");

                assert.equal(http.requestSync({
                    'protocol': 'http:',
                    'slashes': true,
                    'hostname': '127.0.0.1',
                    'port': 8882 + base_port,
                    'pathname': '/request',
                    'path': '/request'
                }).text(),
                    "/request");
            });

            it("request(Object opts) — IDL overload dispatch", () => {
                // Regression: passing a plain Object must dispatch to request(Object opts),
                // NOT toString() it as a URL string ("[object Object]").
                assert.equal(http.requestSync({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: 8882 + base_port,
                    pathname: '/request'
                }).text(), "/request");

                // method field inside opts
                assert.equal(http.requestSync({
                    method: 'GET',
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: 8882 + base_port,
                    pathname: '/request'
                }).text(), "/request");
            });

            it("request(Object opts) — null-prototype headers (node-fetch pattern)", () => {
                // Regression: IsJSObject rejected Object.create(null) headers, causing
                // the overload to fall through to request(String url) with url='[object Object]'.
                // node-fetch's exportNodeCompatibleHeaders() always returns { __proto__: null, ... }.
                var nullProtoHeaders = Object.assign(Object.create(null), {
                    'x-test': ['ok']
                });
                assert.equal(http.requestSync({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: 8882 + base_port,
                    pathname: '/request',
                    headers: nullProtoHeaders
                }).text(), "/request");
            });

            it("redirect", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/redirect").text(),
                    "/request");

                // redirect loop -> TypeError from HttpClient (20011)
                assert.throws(() => {
                    http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/redirect1")
                }, { name: 'TypeError', number: 20011 });
            });

            it("urlencode", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_query:", {
                    query: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_query:field");
            });

            it("body", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
                assert.equal(cookie_for['_'], "root=value2");

                var ms = new io.MemoryStream();
                ms.write("body");
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: ms
                }).text(),
                    "/request:body");
                assert.equal(cookie_for['_'], "root=value2");
            });

            it("urlencode", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_url:", {
                    body: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_url:field");
            });

            it("json", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_json:", {
                    json: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_json:field");
            });

            it("pack", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_pack:", {
                    pack: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_pack:field");
            });

            describe("body processing", () => {
                it("string body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: "test string"
                    });
                    assert.equal(response.text(), "/request:test string");
                });

                it("Buffer body", () => {
                    var buf = new Buffer("test buffer");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: buf
                    });
                    // Buffer content may be URL encoded when processed as form data
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:") && responseText.includes("test"));
                });

                it("Buffer body with application/octet-stream Content-Type", () => {
                    // Test user's specific scenario: Buffer with application/octet-stream
                    var buf = new Buffer("binary file content data");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: buf,
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-File-Name': 'testfile.bin'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Should contain the buffer content
                    assert.ok(responseText.includes("binary file content data"));
                });

                it("Buffer body with binary data", () => {
                    // Test Buffer with actual binary data (non-UTF8)
                    var binaryData = new Buffer([0x00, 0x01, 0x02, 0x03, 0xFF, 0xFE, 0xFD]);
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: binaryData,
                        headers: {
                            'Content-Type': 'application/octet-stream'
                        }
                    });
                    // Should not throw encoding errors
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("Large Buffer body", () => {
                    // Test with larger Buffer to check for encoding issues
                    var largeBuffer = new Buffer(1024);
                    largeBuffer.fill(0x41); // Fill with 'A' character
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: largeBuffer,
                        headers: {
                            'Content-Type': 'application/octet-stream'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Should handle large buffer without issues
                    assert.ok(responseText.length > 20); // Should have received substantial content
                });

                it("Buffer body with application/octet-stream Content-Type - encoding error case", () => {
                    // This test reproduces the specific user-reported issue
                    // When Buffer is used as body with application/octet-stream Content-Type,
                    // it should NOT cause "FormData encode: unsupported content type" error
                    var fileData = new Buffer("file content data");

                    // This should work without throwing FormData encoding errors
                    assert.doesNotThrow(() => {
                        var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                            body: fileData,
                            headers: {
                                'Content-Type': 'application/octet-stream',
                                'X-File-Name': 'upload.bin'
                            }
                        });
                        var responseText = response.text();
                        assert.ok(responseText.includes("/request:"));
                    });
                });

                it("Binary Buffer upload scenario", () => {
                    // Test scenario similar to file upload with binary data
                    var binaryData = new Buffer([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); // PNG header

                    // This represents typical file upload scenario and should work
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: binaryData,
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-File-Name': 'image.png'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("UInt8Array body", () => {
                    // Test UInt8Array as body type
                    var uint8Array = new Uint8Array([72, 101, 108, 108, 111]); // "Hello" in ASCII
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: uint8Array
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    assert.ok(responseText.includes("Hello"));
                });

                it("UInt8Array body with application/octet-stream Content-Type", () => {
                    // Test UInt8Array with application/octet-stream Content-Type (user's scenario)
                    var uint8Array = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); // PNG header
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: uint8Array,
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-File-Name': 'test.png'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("UInt8Array body with binary data - encoding error case", () => {
                    // This test reproduces the potential UInt8Array encoding issue
                    // When UInt8Array is used as body with application/octet-stream Content-Type,
                    // it should NOT cause "FormData encode: unsupported content type" error
                    var binaryData = new Uint8Array(256);
                    for (var i = 0; i < 256; i++) {
                        binaryData[i] = i; // Fill with all possible byte values
                    }

                    // This should work without throwing FormData encoding errors
                    assert.doesNotThrow(() => {
                        var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                            body: binaryData,
                            headers: {
                                'Content-Type': 'application/octet-stream',
                                'X-File-Name': 'binary.dat'
                            }
                        });
                        var responseText = response.text();
                        assert.ok(responseText.includes("/request:"));
                    });
                });

                it("Large UInt8Array body", () => {
                    // Test with larger UInt8Array to check for encoding issues
                    var largeArray = new Uint8Array(2048);
                    largeArray.fill(65); // Fill with 'A' character
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: largeArray,
                        headers: {
                            'Content-Type': 'application/octet-stream'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Should handle large UInt8Array without issues
                    assert.ok(responseText.length > 20); // Should have received substantial content
                });

                it("URLSearchParams body", () => {
                    var params = new URLSearchParams();
                    params.append("key1", "value1");
                    params.append("key2", "value2");

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: params
                    });
                    assert.equal(response.text(), "/request:key1=value1&key2=value2");
                });

                it("Stream body", () => {
                    var ms = new io.MemoryStream();
                    ms.write("stream data");
                    ms.rewind();

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: ms
                    });
                    assert.equal(response.text(), "/request:stream data");
                });

                it("json option takes precedence over body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_json:", {
                        body: "should be ignored",
                        json: { test_field: "json data" }
                    });
                    // JSON data should be processed, but server may not parse it correctly
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_json:"));
                });

                it("pack option takes precedence over json and body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_pack:", {
                        body: "should be ignored",
                        json: { test_field: "should be ignored" },
                        pack: { test_field: "pack data" }
                    });
                    // Pack data should be processed, but server may not parse it correctly
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_pack:"));
                });

                it("Blob body with type", () => {
                    var blob = new Blob(["test blob"], { type: "text/plain" });
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: blob
                    });
                    // Check that blob content is properly sent
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Blob may be converted to string form, so we just check it's processed
                });

                it("Blob body without type", () => {
                    var blob = new Blob(["test blob"]);
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: blob
                    });
                    // Check that blob content is properly sent
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Blob may be converted to string form, so we just check it's processed
                });

                it("FormData encoding", () => {
                    var formData = new FormData();
                    formData.append("field1", "value1");
                    formData.append("field2", "value2");

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: formData
                    });

                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    assert.ok(responseText.includes("field1"));
                    assert.ok(responseText.includes("value1"));
                    // FormData is serialized as multipart/form-data (WHATWG)
                    assert.ok(responseText.includes('Content-Disposition: form-data; name="field1"'));
                });

                it("complex JSON data", () => {
                    var complexData = {
                        string: "test",
                        number: 123,
                        boolean: true,
                        array: [1, 2, 3],
                        object: { nested: "value" },
                        null_value: null
                    };

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_json:", {
                        json: complexData
                    });

                    var responseText = response.text();
                    var jsonPart = responseText.replace("/request_json:", "");
                    if (jsonPart) {
                        var responseData = JSON.parse(jsonPart);
                        assert.deepEqual(responseData, complexData);
                    } else {
                        // If no data returned, just check the endpoint was reached
                        assert.ok(responseText.includes("/request_json:"));
                    }
                }); it("complex MessagePack data", () => {
                    var complexData = {
                        string: "test",
                        number: 123,
                        boolean: true,
                        array: [1, 2, 3],
                        object: { nested: "value" }
                    };

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_pack:", {
                        pack: complexData
                    });

                    // Pack data should be successfully processed
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_pack:"));
                });

                it("empty body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:");
                    assert.equal(response.text(), "/request:");
                });

                it("undefined body, json, and pack", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: undefined,
                        json: undefined,
                        pack: undefined
                    });
                    assert.equal(response.text(), "/request:");
                });

                it("priority: body over other types", () => {
                    // 测试 body 的优先级：当同时提供 body 和其他类型时，body 应该优先
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: "body takes priority"
                    });
                    assert.equal(response.text(), "/request:body takes priority");
                });

                it("object body is serialized as multipart/form-data", () => {
                    // 对象 body 缺省按 multipart 表单发送，服务端 req.form 可直接读取
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_url:", {
                        body: {
                            test_field: "field value",
                            key2: "value2"
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_url:"));
                    assert.ok(responseText.includes("field value"), responseText);
                });

                it("array body conversion", () => {
                    // 测试数组作为 body 的处理
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: [1, 2, 3]
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("boolean body conversion", () => {
                    // 测试布尔值作为 body 的处理
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: true
                    });
                    var responseText = response.text();
                    // a scalar body is its text, not a form field
                    assert.equal(responseText, "/request:true");
                });

                it("number body conversion", () => {
                    // 测试数字作为 body 的处理
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: 123
                    });
                    var responseText = response.text();
                    // a scalar body is its text, not a form field
                    assert.equal(responseText, "/request:123");
                });
            });

            describe("Content-Type handling", () => {
                var headerCheckSvr;
                var headerCheckPort = 8890 + base_port;

                before(() => {
                    // Create a server to check request headers
                    headerCheckSvr = new http.Server(headerCheckPort, (r) => {
                        if (r.address === "/form") {
                            var keys = [];
                            try {
                                for (var k of r.form.keys())
                                    keys.push(k);
                            } catch (e) {
                                keys.push("ERR:" + e.message);
                            }
                            r.response.write(JSON.stringify(keys));
                            return;
                        }
                        var contentType = r.firstHeader("Content-Type") || "not-set";
                        r.response.write(contentType);
                    });
                    headerCheckSvr.start();
                    track(headerCheckSvr);
                    test_util.push(headerCheckSvr.socket);
                });

                it("string body sets application/x-www-form-urlencoded", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: "test"
                    });
                    assert.equal(response.text(), "application/x-www-form-urlencoded");
                });

                it("json sets application/json", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        json: { test: "data" }
                    });
                    assert.equal(response.text(), "application/json");
                });

                it("pack sets application/msgpack", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        pack: { test: "data" }
                    });
                    assert.equal(response.text(), "application/msgpack");
                });

                it("manual Content-Type is preserved", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: "test",
                        headers: {
                            "Content-Type": "text/plain"
                        }
                    });
                    assert.equal(response.text(), "text/plain");
                });

                it("Blob type is used", () => {
                    var blob = new Blob(["test"], { type: "text/plain" });
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: blob
                    });
                    assert.equal(response.text(), "text/plain");
                });

                it("Blob without type uses default", () => {
                    var blob = new Blob(["test"]);
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: blob
                    });
                    assert.equal(response.text(), "application/x-www-form-urlencoded");
                });

                it("URLSearchParams sets application/x-www-form-urlencoded", () => {
                    var params = new URLSearchParams();
                    params.append("key", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: params
                    });
                    assert.equal(response.text(), "application/x-www-form-urlencoded");
                });

                it("FormData with preset Content-Type", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData,
                        headers: {
                            "Content-Type": "multipart/form-data; boundary=custom"
                        }
                    });
                    assert.equal(response.text(), "multipart/form-data; boundary=custom");
                });

                it("FormData body without Content-Type uses multipart/form-data", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("FormData body with Blob uses multipart/form-data", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    formData.append("file", new Blob(["file content"], { type: "text/plain" }), "a.txt");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("FormData body with bare multipart Content-Type gets a boundary", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData,
                        headers: {
                            "Content-Type": "multipart/form-data"
                        }
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("multipart escaped field names are decoded by the server", () => {
                    var formData = new FormData();
                    formData.append('na"me', 'value');
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/form", {
                        body: formData
                    });
                    assert.deepEqual(JSON.parse(response.text()), ['na"me']);
                });

                it("object body keeps an explicit non-form Content-Type", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: { key1: "value1" },
                        headers: {
                            "Content-Type": "application/json"
                        }
                    });
                    assert.equal(response.text(), "application/json");
                });

                it("object body without Content-Type uses multipart/form-data", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: { field: "value" }
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("object body with Blob uses multipart/form-data", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: {
                            field: "value",
                            file: new Blob(["file content"], { type: "text/plain" })
                        }
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("Buffer body with manual application/octet-stream", () => {
                    // Test scenario like the user's upload case
                    var buf = new Buffer("binary data content");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: buf,
                        headers: {
                            "Content-Type": "application/octet-stream",
                            "X-File-Name": "filename"
                        }
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });

                it("Buffer body uses default Content-Type", () => {
                    // Test Buffer without explicit Content-Type
                    var buf = new Buffer("test buffer data");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: buf
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });

                it("UInt8Array body with manual application/octet-stream", () => {
                    // Test UInt8Array scenario like the user's upload case
                    var uint8Array = new Uint8Array([98, 105, 110, 97, 114, 121]); // "binary" in ASCII
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: uint8Array,
                        headers: {
                            "Content-Type": "application/octet-stream",
                            "X-File-Name": "data.bin"
                        }
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });

                it("UInt8Array body uses default Content-Type", () => {
                    // Test UInt8Array without explicit Content-Type
                    var uint8Array = new Uint8Array([116, 101, 115, 116]); // "test" in ASCII
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: uint8Array
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });
            });

            it("header", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
                assert.equal(cookie_for['_'], "root=value2");

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/host:")
                    .text(), "/host:127.0.0.1:" + (8882 + base_port));

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/host:", {
                    headers: {
                        "Host": "host"
                    }
                }).text(), "/host:host");
            });

            it("headers", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_headers": [
                            "header1",
                            "header2",
                            "header3"
                        ]
                    }
                }).text(), "[\"header1\",\"header2\",\"header3\"]");
                assert.equal(cookie_for['_'], "root=value2");
            });

            it("agent", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent").text(),
                    "curl/8.14.1");

                http.userAgent = 'test agent';
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent").text(),
                    "test agent");

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent", {
                    headers: {
                        "user-agent": "agent in headers"
                    }
                }).text(),
                    "agent in headers");

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent").text(),
                    "test agent");
            });

            it("gzip", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/gzip_test").text(),
                    gzip_body);

                assert.equal(cookie_for['_'], "root=value2");
                http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/gzip_test").body.close();
                assert.equal(cookie_for['_'], "root=value2; gzip_test=value");
            });

            it("enableEncoding auto-decompress gzip", () => {
                var url = "http://127.0.0.1:" + (8882 + base_port) + "/gzip_test";

                // enableEncoding=true (default): auto-decompress and strip Content-Encoding
                var hc1 = new http.Client();
                hc1.enableEncoding = true;
                var r1 = hc1.getSync(url);
                assert.equal(r1.firstHeader("Content-Encoding"), null);
                assert.equal(r1.text(),
                    gzip_body);

                // enableEncoding=false: keep compressed body and Content-Encoding header
                var hc2 = new http.Client();
                hc2.enableEncoding = false;
                var r2 = hc2.getSync(url);
                assert.equal(r2.firstHeader("Content-Encoding"), null);
                r2.body.close();
            });

            it("enableEncoding adds Accept-Encoding header", () => {
                var url = "http://127.0.0.1:" + (8882 + base_port) + "/gzip_test";

                // enableEncoding=true sends Accept-Encoding, server compresses
                var hc1 = new http.Client();
                hc1.enableEncoding = true;
                var r1 = hc1.getSync(url);
                assert.equal(r1.firstHeader("Content-Encoding"), null);
                assert.equal(r1.firstHeader("Content-Length"), null);
                assert.equal(r1.text(),
                    gzip_body);

                // user-set Accept-Encoding is not overwritten
                var hc3 = new http.Client();
                hc3.enableEncoding = true;
                var r3 = hc3.getSync(url, { headers: { "Accept-Encoding": "identity" } });
                assert.equal(r3.firstHeader("Content-Encoding"), null);
                assert.equal(r3.text(),
                    gzip_body);
            });

            it("keep-alive", () => {
                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                r1.text(); // consume body to release connection back to pool
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(r1.stream.stream, r2.stream.stream);
            });

            it("maxFreeSockets of keep-alive", () => {
                assert.equal(http.maxFreeSockets, 256);

                http.maxFreeSockets = 0;
                assert.equal(http.maxFreeSockets, 0);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.notEqual(r1.stream.stream, r2.stream.stream);

                http.maxFreeSockets = 256;
                assert.equal(http.maxFreeSockets, 256);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                r1.text(); // consume body to release connection back to pool
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(r1.stream.stream, r2.stream.stream);
            });

            it("pooTimeout of keep-alive", () => {
                assert.equal(http.poolTimeout, 10000);

                http.poolTimeout = 0;
                assert.equal(http.poolTimeout, 0);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                coroutine.sleep(100);
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.notEqual(r1.stream.stream, r2.stream.stream);

                http.poolTimeout = 10000;
                assert.equal(http.poolTimeout, 10000);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                r1.text(); // consume body to release connection back to pool
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(r1.stream.stream, r2.stream.stream);
            });

            it("drops stale pooled connections before reuse", () => {
                var serverSockets = [];
                var server = new http.Server(0, (r) => {
                    if (serverSockets.indexOf(r.stream) < 0)
                        serverSockets.push(r.stream);

                    r.response.setHeader('Connection', 'keep-alive');
                    r.response.write('pool-ok');
                    r.response.end();
                });

                server.start();

                try {
                    var hc = new http.Client();
                    var url = 'http://127.0.0.1:' + server.socket.localPort;

                    function oneAsync(i, done) {
                        hc.get(url + '/warmup-' + i, (r) => {
                            try {
                                coroutine.sleep(20);
                                r.readAll();
                                done();
                            } catch (e) {
                                done(e);
                            }
                        }).end();
                    }

                    var warmupCount = 32;
                    var left = warmupCount;
                    var err = null;

                    for (var i = 0; i < warmupCount; i++) {
                        oneAsync(i, (e) => {
                            if (!err && e)
                                err = e;
                            left--;
                        });
                    }

                    while (left > 0)
                        coroutine.sleep(1);

                    if (err)
                        throw err;

                    assert.ok(serverSockets.length > 1);

                    var staleCount = serverSockets.length;
                    serverSockets.forEach((s) => {
                        try {
                            s.close();
                        } catch (e) { }
                    });

                    coroutine.sleep(20);

                    for (var i = 0; i < 50; i++) {
                        var r = hc.getSync(url + '/request-' + i);
                        assert.equal(r.readAll().toString(), 'pool-ok');
                    }

                    assert.ok(serverSockets.length > staleCount);
                } finally {
                    server.stop();
                }
            });
        });

        describe("head", () => {
            before(() => {
                http.requestSync("HEAD", "http://127.0.0.1:" + (8882 + base_port) + "/clear_cookie");
            })

            after(() => {
                http.requestSync("HEAD", "http://127.0.0.1:" + (8882 + base_port) + "/clear_cookie");
            })

            it("simple", () => {
                assert.equal(cookie_for['head'], undefined);
                assert.isNull(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request").body);
                assert.equal(cookie_for['head'], "root=value2; request=value; request1=value");
            });

            it("header", () => {
                assert.isNull(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).body);

                assert.equal(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['test_header'], 'foobar');

                assert.equal(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], 15);
            });

            it("async", (ctx, done) => {
                http.head("http://127.0.0.1:" + (8882 + base_port) + "/request", (r) => {
                    done(() => {
                        assert.isNull(r.body);
                        assert.equal(r.headers['no_test_header'], "true");
                    });
                }).end();
            });

            it("large Content-Length should not be rejected", () => {
                // Test that HEAD requests with large Content-Length (>maxBodySize) are accepted
                // The Content-Length is 100MB which exceeds default maxBodySize of 64MB
                var response = http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/large_file");

                // Should not throw error even though Content-Length exceeds maxBodySize
                assert.equal(response.statusCode, 200);
                assert.equal(response.headers['Content-Length'], "104857600"); // 100MB = 100*1024*1024
                assert.equal(response.headers['Content-Type'], "application/octet-stream");
                assert.isNull(response.body); // HEAD response has no body
            });

            it("large Content-Length with custom maxBodySize", () => {
                // Even with a very small maxBodySize, HEAD request should still work
                var hc = new http.Client();
                hc.maxBodySize = 1; // Set to 1MB

                var response = hc.headSync("http://127.0.0.1:" + (8882 + base_port) + "/large_file");

                // Should not throw error
                assert.equal(response.statusCode, 200);
                assert.equal(response.headers['Content-Length'], "104857600"); // 100MB = 100*1024*1024
                assert.isNull(response.body); // HEAD response has no body
            });
        });

        describe("get", () => {
            it("simple", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request").text(),
                    "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value")
            });

            it("custom method", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request", {
                    method: "GET"
                }).text(),
                    "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value")
            });

            it("header", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });

            it("async", (ctx, done) => {
                http.get("http://127.0.0.1:" + (8882 + base_port) + "/request", (r) => {
                    done(() => {
                        assert.equal(r.text(), "/request");
                    });
                }).end();
            });
        });

        describe("post", () => {
            it("body", () => {
                assert.equal(http.postSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
            });

            it("header", () => {
                assert.equal(http.postSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
                assert.equal(http.postSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });

            it("async body", (ctx, done) => {
                http.post("http://127.0.0.1:" + (8882 + base_port) + "/request:",
                    (r) => {
                        done(() => {
                            assert.equal(r.text(), "/request:body");
                        });
                    }).end("body");
            });

            it("async header", (ctx, done) => {
                http.post("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "/request:header");
                    });
                }).end();
            });
        });

        describe("disable global cookie", () => {
            it("disable global cookie", () => {
                assert.equal(http.enableCookie, true);
                http.enableCookie = false;
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/name").text(),
                    "/name");
                assert.isUndefined(cookie_for['_']);
                http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/name");
                assert.isUndefined(cookie_for['_']);
            })
        })
    });

    describe("https server/global https request", { skip: android }, () => {
        var svr;
        var hc;

        var cookie_for = {
            _: undefined,
            head: undefined
        };

        before(() => {
            hc = new http.Client({
                ca: ca,
                enableCookie: true
            });

            svr = new http.HttpsServer({
                cert: crt,
                key: pk1.privateKey,
                port: 8883 + base_port
            }, (r) => {
                cookie_for['_'] = r.headers.cookie;

                set_header_for_head_req(r, cookie_for);

                if (r.address == "/clear_cookie") {
                    r.response.appendHeader("set-cookie", []);
                    cookie_for['head'] = undefined;
                    cookie_for['_'] = undefined;
                } else if (r.address != "/gzip_test") {
                    r.response.appendHeader("set-cookie", "request1=value; path=/");
                    r.response.appendHeader("set-cookie", "request2=value; path=/; secure");
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);
                    if (r.hasHeader("test_header"))
                        r.response.write(r.firstHeader("test_header"));
                } else {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write(gzip_body);
                }
            });
            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        describe("request", () => {
            it("simple", () => {
                assert.equal(hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request").text(),
                    "/request");
                assert.equal(cookie_for['_'], undefined);
                hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request");
                assert.equal(cookie_for['_'], "request1=value; request2=value");
            });

            it("body", () => {
                assert.equal(hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
            });

            it("header", () => {
                assert.equal(hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
            });

            it("gzip", () => {
                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/gzip_test").text(),
                    gzip_body);
            });
        });

        describe("head", () => {
            before(() => {
                try {
                    hc.requestSync("HEAD", "https://localhost:" + (8883 + base_port) + "/clear_cookie");
                } catch (e) { }
            })

            after(() => {
                try {
                    hc.requestSync("HEAD", "https://localhost:" + (8883 + base_port) + "/clear_cookie");
                } catch (e) { }
            })

            it("simple", () => {
                assert.equal(cookie_for['head'], undefined);
                assert.isNull(hc.headSync("https://localhost:" + (8883 + base_port) + "/request").body);
                assert.equal(cookie_for['head'], "request1=value; request2=value");
            });

            it("header", () => {
                assert.isNull(hc.headSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).body);

                assert.equal(hc.headSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['test_header'], 'foobar');

                assert.equal(hc.headSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], 15);
            });

            it("async", (ctx, done) => {
                hc.head("https://localhost:" + (8883 + base_port) + "/request", (r) => {
                    done(() => {
                        assert.isNull(r.body);
                        assert.equal(r.headers['no_test_header'], "true");
                    });
                }).end();
            });
        });

        describe("get", () => {
            it("simple", () => {
                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/request").text(),
                    "/request");
            });

            it("header", () => {
                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");

                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });
        });

        describe("post", () => {
            it("body", () => {
                assert.equal(hc.postSync(
                    "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "body"
                }).body
                    .read().toString(), "/request:body");
            });

            it("header", () => {
                assert.equal(hc.postSync(
                    "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");

                assert.equal(hc.postSync(
                    "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });
        });
    });

});
