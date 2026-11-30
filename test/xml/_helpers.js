(function (root) {
    'use strict';

    var isBrowser = typeof window !== 'undefined';
    var describe, it, assert, child_process, xml;

    if (!isBrowser) {
        var test = require('test');
        describe = test.describe;
        it = test.it;
        assert = test.assert;
        child_process = require('child_process');
        xml = require('xml');
    } else {
        describe = root.describe;
        it = root.it;
        assert = root.assert;
    }

    function runFibjsEval(code, options) {
        return child_process.execFileSync(process.execPath, ['-e', code], {
            encoding: 'utf8',
            ...options
        }).trim();
    }

    function newDoc() {
        if (isBrowser)
            return document.implementation.createDocument(null, null, null);
        return new xml.Document();
    }

    function newHtmlDoc() {
        if (isBrowser)
            return document.implementation.createHTMLDocument();
        return new xml.Document("text/html");
    }

    var serialize = (node) => {
        return new XMLSerializer().serializeToString(node);
    };

    var parseHtml = (txt) => {
        const parser = new DOMParser();
        return parser.parseFromString(txt, "text/html");
    };

    var parse = (txt) => {
        const parser = new DOMParser();
        return parser.parseFromString(txt, "text/xml");
    };

    // fibjs bounds the depth and the node count of a parse by default (see the
    // options of xml.parse); the deep-document tests below raise the limits
    // explicitly, which is what a caller with a known-deep document has to do.
    // Browsers have neither the limits nor the native stack they protect.
    var parseDeep = (txt, depth) => {
        const parser = new DOMParser();
        return parser.parseFromString(txt, "text/xml", { maxElementDepth: depth, maxNodeCount: depth * 4 });
    };

    // fibjs reports its own error codes (number), the DOM throws a DOMException
    // whose name identifies the same failure; each side asserts what it throws
    function assertDOMError(fn, domName, fibjsError) {
        if (!isBrowser) {
            assert.throws(fn, fibjsError);
            return;
        }

        // err.name of a DOMException is a prototype getter, compare it directly
        var err = null;
        try {
            fn();
        } catch (e) {
            err = e;
        }

        assert.ok(err, 'expected ' + domName + ' to be thrown');
        assert.equal(err.name, domName);
    }

    // Helper function for testing CharacterData interface
    function test_CharacterData(fn) {
        describe('CharacterData', () => {
            it("data", () => {
                var xdoc = newDoc();
                var e = xdoc[fn]("aaa");
                assert.equal(e.data, 'aaa');
                e.data = 'aaaaa';
                assert.equal(e.data, 'aaaaa');
                assert.equal(e.length, 5);

                e.appendData('bbb');
                assert.equal(e.data, 'aaaaabbb');
            });

            it("substringData", () => {
                var xdoc = newDoc();
                var e = xdoc[fn]("aaaaabbb");

                assert.equal(e.substringData(3, 4), 'aabb');
                assert.equal(e.substringData(3, 10), 'aabbb');
                assert.equal(e.substringData(8, 10), '');
                assertDOMError(() => {
                    e.substringData(10, 0);
                }, 'IndexSizeError', { name: 'RangeError', number: 20012 });
            });

            it("insertData", () => {
                var xdoc = newDoc();
                var e = xdoc[fn]("aaaaabbb");

                e.insertData(3, "ccc");
                assert.equal(e.data, 'aaacccaabbb');

                e.insertData(11, "ddd");
                assert.equal(e.data, 'aaacccaabbbddd');

                assertDOMError(() => {
                    e.insertData(17, "ddd");
                }, 'IndexSizeError', { name: 'RangeError', number: 20012 });
            });

            it("deleteData", () => {
                var xdoc = newDoc();
                var e = xdoc[fn]("aaaaabbb");

                e.deleteData(3, 3);
                assert.equal(e.data, 'aaabb');

                e.deleteData(3, 10);
                assert.equal(e.data, 'aaa');

                assertDOMError(() => {
                    e.deleteData(4, 1);
                }, 'IndexSizeError', { name: 'RangeError', number: 20012 });
            });

            it("replaceData", () => {
                var xdoc = newDoc();
                var e = xdoc[fn]("aaaaabbb");

                e.replaceData(3, 3, 'ccc');
                assert.equal(e.data, 'aaacccbb');

                e.replaceData(3, 3, '');
                assert.equal(e.data, 'aaabb');

                assertDOMError(() => {
                    e.replaceData(7, 1);
                }, 'TypeError', { name: 'TypeError', number: 20002 });
            });
        });
    }

    // Helper function for testing child node rules
    function test_Child(xdoc, e, s) {
        function test(e1, v) {
            if (v) {
                assert.equal(e.appendChild(e1), e1);
                assert.equal(e1.parentNode, e);
                assert.equal(e.lastChild, e1);
            } else {
                assertDOMError(() => {
                    e.appendChild(e1)
                }, 'HierarchyRequestError', { name: 'TypeError', number: 20004 });
            }
        }

        test(xdoc.createElement("bbb"), s[1]);
        test(xdoc.createTextNode("bbb"), s[3]);
        test(xdoc.createCDATASection("bbb"), s[4]);
        test(xdoc.createProcessingInstruction("aaa", "bbb"), s[7]);
        test(xdoc.createComment("bbb"), s[8]);
        test(xdoc, s[9]);
    }

    var api = {
        isBrowser, describe, it, assert, child_process, xml,
        runFibjsEval, newDoc, newHtmlDoc, serialize, parseHtml, parse,
        parseDeep, assertDOMError, test_CharacterData, test_Child
    };

    if (!isBrowser) {
        module.exports = api;
    } else {
        for (var key in api) {
            if (key !== 'describe' && key !== 'it' && key !== 'assert')
                root[key] = api[key];
        }
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
