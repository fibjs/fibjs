// HandlerMap value forms: every alternative of the recursive map value
// (Handler, nested map, array, string, function) is a routing entry, and an
// unsupported value must be rejected as a type error before any routing is
// built. These cases pin the behavior the generated RecursiveMap must keep.
var { describe, it, after } = require('node:test');
var assert = require('assert');

var mq = require('mq');
var http = require('http');
var fs = require('fs');
var os = require('os');
var path = require('path');

function invoke(handler, value) {
    var msg = new mq.Message();
    msg.value = value;
    mq.invoke(handler, msg);
    return msg;
}

describe('HandlerMap values', () => {
    it('routes to a native Handler value', () => {
        var handler = new mq.Handler(function (req) {
            req.value = 'native';
        });
        var routing = new mq.Routing({ '^/native$': handler });

        assert.equal(invoke(routing, '/native').value, 'native');
    });

    it('routes through a nested map value', () => {
        var seen = null;
        var routing = new mq.Routing({
            '^/api/users$': {
                '^/api/users$': function (req) {
                    seen = req.value;
                }
            }
        });

        invoke(routing, '/api/users');
        assert.equal(seen, '/api/users');
    });

    it('runs every handler of an array value', () => {
        var calls = [];
        var routing = new mq.Routing({
            '^/chain$': [
                function () { calls.push('first'); },
                function () { calls.push('second'); }
            ]
        });

        invoke(routing, '/chain');
        assert.deepEqual(calls, ['first', 'second']);
    });

    describe('with a file handler string value', () => {
        var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-handler-map-'));

        after(() => {
            fs.rm(dir, { recursive: true, force: true });
        });

        it('serves the file the string points at', () => {
            fs.writeFile(path.join(dir, 'a.txt'), 'file value');

            var routing = new mq.Routing({ '^/a.txt$': dir });
            var req = new http.Request();
            req.value = '/a.txt';
            mq.invoke(routing, req);

            // The file handler hands the open file to the response body, so
            // the body has to be closed to release the handle; Windows cannot
            // remove the directory while it is still open.
            var body = req.response.body;
            body.rewind();
            var content = body.readAll().toString();
            body.close();
            assert.equal(content, 'file value');
        });
    });

    it('calls a function value with the message', () => {
        var seen = null;
        var routing = new mq.Routing({
            '^/function$': function (req) {
                seen = req.value;
            }
        });

        invoke(routing, '/function');
        assert.equal(seen, '/function');
    });

    it('rejects a value that is not a handler form', () => {
        assert.throws(() => {
            new mq.Routing({ '^/invalid$': 123 });
        }, (err) => {
            assert.equal(err.name, 'TypeError');
            assert.equal(err.code, 'ERR_INVALID_ARG_TYPE');
            return true;
        });
    });
});
