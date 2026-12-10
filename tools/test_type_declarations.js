#!/usr/bin/env fibjs
/**
 * Characterization test for scalar/opaque declarations (P1d).
 *
 * The corpus declarations exercise this path in idlc; this test additionally
 * registers the positive fixtures and synthetic declarations, including the
 * rejection cases. It also asserts that the facet tables and captured cache
 * objects update in place: gen_code captures mapScalarTypes() at module load,
 * so replacing the cache object would leave the generator reading the old table.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const peg = require('pegjs');

const ROOT = path.resolve(__dirname, '..');
const GRAMMAR = path.join(__dirname, 'util/idl-def.pegjs');
const POSITIVE = path.join(__dirname, 'util/fixtures/idl/positive');

const parser = peg.generate(fs.readFileSync(GRAMMAR, 'utf8'));
const model = require('./util/type-model');

function parseFixture(name) {
    return parser.parse(fs.readFileSync(path.join(POSITIVE, name), 'utf8'));
}

function expectThrows(label, fn) {
    try {
        fn();
    } catch (e) {
        return;
    }
    throw new Error(`${label}: expected a rejection`);
}

function synthetic(name, facets) {
    return {
        declare: { type: 'scalar', name: name, extend: 'Boolean' },
        members: [],
        facets: facets,
    };
}

function validFacets() {
    return [
        { name: 'cpp', value: 'bool' },
        { name: 'ts', value: 'boolean' },
        { name: 'load', value: 'lenient' },
    ];
}

function main() {
    // Prime every cache first, so a registration that replaces an object or a
    // Set instead of refreshing it is visible.
    const cpp = model.cppTypes();
    const mapScalar = model.mapScalarTypes();
    const generic = model.genericTypes();
    const runtime = model.runtimeTypes();

    if (model.registerTypeDeclarations([synthetic('TestScalar', validFacets())]) !== 1)
        throw new Error('one scalar declaration was not applied');

    if (model.cppTypes() !== cpp || cpp.TestScalar !== 'bool')
        throw new Error('cppTypes() was replaced or the new scalar was not added');
    if (model.mapScalarTypes() !== mapScalar || mapScalar.TestScalar !== undefined)
        throw new Error('mapScalarTypes() was replaced or gained a map value');
    if (model.genericTypes() !== generic)
        throw new Error('genericTypes() was replaced');
    if (model.runtimeTypes() !== runtime)
        throw new Error('runtimeTypes() was replaced');
    if (!model.isBuiltinType('TestScalar'))
        throw new Error('the new scalar is not visible as a built-in');
    if (model.dtsType('TestScalar').kind !== 'raw'
        || model.dtsType('TestScalar').text !== 'boolean')
        throw new Error('the ts facet did not become a raw d.ts descriptor');
    if (model.loadType('TestScalar') !== 'lenient')
        throw new Error('the load facet did not reach the model');

    // The fixtures describe the two pseudo-types the registry still owns.
    const scalar = parseFixture('scalar.idl');
    const opaque = parseFixture('opaque.idl');
    if (model.registerTypeDeclarations([scalar, opaque]) !== 2)
        throw new Error('the positive fixtures were not applied');
    if (model.cppType('BooleanLike') !== 'bool'
        || model.dtsType('BooleanLike').text !== 'boolean | number | string')
        throw new Error('BooleanLike facets changed');
    if (model.cppType('HeadersInit') !== 'v8::Local<v8::Value>'
        || model.dtsType('HeadersInit').text !== 'Class_Headers | FIBJS.HeaderMap | (string[])[]')
        throw new Error('HeadersInit facets changed');

    expectThrows('missing cpp', () => model.registerTypeDeclarations([
        synthetic('BadScalar', validFacets().filter(f => f.name !== 'cpp')),
    ]));
    expectThrows('missing ts', () => model.registerTypeDeclarations([
        synthetic('BadScalar', validFacets().filter(f => f.name !== 'ts')),
    ]));
    expectThrows('unknown facet', () => model.registerTypeDeclarations([
        synthetic('BadScalar', validFacets().concat([{ name: 'magic', value: 'x' }])),
    ]));
    expectThrows('duplicate facet', () => model.registerTypeDeclarations([
        synthetic('BadScalar', validFacets().concat([{ name: 'cpp', value: 'int' }])),
    ]));
    expectThrows('duplicate declaration', () => model.registerTypeDeclarations([
        synthetic('BadScalar', validFacets()),
        synthetic('BadScalar', validFacets()),
    ]));

    if (model.isBuiltinType('BadScalar'))
        throw new Error('a rejected declaration changed the registry');

    console.log('✅ scalar/opaque declarations register into the model in place');
}

main();
