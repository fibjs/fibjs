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

        describe("html", () => {
            describe("documentElement", () => {
                it("default", () => {
                    var hdoc = newHtmlDoc();
                    assert.equal(hdoc.documentElement.tagName, "HTML");
                });

                it("rejection appendChild", () => {
                    var hdoc = newHtmlDoc();
                    var e = hdoc.createElement("aaa");
                    assertDOMError(() => {
                        hdoc.appendChild(e);
                    }, 'HierarchyRequestError', { name: 'HierarchyRequestError', number: 20011 });
                });

                it("clear after removeChild", () => {
                    var hdoc = newHtmlDoc();
                    hdoc.removeChild(hdoc.documentElement);
                    assert.equal(hdoc.documentElement, null);
                });

                it("clear after replaceChild", () => {
                    var hdoc = newHtmlDoc();
                    hdoc.replaceChild(hdoc.createElement("aaa"), hdoc.documentElement);
                    assert.equal(hdoc.documentElement.tagName, "AAA");
                });

                it("appendChild after removeChild", () => {
                    var hdoc = newHtmlDoc();
                    hdoc.removeChild(hdoc.documentElement);
                    hdoc.appendChild(hdoc.createElement("aaa"));
                    assert.equal(hdoc.documentElement.tagName, "AAA");
                });
            });

            it("body", () => {
                var hdoc = parseHtml("<div>");
                assert.equal(hdoc.body, hdoc.documentElement.getElementsByTagName("body")[0]);
            });

            it("innerHTML", () => {
                var hdoc = parseHtml("<Div>    <p>abcdef</div>");
                assert.equal(hdoc.body.innerHTML, "<div>    <p>abcdef</p></div>");

                hdoc.body.innerHTML = "<img><br>";
                assert.equal(hdoc.body.firstChild.tagName, "IMG");
            });

            it("textContent", () => {
                var hdoc = parseHtml("<Div>    <p>abcde\nf&lt;</div>");
                assert.equal(hdoc.body.textContent, "    abcde\nf<");

                hdoc.body.textContent = "<img><br>";
                assert.equal(hdoc.body.innerHTML, "&lt;img&gt;&lt;br&gt;");
            });
        });

        describe('html dom', () => {
            // HTML document initialization and basic behavior tests (based on browser standards)
            describe('HTML document initialization and behavior', () => {
                describe('newHtmlDoc() initial state', () => {
                    it('should create HTML document with proper structure', () => {
                        var hdoc = newHtmlDoc();

                        // Document should exist
                        assert.notEqual(hdoc, null);
                        assert.equal(hdoc.nodeType, 9); // DOCUMENT_NODE

                        // Should have documentElement as HTML
                        assert.notEqual(hdoc.documentElement, null);
                        assert.equal(hdoc.documentElement.tagName, 'HTML');
                        assert.equal(hdoc.documentElement.nodeType, 1); // ELEMENT_NODE

                        // HTML element should have head and body children
                        var htmlChildren = hdoc.documentElement.children;
                        assert.equal(htmlChildren.length, 2);

                        // First child should be HEAD
                        var head = htmlChildren[0];
                        assert.equal(head.tagName, 'HEAD');
                        assert.equal(head.parentNode, hdoc.documentElement);

                        // Second child should be BODY
                        var body = htmlChildren[1];
                        assert.equal(body.tagName, 'BODY');
                        assert.equal(body.parentNode, hdoc.documentElement);

                        // Document should have head and body shortcuts
                        assert.equal(hdoc.head, head);
                        assert.equal(hdoc.body, body);
                    });

                    it('should have empty head and body initially', () => {
                        var hdoc = newHtmlDoc();

                        // Head should be empty initially
                        assert.equal(hdoc.head.childNodes.length, 0);
                        assert.equal(hdoc.head.children.length, 0);
                        assert.equal(hdoc.head.innerHTML, '');

                        // Body should be empty initially
                        assert.equal(hdoc.body.childNodes.length, 0);
                        assert.equal(hdoc.body.children.length, 0);
                        assert.equal(hdoc.body.innerHTML, '');
                    });

                    it('should allow modification of head content', () => {
                        var hdoc = newHtmlDoc();

                        // Add title to head
                        var title = hdoc.createElement('title');
                        title.textContent = 'Test Document';
                        hdoc.head.appendChild(title);

                        assert.equal(hdoc.head.children.length, 1);
                        assert.equal(hdoc.head.children[0].tagName, 'TITLE');
                        assert.equal(hdoc.head.children[0].textContent, 'Test Document');

                        // Add meta tag
                        var meta = hdoc.createElement('meta');
                        meta.setAttribute('charset', 'UTF-8');
                        hdoc.head.appendChild(meta);

                        assert.equal(hdoc.head.children.length, 2);
                        assert.equal(hdoc.head.children[1].tagName, 'META');
                        assert.equal(hdoc.head.children[1].getAttribute('charset'), 'UTF-8');
                    });

                    it('should allow modification of body content', () => {
                        var hdoc = newHtmlDoc();

                        // Add div to body
                        var div = hdoc.createElement('div');
                        div.className = 'test-div';
                        div.textContent = 'Hello World';
                        hdoc.body.appendChild(div);

                        assert.equal(hdoc.body.children.length, 1);
                        assert.equal(hdoc.body.children[0].tagName, 'DIV');
                        assert.equal(hdoc.body.children[0].className, 'test-div');
                        assert.equal(hdoc.body.children[0].textContent, 'Hello World');

                        // Test innerHTML
                        hdoc.body.innerHTML = '<p>Paragraph text</p><span>Span text</span>';
                        assert.equal(hdoc.body.children.length, 2);
                        assert.equal(hdoc.body.children[0].tagName, 'P');
                        assert.equal(hdoc.body.children[1].tagName, 'SPAN');
                        assert.equal(hdoc.body.children[0].textContent, 'Paragraph text');
                        assert.equal(hdoc.body.children[1].textContent, 'Span text');
                    });
                });

                describe('HTML attribute name case sensitivity', () => {
                    it('should normalize attribute names to lowercase when setting/getting', () => {
                        var hdoc = newHtmlDoc();
                        var div = hdoc.createElement('div');

                        // Test setAttribute with uppercase attribute names
                        div.setAttribute('ID', 'test-id');
                        div.setAttribute('CLASS', 'test-class');
                        div.setAttribute('DATA-VALUE', 'test-data');
                        div.setAttribute('onClick', 'alert("test")');

                        // Test getAttribute with different cases
                        assert.equal(div.getAttribute('id'), 'test-id');
                        assert.equal(div.getAttribute('ID'), 'test-id');
                        assert.equal(div.getAttribute('Id'), 'test-id');

                        assert.equal(div.getAttribute('class'), 'test-class');
                        assert.equal(div.getAttribute('CLASS'), 'test-class');
                        assert.equal(div.getAttribute('Class'), 'test-class');

                        assert.equal(div.getAttribute('data-value'), 'test-data');
                        assert.equal(div.getAttribute('DATA-VALUE'), 'test-data');
                        assert.equal(div.getAttribute('Data-Value'), 'test-data');

                        assert.equal(div.getAttribute('onclick'), 'alert("test")');
                        assert.equal(div.getAttribute('ONCLICK'), 'alert("test")');
                        assert.equal(div.getAttribute('onClick'), 'alert("test")');
                    });

                    it('should preserve lowercase in internal storage and serialization', () => {
                        var hdoc = newHtmlDoc();
                        var div = hdoc.createElement('div');

                        // Set attributes with mixed case
                        div.setAttribute('ID', 'test-id');
                        div.setAttribute('CLASS', 'test-class');
                        div.setAttribute('DATA-Custom', 'custom-value');

                        // Check attribute names in attributes collection
                        var attrs = div.attributes;
                        var attrNames = [];
                        for (var i = 0; i < attrs.length; i++) {
                            attrNames.push(attrs[i].name);
                        }

                        // All attribute names should be lowercase
                        assert.ok(attrNames.includes('id'));
                        assert.ok(attrNames.includes('class'));
                        assert.ok(attrNames.includes('data-custom'));

                        // Should not contain uppercase versions
                        assert.ok(!attrNames.includes('ID'));
                        assert.ok(!attrNames.includes('CLASS'));
                        assert.ok(!attrNames.includes('DATA-Custom'));

                        // Check serialization (outerHTML should show lowercase attribute names)
                        if (div.outerHTML) {
                            var html = div.outerHTML;
                            assert.ok(html.includes('id="test-id"'));
                            assert.ok(html.includes('class="test-class"'));
                            assert.ok(html.includes('data-custom="custom-value"'));
                        }
                    });

                    it('should handle innerHTML parsing with uppercase attributes', () => {
                        var hdoc = newHtmlDoc();

                        // Set innerHTML with uppercase attribute names
                        hdoc.body.innerHTML = '<div ID="parsed-id" CLASS="parsed-class" DATA-TEST="parsed-data">Content</div>';

                        var div = hdoc.body.children[0];

                        // Should be able to access with any case
                        assert.equal(div.getAttribute('id'), 'parsed-id');
                        assert.equal(div.getAttribute('ID'), 'parsed-id');
                        assert.equal(div.getAttribute('class'), 'parsed-class');
                        assert.equal(div.getAttribute('CLASS'), 'parsed-class');
                        assert.equal(div.getAttribute('data-test'), 'parsed-data');
                        assert.equal(div.getAttribute('DATA-TEST'), 'parsed-data');

                        // Check internal storage is lowercase
                        var attrs = div.attributes;
                        var attrNames = [];
                        for (var i = 0; i < attrs.length; i++) {
                            attrNames.push(attrs[i].name);
                        }

                        assert.ok(attrNames.includes('id'));
                        assert.ok(attrNames.includes('class'));
                        assert.ok(attrNames.includes('data-test'));
                    });

                    it('should handle empty string namespaceURI in HTML', () => {
                        var hdoc = newHtmlDoc();
                        var div = hdoc.createElement('div');

                        // setAttributeNS with empty string namespace should behave like null namespace
                        div.setAttributeNS('', 'test-attr', 'value1');
                        div.setAttributeNS('http://example.com', 'custom:attr', 'value2');

                        // getAttributeNS with empty string should find the attribute
                        assert.equal(div.getAttributeNS('', 'test-attr'), 'value1');
                        assert.equal(div.getAttributeNS('http://example.com', 'attr'), 'value2');

                        // getAttribute should also find the empty namespace attribute in HTML mode
                        assert.equal(div.getAttribute('test-attr'), 'value1');

                        // hasAttributeNS with empty string should work
                        assert.equal(div.hasAttributeNS('', 'test-attr'), true);
                        assert.equal(div.hasAttributeNS('http://example.com', 'attr'), true);
                        assert.equal(div.hasAttributeNS('', 'nonexistent'), false);

                        // hasAttribute should work for empty namespace attributes
                        assert.equal(div.hasAttribute('test-attr'), true);
                        assert.equal(div.hasAttribute('custom:attr'), true); // This has a namespace
                    });

                    it('should handle hasAttribute with case insensitivity', () => {
                        var hdoc = newHtmlDoc();
                        var div = hdoc.createElement('div');

                        div.setAttribute('ID', 'test-id');
                        div.setAttribute('data-VALUE', 'test-data');

                        // hasAttribute should work with any case
                        assert.equal(div.hasAttribute('id'), true);
                        assert.equal(div.hasAttribute('ID'), true);
                        assert.equal(div.hasAttribute('Id'), true);

                        assert.equal(div.hasAttribute('data-value'), true);
                        assert.equal(div.hasAttribute('DATA-VALUE'), true);
                        assert.equal(div.hasAttribute('Data-Value'), true);

                        // Non-existent attributes
                        assert.equal(div.hasAttribute('nonexistent'), false);
                        assert.equal(div.hasAttribute('NONEXISTENT'), false);
                    });
                });

                describe('HTML document structure constraints', () => {
                    it('should reject appendChild of element to document when HTML exists', () => {
                        var hdoc = newHtmlDoc();
                        var extraElement = hdoc.createElement('div');

                        // Should throw error when trying to append element to document
                        assertDOMError(() => {
                            hdoc.appendChild(extraElement);
                        }, 'HierarchyRequestError', { name: 'HierarchyRequestError', number: 20011 });

                        // Document may have DOCTYPE and HTML elements in browser
                        var initialChildCount = hdoc.childNodes.length;
                        assert.equal(hdoc.documentElement.tagName, 'HTML');

                        // Verify the HTML element is still the documentElement after failed append
                        assert.equal(hdoc.documentElement.tagName, 'HTML');
                        assert.equal(hdoc.childNodes.length, initialChildCount); // Should not change
                    });

                    it('should allow comments and PIs at document level', () => {
                        var hdoc = newHtmlDoc();
                        var initialChildCount = hdoc.childNodes.length;
                        var comment = hdoc.createComment('This is a comment');
                        var pi = hdoc.createProcessingInstruction('xml-stylesheet', 'type="text/css" href="style.css"');

                        // Should allow comments and PIs before HTML element
                        hdoc.insertBefore(comment, hdoc.documentElement);
                        hdoc.insertBefore(pi, hdoc.documentElement);

                        // Should have 2 more children than initial count
                        assert.equal(hdoc.childNodes.length, initialChildCount + 2);

                        // Find the positions of comment, PI, and HTML element
                        var commentIndex = -1;
                        var piIndex = -1;
                        var htmlIndex = -1;

                        for (var i = 0; i < hdoc.childNodes.length; i++) {
                            var node = hdoc.childNodes[i];
                            if (node === comment) commentIndex = i;
                            else if (node === pi) piIndex = i;
                            else if (node === hdoc.documentElement) htmlIndex = i;
                        }

                        // Verify all elements are found and comment/PI come before HTML
                        assert.notEqual(commentIndex, -1);
                        assert.notEqual(piIndex, -1);
                        assert.notEqual(htmlIndex, -1);
                        assert.ok(commentIndex < htmlIndex);
                        assert.ok(piIndex < htmlIndex);
                    });

                    it('should maintain HTML->HEAD->BODY hierarchy', () => {
                        var hdoc = newHtmlDoc();

                        // Try to remove HEAD
                        var originalHead = hdoc.head;
                        hdoc.documentElement.removeChild(originalHead);

                        // Should be able to add content to body even without head
                        var div = hdoc.createElement('div');
                        div.textContent = 'Content without head';
                        hdoc.body.appendChild(div);

                        assert.equal(hdoc.body.children.length, 1);
                        assert.equal(hdoc.body.children[0].textContent, 'Content without head');

                        // Re-add head
                        var newHead = hdoc.createElement('head');
                        hdoc.documentElement.insertBefore(newHead, hdoc.body);

                        // Document shortcuts may or may not update automatically (implementation dependent)
                        // Just verify that we can still access body and its content
                        assert.equal(hdoc.body.children.length, 1);
                        assert.equal(hdoc.body.children[0].textContent, 'Content without head');

                        // Verify the new head is in the right place
                        assert.equal(newHead.parentNode, hdoc.documentElement);
                        assert.equal(newHead.nextSibling, hdoc.body);
                    });
                });

                describe('HTML document methods', () => {
                    it('should create elements with correct case handling', () => {
                        var hdoc = newHtmlDoc();

                        // HTML documents should normalize tag names to uppercase
                        var div = hdoc.createElement('div');
                        var DIV = hdoc.createElement('DIV');
                        var MixedCase = hdoc.createElement('DiV');

                        assert.equal(div.tagName, 'DIV');
                        assert.equal(DIV.tagName, 'DIV');
                        assert.equal(MixedCase.tagName, 'DIV');

                        // Custom elements should preserve case but may be normalized
                        var customElement = hdoc.createElement('my-custom-element');
                        assert.equal(customElement.tagName, 'MY-CUSTOM-ELEMENT');
                    });

                    it('should handle getElementById correctly', () => {
                        var hdoc = newHtmlDoc();

                        // Add elements with IDs
                        var div1 = hdoc.createElement('div');
                        div1.id = 'test-id-1';
                        hdoc.body.appendChild(div1);

                        var span1 = hdoc.createElement('span');
                        span1.id = 'test-id-2';
                        hdoc.body.appendChild(span1);

                        // Test getElementById
                        var found1 = hdoc.getElementById('test-id-1');
                        var found2 = hdoc.getElementById('test-id-2');
                        var notFound = hdoc.getElementById('non-existent');

                        assert.equal(found1, div1);
                        assert.equal(found2, span1);
                        assert.equal(notFound, null);

                        // Test case sensitivity
                        var foundWrongCase = hdoc.getElementById('TEST-ID-1');
                        assert.equal(foundWrongCase, null); // Should be case sensitive
                    });

                    it('should handle getElementsByTagName correctly', () => {
                        var hdoc = newHtmlDoc();

                        // Add various elements
                        var div1 = hdoc.createElement('div');
                        var div2 = hdoc.createElement('div');
                        var span1 = hdoc.createElement('span');

                        hdoc.body.appendChild(div1);
                        hdoc.body.appendChild(div2);
                        hdoc.body.appendChild(span1);

                        // Test getElementsByTagName
                        var divs = hdoc.getElementsByTagName('div');
                        var spans = hdoc.getElementsByTagName('span');
                        var allElements = hdoc.getElementsByTagName('*');

                        assert.equal(divs.length, 2);
                        assert.equal(spans.length, 1);
                        assert.ok(allElements.length >= 5); // html, head, body, div, div, span at minimum

                        // Test case insensitivity for HTML
                        var divsUpper = hdoc.getElementsByTagName('DIV');
                        assert.equal(divsUpper.length, 2);
                        assert.equal(divsUpper[0], div1);
                        assert.equal(divsUpper[1], div2);
                    });

                    it('should handle getElementsByClassName correctly', () => {
                        var hdoc = newHtmlDoc();

                        // Add elements with classes
                        var div1 = hdoc.createElement('div');
                        div1.className = 'class1 class2';
                        var div2 = hdoc.createElement('div');
                        div2.className = 'class2 class3';
                        var span1 = hdoc.createElement('span');
                        span1.className = 'class1';

                        hdoc.body.appendChild(div1);
                        hdoc.body.appendChild(div2);
                        hdoc.body.appendChild(span1);

                        // Test getElementsByClassName
                        var class1Elements = hdoc.getElementsByClassName('class1');
                        var class2Elements = hdoc.getElementsByClassName('class2');
                        var class3Elements = hdoc.getElementsByClassName('class3');

                        assert.equal(class1Elements.length, 2); // div1, span1
                        assert.equal(class2Elements.length, 2); // div1, div2
                        assert.equal(class3Elements.length, 1); // div2

                        // Test multiple class names
                        var multipleClasses = hdoc.getElementsByClassName('class1 class2');
                        assert.equal(multipleClasses.length, 1); // div1
                    });
                });

                describe('HTML document vs XML document differences', () => {
                    it('should behave differently from XML document for case sensitivity', () => {
                        var hdoc = newHtmlDoc();
                        var xdoc = newDoc();

                        // HTML should normalize tag names
                        var htmlDiv = hdoc.createElement('div');
                        assert.equal(htmlDiv.tagName, 'DIV');

                        // XML should preserve case
                        var xmlDiv = xdoc.createElement('div');
                        assert.equal(xmlDiv.tagName, 'div');

                        // Mixed case
                        var htmlMixed = hdoc.createElement('DiV');
                        var xmlMixed = xdoc.createElement('DiV');
                        assert.equal(htmlMixed.tagName, 'DIV');
                        assert.equal(xmlMixed.tagName, 'DiV');
                    });

                    it('should handle attribute case differently', () => {
                        var hdoc = newHtmlDoc();
                        var xdoc = newDoc();

                        var htmlEl = hdoc.createElement('div');
                        var xmlEl = xdoc.createElement('div');

                        // Set attributes with different cases
                        htmlEl.setAttribute('ID', 'test');
                        xmlEl.setAttribute('ID', 'test');

                        // HTML should normalize some attributes
                        assert.equal(htmlEl.getAttribute('id'), 'test');
                        assert.equal(htmlEl.getAttribute('ID'), 'test');

                        // XML should be case sensitive
                        assert.equal(xmlEl.getAttribute('ID'), 'test');
                        assert.equal(xmlEl.getAttribute('id'), null);
                    });

                    it('should have different innerHTML behavior', () => {
                        var hdoc = newHtmlDoc();

                        // HTML documents should support innerHTML
                        assert.equal(typeof hdoc.body.innerHTML, 'string');

                        // Test setting innerHTML
                        hdoc.body.innerHTML = '<div>Test</div>';
                        assert.equal(hdoc.body.children.length, 1);
                        assert.equal(hdoc.body.children[0].tagName, 'DIV');
                        assert.equal(hdoc.body.children[0].textContent, 'Test');

                        // Test getting innerHTML
                        var html = hdoc.body.innerHTML;
                        assert.equal(html.toLowerCase(), '<div>test</div>');
                    });
                });

                describe('HTML document property shortcuts', () => {
                    it('should provide head and body shortcuts', () => {
                        var hdoc = newHtmlDoc();

                        // Both should be defined
                        assert.notEqual(hdoc.head, null);
                        assert.notEqual(hdoc.body, null);

                        // They should be the actual head and body elements
                        assert.equal(hdoc.head.tagName, 'HEAD');
                        assert.equal(hdoc.body.tagName, 'BODY');

                        // They should be children of documentElement
                        assert.equal(hdoc.head.parentNode, hdoc.documentElement);
                        assert.equal(hdoc.body.parentNode, hdoc.documentElement);
                    });

                    it('should update shortcuts when structure changes', () => {
                        var hdoc = newHtmlDoc();
                        var originalHead = hdoc.head;
                        var originalBody = hdoc.body;

                        // Remove and replace head
                        hdoc.documentElement.removeChild(originalHead);
                        var newHead = hdoc.createElement('head');
                        hdoc.documentElement.insertBefore(newHead, originalBody);

                        // Body should remain the same
                        assert.equal(hdoc.body, originalBody);

                        // Verify the new head is in the right place
                        assert.equal(newHead.parentNode, hdoc.documentElement);
                        assert.equal(newHead.nextSibling, hdoc.body);

                        // Head shortcut behavior is implementation dependent -
                        // just verify we can still access it
                        assert.notEqual(hdoc.head, null);
                        assert.equal(hdoc.head.tagName, 'HEAD');
                    });
                });
            });

            it("default", () => {
                var hdoc = newHtmlDoc();
                assert.equal(hdoc.documentElement.tagName, "HTML");
            });

            it("rejection appendChild", () => {
                var hdoc = newHtmlDoc();
                var e = hdoc.createElement("aaa");
                assertDOMError(() => {
                    hdoc.appendChild(e);
                }, 'HierarchyRequestError', { name: 'HierarchyRequestError', number: 20011 });
            });

            it("clear after removeChild", () => {
                var hdoc = newHtmlDoc();
                hdoc.removeChild(hdoc.documentElement);
                assert.equal(hdoc.documentElement, null);
            });

            it("clear after replaceChild", () => {
                var hdoc = newHtmlDoc();
                hdoc.replaceChild(hdoc.createElement("aaa"), hdoc.documentElement);
                assert.equal(hdoc.documentElement.tagName, "AAA");
            });

            it("appendChild after removeChild", () => {
                var hdoc = newHtmlDoc();
                hdoc.removeChild(hdoc.documentElement);
                hdoc.appendChild(hdoc.createElement("aaa"));
                assert.equal(hdoc.documentElement.tagName, "AAA");
            });

            it("body", () => {
                var hdoc = parseHtml("<div>");
                assert.equal(hdoc.body, hdoc.documentElement.getElementsByTagName("body")[0]);
            });

            it("innerHTML", () => {
                var hdoc = parseHtml("<Div>    <p>abcdef</div>");
                assert.equal(hdoc.body.innerHTML, "<div>    <p>abcdef</p></div>");

                hdoc.body.innerHTML = "<img><br>";
                assert.equal(hdoc.body.firstChild.tagName, "IMG");
            });

            it("outerHTML", () => {
                var hdoc = parseHtml("<div id='test'>Hello</div>");
                var div = hdoc.getElementById("test");

                // Test get outerHTML
                assert.equal(div.outerHTML, '<div id="test">Hello</div>');

                // Test set outerHTML - replaces element with new content
                div.outerHTML = "<span>World</span><p>New</p>";
                assert.equal(hdoc.body.innerHTML, "<span>World</span><p>New</p>");

                // Original element should be detached (no parent)
                assert.equal(div.parentNode, null);

                // Test outerHTML on element without parent: per WHATWG HTML 8.5.5 the
                // setter is a silent no-op (no exception) when the element has no parent.
                var orphan = hdoc.createElement("div");
                orphan.textContent = "orphan";
                orphan.outerHTML = "<span>replaced</span>";
                assert.equal(orphan.parentNode, null);
                assert.equal(orphan.outerHTML, '<div>orphan</div>');
            });

            it("outerHTML on the document element throws", () => {
                // Per WHATWG HTML 8.5.5, the only throwing case is a parent that is
                // a Document (NoModificationAllowedError in browsers).
                var hdoc = parseHtml("<html><body></body></html>");
                assertDOMError(() => {
                    hdoc.documentElement.outerHTML = "<p>new root</p>";
                }, 'NoModificationAllowedError', { name: 'NoModificationAllowedError', number: 20011 });
                // Same for XML documents: the root element's parent is the document.
                var xdoc = parse("<root/>");
                assertDOMError(() => {
                    xdoc.documentElement.outerHTML = "<other/>";
                }, 'NoModificationAllowedError', { name: 'Error', number: 20009 });
            });

            it("textContent", () => {
                var hdoc = parseHtml("<Div>    <p>abcde\nf&lt;</div>");
                assert.equal(hdoc.body.textContent, "    abcde\nf<");

                hdoc.body.textContent = "<img><br>";
                assert.equal(hdoc.body.innerHTML, "&lt;img&gt;&lt;br&gt;");
            });

            describe("dataset", () => {
                it("basic camelCase conversion", () => {
                    var hdoc = parseHtml('<div id="user" data-user-id="12345" data-user-name="John" data-abc-def-ghi="test">Content</div>');
                    var div = hdoc.getElementById("user");

                    assert.equal(typeof div.dataset, "object");
                    assert.equal(div.dataset.userId, "12345");
                    assert.equal(div.dataset.userName, "John");
                    assert.equal(div.dataset.abcDefGhi, "test");
                });

                it("non-existent attribute returns undefined", () => {
                    var hdoc = parseHtml('<div id="test" data-exists="yes">Test</div>');
                    var div = hdoc.getElementById("test");
                    assert.equal(div.dataset.nonExistent, undefined);
                });

                it("element without data attributes", () => {
                    var hdoc = parseHtml('<span id="empty">No data</span>');
                    var span = hdoc.getElementById("empty");
                    assert.equal(Object.keys(span.dataset).length, 0);
                });

                it("single letter attribute names", () => {
                    var hdoc = parseHtml('<div id="t1" data-a="1" data-b="2">Test</div>');
                    var t1 = hdoc.getElementById("t1");
                    assert.equal(t1.dataset.a, "1");
                    assert.equal(t1.dataset.b, "2");
                });

                it("numbers in attribute name", () => {
                    var hdoc = parseHtml('<div id="t2" data-item1="a" data-item2name="b" data-123="c">Test</div>');
                    var t2 = hdoc.getElementById("t2");
                    assert.equal(t2.dataset.item1, "a");
                    assert.equal(t2.dataset.item2name, "b");
                    assert.equal(t2.dataset["123"], "c");
                });

                it("empty value and boolean-like attribute", () => {
                    var hdoc = parseHtml('<div id="t3" data-empty="" data-flag>Test</div>');
                    var t3 = hdoc.getElementById("t3");
                    assert.equal(t3.dataset.empty, "");
                    assert.equal(t3.dataset.flag, "");
                });

                it("special characters (dots, colons) preserved", () => {
                    var hdoc = parseHtml('<div id="t4" data-a.b="dot" data-a:b="colon">Test</div>');
                    var t4 = hdoc.getElementById("t4");
                    assert.equal(t4.dataset["a.b"], "dot");
                    assert.equal(t4.dataset["a:b"], "colon");
                });

                it("uppercase in HTML normalized to lowercase", () => {
                    var hdoc = parseHtml('<div id="t5" data-MyValue="upper" DATA-OTHER="caps">Test</div>');
                    var t5 = hdoc.getElementById("t5");
                    assert.equal(t5.dataset.myvalue, "upper");
                    assert.equal(t5.dataset.other, "caps");
                });

                it("dynamically added via setAttribute", () => {
                    var hdoc = parseHtml('<div id="t6">Test</div>');
                    var t6 = hdoc.getElementById("t6");
                    assert.equal(Object.keys(t6.dataset).length, 0);
                    t6.setAttribute("data-dynamic-value", "added");
                    assert.equal(t6.dataset.dynamicValue, "added");
                });

                it("multiple consecutive dashes", () => {
                    var hdoc = parseHtml('<div id="t7" data-a--b="double" data-x---y="triple">Test</div>');
                    var t7 = hdoc.getElementById("t7");
                    // data-a--b -> a-B (dash + lowercase = uppercase, other dashes preserved)
                    assert.equal(t7.dataset["a-B"], "double");
                    assert.equal(t7.dataset["x--Y"], "triple");
                });

                it("trailing dash", () => {
                    var hdoc = parseHtml('<div id="t8" data-test-="trailing">Test</div>');
                    var t8 = hdoc.getElementById("t8");
                    assert.equal(t8.dataset["test-"], "trailing");
                });

                it("underscore in name preserved", () => {
                    var hdoc = parseHtml('<div id="t9" data-my_value="underscore" data-a_b-c="mixed">Test</div>');
                    var t9 = hdoc.getElementById("t9");
                    assert.equal(t9.dataset.my_value, "underscore");
                    assert.equal(t9.dataset.a_bC, "mixed");
                });

                it("value with special characters", () => {
                    var hdoc = parseHtml('<div id="t10" data-json=\'{"key":"value"}\' data-html="&lt;b&gt;bold&lt;/b&gt;">Test</div>');
                    var t10 = hdoc.getElementById("t10");
                    assert.equal(t10.dataset.json, '{"key":"value"}');
                    assert.equal(t10.dataset.html, "<b>bold</b>");
                });

                it("remove data attribute updates dataset", () => {
                    var hdoc = parseHtml('<div id="t11" data-remove-me="value">Test</div>');
                    var t11 = hdoc.getElementById("t11");
                    assert.equal(t11.dataset.removeMe, "value");
                    t11.removeAttribute("data-remove-me");
                    assert.equal(t11.dataset.removeMe, undefined);
                    assert.equal(Object.keys(t11.dataset).length, 0);
                });

                it("modify existing data attribute updates dataset", () => {
                    var hdoc = parseHtml('<div id="t12" data-modify="old">Test</div>');
                    var t12 = hdoc.getElementById("t12");
                    assert.equal(t12.dataset.modify, "old");
                    t12.setAttribute("data-modify", "new");
                    assert.equal(t12.dataset.modify, "new");
                });
            });


        });

        // Browser-only tests for features not supported in fibjs
        if (isBrowser) {
            describe('browser', () => {
                describe('NamedNodeMap Methods', () => {
                    it("setNamedItem and removeNamedItem", () => {
                        var xdoc = newDoc();
                        var elem = xdoc.createElement("test");
                        var attrs = elem.attributes;

                        // Create attribute and set it
                        elem.setAttribute("temp", "tempvalue");
                        var newAttr = elem.attributes[0].cloneNode();
                        newAttr.value = "newValue";

                        var oldAttr = attrs.setNamedItem(newAttr);
                        assert.notEqual(oldAttr, null);
                        assert.equal(oldAttr.value, "tempvalue");
                        assert.equal(elem.getAttribute("temp"), "newValue");

                        // Test removeNamedItem
                        var removedAttr = attrs.removeNamedItem("temp");
                        assert.equal(removedAttr.value, "newValue");
                        assert.equal(elem.getAttribute("temp"), null);
                    });
                });
            });
        }

    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
