'use strict';

// Node.js-compatible fs.ReadStream / fs.WriteStream wrappers over the native
// asynchronous file streams. The native stream is kept as the backing store and
// exposed to C++ argument conversion through a hidden symbol.

const { Readable, Writable } = require('stream');
const { Buffer } = require('buffer');

const kNative = Symbol.for('fibjs.internal.nativeStream');
const kState = Symbol('fibjs.fs.stream.state');
const kInstalled = Symbol.for('fibjs.internal.fsStreamsInstalled');

function invalidArgType(name, expected) {
    var e = new TypeError('The "' + name + '" argument must be of type ' + expected);
    e.code = 'ERR_INVALID_ARG_TYPE';
    return e;
}

function invalidArgValue(name, message) {
    var e = new TypeError('The argument "' + name + '" is invalid. ' + (message || ''));
    e.code = 'ERR_INVALID_ARG_VALUE';
    return e;
}

function normalizePath(path) {
    if (!path || typeof path !== 'object' || typeof path.href !== 'string')
        return path;
    try {
        var url = require('url');
        if (typeof url.fileURLToPath === 'function')
            return url.fileURLToPath(path);
    } catch (e) {}
    return path;
}

function normalizeOptions(options, isWrite) {
    if (options === undefined || options === null)
        options = {};
    else if (typeof options === 'string')
        options = { flags: options };
    else if (typeof options !== 'object')
        throw invalidArgType('options', 'Object');

    var opts = {};
    var keys = ['flags', 'start', 'end', 'emitClose', 'encoding', 'highWaterMark',
        'signal', 'decodeStrings', 'defaultEncoding', 'writableHighWaterMark'];
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (options[k] !== undefined)
            opts[k] = options[k];
    }

    if (options.fd !== undefined && options.fd !== null)
        throw invalidArgValue('fd', 'Passing an existing fd is not supported by fibjs fs streams.');
    if (options.autoClose === false)
        throw invalidArgValue('autoClose', 'autoClose: false is not supported by fibjs fs streams.');
    if (options.mode !== undefined && options.mode !== 0o666)
        throw invalidArgValue('mode', 'A custom mode is not supported by fibjs fs streams.');

    validateOffset('start', opts.start, false);
    if (!isWrite)
        validateOffset('end', opts.end, true);
    if (!isWrite && opts.start !== undefined && opts.end !== undefined
        && opts.end !== Infinity && opts.end < opts.start) {
        throw outOfRangeError('end', '>= start');
    }

    validateEncoding(opts.encoding);
    if (isWrite)
        validateEncoding(opts.defaultEncoding);

    return opts;
}

function outOfRangeError(name, range) {
    var e = new RangeError('The value of "' + name + '" is out of range. It must be ' + range);
    e.code = 'ERR_OUT_OF_RANGE';
    return e;
}

function validateOffset(name, value, allowInfinity) {
    if (value === undefined)
        return;
    if (typeof value !== 'number')
        throw invalidArgType(name, 'number');
    if (allowInfinity && value === Infinity)
        return;
    if (!isFinite(value) || Math.floor(value) !== value || value < 0)
        throw outOfRangeError(name, '>= 0');
}

function validateEncoding(value) {
    if (value === undefined || value === null)
        return;
    if (typeof value !== 'string')
        throw invalidArgType('encoding', 'string');
    if (!Buffer.isEncoding(value))
        throw invalidArgValue('encoding', 'Unknown encoding.');
}

