// Unit coverage for the IDL validators run by tools/idlc.js:
//
//   tools/util/check_overloads.js      overload shadowing (String variants)
//   tools/util/check_callback_shapes.js bare Function before Function(...)
//   tools/util/check_unions.js         parameter-position unions (A|B)
//   tools/util/check_struct_fields.js  defaulted records and required fields
//   tools/util/check_map_types.js      inline/named maps and map alternatives
//   tools/util/check_generic_types.js  Value/Variant/Array/Object/NArray/NObject gate
//
// They are pure functions of the parsed IDL (defs -> problems), so the cases
// below feed them synthetic definitions. The last suite runs them over the
// real corpus (idl/): idlc already fails on a problem, this keeps the checks
// themselves honest — a validator that silently stops reporting is a
// regression the compiler cannot show on its own.

var { describe, it } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var child_process = require('child_process');
var tmp = require('../_helpers/tmp');

var check_unions = require('../../tools/util/check_unions');
var check_overloads = require('../../tools/util/check_overloads');
var check_callback_shapes = require('../../tools/util/check_callback_shapes');
var check_idl_docs = require('../../tools/util/check_idl_docs');
var check_generic_types = require('../../tools/util/check_generic_types');
var check_struct_fields = require('../../tools/util/check_struct_fields');
var check_map_types = require('../../tools/util/check_map_types');
var narrowed_overloads = require('../../tools/util/narrowed-overloads');
var examples = require('../../tools/check_idl_examples');

// The examples must run under the very binary hosting the suite (the same
// contract as the other subprocess suites of test/main.js); FIBJS overrides.
var FIBJS = process.env.FIBJS || process.execPath;

function realDefs() {
    var defs = parser(path.resolve(__dirname, '../../idl'));
    // the checks consume the marked IR (`typeOnly`, filled parameter names),
    // exactly as tools/idlc.js hands it to them
    narrowed_overloads.mark(defs);
    return defs;
}

function blockOf(owner, code, extra) {
    var parts = owner.split('.');
    var b = {
        owner: owner,
        def: parts[0],
        member: parts.length > 1 ? parts.slice(1).join('.') : null,
        where: parts.length > 1 ? 'member' : 'declare',
        index: 0,
        marker: null,
        class: null,
        value: null,
        code: code
    };
    Object.keys(extra || {}).forEach(function (k) { b[k] = extra[k]; });
    return b;
}

function makeDef(members) {
    return {
        Foo: {
            declare: { name: 'Foo', extend: 'object' },
            members: members
        }
    };
}

function method(name, params, options) {
    options = options || {};

    var mem = {
        memType: options.memType || 'method',
        name: name,
        static: !!options.static,
        params: params.map(function (p, i) {
            return {
                type: p.type,
                name: p.name || ('p' + i),
                isarray: !!p.isarray,
                default: p.default !== undefined ? p.default : null,
                callback: p.callback
            };
        })
    };

    if (options.type !== undefined)
        mem.type = options.type;

    return mem;
}

