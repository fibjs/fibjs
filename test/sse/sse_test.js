var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var sse = require('sse');
var http = require('http');
var net = require('net');
var coroutine = require("coroutine");

var base_port = coroutine.vmid * 10000;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const REQ = 'GET /sse HTTP/1.1\r\nHost: localhost\r\nAccept: text/event-stream\r\n\r\n';

// SSE 票据（ticket）一次性回投回归用例。
//
// 背景：`sse.upgrade` 的 accept 状态把 `next(CALL_RETURN_NULL)` —— 一张**自删除**的
// AsyncState 票据 —— 交给 EventSource，由 `EventSource::close()` 负责回投一次，
// 之后请求才收尾。Windows core dump 显示这张票被回投了两次，第二次的虚调用落到
// 完全不相干的函数（use-after-free）。
const startTicketServer = () => {
    const state = {
        senders: [],
        closeLoop: false,
        server: null,
        port: 0
    };

    state.server = new http.Server({
        '/sse': sse.upgrade((se, req) => {
            state.senders.push(se);
            while (!state.closeLoop)
                coroutine.sleep(10);
        })
    });
    state.server.listen(0, '127.0.0.1');
    state.port = state.server.address().port;

    return state;
};

// 强关客户端：不读取响应 ⇒ 接收缓冲有未读数据 ⇒ RST（服务端下一次写会失败）
const rudeClient = (port) => {
    const sock = new net.Socket();
    sock.connect(port, '127.0.0.1');
    sock.write(REQ);
    return sock;
};

const stopTicketServer = async (state) => {
    state.closeLoop = true;
    await sleep(60);
    try {
        state.server.stop();
    } catch (e) {
        // ignore
    }
};

// 一轮：建连 → 强关 → （可选）先退出 handler 循环 → close() 每个 sender
const ticketRound = async (state, { exitLoopFirst }) => {
    const sock = rudeClient(state.port);

    const deadline = Date.now() + 2000;
    while (state.senders.length === 0 && Date.now() < deadline)
        await sleep(10);
    assert.ok(state.senders.length > 0, 'sse accept handler should register a sender');

    await sleep(80);
    sock.close();
    await sleep(80);

    if (exitLoopFirst) {
        state.closeLoop = true;
        await sleep(60);
    }

    for (const se of state.senders) {
        let threw = null;
        try {
            se.close();
        } catch (e) {
            threw = e;
        }
        assert.strictEqual(threw, null,
            'sender.close() must not throw when the peer is already gone: ' + (threw && threw.message));

        // 幂等：第二次 close 必须是 no-op（不得再回投票据）
        se.close();
    }
    state.senders = [];

    await sleep(80);
};

