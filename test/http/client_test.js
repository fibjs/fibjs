var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');
var child_process = require('child_process');

describe("client", () => {
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("new http.Client", () => {
        it("simple", () => {
            var hc = new http.Client();
            assert.equal(hc.keepAlive, true);
            assert.equal(hc.timeout, 0);
            assert.equal(hc.enableCookie, true);
            assert.equal(hc.autoRedirect, true);
            assert.equal(hc.enableEncoding, true);
            assert.equal(hc.maxHeadersCount, 128);
            assert.equal(hc.maxHeaderSize, 8192);
            assert.equal(hc.maxBodySize, -1);
            assert.equal(hc.maxFreeSockets, 256);
            assert.equal(hc.poolTimeout, 10000);
            assert.equal(hc.userAgent, "curl/8.14.1");
        });

        it("secure context", () => {
            // the merged constructor accepts the SecureContext object itself
            var ctx = require('tls').createSecureContext({});
            var hc = new http.Client(ctx);

            assert.equal(hc.keepAlive, true);
            assert.equal(hc.userAgent, "curl/8.14.1");
        });

        it("options", () => {
            var hc = new http.Client({
                keepAlive: false,
                timeout: 1000,
                enableCookie: false,
                autoRedirect: false,
                enableEncoding: false,
                maxHeadersCount: 100,
                maxHeaderSize: 1000,
                maxBodySize: 100,
                maxFreeSockets: 100,
                poolTimeout: 1000,
                userAgent: "test agent",
                proxyEnv: {
                    http_proxy: "http://127.0.0.1:9998",
                    https_proxy: "https://127.0.0.1:9999"
                }
            });

            assert.equal(hc.keepAlive, false);
            assert.equal(hc.timeout, 1000);
            assert.equal(hc.enableCookie, false);
            assert.equal(hc.autoRedirect, false);
            assert.equal(hc.enableEncoding, false);
            assert.equal(hc.maxHeadersCount, 100);
            assert.equal(hc.maxHeaderSize, 1000);
            assert.equal(hc.maxBodySize, 100);
            assert.equal(hc.maxFreeSockets, 100);
            assert.equal(hc.poolTimeout, 1000);
            assert.equal(hc.userAgent, "test agent");
            assert.deepEqual(hc.proxyEnv, {
                http_proxy: "http://127.0.0.1:9998",
                https_proxy: "https://127.0.0.1:9999"
            });
        });
    });

    describe("cookie jar: explicit Cookie header and %-encoded values (regression)", () => {
        // 回归测试：同一个 http.Client 先"登录"（Set-Cookie 进入 jar），
        // 再显式传 Cookie 头发请求时，fibjs 会同时自动附加 jar 中的同名
        // cookie → 服务端收到两个 Cookie 头；且 jar 存储会把 %3D 解码成 =，
        // 导致回发的 cookie 值被破坏（如 better-auth 的 session_token）。
        var svr;
        var jarClient;
        const cookiePort = 8894 + base_port;
        const SESSION_COOKIE = "dual-cookie-test.session_token=realToken.payload%3D";

        before(() => {
            svr = new http.Server(cookiePort, (r) => {
                if (r.address === "/login") {
                    r.response.appendHeader("set-cookie", SESSION_COOKIE + "; Path=/; HttpOnly");
                    r.response.writeHead(200, {
                        "Content-Type": "application/json"
                    });
                    r.response.write('{"success":true}');
                    return;
                }

                // 回显原始 Cookie 头：allHeader 保留重复头，firstHeader 只取第一个
                r.response.json({
                    count: r.allHeader("cookie").length,
                    values: r.allHeader("cookie"),
                    first: r.firstHeader("cookie")
                });
            });
            svr.start();

            test_util.push(svr.socket);
            jarClient = new http.Client();
        });

        function login(client) {
            var lr = client.requestSync("POST", "http://127.0.0.1:" + cookiePort + "/login", {
                headers: {
                    "Content-Type": "application/json"
                },
                body: "{}"
            });
            assert.equal(lr.statusCode, 200);
            return (lr.firstHeader("set-cookie") || "").split(";")[0];
        }

        function echo(client, cookie, tag) {
            var headers = {
                "Content-Type": "application/json"
            };
            if (cookie !== null)
                headers.Cookie = cookie;

            var r = client.requestSync("POST", "http://127.0.0.1:" + cookiePort + "/echo-" + tag, {
                headers,
                body: "{}"
            });
            assert.equal(r.statusCode, 200);
            return r.json();
        }

        it("explicit Cookie header must not be duplicated with jar cookies", () => {
            var cookie = login(jarClient);

            // 同一 client：显式传 Cookie（jar 中已有同名 cookie）
            var j = echo(jarClient, cookie, "explicit-1");
            assert.equal(j.count, 1, "服务端收到多个 Cookie 头: " + JSON.stringify(j.values));
            assert.equal(j.values[0], cookie);

            // 同一 client：不显式传（jar 自动附加，值必须原样保留 %3D）
            j = echo(jarClient, null, "jar");
            assert.equal(j.count, 1);
            assert.equal(j.values[0], cookie, "jar 中的 cookie 值被破坏: " + JSON.stringify(j.values));

            // 再显式一次，确认稳定
            j = echo(jarClient, cookie, "explicit-2");
            assert.equal(j.count, 1);
            assert.equal(j.values[0], cookie);
        });

        it("explicit Cookie header on a fresh client (empty jar)", () => {
            var cookie = login(jarClient);
            var fresh = new http.Client();

            var j = echo(fresh, cookie, "fresh-explicit");
            assert.equal(j.count, 1);
            assert.equal(j.values[0], cookie);
        });
    });

    describe("repeater", () => {
        var svr;

        before(() => {
            svr = new http.Server(8885 + base_port, (r) => {
                if (r.address === '/header/test') {
                    r.response.json(r.allHeader());
                } else if (r.address === '/method/test') {
                    r.response.write('method: ' + r.method);
                } else if (r.address === '/cookie/test') {
                    r.response.addCookie(new http.Cookie("test1", "value1"));
                    r.response.json(r.allHeader());
                } else if (r.address === '/query/test') {
                    r.response.write(r.queryString)
                } else {
                    r.response.write(r.address);
                }
            });
            svr.start();

            test_util.push(svr.socket);
        });

        describe("constructor", () => {
            it("allow url&arrray", () => {
                new http.Repeater("http://127.0.0.1/");
                new http.Repeater([
                    "http://127.0.0.1/",
                    "http://127.0.0.1/test"
                ]);
            });

            it("property urls", () => {
                assert.deepEqual(new http.Repeater([
                    "http://127.0.0.1/",
                    "http://127.0.0.1/test"
                ]).urls, [
                    "http://127.0.0.1/",
                    "http://127.0.0.1/test"
                ]);
            });

            it("not allow empty array", () => {
                // empty urls -> TypeError (CALL_E_INVALIDARG, 20004)
                assert.throws(() => {
                    new http.Repeater([]);
                }, { name: 'TypeError', number: 20004 });
            });

            it("not allow empty hostname", () => {
                assert.throws(() => {
                    new http.Repeater('/test');
                }, { number: 20011 });

                assert.throws(() => {
                    new http.Repeater(['/test']);
                }, { number: 20011 });
            });

            it("not allow query", () => {
                assert.throws(() => {
                    new http.Repeater('http://127.0.0.1/test?test');
                }, { number: 20011 });

                assert.throws(() => {
                    new http.Repeater(['http://127.0.0.1/test?test']);
                }, { number: 20011 });
            });

            it("not allow hash", () => {
                assert.throws(() => {
                    new http.Repeater('http://127.0.0.1/test#test');
                }, { number: 20011 });

                assert.throws(() => {
                    new http.Repeater(['http://127.0.0.1/test#test']);
                }, { number: 20011 });
            });

            it("check client config", () => {
                var r = new http.Repeater("http://127.0.0.1/");
                assert.isFalse(r.client.enableCookie);
                assert.isFalse(r.client.autoRedirect);
                assert.isFalse(r.client.enableEncoding);
                assert.equal(r.client.userAgent, "");
            });
        });

        describe("load", () => {
            it("basic test", () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (8885 + base_port) + '/path');
                hr.load([
                    "http://127.0.0.1/test1",
                    "http://127.0.0.1/test2"
                ]);

                assert.deepEqual(hr.urls, [
                    "http://127.0.0.1/test1",
                    "http://127.0.0.1/test2"
                ]);
            });

            it("not change urls when throw error", () => {
                var hr = new http.Repeater("http://127.0.0.1/");
                assert.throws(() => {
                    hr.load([
                        "http://127.0.0.1/test1",
                        'http://127.0.0.1/test?test',
                        "http://127.0.0.1/test2"
                    ]);
                }, { number: 20011 });

                assert.deepEqual(hr.urls, [
                    "http://127.0.0.1/"
                ]);

                hr.load([
                    "http://127.0.0.1/test1",
                    "http://127.0.0.1/test2"
                ]);

                assert.deepEqual(hr.urls, [
                    "http://127.0.0.1/test1",
                    "http://127.0.0.1/test2"
                ]);
            });
        });

        it("isRouting", () => {
            var hr = new http.Repeater("http://127.0.0.1/");
            assert.isTrue(hr.isRouting());
        });

        describe("invoke", () => {
            function req_path(hr, p) {
                var r = new http.Request();
                r.address = r.value = p;
                hr.invoke(r);
                return r.response.read().toString();
            }

            function req_method(hr, m) {
                var r = new http.Request();
                r.address = r.value = 'test';
                r.method = m;
                hr.invoke(r);
                return r.response.read().toString();
            }

            function req_header(hr, p) {
                var r = new http.Request();
                r.address = r.value = p;
                hr.invoke(r);
                return r.response.json();
            }

            function req_cookie(hr, p) {
                var r = new http.Request();
                r.address = r.value = p;
                hr.invoke(r);
                return r.response.json();
            }

            function req_query(hr, p, q) {
                var r = new http.Request();
                r.address = r.value = p;
                r.queryString = q;
                hr.invoke(r);
                return r.response.read().toString();
            }

            it("basic repeater", () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (8885 + base_port) + '/path');
                assert.equal(req_path(hr, 'path'), '/path/path');
            });

            it("rotation repeater", () => {
                var hr = new http.Repeater([
                    'http://127.0.0.1:' + (8885 + base_port) + '/path',
                    'http://127.0.0.1:' + (8885 + base_port) + '/path1',
                    'http://127.0.0.1:' + (8885 + base_port) + '/path2'
                ]);

                assert.equal(req_path(hr, 'path'), '/path/path');
                assert.equal(req_path(hr, 'path1'), '/path1/path1');
                assert.equal(req_path(hr, 'path2'), '/path2/path2');

                assert.equal(req_path(hr, 'path'), '/path/path');
                assert.equal(req_path(hr, 'path1'), '/path1/path1');
                assert.equal(req_path(hr, 'path2'), '/path2/path2');
            });

            it("method", () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (8885 + base_port) + '/method');
                assert.equal(req_method(hr, 'test'), "method: test");
            });

            it("header", () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (8885 + base_port) + '/header');
                assert.deepEqual(req_header(hr, 'test'), {
                    "host": "127.0.0.1:" + (8885 + base_port)
                });
            });

            it("cookie", () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (8885 + base_port) + '/cookie');
                req_cookie(hr, 'test');
                assert.deepEqual(req_cookie(hr, 'test'), {
                    "host": "127.0.0.1:" + (8885 + base_port)
                });
            });

            it('queryString not send ok', () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (8885 + base_port) + '/query');
                req_query(hr, 'test', 'a=100');
                assert.deepEqual(req_query(hr, 'test', 'a=100'), 'a=100');
            });

            it("bad end", () => {
                var hr = new http.Repeater('http://127.0.0.1:' + (10000 + base_port) + '/path');
                // no server on the target port -> ECONNREFUSED
                assert.throws(() => {
                    req_path(hr, 'path');
                }, { code: 'ECONNREFUSED', syscall: 'connect' });
            });
        });
    });

    describe("http_proxy", { skip: android }, () => {
        var svr;

        before(() => {
            var sslhdr = new tls.Handler({
                cert: crt.toString(),
                key: pk1.privateKey.export()
            }, new http.Handler((r) => {
                r.response.write('https: ' + (r.stream.stream.stream.test || '') + r.address);
            }));

            svr = new http.Server(8886 + base_port, (r) => {
                if (r.method == 'CONNECT') {
                    test_util.push(r.stream);
                    r.stream.write('HTTP/1.1 200 Connected\r\n\r\n');
                    try {
                        sslhdr.invoke(r.stream);
                    } catch (e) { };
                    return;
                }

                if (r.address == 'http://fibjs.org/share_1') {
                    r.response.write('share_1');
                    r.stream.test = 'share_1: ';
                } else if (r.address == 'http://fibjs.org/share_2') {
                    r.response.write('share_2');
                    r.stream.test = 'share_2: ';
                } else
                    r.response.write('http: ' + (r.stream.test || '') + r.address);
            });
            svr.start();

            test_util.push(svr.socket);
        });

        function test_proxy(hc, url) {
            return hc.getSync(url).text();
        }

        it('basic request', () => {
            var hc = new http.Client({
                ca: ca
            });
            hc.proxyEnv = { http_proxy: 'http://127.0.0.1:' + (8886 + base_port) };

            test_proxy(hc, 'http://fibjs.org/test.html');
            test_proxy(hc, `http://localhost:${8886 + base_port}/test.html`);
        });

        it('share connection between domains', () => {
            var hc = new http.Client();
            hc.proxyEnv = { http_proxy: 'http://127.0.0.1:' + (8886 + base_port) };

            assert.equal(test_proxy(hc, 'http://fibjs.org/share_1'), 'share_1');
            assert.equal(test_proxy(hc, 'http://fibjs1.org/share_2'), 'http: share_1: http://fibjs1.org/share_2');
            assert.equal(test_proxy(hc, 'http://fibjs2.org/share_3'), 'http: share_1: http://fibjs2.org/share_3');
        });

        it('use http connection to connect https server', () => {
            var hc = new http.Client({
                ca: ca
            });
            hc.proxyEnv = { http_proxy: 'http://127.0.0.1:' + (8886 + base_port) };

            assert.equal(test_proxy(hc, 'http://fibjs.org/share_1'), 'share_1');
            assert.equal(test_proxy(hc, `http://localhost:${8886 + base_port}/test.html`), 'http: /test.html');
            assert.equal(test_proxy(hc, `http://localhost:${8886 + base_port}/test2.html`), 'http: /test2.html');

            assert.equal(test_proxy(hc, 'http://fibjs.org/share_2'), 'share_2');
            assert.equal(test_proxy(hc, 'http://fibjs1.org/test1.html'), 'http: share_2: http://fibjs1.org/test1.html');
            assert.equal(test_proxy(hc, `http://localhost:${8886 + base_port}/test3.html`), 'http: /test3.html');
        });

        it('setGlobalProxyFromEnv reads uppercase and long values', () => {
            var keys = ['http_proxy', 'HTTP_PROXY', 'https_proxy', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY'];
            var saved = {};
            var restore;

            keys.forEach((k) => {
                if (k in process.env)
                    saved[k] = process.env[k];
                delete process.env[k];
            });

            try {
                process.env.HTTP_PROXY = 'http://127.0.0.1:' + (8886 + base_port) + '/' + 'a'.repeat(4200);
                restore = http.setGlobalProxyFromEnv();
                assert.equal(http.getSync('http://fibjs.org/share_1').text(), 'share_1');
            } finally {
                if (restore)
                    restore();

                keys.forEach((k) => {
                    if (k in saved)
                        process.env[k] = saved[k];
                    else
                        delete process.env[k];
                });
            }
        });

        it('--use-env-proxy reads uppercase and long values', () => {
            var env = test_util.pickEnv(process.env, []);
            env.HTTP_PROXY = 'http://127.0.0.1:' + (8886 + base_port) + '/' + 'a'.repeat(4200);

            var r = child_process.spawnSync(process.execPath, ['--use-env-proxy', '-e',
                'const http = require("http"); console.log(http.getSync("http://fibjs.org/share_1").text());'
            ], { env: env, encoding: 'utf8', timeout: 30000 });

            assert.equal(r.status, 0, r.stderr);
            assert.equal(r.stdout.trim(), 'share_1');
        });

    });

    describe("verification", { skip: android }, () => {
        var hc;

        it("request https error by default", () => {
            hc = new http.Client({
                ca: ca
            });

            assert.throws(() => {
                hc.getSync('https://www.baidu.com/');
            }, (err) => {
                    // online: TLS verification fails against the mismatched CA.
                    // A5 gave it a named code; the text is OpenSSL's and varies
                    // by version, so both shapes are accepted. offline: the
                    // connection itself fails.
                    assert.ok(err.number === 20011 || /certificate|issuer/i.test(err.message || '')
                        || err.code === 'ECONNREFUSED'
                        || err.code === 'ENETUNREACH' || err.code === 'EHOSTUNREACH',
                        'unexpected: ' + err);
                    return true;
                });
        });

        it("requestCert: false", () => {
            hc = new http.Client({
                ca: ca,
                requestCert: false
            });

            var resp = hc.getSync('https://www.baidu.com/');

            assert.equal(resp.statusCode, 200);
        });
    });

    describe("request(Stream conn, HttpRequest req)", () => {
        var svr;
        var streamPort = 8970 + base_port;

        function waitForResponse(req, timeoutMs) {
            var done = false;
            var err;
            var resp;

            req.once("response", (r) => {
                resp = r;
                done = true;
            });

            coroutine.start(() => {
                coroutine.sleep(timeoutMs);
                if (!done)
                    err = new Error("timeout: request did not emit response event");
                done = true;
            });

            while (!done)
                coroutine.sleep(10);

            if (err)
                throw err;

            return resp;
        }

        before(() => {
            svr = new http.Server(streamPort, (r) => {
                r.response.write(r.address);
            });
            svr.start();
            test_util.push(svr.socket);
        });

        it("sends request over a raw Stream and receives response", () => {
            var net = require('net');
            var conn = net.connect(streamPort, '127.0.0.1');
            var hc = new http.Client();
            var req = new http.Request();
            req.method = 'GET';
            req.address = '/stream-req';
            req.setHeader('Host', '127.0.0.1:' + streamPort);
            var reqRet = hc.request(conn, req);
            var resp = waitForResponse(reqRet, 3000);
            assert.strictEqual(reqRet, req);
            assert.strictEqual(reqRet.response, resp);
            assert.equal(resp.statusCode, 200);
            assert.equal(resp.text(), '/stream-req');
            conn.close();
        });

        it("sends POST with body over a raw Stream", () => {
            var net = require('net');
            var conn = net.connect(streamPort, '127.0.0.1');
            var hc = new http.Client();
            var req = new http.Request();
            req.method = 'POST';
            req.address = '/stream-post';
            req.setHeader('Host', '127.0.0.1:' + streamPort);
            req.write('payload');
            var reqRet = hc.request(conn, req);
            var resp = waitForResponse(reqRet, 3000);
            assert.strictEqual(reqRet, req);
            assert.strictEqual(reqRet.response, resp);
            assert.equal(resp.statusCode, 200);
            assert.equal(resp.text(), '/stream-post');
            conn.close();
        });
    });

    // Node's ClientRequest surface, which is what a library written against node
    // reaches for. Playwright's `httpRequest` helper is the case that found it:
    // with `socketTimeout` set it calls `request.setTimeout(...)` on the object
    // `http.request` returned, and the call used to be a TypeError — a browser
    // download never started.
    describe('ClientRequest (Node compatibility)', () => {
        var svr;
        var cr_port = 8960 + base_port;
        var seen = {};

        before(() => {
            svr = new http.Server(cr_port, (r) => {
                seen[r.address] = (seen[r.address] || 0) + 1;

                if (r.address == '/slow') {
                    coroutine.sleep(400);
                    r.response.write('slow');
                } else if (r.address == '/stall') {
                    coroutine.sleep(3000);
                    r.response.write('late');
                } else if (r.address == '/redirect') {
                    r.response.redirect('/node');
                } else {
                    r.response.write('ok:' + r.url);
                }
            });
            svr.start();
            test_util.push(svr.socket);
        });

        beforeEach(() => {
            seen = {};
        });

        function cr_url(path) {
            return 'http://127.0.0.1:' + cr_port + path;
        }

        /**
         * @description finish the test exactly once, and fail with a message
         *              instead of hanging when the expected event never comes
         */
        function once(done, what, ms) {
            var finished = false;
            var timer = setTimeout(() => {
                if (finished)
                    return;
                finished = true;
                done(() => { throw new Error('timed out waiting for ' + what); });
            }, ms || 4000);

            return function (asserts) {
                if (finished)
                    return;
                finished = true;
                clearTimeout(timer);
                done(asserts);
            };
        }

        it('has the methods, the chainable returns and the node properties', () => {
            var req = http.request(cr_url('/node'));

            ['setTimeout', 'destroy', 'setNoDelay', 'setSocketKeepAlive',
                'flushHeaders', 'abort', 'write', 'end', 'on'].forEach(name => {
                    assert.equal(typeof req[name], 'function', name + ' is not a function');
                });

            assert.equal(req.destroyed, false, 'a fresh request is not destroyed');
            assert.equal(req.path, '/node', 'path is the request line target');

            var ret = req.setTimeout(1000)
                .setNoDelay()
                .setSocketKeepAlive(true, 1000)
                .flushHeaders();

            assert.equal(ret, req, 'the node methods return the request');

            req.destroy();

            assert.equal(req.destroyed, true, 'destroy() is reported');
            assert.equal(typeof req.destroy, 'function', 'destroy is idempotent');
            req.destroy();
            assert.equal(req.destroyed, true);
        });

        it('path is the address and the query string, like node', () => {
            var req = http.request(cr_url('/a/b?x=1&y=2'));

            assert.equal(req.path, '/a/b?x=1&y=2');
            assert.equal(req.url, '/a/b?x=1&y=2', 'and it is the same string as url');

            req.destroy();
        });

        it('redirect/retry and cache getters stay consistent under stress', async () => {
            for (var i = 0; i < 50; i++) {
                await new Promise((resolve, reject) => {
                    var settled = false;
                    var req = http.request(cr_url('/redirect?i=' + i), (r) => {
                        if (settled)
                            return;
                        try {
                            r.readAll();
                            settled = true;
                            resolve();
                        } catch (e) {
                            settled = true;
                            reject(e);
                        }
                    });

                    req.on('error', (err) => {
                        if (settled)
                            return;
                        settled = true;
                        reject(err);
                    });

                    req.end();

                    coroutine.start(() => {
                        while (!settled) {
                            try {
                                var response = req.response;
                                var cookies = req.cookies;
                                var query = req.query;
                                var form = req.form;
                                assert.ok(response && cookies && query && form);
                                req.method;
                                req.path;
                                req.queryString;
                                req.destroyed;
                            } catch (e) {
                                if (!settled) {
                                    settled = true;
                                    reject(e);
                                }
                                return;
                            }
                            coroutine.sleep(1);
                        }
                    });
                });
            }

            // destroy() while getters read the request fields cleared by retry
            for (var j = 0; j < 10; j++) {
                var req = http.request(cr_url('/redirect'));
                req.on('error', () => { });
                req.end();
                for (var k = 0; k < 5; k++) {
                    req.response;
                    req.cookies;
                    req.query;
                    req.form;
                    req.method;
                    req.path;
                    req.queryString;
                    coroutine.sleep(1);
                }
                req.destroy();
            }
        });

        it('refuses a callback that is not a function', () => {
            var req = http.request(cr_url('/node'));

            assert.throws(() => req.setTimeout(100, 'soon'), /callback/);

            req.destroy();
        });

        it('a request that set a timeout is served normally', (ctx, done) => {
            var finish = once(done, 'the response');

            var req = http.request(cr_url('/node'), (r) => {
                finish(() => {
                    assert.equal(r.statusCode, 200);
                    assert.equal(r.text(), 'ok:/node');
                });
            });

            req.on('error', (err) => finish(() => { throw err; }));

            req.setTimeout(30000, () => {
                finish(() => { throw new Error('the timeout fired on a fast request'); });
            });

            req.end();
        });

        it('a stalled response runs the callback and fails with a timeout', (ctx, done) => {
            var finish = once(done, 'the timeout');
            var fired = 0;

            var req = http.request(cr_url('/stall'), () => {
                finish(() => { throw new Error('a stalled request answered'); });
            });

            req.setTimeout(80, () => { fired++; });

            req.on('error', (err) => {
                finish(() => {
                    assert.equal(fired, 1, 'the callback ran once');
                    assert.ok(err, 'the request failed');
                    assert.ok(String(err).indexOf('20021') > -1 ||
                        /timeout/i.test(String(err)), 'with a timeout: ' + err);
                });
            });

            req.end();
        });

        it('destroy() drops a request without reporting a transport failure', (ctx, done) => {
            var finish = once(done, 'the destroy');
            var errors = [];

            var req = http.request(cr_url('/slow'), () => {
                finish(() => { throw new Error('a destroyed request answered'); });
            });

            req.on('error', (err) => { errors.push(err); });

            req.end();
            coroutine.sleep(20);
            req.destroy();

            // the server answers at 400ms; the destroyed socket is gone by then
            coroutine.sleep(500);

            finish(() => {
                assert.equal(errors.length, 0,
                    'nothing is reported for a request the caller dropped: ' + errors);
                assert.equal(req.destroyed, true);
            });
        });

        it('destroy(err) reports the error it was given', (ctx, done) => {
            var finish = once(done, 'the error');
            var given = new Error('replaced');

            var req = http.request(cr_url('/slow'));

            req.on('error', (err) => {
                finish(() => {
                    assert.equal(err, given, 'the caller\'s error is what is emitted');
                });
            });

            req.end();
            req.destroy(given);
        });

        // node's destroy() before send leaves nothing pending: the request is
        // never sent, nothing is reported, and the operation completes — a
        // request that kept the process alive forever is what a library that
        // drops a request it replaced would hit
        it('destroy() before end() sends nothing and reports nothing', (ctx, done) => {
            var finish = once(done, 'the destroy');
            var errored = false;

            var req = http.request(cr_url('/never-sent'), () => {
                finish(() => { throw new Error('a destroyed request answered'); });
            });

            req.on('error', () => { errored = true; });

            req.destroy();
            coroutine.sleep(100);

            finish(() => {
                assert.equal(errored, false, 'no error is reported for a request the caller dropped');
                assert.equal(seen['/never-sent'], undefined, 'and it was never sent');
                assert.equal(req.destroyed, true);
            });
        });

        // The options-object form names the target as host/port/path, which is
        // how node's `http.request` is called by most code. The `host` branch of
        // the URL builder did not read `port`, so the request went to port 80.
        describe('options object with host and port', () => {
            it('reaches the port it names', (ctx, done) => {
                var finish = once(done, 'the response');

                var req = http.request({
                    host: '127.0.0.1',
                    port: cr_port,
                    path: '/host-port',
                }, (r) => {
                    finish(() => {
                        assert.equal(r.statusCode, 200);
                        assert.equal(r.text(), 'ok:/host-port');
                    });
                });

                req.on('error', (err) => finish(() => { throw err; }));
                req.end();
            });

            it('accepts a host that already carries the port', (ctx, done) => {
                var finish = once(done, 'the response');

                var req = http.request({
                    host: '127.0.0.1:' + cr_port,
                    path: '/host-with-port',
                }, (r) => {
                    finish(() => {
                        assert.equal(r.text(), 'ok:/host-with-port');
                    });
                });

                req.on('error', (err) => finish(() => { throw err; }));
                req.end();
            });

            it('still takes hostname, which reads the port already', (ctx, done) => {
                var finish = once(done, 'the response');

                var req = http.request({
                    hostname: '127.0.0.1',
                    port: cr_port,
                    path: '/hostname',
                }, (r) => {
                    finish(() => {
                        assert.equal(r.text(), 'ok:/hostname');
                    });
                });

                req.on('error', (err) => finish(() => { throw err; }));
                req.end();
            });
        });
    });

});