describe('check_unions', () => {
    it('accepts a canonical Buffer|String parameter', () => {
        var problems = check_unions(makeDef([
            method('foo', [{ type: 'Buffer|String' }])
        ]));

        assert.deepStrictEqual(problems, []);
    });

    it('rejects a duplicated alternative', () => {
        var problems = check_unions(makeDef([
            method('foo', [{ type: 'Buffer|Buffer' }])
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'duplicate');
    });

    it('rejects a universal alternative that is not last', () => {
        var problems = check_unions(makeDef([
            method('foo', [{ type: 'Value|Integer' }])
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'order');
    });

    it('enforces the conversion order: Number before Date', () => {
        // A Date alternative before Number reads a seconds number as
        // milliseconds in the lenient pass; the numeric alternative must come
        // first. `Integer|String` is no longer an order problem: the numeric
        // family stopped converting Dates/Buffers/objects, and a real string
        // matches the String alternative first.
        var bad = check_unions(makeDef([
            method('foo', [{ type: 'Date|Number' }])
        ]));
        assert.equal(bad.length, 1);
        assert.equal(bad[0].kind, 'order');

        // the canonical order of the runtime preference
        var good = check_unions(makeDef([
            method('foo', [{ type: 'Number|Date' }])
        ]));
        assert.deepStrictEqual(good, []);
    });

    it('rejects a default no alternative can take', () => {
        // Buffer takes a Buffer (or an array/typed array), Object a plain
        // object; a string default matches neither.
        var problems = check_unions(makeDef([
            method('foo', [{ type: 'Buffer|Object', default: { value: '"oops"' } }])
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'default');

        var fine = check_unions(makeDef([
            method('foo', [{ type: 'Buffer|Object', default: { value: 'v8::Object::New(isolate->m_isolate)' } }])
        ]));
        assert.deepStrictEqual(fine, []);
    });

    it('covers event parameters (the listener signature)', () => {
        var problems = check_unions(makeDef([
            method('change', [{ type: 'Date|Number' }], { memType: 'event' })
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].member, 'change');
    });
});

describe('check_overloads', () => {
    it('reports a String overload declared before a Blob load', () => {
        // a Buffer argument reaches the String lenient pass (utf8 rendering)
        // and the Blob overload never sees it
        var problems = check_overloads(makeDef([
            method('foo', [{ type: 'String' }]),
            method('foo', [{ type: 'Blob' }])
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].member, 'foo');
        assert.equal(problems[0].slot, 1);
        assert.equal(problems[0].stringType, 'String');
        assert.equal(problems[0].shadowedType, 'Blob');
    });

    it('reports a String overload declared before an own-toString object load', () => {
        var problems = check_overloads(makeDef([
            method('foo', [{ type: 'String' }]),
            method('foo', [{ type: 'Headers' }])
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].shadowedType, 'Headers');
    });

    it('does not report the canonical numeric order', () => {
        // String|Integer is the runtime preference order, and a Buffer
        // argument reaches the Buffer overload in the strict pass
        assert.deepStrictEqual(check_overloads(makeDef([
            method('foo', [{ type: 'String' }]),
            method('foo', [{ type: 'Buffer' }])
        ])), []);

        assert.deepStrictEqual(check_overloads(makeDef([
            method('foo', [{ type: 'String' }]),
            method('foo', [{ type: 'Integer' }])
        ])), []);
    });

    it('does not report a host/port style pair', () => {
        // net.connect(Integer port, String host) then (String url, Integer
        // timeout): the two forms do not share a call
        assert.deepStrictEqual(check_overloads(makeDef([
            method('connect', [{ type: 'Integer' }, { type: 'String' }], { static: true }),
            method('connect', [{ type: 'String' }, { type: 'Integer' }], { static: true })
        ])), []);
    });

    it('does not report a structured overload declared before String', () => {
        assert.deepStrictEqual(check_overloads(makeDef([
            method('foo', [{ type: 'Blob' }]),
            method('foo', [{ type: 'String' }])
        ])), []);
    });
});

describe('check_callback_shapes', () => {
    var shaped = { type: 'Function', callback: { params: [{ type: 'Error', name: 'e' }], ret: null } };

    it('reports a bare Function declared before a shaped Function at one slot', () => {
        var problems = check_callback_shapes(makeDef([
            method('foo', [{ type: 'String' }, { type: 'Function' }]),
            method('foo', [{ type: 'String' }, shaped])
        ]));

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'shadowing');
        assert.equal(problems[0].slot, 1);
        assert.equal(problems[0].bareOverload, 1);
        assert.equal(problems[0].shapedOverload, 2);
    });

    it('accepts a shaped Function with a bare fallback after it', () => {
        assert.deepStrictEqual(check_callback_shapes(makeDef([
            method('foo', [{ type: 'String' }, shaped]),
            method('foo', [{ type: 'String' }, { type: 'Function' }])
        ])), []);
    });

    it('ignores shaped callbacks in different slots', () => {
        assert.deepStrictEqual(check_callback_shapes(makeDef([
            method('foo', [{ type: 'Function' }, { type: 'String' }]),
            method('foo', [{ type: 'String' }, shaped])
        ])), []);
    });
});

// ---- check_idl_docs: synthetic definitions --------------------------------
// The documentation checker (X1-X13, idl/README.md section 2) is a pure
// function of the parsed IDL too; `baseline: null` runs it in absolute mode,
// where every rule is zero tolerance.

var ABSOLUTE = { baseline: null, report: false };

function docOf(descript, detail, params, ret) {
    var doc = { descript: descript, detail: detail || [], params: params || [] };
    if (ret)
        doc['return'] = { descript: ret };
    return doc;
}

function jsBlock(code) {
    return '```JavaScript\n' + code + '\n```';
}

function declDoc(blocks) {
    return docOf('Sample definition', [
        'A long enough declaration-level explanation: it says what the definition is',
        'for, when to use it and how to obtain an instance, so the declaration passes',
        'the X5 detail and length requirements without depending on the blocks below.',
        '',
        blocks.join('\n\n')
    ]);
}

function docDef(name, kind, declareDoc, members) {
    return {
        declare: { name: name, type: kind, extend: 'object', doc: declareDoc },
        members: members || []
    };
}

function docMember(name, doc, options) {
    options = options || {};
    return {
        memType: options.memType || 'method',
        name: name,
        static: !!options.static,
        type: options.type !== undefined ? options.type : 'Integer',
        params: (options.params || []).map(function (n) {
            return { type: 'String', name: n, default: null };
        }),
        doc: doc
    };
}

// a definition that satisfies every rule in absolute mode
function compliantDef(name) {
    var memberDoc = docOf('Echoes the value', [
        'Returns the value unchanged; the longer wording keeps the member doc above',
        'the thin threshold and gives X4 a detail section to find.'
    ], [{ name: 'value', descript: 'the value to echo back' }], 'the value');

    return docDef(name, 'module', declDoc([jsBlock('console.log("first");'), jsBlock('console.log("second");')]), [
        docMember('doIt', memberDoc, { params: ['value'] })
    ]);
}

function runDocs(def, options) {
    options = options || ABSOLUTE;
    var defs = {};
    defs[def.declare.name] = def;
    return check_idl_docs(defs, options);
}

function problemsOf(def, rule, options) {
    return runDocs(def, options).filter(function (p) { return p.rule === rule; });
}

describe('check_idl_docs', () => {
    it('accepts a fully documented definition in absolute mode', () => {
        assert.deepStrictEqual(runDocs(compliantDef('Good')), []);
    });

    it('reports X7 when a definition carries fewer than two examples', () => {
        var def = compliantDef('Few');
        def.declare.doc = declDoc([jsBlock('console.log("only one");')]);
        var x7 = problemsOf(def, 'X7');
        assert.equal(x7.length, 1);
        assert.ok(/needs at least 2/.test(x7[0].message));
    });

    it('requires three examples for a big definition', () => {
        var members = [];
        for (var i = 0; i < 20; i++)
            members.push(docMember('m' + i, compliantDef('X').members[0].doc, { params: ['value'] }));
        var def = docDef('Big', 'interface', declDoc([jsBlock('console.log("a");'), jsBlock('console.log("b");')]), members);
        var x7 = problemsOf(def, 'X7');
        assert.equal(x7.length, 1);
        assert.ok(/needs at least 3/.test(x7[0].message));
    });

    it('does not require examples on record definitions (X7)', () => {
        var def = docDef('Opts', 'struct', docOf(
            'Options for the sample call',
            ['The fields below describe the record; the declaration itself is a type, not a call entry point.']
        ), []);
        def.fields = [{ name: 'value', type: 'String', default: null, doc: docOf('the value') }];

        assert.equal(problemsOf(def, 'X7').length, 0);
    });

    it('reports malformed and unknown example markers (X6)', () => {
        var def = compliantDef('Marked');
        def.declare.doc = declDoc([
            jsBlock('// fragment:\nvar a = 1;'),
            jsBlock('// requires: postgres\nvar b = 2;')
        ]);
        var x6 = problemsOf(def, 'X6');
        assert.equal(x6.length, 2);
        assert.ok(x6.some(function (p) { return /non-empty reason/.test(p.message); }));
        assert.ok(x6.some(function (p) { return /not one of/.test(p.message); }));
    });

    it('accepts fragment/requires markers and a top-level await block (X6)', () => {
        var def = compliantDef('Marked');
        def.declare.doc = declDoc([
            jsBlock('// fragment: constructor shape only\nnew Something(1, 2);'),
            jsBlock('// requires: redis\nvar c = redis.createClient();'),
            jsBlock('await Promise.resolve();')
        ]);
        assert.deepStrictEqual(runDocs(def), []);
    });

    it('reports an unmarked block that is not valid JavaScript (X6)', () => {
        var def = compliantDef('Broken');
        def.declare.doc = declDoc([
            jsBlock('const broken = ;'),
            jsBlock('console.log("fine");')
        ]);
        var x6 = problemsOf(def, 'X6');
        assert.equal(x6.length, 1);
        assert.ok(/not valid JavaScript/.test(x6[0].message));
    });

    it('reports X9 when a member example constructs an abstract base class', () => {
        var def = compliantDef('Base');
        def.members[0].doc.detail.push(jsBlock('var s = new Stream();'));
        var x9 = problemsOf(def, 'X9');
        assert.equal(x9.length, 1);
        assert.equal(x9[0].member, 'doIt');
        assert.ok(/`Stream`/.test(x9[0].message));
    });

    it('does not mistake a longer class name for a base class (X9)', () => {
        var def = compliantDef('Base');
        def.members[0].doc.detail.push(jsBlock('var s = new StreamReader();'));
        assert.equal(problemsOf(def, 'X9').length, 0);
    });

    it('reports X10 when a base class member example skips the concrete subclasses', () => {
        var def = compliantDef('Stream');
        def.members[0].doc.detail.push(jsBlock('var s = getStream();'));
        var x10 = problemsOf(def, 'X10');
        assert.equal(x10.length, 1);
        assert.ok(/io\.MemoryStream/.test(x10[0].message));
    });

    it('accepts a base class member example built on a concrete subclass (X10)', () => {
        var def = compliantDef('Stream');
        def.members[0].doc.detail.push(jsBlock('var s = new io.MemoryStream();'));
        assert.equal(problemsOf(def, 'X10').length, 0);
    });

    it('reports X11 when a record field has no documentation', () => {
        var def = docDef('Opts', 'struct', declDoc([jsBlock('console.log("one");'), jsBlock('console.log("two");')]), []);
        def.fields = [
            { name: 'value', type: 'String', default: null, doc: docOf('the value to send') },
            { name: 'extra', type: 'Integer', default: null, doc: docOf('') }
        ];

        var x11 = problemsOf(def, 'X11');

        assert.equal(x11.length, 1);
        assert.equal(x11[0].member, 'extra');
        assert.ok(/no documentation/.test(x11[0].message));

        def.fields[1].doc = docOf('an extra value');
        assert.equal(problemsOf(def, 'X11').length, 0);
    });

    it('reports X12 when the prose compares behavior with Node.js', () => {
        var def = compliantDef('Compat');
        def.declare.doc.detail.push('This matches Node.js and keeps the same defaults.');

        var x12 = problemsOf(def, 'X12');

        assert.equal(x12.length, 1);
        assert.ok(/compares behavior/.test(x12[0].message));

        def.declare.doc.detail[def.declare.doc.detail.length - 1] =
            'This keeps the same defaults.';
        assert.equal(problemsOf(def, 'X12').length, 0);
    });

    it('reports X13 when an @return description repeats returns', () => {
        var def = compliantDef('Ret');
        def.members[0].doc['return'].descript = 'returns the value';

        var x13 = problemsOf(def, 'X13');

        assert.equal(x13.length, 1);
        assert.ok(/starts with "returns"/.test(x13[0].message));

        def.members[0].doc['return'].descript = 'the value';
        assert.equal(problemsOf(def, 'X13').length, 0);
    });

    it('reports X2 when @param names do not match the declaration', () => {
        var def = compliantDef('Sig');
        def.members[0].doc.params = [{ name: 'valeu', descript: 'the value' }];
        var x2 = problemsOf(def, 'X2');
        assert.equal(x2.length, 1);
        assert.ok(/`value`/.test(x2[0].message));
    });

    it('reports X2 when the @param count does not match the declaration', () => {
        var def = compliantDef('Sig');
        def.members[0].doc.params = [
            { name: 'value', descript: 'the value' },
            { name: 'extra', descript: 'not declared' }
        ];
        var x2 = problemsOf(def, 'X2');
        assert.equal(x2.length, 1);
        assert.ok(/@param count 2/.test(x2[0].message));
    });

    it('reports X2 for @return on a declaration without a return type', () => {
        var def = compliantDef('Void');
        def.members[0].type = null;
        var x2 = problemsOf(def, 'X2');
        assert.equal(x2.length, 1);
        assert.ok(/no return type/.test(x2[0].message));
    });

    it('exempts const members from X3/X4', () => {
        var def = compliantDef('Consts');
        def.members.push(docMember('MAX', docOf('The maximum', [], []), { memType: 'const' }));
        assert.deepStrictEqual(runDocs(def), []);
    });

    it('tolerates baseline counts and still rejects a definition outside the baseline', () => {
        var oldDef = compliantDef('Old');
        oldDef.declare.doc = declDoc([jsBlock('console.log("one");')]);
        assert.ok(runDocs(oldDef).some(function (p) { return p.rule === 'X7'; }));

        var dir = tmp.dir('idl-docs-');
        var baselinePath = path.join(dir, 'baseline.json');
        fs.writeFileSync(baselinePath, JSON.stringify({
            global: { X7: 1 },
            definitions: { Old: { X7: 1 } }
        }));
        try {
            assert.deepStrictEqual(runDocs(oldDef, { baseline: baselinePath, report: false }), []);

            var newDef = compliantDef('New');
            newDef.declare.doc = declDoc([jsBlock('console.log("one");')]);
            var problems = runDocs(newDef, { baseline: baselinePath, report: false });
            assert.ok(problems.some(function (p) { return p.rule === 'X7'; }));
        } finally {
            fs.unlinkSync(baselinePath);
            tmp.remove(dir);
        }
    });
});

// The corpus itself: idlc runs the same three validators before generating, so
// a failure here means the checks stopped reporting rather than the corpus
// turning bad (idlc would have failed first).
var parser = null;
try {
    parser = require('../../tools/util/parser');
} catch (e) {
    // the tool dependencies (pegjs) are installed by the build environment;
    // without them only the synthetic suites above can run
}

function parseIdlFiles(files) {
    var dir = tmp.dir('fibjs-idl-');
    try {
        Object.keys(files).forEach(function (name) {
            fs.writeFileSync(path.join(dir, name), files[name]);
        });
        return parser(dir);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

function parseIdl(text) {
    return parseIdlFiles({ 'test.idl': text });
}

describe('check_generic_types', () => {
    function def(name, members) {
        return { [name]: makeDef(members).Foo };
    }

    it('accepts a whitelisted Value parameter', () => {
        var problems = check_generic_types(
            def('Foo', [method('any', [{ type: 'Value', name: 'v' }])]),
            { whitelist: [{ def: 'Foo', reason: 'the whole family is generic' }] });

        assert.deepStrictEqual(problems, []);
    });

    it('accepts a member-level entry', () => {
        var defs = def('Bar', [method('keep', [{ type: 'Variant', name: 'v' }]),
            method('keep', [{ type: 'Integer', name: 'n' }])]);

        assert.deepStrictEqual(check_generic_types(defs, {
            whitelist: [{ def: 'Bar', member: 'keep', param: 'v', reason: 'reviewed' }]
        }), []);
    });

    it('accepts a members list and a position kind', () => {
        var defs = def('Bar', [method('a', [{ type: 'Object', name: 'v' }]),
            method('b', [{ type: 'Object', name: 'v' }])]);

        assert.deepStrictEqual(check_generic_types(defs, {
            whitelist: [{ def: 'Bar', members: ['a', 'b'], kind: 'param', type: 'Object', reason: 'reviewed' }]
        }), []);
    });

    it('rejects an unlisted Value parameter', () => {
        var problems = check_generic_types(
            def('Baz', [method('newMember', [{ type: 'Value', name: 'v' }])]),
            { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].def, 'Baz');
        assert.equal(problems[0].member, 'newMember');
        assert.equal(problems[0].param, 'v');
        assert.equal(problems[0].position, 'param');
    });

    it('rejects a Value alternative inside a union', () => {
        var problems = check_generic_types(
            def('Baz', [method('newMember', [{ type: 'String|Variant', name: 'v' }])]),
            { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].type, 'Variant');
    });

    it('rejects an unlisted generic return value', () => {
        var problems = check_generic_types(
            def('Baz', [method('ret', [], { type: 'Variant' })]),
            { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].position, 'return');
    });

    it('rejects an unlisted generic property', () => {
        var problems = check_generic_types(
            def('Baz', [{ memType: 'prop', name: 'p', type: 'Object' }]),
            { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].position, 'property');
    });

    it('rejects an unlisted generic callback return', () => {
        var problems = check_generic_types(
            def('Baz', [method('cb', [{
                type: 'Function', name: 'fn',
                callback: { params: [], ret: 'Value' }
            }])]),
            { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].position, 'callback-return');
        assert.equal(problems[0].param, 'fn');
    });

    it('rejects an unlisted generic struct field', () => {
        var defs = {
            Opts: {
                declare: { name: 'Opts', type: 'struct' },
                members: [],
                fields: [{ type: 'Array', name: 'items', default: null }]
            }
        };

        var problems = check_generic_types(defs, { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].position, 'field');
        assert.equal(problems[0].param, 'items');
    });

    it('reports a stale whitelist entry', () => {
        var problems = check_generic_types(
            def('Foo', [method('any', [{ type: 'Value', name: 'v' }])]),
            {
                whitelist: [
                    { def: 'Foo', reason: 'the whole family is generic' },
                    { def: 'Bar', member: 'gone', param: 'v', reason: 'reviewed' }
                ]
            });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'stale');
        assert.equal(problems[0].def, 'Bar');
        assert.equal(problems[0].member, 'gone');
    });

    it('reports an entry without a reason', () => {
        var problems = check_generic_types(
            def('Foo', [method('any', [{ type: 'Value', name: 'v' }])]),
            { whitelist: [{ def: 'Foo' }] });

        assert.equal(problems.filter((p) => p.kind === 'invalid').length, 1);
    });

    it('leaves non-generic parameters alone', () => {
        var defs = def('Baz', [method('plain', [{ type: 'String', name: 's' }])]);

        assert.deepStrictEqual(check_generic_types(defs, { whitelist: [] }), []);
    });

    // A named map whose value reaches a generic type hides an untyped value at
    // every position that declares it, so the position, not the declaration,
    // is the review unit. A recursive alias is the exception: its shape cannot
    // be written inline, so it keeps one declaration entry marked recursive.
    function mapDef(name, valueType) {
        return { declare: { name: name, type: 'map' }, valueType: valueType, members: [] };
    }

    function withMap(name, valueType, members) {
        var defs = def('Foo', members);
        defs[name] = mapDef(name, valueType);
        return defs;
    }

    it('reports a non-recursive generic map at every use site', () => {
        var defs = withMap('AnyMap', 'Value', [method('set', [{ type: 'AnyMap', name: 'm' }])]);

        var problems = check_generic_types(defs, { whitelist: [] });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].def, 'Foo');
        assert.equal(problems[0].param, 'm');
        assert.equal(problems[0].type, 'AnyMap');
        assert.equal(problems[0].alias, true);
    });

    it('accepts a per-use entry for a non-recursive generic map', () => {
        var defs = withMap('AnyMap', 'Value', [method('set', [{ type: 'AnyMap', name: 'm' }])]);

        assert.deepStrictEqual(check_generic_types(defs, {
            whitelist: [{ def: 'Foo', member: 'set', kind: 'param', param: 'm', type: 'AnyMap', reason: 'record of arbitrary values' }]
        }), []);
    });

    it('rejects a declaration entry for a non-recursive generic map', () => {
        var defs = withMap('AnyMap', 'Value', [method('set', [{ type: 'AnyMap', name: 'm' }])]);

        var problems = check_generic_types(defs, {
            whitelist: [{ def: 'AnyMap', kind: 'map', type: 'Value', recursive: true, reason: 'one entry for all uses' }]
        });

        assert.equal(problems.filter((p) => p.kind === 'invalid').length, 1);
        assert.equal(problems.filter((p) => p.kind === 'unlisted').length, 1);
    });

    it('accepts one recursive entry for a self-referencing map', () => {
        var defs = withMap('Tree', 'String|Array|Tree', [method('set', [{ type: 'Tree', name: 'm' }])]);

        assert.deepStrictEqual(check_generic_types(defs, {
            whitelist: [{ def: 'Tree', kind: 'map', type: 'Array', recursive: true, reason: 'recursive route tree' }]
        }), []);
    });

    it('requires the recursive marker on a map entry', () => {
        var defs = withMap('Tree', 'String|Array|Tree', [method('set', [{ type: 'Tree', name: 'm' }])]);

        var problems = check_generic_types(defs, {
            whitelist: [{ def: 'Tree', kind: 'map', type: 'Array', reason: 'recursive route tree' }]
        });

        assert.ok(problems.some((p) => p.kind === 'invalid' && /recursive/.test(p.message)));
    });

    it('does not let a type-less entry cover a named alias', () => {
        var defs = withMap('AnyMap', 'Value', [method('set', [{ type: 'Variant|AnyMap', name: 'm' }])]);

        var problems = check_generic_types(defs, {
            whitelist: [{ def: 'Foo', member: 'set', param: 'm', reason: 'the Variant alternative is reviewed' }]
        });

        assert.equal(problems.length, 1);
        assert.equal(problems[0].kind, 'unlisted');
        assert.equal(problems[0].type, 'AnyMap');
    });
});

describe('check_struct_fields', () => {
    function struct(name, fields) {
        return {
            declare: { name: name, type: 'struct', extend: 'object' },
            members: [],
            fields: fields
        };
    }

    function withInterface(members) {
        var defs = makeDef(members);
        defs.Foo.declare.type = 'interface';
        return defs;
    }

    it('accepts a defaulted record whose top-level fields are all optional', () => {
        var defs = withInterface([method('bar', [{
            type: [{ type: 'String', name: 'name', default: null }],
            name: 'opts',
            default: {}
        }])]);

        assert.deepStrictEqual(check_struct_fields(defs), []);
    });

    it('rejects a defaulted inline record with a required top-level field', () => {
        var defs = withInterface([method('bar', [{
            type: [{ type: 'String', name: 'name', required: true, default: null }],
            name: 'opts',
            default: {}
        }])]);

        var problems = check_struct_fields(defs);
        assert.equal(problems.length, 1);
        assert.equal(problems[0].def, 'Foo');
        assert.equal(problems[0].member, 'bar');
        assert.equal(problems[0].param, 'opts');
        assert.equal(problems[0].field, 'name');
        assert.ok(/required field 'name'/.test(problems[0].message));
    });

    it('rejects a defaulted named record with a required top-level field', () => {
        var defs = withInterface([method('bar', [{
            type: 'Opts',
            name: 'opts',
            default: {}
        }])]);
        defs.Opts = struct('Opts', [{ type: 'String', name: 'name', required: true, default: null }]);

        var problems = check_struct_fields(defs);
        assert.equal(problems.length, 1);
        assert.equal(problems[0].field, 'name');
        assert.ok(/Opts/.test(problems[0].message));
    });

    it('accepts a required field nested under an optional field', () => {
        var defs = withInterface([method('bar', [{
            type: [{
                type: [{ type: 'String', name: 'name', required: true, default: null }],
                name: 'inner',
                default: null
            }],
            name: 'opts',
            default: {}
        }])]);

        assert.deepStrictEqual(check_struct_fields(defs), []);
    });

    it('accepts a defaulted array of records with required element fields', () => {
        var defs = withInterface([method('bar', [{
            type: 'Opts',
            name: 'opts',
            isarray: true,
            default: { value: 'v8::Array::New(isolate->m_isolate)' }
        }])]);
        defs.Opts = struct('Opts', [{ type: 'String', name: 'name', required: true, default: null }]);

        assert.deepStrictEqual(check_struct_fields(defs), []);
    });
});

// Syntax-level coverage for the `required` field modifier. The parser is
// loaded only when the tool dependencies are present, like the corpus suite
// below; the synthetic suites above do not need pegjs.
describe('IDL struct required', { skip: !parser }, () => {
    it('marks required fields on a named struct', () => {
        var defs = parseIdl('struct X { required String type; String sdp = ""; };');
        var fields = defs.X.fields;

        assert.equal(fields[0].name, 'type');
        assert.equal(fields[0].required, true);
        assert.equal(fields[1].name, 'sdp');
        assert.equal(fields[1].required, undefined);
    });

    it('marks required fields on an inline parameter struct', () => {
        var defs = parseIdl('interface Foo : object { void bar((required String type, String sdp) opts); };');
        var fields = defs.Foo.members[0].params[0].type;

        assert.equal(fields[0].required, true);
        assert.equal(fields[1].required, undefined);
    });

    it('supports required arrays, unions and nested structs', () => {
        var defs = parseIdl('struct X { required String|String[] urls; required Integer[] nums; required (required Integer n) inner; };');
        var fields = defs.X.fields;

        assert.equal(fields[0].type, 'String|String[]');
        assert.equal(fields[0].required, true);
        assert.equal(fields[1].type, 'Integer');
        assert.equal(fields[1].isarray, true);
        assert.equal(fields[1].required, true);
        assert.equal(fields[2].required, true);
        assert.equal(fields[2].type[0].required, true);
    });

    it('keeps a field named required an ordinary field', () => {
        var defs = parseIdl('struct X { String required; };');

        assert.equal(defs.X.fields[0].name, 'required');
        assert.equal(defs.X.fields[0].required, undefined);
    });

    it('rejects a required field with a default value', () => {
        assert.throws(() => parseIdl('struct X { required String type = ""; };'),
            /required field "type" cannot declare a default value/);
    });
});

// P5a: the canonical `record`/`tuple` spellings. They carry the same fields as
// `struct`, plus a direction/positional marker for the later record stages, so
// the existing generators keep seeing a struct declaration.
describe('IDL record and tuple syntax', { skip: !parser }, () => {
    it('parses a record with an explicit direction', () => {
        var defs = parseIdl('record KeyEncodingOptions both { required String type; String encoding = ""; };');
        var def = defs.KeyEncodingOptions;

        assert.equal(def.declare.type, 'struct');
        assert.equal(def.declare.recordDirection, 'both');
        assert.equal(def.fields[0].name, 'type');
        assert.equal(def.fields[0].required, true);
        assert.equal(def.fields[1].name, 'encoding');
    });

    it('defaults the direction to both', () => {
        var defs = parseIdl('record DnsSoaRecord { String nsname; };');

        assert.equal(defs.DnsSoaRecord.declare.recordDirection, 'both');
    });

    it('parses an out record', () => {
        var defs = parseIdl('record DnsSoaRecord out { String nsname; };');

        assert.equal(defs.DnsSoaRecord.declare.recordDirection, 'out');
    });

    it('parses a tuple as a positional record', () => {
        var defs = parseIdl('tuple ExecResult(String stdout, required Integer code);');
        var def = defs.ExecResult;

        assert.equal(def.declare.type, 'struct');
        assert.equal(def.declare.tuple, true);
        assert.equal(def.fields[0].type, 'String');
        assert.equal(def.fields[0].name, 'stdout');
        assert.equal(def.fields[1].required, true);
    });

    it('records an explicit @host declaration', () => {
        var defs = parseIdl('@host(HttpClient) struct HttpRequestOptions { String value; };');

        assert.equal(defs.HttpRequestOptions.declare.host, 'HttpClient');
    });

    it('keeps an undeclared host undefined', () => {
        var defs = parseIdl('struct Plain { String value; };');

        assert.equal(defs.Plain.declare.host, undefined);
    });

    it('records the runtime name of an aliased module', () => {
        var defs = parseIdl('module assert_strict as "assert/strict" { void ok(); };');

        assert.equal(defs.assert_strict.declare.alien, 'assert/strict');
    });

    it('keeps an unaliased module name as its runtime name', () => {
        var defs = parseIdl('module plain { void ok(); };');

        assert.equal(defs.plain.declare.alien, undefined);
    });

    it('keeps the legacy struct spelling', () => {
        var defs = parseIdl('struct Legacy { String value; };');

        assert.equal(defs.Legacy.declare.recordDirection, undefined);
        assert.equal(defs.Legacy.declare.tuple, undefined);
    });

    it('keeps the legacy inline record spelling', () => {
        var defs = parseIdl('interface Foo : object { void bar((required String type) opts); };');
        var param = defs.Foo.members[0].params[0];

        assert.equal(param.type[0].name, 'type');
        assert.equal(param.type[0].required, true);
    });
});

// A member return and a property may declare more than one array level
// (`String[][]`): the nested form stores the depth, one level keeps the
// historical `true` the generators already read.
describe('IDL nested array types', { skip: !parser }, () => {
    it('parses a two-level return and property', () => {
        var defs = parseIdl('interface Foo : object { String[][] rows(); readonly Integer[][] grid; };');

        assert.equal(defs.Foo.members[0].type, 'String');
        assert.equal(defs.Foo.members[0].isarray, 2);
        assert.equal(defs.Foo.members[1].type, 'Integer');
        assert.equal(defs.Foo.members[1].isarray, 2);
    });

    it('keeps one level spelled true', () => {
        var defs = parseIdl('interface Foo : object { String[] rows(); readonly Integer[] grid; };');

        assert.equal(defs.Foo.members[0].isarray, true);
        assert.equal(defs.Foo.members[1].isarray, true);
    });

    it('leaves a scalar return without an array flag', () => {
        var defs = parseIdl('interface Foo : object { String rows(); };');

        assert.equal(defs.Foo.members[0].isarray, false);
    });
});

describe('IDL handler union', { skip: !parser }, () => {
    it('parses a void callback at the end of the handler union', () => {
        var defs = parseIdl('interface Foo : object { void bar(Handler|Handler[]|Object|String|Function(Message req, ...params) => void hdlr); };');
        var param = defs.Foo.members[0].params[0];

        assert.equal(param.type, 'Handler|Handler[]|Object|String|Function');
        assert.equal(param.callback.ret, 'void');
        assert.equal(param.callback.params[0].type, 'Message');
        assert.equal(param.callback.params[1].type, '...');
    });
});

describe('IDL named struct in a union', { skip: !parser }, () => {
    it('generates a named struct variant and a named declaration', () => {
        var gen_code = require('../../tools/util/gen_code');
        var gen_dts = require('../../tools/util/gen_dts');
        var struct_utils = require('../../tools/util/struct-utils');
        var defs = parseIdlFiles({
            'Opts.idl': 'struct Opts { String mode = "x"; };',
            'Foo.idl': 'interface Foo : object { Integer bar(Opts|Boolean options = {}); };'
        });
        var root = tmp.dir('fibjs-struct-union-');

        try {
            var cpp = path.join(root, 'cpp');
            fs.mkdirSync(cpp);
            gen_code(defs, cpp);

            var header = fs.readFileSync(path.join(cpp, 'Foo.h'), 'utf8')
                + fs.readFileSync(path.join(cpp, 'Foo.inl.h'), 'utf8');
            assert.ok(header.includes('using Union_bar_options = std::variant<obj_ptr<Opts>, bool>;'), header);
            assert.ok(header.includes('OPT_ARG_NAMED(Union_bar_options, 0, new Opts(), "options");'), header);

            var dts = path.join(root, 'dts');
            fs.mkdirSync(path.join(dts, 'interface'), { recursive: true });
            fs.mkdirSync(path.join(dts, 'module'), { recursive: true });
            gen_dts(struct_utils.expandStructParams(defs), {
                DTS_DIST_DIR: dts,
                structDefs: struct_utils.collectStructs(defs)
            });

            var declaration = fs.readFileSync(path.join(dts, 'interface', 'Foo.d.ts'), 'utf8');
            assert.ok(declaration.includes('bar(options?: FIBJS.Opts | boolean): number;'),
                declaration);

            var globals = fs.readFileSync(path.join(dts, '_import', '_fibjs.d.ts'), 'utf8');
            assert.ok(globals.includes('type Opts = {'), globals);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('IDL map types', { skip: !parser }, () => {
    it('parses a named map with a callback value', () => {
        var defs = parseIdl('map HandlerMap: Handler|Handler[]|HandlerMap|String|Function(Value req, ...params) => void;');
        var map = defs.HandlerMap;

        assert.equal(map.declare.type, 'map');
        assert.equal(map.valueType, 'Handler|Handler[]|HandlerMap|String|Function');
        assert.equal(map.valueCallback.ret, 'void');
    });

    it('parses inline maps in parameters, returns and nested values', () => {
        var defs = parseIdl('interface Foo : object { Map<String> get(Map<Map<String>> opts); (Map<String> env) init(); };');
        var foo = defs.Foo;

        assert.equal(foo.members[0].type, 'Map<String>');
        assert.equal(foo.members[0].params[0].type, 'Map<Map<String>>');
        assert.equal(foo.members[1].type[0].type, 'Map<String>');
    });

    it('expands an inline map in the generated C++ and d.ts', () => {
        var gen_code = require('../../tools/util/gen_code');
        var gen_dts = require('../../tools/util/gen_dts');
        var defs = parseIdl('interface Foo : object { Map<String> get(Map<String> env); };');
        var root = tmp.dir('fibjs-map-gen-');

        try {
            var cpp = path.join(root, 'cpp');
            fs.mkdirSync(cpp);
            gen_code(defs, cpp);

            var header = fs.readFileSync(path.join(cpp, 'Foo.h'), 'utf8');
            assert.ok(header.includes('#include "../OrderedMap.h"'), header);
            assert.ok(!header.includes('MapTypes.h'), header);
            assert.ok(header.includes('OrderedMap<exlib::string>& env'), header);
            assert.ok(header.includes('OrderedMap<exlib::string>& retVal'), header);

            var dts = path.join(root, 'dts');
            fs.mkdirSync(path.join(dts, 'interface'), { recursive: true });
            fs.mkdirSync(path.join(dts, 'module'), { recursive: true });
            gen_dts(defs, { DTS_DIST_DIR: dts });

            var declaration = fs.readFileSync(path.join(dts, 'interface', 'Foo.d.ts'), 'utf8');
            assert.ok(declaration.includes('[pattern: string]: string;'), declaration);
            assert.ok(declaration.includes('get(env: {'), declaration);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('rejects unsafe inline map values', () => {
        var defs = makeDef([
            method('foo', [{ type: 'Map<String|String[]>' }]),
        ]);

        assert.equal(check_map_types(defs).length, 1);
    });

    it('rejects duplicate map alternatives', () => {
        var defs = makeDef([
            method('foo', [{ type: 'HandlerMap|StringMap' }]),
        ]);
        defs.HandlerMap = { declare: { name: 'HandlerMap', type: 'map' }, members: [], valueType: 'String' };
        defs.StringMap = { declare: { name: 'StringMap', type: 'map' }, members: [], valueType: 'String' };

        assert.equal(check_map_types(defs).length, 1);
    });

    it('rejects a named map that reuses another declaration name', () => {
        assert.throws(function () {
            parseIdlFiles({
                'a.idl': 'interface Foo : object { void bar(); };',
                'b.idl': 'map Foo: String;'
            });
        }, /duplicate IDL declaration 'Foo'/);
    });
});

describe('IDL corpus', { skip: !parser }, () => {
    it('passes the IDLC validators', () => {
        var defs = realDefs();

        assert.ok(Object.keys(defs).length > 100, 'the corpus must parse');
        assert.deepStrictEqual(check_unions(defs), []);
        assert.deepStrictEqual(check_overloads(defs), []);
        assert.deepStrictEqual(check_callback_shapes(defs), []);
        assert.deepStrictEqual(check_struct_fields(defs), []);
        assert.deepStrictEqual(check_map_types(defs), []);
    });

    it('keeps every generic type on the reviewed whitelist', () => {
        var defs = realDefs();

        assert.deepStrictEqual(check_generic_types(defs), []);
    });

    it('passes the documentation ratchet against the checked-in baseline', () => {
        var defs = realDefs();

        assert.deepStrictEqual(check_idl_docs(defs, {
            baseline: path.resolve(__dirname, '../../tools/util/idl_docs_baseline.json'),
            report: false
        }), []);
    });

    it('passes the same ratchet through the CLI corpus view', () => {
        // The CLI used to parse without narrowed.mark(), so every type-only
        // overload looked undocumented. Keep the command-level path covered:
        // the library test above already marks the definitions.
        var r = child_process.spawnSync(process.execPath, [
            path.resolve(__dirname, '../../tools/util/check_idl_docs.js'),
            '--report', path.resolve(__dirname, 'no-examples-report.json')
        ], { encoding: 'utf8' });

        assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''));
    });
});

describe('IDL doc paragraphs', { skip: !parser }, () => {
    it('joins wrapped summary, parameter and return paragraphs', () => {
        var defs = parseIdlFiles({
            'Foo.idl': [
                '/*! @brief First line',
                ' second line',
                '',
                ' Detail paragraph.',
                ' */',
                'module Foo',
                '{',
                '    /*! @brief Does work',
                '     continued here',
                '',
                '     More detail.',
                '',
                '     @param value the value',
                '       continued value',
                '     @return the result',
                '       continued result',
                '     */',
                '    static Integer run(Integer value);',
                '};'
            ].join('\n')
        });
        var def = defs.Foo;

        assert.equal(def.declare.doc.descript, 'First line second line');
        assert.deepEqual(def.declare.doc.detail, ['', 'Detail paragraph.']);

        var doc = def.members[0].doc;

        assert.equal(doc.descript, 'Does work continued here');
        assert.deepEqual(doc.detail.slice(0, 2), ['', 'More detail.']);
        assert.equal(doc.params[0].name, 'value');
        assert.equal(doc.params[0].descript, 'the value continued value');
        assert.equal(doc['return'].descript, 'the result continued result');
    });
});

describe('check_idl_examples', () => {
    it('classifies unmarked, fragment, requires and malformed markers', () => {
        var runnable = examples.classifyBlock('var a = 1;');
        assert.equal(runnable.class, 'runnable');
        assert.equal(runnable.marker, null);
        assert.equal(runnable.value, null);

        var fragment = examples.classifyBlock('// fragment: constructor shape\nnew Foo(1, 2);');
        assert.equal(fragment.class, 'fragment');
        assert.equal(fragment.value, 'constructor shape');
        assert.equal(fragment.marker, '// fragment: constructor shape');

        var requires = examples.classifyBlock('// requires: redis\nredis.connect();');
        assert.equal(requires.class, 'requires');
        assert.equal(requires.value, 'redis');

        var malformed = examples.classifyBlock('// requires mysql\nvar a = 1;');
        assert.equal(malformed.class, 'malformed');
        assert.equal(malformed.marker, '// requires mysql');
    });

    it('detects fragment syntax errors (top-level await is legal)', () => {
        assert.ok(examples.fragmentSyntaxError('const broken = ;'));
        assert.equal(examples.fragmentSyntaxError('var ok = 1;'), null);
        assert.equal(examples.fragmentSyntaxError('await Promise.resolve();'), null);
    });

    it('reports a fragment without a reason and a malformed marker', async () => {
        var empty = await examples.runBlock(blockOf('Syn.empty', '// fragment:\nvar a = 1;'), { fibjs: FIBJS });
        assert.equal(empty.status, 'fail');
        assert.equal(empty.problem, true);
        assert.ok(/reason/.test(empty.error));

        var bad = await examples.runBlock(blockOf('Syn.bad', '// requires mysql\nvar a = 1;'), { fibjs: FIBJS });
        assert.equal(bad.status, 'fail');
        assert.equal(bad.problem, true);
        assert.ok(/malformed/.test(bad.error));

        var service = await examples.runBlock(blockOf('Syn.service', '// requires: postgres\nvar a = 1;'), { fibjs: FIBJS });
        assert.equal(service.status, 'fail');
        assert.equal(service.problem, true);
        assert.ok(/not one of/.test(service.error));
    });

    it('syntax-checks a fragment without executing it', async () => {
        var ok = await examples.runBlock(blockOf('Syn.fragment', '// fragment: call shape\nnew Date(0);'), { fibjs: FIBJS });
        assert.equal(ok.status, 'skip');
        assert.equal(ok.problem, false);

        var bad = await examples.runBlock(blockOf('Syn.fragment', '// fragment: call shape\nconst a = ;'), { fibjs: FIBJS });
        assert.equal(bad.status, 'fail');
        assert.equal(bad.problem, true);
        assert.ok(/not valid JavaScript/.test(bad.error));
    });

    it('skips a requires block unless its service is whitelisted', async () => {
        var skipped = await examples.runBlock(blockOf('Syn.redis', '// requires: redis\nvar a = 1;'), { fibjs: FIBJS });
        assert.equal(skipped.status, 'skip');
        assert.equal(skipped.service, 'redis');

        var empty = await examples.runBlock(blockOf('Syn.redis', '// requires:\nvar a = 1;'), { fibjs: FIBJS });
        assert.equal(empty.status, 'fail');
        assert.equal(empty.problem, true);
    });

    it('runs a passing runnable example', async () => {
        var res = await examples.runBlock(blockOf('Syn.good', 'console.log("passed");'), { fibjs: FIBJS });
        assert.equal(res.status, 'ok');
        assert.equal(res.exit, 0);
        assert.ok(/passed/.test(res.stdout));
    });

    it('reports a failing runnable example with its exit code and stderr', async () => {
        var res = await examples.runBlock(blockOf('Syn.throwing', 'throw new Error("boom");'), { fibjs: FIBJS });
        assert.equal(res.status, 'fail');
        assert.equal(res.exit, 1);
        assert.ok(/boom/.test(res.error), res.error);
    });

    it('times out a runnable example that never exits', async () => {
        var res = await examples.runBlock(blockOf('Syn.hanging', 'setInterval(function () {}, 1000);'),
            { fibjs: FIBJS, timeout: 600 });
        assert.equal(res.status, 'timeout');
        assert.ok(/timed out/.test(res.error), res.error);
    });

    it('accepts a long-running example that survives the window', async () => {
        var res = await examples.runBlock(
            blockOf('Syn.server', '// requires: long-running\nsetInterval(function () {}, 1000);'),
            { fibjs: FIBJS, requires: ['long-running'], longRunningMs: 600 });
        assert.equal(res.status, 'ok');
    });

    it('selects blocks by definition, owner and filter', () => {
        var blocks = [
            blockOf('fs', 'console.log(1);'),
            blockOf('fs.readFile', 'console.log(2);'),
            blockOf('path', 'console.log(3);'),
            blockOf('path.resolve', 'console.log(4);')
        ];
        assert.equal(examples.selectBlocks(blocks, {}).length, 4);
        assert.deepStrictEqual(examples.selectBlocks(blocks, { definitions: ['fs'] }).map(function (b) { return b.owner; }),
            ['fs', 'fs.readFile']);
        assert.deepStrictEqual(examples.selectBlocks(blocks, { filter: 'path.resolve' }).map(function (b) { return b.owner; }),
            ['path.resolve']);
        assert.deepStrictEqual(examples.selectBlocks(blocks, { filter: 'fs' }).map(function (b) { return b.owner; }),
            ['fs', 'fs.readFile']);
    });

    it('maps callback and map files to their definition names', () => {
        var defs = { HttpRouteMap: {}, HttpServerHandler: {} };
        assert.deepStrictEqual(
            examples.definitionsFromFiles(defs, 'idl/HttpRouteMap.idl,idl/HttpServerHandler.idl'),
            ['HttpRouteMap', 'HttpServerHandler']);
    });

    it('rejects an unknown --requires service', () => {
        assert.deepStrictEqual(examples.parseRequires('redis,mysql'), ['redis', 'mysql']);
        assert.throws(function () { examples.parseRequires('postgres'); });
    });

    it('writes a report X8 accepts: failures count, skipped entries do not', () => {
        var results = [
            {
                owner: 'Syn.good', def: 'Syn', member: 'good', where: 'member', index: 0,
                marker: null, class: 'runnable', status: 'ok', exit: 0, error: null
            },
            {
                owner: 'Syn.redis', def: 'Syn', member: 'redis', where: 'member', index: 0,
                marker: '// requires: redis', class: 'requires', status: 'skip', exit: null,
                error: null, service: 'redis'
            },
            {
                owner: 'Syn.bad', def: 'Syn', member: 'bad', where: 'member', index: 0,
                marker: null, class: 'runnable', status: 'fail', exit: 1,
                error: 'SyntaxError: unexpected token', code: 'throw new Error("boom");'
            }
        ];
        var summary = examples.summarize(results);
        var report = examples.buildReport(results, summary, {
            fibjs: FIBJS, timeout: 10000, concurrency: 1, requires: []
        });

        report.results.forEach(function (e) {
            assert.ok(e.owner && e.where && e.class && e.status, JSON.stringify(e));
            assert.ok(e.exit !== undefined && e.error !== undefined, JSON.stringify(e));
        });
        assert.equal(report.results[1].skipped, true);
        assert.equal(report.results[0].skipped, false);

        var dir = tmp.dir('idl-examples-report-');
        var reportPath = path.join(dir, 'report.json');
        fs.writeFileSync(reportPath, JSON.stringify(report));
        try {
            // X8 must flag the failed entry and ignore the skipped one
            var x8 = check_idl_docs({}, { baseline: null, report: reportPath })
                .filter(function (p) { return p.rule === 'X8'; });
            assert.equal(x8.length, 1, JSON.stringify(x8));
            assert.equal(x8[0].def, 'Syn');
            assert.equal(x8[0].member, 'bad');
        } finally {
            try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* disposable */ }
        }
    });

    describe('real corpus', { skip: !parser }, () => {
        it('extracts the blocks with owners and classifications', () => {
            var blocks = examples.extractBlocks(realDefs());
            assert.ok(blocks.length >= 300, 'the corpus carries hundreds of blocks, got ' + blocks.length);

            blocks.forEach(function (b) {
                assert.ok(b.owner === b.def || b.owner.indexOf(b.def + '.') === 0, b.owner);
                assert.ok(['declare', 'member'].indexOf(b.where) >= 0, b.where);
                assert.ok(['runnable', 'fragment', 'requires', 'malformed'].indexOf(b.class) >= 0, b.class);
            });

            var fs = blocks.filter(function (b) { return b.def === 'fs' && b.where === 'declare'; });
            assert.ok(fs.length >= 2, 'fs must carry its declaration examples');
        });

        it('runs the self-contained fs declaration example', async () => {
            var fs = examples.extractBlocks(realDefs()).filter(function (b) {
                return b.def === 'fs' && b.member === null;
            });
            assert.ok(fs.length, 'fs declaration examples are missing');

            // the first fs example reads a test.txt that the block does not
            // create (a known red-line defect of the corpus), so the smoke
            // asserts the self-contained write/read example and falls back to
            // "at least one fs declaration example passes"
            var selected = fs.filter(function (b) { return /fs\.writeFile\(/.test(b.code); }).slice(0, 1);
            var res = await examples.runBlocks(selected.length ? selected : fs.slice(0, 2),
                { fibjs: FIBJS, timeout: 10000, concurrency: 2 });
            assert.equal(res.results.length, selected.length ? 1 : Math.min(2, fs.length));
            assert.ok(res.results.some(function (r) { return r.status === 'ok'; }),
                'no fs declaration example passed: ' + JSON.stringify(res.results.map(function (r) {
                    return r.owner + ' [' + r.status + ']: ' + r.error;
                })));
        });
    });

    // the full-corpus run is opt-in: IDL_EXAMPLES_SCOPE=all runs every runnable
    // block, while the default suite keeps the two smoke cases above so it
    // stays fast and independent of local services
    it('runs the runnable examples of the corpus (opt-in with IDL_EXAMPLES_SCOPE=all)',
        { skip: !parser || process.env.IDL_EXAMPLES_SCOPE !== 'all' }, async () => {
            var all = examples.extractBlocks(realDefs());
            var blocks = all.filter(function (b) { return b.class === 'runnable'; });

            var limit = parseInt(process.env.IDL_EXAMPLES_LIMIT || '0', 10);
            if (limit > 0) blocks = blocks.slice(0, limit);
            if (!blocks.length) return;

            var res = await examples.runBlocks(blocks, { fibjs: FIBJS, timeout: 10000, concurrency: 4 });
            var failures = res.results.filter(function (r) { return r.status === 'fail' || r.status === 'timeout'; });
            assert.equal(failures.length, 0, JSON.stringify(failures.map(function (r) {
                return r.owner + ' [' + r.status + ']: ' + r.error;
            })));
        });
});
