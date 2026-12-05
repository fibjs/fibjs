/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/XmlNode.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/XmlDocumentType.d.ts" />
/// <reference path="../interface/XmlElement.d.ts" />
/// <reference path="../interface/XmlNodeList.d.ts" />
/// <reference path="../interface/XmlText.d.ts" />
/// <reference path="../interface/XmlComment.d.ts" />
/// <reference path="../interface/XmlCDATASection.d.ts" />
/// <reference path="../interface/XmlProcessingInstruction.d.ts" />
/// <reference path="../interface/XmlDocumentFragment.d.ts" />
/**
 * @description XmlDocument is the root of the fibjs XML/HTML DOM: it owns the node tree and
 *  provides the factory methods that create nodes, the document-level query methods and the
 *  entry points for parsing and serializing a whole document
 *
 *  A document is created empty in XML mode (`new xml.Document()`), or with an html/head/body
 *  skeleton in HTML mode (`new xml.Document('text/html')`), and is filled by load() or by
 *  appending nodes produced by the create* factories. It is also what xml.parse() returns and
 *  what XmlNode.ownerDocument points to. A document node may hold one document element, one
 *  doctype, processing instructions, comments and a document fragment; text is rejected.
 *
 *  Concepts:
 *
 *  - **Document lifecycle**: `new xml.Document()` and the global `new XMLDocument()` build an
 *    empty XML document. In HTML mode the constructor immediately builds an `html` element
 *    containing `head` and `body`, and load() replaces the whole tree with the parsed one. In
 *    XML mode load() appends the parsed nodes to the current document - it does not reset it,
 *    so a second document element is silently dropped and a failed parse leaves the partial
 *    tree behind. xml.parse() always returns a fresh document.
 *  - **Modes**: the mode is fixed when the document is created (`text/xml` or `text/html`).
 *    XML mode is case-sensitive and strict (malformed input throws); HTML mode uses a tolerant
 *    tree builder, upper-cases the tag names of parsed elements, matches tag names
 *    case-insensitively, wraps a fragment in html/head/body and serializes empty elements with
 *    the HTML rules. head and body return null in XML mode (the DOM reports null for a
 *    document without them); title and the other HTML-only members throw an invalid-call
 *    error (20009) in XML mode.
 *  - **Creating nodes**: createElement/createElementNS, createTextNode, createComment,
 *    createCDATASection, createProcessingInstruction and createDocumentFragment return nodes
 *    owned by the document but detached until inserted. String parameters are validated, not
 *    coerced, so a non-string argument throws a TypeError (20005). An element created with
 *    createElementNS carries namespaceURI/prefix/localName but no xmlns declaration (see
 *    XmlNode for the serialization rule).
 *  - **Import and adopt**: importNode copies a node from another document into this one (deep
 *    by default) and leaves the source tree unchanged; adoptNode moves it (removing it from
 *    its old parent and changing ownerDocument). A Document node cannot be imported or
 *    adopted. Inserting a foreign node directly also adopts it - see XmlNode.
 *  - **Querying**: getElementsByTagName/getElementsByTagNameNS, getElementById,
 *    getElementsByClassName and querySelector/querySelectorAll search the whole document
 *    (documentElement included, unlike the XmlElement methods, which search descendants only).
 *    getElementById returns the first element in document order whose id attribute matches (an
 *    empty or unknown id gives null). Every query returns an XmlNodeList snapshot that owns
 *    strong references to its nodes, so results do not follow later mutations; the
 *    document-level indexes are invalidated automatically, no refresh call is needed.
 *  - **Serialization**: toString() and xml.serialize() produce the markup of the whole
 *    document. The XML declaration is emitted only when the document has declaration
 *    metadata: inputEncoding is filled by parsing and xmlStandalone is optional, and setting
 *    xmlVersion (or parsing a declaration) switches the declaration on; the standalone value
 *    is written only when a version is present. XML mode closes empty elements as `<tag/>`,
 *    HTML mode uses void tags or `<tag></tag>`.
 *
 *  Obtained from:
 *  - `xml.parse(source[, type][, options])` - parses and returns an XmlDocument;
 *  - `new xml.Document([type])` or the global `new XMLDocument([type])` - an empty XML
 *    document, or an html/head/body skeleton in HTML mode;
 *  - `new DOMParser().parseFromString(source, mimeType)` - see the DOMParser interface;
 *  - `document.cloneNode()` - a copy of the whole document, declaration included.
 *
 *  Example 1 - create a document from scratch and serialize it:
 *  ```JavaScript
 *  const xml = require('xml');
 *
 *  const doc = new xml.Document();
 *  const root = doc.createElement('note');
 *  root.appendChild(doc.createTextNode('hello'));
 *  root.appendChild(doc.createComment('tail'));
 *  doc.appendChild(root);
 *
 *  console.log(doc.documentElement.nodeName); // note
 *  console.log(doc.toString());                // <note>hello<!--tail--></note>
 *  ```
 *
 *  Example 2 - copy a node between documents with importNode:
 *  ```JavaScript
 *  const xml = require('xml');
 *
 *  const source = xml.parse('<catalog><book id="1">XML</book></catalog>');
 *  const target = new xml.Document();
 *  const book = target.importNode(source.getElementById('1'), true);
 *
 *  target.appendChild(target.createElement('shelf')).appendChild(book);
 *  console.log(book.ownerDocument === target);            // true
 *  console.log(source.documentElement.childNodes.length); // 1 (source unchanged)
 *  console.log(target.toString()); // <shelf><book id="1">XML</book></shelf>
 *  ```
 *
 *  Example 3 - work with an HTML document:
 *  ```JavaScript
 *  const xml = require('xml');
 *
 *  const doc = xml.parse('<html><head><title>Demo</title></head>'
 *      + '<body><p class="x">a</p><p>b</p></body></html>', 'text/html');
 *  doc.body.setAttribute('id', 'page');
 *
 *  console.log(doc.title);                                // Demo
 *  console.log(doc.getElementById('page').nodeName);      // BODY
 *  console.log(doc.querySelectorAll('p').length);         // 2
 *  console.log(doc.head.parentElement === doc.documentElement); // true
 *  ```
 *
 */
