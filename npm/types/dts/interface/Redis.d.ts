/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/RedisHash.d.ts" />
/// <reference path="../interface/RedisList.d.ts" />
/// <reference path="../interface/RedisSet.d.ts" />
/// <reference path="../interface/RedisSortedSet.d.ts" />
/**
 * @description A Redis connection: the general command surface and the typed key views
 *
 *  Redis is the object returned by db.openRedis and the only way to reach a Redis server in
 *  fibjs. It speaks the RESP protocol over one TCP connection and is fiber-synchronous: every
 *  member blocks the calling fiber until the server reply arrives, and no command has a
 *  callback or promise form.
 *
 *  Command families:
 *
 *  - **Strings**: `set`, `setNX`, `setXX`, `mset`, `msetNX`, `append`, `setRange`, `getRange`,
 *    `get`, `mget`, `getset`, `incr`, `decr`, `strlen`;
 *  - **Bits**: `setBit`, `getBit`, `bitcount`;
 *  - **Keys and expiry**: `exists`, `type`, `del`, `keys`, `expire`, `ttl`, `persist`,
 *    `rename`, `renameNX`, `dump`, `restore`;
 *  - **Pub/Sub**: `sub`, `psub`, `unsub`, `unpsub`, `pub` and the `suberror` event;
 *  - **Typed views**: `getHash`, `getList`, `getSet` and `getSortedSet` return the RedisHash,
 *    RedisList, RedisSet and RedisSortedSet objects bound to one key;
 *  - **Escape hatch**: `command` sends any command and returns its raw reply;
 *  - **Lifecycle**: `close`.
 *
 *  Concepts:
 *
 *  - **Single-threaded server model**: Redis serves commands one at a time on a single
 *    thread, so every command is atomic and no two commands interleave. The flip side is that
 *    a slow command blocks every other client: `keys` walks the whole keyspace, so prefer the
 *    SCAN family through command() on a large production server.
 *  - **Replies and their types**: a status or bulk-string reply arrives as a Buffer, an
 *    integer reply as a Number, nil as null and an array as an Array whose elements follow
 *    the same rules. A server error reply throws an Error whose message is the server text
 *    and whose number is ERR_INVALID_STATE.
 *  - **Connection lifecycle**: db.openRedis connects before it returns, so an unreachable
 *    server throws the socket error (ECONNREFUSED with number 111, or a resolver error such
 *    as getaddrinfo ENOTFOUND) rather than a database error. close releases the connection
 *    and is not idempotent: a second close, and every command after it, fail with 20009.
 *  - **Connection strings**: with the `redis://` prefix the string is parsed as a URL and the
 *    host and port are used (the port defaults to 6379); the path, user and password are
 *    accepted but not sent, so a database index cannot be selected this way. Without a known
 *    prefix the whole string is the host name and the port is fixed to 6379, so use the URL
 *    form to reach another port.
 *  - **Subscriber mode**: the first sub or psub switches the connection to pub/sub; from then
 *    on the server accepts only (p)subscribe, (p)unsubscribe and the connection close, and any
 *    other command fails with 20009. Use a second connection to publish or to run ordinary
 *    commands while one connection listens.
 *  - **Argument types**: a parameter declared Buffer|String is sent byte-for-byte when it is
 *    a Buffer and as its UTF-8 encoding when it is a string, so keys and values may hold
 *    arbitrary binary data. The variadic and object forms (`command`, `mset`, `msetNX`,
 *    `mget`, `del` and the like) instead convert each argument through its JavaScript string
 *    form: a number is rejected with 20005 and a Buffer is decoded as UTF-8 text, which loses
 *    bytes that are not valid UTF-8.
 *  - **Value types**: a Redis key holds one type (string, list, set, zset, hash or stream), a
 *    command issued against the wrong type fails with the server error, and `type` reports
 *    the current one. Write commands create a missing key, and read commands report null for
 *    a missing key.
 *
 *  Obtained from:
 *  - `db.openRedis(connString)` — fiber-synchronous, returns the connected Redis object;
 *  - `db.openRedis(connString, callback)` and `db.promises.openRedis(connString)` — the
 *    callback and Promise forms of the same factory.
 *
 *  Example 1 — a failed connection reports the socket error (no server needed):
 *  ```JavaScript
 *  const db = require('db');
 *
 *  try {
 *      db.openRedis('redis://127.0.0.1:0');
 *  } catch (e) {
 *      console.log(e.code, e.number); // ECONNREFUSED 111
 *  }
 *
 *  try {
 *      db.openRedis('redis://:0'); // a malformed URL fails before connecting
 *  } catch (e) {
 *      console.log(e.message); // url: Invalid URL 'redis://:0'.
 *  }
 *  ```
 *
 *  Example 2 — how connection strings are interpreted (no server needed):
 *  ```JavaScript
 *  const db = require('db');
 *
 *  // a bare string is the host name, not a host:port pair
 *  try {
 *      db.openRedis('127.0.0.1:6379');
 *  } catch (e) {
 *      console.log(e.code); // ENOTFOUND - the whole string was resolved as a host
 *  }
 *
 *  // the redis:// form carries the port; the path and credentials are ignored
 *  try {
 *      db.openRedis('redis://user:pass@127.0.0.1:0/3');
 *  } catch (e) {
 *      console.log(e.code, e.syscall); // ECONNREFUSED connect
 *  }
 *  ```
 *
 *  Example 3 — string commands and key expiry:
 *  ```JavaScript
 *  // requires: redis
 *  const db = require('db');
 *  const rdb = db.openRedis('redis://127.0.0.1:6379');
 *
 *  rdb.set('greeting', 'hello');
 *  console.log(rdb.get('greeting').toString()); // hello
 *  console.log(rdb.append('greeting', ', redis')); // 12 - the value grew
 *  console.log(rdb.incr('counter')); // 1 - a new key starts at 0
 *  console.log(rdb.type('greeting')); // string
 *
 *  rdb.expire('counter', 1000);
 *  console.log(rdb.ttl('counter') > 0); // true
 *  console.log(rdb.exists('counter')); // true
 *
 *  rdb.del('greeting', 'counter');
 *  rdb.close();
 *  ```
 *
 *  Example 4 — publish/subscribe over two connections:
 *  ```JavaScript
 *  // requires: redis
 *  const db = require('db');
 *  const coroutine = require('coroutine');
 *
 *  const sub = db.openRedis('redis://127.0.0.1:6379');
 *  const pub = db.openRedis('redis://127.0.0.1:6379');
 *  const done = new coroutine.Event();
 *
 *  sub.sub('news', (channel, message) => {
 *      console.log(channel.toString(), message.toString()); // news hello
 *      done.set();
 *  });
 *
 *  coroutine.sleep(100); // let SUBSCRIBE reach the server
 *  console.log(pub.pub('news', 'hello')); // 1 - one client received it
 *  done.wait();
 *
 *  sub.close();
 *  pub.close();
 *  ```
 *
 */
