/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/SeekableStream.d.ts" />
/**
 * @description Binary file stream: reads, writes and positions one open file
 *
 *  FileStream is the native stream behind fs.openFile and the backing store of
 *  the fs.createReadStream and fs.createWriteStream wrappers. It owns an open
 *  file descriptor, so the operating system keeps the position: each read/write
 *  advances it, seek/tell/rewind move it, and size/truncate/eof inspect the
 *  file. The class is not exposed as a global in fibjs; for descriptor calls
 *  without stream behavior use the FileHandle that fs.open returns instead.
 *
 *  createReadStream and createWriteStream return JavaScript Readable/Writable
 *  wrappers over a native FileStream (or RangeStream) rather than this class
 *  directly; the positioning helpers below are delegated to that backing stream
 *  once its background open finishes. Call fs.openFile when the native stream
 *  is needed immediately.
 *
 *  Concepts:
 *
 *  - **Position**: one descriptor and one position shared by reads and writes. A
 *    write at the position extends the file (a seek past the end then a write
 *    creates a zero-filled hole); `seek` uses fs.SEEK_SET/CUR/END and, unlike
 *    MemoryStream, does not clamp the result. `truncate` resizes the file and
 *    keeps the position. See SeekableStream for the shared positioning contract.
 *  - **close**: close() closes the descriptor and is idempotent. Every member
 *    then throws an Error [20009] with code `EBADF` and the message "FileStream:
 *    file is closed." Switch on `err.code`, not on `err.number`: the number is the
 *    historical grouping shared by every closed-handle error.
 *  - **name vs stat().name**: `name` is the path the file was opened with
 *    (normalized, still relative when a relative path was given), while
 *    stat().name is only the base name (see Stat).
 *  - **Notes**: `fs.open` returns a FileHandle rather than a stream, and the
 *    ReadStream returned by createReadStream accepts an inclusive start/end range
 *    and delegates positioning helpers to its native backing stream after open.
 *
 *  Obtained from:
 *  - `fs.openFile(path[, flags])` — the binary file stream, positioned at 0;
 *  - `fs.createReadStream(path[, options])` — the native backing stream of the
 *    Readable wrapper, or a RangeStream over one when start/end are given;
 *  - `fs.createWriteStream(path[, options])` — the native backing stream of the
 *    Writable wrapper opened for writing.
 *
 *  Example 1 — write, seek and read the same file:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-filestream-'));
 *  const file = path.join(dir, 'data.bin');
 *
 *  const stm = fs.openFile(file, 'w+');
 *  stm.write(Buffer.from('hello world'));
 *  stm.seek(6, fs.SEEK_SET);
 *  console.log(stm.readAll().toString()); // world
 *  console.log(stm.name.endsWith('data.bin'), stm.size()); // true 11
 *
 *  stm.close();
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 2 — read an inclusive slice from an opened file stream:
 *  ```JavaScript
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-filestream-'));
 *  const file = path.join(dir, 'data.txt');
 *  fs.writeFile(file, '0123456789');
 *
 *  const stm = fs.openFile(file, 'r');
 *  stm.seek(2, fs.SEEK_SET);
 *  console.log(stm.read(4).toString()); // 2345
 *
 *  stm.close();
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 */
declare class Class_FileStream extends Class_SeekableStream {
    /**
     * @description Opens a file and builds a positioned stream for it
     *
     *      Opens the file with the `flags` option (default 'r') and positions the
     *      stream at 0. The recognized options are `flags`, `start` and `end`. This
     *      is the native class used by fs.openFile; fs.createReadStream and
     *      fs.createWriteStream return JavaScript stream wrappers that keep a
     *      FileStream as their backing store and open it in the background.
     *
     *      A failure to open is thrown as an Error with the usual `code` (ENOENT and
     *      friends); the stream wrappers report open failures through an 'error'
     *      event instead.
     *
     *      Example — open a file stream directly:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-file-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const stm = fs.openFile(file, 'r');
     *      console.log(stm.readAll().toString()); // hello
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param path the file to open
     *      @param options open options, `{ flags, start, end }`
     *
     */
    constructor(path: string, options?: {
        flags?: string;
        start?: number;
        end?: number;
    });

