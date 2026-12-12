var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

const dgram = require('dgram');
const coroutine = require('coroutine');
const os = require('os');

var base_port = coroutine.vmid * 10000;
const test_util = require('../test_util');

var has_ipv6 = false;

var ni = os.networkInterfaces();

for (var n in ni) {
    ni[n].forEach((c) => {
        if (c.family == 'IPv6')
            has_ipv6 = true;
    });
}

describe('dgram', () => {
    it('create/close', () => {
        var t = false;
        const s = dgram.createSocket('udp4');
        s.close(() => {
            t = true;
        });

        coroutine.sleep(100);
        assert.isTrue(t);
    });

    it('throw close on closed socket', () => {
        const s = dgram.createSocket('udp4');
        s.close();

        assert.throws(() => {
            s.close();
        }, { number: 20009 });
    });

    it('bind', () => {
        const s = dgram.createSocket('udp4');
        s.bind(base_port + 1000);

        const s1 = dgram.createSocket('udp4');
        // Node also sets syscall/address/port (gap recorded)
        assert.throws(() => {
            s1.bind(base_port + 1000);
        }, { code: 'EADDRINUSE' });

        s.close();
        s1.close();
    });

    it('bind options require port and address', () => {
        const s = dgram.createSocket('udp4');

        assert.throws(() => s.bind({}), (err) => {
            assert.equal(err.number, 20002);
            assert.ok(err.message.indexOf('port') >= 0, err.message);
            return true;
        });

        assert.throws(() => s.bind({ port: 0 }), (err) => {
            assert.equal(err.number, 20002);
            assert.ok(err.message.indexOf('address') >= 0, err.message);
            return true;
        });

        s.close();
    });

    it('throw bind on bound socket', () => {
        const s = dgram.createSocket('udp4');
        s.bind(base_port + 1001);

        assert.throws(() => {
            s.bind(base_port + 1002);
        }, { number: 20009 });

        s.close();
    });

    it('setRecvBufferSize', () => {
        const s = dgram.createSocket('udp4');
        s.bind(0);

        s.setRecvBufferSize(5120);

        var sz = s.getRecvBufferSize();
        s.setRecvBufferSize(1024);
        assert.notEqual(s.getRecvBufferSize(), sz);

        sz = s.getRecvBufferSize();
        s.setRecvBufferSize(4096);
        assert.notEqual(s.getRecvBufferSize(), sz);

        s.close();
    });

    it('setSendBufferSize', () => {
        const s = dgram.createSocket('udp4');
        s.bind(0);

        s.setSendBufferSize(5120);

        var sz = s.getSendBufferSize();
        s.setSendBufferSize(1024);
        assert.notEqual(s.getSendBufferSize(), sz);

        sz = s.getSendBufferSize();
        s.setSendBufferSize(4096);
        assert.notEqual(s.getSendBufferSize(), sz);

        s.close();
    });

    it('option', () => {
        const s = dgram.createSocket('udp4');
        s.bind(0);
        var recv_size = s.getRecvBufferSize();
        var send_size = s.getSendBufferSize();
        s.close();

        const socket = dgram.createSocket({
            type: 'udp4',
            recvBufferSize: 1234,
            sendBufferSize: 1234
        });

        socket.bind(0);

        assert.notEqual(socket.getRecvBufferSize(), recv_size);
        assert.notEqual(socket.getSendBufferSize(), send_size);

        socket.close();
    });

    it('address', (ctx, done) => {
        const socket = dgram.createSocket('udp4');

        socket.on('listening', () => {
            try {
                const address = socket.address();

                assert.strictEqual(address.address, "127.0.0.1");
                assert.strictEqual(typeof address.port, 'number');
                assert.ok(address.port > 0);
                assert.strictEqual(address.family, 'IPv4');

                done();
            } catch (e) {
                done(e);
            } finally {
                socket.close();
            }
        });

        socket.bind(0, "127.0.0.1");
    });

    describe("send/recv", () => {
        function test_message(name, value, port) {
            it(`send ${name}`, (ctx, done) => {
                var t = false;
                const s = dgram.createSocket('udp4');
                s.on('message', (msg, addr) => {
                    s.off('message');
                    s.on('message', (msg, addr) => {
                        c.close();
                        s.close();

                        done();
                    });

                    assert.equal(msg.toString(), value);
                    s.send(msg, addr.port, addr.address);
                });

                s.bind(base_port + port);

                const c = dgram.createSocket('udp4');
                c.on('message', (msg, addr) => {
                    assert.equal(msg.toString(), value);
                    c.send(msg, addr.port, addr.address);
                });

                c.send(value, base_port + port);
            });
        }

        test_message('message', "123456", 1002);
        test_message('empty message', "", 1003);
        test_message('big message', Buffer.alloc(4000).hex(), 1004);
    });

    it("broadcast", () => {
        var t = false;
        const s = dgram.createSocket('udp4');
        s.on('message', (msg, addr) => {
            assert.equal(msg.toString(), '123456');
            t = true;
        });

        s.bind(base_port + 1006);

        const c = dgram.createSocket('udp4');

        // A machine that cannot route the broadcast address has no broadcast to
        // test: the runner VMs report EHOSTUNREACH for it (the macOS 15 GitHub
        // Actions runners do), and nothing here can deliver the datagram.
        function skipNoRoute() {
            console.log('Broadcast test skipped: network interface not available');
            c.close();
            s.close();
        }

        // The refusal of a send to the broadcast address without SO_BROADCAST
        // comes after the route is resolved: where a broadcast route exists the
        // kernel answers EACCES, and where none exists the routing stage fails
        // first, so the permission check is never reached.  Node also sets
        // syscall/address/port (gap recorded).
        var refused = null;
        try {
            c.send('123456', base_port + 1006, "255.255.255.255");
        } catch (e) {
            refused = e;
        }

        if (refused && (refused.code === 'EHOSTUNREACH' || refused.code === 'ENETUNREACH')) {
            skipNoRoute();
            return;
        }

        assert.ok(refused, 'a send to the broadcast address must be refused without SO_BROADCAST');
        assert.equal(refused.code, 'EACCES');

        try {
            c.setBroadcast(true);
            c.send('123456', base_port + 1006, "255.255.255.255");
        } catch (e) {
            if (e.code === 'EHOSTUNREACH' || e.code === 'ENETUNREACH') {
                skipNoRoute();
                return;
            }
            throw e;
        }

        coroutine.sleep(100);

        c.close();
        s.close();

        assert.isTrue(t);
    });

    it("multicast", () => {
        const multicast_ip = "225.0.0.100";
        var t = false;
        const s = dgram.createSocket('udp4');
        s.bind();

        s.setBroadcast(true);
        s.setMulticastTTL(128);
        s.addMembership(multicast_ip);

        const c = dgram.createSocket('udp4');
        c.on('message', (msg, addr) => {
            assert.equal(msg.toString(), '123456');
            t = true;
        });

        c.bind(base_port + 1009);

        c.setBroadcast(true);
        c.setMulticastTTL(128);
        c.addMembership(multicast_ip);

        try {
            s.send('123456', base_port + 1009, multicast_ip);
        } catch (e) {
            // Skip test if multicast is not supported in this environment
            // (e.g., macOS 15 GitHub Actions VM may lack proper network routing)
            if (e.code === 'EHOSTUNREACH' || e.code === 'ENETUNREACH') {
                console.log('Multicast test skipped: network interface not available');
                c.close();
                s.close();
                return;
            }
            throw e;
        }

        coroutine.sleep(100);

        c.close();
        s.close();

        assert.isTrue(t);
    });

    if (has_ipv6)
        describe("ipv6", () => {
            it('ipv6 address', (ctx, done) => {
                const socket = dgram.createSocket('udp6');

                socket.on('listening', () => {
                    try {
                        const address = socket.address();

                        assert.strictEqual(address.address, "::1");
                        assert.strictEqual(typeof address.port, 'number');
                        assert.ok(address.port > 0);
                        assert.strictEqual(address.family, 'IPv6');

                        done();
                    } catch (e) {
                        done(e);
                    } finally {
                        socket.close();
                    }
                });

                socket.bind(0, "::1");
            });

            it('send/message ipv6', (ctx, done) => {
                var t = false;
                const s = dgram.createSocket({
                    type: 'udp6',
                    ipv6Only: true
                });
                s.on('message', (msg, addr) => {
                    s.off('message');
                    s.on('message', (msg, addr) => {
                        c.close();
                        s.close();

                        done();
                    });

                    assert.equal(msg.toString(), "0123456");
                    s.send(msg, addr.port, addr.address);
                });

                s.bind(base_port + 1005);

                const c = dgram.createSocket('udp6');
                c.on('message', (msg, addr) => {
                    assert.equal(msg.toString(), "0123456");
                    c.send(msg, addr.port, addr.address);
                });

                c.send("0123456", base_port + 1005);
            });
        });

    describe("gc", () => {
        it("gc", () => {
            test_util.gc();

            var n = test_util.countObject("DgramSocket");

            var s = dgram.createSocket('udp4');
            s.bind(0);
            s.close();
            s = undefined;

            test_util.gc();

            assert.equal(n, test_util.countObject("DgramSocket"));
        });

        it("not keep unclosed socket in gc", () => {
            test_util.gc();

            var n = test_util.countObject("DgramSocket");

            var s = dgram.createSocket('udp4');
            s = undefined;

            test_util.gc();

            assert.equal(n, test_util.countObject("DgramSocket"));
        });

        it("hold bind socket in gc", () => {
            test_util.gc();

            var c = dgram.createSocket('udp4');

            var n = test_util.countObject("DgramSocket");

            var s = dgram.createSocket('udp4');
            s.on('message', function (msg) {
                this.close();
            })
            s.bind(base_port + 1007);
            s = undefined;

            test_util.gc();
            assert.equal(n + 1, test_util.countObject("DgramSocket"));

            c.send('', base_port + 1007);
            coroutine.sleep(100);

            test_util.gc();
            assert.equal(n, test_util.countObject("DgramSocket"));
            c.close();
        });
    });

    it('FIX: crash in send', () => {
        const c = dgram.createSocket('udp4');
        c.send('123456', 1, 2, base_port + 1008);
        c.close();
    });

    // A bound socket keeps the process alive until close() or unref(); ref()
    // restores it. unref() moves the socket out of the process lifetime, it
    // does not stop it.
    describe("liveness", () => {
        function liveSockets() {
            return process.getActiveResourcesInfo()
                .filter((name) => name === 'DgramSocket').length;
        }

        it("a bound socket is live until unref() or close()", () => {
            const before = liveSockets();

            const s = dgram.createSocket('udp4');
            s.bind(0);
            assert.equal(liveSockets(), before + 1);

            assert.strictEqual(s.unref(), s);
            assert.equal(liveSockets(), before);

            assert.strictEqual(s.ref(), s);
            assert.equal(liveSockets(), before + 1);

            s.close();
            coroutine.sleep(20);
            assert.equal(liveSockets(), before);
        });

        it("close() drops the liveness a ref() asked for", () => {
            const before = liveSockets();

            const s = dgram.createSocket('udp4');
            s.bind(0);
            s.ref();
            assert.equal(liveSockets(), before + 1);

            s.close();
            coroutine.sleep(20);
            assert.equal(liveSockets(), before);
        });
    });
});