function baseOptions(opts, isWrite) {
    var base = {};
    var highWaterMark = opts.highWaterMark;
    if (isWrite && highWaterMark === undefined
        && opts.writableHighWaterMark !== undefined)
        highWaterMark = opts.writableHighWaterMark;
    base.highWaterMark = highWaterMark !== undefined ? highWaterMark : 65536;
    if (opts.signal !== undefined)
        base.signal = opts.signal;
    if (opts.emitClose !== undefined)
        base.emitClose = opts.emitClose;
    // fs streams auto-destroy after end/finish regardless of autoDestroy, so
    // the option is ignored to match Node fs stream behavior.
    if (isWrite) {
        if (opts.decodeStrings !== undefined)
            base.decodeStrings = opts.decodeStrings;
        var defaultEncoding = opts.defaultEncoding !== undefined
            ? opts.defaultEncoding : opts.encoding;
        if (defaultEncoding !== undefined)
            base.defaultEncoding = defaultEncoding;
    } else if (opts.encoding !== undefined) {
        base.encoding = opts.encoding;
    }
    return base;
}

function nativeOptions(opts, isWrite) {
    var n = {};
    if (opts.flags !== undefined)
        n.flags = opts.flags;
    if (opts.start !== undefined)
        n.start = opts.start;
    if (!isWrite && opts.end !== undefined)
        n.end = opts.end;
    return n;
}

function defineNative(obj, native) {
    Object.defineProperty(obj, kNative, {
        value: native,
        enumerable: false,
        writable: false,
        configurable: false,
    });
}

function processNextTick(fn) {
    if (typeof process !== 'undefined' && typeof process.nextTick === 'function')
        process.nextTick(fn);
    else
        Promise.resolve().then(fn);
}

function streamDestroyedError() {
    var e = new Error('Cannot call write after a stream was destroyed');
    e.code = 'ERR_STREAM_DESTROYED';
    return e;
}

function isBenignCloseError(err) {
    // Native close() is idempotent except when the stream is still in the
    // pending-open state. The wrapper only calls close after open/failure, so
    // an EBADF here means the underlying handle was already released (for
    // example by a peer error path).
    return err && err.code === 'EBADF';
}

function notifyCloseWaiters(self) {
    var st = self[kState];
    var waiters = st.closeWaiters;
    st.closeWaiters = [];
    if (!waiters.length)
        return;
    processNextTick(function () {
        for (var i = 0; i < waiters.length; i++)
            waiters[i]();
    });
}

function addCloseWaiter(self, cb) {
    var st = self[kState];
    if (self.closed || st.destroyDone) {
        processNextTick(cb);
        return;
    }
    st.closeWaiters.push(cb);
}

function closeStream(self, cb, finish) {
    if (typeof cb !== 'function')
        return new Promise(function (resolve) {
            addCloseWaiter(self, resolve);
            finish(self);
        });
    addCloseWaiter(self, cb);
    finish(self);
}

function completeDestroy(self, err) {
    var st = self[kState];
    if (!st || st.destroyDone)
        return;
    st.destroyDone = true;
    self.fd = null;
    self.pending = true;
    var cb = st.destroyCb;
    st.destroyCb = null;
    if (cb)
        cb(err || null);
    notifyCloseWaiters(self);
}

function startNativeClose(self) {
    var st = self[kState];
    if (st.closing)
        return;
    st.closing = true;

    var native = self[kNative];
    if (!native) {
        completeDestroy(self, st.destroyErr);
        return;
    }

    var done = false;
    function finish(e) {
        if (done)
            return;
        done = true;
        var out = e && !isBenignCloseError(e) ? e : st.destroyErr;
        completeDestroy(self, out);
    }

    try {
        native.close(function (e) {
            finish(e);
        });
    } catch (e) {
        finish(e);
    }
}

function beginDestroy(self, err, cb) {
    var st = self[kState];
    if (!st || st.destroying) {
        cb(err);
        return null;
    }
    st.destroying = true;
    st.destroyErr = err || null;
    st.destroyCb = cb;
    return st;
}

function finishDestroy(self, st) {
    if (st.opened)
        startNativeClose(self);
    else if (st.openFailed)
        completeDestroy(self, st.destroyErr);
    // Otherwise wait for the native open/error event; it will call
    // startNativeClose() or completeDestroy().
}

