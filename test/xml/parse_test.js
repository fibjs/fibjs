(function (root) {
    var h = (typeof module !== 'undefined' && module.exports)
        ? require('./_helpers')
        : root;

    var {
        describe, it, assert, isBrowser, child_process, xml,
        runFibjsEval, newDoc, newHtmlDoc, serialize, parseHtml, parse,
        parseDeep, assertDOMError, test_CharacterData, test_Child
    } = h;

    describe('xml', () => {

        describe('DOMParser', () => {
            it('should be a constructor', () => {
                assert.equal(typeof DOMParser, 'function');
                const parser = new DOMParser();
                assert.ok(parser instanceof DOMParser);
            });

            describe('parseFromString', () => {
                it('should parse XML with text/xml', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root><item>data</item></root>', 'text/xml');
                    assert.equal(doc.documentElement.nodeName, 'root');
                    assert.equal(doc.documentElement.firstChild.nodeName, 'item');
                    assert.equal(doc.documentElement.firstChild.textContent, 'data');
                });

                it('should parse XML with application/xml', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root attr="value"/>', 'application/xml');
                    assert.equal(doc.documentElement.nodeName, 'root');
                    assert.equal(doc.documentElement.getAttribute('attr'), 'value');
                });

                it('should parse XML with application/xhtml+xml', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<html xmlns="http://www.w3.org/1999/xhtml"><body>test</body></html>', 'application/xhtml+xml');
                    assert.equal(doc.documentElement.nodeName, 'html');
                });

                it('should parse XML with image/svg+xml', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<svg xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40"/></svg>', 'image/svg+xml');
                    assert.equal(doc.documentElement.nodeName, 'svg');
                    assert.equal(doc.documentElement.firstChild.nodeName, 'circle');
                });

                it('should parse HTML with text/html', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<html><body><div id="test">Hello</div></body></html>', 'text/html');
                    assert.equal(doc.documentElement.nodeName.toUpperCase(), 'HTML');
                    assert.equal(doc.body.firstChild.id, 'test');
                    assert.equal(doc.body.firstChild.textContent, 'Hello');
                });

                it('should parse HTML fragment', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<div><span>content</span></div>', 'text/html');
                    assert.ok(doc.body);
                    assert.equal(doc.body.firstChild.nodeName.toUpperCase(), 'DIV');
                });

                it('should throw on invalid mimeType', () => {
                    const parser = new DOMParser();
                    assertDOMError(() => {
                        parser.parseFromString('<root/>', 'invalid/type');
                    }, 'TypeError', { name: 'TypeError', number: 20011 });
                });

                it('should throw on unsupported mimeType', () => {
                    const parser = new DOMParser();
                    assertDOMError(() => {
                        parser.parseFromString('<root/>', 'text/plain');
                    }, 'TypeError', { name: 'TypeError', number: 20011 });
                });

                it('should serialize void elements correctly in HTML mode', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<html><body><img><br><hr><input></body></html>', 'text/html');
                    const innerHTML = doc.body.innerHTML;
                    // HTML mode serialization: void elements should NOT be self-closed (no '/>')
                    assert.equal(innerHTML, '<img><br><hr><input>');
                });
            });
        });

        describe('deep documents', () => {
            it('should query a moderately deep document', () => {
                const depth = 300;
                const doc = parse('<root>' + '<d>'.repeat(depth) + '<leaf/>' + '</d>'.repeat(depth) + '</root>');

                assert.equal(doc.getElementsByTagName('d').length, depth);
                assert.equal(doc.getElementsByTagNameNS('*', 'd').length, depth);
                assert.equal(doc.querySelectorAll('d').length, depth);
                assert.equal(doc.querySelector('root > d'), doc.documentElement.firstChild);
                assert.equal(doc.querySelector('root leaf').tagName, 'leaf');
            });

            // The query walks used to be recursive (2 C++ frames per level) and
            // killed the process with SIGSEGV at ~2500 levels instead of raising.
            // fibjs bounds the depth of a parse by default, so the deep tests raise
            // the limit explicitly -- that is the documented escape hatch of
            // maxElementDepth.
            (isBrowser ? it.skip : it)('should query a 20000 level deep document without crashing', () => {
                const depth = 20000;
                const doc = parseDeep('<root>' + '<d>'.repeat(depth) + '<leaf/>' + '</d>'.repeat(depth) + '</root>', depth + 2);

                assert.equal(doc.getElementsByTagName('*').length, depth + 2);
                assert.equal(doc.getElementsByTagName('d').length, depth);
                assert.equal(doc.getElementsByTagNameNS('*', 'd').length, depth);
                assert.equal(doc.getElementsByClassName('nope').length, 0);
                assert.equal(doc.getElementById('nope'), null);
                assert.equal(doc.querySelectorAll('d').length, depth);
                assert.equal(doc.querySelector('root leaf').tagName, 'leaf');
                assert.equal(doc.documentElement.textContent, '');
            });

            it('should collect text content of a deep document in document order', () => {
                const depth = 200;
                const doc = parse('<root>' + '<d>'.repeat(depth) + '<t>deep</t>' + '</d>'.repeat(depth) + '</root>');

                assert.equal(doc.documentElement.textContent, 'deep');
            });

            // Regression guard for XmlTreeWalk.h: every traversal of the module used
            // to recurse once per level, so each of the operations below killed the
            // process (SIGBUS/SIGSEGV, no JS exception) somewhere between 1200 and
            // 20000 levels.  A new recursive helper fails this test.
            (isBrowser ? it.skip : it)('should run every traversal on a 20000 level document', () => {
                const depth = 20000;
                const text = '<root>' + '<d>'.repeat(depth) + '<leaf/>' + '</d>'.repeat(depth) + '</root>';
                const doc = parseDeep(text, depth + 2);
                const root = doc.documentElement;

                // serializer: toString, the XML serializer, innerHTML
                assert.equal(doc.toString(), text);
                assert.equal(serialize(doc), text);
                assert.equal(root.innerHTML, '<d>'.repeat(depth) + '<leaf/>' + '</d>'.repeat(depth));

                // deep clone, and the pairwise comparison that walks both trees
                const copy = doc.cloneNode(true);
                assert.equal(copy.getElementsByTagName('*').length, depth + 2);
                assert.equal(doc.isEqualNode(copy), true);
                copy.documentElement.setAttribute('mark', 'x');
                assert.equal(doc.isEqualNode(copy), false);

                // normalize (walks every child list), textContent, :has() matcher
                doc.normalize();
                assert.equal(root.textContent, '');
                assert.equal(doc.querySelectorAll(':has(leaf)').length, depth + 1);
                assert.equal(doc.querySelectorAll('d:has(leaf)').length, depth);

                // teardown of a deep subtree
                doc.removeChild(root);
                assert.equal(doc.getElementsByTagName('*').length, 0);
            });

            (isBrowser ? it.skip : it)('should normalize a deep document without recursion', () => {
                const depth = 20000;
                const doc = parseDeep('<root>' + '<d>'.repeat(depth) + '</d>'.repeat(depth) + '</root>', depth + 2);
                const leaf = doc.getElementsByTagName('d').item(depth - 1);

                // adjacent text nodes cannot come out of the parser (it appends to
                // the open text node), so they are built through the DOM
                leaf.appendChild(doc.createTextNode('a'));
                leaf.appendChild(doc.createTextNode('b'));
                leaf.appendChild(doc.createTextNode(''));

                doc.normalize();

                assert.equal(leaf.childNodes.length, 1);
                assert.equal(leaf.firstChild.data, 'ab');
            });

            (isBrowser ? it.skip : it)('should move a deep subtree across documents without recursion', () => {
                const depth = 20000;
                const src = parseDeep('<root>' + '<d>'.repeat(depth) + '<leaf/>' + '</d>'.repeat(depth) + '</root>', depth + 2);
                const dst = newDoc();

                const adopted = dst.adoptNode(src.documentElement);
                assert.equal(adopted.getElementsByTagName('d').length, depth);
                assert.equal(adopted.ownerDocument, dst);

                const copy = dst.importNode(adopted, true);
                assert.equal(copy.getElementsByTagName('*').length, depth + 1);
                assert.equal(copy.ownerDocument, dst);
            });

            // The tree builder is iterative (XmlTreeWalk.h), and the vendored
            // gumbo teardown is flattened too, so html now reaches the same deep
            // nesting as xml.  The default limit is still 1000.
            (isBrowser ? it.skip : it)('should parse a deep html document without recursion', () => {
                const depth = 20000;
                const doc = xml.parse('<div>'.repeat(depth) + 'x' + '</div>'.repeat(depth), 'text/html', { maxElementDepth: depth + 10, maxNodeCount: depth * 4 });

                assert.equal(doc.getElementsByTagName('div').length, depth);
                assert.equal(doc.body.textContent, 'x');
            });

            // Dedicated gumbo regression: if the vendored HTML parser/tree teardown
            // goes back to recursive form, this path crashes the process outright.
            // Run it in a subprocess so the failure is reported as one red test
            // instead of killing the whole suite.
            (isBrowser ? it.skip : it)('should parse and tear down a deep html document in a subprocess', () => {
                const output = runFibjsEval(`
                    const xml = require('xml');
                    const depth = 20000;
                    const doc = xml.parse('<div>'.repeat(depth) + 'x' + '</div>'.repeat(depth), 'text/html', {
                        maxElementDepth: depth + 10,
                        maxNodeCount: depth * 4
                    });
                    console.log(doc.getElementsByTagName('div').length + ':' + doc.body.textContent);
                `);

                assert.equal(output, '20000:x');
            });

            // The default limits are what keeps an untrusted document from
            // allocating unbounded memory or nesting deeper than the traversals can
            // handle; both are reported as ordinary JS errors.
            (isBrowser ? it.skip : it)('should reject a document deeper than maxElementDepth', () => {
                const depth = 5000;
                const text = '<root>' + '<d>'.repeat(depth) + '</d>'.repeat(depth) + '</root>';

                assert.throws(() => parse(text), { name: 'RangeError', number: 20013 });

                // 0 and negative values disable the limit, a larger one allows the
                // document through
                assert.equal(parseDeep(text, depth + 2).getElementsByTagName('*').length, depth + 1);
                assert.equal(xml.parse(text, 'text/xml', { maxElementDepth: 0 }).getElementsByTagName('*').length, depth + 1);
                assert.equal(xml.parse(text, 'text/xml', { maxElementDepth: -1 }).getElementsByTagName('*').length, depth + 1);
                assert.equal(xml.parse(text, 'text/xml', { maxElementDepth: Infinity }).getElementsByTagName('*').length, depth + 1);
            });

            (isBrowser ? it.skip : it)('should reject a document with more nodes than maxNodeCount', () => {
                const text = '<root>' + '<i/>'.repeat(5000) + '</root>';

                assert.throws(() => xml.parse(text, 'text/xml', { maxNodeCount: 1000 }), { name: 'RangeError', number: 20013 });
                // attributes count as nodes
                assert.throws(() => xml.parse('<root>' + '<i a="1" b="2" c="3"/>'.repeat(100) + '</root>', 'text/xml', { maxNodeCount: 150 }), { name: 'RangeError', number: 20013 });
                assert.equal(xml.parse(text, 'text/xml', { maxNodeCount: 0 }).getElementsByTagName('*').length, 5001);
                assert.equal(xml.parse(text, 'text/xml', {}).getElementsByTagName('*').length, 5001);
            });

            (isBrowser ? it.skip : it)('should reject a non numeric limit', () => {
                assert.throws(() => xml.parse('<a/>', 'text/xml', { maxElementDepth: 'deep' }), { name: 'TypeError', number: 20004 });
                assert.throws(() => xml.parse('<a/>', 'text/xml', { maxNodeCount: 'many' }), { name: 'TypeError', number: 20004 });
            });

            (isBrowser ? it.skip : it)('should apply the limits to the html parser and to load()', () => {
                const html = '<div>'.repeat(2000) + '</div>'.repeat(2000);
                assert.throws(() => xml.parse(html, 'text/html'), { name: 'RangeError', number: 20013 });
                assert.throws(() => new DOMParser().parseFromString(html, 'text/html'), { name: 'RangeError', number: 20013 });

                // a rejected XML load leaves the partial tree behind (expat feeds
                // the document as it goes, and that partial tree then owns the
                // document element), so the accepted load needs its own document
                const rejected = newDoc();
                assert.throws(() => rejected.load(html), { name: 'RangeError', number: 20013 });

                const doc = newDoc();
                doc.load(html, { maxElementDepth: 3000 });
                assert.equal(doc.getElementsByTagName('div').length, 2000);

                const htmlDoc = newHtmlDoc();
                assert.throws(() => htmlDoc.load(html), { name: 'RangeError', number: 20013 });
                htmlDoc.load(html, { maxElementDepth: 3000 });
                assert.equal(htmlDoc.getElementsByTagName('div').length, 2000);
            });

            (isBrowser ? it.skip : it)('should apply maxNodeCount to the html parser too', () => {
                const html = '<div data-x="1"></div>'.repeat(2000);

                assert.throws(() => xml.parse(html, 'text/html', { maxNodeCount: 1000 }), { name: 'RangeError', number: 20013 });
                assert.throws(() => new DOMParser().parseFromString(html, 'text/html', { maxNodeCount: 1000 }), { name: 'RangeError', number: 20013 });

                const htmlDoc = newHtmlDoc();
                assert.throws(() => htmlDoc.load(html, { maxNodeCount: 1000 }), { name: 'RangeError', number: 20013 });
                htmlDoc.load(html, { maxNodeCount: 10000 });
                assert.equal(htmlDoc.getElementsByTagName('div').length, 2000);
            });
        });

    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
