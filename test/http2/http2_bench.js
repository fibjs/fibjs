/*
 * HTTP/2 benchmark for fibjs.
 *
 * Usage:
 *   bin/Linux_x64_release/fibjs test/http2/http2_bench.js
 *
 * Prints throughput for sequential requests, multiplexed streams, large
 * download, request upload and ping round-trips. Results are informational and
 * intended for before/after comparisons on the same host.
 */
var http2 = require('http2');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var ctx = helpers.makeServerContext();
var connectOpts = helpers.connectOpts;
var BIG_SIZE = 16 * 1024 * 1024;
var UPLOAD_SIZE = 8 * 1024 * 1024;

var svr = new http2.Server(ctx, 0, function () { });
svr.on('session', function (session) {
    session.on('stream', function (stream, headers) {
        var path = headers[':path'] || '';
        if (path === '/big') {
            stream.respond({ ':status': 200 });
            var block = Buffer.alloc(64 * 1024, 0x43);
            var sent = 0;
            while (sent < BIG_SIZE) {
                stream.write(block);
                sent += block.length;
            }
            stream.end();
        } else if (path === '/upload') {
            var body = stream.readAll();
            stream.respond({ ':status': 200 });
            stream.write(String(body ? body.length : 0));
            stream.end();
        } else {
            stream.respond({ ':status': 200, 'content-type': 'text/plain' });
            stream.write('ok');
            stream.end();
        }
    });
});
svr.start();
var port = svr.address().port;
var base = `https://localhost:${port}`;

function benchSequential(count) {
    var session = http2.connect(base, connectOpts);
    var t0 = Date.now();
    for (var i = 0; i < count; i++) {
        var stream = session.request({ ':method': 'GET', ':path': '/ok' });
        var body = stream.readAll();
        if (!body || body.toString() !== 'ok')
            throw new Error('bad sequential response');
    }
    var dt = Date.now() - t0;
    session.close();
    return { count: count, ms: dt, ops: count * 1000 / Math.max(dt, 1) };
}

function benchConcurrent(count, fibersN) {
    var session = http2.connect(base, connectOpts);
    var t0 = Date.now();
    var fibers = [];
    var errors = [];
    for (var i = 0; i < fibersN; i++) {
        (function () {
            fibers.push(coroutine.start(function () {
                try {
                    for (var j = 0; j < count; j++) {
                        var stream = session.request({ ':method': 'GET', ':path': '/ok' });
                        var body = stream.readAll();
                        if (!body || body.toString() !== 'ok')
                            throw new Error('bad concurrent response');
                    }
                } catch (e) {
                    errors.push(e);
                }
            }));
        })();
    }
    fibers.forEach(function (f) { f.join(); });
    var total = count * fibersN;
    var dt = Date.now() - t0;
    session.close();
    if (errors.length)
        throw errors[0];
    return { count: total, ms: dt, ops: total * 1000 / Math.max(dt, 1) };
}

function benchDownload() {
    var session = http2.connect(base, connectOpts);
    var t0 = Date.now();
    var stream = session.request({ ':method': 'GET', ':path': '/big' });
    var total = 0;
    var b;
    while ((b = stream.read(64 * 1024)) !== null)
        total += b.length;
    var dt = Date.now() - t0;
    session.close();
    if (total !== BIG_SIZE)
        throw new Error('bad download size: ' + total);
    return { bytes: total, ms: dt, mbps: total / (1024 * 1024) * 1000 / Math.max(dt, 1) };
}

function benchUpload() {
    var session = http2.connect(base, connectOpts);
    var t0 = Date.now();
    var stream = session.request({ ':method': 'POST', ':path': '/upload' });
    var block = Buffer.alloc(64 * 1024, 0x44);
    var sent = 0;
    while (sent < UPLOAD_SIZE) {
        stream.write(block);
        sent += block.length;
    }
    stream.end();
    var body = stream.readAll();
    var dt = Date.now() - t0;
    session.close();
    if (!body || parseInt(body.toString()) !== UPLOAD_SIZE)
        throw new Error('bad upload response: ' + (body && body.toString()));
    return { bytes: UPLOAD_SIZE, ms: dt, mbps: UPLOAD_SIZE / (1024 * 1024) * 1000 / Math.max(dt, 1) };
}

function benchPing(count) {
    var session = http2.connect(base, connectOpts);
    var t0 = Date.now();
    for (var i = 0; i < count; i++)
        session.ping();
    var dt = Date.now() - t0;
    session.close();
    return { count: count, ms: dt, ops: count * 1000 / Math.max(dt, 1) };
}

var results = {};
results.sequential = benchSequential(1000);
results.concurrent = benchConcurrent(200, 16);
results.download = benchDownload();
results.upload = benchUpload();
results.ping = benchPing(200);

console.log('[http2 bench] sequential small requests: ' + results.sequential.count + ' in '
    + results.sequential.ms + ' ms (' + results.sequential.ops.toFixed(0) + ' req/s)');
console.log('[http2 bench] concurrent streams: ' + results.concurrent.count + ' in '
    + results.concurrent.ms + ' ms (' + results.concurrent.ops.toFixed(0) + ' req/s)');
console.log('[http2 bench] ' + (BIG_SIZE / 1024 / 1024) + ' MB download: '
    + results.download.ms + ' ms (' + results.download.mbps.toFixed(1) + ' MB/s)');
console.log('[http2 bench] ' + (UPLOAD_SIZE / 1024 / 1024) + ' MB upload: '
    + results.upload.ms + ' ms (' + results.upload.mbps.toFixed(1) + ' MB/s)');
console.log('[http2 bench] ping: ' + results.ping.count + ' in '
    + results.ping.ms + ' ms (' + results.ping.ops.toFixed(0) + ' ping/s)');

svr.stop();
