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

        if (!isBrowser) {
            describe('fibjs', () => {
                describe('cssom style', () => {
                    it("element.style basic reflection", () => {
                        var hdoc = parseHtml('<img id="i" style="max-width:100%">');
                        var img = hdoc.getElementById("i");

                        assert.equal(typeof img.style, "object");
                        assert.equal(img.style.cssText, "max-width:100%");
                        assert.equal(img.style.getPropertyValue("max-width"), "100%");
                        assert.equal(img.style.maxWidth, "100%");
                        assert.equal(img.style.width, "");
                    });

                    it("cssText assignment reflects to attribute", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");
                        div.style.cssText = "max-width: 100%; height: auto;";

                        assert.equal(div.getAttribute("style"), "max-width: 100%; height: auto;");
                        assert.equal(div.style.getPropertyValue("height"), "auto");
                    });

                    it("camelCase property write appends and reads back", () => {
                        var hdoc = parseHtml('<img id="i">');
                        var img = hdoc.getElementById("i");
                        img.style.cssText = "max-width: 100%; height: auto;";
                        img.style.width = "400px";

                        assert.equal(img.style.width, "400px");
                        assert.equal(img.getAttribute("style"), "max-width: 100%; height: auto; width: 400px;");

                        delete img.style.width;
                        assert.equal(img.style.width, "");
                        assert.equal(img.style.getPropertyValue("width"), "");
                        assert.equal(img.getAttribute("style"), "max-width: 100%; height: auto;");
                    });

                    it("setProperty / getPropertyValue / priority / removeProperty", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.setProperty("position", "absolute", "important");
                        assert.equal(div.style.getPropertyValue("position"), "absolute");
                        assert.equal(div.style.getPropertyPriority("position"), "important");
                        assert.equal(div.style.cssText, "position: absolute !important;");

                        assert.equal(div.style.removeProperty("position"), "absolute");
                        assert.equal(div.style.getPropertyPriority("position"), "");

                        // Invalid priority is a no-op
                        div.style.setProperty("display", "block", "bogus");
                        assert.equal(div.style.getPropertyValue("display"), "");

                        // Empty value removes the property
                        div.style.setProperty("display", "none");
                        div.style.setProperty("display", "");
                        assert.equal(div.style.getPropertyValue("display"), "");
                    });

                    it("custom properties (--*)", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.setProperty("--gap", "8px");
                        assert.equal(div.style.getPropertyValue("--gap"), "8px");
                        assert.equal(div.style.getPropertyValue("--GAP"), "");
                        assert.ok(div.style.cssText.indexOf("--gap: 8px") >= 0);
                    });

                    it("length and item", () => {
                        var hdoc = parseHtml('<div id="d" style="color: red; width: 1px"></div>');
                        var div = hdoc.getElementById("d");

                        assert.equal(div.style.length, 2);
                        assert.equal(div.style.item(0), "color");
                        assert.equal(div.style.item(1), "width");
                    });

                    it("empty cssText removes the attribute", () => {
                        var hdoc = parseHtml('<div id="d" style="color: red"></div>');
                        var div = hdoc.getElementById("d");
                        div.style.cssText = "";

                        assert.equal(div.getAttribute("style"), null);
                        assert.equal(div.style.cssText, "");
                    });

                    it("values with semicolons in url() and quotes", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");
                        div.style.cssText = "background: url('data:image/png;base64,AAA;BBB==') no-repeat; font-family: \"A; B\", serif;";

                        assert.equal(div.style.getPropertyValue("background"), "url('data:image/png;base64,AAA;BBB==') no-repeat");
                        assert.equal(div.style.getPropertyValue("font-family"), "\"A; B\", serif");
                    });

                    it("style object identity is stable and cloneNode copies attribute", () => {
                        var hdoc = parseHtml('<img id="i" style="width: 1px; color: blue">');
                        var img = hdoc.getElementById("i");

                        assert.equal(img.style === img.style, true);

                        var clone = img.cloneNode(true);
                        assert.equal(clone.getAttribute("style"), "width: 1px; color: blue");
                        assert.equal(clone.style.getPropertyValue("color"), "blue");
                    });

                    it("xml mode style access throws", () => {
                        var xdoc = parse("<root/>");
                        var el = xdoc.documentElement;
                        assert.throws(() => {
                            el.style;
                        }, { name: 'Error', number: 20009 });
                    });

                    it("duplicate declarations follow cascade semantics", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        // Later plain declaration overrides earlier one and moves to
                        // the end (browser CSSOM behavior)
                        div.style.cssText = "color: red; background: blue; color: green;";
                        assert.equal(div.getAttribute("style"), "background: blue; color: green;");

                        // A plain declaration cannot override an earlier !important one
                        div.style.cssText = "color: red !important; color: blue;";
                        assert.equal(div.getAttribute("style"), "color: red !important;");

                        // An !important declaration overrides a plain one
                        div.style.cssText = "color: red; color: blue !important;";
                        assert.equal(div.getAttribute("style"), "color: blue !important;");
                        assert.equal(div.style.getPropertyPriority("color"), "important");

                        // Same rule applies to custom properties (case-sensitive)
                        div.style.cssText = "--x: 1; --x: 2;";
                        assert.equal(div.getAttribute("style"), "--x: 2;");

                        // Property names are case-insensitive for standard properties
                        div.style.cssText = "COLOR: red; color: blue;";
                        assert.equal(div.getAttribute("style"), "color: blue;");
                    });

                    it("!important parsing variants", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.cssText = "width: 1px !IMPORTANT; height: 2px  !important;";
                        assert.equal(div.style.getPropertyPriority("width"), "important");
                        assert.equal(div.style.getPropertyPriority("height"), "important");
                        assert.equal(div.style.getPropertyValue("width"), "1px");

                        // Setting a plain value clears the priority (no error)
                        div.style.width = "3px";
                        assert.equal(div.style.getPropertyPriority("width"), "");
                        assert.equal(div.style.getPropertyValue("width"), "3px");

                        // setProperty with priority keeps it
                        div.style.setProperty("width", "4px", "important");
                        assert.equal(div.style.getPropertyPriority("width"), "important");
                    });

                    it("sloppy declaration blocks are tolerated", () => {
                        var hdoc = parseHtml('<div id="d" style="color: red"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.cssText = "";
                        assert.equal(div.getAttribute("style"), null);

                        div.style.cssText = "   \n\t  ";
                        assert.equal(div.getAttribute("style"), null);

                        div.style.cssText = ";;color: red;;";
                        assert.equal(div.getAttribute("style"), "color: red;");

                        // Segments without a colon or with an empty name are dropped
                        div.style.cssText = ":value; color; color: blue; garbage";
                        assert.equal(div.getAttribute("style"), "color: blue;");
                    });

                    it("strings, comments and nested parentheses in values", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.cssText = 'content: "a; /* not a comment */ b";';
                        assert.equal(div.style.getPropertyValue("content"), '"a; /* not a comment */ b"');

                        div.style.cssText = "transform: translate(calc(100% - 20px), 0) scale(1.2);";
                        assert.equal(div.style.getPropertyValue("transform"), "translate(calc(100% - 20px), 0) scale(1.2)");

                        div.style.cssText = "background-image: linear-gradient(to right, red 0%, blue 100%);";
                        assert.equal(div.style.getPropertyValue("background-image"), "linear-gradient(to right, red 0%, blue 100%)");

                        // Comments outside strings are stripped
                        div.style.cssText = "color: red; /* comment */ width: 1px;";
                        assert.equal(div.getAttribute("style"), "color: red; width: 1px;");
                    });

                    it("numeric values are coerced to strings", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.opacity = 0.5;
                        assert.equal(div.style.opacity, "0.5");
                        assert.equal(div.getAttribute("style"), "opacity: 0.5;");

                        div.style.cssText = "";
                        div.style.zIndex = 3;
                        assert.equal(div.style.zIndex, "3");
                    });

                    it("external attribute changes stay in sync", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.style.cssText = "color: red; width: 1px;";
                        div.removeAttribute("style");
                        assert.equal(div.style.cssText, "");
                        assert.equal(div.style.getPropertyValue("color"), "");
                        assert.equal(div.style.length, 0);

                        div.setAttribute("style", "height: 2px");
                        assert.equal(div.style.cssText, "height: 2px");
                        div.style.height = "3px";
                        assert.equal(div.getAttribute("style"), "height: 3px;");
                    });

                    it("item/length boundaries and delete semantics", () => {
                        var hdoc = parseHtml('<div id="d" style="color: red; width: 1px"></div>');
                        var div = hdoc.getElementById("d");

                        assert.equal(div.style.length, 2);
                        assert.equal(div.style.item(-1), "");
                        assert.equal(div.style.item(2), "");
                        assert.equal(div.style.item(99), "");

                        // Deleting a missing property is a no-op returning true
                        assert.equal(delete div.style.nope, true);
                        assert.equal(div.style.cssText, "color: red; width: 1px");

                        assert.equal(delete div.style.width, true);
                        assert.equal(div.style.length, 1);
                        assert.equal(div.style.getPropertyValue("width"), "");
                    });

                    it("cloned elements get an independent style object", () => {
                        var hdoc = parseHtml('<img id="i" style="color: red">');
                        var img = hdoc.getElementById("i");
                        var clone = img.cloneNode(true);

                        assert.equal(img.style === clone.style, false);
                        clone.style.color = "blue";

                        assert.equal(img.style.getPropertyValue("color"), "red");
                        assert.equal(clone.style.getPropertyValue("color"), "blue");
                        assert.equal(img.getAttribute("style"), "color: red");
                        assert.equal(clone.getAttribute("style"), "color: blue;");
                    });
                });

                describe('dataset writeback', () => {
                    it("assignment reflects to data-* attribute", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.dataset.sourceHash = "abc";
                        div.dataset.pluginType = "mermaid";

                        assert.equal(div.getAttribute("data-source-hash"), "abc");
                        assert.equal(div.getAttribute("data-plugin-type"), "mermaid");
                        assert.equal(div.dataset.sourceHash, "abc");
                    });

                    it("modify and delete", () => {
                        var hdoc = parseHtml('<div id="d" data-x="old"></div>');
                        var div = hdoc.getElementById("d");

                        div.dataset.x = "new";
                        assert.equal(div.getAttribute("data-x"), "new");

                        delete div.dataset.x;
                        assert.equal(div.getAttribute("data-x"), null);
                        assert.equal(div.dataset.x, undefined);
                    });

                    it("empty string assignment removes attribute", () => {
                        var hdoc = parseHtml('<div id="d" data-x="v"></div>');
                        var div = hdoc.getElementById("d");
                        div.dataset.x = "";
                        assert.equal(div.getAttribute("data-x"), null);
                    });

                    it("dash round-trip preserves unusual attribute names", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.dataset["a-B"] = "v1";
                        assert.equal(div.getAttribute("data-a--b"), "v1");

                        div.dataset["test-"] = "v2";
                        assert.equal(div.getAttribute("data-test-"), "v2");
                    });

                    it("numeric key reads data-<index> attribute", () => {
                        var hdoc = parseHtml('<div id="d" data-123="c"></div>');
                        var div = hdoc.getElementById("d");
                        assert.equal(div.dataset["123"], "c");
                    });

                    it("key round-trips with punctuation and digits", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.dataset["a.b"] = "dot";
                        assert.equal(div.getAttribute("data-a.b"), "dot");

                        div.dataset["a:b"] = "colon";
                        assert.equal(div.getAttribute("data-a:b"), "colon");

                        div.dataset["my_value"] = "underscore";
                        assert.equal(div.getAttribute("data-my_value"), "underscore");

                        div.dataset["item2name"] = "digit";
                        assert.equal(div.getAttribute("data-item2name"), "digit");

                        // Reads come back through the same mapping
                        assert.equal(div.dataset["a.b"], "dot");
                        assert.equal(div.dataset["my_value"], "underscore");
                        assert.equal(div.dataset.item2name, "digit");
                    });

                    it("value coercion and removal semantics", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        div.dataset.x = 123;
                        assert.equal(div.getAttribute("data-x"), "123");

                        div.dataset.flag = true;
                        assert.equal(div.getAttribute("data-flag"), "true");

                        // null/undefined/empty string all remove the attribute
                        div.dataset.x = "v";
                        div.dataset.x = null;
                        assert.equal(div.getAttribute("data-x"), null);

                        div.dataset.y = "v";
                        div.dataset.y = undefined;
                        assert.equal(div.getAttribute("data-y"), null);

                        // Deleting a missing key is a no-op returning true
                        assert.equal(delete div.dataset.nope, true);
                        assert.equal(div.dataset.nope, undefined);
                    });

                    it("Object.keys reflects current data attributes", () => {
                        var hdoc = parseHtml('<div id="d" data-a="1"></div>');
                        var div = hdoc.getElementById("d");

                        div.dataset.sourceHash = "abc";
                        var keys = Object.keys(div.dataset);
                        assert.equal(keys.length, 2);
                        assert.ok(keys.indexOf("a") >= 0);
                        assert.ok(keys.indexOf("sourceHash") >= 0);

                        delete div.dataset.sourceHash;
                        div.removeAttribute("data-a");
                        assert.equal(Object.keys(div.dataset).length, 0);
                    });

                    it("numeric keys are read-only", () => {
                        var hdoc = parseHtml('<div id="d"></div>');
                        var div = hdoc.getElementById("d");

                        // Numeric string keys go through the indexed handler which is
                        // read-only (v8 has no indexed deleter); writes throw.
                        assert.throws(() => {
                            div.dataset["123"] = "x";
                        }, { name: 'TypeError' });
                        assert.equal(div.getAttribute("data-123"), null);
                    });
                });

                describe('attribute reflection', () => {
                    it("src/alt assignment reflects and serializes", () => {
                        var hdoc = parseHtml('<body></body>');
                        var img = hdoc.createElement("img");
                        img.src = "data:image/png;base64,AAAA";
                        img.alt = "diagram";

                        assert.equal(img.getAttribute("src"), "data:image/png;base64,AAAA");
                        assert.equal(img.getAttribute("alt"), "diagram");
                        assert.equal(img.src, "data:image/png;base64,AAAA");
                        assert.ok(img.outerHTML.indexOf('src="data:image/png;base64,AAAA"') >= 0);
                        assert.ok(img.outerHTML.indexOf('alt="diagram"') >= 0);
                    });

                    it("common attribute reflection", () => {
                        var hdoc = parseHtml('<body></body>');
                        var el = hdoc.createElement("a");

                        el.href = "target.md";
                        el.title = "t";
                        el.rel = "noopener";
                        el.target = "_blank";

                        assert.equal(el.getAttribute("href"), "target.md");
                        assert.equal(el.getAttribute("title"), "t");
                        assert.equal(el.getAttribute("rel"), "noopener");
                        assert.equal(el.getAttribute("target"), "_blank");
                        assert.equal(el.href, "target.md");
                        assert.equal(el.title, "t");

                        var input = hdoc.createElement("input");
                        input.value = "v";
                        input.name = "n";
                        input.type = "checkbox";
                        input.placeholder = "p";
                        assert.equal(input.getAttribute("value"), "v");
                        assert.equal(input.getAttribute("name"), "n");
                        assert.equal(input.getAttribute("type"), "checkbox");
                        assert.equal(input.getAttribute("placeholder"), "p");
                    });

                    it("empty assignment removes attribute", () => {
                        var hdoc = parseHtml('<div id="d" title="t"></div>');
                        var div = hdoc.getElementById("d");
                        div.title = "";
                        assert.equal(div.getAttribute("title"), null);
                    });

                    it("reflection reads unset attributes as empty string", () => {
                        var hdoc = parseHtml('<body></body>');
                        var img = hdoc.createElement("img");
                        var input = hdoc.createElement("input");

                        assert.equal(img.src, "");
                        assert.equal(img.alt, "");
                        assert.equal(input.value, "");
                        assert.equal(input.name, "");
                    });

                    it("numeric assignment is rejected", () => {
                        // The DOM renders the assigned value (el.title = 123 sets
                        // "123"); fibjs keeps the declared String type of the
                        // attribute, so a number is a TypeError and the attribute
                        // stays unset
                        var hdoc = parseHtml('<body></body>');
                        var el = hdoc.createElement("div");

                        assert.throws(() => {
                            el.title = 123;
                        }, { name: 'TypeError', number: 20005 });
                        assert.equal(el.getAttribute("title"), null);

                        el.title = "123";
                        assert.equal(el.getAttribute("title"), "123");
                        assert.equal(el.title, "123");
                    });

                    it("removeAttribute is reflected as empty string", () => {
                        var hdoc = parseHtml('<div id="d" title="t" href="#x"></div>');
                        var div = hdoc.getElementById("d");
                        div.removeAttribute("title");
                        div.removeAttribute("href");
                        assert.equal(div.title, "");
                        assert.equal(div.href, "");
                        assert.equal(div.getAttribute("title"), null);
                    });

                    it("cloned elements copy reflected attributes", () => {
                        var hdoc = parseHtml('<body></body>');
                        var img = hdoc.createElement("img");
                        img.src = "data:image/png;base64,AAAA";
                        img.alt = "diagram";

                        var clone = img.cloneNode(true);
                        assert.equal(clone.src, "data:image/png;base64,AAAA");
                        assert.equal(clone.alt, "diagram");
                    });

                    it("reflection also works on xml-mode elements (fibjs superset)", () => {
                        var xdoc = parse("<root/>");
                        var el = xdoc.documentElement;
                        el.setAttribute("src", "x");
                        assert.equal(el.src, "x");
                        el.src = "y";
                        assert.equal(el.getAttribute("src"), "y");
                    });
                });

                it("XML constants", () => {
                    assert.equal(xml.ELEMENT_NODE, 1);
                    assert.equal(xml.ATTRIBUTE_NODE, 2);
                    assert.equal(xml.TEXT_NODE, 3);
                    assert.equal(xml.CDATA_SECTION_NODE, 4);
                    assert.equal(xml.PROCESSING_INSTRUCTION_NODE, 7);
                    assert.equal(xml.COMMENT_NODE, 8);
                    assert.equal(xml.DOCUMENT_NODE, 9);
                    assert.equal(xml.DOCUMENT_TYPE_NODE, 10);
                });

                // Error handling (fibjs specific behavior)
                it("invalid XML parsing", () => {
                    // Test invalid XML parsing
                    assert.throws(() => {
                        parse("<invalid><unclosed>");
                    }, { name: 'SyntaxError', number: 20011 });
                });

                // Attribute toString method (fibjs specific)
                it("attribute toString", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("test");
                    e.setAttribute("simple", "value1");
                    var attr = e.attributes[0];
                    var clonedAttr = attr.cloneNode();
                    clonedAttr.value = "modified";

                    var toStringResult = clonedAttr.toString();
                    // In fibjs, toString might include attribute details
                    assert.ok(toStringResult.indexOf("simple") !== -1);
                    assert.ok(toStringResult.indexOf("modified") !== -1); // Use the current value
                });

                // xmlns namespace handling (fibjs specific)
                it("xmlns namespace", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("test");
                    e.setAttribute("xmlns", "http://example.com");
                    var xmlnsAttr = e.attributes[0];
                    // fibjs implements xmlns namespace correctly
                    assert.equal(xmlnsAttr.namespaceURI, "http://www.w3.org/2000/xmlns/");
                });

                // Document remove method (fibjs specific)
                it("document remove", () => {
                    var xdoc = newDoc();
                    // Document nodes have no parent, so remove() should return undefined/null
                    var result = xdoc.remove();
                    assert.equal(result, null);
                });

                // getElementById on Element (fibjs specific)
                it("element getElementById", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("aaa");
                    var e = xdoc.createElement("aaa");
                    e.setAttribute("id", "id_1");
                    root.appendChild(e);

                    e.appendChild(xdoc.createElement("aaa"));

                    var e1 = xdoc.createElement("aaa");
                    e1.setAttribute("id", "id_1");
                    e.appendChild(e1);

                    var e2 = xdoc.createElement("aaa");
                    e2.setAttribute("id", "id_2");
                    e.appendChild(e2);

                    var e3 = root.getElementById("id_1");
                    assert.equal(e3, e);

                    var e3 = e.getElementById("id_1");
                    assert.equal(e3, e1);

                    var e3 = root.getElementById("id_2");
                    assert.equal(e3, e2);

                    var e3 = root.getElementById("id_3");
                    assert.equal(e3, null);
                });

                // insertAfter method (fibjs specific)
                it("insertAfter", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    var e2 = xdoc.createElement("bbb");

                    e.appendChild(e1);
                    e.appendChild(e2);

                    var e3 = xdoc.createElement("bbb");
                    e.insertAfter(e3, e1);

                    assert.equal(e1.nextSibling, e3);
                    assert.equal(e2.previousSibling, e3);

                    assert.equal(e1.nextElementSibling, e3);
                    assert.equal(e2.previousElementSibling, e3);

                    var e4 = xdoc.createElement("bbb");
                    e1.appendChild(e4);
                    assert.equal(e1.childNodes.length, 1);
                    assert.equal(e4.parentNode, e1);
                    e.insertAfter(e4, e3);
                    assert.equal(e4.parentNode, e);
                    assert.equal(e1.childNodes.length, 0);
                });

                // HTML charset handling (fibjs specific - uses Buffer)
                it("charset", () => {
                    var data = new Buffer('<html><meta charset=EUC-JP>哈哈哈哈', "EUC-JP");
                    var doc = xml.parse(data, "text/html");
                    assert.equal(doc.documentElement.textContent, "哈哈哈哈");

                    var data = new Buffer('<html><meta http-equiv=content-type content="text/html; charset=EUC-JP">哈哈哈哈', "EUC-JP");
                    var doc = xml.parse(data, "text/html");
                    assert.equal(doc.documentElement.textContent, "哈哈哈哈");

                    var data = new Buffer('<html><meta content="text/html; charset=EUC-JP" http-equiv=content-type>哈哈哈哈', "EUC-JP");
                    var doc = xml.parse(data, "text/html");
                    assert.equal(doc.documentElement.textContent, "哈哈哈哈");

                    var data = new Buffer('<html><meta http-equiv=content-type content="text/html; test=111; charset=EUC-JP; ccc=222">哈哈哈哈', "EUC-JP");
                    var doc = xml.parse(data, "text/html");
                    assert.equal(doc.documentElement.textContent, "哈哈哈哈");

                    // A document large enough that the decoded text cannot reuse the
                    // buffer holding the encoded input: decoding used to resize the
                    // (aliased) output before reading the input, which released the
                    // source memory and produced an empty document.
                    var text = "哈哈哈".repeat(2000);
                    var bigData = new Buffer('<html><meta http-equiv=content-type content="text/html; charset=EUC-JP"><body>' + text, "EUC-JP");
                    var bigDoc = xml.parse(bigData, "text/html");
                    assert.equal(bigDoc.documentElement.textContent, text);
                });

                // DocumentFragment tests
                describe('DocumentFragment', () => {
                    it("createDocumentFragment basic", () => {
                        var xdoc = newDoc();
                        var fragment = xdoc.createDocumentFragment();

                        assert.equal(fragment.nodeType, 11);
                        assert.equal(fragment.nodeName, "#document-fragment");
                        assert.equal(fragment.parentNode, null);
                        assert.equal(fragment.ownerDocument, xdoc);
                    });

                    it("appendChild children to fragment", () => {
                        var xdoc = newDoc();
                        var fragment = xdoc.createDocumentFragment();

                        var text = xdoc.createTextNode("Hello");
                        var el = xdoc.createElement("span");
                        el.textContent = "World";

                        fragment.appendChild(text);
                        fragment.appendChild(el);

                        assert.equal(fragment.childNodes.length, 2);
                        assert.equal(fragment.firstChild.nodeValue, "Hello");
                        assert.equal(fragment.lastChild.tagName, "span");
                    });

                    it("appendChild fragment moves children", () => {
                        var xdoc = newDoc();
                        var root = xdoc.createElement("root");
                        xdoc.appendChild(root);

                        root.appendChild(xdoc.createElement("a"));
                        root.appendChild(xdoc.createElement("b"));

                        var fragment = xdoc.createDocumentFragment();
                        fragment.appendChild(xdoc.createElement("x"));
                        fragment.appendChild(xdoc.createElement("y"));

                        assert.equal(root.childNodes.length, 2);
                        assert.equal(fragment.childNodes.length, 2);

                        root.appendChild(fragment);

                        assert.equal(root.childNodes.length, 4);
                        assert.equal(fragment.childNodes.length, 0);
                        assert.equal(root.childNodes[2].tagName, "x");
                        assert.equal(root.childNodes[3].tagName, "y");
                    });

                    it("insertBefore with fragment", () => {
                        var xdoc = newDoc();
                        var root = xdoc.createElement("root");
                        xdoc.appendChild(root);

                        var a = xdoc.createElement("a");
                        var b = xdoc.createElement("b");
                        var c = xdoc.createElement("c");
                        root.appendChild(a);
                        root.appendChild(b);
                        root.appendChild(c);

                        var fragment = xdoc.createDocumentFragment();
                        fragment.appendChild(xdoc.createElement("x"));
                        fragment.appendChild(xdoc.createElement("y"));

                        root.insertBefore(fragment, b);

                        assert.equal(root.childNodes.length, 5);
                        assert.equal(root.childNodes[0].tagName, "a");
                        assert.equal(root.childNodes[1].tagName, "x");
                        assert.equal(root.childNodes[2].tagName, "y");
                        assert.equal(root.childNodes[3].tagName, "b");
                        assert.equal(root.childNodes[4].tagName, "c");
                    });

                    it("replaceChild with fragment", () => {
                        var xdoc = newDoc();
                        var root = xdoc.createElement("root");
                        xdoc.appendChild(root);

                        var a = xdoc.createElement("a");
                        var b = xdoc.createElement("b");
                        var c = xdoc.createElement("c");
                        root.appendChild(a);
                        root.appendChild(b);
                        root.appendChild(c);

                        var fragment = xdoc.createDocumentFragment();
                        fragment.appendChild(xdoc.createElement("x"));
                        fragment.appendChild(xdoc.createElement("y"));

                        root.replaceChild(fragment, b);

                        assert.equal(root.childNodes.length, 4);
                        assert.equal(root.childNodes[0].tagName, "a");
                        assert.equal(root.childNodes[1].tagName, "x");
                        assert.equal(root.childNodes[2].tagName, "y");
                        assert.equal(root.childNodes[3].tagName, "c");
                    });

                    it("fragment parentNode always null", () => {
                        var xdoc = newDoc();
                        var fragment = xdoc.createDocumentFragment();
                        var el = xdoc.createElement("test");
                        fragment.appendChild(el);

                        assert.equal(fragment.parentNode, null);
                        assert.equal(el.parentNode, fragment);
                    });
                });

                // importNode and adoptNode tests
                describe('importNode and adoptNode', () => {
                    it("importNode basic - shallow copy", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var elem = doc1.createElement("test");
                        elem.setAttribute("id", "myid");
                        var child = doc1.createElement("child");
                        elem.appendChild(child);

                        // Import without deep copy
                        var imported = doc2.importNode(elem, false);

                        assert.equal(imported.tagName, "test");
                        assert.equal(imported.getAttribute("id"), "myid");
                        assert.equal(imported.ownerDocument, doc2);
                        assert.equal(imported.childNodes.length, 0); // no children
                        // Original node unchanged
                        assert.equal(elem.ownerDocument, doc1);
                        assert.equal(elem.childNodes.length, 1);
                    });

                    it("importNode deep copy", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var elem = doc1.createElement("parent");
                        var child1 = doc1.createElement("child1");
                        var child2 = doc1.createElement("child2");
                        var grandchild = doc1.createElement("grandchild");
                        elem.appendChild(child1);
                        elem.appendChild(child2);
                        child1.appendChild(grandchild);

                        // Import with deep copy (default)
                        var imported = doc2.importNode(elem);

                        assert.equal(imported.tagName, "parent");
                        assert.equal(imported.ownerDocument, doc2);
                        assert.equal(imported.childNodes.length, 2);
                        assert.equal(imported.childNodes[0].tagName, "child1");
                        assert.equal(imported.childNodes[0].ownerDocument, doc2);
                        assert.equal(imported.childNodes[0].childNodes.length, 1);
                        assert.equal(imported.childNodes[0].childNodes[0].tagName, "grandchild");
                        assert.equal(imported.childNodes[1].tagName, "child2");
                        // Original unchanged
                        assert.equal(elem.ownerDocument, doc1);
                    });

                    it("importNode text node", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var text = doc1.createTextNode("Hello World");
                        var imported = doc2.importNode(text);

                        assert.equal(imported.nodeType, 3);
                        assert.equal(imported.textContent, "Hello World");
                        assert.equal(imported.ownerDocument, doc2);
                    });

                    it("importNode comment node", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var comment = doc1.createComment("This is a comment");
                        var imported = doc2.importNode(comment);

                        assert.equal(imported.nodeType, 8);
                        assert.equal(imported.data, "This is a comment");
                        assert.equal(imported.ownerDocument, doc2);
                    });

                    it("importNode cannot import document", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        assert.throws(() => {
                            doc2.importNode(doc1);
                        }, { name: 'NotSupportedError', number: 20011 });
                    });

                    it("adoptNode basic", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var elem = doc1.createElement("test");
                        elem.setAttribute("id", "myid");

                        var adopted = doc2.adoptNode(elem);

                        assert.equal(adopted, elem); // Same node object
                        assert.equal(adopted.ownerDocument, doc2);
                        assert.equal(adopted.getAttribute("id"), "myid");
                    });

                    it("adoptNode removes from parent", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var parent = doc1.createElement("parent");
                        var child = doc1.createElement("child");
                        parent.appendChild(child);
                        doc1.appendChild(parent);

                        assert.equal(parent.childNodes.length, 1);
                        assert.equal(child.parentNode, parent);

                        var adopted = doc2.adoptNode(child);

                        assert.equal(adopted, child);
                        assert.equal(adopted.ownerDocument, doc2);
                        assert.equal(adopted.parentNode, null);
                        assert.equal(parent.childNodes.length, 0);
                    });

                    it("adoptNode with children", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var elem = doc1.createElement("parent");
                        var child = doc1.createElement("child");
                        var grandchild = doc1.createElement("grandchild");
                        elem.appendChild(child);
                        child.appendChild(grandchild);

                        var adopted = doc2.adoptNode(elem);

                        assert.equal(adopted.ownerDocument, doc2);
                        assert.equal(adopted.childNodes[0].ownerDocument, doc2);
                        assert.equal(adopted.childNodes[0].childNodes[0].ownerDocument, doc2);
                    });

                    it("adoptNode cannot adopt document", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        assert.throws(() => {
                            doc2.adoptNode(doc1);
                        }, { name: 'NotSupportedError', number: 20011 });
                    });

                    it("adoptNode on detached node", () => {
                        var doc1 = newDoc();
                        var doc2 = newDoc();

                        var elem = doc1.createElement("detached");

                        var adopted = doc2.adoptNode(elem);

                        assert.equal(adopted, elem);
                        assert.equal(adopted.ownerDocument, doc2);
                    });
                });

                // template.content tests
                describe('template.content', () => {
                    it("returns DocumentFragment for template element", () => {
                        var doc = xml.parse('<html><body><template><p>Hello</p><p>World</p></template></body></html>', 'text/html');
                        var template = doc.body.firstChild;

                        assert.equal(template.tagName, "TEMPLATE");
                        assert.notEqual(template.content, null);
                        assert.equal(template.content.nodeType, 11);
                        assert.equal(template.content.nodeName, "#document-fragment");
                    });

                    it("content contains children", () => {
                        var doc = xml.parse('<html><body><template><span>A</span><span>B</span></template></body></html>', 'text/html');
                        var template = doc.body.firstChild;
                        var content = template.content;

                        assert.equal(content.childNodes.length, 2);
                        assert.equal(content.firstChild.tagName, "SPAN");
                        assert.equal(content.firstChild.textContent, "A");
                        assert.equal(content.lastChild.tagName, "SPAN");
                        assert.equal(content.lastChild.textContent, "B");
                    });

                    it("modifying content reflects in innerHTML", () => {
                        var doc = new xml.Document('text/html');
                        var template = doc.createElement('template');
                        template.innerHTML = '<div>Hello</div><script>alert(1)</script>';

                        assert.equal(template.innerHTML, '<div>Hello</div><script>alert(1)</script>');

                        // Remove script from content
                        var content = template.content;
                        var script = content.lastChild;
                        var warning = doc.createElement('pre');
                        warning.textContent = 'Blocked!';
                        script.replaceWith(warning);

                        assert.equal(template.innerHTML, '<div>Hello</div><pre>Blocked!</pre>');
                    });

                    it("content returns null for non-template elements", () => {
                        var doc = xml.parse('<html><body><div><p>Hello</p></div></body></html>', 'text/html');
                        var div = doc.body.firstChild;

                        assert.equal(div.content, null);
                    });

                    it("content returns null in XML mode", () => {
                        var xdoc = newDoc();
                        var template = xdoc.createElement("template");
                        template.appendChild(xdoc.createElement("child"));

                        assert.equal(template.content, null);
                    });

                    it("content can be inserted with appendChild", () => {
                        var doc = xml.parse('<html><body><template><p>Hello</p></template><div id="target"></div></body></html>', 'text/html');
                        var template = doc.body.firstChild;
                        var target = doc.getElementById('target');

                        assert.equal(target.innerHTML, "");
                        target.appendChild(template.content);
                        assert.equal(target.innerHTML, '<p>Hello</p>');
                    });

                    it("content can be inserted with insertBefore", () => {
                        var doc = xml.parse('<html><body><template><p>A</p><p>B</p></template><div id="target"><span>X</span></div></body></html>', 'text/html');
                        var template = doc.body.firstChild;
                        var target = doc.getElementById('target');
                        var refNode = target.firstChild;

                        target.insertBefore(template.content, refNode);
                        assert.equal(target.innerHTML, '<p>A</p><p>B</p><span>X</span>');
                    });

                    it("content can be inserted with insertAfter", () => {
                        var doc = xml.parse('<html><body><template><p>A</p><p>B</p></template><div id="target"><span>X</span></div></body></html>', 'text/html');
                        var template = doc.body.firstChild;
                        var target = doc.getElementById('target');
                        var refNode = target.firstChild;

                        target.insertAfter(template.content, refNode);
                        assert.equal(target.innerHTML, '<span>X</span><p>A</p><p>B</p>');
                    });

                    it("content can be inserted with replaceChild", () => {
                        var doc = xml.parse('<html><body><template><p>A</p><p>B</p></template><div id="target"><span>X</span></div></body></html>', 'text/html');
                        var template = doc.body.firstChild;
                        var target = doc.getElementById('target');
                        var oldChild = target.firstChild;

                        target.replaceChild(template.content, oldChild);
                        assert.equal(target.innerHTML, '<p>A</p><p>B</p>');
                    });
                });

                // classList (DOMTokenList) tests
                describe('classList', () => {
                    it("basic access", () => {
                        var doc = xml.parse('<div class="foo bar baz"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        assert.equal(div.classList.length, 3);
                        assert.equal(div.classList.value, "foo bar baz");
                        assert.equal(div.classList[0], "foo");
                        assert.equal(div.classList[1], "bar");
                        assert.equal(div.classList[2], "baz");
                        assert.equal(div.classList.item(0), "foo");
                        assert.equal(div.classList.item(3), null);
                    });

                    it("contains", () => {
                        var doc = xml.parse('<div class="foo bar"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        assert.equal(div.classList.contains("foo"), true);
                        assert.equal(div.classList.contains("bar"), true);
                        assert.equal(div.classList.contains("baz"), false);
                    });

                    it("add", () => {
                        var doc = xml.parse('<div class="foo"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        div.classList.add("bar");
                        assert.equal(div.className, "foo bar");

                        div.classList.add("baz", "qux");
                        assert.equal(div.className, "foo bar baz qux");

                        // Adding existing class should not duplicate
                        div.classList.add("foo");
                        assert.equal(div.className, "foo bar baz qux");
                    });

                    it("remove", () => {
                        var doc = xml.parse('<div class="foo bar baz qux"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        div.classList.remove("bar");
                        assert.equal(div.className, "foo baz qux");

                        div.classList.remove("foo", "qux");
                        assert.equal(div.className, "baz");

                        // Removing non-existent class should be no-op
                        div.classList.remove("notexist");
                        assert.equal(div.className, "baz");
                    });

                    it("toggle", () => {
                        var doc = xml.parse('<div class="foo bar"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        // Toggle existing off
                        assert.equal(div.classList.toggle("foo"), false);
                        assert.equal(div.className, "bar");

                        // Toggle non-existing on
                        assert.equal(div.classList.toggle("foo"), true);
                        assert.equal(div.className, "bar foo");
                    });

                    it("toggle with force", () => {
                        var doc = xml.parse('<div class="foo"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        // force=true adds if not present
                        assert.equal(div.classList.toggle("bar", true), true);
                        assert.equal(div.className, "foo bar");

                        // force=true keeps if present
                        assert.equal(div.classList.toggle("bar", true), true);
                        assert.equal(div.className, "foo bar");

                        // force=false removes if present
                        assert.equal(div.classList.toggle("bar", false), false);
                        assert.equal(div.className, "foo");

                        // force=false no-op if not present
                        assert.equal(div.classList.toggle("bar", false), false);
                        assert.equal(div.className, "foo");
                    });

                    it("replace", () => {
                        var doc = xml.parse('<div class="foo bar baz"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        assert.equal(div.classList.replace("bar", "replaced"), true);
                        assert.equal(div.className, "foo replaced baz");

                        assert.equal(div.classList.replace("notexist", "x"), false);
                        assert.equal(div.className, "foo replaced baz");
                    });

                    it("toString", () => {
                        var doc = xml.parse('<div class="foo bar"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        assert.equal(div.classList.toString(), "foo bar");
                    });

                    it("classList only in HTML mode", () => {
                        var xdoc = newDoc();
                        var e = xdoc.createElement("test");
                        // In XML mode, classList should throw or return undefined
                        assert.throws(() => {
                            var cl = e.classList;
                        }, { name: 'Error', number: 20009 });
                    });

                    it("classList reflects className changes", () => {
                        var doc = xml.parse('<div class="a"></div>', 'text/html');
                        var div = doc.body.firstChild;

                        div.className = "x y z";
                        assert.equal(div.classList.length, 3);
                        assert.equal(div.classList[0], "x");
                        assert.equal(div.classList[1], "y");
                        assert.equal(div.classList[2], "z");
                    });
                });
            });

            describe('append/prepend/before/after/replaceChildren', () => {
                describe('append()', () => {
                    it('should append single node', () => {
                        const doc = parseHtml('<html><body></body></html>');
                        const body = doc.body;
                        const div = doc.createElement('div');
                        body.append(div);
                        assert.equal(body.lastChild.tagName.toLowerCase(), 'div');
                    });

                    it('should append multiple nodes', () => {
                        const doc = parseHtml('<html><body></body></html>');
                        const body = doc.body;
                        const div1 = doc.createElement('div');
                        const div2 = doc.createElement('span');
                        body.append(div1, div2);
                        assert.equal(body.children.length, 2);
                        assert.equal(body.children[0].tagName.toLowerCase(), 'div');
                        assert.equal(body.children[1].tagName.toLowerCase(), 'span');
                    });

                    it('should append string as text node', () => {
                        const doc = parseHtml('<html><body></body></html>');
                        const body = doc.body;
                        body.append('Hello World');
                        assert.equal(body.textContent, 'Hello World');
                    });

                    it('should append mixed nodes and strings', () => {
                        const doc = parseHtml('<html><body></body></html>');
                        const body = doc.body;
                        const div = doc.createElement('div');
                        body.append('Text1', div, 'Text2');
                        assert.equal(body.childNodes.length, 3);
                        assert.equal(body.childNodes[0].nodeType, 3); // TEXT_NODE
                        assert.equal(body.childNodes[1].tagName.toLowerCase(), 'div');
                        assert.equal(body.childNodes[2].nodeType, 3); // TEXT_NODE
                    });
                });

                describe('prepend()', () => {
                    it('should prepend single node', () => {
                        const doc = parseHtml('<html><body><p>existing</p></body></html>');
                        const body = doc.body;
                        const div = doc.createElement('div');
                        body.prepend(div);
                        assert.equal(body.firstChild.tagName.toLowerCase(), 'div');
                    });

                    it('should prepend multiple nodes', () => {
                        const doc = parseHtml('<html><body><p>existing</p></body></html>');
                        const body = doc.body;
                        const div1 = doc.createElement('div');
                        const div2 = doc.createElement('span');
                        body.prepend(div1, div2);
                        assert.equal(body.children[0].tagName.toLowerCase(), 'div');
                        assert.equal(body.children[1].tagName.toLowerCase(), 'span');
                        assert.equal(body.children[2].tagName.toLowerCase(), 'p');
                    });

                    it('should prepend string as text node', () => {
                        const doc = parseHtml('<html><body><p>existing</p></body></html>');
                        const body = doc.body;
                        body.prepend('Hello');
                        assert.equal(body.firstChild.nodeType, 3); // TEXT_NODE
                        assert.equal(body.firstChild.nodeValue, 'Hello');
                    });
                });

                describe('before()', () => {
                    it('should insert node before element', () => {
                        const doc = parseHtml('<html><body><p id="ref">test</p></body></html>');
                        const p = doc.getElementById('ref');
                        const div = doc.createElement('div');
                        p.before(div);
                        assert.equal(doc.body.firstChild.tagName.toLowerCase(), 'div');
                    });

                    it('should insert multiple nodes before element', () => {
                        const doc = parseHtml('<html><body><p id="ref">test</p></body></html>');
                        const p = doc.getElementById('ref');
                        const div1 = doc.createElement('div');
                        const div2 = doc.createElement('span');
                        p.before(div1, div2);
                        assert.equal(doc.body.children[0].tagName.toLowerCase(), 'div');
                        assert.equal(doc.body.children[1].tagName.toLowerCase(), 'span');
                        assert.equal(doc.body.children[2].tagName.toLowerCase(), 'p');
                    });

                    it('should insert string as text node before element', () => {
                        const doc = parseHtml('<html><body><p id="ref">test</p></body></html>');
                        const p = doc.getElementById('ref');
                        p.before('Hello');
                        assert.equal(doc.body.firstChild.nodeType, 3); // TEXT_NODE
                        assert.equal(doc.body.firstChild.nodeValue, 'Hello');
                    });
                });

                describe('after()', () => {
                    it('should insert node after element', () => {
                        const doc = parseHtml('<html><body><p id="ref">test</p></body></html>');
                        const p = doc.getElementById('ref');
                        const div = doc.createElement('div');
                        p.after(div);
                        assert.equal(doc.body.lastChild.tagName.toLowerCase(), 'div');
                    });

                    it('should insert multiple nodes after element', () => {
                        const doc = parseHtml('<html><body><p id="ref">test</p></body></html>');
                        const p = doc.getElementById('ref');
                        const div1 = doc.createElement('div');
                        const div2 = doc.createElement('span');
                        p.after(div1, div2);
                        assert.equal(doc.body.children[0].tagName.toLowerCase(), 'p');
                        assert.equal(doc.body.children[1].tagName.toLowerCase(), 'div');
                        assert.equal(doc.body.children[2].tagName.toLowerCase(), 'span');
                    });

                    it('should insert string as text node after element', () => {
                        const doc = parseHtml('<html><body><p id="ref">test</p></body></html>');
                        const p = doc.getElementById('ref');
                        p.after('World');
                        assert.equal(doc.body.lastChild.nodeType, 3); // TEXT_NODE
                        assert.equal(doc.body.lastChild.nodeValue, 'World');
                    });
                });

                describe('replaceChildren()', () => {
                    it('should replace all children with new nodes', () => {
                        const doc = parseHtml('<html><body><p>old1</p><p>old2</p></body></html>');
                        const body = doc.body;
                        const div = doc.createElement('div');
                        body.replaceChildren(div);
                        assert.equal(body.children.length, 1);
                        assert.equal(body.firstChild.tagName.toLowerCase(), 'div');
                    });

                    it('should clear all children when called with no arguments', () => {
                        const doc = parseHtml('<html><body><p>old1</p><p>old2</p></body></html>');
                        const body = doc.body;
                        body.replaceChildren();
                        assert.equal(body.children.length, 0);
                    });

                    it('should replace with mixed nodes and strings', () => {
                        const doc = parseHtml('<html><body><p>old</p></body></html>');
                        const body = doc.body;
                        const div = doc.createElement('div');
                        body.replaceChildren('Text', div, 'More');
                        assert.equal(body.childNodes.length, 3);
                        assert.equal(body.childNodes[0].nodeValue, 'Text');
                        assert.equal(body.childNodes[1].tagName.toLowerCase(), 'div');
                        assert.equal(body.childNodes[2].nodeValue, 'More');
                    });
                });

                describe('replaceWith() with string', () => {
                    it('should replace element with string', () => {
                        const doc = parseHtml('<html><body><p id="old">remove me</p></body></html>');
                        const p = doc.getElementById('old');
                        p.replaceWith('Hello World');
                        assert.equal(doc.body.textContent, 'Hello World');
                        assert.equal(doc.body.firstChild.nodeType, 3);
                    });

                    it('should replace element with mixed nodes and strings', () => {
                        const doc = parseHtml('<html><body><p id="old">remove me</p></body></html>');
                        const p = doc.getElementById('old');
                        const span = doc.createElement('span');
                        p.replaceWith('Before', span, 'After');
                        assert.equal(doc.body.childNodes.length, 3);
                        assert.equal(doc.body.childNodes[0].nodeValue, 'Before');
                        assert.equal(doc.body.childNodes[1].tagName.toLowerCase(), 'span');
                        assert.equal(doc.body.childNodes[2].nodeValue, 'After');
                    });
                });
            });

            describe('insertAdjacent methods', () => {
                describe('insertAdjacentElement', () => {
                    it('beforebegin - inserts element before current element', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        const span = doc.createElement('span');
                        const result = ref.insertAdjacentElement('beforebegin', span);
                        assert.equal(result.tagName.toLowerCase(), 'span');
                        assert.equal(doc.body.firstChild.tagName.toLowerCase(), 'span');
                    });

                    it('afterbegin - inserts element as first child', () => {
                        const doc = parseHtml('<html><body><div id="ref"><p>existing</p></div></body></html>');
                        const ref = doc.getElementById('ref');
                        const span = doc.createElement('span');
                        ref.insertAdjacentElement('afterbegin', span);
                        assert.equal(ref.firstChild.tagName.toLowerCase(), 'span');
                    });

                    it('beforeend - inserts element as last child', () => {
                        const doc = parseHtml('<html><body><div id="ref"><p>existing</p></div></body></html>');
                        const ref = doc.getElementById('ref');
                        const span = doc.createElement('span');
                        ref.insertAdjacentElement('beforeend', span);
                        assert.equal(ref.lastChild.tagName.toLowerCase(), 'span');
                    });

                    it('afterend - inserts element after current element', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        const span = doc.createElement('span');
                        ref.insertAdjacentElement('afterend', span);
                        assert.equal(doc.body.lastChild.tagName.toLowerCase(), 'span');
                    });

                    it('is case-insensitive for position', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        const span = doc.createElement('span');
                        ref.insertAdjacentElement('BeforeEnd', span);
                        assert.equal(ref.lastChild.tagName.toLowerCase(), 'span');
                    });
                });

                describe('insertAdjacentText', () => {
                    it('beforebegin - inserts text before current element', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentText('beforebegin', 'Hello');
                        assert.equal(doc.body.firstChild.nodeType, 3);
                        assert.equal(doc.body.firstChild.nodeValue, 'Hello');
                    });

                    it('afterbegin - inserts text as first child', () => {
                        const doc = parseHtml('<html><body><div id="ref"><p>existing</p></div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentText('afterbegin', 'Hello');
                        assert.equal(ref.firstChild.nodeType, 3);
                        assert.equal(ref.firstChild.nodeValue, 'Hello');
                    });

                    it('beforeend - inserts text as last child', () => {
                        const doc = parseHtml('<html><body><div id="ref"><p>existing</p></div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentText('beforeend', 'World');
                        assert.equal(ref.lastChild.nodeType, 3);
                        assert.equal(ref.lastChild.nodeValue, 'World');
                    });

                    it('afterend - inserts text after current element', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentText('afterend', 'World');
                        assert.equal(doc.body.lastChild.nodeType, 3);
                        assert.equal(doc.body.lastChild.nodeValue, 'World');
                    });
                });

                describe('insertAdjacentHTML', () => {
                    it('beforebegin - inserts HTML before current element', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentHTML('beforebegin', '<span>new</span>');
                        assert.equal(doc.body.firstChild.tagName.toLowerCase(), 'span');
                    });

                    it('afterbegin - inserts HTML as first child', () => {
                        const doc = parseHtml('<html><body><div id="ref"><p>existing</p></div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentHTML('afterbegin', '<span>new</span>');
                        assert.equal(ref.firstChild.tagName.toLowerCase(), 'span');
                    });

                    it('beforeend - inserts HTML as last child', () => {
                        const doc = parseHtml('<html><body><div id="ref"><p>existing</p></div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentHTML('beforeend', '<span>new</span>');
                        assert.equal(ref.lastChild.tagName.toLowerCase(), 'span');
                    });

                    it('afterend - inserts HTML after current element', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentHTML('afterend', '<span>new</span>');
                        assert.equal(doc.body.lastChild.tagName.toLowerCase(), 'span');
                    });

                    it('inserts multiple elements from HTML', () => {
                        const doc = parseHtml('<html><body><div id="ref">content</div></body></html>');
                        const ref = doc.getElementById('ref');
                        ref.insertAdjacentHTML('beforeend', '<span>1</span><span>2</span>');
                        assert.equal(ref.children.length, 2);
                    });
                });
            });

            describe('Node comparison methods', () => {
                describe('compareDocumentPosition', () => {
                    it('returns 0 for same node', () => {
                        const doc = xml.parse('<root><item/></root>');
                        const item = doc.documentElement.firstChild;
                        assert.equal(item.compareDocumentPosition(item), 0);
                    });

                    it('returns FOLLOWING | CONTAINED_BY for child', () => {
                        const doc = xml.parse('<root><parent id="p"><child id="c"/></parent></root>');
                        const parent = doc.getElementById('p');
                        const child = doc.getElementById('c');
                        const pos = parent.compareDocumentPosition(child);
                        // FOLLOWING = 4, CONTAINED_BY = 16
                        assert.ok(pos & 4, 'should have FOLLOWING bit');
                        assert.ok(pos & 16, 'should have CONTAINED_BY bit');
                    });

                    it('returns PRECEDING | CONTAINS for parent', () => {
                        const doc = xml.parse('<root><parent id="p"><child id="c"/></parent></root>');
                        const parent = doc.getElementById('p');
                        const child = doc.getElementById('c');
                        const pos = child.compareDocumentPosition(parent);
                        // PRECEDING = 2, CONTAINS = 8
                        assert.ok(pos & 2, 'should have PRECEDING bit');
                        assert.ok(pos & 8, 'should have CONTAINS bit');
                    });

                    it('returns FOLLOWING for later sibling', () => {
                        const doc = xml.parse('<root><a id="a"/><b id="b"/></root>');
                        const a = doc.getElementById('a');
                        const b = doc.getElementById('b');
                        const pos = a.compareDocumentPosition(b);
                        assert.ok(pos & 4, 'should have FOLLOWING bit');
                    });

                    it('returns PRECEDING for earlier sibling', () => {
                        const doc = xml.parse('<root><a id="a"/><b id="b"/></root>');
                        const a = doc.getElementById('a');
                        const b = doc.getElementById('b');
                        const pos = b.compareDocumentPosition(a);
                        assert.ok(pos & 2, 'should have PRECEDING bit');
                    });
                });

                describe('isEqualNode', () => {
                    it('returns true for structurally equal nodes', () => {
                        const doc1 = xml.parse('<root><item id="1">hello</item></root>');
                        const doc2 = xml.parse('<root><item id="1">hello</item></root>');
                        assert.ok(doc1.documentElement.isEqualNode(doc2.documentElement));
                    });

                    it('returns false for different attributes', () => {
                        const doc1 = xml.parse('<root id="1"/>');
                        const doc2 = xml.parse('<root id="2"/>');
                        assert.ok(!doc1.documentElement.isEqualNode(doc2.documentElement));
                    });

                    it('returns false for different text content', () => {
                        const doc1 = xml.parse('<root>hello</root>');
                        const doc2 = xml.parse('<root>world</root>');
                        assert.ok(!doc1.documentElement.isEqualNode(doc2.documentElement));
                    });

                    it('returns false for different child count', () => {
                        const doc1 = xml.parse('<root><a/><b/></root>');
                        const doc2 = xml.parse('<root><a/></root>');
                        assert.ok(!doc1.documentElement.isEqualNode(doc2.documentElement));
                    });
                });

                describe('isSameNode', () => {
                    it('returns true for same reference', () => {
                        const doc = xml.parse('<root><item/></root>');
                        const item = doc.documentElement.firstChild;
                        assert.ok(item.isSameNode(item));
                    });

                    it('returns false for different nodes with same content', () => {
                        const doc1 = xml.parse('<root><item/></root>');
                        const doc2 = xml.parse('<root><item/></root>');
                        assert.ok(!doc1.documentElement.isSameNode(doc2.documentElement));
                    });
                });
            });

            describe('toggleAttribute', () => {
                it('adds attribute when not present (no force)', () => {
                    const doc = xml.parse('<root><button/></root>');
                    const btn = doc.documentElement.firstChild;
                    const result = btn.toggleAttribute('disabled');
                    assert.equal(result, true);
                    assert.ok(btn.hasAttribute('disabled'));
                });

                it('removes attribute when present (no force)', () => {
                    const doc = xml.parse('<root><button disabled=""/></root>');
                    const btn = doc.documentElement.firstChild;
                    const result = btn.toggleAttribute('disabled');
                    assert.equal(result, false);
                    assert.ok(!btn.hasAttribute('disabled'));
                });

                it('adds attribute when force is true and not present', () => {
                    const doc = xml.parse('<root><button/></root>');
                    const btn = doc.documentElement.firstChild;
                    const result = btn.toggleAttribute('hidden', true);
                    assert.equal(result, true);
                    assert.ok(btn.hasAttribute('hidden'));
                });

                it('keeps attribute when force is true and present', () => {
                    const doc = xml.parse('<root><button hidden=""/></root>');
                    const btn = doc.documentElement.firstChild;
                    const result = btn.toggleAttribute('hidden', true);
                    assert.equal(result, true);
                    assert.ok(btn.hasAttribute('hidden'));
                });

                it('removes attribute when force is false and present', () => {
                    const doc = xml.parse('<root><button hidden=""/></root>');
                    const btn = doc.documentElement.firstChild;
                    const result = btn.toggleAttribute('hidden', false);
                    assert.equal(result, false);
                    assert.ok(!btn.hasAttribute('hidden'));
                });

                it('does nothing when force is false and not present', () => {
                    const doc = xml.parse('<root><button/></root>');
                    const btn = doc.documentElement.firstChild;
                    const result = btn.toggleAttribute('hidden', false);
                    assert.equal(result, false);
                    assert.ok(!btn.hasAttribute('hidden'));
                });
            });
        }

    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
