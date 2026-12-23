var { describe, it, xit, after } = require('node:test');
var assert = require('assert');

var io = require('io');
var http = require('http');
var mq = require('mq');
var net = require('net');
var crypto = require('crypto');
var coroutine = require('coroutine');
var tls = require('tls');
var test_util = require('../test_util');
var signCertificate = require('../_helpers/certificate').signCertificate;

var base_port = coroutine.vmid * 10000;

function waitUntil(fn, timeout) {
    timeout = timeout || 3000;
    for (var i = 0; i < timeout; i++) {
        if (fn())
            return true;
        coroutine.sleep(1);
    }
    return !!fn();
}

function encodeFrame(opcode, payload, opts) {
    opts = opts || {};
    if (payload === undefined || payload === null)
        payload = Buffer.alloc(0);
    else if (typeof payload === 'string')
        payload = Buffer.from(payload, 'utf8');

    var fin = opts.fin !== false;
    var rsv = opts.rsv || 0;
    var masked = !!opts.masked;
    var len = payload.length;
    var head = [(fin ? 0x80 : 0) | (rsv & 0x70) | (opcode & 0x0f)];

    if (len < 126)
        head.push((masked ? 0x80 : 0) | len);
    else if (len < 65536) {
        head.push((masked ? 0x80 : 0) | 126);
        head.push((len >> 8) & 0xff, len & 0xff);
    } else {
        head.push((masked ? 0x80 : 0) | 127);
        var hi = Math.floor(len / 0x100000000);
        var lo = len >>> 0;
        head.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
        head.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);
    }

    if (masked) {
        var key = opts.mask || [0x12, 0x34, 0x56, 0x78];
        for (var k = 0; k < 4; k++)
            head.push(key[k]);
        var out = Buffer.from(payload);
        for (var i = 0; i < out.length; i++)
            out[i] ^= key[i & 3];
        return Buffer.concat([Buffer.from(head), out]);
    }

    return Buffer.concat([Buffer.from(head), payload]);
}

function rawHandshake(port, path, extraHeaders) {
    var headers = {
        "Upgrade": "websocket",
        "Connection": "Upgrade",
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        "Sec-WebSocket-Version": "13"
    };

    if (extraHeaders) {
        for (var k in extraHeaders)
            headers[k] = extraHeaders[k];
    }

    return http.getSync("http://127.0.0.1:" + port + (path || "/ws"), { headers: headers });
}

function readFrame(stream) {
    var msg = new WebSocket.Message();
    msg.readFrom(stream);
    return msg;
}

function framePayload(msg) {
    var buf = msg.data;
    return buf ? buf.toString() : "";
}

function closeCodeOf(msg) {
    var buf = msg.data;
    if (!buf || buf.length < 2)
        return 0;
    return buf.readUInt16BE(0);
}

