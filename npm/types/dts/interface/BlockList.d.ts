/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * @description An ordered list of IPv4 and IPv6 addresses, ranges and subnets
 *
 *  `net.BlockList` is a small matcher used by network policy code to test whether an
 *  address falls into a configured set of blocked or allowed entries. Entries are
 *  appended with `addAddress`, `addRange` and `addSubnet` and tested with `check`;
 *  `rules` returns a human-readable copy of the entries in reverse insertion order.
 *  Address families are selected by the optional `type` argument (`'ipv4'` by
 *  default, or `'ipv6'`).
 *
 *  Example — combine address, range and subnet rules:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  const list = new net.BlockList();
 *  list.addAddress('127.0.0.1');
 *  list.addRange('10.0.0.0', '10.0.0.255', 'ipv4');
 *  list.addSubnet('192.168.0.0', 16, 'ipv4');
 *  list.addAddress('::1', 'ipv6');
 *
 *  console.log(list.check('127.0.0.1'));            // true
 *  console.log(list.check('192.168.1.20'));         // true
 *  console.log(list.check('8.8.8.8'));              // false
 *  console.log(list.check('::1', 'ipv6'));          // true
 *  console.log(net.BlockList.isBlockList(list));    // true
 *  console.log(list.rules); // ['Address: IPv6 ::1', 'Subnet: IPv4 192.168.0.0/16', ...]
 *  ```
 *
 *  Example — inspect the readable rules and clear list reuse:
 *  ```JavaScript
 *  const net = require('net');
 *
 *  const allow = new net.BlockList();
 *  allow.addSubnet('192.168.0.0', 16, 'ipv4');
 *  allow.addRange('10.0.0.1', '10.0.0.10', 'ipv4');
 *  console.log(allow.rules[0]); // Address: IPv4 10.0.0.1-10.0.0.10
 *  const next = new net.BlockList();
 *  next.addAddress('203.0.113.7');
 *  console.log(next.check('203.0.113.7')); // true
 *  ```
 *
 */
declare class Class_BlockList extends Class_object {
    /**
     * @description Creates an empty block list with no address, range or subnet entries
     *
     *      Construct a new list, append entries with `addAddress`, `addRange` or
     *      `addSubnet`, and query it with `check`. A fresh list matches no address.
     *
     *      Example — construct a list and confirm it starts empty:
     *      ```JavaScript
     *      const net = require('net');
     *
     *      const list = new net.BlockList();
     *      console.log(list.check('127.0.0.1')); // false
     *      console.log(list.rules.length);       // 0
     *      ```
     *
     */
    constructor();

    /**
     * @description Appends one address entry
     *
     *      The address must be a literal matching the selected family and is parsed
     *      without any name resolution. Invalid addresses throw an `ERR_INVALID_ADDRESS`
     *      error; an invalid family throws `ERR_INVALID_ARG_VALUE`.
     *
     *      Example — add and query one IPv4 address:
     *      ```JavaScript
     *      const net = require('net');
     *
     *      const list = new net.BlockList();
     *      list.addAddress('192.0.2.1');
     *      console.log(list.check('192.0.2.1')); // true
     *      ```
     *      @param address the IPv4 or IPv6 address literal
     *      @param type the address family, 'ipv4' (default) or 'ipv6'
     *
     */
    addAddress(address: string, type?: string): void;

    /**
     * @description Appends an inclusive range of addresses
     *
     *      Both endpoints must belong to the selected family and `start` must not come
     *      after `end` in address order. The range matches every address between the
     *      two endpoints inclusive.
     *
     *      Example — match a small IPv4 range:
     *      ```JavaScript
     *      const net = require('net');
     *
     *      const list = new net.BlockList();
     *      list.addRange('192.0.2.10', '192.0.2.20');
     *      console.log(list.check('192.0.2.15')); // true
     *      console.log(list.check('192.0.2.21')); // false
     *      ```
     *      @param start the first address of the range
     *      @param end the last address of the range
     *      @param type the address family, 'ipv4' (default) or 'ipv6'
     *
     */
    addRange(start: string, end: string, type?: string): void;

    /**
     * @description Appends a subnet entry in CIDR form
     *
     *      `prefix` is the number of fixed leading bits: 0 to 32 for IPv4 and 0 to 128
     *      for IPv6. Host bits in `net` are masked before the subnet is stored and
     *      displayed by `rules`; a prefix outside the valid range throws
     *      `ERR_OUT_OF_RANGE`.
     *
     *      Example — block a /24 subnet:
     *      ```JavaScript
     *      const net = require('net');
     *
     *      const list = new net.BlockList();
     *      list.addSubnet('203.0.113.0', 24, 'ipv4');
     *      console.log(list.check('203.0.113.42')); // true
     *      ```
     *      @param net the network address of the subnet
     *      @param prefix the number of fixed network bits
     *      @param type the address family, 'ipv4' (default) or 'ipv6'
     *
     */
    addSubnet(net: string, prefix: number, type?: string): void;

    /**
     * @description Tests whether an address is matched by any entry
     *
     *      The address is parsed as a literal of the selected family; an address of a
     *      different family or a malformed address simply returns false. Matching is a
     *      linear scan over the entries in insertion order.
     *
     *      Example — check several addresses:
     *      ```JavaScript
     *      const net = require('net');
     *
     *      const list = new net.BlockList();
     *      list.addSubnet('10.0.0.0', 8, 'ipv4');
     *      console.log(list.check('10.1.2.3'), list.check('11.0.0.1')); // true false
     *      ```
     *      @param address the IPv4 or IPv6 address literal to test
     *      @param type the address family of the address, 'ipv4' (default) or 'ipv6'
     *      @return true when an entry matches the address
     *
     */
    check(address: string, type?: string): boolean;

    /**
     * @description Returns a readable snapshot of the entries in reverse insertion order
     *
     *      Each line has the form `Address: IPv4 <addr>`, `Range: IPv4 <start>-<end>`
     *      or `Subnet: IPv6 <net>/<prefix>`, matching the Node ecosystem block-list
     *      convention. The returned array is a copy; changing it does not modify the
     *      list.
     *
     */
    readonly rules: string[];

    /**
     * @description Tests whether a value is a BlockList instance
     *
     *      Example — guard before calling block-list methods:
     *      ```JavaScript
     *      const net = require('net');
     *
     *      console.log(net.BlockList.isBlockList(new net.BlockList())); // true
     *      console.log(net.BlockList.isBlockList({}));                  // false
     *      ```
     *      @param value the value to test
     *      @return true when value is a BlockList
     *
     */
    static isBlockList(value: any): boolean;

}

