// net.BlockList: IPv4/IPv6 address, range and subnet rules.
var { describe, it } = require('node:test');
var assert = require('assert');

var net = require('net');

function errorCode(fn) {
    try {
        fn();
    } catch (e) {
        return e.code;
    }
    assert.fail('expected BlockList operation to throw');
}

describe('net.BlockList', () => {
    it('matches addresses, ranges and subnets', () => {
        var list = new net.BlockList();

        assert.strictEqual(list.check('1.2.3.4'), false);
        assert.deepEqual(list.rules, []);
        assert.strictEqual(list.addAddress('1.2.3.4'), undefined);

        list.addRange('10.0.0.1', '10.0.0.9');
        list.addSubnet('192.168.1.0', 24);
        list.addAddress('2001:db8::1', 'ipv6');
        list.addSubnet('2001:db8:10::', 48, 'IPv6');

        assert.strictEqual(list.check('1.2.3.4'), true);
        assert.strictEqual(list.check('1.2.3.5'), false);
        assert.strictEqual(list.check('10.0.0.9'), true);
        assert.strictEqual(list.check('10.0.0.10'), false);
        assert.strictEqual(list.check('192.168.1.200'), true);
        assert.strictEqual(list.check('192.168.2.1'), false);
        assert.strictEqual(list.check('2001:db8::1', 'ipv6'), true);
        assert.strictEqual(list.check('2001:db8:10::5', 'IPv6'), true);
        assert.strictEqual(list.check('2001:db8:11::1', 'ipv6'), false);
        // A malformed address or the wrong family never matches.
        assert.strictEqual(list.check('not-an-address'), false);
        assert.strictEqual(list.check('1.2.3.4', 'ipv6'), false);
        assert.strictEqual(list.check('2001:db8::1'), false);
    });

    it('returns rules in reverse insertion order', () => {
        var list = new net.BlockList();

        list.addAddress('1.2.3.4');
        list.addRange('10.0.0.1', '10.0.0.9', 'ipv4');
        list.addSubnet('2001:db8::', 32, 'ipv6');

        assert.deepEqual(list.rules, [
            'Subnet: IPv6 2001:db8::/32',
            'Range: IPv4 10.0.0.1-10.0.0.9',
            'Address: IPv4 1.2.3.4'
        ]);

        list.rules.push('mutated');
        assert.strictEqual(list.rules.length, 3);
    });

    it('implements BlockList.isBlockList', () => {
        var list = new net.BlockList();

        assert.strictEqual(net.BlockList.isBlockList(list), true);
        assert.strictEqual(net.BlockList.isBlockList({}), false);
        assert.strictEqual(net.BlockList.isBlockList(null), false);
        assert.strictEqual(net.BlockList.isBlockList('x'), false);
    });

    it('reports invalid addresses, families and prefixes', () => {
        var list = new net.BlockList();

        assert.strictEqual(errorCode(() => list.addAddress('invalid')), 'ERR_INVALID_ADDRESS');
        assert.strictEqual(errorCode(() => list.addAddress('1.2.3.4', 'ipv5')), 'ERR_INVALID_ARG_VALUE');
        assert.strictEqual(errorCode(() => list.addRange('1.2.3.4', 'bad')), 'ERR_INVALID_ADDRESS');
        assert.strictEqual(errorCode(() => list.addSubnet('1.2.3.4', 33)), 'ERR_OUT_OF_RANGE');
        assert.strictEqual(errorCode(() => list.addSubnet('2001:db8::', 129, 'ipv6')), 'ERR_OUT_OF_RANGE');
    });
});