declare class Class_XmlDocument extends Class_XmlNode {
    /**
     * @description Constructs a document in the requested mode
     *
     *      The optional type selects the parsing mode and is fixed for the life of the document.
     *      `text/xml` (the default) builds an empty XML document; `text/html` immediately builds an
     *      html element with head and body children. Any other MIME type throws an Error (20004).
     *      The global `XMLDocument` class is the same constructor.
     *
     *      @param type the document mode, either "text/xml" or "text/html"
     *
     */
    constructor(type?: string);

    /**
     * @description Parses XML/HTML data into the document
     *
     *      source may be a string (encoded as utf8) or a Buffer. In XML mode the parsed nodes are
     *      appended to the current document: load() does not reset it, a second document element
     *      is silently dropped and a failed parse leaves the partial tree in place - create a
     *      fresh document for a fresh parse. In HTML mode the existing tree is discarded and
     *      rebuilt from the input. A Buffer in HTML mode first detects the charset from a charset
     *      meta tag (this is what fills inputEncoding); string input is taken as utf8. The options
     *      are the same parse limits as xml.parse.
     *
     *      options supports the following options (0, a negative value or Infinity disables the
     *      corresponding limit):
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "maxElementDepth": 1000,  // maximum element nesting depth
     *          "maxNodeCount": 1000000   // maximum number of nodes and attributes
     *      })
     *      ```
     *
     *      Exceeding a limit throws an Error (ERR_INVALID_STATE); malformed XML throws the same error with the
     *      line and column in the message. A non-number option throws a TypeError (20004), and a
     *      source that is neither string nor Buffer throws a TypeError (20005). The member returns
     *      nothing.
     *
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const doc = xml.parse('<a><b/></a>');
     *      doc.load('<c/>');
     *      console.log(doc.documentElement.nodeName); // a (XML mode appends; second root dropped)
     *
     *      const page = new xml.Document('text/html');
     *      page.load('<p>first');
     *      page.load('<p>second');
     *      console.log(page.body.textContent);              // second (HTML mode reloads)
     *      console.log(page.getElementsByTagName('p').length); // 1
     *      ```
     *
     *      @param source the XML or HTML data to parse
     *      @param options the parse limits, default { maxElementDepth: 1000, maxNodeCount: 1000000 }
     *
     */
    load(source: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, options?: {
        maxElementDepth?: number | string | boolean;
        maxNodeCount?: number | string | boolean;
    }): void;

