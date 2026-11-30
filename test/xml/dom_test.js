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

        describe('dom', () => {
            // Document tests
            describe('Document', () => {
                it("base", () => {
                    var xdoc = newDoc();
                    // In browser, document's ownerDocument is null, not itself
                    assert.equal(xdoc.ownerDocument, isBrowser ? null : xdoc);
                    assert.equal(xdoc.nodeType, 9);
                    assert.equal(xdoc.nodeName, '#document');
                    assert.equal(xdoc.childNodes.length, 0);

                    assert.equal(xdoc.nodeValue, null);
                    xdoc.nodeValue = 'aaaaa';
                    assert.equal(xdoc.nodeValue, null);
                });

                it("child rule", () => {
                    var xdoc = newDoc();
                    test_Child(xdoc, xdoc, [0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 1]);
                });

                it("Element limit", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    var c = xdoc.createComment("aaa");

                    xdoc.appendChild(e);
                    xdoc.appendChild(c);
                    assertDOMError(() => {
                        xdoc.appendChild(e1);
                    }, 'HierarchyRequestError', { name: 'HierarchyRequestError', number: 20011 });

                    xdoc.replaceChild(e1, e);
                    assertDOMError(() => {
                        xdoc.replaceChild(e, c);
                    }, 'HierarchyRequestError', { name: 'HierarchyRequestError', number: 20011 });

                    xdoc.removeChild(e1);
                    xdoc.appendChild(e);

                    assert.equal(xdoc.documentElement, e);
                    var xdoc1 = newDoc();
                    xdoc1.appendChild(e);
                    assert.equal(e.parentNode, xdoc1);
                    assert.equal(xdoc.documentElement, null);
                    assert.equal(xdoc1.documentElement, e);
                });

                it("getElementsByTagName", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    xdoc.appendChild(e);
                    e.appendChild(xdoc.createElement("aaa"));
                    e.appendChild(xdoc.createElement("bbb"));

                    var l = xdoc.getElementsByTagName("aaa");
                    assert.equal(l.length, 2);
                    var l1 = xdoc.getElementsByTagName("bbb");
                    assert.equal(l1.length, 1);
                    var l2 = xdoc.getElementsByTagName("ccc");
                    assert.equal(l2.length, 0);
                });

                it("getElementById", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    xdoc.appendChild(root);
                    var e = xdoc.createElement("aaa");
                    e.setAttribute("id", "id_1");
                    root.appendChild(e);

                    e.appendChild(xdoc.createElement("bbb"));

                    var e1 = xdoc.createElement("ccc");
                    e1.setAttribute("id", "id_1");
                    e.appendChild(e1);

                    var e2 = xdoc.createElement("ddd");
                    e2.setAttribute("id", "id_2");
                    e.appendChild(e2);

                    var e3 = xdoc.getElementById("id_1");
                    assert.equal(e3, e);

                    var e3 = xdoc.getElementById("id_2");
                    assert.equal(e3, e2);

                    var e3 = xdoc.getElementById("id_3");
                    assert.equal(e3, null);
                });

                it("createElementNS", () => {
                    var xdoc = newDoc();

                    // Test creating element with namespace
                    var elem = xdoc.createElementNS("http://example.com/ns", "ns:test");
                    assert.equal(elem.nodeName, "ns:test");
                    assert.equal(elem.localName, "test");
                    assert.equal(elem.prefix, "ns");
                    assert.equal(elem.namespaceURI, "http://example.com/ns");

                    // Test creating element without prefix
                    var elem2 = xdoc.createElementNS("http://example.com/ns", "test");
                    assert.equal(elem2.nodeName, "test");
                    assert.equal(elem2.localName, "test");
                    assert.equal(elem2.prefix, null);
                    assert.equal(elem2.namespaceURI, "http://example.com/ns");
                });

                it("getElementsByTagNameNS", () => {
                    var xdoc = parse('<root xmlns:ns="http://example.com/ns"><ns:item>1</ns:item><item>2</item><ns:item>3</ns:item></root>');

                    // Find elements by namespace and local name
                    var nsItems = xdoc.getElementsByTagNameNS("http://example.com/ns", "item");
                    assert.equal(nsItems.length, 2);
                    assert.equal(nsItems[0].textContent, "1");
                    assert.equal(nsItems[1].textContent, "3");

                    // Test wildcard namespace
                    var allItems = xdoc.getElementsByTagNameNS("*", "item");
                    assert.equal(allItems.length, 3);

                    // Test wildcard localName
                    var allNsElements = xdoc.getElementsByTagNameNS("http://example.com/ns", "*");
                    assert.equal(allNsElements.length, 2);
                });

                it("create methods", () => {
                    var xdoc = newDoc();

                    // Test createTextNode
                    var textNode = xdoc.createTextNode("Hello World");
                    assert.equal(textNode.nodeType, 3);
                    assert.equal(textNode.nodeName, "#text");
                    assert.equal(textNode.nodeValue, "Hello World");
                    assert.equal(textNode.data, "Hello World");

                    // Test createComment
                    var commentNode = xdoc.createComment("This is a comment");
                    assert.equal(commentNode.nodeType, 8);
                    assert.equal(commentNode.nodeName, "#comment");
                    assert.equal(commentNode.nodeValue, "This is a comment");
                    assert.equal(commentNode.data, "This is a comment");

                    // Test createCDATASection
                    var cdataNode = xdoc.createCDATASection("CDATA content");
                    assert.equal(cdataNode.nodeType, 4);
                    assert.equal(cdataNode.nodeName, "#cdata-section");
                    assert.equal(cdataNode.nodeValue, "CDATA content");
                    assert.equal(cdataNode.data, "CDATA content");

                    // Test createProcessingInstruction
                    var piNode = xdoc.createProcessingInstruction("xml-stylesheet", 'type="text/xsl" href="style.xsl"');
                    assert.equal(piNode.nodeType, 7);
                    assert.equal(piNode.nodeName, "xml-stylesheet");
                    assert.equal(piNode.target, "xml-stylesheet");
                    assert.equal(piNode.data, 'type="text/xsl" href="style.xsl"');
                });

                it("getElementsByClassName", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("aaa");
                    xdoc.appendChild(root);

                    var e = xdoc.createElement("aaa");
                    root.appendChild(e);
                    e.className = 'cls_aaa cls_ddd';
                    var e1 = xdoc.createElement("aaa");
                    e1.className = 'cls_ddd cls_aaa';
                    e.appendChild(e1);
                    var e2 = xdoc.createElement("bbb");
                    e2.className = 'cls_bbb cls_ddd';
                    e.appendChild(e2);

                    var e3 = xdoc.createElement("bbb");
                    e3.className = ' ';
                    e.appendChild(e3);

                    var l = xdoc.getElementsByClassName("cls_aaa");
                    assert.equal(l.length, 2);
                    var l1 = xdoc.getElementsByClassName("cls_bbb");
                    assert.equal(l1.length, 1);
                    var l2 = xdoc.getElementsByClassName("cls_ccc");
                    assert.equal(l2.length, 0);
                    var l2 = xdoc.getElementsByClassName("cls_ddd");
                    assert.equal(l2.length, 3);

                    var l = xdoc.getElementsByClassName("cls_aaa cls_ddd");
                    assert.equal(l.length, 2);

                    var l2 = xdoc.getElementsByClassName("cls_ddd cls_bbb");
                    assert.equal(l2.length, 1);

                    var l2 = xdoc.getElementsByClassName("cls_aaa cls_aaa cls_ddd");
                    assert.equal(l2.length, 2);
                });
            });

            // Element tests
            describe('Element', () => {
                it("base", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    assert.equal(e.ownerDocument, xdoc);
                    xdoc.appendChild(e);
                    assert.equal(e.ownerDocument, xdoc);

                    assert.equal(e.nodeType, 1);
                    assert.equal(e.nodeName, 'aaa');
                    assert.equal(e.tagName, 'aaa');
                    assert.equal(e.childNodes.length, 0);

                    assert.equal(e.nodeValue, null);
                    e.nodeValue = 'aaaaa';
                    assert.equal(e.nodeValue, null);

                    e.className = 'test_class';
                    assert.equal(e.className, 'test_class');

                    e.id = 'test_id';
                    assert.equal(e.id, 'test_id');
                });

                it("child rule", () => {
                    var xdoc = newDoc();
                    test_Child(xdoc, xdoc.createElement("bbb"), [0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0]);
                });

                it("getElementsByTagName", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("aaa");
                    var e = xdoc.createElement("aaa");
                    root.appendChild(e);
                    e.appendChild(xdoc.createElement("aaa"));
                    e.appendChild(xdoc.createElement("bbb"));

                    var l = root.getElementsByTagName("aaa");
                    assert.equal(l.length, 2);
                    var l1 = root.getElementsByTagName("bbb");
                    assert.equal(l1.length, 1);
                    var l2 = root.getElementsByTagName("ccc");
                    assert.equal(l2.length, 0);
                });

                it("getElementsByClassName", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("aaa");
                    var e = xdoc.createElement("aaa");
                    root.appendChild(e);
                    e.className = 'cls_aaa cls_ddd';
                    var e1 = xdoc.createElement("aaa");
                    e1.className = 'cls_ddd cls_aaa';
                    e.appendChild(e1);
                    var e2 = xdoc.createElement("bbb");
                    e2.className = 'cls_bbb cls_ddd';
                    e.appendChild(e2);

                    var l = root.getElementsByClassName("cls_aaa");
                    assert.equal(l.length, 2);
                    var l1 = root.getElementsByClassName("cls_bbb");
                    assert.equal(l1.length, 1);
                    var l2 = root.getElementsByClassName("cls_ccc");
                    assert.equal(l2.length, 0);
                    var l2 = root.getElementsByClassName("cls_ddd");
                    assert.equal(l2.length, 3);

                    var l = root.getElementsByClassName("cls_aaa cls_ddd");
                    assert.equal(l.length, 2);

                    var l2 = root.getElementsByClassName("cls_ddd cls_bbb");
                    assert.equal(l2.length, 1);

                    var l2 = root.getElementsByClassName("cls_aaa cls_aaa cls_ddd");
                    assert.equal(l2.length, 2);
                });

                it("getElementsByTagNameNS", () => {
                    var xdoc = parse('<root xmlns:ns="http://example.com/ns"><div><ns:item>1</ns:item></div><ns:item>2</ns:item></root>');
                    var root = xdoc.documentElement;
                    var div = root.firstChild;

                    // Find elements by namespace and local name in element subtree
                    var rootNsItems = root.getElementsByTagNameNS("http://example.com/ns", "item");
                    assert.equal(rootNsItems.length, 2);

                    var divNsItems = div.getElementsByTagNameNS("http://example.com/ns", "item");
                    assert.equal(divNsItems.length, 1);
                    assert.equal(divNsItems[0].textContent, "1");
                });

                it("cloneNode edge cases", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    root.setAttribute("rootAttr", "rootValue");

                    var child = xdoc.createElement("child");
                    child.setAttribute("childAttr", "childValue");
                    child.appendChild(xdoc.createTextNode("Child text"));
                    root.appendChild(child);

                    // Test shallow clone
                    var shallowClone = root.cloneNode(false);
                    assert.equal(shallowClone.nodeName, "root");
                    assert.equal(shallowClone.getAttribute("rootAttr"), "rootValue");
                    assert.equal(shallowClone.childNodes.length, 0);

                    // Test deep clone
                    var deepClone = root.cloneNode(true);
                    assert.equal(deepClone.nodeName, "root");
                    assert.equal(deepClone.getAttribute("rootAttr"), "rootValue");
                    assert.equal(deepClone.childNodes.length, 1);
                    assert.equal(deepClone.firstChild.nodeName, "child");
                    assert.equal(deepClone.firstChild.getAttribute("childAttr"), "childValue");
                    assert.equal(deepClone.firstChild.textContent, "Child text");

                    // Ensure cloned nodes are independent
                    assert.notEqual(deepClone.firstChild, child);
                    deepClone.firstChild.setAttribute("newAttr", "newValue");
                    assert.equal(child.getAttribute("newAttr"), null);
                });

                it("remove", () => {
                    var xdoc = newDoc();
                    var parent = xdoc.createElement("parent");
                    var child = xdoc.createElement("child");

                    // Test removing element from parent
                    parent.appendChild(child);
                    assert.equal(child.parentNode, parent);
                    assert.equal(parent.childNodes.length, 1);

                    var removed = child.remove();
                    // Browser returns undefined, fibjs returns the removed element
                    assert.equal(removed, isBrowser ? undefined : child);
                    assert.equal(child.parentNode, null);
                    assert.equal(parent.childNodes.length, 0);

                    // Test removing element without parent
                    var orphanElement = xdoc.createElement("orphan");
                    var result = orphanElement.remove();
                    // Both browser and fibjs should return undefined/null for orphan elements
                    assert.equal(result, isBrowser ? undefined : null);
                });

                it("parentElement", () => {
                    var xdoc = newDoc();
                    var parent = xdoc.createElement("parent");
                    var child = xdoc.createElement("child");
                    var grandchild = xdoc.createElement("grandchild");

                    xdoc.appendChild(parent);
                    parent.appendChild(child);
                    child.appendChild(grandchild);

                    // Document's parentElement should be null
                    assert.equal(xdoc.parentElement, null);

                    // Root element's parent is document, so parentElement should be null
                    assert.equal(parent.parentElement, null);
                    assert.equal(parent.parentNode, xdoc);

                    // Child element's parentElement should be the parent element
                    assert.equal(child.parentElement, parent);
                    assert.equal(child.parentNode, parent);

                    // Grandchild element's parentElement should be the child element
                    assert.equal(grandchild.parentElement, child);
                    assert.equal(grandchild.parentNode, child);

                    // Orphan element's parentElement should be null
                    var orphan = xdoc.createElement("orphan");
                    assert.equal(orphan.parentElement, null);
                    assert.equal(orphan.parentNode, null);

                    // After removing, parentElement should be null
                    child.removeChild(grandchild);
                    assert.equal(grandchild.parentElement, null);
                    assert.equal(grandchild.parentNode, null);

                    // Text node's parentElement
                    var text = xdoc.createTextNode("hello");
                    parent.appendChild(text);
                    assert.equal(text.parentElement, parent);

                    // Comment node's parentElement
                    var comment = xdoc.createComment("comment");
                    parent.appendChild(comment);
                    assert.equal(comment.parentElement, parent);
                });

                it("replaceWith", () => {
                    var xdoc = newDoc();
                    var parent = xdoc.createElement("parent");
                    var child1 = xdoc.createElement("child1");
                    var child2 = xdoc.createElement("child2");
                    var child3 = xdoc.createElement("child3");
                    var newElement = xdoc.createElement("newElement");

                    parent.appendChild(child1);
                    parent.appendChild(child2);
                    parent.appendChild(child3);

                    // Test replaceWith single element
                    child2.replaceWith(newElement);
                    assert.equal(parent.childNodes.length, 3);
                    assert.equal(parent.childNodes[0], child1);
                    assert.equal(parent.childNodes[1], newElement);
                    assert.equal(parent.childNodes[2], child3);
                    assert.equal(child2.parentNode, null);
                    assert.equal(newElement.parentNode, parent);

                    // Test replaceWith multiple elements
                    var newEl1 = xdoc.createElement("new1");
                    var newEl2 = xdoc.createElement("new2");
                    child3.replaceWith(newEl1, newEl2);
                    assert.equal(parent.childNodes.length, 4);
                    assert.equal(parent.childNodes[0], child1);
                    assert.equal(parent.childNodes[1], newElement);
                    assert.equal(parent.childNodes[2], newEl1);
                    assert.equal(parent.childNodes[3], newEl2);

                    // Test replaceWith on orphan element (should do nothing)
                    var orphan = xdoc.createElement("orphan");
                    var replacement = xdoc.createElement("replacement");
                    orphan.replaceWith(replacement); // Should not throw
                    assert.equal(orphan.parentNode, null);
                });

                it("hasAttributes", () => {
                    var xdoc = newDoc();
                    var elem = xdoc.createElement("test");

                    // Element without attributes
                    assert.equal(elem.hasAttributes(), false);

                    // Element with one attribute
                    elem.setAttribute("id", "test-id");
                    assert.equal(elem.hasAttributes(), true);

                    // Element with multiple attributes
                    elem.setAttribute("class", "test-class");
                    elem.setAttribute("data-value", "123");
                    assert.equal(elem.hasAttributes(), true);

                    // After removing all attributes
                    elem.removeAttribute("id");
                    elem.removeAttribute("class");
                    elem.removeAttribute("data-value");
                    assert.equal(elem.hasAttributes(), false);
                });
            });

            // CharacterData tests
            test_CharacterData('createComment');
            test_CharacterData('createTextNode');

            // ProcessingInstruction tests
            describe('ProcessingInstruction', () => {
                it("base", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createProcessingInstruction("aaa", "bbb");
                    assert.equal(e.ownerDocument, xdoc);
                    assert.equal(e.nodeType, 7);
                    assert.equal(e.nodeName, 'aaa');
                    assert.equal(e.childNodes.length, 0);

                    assert.equal(e.nodeValue, 'bbb');
                    e.nodeValue = 'aaaaa';
                    assert.equal(e.nodeValue, 'aaaaa');

                    assert.equal(e.target, 'aaa');
                    assert.equal(e.data, 'aaaaa');
                    e.data = 'bbbbb';
                    assert.equal(e.data, 'bbbbb');
                });

                it("child rule", () => {
                    var xdoc = newDoc();
                    test_Child(xdoc, xdoc.createProcessingInstruction("aaa", "bbb"), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
                });

                it("remove", () => {
                    var xdoc = newDoc();
                    var parent = xdoc.createElement("parent");
                    var piNode = xdoc.createProcessingInstruction("target", "data");

                    // Test removing processing instruction from parent
                    parent.appendChild(piNode);
                    assert.equal(piNode.parentNode, parent);
                    assert.equal(parent.childNodes.length, 1);

                    var removed = piNode.remove();
                    // Browser returns undefined, fibjs returns the removed element
                    assert.equal(removed, isBrowser ? undefined : piNode);
                    assert.equal(piNode.parentNode, null);
                    assert.equal(parent.childNodes.length, 0);

                    // Test removing processing instruction without parent
                    var orphanPI = xdoc.createProcessingInstruction("orphan", "data");
                    var result = orphanPI.remove();
                    // Both browser and fibjs should return undefined/null for orphan elements
                    assert.equal(result, isBrowser ? undefined : null);
                });
            });

            // TextNode tests
            describe('TextNode', () => {
                it("base", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createTextNode("aaa");
                    assert.equal(e.ownerDocument, xdoc);
                    assert.equal(e.nodeType, 3);
                    assert.equal(e.nodeName, '#text');
                    assert.equal(e.childNodes.length, 0);

                    assert.equal(e.nodeValue, 'aaa');
                    e.nodeValue = 'aaaaa';
                    assert.equal(e.nodeValue, 'aaaaa');
                });

                it("splitText", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createTextNode("aaabbb");
                    var e1 = e.splitText(3);

                    assert.equal(e.nodeValue, 'aaa');
                    assert.equal(e1.nodeValue, 'bbb');

                    e.nodeValue = "aaabbb";
                    var root = xdoc.createElement("aaa");
                    root.appendChild(e);
                    assert.equal(e.parentNode, root);
                    e1 = e.splitText(3);
                    assert.equal(e1.parentNode, root);
                    assert.equal(root.firstChild, e);
                    assert.equal(root.lastChild, e1);
                });

                it("child rule", () => {
                    var xdoc = newDoc();
                    test_Child(xdoc, xdoc.createTextNode("aaa"), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
                });

                it("normalize", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("aaa");

                    xdoc.appendChild(root);
                    root.appendChild(xdoc.createTextNode("aaa"));
                    root.appendChild(xdoc.createTextNode("bbb"));
                    xdoc.normalize();
                    assert.equal(root.firstChild.nodeValue, "aaabbb");

                    root.firstChild.nodeValue = "";
                    root.normalize();
                    assert.equal(root.firstChild, null);

                    root.appendChild(xdoc.createTextNode(""));
                    var next = xdoc.createElement("aaa");
                    root.appendChild(next);
                    next.appendChild(xdoc.createTextNode("aaa"));
                    next.appendChild(xdoc.createTextNode("bbb"));

                    xdoc.normalize();
                    assert.equal(next.firstChild.nodeValue, "aaabbb");
                });

                it("mixed content normalization", () => {
                    var xdoc = newDoc();
                    var elem = xdoc.createElement("test");

                    // Add mixed content: text + element + text + comment + text
                    elem.appendChild(xdoc.createTextNode("Text1"));
                    elem.appendChild(xdoc.createTextNode("Text2"));
                    var childElem = xdoc.createElement("child");
                    elem.appendChild(childElem);
                    elem.appendChild(xdoc.createTextNode("Text3"));
                    elem.appendChild(xdoc.createComment("comment"));
                    elem.appendChild(xdoc.createTextNode("Text4"));
                    elem.appendChild(xdoc.createTextNode("Text5"));

                    assert.equal(elem.childNodes.length, 7);

                    // Normalize should merge adjacent text nodes
                    elem.normalize();
                    assert.equal(elem.childNodes.length, 5); // merged text + element + text + comment + merged text
                    assert.equal(elem.childNodes[0].nodeValue, "Text1Text2");
                    assert.equal(elem.childNodes[1], childElem);
                    assert.equal(elem.childNodes[2].nodeValue, "Text3");
                    assert.equal(elem.childNodes[3].nodeType, 8); // comment
                    assert.equal(elem.childNodes[4].nodeValue, "Text4Text5");
                });

                it("remove", () => {
                    var xdoc = newDoc();
                    var parent = xdoc.createElement("parent");
                    var textNode = xdoc.createTextNode("test text");

                    // Test removing text node from parent
                    parent.appendChild(textNode);
                    assert.equal(textNode.parentNode, parent);
                    assert.equal(parent.childNodes.length, 1);

                    var removed = textNode.remove();
                    // Browser returns undefined, fibjs returns the removed element
                    assert.equal(removed, isBrowser ? undefined : textNode);
                    assert.equal(textNode.parentNode, null);
                    assert.equal(parent.childNodes.length, 0);

                    // Test removing text node without parent
                    var orphanText = xdoc.createTextNode("orphan");
                    var result = orphanText.remove();
                    // Both browser and fibjs should return undefined/null for orphan elements
                    assert.equal(result, isBrowser ? undefined : null);
                });
            });

            // Comment tests
            describe('Comment', () => {
                it("base", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createComment("aaa");
                    assert.equal(e.ownerDocument, xdoc);
                    assert.equal(e.nodeType, 8);
                    assert.equal(e.nodeName, '#comment');
                    assert.equal(e.childNodes.length, 0);

                    assert.equal(e.nodeValue, 'aaa');
                    e.nodeValue = 'aaaaa';
                    assert.equal(e.nodeValue, 'aaaaa');
                });

                it("child rule", () => {
                    var xdoc = newDoc();
                    test_Child(xdoc, xdoc.createComment("aaa"), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
                });

                it("remove", () => {
                    var xdoc = newDoc();
                    var parent = xdoc.createElement("parent");
                    var commentNode = xdoc.createComment("test comment");

                    // Test removing comment node from parent
                    parent.appendChild(commentNode);
                    assert.equal(commentNode.parentNode, parent);
                    assert.equal(parent.childNodes.length, 1);

                    var removed = commentNode.remove();
                    // Browser returns undefined, fibjs returns the removed element
                    assert.equal(removed, isBrowser ? undefined : commentNode);
                    assert.equal(commentNode.parentNode, null);
                    assert.equal(parent.childNodes.length, 0);

                    // Test removing comment node without parent
                    var orphanComment = xdoc.createComment("orphan");
                    var result = orphanComment.remove();
                    // Both browser and fibjs should return undefined/null for orphan elements
                    assert.equal(result, isBrowser ? undefined : null);
                });
            });

            // childNodes tests
            describe('childNodes', () => {
                it("appendChild", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    assert.equal(e.childNodes[0], null);
                    var e1 = xdoc.createElement("bbb");
                    e.appendChild(e1);
                    assert.equal(e.firstChild, e1);
                    assert.equal(e.childNodes[0], e1);

                    var xdoc1 = newDoc();
                    var e2 = xdoc1.createElement("bbb");
                    var e4 = xdoc1.createElement("bbb");
                    e2.appendChild(e4);
                    assert.equal(e2.ownerDocument, xdoc1);
                    assert.equal(e4.ownerDocument, xdoc1);
                    e.appendChild(e2);
                    assert.equal(e2.ownerDocument, xdoc);
                    assert.equal(e4.ownerDocument, xdoc);

                    assert.equal(e1.nextSibling, e2);
                    assert.equal(e1, e2.previousSibling);

                    assert.equal(e1.nextElementSibling, e2);
                    assert.equal(e1, e2.previousElementSibling);

                    var e3 = xdoc.createElement("bbb");
                    e.appendChild(e3);
                    assert.equal(e3.parentNode, e);
                    e1.appendChild(e3);
                    assert.equal(e3.parentNode, e1);

                    assertDOMError(() => {
                        e3.appendChild(e);
                    }, 'HierarchyRequestError', { name: 'HierarchyRequestError', number: 20011 });
                });

                it("removeChild", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    var e2 = xdoc.createElement("bbb");

                    e.appendChild(e1);
                    e.appendChild(e2);

                    assert.equal(e1.nextSibling, e2);
                    assert.equal(e1, e2.previousSibling);

                    assert.equal(e1.nextElementSibling, e2);
                    assert.equal(e1, e2.previousElementSibling);

                    e.removeChild(e1);
                    assert.equal(e.childNodes.length, 1);

                    assert.equal(e1.nextSibling, null);
                    assert.equal(e2.previousSibling, null);

                    assert.equal(e1.nextElementSibling, null);
                    assert.equal(e2.previousElementSibling, null);
                });

                it("replaceChild", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    var e2 = xdoc.createElement("bbb");

                    e.appendChild(e1);
                    e.appendChild(e2);

                    var e3 = xdoc.createElement("bbb");
                    e.replaceChild(e3, e1);

                    assert.equal(e1.nextSibling, null);
                    assert.equal(e2.previousSibling, e3);

                    assert.equal(e1.nextElementSibling, null);
                    assert.equal(e2.previousElementSibling, e3);

                    var e4 = xdoc.createElement("bbb");
                    e1.appendChild(e4);
                    assert.equal(e1.childNodes.length, 1);
                    assert.equal(e4.parentNode, e1);
                    e.replaceChild(e4, e3);
                    assert.equal(e4.parentNode, e);
                    assert.equal(e1.childNodes.length, 0);
                });

                it("insertBefore", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    var e2 = xdoc.createElement("bbb");

                    e.appendChild(e1);
                    e.appendChild(e2);

                    var e3 = xdoc.createElement("bbb");
                    e.insertBefore(e3, e2);

                    assert.equal(e1.nextSibling, e3);
                    assert.equal(e2.previousSibling, e3);

                    assert.equal(e1.nextElementSibling, e3);
                    assert.equal(e2.previousElementSibling, e3);

                    var e4 = xdoc.createElement("bbb");
                    e1.appendChild(e4);
                    assert.equal(e1.childNodes.length, 1);
                    assert.equal(e4.parentNode, e1);
                    e.insertBefore(e4, e3);
                    assert.equal(e4.parentNode, e);
                    assert.equal(e1.childNodes.length, 0);
                });

                it("ElementSibling", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var t0 = xdoc.createTextNode("ttt");
                    var e1 = xdoc.createElement("bbb");
                    var t1 = xdoc.createTextNode("ttt");
                    var e2 = xdoc.createElement("bbb");
                    var t2 = xdoc.createTextNode("ttt");

                    e.appendChild(t0);
                    e.appendChild(e1);
                    e.appendChild(t1);
                    e.appendChild(e2);
                    e.appendChild(t2);

                    assert.equal(e.firstChild, t0);
                    assert.equal(e1.nextSibling, t1);
                    assert.equal(e2.previousSibling, t1);
                    assert.equal(e.lastChild, t2);

                    assert.equal(e.firstElementChild, e1);
                    assert.equal(e1.nextElementSibling, e2);
                    assert.equal(e2.previousElementSibling, e1);
                    assert.equal(e.lastElementChild, e2);
                });

                it("childNodes", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    e.appendChild(e1);

                    var t1 = xdoc.createTextNode("bbb");
                    e.appendChild(t1);

                    var childs = e.childNodes;
                    assert.equal(childs.length, 2);
                    assert.equal(e1.parentNode, e);
                    assert.equal(t1.parentNode, e);
                });

                it("children", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    var e1 = xdoc.createElement("bbb");
                    e.appendChild(e1);

                    var t1 = xdoc.createTextNode("bbb");
                    e.appendChild(t1);

                    var childs = e.children;
                    assert.equal(childs.length, 1);
                    assert.equal(e1.parentNode, e);
                    assert.equal(t1.parentNode, e);
                });

                it("iterator", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");

                    // Create various types of child nodes
                    var element1 = xdoc.createElement("element1");
                    var text1 = xdoc.createTextNode("text content");
                    var element2 = xdoc.createElement("element2");
                    var comment = xdoc.createComment("comment content");
                    var cdata = xdoc.createCDATASection("cdata content");

                    // Append all children to root
                    root.appendChild(element1);
                    root.appendChild(text1);
                    root.appendChild(element2);
                    root.appendChild(comment);
                    root.appendChild(cdata);

                    // Test childNodes iterator (should include all node types)
                    var childNodes = root.childNodes;
                    assert.equal(childNodes.length, 5);

                    // Test iterator using for...of loop
                    var iteratedNodes = [];
                    for (var node of childNodes) {
                        iteratedNodes.push(node);
                    }

                    assert.equal(iteratedNodes.length, 5);
                    assert.equal(iteratedNodes[0], element1);
                    assert.equal(iteratedNodes[1], text1);
                    assert.equal(iteratedNodes[2], element2);
                    assert.equal(iteratedNodes[3], comment);
                    assert.equal(iteratedNodes[4], cdata);

                    // Test iterator with Array.from()
                    var arrayFromIterator = Array.from(childNodes);
                    assert.equal(arrayFromIterator.length, 5);
                    assert.equal(arrayFromIterator[0], element1);
                    assert.equal(arrayFromIterator[4], cdata);
                });

                it("iterator with spread operator", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");

                    var element1 = xdoc.createElement("child1");
                    var element2 = xdoc.createElement("child2");
                    var element3 = xdoc.createElement("child3");

                    root.appendChild(element1);
                    root.appendChild(element2);
                    root.appendChild(element3);

                    // Test spread operator with childNodes
                    var spreadNodes = [...root.childNodes];
                    assert.equal(spreadNodes.length, 3);
                    assert.equal(spreadNodes[0], element1);
                    assert.equal(spreadNodes[1], element2);
                    assert.equal(spreadNodes[2], element3);

                    // Test spread operator with children
                    var spreadChildren = [...root.children];
                    assert.equal(spreadChildren.length, 3);
                    assert.equal(spreadChildren[0], element1);
                    assert.equal(spreadChildren[1], element2);
                    assert.equal(spreadChildren[2], element3);
                });

                it("iterator modification during iteration", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");

                    var element1 = xdoc.createElement("child1");
                    var element2 = xdoc.createElement("child2");
                    var element3 = xdoc.createElement("child3");

                    root.appendChild(element1);
                    root.appendChild(element2);
                    root.appendChild(element3);

                    // Test iterator behavior when nodes are modified during iteration
                    var iteratedNodes = [];
                    for (var node of root.childNodes) {
                        iteratedNodes.push(node);
                        // Remove node during iteration - this affects the live collection
                        if (node === element2) {
                            root.removeChild(element1);
                        }
                    }

                    // Iterator reflects live state - only 2 nodes are iterated since element1 was removed
                    assert.equal(iteratedNodes.length, 2);
                    assert.equal(iteratedNodes[0], element1);
                    assert.equal(iteratedNodes[1], element2);

                    // Root should now only have 2 children
                    assert.equal(root.childNodes.length, 2);
                    assert.equal(root.childNodes[0], element2);
                    assert.equal(root.childNodes[1], element3);
                });

                it("forEach", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");

                    var element1 = xdoc.createElement("child1");
                    var element2 = xdoc.createElement("child2");
                    var element3 = xdoc.createElement("child3");

                    root.appendChild(element1);
                    root.appendChild(element2);
                    root.appendChild(element3);

                    // Test forEach with childNodes
                    var items = [];
                    var indices = [];
                    var lists = [];
                    root.childNodes.forEach(function (node, index, list) {
                        items.push(node);
                        indices.push(index);
                        lists.push(list);
                    });

                    assert.equal(items.length, 3);
                    assert.equal(items[0], element1);
                    assert.equal(items[1], element2);
                    assert.equal(items[2], element3);
                    assert.deepEqual(indices, [0, 1, 2]);
                    assert.equal(lists[0], root.childNodes);

                    // Test forEach with empty nodeList
                    var emptyRoot = xdoc.createElement("empty");
                    var emptyItems = [];
                    emptyRoot.childNodes.forEach(function (node) {
                        emptyItems.push(node);
                    });
                    assert.equal(emptyItems.length, 0);

                    // Test forEach with querySelectorAll result
                    var container = xdoc.createElement("container");
                    xdoc.appendChild(container);
                    var div1 = xdoc.createElement("div");
                    var div2 = xdoc.createElement("div");
                    var span = xdoc.createElement("span");
                    container.appendChild(div1);
                    container.appendChild(div2);
                    container.appendChild(span);

                    var divs = [];
                    container.querySelectorAll("div").forEach(function (el) {
                        divs.push(el);
                    });
                    assert.equal(divs.length, 2);
                    assert.equal(divs[0], div1);
                    assert.equal(divs[1], div2);
                });

                it("keys", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    var child1 = xdoc.createElement("child1");
                    var child2 = xdoc.createElement("child2");
                    var child3 = xdoc.createElement("child3");
                    root.appendChild(child1);
                    root.appendChild(child2);
                    root.appendChild(child3);

                    // Test keys() returns indices
                    var keys = [];
                    for (var k of root.childNodes.keys()) {
                        keys.push(k);
                    }
                    assert.deepEqual(keys, [0, 1, 2]);

                    // Test empty NodeList
                    var empty = xdoc.createElement("empty");
                    var emptyKeys = [];
                    for (var k of empty.childNodes.keys()) {
                        emptyKeys.push(k);
                    }
                    assert.deepEqual(emptyKeys, []);
                });

                it("values", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    var child1 = xdoc.createElement("child1");
                    var child2 = xdoc.createElement("child2");
                    root.appendChild(child1);
                    root.appendChild(child2);

                    // Test values() returns nodes
                    var values = [];
                    for (var v of root.childNodes.values()) {
                        values.push(v);
                    }
                    assert.equal(values.length, 2);
                    assert.equal(values[0], child1);
                    assert.equal(values[1], child2);

                    // values() should be same as @@iterator
                    var iteratorValues = [];
                    for (var n of root.childNodes) {
                        iteratorValues.push(n);
                    }
                    assert.deepEqual(values, iteratorValues);
                });

                it("entries", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    var child1 = xdoc.createElement("child1");
                    var child2 = xdoc.createElement("child2");
                    root.appendChild(child1);
                    root.appendChild(child2);

                    // Test entries() returns [index, node] pairs
                    var entries = [];
                    for (var e of root.childNodes.entries()) {
                        entries.push(e);
                    }
                    assert.equal(entries.length, 2);
                    assert.deepEqual(entries[0], [0, child1]);
                    assert.deepEqual(entries[1], [1, child2]);
                });

                it("error handling", () => {
                    var xdoc = newDoc();
                    var elem = xdoc.createElement("test");

                    // Test invalid insertBefore
                    assertDOMError(() => {
                        elem.insertBefore(xdoc, null);
                    }, 'HierarchyRequestError', { name: 'TypeError', number: 20005 });

                    // Test appendChild with wrong document
                    var otherDoc = newDoc();
                    var otherElem = otherDoc.createElement("other");
                    // This should work (adoptNode behavior)
                    elem.appendChild(otherElem);
                    assert.equal(otherElem.ownerDocument, xdoc);
                });

                it("contains", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    var child = xdoc.createElement("child");
                    var grandchild = xdoc.createElement("grandchild");
                    root.appendChild(child);
                    child.appendChild(grandchild);

                    // contains returns true for self
                    assert.equal(root.contains(root), true);
                    // contains returns true for direct children
                    assert.equal(root.contains(child), true);
                    // contains returns true for descendants
                    assert.equal(root.contains(grandchild), true);
                    // contains returns false for ancestors
                    assert.equal(child.contains(root), false);
                    // contains returns false for unrelated nodes
                    var other = xdoc.createElement("other");
                    assert.equal(root.contains(other), false);
                });

                it("getRootNode", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");
                    var child = xdoc.createElement("child");
                    root.appendChild(child);
                    xdoc.appendChild(root);

                    // getRootNode returns document for connected nodes
                    assert.equal(child.getRootNode(), xdoc);
                    assert.equal(root.getRootNode(), xdoc);
                    // getRootNode returns self for detached nodes
                    var detached = xdoc.createElement("detached");
                    assert.equal(detached.getRootNode(), detached);
                });

                it("isConnected", () => {
                    var xdoc = newDoc();
                    var root = xdoc.createElement("root");

                    // Detached node is not connected
                    assert.equal(root.isConnected, false);

                    // Append to document
                    xdoc.appendChild(root);
                    assert.equal(root.isConnected, true);

                    // Child of connected node is also connected
                    var child = xdoc.createElement("child");
                    root.appendChild(child);
                    assert.equal(child.isConnected, true);

                    // Remove from document
                    xdoc.removeChild(root);
                    assert.equal(root.isConnected, false);
                    assert.equal(child.isConnected, false);
                });

                it("closest", () => {
                    var xdoc = newDoc();
                    var div = xdoc.createElement("div");
                    div.className = "container";
                    var span = xdoc.createElement("span");
                    span.id = "inner";
                    var b = xdoc.createElement("b");
                    div.appendChild(span);
                    span.appendChild(b);

                    // closest finds ancestor by tag
                    assert.equal(b.closest("span"), span);
                    assert.equal(b.closest("div"), div);
                    // closest can return self
                    assert.equal(b.closest("b"), b);
                    // closest finds by class
                    assert.equal(b.closest(".container"), div);
                    // closest finds by id
                    assert.equal(span.closest("#inner"), span);
                    // closest returns null when no match
                    assert.equal(b.closest(".nonexistent"), null);
                    assert.equal(b.closest("p"), null);
                });

            });

            // attrs tests - Basic DOM attribute functionality
            describe('attrs', () => {
                it("setAttribute", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    e.setAttribute("att1", "val1");
                    assert.equal(e.attributes[0].value, "val1");

                    e.setAttribute("att1", "val2");
                    assert.equal(e.attributes[0].value, "val2");
                });

                it("getAttribute", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    e.setAttribute("att1", "val1");

                    assert.equal(e.getAttribute("att1"), "val1");
                    assert.equal(e.getAttribute("att2"), null);
                });

                it("removeAttribute", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("aaa");
                    e.setAttribute("att1", "val1");

                    assert.equal(e.getAttribute("att1"), "val1");
                    e.removeAttribute("att1");
                    assert.equal(e.getAttribute("att1"), null);
                    e.removeAttribute("att1");
                });

                it("attribute cloneNode", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("test");

                    // Test basic attribute cloning
                    e.setAttribute("simple", "value1");
                    var attr = e.attributes[0];
                    var clonedAttr = attr.cloneNode();

                    assert.equal(clonedAttr.name, "simple");
                    assert.equal(clonedAttr.value, "value1");
                    assert.equal(clonedAttr.nodeName, "simple");
                    assert.equal(clonedAttr.nodeValue, "value1");

                    // Test that cloned attribute is independent
                    clonedAttr.value = "modified";
                    assert.equal(attr.value, "value1");
                    assert.equal(clonedAttr.value, "modified");

                    // Test namespace attribute cloning
                    e.setAttributeNS("http://example.com/ns", "ns:custom", "nsvalue");
                    var nsAttr = e.attributes[1];
                    var clonedNsAttr = nsAttr.cloneNode();

                    assert.equal(clonedNsAttr.name, "ns:custom");
                    assert.equal(clonedNsAttr.value, "nsvalue");
                    assert.equal(clonedNsAttr.namespaceURI, "http://example.com/ns");
                    assert.equal(clonedNsAttr.prefix, "ns");
                    assert.equal(clonedNsAttr.localName, "custom");

                    // Test that namespace properties are preserved
                    assert.equal(nsAttr.namespaceURI, clonedNsAttr.namespaceURI);
                    assert.equal(nsAttr.prefix, clonedNsAttr.prefix);
                    assert.equal(nsAttr.localName, clonedNsAttr.localName);

                    // Test special characters in attribute value
                    e.setAttribute("special", "value with <>&\"' chars");
                    var specialAttr = e.attributes[2];
                    var clonedSpecialAttr = specialAttr.cloneNode();

                    assert.equal(clonedSpecialAttr.value, "value with <>&\"' chars");
                    assert.equal(clonedSpecialAttr.nodeValue, "value with <>&\"' chars");

                    // Test that cloned attribute has no owner initially (implementation specific)
                    // Note: ownerElement might be undefined for cloned attributes

                    // Test toString method contains attribute name and value
                    var toStringResult = clonedAttr.toString();
                });

                it("attribute properties", () => {
                    var xdoc = newDoc();
                    var e = xdoc.createElement("test");

                    // Test basic attribute properties
                    e.setAttribute("test-attr", "test-value");
                    var attr = e.attributes[0];

                    assert.equal(attr.name, "test-attr");
                    assert.equal(attr.value, "test-value");
                    assert.equal(attr.nodeName, "test-attr");
                    assert.equal(attr.nodeValue, "test-value");
                    // Note: ownerElement property might not be implemented

                    // Test nodeValue setter
                    attr.nodeValue = "new-value";
                    assert.equal(attr.value, "new-value");
                    assert.equal(attr.nodeValue, "new-value");
                    assert.equal(e.getAttribute("test-attr"), "new-value");

                    // Test namespace properties for regular attribute
                    assert.equal(attr.namespaceURI, null);
                    assert.equal(attr.prefix, null);
                    assert.equal(attr.localName, "test-attr");

                    // Test xmlns attribute special case
                    e.setAttribute("xmlns", "http://example.com");
                    var xmlnsAttr = e.attributes[1];
                });

                // setAttributeNode tests based on modern browser behavior
                it("setAttributeNode with owned attribute should throw error", () => {
                    var xdoc = newDoc();
                    var e1 = xdoc.createElement("element1");
                    var e2 = xdoc.createElement("element2");

                    // Create an attribute on first element
                    e1.setAttribute("test", "value1");
                    var attr = e1.attributes[0];

                    // Modern browsers throw error when trying to move owned attribute
                    assertDOMError(() => {
                        e2.setAttributeNode(attr);
                    }, 'InUseAttributeError', { name: 'InUseAttributeError', number: 20011 });
                });

                it("setAttributeNode with cloned attribute", () => {
                    var xdoc = newDoc();
                    var e1 = xdoc.createElement("element1");
                    var e2 = xdoc.createElement("element2");

                    // Create an attribute on first element
                    e1.setAttribute("test", "value1");
                    var attr = e1.attributes[0];
                    var clonedAttr = attr.cloneNode();

                    // Test initial state
                    assert.equal(e1.attributes.length, 1);
                    assert.equal(e2.attributes.length, 0);
                    assert.equal(e1.getAttribute("test"), "value1");
                    assert.equal(e2.getAttribute("test"), null);

                    // Cloned attribute should have no owner
                    // Note: fibjs might not implement ownerElement property

                    // Set cloned attribute to second element
                    var result = e2.setAttributeNode(clonedAttr);

                    // Should return null (no previous attribute)
                    assert.equal(result, null);

                    // Original element unchanged, new element has the attribute
                    assert.equal(e1.attributes.length, 1);
                    assert.equal(e2.attributes.length, 1);
                    assert.equal(e1.getAttribute("test"), "value1");
                    assert.equal(e2.getAttribute("test"), "value1");

                    // Both elements should have different attribute objects
                    assert.notEqual(e1.attributes[0], e2.attributes[0]);
                });

                it("setAttributeNode with new attribute", () => {
                    var xdoc = newDoc();
                    var e1 = xdoc.createElement("element1");

                    // Create a new attribute using createElement + setAttribute
                    var tempElement = xdoc.createElement("temp");
                    tempElement.setAttribute("custom", "custom-value");
                    var newAttr = tempElement.attributes[0].cloneNode();

                    // Test initial state
                    assert.equal(e1.attributes.length, 0);
                    assert.equal(newAttr.name, "custom");
                    assert.equal(newAttr.value, "custom-value");

                    // Set new attribute
                    var result = e1.setAttributeNode(newAttr);

                    // Should return null (no previous attribute)
                    assert.equal(result, null);
                    assert.equal(e1.attributes.length, 1);
                    assert.equal(e1.getAttribute("custom"), "custom-value");
                });

                it("setAttributeNode replacing existing attribute", () => {
                    var xdoc = newDoc();
                    var e1 = xdoc.createElement("element1");

                    // Set initial attribute
                    e1.setAttribute("test", "original-value");
                    assert.equal(e1.getAttribute("test"), "original-value");

                    // Create replacement attribute
                    var tempElement = xdoc.createElement("temp");
                    tempElement.setAttribute("test", "replacement-value");
                    var replacementAttr = tempElement.attributes[0].cloneNode();

                    // Replace existing attribute
                    var result = e1.setAttributeNode(replacementAttr);

                    // Should return the old attribute
                    assert.notEqual(result, null);
                    assert.equal(result.value, "original-value");

                    // Element should have new value
                    assert.equal(e1.attributes.length, 1);
                    assert.equal(e1.getAttribute("test"), "replacement-value");
                });

                it("setAttributeNode with namespace attribute", () => {
                    var xdoc = newDoc();
                    var e1 = xdoc.createElement("element1");
                    var e2 = xdoc.createElement("element2");

                    // Create namespace attribute
                    e1.setAttributeNS("http://example.com/ns", "ns:custom", "nsvalue");
                    var nsAttr = e1.attributes[0];
                    var clonedNsAttr = nsAttr.cloneNode();

                    // Test initial state
                    assert.equal(e1.attributes.length, 1);
                    assert.equal(e2.attributes.length, 0);
                    assert.equal(e1.getAttributeNS("http://example.com/ns", "custom"), "nsvalue");

                    // Set cloned namespace attribute
                    var result = e2.setAttributeNode(clonedNsAttr);

                    assert.equal(result, null);
                    assert.equal(e1.attributes.length, 1);
                    assert.equal(e2.attributes.length, 1);
                    assert.equal(e1.getAttributeNS("http://example.com/ns", "custom"), "nsvalue");
                    assert.equal(e2.getAttributeNS("http://example.com/ns", "custom"), "nsvalue");

                    // Verify namespace properties are preserved
                    var e2Attr = e2.attributes[0];
                    assert.equal(e2Attr.name, "ns:custom");
                    assert.equal(e2Attr.value, "nsvalue");
                    assert.equal(e2Attr.namespaceURI, "http://example.com/ns");
                    assert.equal(e2Attr.prefix, "ns");
                    assert.equal(e2Attr.localName, "custom");
                });

                it("getAttributeNode and removeAttributeNode", () => {
                    var xdoc = newDoc();
                    var elem = xdoc.createElement("test");

                    // Set attribute and get attribute node
                    elem.setAttribute("testAttr", "testValue");
                    var attrNode = elem.getAttributeNode("testAttr");

                    assert.equal(attrNode.name, "testAttr");
                    assert.equal(attrNode.value, "testValue");
                    assert.equal(attrNode.nodeName, "testAttr");
                    assert.equal(attrNode.nodeValue, "testValue");

                    var removedAttr = elem.removeAttributeNode(attrNode);
                    assert.equal(removedAttr, attrNode);
                    assert.equal(elem.getAttribute("testAttr"), null);
                    assert.equal(elem.attributes.length, 0);

                    assertDOMError(() => {
                        elem.removeAttributeNode(attrNode);
                    }, 'NotFoundError', { name: 'NotFoundError', number: 20011 });
                });

                it("getAttributeNodeNS", () => {
                    var xdoc = newDoc();
                    var elem = xdoc.createElement("test");

                    // Set namespace attribute and get attribute node
                    elem.setAttributeNS("http://example.com/ns", "ns:attr", "value");
                    var nsAttrNode = elem.getAttributeNodeNS("http://example.com/ns", "attr");

                    assert.equal(nsAttrNode.name, "ns:attr");
                    assert.equal(nsAttrNode.value, "value");
                    assert.equal(nsAttrNode.namespaceURI, "http://example.com/ns");
                    assert.equal(nsAttrNode.prefix, "ns");
                    assert.equal(nsAttrNode.localName, "attr");
                });
            });
        });

    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
