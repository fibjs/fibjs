var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

describe("callback", () => {
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("callback API (Node.js style)", () => {
        var svr;
        var cbPort = 8940 + base_port;

        before(() => {
            svr = new http.Server(cbPort, (r) => {
                if (r.address == "/redirect-to-final") {
                    r.response.redirect("http://127.0.0.1:" + cbPort + "/final");
                } else if (r.address == "/redirect-chain") {
                    r.response.redirect("http://127.0.0.1:" + cbPort + "/redirect-to-final");
                } else if (r.address == "/final") {
                    r.response.write("final:" + r.method);
                } else if (r.address == "/echo-method") {
                    r.response.write(r.method);
                } else if (r.address == "/echo-body") {
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);
                } else if (r.address == "/echo-header") {
                    if (r.hasHeader("x-custom"))
                        r.response.write(r.firstHeader("x-custom"));
                    else
                        r.response.write("(none)");
                } else if (r.address == "/echo-agent") {
                    r.response.write(r.hasHeader("user-agent") ? r.firstHeader("user-agent") : "(no-ua)");
                } else if (r.address == "/delay-gc-cb") {
                    coroutine.sleep(400);
                    r.response.write("delay-gc-cb-ok");
                } else {
                    r.response.write(r.address);
                }
            });
            svr.start();
            test_util.push(svr.socket);
        });

        var base_url = "http://127.0.0.1:";

        function url(path) {
            return base_url + cbPort + path;
        }

        describe("http.request(url, callback)", () => {
            it("returns HttpRequest and callback receives response", (ctx, done) => {
                var req = http.request(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                });
                req.end();
                assert.ok(req);
            });

            it("request is an EventEmitter", (ctx, done) => {
                var req = http.request(url("/hello"), (r) => {
                    done();
                });
                req.end();
                assert.equal(typeof req.on, 'function');
                assert.equal(typeof req.once, 'function');
                assert.equal(typeof req.off, 'function');
            });

            it("dispatches by string url without opts", (ctx, done) => {
                http.request(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("callback request survives GC before delayed response", (ctx, done) => {
                var finished = false;
                var timer = null;

                var req = http.request(url("/delay-gc-cb"), (r) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);

                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "delay-gc-cb-ok");
                    });
                });

                req.on("error", (err) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);

                    done(() => {
                        throw new Error("unexpected request error: " + err);
                    });
                });

                req.end();

                req = undefined;

                coroutine.start(() => {
                    for (var i = 0; i < 3 && !finished; i++) {
                        test_util.gc();
                        coroutine.sleep(1);
                    }
                });

                timer = setTimeout(() => {
                    if (finished)
                        return;
                    finished = true;
                    done(() => {
                        throw new Error("timeout: callback request did not receive delayed response");
                    });
                }, 3000);
            });
        });

        describe("http.request(method, url, opts, callback)", () => {
            it("GET with opts", (ctx, done) => {
                http.request("GET", url("/echo-header"), {
                    headers: { "x-custom": "test-value" }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "test-value");
                    });
                }).end();
            });

            it("POST with body", (ctx, done) => {
                http.request("POST", url("/echo-body"),
                    (r) => {
                        done(() => {
                            assert.equal(r.text(), "/echo-bodypost-data");
                        });
                    }).end("post-data");
            });

            it("POST with body via write() + end()", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodywrite-data");
                    });
                });
                req.write("write-data");
                req.end();
            });

            it("POST with multiple write() calls", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodyabc");
                    });
                });
                req.write("a");
                req.write("b");
                req.write("c");
                req.end();
            });

            it("POST with write() + end(data)", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodyfirstlast");
                    });
                });
                req.write("first");
                req.end("last");
            });

            it("POST with end(Buffer)", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodybuf-data");
                    });
                });
                req.end(Buffer.from("buf-data"));
            });

            it("POST with end(Buffer, encoding)", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodybuf-enc");
                    });
                });
                req.end(Buffer.from("buf-enc"), "utf8");
            });

            it("POST with end(String, encoding)", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodystr-enc");
                    });
                });
                req.end(Buffer.from("str-enc").toString("hex"), "hex");
            });
        });

        describe("http.request(url, opts, callback)", () => {
            it("with headers", (ctx, done) => {
                http.request(url("/echo-header"), {
                    headers: { "x-custom": "via-url-opts" }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "via-url-opts");
                    });
                }).end();
            });
        });

        describe("http.request(opts, callback)", () => {
            it("with Object opts (hostname/protocol/pathname) — IDL overload dispatch", (ctx, done) => {
                // Regression: passing a plain Object must dispatch to request(Object opts),
                // NOT toString() it as a URL string ("[object Object]").
                http.request({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: cbPort,
                    pathname: '/hello'
                }, (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("with Object opts (hostname/port/path) without protocol", (ctx, done) => {
                http.request({
                    hostname: '127.0.0.1',
                    port: cbPort,
                    path: '/hello'
                }, (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("POST with Object opts (hostname/port/path)", (ctx, done) => {
                http.request({
                    method: 'POST',
                    hostname: '127.0.0.1',
                    port: cbPort,
                    path: '/echo-body'
                }, (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/echo-bodypost-data");
                    });
                }).end("post-data");
            });

            it("concurrent requests with Object opts (hostname/port/path)", (ctx, done) => {
                var total = 5;
                var left = total;
                var codes = [];
                var finished = false;

                function finish(fn) {
                    if (finished)
                        return;
                    finished = true;
                    done(fn);
                }

                for (var i = 0; i < total; i++) {
                    http.request({
                        hostname: '127.0.0.1',
                        port: cbPort,
                        path: '/hello'
                    }, (r) => {
                        if (finished)
                            return;

                        codes.push(r.statusCode);
                        left--;

                        if (left === 0) {
                            finish(() => {
                                assert.deepEqual(codes, [200, 200, 200, 200, 200]);
                            });
                        }
                    }).end();
                }
            });
        });

        describe("http.get(url, callback)", () => {
            it("auto-sends without end() and callback receives response (D-005)", (ctx, done) => {
                var req = http.get(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                });
                assert.ok(req);
                // D-005: http.get 自动发送请求,无需手动调用 end()(与 Node.js http.get 一致)
            });
        });

        describe("http.get(url, opts, callback)", () => {
            it("with custom headers", (ctx, done) => {
                http.get(url("/echo-header"), {
                    headers: { "x-custom": "get-opts" }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "get-opts");
                    });
                });
            });
        });

        describe("http.get/head auto-send without end() (D-005)", () => {
            it("http.get(url) event style without end() emits response", (ctx, done) => {
                var req = http.get(url("/hello"));
                req.on("response", (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                });
                // 不调用 end():http.get 自动发送
            });

            it("http.head(url, callback) without end()", (ctx, done) => {
                http.head(url("/echo-method"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                    });
                });
                // 不调用 end():http.head 自动发送
            });

            it("http.head(url) event style without end() emits response", (ctx, done) => {
                var req = http.head(url("/echo-method"));
                req.on("response", (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                    });
                });
                // 不调用 end():http.head 自动发送
            });

            it("http.get(url, callback) + end() still works (backward compat)", (ctx, done) => {
                var req = http.get(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/hello");
                    });
                });
                req.end(); // 旧模式:显式 end() 应保持无害
            });

            it("http.request(url, callback) without end() does NOT send", (ctx, done) => {
                var fired = false;
                var req = http.request(url("/hello"), (r) => {
                    fired = true;
                });
                coroutine.sleep(500);
                assert.equal(fired, false); // 与 Node.js http.request 一致:需手动 end()
                req.end(); // 完成请求,避免悬挂
                done();
            });

            it("http.post(url, callback) without end() does NOT send", (ctx, done) => {
                var fired = false;
                var req = http.post(url("/echo-body"), (r) => {
                    fired = true;
                });
                coroutine.sleep(500);
                assert.equal(fired, false); // post 需 write body 后手动 end()
                req.end();
                done();
            });
        });

        describe("HttpClient callback API", () => {
            var hc;

            before(() => {
                hc = new http.Client();
            });

            it("hc.request(method, url, opts, callback)", (ctx, done) => {
                hc.request("GET", url("/echo-header"), {
                    headers: { "x-custom": "hc-request" }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "hc-request");
                    });
                }).end();
            });

            it("hc.request(url, callback)", (ctx, done) => {
                hc.request(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("hc.request(url, opts, callback)", (ctx, done) => {
                hc.request(url("/echo-header"), {
                    headers: { "x-custom": "hc-url-opts" }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "hc-url-opts");
                    });
                }).end();
            });

            it("hc.request(opts, callback) — string url", (ctx, done) => {
                hc.request(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("hc.request(opts, callback) — Object opts (IDL overload dispatch)", (ctx, done) => {
                // Regression: plain Object must dispatch to request(Object opts),
                // NOT be coerced via toString() to \"[object Object]\".
                hc.request({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: cbPort,
                    pathname: '/hello'
                }, (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("hc.request(method, url, callback)", (ctx, done) => {
                hc.request("POST", url("/echo-body"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/echo-bodywrite-hc");
                    });
                }).end("write-hc");
            });

            it("hc.get(url, callback)", (ctx, done) => {
                hc.get(url("/hello"), (r) => {
                    done(() => {
                        assert.equal(r.text(), "/hello");
                    });
                }).end();
            });

            it("hc.get(url, opts, callback)", (ctx, done) => {
                hc.get(url("/echo-header"), {
                    headers: { "x-custom": "hc-get-opts" }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "hc-get-opts");
                    });
                }).end();
            });
        });

        describe("no callback request API", () => {
            it("http.request(url) returns HttpRequest and emits response", (ctx, done) => {
                var req = http.request(url("/hello"));
                req.end();
                assert.ok(req);
                assert.equal(typeof req.on, 'function');
                var finished = false;
                var timer = setTimeout(() => {
                    if (finished)
                        return;
                    finished = true;
                    done(() => {
                        throw new Error("timeout: request did not emit response event");
                    });
                }, 3000);

                req.once("response", (res) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);
                    done(() => {
                        assert.strictEqual(req.response, res);
                        assert.equal(res.statusCode, 200);
                        assert.equal(res.text(), "/hello");
                    });
                });
            });

            it("http.request(method, url, opts) emits response", (ctx, done) => {
                var req = http.request("POST", url("/echo-body"));
                req.end("no-cb-body");
                assert.ok(req);
                var finished = false;
                var timer = setTimeout(() => {
                    if (finished)
                        return;
                    finished = true;
                    done(() => {
                        throw new Error("timeout: request did not emit response event");
                    });
                }, 3000);

                req.once("response", (res) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);
                    done(() => {
                        assert.strictEqual(req.response, res);
                        assert.equal(res.statusCode, 200);
                        assert.equal(res.text(), "/echo-bodyno-cb-body");
                    });
                });
            });

            it("http.request(method, url) without opts emits response", (ctx, done) => {
                var req = http.request("GET", url("/echo-method"));
                req.end();
                var finished = false;
                var timer = setTimeout(() => {
                    if (finished)
                        return;
                    finished = true;
                    done(() => {
                        throw new Error("timeout: request did not emit response event");
                    });
                }, 3000);

                req.once("response", (res) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);
                    done(() => {
                        assert.equal(res.statusCode, 200);
                        assert.equal(res.text(), "GET");
                    });
                });
            });

            it("http.request(opts) with Object opts (hostname/port/path) emits response", (ctx, done) => {
                var req = http.request({
                    hostname: '127.0.0.1',
                    port: cbPort,
                    path: '/hello'
                });
                req.end();
                assert.ok(req);

                var finished = false;
                var timer = setTimeout(() => {
                    if (finished)
                        return;
                    finished = true;
                    done(() => {
                        throw new Error("timeout: request(opts) did not emit response event");
                    });
                }, 3000);

                req.once("response", (res) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);
                    done(() => {
                        assert.strictEqual(req.response, res);
                        assert.equal(res.statusCode, 200);
                        assert.equal(res.text(), "/hello");
                    });
                });
            });

            it("hc.request(url) returns HttpRequest and emits response", (ctx, done) => {
                var hc = new http.Client();
                var req = hc.request(url("/hello"));
                req.end();
                assert.ok(req);
                var finished = false;
                var timer = setTimeout(() => {
                    if (finished)
                        return;
                    finished = true;
                    done(() => {
                        throw new Error("timeout: request did not emit response event");
                    });
                }, 3000);

                req.once("response", (res) => {
                    if (finished)
                        return;
                    finished = true;
                    clearTimeout(timer);
                    done(() => {
                        assert.strictEqual(req.response, res);
                        assert.equal(res.statusCode, 200);
                        assert.equal(res.text(), "/hello");
                    });
                });
            });
        });

        describe("redirect with callback", () => {
            before(() => {
                http.autoRedirect = true;
            });
            it("callback receives final response after redirect", (ctx, done) => {
                http.get(url("/redirect-to-final"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "final:GET");
                    });
                }).end();
            });

            it("multi-hop redirect", (ctx, done) => {
                http.get(url("/redirect-chain"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), "final:GET");
                    });
                }).end();
            });

            it("returned request is same object across redirects", (ctx, done) => {
                var req = http.get(url("/redirect-to-final"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 200);
                    });
                });
                req.end();
                assert.ok(req);
            });
        });

        describe("callback with autoRedirect=false", () => {
            it("returns redirect response without following", (ctx, done) => {
                var hc = new http.Client();
                hc.autoRedirect = false;
                hc.get(url("/redirect-to-final"), (r) => {
                    done(() => {
                        assert.equal(r.statusCode, 302);
                    });
                }).end();
            });
        });

        describe("response streaming events", () => {
            it("res.on('data') receives body chunks", (ctx, done) => {
                http.get(url("/hello"), (res) => {
                    var chunks = [];
                    res.on("data", (chunk) => {
                        chunks.push(chunk);
                    });
                    res.on("end", () => {
                        done(() => {
                            assert.equal(Buffer.concat(chunks).toString(), "/hello");
                        });
                    });
                }).end();
            });

            it("res.setEncoding('utf8') makes data chunks strings", (ctx, done) => {
                http.get(url("/hello"), (res) => {
                    var chunks = [];

                    // returns the response, the way node returns its readable
                    assert.equal(res.setEncoding("utf8"), res);

                    res.on("data", (chunk) => {
                        chunks.push(chunk);
                    });
                    res.on("end", () => {
                        done(() => {
                            assert.equal(chunks.every(chunk => typeof chunk === "string"), true);
                            assert.equal(chunks.join(""), "/hello");
                        });
                    });
                }).end();
            });

            it("data chunks stay Buffers without setEncoding", (ctx, done) => {
                http.get(url("/hello"), (res) => {
                    var chunks = [];

                    res.on("data", (chunk) => {
                        chunks.push(chunk);
                    });
                    res.on("end", () => {
                        done(() => {
                            assert.equal(chunks.every(chunk => Buffer.isBuffer(chunk)), true);
                            assert.equal(Buffer.concat(chunks).toString(), "/hello");
                        });
                    });
                }).end();
            });

            it("sync response res.setEncoding('utf8') works", (ctx, done) => {
                var resp = http.getSync(url("/hello"));
                resp.setEncoding("utf8");

                var chunks = [];
                resp.on("data", (chunk) => {
                    chunks.push(chunk);
                });
                resp.on("end", () => {
                    done(() => {
                        assert.equal(chunks.join(""), "/hello");
                    });
                });
            });

            it("res.on('close') fires after end", (ctx, done) => {
                http.get(url("/hello"), (res) => {
                    res.on("data", () => { });
                    res.on("close", () => {
                        done();
                    });
                }).end();
            });

            it("sync mode res.on('data') works", (ctx, done) => {
                var resp = http.getSync(url("/hello"));
                var chunks = [];
                resp.on("data", (chunk) => {
                    chunks.push(chunk);
                });
                resp.on("end", () => {
                    done(() => {
                        assert.equal(Buffer.concat(chunks).toString(), "/hello");
                    });
                });
            });

            it("res.on('data') with callback + opts", (ctx, done) => {
                http.post(url("/echo-body"),
                    (res) => {
                        var chunks = [];
                        res.on("data", (chunk) => {
                            chunks.push(chunk);
                        });
                        res.on("end", () => {
                            done(() => {
                                assert.ok(Buffer.concat(chunks).toString().includes("streaming-test"));
                            });
                        });
                    }).end("streaming-test");
            });

            it("HttpClient res.on('data') works", (ctx, done) => {
                var hc = new http.Client();
                hc.get(url("/hello"), (res) => {
                    var chunks = [];
                    res.on("data", (chunk) => {
                        chunks.push(chunk);
                    });
                    res.on("end", () => {
                        done(() => {
                            assert.equal(Buffer.concat(chunks).toString(), "/hello");
                        });
                    });
                }).end();
            });
        });

        describe("agent option in opts", () => {
            it("http.request(opts) uses agent from opts", (ctx, done) => {
                var hc = new http.Client();
                hc.userAgent = "custom-agent-1";
                http.request({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: cbPort,
                    pathname: '/echo-agent',
                    agent: hc
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "custom-agent-1");
                    });
                }).end();
            });

            it("http.request(url, opts, callback) uses agent from opts", (ctx, done) => {
                var hc = new http.Client();
                hc.userAgent = "custom-agent-2";
                http.request(url("/echo-agent"), { agent: hc }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "custom-agent-2");
                    });
                }).end();
            });

            it("http.request(method, url, opts, callback) uses agent from opts", (ctx, done) => {
                var hc = new http.Client();
                hc.userAgent = "custom-agent-3";
                http.request("GET", url("/echo-agent"), { agent: hc }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "custom-agent-3");
                    });
                }).end();
            });

            it("http.get(url, opts, callback) uses agent from opts", (ctx, done) => {
                var hc = new http.Client();
                hc.userAgent = "custom-agent-4";
                http.get(url("/echo-agent"), { agent: hc }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "custom-agent-4");
                    });
                }).end();
            });

            it("agent timeout applies to request", (ctx, done) => {
                var hc = new http.Client();
                hc.timeout = 5000;
                hc.userAgent = "timeout-agent";
                http.request(url("/echo-agent"), { agent: hc }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "timeout-agent");
                    });
                }).end();
            });

            it("agent option does not affect global client", (ctx, done) => {
                var oldUA = http.userAgent;
                var hc = new http.Client();
                hc.userAgent = "isolated-agent";
                http.request(url("/echo-agent"), { agent: hc }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "isolated-agent");
                        assert.equal(http.userAgent, oldUA);
                    });
                }).end();
            });

            it("no agent option uses global client", (ctx, done) => {
                var oldUA = http.userAgent;
                http.userAgent = "global-ua-test";
                http.request(url("/echo-agent"), {}, (r) => {
                    done(() => {
                        assert.equal(r.text(), "global-ua-test");
                        http.userAgent = oldUA;
                    });
                }).end();
            });

            it("http.request(opts) ignores a non-HttpClient agent object", (ctx, done) => {
                var oldUA = http.userAgent;
                http.userAgent = "ignored-agent";
                http.request({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: cbPort,
                    pathname: '/echo-agent',
                    agent: { addRequest() { }, getName() { return "proxy-like"; } }
                }, (r) => {
                    done(() => {
                        var text = r.text();
                        http.userAgent = oldUA;
                        assert.equal(text, "ignored-agent");
                    });
                }).end();
            });

            it("sync requestSync ignores non-HttpClient agent values", () => {
                var oldUA = http.userAgent;
                http.userAgent = "ignored-agent";
                try {
                    var values = [
                        {},
                        { addRequest() { }, getName() { return "proxy-like"; } },
                        function () { return {}; },
                        false
                    ];
                    values.forEach((agent) => {
                        var resp = http.requestSync(url("/echo-agent"), { agent: agent });
                        assert.equal(resp.text(), "ignored-agent");
                    });
                } finally {
                    http.userAgent = oldUA;
                }
            });

            it("strict option fields name the expected class", () => {
                assert.throws(() => http.requestSync(url("/echo-agent"), { signal: {} }), (e) => {
                    assert.equal(e.name, "TypeError");
                    assert.equal(e.code, "ERR_INVALID_ARG_TYPE");
                    assert.match(e.message, /The "signal" argument must be an instance of AbortSignal/);
                    assert.match(e.message, /Received an instance of Object/);
                    return true;
                });

                class FakeSignal { }
                assert.throws(() => http.requestSync(url("/echo-agent"), { signal: new FakeSignal() }), (e) => {
                    assert.match(e.message, /Received an instance of FakeSignal/);
                    return true;
                });
            });

            it("sync requestSync uses agent from opts", () => {
                var hc = new http.Client();
                hc.userAgent = "sync-agent";
                var resp = http.requestSync(url("/echo-agent"), { agent: hc });
                assert.equal(resp.text(), "sync-agent");
            });

            it("sync getSync uses agent from opts", () => {
                var hc = new http.Client();
                hc.userAgent = "sync-get-agent";
                var resp = http.getSync(url("/echo-agent"), { agent: hc });
                assert.equal(resp.text(), "sync-get-agent");
            });
        });

        describe("error event propagation", () => {
            it("connection refused emits error on req", (ctx, done) => {
                var req = http.request("http://127.0.0.1:1/nope", (r) => {
                    done(new Error("should not get response"));
                });
                req.on("error", (err) => {
                    done(() => {
                        assert.ok(err, "error should be truthy");
                    });
                });
                req.end();
            });

            it("error event with callback mode (url, callback)", (ctx, done) => {
                http.request("http://127.0.0.1:1/nope", (r) => {
                    done(new Error("should not get response"));
                }).on("error", (err) => {
                    done(() => {
                        assert.ok(err);
                    });
                }).end();
            });

            it("error event with callback mode (method, url, opts, callback)", (ctx, done) => {
                http.request("GET", "http://127.0.0.1:1/nope", {}, (r) => {
                    done(new Error("should not get response"));
                }).on("error", (err) => {
                    done(() => {
                        assert.ok(err);
                    });
                }).end();
            });

            it("HttpClient error event on connection refused", (ctx, done) => {
                var hc = new http.Client();
                hc.request("http://127.0.0.1:1/nope", (r) => {
                    done(new Error("should not get response"));
                }).on("error", (err) => {
                    done(() => {
                        assert.ok(err);
                        assert.ok(err instanceof Error);
                        assert.equal(err.code, 'ECONNREFUSED');
                        assert.equal(err.args.method, 'GET');
                        assert.equal(err.args.url, 'http://127.0.0.1:1/nope');
                    });
                }).end();
            });

            it("error payload strips credentials from the request url", (ctx, done) => {
                var hc = new http.Client();
                hc.request("http://user:secret@127.0.0.1:1/nope?q=1", (r) => {
                    done(new Error("should not get response"));
                }).on("error", (err) => {
                    done(() => {
                        assert.equal(err.code, 'ECONNREFUSED');
                        assert.equal(err.args.method, 'GET');
                        assert.equal(err.args.url, 'http://127.0.0.1:1/nope?q=1');
                        assert.ok(!JSON.stringify(err.args).includes('secret'));
                    });
                }).end();
            });

            it("no-callback request emits error on req", (ctx, done) => {
                var req = http.request("http://127.0.0.1:1/nope");
                req.on("error", (err) => {
                    done(() => {
                        assert.ok(err);
                    });
                });
                req.end();
            });

            it("error event fires only once", (ctx, done) => {
                var count = 0;
                var req = http.request("http://127.0.0.1:1/nope", (r) => {
                    done(new Error("should not get response"));
                });
                req.on("error", (err) => {
                    count++;
                    if (count === 1) {
                        setTimeout(() => {
                            done(() => {
                                assert.equal(count, 1);
                            });
                        }, 200);
                    }
                });
                req.end();
            });
        });
    });

});