describe("sse", () => {
    after(test_util.cleanup);

    describe('EventSource', () => {
        var svr;

        before(() => {
            svr = new http.Server(8887 + base_port, function (req) {
                req.response.setHeader('Content-Type', 'text/event-stream');
                req.response.keepAlive = false;

                switch (req.address) {
                    case '/hello':
                        req.response.write('data: hello\n\n');
                        break;

                    case '/custom-event':
                        req.response.write('event: custom\ndata: custom data\n\n');
                        break;

                    case '/with-id':
                        req.response.write('id: 1\ndata: message with id\n\n');
                        break;

                    case '/retry':
                        req.response.write('retry: 1000\ndata: retry message\n\n');
                        break;

                    case '/multi-line':
                        req.response.write('data: line1\ndata: line2\n\n');
                        break;

                    case '/wrong-content-type':
                        req.response.setHeader('Content-Type', 'text/plain');
                        req.response.write('data: content type error\n\n');
                        break;

                    case '/error-status':
                        req.response.status = 404;
                        req.response.write('data: status error\n\n');
                        break;

                    case '/comments':
                        req.response.write(': this is comment\ndata: real data\n\n');
                        break;

                    case '/properties':
                        req.response.write('data: test properties\n\n');
                        break;

                    case '/post-only':
                        // Simulate an endpoint that only accepts POST (like OpenAI chat/completions).
                        // A GET request should receive 405, a POST request should receive the SSE stream.
                        if (req.method !== 'POST') {
                            req.response.status = 405;
                            req.response.setHeader('Content-Type', 'application/json');
                            req.response.write('{"error":{"message":"Method Not Allowed","type":"invalid_request_error"}}');
                        } else {
                            req.response.write('data: post-received\n\n');
                        }
                        break;

                    case '/echo-method':
                        // Echo the HTTP method back as SSE data so the client can assert it.
                        req.response.write('data: ' + req.method + '\n\n');
                        break;
                }
            });

            svr.start();

            test_util.push(svr.socket);
        });

        function get_event(url) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);

                es.onmessage = (e) => {
                    resolve(e.data);
                };

                es.onerror = (e) => {
                    reject(e);
                };
            });
        }

        function get_event_with_type(url, eventType) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);

                es.addEventListener(eventType, (e) => {
                    resolve(e.data);
                });

                es.onerror = (e) => {
                    reject(e);
                };
            });
        }

        function get_event_with_id(url) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);

                es.onmessage = (e) => {
                    resolve({ data: e.data, id: e.id });
                };

                es.onerror = (e) => {
                    reject(e);
                };
            });
        }

        function get_properties(url) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);

                es.onmessage = () => {
                    resolve({
                        readyState: es.readyState,
                        url: es.url,
                        withCredentials: es.withCredentials,
                        response: es.response
                    });
                    es.close();
                };

                es.onerror = (e) => {
                    reject(e);
                };
            });
        }

        it('basic message', async () => {
            assert.equal(await get_event(`http://127.0.0.1:${8887 + base_port}/hello`), 'hello');
        });

        it('custom event', async () => {
            assert.equal(
                await get_event_with_type(`http://127.0.0.1:${8887 + base_port}/custom-event`, "custom"),
                'custom data'
            );
        });

        it('message with id', async () => {
            const result = await get_event_with_id(`http://127.0.0.1:${8887 + base_port}/with-id`);
            assert.equal(result.data, 'message with id');
            assert.equal(result.id, '1');
        });

        it('delivers MessageEvent payloads with target and legacy fields', async () => {
            const result = await new Promise((resolve, reject) => {
                const es = new sse.EventSource(`http://127.0.0.1:${8887 + base_port}/with-id`);
                es.onmessage = (e) => {
                    resolve({ e: e, es: es });
                    es.close();
                };
                es.onerror = (err) => reject(err);
            });

            assert.ok(result.e instanceof MessageEvent);
            assert.ok(result.e instanceof Event);
            assert.equal(result.e.type, 'message');
            assert.equal(result.e.data, 'message with id');
            assert.equal(result.e.target, result.es);
            assert.equal(result.e.id, '1');
            assert.strictEqual(result.e.retry, '');
        });

        it('delivers ErrorEvent payloads with target and reason', async () => {
            let error_event = null;
            let source = null;
            try {
                await new Promise((resolve, reject) => {
                    source = new sse.EventSource(`http://127.0.0.1:${8887 + base_port}/wrong-content-type`);
                    source.onmessage = () => resolve();
                    source.onerror = (e) => reject(e);
                });
                assert.fail('should throw an error');
            } catch (e) {
                error_event = e;
            }

            assert.ok(error_event instanceof ErrorEvent);
            assert.ok(error_event instanceof Event);
            assert.equal(error_event.type, 'error');
            assert.equal(error_event.message, 'Invalid Content-Type: text/plain');
            assert.equal(error_event.reason, 'Invalid Content-Type: text/plain');
            assert.equal(error_event.code, 0);
            assert.ok(error_event.error instanceof Error);
            assert.equal(error_event.error.message, error_event.message);
            assert.equal(error_event.error.code, 0);
            assert.equal(error_event.target, source);
            assert.equal(error_event.target.response.status, 200);
        });

        it('multi-line data', async () => {
            assert.equal(
                await get_event(`http://127.0.0.1:${8887 + base_port}/multi-line`),
                'line1\nline2'
            );
        });

        it('wrong content type error', async () => {
            try {
                await get_event(`http://127.0.0.1:${8887 + base_port}/wrong-content-type`);
                assert.fail('should throw an error');
            } catch (e) {
                assert.equal(e.reason, 'Invalid Content-Type: text/plain');
            }
        });

        it('error status', async () => {
            try {
                await get_event(`http://127.0.0.1:${8887 + base_port}/error-status`);
                assert.fail('should throw an error');
            } catch (e) {
                assert.ok(e instanceof ErrorEvent);
                assert.equal(e.code, 404);
                assert.equal(e.reason, 'Invalid status: File Not Found');
            }
        });

        it('should ignore comment lines', async () => {
            assert.equal(
                await get_event(`http://127.0.0.1:${8887 + base_port}/comments`),
                'real data'
            );
        });

        it('should have correct properties', async () => {
            const props = await get_properties(`http://127.0.0.1:${8887 + base_port}/properties`);

            // assert.equal(props.readyState, 1);
            assert.equal(props.url, `http://127.0.0.1:${8887 + base_port}/properties`);
            assert.equal(props.withCredentials, false);
            assert.notEqual(props.response, null);
            assert.equal(props.response.status, 200);
        });

        it('should throw error when calling send on client EventSource', () => {
            const es = new sse.EventSource(`http://127.0.0.1:${8887 + base_port}/hello`);
            
            assert.throws(() => {
                es.send('test data');
            }, Error);
            
            es.close();
        });

        it('default method is GET without body options', async () => {
            // No body/json/pack in options → GET.
            const data = await get_event(`http://127.0.0.1:${8887 + base_port}/echo-method`);
            assert.equal(data, 'GET');
        });

        it('json option alone defaults method to POST', async () => {
            // When {json: ...} is provided without an explicit method, EventSource
            // should default to POST, mirroring http.postSync() behaviour.
            const data = await new Promise((resolve, reject) => {
                const es = new sse.EventSource(
                    `http://127.0.0.1:${8887 + base_port}/post-only`,
                    { json: { model: 'test', messages: [] } }
                );

                es.onmessage = (e) => { resolve(e.data); };
                es.onerror = (e) => { reject(new Error('unexpected error status: ' + e.target.response.status)); };
            });

            assert.equal(data, 'post-received');
        });

        it('explicit method:GET overrides body-implied POST', async () => {
            // Caller can still force GET even when json is present.
            const result = await new Promise((resolve) => {
                const es = new sse.EventSource(
                    `http://127.0.0.1:${8887 + base_port}/post-only`,
                    { method: 'GET', json: { model: 'test', messages: [] } }
                );

                es.onerror = (e) => {
                    resolve({ ok: false, status: e.target.response.status });
                };

                es.onmessage = (e) => {
                    resolve({ ok: true, data: e.data });
                };
            });

            assert.equal(result.ok, false);
            assert.equal(result.status, 405);
        });
    });

    describe('upgrade', () => {
        var svr;

        before(() => {
            svr = new http.Server(8888 + base_port, {
                "/sse": sse.upgrade((se, req) => {
                    // Test basic send
                    se.send(new Date().toISOString(), {
                        id: '1',
                        retry: 1000
                    });
                    se.close();
                }),

                "/sse-custom-event": sse.upgrade((se, req) => {
                    // Test custom event type
                    se.send('custom data', {
                        event: 'custom',
                        id: '2'
                    });
                    se.close();
                }),

                "/sse-multi-line": sse.upgrade((se, req) => {
                    // Test multi-line data
                    se.send('line1\nline2\nline3', {
                        id: '3'
                    });
                    se.close();
                }),

                "/sse-no-options": sse.upgrade((se, req) => {
                    // Test send without options
                    se.send('simple data');
                    se.close();
                }),

                "/sse-multiple-sends": sse.upgrade((se, req) => {
                    // Test multiple sends
                    se.send('first message', { id: '1' });
                    se.send('second message', { id: '2' });
                    se.send('third message', { id: '3' });
                    se.close();
                }),

                "/sse-retry-test": sse.upgrade((se, req) => {
                    // Test retry option
                    se.send('retry test', {
                        id: '1',
                        retry: 5000
                    });
                    se.close();
                }),

                "/sse-invalid-retry": sse.upgrade((se, req) => {
                    // Test invalid retry value
                    try {
                        se.send('invalid retry', {
                            retry: -100
                        });
                    } catch (e) {
                        se.send('error caught: ' + e.message);
                    }
                    se.close();
                }),

                "/sse-invalid-option-type": sse.upgrade((se, req) => {
                    // The generated options record must name the field that
                    // failed to convert, not just the options parameter.
                    try {
                        se.send('invalid option type', {
                            retry: 'not-a-number'
                        });
                    } catch (e) {
                        se.send('error caught: ' + e.message);
                    }
                    se.close();
                }),

                "/sse-empty-data": sse.upgrade((se, req) => {
                    // Test empty data
                    se.send('', {
                        id: 'empty'
                    });
                    se.close();
                }),

                "/sse-data-with-empty-lines": sse.upgrade((se, req) => {
                    // Test data with empty lines
                    se.send('line1\n\nline3\n\n\nline6', {
                        id: 'empty-lines'
                    });
                    se.close();
                }),

                "/sse-only-newlines": sse.upgrade((se, req) => {
                    // Test data that is only newlines
                    se.send('\n\n\n', {
                        id: 'only-newlines'
                    });
                    se.close();
                }),

                "/sse-mixed-empty-content": sse.upgrade((se, req) => {
                    // Test mixed empty and non-empty data
                    se.send('', { id: '1' }); // Empty data
                    se.send('content', { id: '2' }); // Normal data
                    se.send('\n', { id: '3' }); // Single newline
                    se.send('\n\n', { id: '4' }); // Double newline
                    se.send('before\n\nafter', { id: '5' }); // Data with empty line
                    se.close();
                }),

                "/sse-explicit-empty-lines": sse.upgrade((se, req) => {
                    // Test explicit empty lines by sending data with actual empty content
                    se.send('line1\n\nline3', { id: 'explicit' });
                    se.close();
                })
            });

            svr.start();
            test_util.push(svr.socket);
        });

        function get_upgrade_event(url) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);

                es.onmessage = (e) => {
                    resolve({
                        data: e.data,
                        id: e.id || null,
                        type: e.type
                    });
                    es.close();
                };

                es.onerror = (e) => {
                    reject(e);
                };
            });
        }

        function get_upgrade_event_with_type(url, eventType) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);

                es.addEventListener(eventType, (e) => {
                    resolve({
                        data: e.data,
                        id: e.id || null,
                        type: e.type
                    });
                    es.close();
                });

                es.onerror = (e) => {
                    reject(e);
                };
            });
        }

        function get_all_upgrade_events(url, expectedCount = 1) {
            return new Promise((resolve, reject) => {
                const es = new sse.EventSource(url);
                const events = [];

                es.onmessage = (e) => {
                    events.push({
                        data: e.data,
                        id: e.id || null,
                        type: e.type
                    });

                    if (events.length >= expectedCount) {
                        resolve(events);
                        es.close();
                    }
                };

                es.onerror = (e) => {
                    reject(e);
                };

                // Safety timeout
                setTimeout(() => {
                    if (events.length > 0) {
                        resolve(events);
                        es.close();
                    } else {
                        reject(new Error('Timeout waiting for events'));
                    }
                }, 2000);
            });
        }

        it('basic upgrade and send', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse`);
            // Check that we get a timestamp-like string
            assert.match(result.data, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
            assert.equal(result.id, '1');
        });

        it('custom event type in upgrade', async () => {
            const result = await get_upgrade_event_with_type(`http://127.0.0.1:${8888 + base_port}/sse-custom-event`, 'custom');
            assert.equal(result.data, 'custom data');
            assert.equal(result.id, '2');
            assert.equal(result.type, 'custom');
        });

        it('multi-line data in upgrade', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-multi-line`);
            assert.equal(result.data, 'line1\nline2\nline3');
            assert.equal(result.id, '3');
        });

        it('send without options', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-no-options`);
            assert.equal(result.data, 'simple data');
            assert.equal(result.id, null);
        });

        it('multiple sends in one connection', async () => {
            const events = await get_all_upgrade_events(`http://127.0.0.1:${8888 + base_port}/sse-multiple-sends`, 3);
            assert.equal(events.length, 3);
            assert.equal(events[0].data, 'first message');
            assert.equal(events[0].id, '1');
            assert.equal(events[1].data, 'second message');
            assert.equal(events[1].id, '2');
            assert.equal(events[2].data, 'third message');
            assert.equal(events[2].id, '3');
        });

        it('retry option in upgrade', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-retry-test`);
            assert.equal(result.data, 'retry test');
            assert.equal(result.id, '1');
        });

        it('invalid retry value should cause error', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-invalid-retry`);
            assert.match(result.data, /error caught.*retry must be a positive integer/);
        });

        it('invalid option type should name the failing field', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-invalid-option-type`);
            assert.match(result.data, /error caught.*retry.*number/i);
        });

        it('empty data', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-empty-data`);
            assert.equal(result.data, '');
            assert.equal(result.id, 'empty');
        });

        it('data with empty lines', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-data-with-empty-lines`);
            assert.equal(result.data, 'line1\n\nline3\n\n\nline6');
            assert.equal(result.id, 'empty-lines');
        });

        it('data that is only newlines', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-only-newlines`);
            // When data contains only newlines, each newline becomes an empty data line
            // Multiple empty data lines result in empty strings joined by newlines, which results in empty string
            assert.equal(result.data, '');
            assert.equal(result.id, 'only-newlines');
        });

        it('mixed empty and non-empty content', async () => {
            const events = await get_all_upgrade_events(`http://127.0.0.1:${8888 + base_port}/sse-mixed-empty-content`, 5);
            assert.equal(events.length, 5);
            
            // Test empty data
            assert.equal(events[0].data, '');
            assert.equal(events[0].id, '1');
            
            // Test normal data
            assert.equal(events[1].data, 'content');
            assert.equal(events[1].id, '2');
            
            // Test single newline - becomes empty data line
            assert.equal(events[2].data, '');
            assert.equal(events[2].id, '3');
            
            // Test double newline - becomes empty data lines
            assert.equal(events[3].data, '');
            assert.equal(events[3].id, '4');
            
            // Test data with empty line in middle
            assert.equal(events[4].data, 'before\n\nafter');
            assert.equal(events[4].id, '5');
        });

        it('explicit empty lines preservation', async () => {
            const result = await get_upgrade_event(`http://127.0.0.1:${8888 + base_port}/sse-explicit-empty-lines`);
            // This should preserve the empty line in the middle
            assert.equal(result.data, 'line1\n\nline3');
            assert.equal(result.id, 'explicit');
        });

        it('direct http request to upgrade endpoint', () => {
            // Test direct HTTP request to see the raw response
            const res = http.getSync(`http://127.0.0.1:${8888 + base_port}/sse`);
            const body = res.body.read().toString();
            
            // Should contain standard SSE format
            assert.notEqual(body.indexOf('id: 1'), -1);
            assert.notEqual(body.indexOf('retry: 1000'), -1);
            assert.notEqual(body.indexOf('data: '), -1);
            // SSE payload should contain event separator.
            assert.notEqual(body.indexOf('\n\n'), -1);
            // Should be a valid timestamp
            assert.match(body, /data: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
        });

        it('should fire onclose when server closes connection', async () => {
            var result = await new Promise((resolve, reject) => {
                var messages = [];
                var open_event = null;
                var close_event = null;
                var es = new sse.EventSource(`http://127.0.0.1:${8888 + base_port}/sse-multiple-sends`);

                es.on('open', (e) => {
                    open_event = e;
                });

                es.on('message', (e) => {
                    messages.push(e.data);
                });

                es.on('close', (e) => {
                    close_event = e;
                    resolve({ closed: true, messages: messages, readyState: es.readyState, es: es, open_event: open_event, close_event: close_event });
                });

                es.on('error', (e) => {
                    reject(new Error('unexpected error: ' + e.reason));
                });

                setTimeout(() => {
                    reject(new Error('Timeout: onclose not fired, readyState=' + es.readyState));
                }, 3000);
            });

            assert.equal(result.closed, true);
            assert.equal(result.readyState, sse.CLOSED);
            assert.deepEqual(result.messages, ['first message', 'second message', 'third message']);
            assert.ok(result.open_event instanceof Event);
            assert.equal(result.open_event.type, 'open');
            assert.equal(result.open_event.target, result.es);
            assert.ok(result.close_event instanceof Event);
            assert.equal(result.close_event.type, 'close');
            assert.equal(result.close_event.target, result.es);
        });
    });

    describe('proxy (OpenAI-compatible)', () => {
        var upstream_svr;
        var proxy_svr;

        before(() => {
            // Upstream: simulates OpenAI chat/completions streaming API using sse.upgrade
            upstream_svr = new http.Server(8889 + base_port, {
                "/v1/chat/completions": sse.upgrade((se, req) => {
                    var body = JSON.parse(req.body.readAll().toString());
                    var model = body.model || 'unknown';

                    var chunks = [
                        {
                            id: "chatcmpl-abc123", object: "chat.completion.chunk", model: model,
                            choices: [{ index: 0, delta: { role: "assistant", content: "" }, finish_reason: null }]
                        },
                        {
                            id: "chatcmpl-abc123", object: "chat.completion.chunk", model: model,
                            choices: [{ index: 0, delta: { content: "Hello" }, finish_reason: null }]
                        },
                        {
                            id: "chatcmpl-abc123", object: "chat.completion.chunk", model: model,
                            choices: [{ index: 0, delta: { content: " world" }, finish_reason: null }]
                        },
                        {
                            id: "chatcmpl-abc123", object: "chat.completion.chunk", model: model,
                            choices: [{ index: 0, delta: {}, finish_reason: "stop" }]
                        },
                    ];

                    for (var i = 0; i < chunks.length; i++) {
                        coroutine.sleep(10);
                        se.send(JSON.stringify(chunks[i]));
                    }
                    coroutine.sleep(10);
                    se.send('[DONE]');
                    se.close();
                })
            });
            upstream_svr.start();
            test_util.push(upstream_svr.socket);

            // Proxy: uses sse.upgrade, routes by URL, forwards to upstream via EventSource
            proxy_svr = new http.Server(8890 + base_port, {
                "/v1/chat/completions": sse.upgrade((se, req) => {
                    var body = JSON.parse(req.body.readAll().toString());

                    // Connect to upstream with the client's request body
                    var upstream = new sse.EventSource(
                        `http://127.0.0.1:${8889 + base_port}/v1/chat/completions`,
                        { json: body }
                    );

                    // Forward every SSE message from upstream to client
                    upstream.onmessage = (e) => {
                        se.send(e.data);
                    };

                    // When upstream server closes, close client connection
                    upstream.onclose = () => {
                        se.close();
                    };
                }),

                // Reject all other paths
                "*": (req) => {
                    req.response.status = 403;
                    req.response.setHeader('Content-Type', 'application/json');
                    req.response.write(JSON.stringify({
                        error: { message: "Path not allowed", type: "invalid_request_error" }
                    }));
                }
            });
            proxy_svr.start();
            test_util.push(proxy_svr.socket);
        });

        it('should proxy OpenAI-compatible streaming response', async () => {
            var events = await new Promise((resolve, reject) => {
                var collected = [];
                var settled = false;
                var es = new sse.EventSource(
                    `http://127.0.0.1:${8890 + base_port}/v1/chat/completions`,
                    {
                        json: {
                            model: "gpt-4",
                            messages: [{ role: "user", content: "Say hello" }],
                            stream: true
                        }
                    }
                );

                es.onmessage = (e) => {
                    collected.push(e.data);
                    if (e.data === '[DONE]') {
                        // Guard against the close/error race: once we have the
                        // terminal [DONE] message, the proxy may close the
                        // connection, which can fire onerror before the
                        // resolve is processed. Settle only once.
                        if (settled)
                            return;
                        settled = true;
                        es.close();
                        resolve(collected);
                    }
                };

                es.onerror = (e) => {
                    if (settled)
                        return;
                    settled = true;
                    reject(new Error('proxy error: ' + (e.reason || 'unknown')));
                };
            });

            // 4 chunks + [DONE]
            assert.equal(events.length, 5);

            // Verify first chunk (role assignment)
            var first = JSON.parse(events[0]);
            assert.equal(first.id, 'chatcmpl-abc123');
            assert.equal(first.object, 'chat.completion.chunk');
            assert.equal(first.model, 'gpt-4');
            assert.equal(first.choices[0].delta.role, 'assistant');
            assert.equal(first.choices[0].finish_reason, null);

            // Verify content chunks
            var second = JSON.parse(events[1]);
            assert.equal(second.choices[0].delta.content, 'Hello');

            var third = JSON.parse(events[2]);
            assert.equal(third.choices[0].delta.content, ' world');

            // Verify stop chunk
            var fourth = JSON.parse(events[3]);
            assert.equal(fourth.choices[0].finish_reason, 'stop');

            // Verify [DONE] signal
            assert.equal(events[4], '[DONE]');

            // Reassemble full streamed content
            var content = '';
            for (var i = 0; i < events.length - 1; i++) {
                var chunk = JSON.parse(events[i]);
                if (chunk.choices[0].delta.content) {
                    content += chunk.choices[0].delta.content;
                }
            }
            assert.equal(content, 'Hello world');
        });

        it('should reject non-allowed paths', () => {
            var res = http.getSync(`http://127.0.0.1:${8890 + base_port}/v1/models`);
            assert.equal(res.status, 403);
            var body = JSON.parse(res.body.readAll().toString());
            assert.equal(body.error.type, 'invalid_request_error');
        });
    });
});

