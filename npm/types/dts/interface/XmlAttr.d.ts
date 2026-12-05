/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * @description The XmlAttr object represents one attribute of an XmlElement: a name, a value
 *  and the namespace information needed to serialize it
 *
 *  In most code an attribute is read and written as a string through getAttribute and
 *  setAttribute; XmlAttr exists for the cases that need the attribute as an object - the
 *  namespace-qualified name, a value mutated through a reference, or an attribute node
 *  that is moved between elements. Attribute nodes are not part of the tree: they do not
 *  appear in childNodes, they have no parent and they are not XmlNode objects.
 *
 *  Concepts:
 *
 *  - **Names and namespaces**: name is the qualified name as written (`n:v`), prefix is
 *    the namespace prefix (`n`, null when absent) and localName is the part after the
 *    colon (`v`, equal to name when there is no prefix). namespaceURI is null for an
 *    attribute without a namespace; an xmlns declaration reports
 *    `http://www.w3.org/2000/xmlns/` and an attribute using the built-in xml prefix
 *    reports the XML namespace URI. In HTML mode the parser lower-cases attribute names
 *    and name lookup through the attribute map is case-insensitive for namespace-less
 *    attributes; in XML mode names are case-sensitive.
 *  - **Value and serialization**: the value is stored as text. Writing it updates the
 *    element serialization immediately and invalidates the document-level id/class query
 *    indexes, so the next query sees the new value. String(attr) returns the serialized
 *    form ` name="value"` with a leading space and XML escaping - a fibjs extension
 *    shared by the native object model.
 *  - **Not an XmlNode**: fibjs declares nodeType, parentNode, ownerDocument, isEqualNode
 *    and the other tree members on XmlNode only, so an XmlAttr has none of them; the
 *    nodeName and nodeValue aliases are kept for compatibility with the standard Attr
 *    interface. ownerElement and specified are not implemented at all.
 *
 *  Obtained from:
 *  - `element.getAttributeNode(name)` and `element.getAttributeNodeNS(namespaceURI,
 *    localName)`;
 *  - `element.attributes.item(index)`, `getNamedItem(name)` and indexed access;
 *  - `attr.cloneNode()` — a detached copy with the same name, value and namespace
 *    information (the copy has no owner, since attributes have no ownerElement here).
 *
 *  Example 1 — read an attribute node, including its namespace parts:
 *  ```JavaScript
 *  const xml = require('xml');
 *
 *  const doc = xml.parse('<svg xmlns:xlink="http://www.w3.org/1999/xlink">'
 *      + '<use xlink:href="#icon" width="16"/></svg>');
 *  const use = doc.documentElement.firstElementChild;
 *  const href = use.getAttributeNode('xlink:href');
 *
 *  console.log(href.name);         // xlink:href
 *  console.log(href.prefix);       // xlink
 *  console.log(href.localName);    // href
 *  console.log(href.namespaceURI); // http://www.w3.org/1999/xlink
 *  console.log(href.value);        // #icon
 *  console.log(String(href));      //  xlink:href="#icon"
 *  ```
 *
 *  Example 2 — mutate the value through the node and see it in the tree:
 *  ```JavaScript
 *  const xml = require('xml');
 *
 *  const doc = xml.parse('<input id="name" value="old"/>');
 *  const element = doc.documentElement;
 *  const attr = element.getAttributeNode('value');
 *
 *  attr.value = 'new';
 *  console.log(element.getAttribute('value')); // new
 *  console.log(String(element));               // <input id="name" value="new"/>
 *
 *  const copy = attr.cloneNode();
 *  copy.value = 'other';
 *  console.log(element.getAttribute('value')); // new, the copy is detached
 *  console.log(copy.name);                     // value
 *  ```
 *
 *  Example 3 — namespace declarations are ordinary attributes:
 *  ```JavaScript
 *  const xml = require('xml');
 *
 *  const doc = xml.parse('<root xmlns="urn:default" xmlns:p="urn:p" p:id="7"/>');
 *  const map = doc.documentElement.attributes;
 *
 *  console.log(map.length);                            // 3
 *  console.log(map.getNamedItem('xmlns').value);       // urn:default
 *  console.log(map.getNamedItem('xmlns:p').value);     // urn:p
 *  console.log(map.getNamedItem('p:id').value);        // 7
 *  console.log(map.getNamedItem('p:id').namespaceURI); // urn:p
 *  ```
 *
 */
declare class Class_XmlAttr extends Class_object {
    /**
     * @description Queries the local name of the element
     *
     *      If the selected node has no namespace, this property is equivalent to nodeName.
     *      For an attribute without a prefix the local name is identical to name; for `n:v` it
     *      is `v`. Read-only.
     *
     */
    readonly localName: string;

    /**
     * @description The value of the attribute
     *
     *      Writing is visible through getAttribute, through the element serialization and to
     *      later queries (the change invalidates the document id/class query indexes). Only a
     *      string is accepted; any other value throws a type error (20005) instead of being
     *      converted with String(). nodeValue is an alias of this property.
     *
     */
    value: string;

    /**
     * @description The name of the attribute
     *
     *      The qualified name as written in the document, prefix included (`n:v`); the HTML
     *      parser lower-cases attribute names. Read-only: the name cannot be changed through
     *      the node. nodeName is an alias of this property.
     *
     */
    readonly name: string;

    /**
     * @description Queries the namespace URI of the element
     *
     *      If the selected node has no namespace, this property returns null. Namespace
     *      declarations report `http://www.w3.org/2000/xmlns/` (both the default `xmlns` and a
     *      prefixed `xmlns:p`), and an attribute using the built-in xml prefix reports the XML
     *      namespace URI. Read-only.
     *
     */
    readonly namespaceURI: string | null;

    /**
     * @description Queries and sets the namespace prefix of the element
     *
     *      The value is null when the attribute has no prefix. Writing a prefix does not
     *      change name, but it does change serialization: the attribute is written with the
     *      new prefix and a matching xmlns declaration is added to the element when needed.
     *
     */
    get prefix(): string | null;
    set prefix(v: string);

    /**
     * @description The name of the attribute, for compatibility purposes
     *
     *      The value is the same as name (nodeName is not a separate storage).
     *
     */
    readonly nodeName: string;

    /**
     * @description The value of the attribute, for compatibility purposes
     *
     *      The getter returns the same string as value and the setter stores through the same
     *      path, including the query-index invalidation; only strings are accepted (20005
     *      otherwise).
     *
     */
    nodeValue: string;

    /**
     * @description Clones the XmlAttr object
     *
     *      The copy carries name, value, prefix and namespaceURI and is detached: it does not
     *      belong to any element until it is set on one with setAttributeNode. The copy has no
     *      owner element, because fibjs attributes do not expose ownerElement at all. The
     *      optional deep argument of the standard cloneNode is meaningless for an attribute
     *      and is ignored.
     *
     *      Example — clone an attribute and attach the copy to another element:
     *      ```JavaScript
     *      const xml = require('xml');
     *
     *      const doc = xml.parse('<s><a id="x1"/><b/></s>');
     *      const source = doc.documentElement.firstElementChild;
     *      const copy = source.getAttributeNode('id').cloneNode();
     *
     *      copy.value = 'x2';
     *      doc.documentElement.lastElementChild.setAttributeNode(copy);
     *      console.log(String(doc)); // <s><a id="x1"/><b id="x2"/></s>
     *      ```
     *
     *      @return returns a copy of the XmlAttr object
     *
     */
    cloneNode(): Class_XmlAttr;

}

