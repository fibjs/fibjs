// Server/client interactions, cookies, timeouts, abort and body streams.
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

describe("server client", () => {
    after(() => {
        stop_created_servers();
    });
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("server/client", () => {
        var svr;

        var cookie_for = {
            _: undefined,
            head: undefined
        };

        before(() => {
            http.enableCookie = true;
            var pcnt = 0;
            svr = new http.Server(8884 + base_port, (r) => {
                var port = 8884 + base_port;
                cookie_for['_'] = r.headers.cookie;

                r.response.appendHeader("set-cookie", "root1=value1; domain=127.0.0.2; path=/");
                r.response.appendHeader("set-cookie", "root=value; domain=127.0.0.1:" + port + "; path=/");
                r.response.appendHeader("set-cookie", "root=value; path=/");
                r.response.appendHeader("set-cookie", "root=value2; path=/");

                set_header_for_head_req(r, cookie_for);

                if (r.address == "/clear_cookie") {
                    r.response.appendHeader("set-cookie", []);
                    cookie_for['head'] = undefined;
                    cookie_for['_'] = undefined;
                } else if (r.address == "/timeout") {
                    coroutine.sleep(500);
                    r.response.write(r.address);
                } else if (r.address == "/name") {
                    r.response.appendHeader("set-cookie", "name=value; domain=127.0.0.1:" + port + "; path=/name");
                    r.response.write(r.address);
                } else if (r.address == "/redirect") {
                    r.response.appendHeader("test", "test1");
                    r.response.redirect("request");
                } else if (r.address == "/redirect/a/b/c") {
                    r.response.redirect("/d");
                } else if (r.address == "/redirect/a/b/d") {
                    r.response.redirect("e");
                } else if (r.address == "/redirect/a/b/f") {
                    r.response.redirect("../g");
                } else if (r.address == "/redirect1") {
                    r.response.redirect("http://127.0.0.1:" + (8884 + base_port) + "/redirect1");
                } else if (r.address == '/parallel') {
                    var n = pcnt++;
                    coroutine.sleep(100);
                    var n1 = pcnt++;
                    r.response.write(new String(n1 - n - 1));
                } else if (r.address == "/disconnect_test") {
                    console.log("/disconnect_test");
                    var _stream = r.stream;
                    r.response.write(r.address);
                    setTimeout(() => {
                        _stream.close();
                    }, 50);
                } else if (r.address == "/connection") {
                    r.response.write(r.keepAlive.toString());
                } else if (r.address != "/gzip_test") {
                    r.response.appendHeader("set-cookie", "request=value; domain=127.0.0.1; path=/request");
                    r.response.appendHeader("set-cookie", "request1=value; domain=127.0.0.1; path=/request");
                    r.response.appendHeader("set-cookie", "request2=value; domain=127.0.0.1; path=/request; secure");
                    r.response.appendHeader("set-cookie", "request3=value; domain=127.0.0.1:" + port + "; path=/request;");
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);
                    if (r.hasHeader("test_header"))
                        r.response.write(r.firstHeader("test_header"));
                } else {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.appendHeader("set-cookie", "gzip_test=value; domain=127.0.0.1; path=/gzip_test");
                    r.response.write(gzip_body);
                }
            });
            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        describe("request & cookie", () => {
            var client = new http.Client();

            it("simple", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request").text(),
                    "/request");

                assert.equal(cookie_for['_'], undefined);
                client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value");
            });

            describe("head", () => {
                before(() => {
                    client.requestSync("HEAD", "http://127.0.0.1:" + (8884 + base_port) + "/clear_cookie");
                })

                after(() => {
                    client.requestSync("HEAD", "http://127.0.0.1:" + (8884 + base_port) + "/clear_cookie");
                })

                it("simple", () => {
                    assert.equal(cookie_for['head'], undefined);
                    assert.isNull(client.headSync("http://127.0.0.1:" + (8884 + base_port) + "/request").body);
                    assert.equal(cookie_for['head'], "root=value2; request=value; request1=value");
                });

                it("header", () => {
                    assert.isNull(client.headSync("http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                        headers: {
                            "test_header": "header"
                        }
                    }).body);

                    assert.equal(client.headSync("http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                        headers: {
                            "test_header": "header"
                        }
                    }).headers['test_header'], 'foobar');
                });

                it("async", (ctx, done) => {
                    client.head("http://127.0.0.1:" + (8884 + base_port) + "/request", (r) => {
                        done(() => {
                            assert.isNull(r.body);
                            assert.equal(r.headers['no_test_header'], "true");
                        });
                    }).end();
                });
            });

            it("redirect", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect").text(),
                    "/request");

                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value");
                assert.throws(() => {
                    client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect1")
                }, { name: 'TypeError', number: 20011 });
            });

            it("check cookie validity", () => {
                client.cookies.push(0);
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect").text(),
                    "/request");
            });

            it("body", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
            });

            it("header", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
            });

            it("gzip", () => {
                assert.equal(client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/gzip_test").text(),
                    gzip_body);
                assert.equal(cookie_for['_'], "root=value2");
                client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/gzip_test");
                assert.equal(cookie_for['_'], "root=value2; gzip_test=value");
            });

            it('parallel', () => {
                var rs = coroutine.parallel(() => {
                    return client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/parallel").text();
                }, 2);
                assert.ok(rs[0] !== '0' || rs[1] !== '0');
            });
        });

        it("disable client cookie", () => {
            var client = new http.Client();

            assert.equal(client.enableCookie, true);
            client.enableCookie = false;
            assert.equal(client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/name").text(),
                "/name");
            assert.equal(cookie_for['_'], undefined);

            client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/name");
            assert.equal(cookie_for['_'], undefined);
        });

        it("remote disconnect", () => {
            var client = new http.Client();

            assert.equal(client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/disconnect_test").text(),
                "/disconnect_test");

            coroutine.sleep(100);

            assert.equal(client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/disconnect_test").text(),
                "/disconnect_test");
        });

        describe("client timeout & global client timeout", () => {
            var client = new http.Client();

            it("overtime", () => {
                client.timeout = 200;

                var t1 = new Date();
                // client timeout -> CALL_E_TIMEOUT (20021)
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout")
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("intime", () => {
                client.timeout = 1000;

                assert.equal(client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout").text(),
                    "/timeout");
                var t2 = new Date();
            });

            it("global overtime", () => {
                http.timeout = 200;

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout")
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("global intime", () => {
                http.timeout = 1000;
                assert.equal(http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout").text(),
                    "/timeout");
            });
        });

        describe("per-request timeout option", () => {
            it("per-request timeout overrides client timeout (overtime)", () => {
                var client = new http.Client();
                client.timeout = 5000;

                var t1 = new Date();
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                        timeout: 200
                    });
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("per-request timeout overrides client timeout (intime)", () => {
                var client = new http.Client();
                client.timeout = 200;

                assert.equal(client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                    timeout: 1000
                }).text(), "/timeout");
            });

            it("per-request timeout with global http (overtime)", () => {
                http.timeout = 5000;

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                        timeout: 200
                    });
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("per-request timeout with global http (intime)", () => {
                http.timeout = 200;

                assert.equal(http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                    timeout: 1000
                }).text(), "/timeout");
            });
        });

        describe("abort control", () => {
            var abortPort = 8932 + base_port;
            var abortSvr;

            before(() => {
                abortSvr = new http.Server(abortPort, (r) => {
                    if (r.address == "/timeout") {
                        coroutine.sleep(500);
                        r.response.write("/timeout");
                        return;
                    }

                    r.response.write("ok");
                });
                abortSvr.start();
                track(abortSvr);
                test_util.push(abortSvr.socket);
            });

            it("client aborts in-flight request via signal", () => {
                var client = new http.Client();
                client.timeout = 5000;

                var controller = new AbortController();
                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });

                var t1 = new Date();
                // abort -> Node-aligned AbortError with code ABORT_ERR
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("global http aborts in-flight request via signal", () => {
                http.timeout = 5000;

                var controller = new AbortController();
                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("already-aborted signal rejects immediately", () => {
                var controller = new AbortController();
                controller.abort("pre-abort");

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 100);
            });

            it("AbortSignal.any() aborts request when any source fires", () => {
                var ac1 = new AbortController();
                var ac2 = new AbortController();
                var composite = AbortSignal.any([ac1.signal, ac2.signal]);

                coroutine.start(() => {
                    coroutine.sleep(100);
                    ac2.abort();
                });

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: composite
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("req.abort() cancels in-flight request via signal callback", () => {
                var client = new http.Client();
                client.timeout = 5000;

                // AbortSignal callback internally calls req.abort() which closes the socket.
                var controller = new AbortController();
                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });

                var t1 = new Date();
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("req.abort() on async http.request cancels request", (ctx, done) => {
                var controller = new AbortController();
                var req = http.request("http://127.0.0.1:" + abortPort + "/timeout", {
                    signal: controller.signal
                }, (res) => {
                    done(new Error("should not get response"));
                });

                req.on("error", (err) => {
                    done(() => {
                        assert.ok(err);
                    });
                });

                req.end();

                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });
            });

            it("req.abort() on new request without socket does not throw", () => {
                var req = new http.Request();
                assert.doesNotThrow(() => {
                    req.abort();
                });
            });

            it("async abort delivers the same error as the sync path", (ctx, done) => {
                // The 'error' event is emitted from the completing thread, so
                // the error description (name/code/number/message) must travel
                // with the payload; otherwise the event reports "[0] Success".
                var syncErr = null;
                try {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: AbortSignal.timeout(100)
                    });
                } catch (e) {
                    syncErr = e;
                }

                assert.equal(syncErr.name, "TimeoutError");
                assert.equal(syncErr.code, "TIMEOUT_ERR");
                assert.equal(syncErr.number, 20021);
                assert.equal(syncErr.message, "The operation timed out.");

                var req = http.get("http://127.0.0.1:" + abortPort + "/timeout", {
                    signal: AbortSignal.timeout(100)
                }, () => {
                    done(new Error("should not get response"));
                });

                req.on("error", (err) => {
                    done(() => {
                        assert.equal(err.name, syncErr.name);
                        assert.equal(err.code, syncErr.code);
                        assert.equal(err.number, syncErr.number);
                        assert.equal(err.message, syncErr.message);
                        assert.equal(err.args.method, "GET");
                        assert.equal(err.args.url, "http://127.0.0.1:" + abortPort + "/timeout");
                    });
                });
            });

            it("async manual abort reports AbortError", (ctx, done) => {
                var controller = new AbortController();
                var req = http.get("http://127.0.0.1:" + abortPort + "/timeout", {
                    signal: controller.signal
                }, () => {
                    done(new Error("should not get response"));
                });

                req.on("error", (err) => {
                    done(() => {
                        assert.equal(err.name, "AbortError");
                        assert.equal(err.code, "ABORT_ERR");
                        assert.equal(err.number, 20022);
                        assert.equal(err.message, "The operation was aborted.");
                    });
                });

                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });
            });
        });

        describe("keep-alive", () => {
            function test_keep_alive(def_conn, req_conn) {
                const hc = new http.Client(def_conn);

                var r1 = hc.getSync("http://127.0.0.1:" + (8884 + base_port) + "/connection", req_conn);

                return r1.text();
            }

            it("contructor", () => {
                assert.equal(test_keep_alive({}, {}), "true");
                assert.equal(test_keep_alive({
                    keepAlive: false
                }, {}), "false");
            });

            it("request", () => {
                assert.equal(test_keep_alive({}, {
                    keepAlive: false
                }), "false");
                assert.equal(test_keep_alive({
                    keepAlive: false
                }, {
                    keepAlive: true
                }), "true");
            });

            it("header", () => {
                assert.equal(test_keep_alive({}, {
                    keepAlive: false,
                    headers: {
                        "Connection": "keep-alive"
                    }
                }), "true");
                assert.equal(test_keep_alive({}, {
                    keepAlive: true,
                    headers: {
                        "Connection": "close"
                    }
                }), "false");
            });
        });

        it("autoredirect", () => {
            assert.equal(http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect/a/b/c').text(),
                "/d");
            assert.equal(http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect/a/b/d').text(),
                "/redirect/a/b/e");
            assert.equal(http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect/a/b/f').text(),
                "/redirect/a/g");
        });

        it("disable autoredirect", () => {
            http.autoRedirect = false;
            try {
                var resp = http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect');
                assert.equal(resp.headers.location, "request");
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect").firstHeader("test"),
                    "test1");
            } finally {
                http.autoRedirect = true;
            }
        })
    });

    describe("body stream", () => {
        // All http.Client responses now always return a BodyStream —
        // the { streaming: true } option is no longer needed (kept for compatibility
        // but has no effect). These tests verify correct body reading behavior.
        var svr;
        const streamPort = 8891 + base_port;

        before(() => {
            svr = new http.Server(streamPort, (r) => {
                if (r.address === "/chunked") {
                    // multiple writes without Content-Length → chunked encoding
                    r.response.write("hello ");
                    r.response.write("world");
                    r.response.write("!");
                } else if (r.address === "/content-length") {
                    var body = "content-length body";
                    r.response.appendHeader("Content-Length", body.length);
                    r.response.write(body);
                } else if (r.address === "/big") {
                    var chunk = new Buffer(1024).fill(65); // 1 KB of 'A'
                    r.response.appendHeader("Content-Length", chunk.length * 4);
                    for (var i = 0; i < 4; i++)
                        r.response.write(chunk);
                } else if (r.address === "/json") {
                    var body = '{"ok":true}';
                    r.response.appendHeader("Content-Type", "application/json");
                    r.response.appendHeader("Content-Length", body.length);
                    r.response.write(body);
                }
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);
        });

        function readAllStream(stream) {
            var parts = [];
            var chunk;
            while ((chunk = stream.read(4096)) !== null)
                parts.push(chunk.toString());
            return parts.join('');
        }

        it("chunked: body is a readable stream with correct content", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            assert.equal(resp.statusCode, 200);
            var body = readAllStream(resp.body);
            resp.body.close();
            assert.equal(body, "hello world!");
        });

        it("content-length: body is a readable stream with correct content", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            assert.equal(resp.statusCode, 200);
            var body = readAllStream(resp.body);
            resp.body.close();
            assert.equal(body, "content-length body");
        });

        it("each response has an independent body stream", () => {
            var hc = new http.Client();
            var r1 = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var r2 = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            assert.equal(readAllStream(r1.body), "content-length body");
            r1.body.close();
            assert.equal(readAllStream(r2.body), "hello world!");
            r2.body.close();
        });

        it("partial read + early close does not throw", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/big");
            assert.equal(resp.statusCode, 200);
            var first = resp.body.read(512);
            assert.notEqual(first, null);
            assert.equal(first.length, 512);
            resp.body.close();
        });

        it("resp.text() consumes the body stream", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            assert.notEqual(resp.body, null);
            assert.equal(resp.text(), "content-length body");
            resp.body.close();
        });

        it("concurrent resp.text() consumes a streaming body once across 50 rounds", () => {
            var hc = new http.Client();
            for (var round = 0; round < 50; round++) {
                var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
                assert.equal(resp.bodyUsed, false);
                var results = coroutine.parallel([0, 1], () => {
                    try {
                        return { value: resp.text() };
                    } catch (e) {
                        return { error: e };
                    }
                });
                var values = results.filter((r) => r.value !== undefined);
                var errors = results.filter((r) => r.error !== undefined);
                assert.equal(values.length, 1, 'round ' + round);
                assert.equal(values[0].value, "content-length body");
                assert.equal(errors.length, 1, 'round ' + round);
                assert.equal(errors[0].error.name, 'TypeError');
                assert.equal(errors[0].error.code, 'ERR_INVALID_STATE');
                assert.ok(String(errors[0].error.message).indexOf('body has already been consumed') >= 0);
                assert.equal(resp.bodyUsed, true);
                resp.body.close();
            }
        });

        it("resp.bytes() returns raw Buffer", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var buf = resp.bytes();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.toString(), "content-length body");
            resp.body.close();
        });

        it("resp.blob() returns Blob with correct size", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var b = resp.blob();
            assert.equal(b.size, "content-length body".length);
            resp.body.close();
        });

        it("resp.blob(type) returns Blob with given MIME type", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var b = resp.blob("text/plain");
            assert.equal(b.size, "content-length body".length);
            assert.equal(b.type, "text/plain");
            resp.body.close();
        });

        it("bodyUsed is false before read and true after", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            assert.equal(resp.bodyUsed, false);
            resp.text();
            assert.equal(resp.bodyUsed, true);
            resp.body.close();
        });

        it("resp.json() parses JSON body", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/json");
            var obj = resp.json();
            assert.equal(obj.ok, true);
            resp.body.close();
        });

        it("body.readAll() reads chunked stream completely", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            var buf = resp.body.readAll();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.toString(), "hello world!");
            resp.body.close();
        });

        it("body.readAll() reads content-length stream completely", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var buf = resp.body.readAll();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.toString(), "content-length body");
            resp.body.close();
        });

        it("body.readAll() reads large body completely", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/big");
            var buf = resp.body.readAll();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.length, 4096);
            resp.body.close();
        });

        it("body.readAll() returns null for empty body", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            resp.body.readAll(); // consume first
            var buf = resp.body.readAll();
            assert.equal(buf, null);
            resp.body.close();
        });
    });

    todo("unix socket", () => {
        var _port = (8888 + base_port);
        var _path = process.platform === 'win32' ? "//./pipe/port_" + _port : os.homedir() + '/port_' + _port;

        var svr = new http.Server(_path, (r) => {
            r.response.write("hello, " + r.address);
        });
        svr.start();

        track(svr);

        test_util.push(svr.socket);

        var u_path = "http://" + encodeURIComponent(_path) + "/unix";

        assert.equal(http.getSync(u_path).text(), "hello, /unix");
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 1: JSHandler injects res = req.response as second argument
    // ─────────────────────────────────────────────────────────────────────────
    describe("handler res parameter injection", () => {
        var port = 8898 + base_port;
        var svr;

        after(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("handler receives (req, res) where res === req.response", () => {
            var capturedSame = null;
            svr = new http.Server(port, (req, res) => {
                capturedSame = (res === req.response);
                res.write('ok');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + port + '/');
            assert.equal(resp.statusCode, 200);
            assert.strictEqual(capturedSame, true);
        });

        it("single-param handler (req) still works — backward compat", () => {
            svr = new http.Server(port + 1, (req) => {
                req.response.write('legacy');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + (port + 1) + '/');
            assert.equal(resp.statusCode, 200);
            assert.equal(resp.text(), 'legacy');
        });

        it("res.write() via second param sends correct response body", () => {
            svr = new http.Server(port + 2, (req, res) => {
                res.statusCode = 200;
                res.write('hello from res');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + (port + 2) + '/');
            assert.equal(resp.text(), 'hello from res');
        });

        it("res.writeHead() sets status code and headers", () => {
            svr = new http.Server(port + 3, (req, res) => {
                res.writeHead(201, { 'X-Custom': 'test-value' });
                res.write('created');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + (port + 3) + '/');
            assert.equal(resp.statusCode, 201);
            assert.equal(resp.firstHeader('X-Custom'), 'test-value');
            assert.equal(resp.text(), 'created');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 2: TcpServer/HttpServer inherit EventEmitter — on/emit events
    // ─────────────────────────────────────────────────────────────────────────

    describe("H2 leader/waiter: concurrent first connections", () => {
        // Regression test for "[20009] Invalid procedure call." when several
        // requests race to establish the FIRST connection to an HTTPS host
        // that negotiates http/1.1 (ALPN != h2):
        //
        //   1. The first fiber becomes the H2 handshake leader (h2_acquire),
        //      the others queue as waiters (h2_wait_settings) and suspend.
        //   2. The leader learns ALPN != h2 and wakes the waiters with
        //      CALL_E_INVALID_CALL via h2_fail().
        //   3. The waiter's error() must fall back to an independent
        //      connection. The old check `at(h2_wait_settings)` could never
        //      match there: AsyncState only switches m_state when the parked
        //      handler is re-entered, so while queued the machine still
        //      reports prepare(). The waiter then surfaced [20009] instead of
        //      performing the request.

        function startHttpsServer() {
            var s = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: 0 }, (req) => {
                req.response.write('ok');
            });
            s.start();
            track(s);
            test_util.push(s.socket);
            return s;
        }

        function concurrentGets(hc, url, n) {
            return new Promise((resolve) => {
                var results = [];
                var left = n;
                for (var i = 0; i < n; i++) {
                    coroutine.start(() => {
                        try {
                            var r = hc.getSync(url);
                            assert.equal(r.text(), 'ok');
                            results.push('ok');
                        } catch (e) {
                            results.push(String(e.message || e));
                        }
                        if (--left === 0)
                            resolve(results);
                    });
                }
            });
        }

        it("all concurrent first requests succeed without [20009]", async () => {
            var svr = startHttpsServer();
            try {
                var url = 'https://localhost:' + svr.socket.localPort + '/';
                for (var round = 0; round < 3; round++) {
                    // Fresh client per round: empty pool forces concurrent
                    // first connections (leader/waiter race) every round.
                    var hc = new http.Client({ ca: ca });
                    var results = await concurrentGets(hc, url, 4);
                    var bad = results.filter((r) => r !== 'ok');
                    assert.deepEqual(bad, [], 'round ' + round + ' failures: ' + JSON.stringify(bad));
                }
            } finally {
                svr.stop();
            }
        });
    });

    // Phase 3: listen() mode — no-port constructor + listen()
    // ─────────────────────────────────────────────────────────────────────────
});