function publishOpen(self, st, fd) {
    st.opened = true;
    self.fd = fd;
    self.pending = false;

    if (st.destroying) {
        startNativeClose(self);
        return false;
    }

    self.emit('open', fd);
    if (self.destroyed || st.destroying) {
        startNativeClose(self);
        return false;
    }

    self.emit('ready');
    if (self.destroyed || st.destroying) {
        startNativeClose(self);
        return false;
    }

    return true;
}

function handleOpenError(self, err) {
    var st = self[kState];
    if (st.openFailed)
        return;
    if (st.opened) {
        if (!self.destroyed && !st.destroying)
            self.destroy(err);
        return;
    }

    st.openFailed = true;
    if (st.destroying) {
        // User requested destroy before the open completed: do not surface a
        // late open error; complete with the original destroy error (or none).
        completeDestroy(self, st.destroyErr);
        return;
    }

    // Route through destroy() so _destroy() can fail queued callbacks once,
    // then let the stream report the error/close.
    if (!self.destroyed)
        self.destroy(err);
}

// ---------------------------------------------------------------------------
// ReadStream
// ---------------------------------------------------------------------------

function handleReadOpen(self, fd) {
    var st = self[kState];
    if (st.opened || st.openFailed)
        return;

    if (!publishOpen(self, st, fd))
        return;

    if (st.wantRead !== null) {
        var size = st.wantRead;
        st.wantRead = null;
        self._read(size);
    }
}

class ReadStream extends Readable {
    constructor(path, options) {
        var opts = normalizeOptions(options, false);
        var pathProp = normalizePath(path);

        super(baseOptions(opts, false));

        var self = this;
        this.path = pathProp;
        this.fd = null;
        this.pending = true;
        this.start = opts.start;
        this.end = opts.end !== undefined ? opts.end : Infinity;
        this.pos = opts.start !== undefined ? opts.start : undefined;
        this.bytesRead = 0;
        this.flags = opts.flags !== undefined ? opts.flags : 'r';
        this.mode = 0o666;
        this.autoClose = true;

        this[kState] = {
            opened: false,
            openFailed: false,
            destroying: false,
            destroyDone: false,
            destroyErr: null,
            destroyCb: null,
            closing: false,
            wantRead: null,
            reading: false,
            closeWaiters: [],
        };

        // A signal that is already aborted destroys the stream from inside the
        // base constructor, before our backing stream/state existed.
        if (this.destroyed) {
            this[kState].destroying = true;
            this[kState].destroyDone = true;
            return;
        }

        var native = fsNativeCreateReadStream(path, nativeOptions(opts, false));
        defineNative(this, native);

        native.on('open', function (fd) {
            handleReadOpen(self, fd);
        });
        native.on('error', function (err) {
            handleOpenError(self, err);
        });
    }

    _read(size) {
        var st = this[kState];
        if (!st || st.destroying || this.destroyed)
            return;
        if (!st.opened) {
            st.wantRead = size;
            return;
        }
        if (st.reading) {
            st.wantRead = size;
            return;
        }

        st.reading = true;
        var self = this;
        var native = this[kNative];

        native.readBuffer(size, function (err, buf) {
            if (self.destroyed || st.destroying) {
                st.reading = false;
                return;
            }

            if (err) {
                st.reading = false;
                self.destroy(err);
                return;
            }
            if (!buf || buf.length === 0) {
                st.reading = false;
                self.push(null);
                return;
            }

            self.bytesRead += buf.length;
            if (self.start !== undefined)
                self.pos = self.start + self.bytesRead;

            // Keep reading=true while push() runs: a re-entrant _read() from
            // the readable machinery is recorded in wantRead instead of
            // starting a second native readBuffer concurrently.
            self.push(buf);

            var nextSize = st.wantRead;
            st.wantRead = null;
            st.reading = false;
            if (nextSize !== null && !self.destroyed && !st.destroying)
                self._read(nextSize);
        });
    }