// 客户端 close() 的语义回归：主动关闭一个还活着的流，不能被当成"连接错误"。
// close() 会关掉 socket，正在 readLine 的读循环因此以错误收尾；旧实现无条件
// emit("error")，于是正常关闭在 JS 侧看起来像一次网络故障（close() 本身不抛异常）。
describe("sse client close", () => {
    const CLOSED = sse.CLOSED !== undefined ? sse.CLOSED : 2;

    it('does not report an error when close() interrupts a live stream', async () => {
        const state = { closeLoop: false };

        const server = new http.Server({
            '/sse': sse.upgrade((se, req) => {
                se.send('hello', { id: '1' });
                while (!state.closeLoop)
                    coroutine.sleep(10);
            })
        });
        server.listen(0, '127.0.0.1');
        const port = server.address().port;

        const es = new sse.EventSource(`http://127.0.0.1:${port}/sse`);
        const events = [];

        es.on('open', () => events.push('open'));
        es.on('message', () => events.push('message'));
        es.on('error', () => events.push('error'));
        es.on('close', () => events.push('close'));

        await new Promise(resolve => setTimeout(resolve, 250));
        assert.ok(events.includes('message'), `message should arrive first: ${events}`);

        es.close();
        await new Promise(resolve => setTimeout(resolve, 250));

        assert.ok(!events.includes('error'), `close() must not report an error: ${events}`);
        assert.strictEqual(es.readyState, CLOSED, `readyState: ${es.readyState}`);

        state.closeLoop = true;
        await new Promise(resolve => setTimeout(resolve, 60));
        server.stop();
    });
});