    /**
     * @description Returns the encoding detected while parsing, or null when it is unknown
     *
     *      Set from the encoding pseudo-attribute of the XML declaration or, for a Buffer parsed
     *      in HTML mode, from the charset of a meta tag (both the charset attribute and the
     *      http-equiv form are recognized). A document built from a string in HTML mode and a
     *      document parsed without a declaration report null. The property is read-only;
     *      assigning to it is ignored.
     *
     */
    readonly inputEncoding: string | null;

    /**
     * @description Reads or writes the standalone flag of the XML declaration
     *
     *      false when the parsed document had no standalone pseudo-attribute, like the DOM (the
     *      "not specified" state is not exposed); assigning stores a boolean value and it is
     *      serialized only when the document also has a version (see toString). It does not
     *      affect parsing.
     *
     */
    xmlStandalone: boolean;

    /**
     * @description Reads or writes the version of the XML declaration
     *
     *      Reading returns "1.0" when the document was built without a declaration (the value is
     *      only stored once you assign one). The setter accepts a string only - a non-string
     *      argument throws a TypeError (20005). A non-empty version makes toString() emit the
     *      declaration, so setting it (with xmlStandalone and inputEncoding) documents the whole
     *      declaration.
     *
     */
    xmlVersion: string;

    /**
     * @description Returns the document type declaration, or null when the document has none
     *
     *      The returned XmlDocumentType is the doctype child node itself (the same object as
     *      `childNodes[0]` when the declaration comes first). An HTML document parsed from
     *      `<!DOCTYPE html>` keeps it as well; a document built with the create* factories has
     *      none. A document accepts at most one doctype - appending a second throws an Error
     *      (ERR_INVALID_STATE). removeChild clears the slot, while XmlNode.remove() and adoptNode() detach the
     *      node without clearing it, so this property then keeps reporting the detached doctype.
     *
     */
    readonly doctype: Class_XmlDocumentType | null;

    /**
     * @description Returns the document element, or null when the document has no root element
     *
     *      A document holds at most one element; appendChild/insertBefore/replaceChild reject a
     *      second one with an Error (ERR_INVALID_STATE). removeChild (and replaceChild) release the slot: after
     *      removing the root this property reads null and another element can be appended. The
     *      slot is a document-level field, so the generic XmlNode.remove() and adoptNode() do not
     *      release it - they detach the element but the document still reports it here and keeps
     *      rejecting a second element; remove the root with removeChild when it must be replaced.
     *
     */
    readonly documentElement: Class_XmlElement | null;

    /**
     * @description Returns the head element of an HTML document
     *
     *      Null in XML mode (the DOM reports null for a document without one); the constructor and
     *      the HTML parser create a head element, so it is normally present, and this member
     *      returns the first head element found under the document element.
     *
     */
    readonly head: Class_XmlElement | null;

    /**
     * @description Returns the text of the first title element of an HTML document
     *
     *      Only valid in HTML mode (20009 in XML mode). Returns the title's textContent, or an
     *      empty string when the document has no title element.
     *
     */
    readonly title: string;

    /**
     * @description Returns the body element of an HTML document
     *
     *      Null in XML mode; the constructor and the HTML parser create a body element, and parsed
     *      content is placed into it.
     *
     */
    readonly body: Class_XmlElement | null;

    /**
     * @description Returns a snapshot list of all elements with the specified tag name
     *
     *      The search covers the whole document, documentElement included (the XmlElement member
     *      of the same name searches descendants only); `*` matches every element. In XML mode the
     *      name is compared case-sensitively against tagName, so an unprefixed query does not
     *      match `p:name`; in HTML mode tag names are upper-cased and compared
     *      case-insensitively. The returned XmlNodeList is a snapshot that holds strong references
     *      to its nodes: a later insertion or removal does not change it, query again after a
     *      mutation. A document without a root element returns an empty list.
     *
     *      @param tagName the tag name to match, or `*` for every element
     *      @return an XmlNodeList of the matching elements in document order
     *
     */
    getElementsByTagName(tagName: string): Class_XmlNodeList;

    /**
     * @description Returns a snapshot list of all elements with the specified namespace URI and
     *      local name
     *
     *      Either argument may be `*`; the match uses the namespace URI and the localName, so an
     *      element is found through its namespace regardless of the prefix it was declared with.
     *      Like getElementsByTagName the result is a snapshot in document order.
     *
     *      @param namespaceURI the namespace URI to match, or `*`
     *      @param localName the local name to match, or `*`
     *      @return an XmlNodeList of the matching elements in document order
     *
     */
    getElementsByTagNameNS(namespaceURI: string, localName: string): Class_XmlNodeList;

