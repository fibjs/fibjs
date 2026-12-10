#!/usr/bin/env fibjs
/**
 * Characterization test for the built-in type model.
 *
 * The idlc golden proves the generated output did not move; this test pins the
 * model's membership so a later TypeDescriptor change cannot silently drop a
 * built-in from the C++ type map, the map scalar map, the async-handle sets or
 * the d.ts descriptor set. The expected lists are the sets the inline tables
 * had before P1.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const peg = require('pegjs');
const parser = peg.generate(fs.readFileSync(path.resolve(__dirname, 'util/idl-def.pegjs'), 'utf8'));
const model = require('./util/type-model');

function registerCorpusDeclarations() {
    ['BooleanLike.idl', 'HeadersInit.idl'].forEach((file) => {
        const text = fs.readFileSync(path.resolve(__dirname, '../idl', file), 'utf8');
        model.registerTypeDeclarations(parser.parse(text));
    });
}

const EXPECTED = {
    cpp: [
        'Integer', 'Long', 'Int64', 'UInt64', 'Number', 'Boolean',
        'BooleanLike', 'HeadersInit', 'String', 'Date', 'Object', 'RegExp',
        'Promise', 'Array', 'Uint8Array', 'ArrayBuffer', 'TypedArray',
        'Function', 'Value', 'Variant', 'NObject', 'NMap', 'NArray', '...',
    ],
    mapValue: [
        'Integer', 'Long', 'Int64', 'UInt64', 'Number', 'Boolean', 'String',
        'Date', 'Buffer', 'Array', 'Object', 'Value', 'Variant', 'Function',
    ],
    handleField: [
        'Object', 'Array', 'Function', 'Value', 'Variant', 'RegExp', 'Promise',
        'Uint8Array', 'TypedArray', 'ArrayBufferView', 'ArrayBuffer',
    ],
    gateManaged: ['Value', 'Variant', 'Array', 'Object'],
    generic: ['Value', 'Variant', 'Array', 'Object', 'NArray', 'NObject'],
    dts: [
        'Integer', 'Long', 'Int64', 'UInt64', 'Number', 'Boolean',
        'BooleanLike', 'HeadersInit', 'String', 'Date', 'Buffer', 'Object',
        'RegExp', 'Promise', 'Array', 'Uint8Array', 'ArrayBuffer',
        'TypedArray', 'ArrayBufferView', 'Function', 'Value', 'Variant',
        'NObject', 'NMap', 'NArray', '...', 'Self', 'Null', 'Undefined',
        'Stream', 'Iterator',
    ],
};

function sorted(names) {
    return names.slice().sort();
}

function keys(table) {
    return sorted(table instanceof Set ? Array.from(table) : Object.keys(table));
}

function expectSet(name, actual, expected) {
    const a = keys(actual);
    const e = sorted(expected);

    if (JSON.stringify(a) !== JSON.stringify(e)) {
        throw new Error(`${name} membership changed\n  expected: ${e.join(', ')}\n  actual:   ${a.join(', ')}`);
    }
}

function expectValue(table, name, expected) {
    if (table[name] !== expected)
        throw new Error(`${name} changed: expected '${expected}', got '${table[name]}'`);
}

function main() {
    registerCorpusDeclarations();

    const cpp = model.cppTypes();
    const mapValue = model.mapScalarTypes();
    const handleField = model.handleFieldTypes();
    const gateManaged = model.gateManagedHandleTypes();
    const generic = model.genericTypes();
    const dts = model.dtsTypes();

    expectSet('cppTypes()', cpp, EXPECTED.cpp);
    expectSet('mapScalarTypes()', mapValue, EXPECTED.mapValue);
    expectSet('handleFieldTypes()', handleField, EXPECTED.handleField);
    expectSet('gateManagedHandleTypes()', gateManaged, EXPECTED.gateManaged);
    expectSet('genericTypes()', generic, EXPECTED.generic);
    expectSet('dtsTypes()', dts, EXPECTED.dts);

    // The pseudo-types and the two deliberately asymmetric entries.
    expectValue(cpp, 'BooleanLike', 'bool');
    expectValue(cpp, 'HeadersInit', 'v8::Local<v8::Value>');
    expectValue(cpp, 'NObject', 'obj_ptr<NObject>');
    expectValue(cpp, '...', 'OptArgs');
    if (Object.prototype.hasOwnProperty.call(cpp, 'Buffer'))
        throw new Error('Buffer must stay out of the C++ type map so build_refer keeps forward-declaring it');
    if (model.cppType('Buffer') !== 'obj_ptr<Buffer_base>')
        throw new Error('Buffer cppType() changed');
    if (model.isBuiltinType('DefinitelyNotAType'))
        throw new Error('isBuiltinType() accepted an unknown name');
    if (!model.isBuiltinType('Self'))
        throw new Error('isBuiltinType() must include d.ts-only names');
    if (!model.isBuiltinType('HeadersInit'))
        throw new Error('isBuiltinType() must include the IDL-declared opaque type');
    const booleanLike = model.dtsType('BooleanLike');
    if (!booleanLike || booleanLike.kind !== 'raw'
        || booleanLike.text !== 'boolean | number | string')
        throw new Error('BooleanLike dts descriptor changed');
    if (model.loadType('BooleanLike') !== 'lenient')
        throw new Error('BooleanLike load facet changed');
    if (model.loadType('HeadersInit') !== 'Headers::load')
        throw new Error('HeadersInit load facet changed');
    if (model.dtsType('DefinitelyNotAType') !== undefined)
        throw new Error('dtsType() accepted an unknown name');

    console.log(`✅ type model facets match P1 (${EXPECTED.cpp.length} cpp, ` +
        `${EXPECTED.mapValue.length} map, ${EXPECTED.handleField.length} handle, ` +
        `${EXPECTED.gateManaged.length} gate-managed, ` +
        `${EXPECTED.generic.length} generic, ${EXPECTED.dts.length} dts)`);
}

main();
