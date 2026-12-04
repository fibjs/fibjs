/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/StreamReader.d.ts" />
/**
 * @description The abstract byte-stream base class shared by every fibjs stream object
 *
 * Stream defines the common byte-stream interface used across the runtime:
 * reading (`read`, `readBuffer`, `readAll`), writing (`write`, `writeBuffer`,
 * `end`), events (`data`, `readable`, `end`, `finish`, `close`, `error`,
 * `drain`), data movement (`copyTo`, `pipe`, `unpipe`) and lifecycle control
 * (`flush`, `close`, `destroy`, `ref`, `unref`). It cannot be constructed
 * directly; concrete classes put a transport or a storage behind the interface.
 *
 * The concrete stream classes:
 *  - `MemoryStream`, `RangeStream` and `BufferedStream` from the `io` module;
 *  - `FileStream` behind `fs.openFile`, `fs.createReadStream` and
 *    `fs.createWriteStream`, plus the `RangeStream` window of a read stream;
 *  - `Socket`/`TLSSocket` from `net`/`tls`, `Http2Stream`, and the TTY streams
 *    of the `tty` module;
 *  - HTTP bodies, child process stdio and the process standard streams;
 *  - `ZlibStream` codec streams returned by the `zlib` helpers.
 *
 * Obtained from:
 *  - `new io.MemoryStream()` — an in-memory duplex stream;
 *  - `new io.BufferedStream(stm)`, `new io.RangeStream(stm, ...)` — wrappers;
 *  - `fs.createReadStream(path[, options])` / `fs.createWriteStream(...)` —
 *    file-backed streams (`fs.openFile` returns a seekable one);
 *  - `new net.Socket(net.AF_INET)` after `connect` or `accept` — a TCP stream;
 *  - `new zlib.Gzip()` / `new zlib.Inflate()` — compression streams;
 *  - `process.stdin`/`stdout`/`stderr`, child process stdio and HTTP message
 *    bodies — streams owned by the runtime.
 *
 * Concepts:
 *
 *  - **Pull reading**: without events the stream is in pull mode, and `read`/
 *    `readBuffer` ask the device for one chunk and wait for it. File and socket
 *    streams wait until the requested number of bytes is available or the peer
 *    ends; MemoryStream returns what it holds and never blocks. `readAll` loops
 *    until the end of the stream. `read` returns null at the end of the stream
 *    or on a broken connection.
 *  - **Push reading**: attaching a `data` or `readable` listener (or calling
 *    `resume`) switches the stream to flowing mode, in which the runtime reads
 *    ahead into an internal queue and emits `data`, or fills the queue and emits
 *    `readable`; `read`/`read(n)` then return immediately from that queue. The
 *    switch is permanent: `pause` stops delivery but does not return to pull
 *    mode.
 *  - **Call styles**: every async member accepts the direct call (`const chunk =
 *    stm.read(4)`), a trailing callback (`stm.read(4, (err, chunk) => {})`) and
 *    the promise form through `await`. The direct form returns the documented
 *    value when the operation completes without waiting, otherwise it waits for
 *    the operation in the current fiber.
 *  - **Encoding**: `setEncoding` installs a decoder used by `read` and by the
 *    `data` event, so they return strings; `readBuffer`, `readAll` and
 *    StreamReader always return Buffers.
 *  - **Back pressure**: `write` returns false when the queued bytes reach the
 *    write high-water mark (16384 bytes); stop writing and wait for the `drain`
 *    event before writing more. `pipe` applies the same rule to its destination
 *    and pauses the source while the destination is full.
 *  - **End of stream**: the read flow emits `end` at the end of the stream;
 *    when the write side has finished as well the stream auto-closes and emits
 *    `close`. A flowing read that ends emits `end`, `finish` and `close`; a
 *    plain `close()` call releases the handle without emitting `close`.
 *  - **Destroy**: `destroy([err])` marks the stream unusable, optionally emits
 *    `error` (with the supplied value, usually an Error) and then `close`; it is
 *    idempotent. `ref`/`unref` control whether pending stream work keeps the
 *    fibjs process alive.
 *
 * Example 1 — write, rewind and read an in-memory stream:
 * ```JavaScript
 * const io = require('io');
 *
 * const stm = new io.MemoryStream();
 * stm.write(Buffer.from('hello '));
 * stm.write('world');
 * stm.rewind();
 *
 * console.log(stm.read(5).toString()); // hello
 * console.log(stm.readAll().toString()); // world
 * ```
 *
 * Example 2 — copy a file into another file:
 * ```JavaScript
 * const fs = require('fs');
 * const os = require('os');
 * const path = require('path');
 *
 * const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-stream-'));
 * const src = path.join(dir, 'src.txt');
 * const dst = path.join(dir, 'dst.txt');
 * fs.writeFile(src, 'streamed file content');
 *
 * const reader = fs.createReadStream(src);
 * const writer = fs.createWriteStream(dst);
 * console.log(reader.copyTo(writer)); // 21
 * writer.close();
 *
 * console.log(fs.readFile(dst, 'utf8')); // streamed file content
 * fs.rmSync(dir, { recursive: true, force: true });
 * ```
 *
 * Example 3 — read everything a TCP peer sends:
 * ```JavaScript
 * const net = require('net');
 *
 * const server = new net.Socket(net.AF_INET);
 * server.bind(0);
 * server.listen();
 *
 * const client = new net.Socket(net.AF_INET);
 * client.connect(server.localPort, '127.0.0.1');
 * const conn = server.accept();
 *
 * conn.write('Hello from the server');
 * conn.close();
 *
 * console.log(client.readAll().toString()); // Hello from the server
 *
 * server.close();
 * ```
 *
 */
declare class Class_Stream extends Class_EventEmitter {
    /**
     * @description Queries the file descriptor value of the Stream
     *
     *      Only streams backed by an operating-system handle implement it:
     *      FileStream (and the streams returned by fs.openFile, fs.createReadStream
     *      and fs.createWriteStream) reports the file descriptor, net.Socket and
     *      TLSSocket the socket descriptor and the process standard streams 0/1/2.
     *      Streams without a handle (MemoryStream, RangeStream, BufferedStream) throw
     *      [20009] when the property is read.
     *
     */
    readonly fd: number;

    /**
     * @description Queries whether the stream is writable
     *
     *      This reports whether the stream has not
     *      ended, not whether the device accepts writes. It stays true after end()
     *      and close() and turns false only when the flowing read loop reaches the
     *      end of the stream or destroy() is called. Test the results of write()
     *      and end() and watch the events instead of relying on this flag.
     *
     */
    readonly writable: boolean;

    /**
     * @description Queries whether the stream is readable
     *
     *      Compatibility flag with the same caveats as `writable`: true until the
     *      flowing read loop reaches the end of the stream or destroy() is called.
     *      It does not track pause(), close(), or pull-mode reads that reached the
     *      end of the stream.
     *
     */
    readonly readable: boolean;

    /**
     * @description Queries the readable state object of the stream
     *
     *      A minimal compatibility view: an object with one `ended` property that
     *      mirrors the internal ended flag, which becomes true when the flowing read
     *      loop finishes or the stream is destroyed.
     *
     */
    readonly _readableState: FIBJS.GeneralObject;

    /**
     * @description Queries the writable state object of the stream
     *
     *      Compatibility stub: it returns an empty object. Use the return value of write() and the `drain` event for
     *      back pressure instead.
     *
     */
    readonly _writableState: FIBJS.GeneralObject;

    /**
     * @description Reads data of the specified size from the stream
     *
     *      In pull mode (no data/readable listener and no resume) the call asks the
     *      device for one chunk: file and socket streams wait until `bytes` bytes are
     *      available or the stream ends, while MemoryStream returns the bytes it holds
     *      (fewer than `bytes` is possible) without blocking. In flowing mode the data
     *      has already been read ahead, so the call returns from the internal queue:
     *      with `bytes` <= 0 all buffered data is merged into one Buffer, with
     *      `bytes` > 0 exactly `bytes` are required, otherwise null. The result is a
     *      Buffer, or a string when setEncoding was called; null is returned at the
     *      end of the stream, on a broken connection or when a flowing read cannot be
     *      satisfied. read(0) returns null. The call styles are `stm.read(4)`,
     *      `stm.read(4, (err, data) => {})` and `await stm.read(4)`.
     *
     *      Example — read by size until the stream ends:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('0123456789'));
     *      stm.rewind();
     *
     *      console.log(stm.read(4).toString()); // 0123
     *      console.log(stm.read(4).toString()); // 4567
     *      console.log(stm.read(4).toString()); // 89: the stream ends first
     *      console.log(stm.read()); // null at the end of the stream
     *      ```
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return the data read from the stream; a string when an encoding is set,
     *      otherwise a Buffer; null when there is no data to read
     *
     */
    read(bytes?: number): Class_Buffer | string | null;

    read(callback: (err: Error | undefined | null, retVal: Class_Buffer | string | null)=>any): void;

    read(bytes: number, callback: (err: Error | undefined | null, retVal: Class_Buffer | string | null)=>any): void;

    /**
     * @description Reads data of the specified size from the stream
     *
     *      In pull mode (no data/readable listener and no resume) the call asks the
     *      device for one chunk: file and socket streams wait until `bytes` bytes are
     *      available or the stream ends, while MemoryStream returns the bytes it holds
     *      (fewer than `bytes` is possible) without blocking. In flowing mode the data
     *      has already been read ahead, so the call returns from the internal queue:
     *      with `bytes` <= 0 all buffered data is merged into one Buffer, with
     *      `bytes` > 0 exactly `bytes` are required, otherwise null. The result is a
     *      Buffer, or a string when setEncoding was called; null is returned at the
     *      end of the stream, on a broken connection or when a flowing read cannot be
     *      satisfied. read(0) returns null. The call styles are `stm.read(4)`,
     *      `stm.read(4, (err, data) => {})` and `await stm.read(4)`.
     *
     *      Example — read by size until the stream ends:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('0123456789'));
     *      stm.rewind();
     *
     *      console.log(stm.read(4).toString()); // 0123
     *      console.log(stm.read(4).toString()); // 4567
     *      console.log(stm.read(4).toString()); // 89: the stream ends first
     *      console.log(stm.read()); // null at the end of the stream
     *      ```
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return the data read from the stream; a string when an encoding is set,
     *      otherwise a Buffer; null when there is no data to read
     *
     */
    readSync(bytes?: number): Class_Buffer | string | null;