declare class Class_Redis extends Class_object {
    /**
     * @description Sends an arbitrary command and returns its reply as received
     *
     *      cmd is the command name as it is sent (`HGETALL`, `SCAN`, ...); the following arguments
     *      are appended to it in order. Every argument is converted through its JavaScript string
     *      form: pass numbers as strings (a number is rejected with error 20005), and a Buffer
     *      argument is decoded as UTF-8 text, so a binary payload loses bytes that are not valid
     *      UTF-8 - use the typed members for binary data. The reply is the raw RESP value: a
     *      status or bulk string as a Buffer, an integer as a Number, nil as null and an array as
     *      an Array, with the same rules applied to nested elements. A server error reply throws
     *      an Error whose message is the server text and whose number is ERR_INVALID_STATE.
     *
     *      Use it for commands with no dedicated member, such as SCAN or SORT.
     *
     *      Example — SCAN avoids the whole-keyspace scan performed by keys:
     *      ```JavaScript
     *      // requires: redis
     *      const db = require('db');
     *      const rdb = db.openRedis('redis://127.0.0.1:6379');
     *
     *      rdb.set('user:1', 'alice');
     *      rdb.set('user:2', 'bob');
     *
     *      const reply = rdb.command('scan', '0');
     *      console.log(reply[1].length >= 2); // true - the batch holds both names
     *      console.log(rdb.command('get', 'user:1').toString()); // alice
     *
     *      rdb.del('user:1', 'user:2');
     *      rdb.close();
     *      ```
     *
     *      @param cmd the command name to send
     *      @param args the command arguments, each one converted to a string
     *      @return the reply as received: a Buffer, a Number, an Array or null
     *
     */
    command(cmd: string, ...args: any[]): any;