    /**
     * @description Queries the current file name
     *
     *      The path passed to the open function, with platform separators normalized
     *      but not resolved against the current directory: opening 'data.txt' keeps
     *      'data.txt', an absolute path stays absolute. Reading it after close()
     *      throws [20009] with code `EBADF`.
     *
     *      Example — inspect the name before and after close:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-name-'));
     *      const file = path.join(dir, 'notes.txt');
     *      fs.writeFile(file, 'x');
     *
     *      const stm = fs.openFile(file);
     *      console.log(stm.name === file); // true
     *
     *      stm.close();
     *      try {
     *          stm.name;
     *      } catch (err) {
     *          console.log(err.number); // 20009
     *      }
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     */
    readonly name: string;

    /**
     * @description Queries the access permission of the current file; not supported on Windows
     *
     *      Applies fchmod to the open descriptor, so the change reaches the file on
     *      disk immediately and does not depend on the path (a rename in between does
     *      not matter). mode holds the permission bits, for example 0o600; on Windows
     *      the call fails with [20009] (no `code`).
     *
     *      Example — restrict a file to its owner:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chmod-'));
     *      const file = path.join(dir, 'run.sh');
     *      fs.writeFile(file, '#!/bin/sh\n');
     *
     *      const stm = fs.openFile(file, 'r+');
     *      if (process.platform !== 'win32') {
     *          stm.chmod(0o700);
     *          console.log((fs.stat(file).mode & 0o777).toString(8)); // 700
     *      }
     *
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param mode the access permission to set
     *
     */
    chmod(mode: number): void;

