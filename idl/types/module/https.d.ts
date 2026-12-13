/// <reference path="../_import/_fibjs.d.ts" />
// The `https` module is the same module object as `http`
// (`require('https') === require('http')`): it serves TLS through the same
// HttpServer and `http.createServer(options, handler)`. The declaration
// re-exports `http` wholesale; there is no separate https class.

declare module 'https' {
    import http = require('http');

    export = http;
}
