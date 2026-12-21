/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/Stat.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * @description An open file descriptor: reads, writes and inspects one open file by position
 *
 *  A FileHandle keeps a native descriptor open between calls, so one handle can alternate
 *  between reading and writing, use random access, or stay open for a long time. Reach for it
 *  when one operation is not enough: fs.readFile/fs.writeFile open, transfer and close the file
 *  in a single call, while fs.open returns a handle that lives until close(). A handle can also
 *  be passed to the descriptor functions of the fs module (fstat, fchmod, futimes, read, write
 *  and so on).
 *
 *  Concepts:
 *
 *  - **Descriptor and position**: the handle owns one descriptor with one file position.
 *    read/write without a position continue at the current position; an explicit position
 *    (greater than -1) seeks the descriptor first, so a positioned call also moves the position
 *    for the next sequential call.
 *  - **Lifetime**: the descriptor stays open until close() is called, even when the handle
 *    becomes unreachable, so an unclosed handle keeps a file busy. No other member closes it.
 *    After close() the fd property is -1 and the members report an invalid handle; closing an
 *    already closed handle throws (2.16).
 *  - **Call forms**: every member marked async works synchronously (the fiber blocks), with a
 *    trailing callback, or through fs.promises.open. read and write return a result object with
 *    bytesRead/bytesWritten and buffer in all three forms.
 *  - **writeFile replaces, appendFile does not seek**: writeFile seeks to 0 and truncates before
 *    writing, appendFile writes at the current position; open with the 'a' flag when appendFile
 *    must always append. writeFile rewrites the file in place (2.15).
 *
 *  Obtained from:
 *  - `fs.open(path[, flags[, mode]])` — synchronous/callback entry point, flags default to 'r';
 *  - `fs.promises.open(path[, flags[, mode]])` — promise entry point;
 *  - `new FileHandle(fd)` — the IDL constructor wraps an existing descriptor, but the class is
 *    not exposed as a JavaScript global in fibjs, so user code obtains handles from the open
 *    functions.
 *
 *  Example 1 — write and read one file through a handle with explicit positions:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-handle-'));
 *  const file = path.join(dir, 'data.txt');
 *
 *  const handle = fs.open(file, 'w+');
 *  handle.write(Buffer.from('hello world'), 0, -1, 0);
 *  const read = handle.read(Buffer.alloc(5), 0, 5, 6);
 *  console.log(read.bytesRead, read.buffer.toString()); // 5 world
 *
 *  handle.close();
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 2 — replace, append and inspect the file through the same handle:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-handle-'));
 *  const file = path.join(dir, 'log.txt');
 *
 *  const handle = fs.open(file, 'a+');
 *  console.log(handle.writeFile('first')); // 5, the content is replaced and truncated
 *  handle.appendFile(' second');           // the 'a' flag appends at the end
 *  console.log(handle.readFile('utf8'));   // first second
 *  console.log(handle.stat().size);        // 12
 *
 *  handle.close();
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 3 — the promise form closes the descriptor through await:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-handle-'));
 *  const file = path.join(dir, 'async.txt');
 *
 *  (async () => {
 *      const handle = await fs.promises.open(file, 'w+');
 *      await handle.writeFile('async data');
 *      console.log(await handle.readFile('utf8')); // async data
 *      await handle.close();
 *      fs.rmSync(dir, { recursive: true, force: true });
 *  })();
 *  ```
 *
 */
declare class Class_FileHandle extends Class_object {
    /**
     * @description Wraps an existing file descriptor in a FileHandle
     *
     *      The descriptor is used as it is and is owned by the returned handle: close() closes it
     *      and every other member reports an invalid handle afterwards. fibjs does not expose the
     *      class as a JavaScript global (`typeof FileHandle` is 'undefined'), so in practice handles
     *      are obtained from fs.open and fs.promises.open.
     *      @param fd the file descriptor value
     *
     */
    constructor(fd: number);

    /**
     * @description File descriptor number of the open handle
     *
     *      A positive integer while the handle is open and -1 after close(). The number can be
     *      passed to the descriptor functions of the fs module (fs.fstat, fs.read, fs.write,
     *      fs.fsync, fs.close and others), which accept an integer or a FileHandle alike.
     *
     */
    readonly fd: number;

    /**
     * @description Changes the permission bits of the open file (fchmod); effective on POSIX systems
     *
     *      Applies mode to the file the descriptor addresses, without a path lookup; on Windows only
     *      the write bit is meaningful.
     *      @param mode the access permission to set
     *
     */
    chmod(mode: number): void;

    chmod(mode: number, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Changes the permission bits of the open file (fchmod); effective on POSIX systems
     *
     *      Applies mode to the file the descriptor addresses, without a path lookup; on Windows only
     *      the write bit is meaningful.
     *      @param mode the access permission to set
     *
     */
    chmodSync(mode: number): void;

    /**
     * @description Changes the permission bits of the open file (fchmod); effective on POSIX systems
     *
     *      Applies mode to the file the descriptor addresses, without a path lookup; on Windows only
     *      the write bit is meaningful.
     *      @param mode the access permission to set
     *
     */
    chmodAsync(mode: number): Promise<void>;

    /**
     * @description Reads the status of the open file (fstat)
     *
     *      The returned Stat describes the file the descriptor addresses and is not bound to a path,
     *      so its name property is an empty string (unlike fs.stat).
     *      @return the basic information of the file
     *
     */
    stat(): Class_Stat;

    stat(callback: (err: Error | undefined | null, retVal: Class_Stat)=>any): void;

    /**
     * @description Reads the status of the open file (fstat)
     *
     *      The returned Stat describes the file the descriptor addresses and is not bound to a path,
     *      so its name property is an empty string (unlike fs.stat).
     *      @return the basic information of the file
     *
     */
    statSync(): Class_Stat;

    /**
     * @description Reads the status of the open file (fstat)
     *
     *      The returned Stat describes the file the descriptor addresses and is not bound to a path,
     *      so its name property is an empty string (unlike fs.stat).
     *      @return the basic information of the file
     *
     */
    statAsync(): Promise<Class_Stat>;

    /**
     * @description Reads bytes from the file into a Buffer, optionally at a given position
     *
     *      Bytes are read into buffer starting at buffer[offset]; at most length bytes are read and
     *      a short read only happens at the end of the file. The default length 0 reads nothing and
     *      returns bytesRead 0; the options form below instead defaults to buffer.length - offset.
     *      position greater than -1 seeks the descriptor before reading (so the position is left
     *      after the data), the default -1 reads from the current position. The result object holds
     *      bytesRead, the number of bytes actually read, and buffer, the same Buffer.
     *
     *      The options form read(options) takes the properties below; its buffer is allocated with
     *      16384 bytes when missing and offset/length/position have the same meaning. An explicit
     *      position also moves the current position.
     *
     *      options supports the following properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "buffer": Buffer.alloc(16384), // the destination; allocated when not provided
     *          "offset": 0, // the write offset inside the buffer, default 0
     *          "length": 0, // bytes to read; default buffer.length - offset in this form
     *          "position": -1 // the file position to read from, default the current position
     *      })
     *      ```
     *
     *      Throws RangeError when offset is negative or length is larger than buffer.length -
     *      offset; an invalid or closed handle reports a bad file descriptor error instead.
     *
     *      Example — read a middle slice and then continue sequentially:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-read-'));
     *      const file = path.join(dir, 'read.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r');
     *      const first = handle.read(Buffer.alloc(3), 0, 3, 0);
     *      const next = handle.read(Buffer.alloc(2), 0, 2);
     *      console.log(first.buffer.toString(), next.buffer.toString()); // 012 34
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write the read result into
     *      @param offset the Buffer write offset, default is 0
     *      @param length the number of bytes to read from the file, default is 0
     *      @param position the file read position, default is the current file position
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    read(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): {
        bytesRead: number;
        buffer: Class_Buffer;
    };

    read(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null, bytesRead: number, buffer: Class_Buffer)=>any): void;

    read(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset: number, callback: (err: Error | undefined | null, bytesRead: number, buffer: Class_Buffer)=>any): void;

    read(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset: number, length: number, callback: (err: Error | undefined | null, bytesRead: number, buffer: Class_Buffer)=>any): void;

    read(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset: number, length: number, position: number, callback: (err: Error | undefined | null, bytesRead: number, buffer: Class_Buffer)=>any): void;

    /**
     * @description Reads bytes from the file into a Buffer, optionally at a given position
     *
     *      Bytes are read into buffer starting at buffer[offset]; at most length bytes are read and
     *      a short read only happens at the end of the file. The default length 0 reads nothing and
     *      returns bytesRead 0; the options form below instead defaults to buffer.length - offset.
     *      position greater than -1 seeks the descriptor before reading (so the position is left
     *      after the data), the default -1 reads from the current position. The result object holds
     *      bytesRead, the number of bytes actually read, and buffer, the same Buffer.
     *
     *      The options form read(options) takes the properties below; its buffer is allocated with
     *      16384 bytes when missing and offset/length/position have the same meaning. An explicit
     *      position also moves the current position.
     *
     *      options supports the following properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "buffer": Buffer.alloc(16384), // the destination; allocated when not provided
     *          "offset": 0, // the write offset inside the buffer, default 0
     *          "length": 0, // bytes to read; default buffer.length - offset in this form
     *          "position": -1 // the file position to read from, default the current position
     *      })
     *      ```
     *
     *      Throws RangeError when offset is negative or length is larger than buffer.length -
     *      offset; an invalid or closed handle reports a bad file descriptor error instead.
     *
     *      Example — read a middle slice and then continue sequentially:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-read-'));
     *      const file = path.join(dir, 'read.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r');
     *      const first = handle.read(Buffer.alloc(3), 0, 3, 0);
     *      const next = handle.read(Buffer.alloc(2), 0, 2);
     *      console.log(first.buffer.toString(), next.buffer.toString()); // 012 34
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write the read result into
     *      @param offset the Buffer write offset, default is 0
     *      @param length the number of bytes to read from the file, default is 0
     *      @param position the file read position, default is the current file position
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readSync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): {
        bytesRead: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Reads bytes from the file into a Buffer, optionally at a given position
     *
     *      Bytes are read into buffer starting at buffer[offset]; at most length bytes are read and
     *      a short read only happens at the end of the file. The default length 0 reads nothing and
     *      returns bytesRead 0; the options form below instead defaults to buffer.length - offset.
     *      position greater than -1 seeks the descriptor before reading (so the position is left
     *      after the data), the default -1 reads from the current position. The result object holds
     *      bytesRead, the number of bytes actually read, and buffer, the same Buffer.
     *
     *      The options form read(options) takes the properties below; its buffer is allocated with
     *      16384 bytes when missing and offset/length/position have the same meaning. An explicit
     *      position also moves the current position.
     *
     *      options supports the following properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "buffer": Buffer.alloc(16384), // the destination; allocated when not provided
     *          "offset": 0, // the write offset inside the buffer, default 0
     *          "length": 0, // bytes to read; default buffer.length - offset in this form
     *          "position": -1 // the file position to read from, default the current position
     *      })
     *      ```
     *
     *      Throws RangeError when offset is negative or length is larger than buffer.length -
     *      offset; an invalid or closed handle reports a bad file descriptor error instead.
     *
     *      Example — read a middle slice and then continue sequentially:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-read-'));
     *      const file = path.join(dir, 'read.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r');
     *      const first = handle.read(Buffer.alloc(3), 0, 3, 0);
     *      const next = handle.read(Buffer.alloc(2), 0, 2);
     *      console.log(first.buffer.toString(), next.buffer.toString()); // 012 34
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write the read result into
     *      @param offset the Buffer write offset, default is 0
     *      @param length the number of bytes to read from the file, default is 0
     *      @param position the file read position, default is the current file position
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readAsync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): Promise<{
        bytesRead: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Reads bytes from the file with all parameters in one options object
     *
     *      Equivalent to read(buffer, offset, length, position) with the properties of options
     *      filling the parameters; see the first form for the result shape, the defaults (a
     *      16384-byte buffer when buffer is missing) and the position rules.
     *      @param options the read options
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    read(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }): {
        bytesRead: number;
        buffer: Class_Buffer;
    };

    read(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }, callback: (err: Error | undefined | null, bytesRead: number, buffer: Class_Buffer)=>any): void;

    /**
     * @description Reads bytes from the file with all parameters in one options object
     *
     *      Equivalent to read(buffer, offset, length, position) with the properties of options
     *      filling the parameters; see the first form for the result shape, the defaults (a
     *      16384-byte buffer when buffer is missing) and the position rules.
     *      @param options the read options
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readSync(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }): {
        bytesRead: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Reads bytes from the file with all parameters in one options object
     *
     *      Equivalent to read(buffer, offset, length, position) with the properties of options
     *      filling the parameters; see the first form for the result shape, the defaults (a
     *      16384-byte buffer when buffer is missing) and the position rules.
     *      @param options the read options
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readAsync(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }): Promise<{
        bytesRead: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Writes bytes from a Buffer, optionally at a given position
     *
     *      Writes length bytes starting at buffer[offset]. The default length -1 means "up to the
     *      end of the buffer" and the default offset 0 starts at the beginning, so the defaults are
     *      usable as a plain write. A position greater than -1 seeks the descriptor first, and the
     *      write also leaves the position after the data; the default -1 writes at the current
     *      position. The result object holds bytesWritten and buffer.
     *
     *      The string form write(string, position, encoding) encodes the string first and then
     *      writes the resulting bytes with the same position rules.
     *
     *      Example — overwrite a range in the middle of a file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-write-'));
     *      const file = path.join(dir, 'write.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r+');
     *      const result = handle.write(Buffer.from('AB'), 0, 2, 4);
     *      console.log(result.bytesWritten);     // 2
     *      console.log(handle.readFile('utf8'));  // 0123AB6789
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write
     *      @param offset the Buffer data read offset, default is 0
     *      @param length the number of bytes to write to the file, default is -1
     *      @param position the file write position, default is the current file position
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    write(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): {
        bytesWritten: number;
        buffer: Class_Buffer;
    };

    write(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    write(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset: number, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    write(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset: number, length: number, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    write(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset: number, length: number, position: number, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    /**
     * @description Writes bytes from a Buffer, optionally at a given position
     *
     *      Writes length bytes starting at buffer[offset]. The default length -1 means "up to the
     *      end of the buffer" and the default offset 0 starts at the beginning, so the defaults are
     *      usable as a plain write. A position greater than -1 seeks the descriptor first, and the
     *      write also leaves the position after the data; the default -1 writes at the current
     *      position. The result object holds bytesWritten and buffer.
     *
     *      The string form write(string, position, encoding) encodes the string first and then
     *      writes the resulting bytes with the same position rules.
     *
     *      Example — overwrite a range in the middle of a file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-write-'));
     *      const file = path.join(dir, 'write.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r+');
     *      const result = handle.write(Buffer.from('AB'), 0, 2, 4);
     *      console.log(result.bytesWritten);     // 2
     *      console.log(handle.readFile('utf8'));  // 0123AB6789
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write
     *      @param offset the Buffer data read offset, default is 0
     *      @param length the number of bytes to write to the file, default is -1
     *      @param position the file write position, default is the current file position
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeSync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): {
        bytesWritten: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Writes bytes from a Buffer, optionally at a given position
     *
     *      Writes length bytes starting at buffer[offset]. The default length -1 means "up to the
     *      end of the buffer" and the default offset 0 starts at the beginning, so the defaults are
     *      usable as a plain write. A position greater than -1 seeks the descriptor first, and the
     *      write also leaves the position after the data; the default -1 writes at the current
     *      position. The result object holds bytesWritten and buffer.
     *
     *      The string form write(string, position, encoding) encodes the string first and then
     *      writes the resulting bytes with the same position rules.
     *
     *      Example — overwrite a range in the middle of a file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-write-'));
     *      const file = path.join(dir, 'write.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r+');
     *      const result = handle.write(Buffer.from('AB'), 0, 2, 4);
     *      console.log(result.bytesWritten);     // 2
     *      console.log(handle.readFile('utf8'));  // 0123AB6789
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write
     *      @param offset the Buffer data read offset, default is 0
     *      @param length the number of bytes to write to the file, default is -1
     *      @param position the file write position, default is the current file position
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeAsync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): Promise<{
        bytesWritten: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Writes a string, encoding it and optionally seeking first
     *
     *      The string is encoded with encoding (utf8 by default) and the bytes are written with
     *      the same position rules and result shape as the Buffer form.
     *      @param string the string to write
     *      @param position the file write position, default is the current file position
     *      @param encoding the decoding method, utf8 by default
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    write(string: string, position?: number, encoding?: string): {
        bytesWritten: number;
        buffer: Class_Buffer;
    };

    write(string: string, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    write(string: string, position: number, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    write(string: string, position: number, encoding: string, callback: (err: Error | undefined | null, bytesWritten: number, buffer: Class_Buffer)=>any): void;

    /**
     * @description Writes a string, encoding it and optionally seeking first
     *
     *      The string is encoded with encoding (utf8 by default) and the bytes are written with
     *      the same position rules and result shape as the Buffer form.
     *      @param string the string to write
     *      @param position the file write position, default is the current file position
     *      @param encoding the decoding method, utf8 by default
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeSync(string: string, position?: number, encoding?: string): {
        bytesWritten: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Writes a string, encoding it and optionally seeking first
     *
     *      The string is encoded with encoding (utf8 by default) and the bytes are written with
     *      the same position rules and result shape as the Buffer form.
     *      @param string the string to write
     *      @param position the file write position, default is the current file position
     *      @param encoding the decoding method, utf8 by default
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeAsync(string: string, position?: number, encoding?: string): Promise<{
        bytesWritten: number;
        buffer: Class_Buffer;
    }>;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFile(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }): Class_Buffer;

    readFile(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }, callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileSync(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }): Class_Buffer;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileAsync(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }): Promise<Class_Buffer>;

    readFile(options: {
        encoding?: string;
    }): string;

    readFile(options: {
        encoding?: string;
    }, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    readFileSync(options: {
        encoding?: string;
    }): string;

    readFileAsync(options: {
        encoding?: string;
    }): Promise<string>;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFile(): Class_Buffer;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileSync(): Class_Buffer;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileAsync(): Promise<Class_Buffer>;

    /**
     * @description Reads the whole file from the beginning and leaves the handle open
     *
     *      Seeks to position 0, reads to the end of the file and leaves the position at the end;
     *      the handle stays open. options is either an encoding or an object with an `encoding`
     *      property: an empty encoding (the default) returns a Buffer and any other value decodes
     *      the bytes into a string. Unlike the fs.readFile descriptor form, the options object of
     *      this method does not default to utf8: readFile({}) still returns a Buffer.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding to use; empty (the default) returns a Buffer
     *      })
     *      ```
     *
     *      Example — the same content as a Buffer and as a string:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readfile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const handle = fs.open(file, 'r');
     *      console.log(Buffer.isBuffer(handle.readFile()));    // true
     *      console.log(handle.readFile({ encoding: 'utf8' })); // hello
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param options the decoding method or the read options
     *      @return the file content
     *
     */
    readFile(options?: {
        encoding?: string;
    }): Class_Buffer | string;

    readFile(callback: (err: Error | undefined | null, retVal: Class_Buffer | string)=>any): void;

    readFile(options: {
        encoding?: string;
    }, callback: (err: Error | undefined | null, retVal: Class_Buffer | string)=>any): void;

    /**
     * @description Reads the whole file from the beginning and leaves the handle open
     *
     *      Seeks to position 0, reads to the end of the file and leaves the position at the end;
     *      the handle stays open. options is either an encoding or an object with an `encoding`
     *      property: an empty encoding (the default) returns a Buffer and any other value decodes
     *      the bytes into a string. Unlike the fs.readFile descriptor form, the options object of
     *      this method does not default to utf8: readFile({}) still returns a Buffer.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding to use; empty (the default) returns a Buffer
     *      })
     *      ```
     *
     *      Example — the same content as a Buffer and as a string:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readfile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const handle = fs.open(file, 'r');
     *      console.log(Buffer.isBuffer(handle.readFile()));    // true
     *      console.log(handle.readFile({ encoding: 'utf8' })); // hello
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param options the decoding method or the read options
     *      @return the file content
     *
     */
    readFileSync(options?: {
        encoding?: string;
    }): Class_Buffer | string;

    /**
     * @description Reads the whole file from the beginning and leaves the handle open
     *
     *      Seeks to position 0, reads to the end of the file and leaves the position at the end;
     *      the handle stays open. options is either an encoding or an object with an `encoding`
     *      property: an empty encoding (the default) returns a Buffer and any other value decodes
     *      the bytes into a string. Unlike the fs.readFile descriptor form, the options object of
     *      this method does not default to utf8: readFile({}) still returns a Buffer.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding to use; empty (the default) returns a Buffer
     *      })
     *      ```
     *
     *      Example — the same content as a Buffer and as a string:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readfile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const handle = fs.open(file, 'r');
     *      console.log(Buffer.isBuffer(handle.readFile()));    // true
     *      console.log(handle.readFile({ encoding: 'utf8' })); // hello
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param options the decoding method or the read options
     *      @return the file content
     *
     */
    readFileAsync(options?: {
        encoding?: string;
    }): Promise<Class_Buffer | string>;

    /**
     *  the string form: an empty or 'buffer' label returns the raw bytes
     */
    readFile(options?: "" | "buffer"): Class_Buffer;

    readFile(callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    readFile(options: "" | "buffer", callback: (err: Error | undefined | null, retVal: Class_Buffer)=>any): void;

    /**
     *  the string form: an empty or 'buffer' label returns the raw bytes
     */
    readFileSync(options?: "" | "buffer"): Class_Buffer;

    /**
     *  the string form: an empty or 'buffer' label returns the raw bytes
     */
    readFileAsync(options?: "" | "buffer"): Promise<Class_Buffer>;

    readFile(options: string): string;

    readFile(options: string, callback: (err: Error | undefined | null, retVal: string)=>any): void;

    readFileSync(options: string): string;

    readFileAsync(options: string): Promise<string>;

    /**
     * @description Reads the whole file and decodes it with an encoding label
     *
     *      The string form is the encoding; an empty label returns a Buffer.
     *      @param options the encoding label
     *      @return the file content
     *
     */
    readFile(options?: string): Class_Buffer | string;

    readFile(callback: (err: Error | undefined | null, retVal: Class_Buffer | string)=>any): void;

    readFile(options: string, callback: (err: Error | undefined | null, retVal: Class_Buffer | string)=>any): void;

    /**
     * @description Reads the whole file and decodes it with an encoding label
     *
     *      The string form is the encoding; an empty label returns a Buffer.
     *      @param options the encoding label
     *      @return the file content
     *
     */
    readFileSync(options?: string): Class_Buffer | string;

    /**
     * @description Reads the whole file and decodes it with an encoding label
     *
     *      The string form is the encoding; an empty label returns a Buffer.
     *      @param options the encoding label
     *      @return the file content
     *
     */
    readFileAsync(options?: string): Promise<Class_Buffer | string>;

    /**
     * @description Replaces the content of the file and returns the number of bytes written
     *
     *      Seeks to position 0, writes the data and truncates the file at the end of the written
     *      content, so the previous content is gone; the handle stays open and the position is left
     *      after the data. opt is the encoding of string data (utf8 by default) or an options
     *      object with an encoding property; the encoding of a Buffer is only validated, the bytes
     *      are written as they are.
     *
     *      The descriptor form of fs.writeFile does the same truncating rewrite.
     *
     *      data may also be a Readable stream or an async iterable/iterable of
     *      Buffer, Uint8Array or string chunks; the chunks are written in order, then
     *      the file is truncated at the end of the written content.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding of string data, default utf8
     *      })
     *      ```
     *
     *      Example — replace a long file with short content:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-writefile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'a much longer content');
     *
     *      const handle = fs.open(file, 'r+');
     *      console.log(handle.writeFile('short')); // 5
     *      console.log(handle.readFile('utf8'));   // short
     *      console.log(handle.stat().size);        // 5
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @param opt the encoding or the write options
     *      @return the number of bytes actually written
     *
     */
    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: {
        encoding?: string;
    }): number;

    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt: {
        encoding?: string;
    }, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Replaces the content of the file and returns the number of bytes written
     *
     *      Seeks to position 0, writes the data and truncates the file at the end of the written
     *      content, so the previous content is gone; the handle stays open and the position is left
     *      after the data. opt is the encoding of string data (utf8 by default) or an options
     *      object with an encoding property; the encoding of a Buffer is only validated, the bytes
     *      are written as they are.
     *
     *      The descriptor form of fs.writeFile does the same truncating rewrite.
     *
     *      data may also be a Readable stream or an async iterable/iterable of
     *      Buffer, Uint8Array or string chunks; the chunks are written in order, then
     *      the file is truncated at the end of the written content.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding of string data, default utf8
     *      })
     *      ```
     *
     *      Example — replace a long file with short content:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-writefile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'a much longer content');
     *
     *      const handle = fs.open(file, 'r+');
     *      console.log(handle.writeFile('short')); // 5
     *      console.log(handle.readFile('utf8'));   // short
     *      console.log(handle.stat().size);        // 5
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @param opt the encoding or the write options
     *      @return the number of bytes actually written
     *
     */
    writeFileSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: {
        encoding?: string;
    }): number;

    /**
     * @description Replaces the content of the file and returns the number of bytes written
     *
     *      Seeks to position 0, writes the data and truncates the file at the end of the written
     *      content, so the previous content is gone; the handle stays open and the position is left
     *      after the data. opt is the encoding of string data (utf8 by default) or an options
     *      object with an encoding property; the encoding of a Buffer is only validated, the bytes
     *      are written as they are.
     *
     *      The descriptor form of fs.writeFile does the same truncating rewrite.
     *
     *      data may also be a Readable stream or an async iterable/iterable of
     *      Buffer, Uint8Array or string chunks; the chunks are written in order, then
     *      the file is truncated at the end of the written content.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding of string data, default utf8
     *      })
     *      ```
     *
     *      Example — replace a long file with short content:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-writefile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'a much longer content');
     *
     *      const handle = fs.open(file, 'r+');
     *      console.log(handle.writeFile('short')); // 5
     *      console.log(handle.readFile('utf8'));   // short
     *      console.log(handle.stat().size);        // 5
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @param opt the encoding or the write options
     *      @return the number of bytes actually written
     *
     */
    writeFileAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: {
        encoding?: string;
    }): Promise<number>;

    /**
     * @description Replaces the file content with string data encoded by a label
     *
     *      The string form is the encoding used for string data; a Buffer is written
     *      as it is.
     *      @param data the data to write
     *      @param opt the encoding label
     *      @return the number of bytes actually written
     *
     */
    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: string): number;

    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt: string, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Replaces the file content with string data encoded by a label
     *
     *      The string form is the encoding used for string data; a Buffer is written
     *      as it is.
     *      @param data the data to write
     *      @param opt the encoding label
     *      @return the number of bytes actually written
     *
     */
    writeFileSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: string): number;

    /**
     * @description Replaces the file content with string data encoded by a label
     *
     *      The string form is the encoding used for string data; a Buffer is written
     *      as it is.
     *      @param data the data to write
     *      @param opt the encoding label
     *      @return the number of bytes actually written
     *
     */
    writeFileAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: string): Promise<number>;

    /**
     * @description Sets the access and modification times of the open file (futimes)
     *
     *      Accepts a Date, a number of seconds since the Unix epoch or a numeric string, the same
     *      forms as fs.utimes; both times must be given.
     *      @param atime the last access time of the file
     *      @param mtime the last modification time of the file
     *
     */
    utimes(atime: number | Date | string, mtime: number | Date | string): void;

    utimes(atime: number | Date | string, mtime: number | Date | string, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Sets the access and modification times of the open file (futimes)
     *
     *      Accepts a Date, a number of seconds since the Unix epoch or a numeric string, the same
     *      forms as fs.utimes; both times must be given.
     *      @param atime the last access time of the file
     *      @param mtime the last modification time of the file
     *
     */
    utimesSync(atime: number | Date | string, mtime: number | Date | string): void;

    /**
     * @description Sets the access and modification times of the open file (futimes)
     *
     *      Accepts a Date, a number of seconds since the Unix epoch or a numeric string, the same
     *      forms as fs.utimes; both times must be given.
     *      @param atime the last access time of the file
     *      @param mtime the last modification time of the file
     *
     */
    utimesAsync(atime: number | Date | string, mtime: number | Date | string): Promise<void>;

    /**
     * @description Changes the owner of the open file (fchown); effective on POSIX systems only
     *
     *      Both ids are numeric POSIX user and group ids; there is no name lookup and no change of
     *      the group list.
     *      @param uid the file owner user id
     *      @param gid the file owner group id
     *
     */
    chown(uid: number, gid: number): void;

    chown(uid: number, gid: number, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Changes the owner of the open file (fchown); effective on POSIX systems only
     *
     *      Both ids are numeric POSIX user and group ids; there is no name lookup and no change of
     *      the group list.
     *      @param uid the file owner user id
     *      @param gid the file owner group id
     *
     */
    chownSync(uid: number, gid: number): void;

    /**
     * @description Changes the owner of the open file (fchown); effective on POSIX systems only
     *
     *      Both ids are numeric POSIX user and group ids; there is no name lookup and no change of
     *      the group list.
     *      @param uid the file owner user id
     *      @param gid the file owner group id
     *
     */
    chownAsync(uid: number, gid: number): Promise<void>;

    /**
     * @description Flushes file data and metadata to the storage device (fsync)
     *
     *      Ensures that everything written through the descriptor survives a crash; a more
     *      expensive operation than datasync where the platform distinguishes the two.
     *
     */
    sync(): void;

    sync(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Flushes file data and metadata to the storage device (fsync)
     *
     *      Ensures that everything written through the descriptor survives a crash; a more
     *      expensive operation than datasync where the platform distinguishes the two.
     *
     */
    syncSync(): void;

    /**
     * @description Flushes file data and metadata to the storage device (fsync)
     *
     *      Ensures that everything written through the descriptor survives a crash; a more
     *      expensive operation than datasync where the platform distinguishes the two.
     *
     */
    syncAsync(): Promise<void>;

    /**
     * @description Flushes file data to the storage device (fdatasync)
     *
     *      Skips the metadata that is not needed to read the data back and is therefore often
     *      cheaper than sync.
     *
     */
    datasync(): void;

    datasync(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Flushes file data to the storage device (fdatasync)
     *
     *      Skips the metadata that is not needed to read the data back and is therefore often
     *      cheaper than sync.
     *
     */
    datasyncSync(): void;

    /**
     * @description Flushes file data to the storage device (fdatasync)
     *
     *      Skips the metadata that is not needed to read the data back and is therefore often
     *      cheaper than sync.
     *
     */
    datasyncAsync(): Promise<void>;

    /**
     * @description Truncates the file to the given length (ftruncate)
     *
     *      A negative length is treated as 0 and the default 0 empties the file; extending a file
     *      fills the new range with zero bytes on POSIX systems. The file position is not changed.
     *      @param len the file size to set, default is 0
     *
     */
    truncate(len?: number): void;

    truncate(callback: (err: Error | undefined | null)=>any): void;

    truncate(len: number, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Truncates the file to the given length (ftruncate)
     *
     *      A negative length is treated as 0 and the default 0 empties the file; extending a file
     *      fills the new range with zero bytes on POSIX systems. The file position is not changed.
     *      @param len the file size to set, default is 0
     *
     */
    truncateSync(len?: number): void;

    /**
     * @description Truncates the file to the given length (ftruncate)
     *
     *      A negative length is treated as 0 and the default 0 empties the file; extending a file
     *      fills the new range with zero bytes on POSIX systems. The file position is not changed.
     *      @param len the file size to set, default is 0
     *
     */
    truncateAsync(len?: number): Promise<void>;

    /**
     * @description Writes data at the current position without seeking to the end
     *
     *      The bytes are written where the descriptor currently points; open the handle with the
     *      'a' or 'a+' flag to make the operating system append at the end of the file regardless
     *      of the position. A string is encoded as utf8 and the number of bytes written is
     *      returned; the handle stays open. data may also be a Readable stream or an async
     *      iterable/iterable of Buffer, Uint8Array or string chunks, written in order.
     *
     *      Example — append through a handle opened with the append flag:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-append-'));
     *      const file = path.join(dir, 'log.txt');
     *      fs.writeFile(file, 'line 1');
     *
     *      const handle = fs.open(file, 'a+');
     *      handle.appendFile('\nline 2');
     *      console.log(handle.readFile('utf8')); // line 1\nline 2
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @return the number of bytes actually written
     *
     */
    appendFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    appendFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, callback: (err: Error | undefined | null, retVal: number)=>any): void;

    /**
     * @description Writes data at the current position without seeking to the end
     *
     *      The bytes are written where the descriptor currently points; open the handle with the
     *      'a' or 'a+' flag to make the operating system append at the end of the file regardless
     *      of the position. A string is encoded as utf8 and the number of bytes written is
     *      returned; the handle stays open. data may also be a Readable stream or an async
     *      iterable/iterable of Buffer, Uint8Array or string chunks, written in order.
     *
     *      Example — append through a handle opened with the append flag:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-append-'));
     *      const file = path.join(dir, 'log.txt');
     *      fs.writeFile(file, 'line 1');
     *
     *      const handle = fs.open(file, 'a+');
     *      handle.appendFile('\nline 2');
     *      console.log(handle.readFile('utf8')); // line 1\nline 2
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @return the number of bytes actually written
     *
     */
    appendFileSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Writes data at the current position without seeking to the end
     *
     *      The bytes are written where the descriptor currently points; open the handle with the
     *      'a' or 'a+' flag to make the operating system append at the end of the file regardless
     *      of the position. A string is encoded as utf8 and the number of bytes written is
     *      returned; the handle stays open. data may also be a Readable stream or an async
     *      iterable/iterable of Buffer, Uint8Array or string chunks, written in order.
     *
     *      Example — append through a handle opened with the append flag:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-append-'));
     *      const file = path.join(dir, 'log.txt');
     *      fs.writeFile(file, 'line 1');
     *
     *      const handle = fs.open(file, 'a+');
     *      handle.appendFile('\nline 2');
     *      console.log(handle.readFile('utf8')); // line 1\nline 2
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @return the number of bytes actually written
     *
     */
    appendFileAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<number>;

    /**
     * @description Releases the descriptor and closes the file
     *
     *      After close() the handle reports fd -1 and every other member fails with an invalid
     *      handle error; the file data itself is unaffected. A second close() throws a bad file
     *      descriptor error.
     *
     */
    close(): void;

    close(callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Releases the descriptor and closes the file
     *
     *      After close() the handle reports fd -1 and every other member fails with an invalid
     *      handle error; the file data itself is unaffected. A second close() throws a bad file
     *      descriptor error.
     *
     */
    closeSync(): void;

    /**
     * @description Releases the descriptor and closes the file
     *
     *      After close() the handle reports fd -1 and every other member fails with an invalid
     *      handle error; the file data itself is unaffected. A second close() throws a bad file
     *      descriptor error.
     *
     */
    closeAsync(): Promise<void>;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/Stat.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/**
 * The promise variant of the FileHandle class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_FileHandlePromise extends Class_object {
    /**
     * @description Wraps an existing file descriptor in a FileHandle
     *
     *      The descriptor is used as it is and is owned by the returned handle: close() closes it
     *      and every other member reports an invalid handle afterwards. fibjs does not expose the
     *      class as a JavaScript global (`typeof FileHandle` is 'undefined'), so in practice handles
     *      are obtained from fs.open and fs.promises.open.
     *      @param fd the file descriptor value
     *
     */
    constructor(fd: number);

    /**
     * @description File descriptor number of the open handle
     *
     *      A positive integer while the handle is open and -1 after close(). The number can be
     *      passed to the descriptor functions of the fs module (fs.fstat, fs.read, fs.write,
     *      fs.fsync, fs.close and others), which accept an integer or a FileHandle alike.
     *
     */
    readonly fd: number;

    /**
     * @description Changes the permission bits of the open file (fchmod); effective on POSIX systems
     *
     *      Applies mode to the file the descriptor addresses, without a path lookup; on Windows only
     *      the write bit is meaningful.
     *      @param mode the access permission to set
     *
     */
    chmod(mode: number): Promise<void>;

    /**
     * @description Changes the permission bits of the open file (fchmod); effective on POSIX systems
     *
     *      Applies mode to the file the descriptor addresses, without a path lookup; on Windows only
     *      the write bit is meaningful.
     *      @param mode the access permission to set
     *
     */
    chmodSync(mode: number): void;

    /**
     * @description Changes the permission bits of the open file (fchmod); effective on POSIX systems
     *
     *      Applies mode to the file the descriptor addresses, without a path lookup; on Windows only
     *      the write bit is meaningful.
     *      @param mode the access permission to set
     *
     */
    chmodAsync(mode: number): Promise<void>;

    /**
     * @description Reads the status of the open file (fstat)
     *
     *      The returned Stat describes the file the descriptor addresses and is not bound to a path,
     *      so its name property is an empty string (unlike fs.stat).
     *      @return the basic information of the file
     *
     */
    stat(): Promise<Class_Stat>;

    /**
     * @description Reads the status of the open file (fstat)
     *
     *      The returned Stat describes the file the descriptor addresses and is not bound to a path,
     *      so its name property is an empty string (unlike fs.stat).
     *      @return the basic information of the file
     *
     */
    statSync(): Class_Stat;

    /**
     * @description Reads the status of the open file (fstat)
     *
     *      The returned Stat describes the file the descriptor addresses and is not bound to a path,
     *      so its name property is an empty string (unlike fs.stat).
     *      @return the basic information of the file
     *
     */
    statAsync(): Promise<Class_Stat>;

    /**
     * @description Reads bytes from the file into a Buffer, optionally at a given position
     *
     *      Bytes are read into buffer starting at buffer[offset]; at most length bytes are read and
     *      a short read only happens at the end of the file. The default length 0 reads nothing and
     *      returns bytesRead 0; the options form below instead defaults to buffer.length - offset.
     *      position greater than -1 seeks the descriptor before reading (so the position is left
     *      after the data), the default -1 reads from the current position. The result object holds
     *      bytesRead, the number of bytes actually read, and buffer, the same Buffer.
     *
     *      The options form read(options) takes the properties below; its buffer is allocated with
     *      16384 bytes when missing and offset/length/position have the same meaning. An explicit
     *      position also moves the current position.
     *
     *      options supports the following properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "buffer": Buffer.alloc(16384), // the destination; allocated when not provided
     *          "offset": 0, // the write offset inside the buffer, default 0
     *          "length": 0, // bytes to read; default buffer.length - offset in this form
     *          "position": -1 // the file position to read from, default the current position
     *      })
     *      ```
     *
     *      Throws RangeError when offset is negative or length is larger than buffer.length -
     *      offset; an invalid or closed handle reports a bad file descriptor error instead.
     *
     *      Example — read a middle slice and then continue sequentially:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-read-'));
     *      const file = path.join(dir, 'read.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r');
     *      const first = handle.read(Buffer.alloc(3), 0, 3, 0);
     *      const next = handle.read(Buffer.alloc(2), 0, 2);
     *      console.log(first.buffer.toString(), next.buffer.toString()); // 012 34
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write the read result into
     *      @param offset the Buffer write offset, default is 0
     *      @param length the number of bytes to read from the file, default is 0
     *      @param position the file read position, default is the current file position
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    read(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): Promise<{
        bytesRead: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Reads bytes from the file into a Buffer, optionally at a given position
     *
     *      Bytes are read into buffer starting at buffer[offset]; at most length bytes are read and
     *      a short read only happens at the end of the file. The default length 0 reads nothing and
     *      returns bytesRead 0; the options form below instead defaults to buffer.length - offset.
     *      position greater than -1 seeks the descriptor before reading (so the position is left
     *      after the data), the default -1 reads from the current position. The result object holds
     *      bytesRead, the number of bytes actually read, and buffer, the same Buffer.
     *
     *      The options form read(options) takes the properties below; its buffer is allocated with
     *      16384 bytes when missing and offset/length/position have the same meaning. An explicit
     *      position also moves the current position.
     *
     *      options supports the following properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "buffer": Buffer.alloc(16384), // the destination; allocated when not provided
     *          "offset": 0, // the write offset inside the buffer, default 0
     *          "length": 0, // bytes to read; default buffer.length - offset in this form
     *          "position": -1 // the file position to read from, default the current position
     *      })
     *      ```
     *
     *      Throws RangeError when offset is negative or length is larger than buffer.length -
     *      offset; an invalid or closed handle reports a bad file descriptor error instead.
     *
     *      Example — read a middle slice and then continue sequentially:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-read-'));
     *      const file = path.join(dir, 'read.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r');
     *      const first = handle.read(Buffer.alloc(3), 0, 3, 0);
     *      const next = handle.read(Buffer.alloc(2), 0, 2);
     *      console.log(first.buffer.toString(), next.buffer.toString()); // 012 34
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write the read result into
     *      @param offset the Buffer write offset, default is 0
     *      @param length the number of bytes to read from the file, default is 0
     *      @param position the file read position, default is the current file position
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readSync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): {
        bytesRead: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Reads bytes from the file into a Buffer, optionally at a given position
     *
     *      Bytes are read into buffer starting at buffer[offset]; at most length bytes are read and
     *      a short read only happens at the end of the file. The default length 0 reads nothing and
     *      returns bytesRead 0; the options form below instead defaults to buffer.length - offset.
     *      position greater than -1 seeks the descriptor before reading (so the position is left
     *      after the data), the default -1 reads from the current position. The result object holds
     *      bytesRead, the number of bytes actually read, and buffer, the same Buffer.
     *
     *      The options form read(options) takes the properties below; its buffer is allocated with
     *      16384 bytes when missing and offset/length/position have the same meaning. An explicit
     *      position also moves the current position.
     *
     *      options supports the following properties:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "buffer": Buffer.alloc(16384), // the destination; allocated when not provided
     *          "offset": 0, // the write offset inside the buffer, default 0
     *          "length": 0, // bytes to read; default buffer.length - offset in this form
     *          "position": -1 // the file position to read from, default the current position
     *      })
     *      ```
     *
     *      Throws RangeError when offset is negative or length is larger than buffer.length -
     *      offset; an invalid or closed handle reports a bad file descriptor error instead.
     *
     *      Example — read a middle slice and then continue sequentially:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-read-'));
     *      const file = path.join(dir, 'read.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r');
     *      const first = handle.read(Buffer.alloc(3), 0, 3, 0);
     *      const next = handle.read(Buffer.alloc(2), 0, 2);
     *      console.log(first.buffer.toString(), next.buffer.toString()); // 012 34
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write the read result into
     *      @param offset the Buffer write offset, default is 0
     *      @param length the number of bytes to read from the file, default is 0
     *      @param position the file read position, default is the current file position
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readAsync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): Promise<{
        bytesRead: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Reads bytes from the file with all parameters in one options object
     *
     *      Equivalent to read(buffer, offset, length, position) with the properties of options
     *      filling the parameters; see the first form for the result shape, the defaults (a
     *      16384-byte buffer when buffer is missing) and the position rules.
     *      @param options the read options
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    read(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }): Promise<{
        bytesRead: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Reads bytes from the file with all parameters in one options object
     *
     *      Equivalent to read(buffer, offset, length, position) with the properties of options
     *      filling the parameters; see the first form for the result shape, the defaults (a
     *      16384-byte buffer when buffer is missing) and the position rules.
     *      @param options the read options
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readSync(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }): {
        bytesRead: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Reads bytes from the file with all parameters in one options object
     *
     *      Equivalent to read(buffer, offset, length, position) with the properties of options
     *      filling the parameters; see the first form for the result shape, the defaults (a
     *      16384-byte buffer when buffer is missing) and the position rules.
     *      @param options the read options
     *      @return an object containing the bytesRead and buffer properties
     *
     */
    readAsync(options: {
        buffer?: Class_Buffer | ArrayBufferView | ArrayBufferLike;
        offset?: number;
        length?: number;
        position?: number;
    }): Promise<{
        bytesRead: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Writes bytes from a Buffer, optionally at a given position
     *
     *      Writes length bytes starting at buffer[offset]. The default length -1 means "up to the
     *      end of the buffer" and the default offset 0 starts at the beginning, so the defaults are
     *      usable as a plain write. A position greater than -1 seeks the descriptor first, and the
     *      write also leaves the position after the data; the default -1 writes at the current
     *      position. The result object holds bytesWritten and buffer.
     *
     *      The string form write(string, position, encoding) encodes the string first and then
     *      writes the resulting bytes with the same position rules.
     *
     *      Example — overwrite a range in the middle of a file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-write-'));
     *      const file = path.join(dir, 'write.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r+');
     *      const result = handle.write(Buffer.from('AB'), 0, 2, 4);
     *      console.log(result.bytesWritten);     // 2
     *      console.log(handle.readFile('utf8'));  // 0123AB6789
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write
     *      @param offset the Buffer data read offset, default is 0
     *      @param length the number of bytes to write to the file, default is -1
     *      @param position the file write position, default is the current file position
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    write(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): Promise<{
        bytesWritten: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Writes bytes from a Buffer, optionally at a given position
     *
     *      Writes length bytes starting at buffer[offset]. The default length -1 means "up to the
     *      end of the buffer" and the default offset 0 starts at the beginning, so the defaults are
     *      usable as a plain write. A position greater than -1 seeks the descriptor first, and the
     *      write also leaves the position after the data; the default -1 writes at the current
     *      position. The result object holds bytesWritten and buffer.
     *
     *      The string form write(string, position, encoding) encodes the string first and then
     *      writes the resulting bytes with the same position rules.
     *
     *      Example — overwrite a range in the middle of a file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-write-'));
     *      const file = path.join(dir, 'write.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r+');
     *      const result = handle.write(Buffer.from('AB'), 0, 2, 4);
     *      console.log(result.bytesWritten);     // 2
     *      console.log(handle.readFile('utf8'));  // 0123AB6789
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write
     *      @param offset the Buffer data read offset, default is 0
     *      @param length the number of bytes to write to the file, default is -1
     *      @param position the file write position, default is the current file position
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeSync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): {
        bytesWritten: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Writes bytes from a Buffer, optionally at a given position
     *
     *      Writes length bytes starting at buffer[offset]. The default length -1 means "up to the
     *      end of the buffer" and the default offset 0 starts at the beginning, so the defaults are
     *      usable as a plain write. A position greater than -1 seeks the descriptor first, and the
     *      write also leaves the position after the data; the default -1 writes at the current
     *      position. The result object holds bytesWritten and buffer.
     *
     *      The string form write(string, position, encoding) encodes the string first and then
     *      writes the resulting bytes with the same position rules.
     *
     *      Example — overwrite a range in the middle of a file:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-write-'));
     *      const file = path.join(dir, 'write.txt');
     *      fs.writeFile(file, '0123456789');
     *
     *      const handle = fs.open(file, 'r+');
     *      const result = handle.write(Buffer.from('AB'), 0, 2, 4);
     *      console.log(result.bytesWritten);     // 2
     *      console.log(handle.readFile('utf8'));  // 0123AB6789
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param buffer the Buffer object to write
     *      @param offset the Buffer data read offset, default is 0
     *      @param length the number of bytes to write to the file, default is -1
     *      @param position the file write position, default is the current file position
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeAsync(buffer: Class_Buffer | ArrayBufferView | ArrayBufferLike, offset?: number, length?: number, position?: number): Promise<{
        bytesWritten: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Writes a string, encoding it and optionally seeking first
     *
     *      The string is encoded with encoding (utf8 by default) and the bytes are written with
     *      the same position rules and result shape as the Buffer form.
     *      @param string the string to write
     *      @param position the file write position, default is the current file position
     *      @param encoding the decoding method, utf8 by default
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    write(string: string, position?: number, encoding?: string): Promise<{
        bytesWritten: number;
        buffer: Class_Buffer;
    }>;

    /**
     * @description Writes a string, encoding it and optionally seeking first
     *
     *      The string is encoded with encoding (utf8 by default) and the bytes are written with
     *      the same position rules and result shape as the Buffer form.
     *      @param string the string to write
     *      @param position the file write position, default is the current file position
     *      @param encoding the decoding method, utf8 by default
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeSync(string: string, position?: number, encoding?: string): {
        bytesWritten: number;
        buffer: Class_Buffer;
    };

    /**
     * @description Writes a string, encoding it and optionally seeking first
     *
     *      The string is encoded with encoding (utf8 by default) and the bytes are written with
     *      the same position rules and result shape as the Buffer form.
     *      @param string the string to write
     *      @param position the file write position, default is the current file position
     *      @param encoding the decoding method, utf8 by default
     *      @return an object containing the bytesWritten and buffer properties
     *
     */
    writeAsync(string: string, position?: number, encoding?: string): Promise<{
        bytesWritten: number;
        buffer: Class_Buffer;
    }>;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFile(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }): Promise<Class_Buffer>;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileSync(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }): Class_Buffer;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileAsync(options: ({ encoding?: string; }) & { encoding?: "" | "buffer" }): Promise<Class_Buffer>;

    readFile(options: {
        encoding?: string;
    }): Promise<string>;

    readFileSync(options: {
        encoding?: string;
    }): string;

    readFileAsync(options: {
        encoding?: string;
    }): Promise<string>;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFile(): Promise<Class_Buffer>;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileSync(): Class_Buffer;

    /**
     *  no encoding or the 'buffer' label: the raw bytes; any other encoding decodes the content
     */
    readFileAsync(): Promise<Class_Buffer>;

    /**
     * @description Reads the whole file from the beginning and leaves the handle open
     *
     *      Seeks to position 0, reads to the end of the file and leaves the position at the end;
     *      the handle stays open. options is either an encoding or an object with an `encoding`
     *      property: an empty encoding (the default) returns a Buffer and any other value decodes
     *      the bytes into a string. Unlike the fs.readFile descriptor form, the options object of
     *      this method does not default to utf8: readFile({}) still returns a Buffer.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding to use; empty (the default) returns a Buffer
     *      })
     *      ```
     *
     *      Example — the same content as a Buffer and as a string:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readfile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const handle = fs.open(file, 'r');
     *      console.log(Buffer.isBuffer(handle.readFile()));    // true
     *      console.log(handle.readFile({ encoding: 'utf8' })); // hello
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param options the decoding method or the read options
     *      @return the file content
     *
     */
    readFile(options?: {
        encoding?: string;
    }): Promise<Class_Buffer | string>;

    /**
     * @description Reads the whole file from the beginning and leaves the handle open
     *
     *      Seeks to position 0, reads to the end of the file and leaves the position at the end;
     *      the handle stays open. options is either an encoding or an object with an `encoding`
     *      property: an empty encoding (the default) returns a Buffer and any other value decodes
     *      the bytes into a string. Unlike the fs.readFile descriptor form, the options object of
     *      this method does not default to utf8: readFile({}) still returns a Buffer.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding to use; empty (the default) returns a Buffer
     *      })
     *      ```
     *
     *      Example — the same content as a Buffer and as a string:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readfile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const handle = fs.open(file, 'r');
     *      console.log(Buffer.isBuffer(handle.readFile()));    // true
     *      console.log(handle.readFile({ encoding: 'utf8' })); // hello
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param options the decoding method or the read options
     *      @return the file content
     *
     */
    readFileSync(options?: {
        encoding?: string;
    }): Class_Buffer | string;

    /**
     * @description Reads the whole file from the beginning and leaves the handle open
     *
     *      Seeks to position 0, reads to the end of the file and leaves the position at the end;
     *      the handle stays open. options is either an encoding or an object with an `encoding`
     *      property: an empty encoding (the default) returns a Buffer and any other value decodes
     *      the bytes into a string. Unlike the fs.readFile descriptor form, the options object of
     *      this method does not default to utf8: readFile({}) still returns a Buffer.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding to use; empty (the default) returns a Buffer
     *      })
     *      ```
     *
     *      Example — the same content as a Buffer and as a string:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-readfile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const handle = fs.open(file, 'r');
     *      console.log(Buffer.isBuffer(handle.readFile()));    // true
     *      console.log(handle.readFile({ encoding: 'utf8' })); // hello
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param options the decoding method or the read options
     *      @return the file content
     *
     */
    readFileAsync(options?: {
        encoding?: string;
    }): Promise<Class_Buffer | string>;

    /**
     *  the string form: an empty or 'buffer' label returns the raw bytes
     */
    readFile(options?: "" | "buffer"): Promise<Class_Buffer>;

    /**
     *  the string form: an empty or 'buffer' label returns the raw bytes
     */
    readFileSync(options?: "" | "buffer"): Class_Buffer;

    /**
     *  the string form: an empty or 'buffer' label returns the raw bytes
     */
    readFileAsync(options?: "" | "buffer"): Promise<Class_Buffer>;

    readFile(options: string): Promise<string>;

    readFileSync(options: string): string;

    readFileAsync(options: string): Promise<string>;

    /**
     * @description Reads the whole file and decodes it with an encoding label
     *
     *      The string form is the encoding; an empty label returns a Buffer.
     *      @param options the encoding label
     *      @return the file content
     *
     */
    readFile(options?: string): Promise<Class_Buffer | string>;

    /**
     * @description Reads the whole file and decodes it with an encoding label
     *
     *      The string form is the encoding; an empty label returns a Buffer.
     *      @param options the encoding label
     *      @return the file content
     *
     */
    readFileSync(options?: string): Class_Buffer | string;

    /**
     * @description Reads the whole file and decodes it with an encoding label
     *
     *      The string form is the encoding; an empty label returns a Buffer.
     *      @param options the encoding label
     *      @return the file content
     *
     */
    readFileAsync(options?: string): Promise<Class_Buffer | string>;

    /**
     * @description Replaces the content of the file and returns the number of bytes written
     *
     *      Seeks to position 0, writes the data and truncates the file at the end of the written
     *      content, so the previous content is gone; the handle stays open and the position is left
     *      after the data. opt is the encoding of string data (utf8 by default) or an options
     *      object with an encoding property; the encoding of a Buffer is only validated, the bytes
     *      are written as they are.
     *
     *      The descriptor form of fs.writeFile does the same truncating rewrite.
     *
     *      data may also be a Readable stream or an async iterable/iterable of
     *      Buffer, Uint8Array or string chunks; the chunks are written in order, then
     *      the file is truncated at the end of the written content.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding of string data, default utf8
     *      })
     *      ```
     *
     *      Example — replace a long file with short content:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-writefile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'a much longer content');
     *
     *      const handle = fs.open(file, 'r+');
     *      console.log(handle.writeFile('short')); // 5
     *      console.log(handle.readFile('utf8'));   // short
     *      console.log(handle.stat().size);        // 5
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @param opt the encoding or the write options
     *      @return the number of bytes actually written
     *
     */
    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: {
        encoding?: string;
    }): Promise<number>;

    /**
     * @description Replaces the content of the file and returns the number of bytes written
     *
     *      Seeks to position 0, writes the data and truncates the file at the end of the written
     *      content, so the previous content is gone; the handle stays open and the position is left
     *      after the data. opt is the encoding of string data (utf8 by default) or an options
     *      object with an encoding property; the encoding of a Buffer is only validated, the bytes
     *      are written as they are.
     *
     *      The descriptor form of fs.writeFile does the same truncating rewrite.
     *
     *      data may also be a Readable stream or an async iterable/iterable of
     *      Buffer, Uint8Array or string chunks; the chunks are written in order, then
     *      the file is truncated at the end of the written content.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding of string data, default utf8
     *      })
     *      ```
     *
     *      Example — replace a long file with short content:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-writefile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'a much longer content');
     *
     *      const handle = fs.open(file, 'r+');
     *      console.log(handle.writeFile('short')); // 5
     *      console.log(handle.readFile('utf8'));   // short
     *      console.log(handle.stat().size);        // 5
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @param opt the encoding or the write options
     *      @return the number of bytes actually written
     *
     */
    writeFileSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: {
        encoding?: string;
    }): number;

    /**
     * @description Replaces the content of the file and returns the number of bytes written
     *
     *      Seeks to position 0, writes the data and truncates the file at the end of the written
     *      content, so the previous content is gone; the handle stays open and the position is left
     *      after the data. opt is the encoding of string data (utf8 by default) or an options
     *      object with an encoding property; the encoding of a Buffer is only validated, the bytes
     *      are written as they are.
     *
     *      The descriptor form of fs.writeFile does the same truncating rewrite.
     *
     *      data may also be a Readable stream or an async iterable/iterable of
     *      Buffer, Uint8Array or string chunks; the chunks are written in order, then
     *      the file is truncated at the end of the written content.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "encoding": "utf8" // the encoding of string data, default utf8
     *      })
     *      ```
     *
     *      Example — replace a long file with short content:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-writefile-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'a much longer content');
     *
     *      const handle = fs.open(file, 'r+');
     *      console.log(handle.writeFile('short')); // 5
     *      console.log(handle.readFile('utf8'));   // short
     *      console.log(handle.stat().size);        // 5
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @param opt the encoding or the write options
     *      @return the number of bytes actually written
     *
     */
    writeFileAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: {
        encoding?: string;
    }): Promise<number>;

    /**
     * @description Replaces the file content with string data encoded by a label
     *
     *      The string form is the encoding used for string data; a Buffer is written
     *      as it is.
     *      @param data the data to write
     *      @param opt the encoding label
     *      @return the number of bytes actually written
     *
     */
    writeFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: string): Promise<number>;

    /**
     * @description Replaces the file content with string data encoded by a label
     *
     *      The string form is the encoding used for string data; a Buffer is written
     *      as it is.
     *      @param data the data to write
     *      @param opt the encoding label
     *      @return the number of bytes actually written
     *
     */
    writeFileSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: string): number;

    /**
     * @description Replaces the file content with string data encoded by a label
     *
     *      The string form is the encoding used for string data; a Buffer is written
     *      as it is.
     *      @param data the data to write
     *      @param opt the encoding label
     *      @return the number of bytes actually written
     *
     */
    writeFileAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, opt?: string): Promise<number>;

    /**
     * @description Sets the access and modification times of the open file (futimes)
     *
     *      Accepts a Date, a number of seconds since the Unix epoch or a numeric string, the same
     *      forms as fs.utimes; both times must be given.
     *      @param atime the last access time of the file
     *      @param mtime the last modification time of the file
     *
     */
    utimes(atime: number | Date | string, mtime: number | Date | string): Promise<void>;

    /**
     * @description Sets the access and modification times of the open file (futimes)
     *
     *      Accepts a Date, a number of seconds since the Unix epoch or a numeric string, the same
     *      forms as fs.utimes; both times must be given.
     *      @param atime the last access time of the file
     *      @param mtime the last modification time of the file
     *
     */
    utimesSync(atime: number | Date | string, mtime: number | Date | string): void;

    /**
     * @description Sets the access and modification times of the open file (futimes)
     *
     *      Accepts a Date, a number of seconds since the Unix epoch or a numeric string, the same
     *      forms as fs.utimes; both times must be given.
     *      @param atime the last access time of the file
     *      @param mtime the last modification time of the file
     *
     */
    utimesAsync(atime: number | Date | string, mtime: number | Date | string): Promise<void>;

    /**
     * @description Changes the owner of the open file (fchown); effective on POSIX systems only
     *
     *      Both ids are numeric POSIX user and group ids; there is no name lookup and no change of
     *      the group list.
     *      @param uid the file owner user id
     *      @param gid the file owner group id
     *
     */
    chown(uid: number, gid: number): Promise<void>;

    /**
     * @description Changes the owner of the open file (fchown); effective on POSIX systems only
     *
     *      Both ids are numeric POSIX user and group ids; there is no name lookup and no change of
     *      the group list.
     *      @param uid the file owner user id
     *      @param gid the file owner group id
     *
     */
    chownSync(uid: number, gid: number): void;

    /**
     * @description Changes the owner of the open file (fchown); effective on POSIX systems only
     *
     *      Both ids are numeric POSIX user and group ids; there is no name lookup and no change of
     *      the group list.
     *      @param uid the file owner user id
     *      @param gid the file owner group id
     *
     */
    chownAsync(uid: number, gid: number): Promise<void>;

    /**
     * @description Flushes file data and metadata to the storage device (fsync)
     *
     *      Ensures that everything written through the descriptor survives a crash; a more
     *      expensive operation than datasync where the platform distinguishes the two.
     *
     */
    sync(): Promise<void>;

    /**
     * @description Flushes file data and metadata to the storage device (fsync)
     *
     *      Ensures that everything written through the descriptor survives a crash; a more
     *      expensive operation than datasync where the platform distinguishes the two.
     *
     */
    syncSync(): void;

    /**
     * @description Flushes file data and metadata to the storage device (fsync)
     *
     *      Ensures that everything written through the descriptor survives a crash; a more
     *      expensive operation than datasync where the platform distinguishes the two.
     *
     */
    syncAsync(): Promise<void>;

    /**
     * @description Flushes file data to the storage device (fdatasync)
     *
     *      Skips the metadata that is not needed to read the data back and is therefore often
     *      cheaper than sync.
     *
     */
    datasync(): Promise<void>;

    /**
     * @description Flushes file data to the storage device (fdatasync)
     *
     *      Skips the metadata that is not needed to read the data back and is therefore often
     *      cheaper than sync.
     *
     */
    datasyncSync(): void;

    /**
     * @description Flushes file data to the storage device (fdatasync)
     *
     *      Skips the metadata that is not needed to read the data back and is therefore often
     *      cheaper than sync.
     *
     */
    datasyncAsync(): Promise<void>;

    /**
     * @description Truncates the file to the given length (ftruncate)
     *
     *      A negative length is treated as 0 and the default 0 empties the file; extending a file
     *      fills the new range with zero bytes on POSIX systems. The file position is not changed.
     *      @param len the file size to set, default is 0
     *
     */
    truncate(len?: number): Promise<void>;

    /**
     * @description Truncates the file to the given length (ftruncate)
     *
     *      A negative length is treated as 0 and the default 0 empties the file; extending a file
     *      fills the new range with zero bytes on POSIX systems. The file position is not changed.
     *      @param len the file size to set, default is 0
     *
     */
    truncateSync(len?: number): void;

    /**
     * @description Truncates the file to the given length (ftruncate)
     *
     *      A negative length is treated as 0 and the default 0 empties the file; extending a file
     *      fills the new range with zero bytes on POSIX systems. The file position is not changed.
     *      @param len the file size to set, default is 0
     *
     */
    truncateAsync(len?: number): Promise<void>;

    /**
     * @description Writes data at the current position without seeking to the end
     *
     *      The bytes are written where the descriptor currently points; open the handle with the
     *      'a' or 'a+' flag to make the operating system append at the end of the file regardless
     *      of the position. A string is encoded as utf8 and the number of bytes written is
     *      returned; the handle stays open. data may also be a Readable stream or an async
     *      iterable/iterable of Buffer, Uint8Array or string chunks, written in order.
     *
     *      Example — append through a handle opened with the append flag:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-append-'));
     *      const file = path.join(dir, 'log.txt');
     *      fs.writeFile(file, 'line 1');
     *
     *      const handle = fs.open(file, 'a+');
     *      handle.appendFile('\nline 2');
     *      console.log(handle.readFile('utf8')); // line 1\nline 2
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @return the number of bytes actually written
     *
     */
    appendFile(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<number>;

    /**
     * @description Writes data at the current position without seeking to the end
     *
     *      The bytes are written where the descriptor currently points; open the handle with the
     *      'a' or 'a+' flag to make the operating system append at the end of the file regardless
     *      of the position. A string is encoded as utf8 and the number of bytes written is
     *      returned; the handle stays open. data may also be a Readable stream or an async
     *      iterable/iterable of Buffer, Uint8Array or string chunks, written in order.
     *
     *      Example — append through a handle opened with the append flag:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-append-'));
     *      const file = path.join(dir, 'log.txt');
     *      fs.writeFile(file, 'line 1');
     *
     *      const handle = fs.open(file, 'a+');
     *      handle.appendFile('\nline 2');
     *      console.log(handle.readFile('utf8')); // line 1\nline 2
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @return the number of bytes actually written
     *
     */
    appendFileSync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): number;

    /**
     * @description Writes data at the current position without seeking to the end
     *
     *      The bytes are written where the descriptor currently points; open the handle with the
     *      'a' or 'a+' flag to make the operating system append at the end of the file regardless
     *      of the position. A string is encoded as utf8 and the number of bytes written is
     *      returned; the handle stays open. data may also be a Readable stream or an async
     *      iterable/iterable of Buffer, Uint8Array or string chunks, written in order.
     *
     *      Example — append through a handle opened with the append flag:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-append-'));
     *      const file = path.join(dir, 'log.txt');
     *      fs.writeFile(file, 'line 1');
     *
     *      const handle = fs.open(file, 'a+');
     *      handle.appendFile('\nline 2');
     *      console.log(handle.readFile('utf8')); // line 1\nline 2
     *
     *      handle.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param data the data to write
     *      @return the number of bytes actually written
     *
     */
    appendFileAsync(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<number>;

    /**
     * @description Releases the descriptor and closes the file
     *
     *      After close() the handle reports fd -1 and every other member fails with an invalid
     *      handle error; the file data itself is unaffected. A second close() throws a bad file
     *      descriptor error.
     *
     */
    close(): Promise<void>;

    /**
     * @description Releases the descriptor and closes the file
     *
     *      After close() the handle reports fd -1 and every other member fails with an invalid
     *      handle error; the file data itself is unaffected. A second close() throws a bad file
     *      descriptor error.
     *
     */
    closeSync(): void;

    /**
     * @description Releases the descriptor and closes the file
     *
     *      After close() the handle reports fd -1 and every other member fails with an invalid
     *      handle error; the file data itself is unaffected. A second close() throws a bad file
     *      descriptor error.
     *
     */
    closeAsync(): Promise<void>;

}


declare namespace Class_FileHandle {
    const promises: FIBJS.GeneralObject;
}