    _destroy(err, cb) {
        var st = beginDestroy(this, err, cb);
        if (!st)
            return;
        finishDestroy(this, st);
    }

    close(cb) {
        return closeStream(this, cb, function (self) {
            if (!self.destroyed)
                self.destroy();
        });
    }
}

Object.defineProperty(ReadStream, 'name', { value: 'ReadStream', configurable: true });

// ---------------------------------------------------------------------------
// WriteStream
// ---------------------------------------------------------------------------

function handleWriteOpen(self, fd) {
    var st = self[kState];
    if (st.opened || st.openFailed)
        return;

    // Capture work queued before open. A listener for 'open'/'ready' may call
    // write()/end() itself; those calls must not be mistaken for pre-open work
    // and started a second time after the events return.
    var pendingWrite = st.pendingWrite;
    st.pendingWrite = null;
    var pendingFinal = st.pendingFinal;
    st.pendingFinal = null;

    if (!publishOpen(self, st, fd))
        return;

    if (pendingWrite) {
        startWrite(self, pendingWrite.chunk, pendingWrite.encoding,
            pendingWrite.cb);
    } else if (pendingFinal) {
        pendingFinal();
    }
}

function startWrite(self, chunk, encoding, cb) {
    var st = self[kState];
    if (!st || st.destroying || self.destroyed) {
        cb(streamDestroyedError());
        return;
    }
    if (!st.opened) {
        st.pendingWrite = { chunk: chunk, encoding: encoding, cb: cb };
        return;
    }

    var native = self[kNative];
    if (!Buffer.isBuffer(chunk)) {
        if (typeof chunk === 'string')
            chunk = Buffer.from(chunk, encoding || 'utf8');
        else if (chunk instanceof Uint8Array)
            chunk = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
        else
            chunk = Buffer.from(chunk);
    }

    var done = false;
    native.writeBuffer(chunk, function (err) {
        if (done)
            return;
        done = true;

        if (self.destroyed || st.destroying) {
            if (err && !st.destroying)
                self.destroy(err);
            return;
        }
        if (err) {
            cb(err);
            if (!self.destroyed)
                self.destroy(err);
            return;
        }

        self.bytesWritten += chunk.length;
        if (self.start !== undefined)
            self.pos = self.start + self.bytesWritten;
        cb();
    });
}

// Settle callbacks left pending by a destroyed stream without driving the
// Writable state machine's error path. A destroy without an explicit error
// reports ERR_STREAM_DESTROYED to each callback (Node semantics), while an
// explicit error is forwarded as-is. The callbacks run on the next tick so
// destroy() itself stays synchronous.
function drainWritableCallbacks(self, st, err) {
    var callbacks = [];
    var ws = self._writableState;

    st.pendingWrite = null;
    st.pendingFinal = null;

    if (ws) {
        if (ws.writing) {
            var writeCb = ws.writecb;
            ws.writecb = null;
            ws.writing = false;
            ws.length -= ws.writelen;
            if (ws.length < 0)
                ws.length = 0;
            ws.writelen = 0;
            if (ws.pendingcb > 0)
                ws.pendingcb--;
            if (typeof writeCb === 'function')
                callbacks.push(writeCb);
        }

        var entry = ws.bufferedRequest;
        ws.bufferedRequest = null;
        ws.lastBufferedRequest = null;
        ws.bufferedRequestCount = 0;
        ws.length = 0;
        while (entry) {
            if (ws.pendingcb > 0)
                ws.pendingcb--;
            if (typeof entry.callback === 'function')
                callbacks.push(entry.callback);
            entry = entry.next;
        }
    }

    var endCallbacks = st.endCallbacks;
    st.endCallbacks = [];
    if (!callbacks.length && !endCallbacks.length)
        return;

    var callbackErr = err || streamDestroyedError();
    processNextTick(function () {
        for (var i = 0; i < callbacks.length; i++)
            callbacks[i](callbackErr);
        for (var j = 0; j < endCallbacks.length; j++) {
            var item = endCallbacks[j];
            if (item.done)
                continue;
            item.done = true;
            item.cb(callbackErr);
        }
    });
}

