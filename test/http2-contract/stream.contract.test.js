'use strict';

// FROZEN CONTRACT SUITE (Tier 1) — stream lifecycle ordering.
// Derived from Node.js http2 semantics (see plans/http2-event-timing-audit-and-refactor-2026-12-22.md §3.6).
// Do not weaken expectations to accommodate an implementation; contract changes
// require review and a re-run against Node.

var { describe, it } = require('node:test');
var assert = require('assert');
var h = require('./_helpers');

function assertOnce(rec, names, label) {
    names.forEach(function (name) {
        assert.strictEqual(rec.count(name), 1,
            (label || '') + ' event "' + name + '" count=' + rec.count(name)
            + '; events=' + rec.state.events.join(','));
    });
}

function assertOrder(rec, names, label) {
    var prev = -1;
    names.forEach(function (name) {
        var idx = rec.indexOf(name);
        assert.ok(idx >= 0, (label || '') + ' missing "' + name + '"; events=' + rec.state.events.join(','));
        assert.ok(idx > prev, (label || '') + ' wrong order: ' + names.join(' < ')
            + '; events=' + rec.state.events.join(','));
        prev = idx;
    });
}

function assertCloseLast(rec, label) {
    assert.strictEqual(rec.count('close'), 1,
        (label || '') + ' close count=' + rec.count('close') + '; events=' + rec.state.events.join(','));
    assert.strictEqual(rec.indexOf('close'), rec.state.events.length - 1,
        (label || '') + ' close is not last: ' + rec.state.events.join(','));
}