    /**
     * @description Associates value with key, discarding any previous value and type
     *
     *      SET key value [PX ttl]. The value is stored as a string and an existing key of any
     *      type is overwritten. The optional ttl is applied with PX and is in milliseconds; 0
     *      keeps the key persistent. The member reports no result, so read the key back to
     *      inspect it, and the NX/XX/GET modifiers of the server command are not exposed here -
     *      use setNX, setXX or command() instead.
     *
     *      key and value are sent byte-for-byte as Buffers and as UTF-8 text as strings.
     *
     *      @param key the key to associate
     *      @param value the value to store
     *      @param ttl the time to live in milliseconds; 0 keeps the key forever
     *
     */
    set(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, value: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, ttl?: number): void;

    /**
     * @description Stores value only when key does not exist
     *
     *      SET key value NX [PX ttl]. The command does nothing when the key already exists, and
     *      the member reports no result, so read the key back to know whether the write
     *      happened. The ttl is in milliseconds and is applied only when the value is stored.
     *
     *      key and value are sent byte-for-byte as Buffers and as UTF-8 text as strings.
     *
     *      @param key the key to associate
     *      @param value the value to store
     *      @param ttl the time to live in milliseconds; 0 keeps the key forever
     *
     */
    setNX(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, value: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, ttl?: number): void;

    /**
     * @description Stores value only when key already exists
     *
     *      SET key value XX [PX ttl]. The command does nothing when the key does not exist, and
     *      the member reports no result, so read the key back to know whether the write
     *      happened. The ttl is in milliseconds and is applied only when the value is stored.
     *
     *      key and value are sent byte-for-byte as Buffers and as UTF-8 text as strings.
     *
     *      @param key the key to associate
     *      @param value the value to store
     *      @param ttl the time to live in milliseconds; 0 keeps the key forever
     *
     */
    setXX(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, value: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, ttl?: number): void;

    /**
     * @description Sets several key/value pairs at once, replacing the keys
     *
     *      MSET. The property names of kvs are the keys and the property values are the values,
     *      in property order. Each value is converted through its JavaScript string form, so a
     *      number is rejected with error 20005 and a Buffer is decoded as UTF-8 text - pass
     *      strings there. MSET is atomic: either every pair is written or none is. The member
     *      reports no result.
     *
     *      Example — the object form of mset and the array result of mget:
     *      ```JavaScript
     *      // requires: redis
     *      const db = require('db');
     *      const rdb = db.openRedis('redis://127.0.0.1:6379');
     *
     *      rdb.mset({ first: 'alice', last: 'smith' });
     *      const values = rdb.mget('first', 'last');
     *      console.log(values[0].toString(), values[1].toString()); // alice smith
     *
     *      rdb.del('first', 'last');
     *      rdb.close();
     *      ```
     *
     *      @param kvs the key/value pairs to set, as property names and values
     *
     */
    mset(kvs: FIBJS.KVMap): void;

    /**
     * @description Sets several key/value pairs at once from a flat argument list
     *
     *      MSET. The arguments alternate key and value: mset('a', '1', 'b', '2') is the same
     *      command as mset({ a: '1', b: '2' }). An odd argument count reaches the server, which
     *      rejects the command with an error; values follow the string conversion of the object
     *      form. The member reports no result.
     *
     *      @param kvs the flat key/value list to set
     *
     */
    mset(...kvs: any[]): void;

    /**
     * @description Sets several key/value pairs at once only when all the keys are missing
     *
     *      MSETNX. The object form takes the property names as keys and the property values as
     *      values, in property order. The whole group is written only when none of the keys
     *      exists, so the command is all-or-nothing; values follow the string conversion of
     *      mset. The member reports no result, so read the keys back to know whether the write
     *      happened.
     *
     *      @param kvs the key/value pairs to set, as property names and values
     *
     */
    msetNX(kvs: FIBJS.KVMap): void;

