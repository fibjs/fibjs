'use strict';

// FROZEN CONTRACT SUPPORT — adapter/recorder for the Tier 1 HTTP/2 contract
// suite. Must run unchanged on Node.js (node:test + builtin http2) and fibjs.
// Only API-shape translation lives here; contract assertions stay in the tests.
// Changing this file requires contract review and a Node re-run.

var fs = require('fs');
var path = require('path');
var http2 = require('http2');
var tls = require('tls');

var IS_FIBJS = !!(process.versions && process.versions.fibjs);

var FIXTURES = path.join(__dirname, 'fixtures');
var KEY = fs.readFileSync(path.join(FIXTURES, 'localhost-key.pem'), 'utf8');
var CERT = fs.readFileSync(path.join(FIXTURES, 'localhost-cert.pem'), 'utf8');

var DEFAULT_TIMEOUT = 8000;
var BARRIER_PATH = '/__contract_barrier__';

function noop() { }

function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function statusOf(headers) {
    if (!headers)
        return undefined;
    var s = headers[':status'];
    return s === undefined || s === null ? undefined : Number(s);
}

// Node emits the final response block as 'response' and 1xx blocks as
// 'headers'; fibjs emits every header block as 'headers'. Normalize to the
// contract names used by the suite without asserting the API event name.
function onFinalHeaders(stream, fn) {
    if (IS_FIBJS) {
        var fired = false;
        stream.on('headers', function (headers) {
            if (fired)
                return;
            var status = statusOf(headers);
            if (status !== undefined && status >= 200) {
                fired = true;
                fn(headers);
            }
        });
    } else {
        stream.once('response', function (headers) {
            fn(headers);
        });
    }
}

function onInformationalHeaders(stream, fn) {
    if (IS_FIBJS) {
        stream.on('headers', function (headers) {
            var status = statusOf(headers);
            if (status !== undefined && status >= 100 && status < 200)
                fn(headers);
        });
    } else {
        stream.on('headers', function (headers, flags) {
            fn(headers, flags);
        });
    }
}

// Start an HTTP/2 TLS server on an ephemeral port. `onStream(session, stream, headers)`
// is called for every request stream. A built-in barrier path answers small
// round-trip probes used to replace timing sleeps with causal barriers.
async function startServer(onStream) {
    var sessions = [];
    var server;

    function handleSession(session) {
        sessions.push(session);
        session.on('error', noop);
        session.on('stream', function (stream, headers) {
            stream.on('error', noop);
            if (headers && headers[':path'] === BARRIER_PATH) {
                stream.respond({ ':status': 200 });
                stream.end('ok');
                return;
            }
            try {
                onStream(session, stream, headers);
            } catch (e) {
                try { stream.destroy(e); } catch (_) { }
            }
        });
    }

    if (IS_FIBJS) {
        var ctx = tls.createSecureContext({
            key: KEY,
            cert: CERT,
            requestCert: false,
            alpnProtocols: ['h2']
        }, true);
        server = new http2.Server(ctx, 0, function () { });
        server.on('session', handleSession);
        server.start();
    } else {
        server = http2.createSecureServer({
            key: KEY,
            cert: CERT,
            ALPNProtocols: ['h2']
        });
        server.on('error', noop);
        server.on('session', handleSession);
        await new Promise(function (resolve, reject) {
            function onError(err) { server.removeListener('listening', onListening); reject(err); }
            function onListening() { server.removeListener('error', onError); resolve(); }
            server.once('error', onError);
            server.once('listening', onListening);
            server.listen(0, '127.0.0.1');
        });
    }

    var port = server.address().port;
    var closed = false;

    return {
        port: port,
        sessions: sessions,
        raw: server,
        close: async function () {
            if (closed)
                return;
            closed = true;
            sessions.forEach(function (s) {
                try { s.destroy(); } catch (_) { }
            });
            if (IS_FIBJS) {
                try { server.stop(); } catch (_) { }
            } else {
                await new Promise(function (resolve) {
                    try {
                        server.close(function () { resolve(); });
                    } catch (_) {
                        resolve();
                    }
                });
            }
        }
    };
}

// Run `fn(api)` with a server and auto-managed client sessions.
async function withServer(onStream, fn) {
    var srv = await startServer(onStream);
    var clients = [];
    var api = {
        port: srv.port,
        server: srv,
        connect: function (options) {
            var opts = Object.assign({ rejectUnauthorized: false }, options || {});
            if (IS_FIBJS)
                opts.rejectUnverified = false;
            var session = http2.connect('https://localhost:' + srv.port, opts);
            session.on('error', noop);
            clients.push(session);
            return session;
        }
    };

    try {
        return await fn(api);
    } finally {
        clients.forEach(function (c) {
            try { c.destroy(); } catch (_) { }
        });
        await srv.close();
    }
}

function request(session, method, reqPath, options) {
    var headers = { ':method': method, ':path': reqPath };
    if (options && options.headers) {
        Object.keys(options.headers).forEach(function (k) {
            headers[k] = options.headers[k];
        });
    }
    var opts = {};
    if (options && options.endStream !== undefined)
        opts.endStream = options.endStream;
    return session.request(headers, opts);
}

// Causal barrier: one round trip on the same session ensures all frames the
// peer sent earlier on the connection have been processed here.
function barrier(session) {
    return new Promise(function (resolve, reject) {
        var stream;
        var done = false;
        var timer = setTimeout(function () {
            finish(new Error('barrier timeout'));
        }, DEFAULT_TIMEOUT);

        function finish(err) {
            if (done)
                return;
            done = true;
            clearTimeout(timer);
            if (err)
                reject(err);
            else
                resolve();
        }

        try {
            stream = session.request({ ':method': 'GET', ':path': BARRIER_PATH });
        } catch (e) {
            finish(e);
            return;
        }
        stream.on('error', function (e) { finish(e); });
        stream.on('data', noop);
        stream.on('end', function () { finish(); });
    });
}