class WriteStream extends Writable {
    constructor(path, options) {
        var opts = normalizeOptions(options, true);
        var pathProp = normalizePath(path);

        super(baseOptions(opts, true));

        var self = this;
        this.path = pathProp;
        this.fd = null;
        this.pending = true;
        this.start = opts.start;
        this.pos = opts.start !== undefined ? opts.start : undefined;
        this.bytesWritten = 0;
        this.flags = opts.flags !== undefined ? opts.flags : 'w';
        this.mode = 0o666;
        this.autoClose = true;

        this[kState] = {
            opened: false,
            openFailed: false,
            destroying: false,
            destroyDone: false,
            destroyErr: null,
            destroyCb: null,
            closing: false,
            pendingWrite: null,
            pendingFinal: null,
            endCallbacks: [],
            closeWaiters: [],
        };

        if (this.destroyed) {
            this[kState].destroying = true;
            this[kState].destroyDone = true;
            return;
        }

        var native = fsNativeCreateWriteStream(path, nativeOptions(opts, true));
        defineNative(this, native);

        native.on('open', function (fd) {
            handleWriteOpen(self, fd);
        });
        native.on('error', function (err) {
            handleOpenError(self, err);
        });
    }

    _write(chunk, encoding, cb) {
        startWrite(this, chunk, encoding, cb);
    }

    write(chunk, encoding, cb) {
        if (this.destroyed) {
            if (typeof encoding === 'function') {
                cb = encoding;
                encoding = null;
            }
            if (typeof cb === 'function') {
                processNextTick(function () {
                    cb(streamDestroyedError());
                });
            }
            return false;
        }
        return Writable.prototype.write.apply(this, arguments);
    }

    end(chunk, encoding, cb) {
        if (typeof chunk === 'function') {
            cb = chunk;
            chunk = undefined;
            encoding = undefined;
        } else if (typeof encoding === 'function') {
            cb = encoding;
            encoding = undefined;
        }

        var st = this[kState];
        if (!st || typeof cb !== 'function')
            return Writable.prototype.end.call(this, chunk, encoding, cb);

        var entry = { cb: cb, done: false };
        st.endCallbacks.push(entry);
        var finishCb = function () {
            if (entry.done)
                return;
            entry.done = true;
            var idx = st.endCallbacks.indexOf(entry);
            if (idx >= 0)
                st.endCallbacks.splice(idx, 1);
            entry.cb();
        };

        if (chunk === undefined && encoding === undefined)
            return Writable.prototype.end.call(this, finishCb);
        return Writable.prototype.end.call(this, chunk, encoding, finishCb);
    }

    _final(cb) {
        var st = this[kState];
        if (!st || st.destroying || this.destroyed) {
            st && (st.pendingFinal = null);
            return;
        }
        if (!st.opened) {
            st.pendingFinal = cb;
            return;
        }
        cb();
    }

    _destroy(err, cb) {
        var st = beginDestroy(this, err, cb);
        if (!st)
            return;
        drainWritableCallbacks(this, st, err || null);
        finishDestroy(this, st);
    }

    close(cb) {
        return closeStream(this, cb, triggerWriteClose);
    }
}

function triggerWriteClose(self) {
    var st = self[kState];
    if (!st || self.destroyed)
        return;
    if (!self.writableEnded && !self.writableFinished) {
        self.end();
        return;
    }
    self.destroy();
}

Object.defineProperty(WriteStream, 'name', { value: 'WriteStream', configurable: true });

// ---------------------------------------------------------------------------
// Legacy fibjs SeekableStream / FileStream extension delegation
// ---------------------------------------------------------------------------

function notOpenError() {
    var err = new Error('FileStream: file is not open.');
    err.number = 20009;
    err.code = 'EBADF';
    return err;
}