    chmod(mode: number, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Queries the access permission of the current file; not supported on Windows
     *
     *      Applies fchmod to the open descriptor, so the change reaches the file on
     *      disk immediately and does not depend on the path (a rename in between does
     *      not matter). mode holds the permission bits, for example 0o600; on Windows
     *      the call fails with [20009] (no `code`).
     *
     *      Example — restrict a file to its owner:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chmod-'));
     *      const file = path.join(dir, 'run.sh');
     *      fs.writeFile(file, '#!/bin/sh\n');
     *
     *      const stm = fs.openFile(file, 'r+');
     *      if (process.platform !== 'win32') {
     *          stm.chmod(0o700);
     *          console.log((fs.stat(file).mode & 0o777).toString(8)); // 700
     *      }
     *
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param mode the access permission to set
     *
     */
    chmodSync(mode: number): void;

    /**
     * @description Queries the access permission of the current file; not supported on Windows
     *
     *      Applies fchmod to the open descriptor, so the change reaches the file on
     *      disk immediately and does not depend on the path (a rename in between does
     *      not matter). mode holds the permission bits, for example 0o600; on Windows
     *      the call fails with [20009] (no `code`).
     *
     *      Example — restrict a file to its owner:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chmod-'));
     *      const file = path.join(dir, 'run.sh');
     *      fs.writeFile(file, '#!/bin/sh\n');
     *
     *      const stm = fs.openFile(file, 'r+');
     *      if (process.platform !== 'win32') {
     *          stm.chmod(0o700);
     *          console.log((fs.stat(file).mode & 0o777).toString(8)); // 700
     *      }
     *
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param mode the access permission to set
     *
     */
    chmodAsync(mode: number): Promise<void>;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/SeekableStream.d.ts" />
/**
 * The promise variant of the FileStream class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_FileStreamPromise extends Class_SeekableStreamPromise {
    /**
     * @description Opens a file and builds a positioned stream for it
     *
     *      Opens the file with the `flags` option (default 'r') and positions the
     *      stream at 0. The recognized options are `flags`, `start` and `end`. This
     *      is the native class used by fs.openFile; fs.createReadStream and
     *      fs.createWriteStream return JavaScript stream wrappers that keep a
     *      FileStream as their backing store and open it in the background.
     *
     *      A failure to open is thrown as an Error with the usual `code` (ENOENT and
     *      friends); the stream wrappers report open failures through an 'error'
     *      event instead.
     *
     *      Example — open a file stream directly:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-file-'));
     *      const file = path.join(dir, 'data.txt');
     *      fs.writeFile(file, 'hello');
     *
     *      const stm = fs.openFile(file, 'r');
     *      console.log(stm.readAll().toString()); // hello
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param path the file to open
     *      @param options open options, `{ flags, start, end }`
     *
     */
    constructor(path: string, options?: {
        flags?: string;
        start?: number;
        end?: number;
    });

    /**
     * @description Queries the current file name
     *
     *      The path passed to the open function, with platform separators normalized
     *      but not resolved against the current directory: opening 'data.txt' keeps
     *      'data.txt', an absolute path stays absolute. Reading it after close()
     *      throws [20009] with code `EBADF`.
     *
     *      Example — inspect the name before and after close:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-name-'));
     *      const file = path.join(dir, 'notes.txt');
     *      fs.writeFile(file, 'x');
     *
     *      const stm = fs.openFile(file);
     *      console.log(stm.name === file); // true
     *
     *      stm.close();
     *      try {
     *          stm.name;
     *      } catch (err) {
     *          console.log(err.number); // 20009
     *      }
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     */
    readonly name: string;

    /**
     * @description Queries the access permission of the current file; not supported on Windows
     *
     *      Applies fchmod to the open descriptor, so the change reaches the file on
     *      disk immediately and does not depend on the path (a rename in between does
     *      not matter). mode holds the permission bits, for example 0o600; on Windows
     *      the call fails with [20009] (no `code`).
     *
     *      Example — restrict a file to its owner:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chmod-'));
     *      const file = path.join(dir, 'run.sh');
     *      fs.writeFile(file, '#!/bin/sh\n');
     *
     *      const stm = fs.openFile(file, 'r+');
     *      if (process.platform !== 'win32') {
     *          stm.chmod(0o700);
     *          console.log((fs.stat(file).mode & 0o777).toString(8)); // 700
     *      }
     *
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param mode the access permission to set
     *
     */
    chmod(mode: number): Promise<void>;

    /**
     * @description Queries the access permission of the current file; not supported on Windows
     *
     *      Applies fchmod to the open descriptor, so the change reaches the file on
     *      disk immediately and does not depend on the path (a rename in between does
     *      not matter). mode holds the permission bits, for example 0o600; on Windows
     *      the call fails with [20009] (no `code`).
     *
     *      Example — restrict a file to its owner:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chmod-'));
     *      const file = path.join(dir, 'run.sh');
     *      fs.writeFile(file, '#!/bin/sh\n');
     *
     *      const stm = fs.openFile(file, 'r+');
     *      if (process.platform !== 'win32') {
     *          stm.chmod(0o700);
     *          console.log((fs.stat(file).mode & 0o777).toString(8)); // 700
     *      }
     *
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param mode the access permission to set
     *
     */
    chmodSync(mode: number): void;

    /**
     * @description Queries the access permission of the current file; not supported on Windows
     *
     *      Applies fchmod to the open descriptor, so the change reaches the file on
     *      disk immediately and does not depend on the path (a rename in between does
     *      not matter). mode holds the permission bits, for example 0o600; on Windows
     *      the call fails with [20009] (no `code`).
     *
     *      Example — restrict a file to its owner:
     *      ```JavaScript
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-chmod-'));
     *      const file = path.join(dir, 'run.sh');
     *      fs.writeFile(file, '#!/bin/sh\n');
     *
     *      const stm = fs.openFile(file, 'r+');
     *      if (process.platform !== 'win32') {
     *          stm.chmod(0o700);
     *          console.log((fs.stat(file).mode & 0o777).toString(8)); // 700
     *      }
     *
     *      stm.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param mode the access permission to set
     *
     */
    chmodAsync(mode: number): Promise<void>;

}


declare namespace Class_FileStream {
    const promises: FIBJS.GeneralObject;
}