    /**
     * @description Returns the first element whose id attribute has the specified value
     *
     *      The whole document is searched in document order and the first match wins; matching is
     *      case-sensitive, and an empty or unknown id returns null. The value is read from the
     *      `id` attribute in both modes. The XmlElement interface exposes a member of the same
     *      name that only searches its descendants.
     *
     *      @param id the id value to look for
     *      @return the matching XmlElement, or null when no element has that id
     *
     */
    getElementById(id: string): Class_XmlElement | null;

    /**
     * @description Returns a snapshot list of all elements with the specified class name(s)
     *
     *      The value is split on whitespace and an element must carry all the tokens to match
     *      (intersection), so `"a b"` selects elements whose class attribute contains both a and
     *      b. Matching is case-sensitive in both modes and covers the whole document; the result
     *      is a snapshot in document order.
     *
     *      @param className one or more class tokens separated by whitespace
     *      @return an XmlNodeList of the matching elements in document order
     *
     */
    getElementsByClassName(className: string): Class_XmlNodeList;

    /**
     * @description Creates a detached element node
     *
     *      The element keeps the case of tagName in both modes; in HTML mode tag lookups remain
     *      case-insensitive. The node belongs to the document but has no parent until it is
     *      inserted, and an empty name is accepted. A non-string argument throws a TypeError
     *      (20005). See XmlElement for the operations available on the result; use createElementNS
     *      when the element has a namespace.
     *
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const doc = new xml.Document();
     *      const root = doc.createElement('root');
     *      root.appendChild(doc.createTextNode('value'));
     *      doc.appendChild(root);
     *
     *      console.log(doc.documentElement.textContent); // value
     *      console.log(doc.toString());                  // <root>value</root>
     *      ```
     *
     *      @param tagName the name of the element
     *      @return returns the new XmlElement
     *
     */
    createElement(tagName: string): Class_XmlElement;

    /**
     * @description Creates a detached element node with a namespace
     *
     *      qualifiedName is split at the first colon into prefix and localName (no colon means an
     *      empty prefix and a localName equal to the name); namespaceURI, prefix and localName are
     *      stored on the element, but no xmlns attribute is added to the tree. Serialization adds
     *      the declaration when it is missing, so lookupPrefix on the detached element returns
     *      null until the subtree has been parsed with an explicit declaration. Either argument
     *      must be a string (TypeError 20005 otherwise).
     *
     *      @param namespaceURI the namespace URI of the new element
     *      @param qualifiedName the qualified name of the new element
     *      @return returns the new XmlElement
     *
     */
    createElementNS(namespaceURI: string, qualifiedName: string): Class_XmlElement;

    /**
     * @description Creates a detached text node
     *
     *      The data is stored verbatim and adjacent text nodes are not joined (call normalize()
     *      on the parent when a canonical shape is needed, or set textContent instead). A
     *      non-string argument throws a TypeError (20005).
     *
     *      @param data the character data of the new text node
     *      @return returns the new XmlText
     *
     */
    createTextNode(data: string): Class_XmlText;

    /**
     * @description Creates a detached comment node
     *
     *      The data is stored verbatim and appears inside the comment markup when serialized. A
     *      non-string argument throws a TypeError (20005).
     *
     *      @param data the comment text
     *      @return returns the new XmlComment
     *
     */
    createComment(data: string): Class_XmlComment;

    /**
     * @description Creates a detached CDATA section node
     *
     *      Valid in both modes; the data is stored verbatim (no escaping), is not splittable and
     *      serializes as `<![CDATA[data]]>`. A non-string argument throws a TypeError (20005).
     *
     *      @param data the character data of the section
     *      @return returns the new XmlCDATASection
     *
     */
    createCDATASection(data: string): Class_XmlCDATASection;

    /**
     * @description Creates a detached processing-instruction node
     *
     *      target names the instruction and data is its content; the returned node exposes target
     *      and data in addition to the XmlNode members, and serializes as `<?target data?>`. Both
     *      arguments must be strings (TypeError 20005 otherwise).
     *
     *      @param target the instruction target (the name before the data)
     *      @param data the instruction content
     *      @return returns the new XmlProcessingInstruction
     *
     */
    createProcessingInstruction(target: string, data: string): Class_XmlProcessingInstruction;