function delegateMethod(proto, name) {
    var requiresOpen = name !== 'ref' && name !== 'unref';
    proto[name] = function () {
        var st = this[kState];
        if (requiresOpen && st && !st.opened && !st.openFailed)
            throw notOpenError();
        var native = this[kNative];
        var ret = native[name].apply(native, arguments);
        return ret === native ? this : ret;
    };
}

function delegateGetter(proto, name) {
    Object.defineProperty(proto, name, {
        configurable: true,
        enumerable: false,
        get: function () {
            return this[kNative][name];
        },
    });
}

var legacyMethods = ['readAll', 'readBuffer',
    'seek', 'tell', 'size', 'stat', 'eof', 'rewind', 'truncate', 'chmod',
    'flush', 'writeBuffer', 'copyTo', 'ref', 'unref'];
var legacyWriteConflicts = { readAll: true, readBuffer: true };
var legacyReadConflicts = { writeBuffer: true };

for (var i = 0; i < legacyMethods.length; i++) {
    var name = legacyMethods[i];
    if (!legacyWriteConflicts[name])
        delegateMethod(WriteStream.prototype, name);
    if (!legacyReadConflicts[name])
        delegateMethod(ReadStream.prototype, name);
}

delegateGetter(ReadStream.prototype, 'name');
delegateGetter(ReadStream.prototype, 'rangeBegin');
delegateGetter(ReadStream.prototype, 'rangeEnd');
delegateGetter(WriteStream.prototype, 'name');

// ---------------------------------------------------------------------------
// Factory/install
// ---------------------------------------------------------------------------

var fsNativeCreateReadStream;
var fsNativeCreateWriteStream;

function createReadStream(path, options) {
    return new ReadStream(path, options);
}

function createWriteStream(path, options) {
    return new WriteStream(path, options);
}

// ---------------------------------------------------------------------------
// Promise writeFile/appendFile stream input
// ---------------------------------------------------------------------------

var kFileHandlePatched = Symbol.for('fibjs.internal.fsFileHandlePatched');

function isReadableData(data) {
    if (data === null || data === undefined || typeof data !== 'object')
        return false;
    if (Buffer.isBuffer(data) || data instanceof ArrayBuffer
        || ArrayBuffer.isView(data))
        return false;
    if (typeof data[Symbol.asyncIterator] === 'function')
        return true;
    if (typeof data[Symbol.iterator] === 'function')
        return true;
    return typeof data.pipe === 'function' && typeof data.on === 'function';
}

function optionEncoding(options) {
    if (typeof options === 'string')
        return options;
    if (options && typeof options === 'object' && typeof options.encoding === 'string')
        return options.encoding || 'utf8';
    return 'utf8';
}