    /**
     * @description Reads data of the specified size from the stream
     *
     *      In pull mode (no data/readable listener and no resume) the call asks the
     *      device for one chunk: file and socket streams wait until `bytes` bytes are
     *      available or the stream ends, while MemoryStream returns the bytes it holds
     *      (fewer than `bytes` is possible) without blocking. In flowing mode the data
     *      has already been read ahead, so the call returns from the internal queue:
     *      with `bytes` <= 0 all buffered data is merged into one Buffer, with
     *      `bytes` > 0 exactly `bytes` are required, otherwise null. The result is a
     *      Buffer, or a string when setEncoding was called; null is returned at the
     *      end of the stream, on a broken connection or when a flowing read cannot be
     *      satisfied. read(0) returns null. The call styles are `stm.read(4)`,
     *      `stm.read(4, (err, data) => {})` and `await stm.read(4)`.
     *
     *      Example — read by size until the stream ends:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('0123456789'));
     *      stm.rewind();
     *
     *      console.log(stm.read(4).toString()); // 0123
     *      console.log(stm.read(4).toString()); // 4567
     *      console.log(stm.read(4).toString()); // 89: the stream ends first
     *      console.log(stm.read()); // null at the end of the stream
     *      ```
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return the data read from the stream; a string when an encoding is set,
     *      otherwise a Buffer; null when there is no data to read
     *
     */
    readAsync(bytes?: number): Promise<Class_Buffer | string | null>;

    /**
     * @description Reads data of the specified size from the stream, returned as a Buffer
     *
     *      Identical to `read` except that the result is always a Buffer: setEncoding
     *      and the text decoder do not apply. Use it when the consumer needs binary
     *      data regardless of the stream encoding.
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return returns the Buffer data read from the stream; null when there is no data to read
     *
     */
    readBuffer(bytes?: number): Class_Buffer | null;

    readBuffer(callback: (err: Error | undefined | null, retVal: Class_Buffer | null)=>any): void;

    readBuffer(bytes: number, callback: (err: Error | undefined | null, retVal: Class_Buffer | null)=>any): void;

    /**
     * @description Reads data of the specified size from the stream, returned as a Buffer
     *
     *      Identical to `read` except that the result is always a Buffer: setEncoding
     *      and the text decoder do not apply. Use it when the consumer needs binary
     *      data regardless of the stream encoding.
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return returns the Buffer data read from the stream; null when there is no data to read
     *
     */
    readBufferSync(bytes?: number): Class_Buffer | null;

    /**
     * @description Reads data of the specified size from the stream, returned as a Buffer
     *
     *      Identical to `read` except that the result is always a Buffer: setEncoding
     *      and the text decoder do not apply. Use it when the consumer needs binary
     *      data regardless of the stream encoding.
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return returns the Buffer data read from the stream; null when there is no data to read
     *
     */
    readBufferAsync(bytes?: number): Promise<Class_Buffer | null>;

    /**
     * @description Reads all remaining data from the stream
     *
     *      Reads until the end of the stream and returns everything in one Buffer, or
     *      null when no byte could be read (an empty stream is already at its end).
     *      setEncoding is ignored. For a live socket the call waits until the peer
     *      closes the connection; in flowing mode the read loop is already consuming
     *      the device, so collect the `data` chunks instead.
     *
     *      Example — read a whole stream and detect its end:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('all at once'));
     *      stm.rewind();
     *      stm.setEncoding('utf8'); // readAll ignores the encoding
     *
     *      const all = stm.readAll();
     *      console.log(Buffer.isBuffer(all), all.toString()); // true all at once
     *      console.log(stm.readAll()); // null: the stream is at its end
     *      ```
     *
     *      @return the data read from the stream; null when nothing was read or the
     *      connection is interrupted
     *
     */
    readAll(): Class_Buffer | null;

    readAll(callback: (err: Error | undefined | null, retVal: Class_Buffer | null)=>any): void;

    /**
     * @description Reads all remaining data from the stream
     *
     *      Reads until the end of the stream and returns everything in one Buffer, or
     *      null when no byte could be read (an empty stream is already at its end).
     *      setEncoding is ignored. For a live socket the call waits until the peer
     *      closes the connection; in flowing mode the read loop is already consuming
     *      the device, so collect the `data` chunks instead.
     *
     *      Example — read a whole stream and detect its end:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('all at once'));
     *      stm.rewind();
     *      stm.setEncoding('utf8'); // readAll ignores the encoding
     *
     *      const all = stm.readAll();
     *      console.log(Buffer.isBuffer(all), all.toString()); // true all at once
     *      console.log(stm.readAll()); // null: the stream is at its end
     *      ```
     *
     *      @return the data read from the stream; null when nothing was read or the
     *      connection is interrupted
     *
     */
    readAllSync(): Class_Buffer | null;

    /**
     * @description Reads all remaining data from the stream
     *
     *      Reads until the end of the stream and returns everything in one Buffer, or
     *      null when no byte could be read (an empty stream is already at its end).
     *      setEncoding is ignored. For a live socket the call waits until the peer
     *      closes the connection; in flowing mode the read loop is already consuming
     *      the device, so collect the `data` chunks instead.
     *
     *      Example — read a whole stream and detect its end:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('all at once'));
     *      stm.rewind();
     *      stm.setEncoding('utf8'); // readAll ignores the encoding
     *
     *      const all = stm.readAll();
     *      console.log(Buffer.isBuffer(all), all.toString()); // true all at once
     *      console.log(stm.readAll()); // null: the stream is at its end
     *      ```
     *
     *      @return the data read from the stream; null when nothing was read or the
     *      connection is interrupted
     *
     */
    readAllAsync(): Promise<Class_Buffer | null>;

    /**
     * @description Sets the encoding of the stream; subsequent read() calls return strings
     *
     *      Installs a streaming decoder used by `read` and by the `data` event, so
     *      incomplete multi-byte sequences that straddle two chunks decode correctly.
     *      `readBuffer`, `readAll` and StreamReader keep returning Buffers. The
     *      decoder understands the text labels 'utf8', 'ascii', 'latin1' and
     *      'utf16le' (and their aliases); other names, including 'hex', 'base64' and
     *      'ucs2', are accepted here but decode to empty strings, and null or a
     *      non-string throws [20005]. Returns the stream itself for chaining.
     *
     *      Example — switch to text reads, then back to binary:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('hello'));
     *      stm.rewind();
     *      stm.setEncoding('utf8');
     *
     *      console.log(stm.read()); // hello: read returns a string
     *      stm.rewind();
     *      console.log(stm.readBuffer().toString()); // hello: readBuffer stays binary
     *      ```
     *
     *      @param encoding the encoding to use, such as 'utf8', 'ascii', 'latin1' or 'utf16le'
     *      @return returns the current stream object
     *
     */
    setEncoding(encoding: string): Class_Stream;

    /**
     * @description Writes the given binary data to the stream
     *
     *      Queues the buffer and returns undefined (unlike `write`, no back-pressure
     *      flag is reported); the direct call waits for the chunk to be written. The
     *      string overload encodes the text as utf8, with no encoding argument.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBuffer(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): void;

    writeBuffer(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Writes the given binary data to the stream
     *
     *      Queues the buffer and returns undefined (unlike `write`, no back-pressure
     *      flag is reported); the direct call waits for the chunk to be written. The
     *      string overload encodes the text as utf8, with no encoding argument.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): void;

    /**
     * @description Writes the given binary data to the stream
     *
     *      Queues the buffer and returns undefined (unlike `write`, no back-pressure
     *      flag is reported); the direct call waits for the chunk to be written. The
     *      string overload encodes the text as utf8, with no encoding argument.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<void>;

    /**
     * @description Writes the given binary data to the stream; a string data is encoded as utf8
     *
     *      String form of `writeBuffer`: the text is encoded with utf8 and queued as
     *      binary data.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBuffer(data: string): void;

    writeBuffer(data: string, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Writes the given binary data to the stream; a string data is encoded as utf8
     *
     *      String form of `writeBuffer`: the text is encoded with utf8 and queued as
     *      binary data.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferSync(data: string): void;

    /**
     * @description Writes the given binary data to the stream; a string data is encoded as utf8
     *
     *      String form of `writeBuffer`: the text is encoded with utf8 and queued as
     *      binary data.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferAsync(data: string): Promise<void>;

    writeBuffer(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): void;

    writeBuffer(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, callback: (err: Error | undefined | null)=>any): void;

    writeBufferSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): void;

    writeBufferAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<void>;

    /**
     * @description Writes the given data to the stream
     *
     *      Queues the data and reports back pressure: returns
     *      false when the queued bytes reach the write high-water mark (16384 bytes)
     *      and the caller should wait for the 'drain' event before writing more;
     *      returns true while the queue has room. Writes are queued in FIFO order and
     *      flushed one at a time. The direct call returns as soon as the chunk is
     *      queued, a trailing callback receives the flag as its second argument, and
     *      `await stm.write(data)` resolves to it. The encoding argument of the
     *      Buffer overload is ignored.
     *
     *      Example — stop writing when the queue is full and wait for drain:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      const full = stm.write(Buffer.alloc(16384)); // false: wait for 'drain'
     *      let drained = false;
     *      stm.on('drain', () => { drained = true; });
     *      coroutine.sleep(20);
     *
     *      console.log(full, drained, stm.write('more')); // false true true
     *      ```
     *
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): boolean;

    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null, retVal: boolean)=>any): void;

    /**
     * @description Writes the given data to the stream
     *
     *      Queues the data and reports back pressure: returns
     *      false when the queued bytes reach the write high-water mark (16384 bytes)
     *      and the caller should wait for the 'drain' event before writing more;
     *      returns true while the queue has room. Writes are queued in FIFO order and
     *      flushed one at a time. The direct call returns as soon as the chunk is
     *      queued, a trailing callback receives the flag as its second argument, and
     *      `await stm.write(data)` resolves to it. The encoding argument of the
     *      Buffer overload is ignored.
     *
     *      Example — stop writing when the queue is full and wait for drain:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      const full = stm.write(Buffer.alloc(16384)); // false: wait for 'drain'
     *      let drained = false;
     *      stm.on('drain', () => { drained = true; });
     *      coroutine.sleep(20);
     *
     *      console.log(full, drained, stm.write('more')); // false true true
     *      ```
     *
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): boolean;

    /**
     * @description Writes the given data to the stream
     *
     *      Queues the data and reports back pressure: returns
     *      false when the queued bytes reach the write high-water mark (16384 bytes)
     *      and the caller should wait for the 'drain' event before writing more;
     *      returns true while the queue has room. Writes are queued in FIFO order and
     *      flushed one at a time. The direct call returns as soon as the chunk is
     *      queued, a trailing callback receives the flag as its second argument, and
     *      `await stm.write(data)` resolves to it. The encoding argument of the
     *      Buffer overload is ignored.
     *
     *      Example — stop writing when the queue is full and wait for drain:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      const full = stm.write(Buffer.alloc(16384)); // false: wait for 'drain'
     *      let drained = false;
     *      stm.on('drain', () => { drained = true; });
     *      coroutine.sleep(20);
     *
     *      console.log(full, drained, stm.write('more')); // false true true
     *      ```
     *
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<boolean>;

    /**
     * @description Writes the given data to the stream
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored, because Buffer data is already binary.
     *
     *      @param data the data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): boolean;

    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string, callback: (err: Error | undefined | null, retVal: boolean)=>any): void;

    /**
     * @description Writes the given data to the stream
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored, because Buffer data is already binary.
     *
     *      @param data the data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): boolean;

    /**
     * @description Writes the given data to the stream
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored, because Buffer data is already binary.
     *
     *      @param data the data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<boolean>;

    /**
     * @description Writes the given string to the stream
     *
     *      Encodes the text with the given encoding (utf8 by default) and applies the
     *      same queue and back-pressure rules as the Buffer overload.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: string, encoding?: string): boolean;

    write(data: string, callback: (err: Error | undefined | null, retVal: boolean)=>any): void;

    write(data: string, encoding: string, callback: (err: Error | undefined | null, retVal: boolean)=>any): void;

    /**
     * @description Writes the given string to the stream
     *
     *      Encodes the text with the given encoding (utf8 by default) and applies the
     *      same queue and back-pressure rules as the Buffer overload.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: string, encoding?: string): boolean;

    /**
     * @description Writes the given string to the stream
     *
     *      Encodes the text with the given encoding (utf8 by default) and applies the
     *      same queue and back-pressure rules as the Buffer overload.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: string, encoding?: string): Promise<boolean>;

    /**
     * @description Switches the stream to flowing read mode
     *
     *      Starts the internal read loop: chunks are emitted through the `data`
     *      event, or buffered and announced through `readable`. The switch is
     *      permanent — pause() stops delivery, but the stream never returns to pull
     *      mode. Registering a data/readable listener starts the loop as well, so
     *      resume is only needed to restart delivery after pause. Returns the stream
     *      itself.
     *
     *      @return returns the current stream object
     *
     */
    resume(): Class_Stream;

