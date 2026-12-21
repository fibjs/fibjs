var { describe, it, before, after, afterEach } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var net = require('net');
var fs = require('fs');
var path = require('path');
var os = require('os');
var io = require('io');
var coroutine = require('coroutine');

var base_port = coroutine.vmid * 10000;

const isAndroid = process.platform === 'android';
// Windows has its own pair of backends (the native socket and the uv socket),
// with error codes of its own: the POSIX errno the tests measure elsewhere do
// not exist there.
const isWin32 = process.platform === 'win32';

var net_config = {
    family: net.AF_INET6,
    address: '::1',
    host: '[::1]'
};

var has_ipv6 = false;

var ni = os.networkInterfaces();

for (var n in ni) {
    ni[n].forEach((c) => {
        if (c.family == 'IPv6')
            has_ipv6 = true;
    });
}

if (!has_ipv6)
    net_config = {
        family: net.AF_INET,
        address: '127.0.0.1',
        host: '127.0.0.1'
    };

var backend = {
    "win32": "IOCP",
    "darwin": "KQueue",
    "freebsd": "KQueue",
    "linux": "EPoll",
    "android": "EPoll",
    "ios": "KQueue"
}[process.platform];


function del(f) {
    try {
        fs.unlink(f);
    } catch (e) { }
}

// Use /tmp on iOS to avoid path truncation (Unix socket sun_path limit is 104 bytes)
function unixSocketDir() {
    return process.platform === 'ios' ? '/tmp' : os.tmpdir();
}

// Wait for a value produced by a concurrent fiber (normally the accepted
// connection of an accept() started just before), with a deadline.
//
// The wait is bounded on purpose. A listener bound to the wildcard address
// silently loses every connection when another process already holds the same
// port on a specific address: SO_REUSEADDR lets the wildcard bind and listen
// succeed, and the kernel then delivers the traffic to the specific socket
// (measured on macOS with a loopback-only holder - the wildcard listener stays
// readable=0 forever and accept() never completes). An unbounded wait turns
// that condition into a suite-wide hang; the deadline turns it into a failure
// that names the port.
function waitAccepted(pred, port) {
    var limit = 10000;
    var deadline = Date.now() + limit;

    while (!pred()) {
        if (Date.now() > deadline)
            throw new Error('accept() on port ' + port + ' did not complete within ' + limit
                + 'ms: the port may be held by another process on loopback'
                + ' (check: lsof -nP -iTCP:' + port + ')');
        coroutine.sleep(10);
    }
}

// Wait for a concurrent fiber to publish a result. A fixed sleep races the
// fiber under load; polling with a deadline still reports a missing wakeup.
function waitFor(pred, message) {
    var limit = 2000;
    var deadline = Date.now() + limit;

    while (!pred()) {
        if (Date.now() > deadline)
            assert.ok(pred(), message + ' within ' + limit + 'ms');
        coroutine.sleep(10);
    }
}

