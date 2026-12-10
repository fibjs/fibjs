#!/usr/bin/env fibjs
/**
 * Characterization test for the shared record field layout (P5b).
 *
 * Both record directions read the same classification; only the C++ rendering
 * differs. These cases pin the field facts the two generators rely on:
 * optional/required/default, Nullable, union, array depth, nested/inline
 * records, maps and named records.
 */

'use strict';

const assert = require('assert');
const { classifyField } = require('./util/field-layout');

const helpers = {
    isMapType: type => type === 'NamedMap' || (typeof type === 'string' && type.startsWith('Map<')),
    isMapArray: type => type === 'NamedMap[]',
    isNamedStruct: type => type === 'RecordName',
};

function layout(item, direction) {
    return classifyField(item, direction, helpers);
}

function main() {
    const required = layout({ name: 'type', type: 'String', required: true });
    assert.strictEqual(required.direction, 'in');
    assert.strictEqual(required.required, true);
    assert.strictEqual(required.optional, false);
    assert.strictEqual(required.union, false);

    const optional = layout({ name: 'encoding', type: 'String', default: { value: '""' } });
    assert.strictEqual(optional.optional, true);

    const nullable = layout({ name: 'depth', type: 'Nullable<Integer>' });
    assert.strictEqual(nullable.nullable, true);
    assert.strictEqual(nullable.inner, 'Integer');

    const union = layout({ name: 'data', type: 'Buffer|String|Null' }, 'out');
    assert.strictEqual(union.direction, 'out');
    assert.strictEqual(union.union, true);
    assert.deepStrictEqual(union.alternatives, ['Buffer', 'String', 'Null']);

    const array = layout({ name: 'items', type: 'String', isarray: true });
    assert.strictEqual(array.depth, 1);

    const nestedArray = layout({ name: 'matrix', type: 'String', arrayDepth: 2 });
    assert.strictEqual(nestedArray.depth, 2);

    const inlineRecord = layout({ name: 'inner', type: [{ name: 'value', type: 'String' }] });
    assert.strictEqual(inlineRecord.nested, true);
    assert.strictEqual(inlineRecord.union, false);

    const inlineMap = layout({ name: 'map', type: 'Map<String>' });
    assert.strictEqual(inlineMap.inlineMap, true);
    assert.strictEqual(inlineMap.map, true);

    const namedMap = layout({ name: 'map', type: 'NamedMap' });
    assert.strictEqual(namedMap.map, true);

    const mapArray = layout({ name: 'maps', type: 'NamedMap[]' });
    assert.strictEqual(mapArray.mapArray, true);
    assert.strictEqual(mapArray.map, false);

    const namedRecord = layout({ name: 'record', type: 'RecordName' });
    assert.strictEqual(namedRecord.namedStruct, true);

    console.log('✅ record field layout classifies required/optional/Nullable/union/array/map fields');
}

main();