    /**
     * @description Pauses the automatic read mode of the stream
     *
     *      Stops the flowing read loop after the current chunk: no further `data` or
     *      `readable` events are delivered until resume(). Data already buffered is
     *      kept. It has no effect in pull mode (before resume or a data/readable
     *      listener) and does not undo flowing mode. Returns the stream itself.
     *
     *      @return returns the current stream object
     *
     */
    pause(): Class_Stream;

    /**
     * @description Pipes stream data to the destination stream
     *
     *      Event-driven copy with back pressure: every `data` chunk of the source is
     *      written to the destination; when write() reports a full queue the source
     *      is paused until the destination emits `drain`. At the end of the source
     *      the destination is ended (unless options.end is false); a source error is
     *      re-emitted on the destination, and a source close that is not an end
     *      destroys the destination. The destination receives a `pipe` event with the
     *      source as its argument. Only the `end` option is read; the other pipe options are ignored. Returns the destination for chaining, while the
     *      copy itself continues in the background — wait for the destination
     *      `finish`/`close` before reading its result. See copyTo for a bounded
     *      synchronous copy.
     *
     *      The destination may be a native Stream (a MemoryStream, a socket, ...) or
     *      a stream of the `node:stream` compatibility layer. Those are pure-JS
     *      objects without a native instance, so the parameter stays untyped on
     *      purpose: the destination only needs the write()/on()/emit() face the copy
     *      uses.
     *
     *      Example — pipe one stream into another:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('piped data'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      const returned = src.pipe(dst);
     *      coroutine.sleep(20);
     *      dst.rewind();
     *
     *      console.log(returned === dst); // true: pipe returns the destination
     *      console.log(dst.readAll().toString()); // piped data
     *      ```
     *
     *      @param destination the destination stream object: a native Stream or a node:stream compatible object
     *      @param options pipe options, optional; only `end` is read (default true,
     *      false leaves the destination open)
     *      @return returns the destination stream object, supporting chained calls
     *
     */
    pipe(destination: any, options?: {
        end?: boolean;
    }): any;

    /**
     * @description Removes all pipe destinations, or only the specified destination
     *
     *      Compatibility no-op in fibjs: a piped copy stops by itself when the source
     *      ends/errors/closes or the destination closes, and there is no way to
     *      detach one destination from an active pipe. The argument is accepted and
     *      ignored, and no `unpipe` event is emitted.
     *
     *      @param destination the specific writable destination to unpipe
     *
     */
    unpipe(destination?: Class_Stream | Class_StreamPromise): void;

    /**
     * @description Ends the stream operation
     *
     *      Flushes the queued writes so far and closes the write side, emitting
     *      `finish`; when the read side has ended as well the stream closes and emits
     *      `close`. The callback form receives null as its error argument, and
     *      `await stm.end()` resolves once the stream has been ended. Writing after
     *      end is not meaningful, because the stream is being closed. The end(data)
     *      and end(data, encoding) overloads write one last chunk, utf8 encoded by
     *      default, before the same shutdown. Returns the stream itself, so calls can
     *      be chained.
     *
     *      Example — end a write stream and observe its events:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-end-'));
     *      const file = path.join(dir, 'out.txt');
     *
     *      const stm = fs.createWriteStream(file);
     *      const events = [];
     *      stm.on('finish', () => events.push('finish'));
     *      stm.on('close', () => events.push('close'));
     *      stm.end('final data');
     *
     *      console.log(events.join(',')); // finish,close
     *      console.log(fs.readFile(file, 'utf8')); // final data
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @return returns the current stream object
     *
     */
    end(): Class_Stream;