function test_net(eng, use_uv) {
    var now_port = use_uv ? 9080 : 8080;

    function getPort() {
        return now_port++ + base_port;
    }

    describe("net " + eng, () => {
        before(() => {
            net.use_uv_socket = use_uv;
        })

        after(() => {
            test_util.cleanup();
            net.use_uv_socket = false;
        });

        it("backend", () => {
            assert.equal(net.backend(), backend);
        });

        it("info", () => {
            // the legacy alias returns the same dictionary os.networkInterfaces
            // builds, record for record and in the same order
            assert.deepEqual(net.info(), os.networkInterfaces());
        });

        describe("echo server", () => {
            var s, _port;

            function connect(c) {
                console.log(c.remoteAddress, c.remotePort, "->",
                    c.localAddress, c.localPort);
                try {
                    var b;

                    while (b = c.recv())
                        c.send(b);
                } finally {
                    c.close();
                }
            }

            function accept(s) {
                try {
                    while (1)
                        coroutine.start(connect, s.accept());
                } catch (e) { }
            }

            before(() => {
                s = new net.Socket(net_config.family);
                test_util.push(s);

                _port = getPort();

                s.bind(_port);
                s.listen();
                assert.equal(s.localPort, _port);
                coroutine.start(accept, s);
            });

            it("unconnected socket keeps getpeername syscall", () => {
                var s1 = new net.Socket(net_config.family);

                try {
                    assert.throws(() => s1.remoteAddress, (err) => {
                        assert.ok(err instanceof Error);
                        assert.equal(err.syscall, 'getpeername');
                        return true;
                    });
                } finally {
                    s1.close();
                }
            });

            it("unbound socket keeps the backend-specific getsockname shape", () => {
                var s1 = new net.Socket(net_config.family);

                try {
                    if (use_uv) {
                        assert.throws(() => s1.localAddress, (err) => {
                            assert.ok(err instanceof Error);
                            assert.equal(err.syscall, 'getsockname');
                            assert.equal(err.code, 'EBADF');
                            return true;
                        });
                    } else if (isWin32) {
                        // the native Windows socket reports an unbound
                        // socket as an invalid argument, not as the wildcard
                        assert.throws(() => s1.localAddress, (err) => {
                            assert.ok(err instanceof Error);
                            assert.equal(err.syscall, 'getsockname');
                            assert.equal(err.code, 'EINVAL');
                            return true;
                        });
                    } else {
                        assert.ok(s1.localAddress === '::' || s1.localAddress === '0.0.0.0');
                        assert.equal(s1.localPort, 0);
                    }
                } finally {
                    s1.close();
                }
            });

            it("socket.connect(port, address)", () => {
                var s1 = new net.Socket(net_config.family);
                s1.connect(_port, net_config.address);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("net.connect(url)", () => {
                var s1 = net.connect('tcp://' + net_config.host + ':' + (_port));
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                assert.equal(s1.remotePort, _port);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("socket.connect({ host, port })", () => {
                var s1 = new net.Socket(net_config.family);
                s1.connect({ host: net_config.address, port: _port });
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                assert.equal(s1.remotePort, _port);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("net.connect(port, host)", () => {
                var s1 = net.connect(_port, net_config.address);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                assert.equal(s1.remotePort, _port);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("net.connect({ host, port })", () => {
                var s1 = net.connect({ host: net_config.address, port: _port });
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                assert.equal(s1.remotePort, _port);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("socket.connect(options) names the invalid field", () => {
                var s1 = new net.Socket(net_config.family);
                assert.throws(() => s1.connect({ host: net_config.address, port: 'not-a-port' }),
                    /"port" argument must be of type number/);
            });

            it("net.connect(options) names the invalid field", () => {
                assert.throws(() => net.connect({ port: 'not-a-port' }),
                    /"port" argument must be of type number/);
            });

            it("net.connect(options, connectListener) names the invalid field", () => {
                assert.throws(() => net.connect({ port: 'not-a-port' }, () => {}),
                    /"port" argument must be of type number/);
            });

            it("async connect with events", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;
                var receivedData = null;

                var s1 = new net.Socket(net_config.family);
                s1.on('connect', function () {
                    console.log(this.remoteAddress, this.remotePort, "<-",
                        this.localAddress, this.localPort);
                    connected = true;
                    this.send(new Buffer("GET / HTTP/1.0"));
                });
                s1.on('data', function (data) {
                    receivedData = data.toString();
                    connectEvent.set();
                });
                s1.on('error', function (err) {
                    console.log('error:', err);
                    connectEvent.set();
                });

                s1.connect(_port, net_config.address);
                console.log('connecting...');

                connectEvent.wait();
                assert.ok(connected);
                assert.equal(receivedData, "GET / HTTP/1.0");
                s1.close();
            });

            it("on data after connect success", () => {
                var dataEvent = new coroutine.Event();
                var receivedData = null;

                var s1 = new net.Socket(net_config.family);
                s1.connect(_port, net_config.address);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);

                // Register on data after connect success
                s1.on('data', function (data) {
                    receivedData = data.toString();
                    dataEvent.set();
                });

                s1.send(new Buffer("GET / HTTP/1.0"));

                dataEvent.wait();
                assert.equal(receivedData, "GET / HTTP/1.0");
                s1.close();
            });

            it("socket.connect(port, host, connectListener)", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;

                var s1 = new net.Socket(net_config.family);
                s1.connect(_port, net_config.address, function () {
                    connected = true;
                    connectEvent.set();
                });

                connectEvent.wait();
                assert.ok(connected);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("socket.connect(port, host, timeout, connectListener)", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;

                var s1 = new net.Socket(net_config.family);
                s1.connect(_port, net_config.address, 5000, function () {
                    connected = true;
                    connectEvent.set();
                });

                connectEvent.wait();
                assert.ok(connected);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("socket.connect(options, connectListener)", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;

                var s1 = new net.Socket(net_config.family);
                s1.connect({ host: net_config.address, port: _port }, function () {
                    connected = true;
                    connectEvent.set();
                });

                connectEvent.wait();
                assert.ok(connected);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("net.connect(port, host, connectListener)", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;
                var s1;

                s1 = net.connect(_port, net_config.address, function () {
                    connected = true;
                    connectEvent.set();
                });

                connectEvent.wait();
                assert.ok(connected);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("net.connect(port, host, timeout, connectListener)", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;
                var s1;

                s1 = net.connect(_port, net_config.address, 5000, function () {
                    connected = true;
                    connectEvent.set();
                });

                connectEvent.wait();
                assert.ok(connected);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("net.connect(options, connectListener)", () => {
                var connectEvent = new coroutine.Event();
                var connected = false;
                var s1;

                s1 = net.connect({ host: net_config.address, port: _port }, function () {
                    connected = true;
                    connectEvent.set();
                });

                connectEvent.wait();
                assert.ok(connected);
                console.log(s1.remoteAddress, s1.remotePort, "<-",
                    s1.localAddress, s1.localPort);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            // Process-wide live object count, read once the previous case has
            // finished its teardown: a socket from the case above may still be
            // completing its close on the event loop, which would move the
            // baseline instead of leaking anything here.
            function settledSocketCount() {
                var last = -1;
                var same = 0;

                // Let the previous case's server/client teardown fibers finish
                // before sampling, then wait for the live count to stay equal
                // across several GC passes: a wrapper from an earlier case may
                // need more than one pass to be swept and would otherwise be
                // taken as the baseline for this one.
                coroutine.sleep(20);

                for (var i = 0; i < 20; i++) {
                    test_util.gc();
                    var n = test_util.countObject('Socket');
                    if (n === last) {
                        if (++same >= 2)
                            return n;
                    } else {
                        last = n;
                        same = 0;
                    }
                    coroutine.sleep(10);
                }

                return last;
            }

            it("async connect error when connection refused", () => {
                var socketCount = settledSocketCount();

                var errorEvent = new coroutine.Event();
                var errorReceived = null;

                // Use a port that is not listening
                var unusedPort = 59999;

                var s1 = new net.Socket(net_config.family);
                s1.on('connect', function () {
                    errorEvent.set();
                });
                s1.on('data', function (data) {
                    errorEvent.set();
                });
                s1.on('error', function (err) {
                    errorReceived = err;
                    errorEvent.set();
                });

                s1.connect(unusedPort, net_config.address);

                try {
                    errorEvent.wait();
                    assert.ok(errorReceived !== null);
                    // the Windows uv socket reports the refusal without the
                    // syscall summary the other backends carry
                    if (!(isWin32 && use_uv)) {
                        assert.equal(errorReceived.syscall, 'connect');
                        assert.equal(errorReceived.args.host, net_config.address);
                        assert.equal(errorReceived.args.port, String(unusedPort));
                    }
                } finally {
                    // Release before the leak assertion: a failing assert above
                    // must not leak the socket into the next case.
                    s1 = null;
                    errorReceived = null;
                }

                // Verify socket is released after error
                test_util.gc();
                assert.equal(socketCount, test_util.countObject('Socket'));
            });

            it("no leak when on data but no connect", () => {
                test_util.gc();
                var socketCount = test_util.countObject('Socket');

                var s1 = new net.Socket(net_config.family);
                s1.on('data', function (data) { });

                s1 = null;
                test_util.gc();
                assert.equal(socketCount, test_util.countObject('Socket'));
            });

            it("no leak when just create socket", () => {
                test_util.gc();
                var socketCount = test_util.countObject('Socket');

                var s1 = new net.Socket(net_config.family);

                s1 = null;
                test_util.gc();
                assert.equal(socketCount, test_util.countObject('Socket'));
            });

            it("socket.isAlive", () => {
                var closeEvent = new coroutine.Event();
                var dataEvent = new coroutine.Event();
                var peer;

                var srv = new net.Socket(net_config.family);
                test_util.push(srv);

                var port = getPort();
                srv.bind(port);
                srv.listen();

                coroutine.start(() => {
                    peer = srv.accept();
                    peer.send('alive-data');
                    dataEvent.set();
                    closeEvent.wait();
                    peer.close();
                });

                var client = new net.Socket(net_config.family);
                assert.equal(client.isAlive(), false);

                client.connect(port, net_config.address);
                assert.equal(client.isAlive(), true);

                dataEvent.wait();
                assert.equal(client.isAlive(), true);
                assert.equal(client.recv().toString(), 'alive-data');

                closeEvent.set();
                assert.ok(test_util.waitUntil(() => !client.isAlive(), 1000));
                assert.equal(client.isAlive(), false);

                client.close();
                assert.ok(test_util.waitUntil(() => !client.isAlive(), 1000));
                assert.equal(client.isAlive(), false);
            });
        });

        it("write and send return value validation", () => {
            function connect(c) {
                try {
                    var receivedData = '';
                    var b;

                    while (b = c.recv()) {
                        receivedData += b.toString();
                        c.send(b);
                    }
                } finally {
                    c.close();
                }
            }

            function accept(s) {
                try {
                    while (1)
                        coroutine.start(connect, s.accept());
                } catch (e) { }
            }

            var s = new net.Socket(net_config.family);
            test_util.push(s);

            var _port = getPort();

            s.bind(_port);
            s.listen();
            coroutine.start(accept, s);

            // Test write return value with string
            var s1 = new net.Socket(net_config.family);
            s1.connect(_port, net_config.address);

            var testData = 'Hello Network World!';
            var bytesWritten = s1.write(testData);
            assert.equal(bytesWritten, true);

            // Test write return value with Buffer
            var testBuffer = new Buffer('Network Buffer Data');
            bytesWritten = s1.write(testBuffer);
            assert.equal(bytesWritten, true);

            // Test write return value with empty string
            bytesWritten = s1.write('');
            assert.equal(bytesWritten, true);

            // Test send return value with string
            var sendData = 'Send Test Data';
            var bytesSent = s1.send(sendData);
            assert.equal(bytesSent, sendData.length);

            // Test send return value with Buffer
            var sendBuffer = new Buffer('Send Buffer Data');
            bytesSent = s1.send(sendBuffer);
            assert.equal(bytesSent, sendBuffer.length);

            // Test send return value with empty Buffer
            var emptyBuffer = new Buffer('');
            bytesSent = s1.send(emptyBuffer);
            assert.equal(bytesSent, 0);

            // Verify all data was transmitted correctly
            var expectedResponse = testData + testBuffer.toString() + sendData + sendBuffer.toString();
            var response = '';
            var chunk;
            while (chunk = s1.recv()) {
                response += chunk.toString();
                if (response.length >= expectedResponse.length) break;
            }
            assert.equal(response, expectedResponse);

            s1.close();
        });

        var str = "0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789";

        for (var i = 0; i < 8; i++)
            str = str + str;

        it("multi chunk read", () => {
            function accept1(s) {
                try {
                    while (true) {
                        var c = s.accept();
                        c.write(str);
                        c.close();
                    }
                } catch (e) { }
            }

            var _port = getPort();

            var s1 = new net.Socket(net_config.family);
            test_util.push(s1);

            s1.bind(_port);
            s1.listen();
            coroutine.start(accept1, s1);

            var c1 = new net.Socket();
            c1.connect(_port, '127.0.0.1');
            var data = c1.read(5000);
            assert.equal(data.length, 5000);
            assert.equal(data.toString(), str.substr(0, 5000));
        });

        it("multi read", () => {
            function accept1(s) {
                try {
                    while (true) {
                        var c = s.accept();
                        c.write(str);
                        c.close();
                    }
                } catch (e) { }
            }

            var _port = getPort();

            var s1 = new net.Socket(net_config.family);
            test_util.push(s1);

            s1.bind(_port);
            s1.listen();
            coroutine.start(accept1, s1);

            var c1 = new net.Socket();
            c1.connect(_port, '127.0.0.1');

            const cnt = 5;
            for (var i = 0; i < cnt; i++) {
                var data = c1.read(5000);
                assert.equal(data.length, 5000);
                assert.equal(data.toString(), str.substr(5000 * i, 5000));
            }
        });

        it("parallel read", () => {
            var ev0 = new coroutine.Event();

            function accept1(s) {
                try {
                    while (true) {
                        var c = s.accept();

                        ev0.wait();
                        c.write(str);

                        c.close();
                    }
                } catch (e) { }
            }

            var _port = getPort();

            var s1 = new net.Socket(net_config.family);
            test_util.push(s1);

            s1.bind(_port);
            s1.listen();
            coroutine.start(accept1, s1);

            var c1 = new net.Socket();
            c1.connect(_port, '127.0.0.1');

            const cnt = 5;
            var evs = [];
            var datas = [];

            function start_job(n) {
                evs[n] = new coroutine.Event();
                c1.read(5000, (err, data) => {
                    datas[n] = data;
                    evs[n].set();
                });
            }

            for (var i = 0; i < cnt; i++)
                start_job(i);

            ev0.set();

            for (var i = 0; i < cnt; i++) {
                evs[i].wait();
                assert.equal(datas[i].length, 5000);
                assert.equal(datas[i].toString(), str.substr(5000 * i, 5000));
            }
        });

        it("copyTo", () => {
            function accept1(s) {
                try {
                    while (true) {
                        var c = s.accept();

                        // Use MemoryStream instead of file
                        var f = new io.MemoryStream();
                        f.write(str);
                        f.rewind();
                        assert.equal(f.copyTo(c), str.length);
                        f.close();
                        c.close();
                    }
                } catch (e) { }
            }

            var _port = getPort();

            var s1 = new net.Socket(net_config.family);
            test_util.push(s1);

            s1.bind(_port);
            s1.listen();
            coroutine.start(accept1, s1);

            function t_conn() {
                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Use MemoryStream instead of file
                var f1 = new io.MemoryStream();
                assert.equal(c1.copyTo(f1), str.length);
                c1.close();

                f1.rewind();
                assert.equal(str, f1.readAll().toString());
                f1.close();
            }

            for (var i = 0; i < 100; i++)
                t_conn();

            for (var i = 0; i < 10; i++)
                str = str + str;

            t_conn();

            str = undefined;
        });

        it("read & recv", () => {
            function accept2(s) {
                try {
                    while (true) {
                        var c = s.accept();

                        c.write('a');
                        coroutine.sleep(100);
                        c.write('a');
                        coroutine.sleep(100);
                        c.write('b');
                        coroutine.sleep(100);
                        c.write('c');
                        coroutine.sleep(100);
                        c.write('d');
                        coroutine.sleep(100);

                        c.close();
                    }
                } catch (e) { }
            }

            var s2 = new net.Socket(net_config.family);
            test_util.push(s2);

            var _port = getPort();

            s2.bind(_port);
            s2.listen();
            coroutine.start(accept2, s2);

            var c1 = new net.Socket();
            c1.connect(_port, '127.0.0.1');
            assert.equal('a', c1.recv(100));
            assert.equal('ab', c1.read(2));
            assert.equal('c', c1.read(1));
            assert.equal('d', c1.read(3));
            assert.equal(null, c1.read(3));
            assert.equal(null, c1.read(3));
        });

        it("data event", () => {
            var receivedAll = new coroutine.Event();

            function accept3(s) {
                try {
                    while (true) {
                        var c = s.accept();

                        // Send HTTP response data
                        c.write('HTTP/1.1 200 OK\r\n');
                        c.write('Content-Type: text/plain\r\n');
                        c.write('Content-Length: 13\r\n');
                        c.write('\r\n');
                        c.write('Hello, World!');

                        // Wait until the client observed the last chunk before
                        // closing, so close cannot race the pending write.
                        receivedAll.wait();
                        c.close();
                    }
                } catch (e) { }
            }

            var s3 = new net.Socket(net_config.family);
            test_util.push(s3);

            var _port = getPort();

            s3.bind(_port);
            s3.listen();
            coroutine.start(accept3, s3);

            var c1 = new net.Socket();
            c1.connect(_port, '127.0.0.1');

            var receivedData = [];
            var dataEvent = new coroutine.Event();
            var closeEvent = new coroutine.Event();

            // Register data event handler
            c1.on('data', (data) => {
                receivedData.push(data.toString());
                if (receivedData.join('').includes('Hello, World!'))
                    receivedAll.set();
            });

            // Register close event handler  
            c1.on('close', () => {
                closeEvent.set();
            });

            // Send HTTP request
            c1.write('GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n');

            // Wait for connection to close
            closeEvent.wait();

            // Verify received data
            var fullResponse = receivedData.join('');
            assert.ok(fullResponse.includes('HTTP/1.1 200 OK'));
            assert.ok(fullResponse.includes('Content-Type: text/plain'));
            assert.ok(fullResponse.includes('Hello, World!'));
            assert.ok(receivedData.length > 0);
        });

        it("data event with net.connect", () => {
            var p = getPort();
            var svr = net.createServer((conn) => {
                conn.write('HTTP/1.1 200 OK\r\n');
                conn.write('Content-Type: text/plain\r\n');
                conn.write('\r\n');
                conn.write('Hello from connect!');
                conn.close();
            });
            svr.listen(p);
            test_util.push(svr.socket);

            var receivedData = [];
            var closeEvent = new coroutine.Event();
            var timedOut = false;

            var c1 = net.connect(p, '127.0.0.1');

            c1.on('data', (data) => {
                receivedData.push(data.toString());
            });

            c1.on('close', () => {
                closeEvent.set();
            });

            setTimeout(() => {
                timedOut = true;
                closeEvent.set();
            }, 5000);

            closeEvent.wait();

            assert.equal(timedOut, false, "timed out waiting for data/close event");
            var fullResponse = receivedData.join('');
            assert.ok(fullResponse.includes('HTTP/1.1 200 OK'));
            assert.ok(fullResponse.includes('Content-Type: text/plain'));
            assert.ok(fullResponse.includes('Hello from connect!'));
            assert.ok(receivedData.length > 0);

            c1.close();
        });

        it("data event with net.connect and connectListener", () => {
            var p = getPort();
            var svr = net.createServer((conn) => {
                conn.write('HTTP/1.1 200 OK\r\n');
                conn.write('Content-Type: text/plain\r\n');
                conn.write('\r\n');
                conn.write('Hello from cb connect!');
                conn.close();
            });
            svr.listen(p);
            test_util.push(svr.socket);

            var receivedData = [];
            var closeEvent = new coroutine.Event();
            var timedOut = false;
            var connectFired = false;

            var c1 = net.connect(p, '127.0.0.1', () => {
                connectFired = true;
            });

            c1.on('data', (data) => {
                receivedData.push(data.toString());
            });

            c1.on('close', () => {
                closeEvent.set();
            });

            setTimeout(() => {
                timedOut = true;
                closeEvent.set();
            }, 5000);

            closeEvent.wait();

            assert.equal(timedOut, false, "timed out waiting for data/close event");
            assert.equal(connectFired, true, "connect callback should have fired");
            var fullResponse = receivedData.join('');
            assert.ok(fullResponse.includes('HTTP/1.1 200 OK'));
            assert.ok(fullResponse.includes('Content-Type: text/plain'));
            assert.ok(fullResponse.includes('Hello from cb connect!'));
            assert.ok(receivedData.length > 0);

            c1.close();
        });

        it("createConnection is the node alias of connect", () => {
            // The alias is declared in idl/net.idl (one overload per connect
            // form) and forwards to connect in C++, so every Node spelling has
            // to establish the connection and return the connected socket.
            var p = getPort();
            var svr = net.createServer((conn) => {
                conn.write('alias');
                conn.close();
            });
            svr.listen(p);
            test_util.push(svr.socket);

            var c1 = net.createConnection(p, '127.0.0.1');
            assert.equal(c1.recv(), 'alias');
            c1.close();

            var c2 = net.createConnection({ port: p, host: '127.0.0.1' });
            assert.equal(c2.recv(), 'alias');
            c2.close();

            // the Node options + connect-listener form returns the socket
            var optionsFired = false;
            var c2b = net.createConnection({ port: p, host: '127.0.0.1' }, () => {
                optionsFired = true;
            });
            assert.equal(c2b.recv(), 'alias');
            // 'connect' is delivered on the isolate job queue, so it can still
            // be pending when the blocking recv() returns the peer's data.
            waitFor(() => optionsFired, "the options connect listener should have fired");
            c2b.close();

            var c3 = net.createConnection('tcp://127.0.0.1:' + p);
            assert.equal(c3.recv(), 'alias');
            c3.close();

            var fired = false;
            var c4 = net.createConnection(p, '127.0.0.1', () => {
                fired = true;
            });
            assert.equal(c4.recv(), 'alias');
            waitFor(() => fired, "the connect listener should have fired");
            c4.close();

            var timed = false;
            var c5 = net.createConnection(p, '127.0.0.1', 5000, () => {
                timed = true;
            });
            assert.equal(c5.recv(), 'alias');
            waitFor(() => timed, "the connect listener with timeout should have fired");
            c5.close();

            // net.Server is the TcpServer class under the node spelling
            assert.equal(net.Server, net.TcpServer);
            var srv2 = new net.Server(0, (conn) => {
                conn.close();
            });
            test_util.push(srv2.socket);
            assert.ok(srv2 instanceof net.Server);
            srv2.stop();
        });

        describe("dns family selection", () => {
            function startServer() {
                var svr = new net.Socket(net_config.family);
                svr.bind(0);
                svr.listen();
                test_util.push(svr);

                coroutine.start(() => {
                    try {
                        while (true)
                            svr.accept().close();
                    } catch (e) {
                    }
                });

                return svr;
            }

            var family = net_config.family === net.AF_INET6 ? 6 : 4;
            var address = family === 6 ? '::1' : '127.0.0.1';
            var hostname = 'localhost';

            if (family === 6) {
                try {
                    if (net.resolve('ip6-localhost', net.AF_INET6) === '::1')
                        hostname = 'ip6-localhost';
                } catch (e) {
                }
            }

            it("family selects the socket family for a literal", () => {
                var svr = startServer();
                var port = svr.localPort;
                var c = net.connect({ host: address, port, family });
                assert.equal(c.family, net_config.family);
                assert.equal(c.remotePort, port);
                c.close();
                svr.close();
            });

            it("family 0 resolves a literal without a lookup", () => {
                var svr = startServer();
                var port = svr.localPort;
                var c = net.connect({ host: address, port });
                assert.equal(c.family, net_config.family);
                c.close();
                svr.close();
            });

            it("a family-neutral Socket selects the family at connect", () => {
                var svr = startServer();
                var port = svr.localPort;
                var s = new net.Socket(0);
                assert.equal(s.family, 0);
                s.connect({ host: address, port, family });
                assert.equal(s.family, net_config.family);
                s.close();
                svr.close();
            });

            it("family resolves a host name", () => {
                var svr = startServer();
                var port = svr.localPort;
                var c = net.connect({ host: hostname, port, family });
                assert.equal(c.family, net_config.family);
                c.close();
                svr.close();
            });

            it("family conflict is a getaddrinfo failure", () => {
                var other = family === 6 ? '127.0.0.1' : '::1';
                assert.throws(() => net.connect({ host: other, port: 1, family }), (err) => {
                    assert.equal(err.code, 'ENOTFOUND');
                    assert.equal(err.syscall, 'getaddrinfo');
                    assert.equal(err.hostname, other);
                    return true;
                });
            });

            it("rejects an unknown family and hints", () => {
                assert.throws(() => net.connect({ host: address, port: 1, family: 5 }),
                    { code: 'ERR_INVALID_ARG_VALUE' });
                // 1 << 20 is outside the accepted mask on every platform: the
                // accepted bits are the platform AI_* values (AI_ALL is 0x100
                // on Darwin, for example), so a hard coded small value is not
                // portable.
                assert.throws(() => net.connect({ host: address, port: 1, hints: 1 << 20 }),
                    { code: 'ERR_INVALID_ARG_VALUE' });
            });

            it("listener form honors the resolved family", () => {
                var svr = startServer();
                var port = svr.localPort;
                var ev = new coroutine.Event();
                var connected = false;

                var c = net.connect({ host: hostname, port, family }, () => {
                    connected = true;
                    c.close();
                    ev.set();
                });

                ev.wait();
                assert.ok(connected);
                svr.close();
            });

            it("net.resolve reports getaddrinfo instead of ETIME", () => {
                assert.throws(() => net.resolve('no-such-host.invalid', net.AF_INET), (err) => {
                    assert.equal(err.syscall, 'getaddrinfo');
                    assert.notEqual(err.code, 'ETIME');
                    return true;
                });
            });
        });

        describe("re-entrant", () => {

            it("accept", () => {
                var t = 0;

                function accept2(s, n) {
                    test_util.push(s.accept());
                    t = n;
                }

                var s2 = new net.Socket(net_config.family);
                test_util.push(s2);

                var _port = getPort();

                s2.bind(_port);
                s2.listen();

                coroutine.start(accept2, s2, 1);
                coroutine.start(accept2, s2, 2);

                assert.equal(t, 0);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');
                c1.close();
                waitFor(() => t === 1, 'first re-entrant accept did not complete');
                assert.equal(t, 1);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');
                c1.close();
                waitFor(() => t === 2, 'second re-entrant accept did not complete');
                assert.equal(t, 2);

            });

            it("recv", () => {
                var t = 0;
                var started = 0;

                function recv2(s, d, n) {
                    started++;
                    var d = s.recv();
                    if (d.toString() == d)
                        t = n;
                }

                function accept2(s) {
                    var c = s.accept();
                    coroutine.start(recv2, c, "1234", 1);
                    coroutine.start(recv2, c, "4567", 2);
                }

                var s2 = new net.Socket(net_config.family);
                test_util.push(s2);

                var _port = getPort();

                s2.bind(_port);
                s2.listen();

                coroutine.start(accept2, s2);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');
                waitFor(() => started === 2, 'both re-entrant reads did not start');

                c1.send('1234');
                waitFor(() => t === 1, 'first re-entrant recv did not complete');
                assert.equal(t, 1);

                c1.send('4567');
                waitFor(() => t === 2, 'second re-entrant recv did not complete');
                assert.equal(t, 2);
            });

            it("send", () => {

            });
        });

        describe("closed socket error shape (backend split)", () => {
            // The same close/read race ends in the fd check (ev backend,
            // EBADF) or in the socket state check (uv backend, CALL_E_CLOSED_SOCKET
            // -> EPERM). Both are measured to be deterministic per backend.
            function raceReadError(useUv) {
                // Measure a single backend, then restore the backend of the
                // enclosing pass: test_net() runs the whole suite twice (ev
                // and uv), so a leftover switch would leak into later tests.
                var prev = net.use_uv_socket;
                net.use_uv_socket = useUv;

                var port = getPort();
                var svr = new net.Socket();
                svr.bind(port, '127.0.0.1');
                svr.listen();

                var c = new net.Socket();
                // The close below lands a few milliseconds after the read is
                // posted and is what has to abort it; the timeout only keeps a
                // broken close from hanging the suite. Keep it far above the
                // close delay: with 50ms a loaded CI runner can deliver the
                // timeout first, which reports CALL_E_TIMEOUT (number 20021,
                // no code property) instead of the closed-socket error.
                c.timeout = 5000;
                c.connect(port, '127.0.0.1');

                coroutine.start(() => {
                    coroutine.sleep(5);
                    c.close();
                });

                var err = null;
                try {
                    c.read();
                } catch (e) {
                    err = e;
                }
                svr.close();
                net.use_uv_socket = prev;
                return err;
            }

            it("ev backend reports EBADF", () => {
                var err = raceReadError(false);
                assert.ok(err, 'should throw');
                // Windows has no POSIX errno: the native socket reports the
                // aborted connection instead
                assert.equal(err.code, isWin32 ? 'ECONNABORTED' : 'EBADF');
            });

            it("uv backend reports EPERM (closed socket)", () => {
                var err = raceReadError(true);
                assert.ok(err, 'should throw');
                // ... and the uv socket reports the cancelled operation
                assert.equal(err.code, isWin32 ? 'ECANCELED' : 'EPERM');
                if (!isWin32)
                    assert.equal(err.number, 1);
            });
        });

        describe("timeout", () => {
            it("basic timeout", () => {
                function accept4(s) {
                    try {
                        while (true) {
                            test_util.push(s.accept());
                        }
                    } catch (e) { }
                }

                var s2 = new net.Socket(net_config.family);
                test_util.push(s2);

                var _port = getPort();

                s2.bind(_port);
                s2.listen();
                coroutine.start(accept4, s2);

                var c1 = new net.Socket();

                test_util.gc();

                c1.connect(_port, '127.0.0.1');

                var t1 = new Date();
                c1.timeout = 300;
                assert.throws(() => {
                    c1.recv();
                }, { number: 20021 });

                var t2 = new Date();

                assert.greaterThan(t2 - t1, 250);
                assert.lessThan(t2 - t1, 1000);

                var c2 = new net.Socket();
                var t1 = new Date();
                assert.throws(() => {
                    // 192.0.2.1 is TEST-NET-1, guaranteed to be non-routable
                    c2.connect(80, '192.0.2.1', 300);
                }, (err) => {
                    // connect timeout; the uv backend implements it by closing
                    // the socket, which cancels the pending request inside
                    // libuv. The timeout path normalizes the resulting status
                    // to CALL_E_TIMEOUT so both backends report the timeout.
                    assert.equal(err.number, 20021);
                    return true;
                });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 100);
                assert.lessThan(t2 - t1, 1000);
            });

            it("socket remains open after recv timeout", () => {
                // Note: This test validates the new timeout behavior for ev/iocp backends
                // UVSocket has different timeout implementation
                if (use_uv) {
                    // Skip for UV backend - it has different timeout behavior
                    return;
                }

                function accept_keep_alive(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            // Keep connection open but don't send data
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();
                coroutine.start(accept_keep_alive, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');
                c1.timeout = 200;

                // First recv should timeout
                var t1 = new Date();
                assert.throws(() => {
                    c1.recv();
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 150);
                assert.lessThan(t2 - t1, 500);

                // Socket should still be open - verify by accessing properties
                assert.ok(c1.remoteAddress);
                assert.ok(c1.remotePort > 0);
                assert.ok(c1.localAddress);
                assert.ok(c1.localPort > 0);

                // Should be able to close manually
                c1.close();
            });

            it("socket can retry after timeout", () => {
                function accept_delayed(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            // Wait a bit then send data
                            coroutine.sleep(400);
                            c.send('delayed response');
                            c.close();
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();
                coroutine.start(accept_delayed, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // First recv with short timeout should timeout
                c1.timeout = 200;
                assert.throws(() => {
                    c1.recv();
                }, { number: 20021 });

                // Socket should still be connected
                assert.ok(c1.remotePort > 0);

                // Second recv with longer timeout should succeed
                c1.timeout = 500;
                var data = c1.recv();
                assert.equal(data.toString(), 'delayed response');

                c1.close();
            });

            it("multiple consecutive timeouts", () => {
                function accept_silent(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            // Never send data
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();
                coroutine.start(accept_silent, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');
                c1.timeout = 200;

                // Multiple timeouts should all work
                for (var i = 0; i < 3; i++) {
                    var t1 = new Date();
                    assert.throws(() => {
                        c1.recv();
                    }, { number: 20021 });
                    var t2 = new Date();
                    assert.greaterThan(t2 - t1, 150);
                    assert.lessThan(t2 - t1, 500);
                }

                // Socket should still be valid
                assert.ok(c1.remotePort > 0);
                c1.close();
            });

            it("concurrent reads with timeout", () => {
                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Wait for server to accept
                waitAccepted(() => serverConn, _port);

                var timeoutResult = null;
                var normalResult = null;

                // Start a read with short timeout
                coroutine.start(() => {
                    try {
                        c1.timeout = 200;
                        c1.recv();
                        timeoutResult = "success";
                    } catch (e) {
                        timeoutResult = e.number;
                    }
                });

                // Start a read without timeout (will wait in queue)
                coroutine.start(() => {
                    try {
                        c1.timeout = 0;  // No timeout
                        normalResult = c1.recv();
                    } catch (e) {
                        normalResult = e;
                    }
                });

                // Wait for first read to timeout
                waitFor(() => timeoutResult !== null, 'the first read did not time out');
                assert.equal(timeoutResult, 20021);  // CALL_E_TIMEOUT (absolute value)

                // Now send data - should be received by the second read
                serverConn.send(new Buffer("hello"));

                // Wait for second read to complete
                waitFor(() => normalResult !== null, 'the second read did not receive data');
                assert.ok(Buffer.isBuffer(normalResult));
                assert.equal(normalResult.toString(), "hello");

                c1.close();
            });

            it("queued read timeout should still trigger while waiting locker", () => {
                if (use_uv)
                    return;

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                var read1Err = null;
                var read2Err = null;
                var read2Data = null;
                var read1Started = false;
                var read1Done = new coroutine.Event();
                var read2Done = new coroutine.Event();

                coroutine.start(() => {
                    read1Started = true;
                    try {
                        c1.timeout = 120;
                        c1.recv();
                    } catch (e) {
                        read1Err = e.number;
                    } finally {
                        read1Done.set();
                    }
                });

                waitFor(() => read1Started, 'first read did not start');

                coroutine.start(() => {
                    try {
                        c1.timeout = 60;
                        read2Data = c1.recv();
                    } catch (e) {
                        read2Err = e.number;
                    } finally {
                        read2Done.set();
                    }
                });

                // The queued read must time out while the first read still
                // holds the lock, not after the late data arrives.
                assert.ok(test_util.waitUntil(() => read2Done.isSet(), 1000),
                    'queued read timeout did not fire while waiting for the locker');
                assert.equal(read2Err, 20021);
                assert.equal(read2Data, null);

                serverConn.send(new Buffer("late-data"));
                read1Done.wait();
                assert.equal(read1Err, 20021);

                c1.close();
            });

            it("queued write timeout should trigger while waiting locker", () => {
                if (use_uv)
                    return;

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                    // Don't read - let send buffer fill up
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                var write1Err = null;
                var write2Err = null;
                var write1Started = false;
                var write1Done = new coroutine.Event();
                var write2Done = new coroutine.Event();
                var largeData = new Buffer(2 * 1024 * 1024);

                // Fiber A: write large data repeatedly to fill send buffer
                coroutine.start(() => {
                    write1Started = true;
                    try {
                        c1.timeout = 500;
                        while (true)
                            c1.send(largeData);
                    } catch (e) {
                        write1Err = e.number;
                    } finally {
                        write1Done.set();
                    }
                });

                waitFor(() => write1Started, 'first write did not start');

                // Fiber B: write with short timeout, should queue behind A
                coroutine.start(() => {
                    try {
                        c1.timeout = 100;
                        c1.send(new Buffer("small"));
                    } catch (e) {
                        write2Err = e.number;
                    } finally {
                        write2Done.set();
                    }
                });

                // Write2 should timeout while queued behind write1
                write2Done.wait();
                assert.equal(write2Err, 20021);  // CALL_E_TIMEOUT

                write1Done.wait();
                assert.equal(write1Err, 20021);  // Write1 should also timeout

                c1.close();
            });

            it("connect timeout reports CALL_E_TIMEOUT", () => {
                // Use a non-routable IP for connect timeout
                var c1 = new net.Socket();

                var t1 = new Date();
                assert.throws(() => {
                    // 192.0.2.1 is TEST-NET-1, guaranteed to be non-routable
                    c1.connect(80, '192.0.2.1', 300);
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 250);
                assert.lessThan(t2 - t1, 1000);

                // Should be able to close manually
                c1.close();
            });

            it("timeout error contains proper message", () => {
                function accept_silent(s) {
                    try {
                        while (true) {
                            test_util.push(s.accept());
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();
                coroutine.start(accept_silent, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');
                c1.timeout = 200;

                var errorCaught = false;
                var errorMessage = '';

                try {
                    c1.recv();
                } catch (e) {
                    errorCaught = true;
                    errorMessage = e.message;
                }

                assert.ok(errorCaught);
                // Should contain timeout-related message
                assert.ok(errorMessage.includes('time') || errorMessage.includes('exceeded'));

                c1.close();
            });

            it("different operations can have different timeouts", () => {
                function accept_varied(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            // Delayed response
                            coroutine.sleep(300);
                            c.send('response');
                            c.close();
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();
                coroutine.start(accept_varied, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Short timeout should fail
                c1.timeout = 100;
                assert.throws(() => {
                    c1.recv();
                }, { number: 20021 });

                // Change timeout and try again
                c1.timeout = 500;
                var data = c1.recv();
                assert.equal(data.toString(), 'response');

                c1.close();
            });

            it("zero timeout means no timeout", () => {
                function accept_slow(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            coroutine.sleep(100);
                            c.send('data');
                            c.close();
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);

                var _port = getPort();

                svr.bind(_port);
                svr.listen();
                coroutine.start(accept_slow, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Zero timeout should wait indefinitely
                c1.timeout = 0;
                var data = c1.recv();
                assert.equal(data.toString(), 'data');

                c1.close();
            });

            it("write timeout", () => {
                // This test verifies write timeout works when socket blocks

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                    // Don't read anything - let send buffer fill up
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                // Set short timeout
                c1.timeout = 200;

                var writeResult = null;
                var largeData = new Buffer(16 * 1024 * 1024);  // 16MB to fill buffer

                // Try to write large data that should block and timeout
                try {
                    for (var i = 0; i < 10; i++) {
                        c1.send(largeData);
                    }
                    writeResult = "success";
                } catch (e) {
                    writeResult = e.number;
                }

                // Either timed out (20021) or completed successfully (large buffer)
                assert.ok(writeResult === 20021 || writeResult === "success",
                    "Expected timeout (20021) or success, got: " + writeResult);

                c1.close();
            });

            if (use_uv)
                describe('uv', () => {
                    it("uv: queued write must not complete before peer starts reading", () => {

                        var marker = "__UV_TIMEOUT_MARKER_A__" + Date.now();
                        var serverDone = new coroutine.Event();
                        var markerSeen = new coroutine.Event();

                        var svr = new net.Socket(net_config.family);
                        test_util.push(svr);
                        var _port = getPort();

                        svr.bind(_port);
                        svr.listen();

                        coroutine.start(() => {
                            try {
                                var c = svr.accept();
                                test_util.push(c);

                                // Keep peer write path blocked first, then start reading.
                                coroutine.sleep(180);

                                var markerBuf = Buffer.from(marker);
                                var prevTail = Buffer.alloc(0);
                                while (true) {
                                    var b = c.recv();
                                    if (!b)
                                        break;

                                    var combined = Buffer.concat([prevTail, b]);
                                    if (combined.indexOf(markerBuf) >= 0) {
                                        markerSeen.set();
                                        break;
                                    }
                                    prevTail = b.slice(-(markerBuf.length));
                                }
                            } catch (e) {
                            } finally {
                                serverDone.set();
                            }
                        });

                        var c1 = new net.Socket();
                        c1.connect(_port, '127.0.0.1');

                        var firstErr = null;
                        var firstDone = new coroutine.Event();
                        var secondErr = null;
                        var secondDone = new coroutine.Event();

                        var largeData = new Buffer(128 * 1024);
                        largeData.fill(0x58);

                        coroutine.start(() => {
                            try {
                                c1.timeout = 60;
                                // Keep writing until timeout so we reliably create blocked state.
                                while (true)
                                    c1.send(largeData);
                            } catch (e) {
                                firstErr = e.number;
                            } finally {
                                firstDone.set();
                            }
                        });

                        // Ensure the second write is queued behind the blocked write path.
                        coroutine.start(() => {
                            try {
                                c1.send(marker);
                            } catch (e) {
                                secondErr = e.number;
                            } finally {
                                secondDone.set();
                            }
                        });

                        firstDone.wait();
                        assert.equal(firstErr, 20021);

                        secondDone.wait();
                        assert.equal(secondErr, null);

                        // Ensure subsequent write can be observed by peer after head timeout.
                        markerSeen.wait();

                        c1.close();
                        serverDone.wait();
                    });

                    it("uv: write completion must match peer-visible delivery after timeout", () => {

                        var marker = "__UV_TIMEOUT_MARKER_B__" + Date.now();
                        var serverDone = new coroutine.Event();
                        var markerSeen = new coroutine.Event();
                        var serverMarkerFound = false;

                        var svr = new net.Socket(net_config.family);
                        test_util.push(svr);
                        var _port = getPort();

                        svr.bind(_port);
                        svr.listen();

                        coroutine.start(() => {
                            try {
                                var c = svr.accept();
                                test_util.push(c);

                                // Delay reading to trigger writer timeout first.
                                coroutine.sleep(180);

                                var markerBuf = Buffer.from(marker);
                                var prevTail = Buffer.alloc(0);
                                while (true) {
                                    var b = c.recv();
                                    if (!b)
                                        break;
                                    var combined = Buffer.concat([prevTail, b]);
                                    if (combined.indexOf(markerBuf) >= 0) {
                                        serverMarkerFound = true;
                                        markerSeen.set();
                                        break;
                                    }
                                    prevTail = b.slice(-(markerBuf.length));
                                }
                            } catch (e) {
                            } finally {
                                serverDone.set();
                            }
                        });

                        var c1 = new net.Socket();
                        c1.connect(_port, '127.0.0.1');

                        var write1Err = null;
                        var write1Done = new coroutine.Event();
                        var write2Err = null;
                        var write2Done = new coroutine.Event();
                        var largeData = new Buffer(128 * 1024);
                        largeData.fill(0x58);

                        coroutine.start(() => {
                            try {
                                c1.timeout = 60;
                                while (true)
                                    c1.send(largeData);
                            } catch (e) {
                                write1Err = e.number;
                            } finally {
                                write1Done.set();
                            }
                        });

                        coroutine.start(() => {
                            try {
                                c1.send(marker);
                            } catch (e) {
                                write2Err = e.number;
                            } finally {
                                write2Done.set();
                            }
                        });

                        write1Done.wait();
                        assert.equal(write1Err, 20021);

                        write2Done.wait();
                        assert.equal(write2Err, null);

                        markerSeen.wait();
                        c1.close();
                        serverDone.wait();

                        // If this fails while write2Err is null, completion was acknowledged
                        // without peer-observable delivery.
                        assert.ok(serverMarkerFound,
                            "marker write completed on client but was not observed by server");
                    });
                });
        });

        it("bind same port", () => {
            var _port = getPort();
            var svr = new net.TcpServer(_port, (c) => { });
            assert.throws(() => {
                new net.TcpServer(_port, (c) => { });
            }, { code: 'EADDRINUSE' });
            test_util.push(svr.socket);
        });

        it("listen same port keeps listen syscall", () => {
            var _port = getPort();
            var svr = new net.TcpServer((c) => { });
            svr.listen(_port);
            test_util.push(svr.socket);

            var svr2 = new net.TcpServer((c) => { });
            assert.throws(() => {
                svr2.listen(_port);
            }, { code: 'EADDRINUSE', syscall: 'listen' });
        });

        it("resolve invalid family keeps TypeError shape", () => {
            assert.throws(() => {
                net.resolve('localhost', 123);
            }, (err) => {
                assert.ok(err instanceof TypeError);
                assert.equal(err.message, 'resolve: invalid address family 123.');
                return true;
            });
        });

        it("connect unknown protocol keeps TypeError shape", () => {
            assert.throws(() => {
                net.connect('udp://127.0.0.1:80');
            }, (err) => {
                assert.ok(err instanceof TypeError);
                assert.equal(err.message, "connect: unknown protocol in url 'udp://127.0.0.1:80'.");
                return true;
            });
        });

        it("connect missing port keeps TypeError shape", () => {
            assert.throws(() => {
                net.connect('tcp://127.0.0.1');
            }, (err) => {
                assert.ok(err instanceof TypeError);
                assert.equal(err.message, "connect: missing port in url 'tcp://127.0.0.1'.");
                return true;
            });
        });

        describe("close Pending I/O", () => {
            function close_it(s) {
                coroutine.sleep(50);
                s.close();
            }

            it("close connect", () => {
                var c1 = new net.Socket();
                coroutine.start(close_it, c1);
                assert.throws(() => {
                    c1.connect(80, '12.0.0.1');
                }, (err) => { assert.ok(err.code === 'ECONNREFUSED' || err.code === 'ECANCELED', 'unexpected: ' + err); return true; });
            });

            it("close accept", () => {
                var c1 = new net.Socket();
                c1.bind(getPort());
                c1.listen();

                coroutine.start(close_it, c1);

                assert.throws(() => {
                    c1.accept();
                }, (err) => {
                    // close racing accept: the ev backend hits the closed fd
                    // (EBADF), the uv backend the closed socket state
                    // (CALL_E_CLOSED_SOCKET, number 20009). Both are
                    // deterministic per backend (measured); Windows reports
                    // the cancelled operation for its native socket.
                    if (use_uv) {
                        assert.equal(err.number, 20009);
                    } else if (isWin32) {
                        assert.equal(err.code, 'ECANCELED');
                    } else {
                        assert.equal(err.code, 'EBADF');
                        assert.equal(err.number, 9);
                    }
                    return true;
                });
            });

            it("close read", () => {
                // Create a temporary server to connect to
                var svr = new net.Socket(net_config.family);
                var svrPort = getPort();
                svr.bind(svrPort, '127.0.0.1');
                svr.listen();
                test_util.push(svr);

                var c1 = new net.Socket();
                c1.connect(svrPort, '127.0.0.1');
                console.log(c1.remoteAddress, c1.remotePort, "->",
                    c1.localAddress, c1.localPort);
                coroutine.start(close_it, c1);
                assert.throws(() => {
                    c1.read();
                }, (err) => {
                    // close racing read: the ev backend reads a closed fd
                    // (EBADF), the uv backend sees a closing handle (EPERM).
                    // Both are deterministic per backend (measured); Windows
                    // reports the aborted connection for its native socket
                    // and the cancelled operation for the uv one.
                    if (use_uv) {
                        if (isWin32) {
                            assert.equal(err.code, 'ECANCELED');
                        } else {
                            assert.equal(err.code, 'EPERM');
                            assert.equal(err.number, 1);
                        }
                    } else if (isWin32) {
                        assert.equal(err.code, 'ECONNABORTED');
                    } else {
                        assert.equal(err.code, 'EBADF');
                        assert.equal(err.number, 9);
                    }
                    return true;
                });
            });
        });

        describe("abort", () => {
            it("abort read", () => {
                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Wait for server to accept
                waitAccepted(() => serverConn, _port);

                var readResult = null;
                var readStarted = false;

                // Start a read that will be aborted
                coroutine.start(() => {
                    readStarted = true;
                    try {
                        c1.recv();
                        readResult = "success";
                    } catch (e) {
                        readResult = e.number;
                    }
                });

                waitFor(() => readStarted, 'read did not start');

                // Abort pending operations
                c1.abort();

                // Wait for the read to complete
                waitFor(() => readResult !== null, 'aborted read did not complete');
                assert.equal(readResult, 20022);  // CALL_E_ABORT (absolute value)

                // Socket should still be valid
                assert.ok(c1.remotePort > 0);

                c1.close();
            });

            it("read after abort", () => {
                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                var readResult = null;
                var readStarted = false;

                // Start a read that will be aborted
                coroutine.start(() => {
                    readStarted = true;
                    try {
                        c1.recv();
                    } catch (e) {
                        readResult = e.number;
                    }
                });

                waitFor(() => readStarted, 'read did not start');

                c1.abort();
                waitFor(() => readResult !== null, 'aborted read did not complete');
                assert.equal(readResult, 20022);  // CALL_E_ABORT

                // Should be able to read again after abort
                coroutine.start(() => {
                    serverConn.send(new Buffer("hello"));
                });

                var data = c1.recv();
                assert.equal(data.toString(), "hello");

                c1.close();
            });

            it("abort multiple concurrent reads", () => {
                // ev mode only supports one recv at a time, skip this test
                if (!use_uv) return;

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                var results = [];
                var started = 0;

                // Start multiple reads
                for (var i = 0; i < 3; i++) {
                    coroutine.start(() => {
                        started++;
                        try {
                            c1.recv();
                            results.push("success");
                        } catch (e) {
                            results.push(e.number);
                        }
                    });
                }

                waitFor(() => started === 3, 'concurrent reads did not start');

                // Abort all pending reads
                c1.abort();

                waitFor(() => results.length === 3, 'aborted reads did not all complete');

                // All reads should be aborted
                assert.equal(results.length, 3);
                for (var i = 0; i < results.length; i++) {
                    assert.equal(results[i], 20022);  // CALL_E_ABORT
                }

                c1.close();
            });

            it("write abort", () => {
                // This test verifies write abort works when write is blocked

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                    // Don't read - let buffer fill up
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                c1.timeout = 0;  // No timeout

                var writeResult = null;
                var writeStarted = false;
                var largeData = new Buffer(16 * 1024 * 1024);  // 16MB to fill buffer

                // Start a write that should block
                coroutine.start(() => {
                    writeStarted = true;
                    try {
                        // Keep writing until blocked
                        for (var i = 0; i < 10; i++) {
                            c1.send(largeData);
                        }
                        writeResult = "success";
                    } catch (e) {
                        writeResult = e.number;
                    }
                });

                waitFor(() => writeStarted, 'write did not start');

                // Abort pending operations
                c1.abort();

                // Wait for the write to complete
                waitFor(() => writeResult !== null, 'aborted write did not complete');

                // Either aborted (20022) or completed successfully
                assert.ok(writeResult === 20022 || writeResult === "success",
                    "Expected abort (20022) or success, got: " + writeResult);

                c1.close();
            });

            it("abort concurrent read and write", () => {
                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();

                svr.bind(_port);
                svr.listen();

                var serverConn = null;
                coroutine.start(() => {
                    serverConn = svr.accept();
                    test_util.push(serverConn);
                    // Don't read or write - let operations block
                });

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                waitAccepted(() => serverConn, _port);

                c1.timeout = 0;  // No timeout

                var readResult = null;
                var writeResult = null;
                var readStarted = false;
                var writeStarted = false;
                var largeData = new Buffer(16 * 1024 * 1024);  // 16MB

                // Start a read that will block
                coroutine.start(() => {
                    readStarted = true;
                    try {
                        c1.recv();
                        readResult = "success";
                    } catch (e) {
                        readResult = e.number;
                    }
                });

                // Start a write that will block
                coroutine.start(() => {
                    writeStarted = true;
                    try {
                        for (var i = 0; i < 10; i++) {
                            c1.send(largeData);
                        }
                        writeResult = "success";
                    } catch (e) {
                        writeResult = e.number;
                    }
                });

                waitFor(() => readStarted && writeStarted, 'read/write did not start');

                // Abort both pending operations
                c1.abort();

                // Wait for operations to complete
                waitFor(() => readResult !== null && writeResult !== null,
                    'aborted read/write did not complete');

                // Read should be aborted
                assert.equal(readResult, 20022, "Read should be aborted");

                // Write either aborted or completed
                assert.ok(writeResult === 20022 || writeResult === "success",
                    "Expected write abort (20022) or success, got: " + writeResult);

                // Socket should still be valid
                assert.ok(c1.remotePort > 0);

                c1.close();
            });
        });

        describe("socket reusability after timeout/abort", () => {
            it("socket remains usable after timeout", () => {
                function echo_server(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            var data = c.recv();
                            if (data)
                                c.send(data);
                            c.close();
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();
                svr.bind(_port);
                svr.listen();
                coroutine.start(echo_server, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // First operation: timeout
                c1.timeout = 100;
                assert.throws(() => {
                    c1.recv();
                }, { number: 20021 });

                // Socket should still be connected
                assert.ok(c1.remoteAddress);

                // Second operation: should work with longer timeout
                c1.timeout = 1000;
                c1.send('hello');
                var response = c1.recv();
                assert.equal(response.toString(), 'hello');

                c1.close();
            });

            it("socket remains usable after abort via close", () => {
                function delayed_echo(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            coroutine.sleep(200);
                            var data = c.recv();
                            if (data)
                                c.send(data);
                            c.close();
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();
                svr.bind(_port);
                svr.listen();
                coroutine.start(delayed_echo, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Start a read operation in background
                var readError = null;
                var readStarted = false;
                coroutine.start(() => {
                    readStarted = true;
                    try {
                        c1.recv();
                    } catch (e) {
                        readError = e;
                    }
                });

                waitFor(() => readStarted, 'read did not start');

                // Abort by closing (this will trigger abort internally)
                c1.close();

                waitFor(() => readError !== null, 'closing did not abort the pending read');
                assert.ok(readError);

                // Socket should be closed now
                assert.throws(() => {
                    c1.send('test');
                }, (err) => {
                    // send after close: complementary to the read race — the
                    // ev backend hits the closed socket state
                    // (CALL_E_CLOSED_SOCKET, number 20009), the uv backend
                    // the closed fd (EBADF). Both are deterministic per
                    // backend (measured); Windows reports the broken pipe
                    // for the uv socket.
                    if (use_uv) {
                        if (isWin32) {
                            assert.equal(err.code, 'EPIPE');
                        } else {
                            assert.equal(err.code, 'EBADF');
                            assert.equal(err.number, 9);
                        }
                    } else {
                        assert.equal(err.number, 20009);
                    }
                    return true;
                });
            });

            it("can perform multiple operations after timeout", () => {
                function slow_responder(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);

                            // First request - respond immediately
                            var data1 = c.recv();
                            if (data1)
                                c.send('fast: ' + data1.toString());

                            // Second request - respond immediately
                            var data2 = c.recv();
                            if (data2)
                                c.send('fast: ' + data2.toString());

                            c.close();
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();
                svr.bind(_port);
                svr.listen();
                coroutine.start(slow_responder, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Operation 1: timeout
                c1.timeout = 50;
                assert.throws(() => {
                    c1.recv();
                }, { number: 20021 });

                // Operation 2: successful with proper timeout
                c1.timeout = 1000;
                c1.send('req1');
                var resp1 = c1.recv();
                assert.equal(resp1.toString(), 'fast: req1');

                // Operation 3: another successful operation
                c1.send('req2');
                var resp2 = c1.recv();
                assert.equal(resp2.toString(), 'fast: req2');

                c1.close();
            });

            it("abort increments version and invalidates old operations", () => {
                function hanging_server(s) {
                    try {
                        while (true) {
                            var c = s.accept();
                            test_util.push(c);
                            // Keep connection open but don't respond
                            // Read will block until client closes
                            try {
                                c.recv();
                            } catch (e) {
                                // Client closed, cleanup and continue
                            }
                        }
                    } catch (e) { }
                }

                var svr = new net.Socket(net_config.family);
                test_util.push(svr);
                var _port = getPort();
                svr.bind(_port);
                svr.listen();
                coroutine.start(hanging_server, svr);

                var c1 = new net.Socket();
                c1.connect(_port, '127.0.0.1');

                // Start operation 1
                var error1 = null;
                var started = false;
                coroutine.start(() => {
                    started = true;
                    try {
                        c1.recv();
                    } catch (e) {
                        error1 = e;
                    }
                });

                waitFor(() => started, 'read did not start');

                // Close socket (triggers abort)
                c1.close();

                waitFor(() => error1 !== null, 'closing did not abort the pending read');

                // Operation should have been aborted
                assert.ok(error1);
            });
        });

        it("isIP", () => {
            assert.strictEqual(net.isIP('127.0.0.1'), 4);
            assert.strictEqual(net.isIP('x127.0.0.1'), 0);
            assert.strictEqual(net.isIP('example.com'), 0);
            assert.strictEqual(net.isIP('0000:0000:0000:0000:0000:0000:0000:0000'), 6);
            assert.strictEqual(net.isIP('0000:0000:0000:0000:0000:0000:0000:0000::0000'), 0);
            assert.strictEqual(net.isIP('1050:0:0:0:5:600:300c:326b'), 6);
            assert.strictEqual(net.isIP('2001:252:0:1::2008:6'), 6);
            assert.strictEqual(net.isIP('2001:dead:beef:1::2008:6'), 6);
            assert.strictEqual(net.isIP('2001::'), 6);
            assert.strictEqual(net.isIP('2001:dead::'), 6);
            assert.strictEqual(net.isIP('2001:dead:beef::'), 6);
            assert.strictEqual(net.isIP('2001:dead:beef:1::'), 6);
            assert.strictEqual(net.isIP('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'), 6);
            assert.strictEqual(net.isIP(':2001:252:0:1::2008:6:'), 0);
            assert.strictEqual(net.isIP(':2001:252:0:1::2008:6'), 0);
            assert.strictEqual(net.isIP('2001:252:0:1::2008:6:'), 0);
            assert.strictEqual(net.isIP('2001:252::1::2008:6'), 0);
            assert.strictEqual(net.isIP('::2001:252:1:2008:6'), 6);
            assert.strictEqual(net.isIP('::2001:252:1:1.1.1.1'), 6);
            assert.strictEqual(net.isIP('::2001:252:1:255.255.255.255'), 6);
            assert.strictEqual(net.isIP('::2001:252:1:255.255.255.255.76'), 0);
            assert.strictEqual(net.isIP('::anything'), 0);
            assert.strictEqual(net.isIP('::1'), 6);
            assert.strictEqual(net.isIP('::'), 6);
            assert.strictEqual(net.isIP('0000:0000:0000:0000:0000:0000:12345:0000'), 0);
            assert.strictEqual(net.isIP('0'), 0);
            assert.strictEqual(net.isIP(), 0);
            assert.strictEqual(net.isIP(''), 0);
            assert.strictEqual(net.isIP(null), 0);
            assert.strictEqual(net.isIP(123), 0);
            assert.strictEqual(net.isIP(true), 0);
            assert.strictEqual(net.isIP({}), 0);
            assert.strictEqual(net.isIP({
                toString: () => '::2001:252:1:255.255.255.255'
            }), 6);
            assert.strictEqual(net.isIP({
                toString: () => '127.0.0.1'
            }), 4);
            assert.strictEqual(net.isIP({
                toString: () => 'bla'
            }), 0);
        });

        it("isIPv4", () => {
            assert.strictEqual(net.isIPv4('127.0.0.1'), true);
            assert.strictEqual(net.isIPv4('example.com'), false);
            assert.strictEqual(net.isIPv4('2001:252:0:1::2008:6'), false);
            assert.strictEqual(net.isIPv4(), false);
            assert.strictEqual(net.isIPv4(''), false);
            assert.strictEqual(net.isIPv4(null), false);
            assert.strictEqual(net.isIPv4(123), false);
            assert.strictEqual(net.isIPv4(true), false);
            assert.strictEqual(net.isIPv4({}), false);
            assert.strictEqual(net.isIPv4({
                toString: () => '::2001:252:1:255.255.255.255'
            }), false);
            assert.strictEqual(net.isIPv4({
                toString: () => '127.0.0.1'
            }), true);
            assert.strictEqual(net.isIPv4({
                toString: () => 'bla'
            }), false);
        });

        it("isIPv6", () => {
            assert.strictEqual(net.isIPv6('127.0.0.1'), false);
            assert.strictEqual(net.isIPv6('example.com'), false);
            assert.strictEqual(net.isIPv6('2001:252:0:1::2008:6'), true);
            assert.strictEqual(net.isIPv6(), false);
            assert.strictEqual(net.isIPv6(''), false);
            assert.strictEqual(net.isIPv6(null), false);
            assert.strictEqual(net.isIPv6(123), false);
            assert.strictEqual(net.isIPv6(true), false);
            assert.strictEqual(net.isIPv6({}), false);
            assert.strictEqual(net.isIPv6({
                toString: () => '::2001:252:1:255.255.255.255'
            }), true);
            assert.strictEqual(net.isIPv6({
                toString: () => '127.0.0.1'
            }), false);
            assert.strictEqual(net.isIPv6({
                toString: () => 'bla'
            }), false);
        });

        it("Memory Leak detect", () => {
            var ss, no1;

            test_util.gc();
            no1 = test_util.countObject('Socket');

            ss = new net.TcpServer(getPort(), (c) => { });
            ss.start();
            ss.stop();
            ss = undefined;

            test_util.gc();
            assert.equal(no1, test_util.countObject('Socket'));

            (() => {
                var s = new net.TcpServer(getPort(), () => { });
            })();

            test_util.gc();
            assert.equal(no1, test_util.countObject('Socket'));
        });

        describe("unix socket", { skip: isAndroid }, () => {
            it("a blocking connect on a path delivers 'connect' once", () => {
                var s = new net.Socket(net.AF_UNIX);
                test_util.push(s);

                var _port = getPort();
                var p = process.platform === 'win32' ? "//./pipe/conn_" + _port : unixSocketDir() + '/conn_' + _port;

                del(p);
                s.bind(p);
                s.listen();

                coroutine.start(() => {
                    try {
                        while (1)
                            coroutine.start((c) => {
                                test_util.push(c);
                                try {
                                    while (c.recv())
                                        ;
                                } catch (e) { }
                            }, s.accept());
                    } catch (e) { }
                });

                var s1 = new net.Socket(net.AF_UNIX);
                test_util.push(s1);
                s1.connect(p);

                var count = 0;
                s1.on('connect', () => { count++; });

                assert.ok(test_util.waitUntil(() => count === 1, 3000),
                    "connect must be delivered for a unix path socket");
                coroutine.sleep(10);
                assert.equal(count, 1);
                s1.close();
            });

            it("echo", () => {
                function connect(c) {
                    try {
                        var b;

                        while (b = c.recv())
                            c.send(b);
                    } finally {
                        c.close();
                    }
                }

                function accept(s) {
                    try {
                        while (1)
                            coroutine.start(connect, s.accept());
                    } catch (e) { }
                }

                var s = new net.Socket(net.AF_UNIX);
                test_util.push(s);

                var _port = getPort();
                var _path = process.platform === 'win32' ? "//./pipe/port_" + _port : unixSocketDir() + '/port_' + _port;

                del(_path);
                s.bind(_path);
                s.listen();
                // Skip localAddress check if path is too long (Unix socket sun_path limit is 104 bytes)
                if (process.platform !== 'win32' && _path.length < 104)
                    assert.equal(s.localAddress, _path);
                coroutine.start(accept, s);

                function conn_socket() {
                    var s1 = new net.Socket(net.AF_UNIX);
                    s1.connect(_path);
                    s1.send(new Buffer("GET / HTTP/1.0"));
                    assert.equal("GET / HTTP/1.0", s1.recv());
                    s1.close();
                }

                function conn() {
                    var s1 = net.connect('unix:' + _path);
                    // Skip remoteAddress check if path is too long (Unix socket sun_path limit is 104 bytes)
                    if (process.platform !== 'win32' && _path.length < 104)
                        assert.equal(s1.remoteAddress, _path);
                    s1.send(new Buffer("GET / HTTP/1.0"));
                    assert.equal("GET / HTTP/1.0", s1.recv());
                    s1.close();
                }

                conn_socket();
                conn();

                assert.throws(() => {
                    var s1 = new net.Socket(net.AF_UNIX);
                    s1.connect(0, "999.999.999.999");
                }, { code: 'ENOENT', syscall: 'connect' });
            });

            it("Server", () => {
                var svr;

                var _port = getPort();
                var _path = process.platform === 'win32' ? "//./pipe/port_" + _port : unixSocketDir() + '/port_' + _port;

                del(_path);
                svr = new net.TcpServer(_path, (c) => {
                    try {
                        var b;

                        while (b = c.recv())
                            c.send(b);
                    } finally {
                        c.close();
                    }
                });
                test_util.push(svr.socket);
                svr.start();

                var s1 = net.connect('unix:' + _path);
                // Skip remoteAddress check if path is too long (Unix socket sun_path limit is 104 bytes)
                if (process.platform !== 'win32' && _path.length < 104)
                    assert.equal(s1.remoteAddress, _path);
                s1.send(new Buffer("GET / HTTP/1.0"));
                assert.equal("GET / HTTP/1.0", s1.recv());
                s1.close();
            });

            it("FIX: multi bind", () => {
                var _port = getPort();
                var _path = process.platform === 'win32' ? "//./pipe/port1_" + _port : unixSocketDir() + '/port1_' + _port;

                var s = new net.Socket(net.AF_UNIX);
                test_util.push(s);

                del(_path);
                s.bind(_path);

                var s1 = new net.Socket(net.AF_UNIX);
                assert.throws(() => {
                    s1.bind(_path);
                }, { code: 'EADDRINUSE' });
            });
        });

        if (global.full_test)
            describe("Smtp", () => {
                var s;

                it("new & connect", () => {
                    s = new net.Smtp();
                    s.connect("tcp://smtp.ym.163.com:25");
                    s.socket.close();
                });

                it("net.openSmtp", () => {
                    s = net.openSmtp("tcp://smtp.exmail.qq.com:25");
                });

                it("command", () => {
                    assert.equal(s.command("HELO", "baoz.me").substr(0, 4),
                        "250 ");

                    assert.throws(() => {
                        s.command("FUCK", "baoz.me");
                    });
                });

                it("hello", () => {
                    s.hello();
                });

                it("quit", () => {
                    s.quit();
                });
            });

        it("FIX: net.Smtp results in a segmentation fault", () => {
            new net.Smtp().socket;
        })

        // ─────────────────────────────────────────────────────────────────────
        // TcpServer EventEmitter events
        // ─────────────────────────────────────────────────────────────────────
        describe("TcpServer EventEmitter events", () => {
            var svr;

            afterEach(() => {
                if (svr) {
                    svr.stop();
                    svr = null;
                }
            });

            it("emits 'listening' after start()", () => {
                var fired = false;
                svr = new net.TcpServer(getPort(), (sock) => { sock.close(); });
                svr.on('listening', () => { fired = true; });
                svr.start();
                test_util.push(svr.socket);
                test_util.waitUntil(() => fired);
                assert.strictEqual(fired, true);
            });

            it("onlistening shorthand works", () => {
                var fired = false;
                svr = new net.TcpServer(getPort(), (sock) => { sock.close(); });
                svr.onlistening = () => { fired = true; };
                svr.start();
                test_util.push(svr.socket);
                test_util.waitUntil(() => fired);
                assert.strictEqual(fired, true);
            });

            it("emits 'connection' when a client connects", () => {
                var conns = 0;
                var p = getPort();
                svr = new net.TcpServer(p, (sock) => { sock.close(); });
                svr.on('connection', () => { conns++; });
                svr.start();
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                c.close();
                for (var i = 0; i < 10 && conns < 1; i++)
                    test_util.waitUntil(() => conns >= 1);
                assert.ok(conns >= 1);
            });

            it("emits 'close' after stop()", () => {
                var closed = false;
                svr = new net.TcpServer(getPort(), (sock) => { sock.close(); });
                svr.on('close', () => { closed = true; });
                svr.start();
                test_util.push(svr.socket);
                svr.stop();
                test_util.waitUntil(() => closed);
                svr = null;
                assert.strictEqual(closed, true);
            });
        });

        // TcpServer listen() mode — no-port constructor + listen()
        // ─────────────────────────────────────────────────────────
        describe("TcpServer listen() mode", () => {
            var svr;

            afterEach(() => {
                if (svr) {
                    svr.stop();
                    svr = null;
                }
            });

            it("listen(port) binds and starts the server", () => {
                var p = getPort();
                svr = new net.TcpServer((sock) => { sock.close(); });
                svr.listen(p);
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                c.close();
            });

            it("listen(port, addr) binds to specific address", () => {
                var p = getPort();
                svr = new net.TcpServer((sock) => { sock.close(); });
                svr.listen(p, '127.0.0.1');
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                c.close();
            });

            it("emits 'listening' event after listen()", () => {
                var fired = false;
                svr = new net.TcpServer((sock) => { sock.close(); });
                svr.on('listening', () => { fired = true; });
                svr.listen(getPort());
                test_util.push(svr.socket);
                test_util.waitUntil(() => fired);
                assert.strictEqual(fired, true);
            });

            it("double listen() throws ERR_SERVER_ALREADY_LISTEN", () => {
                var p = getPort();
                svr = new net.TcpServer((sock) => { sock.close(); });
                svr.listen(p);
                test_util.push(svr.socket);
                assert.throws(() => { svr.listen(getPort()); }, { code: 'ERR_SERVER_ALREADY_LISTEN' });
            });

            it("stop() with a parked accept is a close, not an error", () => {
                svr = new net.TcpServer((sock) => { sock.close(); });

                var errors = [];
                svr.on('error', (e) => errors.push(e));

                var closed = 0;
                svr.on('close', () => closed++);

                svr.listen(getPort());
                test_util.push(svr.socket);

                // The accept loop is parked here. Closing the listening socket
                // makes it fail, and the code differs per platform (Windows
                // reports WSAENOTSOCK, which has no fibjs error of its own).
                // That is the normal end of the loop: stop() already announced
                // the close, and emitting 'error' there turned a routine stop
                // into an unhandled error for every listener-less server.
                svr.stop();
                svr = null;

                test_util.waitUntil(() => closed > 0);
                assert.strictEqual(closed, 1);
                assert.deepStrictEqual(errors, []);
            });
        });

        describe("TcpServer Object options constructor", () => {
            var svr;

            afterEach(() => {
                if (svr) {
                    svr.stop();
                    svr = null;
                }
            });

            it("new TcpServer({port}, handler) binds immediately", () => {
                var p = getPort();
                svr = new net.TcpServer({ port: p }, (conn) => {
                    conn.write("opts-port");
                    conn.close();
                });
                svr.start();
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                assert.equal(c.read().toString(), "opts-port");
                c.close();
            });

            it("new TcpServer({address, port}, handler) binds to specific address", () => {
                var p = getPort();
                svr = new net.TcpServer({ address: net_config.address, port: p }, (conn) => {
                    conn.write("opts-addr-port");
                    conn.close();
                });
                svr.start();
                test_util.push(svr.socket);

                var s = new net.Socket(net_config.family);
                s.connect(p, net_config.address);
                assert.equal(s.read().toString(), "opts-addr-port");
                s.close();
            });

            it("new TcpServer({}, handler) defers — requires listen()", () => {
                var p = getPort();
                svr = new net.TcpServer({}, (conn) => {
                    conn.write("opts-deferred");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                assert.equal(c.read().toString(), "opts-deferred");
                c.close();
            });
        });

        describe("TcpServer address()", () => {
            var svr;

            afterEach(() => {
                if (svr) {
                    try {
                        svr.stop();
                    } catch (e) { }
                    svr = null;
                }
            });

            it("returns {address, family, port} after start()", () => {
                var p = getPort();
                svr = new net.TcpServer(p, (sock) => { sock.close(); });
                svr.start();
                test_util.push(svr.socket);

                var addr = svr.address();
                assert.strictEqual(typeof addr.address, 'string');
                assert.strictEqual(typeof addr.family, 'string');
                assert.strictEqual(typeof addr.port, 'number');
                assert.strictEqual(addr.port, p);
                assert.ok(addr.family === 'IPv4' || addr.family === 'IPv6');
            });

            it("returns correct port after listen(0)", () => {
                svr = new net.TcpServer((sock) => { sock.close(); });
                svr.listen(0);
                test_util.push(svr.socket);

                var addr = svr.address();
                assert.ok(addr.port > 0);
                assert.strictEqual(addr.family, 'IPv4');
            });

            it("returns bound address for 127.0.0.1", () => {
                var p = getPort();
                svr = new net.TcpServer('127.0.0.1', p, (sock) => { sock.close(); });
                svr.start();
                test_util.push(svr.socket);

                var addr = svr.address();
                assert.strictEqual(addr.address, '127.0.0.1');
                assert.strictEqual(addr.port, p);
                assert.strictEqual(addr.family, 'IPv4');
            });

            it("throws before socket is bound", () => {
                svr = new net.TcpServer((sock) => { sock.close(); });
                assert.throws(() => { svr.address(); }, { number: 20009 });
            });
        });

        describe("socket.connect options form", () => {
            // Regression: sock.connect({host, port}) after pre-registering on('connect')
            // must fire the 'data' event. Without startConnectEvent() being called in the
            // sync phase of the options overload, m_state never reaches 0 and the
            // AsyncStreamReader never starts — so 'data' silently drops.
            it("data event fires when connect({host, port}) is called after on('connect')", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.write("hello");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var received = null;
                var done = new coroutine.Event();
                var timedOut = false;

                var sock = new net.Socket();
                sock.on('connect', () => {
                    sock.on('data', (chunk) => {
                        received = chunk.toString();
                        done.set();
                    });
                    sock.resume();
                });
                sock.connect({ host: '127.0.0.1', port: p });

                setTimeout(() => {
                    timedOut = true;
                    done.set();
                }, 3000);

                done.wait();
                sock.close();

                assert.equal(timedOut, false, "timed out waiting for data event");
                assert.equal(received, "hello");
            });

            it("resume is idempotent while an async read is already in flight", () => {
                var p = getPort();
                var serverConn = null;
                var serverReady = new coroutine.Event();

                var svr = new net.Socket(net.AF_INET);
                svr.bind(p);
                svr.listen();
                test_util.push(svr);

                coroutine.start(() => {
                    try {
                        serverConn = svr.accept();
                        test_util.push(serverConn);
                        serverReady.set();
                    } catch (e) {
                    }
                });

                var received = [];
                var done = new coroutine.Event();
                var timedOut = false;

                var sock = new net.Socket();
                sock.on('data', (chunk) => {
                    received.push(chunk.toString());
                });
                sock.on('close', () => done.set());

                sock.connect({ host: '127.0.0.1', port: p });
                sock.resume();

                serverReady.wait();

                // The socket is already reading here. A second resume() must be a
                // no-op rather than being mis-consumed as a read completion.
                coroutine.sleep(10);
                sock.resume();

                serverConn.write("hello");
                serverConn.close();

                setTimeout(() => {
                    timedOut = true;
                    done.set();
                }, 3000);

                done.wait();
                sock.close();

                assert.equal(timedOut, false, "timed out waiting for close");
                assert.equal(received.join(''), 'hello');
            });
        });

        describe("stream writable/readable/_readableState", () => {
            it("new Socket has writable, readable, _readableState", () => {
                var sock = new net.Socket();
                assert.strictEqual(typeof sock.writable, 'boolean');
                assert.strictEqual(typeof sock.readable, 'boolean');
                assert.ok(sock._readableState);
                assert.strictEqual(sock._readableState.ended, false);
            });

            it("writable is true before close, false after close", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.write("hi");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var sock = new net.Socket();
                assert.strictEqual(sock.writable, true);

                var done = new coroutine.Event();
                sock.on('close', () => {
                    assert.strictEqual(sock.writable, false);
                    assert.strictEqual(sock._readableState.ended, true);
                    done.set();
                });
                sock.connect({ host: '127.0.0.1', port: p });
                sock.resume();

                done.wait();
            });
        });

        describe("socket.setTimeout", () => {
            it("setTimeout sets timeout and registers callback", () => {
                var sock = new net.Socket();
                var ret = sock.setTimeout(5000, () => { });
                assert.strictEqual(ret, sock);
                assert.strictEqual(sock.timeout, 5000);
            });

            it("setTimeout(0) clears timeout", () => {
                var sock = new net.Socket();
                sock.setTimeout(3000);
                assert.strictEqual(sock.timeout, 3000);
                sock.setTimeout(0);
                assert.strictEqual(sock.timeout, 0);
            });
        });

        describe("socket.destroy", () => {
            it("destroy closes the socket", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.write("hi");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var sock = new net.Socket();
                var closed = false;
                var done = new coroutine.Event();
                sock.on('close', () => {
                    closed = true;
                    done.set();
                });
                sock.connect({ host: '127.0.0.1', port: p });
                sock.destroy();

                done.wait();
                assert.strictEqual(closed, true);
            });

            it("destroy with error emits error event", () => {
                var sock = new net.Socket();
                var emittedErr = null;
                sock.on('error', (e) => { emittedErr = e; });
                sock.destroy(new Error('test error'));
                assert.ok(emittedErr);
                assert.strictEqual(emittedErr.message, 'test error');
            });

            it("multiple destroy() only emits close once", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.write("hi");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var sock = new net.Socket();
                var closeCount = 0;
                var done = new coroutine.Event();
                sock.on('close', () => {
                    closeCount++;
                    done.set();
                });
                sock.connect({ host: '127.0.0.1', port: p });
                sock.destroy();
                sock.destroy();
                sock.destroy();

                done.wait();
                coroutine.sleep(200);
                assert.strictEqual(closeCount, 1);
            });

            it("destroy(err) emits error then close", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.write("hi");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var sock = new net.Socket();
                var events = [];
                var done = new coroutine.Event();
                sock.on('error', () => { events.push('error'); });
                sock.on('close', () => {
                    events.push('close');
                    done.set();
                });
                sock.connect({ host: '127.0.0.1', port: p });
                sock.destroy(new Error('test'));

                done.wait();
                assert.deepStrictEqual(events, ['error', 'close']);
            });
        });

        describe("socket liveness", () => {
            function liveSocketCount() {
                return process.getActiveResourcesInfo().filter((n) => n === 'Socket').length;
            }

            function waitForLiveSockets(expected) {
                var deadline = Date.now() + 2000;
                while (liveSocketCount() !== expected && Date.now() < deadline)
                    coroutine.sleep(5);

                return liveSocketCount();
            }

            it("ref() takes a keepalive and close() releases it", () => {
                var before = liveSocketCount();

                // No transport needed: ref() is the only thing that can make an
                // idle socket a live resource.
                var sock = new net.Socket();
                assert.strictEqual(sock.ref(), sock, 'ref() returns the socket');
                assert.strictEqual(liveSocketCount(), before + 1);

                sock.close();
                assert.strictEqual(liveSocketCount(), before);

                // A closed socket has no handle left: neither a second close()
                // nor a later ref() may take the keepalive back.
                sock.close();
                sock.ref();
                assert.strictEqual(liveSocketCount(), before);
            });

            it("destroy() releases the keepalive a ref() asked for", () => {
                var before = liveSocketCount();

                var sock = new net.Socket();
                sock.ref();
                assert.strictEqual(liveSocketCount(), before + 1);

                sock.destroy();
                assert.strictEqual(waitForLiveSockets(before), before);
            });

            it("a failed connect releases the keepalive a ref() asked for", () => {
                var before = liveSocketCount();

                var sock = new net.Socket();
                sock.ref();
                assert.strictEqual(liveSocketCount(), before + 1);

                var err = null;
                try {
                    sock.connect({ host: '127.0.0.1', port: getPort() });
                } catch (e) {
                    err = e;
                }

                assert.ok(err, 'connecting to a closed port must fail');
                assert.strictEqual(waitForLiveSockets(before), before,
                    'a socket that never connected must not stay live');
            });

            it("unref() drops the liveness but the socket keeps working", () => {
                var p = getPort();
                // The listener fiber owns the accepted socket: it owns the
                // connection for as long as it runs, so echo from inside it.
                var svr = net.createServer((conn) => {
                    try {
                        conn.send(conn.recv());
                    } finally {
                        conn.close();
                    }
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var sock = new net.Socket();
                var last = null;
                sock.on('data', (data) => {
                    last = data.toString();
                });
                sock.connect({ host: '127.0.0.1', port: p });

                assert.strictEqual(sock.unref(), sock);
                sock.write('ping');

                var deadline = Date.now() + 2000;
                while (last === null && Date.now() < deadline)
                    coroutine.sleep(10);

                assert.strictEqual(last, 'ping',
                    'an unref()ed socket must still flow');
                sock.close();
            });
        });

        describe("stream close event", () => {
            it("EOF triggers end then close via autoDestroy", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.write("hi");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var events = [];
                var done = new coroutine.Event();
                var sock = new net.Socket();
                sock.on('data', () => { events.push('data'); });
                sock.on('end', () => { events.push('end'); });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('close', () => {
                    events.push('close');
                    done.set();
                });
                sock.connect({ host: '127.0.0.1', port: p });
                sock.resume();

                done.wait();
                assert.ok(events.indexOf('end') >= 0);
                assert.ok(events.indexOf('close') >= 0);
                assert.ok(events.indexOf('end') < events.indexOf('close'));
            });

            it("end() then EOF: finish before close", () => {
                var p = getPort();
                var svr = net.createServer((conn) => {
                    conn.on('data', () => { });
                    conn.on('end', () => { conn.close(); });
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var events = [];
                var done = new coroutine.Event();
                var sock = new net.Socket();
                sock.on('data', () => { events.push('data'); });
                sock.on('end', () => { events.push('end'); });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('close', () => {
                    events.push('close');
                    done.set();
                });
                sock.connect({ host: '127.0.0.1', port: p });
                sock.resume();
                sock.end();

                done.wait();
                assert.ok(events.indexOf('finish') >= 0);
                assert.ok(events.indexOf('close') >= 0);
                assert.ok(events.indexOf('finish') < events.indexOf('close'));
            });

            it("end() half-closes with an active reader: the peer sees the FIN", () => {
                var svr = new net.Socket(net_config.family);
                svr.bind(0);
                svr.listen();
                test_util.push(svr);
                var p = svr.localPort;

                var peerEof = false;
                coroutine.start(() => {
                    try {
                        var c = svr.accept();
                        test_util.push(c);
                        while (c.recv())
                            ;
                        peerEof = true;
                        c.close();
                    } catch (e) { }
                });

                var events = [];
                var sock = new net.Socket(net_config.family);
                test_util.push(sock);
                sock.on('data', () => { events.push('data'); });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('end', () => { events.push('end'); });
                sock.on('close', () => { events.push('close'); });
                sock.connect({ host: net_config.address, port: p });

                // the reader is active, so end() has to send the FIN itself
                sock.resume();
                sock.end();

                assert.ok(test_util.waitUntil(() => peerEof, 3000),
                    "the peer must receive the FIN that end() sends");
                assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000),
                    "the client must close after the peer's EOF");
                assert.ok(events.indexOf('finish') >= 0);
                assert.ok(events.indexOf('finish') < events.indexOf('close'));
            });

            it("end() twice emits finish and close exactly once", () => {
                var svr = new net.Socket(net_config.family);
                svr.bind(0);
                svr.listen();
                test_util.push(svr);

                coroutine.start(() => {
                    try {
                        var c = svr.accept();
                        test_util.push(c);
                        while (c.recv())
                            ;
                        c.close();
                    } catch (e) { }
                });

                var sock = net.connect(svr.localPort, net_config.address);
                test_util.push(sock);

                var events = [];
                sock.on('data', () => { });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('close', () => { events.push('close'); });

                sock.end();
                sock.end();

                assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000));
                coroutine.sleep(10);
                assert.equal(events.filter((e) => e === 'finish').length, 1);
                assert.equal(events.filter((e) => e === 'close').length, 1);
            });

            it("a terminal read error emits 'error' then 'close'", () => {
                // abort() fails the pending read with CALL_E_ABORT, which is
                // not one of the "the peer is gone" codes: the reader used to
                // emit 'error' and exit without ever closing the stream.
                var svr = new net.Socket(net_config.family);
                svr.bind(0);
                svr.listen();
                test_util.push(svr);

                coroutine.start(() => {
                    try {
                        var c = svr.accept();
                        test_util.push(c);
                        coroutine.sleep(500);
                    } catch (e) { }
                });

                var sock = net.connect(svr.localPort, net_config.address);
                test_util.push(sock);

                var events = [];
                var settled = false;
                sock.on('data', () => { });
                sock.on('error', (e) => { events.push('error'); });
                sock.on('close', (hadError) => {
                    events.push('close:' + hadError);
                    settled = true;
                });

                coroutine.start(() => {
                    coroutine.sleep(30);
                    try { sock.abort(); } catch (e) { }
                });

                assert.ok(test_util.waitUntil(() => settled, 3000),
                    'a terminal read error must still close the stream');
                coroutine.sleep(10);
                assert.deepStrictEqual(events, ['error', 'close:true'],
                    'the failure is one error followed by one close(hadError)');
            });

            it("a refused connect closes with hadError", () => {
                var events = [];
                var settled = false;

                var sock = net.connect(1, net_config.address, () => { });
                test_util.push(sock);

                sock.on('error', () => { events.push('error'); });
                sock.on('close', (hadError) => {
                    events.push('close:' + hadError);
                    settled = true;
                });

                assert.ok(test_util.waitUntil(() => settled, 3000));
                coroutine.sleep(10);
                assert.deepStrictEqual(events, ['error', 'close:true']);
            });

            it("end() after the peer's EOF does not emit a second finish", () => {
                var svr = new net.Socket(net_config.family);
                svr.bind(0);
                svr.listen();
                test_util.push(svr);

                coroutine.start(() => {
                    try {
                        var c = svr.accept();
                        test_util.push(c);
                        c.send('bye');
                        c.close();
                    } catch (e) { }
                });

                var sock = new net.Socket(net_config.family);
                test_util.push(sock);

                var events = [];
                sock.on('data', () => { });
                sock.on('end', () => { events.push('end'); sock.end(); });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('close', () => { events.push('close'); });

                sock.connect(svr.localPort, net_config.address);

                assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000));
                coroutine.sleep(10);
                assert.equal(events.filter((e) => e === 'finish').length, 1);
                assert.equal(events.filter((e) => e === 'close').length, 1);
            });

            it("end() keeps the read direction open (half-open)", () => {
                var releaseClose = new coroutine.Event();
                var srv = new net.Socket(net_config.family);
                srv.bind(0);
                srv.listen();
                test_util.push(srv);

                coroutine.start(() => {
                    try {
                        var c = srv.accept();
                        test_util.push(c);
                        // wait for the peer's FIN, then answer on the still
                        // open read direction of the peer
                        while (c.recv())
                            ;
                        c.send('late');
                        // Hold the peer open until the client verified that
                        // end() left the read direction open.
                        releaseClose.wait();
                    } catch (e) { }
                    try { c.close(); } catch (e) { }
                });

                var sock = net.connect(srv.localPort, net_config.address);
                test_util.push(sock);

                var events = [];
                sock.on('connect', () => { events.push('connect'); });
                sock.on('data', (d) => { events.push('data:' + d.toString()); });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('end', () => { events.push('end'); });
                sock.on('close', () => { events.push('close'); });

                sock.end();

                // the write side is done, but the peer can still send
                assert.ok(test_util.waitUntil(() => events.indexOf('data:late') >= 0, 3000),
                    "the read direction must stay open after end()");
                assert.ok(events.indexOf('finish') < events.indexOf('data:late'));
                assert.equal(events.indexOf('close'), -1);

                releaseClose.set();
                assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000));
                assert.ok(events.indexOf('end') < events.indexOf('close'));
            });

            it("end(data) delivers the payload before the FIN", () => {
                var srv = new net.Socket(net_config.family);
                srv.bind(0);
                srv.listen();
                test_util.push(srv);

                var received = '';
                var peerEof = false;

                coroutine.start(() => {
                    try {
                        var c = srv.accept();
                        test_util.push(c);
                        var b;
                        while (b = c.recv())
                            received += b.toString();
                        peerEof = true;
                        c.close();
                    } catch (e) { }
                });

                var sock = net.connect(srv.localPort, net_config.address);
                test_util.push(sock);

                var closed = false;
                sock.on('data', () => { });
                sock.on('close', () => { closed = true; });

                sock.end(new Buffer('payload'));

                assert.ok(test_util.waitUntil(() => peerEof, 3000),
                    "the peer must see the payload followed by the FIN");
                assert.equal(received, 'payload');
                assert.ok(test_util.waitUntil(() => closed, 3000));
            });

            it("end() on an unconnected socket emits finish and close, not connect", () => {
                var sock = new net.Socket(net_config.family);
                test_util.push(sock);

                var events = [];
                sock.on('connect', () => { events.push('connect'); });
                sock.on('finish', () => { events.push('finish'); });
                sock.on('close', () => { events.push('close'); });

                sock.end();

                assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000));
                coroutine.sleep(10);
                assert.deepStrictEqual(events, ['finish', 'close']);
            });
        });

        describe("end ordering", () => {
            // write() and end() share one FIFO queue: the chunks must reach the
            // peer in call order, and the FIN must follow every one of them.
            function collect(send, timeout) {
                var srv = new net.Socket(net_config.family);
                srv.bind(0);
                srv.listen();
                test_util.push(srv);

                var received = '';
                var peerEof = false;

                coroutine.start(() => {
                    try {
                        var c = srv.accept();
                        test_util.push(c);
                        var b;
                        while (b = c.recv())
                            received += b.toString();
                        peerEof = true;
                    } catch (e) { }
                });

                var sock = net.connect(srv.localPort, net_config.address);
                test_util.push(sock);

                send(sock);

                assert.ok(test_util.waitUntil(() => peerEof, timeout || 5000),
                    'the peer must see the FIN');
                return received;
            }

            it("end(data) does not overtake the queued writes", () => {
                var received = collect((sock) => {
                    // the callback form only queues the chunks
                    sock.write('a', () => { });
                    sock.write('b', () => { });
                    sock.end('c');
                });

                assert.equal(received, 'abc');
            });

            it("end() flushes the queued writes before the FIN", () => {
                var received = collect((sock) => {
                    sock.write('a', () => { });
                    sock.write('b', () => { });
                    sock.write('c', () => { });
                    sock.end();
                });

                assert.equal(received, 'abc');
            });
        });

        describe("connect event delivery", () => {
            function listenRaw() {
                var s = new net.Socket(net_config.family);
                s.bind(0);
                s.listen();
                test_util.push(s);

                coroutine.start(() => {
                    try {
                        while (1) {
                            var c = s.accept();
                            test_util.push(c);
                            coroutine.start(() => {
                                try {
                                    while (c.recv())
                                        ;
                                } catch (e) { }
                            });
                        }
                    } catch (e) { }
                });

                return s.localPort;
            }

            it("a blocking connect delivers 'connect' to a listener attached afterwards", () => {
                var p = listenRaw();

                var sock = net.connect(p, net_config.address);
                test_util.push(sock);

                var count = 0;
                sock.on('connect', () => { count++; });

                assert.ok(test_util.waitUntil(() => count > 0, 3000),
                    "connect must be delivered for a listener attached after the blocking connect returned");

                coroutine.sleep(10);
                assert.equal(count, 1);
                sock.close();
            });

            it("the listener form emits 'connect' exactly once", () => {
                var p = listenRaw();

                var count = 0;
                var sock = net.connect(p, net_config.address, () => { count++; });
                test_util.push(sock);

                assert.ok(test_util.waitUntil(() => count > 0, 3000));

                coroutine.sleep(10);
                assert.equal(count, 1);
                sock.close();
            });

            it("every connect listener fires exactly once", () => {
                var p = listenRaw();

                var once = 0;
                var on = 0;
                var sock = new net.Socket(net_config.family);
                test_util.push(sock);

                sock.once('connect', () => { once++; });
                sock.on('connect', () => { on++; });

                sock.connect(p, net_config.address);

                assert.ok(test_util.waitUntil(() => once === 1 && on === 1, 3000));
                coroutine.sleep(10);
                assert.equal(once, 1);
                assert.equal(on, 1);
                sock.close();
            });

            it("a listener added after the delivery is not replayed", () => {
                var p = listenRaw();

                var first = 0;
                var sock = new net.Socket(net_config.family);
                test_util.push(sock);
                sock.on('connect', () => { first++; });

                sock.connect(p, net_config.address);
                assert.ok(test_util.waitUntil(() => first === 1, 3000));

                // one connection is one connect: registering another listener
                // after the emit is not a second transition
                var late = 0;
                sock.on('connect', () => { late++; });

                coroutine.sleep(50);
                assert.equal(first, 1);
                assert.equal(late, 0);
                sock.close();
            });

            it("a connect listener added after a data listener still receives 'connect'", () => {
                var p = listenRaw();

                var sock = new net.Socket(net_config.family);
                test_util.push(sock);
                sock.connect(p, net_config.address);

                // the reader starts first; the connect listener comes later
                sock.on('data', () => { });

                var count = 0;
                sock.on('connect', () => { count++; });

                assert.ok(test_util.waitUntil(() => count === 1, 3000));
                coroutine.sleep(10);
                assert.equal(count, 1);
                sock.close();
            });

            it("a closed socket delivers no late 'connect'", () => {
                var p = listenRaw();

                var sock = net.connect(p, net_config.address);
                test_util.push(sock);
                sock.close();

                var count = 0;
                sock.on('connect', () => { count++; });

                coroutine.sleep(50);
                assert.equal(count, 0);
            });

            it("a failed blocking connect emits no 'connect'", () => {
                var sock = new net.Socket(net_config.family);
                test_util.push(sock);

                assert.throws(() => sock.connect(1, net_config.address));

                var count = 0;
                sock.on('connect', () => { count++; });

                coroutine.sleep(50);
                assert.equal(count, 0);
            });

            it("a failed listener-form connect reports 'error' and no 'connect'", () => {
                var events = [];
                var sock = net.connect(1, net_config.address, () => { events.push('connect'); });
                test_util.push(sock);

                sock.on('error', () => { events.push('error'); });

                assert.ok(test_util.waitUntil(() => events.indexOf('error') >= 0, 3000));
                coroutine.sleep(10);
                assert.deepStrictEqual(events, ['error']);
            });

            it("'connect' is delivered before the first 'data'", () => {
                // a server that answers immediately: the read side may become
                // readable before the connect flow finishes
                var p = (function () {
                    var s = new net.Socket(net_config.family);
                    s.bind(0);
                    s.listen();
                    test_util.push(s);
                    coroutine.start(() => {
                        try {
                            while (1) {
                                var c = s.accept();
                                test_util.push(c);
                                c.send('hi');
                            }
                        } catch (e) { }
                    });
                    return s.localPort;
                })();

                var events = [];
                var sock = net.connect(p, net_config.address);
                test_util.push(sock);
                sock.on('connect', () => { events.push('connect'); });
                sock.on('data', () => { events.push('data'); });

                assert.ok(test_util.waitUntil(() => events.indexOf('data') >= 0, 3000));
                assert.deepStrictEqual(events.slice(0, 2), ['connect', 'data']);
                sock.close();
            });

            it("the port and options listener forms emit 'connect' once", () => {
                var p = listenRaw();

                var portCount = 0;
                var a = net.connect(p, () => { portCount++; });
                test_util.push(a);
                assert.ok(test_util.waitUntil(() => portCount === 1, 3000));

                var optionsCount = 0;
                var b = net.connect({ host: net_config.address, port: p }, () => { optionsCount++; });
                test_util.push(b);
                assert.ok(test_util.waitUntil(() => optionsCount === 1, 3000));

                coroutine.sleep(10);
                assert.equal(portCount, 1);
                assert.equal(optionsCount, 1);

                a.close();
                b.close();
            });

            it("an accepted server socket never emits 'connect'", () => {
                var serverEvents = [];
                var serverChecked = false;
                var acceptedAlive = false;

                var srv = new net.Socket(net_config.family);
                srv.bind(0);
                srv.listen();
                test_util.push(srv);

                coroutine.start(() => {
                    try {
                        var c = srv.accept();
                        test_util.push(c);
                        c.on('connect', () => { serverEvents.push('connect'); });
                        acceptedAlive = c.isAlive();
                        coroutine.sleep(100);
                        serverChecked = true;
                    } catch (e) { }
                });

                var client = net.connect(srv.localPort, net_config.address);
                test_util.push(client);
                assert.equal(client.isAlive(), true, 'a connected client socket is alive');

                assert.ok(test_util.waitUntil(() => serverChecked, 3000));
                assert.equal(serverEvents.length, 0,
                    "an accepted socket has no connect transition to report");
                assert.equal(acceptedAlive, true, 'an accepted socket is alive');

                client.close();
            });
        });

        describe("stream concurrency", () => {
            // The reader state machine runs on the ev/pool thread while
            // end()/close()/the listener registration run on the JS fiber, so
            // these cases exercise exactly the fields both threads touch: the
            // lifecycle flags (m_writeFinished/m_readEnded/m_destroyed) and the
            // reader pointer that on_connected() and startRecvStream() race to
            // publish.
            function listenAccept(onAccept) {
                var s = new net.Socket(net_config.family);
                s.bind(0);
                s.listen();
                test_util.push(s);

                coroutine.start(() => {
                    try {
                        while (1) {
                            var c = s.accept();
                            test_util.push(c);
                            onAccept(c);
                        }
                    } catch (e) { }
                });

                return s.localPort;
            }

            it("a 'data' listener registered while the connect is in flight still reads", () => {
                // on_connected (ev thread) and startRecvStream (JS thread) run
                // concurrently here: whichever observes the other's write first
                // starts the reader, and the loser must not create a second or
                // a half-built one.
                var p = listenAccept((c) => {
                    coroutine.start(() => {
                        try { c.send('tick'); } catch (e) { }
                    });
                });

                for (var i = 0; i < 20; i++) {
                    var got = 0;
                    var sock = new net.Socket(net_config.family);
                    test_util.push(sock);

                    // the listener form connects on the ev thread; the
                    // registration below races that completion
                    sock.connect(p, net_config.address, () => { });
                    sock.on('data', () => { got++; });

                    assert.ok(test_util.waitUntil(() => got > 0, 5000),
                        'round ' + i + ': no data after a racing registration');

                    sock.close();
                }
            });

            it("resume() racing with the connect still reads", () => {
                var p = listenAccept((c) => {
                    coroutine.start(() => {
                        try { c.send('tock'); } catch (e) { }
                    });
                });

                for (var i = 0; i < 10; i++) {
                    var got = 0;
                    var sock = new net.Socket(net_config.family);
                    test_util.push(sock);

                    sock.connect(p, net_config.address, () => { });
                    sock.resume();
                    sock.on('data', () => { got++; });

                    assert.ok(test_util.waitUntil(() => got > 0, 5000),
                        'round ' + i + ': resume() lost the reader');

                    sock.close();
                }
            });

            it("end() and close() from two fibers settle exactly once", () => {
                var p = listenAccept((c) => {
                    coroutine.start(() => {
                        try {
                            while (c.recv())
                                ;
                        } catch (e) { }
                    });
                });

                for (var i = 0; i < 20; i++) {
                    var sock = net.connect(p, net_config.address);
                    test_util.push(sock);

                    var finish = 0;
                    var close = 0;
                    var settled = false;
                    sock.on('data', () => { });
                    // A teardown racing the pending read can surface as an
                    // error (the uv backend reports EINVAL when the read is
                    // cancelled), and an error already settles the call: what
                    // must never happen is a silent hang or a torn counter.
                    sock.on('error', () => { settled = true; });
                    sock.on('finish', () => { finish++; });
                    sock.on('close', () => { close++; settled = true; });

                    // end() half-closes on the machine thread while close()
                    // closes the descriptor on the ev thread
                    coroutine.start(() => {
                        try { sock.close(); } catch (e) { }
                    });
                    try { sock.end(); } catch (e) { }

                    assert.ok(test_util.waitUntil(() => settled, 5000),
                        'round ' + i + ': end()/close() never settled');

                    coroutine.sleep(5);
                    assert.equal(finish <= 1, true, 'round ' + i + ': finish must stay one-shot');
                    assert.equal(close <= 1, true, 'round ' + i + ': close must be delivered at most once');
                }
            });

            it("end(data) racing with the peer's FIN completes", () => {
                // the server closes as soon as the connection is accepted, so
                // the client's reader sees EOF while end(data) is deciding
                // whether the payload may still be written
                var p = listenAccept((c) => {
                    try { c.close(); } catch (e) { }
                });

                for (var i = 0; i < 20; i++) {
                    var sock = net.connect(p, net_config.address);
                    test_util.push(sock);

                    var settled = false;
                    sock.on('data', () => { });
                    sock.on('error', () => { settled = true; });
                    sock.on('close', () => { settled = true; });

                    coroutine.sleep(i % 3);

                    try {
                        sock.end(new Buffer('tail'));
                    } catch (e) {
                        // a reset peer may surface here; the stream must still
                        // settle below
                    }

                    assert.ok(test_util.waitUntil(() => settled, 5000),
                        'round ' + i + ': the stream never settled');
                }
            });
        });

        describe("net.createServer", () => {
            var svr;

            afterEach(() => {
                if (svr) {
                    svr.stop();
                    svr = null;
                }
            });

            it("createServer(handler) returns unbound TcpServer", () => {
                var p = getPort();
                svr = net.createServer((conn) => {
                    conn.write("cs-handler");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                assert.equal(c.read().toString(), "cs-handler");
                c.close();
            });

            it("createServer({port}, handler) binds immediately", () => {
                var p = getPort();
                svr = net.createServer({ port: p }, (conn) => {
                    conn.write("cs-opts-port");
                    conn.close();
                });
                svr.start();
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                assert.equal(c.read().toString(), "cs-opts-port");
                c.close();
            });

            it("createServer({}, handler) defers — requires listen()", () => {
                var p = getPort();
                svr = net.createServer({}, (conn) => {
                    conn.write("cs-opts-deferred");
                    conn.close();
                });
                svr.listen(p);
                test_util.push(svr.socket);

                var c = net.connect(p, '127.0.0.1');
                assert.equal(c.read().toString(), "cs-opts-deferred");
                c.close();
            });
        });
    });
}

test_net("ev", false);
test_net("uv", true);

// The net handler parameter unions (Handler|Handler[]|Function|Object|String)
// across the server constructor forms; the listener receives the accepted
// Socket.
describe('the net parameter unions', () => {
    var mq_ = require('mq');

    it('every server constructor accepts every declared handler shape', () => {
        var fn = function (socket) { socket.close(); };
        var shapes = [fn, new mq_.Handler(fn), [fn], { '/': fn }];
        var dir = os.tmpdir();

        shapes.forEach(h => {
            net.createServer(h).close();
            new net.TcpServer(h).close();
        });

        // the path/address string alternative
        net.createServer(dir).close();
        new net.TcpServer(dir).close();

        // the address/port constructor forms
        new net.TcpServer(0, fn).close();
        new net.TcpServer('127.0.0.1', 0, fn).close();
    });
});
