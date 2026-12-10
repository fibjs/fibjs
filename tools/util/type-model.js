/**
 * Built-in IDL type model (P1a of
 * plans/idlc-hardcode-elimination-implementation-2026-12-10.md).
 *
 * The C++ generator used to spell its scalar map, named-map scalar map and
 * async-handle sets inline. They all come from builtin-types.json now, so a
 * new built-in type (or a changed representation) has one place to change.
 *
 * The lookup tables are built once and cached; the generator only reads them.
 * `inCppTypeMap` is deliberately explicit: adding an unrelated `cpp` value must
 * not make build_refer stop forward-declaring a class (Buffer is the current
 * example).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'builtin-types.json');

function load() {
    let data;
    try {
        data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch (e) {
        throw new Error(`[builtin-types] cannot load ${DATA_FILE}: ${e.message}`);
    }

    if (!data || !data.types || typeof data.types !== 'object')
        throw new Error('[builtin-types] missing the `types` object');

    Object.keys(data.types).forEach((name) => {
        const type = data.types[name];

        if (typeof type !== 'object' || type === null)
            throw new Error(`[builtin-types] '${name}' is not an object`);
        if (type.inCppTypeMap && typeof type.cpp !== 'string')
            throw new Error(`[builtin-types] '${name}' is in the C++ type map without a cpp value`);
        if (type.mapValue !== undefined && typeof type.mapValue !== 'string')
            throw new Error(`[builtin-types] '${name}' has a non-string mapValue`);
        if (type.gateManaged && !type.handleField)
            throw new Error(`[builtin-types] '${name}' is gateManaged but not a handleField`);
    });

    return data;
}

const TYPES = load().types;

let cppTypeCache = null;
let mapScalarCache = null;
let handleFieldCache = null;
let gateManagedCache = null;

function cppTypes() {
    if (!cppTypeCache) {
        cppTypeCache = {};
        Object.keys(TYPES).forEach((name) => {
            const type = TYPES[name];
            if (type.inCppTypeMap)
                cppTypeCache[name] = type.cpp;
        });
    }
    return cppTypeCache;
}

function mapScalarTypes() {
    if (!mapScalarCache) {
        mapScalarCache = {};
        Object.keys(TYPES).forEach((name) => {
            if (TYPES[name].mapValue !== undefined)
                mapScalarCache[name] = TYPES[name].mapValue;
        });
    }
    return mapScalarCache;
}

function handleFieldTypes() {
    if (!handleFieldCache) {
        handleFieldCache = {};
        Object.keys(TYPES).forEach((name) => {
            if (TYPES[name].handleField)
                handleFieldCache[name] = true;
        });
    }
    return handleFieldCache;
}

function gateManagedHandleTypes() {
    if (!gateManagedCache) {
        gateManagedCache = {};
        Object.keys(TYPES).forEach((name) => {
            if (TYPES[name].gateManaged)
                gateManagedCache[name] = true;
        });
    }
    return gateManagedCache;
}

/**
 * C++ value type of a built-in, or undefined when the name is not built in.
 * Kept for callers that need one value without materializing the full table.
 */
function cppType(name) {
    const type = TYPES[name];
    return type ? type.cpp : undefined;
}

function isBuiltinType(name) {
    return Object.prototype.hasOwnProperty.call(TYPES, name);
}

module.exports = {
    cppTypes,
    mapScalarTypes,
    handleFieldTypes,
    gateManagedHandleTypes,
    cppType,
    isBuiltinType,
};
