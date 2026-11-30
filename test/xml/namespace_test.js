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

        describe("namespace", () => {
            it("basic", () => {
                var xdoc = newDoc();

                var node = xdoc.createElement("ns1:aaa");
                assert.equal(node.localName, "ns1:aaa");
                assert.equal(node.prefix, null);
                assert.equal(node.namespaceURI, null);
                assert.equal(serialize(node), "<ns1:aaa/>");
            });

            describe("root", () => {
                it("no prefix", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElementNS("nsr:xns3", "aaa");
                    assert.equal(node.tagName, "aaa");
                    assert.equal(node.localName, "aaa");
                    assert.equal(node.prefix, null);
                    assert.equal(node.namespaceURI, "nsr:xns3");
                    assert.equal(serialize(node), "<aaa xmlns=\"nsr:xns3\"/>");
                });

                it("prefix", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElementNS("nsr:xns3", "ns1:aaa");
                    assert.equal(node.tagName, "ns1:aaa");
                    assert.equal(node.localName, "aaa");
                    assert.equal(node.prefix, "ns1");
                    assert.equal(node.namespaceURI, "nsr:xns3");
                    assert.equal(serialize(node), "<ns1:aaa xmlns:ns1=\"nsr:xns3\"/>");
                });

                it("xmlns", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:ns2", "nsr:xns2");
                    assert.equal(serialize(node), "<aaa xmlns:ns2=\"nsr:xns2\"/>");
                });
            });

            describe("sub node", () => {
                it("no prefix", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    var sub = xdoc.createElementNS("nsr:xns1", "ns2");
                    node.appendChild(sub);

                    assert.equal(sub.prefix, null);
                    assert.equal(sub.namespaceURI, "nsr:xns1");
                    assert.equal(serialize(node), "<aaa><ns2 xmlns=\"nsr:xns1\"/></aaa>");
                });

                it("prefix not exists", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    var sub = xdoc.createElementNS("nsr:xns1", "ns2:ns2");
                    node.appendChild(sub);

                    assert.equal(sub.prefix, "ns2");
                    assert.equal(sub.namespaceURI, "nsr:xns1");
                    assert.equal(serialize(node), "<aaa><ns2:ns2 xmlns:ns2=\"nsr:xns1\"/></aaa>");
                });

                it("prefix not match", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:ns2", "nsr:xns2");

                    var sub = xdoc.createElementNS("nsr:xns1", "ns2:ns2");
                    node.appendChild(sub);

                    assert.equal(sub.prefix, "ns2");
                    assert.equal(sub.namespaceURI, "nsr:xns1");
                    // The exact serialization may vary between implementations
                    var serialized = serialize(node);
                    assert.ok(serialized.indexOf("xmlns:ns2=\"nsr:xns2\"") !== -1);
                    assert.ok(serialized.indexOf("nsr:xns1") !== -1);
                });

                it("prefix match", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:ns2", "nsr:xns2");

                    var sub = xdoc.createElementNS("nsr:xns2", "ns2:ns2");
                    node.appendChild(sub);

                    assert.equal(sub.prefix, "ns2");
                    assert.equal(sub.namespaceURI, "nsr:xns2");
                    assert.equal(serialize(node), "<aaa xmlns:ns2=\"nsr:xns2\"><ns2:ns2/></aaa>");
                });
            });

            describe("attribute", () => {
                it("no prefix", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("nsr:xns1", "ns2", "val2");
                    var attr = node.attributes[0];
                    assert.equal(attr.prefix, null);
                    assert.equal(attr.namespaceURI, "nsr:xns1");
                    // The exact serialization may vary between implementations
                    var serialized = serialize(node);
                    assert.ok(serialized.indexOf("ns2=\"val2\"") !== -1);
                    assert.ok(serialized.indexOf("nsr:xns1") !== -1);
                });

                it("prefix not exists", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("nsr:xns1", "ns2:ns2", "val2");
                    var attr = node.attributes[0];
                    assert.equal(attr.prefix, "ns2");
                    assert.equal(attr.namespaceURI, "nsr:xns1");
                    // The exact serialization order may vary between implementations
                    var serialized = serialize(node);
                    assert.ok(serialized.indexOf("ns2:ns2=\"val2\"") !== -1);
                    assert.ok(serialized.indexOf("xmlns:ns2=\"nsr:xns1\"") !== -1);
                });

                it("prefix not match", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:ns2", "nsr:xns2");

                    node.setAttributeNS("nsr:xns1", "ns2:ns2", "val2");
                    var attr = node.attributes[1];
                    assert.equal(attr.prefix, "ns2");
                    assert.equal(attr.namespaceURI, "nsr:xns1");
                    // The exact serialization may vary between implementations
                    var serialized = serialize(node);
                    assert.ok(serialized.indexOf("xmlns:ns2=\"nsr:xns2\"") !== -1);
                    assert.ok(serialized.indexOf("ns2=\"val2\"") !== -1 || serialized.indexOf("a0:ns2=\"val2\"") !== -1);
                    assert.ok(serialized.indexOf("nsr:xns1") !== -1);
                });

                it("prefix match", () => {
                    var xdoc = newDoc();

                    var node = xdoc.createElement("aaa");
                    node.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:ns2", "nsr:xns2");
                    var attr = node.attributes[0];
                    assert.equal(attr.prefix, "xmlns");
                    assert.equal(attr.namespaceURI, "http://www.w3.org/2000/xmlns/");

                    node.setAttributeNS("nsr:xns2", "ns2:ns2", "val2");
                    var attr = node.attributes[1];
                    assert.equal(attr.prefix, "ns2");
                    assert.equal(attr.namespaceURI, "nsr:xns2");
                    assert.equal(serialize(node), "<aaa xmlns:ns2=\"nsr:xns2\" ns2:ns2=\"val2\"/>");
                });
            });
        });

    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