    /**
     * @description Sets several key/value pairs from a flat list only when all the keys are missing
     *
     *      MSETNX. The arguments alternate key and value and the whole group is written only when
     *      none of the keys exists; an odd argument count reaches the server, which rejects the
     *      command with an error. The member reports no result.
     *
     *      @param kvs the flat key/value list to set
     *
     */
    msetNX(...kvs: any[]): void;

    /**
     * @description Appends value to the string stored at key
     *
     *      APPEND. A missing key is created and a key of another type fails with the server
     *      error. key and value are sent byte-for-byte as Buffers and as UTF-8 text as strings.
     *
     *      @param key the key to append to
     *      @param value the data to append
     *      @return the length of the string after the append
     *
     */
    append(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, value: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Overwrites the string stored at key starting at the given byte offset
     *
     *      SETRANGE. The string is extended with zero bytes when offset lies beyond its current
     *      end; the returned length covers the whole string after the write. An offset at or
     *      past the server limit (512 MB - 1) or a key holding another type fails with the server
     *      error. key and value are sent byte-for-byte as Buffers.
     *
     *      @param key the key to modify
     *      @param offset the byte offset to write at
     *      @param value the data to write
     *      @return the length of the string after the write
     *
     */
    setRange(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, offset: number, value: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Returns a substring of the string stored at key
     *
     *      GETRANGE. Both offsets are byte offsets and both ends are included; a negative offset
     *      counts from the end of the string (-1 is the last byte), and offsets outside the
     *      string are clamped to it. A missing key, an empty range and a range whose start is
     *      after its end all return an empty Buffer. The result is a Buffer, so it may hold
     *      arbitrary bytes.
     *
     *      @param key the key to query
     *      @param start the first byte offset of the range
     *      @param end the last byte offset of the range
     *      @return the extracted bytes as a Buffer
     *
     */
    getRange(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, start: number, end: number): Class_Buffer;

    /**
     * @description Returns the length of the string stored at key
     *
     *      STRLEN. A missing key returns 0 and a key holding another type fails with the server
     *      error; the length is in bytes, not characters.
     *
     *      @param key the key to count
     *      @return the length of the stored string in bytes, 0 when key does not exist
     *
     */
    strlen(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Counts the bits set to 1 in the string stored at key
     *
     *      BITCOUNT. The member always sends the start and end defaults, so the whole string is
     *      counted unless both are given; the offsets are byte offsets, both ends are included
     *      and a negative offset counts from the end of the string. A missing key returns 0.
     *
     *      @param key the key to count
     *      @param start the first byte of the range; -1 is the last byte
     *      @param end the last byte of the range; -1 is the last byte
     *      @return the number of bits set to 1 in the range
     *
     */
    bitcount(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, start?: number, end?: number): number;

    /**
     * @description Returns the string stored at key
     *
     *      GET. A missing key returns null; a key holding another type fails with the server
     *      error. The value is a Buffer, so it may hold arbitrary bytes.
     *
     *      @param key the key to read
     *      @return the value as a Buffer, or null when key does not exist
     *
     */
    get(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_Buffer;

    /**
     * @description Returns the values of the given keys, one element per key
     *
     *      MGET. A missing key yields null in its position, so the result has the same length as
     *      the key list. The keys go through the JavaScript string conversion of a variadic
     *      argument: a number is rejected with error 20005 and a Buffer is decoded as UTF-8
     *      text. The values are Buffers.
     *
     *      Example — a missing key keeps its position as null:
     *      ```JavaScript
     *      // requires: redis
     *      const db = require('db');
     *      const rdb = db.openRedis('redis://127.0.0.1:6379');
     *
     *      rdb.set('first', 'alice');
     *      const values = rdb.mget('first', 'missing');
     *      console.log(values[0].toString(), values[1]); // alice null
     *
     *      rdb.del('first');
     *      rdb.close();
     *      ```
     *
     *      @param keys the array of keys to read
     *      @return an array with one Buffer or null per key, in the given order
     *
     */
    mget(keys: any[]): (Class_Buffer | null)[];

    /**
     * @description Returns the values of the given keys, one element per key
     *
     *      MGET. This is the flat form of mget(Array); the two are the same command and both
     *      follow the string conversion described there.
     *
     *      @param keys the keys to read, as a flat argument list
     *      @return an array with one Buffer or null per key, in the given order
     *
     */
    mget(...keys: any[]): (Class_Buffer | null)[];

    /**
     * @description Stores value at key and returns the previous value
     *
     *      GETSET. A missing key returns null and a key of any type is overwritten. The server
     *      deprecated GETSET in favor of SET with the GET modifier, but the command still works.
     *      key and value are sent byte-for-byte as Buffers.
     *
     *      @param key the key to write
     *      @param value the value to store
     *      @return the previous value as a Buffer, or null when key did not exist
     *
     */
    getset(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, value: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_Buffer;

    /**
     * @description Subtracts num from the integer stored at key
     *
     *      DECR when num is 1, DECRBY otherwise. The value is a signed 64-bit integer; a missing
     *      key is treated as 0, so decr('k', 5) on a new key returns -5. A value that is not an
     *      integer string fails with the server error. The member reports no overflow check on
     *      its own: the server reports the overflow error.
     *
     *      @param key the key to modify
     *      @param num the amount to subtract
     *      @return the value of key after the subtraction
     *
     */
    decr(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, num?: number): number;

    /**
     * @description Adds num to the integer stored at key
     *
     *      INCR when num is 1, INCRBY otherwise. The value is a signed 64-bit integer; a missing
     *      key is treated as 0, so incr('k') on a new key returns 1. A value that is not an
     *      integer string or an overflow fails with the server error.
     *
     *      @param key the key to modify
     *      @param num the amount to add
     *      @return the value of key after the addition
     *
     */
    incr(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, num?: number): number;

    /**
     * @description Sets or clears one bit of the string stored at key
     *
     *      SETBIT. value must be 0 or 1; the string is grown with zero bytes when offset lies
     *      beyond its end, and the server limits the offset to 2^32 - 1. A key holding another
     *      type fails with the server error. The previous bit is returned.
     *
     *      @param key the key to modify
     *      @param offset the bit offset to modify
     *      @param value the bit to store, 0 or 1
     *      @return the previous bit at the offset
     *
     */
    setBit(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, offset: number, value: number): number;

    /**
     * @description Returns one bit of the string stored at key
     *
     *      GETBIT. A missing key and an offset beyond the end of the string both return 0.
     *
     *      @param key the key to read
     *      @param offset the bit offset to read
     *      @return the bit at the offset, 0 or 1
     *
     */
    getBit(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, offset: number): number;

    /**
     * @description Checks whether the given key exists
     *
     *      EXISTS. A key of any type counts; the member checks one key per call (the server
     *      command accepts several), and the count is reduced to a boolean.
     *
     *      @param key the key to test
     *      @return true when the key exists, false otherwise
     *
     */
    exists(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): boolean;

    /**
     * @description Returns the type of the value stored at key
     *
     *      TYPE. A missing key reports `none`; the other values are `string`, `list`, `set`,
     *      `zset`, `hash` and `stream` (Redis 5 and later). Use it before calling a typed command
     *      on a key that may hold another type.
     *
     *      @param key the key to query
     *      @return the type name, `none` when key does not exist
     *
     */
    type(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): string;

    /**
     * @description Returns the keys matching a glob pattern
     *
     *      KEYS. The pattern supports `*`, `?`, character classes (`[abc]`, `[^a]`, `[a-z]`) and
     *      the backslash escape, and it matches the whole key name. The result is an array of
     *      Buffer names in unspecified order. Redis is single-threaded, so KEYS walks the whole
     *      keyspace while every other client waits: use `command('scan', '0')` on a large
     *      production database.
     *
     *      Example — collect the keys of one namespace:
     *      ```JavaScript
     *      // requires: redis
     *      const db = require('db');
     *      const rdb = db.openRedis('redis://127.0.0.1:6379');
     *
     *      rdb.mset('user:1', 'alice', 'user:2', 'bob', 'session:1', 'token');
     *      const names = rdb.keys('user:*');
     *      console.log(names.length); // 2
     *      console.log(names[0].toString().indexOf('user:') === 0); // true
     *
     *      rdb.del('user:1', 'user:2', 'session:1');
     *      rdb.close();
     *      ```
     *
     *      @param pattern the glob pattern to match
     *      @return an array of Buffer key names
     *
     */
    keys(pattern: string): Class_Buffer[];

    /**
     * @description Deletes the given keys
     *
     *      DEL. Missing keys are ignored; the number of removed keys is returned. The keys go
     *      through the JavaScript string conversion of a variadic argument: a number is rejected
     *      with error 20005 and a Buffer is decoded as UTF-8 text.
     *
     *      @param keys the array of keys to delete
     *      @return the number of keys that were removed
     *
     */
    del(keys: any[]): number;

    /**
     * @description Deletes the given keys
     *
     *      DEL. This is the flat form of del(Array); the two are the same command and both follow
     *      the string conversion described there.
     *
     *      @param keys the keys to delete, as a flat argument list
     *      @return the number of keys that were removed
     *
     */
    del(...keys: any[]): number;

    /**
     * @description Sets a time to live for key, after which the key is deleted
     *
     *      PEXPIRE. The ttl is in milliseconds; it replaces an existing time to live, and a
     *      non-positive value deletes the key immediately. The member returns whether the key
     *      existed, which is true even when the new ttl deletes it right away.
     *
     *      Example — set, inspect and remove an expiry:
     *      ```JavaScript
     *      // requires: redis
     *      const db = require('db');
     *      const rdb = db.openRedis('redis://127.0.0.1:6379');
     *
     *      rdb.set('cache', 'value');
     *      console.log(rdb.ttl('cache')); // -1 - no expiry was set
     *      console.log(rdb.expire('cache', 1000)); // true
     *      console.log(rdb.ttl('cache') > 0); // true
     *      console.log(rdb.persist('cache')); // true - the expiry was removed
     *      console.log(rdb.ttl('cache')); // -1
     *
     *      rdb.del('cache');
     *      rdb.close();
     *      ```
     *
     *      @param key the key to expire
     *      @param ttl the time to live in milliseconds
     *      @return true when the key existed, false when it did not
     *
     */
    expire(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, ttl: number): boolean;

    /**
     * @description Returns the remaining time to live of key in milliseconds
     *
     *      PTTL. The result is -2 when the key does not exist, -1 when the key exists without a
     *      time to live and the remaining milliseconds otherwise.
     *
     *      @param key the key to query
     *      @return the remaining time to live in milliseconds, -1 or -2 as described
     *
     */
    ttl(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Removes the time to live of key, making it persistent
     *
     *      PERSIST. The member returns true when a time to live was removed and false when the
     *      key does not exist or had none.
     *
     *      @param key the key to persist
     *      @return true when the key was volatile and is now persistent
     *
     */
    persist(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): boolean;

    /**
     * @description Renames key to newkey, the source is deleted
     *
     *      RENAME. An existing newkey is overwritten regardless of its type, and the command
     *      fails with the server error when key does not exist or when key and newkey are equal.
     *      No result is reported.
     *
     *      @param key the key to rename
     *      @param newkey the destination key name
     *
     */
    rename(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, newkey: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): void;

    /**
     * @description Renames key to newkey only when newkey does not exist
     *
     *      RENAMENX. The member returns false when newkey already exists and fails with the
     *      server error when key does not exist.
     *
     *      @param key the key to rename
     *      @param newkey the destination key name
     *      @return true when the rename happened, false when newkey already existed
     *
     */
    renameNX(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, newkey: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): boolean;

    /**
     * @description Subscribes func to a channel
     *
     *      SUBSCRIBE channel. func is called with the channel name and the message, both as
     *      Buffers, each time a message arrives on the channel; delivery happens on the event
     *      loop, so the calling fiber may continue or sleep. Registering the same function again
     *      for the same channel adds a second listener and does not send another SUBSCRIBE, so
     *      the function is then called once per registration for every message.
     *
     *      The first sub or psub switches the connection to subscriber mode: from then on other
     *      commands on this object fail with 20009 and the connection can only be closed. Use a
     *      second connection for pub and for ordinary commands.
     *
     *      @param channel the channel to subscribe to
     *      @param func the callback invoked as func(channel, message)
     *
     */
    sub(channel: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, func: (channel: Class_Buffer, message: Class_Buffer)=>void): void;

    /**
     * @description Subscribes one callback to each channel of a map
     *
     *      SUBSCRIBE with every property of map: the property names are the channels and the
     *      property values the callback functions. The whole map is sent as one command. A
     *      property value that is not a function fails with error 20004 before anything is sent.
     *
     *      @param map the channel/callback map
     *
     */
    sub(map: FIBJS.EventMap): void;

    /**
     * @description Removes every callback of a channel
     *
     *      UNSUBSCRIBE channel. All registrations of the channel are dropped and one UNSUBSCRIBE
     *      is sent even when the channel had no callback.
     *
     *      @param channel the channel to unsubscribe from
     *
     */
    unsub(channel: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): void;

    /**
     * @description Removes one callback registration of a channel
     *
     *      Removes the registration made by one sub() call. The UNSUBSCRIBE command is sent only
     *      when the last registration of the channel is removed, so the server keeps sending the
     *      channel while other callbacks remain.
     *
     *      @param channel the channel to unsubscribe from
     *      @param func the callback registered by sub()
     *
     */
    unsub(channel: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, func: (channel: Class_Buffer, message: Class_Buffer)=>void): void;

    /**
     * @description Removes every callback of several channels
     *
     *      UNSUBSCRIBE with all the channels in one command; every registration of each channel is
     *      dropped.
     *
     *      @param channels the array of channels to unsubscribe from
     *
     */
    unsub(channels: any[]): void;

    /**
     * @description Removes the listed callbacks of several channels
     *
     *      The property names of map are the channels and the property values the callbacks to
     *      remove. An UNSUBSCRIBE with the affected channels is sent when at least one
     *      registration was removed.
     *
     *      @param map the channel/callback map
     *
     */
    unsub(map: FIBJS.EventMap): void;

    /**
     * @description Subscribes func to every channel matching a pattern
     *
     *      PSUBSCRIBE pattern. The pattern uses the Redis glob syntax; func is called with the
     *      channel name, the message and the pattern that matched, all as Buffers. The rules of
     *      sub() apply: a repeated registration adds a listener without another command, and the
     *      first subscription switches the connection to subscriber mode.
     *
     *      @param pattern the glob pattern of channels to subscribe to
     *      @param func the callback invoked as func(channel, message, pattern)
     *
     */
    psub(pattern: string, func: (channel: Class_Buffer, message: Class_Buffer, pattern: Class_Buffer)=>void): void;

    /**
     * @description Subscribes one callback to each channel pattern of a map
     *
     *      PSUBSCRIBE with every property of map: the property names are the patterns and the
     *      property values the callback functions, in one command. A property value that is not a
     *      function fails with error 20004 before anything is sent.
     *
     *      @param map the pattern/callback map
     *
     */
    psub(map: FIBJS.EventMap): void;

    /**
     * @description Removes every callback of a pattern
     *
     *      PUNSUBSCRIBE pattern. All registrations of the pattern are dropped and one
     *      PUNSUBSCRIBE is sent.
     *
     *      @param pattern the pattern to unsubscribe from
     *
     */
    unpsub(pattern: string): void;

    /**
     * @description Removes one callback registration of a pattern
     *
     *      Removes the registration made by one psub() call; the PUNSUBSCRIBE command is sent only
     *      when the last registration of the pattern is removed.
     *
     *      @param pattern the pattern to unsubscribe from
     *      @param func the callback registered by psub()
     *
     */
    unpsub(pattern: string, func: (channel: Class_Buffer, message: Class_Buffer, pattern: Class_Buffer)=>void): void;

    /**
     * @description Removes every callback of several patterns
     *
     *      PUNSUBSCRIBE with all the patterns in one command.
     *
     *      @param patterns the array of patterns to unsubscribe from
     *
     */
    unpsub(patterns: any[]): void;

    /**
     * @description Removes the listed callbacks of several patterns
     *
     *      The property names of map are the patterns and the property values the callbacks to
     *      remove. A PUNSUBSCRIBE with the affected patterns is sent when at least one
     *      registration was removed.
     *
     *      @param map the pattern/callback map
     *
     */
    unpsub(map: FIBJS.EventMap): void;

    /**
     * @description Event fired when the subscriber connection fails
     *
     *      The handler is assigned through the `onsuberror` property (there is no on() method on
     *      this object) and is called with no arguments when a subscription command reports a
     *      server error or the network breaks. The subscriptions of the connection are dead from
     *      that point on: close the connection and open a new one to subscribe again.
     *
     */
    onsuberror: (()=>void) | null;

    /**
     * @description Publishes a message to a channel
     *
     *      PUBLISH. The number of clients that received the message is returned: 0 when nobody is
     *      subscribed, and pattern subscribers count as receivers. Publishing happens on a
     *      normal connection - a connection in subscriber mode cannot publish. channel and
     *      message are sent byte-for-byte as Buffers.
     *
     *      @param channel the channel to publish to
     *      @param message the message to publish
     *      @return the number of clients that received the message
     *
     */
    pub(channel: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, message: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Returns the RedisHash view bound to key
     *
     *      The view is a local object: no command is sent until one of its members runs, and the
     *      key is captured at call time (as bytes, so a Buffer key is used as given). The view
     *      maps its members to the HSET/HGET/HINCRBY family; see the RedisHash class for the
     *      details.
     *
     *      Example — a view sends nothing until it is used:
     *      ```JavaScript
     *      // requires: redis
     *      const db = require('db');
     *      const rdb = db.openRedis('redis://127.0.0.1:6379');
     *
     *      const user = rdb.getHash('user:1'); // no command is sent
     *      user.set('name', 'alice'); // HSET user:1 name alice
     *      console.log(rdb.type('user:1')); // hash
     *      console.log(user.get('name').toString()); // alice
     *
     *      rdb.del('user:1');
     *      rdb.close();
     *      ```
     *
     *      @param key the key the view is bound to
     *      @return the RedisHash view
     *
     */
    getHash(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_RedisHash;

    /**
     * @description Returns the RedisList view bound to key
     *
     *      The view is a local object: no command is sent until one of its members runs, and the
     *      key is captured at call time. It maps its members to the LPUSH/RPUSH/LRANGE family;
     *      see the RedisList class for the details.
     *
     *      @param key the key the view is bound to
     *      @return the RedisList view
     *
     */
    getList(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_RedisList;

    /**
     * @description Returns the RedisSet view bound to key
     *
     *      The view is a local object: no command is sent until one of its members runs, and the
     *      key is captured at call time. See the RedisSet class for the members.
     *
     *      @param key the key the view is bound to
     *      @return the RedisSet view
     *
     */
    getSet(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_RedisSet;

    /**
     * @description Returns the RedisSortedSet view bound to key
     *
     *      The view is a local object: no command is sent until one of its members runs, and the
     *      key is captured at call time. See the RedisSortedSet class for the members.
     *
     *      @param key the key the view is bound to
     *      @return the RedisSortedSet view
     *
     */
    getSortedSet(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_RedisSortedSet;

    /**
     * @description Serializes the value stored at key
     *
     *      DUMP. The result is the RDB payload as a Buffer and may hold arbitrary bytes; a
     *      missing key returns null. Feed the payload to restore to rebuild the key.
     *
     *      @param key the key to serialize
     *      @return the payload as a Buffer, or null when key does not exist
     *
     */
    dump(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Class_Buffer;

    /**
     * @description Rebuilds a key from a payload produced by dump
     *
     *      RESTORE key ttl data. The ttl is in milliseconds and 0 keeps the key persistent; the
     *      payload is sent byte-for-byte, so a Buffer from dump round-trips unchanged. The server
     *      rejects the command with ERR_INVALID_STATE when the key already exists or when the payload
     *      is not a valid dump. No result is reported.
     *
     *      @param key the key to rebuild
     *      @param data the payload returned by dump
     *      @param ttl the time to live in milliseconds; 0 keeps the key forever
     *
     */
    restore(key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, ttl?: number): void;

    /**
     * @description Closes the connection
     *
     *      The socket is released and every command on the object afterwards fails with 20009;
     *      close is also the only command accepted by a connection in subscriber mode. The member
     *      is not idempotent: a second close reports `Redis: connection is closed.` with number
     *      20009.
     *
     */
    close(): void;

}