describe('ws', () => {
    after(test_util.cleanup);

    describe('Message', () => {
        function load_msg(data) {
            var ms = new io.MemoryStream();
            ms.write(data);
            ms.rewind();

            var msg = new WebSocket.Message();
            msg.readFrom(ms);

            return {
                masked: msg.masked,
                type: msg.type,
                compress: msg.compress,
                data: msg.body.readAll().toString()
            };
        }

        describe("readFrom", () => {
            it("simple", () => {
                assert.deepEqual(load_msg([0x81, 0x05, 0x48, 0x65, 0x6c, 0x6c, 0x6f]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": false,
                    "data": "Hello"
                });
            });

            it("mask", () => {
                assert.deepEqual(load_msg([0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58]), {
                    "masked": true,
                    "type": WebSocket.TEXT,
                    "compress": false,
                    "data": "Hello"
                });
            });

            it("ping", () => {
                assert.deepEqual(load_msg([0x89, 0x05, 0x48, 0x65, 0x6c, 0x6c, 0x6f]), {
                    "masked": false,
                    "type": WebSocket.PING,
                    "compress": false,
                    "data": "Hello"
                });
            });

            it("pong", () => {
                assert.deepEqual(load_msg([0x8a, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58]), {
                    "masked": true,
                    "type": WebSocket.PONG,
                    "compress": false,
                    "data": "Hello"
                });
            });

            it("split", () => {
                assert.deepEqual(load_msg([0x01, 0x03, 0x48, 0x65, 0x6c, 0x80, 0x02, 0x6c, 0x6f]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": false,
                    "data": "Hello"
                });
            });

            it("compress", () => {
                assert.deepEqual(load_msg([0xc1, 0x07, 0xf2, 0x48, 0xcd, 0xc9, 0xc9, 0x07, 0x00]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": true,
                    "data": "Hello"
                });
            });

            it("split compress", () => {
                assert.deepEqual(load_msg([0x41, 0x03, 0xf2, 0x48, 0xcd, 0x80, 0x04, 0xc9, 0xc9, 0x07, 0x00]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": true,
                    "data": "Hello"
                });
            });

            it("no compress", () => {
                assert.deepEqual(load_msg([0xc1, 0x0b, 0x00, 0x05, 0x00, 0xfa, 0xff, 0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x00]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": true,
                    "data": "Hello"
                });
            });

            it("BFINAL compress", () => {
                assert.deepEqual(load_msg([0xc1, 0x08, 0xf3, 0x48, 0xcd, 0xc9, 0xc9, 0x07, 0x00, 0x00]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": true,
                    "data": "Hello"
                });
            });

            it("2 blocks compress", () => {
                assert.deepEqual(load_msg([0xc1, 0x0d, 0xf2, 0x48, 0x05, 0x00, 0x00, 0x00, 0xff, 0xff, 0xca, 0xc9, 0xc9, 0x07, 0x00]), {
                    "masked": false,
                    "type": WebSocket.TEXT,
                    "compress": true,
                    "data": "Hello"
                });
            });

            it("binary", () => {
                var s = "";
                for (var i = 0; i < 20; i++)
                    s += "0123456789";

                var buf = new Buffer([0x82, 0x7e, 0, 0]);
                buf.writeUInt16BE(s.length, 2);
                buf = Buffer.concat([buf, new Buffer(s)]);

                assert.deepEqual(load_msg(buf), {
                    "masked": false,
                    "type": WebSocket.BINARY,
                    "compress": false,
                    "data": s
                });

                var s = "";
                for (var i = 0; i < 20000; i++)
                    s += "0123456789";

                var buf = new Buffer([0x82, 0x7f, 0, 0, 0, 0, 0, 0, 0, 0]);
                buf.writeIntBE(s.length, 4, 6);
                buf = Buffer.concat([buf, new Buffer(s)]);

                assert.deepEqual(load_msg(buf), {
                    "masked": false,
                    "type": WebSocket.BINARY,
                    "compress": false,
                    "data": s
                });
            });

            it("throw", () => {
                assert.throws(() => {
                    load_msg([0x81, 0x05, 0x48, 0x65, 0x6c, 0x6c])
                }, { number: 20011 });

                assert.throws(() => {
                    load_msg([0x01, 0x03, 0x48, 0x65, 0x6c]);
                }, { number: 20011 });
            });
        });

        it("setEncoding forwards to the message body", () => {
            var msg = new WebSocket.Message();

            // the ws message exposes the body stream's setEncoding (node parity)
            assert.equal(msg.setEncoding("utf8"), msg);
        });

        it("sendTo", () => {
            function test_msg(n, masked, compress) {
                var msg = new WebSocket.Message();
                msg.type = WebSocket.TEXT;
                msg.masked = masked;
                msg.compress = compress;

                var buf = Buffer.alloc(n);
                for (var i = 0; i < n; i++) {
                    buf[i] = (i % 10) + 0x30;
                }

                msg.write(buf);
                var ms = new io.MemoryStream();

                msg.sendTo(ms);
                ms.rewind();

                var msg = new WebSocket.Message();
                msg.readFrom(ms);

                assert.equal(msg.body.readAll().toString(), buf.toString());
            }

            function test_msg_1(n) {
                test_msg(n, false, false);
                test_msg(n, true, false);
                test_msg(n, false, true);
                test_msg(n, true, true);
            }

            test_msg_1(10);
            test_msg_1(100);
            test_msg_1(125);
            test_msg_1(126);
            test_msg_1(65535);
            test_msg_1(65536);
        });

        describe("clone", () => {
            it("should clone basic WebSocketMessage", () => {
                var msg = new WebSocket.Message();
                msg.type = WebSocket.TEXT;
                msg.masked = true;
                msg.compress = false;
                msg.write(Buffer.from("Hello WebSocket"));

                var cloned = msg.clone();

                assert.equal(cloned.type, WebSocket.TEXT);
                assert.equal(cloned.masked, true);
                assert.equal(cloned.compress, false);
                cloned.body.rewind();
                assert.equal(cloned.body.readAll().toString(), "Hello WebSocket");
            });

            it("should clone WebSocketMessage with compress", () => {
                var msg = new WebSocket.Message();
                msg.type = WebSocket.BINARY;
                msg.masked = false;
                msg.compress = true;
                msg.write(Buffer.from([0x01, 0x02, 0x03, 0x04]));

                var cloned = msg.clone();

                assert.equal(cloned.type, WebSocket.BINARY);
                assert.equal(cloned.masked, false);
                assert.equal(cloned.compress, true);
                cloned.body.rewind();
                assert.deepEqual(cloned.body.readAll(), Buffer.from([0x01, 0x02, 0x03, 0x04]));
            });

            it("original should not be affected by clone modification", () => {
                var msg = new WebSocket.Message();
                msg.type = WebSocket.TEXT;
                msg.masked = true;
                msg.maxSize = 1024;
                msg.write(Buffer.from("original"));

                var cloned = msg.clone();
                cloned.masked = false;
                cloned.maxSize = 2048;

                assert.equal(msg.masked, true);
                assert.equal(msg.maxSize, 1024);
            });

            it("should clone PING message", () => {
                var msg = new WebSocket.Message();
                msg.type = WebSocket.PING;
                msg.write(Buffer.from("ping data"));

                var cloned = msg.clone();

                assert.equal(cloned.type, WebSocket.PING);
                cloned.body.rewind();
                assert.equal(cloned.body.readAll().toString(), "ping data");
            });

            it("should clone PONG message", () => {
                var msg = new WebSocket.Message();
                msg.type = WebSocket.PONG;
                msg.write(Buffer.from("pong data"));

                var cloned = msg.clone();

                assert.equal(cloned.type, WebSocket.PONG);
                cloned.body.rewind();
                assert.equal(cloned.body.readAll().toString(), "pong data");
            });
        });
    });

    describe('WebSocketHandler', () => {
        function connect(compress) {
            var headers = {
                "Upgrade": "websocket",
                "Connection": "Upgrade",
                "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                "Sec-WebSocket-Version": "13"
            };

            if (compress)
                headers["Sec-WebSocket-Extensions"] = "permessage-deflate";

            var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                headers
            });

            assert.equal(rep.firstHeader("Sec-WebSocket-Accept"), "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
            assert.equal(rep.firstHeader("Upgrade"), "websocket");
            if (compress)
                assert.equal(rep.firstHeader("Sec-WebSocket-Extensions"), "permessage-deflate");
            assert.equal(rep.statusCode, 101);
            assert.equal(rep.upgrade, true);
            return rep.stream;
        }

        function test_msg(s, n, compress) {
            var msg = new WebSocket.Message();
            msg.type = WebSocket.TEXT;
            msg.compress = compress;
            msg.masked = true;

            var buf = Buffer.alloc(n);
            for (var i = 0; i < n; i++) {
                buf[i] = (i % 10) + 0x30;
            }

            msg.write(buf);

            msg.sendTo(s);

            var msg = new WebSocket.Message();
            msg.readFrom(s);

            if (compress)
                assert.isTrue(msg.compress);

            assert.equal(msg.body.readAll().toString(), buf.toString());
        }

        it("server", () => {
            var httpd = new http.Server(8813 + base_port, {
                "/ws": WebSocket.upgrade({
                    protocol: "test",
                    perMessageDeflate: true
                }, (s) => {
                    s.onerror = function () { };
                    s.onmessage = function (msg) {
                        if (msg.data === null)
                            this.send("");
                        else if (msg.data === "Going Away")
                            msg.stream.close();
                        else if (msg.data === "close")
                            this.close(3000, "remote");
                        else
                            this.send(msg.data);
                    };
                })
            });
            test_util.push(httpd.socket);
            httpd.start();
        });

        describe("handshake", () => {
            it("missing Upgrade header.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("invalid connection header.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("missing Sec-WebSocket-Key header.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("missing Sec-WebSocket-Version header.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ=="
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("requires GET and HTTP/1.1.", () => {
                var rep = http.postSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("rejects unsupported versions with 426 and Sec-WebSocket-Version.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "8"
                    }
                });

                assert.equal(rep.statusCode, 426);
                assert.equal(rep.firstHeader("Sec-WebSocket-Version"), "13");
            });

            it("rejects malformed Sec-WebSocket-Key values.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "not-base64",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);

                rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("requires the Connection upgrade token.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "not-upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13"
                    }
                });

                assert.equal(rep.statusCode, 400);
            });

            it("support Sec-WebSocket-Extensions header.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13",
                        "Sec-WebSocket-Extensions": "permessage-deflate"
                    }
                });

                assert.equal(rep.statusCode, 101);
                assert.equal(rep.firstHeader("Sec-WebSocket-Extensions"), "permessage-deflate");
                rep.socket.close();

                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13",
                        "Sec-WebSocket-Extensions": "permessage-deflate; client_max_window_bits"
                    }
                });

                assert.equal(rep.statusCode, 101);
                assert.equal(rep.firstHeader("Sec-WebSocket-Extensions"), "permessage-deflate");
                rep.socket.close();

                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13",
                        "Sec-WebSocket-Extensions": "permessage-deflateX"
                    }
                });

                assert.equal(rep.statusCode, 101);
                assert.equal(rep.firstHeader("Sec-WebSocket-Extensions"), null);
                rep.socket.close();
            });

            it("support Sec-WebSocket-Protocol header.", () => {
                var rep = http.getSync("http://127.0.0.1:" + (8813 + base_port) + "/ws", {
                    headers: {
                        "Upgrade": "websocket",
                        "Connection": "Upgrade",
                        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                        "Sec-WebSocket-Version": "13",
                        "Sec-WebSocket-Protocol": "json, test"
                    }
                });

                assert.equal(rep.statusCode, 101);
                assert.equal(rep.firstHeader("Sec-WebSocket-Protocol"), "test");
                rep.socket.close();
            });
        });

        it("echo", () => {
            var s = connect();

            test_msg(s, 10, false);
            test_msg(s, 100, false);
            test_msg(s, 125, false);
            test_msg(s, 126, false);
            test_msg(s, 65535, false);
            test_msg(s, 65536, false);

            s.stream.close();
        });

        it("echo compress", () => {
            var sizes = [0, 10, 100, 125, 126, 65535, 65536];
            var payloads = sizes.map(function (n) {
                var s = "";
                for (var i = 0; i < n; i++)
                    s += String.fromCharCode(0x30 + (i % 10));
                return s;
            });
            var received = 0;
            var error = null;
            var s = new WebSocket("ws://127.0.0.1:" + (8813 + base_port) + "/ws", {
                protocol: "test",
                perMessageDeflate: true
            });
            s.onopen = () => {
                for (var i = 0; i < payloads.length; i++)
                    s.send(payloads[i]);
            };
            s.onmessage = (msg) => {
                if (!msg.compress && payloads[received].length > 0)
                    error = error || "message " + received + " is not compressed";
                if (String(msg.data || "") !== payloads[received])
                    error = error || "message " + received + " payload mismatch";
                received++;
            };
            s.onerror = (e) => {
                error = error || ("error " + e.code + " " + e.reason);
            };
            for (var i = 0; i < 5000 && !error && received < payloads.length; i++)
                coroutine.sleep(1);
            s.close();
            assert.isNull(error, error);
            assert.equal(received, payloads.length);
        });

        it("ping", () => {
            var s = connect();

            var body = "hello";
            var msg = new WebSocket.Message();
            msg.type = WebSocket.PING;
            msg.write(Buffer.from(body));
            msg.sendTo(s);

            var msg = new WebSocket.Message();
            msg.readFrom(s);

            assert.equal(msg.type, WebSocket.PONG);
            assert.equal(msg.body.readAll().toString(), body);

            s.close();
        });


        it("close", () => {
            var s = connect();

            var msg = new WebSocket.Message();
            msg.type = WebSocket.CLOSE;

            msg.sendTo(s);

            var msg = new WebSocket.Message();
            var closed = false;

            try {
                msg.readFrom(s);
            } catch (e) {
                closed = true;
            }

            if (!closed)
                assert.equal(msg.type, WebSocket.CLOSE);

            assert.throws(() => {
                msg.readFrom(s);
            }, { number: 20011 });

            s.close();
        });

        it("non-control opcode", () => {
            var s = connect();

            var msg = new WebSocket.Message();
            msg.type = 5;
            msg.sendTo(s);

            var got = false;
            try {
                msg = new WebSocket.Message();
                msg.readFrom(s);
                if (msg.type === WebSocket.CLOSE) {
                    var body = msg.body.readAll();
                    if (body)
                        assert.equal(body.readUInt16BE(0), 1002);
                    got = true;
                }
            } catch (e) {
                got = true;
            }

            assert.isTrue(got);
            s.close();
        });

        it("drop other type message", () => {
            var s = connect();

            var body = "hello";
            var msg = new WebSocket.Message();
            msg.type = WebSocket.PONG;
            msg.sendTo(s);

            msg = new WebSocket.Message();
            msg.type = WebSocket.PING;
            msg.write(Buffer.from(body));
            msg.sendTo(s);

            msg = new WebSocket.Message();
            msg.readFrom(s);

            assert.equal(msg.type, WebSocket.PONG);
            msg.body.rewind();
            assert.equal(msg.body.readAll().toString(), body);

            s.close();
        });

    });

    describe('WebSocket', () => {
        it("server", () => {
            var httpd = new http.Server(8814 + base_port, [(req) => {
                var apiToken = req.firstHeader("api-token");
                if (apiToken === "valid")
                    return;
                if (apiToken === "invalid") {
                    req.response.statusCode = 403;
                    return req.end();
                }
            }, (req) => {
                var sessionId = req.cookies["sessionId"];
                if (sessionId === "valid")
                    return;
                if (sessionId === "invalid") {
                    req.response.statusCode = 403;
                    return req.end();
                }
            }, {
                "/ws": WebSocket.upgrade({
                    protocol: "test",
                    perMessageDeflate: true
                }, (s, req) => {
                    s.onerror = function () { };
                    s.onmessage = function (msg) {
                        if (msg.data === "Going Away")
                            msg.stream.close();
                        else if (msg.data === "close")
                            this.close(3000, "remote");
                        else if (msg.data === "many") {
                            for (var i = 0; i < 1025; i++)
                                s.send(Buffer.alloc(1024 * 64));
                        } else
                            this.send(msg.data);
                    };
                }),
                "/set-cookie": (req) => {
                    var json = req.json()
                    req.response.addCookie({
                        name: "sessionId",
                        value: json.value
                    });
                }
            }]);
            test_util.push(httpd.socket);
            httpd.start();
        });

        it('init property', () => {
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            assert.equal(s.url, "ws://127.0.0.1:" + (8814 + base_port) + "/ws");
            assert.equal(s.protocol, "");
            // assert.equal(s.readyState, WebSocket.CONNECTING);

            s.onopen = () => {
                assert.equal(s.protocol, "test");
                s.close();
            };
        });

        it('onopen', () => {
            var t = false;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                t = true;
            };

            // assert.equal(s.readyState, WebSocket.CONNECTING);
            assert.isFalse(t);

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.isTrue(t);
            assert.equal(s.readyState, WebSocket.OPEN);
            assert.equal(s.protocol, "test");

            s.close();
            s.close();
        });

        it('send/onmessage', () => {
            var t = false;
            var msg;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                s.send('123');
            };

            s.onmessage = (m) => {
                msg = m;
                t = true;
            };

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.isFalse(msg.compress);
            assert.equal(msg.data, '123');

            t = false;
            s.send(new Buffer('456'));

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.isTrue(Buffer.isBuffer(msg.data));
            assert.equal(msg.data.toString(), '456');

            s.close();
        });

        it('header authority', () => {
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                protocol: "test",
                headers: {
                    "api-token": "valid"
                }
            });
            assert.equal(s.url, "ws://127.0.0.1:" + (8814 + base_port) + "/ws");
            assert.equal(s.protocol, "");

            var opened = false;
            s.onopen = () => {
                opened = true;
                s.close();
            };

            for (var i = 0; i < 2000 && !opened; i++) {
                console.log(opened);
                coroutine.sleep(5);
            }

            assert.equal(s.readyState, WebSocket.CLOSED);
            assert.isTrue(opened);
            assert.equal(s.protocol, "test");

            var s1 = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                protocol: "test",
                headers: {
                    "api-token": "invalid"
                }
            });
            assert.equal(s1.url, "ws://127.0.0.1:" + (8814 + base_port) + "/ws");
            assert.equal(s1.protocol, "");
            var errored = false;
            s1.onerror = () => {
                errored = true;
                s1.close();
            };

            for (var i = 0; i < 2000 && !errored; i++)
                coroutine.sleep(5);

            assert.equal(s1.readyState, WebSocket.CLOSED);
            assert.isTrue(errored);
        });

        it("specialize httpClient", () => {
            var hc = new http.Client();
            hc.postSync("http://127.0.0.1:" + (8814 + base_port) + "/set-cookie", {
                json: {
                    value: "valid"
                }
            })
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                protocol: "test",
                httpClient: hc
            });
            assert.equal(s.url, "ws://127.0.0.1:" + (8814 + base_port) + "/ws");
            assert.equal(s.protocol, "");

            var opened = false;
            s.onopen = () => {
                opened = true;
                s.close();
            };
            coroutine.sleep(100);
            assert.equal(s.readyState, WebSocket.CLOSED);
            assert.isTrue(opened);
            assert.equal(s.protocol, "test");

            hc.postSync("http://127.0.0.1:" + (8814 + base_port) + "/set-cookie", {
                json: {
                    value: "invalid"
                }
            })
            var s1 = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                protocol: "test",
                httpClient: hc
            });
            assert.equal(s1.url, "ws://127.0.0.1:" + (8814 + base_port) + "/ws");
            assert.equal(s1.protocol, "");
            var opened1 = false;
            s1.onopen = () => {
                opened1 = true;
                s1.close();
            };
            coroutine.sleep(100);
            assert.equal(s1.readyState, WebSocket.CLOSED);
            assert.isFalse(opened1);
        })

        it('many compressed message', () => {
            var cnt = 0;
            var sz = 0;
            var msg;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                s.send('many');
            };

            s.onmessage = m => {
                cnt++;
                sz += m.data.length;
            };

            s.onerror = e => {
                console.error(e);
            };

            for (var i = 0; i < 10000 && cnt < 1025; i++)
                coroutine.sleep(1);

            s.close();

            assert.equal(sz, 1024 * 1025 * 64);
        });

        it('perMessageDeflate', () => {
            var t = false;
            var msg;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                perMessageDeflate: true
            });
            s.onopen = () => {
                s.send('perMessageDeflate');
            };

            s.onmessage = (m) => {
                msg = m;
                t = true;
            };

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.isTrue(msg.compress);
            assert.equal(msg.data, 'perMessageDeflate');

            s.close();
        });

        it('upgrade perMessageDeflate', () => {
            var httpd = new http.Server(8819 + base_port, {
                "/ws": WebSocket.upgrade({
                    protocol: "test",
                    perMessageDeflate: true
                }, (s) => {
                    s.onerror = function () { };
                    s.on("message", function (msg) {
                        this.send(msg.data);
                    });
                })
            });
            test_util.push(httpd.socket);
            httpd.start();

            var t = false;
            var msg;
            var s = new WebSocket("ws://127.0.0.1:" + (8819 + base_port) + "/ws");
            s.onopen = () => {
                s.send('perMessageDeflate');
            };

            s.onmessage = (m) => {
                msg = m;
                t = true;
            };

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.isFalse(msg.compress);
            assert.equal(msg.data, 'perMessageDeflate');

            s.close();
        });

        it('protocols option object', () => {
            var opened = false;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                protocols: ["json", "test"]
            });

            assert.equal(s.protocol, "");

            s.onopen = () => {
                opened = true;
                s.close();
            };

            for (var i = 0; i < 2000 && !opened; i++)
                coroutine.sleep(1);

            assert.isTrue(opened);
            assert.equal(s.protocol, "test");
        });

        it('server protocols negotiation', () => {
            var httpd = new http.Server(8820 + base_port, {
                "/ws": WebSocket.upgrade({
                    protocols: ["json", "text"]
                }, (s) => {
                    s.onerror = function () { };
                    s.onmessage = function (msg) {
                        this.send(msg.data);
                    };
                })
            });
            test_util.push(httpd.socket);
            httpd.start();

            var opened = false;
            var s = new WebSocket("ws://127.0.0.1:" + (8820 + base_port) + "/ws", ["json", "text"]);

            s.onopen = () => {
                opened = true;
                s.close();
            };

            for (var i = 0; i < 2000 && !opened; i++)
                coroutine.sleep(1);

            assert.isTrue(opened);
            assert.equal(s.protocol, "json");
        });

        it('reject invalid protocol values', () => {
            // duplicated protocol
            assert.throws(() => {
                new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", ["test", "test"]);
            }, { number: 20011 });

            // invalid protocol
            assert.throws(() => {
                new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", {
                    protocols: ["bad,proto"]
                });
            }, { number: 20011 });

            assert.throws(() => {
                WebSocket.upgrade({
                    protocols: [" test ", "test"]
                }, () => {
                });
            }, { number: 20011 });
        });

        it('send/on("message")', () => {
            var httpd = new http.Server(8815 + base_port, {
                "/ws": WebSocket.upgrade({
                    protocol: "test"
                }, (s) => {
                    s.onerror = function () { };
                    s.on("message", function (msg) {
                        if (msg.data === "Going Away")
                            msg.stream.close();
                        else if (msg.data === "close")
                            this.close(3000, "remote");
                        else
                            this.send(msg.data);
                    });
                })
            });
            test_util.push(httpd.socket);
            httpd.start();

            var t = false;
            var msg;
            var s = new WebSocket("ws://127.0.0.1:" + (8815 + base_port) + "/ws", "test");
            s.on("open", () => {
                s.send('123');
            });

            s.on("message", (m) => {
                msg = m;
                t = true;
            });

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.equal(msg.data, '123');

            t = false;
            s.send(new Buffer('456'));

            for (var i = 0; i < 2000 && !t; i++)
                coroutine.sleep(1);

            assert.isTrue(Buffer.isBuffer(msg.data));
            assert.equal(msg.data.toString(), '456');

            s.close();
        });

        it('close/onclose', () => {
            var tc = false;
            var close_code, close_reason, close_event;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                s.close(1000, '123');
            };

            s.onclose = (e) => {
                close_code = e.code;
                close_reason = e.reason;
                close_event = e;
                tc = true;
            };

            for (var i = 0; i < 2000 && !tc; i++)
                coroutine.sleep(5);

            assert.isTrue(tc);
            assert.equal(s.readyState, WebSocket.CLOSED);
            assert.equal(close_code, 1000);
            assert.equal(close_reason, "123");
            assert.ok(close_event instanceof CloseEvent);
            assert.ok(close_event instanceof Event);
            assert.equal(close_event.type, 'close');
            assert.equal(close_event.wasClean, true);
            assert.equal(close_event.target, s);
        });

        it('remote close', () => {
            var tc = false;
            var msg;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                s.send('close');
            };

            s.onclose = (e) => {
                tc = true;
            };

            for (var i = 0; i < 2000 && !tc; i++)
                coroutine.sleep(5);

            assert.isTrue(tc);
            assert.equal(s.readyState, WebSocket.CLOSED);
        });

        it('Going Away', () => {
            var te = false;
            var tc = false;
            var err_code, close_code, err_event, close_event;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                s.send('Going Away');
            };

            s.onerror = (e) => {
                err_code = e.code;
                err_event = e;
                te = true;
            };

            s.onclose = (e) => {
                close_code = e.code;
                close_event = e;
                tc = true;
            };

            for (var i = 0; i < 2000 && !tc; i++)
                coroutine.sleep(5);

            assert.isTrue(te);
            assert.isTrue(tc);
            assert.equal(err_code, 1001);
            assert.equal(close_code, 1006);
            assert.equal(s.readyState, WebSocket.CLOSED);
            assert.ok(err_event instanceof ErrorEvent);
            assert.ok(err_event instanceof Event);
            assert.equal(err_event.type, 'error');
            // abrupt transport close: legacy EventInfo carried an empty
            // reason for this path, and the native ErrorEvent mirrors it
            assert.equal(err_event.reason, '');
            assert.equal(err_event.message, '');
            assert.ok(err_event.error instanceof Error);
            assert.equal(err_event.error.code, 1001);
            assert.equal(err_event.error.message, 'Event error (code 1001)');
            assert.equal(err_event.target, s);
            assert.ok(close_event instanceof CloseEvent);
            assert.equal(close_event.code, 1006);
            assert.equal(close_event.reason, 'Abnormal Closure');
            assert.equal(close_event.wasClean, false);
            assert.equal(close_event.target, s);
        });

        it('keep the sequence', () => {
            var ev = new coroutine.Event();
            var cnt = 1000;
            var n = 0;
            var seq_err = null;

            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", "test");
            s.onopen = () => {
                console.time('ws');
                for (var i = 0; i < cnt; i++)
                    s.send(i);
            };

            s.onmessage = (msg) => {
                if (msg.data != n && seq_err === null)
                    seq_err = 'out of sequence: expected ' + n + ', got ' + msg.data;
                n++;
                if (n == cnt)
                    ev.set();
            };

            s.onerror = () => { ev.set(); };

            ev.wait();
            console.timeEnd('ws');
            s.close();
            assert.isNull(seq_err, seq_err);
            assert.equal(n, cnt);
        });

        describe('onerror', () => {
            it("open", () => {
                var t = false;
                var te = false;
                var tc = false;
                var err_code, close_code, err_event, close_event;
                var s = new WebSocket("ws://127.0.0.1:" + (18814 + base_port) + "/ws", "test");

                s.onopen = () => {
                    t = true;
                };

                s.onerror = (e) => {
                    err_code = e.code;
                    err_event = e;
                    te = true;
                };

                s.onclose = (e) => {
                    close_code = e.code;
                    close_event = e;
                    tc = true;
                };

                for (var i = 0; i < 2000 && !tc; i++)
                    coroutine.sleep(5);

                assert.isFalse(t);
                assert.isTrue(te);
                assert.isTrue(tc);
                assert.equal(s.readyState, WebSocket.CLOSED);
                assert.equal(err_code, 1002);
                assert.equal(close_code, 1006);
                assert.ok(err_event instanceof ErrorEvent);
                assert.ok(err_event.error instanceof Error);
                assert.equal(err_event.error.code, 1002);
                assert.equal(err_event.target, s);
                assert.ok(close_event instanceof CloseEvent);
                assert.equal(close_event.wasClean, false);
                assert.equal(close_event.target, s);
            });

            it("entry/handshake", () => {
                var t = false;
                var te = false;
                var tc = false;
                var err_code, close_code;
                var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws1", "test");

                s.onopen = () => {
                    t = true;
                };

                s.onerror = (e) => {
                    err_code = e.code;
                    te = true;
                };

                s.onclose = (e) => {
                    close_code = e.code;
                    tc = true;
                };

                for (var i = 0; i < 2000 && !tc; i++)
                    coroutine.sleep(5);

                assert.isFalse(t);
                assert.isTrue(te);
                assert.isTrue(tc);
                assert.equal(s.readyState, WebSocket.CLOSED);
                assert.equal(err_code, 1002);
                assert.equal(close_code, 1006);
            });
        });

        describe('gc', () => {
            it("gc on close", () => {
                var t = false;

                test_util.gc();

                var no1 = test_util.countObject('WebSocket');
                var httpd = new http.Server(8816 + base_port, {
                    "/ws": WebSocket.upgrade({
                        protocol: "test"
                    }, (s, req) => {
                        s.onmessage = e => { }
                    })
                });

                test_util.push(httpd.socket);
                httpd.start();

                assert.equal(test_util.countObject('WebSocket'), no1);

                var s = new WebSocket("ws://127.0.0.1:" + (8816 + base_port) + "/ws", "test");

                s.onopen = () => {
                    t = true;
                };

                s.onmessage = e => { }

                for (var i = 0; i < 2000 && !t; i++)
                    coroutine.sleep(1);

                s.close();
                assert.equal(test_util.countObject('WebSocket'), no1 + 2);

                s = undefined;
                test_util.gc();
                coroutine.sleep(5);
                test_util.gc();
                assert.equal(test_util.countObject('WebSocket'), no1);
            });

            it("not gc in closure", () => {
                var t = false;

                test_util.gc();

                var no1 = test_util.countObject('WebSocket');
                var httpd = new http.Server(8817 + base_port, {
                    "/ws": WebSocket.upgrade({
                        protocol: "test"
                    }, (s, req) => {
                        test_util.push(s);
                        s.send(new Date());
                    })
                });

                test_util.push(httpd.socket);
                httpd.start();

                test_util.gc();
                assert.equal(test_util.countObject('WebSocket'), no1);

                var s;

                function test() {
                    s = new WebSocket("ws://127.0.0.1:" + (8817 + base_port) + "/ws", "test");
                    s.onmessage = e => {
                        t = true;
                        s.close();
                    }
                }

                test();

                test_util.gc();
                assert.equal(test_util.countObject('WebSocket'), no1 + 2);
                assert.isTrue(t);

                s = undefined;

                test_util.gc();
                assert.equal(test_util.countObject('WebSocket'), no1 + 1);
            });

            it("gc on event socket", () => {
                var t = false;

                test_util.gc();

                var httpd = new http.Server(8818 + base_port, {
                    "/ws": WebSocket.upgrade({
                        protocol: "test"
                    }, (s, req) => { })
                });

                test_util.push(httpd.socket);
                httpd.start();

                var no1 = test_util.countObject('WebSocket');

                var s = new WebSocket("ws://127.0.0.1:" + (8818 + base_port) + "/ws", "test");

                s.onopen = () => {
                    s.close();
                    s = undefined;
                    t = true;
                };

                for (var i = 0; i < 2000 && !t; i++)
                    coroutine.sleep(1);

                test_util.gc();
                assert.equal(test_util.countObject('WebSocket'), no1);
            });
        });

        it('protocols array', () => {
            var opened = false;
            var s = new WebSocket("ws://127.0.0.1:" + (8814 + base_port) + "/ws", ["json", "test"]);

            s.onopen = () => {
                opened = true;
                s.close();
            };

            for (var i = 0; i < 2000 && !opened; i++)
                coroutine.sleep(1);

            assert.isTrue(opened);
            assert.equal(s.protocol, "test");
        });
    });

    // An open socket keeps the process alive; unref() moves it out of the
    // process lifetime without closing it, ref() restores the hold, and
    // close() releases it for good.
    describe('liveness', () => {
        it('ref()/unref()/close() control the process lifetime', () => {
            var liveSockets = () => process.getActiveResourcesInfo()
                .filter((name) => name === 'WebSocket').length;

            var httpd = new http.Server(0, {
                "/ws": WebSocket.upgrade({}, (s) => {
                    s.onerror = function () { };
                    s.on("message", function (msg) {
                        this.send(msg.data);
                    });
                })
            });
            httpd.start();

            var before = liveSockets();
            var s = new WebSocket("ws://127.0.0.1:" + httpd.socket.localPort + "/ws");
            s.onopen = () => {
                s.send('ping');
            };

            var echoed = false;
            s.onmessage = () => {
                echoed = true;
            };

            for (var i = 0; i < 2000 && !echoed; i++)
                coroutine.sleep(1);

            try {
                assert.isTrue(echoed, 'the socket must be open for the liveness checks');
                assert.equal(liveSockets(), before + 1);

                assert.strictEqual(s.unref(), s);
                assert.equal(liveSockets(), before);

                assert.strictEqual(s.ref(), s);
                assert.equal(liveSockets(), before + 1);

                s.close();

                for (var j = 0; j < 200 && liveSockets() !== before; j++)
                    coroutine.sleep(5);
                assert.equal(liveSockets(), before,
                    'a closed socket cannot keep the process alive');
            } finally {
                s.close();
                httpd.stop();
            }
        });
    });

    describe('snapshot stress', () => {
        it('connect/close/reject/gc lifecycle stays stable across 50 rounds', () => {
            var httpd = new http.Server(0, {
                "/ws": WebSocket.upgrade({ perMessageDeflate: true }, (s) => {
                    s.onerror = function () { };
                    s.on("message", function (msg) {
                        try {
                            this.send(msg.data);
                        } catch (e) { }
                    });
                }),
                "/reject": (req) => {
                    req.response.statusCode = 403;
                    req.end();
                }
            });
            httpd.start();
            try {
                var port = httpd.socket.localPort;
                for (var round = 0; round < 50; round++) {
                    if (round % 5 === 0) {
                        var rejected = false;
                        var r = new WebSocket("ws://127.0.0.1:" + port + "/reject");
                        r.onerror = () => { };
                        r.onclose = () => {
                            rejected = true;
                        };
                        for (var j = 0; j < 2000 && !rejected; j++)
                            coroutine.sleep(1);
                        assert.isTrue(rejected, 'reject round ' + round);
                        r = undefined;
                    } else {
                        var opened = false;
                        var closed = false;
                        var s = new WebSocket("ws://127.0.0.1:" + port + "/ws", {
                            perMessageDeflate: (round % 2) === 0
                        });
                        s.onopen = () => {
                            opened = true;
                            s.send('round-' + round + 'x'.repeat(64));
                            s.close();
                        };
                        s.onmessage = () => { };
                        s.onclose = () => {
                            closed = true;
                        };
                        s.onerror = () => { };
                        for (var k = 0; k < 2000 && !closed; k++)
                            coroutine.sleep(1);
                        assert.isTrue(opened, 'round ' + round);
                        assert.isTrue(closed, 'round ' + round);
                        s = undefined;
                    }

                    if (round % 10 === 0)
                        test_util.gc();
                }
                test_util.gc();
            } finally {
                httpd.stop();
            }
        });

        it('compressed and plain send/read/close stay stable across 50 rounds', () => {
            var httpd = new http.Server(0, {
                "/ws": WebSocket.upgrade({ perMessageDeflate: true }, (s) => {
                    s.onerror = function () { };
                    s.on("message", function (msg) {
                        try {
                            this.send(msg.data);
                        } catch (e) { }
                    });
                })
            });
            httpd.start();
            try {
                var port = httpd.socket.localPort;
                for (var round = 0; round < 50; round++) {
                    var compress = (round % 2) === 0;
                    var texts = [
                        (compress ? 'compressed-' : 'plain-') + round + '-a' + 'x'.repeat(128),
                        (compress ? 'compressed-' : 'plain-') + round + '-b' + 'y'.repeat(128)
                    ];
                    var opened = false;
                    var received = [];
                    var closed = false;
                    var s = new WebSocket("ws://127.0.0.1:" + port + "/ws", {
                        perMessageDeflate: compress
                    });
                    s.onopen = () => {
                        opened = true;
                        s.send(texts[0]);
                        s.send(texts[1]);
                    };
                    s.onmessage = (m) => {
                        received.push(m);
                        if (received.length === texts.length)
                            s.close();
                    };
                    s.onclose = () => {
                        closed = true;
                    };

                    for (var i = 0; i < 2000 && !closed; i++)
                        coroutine.sleep(1);

                    assert.isTrue(opened, 'round ' + round);
                    assert.isTrue(closed, 'round ' + round);
                    assert.deepEqual(received.map((m) => m.data), texts, 'round ' + round);
                    assert.ok(received.every((m) => m.compress === compress), 'round ' + round);
                }
            } finally {
                httpd.stop();
            }
        });

        it('wss client and server exchange data over TLS', () => {
            var pk = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
            var ca = signCertificate(crypto.createCertificateRequest({
                key: pk.privateKey,
                subject: { CN: "fibjs.org" }
            }), {
                key: pk.privateKey,
                ca: true,
                validFrom: new Date(new Date() - 1000),
                issuer: { CN: "fibjs.org" }
            });
            var crt = signCertificate(crypto.createCertificateRequest({
                key: pk.privateKey,
                subject: { CN: "localhost" }
            }), {
                key: pk.privateKey,
                validFrom: new Date(new Date() - 1000),
                issuer: { CN: "fibjs.org" }
            });
            var ctx = tls.createSecureContext({ cert: crt, key: pk.privateKey }, true);
            var httpd = new http.HttpsServer(ctx, {
                "/ws": WebSocket.upgrade({ protocol: "test" }, (s) => {
                    s.onerror = function () { };
                    s.onmessage = function (msg) {
                        this.send(msg.data);
                    };
                })
            });
            httpd.listen(8831 + base_port);
            test_util.push(httpd.socket);

            try {
                var opened = false;
                var echoed = null;
                var err = null;
                var closed = false;
                var s = new WebSocket("wss://localhost:" + (8831 + base_port) + "/ws", {
                    protocol: "test",
                    httpClient: new http.Client({ ca: ca })
                });
                s.onopen = () => {
                    opened = true;
                    s.send("tls-ok");
                };
                s.onmessage = (m) => {
                    echoed = m.data;
                    s.close();
                };
                s.onerror = (e) => {
                    err = e;
                };
                s.onclose = () => {
                    closed = true;
                };

                assert.isTrue(waitUntil(() => opened || err, 3000), 'wss handshake');
                assert.isNull(err);
                assert.isTrue(waitUntil(() => echoed !== null, 3000), 'wss echo');
                assert.equal(echoed, "tls-ok");
                assert.equal(s.protocol, "test");
                assert.isTrue(waitUntil(() => closed, 3000), 'wss close');
            } finally {
                httpd.stop();
            }
        });
    });

    describe('protocol hardening', () => {
        function loadMessage(data, maxSize) {
            var ms = new io.MemoryStream();
            ms.write(Buffer.from(data));
            ms.rewind();
            var msg = new WebSocket.Message(WebSocket.BINARY, false, false, maxSize || 67108864);
            msg.readFrom(ms);
            return msg;
        }

        function startEchoServer(opts, onAccept) {
            var httpd = new http.Server(0, {
                "/ws": WebSocket.upgrade(opts || {}, (s, req) => {
                    if (onAccept)
                        onAccept(s, req);
                    s.onerror = function () { };
                    s.onmessage = function (msg) {
                        if (msg.data === null)
                            this.send("");
                        else
                            this.send(msg.data);
                    };
                })
            });
            httpd.start();
            return httpd;
        }

        function startRawServer(responder) {
            var sockets = [];
            var srv = new net.Server(0, (sock) => {
                sockets.push(sock);
                var bs = new io.BufferedStream(sock);
                var req = null;
                try {
                    req = bs.readUntil("\r\n\r\n");
                } catch (e) {
                    return;
                }
                var m = /Sec-WebSocket-Key:\s*([^\r\n]+)/i.exec(req || "");
                var key = m ? m[1].trim() : "";
                var accept = crypto.createHash("sha1")
                    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
                    .digest("base64");
                try {
                    sock.write(responder(accept, req));
                } catch (e) { }
            });
            srv.start();
            return {
                port: srv.address().port,
                stop: function () {
                    for (var i = 0; i < sockets.length; i++) {
                        try { sockets[i].close(); } catch (e) { }
                    }
                    srv.stop();
                }
            };
        }

        function response101(accept, extra) {
            return "HTTP/1.1 101 Switching Protocols\r\n"
                + "Upgrade: websocket\r\n"
                + "Connection: Upgrade\r\n"
                + "Sec-WebSocket-Accept: " + accept + "\r\n"
                + (extra || "")
                + "\r\n";
        }

        function closeReasonOf(msg) {
            var buf = msg.data;
            return buf && buf.length > 2 ? buf.slice(2).toString() : "";
        }

        it("rejects truncated and malformed frame headers", () => {
            assert.throws(() => loadMessage([0x81]), { number: 20011 });
            assert.throws(() => loadMessage([0x81, 0x85, 0x01, 0x02]), { number: 20011 });
            assert.throws(() => loadMessage([0x82, 0x7e, 0x00]), { number: 20011 });
            assert.throws(() => loadMessage([0x82, 0x7f, 0x80, 0, 0, 0, 0, 0, 0, 0]), { number: 20011 });
        });

        it("rejects invalid RSV, opcode and control frames", () => {
            assert.throws(() => loadMessage([0xa1, 0x00]), { number: 20011 });
            assert.throws(() => loadMessage([0xe1, 0x00]), { number: 20011 });
            assert.throws(() => loadMessage([0x83, 0x00]), { number: 20011 });
            assert.throws(() => loadMessage([0x80, 0x00]), { number: 20011 });
            assert.throws(() => loadMessage([0x09, 0x00]), { number: 20011 });
            assert.throws(() => loadMessage([0x89, 0x7e, 0x00, 0x7e]), { number: 20011 });
            assert.throws(() => loadMessage([0xc9, 0x00]), { number: 20011 });

            var ping = loadMessage([0x89, 0x04, 0x70, 0x69, 0x6e, 0x67]);
            assert.equal(ping.type, WebSocket.PING);
            assert.equal(framePayload(ping), "ping");
        });

        it("validates UTF-8 text and close payloads", () => {
            assert.throws(() => loadMessage([0x81, 0x02, 0xc0, 0xaf]), { number: 20011 });
            assert.throws(() => loadMessage([0x81, 0x01, 0xe2]), { number: 20011 });

            var text = loadMessage([0x81, 0x03, 0xe4, 0xbd, 0xa0]);
            assert.equal(text.type, WebSocket.TEXT);
            assert.equal(framePayload(text), "你");

            var emptyClose = loadMessage([0x88, 0x00]);
            assert.equal(emptyClose.type, WebSocket.CLOSE);
            assert.isNull(emptyClose.body);

            assert.throws(() => loadMessage([0x88, 0x01, 0x03]), { number: 20011 });
            assert.throws(() => loadMessage([0x88, 0x02, 0x03, 0xed]), { number: 20011 });
            assert.throws(() => loadMessage([0x88, 0x03, 0x03, 0xe8, 0xff]), { number: 20011 });

            var close = loadMessage([0x88, 0x04, 0x03, 0xe8, 0x62, 0x79]);
            assert.equal(close.type, WebSocket.CLOSE);
            assert.equal(closeCodeOf(close), 1000);
            assert.equal(closeReasonOf(close), "by");
        });

        it("enforces maxSize boundaries and fragmented totals", () => {
            var ok = loadMessage([0x82, 0x04, 1, 2, 3, 4], 4);
            assert.equal(ok.body.readAll().length, 4);
            assert.throws(() => loadMessage([0x82, 0x05, 1, 2, 3, 4, 5], 4), { number: 20011 });
            assert.throws(() => loadMessage([0x82, 0x7e, 0x01, 0x00], 4), { number: 20011 });

            var frag = Buffer.concat([
                encodeFrame(WebSocket.BINARY, "Hel", { fin: false }),
                encodeFrame(WebSocket.CONTINUE, "lo", { fin: true })
            ]);
            assert.throws(() => loadMessage(frag, 4), { number: 20011 });
            assert.equal(framePayload(loadMessage(frag, 5)), "Hello");
        });

        it("supports control frames interleaved with fragments", () => {
            var frames = Buffer.concat([
                encodeFrame(WebSocket.TEXT, "Hel", { fin: false }),
                encodeFrame(WebSocket.PING, "pi"),
                encodeFrame(WebSocket.PONG, "po"),
                encodeFrame(WebSocket.CONTINUE, "lo", { fin: true })
            ]);
            var msg = loadMessage(frames);
            assert.equal(msg.type, WebSocket.TEXT);
            assert.equal(framePayload(msg), "Hello");

            var mismatch = Buffer.concat([
                encodeFrame(WebSocket.TEXT, "Hel", { fin: false, masked: false }),
                encodeFrame(WebSocket.CONTINUE, "lo", { fin: true, masked: true })
            ]);
            assert.throws(() => loadMessage(mismatch), { number: 20011 });
        });

        it("handles an all-zero mask key and encodes empty compressed messages", () => {
            var msg = loadMessage(encodeFrame(WebSocket.TEXT, "Hello", { masked: true, mask: [0, 0, 0, 0] }));
            assert.equal(framePayload(msg), "Hello");

            var out = new io.MemoryStream();
            var empty = new WebSocket.Message(WebSocket.TEXT, false, true);
            empty.write(Buffer.from(""));
            empty.sendTo(out);
            out.rewind();
            var wire = out.readAll();
            assert.equal(wire.toString("hex"), "c10100");
        });

        it("rejects unmasked client frames with a 1002 close", () => {
            var httpd = startEchoServer({});
            try {
                var rep = rawHandshake(httpd.socket.localPort);
                assert.equal(rep.statusCode, 101);
                var s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.TEXT, "hi", { masked: false }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1002);
                } finally {
                    s.close();
                }
            } finally {
                httpd.stop();
            }
        });

        it("rejects invalid UTF-8 text with a 1007 close", () => {
            var httpd = startEchoServer({});
            try {
                var rep = rawHandshake(httpd.socket.localPort);
                var s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.TEXT, Buffer.from([0xc0, 0xaf]), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1007);
                } finally {
                    s.close();
                }
            } finally {
                httpd.stop();
            }
        });

        it("rejects oversized control frames and unnegotiated RSV1", () => {
            var httpd = startEchoServer({});
            try {
                var port = httpd.socket.localPort;
                var rep = rawHandshake(port);
                var s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.PING, Buffer.alloc(126, 0x61), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1002);
                } finally {
                    s.close();
                }

                rep = rawHandshake(port);
                s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.TEXT, Buffer.from([0x00]), { masked: true, rsv: 0x40 }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1002);
                } finally {
                    s.close();
                }

                rep = rawHandshake(port);
                s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.TEXT, Buffer.from([0]), { masked: true, rsv: 0x20 }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1002);
                } finally {
                    s.close();
                }
            } finally {
                httpd.stop();
            }
        });

        it("enforces maxPayload on live connections", () => {
            var lastError = null;
            var httpd = new http.Server(0, {
                "/ws": WebSocket.upgrade({ maxPayload: 16 }, (s) => {
                    s.onerror = function (e) {
                        if (!lastError)
                            lastError = e;
                    };
                    s.onmessage = function (msg) {
                        this.send(msg.data);
                    };
                })
            });
            httpd.start();
            try {
                var rep = rawHandshake(httpd.socket.localPort);
                var s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.TEXT, "x".repeat(17), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1009);
                } finally {
                    s.close();
                }
                assert.ok(waitUntil(() => lastError !== null, 1000));
                assert.equal(lastError.code, 1009);
            } finally {
                httpd.stop();
            }
        });

        it("answers interleaved pings and echoes fragmented messages", () => {
            var httpd = startEchoServer({});
            try {
                var rep = rawHandshake(httpd.socket.localPort);
                var s = rep.stream;
                try {
                    s.write(Buffer.concat([
                        encodeFrame(WebSocket.TEXT, "Hel", { fin: false, masked: true }),
                        encodeFrame(WebSocket.PING, "pi", { masked: true }),
                        encodeFrame(WebSocket.CONTINUE, "lo", { fin: true, masked: true })
                    ]));

                    var first = readFrame(s);
                    var second = readFrame(s);
                    var pong = first.type === WebSocket.PONG ? first : second;
                    var echo = first.type === WebSocket.TEXT ? first : second;
                    assert.equal(pong.type, WebSocket.PONG);
                    assert.equal(framePayload(pong), "pi");
                    assert.equal(echo.type, WebSocket.TEXT);
                    assert.equal(framePayload(echo), "Hello");
                } finally {
                    s.close();
                }
            } finally {
                httpd.stop();
            }
        });

        it("validates close frames before replying", () => {
            var httpd = startEchoServer({});
            try {
                var port = httpd.socket.localPort;

                var rep = rawHandshake(port);
                var s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.CLOSE, Buffer.alloc(0), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.isNull(msg.body);
                } finally {
                    s.close();
                }

                rep = rawHandshake(port);
                s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.CLOSE, Buffer.from([0x03]), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1002);
                } finally {
                    s.close();
                }

                rep = rawHandshake(port);
                s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.CLOSE, Buffer.from([0x03, 0xe8, 0xff]), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1007);
                } finally {
                    s.close();
                }

                rep = rawHandshake(port);
                s = rep.stream;
                try {
                    s.write(encodeFrame(WebSocket.CLOSE, Buffer.from([0x03, 0xe9, 0x62, 0x79]), { masked: true }));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1001);
                    assert.equal(closeReasonOf(msg), "by");
                } finally {
                    s.close();
                }
            } finally {
                httpd.stop();
            }
        });

        it("accepts close frames interleaved with fragments", () => {
            var httpd = startEchoServer({});
            try {
                var rep = rawHandshake(httpd.socket.localPort);
                var s = rep.stream;
                try {
                    s.write(Buffer.concat([
                        encodeFrame(WebSocket.TEXT, "Hel", { fin: false, masked: true }),
                        encodeFrame(WebSocket.CLOSE, Buffer.from([0x03, 0xe8, 0x62, 0x79]), { masked: true })
                    ]));
                    var msg = readFrame(s);
                    assert.equal(msg.type, WebSocket.CLOSE);
                    assert.equal(closeCodeOf(msg), 1000);
                    assert.equal(closeReasonOf(msg), "by");
                } finally {
                    s.close();
                }
            } finally {
                httpd.stop();
            }
        });

        it("clones caller Headers and generates distinct keys", () => {
            var keys = [];
            var httpd = startEchoServer({ protocol: "test" }, (s, req) => {
                keys.push(req.firstHeader("Sec-WebSocket-Key"));
            });
            try {
                var port = httpd.socket.localPort;
                var headers = new Headers();
                headers.set("X-Custom", "1");

                for (var i = 0; i < 2; i++) {
                    var opened = false;
                    var s = new WebSocket("ws://127.0.0.1:" + port + "/ws", {
                        protocol: "test",
                        headers: headers
                    });
                    s.onopen = () => {
                        opened = true;
                        s.close();
                    };
                    s.onerror = () => { };
                    assert.isTrue(waitUntil(() => opened, 2000));
                    assert.equal(headers.get("X-Custom"), "1");
                    assert.isNull(headers.get("Upgrade"));
                    assert.isNull(headers.get("Sec-WebSocket-Key"));
                    s = null;
                }

                assert.equal(keys.length, 2);
                assert.equal(keys[0].length, 24);
                assert.equal(keys[1].length, 24);
                assert.notEqual(keys[0], keys[1]);
            } finally {
                httpd.stop();
            }
        });

        it("validates maxPayload options and close reasons", () => {
            assert.throws(() => new WebSocket("ws://127.0.0.1:1/ws", { maxPayload: -1 }), { name: "RangeError", code: "ERR_OUT_OF_RANGE" });
            assert.throws(() => WebSocket.upgrade({ maxPayload: -1 }, () => { }), { name: "RangeError", code: "ERR_OUT_OF_RANGE" });

            var httpd = startEchoServer({});
            try {
                var port = httpd.socket.localPort;
                var opened = false, closed = false;
                var closeState = -1, closeCode = -1, closeReason = "";
                var s = new WebSocket("ws://127.0.0.1:" + port + "/ws");
                s.onopen = () => {
                    opened = true;
                    assert.throws(() => s.close(1000, "x".repeat(124)), { number: 20011 });
                    s.close(1000, "ok");
                };
                s.onclose = (e) => {
                    closed = true;
                    closeState = s.readyState;
                    closeCode = e.code;
                    closeReason = e.reason;
                };
                s.onerror = () => { };
                assert.isTrue(waitUntil(() => closed, 2000));
                assert.isTrue(opened);
                assert.equal(closeState, WebSocket.CLOSED);
                assert.equal(closeCode, 1000);
                assert.equal(closeReason, "ok");
            } finally {
                httpd.stop();
            }
        });

        it("rejects unsolicited protocols and invalid extension responses", () => {
            var raw = startRawServer((accept) => response101(accept, "Sec-WebSocket-Protocol: rogue\r\n"));
            try {
                var err = null, closed = false;
                var s = new WebSocket("ws://127.0.0.1:" + raw.port + "/ws");
                s.onerror = (e) => { err = e; };
                s.onclose = () => { closed = true; };
                assert.isTrue(waitUntil(() => closed, 2000));
                assert.ok(err);
                assert.equal(err.code, 1002);
            } finally {
                raw.stop();
            }

            raw = startRawServer((accept) => response101(accept, "Sec-WebSocket-Extensions: permessage-deflateX\r\n"));
            try {
                var err = null, closed = false;
                var s = new WebSocket("ws://127.0.0.1:" + raw.port + "/ws", { perMessageDeflate: true });
                s.onerror = (e) => { err = e; };
                s.onclose = () => { closed = true; };
                assert.isTrue(waitUntil(() => closed, 2000));
                assert.ok(err);
                assert.equal(err.code, 1002);
            } finally {
                raw.stop();
            }

            raw = startRawServer((accept) => response101(accept, "Sec-WebSocket-Extensions: permessage-deflate\r\n"));
            try {
                var err = null, closed = false;
                var s = new WebSocket("ws://127.0.0.1:" + raw.port + "/ws");
                s.onerror = (e) => { err = e; };
                s.onclose = () => { closed = true; };
                assert.isTrue(waitUntil(() => closed, 2000));
                assert.ok(err);
                assert.equal(err.code, 1002);
            } finally {
                raw.stop();
            }
        });

        it("accepts clean server close codes and valid extension parameters", () => {
            var raw = startRawServer((accept) => Buffer.concat([
                Buffer.from(response101(accept, "Sec-WebSocket-Extensions: permessage-deflate; server_no_context_takeover\r\n")),
                Buffer.from([0x88, 0x04, 0x03, 0xe9, 0x62, 0x79])
            ]));
            try {
                var opened = false, closed = false, err = null;
                var closeCode = -1, wasClean = false;
                var s = new WebSocket("ws://127.0.0.1:" + raw.port + "/ws", { perMessageDeflate: true });
                s.onopen = () => { opened = true; };
                s.onerror = (e) => { err = e; };
                s.onclose = (e) => {
                    closed = true;
                    closeCode = e.code;
                    wasClean = e.wasClean;
                };
                assert.isTrue(waitUntil(() => closed, 2000));
                assert.isTrue(opened);
                assert.isNull(err);
                assert.equal(closeCode, 1001);
                assert.equal(wasClean, true);
            } finally {
                raw.stop();
            }
        });

        it("snapshots binary sends and preserves frame order", () => {
            var httpd = startEchoServer({});
            try {
                var opened = false;
                var msgs = [];
                var s = new WebSocket("ws://127.0.0.1:" + httpd.socket.localPort + "/ws");
                s.onopen = () => {
                    opened = true;
                    var payload = Buffer.from("snapshot");
                    s.send(payload);
                    payload.fill(0x78);
                    for (var i = 0; i < 50; i++)
                        s.send("m" + i);
                };
                s.onmessage = (m) => {
                    msgs.push(m.data);
                    if (msgs.length === 51)
                        s.close();
                };
                s.onerror = () => { };

                assert.isTrue(waitUntil(() => opened, 2000));
                assert.isTrue(waitUntil(() => msgs.length === 51, 3000));
                assert.equal(Buffer.from(msgs[0]).toString(), "snapshot");
                for (var j = 0; j < 50; j++)
                    assert.equal(msgs[j + 1], "m" + j);
            } finally {
                httpd.stop();
            }
        });

        it("handles empty and consecutive compressed sends", () => {
            var httpd = startEchoServer({ perMessageDeflate: true });
            try {
                var opened = false;
                var msgs = [];
                var err = null;
                var s = new WebSocket("ws://127.0.0.1:" + httpd.socket.localPort + "/ws", {
                    perMessageDeflate: true
                });
                s.onopen = () => {
                    opened = true;
                    s.send("");
                    s.send("first");
                    s.send(Buffer.alloc(0));
                    s.send(Buffer.from("second"));
                };
                s.onerror = (e) => { err = e; };
                s.onmessage = (m) => {
                    msgs.push(m.data);
                    if (msgs.length === 4)
                        s.close();
                };

                assert.isTrue(waitUntil(() => opened, 2000));
                assert.isTrue(waitUntil(() => msgs.length === 4, 3000));
                assert.isNull(err);
                assert.isNull(msgs[0]);
                assert.equal(msgs[1], "first");
                assert.isNull(msgs[2]);
                assert.equal(Buffer.from(msgs[3]).toString(), "second");
            } finally {
                httpd.stop();
            }
        });

        it("batches queued frames in order under write backpressure", () => {
            var serverSock = null;
            var count = 1000;
            var httpd = new http.Server(0, {
                "/ws": WebSocket.upgrade({}, (s) => {
                    serverSock = s;
                })
            });
            httpd.start();
            try {
                var opened = false;
                var s = new WebSocket("ws://127.0.0.1:" + httpd.socket.localPort + "/ws");
                s.onopen = () => { opened = true; };
                s.onerror = () => { };
                assert.isTrue(waitUntil(() => opened, 2000));
                assert.isTrue(waitUntil(() => !!serverSock, 2000));

                // The server has no listener yet, so its lazy read loop is not
                // running. The burst fills the client socket buffer and queues
                // the remaining frames in the shared send batch.
                for (var i = 0; i < count; i++) {
                    var b = Buffer.alloc(8192, i & 0xff);
                    b.writeUInt32BE(i, 0);
                    s.send(b);
                }

                var received = [];
                serverSock.onerror = function () { };
                serverSock.onmessage = function (msg) {
                    received.push(msg);
                };

                assert.isTrue(waitUntil(() => received.length === count, 5000));
                for (var j = 0; j < count; j++) {
                    var msg = received[j];
                    assert.equal(msg.type, WebSocket.BINARY);
                    var data = msg.data;
                    assert.equal(data.length, 8192);
                    assert.equal(data.readUInt32BE(0), j);
                    assert.equal(data[8191], j & 0xff);
                }
                s.close();
            } finally {
                httpd.stop();
            }
        });
    });
});

