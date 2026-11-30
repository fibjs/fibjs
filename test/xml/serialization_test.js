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

        describe('XMLSerializer', () => {
            it('should be a constructor', () => {
                assert.equal(typeof XMLSerializer, 'function');
                const serializer = new XMLSerializer();
                assert.ok(serializer instanceof XMLSerializer);
            });

            describe('serializeToString', () => {
                it('should serialize XML document', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root><item>data</item></root>', 'text/xml');
                    const serializer = new XMLSerializer();
                    const str = serializer.serializeToString(doc);
                    assert.ok(str.indexOf('<root>') !== -1);
                    assert.ok(str.indexOf('<item>data</item>') !== -1);
                });

                it('should serialize XML element', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root><item id="1">data</item></root>', 'text/xml');
                    const serializer = new XMLSerializer();
                    const str = serializer.serializeToString(doc.documentElement.firstChild);
                    assert.ok(str.indexOf('<item') !== -1);
                    assert.ok(str.indexOf('id="1"') !== -1);
                    assert.ok(str.indexOf('data') !== -1);
                });

                it('should serialize text node', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root>hello world</root>', 'text/xml');
                    const serializer = new XMLSerializer();
                    const str = serializer.serializeToString(doc.documentElement.firstChild);
                    assert.equal(str, 'hello world');
                });

                it('should serialize comment node', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root><!--comment--></root>', 'text/xml');
                    const serializer = new XMLSerializer();
                    const str = serializer.serializeToString(doc.documentElement.firstChild);
                    assert.equal(str, '<!--comment-->');
                });

                it('should handle attributes with special characters', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<root attr="a&lt;b&amp;c"/>', 'text/xml');
                    const serializer = new XMLSerializer();
                    const str = serializer.serializeToString(doc.documentElement);
                    assert.ok(str.indexOf('&lt;') !== -1 || str.indexOf('<') !== -1);
                });

                it('should roundtrip XML correctly', () => {
                    const original = '<root><child attr="value">text</child></root>';
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(original, 'text/xml');
                    const serializer = new XMLSerializer();
                    const result = serializer.serializeToString(doc.documentElement);
                    // Re-parse to verify structure
                    const doc2 = parser.parseFromString(result, 'text/xml');
                    assert.equal(doc2.documentElement.nodeName, 'root');
                    assert.equal(doc2.documentElement.firstChild.getAttribute('attr'), 'value');
                });

                it('should serialize HTML void elements', () => {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString('<html><body><img><br><hr><input></body></html>', 'text/html');
                    const serializer = new XMLSerializer();
                    const str = serializer.serializeToString(doc.body);
                    // In browsers, XMLSerializer serializes as XML/XHTML and void elements are self-closed.
                    // In fibjs, current behavior is HTML-style (<br>) when serializing HTML DOM.
                    const browserExpected = '<body xmlns="http://www.w3.org/1999/xhtml"><img /><br /><hr /><input /></body>';
                    const fibjsExpected = '<body><img /><br /><hr /><input /></body>';

                    if (isBrowser)
                        assert.equal(str, browserExpected);
                    else
                        assert.equal(str, fibjsExpected);
                });

                it('should escape newline (LF) in attribute values', () => {
                    // Newline (U+000A) in attribute values must be escaped as &#10; per XML spec
                    const xmlStr = '<root><item value="line1&#10;line2"/></root>';
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(xmlStr, 'text/xml');

                    const item = doc.getElementsByTagName('item')[0];
                    const value = item.getAttribute('value');
                    // Parsed value should contain actual newline character
                    assert.equal(value, 'line1\nline2');

                    const serializer = new XMLSerializer();
                    const output = serializer.serializeToString(doc);

                    // Serialized output must escape newlines
                    assert.ok(output.indexOf('&#10;') !== -1, 'Newline should be escaped as &#10;');
                    assert.ok(output.indexOf('value="line1\nline2"') === -1, 'Raw newline should not appear in attribute');
                });

                it('should escape carriage return (CR) in attribute values', () => {
                    // Carriage return (U+000D) in attribute values must be escaped as &#13; per XML spec
                    const xmlStr = '<root><item value="line1&#13;line2"/></root>';
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(xmlStr, 'text/xml');

                    const item = doc.getElementsByTagName('item')[0];
                    const value = item.getAttribute('value');
                    // Parsed value should contain actual carriage return character
                    assert.equal(value, 'line1\rline2');

                    const serializer = new XMLSerializer();
                    const output = serializer.serializeToString(doc);

                    // Serialized output must escape carriage returns
                    assert.ok(output.indexOf('&#13;') !== -1, 'Carriage return should be escaped as &#13;');
                    assert.ok(output.indexOf('value="line1\rline2"') === -1, 'Raw CR should not appear in attribute');
                });

                it('should escape tab in attribute values', () => {
                    // Tab (U+0009) in attribute values must be escaped as &#9; per XML spec
                    const xmlStr = '<root><item value="col1&#9;col2"/></root>';
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(xmlStr, 'text/xml');

                    const item = doc.getElementsByTagName('item')[0];
                    const value = item.getAttribute('value');
                    // Parsed value should contain actual tab character
                    assert.equal(value, 'col1\tcol2');

                    const serializer = new XMLSerializer();
                    const output = serializer.serializeToString(doc);

                    // Serialized output must escape tabs
                    assert.ok(output.indexOf('&#9;') !== -1, 'Tab should be escaped as &#9;');
                    assert.ok(output.indexOf('value="col1\tcol2"') === -1, 'Raw tab should not appear in attribute');
                });

                it('should escape whitespace chars set via setAttribute', () => {
                    // Test setAttribute with actual whitespace characters
                    const doc = newDoc();
                    const root = doc.createElement('root');
                    doc.appendChild(root);
                    const item = doc.createElement('item');
                    root.appendChild(item);

                    // Set attribute with newline, carriage return and tab
                    item.setAttribute('value', 'a\nb\rc\td');

                    const serializer = new XMLSerializer();
                    const output = serializer.serializeToString(doc);

                    // All whitespace chars should be escaped
                    assert.ok(output.indexOf('&#10;') !== -1, 'Newline should be escaped as &#10;');
                    assert.ok(output.indexOf('&#13;') !== -1, 'Carriage return should be escaped as &#13;');
                    assert.ok(output.indexOf('&#9;') !== -1, 'Tab should be escaped as &#9;');
                });

                it('should roundtrip attribute values with whitespace correctly', () => {
                    const original = 'line1\nline2\rline3\tcol';
                    const doc = newDoc();
                    const root = doc.createElement('root');
                    doc.appendChild(root);
                    root.setAttribute('data', original);

                    const serializer = new XMLSerializer();
                    const xmlOutput = serializer.serializeToString(doc);

                    // Re-parse and verify the value is preserved
                    const parser = new DOMParser();
                    const doc2 = parser.parseFromString(xmlOutput, 'text/xml');
                    const reparsedValue = doc2.documentElement.getAttribute('data');

                    assert.equal(reparsedValue, original, 'Attribute value should roundtrip correctly');
                });

                it('should escape whitespace in HTML mode attribute values', () => {
                    // Test HTML mode - XMLSerializer should still escape whitespace chars
                    const doc = parseHtml('<html><body><div id="test"></div></body></html>');
                    const div = doc.getElementById('test');
                    div.setAttribute('data-value', 'a\nb\rc\td');

                    const serializer = new XMLSerializer();
                    const output = serializer.serializeToString(div);

                    // XMLSerializer should escape these even for HTML DOM
                    assert.ok(output.indexOf('&#10;') !== -1, 'Newline should be escaped in HTML mode');
                    assert.ok(output.indexOf('&#13;') !== -1, 'CR should be escaped in HTML mode');
                    assert.ok(output.indexOf('&#9;') !== -1, 'Tab should be escaped in HTML mode');
                });
            });
        });

        describe('XMLDocument', () => {
            it('should be available as global', () => {
                assert.equal(typeof XMLDocument, 'function');
            });

            it('should be instance of parsed XML document', () => {
                const parser = new DOMParser();
                const doc = parser.parseFromString('<root/>', 'text/xml');
                assert.ok(doc instanceof XMLDocument);
                assert.equal(doc.nodeType, 9); // DOCUMENT_NODE
            });

            if (!isBrowser) {
                // fibjs allows direct construction, browser doesn't
                it('should create XML document directly', () => {
                    const doc = new XMLDocument();
                    assert.equal(doc.nodeType, 9); // DOCUMENT_NODE
                });

                it('should be equivalent to xml.Document', () => {
                    const xml = require('xml');
                    const doc1 = new XMLDocument();
                    const doc2 = new xml.Document();
                    assert.equal(doc1.constructor, doc2.constructor);
                });
            }
        });

        if (!isBrowser) {
            // fibjs dumps the data properties of a native object in toJSON. Nodes
            // reference each other, so node valued properties are left out of the
            // snapshot: as every level returns a new object, JSON.stringify could not
            // detect the cycle and recursed until the stack overflowed.
            describe('toJSON', () => {
                it('should serialize a parsed document without overflowing the stack', () => {
                    const doc = xml.parse('<a id="x"><b>1</b></a>');
                    const o = JSON.parse(JSON.stringify(doc));

                    assert.equal(o.nodeType, 9);
                    assert.equal(o.nodeName, '#document');
                    assert.ok(o.documentElement);
                    assert.equal(o.documentElement.tagName, 'a');
                    assert.equal(o.documentElement.innerHTML, '<b>1</b>');
                    assert.equal(o.documentElement.textContent, '1');
                    assert.equal(o.documentElement.attributes.length, 1);
                    assert.equal(o.documentElement.childNodes.length, 1);
                });

                it('should not dump node references', () => {
                    const doc = xml.parse('<a id="x"><b>1</b></a>');
                    const json = JSON.stringify(doc);
                    const el = JSON.parse(json).documentElement;

                    // references to nodes are dropped
                    assert.equal(el.ownerDocument, undefined);
                    assert.equal(el.parentNode, undefined);
                    assert.equal(el.firstChild, undefined);
                    assert.equal(el.lastChild, undefined);
                    assert.equal(el.firstElementChild, undefined);
                    assert.equal(el.lastElementChild, undefined);

                    // properties that are null keep their place
                    assert.equal(el.parentElement, null);
                    assert.equal(el.previousSibling, null);
                    assert.equal(el.nextSibling, null);

                    // the element snapshot never reaches back to its document
                    assert.equal(JSON.stringify(el).indexOf('#document'), -1);
                    assert.equal(JSON.stringify(el).indexOf('"nodeType":9'), -1);
                });

                it('should serialize every node type', () => {
                    const doc = xml.parse('<!DOCTYPE a><a><b>1</b><!--c--><![CDATA[d]]><?t e?></a>');
                    const el = doc.documentElement;

                    assert.equal(JSON.parse(JSON.stringify(doc)).doctype.name, 'a');
                    assert.equal(JSON.parse(JSON.stringify(el.firstChild)).tagName, 'b');
                    assert.equal(JSON.parse(JSON.stringify(el.childNodes.item(1))).data, 'c');
                    assert.equal(JSON.parse(JSON.stringify(el.childNodes.item(2))).data, 'd');
                    assert.equal(JSON.parse(JSON.stringify(el.childNodes.item(3))).target, 't');
                    assert.equal(JSON.parse(JSON.stringify(el.attributes)).length, 0);
                    assert.equal(JSON.parse(JSON.stringify(doc.createDocumentFragment())).nodeType, 11);
                });

                it('should be usable with json.encode', () => {
                    const json = require('json');
                    const doc = xml.parse('<a/>');
                    const s = json.encode(doc);

                    assert.equal(typeof s, 'string');
                    assert.equal(JSON.parse(s).documentElement.tagName, 'a');
                });

                it('should stay linear on a deep document', () => {
                    const depth = 200;
                    const doc = xml.parse('<root>' + '<n>'.repeat(depth) + 'x' + '</n>'.repeat(depth) + '</root>');
                    const o = JSON.parse(JSON.stringify(doc));

                    assert.equal(o.documentElement.tagName, 'root');
                    assert.equal(o.documentElement.innerHTML.length > depth, true);
                });

                it('should keep the document element of an html document', () => {
                    const doc = xml.parse('<html><body><p>hi</p></body></html>', 'text/html');
                    const o = JSON.parse(JSON.stringify(doc));

                    assert.equal(o.documentElement.tagName, 'HTML');
                    assert.equal(o.documentElement.ownerDocument, undefined);
                });
            });
        }

    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