    /**
     * @description Creates an empty document fragment
     *
     *      A fragment is a lightweight container with no parent: when it is appended, inserted or
     *      used in place of a child, its children are spliced into the target and the fragment is
     *      emptied. It reports nodeName `\#document-fragment` and has no text content of its own.
     *
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const doc = new xml.Document();
     *      const root = doc.createElement('ul');
     *      const fragment = doc.createDocumentFragment();
     *      fragment.appendChild(doc.createElement('li'));
     *      fragment.appendChild(doc.createElement('li'));
     *
     *      root.appendChild(fragment);
     *      console.log(fragment.childNodes.length); // 0 (children were moved)
     *      console.log(root.childNodes.length);     // 2
     *      ```
     *
     *      @return returns the new XmlDocumentFragment; it is owned by this document but stays
     *      detached from the tree - see the XmlDocumentFragment class for its full semantics
     *
     */
    createDocumentFragment(): Class_XmlDocumentFragment;

    /**
     * @description Copies a node from another document into this document
     *
     *      deep defaults to true, so the whole subtree is copied; false imports only the node
     *      itself (an element still brings its attributes). The source stays in its document and
     *      is unchanged, while the copy and its subtree are owned by this document and have no
     *      parent. A Document node cannot be imported (ERR_INVALID_STATE); a non-node argument throws a
     *      TypeError (20005). Use adoptNode to move a node instead of copying it.
     *
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const source = xml.parse('<a><b>t</b></a>');
     *      const target = xml.parse('<c/>');
     *      const imported = target.importNode(source.documentElement.firstChild, true);
     *
     *      console.log(imported.ownerDocument === target);        // true
     *      console.log(source.documentElement.childNodes.length); // 1 (source unchanged)
     *      console.log(xml.serialize(imported));                  // <b>t</b>
     *      ```
     *
     *      @param importedNode the node to copy into this document
     *      @param deep whether to copy the whole subtree (the default is true)
     *      @return returns the imported node, owned by this document
     *
     */
    importNode(importedNode: Class_XmlNode, deep?: boolean): Class_XmlNode;

    /**
     * @description Moves a node from another document into this document
     *
     *      The node is removed from its old parent, its ownerDocument becomes this document and
     *      the same object is returned; no copy is made. Adopting the document's own root element
     *      (or doctype) detaches it, but like XmlNode.remove() this path does not release the
     *      document-level slot: documentElement (doctype) keeps reporting the detached node and a
     *      second element (doctype) is rejected - use removeChild first when the node must be
     *      replaced. A Document node cannot be adopted (ERR_INVALID_STATE); a non-node argument throws a
     *      TypeError (20005). Inserting a node into another document adopts it implicitly - see
     *      XmlNode.
     *
     *      @param adoptedNode the node to move into this document
     *      @return returns the adopted node, now owned by this document
     *
     */
    adoptNode(adoptedNode: Class_XmlNode): Class_XmlNode;

    /**
     * @description Returns the first element matching a CSS selector
     *
     *      The search covers the whole document, documentElement included, and returns the first
     *      match in document order or null when nothing matches; a document without a root element
     *      also returns null. An invalid selector throws a SyntaxError (ERR_INVALID_STATE). The supported
     *      selector grammar is listed in the XmlElement class comment; querySelectorAll returns
     *      every match as a snapshot. See XmlElement.querySelector for the descendant-only variant.
     *
     *      @param selectors the CSS selector to match
     *      @return the first matching element, or null when there is no match
     *
     */
    querySelector(selectors: string): Class_XmlElement | null;

    /**
     * @description Returns a snapshot list of all elements matching a CSS selector
     *
     *      The search covers the whole document, documentElement included. The returned
     *      XmlNodeList is a snapshot in document order that holds strong references to its nodes:
     *      a later mutation does not change it, query again after changing the tree. A document
     *      without a root element returns null; an invalid selector throws a SyntaxError (ERR_INVALID_STATE).
     *
     *      @param selectors the CSS selector to match
     *      @return an XmlNodeList of the matching elements in document order
     *
     */
    querySelectorAll(selectors: string): Class_XmlNodeList | null;

}