describe('T1 stream contract', function () {
    it('C-STR-01 normal completion order (event mode)', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200, 'content-type': 'text/plain' });
            stream.write('he');
            stream.write('llo');
            stream.end('!');
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'GET', '/c-str-01');
            var rec = h.recordStream(st);
            await rec.waitForClose();

            assert.strictEqual(rec.state.data, 'hello!');
            assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-01');
            assert.strictEqual(h.statusOf(rec.state.headers), 200);
            assert.ok(rec.indexOf('final-headers') < rec.indexOf('data'),
                'final headers must precede data; events=' + rec.state.events.join(','));
            assert.ok(rec.indexOf('end') < rec.indexOf('close'), 'end before close');
            assert.ok(rec.indexOf('finish') < rec.indexOf('close'), 'finish before close');
            assertCloseLast(rec, 'C-STR-01');
        });
    });

    it('C-STR-02 normal completion order (readable/pull consumption)', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200 });
            stream.write('chunk-1;');
            stream.write('chunk-2');
            stream.end();
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'GET', '/c-str-02');
            var rec = h.recordStream(st, { mode: 'readable' });
            await rec.waitForClose();

            assert.strictEqual(rec.state.data, 'chunk-1;chunk-2');
            assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-02');
            assert.ok(rec.indexOf('final-headers') < rec.indexOf('data'),
                'final headers must precede first data; events=' + rec.state.events.join(','));
            assert.ok(rec.indexOf('end') < rec.indexOf('close'), 'end before close');
            assert.ok(rec.indexOf('finish') < rec.indexOf('close'), 'finish before close');
            assertCloseLast(rec, 'C-STR-02');
        });
    });

    it('C-STR-03 trailers order (event mode and readable mode)', async function () {
        await h.withServer(function (session, stream, headers) {
            if (headers[':path'] === '/trailers') {
                h.respondWithTrailers(stream, { ':status': 200 }, ['abc', 'def'], { 'x-tr': '1' });
            } else {
                stream.respond({ ':status': 200 });
                stream.end('no-trailers');
            }
        }, async function (api) {
            var session = api.connect();

            // event (flowing) mode: headers < data < trailers < end < close
            var st1 = h.request(session, 'GET', '/trailers');
            var rec1 = h.recordStream(st1);
            await rec1.waitForClose();
            assert.strictEqual(rec1.state.data, 'abcdef');
            assertOnce(rec1, ['final-headers', 'trailers', 'end', 'finish', 'close'], 'C-STR-03 event');
            assert.deepStrictEqual(rec1.state.trailers['x-tr'], '1');
            assertOrder(rec1, ['final-headers', 'data', 'trailers', 'end', 'close'], 'C-STR-03 event');
            assert.ok(rec1.indexOf('finish') < rec1.indexOf('close'));
            assertCloseLast(rec1, 'C-STR-03 event');

            // readable (pull) mode: trailers < end < close; data may be read
            // before or after the trailers event (paused readable semantics).
            var st2 = h.request(session, 'GET', '/trailers');
            var rec2 = h.recordStream(st2, { mode: 'readable' });
            await rec2.waitForClose();
            assert.strictEqual(rec2.state.data, 'abcdef');
            assertOnce(rec2, ['final-headers', 'trailers', 'end', 'finish', 'close'], 'C-STR-03 readable');
            assert.deepStrictEqual(rec2.state.trailers['x-tr'], '1');
            assertOrder(rec2, ['final-headers', 'trailers', 'end', 'close'], 'C-STR-03 readable');
            assert.ok(rec2.indexOf('finish') < rec2.indexOf('close'));
            assertCloseLast(rec2, 'C-STR-03 readable');
        });
    });

    it('C-STR-04 informational headers precede final response', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.additionalHeaders({ ':status': 103, 'link': '</style.css>' });
            stream.respond({ ':status': 200, 'x-final': 'yes' });
            stream.end('ok');
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'GET', '/c-str-04');
            var rec = h.recordStream(st);
            await rec.waitForClose();

            assertWeakOrder(rec);
            assertOnce(rec, ['info-headers', 'final-headers', 'end', 'finish', 'close'], 'C-STR-04');
            assert.strictEqual(rec.state.infoHeaders.length, 1);
            assert.strictEqual(h.statusOf(rec.state.infoHeaders[0]), 103);
            assert.strictEqual(rec.state.infoHeaders[0]['link'], '</style.css>');
            assert.strictEqual(h.statusOf(rec.state.headers), 200);
            assert.strictEqual(rec.state.headers['x-final'], 'yes');
            assertOrder(rec, ['info-headers', 'final-headers', 'data', 'end', 'close'], 'C-STR-04');
            assert.ok(rec.indexOf('finish') < rec.indexOf('close'));
            assertCloseLast(rec, 'C-STR-04');
        });
    });

    it('C-STR-05 auto-end for HEAD/204/205/304 and write-after-end', async function () {
        var writeErrors = {};
        var statuses = [204, 205, 304];
        await h.withServer(function (session, stream, headers) {
            var p = headers[':path'] || '';
            if (p.indexOf('/no-body/') === 0) {
                var code = parseInt(p.split('/')[2], 10);
                stream.respond({ ':status': code });
                stream.on('error', function (e) {
                    if (!writeErrors[p]) writeErrors[p] = e.code || e.message;
                });
                try {
                    stream.write('body');
                } catch (e) {
                    if (!writeErrors[p]) writeErrors[p] = e.code || e.message;
                }
            } else if (p === '/head') {
                stream.respond({ ':status': 200 });
                stream.on('error', function (e) {
                    if (!writeErrors[p]) writeErrors[p] = e.code || e.message;
                });
                try {
                    stream.write('body');
                } catch (e) {
                    if (!writeErrors[p]) writeErrors[p] = e.code || e.message;
                }
            } else {
                stream.respond({ ':status': 200 });
                stream.end('ok');
            }
        }, async function (api) {
            var session = api.connect();

            for (var i = 0; i < statuses.length; i++) {
                var code = statuses[i];
                var p = '/no-body/' + code;
                var st = h.request(session, 'GET', p);
                var rec = h.recordStream(st);
                await rec.waitForClose();
                assert.strictEqual(rec.state.data, '', p + ' must not carry a body');
                assert.strictEqual(h.statusOf(rec.state.headers), code);
                assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-05 ' + p);
                assert.ok(rec.indexOf('end') < rec.indexOf('close'));
                assert.ok(rec.indexOf('finish') < rec.indexOf('close'));
                assertCloseLast(rec, 'C-STR-05 ' + p);
            }

            var stHead = h.request(session, 'HEAD', '/head');
            var recHead = h.recordStream(stHead);
            await recHead.waitForClose();
            assert.strictEqual(recHead.state.data, '', 'HEAD must not carry a body');
            assert.strictEqual(h.statusOf(recHead.state.headers), 200);
            assertOnce(recHead, ['final-headers', 'end', 'finish', 'close'], 'C-STR-05 HEAD');
            assertCloseLast(recHead, 'C-STR-05 HEAD');

            await h.waitUntil(function () {
                return writeErrors['/no-body/204'] && writeErrors['/no-body/205']
                    && writeErrors['/no-body/304'] && writeErrors['/head'];
            }, undefined, 'write-after-end errors');
            assert.strictEqual(writeErrors['/no-body/204'], 'ERR_STREAM_WRITE_AFTER_END');
            assert.strictEqual(writeErrors['/no-body/205'], 'ERR_STREAM_WRITE_AFTER_END');
            assert.strictEqual(writeErrors['/no-body/304'], 'ERR_STREAM_WRITE_AFTER_END');
            assert.strictEqual(writeErrors['/head'], 'ERR_STREAM_WRITE_AFTER_END');
        });
    });

    it('C-STR-06 DATA received before RST is delivered before error/close', async function () {
        var firstStream = null;
        await h.withServer(function (session, stream, headers) {
            var p = headers[':path'];
            if (p === '/rst') {
                firstStream = stream;
                stream.respond({ ':status': 200 });
                stream.write('part');
            } else if (p === '/trigger-rst') {
                // destroy(err) on the peer sends RST_STREAM(INTERNAL_ERROR) without END_STREAM.
                firstStream.destroy(new Error('reset-by-peer'));
                stream.respond({ ':status': 200 });
                stream.end('ok');
            } else {
                stream.respond({ ':status': 200 });
                stream.end('ok');
            }
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'POST', '/rst', { endStream: false });
            var rec = h.recordStream(st);

            await rec.waitFor('data');
            assert.strictEqual(rec.state.data, 'part');

            var trigger = h.request(session, 'GET', '/trigger-rst');
            var triggerRec = h.recordStream(trigger);
            await triggerRec.waitForClose();

            await rec.waitForClose();
            assert.ok(rec.has('error'), 'RST must emit error; events=' + rec.state.events.join(','));
            assert.strictEqual(rec.state.errors[0].code, 'ERR_HTTP2_STREAM_ERROR');
            assert.ok(!rec.has('end'), 'RST must not emit end; events=' + rec.state.events.join(','));
            // Node v23 emits finish on peer reset (closeStream ends the writable side);
            // Node 27 does not. Do not pin the finish presence either way.
            assert.ok(rec.count('finish') <= 1, 'finish emitted more than once; events=' + rec.state.events.join(','));
            assert.ok(rec.indexOf('data') < rec.indexOf('error'),
                'DATA must precede error; events=' + rec.state.events.join(','));
            assert.ok(rec.indexOf('error') < rec.indexOf('close'),
                'error must precede close; events=' + rec.state.events.join(','));
            assertCloseLast(rec, 'C-STR-06');
            assert.strictEqual(rec.state.data, 'part');
        });
    });

    it('C-STR-07 local destroy()/destroy(err) emits close without end/finish', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200 });
            stream.write('part');
        }, async function (api) {
            var session = api.connect();

            // plain destroy()
            var st1 = h.request(session, 'POST', '/hold', { endStream: false });
            var rec1 = h.recordStream(st1, { mode: 'passive' });
            await rec1.waitFor('final-headers');
            await h.barrier(session);
            st1.destroy();
            await rec1.waitForClose();
            assert.strictEqual(rec1.count('close'), 1);
            assert.ok(!rec1.has('end'), 'destroy() must not emit end; events=' + rec1.state.events.join(','));
            assert.ok(!rec1.has('finish'), 'destroy() must not emit finish; events=' + rec1.state.events.join(','));
            assert.strictEqual(rec1.state.errors.length, 0, 'destroy() must not emit error');
            assertCloseLast(rec1, 'C-STR-07 plain');

            // destroy(err)
            var st2 = h.request(session, 'POST', '/hold', { endStream: false });
            var rec2 = h.recordStream(st2, { mode: 'passive' });
            await rec2.waitFor('final-headers');
            await h.barrier(session);
            st2.destroy(new Error('boom'));
            await rec2.waitForClose();
            assert.strictEqual(rec2.count('close'), 1);
            assert.ok(!rec2.has('end'), 'destroy(err) must not emit end');
            assert.ok(!rec2.has('finish'), 'destroy(err) must not emit finish');
            assert.strictEqual(rec2.state.errors.length, 1, 'destroy(err) must emit one error');
            assert.strictEqual(rec2.state.errors[0].message, 'boom');
            assert.ok(rec2.indexOf('error') < rec2.indexOf('close'), 'error before close');
            assertCloseLast(rec2, 'C-STR-07 err');
        });
    });

    it('C-STR-08 end() half-close keeps the read side open', async function () {
        var serverBody = '';
        await h.withServer(function (session, stream, headers) {
            var chunks = [];
            stream.on('data', function (d) { chunks.push(d); });
            stream.on('end', function () {
                serverBody = BufferConcat(chunks);
                stream.respond({ ':status': 200 });
                stream.end('resp:' + serverBody);
            });
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'POST', '/echo', { endStream: false });
            var rec = h.recordStream(st);
            st.write('hello');
            st.end();
            await rec.waitForClose();

            assert.strictEqual(serverBody, 'hello');
            assert.strictEqual(rec.state.data, 'resp:hello');
            assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-08');
            assert.ok(rec.indexOf('end') < rec.indexOf('close'));
            assert.ok(rec.indexOf('finish') < rec.indexOf('close'));
            assertCloseLast(rec, 'C-STR-08');
        });
    });

    it('C-STR-09 passive client does not close until the readable is consumed', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200 });
            stream.end('gated');
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'GET', '/gated');
            var rec = h.recordStream(st, { mode: 'passive' });

            await h.barrier(session);
            assert.ok(rec.has('final-headers'), 'final headers should be delivered; events=' + rec.state.events.join(','));
            assert.ok(!rec.has('end'), 'unread stream must not emit end; events=' + rec.state.events.join(','));
            assert.ok(!rec.has('close'), 'unread stream must not emit close; events=' + rec.state.events.join(','));

            rec.startReadable();
            await rec.waitForClose();
            assert.strictEqual(rec.state.data, 'gated');
            assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-09');
            assertOrder(rec, ['final-headers', 'end', 'close'], 'C-STR-09');
            assert.ok(rec.indexOf('finish') < rec.indexOf('close'));
            assertCloseLast(rec, 'C-STR-09');
        });
    });

    it('C-STR-10 server auto-drains an unread request body before closing', async function () {
        var serverRecs = [];
        await h.withServer(function (session, stream, headers) {
            var rec = h.recordStream(stream, { mode: 'passive' });
            serverRecs.push(rec);
            stream.respond({ ':status': 200 });
            stream.end('ok');
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'POST', '/ignore', { endStream: false });
            var rec = h.recordStream(st);
            st.write('request-body');
            st.end();
            await rec.waitForClose();
            assert.strictEqual(rec.state.data, 'ok');
            assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-10 client');
            assertCloseLast(rec, 'C-STR-10 client');

            assert.strictEqual(serverRecs.length, 1);
            var srec = serverRecs[0];
            await srec.waitForClose();
            assertOnce(srec, ['end', 'finish', 'close'], 'C-STR-10 server');
            assert.ok(srec.indexOf('end') < srec.indexOf('close'),
                'server auto-drain must emit end before close; events=' + srec.state.events.join(','));
            assert.ok(srec.indexOf('finish') < srec.indexOf('close'));
            assert.strictEqual(srec.state.errors.length, 0);
            assertCloseLast(srec, 'C-STR-10 server');
        });
    });

    it('C-STR-11 multiplexed streams keep per-stream T1 order', async function () {
        var N = 24;
        await h.withServer(function (session, stream, headers) {
            var p = headers[':path'] || '';
            var idx = parseInt(p.split('/')[2], 10) || 0;
            var body = 'body-' + idx + '-' + 'x'.repeat(32 + (idx % 5) * 16);
            if (idx % 4 === 3) {
                h.respondWithTrailers(stream, { ':status': 200 }, body, { 'x-idx': String(idx) });
            } else {
                stream.respond({ ':status': 200 });
                stream.end(body);
            }
        }, async function (api) {
            var session = api.connect();
            var items = [];
            for (var i = 0; i < N; i++) {
                var st = h.request(session, 'GET', '/m/' + i);
                items.push({ idx: i, rec: h.recordStream(st) });
            }
            await Promise.all(items.map(function (it) { return it.rec.waitForClose(); }));

            items.forEach(function (it) {
                var rec = it.rec;
                var expected = 'body-' + it.idx + '-' + 'x'.repeat(32 + (it.idx % 5) * 16);
                assert.strictEqual(rec.state.data, expected, 'stream ' + it.idx + ' body');
                assertOnce(rec, ['final-headers', 'end', 'finish', 'close'], 'C-STR-11 #' + it.idx);
                assert.ok(rec.indexOf('final-headers') < rec.indexOf('data'));
                assert.ok(rec.indexOf('end') < rec.indexOf('close'));
                assert.ok(rec.indexOf('finish') < rec.indexOf('close'));
                assertCloseLast(rec, 'C-STR-11 #' + it.idx);
                if (it.idx % 4 === 3) {
                    assertOnce(rec, ['trailers'], 'C-STR-11 trailers #' + it.idx);
                    assert.strictEqual(rec.state.trailers['x-idx'], String(it.idx));
                    assertOrder(rec, ['data', 'trailers', 'end', 'close'], 'C-STR-11 trailers #' + it.idx);
                }
            });

            await h.barrier(session);
        });
    });

    it('C-STR-12 read(n) is exact across DATA chunks in readable mode', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200 });
            stream.write('abcdefgh');
            stream.write('ij');
            stream.write('klmno');
            stream.end('pq');
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'GET', '/exact');
            var rec = h.recordStream(st, { mode: 'passive' });
            var chunks = [];

            function drainExact() {
                var chunk;
                while ((chunk = st.read(10)) !== null) {
                    if (chunk === undefined)
                        break;
                    chunks.push(chunk.toString());
                }
            }

            st.on('readable', drainExact);
            st.on('end', function () {
                var rest;
                while ((rest = st.read()) !== null)
                    chunks.push(rest.toString());
            });

            await rec.waitForClose();
            assert.strictEqual(chunks.join(''), 'abcdefghijklmnopq');
            for (var i = 0; i < chunks.length - 1; i++)
                assert.strictEqual(chunks[i].length, 10, 'exact read chunk ' + i + '=' + chunks[i]);
            assert.strictEqual(chunks[chunks.length - 1].length, 7, 'tail chunk=' + chunks[chunks.length - 1]);
            assertCloseLast(rec, 'C-STR-12');
        });
    });

    it('C-STR-13 duplicate response headers are preserved as arrays', async function () {
        await h.withServer(function (session, stream, headers) {
            stream.respond({ ':status': 200, 'set-cookie': ['a=1', 'b=2'] });
            stream.end('ok');
        }, async function (api) {
            var session = api.connect();
            var st = h.request(session, 'GET', '/headers');
            var rec = h.recordStream(st);
            await rec.waitForClose();
            assert.strictEqual(rec.state.data, 'ok');
            var cookies = rec.state.headers['set-cookie'];
            assert.ok(Array.isArray(cookies), 'set-cookie must be an array: ' + JSON.stringify(cookies));
            assert.deepStrictEqual(cookies, ['a=1', 'b=2']);
        });
    });
});

function assertWeakOrder(rec) {
    // helper placeholder kept for readability of future additions
    if (!rec)
        throw new Error('recorder required');
}

function BufferConcat(chunks) {
    var s = '';
    for (var i = 0; i < chunks.length; i++)
        s += chunks[i].toString();
    return s;
}