function appendStreamChunk(chunks, chunk, encoding) {
    if (typeof chunk === 'string') {
        chunks.push(Buffer.from(chunk, encoding || 'utf8'));
        return;
    }
    if (Buffer.isBuffer(chunk)) {
        chunks.push(chunk);
        return;
    }
    if (chunk instanceof ArrayBuffer) {
        chunks.push(Buffer.from(chunk));
        return;
    }
    if (ArrayBuffer.isView(chunk)) {
        chunks.push(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        return;
    }
    throw invalidArgType('chunk', 'string, Buffer or Uint8Array');
}

async function collectStreamData(data, encoding) {
    var chunks = [];

    if (typeof data[Symbol.asyncIterator] === 'function') {
        for await (var chunk of data)
            appendStreamChunk(chunks, chunk, encoding);
    } else if (typeof data[Symbol.iterator] === 'function') {
        for (var syncChunk of data)
            appendStreamChunk(chunks, syncChunk, encoding);
    } else {
        await new Promise(function (resolve, reject) {
            data.on('data', function (chunk) {
                try {
                    appendStreamChunk(chunks, chunk, encoding);
                } catch (err) {
                    if (typeof data.destroy === 'function')
                        data.destroy(err);
                    reject(err);
                }
            });
            data.on('error', reject);
            data.on('end', resolve);
        });
    }

    return Buffer.concat(chunks);
}

function wrapFileWrite(fn, dataIndex, name) {
    var wrapped = function () {
        var data = arguments[dataIndex];
        if (!isReadableData(data))
            return fn.apply(this, arguments);

        var self = this;
        var args = Array.prototype.slice.call(arguments);
        var options = arguments[dataIndex + 1];
        return collectStreamData(data, optionEncoding(options)).then(function (buf) {
            args[dataIndex] = buf;
            return fn.apply(self, args);
        });
    };
    Object.defineProperty(wrapped, 'name', { value: name, configurable: true });
    return wrapped;
}

function patchFileHandle(fileHandle) {
    if (!fileHandle || typeof fileHandle !== 'object')
        return fileHandle;
    var proto = Object.getPrototypeOf(fileHandle);
    if (!proto || proto[kFileHandlePatched])
        return fileHandle;
    Object.defineProperty(proto, kFileHandlePatched, {
        value: true,
        enumerable: false,
        writable: false,
        configurable: false,
    });

    ['writeFile', 'appendFile'].forEach(function (name) {
        var nativeFn = proto[name];
        if (typeof nativeFn !== 'function')
            return;
        proto[name] = wrapFileWrite(nativeFn, 0, name);
    });
    return fileHandle;
}

function patchFileHandlePrototype(fsModule) {
    var exe = typeof process !== 'undefined' && process.execPath;
    if (!exe || typeof fsModule.closeSync !== 'function')
        return;

    function openAndPatch(open) {
        var handle = null;
        try {
            handle = open();
            patchFileHandle(handle);
        } catch (e) {
        } finally {
            if (handle) {
                try {
                    fsModule.closeSync(handle);
                } catch (e) {}
            }
        }
    }

    if (typeof fsModule.openSync === 'function')
        openAndPatch(function () { return fsModule.openSync(exe, 'r'); });

    // Promise-returning methods wrap FileHandle in a separate prototype, so
    // patch that one too. util.sync waits for the native open in the current
    // fiber without touching fs.promises.open's own function identity.
    if (fsModule.promises && typeof fsModule.promises.open === 'function') {
        try {
            var util = require('util');
            var syncOpen = util.sync(function (path) {
                return fsModule.promises.open(path, 'r');
            }, true);
            openAndPatch(function () { return syncOpen(exe); });
        } catch (e) {}
    }
}

function installPromiseWriteSupport(fsModule) {
    var promises = fsModule.promises;
    if (!promises || typeof promises !== 'object')
        return;

    if (typeof promises.writeFile === 'function')
        promises.writeFile = wrapFileWrite(promises.writeFile, 1, 'writeFile');
    if (typeof promises.appendFile === 'function')
        promises.appendFile = wrapFileWrite(promises.appendFile, 1, 'appendFile');

    patchFileHandlePrototype(fsModule);
}

function install(fsModule, nativeCreateReadStream, nativeCreateWriteStream) {
    if (fsModule[kInstalled])
        return;
    Object.defineProperty(fsModule, kInstalled, {
        value: true,
        enumerable: false,
        writable: false,
        configurable: false,
    });

    fsNativeCreateReadStream = nativeCreateReadStream;
    fsNativeCreateWriteStream = nativeCreateWriteStream;

    fsModule.ReadStream = ReadStream;
    fsModule.WriteStream = WriteStream;
    fsModule.createReadStream = createReadStream;
    fsModule.createWriteStream = createWriteStream;

    if (fsModule.promises) {
        fsModule.promises.ReadStream = ReadStream;
        fsModule.promises.WriteStream = WriteStream;
        fsModule.promises.createReadStream = createReadStream;
        fsModule.promises.createWriteStream = createWriteStream;
    }

    installPromiseWriteSupport(fsModule);
}

module.exports = {
    install: install,
};
