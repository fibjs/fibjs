// Handler-position typing regression tests.
//
// The routing map, the direct server function and the TCP/TLS listener forms
// all lost contextual typing when a union carried more than one function type
// (TS7006 on `req`/`socket`). These cases pin the narrowed signatures:
//
//   - HTTP direct handler: `(req, res) => void`
//   - HTTP route map value: `(req, ...captures: string[]) => void`
//   - TCP/TLS listener: `(socket) => void` and typed listener arrays
//   - mq Chain/Handler arrays: typed function elements
//
// The route-map value deliberately has no trailing `res`: a fixed argument
// after a variadic capture list cannot be expressed in TypeScript, so the
// response is `req.response`. The runtime still appends it for zero-capture
// values, but the typed surface stays on `req.response`.
//
// The suite spawns the binary through process.execPath, so it is fibjs only.

var { describe, it, before, after } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var child_process = require('child_process');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

function runCheck(cwd, args) {
    var r = child_process.spawnSync(process.execPath, ['--check'].concat(args || []), {
        encoding: 'utf8',
        cwd: cwd,
        input: ''
    });

    return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function errors(text) {
    return (text.match(/error TS/g) || []).length;
}

describe('handler typing', { skip: !isFibjs }, () => {
    var scratch;

    before(() => {
        scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-handler-types-'));
    });

    after(() => {
        fs.rmSync(scratch, { recursive: true, force: true });
    });

    it('types HTTP handlers, route maps and captures', () => {
        var dir = path.join(scratch, 'http');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'http.ts'), [
            "import http from 'http';",
            '',
            'interface AppRequest extends http.HttpRequest {',
            '    session?: { user?: { id?: string } };',
            '}',
            '',
            'const direct: http.HttpServerHandler<AppRequest> = async (req, res) => {',
            "    req.response.write(req.session?.user?.id ?? 'direct');",
            "    res.write('direct');",
            '};',
            'const directServer = new http.Server(0, direct);',
            '',
            'const routed = new http.Server(0, {',
            "    '/hello/:name': (req, name) => {",
            '        req.response.write(name.toUpperCase());',
            '    },',
            "    '/zero': (req) => {",
            "        req.response.write('zero');",
            '    },',
            "    '/chain': [",
            "        (req) => { req.response.write('first'); },",
            "        (req, name) => { req.response.write(name); }",
            '    ]',
            '});',
            '',
            'const routes: http.HttpRouteMap<AppRequest> = {',
            "    '/items/:id': (req, id) => {",
            '        req.response.write(req.session?.user?.id ?? id);',
            '    }',
            '};',
            'const typed = new http.Server(0, routes);',
            '',
            'const routeValue: http.HttpRouteValue<AppRequest> = (req, name) => {',
            '    req.response.write(req.session?.user?.id ?? name);',
            '};',
            'const valueRoutes: http.HttpRouteMap<AppRequest> = {',
            "    '/value/:name': routeValue",
            '};',
            'const typedValue = new http.Server(0, valueRoutes);',
            '',
            '// `write` returns boolean; a handler returning it must still match.',
            'const expression = new http.Server(0, (req) => req.response.write(\'expr\'));',
            '',
            'const middleware: http.HttpRouteHandler<AppRequest> = (req) => {',,
            "    req.response.setHeader('x-session', req.session?.user?.id ?? '');",
            '};',
            '',
            '// A function-array literal is contextually typed without an annotation:',
            '// the typed-map overload keeps this broad input from swallowing it.',
            'const list = new http.Server(0, [',
            "    (req, res) => { req.response.write('list'); res.statusCode = 200; }",
            ']);',
            '',
            'const input: http.HttpServerInput = [',
            "    (req, res) => { req.response.write('input'); res.statusCode = 200; }",
            '];',
            'const fromInput = new http.Server(0, input);',
            '',
            'const fromFactory = http.createServer([',
            "    (req, res) => { req.response.write('factory'); res.statusCode = 200; }",
            ']);',
            '',
            'directServer.start();',
            'routed.start();',
            'typed.start();',
            'typedValue.start();',
            'expression.start();',
            'list.start();',
            'fromInput.start();',
            'fromFactory.start();',
            '',
            '// The named callback keeps the concrete fiber response; `res` is never',
            '// a promise-flavored instance in a handler parameter.',
            'middleware;'
        ].join('\n'));

        var r = runCheck(dir, ['http.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('does not expose a trailing response after the captures', () => {
        var dir = path.join(scratch, 'no-trailing-res');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'map.ts'), [
            "import http from 'http';",
            '',
            'new http.Server(0, {',
            "    '/x': (req, res) => {",
            '        // @ts-expect-error route values receive captures, not the response',
            "        res.write('x');",
            '    }',
            '});'
        ].join('\n'));

        var r = runCheck(dir, ['map.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('keeps route maps on HttpRouteMap instead of HttpServerInput', () => {
        var dir = path.join(scratch, 'map-alias');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'map.ts'), [
            "import http from 'http';",
            '',
            'const map: http.HttpRouteMap = {',
            "    '/x': (req) => { req.response.write('ok'); }",
            '};',
            'new http.Server(0, map);',
            '',
            'const input: http.HttpServerInput = [',
            "    (req, res) => { req.response.write('ok'); res.statusCode = 200; }",
            '];',
            'new http.Server(0, input);',
            '',
            'const bad: http.HttpServerInput = {',
            '    // @ts-expect-error route maps are not handler/listener forms',
            "    '/x': (req: http.HttpRequest) => { req.response.write('bad'); }",
            '};',
            'bad;'
        ].join('\n'));

        var r = runCheck(dir, ['map.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('types TCP and TLS listeners and listener arrays', () => {
        var dir = path.join(scratch, 'tcp-tls');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'tcp.ts'), [
            "import net from 'net';",
            "import tls from 'tls';",
            '',
            'const tcpListener: net.TcpServerListener = (socket) => {',
            "    socket.write('tcp');",
            '};',
            'const tcp = new net.TcpServer(0, tcpListener);',
            '',
            '// No inline union: the named listener and the broad input alias keep',
            '// the socket parameter contextual under strict.',
            'const tcpList = new net.TcpServer(0, [',
            "    (socket) => { socket.write('tcp-list'); }",
            ']);',
            '',
            'const tcpExpression = new net.TcpServer(0, (socket) => socket.write(\'tcp-expression\'));',
            'const tcpFactory = net.createServer([(socket) => { socket.write(\'tcp-factory\'); }]);',
            '',
            'const tlsListener: tls.TlsServerListener = (socket) => {',
            "    socket.write('tls');",
            '};',
            'const tlsServer = tls.createServer({}, tlsListener);',
            '',
            'const tlsList = tls.createServer({}, [',
            "    (socket) => { socket.write('tls-list'); }",
            ']);',
            '',
            'const tcpInput: net.TcpServerInput = [',
            "    (socket) => { socket.write('tcp-input'); }",
            '];',
            'const tcpFromInput = new net.TcpServer(0, tcpInput);',
            '',
            'tcp.start();',
            'tcpList.start();',
            'tcpExpression.start();',
            'tcpFactory.start();',
            'tlsServer.start();',
            'tlsList.start();',
            'tcpFromInput.start();'
        ].join('\n'));

        var r = runCheck(dir, ['tcp.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('types the mq Chain/Handler arrays', () => {
        var dir = path.join(scratch, 'mq');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'mq.ts'), [
            "import mq from 'mq';",
            '',
            'new mq.Chain([(v) => { v.toString(); }]);',
            'new mq.Handler([(v) => { v.toString(); }]);',
            '',
            'const handlerFunction: mq.HandlerFunction = (req, ...params) => {',
            '    req.toString();',
            '    params.forEach((value) => String(value));',
            '};',
            'const routing = new mq.Routing({});',
            "routing.append('/named', handlerFunction);",
            "routing.append('/inline', (req, name) => { req.toString(); name.toString(); });",
            '',
            'const chain = new mq.Chain([]);',
            'chain.append([(v) => { v.toString(); }]);',
            'chain.append((v) => { v.toString(); });',
            '',
            'mq.invoke([(v: object) => { v.toString(); }], new mq.Message());'
        ].join('\n'));

        var r = runCheck(dir, ['mq.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });

    it('re-exports handler aliases from promise modules', () => {
        var dir = path.join(scratch, 'promise-aliases');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'promises.ts'), [
            "import http from 'http/promises';",
            "import http2 from 'http2/promises';",
            "import net from 'net/promises';",
            "import tls from 'tls/promises';",
            "import mq from 'mq/promises';",
            '',
            'const handler: http.HttpServerHandler = (req, res) => {',
            "    req.response.write('ok');",
            '    res.statusCode = 200;',
            '};',
            'const routes: http.HttpRouteMap = {',
            "    '/x': (req) => { req.response.write('ok'); }",
            '};',
            'const http2Handler: http2.HttpRouteHandler = (req) => {',
            "    req.response.write('ok');",
            '};',
            'const tcpListener: net.TcpServerListener = (socket) => socket.close();',
            'const tlsListener: tls.TlsServerListener = (socket) => socket.close();',
            'const handlerFunction: mq.HandlerFunction = (req) => { req.toString(); };',
            '',
            'new http.Server(0, routes);',
            'new net.TcpServer(0, tcpListener);',
            'new tls.Server({}, tlsListener);',
            'new mq.Handler(handlerFunction);',
            '',
            'handler; http2Handler;'
        ].join('\n'));

        var r = runCheck(dir, ['promises.ts']);
        assert.equal(errors(r.stdout + r.stderr), 0, r.stdout + r.stderr);
    });
});
