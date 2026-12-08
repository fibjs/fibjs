var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var xml = require('xml');
var fs = require('fs');
var path = require('path');

var props = [
    [],
    ['tagName', 'namespaceURI', 'prefix', 'localName'],
    [],
    ['data', 'length'],
    ['data', 'length'],
    [],
    [],
    ['target', 'data'],
    ['data', 'length'],
    [],
    ['name', 'systemId']
];
var attr_props = ['name', 'value', 'namespaceURI', 'prefix', 'localName'];

function dump_dom(dom) {
    var type = dom.nodeType;
    var o = {
        'nodeType': type,
        'nodeName': dom.nodeName,
        'nodeValue': dom.nodeValue,
        'childNodes': []
    };

    props[type].forEach((n) => {
        o[n] = dom[n];
    });

    if (type == 1) {
        o.attributes = [];
        var attrs = dom.attributes;
        var sz = attrs.length;
        for (var i = 0; i < sz; i++) {
            var o1 = {};
            var attr = attrs[i];

            attr_props.forEach((n) => {
                o1[n] = attr[n];
            });
            o.attributes.push(o1);
        }
    }

    var childs = dom.childNodes;
    if (childs) {
        var sz = childs.length;

        for (var i = 0; i < sz; i++)
            o.childNodes.push(dump_dom(childs[i]));
    }

    return o;
}

describe('xml', () => {
    // The corpus is snapshot-tested: every fixture is expected to parse.
    // 0145 is the one exception - its declaration claims version="42.88",
    // which is not a VersionNum ('1.' [0-9]+) and must be rejected. Expat
    // 2.11 enforces that production, so there is no DOM to snapshot.
    var parse_errors = {
        "0145": "ERR_XML_PARSE"
    };

    function _test(i) {
        var id = ("000" + i).slice(-4);
        var expected = parse_errors[id];

        if (expected) {
            it("xml_files/xml/" + id + ".xml", () => {
                var txt = fs.readTextFile(path.join(__dirname, "xml_files", "xml", id + ".xml"));
                assert.throws(() => xml.parse(txt), { code: expected });
            });
            return;
        }

        it("xml_files/xml/" + id + ".xml", () => {
            var txt = fs.readTextFile(path.join(__dirname, "xml_files", "xml", id + ".xml"));
            var json = fs.readTextFile(path.join(__dirname, "xml_files", "json", id + ".json"));
            var out = fs.readTextFile(path.join(__dirname, "xml_files", "out", id + ".xml"));

            var xdoc = xml.parse(txt);
            assert.equal(JSON.stringify(dump_dom(xdoc)), json);
            assert.equal(xdoc.toString(), out);

            var xdoc1 = xdoc.cloneNode();
            assert.notEqual(xdoc, xdoc1);
            assert.equal(JSON.stringify(dump_dom(xdoc1)), json);
            assert.equal(xdoc1.toString(), out);

            xdoc1.normalize();
            assert.equal(xdoc1.toString(), out);
            assert.equal(JSON.stringify(dump_dom(xdoc1)), json);
        });
    }

    for (var i = 1; i <= 1180; i++)
        _test(i);
});