function waitUntil(predicate, timeoutMs, label) {
    timeoutMs = timeoutMs === undefined ? DEFAULT_TIMEOUT : timeoutMs;
    return new Promise(function (resolve, reject) {
        var start = Date.now();
        function tick() {
            var ok;
            try {
                ok = predicate();
            } catch (e) {
                reject(e);
                return;
            }
            if (ok) {
                resolve();
                return;
            }
            if (Date.now() - start > timeoutMs) {
                reject(new Error('timeout waiting for ' + (label || 'condition')));
                return;
            }
            setTimeout(tick, 5);
        }
        tick();
    });
}

// Record the normalized contract events of a stream.
// options.mode: 'event' (default; attaches a data listener / flowing mode),
//               'passive' (no data listener; test consumes later),
//               'readable' (attach 'readable' + read() loop, non-blocking on both platforms).
function recordStream(stream, options) {
    options = options || {};
    var state = {
        events: [],
        data: '',
        errors: [],
        headers: undefined,
        infoHeaders: [],
        trailers: undefined
    };

    function push(name, payload) {
        state.events.push(name);
        if (name === 'data') {
            state.data += payload.toString();
        } else if (name === 'error') {
            state.errors.push(payload);
        }
    }

    onFinalHeaders(stream, function (headers) {
        state.headers = headers;
        push('final-headers');
    });
    onInformationalHeaders(stream, function (headers) {
        state.infoHeaders.push(headers);
        push('info-headers');
    });
    stream.on('trailers', function (headers) {
        state.trailers = headers;
        push('trailers');
    });
    stream.on('end', function () { push('end'); });
    stream.on('finish', function () { push('finish'); });
    stream.on('error', function (err) { push('error', err); });
    stream.on('close', function () { push('close'); });

    function drainReadable() {
        var chunk;
        while ((chunk = stream.read()) !== null) {
            if (chunk === undefined)
                break;
            push('data', chunk);
        }
    }

    if (options.mode === 'readable') {
        stream.on('readable', drainReadable);
    } else if (options.mode !== 'passive') {
        stream.on('data', function (chunk) { push('data', chunk); });
    }

    var recorder = {
        state: state,
        // Attach readable-mode consumption later (used by passive gating tests).
        startReadable: function () {
            if (recorder._readableAttached)
                return;
            recorder._readableAttached = true;
            stream.on('readable', drainReadable);
        },
        count: function (name) {
            var n = 0;
            state.events.forEach(function (e) { if (e === name) n++; });
            return n;
        },
        indexOf: function (name) {
            return state.events.indexOf(name);
        },
        has: function (name) {
            return state.events.indexOf(name) >= 0;
        },
        waitFor: function (name, timeoutMs) {
            return waitUntil(function () {
                return state.events.indexOf(name) >= 0;
            }, timeoutMs, 'stream event "' + name + '"').catch(function (e) {
                e.message += '; events=' + state.events.join(',');
                throw e;
            });
        },
        waitForClose: function (timeoutMs) {
            return recorder.waitFor('close', timeoutMs);
        }
    };

    return recorder;
}

function recordSession(session) {
    var state = {
        events: [],
        errors: [],
        closeCalls: 0,
        goaway: null
    };

    session.on('goaway', function (code, lastStreamID, opaqueData) {
        state.events.push('goaway');
        state.goaway = { code: code, lastStreamID: lastStreamID, opaque: opaqueData };
    });
    session.on('error', function (err) {
        state.events.push('error');
        state.errors.push(err);
    });
    session.on('close', function () {
        state.events.push('close');
        state.closeCalls++;
    });

    var recorder = {
        state: state,
        count: function (name) {
            var n = 0;
            state.events.forEach(function (e) { if (e === name) n++; });
            return n;
        },
        indexOf: function (name) {
            return state.events.indexOf(name);
        },
        waitFor: function (name, timeoutMs) {
            return waitUntil(function () {
                return state.events.indexOf(name) >= 0;
            }, timeoutMs, 'session event "' + name + '"').catch(function (e) {
                e.message += '; events=' + state.events.join(',');
                throw e;
            });
        },
        waitForClose: function (timeoutMs) {
            return recorder.waitFor('close', timeoutMs);
        }
    };
    return recorder;
}

// API-shape adapters -------------------------------------------------------

// Send response headers + body chunks + trailing headers.
function respondWithTrailers(stream, headers, bodyChunks, trailers) {
    var chunks = Array.isArray(bodyChunks) ? bodyChunks
        : (bodyChunks === undefined || bodyChunks === null ? [] : [bodyChunks]);

    if (IS_FIBJS) {
        stream.respond(headers);
        chunks.forEach(function (c) { stream.write(c); });
        stream.sendTrailers(trailers);
        stream.end();
    } else {
        stream.respond(headers, { waitForTrailers: true });
        stream.once('wantTrailers', function () {
            stream.sendTrailers(trailers);
        });
        if (chunks.length === 0) {
            stream.end();
        } else if (chunks.length === 1) {
            stream.end(chunks[0]);
        } else {
            chunks.forEach(function (c) { stream.write(c); });
            stream.end();
        }
    }
}

module.exports = {
    sleep: sleep,
    statusOf: statusOf,
    withServer: withServer,
    request: request,
    barrier: barrier,
    waitUntil: waitUntil,
    recordStream: recordStream,
    recordSession: recordSession,
    respondWithTrailers: respondWithTrailers
};