describe('sse ticket close', () => {
    let state;

    it('closes a sender whose peer was killed, handler loop still running', async () => {
        state = startTicketServer();
        await ticketRound(state, { exitLoopFirst: false });
        await stopTicketServer(state);
    });

    it('closes a sender whose peer was killed after the handler loop exited', async () => {
        state = startTicketServer();
        await ticketRound(state, { exitLoopFirst: true });
        await stopTicketServer(state);
    });

    it('survives repeated peer-kill + close cycles', async () => {
        state = startTicketServer();
        for (let i = 0; i < 20; i++)
            await ticketRound(state, { exitLoopFirst: (i % 2) === 1 });
        await stopTicketServer(state);
    });

    it('finalizes the pending request when the sender is dropped without close()', async () => {
        // accept 回调不保存 sender、不 close ⇒ JS 侧不再持有 EventSource；
        // GC 后由 ~EventSource() 收票（apost）⇒ 挂着的请求必须收尾。
        // 若析构不收票，客户端的 body 读取会永远挂住 —— 这正是本用例的判定点。
        const state = { accepted: 0 };
        state.server = new http.Server({
            '/sse': sse.upgrade((se, req) => {
                state.accepted++;
            })
        });
        state.server.listen(0, '127.0.0.1');
        const port = state.server.address().port;

        let settled = null;
        let bodyError = null;
        const resp = http.get('http://127.0.0.1:' + port + '/sse');
        resp.readAll((err) => {
            settled = true;
            bodyError = err || null;
        });

        await sleep(150);
        assert.strictEqual(state.accepted, 1, 'sse accept handler should run');

        for (let i = 0; i < 6 && settled === null; i++) {
            test_util.gc();
            await sleep(150);
        }

        assert.strictEqual(settled, true,
            'pending request must be finalized after the sender was collected (body read hung)');
        assert.strictEqual(bodyError, null,
            'the request should be finalized normally, got: ' + (bodyError && bodyError.message));

        await stopTicketServer(state);
    });

    after(async () => {
        if (state)
            await stopTicketServer(state);
    });
});

