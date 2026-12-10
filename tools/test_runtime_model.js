#!/usr/bin/env fibjs
/**
 * Characterization test for the runtime acceptance facets in
 * builtin-types.json.
 *
 * check_unions and check_overloads used to spell these sets inline. The sets
 * encode the real converter behaviour (strict pass, then lenient pass), so a
 * change here is a semantic change even when the current corpus still passes.
 * The expected tables are the ones the checkers had before the facets moved.
 */

'use strict';

const model = require('./util/type-model');

const EXPECTED = {
    String: {
        rank: 2,
        strict: ['string'],
        lenient: ['Date', 'Buffer', 'plain object', 'native object'],
    },
    Boolean: { rank: 5, strict: ['boolean'], lenient: 'all' },
    BooleanLike: { rank: 5, strict: ['boolean'], lenient: 'all' },
    Integer: {
        rank: 3,
        strict: ['number', 'bigint'],
        lenient: ['number', 'bigint', 'string'],
    },
    Long: {
        rank: 3,
        strict: ['number', 'bigint'],
        lenient: ['number', 'bigint', 'string'],
    },
    Int64: {
        rank: 3,
        strict: ['number', 'bigint'],
        lenient: ['number', 'bigint'],
    },
    UInt64: {
        rank: 3,
        strict: ['number', 'bigint'],
        lenient: ['number', 'bigint'],
    },
    Number: { rank: 3, strict: ['number'], lenient: ['number', 'string'] },
    Date: {
        rank: 4,
        strict: ['Date'],
        lenient: ['Date', 'number', 'string'],
    },
    Buffer: {
        rank: 1,
        strict: ['Buffer'],
        lenient: ['ArrayBuffer', 'Uint8Array', 'typed array', 'DataView', 'array', 'Blob', 'Buffer'],
    },
    Object: { strict: ['plain object'], lenient: [] },
    NObject: { strict: ['plain object', '#NObject'], lenient: [] },
    ArrayBuffer: { strict: ['ArrayBuffer'], lenient: ['ArrayBuffer'] },
    Uint8Array: { strict: ['Buffer', 'Uint8Array'], lenient: ['Buffer', 'Uint8Array'] },
    TypedArray: {
        strict: ['Buffer', 'Uint8Array', 'typed array'],
        lenient: ['Buffer', 'Uint8Array', 'typed array'],
    },
    ArrayBufferView: {
        strict: ['Buffer', 'Uint8Array', 'typed array', 'DataView'],
        lenient: ['Buffer', 'Uint8Array', 'typed array', 'DataView'],
    },
    Array: { strict: ['array'], lenient: ['array'] },
    Function: { strict: ['function'], lenient: ['function'] },
    Value: { strict: 'all', lenient: 'all' },
    Variant: { strict: 'all', lenient: 'all' },
};

const OVERLOAD_EXPECTED = {
    String: { accepts: ['str', 'strobj', 'date', 'buffer', 'objstr'], strict: ['str', 'strobj'] },
    Value: { accepts: ['*'] },
    Variant: { accepts: ['*'] },
    Boolean: { accepts: ['*'], strict: ['bool'] },
    BooleanLike: { accepts: ['*'], strict: ['bool'] },
    Integer: { accepts: ['num', 'bigint', 'str'], strict: ['num', 'bigint'] },
    Long: { accepts: ['num', 'bigint', 'str'], strict: ['num', 'bigint'] },
    Int64: { accepts: ['num', 'bigint'], strict: ['num', 'bigint'] },
    UInt64: { accepts: ['num', 'bigint'], strict: ['num', 'bigint'] },
    Number: { accepts: ['num', 'str'], strict: ['num'] },
    Date: { accepts: ['date', 'num', 'str'], strict: ['date'] },
    Object: { accepts: ['plainobj'] },
    NObject: { accepts: ['plainobj'] },
    Array: { accepts: ['array'] },
    Function: { accepts: ['func'] },
    RegExp: { accepts: ['regexp'] },
    Promise: { accepts: ['promise'] },
    TypedArray: { accepts: ['typedarr'] },
    Uint8Array: { accepts: ['typedarr'] },
    ArrayBuffer: { accepts: ['arraybuffer', 'typedarr'] },
    Buffer: { accepts: ['buffer', 'typedarr', 'arraybuffer', 'array', 'blob'], strict: ['buffer'] },
};

const runtime = model.runtimeTypes();
const overload = model.overloadTypes();

function sameList(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

function checkOverloadEntry(name, expected) {
    const actual = overload[name];
    if (!actual)
        throw new Error(`overload facet '${name}' is missing`);

    if (!sameList(actual.accepts, expected.accepts))
        throw new Error(`'${name}'.overload.accepts changed: expected ${JSON.stringify(expected.accepts)}, got ${JSON.stringify(actual.accepts)}`);
    if (!sameList(actual.strict, expected.strict))
        throw new Error(`'${name}'.overload.strict changed: expected ${JSON.stringify(expected.strict)}, got ${JSON.stringify(actual.strict)}`);
}

function checkEntry(name, expected) {
    const actual = runtime[name];
    if (!actual)
        throw new Error(`runtime facet '${name}' is missing`);

    if (actual.rank !== expected.rank)
        throw new Error(`'${name}'.rank changed: expected ${expected.rank}, got ${actual.rank}`);
    if (!sameList(actual.strict, expected.strict))
        throw new Error(`'${name}'.strict changed: expected ${JSON.stringify(expected.strict)}, got ${JSON.stringify(actual.strict)}`);
    if (!sameList(actual.lenient, expected.lenient))
        throw new Error(`'${name}'.lenient changed: expected ${JSON.stringify(expected.lenient)}, got ${JSON.stringify(actual.lenient)}`);
}

const actualNames = Object.keys(runtime).sort();
const expectedNames = Object.keys(EXPECTED).sort();
if (!sameList(actualNames, expectedNames)) {
    throw new Error(`runtime facet membership changed\n  expected: ${expectedNames.join(', ')}\n  actual:   ${actualNames.join(', ')}`);
}

expectedNames.forEach((name) => checkEntry(name, EXPECTED[name]));

const actualOverloadNames = Object.keys(overload).sort();
const expectedOverloadNames = Object.keys(OVERLOAD_EXPECTED).sort();
if (!sameList(actualOverloadNames, expectedOverloadNames)) {
    throw new Error(`overload facet membership changed\n  expected: ${expectedOverloadNames.join(', ')}\n  actual:   ${actualOverloadNames.join(', ')}`);
}

expectedOverloadNames.forEach((name) => checkOverloadEntry(name, OVERLOAD_EXPECTED[name]));

console.log(`✅ runtime facets match check_unions (${expectedNames.length} types), ` +
    `overload facets match check_overloads (${expectedOverloadNames.length} types)`);
