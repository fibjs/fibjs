var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

var tmp = require('../_helpers/tmp');

describe("file handler", () => {
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("file handler", () => {
        var baseFolder = __dirname;
        var hfHandler = new http.fileHandler(baseFolder);
        var url = base_port + 'test.html';
        var filePath = path.join(baseFolder, url);

        function hfh_test(url, headers) {
            var req = new http.Request();
            req.value = url;
            if (headers)
                req.appendHeader(headers);
            hfHandler.invoke(req);
            return req.response;
        }

        function clean() {
            try {
                fs.unlink(filePath);
            } catch (e) { };
            try {
                fs.unlink(filePath + '.gz');
            } catch (e) { };
        }

        beforeEach(clean);
        after(clean);

        it("isRouting", () => {
            assert.isTrue(hfHandler.isRouting());
        });

        it("file not found", () => {
            var rep = hfh_test(url);
            assert.equal(404, rep.statusCode);
            rep.clear();
        });

        it("normal", () => {
            fs.writeFile(filePath, 'test html file');

            var rep = hfh_test(url);
            assert.equal(200, rep.statusCode);
            assert.equal(14, rep.length);

            var a = new Date(rep.firstHeader('Last-Modified'));
            var b = fs.stat(filePath).mtime;

            a = JSON.stringify(a).split('.')[0];
            b = JSON.stringify(b).split('.')[0];

            assert.equal(a, b);
        });

        it("not modified", () => {
            fs.writeFile(filePath, 'test html file');
            var rep = hfh_test(url);
            var rep1 = hfh_test(url, {
                'If-Modified-Since': rep.firstHeader('Last-Modified')
            });
            assert.equal(304, rep1.statusCode);
            rep1.clear();
            rep.clear();
        });

        it("changed", () => {
            fs.writeFile(filePath, 'test html file');
            var rep = hfh_test(url, {
                'If-Modified-Since': new Date('1998-04-14 12:12:12')
            });
            assert.equal(200, rep.statusCode);
            assert.equal(14, rep.length);
            assert.equal('text/html', rep.firstHeader('Content-Type'));
            rep.clear();
        });

        it("not modified when If-Modified-Since drops sub-second precision", () => {
            // Last-Modified is emitted in whole seconds while the on-disk mtime
            // keeps milliseconds, so a client reflecting Last-Modified back must
            // still be answered with 304.
            fs.writeFile(filePath, 'test html file');
            var mtime = fs.stat(filePath).mtime;
            var truncated = new Date(Math.floor(mtime.getTime() / 1000) * 1000);

            var rep = hfh_test(url, {
                'If-Modified-Since': truncated.toGMTString()
            });
            assert.equal(304, rep.statusCode);
            rep.clear();

            // Also 304 when the mtime has a non-zero millisecond part and the
            // client sends the whole-second form of it.
            fs.utimes(filePath, new Date(mtime.getTime()), new Date(mtime.getTime()));
            var rep2 = hfh_test(url, {
                'If-Modified-Since': truncated.toGMTString()
            });
            assert.equal(304, rep2.statusCode);
            rep2.clear();
        });

        it("not modified when If-Modified-Since is in the future", () => {
            // RFC 9110 13.1.3: a date later than the current modification time
            // means the representation has not been modified.
            fs.writeFile(filePath, 'test html file');
            var rep = hfh_test(url, {
                'If-Modified-Since': new Date(Date.now() + 86400000).toGMTString()
            });
            assert.equal(304, rep.statusCode);
            rep.clear();
        });

        it("index.html", () => {
            var rep = hfh_test("/");
            assert.equal(200, rep.statusCode);
            assert.equal('text/html', rep.firstHeader('Content-Type'));
            assert.equal("this is index.html", rep.text());
        });

        it("empty value", () => {
            var rep = hfh_test("");
            assert.equal(200, rep.statusCode);
            assert.equal('text/html', rep.firstHeader('Content-Type'));
            assert.equal("this is index.html", rep.text());
        });

        it("bad request", () => {
            var rep = hfh_test("/%25");
            assert.equal(400, rep.statusCode);
        });

        it("is file", () => {
            var hfHandler = new http.fileHandler(__filename);

            var req = new http.Request();
            req.value = "/any_url";
            hfHandler.invoke(req);
            assert.equal(req.response.text(), fs.readFile(__filename).toString());
        });

        it("autoindex", () => {
            var rep = hfh_test("http_autoindex/");
            assert.equal(404, rep.statusCode);

            hfHandler = new http.fileHandler(baseFolder, true);

            var re = /<a href=\"t.*\">/g;
            var rep = hfh_test("http_autoindex/");
            assert.equal(200, rep.statusCode);
            assert.equal('text/html', rep.firstHeader('Content-Type'));
            var data = rep.text();
            assert.deepEqual(re[Symbol.match](data), [
                "<a href=\"t.txt\">",
                "<a href=\"test.txt\">",
                "<a href=\"test_dir/\">"
            ]);
        });

        it("dir 404", () => {
            var rep = hfh_test("not_exists/");
            assert.equal(404, rep.statusCode);
        });

        it("directory without trailing slash redirects", () => {
            var rep = hfh_test("http_autoindex/test_dir");
            assert.equal(301, rep.statusCode);
            assert.equal("/http_autoindex/test_dir/", rep.firstHeader('Location'));
        });

        it("autoindex escapes names and links", () => {
            // <, > and " cannot appear in a Windows file name, so the fixture
            // falls back to characters that are legal everywhere but still
            // need HTML escaping and percent-encoding.
            var win32 = process.platform === 'win32';
            var name = win32 ? "x & 'y'.txt" : '<x & "y">.txt';
            var escaped = win32
                ? 'x &amp; &#39;y&#39;.txt'
                : '&lt;x &amp; &quot;y&quot;&gt;.txt';
            var encoded = win32
                ? 'x%20%26%20%27y%27.txt'
                : '%3Cx%20%26%20%22y%22%3E.txt';
            var file = path.join(baseFolder, 'http_autoindex', name);
            fs.writeFile(file, 'x');

            try {
                var rep = hfh_test("http_autoindex/");
                var data = rep.text();
                assert.equal(false, data.indexOf(name) >= 0);
                assert.ok(data.indexOf(escaped) >= 0);
                assert.ok(data.indexOf(encoded) >= 0);
            } finally {
                try { fs.unlink(file); } catch (e) { }
            }
        });

        describe("206 Range", () => {
            const rangeDir = tmp.dir('http-range-');
            const fakePath = generateFakeMp4('fake_http_206.mp4', rangeDir).target;
            const rangeHandler = new http.fileHandler(rangeDir);
            var mp4File = fs.openFile(fakePath);
            const FIXTURE_MP4 = "http_files/range_test/fake_http_206.mp4";

            // Serve the generated mp4 from its own root: the fixture tree stays
            // read-only, and no 5 MB file is left in test/http after the run.
            function hfh_test(url, headers) {
                var generated = url === FIXTURE_MP4;
                var req = new http.Request();

                req.value = generated ? 'fake_http_206.mp4' : url;
                if (headers)
                    req.appendHeader(headers);

                (generated ? rangeHandler : hfHandler).invoke(req);
                return req.response;
            }

            after(() => {
                try { mp4File.close(); } catch (e) { }
                tmp.remove(rangeDir);
            });

            ;
            [
                "0-10",
                "0-333",
                "bytes 0-10",
            ].map(rangeStr => {
                it(`invalid Range header ${rangeStr}`, () => {
                    var rep = hfh_test("http_files/range_test/fake_http_206.mp4", {
                        "Range": rangeStr
                    });
                    assert.equal(416, rep.statusCode);
                });
            });

            it("range end past file size is clamped", () => {
                const size = Number(mp4File.size());

                [`bytes=0-${size}`, `bytes=0-${size * 2}`].forEach((range) => {
                    var rep = hfh_test("http_files/range_test/fake_http_206.mp4", {
                        "Range": range
                    });
                    assert.equal(206, rep.statusCode);
                    assert.equal(`bytes 0-${size - 1}/${size}`, rep.firstHeader('Content-Range'));
                    rep.clear();
                });
            });

            it("range start at file size is unsatisfiable", () => {
                const size = Number(mp4File.size());
                var rep = hfh_test("http_files/range_test/fake_http_206.mp4", {
                    "Range": `bytes=${size}-`
                });
                assert.equal(416, rep.statusCode);
                assert.equal(`bytes */${size}`, rep.firstHeader('Content-Range'));
            });

            it("invalid byte-range specs are rejected", () => {
                ['bytes=abc-def', 'bytes=-0', 'bytes=10-2'].forEach((range) => {
                    var rep = hfh_test("http_files/range_test/fake_http_206.mp4", {
                        "Range": range
                    });
                    assert.equal(416, rep.statusCode);
                    assert.equal(`bytes */${Number(mp4File.size())}`, rep.firstHeader('Content-Range'));
                });
            });

            it("unsupported multi-range and unknown units are ignored", () => {
                ['bytes=0-1,4-5', 'items=0-1'].forEach((range) => {
                    var rep = hfh_test("http_files/range_test/fake_http_206.mp4", {
                        "Range": range
                    });
                    assert.equal(200, rep.statusCode);
                    assert.equal(null, rep.firstHeader('Content-Range'));
                    assert.equal('bytes', rep.firstHeader('Accept-Ranges'));
                    rep.clear();
                });
            });

            it("advertises ETag and Accept-Ranges", () => {
                var rep = hfh_test("http_autoindex/t.txt");
                assert.equal(200, rep.statusCode);
                assert.equal('bytes', rep.firstHeader('Accept-Ranges'));
                assert.ok(/^W\/"/.test(rep.firstHeader('ETag')));
                rep.clear();
            });

            it("answers If-None-Match with 304", () => {
                var rep = hfh_test("http_autoindex/t.txt");
                var etag = rep.firstHeader('ETag');
                rep.clear();

                var notModified = hfh_test("http_autoindex/t.txt", {
                    'If-None-Match': etag
                });
                assert.equal(304, notModified.statusCode);
                assert.equal(etag, notModified.firstHeader('ETag'));

                var changed = hfh_test("http_autoindex/t.txt", {
                    'If-None-Match': 'W/"other"'
                });
                assert.equal(200, changed.statusCode);
                changed.clear();
            });

            describe("Partial Content from mp4", () => {
                [
                    'bytes=0-0',
                    'bytes=0-10',
                    'bytes=0-',
                    'bytes=-10',
                    'bytes=-1',
                    'bytes=0-999999',
                    `bytes=0-${Number(mp4File.size()) - 1}`
                ].forEach((range) => {
                    it(`Range: ${range}`, () => {
                        var rep = hfh_test("http_files/range_test/fake_http_206.mp4", {
                            "Range": `${range}`
                        });
                        assert.equal(206, rep.statusCode);

                        var [_, bpos, epos, fsize] = rep.firstHeader('Content-Range').match(/bytes ([0-9]+)\-([0-9]+)\/([0-9]+)/);

                        bpos = BigInt(bpos);
                        epos = BigInt(epos);

                        assert.equal(fsize, Number(mp4File.size()));

                        mp4File.seek(bpos, fs.SEEK_SET);
                        var buf = mp4File.read(epos - bpos + 1n);

                        rep.body.rewind();

                        assert.equal(0, buf.compare(rep.readAll()));
                    });
                })
            });
        });

        describe("zip virtual file", () => {
            var zurl = base_port + 'test.html.zip$/test.html';

            before(() => {
                fs.writeFile(filePath, 'test html file');
                var zipfile = zip.open(filePath + '.zip', "w");
                zipfile.write(filePath, 'test.html');
                zipfile.close();
            });

            after(() => {
                try {
                    fs.unlink(filePath + '.zip');
                } catch (e) { };
            });

            it("normal", () => {
                var rep = hfh_test(zurl);
                assert.equal(200, rep.statusCode);
                assert.equal(14, rep.length);

                assert.deepEqual(rep.text(), "test html file");
            });

            it("not modified", () => {
                var rep = hfh_test(zurl);
                var rep1 = hfh_test(zurl, {
                    'If-Modified-Since': rep.firstHeader('Last-Modified')
                });
                assert.equal(304, rep1.statusCode);
                rep1.clear();
                rep.clear();
            });

            it("changed", () => {
                var rep = hfh_test(zurl, {
                    'If-Modified-Since': new Date('1998-04-14 12:12:12')
                });
                assert.equal(200, rep.statusCode);
                assert.equal(14, rep.length);
                assert.equal('text/html', rep.firstHeader('Content-Type'));
                rep.clear();
            });
        });

        describe("check path", () => {
            let testpath;

            before(() => {
                testpath = process.cwd();
                process.chdir(__dirname);
            });

            after(() => {
                process.chdir(testpath);
            });

            it("can read child path", () => {
                let str = `this is test in sub folder.`;
                let urls = [
                    '/http_autoindex/test_dir/',
                    'http_autoindex/../http_autoindex/test_dir/',
                    '/http_autoindex/test_dir/../../http_autoindex/test_dir/',
                    'http_autoindex/../http_autoindex/test_dir/../test_dir/',

                    '/http_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2f..%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2ftest_dir%2f..%2f..%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2f..%2fhttp_autoindex%2ftest_dir%2f..%2ftest_dir%2f',

                    '/./http_autoindex/./test_dir/',
                    '/./http_autoindex/.././http_autoindex/test_dir/',
                    '/./http_autoindex/test_dir/../.././http_autoindex/./test_dir/',
                    '/./http_autoindex/.././http_autoindex/test_dir/../test_dir/',

                    '//http_autoindex//test_dir//',
                    '//http_autoindex//..//http_autoindex//test_dir//',
                    '//http_autoindex/test_dir//..//..//http_autoindex/test_dir//',
                    '//http_autoindex//..//http_autoindex//test_dir//../test_dir//',
                ];

                hfHandler = new http.fileHandler(baseFolder);
                urls.forEach(url => {
                    var resp = hfh_test(url + 'test.txt');
                    assert.equal(resp.statusCode, 200);
                    assert.equal(str, resp.text());
                });

                hfHandler = new http.fileHandler("./");
                urls.forEach(url => {
                    var resp = hfh_test(url + 'test.txt');
                    assert.equal(resp.statusCode, 200);
                    assert.equal(str, resp.text());
                })
            });

            it("can't read parent of server root path", () => {
                let str = `this is test in sub folder.`;
                let urls400 = [
                    '/http_autoindex\\test_dir/',
                    'http_autoindex/../http_autoindex\\test_dir/',
                    '/http_autoindex/test_dir/../../http_autoindex\\test_dir/',
                    'http_autoindex/../http_autoindex/test_dir\\..\\test_dir/',
                    '../test/http_autoindex/../test_dir/',
                    '../test/http_autoindex/../http_autoindex/test_dir/',
                    '../test/http_autoindex/test_dir/../../http_autoindex/test_dir/',
                    '../test/http_autoindex/../http_autoindex/test_dir/../test_dir/',

                    '../../fibjs/test/http_autoindex/test_dir/',
                    '../../fibjs/test/http_autoindex/../http_autoindex/test_dir/',
                    '../../fibjs/test/http_autoindex/test_dir/../../http_autoindex/test_dir/',
                    '../../fibjs/test/http_autoindex/../http_autoindex/test_dir/../test_dir/',
                ];

                let urls404 = [
                    '/../test/http_autoindex/../test_dir/',
                    '/../test/http_autoindex/../http_autoindex/test_dir/',
                    '/../test/http_autoindex/test_dir/../../http_autoindex/test_dir/',
                    '/../test/http_autoindex/../http_autoindex/test_dir/../test_dir/',

                    '/../../fibjs/test/http_autoindex/test_dir/',
                    '/../../fibjs/test/http_autoindex/../http_autoindex/test_dir/',
                    '/../../fibjs/test/http_autoindex/test_dir/../../http_autoindex/test_dir/',
                    '/../../fibjs/test/http_autoindex/../http_autoindex/test_dir/../test_dir/',

                    '/http_autoindex%2ftest_dir%2f..%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2ftest_dir%2f..%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f..%2ftest_dir%2f',

                    '/http_autoindex%2ftest_dir%2f..%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2ftest_dir%2f..%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f',
                    '/http_autoindex%2f..%2f..%2ftest%2fhttp_autoindex%2ftest_dir%2f..%2ftest_dir%2f',
                ];

                hfHandler = new http.fileHandler(baseFolder);
                urls400.forEach(url => {
                    var resp = hfh_test(url + 'test.txt');
                    assert.equal(resp.statusCode, 400);
                    assert.equal(resp.length, 0);
                });


                urls404.forEach(url => {
                    var resp = hfh_test(url + 'test.txt');
                    assert.equal(resp.statusCode, 404);
                    assert.equal(resp.length, 0);
                });


                hfHandler = new http.fileHandler("./");
                urls400.forEach(url => {
                    var resp = hfh_test(url + 'test.txt');
                    assert.equal(resp.statusCode, 400);
                    assert.equal(resp.length, 0);
                });

                urls404.forEach(url => {
                    var resp = hfh_test(url + 'test.txt');
                    assert.equal(resp.statusCode, 404);
                    assert.equal(resp.length, 0);
                });
            });
        });

        describe("cache control", () => {
            var cacheFolder = path.join(__dirname, 'http_files/cache_control');
            var subFolder = path.join(cacheFolder, 'sub');
            var filePath = path.join(cacheFolder, 'index.html');
            var jsPath = path.join(cacheFolder, 'app.js');
            var subPath = path.join(subFolder, 'page.html');

            function cc_test(hdlr, url, headers) {
                var req = new http.Request();
                req.value = url;
                if (headers)
                    req.appendHeader(headers);
                hdlr.invoke(req);
                return req.response;
            }

            function clean() {
                [filePath, jsPath, subPath].forEach(f => {
                    try {
                        fs.unlink(f);
                    } catch (e) { };
                });
                [subFolder, cacheFolder].forEach(d => {
                    try {
                        fs.rmdir(d);
                    } catch (e) { };
                });
            }

            before(() => {
                clean();
                fs.mkdir(cacheFolder);
                fs.mkdir(subFolder);
                fs.writeFile(filePath, 'this is cache control index');
                fs.writeFile(jsPath, 'console.log(1)');
                fs.writeFile(subPath, 'sub page');
            });

            after(clean);

            it("maxAge", () => {
                var h = new http.fileHandler(cacheFolder, { maxAge: 3600 });
                var rep = cc_test(h, '/app.js');
                assert.equal(200, rep.statusCode);
                assert.equal('public, max-age=3600', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("maxAge with immutable", () => {
                var h = new http.fileHandler(cacheFolder, { maxAge: 31536000, immutable: true });
                var rep = cc_test(h, '/app.js');
                assert.equal('public, max-age=31536000, immutable', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("headers rule: html not cached", () => {
                var h = new http.fileHandler(cacheFolder, {
                    headers: { '**/*.html': { 'Cache-Control': 'no-cache' } }
                });
                var rep = cc_test(h, '/index.html');
                assert.equal('no-cache', rep.firstHeader('Cache-Control'));
                rep.clear();

                rep = cc_test(h, '/app.js');
                assert.isNull(rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("headers rule matches directory index", () => {
                var h = new http.fileHandler(cacheFolder, {
                    headers: { '**/*.html': { 'Cache-Control': 'no-cache' } }
                });
                var rep = cc_test(h, '/');
                assert.equal(200, rep.statusCode);
                assert.equal('no-cache', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("headers rule matches nested path", () => {
                var h = new http.fileHandler(cacheFolder, {
                    headers: { '**/*.html': { 'Cache-Control': 'no-cache' } }
                });
                var rep = cc_test(h, '/sub/page.html');
                assert.equal('no-cache', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("global maxAge fills when rule has no Cache-Control", () => {
                var h = new http.fileHandler(cacheFolder, {
                    maxAge: 60,
                    headers: { '**/*.html': { 'X-Custom': '1' } }
                });
                var rep = cc_test(h, '/index.html');
                assert.equal('public, max-age=60', rep.firstHeader('Cache-Control'));
                assert.equal('1', rep.firstHeader('X-Custom'));
                rep.clear();
            });

            it("first matching rule wins", () => {
                var h = new http.fileHandler(cacheFolder, {
                    headers: {
                        '**/*': { 'Cache-Control': 'max-age=1' },
                        '**/*.html': { 'Cache-Control': 'no-cache' }
                    }
                });
                var rep = cc_test(h, '/index.html');
                assert.equal('max-age=1', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("cacheControl false disables auto headers", () => {
                var h = new http.fileHandler(cacheFolder, {
                    maxAge: 3600,
                    cacheControl: false,
                    headers: { '**/*.html': { 'Cache-Control': 'no-cache' } }
                });
                var rep = cc_test(h, '/app.js');
                assert.isNull(rep.firstHeader('Cache-Control'));
                rep.clear();

                rep = cc_test(h, '/index.html');
                assert.equal('no-cache', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("304 keeps cache headers", () => {
                var h = new http.fileHandler(cacheFolder, { maxAge: 3600 });
                var stat = fs.stat(jsPath);
                var rep = cc_test(h, '/app.js', { 'If-Modified-Since': stat.mtime.toGMTString() });
                assert.equal(304, rep.statusCode);
                assert.equal('public, max-age=3600', rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("autoindex ignores headers rules", () => {
                var h = new http.fileHandler(cacheFolder, {
                    autoIndex: true,
                    headers: { '**/*': { 'Cache-Control': 'no-cache' } }
                });
                var rep = cc_test(h, '/sub/');
                assert.equal(200, rep.statusCode);
                assert.equal('text/html', rep.firstHeader('Content-Type'));
                assert.isNull(rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("404 has no cache headers", () => {
                var h = new http.fileHandler(cacheFolder, { maxAge: 3600 });
                var rep = cc_test(h, '/not_found.js');
                assert.equal(404, rep.statusCode);
                assert.isNull(rep.firstHeader('Cache-Control'));
                rep.clear();
            });

            it("legacy autoIndex signature unchanged", () => {
                var h = new http.fileHandler(cacheFolder, true);
                var rep = cc_test(h, '/sub/');
                assert.equal(200, rep.statusCode);
                rep.clear();
            });

            it("headers set via real http server", () => {
                var svr = new http.Server(0, http.fileHandler(cacheFolder, {
                    maxAge: 3600,
                    headers: { '**/*.html': { 'Cache-Control': 'no-cache' } }
                }));
                svr.start();
                try {
                    var port = svr.socket.localPort;

                    var rep = http.getSync('http://127.0.0.1:' + port + '/index.html');
                    assert.equal(200, rep.statusCode);
                    assert.equal('no-cache', rep.firstHeader('Cache-Control'));
                    rep.body.readAll();

                    rep = http.getSync('http://127.0.0.1:' + port + '/app.js');
                    assert.equal('public, max-age=3600', rep.firstHeader('Cache-Control'));
                    rep.body.readAll();
                } finally {
                    svr.stop();
                }
            });
        });

        describe("MIME type detection", () => {
            var mimeTestFolder = path.join(__dirname, 'http_files/mime');
            var mimeHandler = new http.fileHandler(mimeTestFolder);

            function test_mime_type(filename, expectedContentType) {
                var req = new http.Request();
                req.value = "/" + filename;
                mimeHandler.invoke(req);
                var resp = req.response;
                assert.equal(resp.statusCode, 200, `File ${filename} should be found`);
                assert.equal(resp.firstHeader('Content-Type'), expectedContentType,
                    `File ${filename} should have content-type ${expectedContentType}`);
                return resp;
            }

            it("JavaScript files (.js)", () => {
                var resp = test_mime_type('test.js', 'application/javascript');
                resp.clear();
            });

            it("HTML files (.html)", () => {
                var resp = test_mime_type('test.html', 'text/html');
                resp.clear();
            });

            it("CSS files (.css)", () => {
                var resp = test_mime_type('test.css', 'text/css');
                resp.clear();
            });

            it("JSON files (.json)", () => {
                var resp = test_mime_type('test.json', 'application/json');
                resp.clear();
            });

            it("Markdown files (.md)", () => {
                var resp = test_mime_type('test.md', 'text/markdown');
                resp.clear();
            });

            it("CSV files (.csv)", () => {
                var resp = test_mime_type('test.csv', 'text/csv');
                resp.clear();
            });

            it("Plain text files (.txt)", () => {
                var resp = test_mime_type('test.txt', 'text/plain');
                resp.clear();
            });

            it("XML files (.xml)", () => {
                var resp = test_mime_type('test.xml', 'application/xml');
                resp.clear();
            });
        });
    });

});
