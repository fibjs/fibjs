// URL parsing, resolution, properties and format errors.
const { describe, it, todo } = require('node:test');
const assert = require('node:assert');

const isWindows = process.platform === 'win32';
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

var url = require('url');


describe("parsing", () => {
    it('parse', () => {
        // URLs to parse, and expected data
        // { url : parsed }
        const parseTests = {
            "http:\\\\evil-phisher\\foo.html#h\\a\\s\\h": {
                "href": "http://evil-phisher/foo.html#h\\a\\s\\h",
                "origin": "http://evil-phisher",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "evil-phisher",
                "hostname": "evil-phisher",
                "port": "",
                "pathname": "/foo.html",
                "search": "",
                "hash": "#h\\a\\s\\h"
            },
            "http:\\\\evil-phisher\\foo.html?json=\"\\\"foo\\\"\"#h\\a\\s\\h": {
                "href": "http://evil-phisher/foo.html?json=%22\\%22foo\\%22%22#h\\a\\s\\h",
                "origin": "http://evil-phisher",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "evil-phisher",
                "hostname": "evil-phisher",
                "port": "",
                "pathname": "/foo.html",
                "search": "?json=%22\\%22foo\\%22%22",
                "hash": "#h\\a\\s\\h"
            },
            "http:\\\\evil-phisher\\foo.html#h\\a\\s\\h?blarg": {
                "href": "http://evil-phisher/foo.html#h\\a\\s\\h?blarg",
                "origin": "http://evil-phisher",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "evil-phisher",
                "hostname": "evil-phisher",
                "port": "",
                "pathname": "/foo.html",
                "search": "",
                "hash": "#h\\a\\s\\h?blarg"
            },
            "http:\\\\evil-phisher\\foo.html": {
                "href": "http://evil-phisher/foo.html",
                "origin": "http://evil-phisher",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "evil-phisher",
                "hostname": "evil-phisher",
                "port": "",
                "pathname": "/foo.html",
                "search": "",
                "hash": ""
            },
            "HTTP://www.example.com/": {
                "href": "http://www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "HTTP://www.example.com": {
                "href": "http://www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://www.ExAmPlE.com/": {
                "href": "http://www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://user:pw@www.ExAmPlE.com/": {
                "href": "http://user:pw@www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "user",
                "password": "pw",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://USER:PW@www.ExAmPlE.com/": {
                "href": "http://USER:PW@www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "USER",
                "password": "PW",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://user@www.example.com/": {
                "href": "http://user@www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "user",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://user%3Apw@www.example.com/": {
                "href": "http://user%3Apw@www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "user:pw",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://x.com/path?that's#all, folks": {
                "href": "http://x.com/path?that%27s#all,%20folks",
                "origin": "http://x.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x.com",
                "hostname": "x.com",
                "port": "",
                "pathname": "/path",
                "search": "?that%27s",
                "hash": "#all,%20folks"
            },
            "HTTP://X.COM/Y": {
                "href": "http://x.com/Y",
                "origin": "http://x.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x.com",
                "hostname": "x.com",
                "port": "",
                "pathname": "/Y",
                "search": "",
                "hash": ""
            },
            " http://www.example.com/": {
                "href": "http://www.example.com/",
                "origin": "http://www.example.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://x.y.com+a/b/c": {
                "href": "http://x.y.com+a/b/c",
                "origin": "http://x.y.com+a",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x.y.com+a",
                "hostname": "x.y.com+a",
                "port": "",
                "pathname": "/b/c",
                "search": "",
                "hash": ""
            },
            "HtTp://x.y.cOm;a/b/c?d=e#f g<h>i": {
                "href": "http://x.y.com;a/b/c?d=e#f%20g%3Ch%3Ei",
                "origin": "http://x.y.com;a",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x.y.com;a",
                "hostname": "x.y.com;a",
                "port": "",
                "pathname": "/b/c",
                "search": "?d=e",
                "hash": "#f%20g%3Ch%3Ei"
            },
            "HtTp://x.y.cOm;A/b/c?d=e#f g<h>i": {
                "href": "http://x.y.com;a/b/c?d=e#f%20g%3Ch%3Ei",
                "origin": "http://x.y.com;a",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x.y.com;a",
                "hostname": "x.y.com;a",
                "port": "",
                "pathname": "/b/c",
                "search": "?d=e",
                "hash": "#f%20g%3Ch%3Ei"
            },
            "http://x...y...#p": {
                "href": "http://x...y.../#p",
                "origin": "http://x...y...",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x...y...",
                "hostname": "x...y...",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": "#p"
            },
            "http://x/p/\"quoted\"": {
                "href": "http://x/p/%22quoted%22",
                "origin": "http://x",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "x",
                "hostname": "x",
                "port": "",
                "pathname": "/p/%22quoted%22",
                "search": "",
                "hash": ""
            },
            "http://www.narwhaljs.org/blog/categories?id=news": {
                "href": "http://www.narwhaljs.org/blog/categories?id=news",
                "origin": "http://www.narwhaljs.org",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "www.narwhaljs.org",
                "hostname": "www.narwhaljs.org",
                "port": "",
                "pathname": "/blog/categories",
                "search": "?id=news",
                "hash": ""
            },
            "http://mt0.google.com/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s=": {
                "href": "http://mt0.google.com/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s=",
                "origin": "http://mt0.google.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "mt0.google.com",
                "hostname": "mt0.google.com",
                "port": "",
                "pathname": "/vt/lyrs=m@114&hl=en&src=api&x=2&y=2&z=3&s=",
                "search": "",
                "hash": ""
            },
            "http://mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=": {
                "href": "http://mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=",
                "origin": "http://mt0.google.com",
                "protocol": "http:",
                "slashes": true,
                "username": "",
                "password": "",
                "host": "mt0.google.com",
                "hostname": "mt0.google.com",
                "port": "",
                "pathname": "/vt/lyrs=m@114",
                "search": "???&hl=en&src=api&x=2&y=2&z=3&s=",
                "hash": ""
            },
            "http://user:pass@mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=": {
                "href": "http://user:pass@mt0.google.com/vt/lyrs=m@114???&hl=en&src=api&x=2&y=2&z=3&s=",
                "origin": "http://mt0.google.com",
                "protocol": "http:",
                "slashes": true,
                "username": "user",
                "password": "pass",
                "host": "mt0.google.com",
                "hostname": "mt0.google.com",
                "port": "",
                "pathname": "/vt/lyrs=m@114",
                "search": "???&hl=en&src=api&x=2&y=2&z=3&s=",
                "hash": ""
            },
            "file:///etc/passwd": {
                "href": "file:///etc/passwd",
                "origin": "null",
                "protocol": "file:",
                "username": "",
                "password": "",
                "host": "",
                "hostname": "",
                "port": "",
                "pathname": "/etc/passwd",
                "search": "",
                "hash": ""
            },
            "file://localhost/etc/passwd": {
                "href": "file:///etc/passwd",
                "origin": "null",
                "protocol": "file:",
                "username": "",
                "password": "",
                "host": "",
                "hostname": "",
                "port": "",
                "pathname": "/etc/passwd",
                "search": "",
                "hash": ""
            },
            "file://foo/etc/passwd": {
                "href": "file://foo/etc/passwd",
                "origin": "null",
                "protocol": "file:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/etc/passwd",
                "search": "",
                "hash": ""
            },
            "file:///etc/node/": {
                "href": "file:///etc/node/",
                "origin": "null",
                "protocol": "file:",
                "username": "",
                "password": "",
                "host": "",
                "hostname": "",
                "port": "",
                "pathname": "/etc/node/",
                "search": "",
                "hash": ""
            },
            "file://localhost/etc/node/": {
                "href": "file:///etc/node/",
                "origin": "null",
                "protocol": "file:",
                "username": "",
                "password": "",
                "host": "",
                "hostname": "",
                "port": "",
                "pathname": "/etc/node/",
                "search": "",
                "hash": ""
            },
            "file://foo/etc/node/": {
                "href": "file://foo/etc/node/",
                "origin": "null",
                "protocol": "file:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/etc/node/",
                "search": "",
                "hash": ""
            },
            "http:/baz/../foo/bar": {
                "href": "http://baz/foo/bar",
                "origin": "http://baz",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "baz",
                "hostname": "baz",
                "port": "",
                "pathname": "/foo/bar",
                "search": "",
                "hash": ""
            },
            "http://user:pass@example.com:8000/foo/bar?baz=quux#frag": {
                "href": "http://user:pass@example.com:8000/foo/bar?baz=quux#frag",
                "origin": "http://example.com:8000",
                "protocol": "http:",
                "username": "user",
                "password": "pass",
                "host": "example.com:8000",
                "hostname": "example.com",
                "port": "8000",
                "pathname": "/foo/bar",
                "search": "?baz=quux",
                "hash": "#frag"
            },
            "http:/foo/bar?baz=quux#frag": {
                "href": "http://foo/bar?baz=quux#frag",
                "origin": "http://foo",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/bar",
                "search": "?baz=quux",
                "hash": "#frag"
            },
            "mailto:foo@bar.com?subject=hello": {
                "href": "mailto:foo@bar.com?subject=hello",
                "origin": "null",
                "protocol": "mailto:",
                "username": "foo",
                "password": "",
                "host": "bar.com",
                "hostname": "bar.com",
                "port": "",
                "pathname": "",
                "search": "?subject=hello",
                "hash": ""
            },
            "javascript:alert('hello');": {
                "href": "javascript:alert('hello');",
                "origin": "null",
                "protocol": "javascript:",
                "username": "",
                "password": "",
                "host": "",
                "hostname": "",
                "port": "",
                "pathname": "alert('hello');",
                "search": "",
                "hash": ""
            },
            "xmpp:isaacschlueter@jabber.org": {
                "href": "xmpp:isaacschlueter@jabber.org",
                "origin": "null",
                "protocol": "xmpp:",
                "username": "isaacschlueter",
                "password": "",
                "host": "jabber.org",
                "hostname": "jabber.org",
                "port": "",
                "pathname": "",
                "search": "",
                "hash": ""
            },
            "http://atpass:foo%40bar@127.0.0.1:8080/path?search=foo#bar": {
                "href": "http://atpass:foo%40bar@127.0.0.1:8080/path?search=foo#bar",
                "origin": "http://127.0.0.1:8080",
                "protocol": "http:",
                "username": "atpass",
                "password": "foo@bar",
                "host": "127.0.0.1:8080",
                "hostname": "127.0.0.1",
                "port": "8080",
                "pathname": "/path",
                "search": "?search=foo",
                "hash": "#bar"
            },
            "svn+ssh://foo/bar": {
                "href": "svn+ssh://foo/bar",
                "origin": "null",
                "protocol": "svn+ssh:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/bar",
                "search": "",
                "hash": ""
            },
            "dash-test://foo/bar": {
                "href": "dash-test://foo/bar",
                "origin": "null",
                "protocol": "dash-test:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/bar",
                "search": "",
                "hash": ""
            },
            "dash-test:foo/bar": {
                "href": "dash-test:foo/bar",
                "origin": "null",
                "protocol": "dash-test:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/bar",
                "search": "",
                "hash": ""
            },
            "dot.test://foo/bar": {
                "href": "dot.test://foo/bar",
                "origin": "null",
                "protocol": "dot.test:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/bar",
                "search": "",
                "hash": ""
            },
            "dot.test:foo/bar": {
                "href": "dot.test:foo/bar",
                "origin": "null",
                "protocol": "dot.test:",
                "username": "",
                "password": "",
                "host": "foo",
                "hostname": "foo",
                "port": "",
                "pathname": "/bar",
                "search": "",
                "hash": ""
            },
            "http://www.日本語.com/": {
                "href": "http://www.xn--wgv71a119e.com/",
                "origin": "http://www.xn--wgv71a119e.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "www.xn--wgv71a119e.com",
                "hostname": "www.xn--wgv71a119e.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://example.Bücher.com/": {
                "href": "http://example.xn--bcher-kva.com/",
                "origin": "http://example.xn--bcher-kva.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "example.xn--bcher-kva.com",
                "hostname": "example.xn--bcher-kva.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://www.Äffchen.com/": {
                "href": "http://www.xn--ffchen-9ta.com/",
                "origin": "http://www.xn--ffchen-9ta.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "www.xn--ffchen-9ta.com",
                "hostname": "www.xn--ffchen-9ta.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://www.Äffchen.cOm;A/b/c?d=e#f g<h>i": {
                "href": "http://www.xn--ffchen-9ta.com;a/b/c?d=e#f%20g%3Ch%3Ei",
                "origin": "http://www.xn--ffchen-9ta.com;a",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "www.xn--ffchen-9ta.com;a",
                "hostname": "www.xn--ffchen-9ta.com;a",
                "port": "",
                "pathname": "/b/c",
                "search": "?d=e",
                "hash": "#f%20g%3Ch%3Ei"
            },
            "http://SÉLIER.COM/": {
                "href": "http://xn--slier-bsa.com/",
                "origin": "http://xn--slier-bsa.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "xn--slier-bsa.com",
                "hostname": "xn--slier-bsa.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://ليهمابتكلموشعربي؟.ي؟/": {
                "href": "http://xn--egbpdaj6bu4bxfgehfvwxn.xn--egb9f/",
                "origin": "http://xn--egbpdaj6bu4bxfgehfvwxn.xn--egb9f",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "xn--egbpdaj6bu4bxfgehfvwxn.xn--egb9f",
                "hostname": "xn--egbpdaj6bu4bxfgehfvwxn.xn--egb9f",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://➡.ws/➡": {
                "href": "http://xn--hgi.ws/%E2%9E%A1",
                "origin": "http://xn--hgi.ws",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "xn--hgi.ws",
                "hostname": "xn--hgi.ws",
                "port": "",
                "pathname": "/%E2%9E%A1",
                "search": "",
                "hash": ""
            },
            "http://bucket_name.s3.amazonaws.com/image.jpg": {
                "href": "http://bucket_name.s3.amazonaws.com/image.jpg",
                "origin": "http://bucket_name.s3.amazonaws.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "bucket_name.s3.amazonaws.com",
                "hostname": "bucket_name.s3.amazonaws.com",
                "port": "",
                "pathname": "/image.jpg",
                "search": "",
                "hash": ""
            },
            "git+http://github.com/joyent/node.git": {
                "href": "git+http://github.com/joyent/node.git",
                "origin": "null",
                "protocol": "git+http:",
                "username": "",
                "password": "",
                "host": "github.com",
                "hostname": "github.com",
                "port": "",
                "pathname": "/joyent/node.git",
                "search": "",
                "hash": ""
            },
            "coap://[FEDC:BA98:7654:3210:FEDC:BA98:7654:3210]": {
                "href": "coap://[fedc:ba98:7654:3210:fedc:ba98:7654:3210]",
                "origin": "null",
                "protocol": "coap:",
                "username": "",
                "password": "",
                "host": "[fedc:ba98:7654:3210:fedc:ba98:7654:3210]",
                "hostname": "[fedc:ba98:7654:3210:fedc:ba98:7654:3210]",
                "port": "",
                "pathname": "",
                "search": "",
                "hash": ""
            },
            "coap://[1080:0:0:0:8:800:200C:417A]:61616/": {
                "href": "coap://[1080::8:800:200c:417a]:61616/",
                "origin": "null",
                "protocol": "coap:",
                "username": "",
                "password": "",
                "host": "[1080::8:800:200c:417a]:61616",
                "hostname": "[1080::8:800:200c:417a]",
                "port": "61616",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://user:password@[3ffe:2a00:100:7031::1]:8080": {
                "href": "http://user:password@[3ffe:2a00:100:7031::1]:8080/",
                "origin": "http://[3ffe:2a00:100:7031::1]:8080",
                "protocol": "http:",
                "username": "user",
                "password": "password",
                "host": "[3ffe:2a00:100:7031::1]:8080",
                "hostname": "[3ffe:2a00:100:7031::1]",
                "port": "8080",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "coap://u:p@[::192.9.5.5]:61616/.well-known/r?n=Temperature": {
                "href": "coap://u:p@[::c009:505]:61616/.well-known/r?n=Temperature",
                "origin": "null",
                "protocol": "coap:",
                "username": "u",
                "password": "p",
                "host": "[::c009:505]:61616",
                "hostname": "[::c009:505]",
                "port": "61616",
                "pathname": "/.well-known/r",
                "search": "?n=Temperature",
                "hash": ""
            },
            "http://example.com:": {
                "href": "http://example.com/",
                "origin": "http://example.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "example.com",
                "hostname": "example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://example.com:/a/b.html": {
                "href": "http://example.com/a/b.html",
                "origin": "http://example.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "example.com",
                "hostname": "example.com",
                "port": "",
                "pathname": "/a/b.html",
                "search": "",
                "hash": ""
            },
            "http://example.com:?a=b": {
                "href": "http://example.com/?a=b",
                "origin": "http://example.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "example.com",
                "hostname": "example.com",
                "port": "",
                "pathname": "/",
                "search": "?a=b",
                "hash": ""
            },
            "http://example.com:#abc": {
                "href": "http://example.com/#abc",
                "origin": "http://example.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "example.com",
                "hostname": "example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": "#abc"
            },
            "http://[fe80::1]:/a/b?a=b#abc": {
                "href": "http://[fe80::1]/a/b?a=b#abc",
                "origin": "http://[fe80::1]",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "[fe80::1]",
                "hostname": "[fe80::1]",
                "port": "",
                "pathname": "/a/b",
                "search": "?a=b",
                "hash": "#abc"
            },
            "http://-lovemonsterz.tumblr.com/rss": {
                "href": "http://-lovemonsterz.tumblr.com/rss",
                "origin": "http://-lovemonsterz.tumblr.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "-lovemonsterz.tumblr.com",
                "hostname": "-lovemonsterz.tumblr.com",
                "port": "",
                "pathname": "/rss",
                "search": "",
                "hash": ""
            },
            "http://-lovemonsterz.tumblr.com:80/rss": {
                "href": "http://-lovemonsterz.tumblr.com/rss",
                "origin": "http://-lovemonsterz.tumblr.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "-lovemonsterz.tumblr.com",
                "hostname": "-lovemonsterz.tumblr.com",
                "port": "",
                "pathname": "/rss",
                "search": "",
                "hash": ""
            },
            "http://user:pass@-lovemonsterz.tumblr.com/rss": {
                "href": "http://user:pass@-lovemonsterz.tumblr.com/rss",
                "origin": "http://-lovemonsterz.tumblr.com",
                "protocol": "http:",
                "username": "user",
                "password": "pass",
                "host": "-lovemonsterz.tumblr.com",
                "hostname": "-lovemonsterz.tumblr.com",
                "port": "",
                "pathname": "/rss",
                "search": "",
                "hash": ""
            },
            "http://user:pass@-lovemonsterz.tumblr.com:80/rss": {
                "href": "http://user:pass@-lovemonsterz.tumblr.com/rss",
                "origin": "http://-lovemonsterz.tumblr.com",
                "protocol": "http:",
                "username": "user",
                "password": "pass",
                "host": "-lovemonsterz.tumblr.com",
                "hostname": "-lovemonsterz.tumblr.com",
                "port": "",
                "pathname": "/rss",
                "search": "",
                "hash": ""
            },
            "http://_jabber._tcp.google.com/test": {
                "href": "http://_jabber._tcp.google.com/test",
                "origin": "http://_jabber._tcp.google.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "_jabber._tcp.google.com",
                "hostname": "_jabber._tcp.google.com",
                "port": "",
                "pathname": "/test",
                "search": "",
                "hash": ""
            },
            "http://user:pass@_jabber._tcp.google.com/test": {
                "href": "http://user:pass@_jabber._tcp.google.com/test",
                "origin": "http://_jabber._tcp.google.com",
                "protocol": "http:",
                "username": "user",
                "password": "pass",
                "host": "_jabber._tcp.google.com",
                "hostname": "_jabber._tcp.google.com",
                "port": "",
                "pathname": "/test",
                "search": "",
                "hash": ""
            },
            "http://_jabber._tcp.google.com:80/test": {
                "href": "http://_jabber._tcp.google.com/test",
                "origin": "http://_jabber._tcp.google.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "_jabber._tcp.google.com",
                "hostname": "_jabber._tcp.google.com",
                "port": "",
                "pathname": "/test",
                "search": "",
                "hash": ""
            },
            "http://user:pass@_jabber._tcp.google.com:80/test": {
                "href": "http://user:pass@_jabber._tcp.google.com/test",
                "origin": "http://_jabber._tcp.google.com",
                "protocol": "http:",
                "username": "user",
                "password": "pass",
                "host": "_jabber._tcp.google.com",
                "hostname": "_jabber._tcp.google.com",
                "port": "",
                "pathname": "/test",
                "search": "",
                "hash": ""
            },
            "http://x:1/' <>\"`/{}|\\^~`/": {
                "href": "http://x:1/'%20%3C%3E%22%60/%7B%7D|/%5E~%60/",
                "origin": "http://x:1",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "x:1",
                "hostname": "x",
                "port": "1",
                "pathname": "/'%20%3C%3E%22%60/%7B%7D|/%5E~%60/",
                "search": "",
                "hash": ""
            },
            "http://a@b@c/": {
                "href": "http://a%40b@c/",
                "origin": "http://c",
                "protocol": "http:",
                "username": "a@b",
                "password": "",
                "host": "c",
                "hostname": "c",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "http://a@b?@c": {
                "href": "http://a@b/?@c",
                "origin": "http://b",
                "protocol": "http:",
                "username": "a",
                "password": "",
                "host": "b",
                "hostname": "b",
                "port": "",
                "pathname": "/",
                "search": "?@c",
                "hash": ""
            },
            "http://a.b/\tbc\ndr\ref g\"hq'j<kl>?mn\\op^q=r`99{st|uv}wz": {
                "href": "http://a.b/bcdref%20g%22hq'j%3Ckl%3E?mn\\op^q=r`99{st|uv}wz",
                "origin": "http://a.b",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "a.b",
                "hostname": "a.b",
                "port": "",
                "pathname": "/bcdref%20g%22hq'j%3Ckl%3E",
                "search": "?mn\\op^q=r`99{st|uv}wz",
                "hash": ""
            },
            "http://a\r\" \t\n<'b:b@c\r\nd/e?f": {
                "href": "http://a%22%20%3C'b:b@cd/e?f",
                "origin": "http://cd",
                "protocol": "http:",
                "username": `a\" <'b`,
                "password": "b",
                "host": "cd",
                "hostname": "cd",
                "port": "",
                "pathname": "/e",
                "search": "?f",
                "hash": ""
            },
            "https://*": {
                "href": "https://*/",
                "origin": "https://*",
                "protocol": "https:",
                "username": "",
                "password": "",
                "host": "*",
                "hostname": "*",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "ws://www.example.com": {
                "href": "ws://www.example.com/",
                "origin": "ws://www.example.com",
                "protocol": "ws:",
                "username": "",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "wss://www.example.com": {
                "href": "wss://www.example.com/",
                "origin": "wss://www.example.com",
                "protocol": "wss:",
                "username": "",
                "password": "",
                "host": "www.example.com",
                "hostname": "www.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "\bhttp://example.com/\b": {
                "href": "http://example.com/",
                "origin": "http://example.com",
                "protocol": "http:",
                "username": "",
                "password": "",
                "host": "example.com",
                "hostname": "example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "https://evil.com$.example.com": {
                "href": "https://evil.com$.example.com/",
                "origin": "https://evil.com$.example.com",
                "protocol": "https:",
                "username": "",
                "password": "",
                "host": "evil.com$.example.com",
                "hostname": "evil.com$.example.com",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            },
            "x://0.0,1.1/": {
                "href": "x://0.0,1.1/",
                "origin": "null",
                "protocol": "x:",
                "username": "",
                "password": "",
                "host": "0.0,1.1",
                "hostname": "0.0,1.1",
                "port": "",
                "pathname": "/",
                "search": "",
                "hash": ""
            }
        };

        for (const u in parseTests) {
            let actual = url.parse(u);
            const spaced = url.parse(`     \t  ${u}\n\t`);

            for (const key in parseTests[u]) {
                assert.strictEqual(actual[key], parseTests[u][key]);
                assert.strictEqual(spaced[key], parseTests[u][key]);
            }
        }
    });

    it("resolve", () => {
        const relativeTests = [
            ['/foo/bar/baz', 'quux', '/foo/bar/quux'],
            ['/foo/bar/baz', 'quux/asdf', '/foo/bar/quux/asdf'],
            ['/foo/bar/baz', 'quux/baz', '/foo/bar/quux/baz'],
            ['/foo/bar/baz', '../quux/baz', '/foo/quux/baz'],
            ['/foo/bar/baz', '/bar', '/bar'],
            ['/foo/bar/baz/', 'quux', '/foo/bar/baz/quux'],
            ['/foo/bar/baz/', 'quux/baz', '/foo/bar/baz/quux/baz'],
            ['/foo/bar/baz', '../../../../../../../../quux/baz', '/quux/baz'],
            ['/foo/bar/baz', '../../../../../../../quux/baz', '/quux/baz'],
            ['/foo', '.', '/'],
            ['/foo/', '.', '/foo/'],
            ['/foo/', '..', '/'],
            ['/foo/bar', '.', '/foo/'],
            ['/foo/bar', '..', '/'],
            ['/foo/bar/', '.', '/foo/bar/'],
            ['/foo/bar/', '..', '/foo/'],
            ['http://example.com/b//c//d;p?q#blarg',
                'https:/p/a/t/h?s#hash2',
                'https://p/a/t/h?s#hash2'],
            ['http://example.com/b//c//d;p?q#blarg',
                'https://u:p@h.com/p/a/t/h?s#hash2',
                'https://u:p@h.com/p/a/t/h?s#hash2'],
            ['http://example.com/b//c//d;p?q#blarg',
                'https:/a/b/c/d',
                'https://a/b/c/d'],
            ['http://example.com/b//c//d;p?q#blarg',
                'http:#hash2',
                'http://example.com/b//c//d;p?q#hash2'],
            ['http://example.com/b//c//d;p?q#blarg',
                'http:/p/a/t/h?s#hash2',
                'http://example.com/p/a/t/h?s#hash2'],
            ['http://example.com/b//c//d;p?q#blarg',
                'http://u:p@h.com/p/a/t/h?s#hash2',
                'http://u:p@h.com/p/a/t/h?s#hash2'],
            ['http://example.com/b//c//d;p?q#blarg',
                'http:/a/b/c/d',
                'http://example.com/a/b/c/d'],
            ['/foo/bar/baz', '/../etc/passwd', '/etc/passwd'],
            ['http://localhost', 'file:///Users/foo', 'file:///Users/foo'],
            ['http://localhost', 'file://foo/Users', 'file://foo/Users'],
            ['https://registry.npmjs.org', '@foo/bar', 'https://registry.npmjs.org/@foo/bar'],
        ];
        for (let i = 0; i < relativeTests.length; i++) {
            const relativeTest = relativeTests[i];

            const a = url.resolve(relativeTest[0], relativeTest[1]);
            const e = relativeTest[2];
            assert.strictEqual(a, e);
        }
    });

    it("property", () => {
        const url_ = new url.URL('http://user:pass@foo.bar.com:21/aaa/zzz?l=24#test');
        const oldParams = url_.searchParams;

        // `href` is writable (not readonly) and is stringifier
        assert.strictEqual(url_.toString(), url_.href);
        url_.href = 'http://user:pass@foo.bar.com:21/aaa/zzz?l=25#test';
        assert.strictEqual(url_.href,
            'http://user:pass@foo.bar.com:21/aaa/zzz?l=25#test');
        assert.strictEqual(url_.toString(), url_.href);
        // Return true because it's configurable, but because the properties
        // are defined on the prototype per the spec, the deletion has no effect
        assert.strictEqual((delete url_.href), true);
        assert.strictEqual(url_.href,
            'http://user:pass@foo.bar.com:21/aaa/zzz?l=25#test');
        // assert.strictEqual(url_.searchParams, oldParams);  // [SameObject]

        // searchParams is readonly. Under strict mode setting a
        // non-writable property should throw.
        // Note: this error message is subject to change in V8 updates
        assert.doesNotThrow(() => {
            url_.origin = 'http://foo.bar.com:22';
        });
        assert.ok(url_.origin === 'http://foo.bar.com:21' || url_.origin === 'http://foo.bar.com:22');
        assert.match(url_.toString(),
            /^http:\/\/user:pass@foo\.bar\.com:(21|22)\/aaa\/zzz\?l=25#test$/);
        assert.strictEqual((delete url_.origin), true);
        assert.ok(url_.origin === 'http://foo.bar.com:21' || url_.origin === 'http://foo.bar.com:22');

        // The following properties should be writable (not readonly)
        url_.protocol = 'https:';
        assert.strictEqual(url_.protocol, 'https:');
        assert.strictEqual(url_.toString(),
            'https://user:pass@foo.bar.com:21/aaa/zzz?l=25#test');
        assert.strictEqual((delete url_.protocol), true);
        assert.strictEqual(url_.protocol, 'https:');

        url_.username = 'user2';
        assert.strictEqual(url_.username, 'user2');
        assert.strictEqual(url_.toString(),
            'https://user2:pass@foo.bar.com:21/aaa/zzz?l=25#test');
        assert.strictEqual((delete url_.username), true);
        assert.strictEqual(url_.username, 'user2');

        url_.password = 'pass2';
        assert.strictEqual(url_.password, 'pass2');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.com:21/aaa/zzz?l=25#test');
        assert.strictEqual((delete url_.password), true);
        assert.strictEqual(url_.password, 'pass2');

        url_.host = 'foo.bar.net:22';
        assert.strictEqual(url_.host, 'foo.bar.net:22');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.net:22/aaa/zzz?l=25#test');
        assert.strictEqual((delete url_.host), true);
        assert.strictEqual(url_.host, 'foo.bar.net:22');

        url_.hostname = 'foo.bar.org';
        assert.strictEqual(url_.hostname, 'foo.bar.org');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.org:22/aaa/zzz?l=25#test');
        assert.strictEqual((delete url_.hostname), true);
        assert.strictEqual(url_.hostname, 'foo.bar.org');

        url_.port = '23';
        assert.strictEqual(url_.port, '23');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.org:23/aaa/zzz?l=25#test');
        assert.strictEqual((delete url_.port), true);
        assert.strictEqual(url_.port, '23');

        url_.pathname = '/aaa/bbb';
        assert.strictEqual(url_.pathname, '/aaa/bbb');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.org:23/aaa/bbb?l=25#test');
        assert.strictEqual((delete url_.pathname), true);
        assert.strictEqual(url_.pathname, '/aaa/bbb');

        url_.search = '?k=99';
        assert.strictEqual(url_.search, '?k=99');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.org:23/aaa/bbb?k=99#test');
        assert.strictEqual((delete url_.search), true);
        assert.strictEqual(url_.search, '?k=99');

        url_.hash = '#abcd';
        assert.strictEqual(url_.hash, '#abcd');
        assert.strictEqual(url_.toString(),
            'https://user2:pass2@foo.bar.org:23/aaa/bbb?k=99#abcd');
        assert.strictEqual((delete url_.hash), true);
        assert.strictEqual(url_.hash, '#abcd');

        // searchParams is readonly. Under strict mode setting a
        // non-writable property should throw.
        // Note: this error message is subject to change in V8 updates
        assert.doesNotThrow(() => {
            url_.searchParams = '?k=88';
        });
        // assert.strictEqual(url_.searchParams, oldParams);
        assert.match(url_.toString(),
            /^https:\/\/user2:pass2@foo\.bar\.org:23\/aaa\/bbb\?k=(99|88)#abcd$/);
        assert.strictEqual((delete url_.searchParams), true);
        // assert.strictEqual(url_.searchParams, oldParams);

        // Test special origins
        [
            {
                expected: 'https://whatwg.org',
                url: 'blob:https://whatwg.org/d0360e2f-caee-469f-9a2f-87d5b0456f6f'
            },
            { expected: 'ftp://example.org', url: 'ftp://example.org/foo' },
            { expected: 'http://example.org', url: 'http://example.org/foo' },
            { expected: 'https://example.org', url: 'https://example.org/foo' },
            { expected: 'ws://example.org', url: 'ws://example.org/foo' },
            { expected: 'wss://example.org', url: 'wss://example.org/foo' },
            { expected: 'null', url: 'gopher://gopher.quux.org/1/' },
            { expected: 'null', url: 'file:///tmp/mock/path' },
            { expected: 'null', url: 'npm://nodejs/rules' },
        ].forEach((test) => {
            assert.strictEqual(new url.URL(test.url).origin, test.expected);
        });
    });

    it('override hostname', () => {
        const url = new (class extends URL { get hostname() { return 'bar.com'; } })('http://foo.com/');
        assert.strictEqual(url.href, 'http://foo.com/');
        assert.strictEqual(url.toString(), 'http://foo.com/');
        // assert.strictEqual(url.toJSON(), 'http://foo.com/');
        assert.strictEqual(url.hash, '');
        assert.strictEqual(url.host, 'foo.com');
        assert.strictEqual(url.hostname, 'bar.com');
        assert.strictEqual(url.origin, 'http://foo.com');
        assert.strictEqual(url.password, '');
        assert.strictEqual(url.protocol, 'http:');
        assert.strictEqual(url.username, '');
        assert.strictEqual(url.search, '');
        // assert.strictEqual(url.searchParams.toString(), '');
    });

    it('format error when both host&port', () => {
        [
            {
                "href": "http://foo1.com:8100/test",
                "protocol": "http:",
                "slashes": true,
                "host": "foo1.com:8100",
                "hostname": "foo.com",
                "port": "8100",
                "pathname": "/test"
            },
            {
                "href": "mysql:foo1.com:8100/test",
                "protocol": "mysql:",
                "slashes": false,
                "host": "foo1.com:8100",
                "hostname": "foo.com",
                "port": "8100",
                "pathname": "/test"
            },
            {
                "href": "mysql:/test",
                "protocol": "mysql:",
                "slashes": false,
                "port": "8100",
                "pathname": "/test"
            }
        ].forEach((test) => {
            const u = url.format(test);
            assert.equal(u, test.href);
        });
    });

    it('format error when empty object in query', () => {
        const u = url.format({
            "protocol": "mysql:",
            "host": "foo1.com:8100",
            "pathname": "/test",
            "query": {}
        });

        assert.equal(u, "mysql:foo1.com:8100/test");
    });

    it('non string value in query', () => {
        const u = url.format({
            "protocol": "mysql:",
            "host": "foo1.com:8100",
            "pathname": "/test",
            "query": {
                "foo": 1
            }
        });

        assert.equal(u, "mysql:foo1.com:8100/test?foo=1");
    });

    it('format error when proctol with //', () => {
        const u = url.format({
            "protocol": "http://",
            "slashes": true,
            "host": "foo1.com:8100",
            "pathname": "/test"
        });

        assert.equal(u, "http://foo1.com:8100/test");
    });

    it("format sqlite when empty hostname and no slashes prefix in pathname", () => {
        const u = url.format({
            "protocol": "sqlite:",
            "slashes": false,
            "pathname": "test.db"
        });

        assert.equal(u, "sqlite:test.db");
    });
});
