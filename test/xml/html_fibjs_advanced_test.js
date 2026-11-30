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
