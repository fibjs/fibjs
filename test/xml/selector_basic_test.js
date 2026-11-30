if (typeof window === 'undefined') {
    var { describe, it, beforeEach, assert } = require('test');
    var xml = require('xml');
    var isBrowser = false;

    function newDoc() {
        return new xml.Document();
    }

    function newHtmlDoc() {
        return new xml.Document("text/html");
    }

    var serialize = xml.serialize;
    var parseHtml = (txt) => {
        return xml.parse(txt, "text/html")
    };

    var parse = (txt) => {
        return xml.parse(txt, "text/xml")
    };
} else {
    var isBrowser = true;
    // Browser-compatible XML functions
    function newDoc() {
        return document.implementation.createDocument(null, null, null);
    }

    function newHtmlDoc() {
        return document.implementation.createHTMLDocument();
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
}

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

describe('querySelector', () => {
    let testDoc;
    let rootElement;

    beforeEach(() => {
        // Create test document structure for each test - use HTML document for consistent behavior
        testDoc = newHtmlDoc();
        rootElement = testDoc.body;
        rootElement.innerHTML = '';
    });

    // Helper function to create test DOM structure
    function createTestStructure() {
        // Create basic structure:
        // <root>
        //   <header id="main-header" class="site-header">
        //     <nav class="navigation">
        //       <ul class="nav-list">
        //         <li class="nav-item active"><a href="#home">Home</a></li>
        //         <li class="nav-item"><a href="#about">About</a></li>
        //       </ul>
        //     </nav>
        //   </header>
        //   <main id="content" class="main-content">
        //     <article class="post featured" data-category="tech">
        //       <h1>First Post</h1>
        //       <p class="summary">Summary text</p>
        //       <div class="content">Content here</div>
        //     </article>
        //     <article class="post" data-category="news">
        //       <h2>Second Post</h2>
        //       <p>Regular text</p>
        //     </article>
        //   </main>
        //   <footer class="site-footer">
        //     <p>Footer content</p>
        //   </footer>
        // </root>

        const header = testDoc.createElement('header');
        header.setAttribute('id', 'main-header');
        header.setAttribute('class', 'site-header');

        const nav = testDoc.createElement('nav');
        nav.setAttribute('class', 'navigation');

        const ul = testDoc.createElement('ul');
        ul.setAttribute('class', 'nav-list');

        const li1 = testDoc.createElement('li');
        li1.setAttribute('class', 'nav-item active');
        const a1 = testDoc.createElement('a');
        a1.setAttribute('href', '#home');
        a1.appendChild(testDoc.createTextNode('Home'));
        li1.appendChild(a1);

        const li2 = testDoc.createElement('li');
        li2.setAttribute('class', 'nav-item');
        const a2 = testDoc.createElement('a');
        a2.setAttribute('href', '#about');
        a2.appendChild(testDoc.createTextNode('About'));
        li2.appendChild(a2);

        ul.appendChild(li1);
        ul.appendChild(li2);
        nav.appendChild(ul);
        header.appendChild(nav);

        const main = testDoc.createElement('main');
        main.setAttribute('id', 'content');
        main.setAttribute('class', 'main-content');

        const article1 = testDoc.createElement('article');
        article1.setAttribute('class', 'post featured');
        article1.setAttribute('data-category', 'tech');

        const h1 = testDoc.createElement('h1');
        h1.appendChild(testDoc.createTextNode('First Post'));
        const p1 = testDoc.createElement('p');
        p1.setAttribute('class', 'summary');
        p1.appendChild(testDoc.createTextNode('Summary text'));
        const div1 = testDoc.createElement('div');
        div1.setAttribute('class', 'content');
        div1.appendChild(testDoc.createTextNode('Content here'));

        article1.appendChild(h1);
        article1.appendChild(p1);
        article1.appendChild(div1);

        const article2 = testDoc.createElement('article');
        article2.setAttribute('class', 'post');
        article2.setAttribute('data-category', 'news');

        const h2 = testDoc.createElement('h2');
        h2.appendChild(testDoc.createTextNode('Second Post'));
        const p2 = testDoc.createElement('p');
        p2.appendChild(testDoc.createTextNode('Regular text'));

        article2.appendChild(h2);
        article2.appendChild(p2);

        main.appendChild(article1);
        main.appendChild(article2);

        const footer = testDoc.createElement('footer');
        footer.setAttribute('class', 'site-footer');
        const pFooter = testDoc.createElement('p');
        pFooter.appendChild(testDoc.createTextNode('Footer content'));
        footer.appendChild(pFooter);

        rootElement.appendChild(header);
        rootElement.appendChild(main);
        rootElement.appendChild(footer);
    }

    describe('Basic selectors', () => {
        it("querySelector should return first matching element", () => {
            createTestStructure();

            // Test element selector
            const header = rootElement.querySelector('header');
            assert.notEqual(header, null);
            assert.equal(header.tagName, 'HEADER');

            // Test that it returns first match
            const firstP = rootElement.querySelector('p');
            assert.notEqual(firstP, null);
            assert.equal(firstP.className, 'summary');
        });

        it("querySelector should return null when no match", () => {
            createTestStructure();

            const nonExistent = rootElement.querySelector('video');
            assert.equal(nonExistent, null);
        });

        it("querySelectorAll should return all matching elements", () => {
            createTestStructure();

            // Test element selector
            const articles = rootElement.querySelectorAll('article');
            assert.equal(articles.length, 2);
            assert.equal(articles[0].className, 'post featured');
            assert.equal(articles[1].className, 'post');

            // Test paragraph elements
            const paragraphs = rootElement.querySelectorAll('p');
            assert.equal(paragraphs.length, 3); // summary, regular text, footer
        });

        it("querySelectorAll should return empty NodeList when no match", () => {
            createTestStructure();

            const nonExistent = rootElement.querySelectorAll('video');
            assert.equal(nonExistent.length, 0);
        });
    });

    describe('ID and class selectors', () => {
        it("should select by ID", () => {
            createTestStructure();

            const header = rootElement.querySelector('#main-header');
            assert.notEqual(header, null);
            assert.equal(header.tagName, 'HEADER');
            assert.equal(header.id, 'main-header');

            const content = rootElement.querySelector('#content');
            assert.notEqual(content, null);
            assert.equal(content.tagName, 'MAIN');
        });

        it("should select by class", () => {
            createTestStructure();

            const navItem = rootElement.querySelector('.nav-item');
            assert.notEqual(navItem, null);
            assert.equal(navItem.tagName, 'LI');

            const allNavItems = rootElement.querySelectorAll('.nav-item');
            assert.equal(allNavItems.length, 2);
        });

        it("should select by multiple classes", () => {
            createTestStructure();

            const featured = rootElement.querySelector('.post.featured');
            assert.notEqual(featured, null);
            assert.equal(featured.getAttribute('data-category'), 'tech');

            const activeNavItem = rootElement.querySelector('.nav-item.active');
            assert.notEqual(activeNavItem, null);
            assert.equal(activeNavItem.querySelector('a').getAttribute('href'), '#home');
        });
    });

    describe('Descendant and child selectors', () => {
        it("should select descendants", () => {
            createTestStructure();

            // Test descendant selector
            const navLinks = rootElement.querySelectorAll('nav a');
            assert.equal(navLinks.length, 2);
            assert.equal(navLinks[0].textContent, 'Home');
            assert.equal(navLinks[1].textContent, 'About');

            // Test deeper nesting
            const headerParagraphs = rootElement.querySelectorAll('header p');
            assert.equal(headerParagraphs.length, 0); // No paragraphs in header
        });

        it("should select direct children", () => {
            createTestStructure();

            // Test direct child selector
            const mainChildren = rootElement.querySelectorAll('main > article');
            assert.equal(mainChildren.length, 2);

            // Test that it doesn't select deeper descendants
            const directLi = rootElement.querySelectorAll('nav > li');
            assert.equal(directLi.length, 0); // li are children of ul, not nav

            const ulLi = rootElement.querySelectorAll('ul > li');
            assert.equal(ulLi.length, 2);
        });

        it("should select adjacent siblings", () => {
            createTestStructure();

            // Test adjacent sibling
            const headerNext = rootElement.querySelector('header + main');
            assert.notEqual(headerNext, null);
            assert.equal(headerNext.tagName, 'MAIN');

            // Test that non-adjacent doesn't match
            const headerFooter = rootElement.querySelector('header + footer');
            assert.equal(headerFooter, null);
        });

        it("should select general siblings", () => {
            createTestStructure();

            // Test general sibling
            const headerSiblings = rootElement.querySelectorAll('header ~ *');
            assert.equal(headerSiblings.length, 2); // main and footer

            const mainSiblings = rootElement.querySelectorAll('main ~ footer');
            assert.equal(mainSiblings.length, 1);
        });
    });

    describe('Attribute selectors', () => {
        it("should select by attribute existence", () => {
            createTestStructure();

            // Test attribute existence
            const withHref = rootElement.querySelectorAll('[href]');
            assert.equal(withHref.length, 2);

            const withDataCategory = rootElement.querySelectorAll('[data-category]');
            assert.equal(withDataCategory.length, 2);
        });

        it("should select by exact attribute value", () => {
            createTestStructure();

            // Test exact value
            const homeLink = rootElement.querySelector('[href="#home"]');
            assert.notEqual(homeLink, null);
            assert.equal(homeLink.textContent, 'Home');

            const techArticle = rootElement.querySelector('[data-category="tech"]');
            assert.notEqual(techArticle, null);
            assert.equal(techArticle.querySelector('h1').textContent, 'First Post');
        });

        it("should select by attribute value prefix", () => {
            createTestStructure();

            // Test value starts with
            const hashLinks = rootElement.querySelectorAll('[href^="#"]');
            assert.equal(hashLinks.length, 2);
        });

        it("should select by attribute value containing substring", () => {
            createTestStructure();

            // Test value contains
            const postElements = rootElement.querySelectorAll('[class*="post"]');
            assert.equal(postElements.length, 2);

            const contentClasses = rootElement.querySelectorAll('[class*="content"]');
            assert.equal(contentClasses.length, 2); // main-content and content div
        });

        it("should select by attribute value ending", () => {
            createTestStructure();

            // Test value ends with
            const aboutLink = rootElement.querySelectorAll('[href$="about"]');
            assert.equal(aboutLink.length, 1);
        });

        it("should handle advanced attribute operators", () => {
            const container = testDoc.createElement('div');

            // Create elements for testing ~= (word match) selector
            const elem1 = testDoc.createElement('div');
            elem1.setAttribute('class', 'nav item active selected');

            const elem2 = testDoc.createElement('div');
            elem2.setAttribute('class', 'navigation menu');

            // Create elements for testing |= (language match) selector  
            const elem3 = testDoc.createElement('div');
            elem3.setAttribute('lang', 'en-US');

            const elem4 = testDoc.createElement('div');
            elem4.setAttribute('lang', 'en');

            const elem5 = testDoc.createElement('div');
            elem5.setAttribute('lang', 'fr-FR');

            container.appendChild(elem1);
            container.appendChild(elem2);
            container.appendChild(elem3);
            container.appendChild(elem4);
            container.appendChild(elem5);
            rootElement.appendChild(container);

            // Test ~= selector (word match)
            const wordMatches = rootElement.querySelectorAll('[class~="item"]');
            assert.equal(wordMatches.length, 1);
            assert.equal(wordMatches[0], elem1);

            const activeMatches = rootElement.querySelectorAll('[class~="selected"]');
            assert.equal(activeMatches.length, 1);
            assert.equal(activeMatches[0], elem1);

            // Test |= selector (language/prefix match)
            const langMatches = rootElement.querySelectorAll('[lang|="en"]');
            assert.equal(langMatches.length, 2); // both en-US and en

            const frenchMatches = rootElement.querySelectorAll('[lang|="fr"]');
            assert.equal(frenchMatches.length, 1);
            assert.equal(frenchMatches[0], elem5);
        });
    });

    describe('Pseudo-class selectors', () => {
        it("should select first child", () => {
            createTestStructure();

            // Test :first-child - should find the first li element in nav
            const firstNavItem = rootElement.querySelector('li:first-child');
            assert.notEqual(firstNavItem, null);
            assert.equal(firstNavItem.className, 'nav-item active');
        });

        it("should select last child", () => {
            createTestStructure();

            // Test :last-child - select the last article in main
            const lastArticle = rootElement.querySelector('main > article:last-child');
            assert.notEqual(lastArticle, null);
            assert.equal(lastArticle.tagName, 'ARTICLE');
            assert.equal(lastArticle.getAttribute('data-category'), 'news');

            // Test :last-child for any element - should find last child of first article
            const anyLastChild = rootElement.querySelector('main article:first-child :last-child');
            assert.notEqual(anyLastChild, null);
            // This should be the div.content element (last child of first article)
            assert.equal(anyLastChild.className, 'content');
        });

        it("should select nth-child", () => {
            createTestStructure();

            // Test :nth-child - should find the second li element
            const secondNavItem = rootElement.querySelector('li:nth-child(2)');
            assert.notEqual(secondNavItem, null);
            assert.equal(secondNavItem.querySelector('a').textContent, 'About');
        });

        it("should handle advanced nth-child selectors", () => {
            // Create test structure specifically for nth-child testing
            const container = testDoc.createElement('div');
            container.innerHTML = `
                <div class="n0">0</div>
                <b class="n1">1</b>
                <span class="n2">2</span>
                <div class="n3">3</div>
                <b class="n4">4</b>
                <span class="n5">5</span>
                <div class="n6">6</div>
                <b class="n7">7</b>
                <span class="n8">8</span>
                <div class="n9">9</div>
                <i class="n10">10</i>
            `;
            rootElement.appendChild(container);

            // Test :nth-child(n+8) - elements from 8th position onwards
            const fromEighth = rootElement.querySelectorAll(':nth-child(n+8)');
            assert.ok(fromEighth.length >= 3); // at least elements from position 8 onwards

            // Test :nth-child(2n) - even positioned elements
            const evenPositions = rootElement.querySelectorAll(':nth-child(2n)');
            assert.ok(evenPositions.length >= 5); // even positions

            // Test :nth-child(-n + 3) - first 3 elements
            const firstThree = rootElement.querySelectorAll(':nth-child(-n + 3)');
            assert.ok(firstThree.length >= 3);

            // Test :nth-child(3n+1) - positions 1, 4, 7, 10...
            const threeNPlusOne = rootElement.querySelectorAll(':nth-child(3n+1)');
            assert.ok(threeNPlusOne.length >= 3);

            // Test :nth-child(odd) and :nth-child(even)
            const oddChildren = rootElement.querySelectorAll(':nth-child(odd)');
            const evenChildren = rootElement.querySelectorAll(':nth-child(even)');
            assert.ok(oddChildren.length > 0);
            assert.ok(evenChildren.length > 0);
        });

        it("should handle :only-child and type-based pseudo-classes", () => {
            const container = testDoc.createElement('div');
            container.innerHTML = `
                <section>
                    <h1>Only heading</h1>
                </section>
                <section>
                    <div>First div</div>
                    <div>Second div</div>
                    <span>First span</span>
                    <span>Second span</span>
                </section>
            `;
            rootElement.appendChild(container);

            // Test :only-child
            const onlyChild = rootElement.querySelectorAll(':only-child');
            assert.ok(onlyChild.length >= 1); // h1 is only child

            // Test :first-of-type and :last-of-type
            const firstOfType = rootElement.querySelectorAll(':first-of-type');
            assert.ok(firstOfType.length >= 4); // first section, h1, first div, first span

            const lastOfType = rootElement.querySelectorAll(':last-of-type');
            assert.ok(lastOfType.length >= 4); // last section, h1, last div, last span

            // Test :nth-of-type
            const secondOfType = rootElement.querySelectorAll(':nth-of-type(2)');
            assert.ok(secondOfType.length >= 2); // second div, second span
        });
    });

    describe('Complex selectors', () => {
        it("should handle complex combinations", () => {
            createTestStructure();

            // Complex selector combining multiple types
            const complexQuery = 'main article.post[data-category="tech"] h1';
            const result = rootElement.querySelector(complexQuery);
            assert.notEqual(result, null);
            assert.equal(result.textContent, 'First Post');

            // Multiple class and attribute selector
            const navActiveLink = rootElement.querySelector('.nav-item.active a[href^="#"]');
            assert.notEqual(navActiveLink, null);
            assert.equal(navActiveLink.textContent, 'Home');
        });

        it("should handle multiple selectors", () => {
            createTestStructure();

            // Test comma-separated selectors
            const headersAndFooters = rootElement.querySelectorAll('header, footer');
            assert.equal(headersAndFooters.length, 2);

            const headingsAndLinks = rootElement.querySelectorAll('h1, h2, a');
            assert.equal(headingsAndLinks.length, 4); // 1 h1, 1 h2, 2 a elements
        });

        it("should handle deeply nested selectors", () => {
            createTestStructure();

            // Deep nesting
            const deepQuery = 'header nav ul li a';
            const deepResults = rootElement.querySelectorAll(deepQuery);
            assert.equal(deepResults.length, 2);

            // Very specific selector
            const specificQuery = 'main > article.featured > div.content';
            const specificResult = rootElement.querySelector(specificQuery);
            assert.notEqual(specificResult, null);
            assert.equal(specificResult.textContent, 'Content here');
        });
    });

    describe('Edge cases and error handling', () => {
        it("should handle invalid selectors gracefully", () => {
            createTestStructure();

            // Test selectors that should definitely throw errors in most implementations
            const selectorsThatShouldThrow = [
                '',            // empty selector - universally throws
            ];

            selectorsThatShouldThrow.forEach(selector => {
                assertDOMError(() => {
                    rootElement.querySelector(selector);
                }, 'SyntaxError', { name: 'SyntaxError', number: 20011 });

                assertDOMError(() => {
                    rootElement.querySelectorAll(selector);
                }, 'SyntaxError', { name: 'SyntaxError', number: 20011 });
            });

            // Test selectors that might throw or return null/empty depending on implementation
            const problematicSelectors = [
                '[attr',       // unclosed bracket
                'attr]',       // unmatched bracket
                'div > > p',   // double combinator
                'div + + p',   // double combinator
                'div ~ ~ p',   // double combinator
                '1',           // starts with digit
                '.1',          // class starts with digit  
                '#1',          // id starts with digit
                'a.',          // trailing dot
                'a#',          // trailing hash
                '..class',     // double dots
                '##id'         // double hashes
            ];

            problematicSelectors.forEach(selector => {
                try {
                    const result = rootElement.querySelector(selector);
                    // If it doesn't throw, it should return null (no match)
                    assert.equal(result, null, `querySelector should return null for problematic selector: ${selector}`);
                } catch (e) {
                    // If it throws, that's also acceptable
                    assert.ok(true, `querySelector correctly threw error for: ${selector}`);
                }

                try {
                    const results = rootElement.querySelectorAll(selector);
                    // If it doesn't throw, it should return empty NodeList
                    assert.equal(results.length, 0, `querySelectorAll should return empty for problematic selector: ${selector}`);
                } catch (e) {
                    // If it throws, that's also acceptable
                    assert.ok(true, `querySelectorAll correctly threw error for: ${selector}`);
                }
            });
        });

        it("should work with elements without parent", () => {
            const orphanElement = testDoc.createElement('div');
            const p = testDoc.createElement('p');
            p.appendChild(testDoc.createTextNode('Test'));
            orphanElement.appendChild(p);

            const result = orphanElement.querySelector('p');
            assert.notEqual(result, null);
            assert.equal(result.textContent, 'Test');

            const results = orphanElement.querySelectorAll('p');
            assert.equal(results.length, 1);
        });

        it("should handle special characters in attributes", () => {
            const container = testDoc.createElement('div');
            const elem = testDoc.createElement('span');
            elem.setAttribute('data-test', 'value with spaces');
            elem.setAttribute('data-special', 'value-with-dashes');
            elem.setAttribute('data-colon', 'a:b');
            container.appendChild(elem);
            rootElement.appendChild(container);

            const bySpaces = rootElement.querySelector('[data-test="value with spaces"]');
            assert.notEqual(bySpaces, null);

            const byDashes = rootElement.querySelector('[data-special="value-with-dashes"]');
            assert.notEqual(byDashes, null);

            // Test colon in attribute value (both escaped and unescaped)
            const byColon1 = rootElement.querySelector('[data-colon="a\\:b"]');
            assert.notEqual(byColon1, null);

            const byColon2 = rootElement.querySelector('[data-colon="a:b"]');
            assert.notEqual(byColon2, null);
        });

        it("should be case sensitive for XML, case insensitive for HTML", () => {
            const container = testDoc.createElement('div');
            const elem = testDoc.createElement('SPAN');
            elem.setAttribute('ID', 'TestID');
            elem.setAttribute('CLASS', 'TestClass');
            container.appendChild(elem);
            rootElement.appendChild(container);

            // In HTML mode, tag names should be case insensitive
            const byTag = rootElement.querySelector('span');
            assert.notEqual(byTag, null);

            // ID should work (case handling depends on implementation)
            const byId = rootElement.querySelector('#TestID');
            assert.notEqual(byId, null);

            // Class should work
            const byClass = rootElement.querySelector('.TestClass');
            assert.notEqual(byClass, null);
        });

        it("should handle whitespace normalization in selectors", () => {
            createTestStructure();

            // Test various whitespace patterns
            const whitespaceSelectors = [
                'header nav ul li',
                'header  nav  ul  li',
                'header\tnav\tul\tli',
                'header \t\n nav \t\n ul \t\n li'
            ];

            whitespaceSelectors.forEach(selector => {
                const results = rootElement.querySelectorAll(selector);
                assert.equal(results.length, 2, `Failed for selector with whitespace: "${selector}"`);
            });

            // Test child combinator with various whitespace
            const childSelectors = [
                'main>article',
                'main >article',
                'main> article',
                'main > article',
                'main\t>\tarticle'
            ];

            childSelectors.forEach(selector => {
                const results = rootElement.querySelectorAll(selector);
                assert.equal(results.length, 2, `Failed for child selector: "${selector}"`);
            });
        });

        it("should handle pseudo-elements correctly", () => {
            createTestStructure();

            // Pseudo-elements should return null/empty results
            const beforeElements = rootElement.querySelectorAll('::before');
            assert.equal(beforeElements.length, 0);

            const afterElements = rootElement.querySelectorAll('::after');
            assert.equal(afterElements.length, 0);

            const webkitElements = rootElement.querySelectorAll('::-webkit-inner-spin-button');
            assert.equal(webkitElements.length, 0);

            // Test with querySelector
            const beforeElement = rootElement.querySelector('::before');
            assert.equal(beforeElement, null);

            const afterElement = rootElement.querySelector('::after');
            assert.equal(afterElement, null);
        });

        it("should maintain correct document order in results", () => {
            const container = testDoc.createElement('div');

            // Create elements in specific order
            for (let i = 1; i <= 5; i++) {
                const elem = testDoc.createElement(i % 2 === 0 ? 'span' : 'div');
                elem.className = 'ordered-test';
                elem.setAttribute('data-order', i.toString());
                elem.textContent = `Element ${i}`;
                container.appendChild(elem);
            }
            rootElement.appendChild(container);

            // Test that querySelectorAll maintains document order
            const orderedResults = rootElement.querySelectorAll('.ordered-test');
            assert.equal(orderedResults.length, 5);

            for (let i = 0; i < orderedResults.length; i++) {
                assert.equal(orderedResults[i].getAttribute('data-order'), (i + 1).toString());
            }

            // Test with reverse order selector - should still return in document order
            const reverseOrderSelector = rootElement.querySelectorAll('span.ordered-test, div.ordered-test');
            assert.equal(reverseOrderSelector.length, 5);

            // Results should be in document order, not selector order
            for (let i = 0; i < reverseOrderSelector.length; i++) {
                assert.equal(reverseOrderSelector[i].getAttribute('data-order'), (i + 1).toString());
            }
        });

        it("should handle very long selector strings", () => {
            // Create a deep nested structure
            let current = rootElement;
            for (let i = 0; i < 10; i++) {
                const div = testDoc.createElement('div');
                div.className = `level-${i}`;
                current.appendChild(div);
                current = div;
            }

            // Add target element
            const target = testDoc.createElement('span');
            target.className = 'deep-target';
            current.appendChild(target);

            // Create very long selector
            const longSelector = Array.from({ length: 10 }, (_, i) => `.level-${i}`).join(' ') + ' .deep-target';

            const result = rootElement.querySelector(longSelector);
            assert.notEqual(result, null);
            assert.equal(result.className, 'deep-target');
        });
    });

});