    end(callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Ends the stream operation
     *
     *      Flushes the queued writes so far and closes the write side, emitting
     *      `finish`; when the read side has ended as well the stream closes and emits
     *      `close`. The callback form receives null as its error argument, and
     *      `await stm.end()` resolves once the stream has been ended. Writing after
     *      end is not meaningful, because the stream is being closed. The end(data)
     *      and end(data, encoding) overloads write one last chunk, utf8 encoded by
     *      default, before the same shutdown. Returns the stream itself, so calls can
     *      be chained.
     *
     *      Example — end a write stream and observe its events:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-end-'));
     *      const file = path.join(dir, 'out.txt');
     *
     *      const stm = fs.createWriteStream(file);
     *      const events = [];
     *      stm.on('finish', () => events.push('finish'));
     *      stm.on('close', () => events.push('close'));
     *      stm.end('final data');
     *
     *      console.log(events.join(',')); // finish,close
     *      console.log(fs.readFile(file, 'utf8')); // final data
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @return returns the current stream object
     *
     */
    endSync(): Class_Stream;

    /**
     * @description Ends the stream operation
     *
     *      Flushes the queued writes so far and closes the write side, emitting
     *      `finish`; when the read side has ended as well the stream closes and emits
     *      `close`. The callback form receives null as its error argument, and
     *      `await stm.end()` resolves once the stream has been ended. Writing after
     *      end is not meaningful, because the stream is being closed. The end(data)
     *      and end(data, encoding) overloads write one last chunk, utf8 encoded by
     *      default, before the same shutdown. Returns the stream itself, so calls can
     *      be chained.
     *
     *      Example — end a write stream and observe its events:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-end-'));
     *      const file = path.join(dir, 'out.txt');
     *
     *      const stm = fs.createWriteStream(file);
     *      const events = [];
     *      stm.on('finish', () => events.push('finish'));
     *      stm.on('close', () => events.push('close'));
     *      stm.end('final data');
     *
     *      console.log(events.join(',')); // finish,close
     *      console.log(fs.readFile(file, 'utf8')); // final data
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @return returns the current stream object
     *
     */
    endAsync(): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Writes the buffer as the final chunk and then ends the stream, with the
     *      same events and return value as `end()`.
     *
     *      @param data the file buffer data to write
     *      @return returns the current stream object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Class_Stream;

    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Writes the buffer as the final chunk and then ends the stream, with the
     *      same events and return value as `end()`.
     *
     *      @param data the file buffer data to write
     *      @return returns the current stream object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Class_Stream;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Writes the buffer as the final chunk and then ends the stream, with the
     *      same events and return value as `end()`.
     *
     *      @param data the file buffer data to write
     *      @return returns the current stream object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored.
     *
     *      @param data the file buffer data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return returns the current stream object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Class_Stream;

    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored.
     *
     *      @param data the file buffer data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return returns the current stream object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Class_Stream;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored.
     *
     *      @param data the file buffer data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return returns the current stream object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given string to the stream and ends the stream operation
     *
     *      Encodes the text with the given encoding (utf8 by default), writes it as
     *      the final chunk and then ends the stream.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current stream object
     *
     */
    end(data: string, encoding?: string): Class_Stream;

    end(data: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    end(data: string, encoding: string, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Writes the given string to the stream and ends the stream operation
     *
     *      Encodes the text with the given encoding (utf8 by default), writes it as
     *      the final chunk and then ends the stream.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current stream object
     *
     */
    endSync(data: string, encoding?: string): Class_Stream;

    /**
     * @description Writes the given string to the stream and ends the stream operation
     *
     *      Encodes the text with the given encoding (utf8 by default), writes it as
     *      the final chunk and then ends the stream.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current stream object
     *
     */
    endAsync(data: string, encoding?: string): Promise<Class_StreamPromise>;

    /**
     * @description Writes the file buffer content to the physical device
     *
     *      Compatibility call: MemoryStream and Socket return immediately, and for a
     *      FileStream the implementation only checks that the handle is still open
     *      (the underlying fflush is disabled), so it does not force data to disk.
     *      Buffered transports such as the process standard streams wait for their
     *      queued writes to be handed to the device. On a file stream whose handle is
     *      already closed it throws [20009] with "FileStream: file is closed.".
     *
     */
    flush(): void;

    flush(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Writes the file buffer content to the physical device
     *
     *      Compatibility call: MemoryStream and Socket return immediately, and for a
     *      FileStream the implementation only checks that the handle is still open
     *      (the underlying fflush is disabled), so it does not force data to disk.
     *      Buffered transports such as the process standard streams wait for their
     *      queued writes to be handed to the device. On a file stream whose handle is
     *      already closed it throws [20009] with "FileStream: file is closed.".
     *
     */
    flushSync(): void;

    /**
     * @description Writes the file buffer content to the physical device
     *
     *      Compatibility call: MemoryStream and Socket return immediately, and for a
     *      FileStream the implementation only checks that the handle is still open
     *      (the underlying fflush is disabled), so it does not force data to disk.
     *      Buffered transports such as the process standard streams wait for their
     *      queued writes to be handed to the device. On a file stream whose handle is
     *      already closed it throws [20009] with "FileStream: file is closed.".
     *
     */
    flushAsync(): Promise<void>;

    /**
     * @description Closes the current stream object
     *
     *      Releases the operating-system handle or the transport. A successful call
     *      does not emit 'close' by itself: the event comes from the auto-close after
     *      the read flow ends, from destroy() or from the runtime. Reading or writing
     *      a stream backed by a closed handle throws [20009]; MemoryStream and
     *      Socket tolerate a second close(), while a FileStream rejects later
     *      operations.
     *
     */
    close(): void;

    close(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Closes the current stream object
     *
     *      Releases the operating-system handle or the transport. A successful call
     *      does not emit 'close' by itself: the event comes from the auto-close after
     *      the read flow ends, from destroy() or from the runtime. Reading or writing
     *      a stream backed by a closed handle throws [20009]; MemoryStream and
     *      Socket tolerate a second close(), while a FileStream rejects later
     *      operations.
     *
     */
    closeSync(): void;

    /**
     * @description Closes the current stream object
     *
     *      Releases the operating-system handle or the transport. A successful call
     *      does not emit 'close' by itself: the event comes from the auto-close after
     *      the read flow ends, from destroy() or from the runtime. Reading or writing
     *      a stream backed by a closed handle throws [20009]; MemoryStream and
     *      Socket tolerate a second close(), while a FileStream rejects later
     *      operations.
     *
     */
    closeAsync(): Promise<void>;

    /**
     * @description Copies stream data to the destination stream
     *
     *      Copies at most `bytes` bytes (all remaining data by default) and returns
     *      the number of bytes actually copied; a count of 0 copies nothing. The copy
     *      runs in the current fiber and waits for the source to end when `bytes` is
     *      -1, which makes it a simple way to move a whole stream. The destination is
     *      not closed at the end (call end/close yourself), and a closed source or
     *      destination throws [20009]. Use pipe or stream.pipeline for the event-driven form.
     *
     *      Example — copy the first four bytes into another stream:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('0123456789'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      console.log(src.copyTo(dst, 4)); // 4
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // 0123
     *      ```
     *
     *      @param stm the destination stream object
     *      @param bytes the number of bytes to copy
     *      @return returns the number of bytes copied
     *
     */
    copyTo(stm: Class_Stream | Class_StreamPromise, bytes?: number): number;

    copyTo(stm: Class_Stream | Class_StreamPromise, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    copyTo(stm: Class_Stream | Class_StreamPromise, bytes: number, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Copies stream data to the destination stream
     *
     *      Copies at most `bytes` bytes (all remaining data by default) and returns
     *      the number of bytes actually copied; a count of 0 copies nothing. The copy
     *      runs in the current fiber and waits for the source to end when `bytes` is
     *      -1, which makes it a simple way to move a whole stream. The destination is
     *      not closed at the end (call end/close yourself), and a closed source or
     *      destination throws [20009]. Use pipe or stream.pipeline for the event-driven form.
     *
     *      Example — copy the first four bytes into another stream:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('0123456789'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      console.log(src.copyTo(dst, 4)); // 4
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // 0123
     *      ```
     *
     *      @param stm the destination stream object
     *      @param bytes the number of bytes to copy
     *      @return returns the number of bytes copied
     *
     */
    copyToSync(stm: Class_Stream | Class_StreamPromise, bytes?: number): number;

    /**
     * @description Copies stream data to the destination stream
     *
     *      Copies at most `bytes` bytes (all remaining data by default) and returns
     *      the number of bytes actually copied; a count of 0 copies nothing. The copy
     *      runs in the current fiber and waits for the source to end when `bytes` is
     *      -1, which makes it a simple way to move a whole stream. The destination is
     *      not closed at the end (call end/close yourself), and a closed source or
     *      destination throws [20009]. Use pipe or stream.pipeline for the event-driven form.
     *
     *      Example — copy the first four bytes into another stream:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('0123456789'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      console.log(src.copyTo(dst, 4)); // 4
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // 0123
     *      ```
     *
     *      @param stm the destination stream object
     *      @param bytes the number of bytes to copy
     *      @return returns the number of bytes copied
     *
     */
    copyToAsync(stm: Class_Stream | Class_StreamPromise, bytes?: number): Promise<number>;

    /**
     * @description Queries and binds the stream data event, equivalent to on("data", func);
     *
     *      Emitted for every chunk once the stream is in flowing mode; attaching this
     *      listener switches the stream to that mode. The payload is a Buffer, or a
     *      string when setEncoding was called (the parameter is declared as Buffer for
     *      the binary case). A `readable` workflow consumes the same data through
     *      read() and emits no data events.
     *
     *      @param data the data read
     *
     */
    on(event: "data", listener: (data: Class_Buffer)=>void): this;

    once(event: "data", listener: (data: Class_Buffer)=>void): this;

    off(event: "data", listener: (data: Class_Buffer)=>void): this;

    addListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    removeListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    addEventListener(event: "data", listener: (data: Class_Buffer)=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(event: "data", listener: (data: Class_Buffer)=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    prependOnceListener(event: "data", listener: (data: Class_Buffer)=>void): this;

    /**
     * @description Queries and binds the stream data event, equivalent to on("data", func);
     *
     *      Emitted for every chunk once the stream is in flowing mode; attaching this
     *      listener switches the stream to that mode. The payload is a Buffer, or a
     *      string when setEncoding was called (the parameter is declared as Buffer for
     *      the binary case). A `readable` workflow consumes the same data through
     *      read() and emits no data events.
     *
     *      @param data the data read
     *
     */
    ondata: ((data: Class_Buffer)=>void) | null;

    /**
     * @description Queries and binds the stream close event, equivalent to on("close", func);
     *
     *      Emitted once after the stream has been closed: at the end of a flowing
     *      read (auto destroy), after destroy(), or when the runtime closes the
     *      stream. A plain close() call releases the handle without emitting it.
     *
     */
    on(event: "close", listener: ()=>void): this;

    once(event: "close", listener: ()=>void): this;

    off(event: "close", listener: ()=>void): this;

    addListener(event: "close", listener: ()=>void): this;

    removeListener(event: "close", listener: ()=>void): this;

    addEventListener(event: "close", listener: ()=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(event: "close", listener: ()=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(event: "close", listener: ()=>void): this;

    prependOnceListener(event: "close", listener: ()=>void): this;

    /**
     * @description Queries and binds the stream close event, equivalent to on("close", func);
     *
     *      Emitted once after the stream has been closed: at the end of a flowing
     *      read (auto destroy), after destroy(), or when the runtime closes the
     *      stream. A plain close() call releases the handle without emitting it.
     *
     */
    onclose: (()=>void) | null;

    /**
     * @description Queries and binds the stream error event, equivalent to on("error", func);
     *
     *      Emitted when a read or write fails and by destroy(err). The payload is the
     *      error value, usually an Error object with `number` and `description`; the
     *      declared Integer parameter name is historical (destroy(err) emits exactly
     *      the value it was given, even a non-Error one).
     *
     *      @param code the error value, usually an Error object
     *
     */
    on(event: "error", listener: (code: number)=>void): this;

    once(event: "error", listener: (code: number)=>void): this;

    off(event: "error", listener: (code: number)=>void): this;

    addListener(event: "error", listener: (code: number)=>void): this;

    removeListener(event: "error", listener: (code: number)=>void): this;

    addEventListener(event: "error", listener: (code: number)=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(event: "error", listener: (code: number)=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(event: "error", listener: (code: number)=>void): this;

    prependOnceListener(event: "error", listener: (code: number)=>void): this;

    /**
     * @description Queries and binds the stream error event, equivalent to on("error", func);
     *
     *      Emitted when a read or write fails and by destroy(err). The payload is the
     *      error value, usually an Error object with `number` and `description`; the
     *      declared Integer parameter name is historical (destroy(err) emits exactly
     *      the value it was given, even a non-Error one).
     *
     *      @param code the error value, usually an Error object
     *
     */
    onerror: ((code: number)=>void) | null;

    /**
     * @description Gets a reader for the stream, compatible with ReadableStreamDefaultReader
     *
     *      Returns a new StreamReader that pulls chunks with read(). Each call creates
     *      an independent reader; fibjs does not enforce the single-reader lock of
     *      the Web Streams API, so coordinate access yourself. Creating a reader does
     *      not switch the stream to flowing mode. See StreamReader for the reader
     *      lifecycle.
     *
     *      Example — pull the chunks of a stream with a reader:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      (async () => {
     *          const stm = new io.MemoryStream();
     *          stm.write(Buffer.from('chunk'));
     *          stm.rewind();
     *
     *          const reader = stm.getReader();
     *          console.log((await reader.read()).value.toString()); // chunk
     *          console.log((await reader.read()).done); // true
     *      })();
     *      ```
     *
     *      @return returns a StreamReader object
     *
     */
    getReader(): Class_StreamReader;

    /**
     * @description Keeps the fibjs process alive, preventing it from exiting while the object is bound
     *
     *      The runtime references the isolate while a stream reader is active; unref
     *      (or pause) allows the process to exit even when the stream has pending
     *      work. Returns the stream itself for chaining.
     *
     *      @return returns the current object
     *
     */
    ref(): Class_Stream;

    /**
     * @description Allows the fibjs process to exit while the object is bound
     *
     *      Counterpart of ref: drops the process-liveness reference held by the
     *      stream. The data flow is not stopped; it just no longer prevents the
     *      process from exiting. Returns the stream itself for chaining.
     *
     *      @return returns the current object
     *
     */
    unref(): Class_Stream;

    /**
     * @description Destroys the stream. Optionally emits the 'error' event and emits the 'close' event.
     *
     *      Marks the stream unusable, emits 'error' with the supplied value when err
     *      is not null/undefined, then closes the stream and emits 'close'. It is
     *      idempotent: destroying an already destroyed stream is a no-op. Concrete
     *      classes react differently afterwards — MemoryStream keeps buffered data
     *      readable, a FileStream rejects later operations with [20009] — so do not
     *      use a destroyed stream.
     *
     *      Example — destroy with an error and watch the events:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('data'));
     *      stm.rewind();
     *      stm.on('error', (err) => console.log('error:', err.message)); // error: broken
     *      stm.on('close', () => console.log('closed')); // closed
     *
     *      stm.destroy(new Error('broken'));
     *      coroutine.sleep(20);
     *      ```
     *
     *      @param err optional error object, emitted as the 'error' event
     *      @return returns the current object
     *
     */
    destroy(err?: any): Class_Stream;

    destroy(callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    destroy(err: any, callback: (err: Error | undefined | null, retVal: Class_Stream)=>any): void;

    /**
     * @description Destroys the stream. Optionally emits the 'error' event and emits the 'close' event.
     *
     *      Marks the stream unusable, emits 'error' with the supplied value when err
     *      is not null/undefined, then closes the stream and emits 'close'. It is
     *      idempotent: destroying an already destroyed stream is a no-op. Concrete
     *      classes react differently afterwards — MemoryStream keeps buffered data
     *      readable, a FileStream rejects later operations with [20009] — so do not
     *      use a destroyed stream.
     *
     *      Example — destroy with an error and watch the events:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('data'));
     *      stm.rewind();
     *      stm.on('error', (err) => console.log('error:', err.message)); // error: broken
     *      stm.on('close', () => console.log('closed')); // closed
     *
     *      stm.destroy(new Error('broken'));
     *      coroutine.sleep(20);
     *      ```
     *
     *      @param err optional error object, emitted as the 'error' event
     *      @return returns the current object
     *
     */
    destroySync(err?: any): Class_Stream;

    /**
     * @description Destroys the stream. Optionally emits the 'error' event and emits the 'close' event.
     *
     *      Marks the stream unusable, emits 'error' with the supplied value when err
     *      is not null/undefined, then closes the stream and emits 'close'. It is
     *      idempotent: destroying an already destroyed stream is a no-op. Concrete
     *      classes react differently afterwards — MemoryStream keeps buffered data
     *      readable, a FileStream rejects later operations with [20009] — so do not
     *      use a destroyed stream.
     *
     *      Example — destroy with an error and watch the events:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('data'));
     *      stm.rewind();
     *      stm.on('error', (err) => console.log('error:', err.message)); // error: broken
     *      stm.on('close', () => console.log('closed')); // closed
     *
     *      stm.destroy(new Error('broken'));
     *      coroutine.sleep(20);
     *      ```
     *
     *      @param err optional error object, emitted as the 'error' event
     *      @return returns the current object
     *
     */
    destroyAsync(err?: any): Promise<Class_StreamPromise>;

    on(ev: any, func: (...args: any[])=>void): this;

    on(map: FIBJS.EventMap): this;

    once(ev: any, func: (...args: any[])=>void): this;

    once(map: FIBJS.EventMap): this;

    off(ev: any, func: (...args: any[])=>void): this;

    off(ev: any): this;

    off(map: FIBJS.EventMap): this;

    addListener(ev: any, func: (...args: any[])=>void): this;

    addListener(map: FIBJS.EventMap): this;

    removeListener(ev: any, func: (...args: any[])=>void): this;

    removeListener(ev: any): this;

    removeListener(map: FIBJS.EventMap): this;

    addEventListener(ev: any, func: (...args: any[])=>void, options?: {
        once?: boolean;
    }): this;

    removeEventListener(ev: any, func: (...args: any[])=>void, options?: {
        once?: boolean;
    }): this;

    prependListener(ev: any, func: (...args: any[])=>void): this;

    prependListener(map: FIBJS.EventMap): this;

    prependOnceListener(ev: any, func: (...args: any[])=>void): this;

    prependOnceListener(map: FIBJS.EventMap): this;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/StreamReader.d.ts" />
/**
 * The promise variant of the Stream class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_StreamPromise extends Class_EventEmitter {
    /**
     * @description Queries the file descriptor value of the Stream
     *
     *      Only streams backed by an operating-system handle implement it:
     *      FileStream (and the streams returned by fs.openFile, fs.createReadStream
     *      and fs.createWriteStream) reports the file descriptor, net.Socket and
     *      TLSSocket the socket descriptor and the process standard streams 0/1/2.
     *      Streams without a handle (MemoryStream, RangeStream, BufferedStream) throw
     *      [20009] when the property is read.
     *
     */
    readonly fd: number;

    /**
     * @description Queries whether the stream is writable
     *
     *      This reports whether the stream has not
     *      ended, not whether the device accepts writes. It stays true after end()
     *      and close() and turns false only when the flowing read loop reaches the
     *      end of the stream or destroy() is called. Test the results of write()
     *      and end() and watch the events instead of relying on this flag.
     *
     */
    readonly writable: boolean;

    /**
     * @description Queries whether the stream is readable
     *
     *      Compatibility flag with the same caveats as `writable`: true until the
     *      flowing read loop reaches the end of the stream or destroy() is called.
     *      It does not track pause(), close(), or pull-mode reads that reached the
     *      end of the stream.
     *
     */
    readonly readable: boolean;

    /**
     * @description Queries the readable state object of the stream
     *
     *      A minimal compatibility view: an object with one `ended` property that
     *      mirrors the internal ended flag, which becomes true when the flowing read
     *      loop finishes or the stream is destroyed.
     *
     */
    readonly _readableState: FIBJS.GeneralObject;

    /**
     * @description Queries the writable state object of the stream
     *
     *      Compatibility stub: it returns an empty object. Use the return value of write() and the `drain` event for
     *      back pressure instead.
     *
     */
    readonly _writableState: FIBJS.GeneralObject;

    /**
     * @description Reads data of the specified size from the stream
     *
     *      In pull mode (no data/readable listener and no resume) the call asks the
     *      device for one chunk: file and socket streams wait until `bytes` bytes are
     *      available or the stream ends, while MemoryStream returns the bytes it holds
     *      (fewer than `bytes` is possible) without blocking. In flowing mode the data
     *      has already been read ahead, so the call returns from the internal queue:
     *      with `bytes` <= 0 all buffered data is merged into one Buffer, with
     *      `bytes` > 0 exactly `bytes` are required, otherwise null. The result is a
     *      Buffer, or a string when setEncoding was called; null is returned at the
     *      end of the stream, on a broken connection or when a flowing read cannot be
     *      satisfied. read(0) returns null. The call styles are `stm.read(4)`,
     *      `stm.read(4, (err, data) => {})` and `await stm.read(4)`.
     *
     *      Example — read by size until the stream ends:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('0123456789'));
     *      stm.rewind();
     *
     *      console.log(stm.read(4).toString()); // 0123
     *      console.log(stm.read(4).toString()); // 4567
     *      console.log(stm.read(4).toString()); // 89: the stream ends first
     *      console.log(stm.read()); // null at the end of the stream
     *      ```
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return the data read from the stream; a string when an encoding is set,
     *      otherwise a Buffer; null when there is no data to read
     *
     */
    read(bytes?: number): Promise<Class_Buffer | string | null>;

    /**
     * @description Reads data of the specified size from the stream
     *
     *      In pull mode (no data/readable listener and no resume) the call asks the
     *      device for one chunk: file and socket streams wait until `bytes` bytes are
     *      available or the stream ends, while MemoryStream returns the bytes it holds
     *      (fewer than `bytes` is possible) without blocking. In flowing mode the data
     *      has already been read ahead, so the call returns from the internal queue:
     *      with `bytes` <= 0 all buffered data is merged into one Buffer, with
     *      `bytes` > 0 exactly `bytes` are required, otherwise null. The result is a
     *      Buffer, or a string when setEncoding was called; null is returned at the
     *      end of the stream, on a broken connection or when a flowing read cannot be
     *      satisfied. read(0) returns null. The call styles are `stm.read(4)`,
     *      `stm.read(4, (err, data) => {})` and `await stm.read(4)`.
     *
     *      Example — read by size until the stream ends:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('0123456789'));
     *      stm.rewind();
     *
     *      console.log(stm.read(4).toString()); // 0123
     *      console.log(stm.read(4).toString()); // 4567
     *      console.log(stm.read(4).toString()); // 89: the stream ends first
     *      console.log(stm.read()); // null at the end of the stream
     *      ```
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return the data read from the stream; a string when an encoding is set,
     *      otherwise a Buffer; null when there is no data to read
     *
     */
    readSync(bytes?: number): Class_Buffer | string | null;

    /**
     * @description Reads data of the specified size from the stream
     *
     *      In pull mode (no data/readable listener and no resume) the call asks the
     *      device for one chunk: file and socket streams wait until `bytes` bytes are
     *      available or the stream ends, while MemoryStream returns the bytes it holds
     *      (fewer than `bytes` is possible) without blocking. In flowing mode the data
     *      has already been read ahead, so the call returns from the internal queue:
     *      with `bytes` <= 0 all buffered data is merged into one Buffer, with
     *      `bytes` > 0 exactly `bytes` are required, otherwise null. The result is a
     *      Buffer, or a string when setEncoding was called; null is returned at the
     *      end of the stream, on a broken connection or when a flowing read cannot be
     *      satisfied. read(0) returns null. The call styles are `stm.read(4)`,
     *      `stm.read(4, (err, data) => {})` and `await stm.read(4)`.
     *
     *      Example — read by size until the stream ends:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('0123456789'));
     *      stm.rewind();
     *
     *      console.log(stm.read(4).toString()); // 0123
     *      console.log(stm.read(4).toString()); // 4567
     *      console.log(stm.read(4).toString()); // 89: the stream ends first
     *      console.log(stm.read()); // null at the end of the stream
     *      ```
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return the data read from the stream; a string when an encoding is set,
     *      otherwise a Buffer; null when there is no data to read
     *
     */
    readAsync(bytes?: number): Promise<Class_Buffer | string | null>;

    /**
     * @description Reads data of the specified size from the stream, returned as a Buffer
     *
     *      Identical to `read` except that the result is always a Buffer: setEncoding
     *      and the text decoder do not apply. Use it when the consumer needs binary
     *      data regardless of the stream encoding.
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return returns the Buffer data read from the stream; null when there is no data to read
     *
     */
    readBuffer(bytes?: number): Promise<Class_Buffer | null>;

    /**
     * @description Reads data of the specified size from the stream, returned as a Buffer
     *
     *      Identical to `read` except that the result is always a Buffer: setEncoding
     *      and the text decoder do not apply. Use it when the consumer needs binary
     *      data regardless of the stream encoding.
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return returns the Buffer data read from the stream; null when there is no data to read
     *
     */
    readBufferSync(bytes?: number): Class_Buffer | null;

    /**
     * @description Reads data of the specified size from the stream, returned as a Buffer
     *
     *      Identical to `read` except that the result is always a Buffer: setEncoding
     *      and the text decoder do not apply. Use it when the consumer needs binary
     *      data regardless of the stream encoding.
     *
     *      @param bytes the amount of data to read; by default one chunk sized by the device
     *      @return returns the Buffer data read from the stream; null when there is no data to read
     *
     */
    readBufferAsync(bytes?: number): Promise<Class_Buffer | null>;

    /**
     * @description Reads all remaining data from the stream
     *
     *      Reads until the end of the stream and returns everything in one Buffer, or
     *      null when no byte could be read (an empty stream is already at its end).
     *      setEncoding is ignored. For a live socket the call waits until the peer
     *      closes the connection; in flowing mode the read loop is already consuming
     *      the device, so collect the `data` chunks instead.
     *
     *      Example — read a whole stream and detect its end:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('all at once'));
     *      stm.rewind();
     *      stm.setEncoding('utf8'); // readAll ignores the encoding
     *
     *      const all = stm.readAll();
     *      console.log(Buffer.isBuffer(all), all.toString()); // true all at once
     *      console.log(stm.readAll()); // null: the stream is at its end
     *      ```
     *
     *      @return the data read from the stream; null when nothing was read or the
     *      connection is interrupted
     *
     */
    readAll(): Promise<Class_Buffer | null>;

    /**
     * @description Reads all remaining data from the stream
     *
     *      Reads until the end of the stream and returns everything in one Buffer, or
     *      null when no byte could be read (an empty stream is already at its end).
     *      setEncoding is ignored. For a live socket the call waits until the peer
     *      closes the connection; in flowing mode the read loop is already consuming
     *      the device, so collect the `data` chunks instead.
     *
     *      Example — read a whole stream and detect its end:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('all at once'));
     *      stm.rewind();
     *      stm.setEncoding('utf8'); // readAll ignores the encoding
     *
     *      const all = stm.readAll();
     *      console.log(Buffer.isBuffer(all), all.toString()); // true all at once
     *      console.log(stm.readAll()); // null: the stream is at its end
     *      ```
     *
     *      @return the data read from the stream; null when nothing was read or the
     *      connection is interrupted
     *
     */
    readAllSync(): Class_Buffer | null;

    /**
     * @description Reads all remaining data from the stream
     *
     *      Reads until the end of the stream and returns everything in one Buffer, or
     *      null when no byte could be read (an empty stream is already at its end).
     *      setEncoding is ignored. For a live socket the call waits until the peer
     *      closes the connection; in flowing mode the read loop is already consuming
     *      the device, so collect the `data` chunks instead.
     *
     *      Example — read a whole stream and detect its end:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('all at once'));
     *      stm.rewind();
     *      stm.setEncoding('utf8'); // readAll ignores the encoding
     *
     *      const all = stm.readAll();
     *      console.log(Buffer.isBuffer(all), all.toString()); // true all at once
     *      console.log(stm.readAll()); // null: the stream is at its end
     *      ```
     *
     *      @return the data read from the stream; null when nothing was read or the
     *      connection is interrupted
     *
     */
    readAllAsync(): Promise<Class_Buffer | null>;

    /**
     * @description Sets the encoding of the stream; subsequent read() calls return strings
     *
     *      Installs a streaming decoder used by `read` and by the `data` event, so
     *      incomplete multi-byte sequences that straddle two chunks decode correctly.
     *      `readBuffer`, `readAll` and StreamReader keep returning Buffers. The
     *      decoder understands the text labels 'utf8', 'ascii', 'latin1' and
     *      'utf16le' (and their aliases); other names, including 'hex', 'base64' and
     *      'ucs2', are accepted here but decode to empty strings, and null or a
     *      non-string throws [20005]. Returns the stream itself for chaining.
     *
     *      Example — switch to text reads, then back to binary:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('hello'));
     *      stm.rewind();
     *      stm.setEncoding('utf8');
     *
     *      console.log(stm.read()); // hello: read returns a string
     *      stm.rewind();
     *      console.log(stm.readBuffer().toString()); // hello: readBuffer stays binary
     *      ```
     *
     *      @param encoding the encoding to use, such as 'utf8', 'ascii', 'latin1' or 'utf16le'
     *      @return returns the current stream object
     *
     */
    setEncoding(encoding: string): Class_Stream;

    /**
     * @description Writes the given binary data to the stream
     *
     *      Queues the buffer and returns undefined (unlike `write`, no back-pressure
     *      flag is reported); the direct call waits for the chunk to be written. The
     *      string overload encodes the text as utf8, with no encoding argument.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBuffer(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<void>;

    /**
     * @description Writes the given binary data to the stream
     *
     *      Queues the buffer and returns undefined (unlike `write`, no back-pressure
     *      flag is reported); the direct call waits for the chunk to be written. The
     *      string overload encodes the text as utf8, with no encoding argument.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): void;

    /**
     * @description Writes the given binary data to the stream
     *
     *      Queues the buffer and returns undefined (unlike `write`, no back-pressure
     *      flag is reported); the direct call waits for the chunk to be written. The
     *      string overload encodes the text as utf8, with no encoding argument.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<void>;

    /**
     * @description Writes the given binary data to the stream; a string data is encoded as utf8
     *
     *      String form of `writeBuffer`: the text is encoded with utf8 and queued as
     *      binary data.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBuffer(data: string): Promise<void>;

    /**
     * @description Writes the given binary data to the stream; a string data is encoded as utf8
     *
     *      String form of `writeBuffer`: the text is encoded with utf8 and queued as
     *      binary data.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferSync(data: string): void;

    /**
     * @description Writes the given binary data to the stream; a string data is encoded as utf8
     *
     *      String form of `writeBuffer`: the text is encoded with utf8 and queued as
     *      binary data.
     *
     *      @param data the Buffer data to write
     *
     */
    writeBufferAsync(data: string): Promise<void>;

    writeBuffer(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<void>;

    writeBufferSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): void;

    writeBufferAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<void>;

    /**
     * @description Writes the given data to the stream
     *
     *      Queues the data and reports back pressure: returns
     *      false when the queued bytes reach the write high-water mark (16384 bytes)
     *      and the caller should wait for the 'drain' event before writing more;
     *      returns true while the queue has room. Writes are queued in FIFO order and
     *      flushed one at a time. The direct call returns as soon as the chunk is
     *      queued, a trailing callback receives the flag as its second argument, and
     *      `await stm.write(data)` resolves to it. The encoding argument of the
     *      Buffer overload is ignored.
     *
     *      Example — stop writing when the queue is full and wait for drain:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      const full = stm.write(Buffer.alloc(16384)); // false: wait for 'drain'
     *      let drained = false;
     *      stm.on('drain', () => { drained = true; });
     *      coroutine.sleep(20);
     *
     *      console.log(full, drained, stm.write('more')); // false true true
     *      ```
     *
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<boolean>;

    /**
     * @description Writes the given data to the stream
     *
     *      Queues the data and reports back pressure: returns
     *      false when the queued bytes reach the write high-water mark (16384 bytes)
     *      and the caller should wait for the 'drain' event before writing more;
     *      returns true while the queue has room. Writes are queued in FIFO order and
     *      flushed one at a time. The direct call returns as soon as the chunk is
     *      queued, a trailing callback receives the flag as its second argument, and
     *      `await stm.write(data)` resolves to it. The encoding argument of the
     *      Buffer overload is ignored.
     *
     *      Example — stop writing when the queue is full and wait for drain:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      const full = stm.write(Buffer.alloc(16384)); // false: wait for 'drain'
     *      let drained = false;
     *      stm.on('drain', () => { drained = true; });
     *      coroutine.sleep(20);
     *
     *      console.log(full, drained, stm.write('more')); // false true true
     *      ```
     *
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): boolean;

    /**
     * @description Writes the given data to the stream
     *
     *      Queues the data and reports back pressure: returns
     *      false when the queued bytes reach the write high-water mark (16384 bytes)
     *      and the caller should wait for the 'drain' event before writing more;
     *      returns true while the queue has room. Writes are queued in FIFO order and
     *      flushed one at a time. The direct call returns as soon as the chunk is
     *      queued, a trailing callback receives the flag as its second argument, and
     *      `await stm.write(data)` resolves to it. The encoding argument of the
     *      Buffer overload is ignored.
     *
     *      Example — stop writing when the queue is full and wait for drain:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      const full = stm.write(Buffer.alloc(16384)); // false: wait for 'drain'
     *      let drained = false;
     *      stm.on('drain', () => { drained = true; });
     *      coroutine.sleep(20);
     *
     *      console.log(full, drained, stm.write('more')); // false true true
     *      ```
     *
     *      @param data the data to write
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<boolean>;

    /**
     * @description Writes the given data to the stream
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored, because Buffer data is already binary.
     *
     *      @param data the data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<boolean>;

    /**
     * @description Writes the given data to the stream
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored, because Buffer data is already binary.
     *
     *      @param data the data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): boolean;

    /**
     * @description Writes the given data to the stream
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored, because Buffer data is already binary.
     *
     *      @param data the data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<boolean>;

    /**
     * @description Writes the given string to the stream
     *
     *      Encodes the text with the given encoding (utf8 by default) and applies the
     *      same queue and back-pressure rules as the Buffer overload.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    write(data: string, encoding?: string): Promise<boolean>;

    /**
     * @description Writes the given string to the stream
     *
     *      Encodes the text with the given encoding (utf8 by default) and applies the
     *      same queue and back-pressure rules as the Buffer overload.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeSync(data: string, encoding?: string): boolean;

    /**
     * @description Writes the given string to the stream
     *
     *      Encodes the text with the given encoding (utf8 by default) and applies the
     *      same queue and back-pressure rules as the Buffer overload.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return false when the caller should wait for the 'drain' event before
     *      writing more, true otherwise
     *
     */
    writeAsync(data: string, encoding?: string): Promise<boolean>;

    /**
     * @description Switches the stream to flowing read mode
     *
     *      Starts the internal read loop: chunks are emitted through the `data`
     *      event, or buffered and announced through `readable`. The switch is
     *      permanent — pause() stops delivery, but the stream never returns to pull
     *      mode. Registering a data/readable listener starts the loop as well, so
     *      resume is only needed to restart delivery after pause. Returns the stream
     *      itself.
     *
     *      @return returns the current stream object
     *
     */
    resume(): Class_Stream;

    /**
     * @description Pauses the automatic read mode of the stream
     *
     *      Stops the flowing read loop after the current chunk: no further `data` or
     *      `readable` events are delivered until resume(). Data already buffered is
     *      kept. It has no effect in pull mode (before resume or a data/readable
     *      listener) and does not undo flowing mode. Returns the stream itself.
     *
     *      @return returns the current stream object
     *
     */
    pause(): Class_Stream;

    /**
     * @description Pipes stream data to the destination stream
     *
     *      Event-driven copy with back pressure: every `data` chunk of the source is
     *      written to the destination; when write() reports a full queue the source
     *      is paused until the destination emits `drain`. At the end of the source
     *      the destination is ended (unless options.end is false); a source error is
     *      re-emitted on the destination, and a source close that is not an end
     *      destroys the destination. The destination receives a `pipe` event with the
     *      source as its argument. Only the `end` option is read; the other pipe options are ignored. Returns the destination for chaining, while the
     *      copy itself continues in the background — wait for the destination
     *      `finish`/`close` before reading its result. See copyTo for a bounded
     *      synchronous copy.
     *
     *      The destination may be a native Stream (a MemoryStream, a socket, ...) or
     *      a stream of the `node:stream` compatibility layer. Those are pure-JS
     *      objects without a native instance, so the parameter stays untyped on
     *      purpose: the destination only needs the write()/on()/emit() face the copy
     *      uses.
     *
     *      Example — pipe one stream into another:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('piped data'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      const returned = src.pipe(dst);
     *      coroutine.sleep(20);
     *      dst.rewind();
     *
     *      console.log(returned === dst); // true: pipe returns the destination
     *      console.log(dst.readAll().toString()); // piped data
     *      ```
     *
     *      @param destination the destination stream object: a native Stream or a node:stream compatible object
     *      @param options pipe options, optional; only `end` is read (default true,
     *      false leaves the destination open)
     *      @return returns the destination stream object, supporting chained calls
     *
     */
    pipe(destination: any, options?: {
        end?: boolean;
    }): any;

    /**
     * @description Removes all pipe destinations, or only the specified destination
     *
     *      Compatibility no-op in fibjs: a piped copy stops by itself when the source
     *      ends/errors/closes or the destination closes, and there is no way to
     *      detach one destination from an active pipe. The argument is accepted and
     *      ignored, and no `unpipe` event is emitted.
     *
     *      @param destination the specific writable destination to unpipe
     *
     */
    unpipe(destination?: Class_Stream | Class_StreamPromise): void;

    /**
     * @description Ends the stream operation
     *
     *      Flushes the queued writes so far and closes the write side, emitting
     *      `finish`; when the read side has ended as well the stream closes and emits
     *      `close`. The callback form receives null as its error argument, and
     *      `await stm.end()` resolves once the stream has been ended. Writing after
     *      end is not meaningful, because the stream is being closed. The end(data)
     *      and end(data, encoding) overloads write one last chunk, utf8 encoded by
     *      default, before the same shutdown. Returns the stream itself, so calls can
     *      be chained.
     *
     *      Example — end a write stream and observe its events:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-end-'));
     *      const file = path.join(dir, 'out.txt');
     *
     *      const stm = fs.createWriteStream(file);
     *      const events = [];
     *      stm.on('finish', () => events.push('finish'));
     *      stm.on('close', () => events.push('close'));
     *      stm.end('final data');
     *
     *      console.log(events.join(',')); // finish,close
     *      console.log(fs.readFile(file, 'utf8')); // final data
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @return returns the current stream object
     *
     */
    end(): Promise<Class_StreamPromise>;

    /**
     * @description Ends the stream operation
     *
     *      Flushes the queued writes so far and closes the write side, emitting
     *      `finish`; when the read side has ended as well the stream closes and emits
     *      `close`. The callback form receives null as its error argument, and
     *      `await stm.end()` resolves once the stream has been ended. Writing after
     *      end is not meaningful, because the stream is being closed. The end(data)
     *      and end(data, encoding) overloads write one last chunk, utf8 encoded by
     *      default, before the same shutdown. Returns the stream itself, so calls can
     *      be chained.
     *
     *      Example — end a write stream and observe its events:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-end-'));
     *      const file = path.join(dir, 'out.txt');
     *
     *      const stm = fs.createWriteStream(file);
     *      const events = [];
     *      stm.on('finish', () => events.push('finish'));
     *      stm.on('close', () => events.push('close'));
     *      stm.end('final data');
     *
     *      console.log(events.join(',')); // finish,close
     *      console.log(fs.readFile(file, 'utf8')); // final data
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @return returns the current stream object
     *
     */
    endSync(): Class_Stream;

    /**
     * @description Ends the stream operation
     *
     *      Flushes the queued writes so far and closes the write side, emitting
     *      `finish`; when the read side has ended as well the stream closes and emits
     *      `close`. The callback form receives null as its error argument, and
     *      `await stm.end()` resolves once the stream has been ended. Writing after
     *      end is not meaningful, because the stream is being closed. The end(data)
     *      and end(data, encoding) overloads write one last chunk, utf8 encoded by
     *      default, before the same shutdown. Returns the stream itself, so calls can
     *      be chained.
     *
     *      Example — end a write stream and observe its events:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-end-'));
     *      const file = path.join(dir, 'out.txt');
     *
     *      const stm = fs.createWriteStream(file);
     *      const events = [];
     *      stm.on('finish', () => events.push('finish'));
     *      stm.on('close', () => events.push('close'));
     *      stm.end('final data');
     *
     *      console.log(events.join(',')); // finish,close
     *      console.log(fs.readFile(file, 'utf8')); // final data
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @return returns the current stream object
     *
     */
    endAsync(): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Writes the buffer as the final chunk and then ends the stream, with the
     *      same events and return value as `end()`.
     *
     *      @param data the file buffer data to write
     *      @return returns the current stream object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Writes the buffer as the final chunk and then ends the stream, with the
     *      same events and return value as `end()`.
     *
     *      @param data the file buffer data to write
     *      @return returns the current stream object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Class_Stream;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Writes the buffer as the final chunk and then ends the stream, with the
     *      same events and return value as `end()`.
     *
     *      @param data the file buffer data to write
     *      @return returns the current stream object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored.
     *
     *      @param data the file buffer data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return returns the current stream object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored.
     *
     *      @param data the file buffer data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return returns the current stream object
     *
     */
    endSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Class_Stream;

    /**
     * @description Writes the given file buffer to the stream and ends the stream operation
     *
     *      Buffer overload: the encoding argument is
     *      accepted and ignored.
     *
     *      @param data the file buffer data to write
     *      @param encoding the encoding; this parameter is ignored because data is of type Buffer
     *      @return returns the current stream object
     *
     */
    endAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike, encoding: string): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given string to the stream and ends the stream operation
     *
     *      Encodes the text with the given encoding (utf8 by default), writes it as
     *      the final chunk and then ends the stream.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current stream object
     *
     */
    end(data: string, encoding?: string): Promise<Class_StreamPromise>;

    /**
     * @description Writes the given string to the stream and ends the stream operation
     *
     *      Encodes the text with the given encoding (utf8 by default), writes it as
     *      the final chunk and then ends the stream.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current stream object
     *
     */
    endSync(data: string, encoding?: string): Class_Stream;

    /**
     * @description Writes the given string to the stream and ends the stream operation
     *
     *      Encodes the text with the given encoding (utf8 by default), writes it as
     *      the final chunk and then ends the stream.
     *
     *      @param data the string data to write
     *      @param encoding the encoding of the string, default is "utf8"
     *      @return returns the current stream object
     *
     */
    endAsync(data: string, encoding?: string): Promise<Class_StreamPromise>;

    /**
     * @description Writes the file buffer content to the physical device
     *
     *      Compatibility call: MemoryStream and Socket return immediately, and for a
     *      FileStream the implementation only checks that the handle is still open
     *      (the underlying fflush is disabled), so it does not force data to disk.
     *      Buffered transports such as the process standard streams wait for their
     *      queued writes to be handed to the device. On a file stream whose handle is
     *      already closed it throws [20009] with "FileStream: file is closed.".
     *
     */
    flush(): Promise<void>;

    /**
     * @description Writes the file buffer content to the physical device
     *
     *      Compatibility call: MemoryStream and Socket return immediately, and for a
     *      FileStream the implementation only checks that the handle is still open
     *      (the underlying fflush is disabled), so it does not force data to disk.
     *      Buffered transports such as the process standard streams wait for their
     *      queued writes to be handed to the device. On a file stream whose handle is
     *      already closed it throws [20009] with "FileStream: file is closed.".
     *
     */
    flushSync(): void;

    /**
     * @description Writes the file buffer content to the physical device
     *
     *      Compatibility call: MemoryStream and Socket return immediately, and for a
     *      FileStream the implementation only checks that the handle is still open
     *      (the underlying fflush is disabled), so it does not force data to disk.
     *      Buffered transports such as the process standard streams wait for their
     *      queued writes to be handed to the device. On a file stream whose handle is
     *      already closed it throws [20009] with "FileStream: file is closed.".
     *
     */
    flushAsync(): Promise<void>;

    /**
     * @description Closes the current stream object
     *
     *      Releases the operating-system handle or the transport. A successful call
     *      does not emit 'close' by itself: the event comes from the auto-close after
     *      the read flow ends, from destroy() or from the runtime. Reading or writing
     *      a stream backed by a closed handle throws [20009]; MemoryStream and
     *      Socket tolerate a second close(), while a FileStream rejects later
     *      operations.
     *
     */
    close(): Promise<void>;

    /**
     * @description Closes the current stream object
     *
     *      Releases the operating-system handle or the transport. A successful call
     *      does not emit 'close' by itself: the event comes from the auto-close after
     *      the read flow ends, from destroy() or from the runtime. Reading or writing
     *      a stream backed by a closed handle throws [20009]; MemoryStream and
     *      Socket tolerate a second close(), while a FileStream rejects later
     *      operations.
     *
     */
    closeSync(): void;

    /**
     * @description Closes the current stream object
     *
     *      Releases the operating-system handle or the transport. A successful call
     *      does not emit 'close' by itself: the event comes from the auto-close after
     *      the read flow ends, from destroy() or from the runtime. Reading or writing
     *      a stream backed by a closed handle throws [20009]; MemoryStream and
     *      Socket tolerate a second close(), while a FileStream rejects later
     *      operations.
     *
     */
    closeAsync(): Promise<void>;

    /**
     * @description Copies stream data to the destination stream
     *
     *      Copies at most `bytes` bytes (all remaining data by default) and returns
     *      the number of bytes actually copied; a count of 0 copies nothing. The copy
     *      runs in the current fiber and waits for the source to end when `bytes` is
     *      -1, which makes it a simple way to move a whole stream. The destination is
     *      not closed at the end (call end/close yourself), and a closed source or
     *      destination throws [20009]. Use pipe or stream.pipeline for the event-driven form.
     *
     *      Example — copy the first four bytes into another stream:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('0123456789'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      console.log(src.copyTo(dst, 4)); // 4
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // 0123
     *      ```
     *
     *      @param stm the destination stream object
     *      @param bytes the number of bytes to copy
     *      @return returns the number of bytes copied
     *
     */
    copyTo(stm: Class_Stream | Class_StreamPromise, bytes?: number): Promise<number>;

    /**
     * @description Copies stream data to the destination stream
     *
     *      Copies at most `bytes` bytes (all remaining data by default) and returns
     *      the number of bytes actually copied; a count of 0 copies nothing. The copy
     *      runs in the current fiber and waits for the source to end when `bytes` is
     *      -1, which makes it a simple way to move a whole stream. The destination is
     *      not closed at the end (call end/close yourself), and a closed source or
     *      destination throws [20009]. Use pipe or stream.pipeline for the event-driven form.
     *
     *      Example — copy the first four bytes into another stream:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('0123456789'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      console.log(src.copyTo(dst, 4)); // 4
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // 0123
     *      ```
     *
     *      @param stm the destination stream object
     *      @param bytes the number of bytes to copy
     *      @return returns the number of bytes copied
     *
     */
    copyToSync(stm: Class_Stream | Class_StreamPromise, bytes?: number): number;

    /**
     * @description Copies stream data to the destination stream
     *
     *      Copies at most `bytes` bytes (all remaining data by default) and returns
     *      the number of bytes actually copied; a count of 0 copies nothing. The copy
     *      runs in the current fiber and waits for the source to end when `bytes` is
     *      -1, which makes it a simple way to move a whole stream. The destination is
     *      not closed at the end (call end/close yourself), and a closed source or
     *      destination throws [20009]. Use pipe or stream.pipeline for the event-driven form.
     *
     *      Example — copy the first four bytes into another stream:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      const src = new io.MemoryStream();
     *      src.write(Buffer.from('0123456789'));
     *      src.rewind();
     *
     *      const dst = new io.MemoryStream();
     *      console.log(src.copyTo(dst, 4)); // 4
     *      dst.rewind();
     *      console.log(dst.readAll().toString()); // 0123
     *      ```
     *
     *      @param stm the destination stream object
     *      @param bytes the number of bytes to copy
     *      @return returns the number of bytes copied
     *
     */
    copyToAsync(stm: Class_Stream | Class_StreamPromise, bytes?: number): Promise<number>;

    /**
     * @description Queries and binds the stream data event, equivalent to on("data", func);
     *
     *      Emitted for every chunk once the stream is in flowing mode; attaching this
     *      listener switches the stream to that mode. The payload is a Buffer, or a
     *      string when setEncoding was called (the parameter is declared as Buffer for
     *      the binary case). A `readable` workflow consumes the same data through
     *      read() and emits no data events.
     *
     *      @param data the data read
     *
     */
    ondata: ((data: Class_Buffer)=>void) | null;

    /**
     * @description Queries and binds the stream close event, equivalent to on("close", func);
     *
     *      Emitted once after the stream has been closed: at the end of a flowing
     *      read (auto destroy), after destroy(), or when the runtime closes the
     *      stream. A plain close() call releases the handle without emitting it.
     *
     */
    onclose: (()=>void) | null;

    /**
     * @description Queries and binds the stream error event, equivalent to on("error", func);
     *
     *      Emitted when a read or write fails and by destroy(err). The payload is the
     *      error value, usually an Error object with `number` and `description`; the
     *      declared Integer parameter name is historical (destroy(err) emits exactly
     *      the value it was given, even a non-Error one).
     *
     *      @param code the error value, usually an Error object
     *
     */
    onerror: ((code: number)=>void) | null;

    /**
     * @description Gets a reader for the stream, compatible with ReadableStreamDefaultReader
     *
     *      Returns a new StreamReader that pulls chunks with read(). Each call creates
     *      an independent reader; fibjs does not enforce the single-reader lock of
     *      the Web Streams API, so coordinate access yourself. Creating a reader does
     *      not switch the stream to flowing mode. See StreamReader for the reader
     *      lifecycle.
     *
     *      Example — pull the chunks of a stream with a reader:
     *      ```JavaScript
     *      const io = require('io');
     *
     *      (async () => {
     *          const stm = new io.MemoryStream();
     *          stm.write(Buffer.from('chunk'));
     *          stm.rewind();
     *
     *          const reader = stm.getReader();
     *          console.log((await reader.read()).value.toString()); // chunk
     *          console.log((await reader.read()).done); // true
     *      })();
     *      ```
     *
     *      @return returns a StreamReader object
     *
     */
    getReader(): Class_StreamReader;

    /**
     * @description Keeps the fibjs process alive, preventing it from exiting while the object is bound
     *
     *      The runtime references the isolate while a stream reader is active; unref
     *      (or pause) allows the process to exit even when the stream has pending
     *      work. Returns the stream itself for chaining.
     *
     *      @return returns the current object
     *
     */
    ref(): Class_Stream;

    /**
     * @description Allows the fibjs process to exit while the object is bound
     *
     *      Counterpart of ref: drops the process-liveness reference held by the
     *      stream. The data flow is not stopped; it just no longer prevents the
     *      process from exiting. Returns the stream itself for chaining.
     *
     *      @return returns the current object
     *
     */
    unref(): Class_Stream;

    /**
     * @description Destroys the stream. Optionally emits the 'error' event and emits the 'close' event.
     *
     *      Marks the stream unusable, emits 'error' with the supplied value when err
     *      is not null/undefined, then closes the stream and emits 'close'. It is
     *      idempotent: destroying an already destroyed stream is a no-op. Concrete
     *      classes react differently afterwards — MemoryStream keeps buffered data
     *      readable, a FileStream rejects later operations with [20009] — so do not
     *      use a destroyed stream.
     *
     *      Example — destroy with an error and watch the events:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('data'));
     *      stm.rewind();
     *      stm.on('error', (err) => console.log('error:', err.message)); // error: broken
     *      stm.on('close', () => console.log('closed')); // closed
     *
     *      stm.destroy(new Error('broken'));
     *      coroutine.sleep(20);
     *      ```
     *
     *      @param err optional error object, emitted as the 'error' event
     *      @return returns the current object
     *
     */
    destroy(err?: any): Promise<Class_StreamPromise>;

    /**
     * @description Destroys the stream. Optionally emits the 'error' event and emits the 'close' event.
     *
     *      Marks the stream unusable, emits 'error' with the supplied value when err
     *      is not null/undefined, then closes the stream and emits 'close'. It is
     *      idempotent: destroying an already destroyed stream is a no-op. Concrete
     *      classes react differently afterwards — MemoryStream keeps buffered data
     *      readable, a FileStream rejects later operations with [20009] — so do not
     *      use a destroyed stream.
     *
     *      Example — destroy with an error and watch the events:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('data'));
     *      stm.rewind();
     *      stm.on('error', (err) => console.log('error:', err.message)); // error: broken
     *      stm.on('close', () => console.log('closed')); // closed
     *
     *      stm.destroy(new Error('broken'));
     *      coroutine.sleep(20);
     *      ```
     *
     *      @param err optional error object, emitted as the 'error' event
     *      @return returns the current object
     *
     */
    destroySync(err?: any): Class_Stream;

    /**
     * @description Destroys the stream. Optionally emits the 'error' event and emits the 'close' event.
     *
     *      Marks the stream unusable, emits 'error' with the supplied value when err
     *      is not null/undefined, then closes the stream and emits 'close'. It is
     *      idempotent: destroying an already destroyed stream is a no-op. Concrete
     *      classes react differently afterwards — MemoryStream keeps buffered data
     *      readable, a FileStream rejects later operations with [20009] — so do not
     *      use a destroyed stream.
     *
     *      Example — destroy with an error and watch the events:
     *      ```JavaScript
     *      const io = require('io');
     *      const coroutine = require('coroutine');
     *
     *      const stm = new io.MemoryStream();
     *      stm.write(Buffer.from('data'));
     *      stm.rewind();
     *      stm.on('error', (err) => console.log('error:', err.message)); // error: broken
     *      stm.on('close', () => console.log('closed')); // closed
     *
     *      stm.destroy(new Error('broken'));
     *      coroutine.sleep(20);
     *      ```
     *
     *      @param err optional error object, emitted as the 'error' event
     *      @return returns the current object
     *
     */
    destroyAsync(err?: any): Promise<Class_StreamPromise>;

}


declare namespace Class_Stream {
    const promises: FIBJS.GeneralObject;
}
