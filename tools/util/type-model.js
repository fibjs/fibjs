/**
 * Built-in IDL type model (P1 of
 * plans/idlc-hardcode-elimination-implementation-2026-12-10.md).
 *
 * The C++ generator used to spell its scalar map, named-map scalar map and
 * async-handle sets inline; the d.ts generator spelled its built-in switch
 * inline. Both read builtin-types.json now, so a new built-in type (or a
 * changed representation) has one place to change.
 *
 * The lookup tables are built once and cached; the generators only read them.
 * `inCppTypeMap` is deliberately explicit: adding an unrelated `cpp` value must
 * not make build_refer stop forward-declaring a class (Buffer is the current
 * example). The `dts` facet is validated recursively so a malformed
 * descriptor fails here instead of producing a broken declaration.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'builtin-types.json');

const DTS_PRIMITIVES = new Set([
    'string', 'number', 'boolean', 'any', 'object', 'null', 'undefined', 'void',
]);

function validateDtsSpec(spec, where) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec))
        throw new Error(`[builtin-types] dts ${where} is not an object`);

    switch (spec.kind) {
        case 'primitive':
            if (!DTS_PRIMITIVES.has(spec.type))
                throw new Error(`[builtin-types] dts ${where} has an unknown primitive '${spec.type}'`);
            return;
        case 'raw':
            if (typeof spec.text !== 'string' || !spec.text)
                throw new Error(`[builtin-types] dts ${where} needs raw text`);
            return;
        case 'named':
            if (typeof spec.name !== 'string' || !spec.name)
                throw new Error(`[builtin-types] dts ${where} needs a name`);
            return;
        case 'array':
            validateDtsSpec(spec.element, `${where}.element`);
            return;
        case 'generic':
            if (typeof spec.name !== 'string' || !spec.name)
                throw new Error(`[builtin-types] dts ${where} needs a generic name`);
            if (!Array.isArray(spec.args) || spec.args.length === 0)
                throw new Error(`[builtin-types] dts ${where} needs at least one type argument`);
            spec.args.forEach((arg, i) => validateDtsSpec(arg, `${where}.args[${i}]`));
            return;
        case 'union':
            if (!Array.isArray(spec.members) || spec.members.length === 0)
                throw new Error(`[builtin-types] dts ${where} needs at least one union member`);
            spec.members.forEach((member, i) => validateDtsSpec(member, `${where}.members[${i}]`));
            return;
        case 'function':
            if (!Array.isArray(spec.parameters))
                throw new Error(`[builtin-types] dts ${where} needs a parameters array`);
            spec.parameters.forEach((param, i) => {
                if (!param || typeof param.name !== 'string' || !param.name)
                    throw new Error(`[builtin-types] dts ${where}.parameters[${i}] needs a name`);
                if (param.rest !== undefined && typeof param.rest !== 'boolean')
                    throw new Error(`[builtin-types] dts ${where}.parameters[${i}].rest must be a boolean`);
                validateDtsSpec(param.type, `${where}.parameters[${i}].type`);
            });
            validateDtsSpec(spec.returns, `${where}.returns`);
            return;
        case 'mappedRef':
            if (typeof spec.name !== 'string' || !spec.name)
                throw new Error(`[builtin-types] dts ${where} needs a mapped name`);
            return;
        case 'self':
            if (typeof spec.object !== 'string' || !spec.object)
                throw new Error(`[builtin-types] dts ${where} needs an object type`);
            return;
        case 'buffer':
        case 'restArgs':
            return;
        default:
            throw new Error(`[builtin-types] dts ${where} has an unknown kind '${spec.kind}'`);
    }
}

function validateRuntimeKinds(where, kinds) {
    if (kinds === 'all')
        return;
    if (!Array.isArray(kinds))
        throw new Error(`[builtin-types] ${where} must be an array or 'all'`);
    kinds.forEach((kind) => {
        if (typeof kind !== 'string' || !kind)
            throw new Error(`[builtin-types] ${where} has an invalid value class`);
    });
}

function validateRuntimeFacet(name, runtime) {
    if (!runtime || typeof runtime !== 'object' || Array.isArray(runtime))
        throw new Error(`[builtin-types] '${name}'.runtime is not an object`);
    if (runtime.rank !== undefined && (typeof runtime.rank !== 'number' || runtime.rank < 1))
        throw new Error(`[builtin-types] '${name}'.runtime.rank must be a positive number`);
    validateRuntimeKinds(`'${name}'.runtime.strict`, runtime.strict);
    validateRuntimeKinds(`'${name}'.runtime.lenient`, runtime.lenient);
}

function validateOverloadFacet(name, overload) {
    if (!overload || typeof overload !== 'object' || Array.isArray(overload))
        throw new Error(`[builtin-types] '${name}'.overload is not an object`);
    validateRuntimeKinds(`'${name}'.overload.accepts`, overload.accepts);
    if (overload.strict !== undefined)
        validateRuntimeKinds(`'${name}'.overload.strict`, overload.strict);
}

function load() {
    let data;
    try {
        data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch (e) {
        throw new Error(`[builtin-types] cannot load ${DATA_FILE}: ${e.message}`);
    }

    if (!data || !data.types || typeof data.types !== 'object')
        throw new Error('[builtin-types] missing the `types` object');
    if (!data.dts || typeof data.dts !== 'object')
        throw new Error('[builtin-types] missing the `dts` object');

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
        if (type.generic !== undefined && typeof type.generic !== 'boolean')
            throw new Error(`[builtin-types] '${name}' has a non-boolean generic flag`);
        if (type.idlDeclaration !== undefined && typeof type.idlDeclaration !== 'boolean')
            throw new Error(`[builtin-types] '${name}' has a non-boolean idlDeclaration flag`);
        if (type.load !== undefined && (typeof type.load !== 'string' || !type.load))
            throw new Error(`[builtin-types] '${name}' has a non-string load facet`);
        if (type.runtime !== undefined)
            validateRuntimeFacet(name, type.runtime);
        if (type.overload !== undefined)
            validateOverloadFacet(name, type.overload);
        if (!type.idlDeclaration && !Object.prototype.hasOwnProperty.call(data.dts, name))
            throw new Error(`[builtin-types] '${name}' has no dts facet`);
    });

    Object.keys(data.dts).forEach((name) => validateDtsSpec(data.dts[name], `'${name}'`));

    return data;
}

const DATA = load();
const TYPES = DATA.types;
const DTS = DATA.dts;

let cppTypeCache = null;
let mapScalarCache = null;
let handleFieldCache = null;
let gateManagedCache = null;
let genericTypeCache = null;
let runtimeTypeCache = null;
let overloadTypeCache = null;

function clearTable(table) {
    Object.keys(table).forEach((key) => delete table[key]);
}

function fillCppTypes(table) {
    clearTable(table);
    Object.keys(TYPES).forEach((name) => {
        const type = TYPES[name];
        if (type.inCppTypeMap)
            table[name] = type.cpp;
    });
}

function cppTypes() {
    if (!cppTypeCache) {
        cppTypeCache = {};
        fillCppTypes(cppTypeCache);
    }
    return cppTypeCache;
}

function fillMapScalarTypes(table) {
    clearTable(table);
    Object.keys(TYPES).forEach((name) => {
        if (TYPES[name].mapValue !== undefined)
            table[name] = TYPES[name].mapValue;
    });
}

function mapScalarTypes() {
    if (!mapScalarCache) {
        mapScalarCache = {};
        fillMapScalarTypes(mapScalarCache);
    }
    return mapScalarCache;
}

function fillHandleFieldTypes(table) {
    clearTable(table);
    Object.keys(TYPES).forEach((name) => {
        if (TYPES[name].handleField)
            table[name] = true;
    });
}

function handleFieldTypes() {
    if (!handleFieldCache) {
        handleFieldCache = {};
        fillHandleFieldTypes(handleFieldCache);
    }
    return handleFieldCache;
}

function fillGateManagedHandleTypes(table) {
    clearTable(table);
    Object.keys(TYPES).forEach((name) => {
        if (TYPES[name].gateManaged)
            table[name] = true;
    });
}

function gateManagedHandleTypes() {
    if (!gateManagedCache) {
        gateManagedCache = {};
        fillGateManagedHandleTypes(gateManagedCache);
    }
    return gateManagedCache;
}

function fillGenericTypes(set) {
    set.clear();
    Object.keys(TYPES).forEach((name) => {
        if (TYPES[name].generic)
            set.add(name);
    });
}

function genericTypes() {
    if (!genericTypeCache) {
        genericTypeCache = new Set();
        fillGenericTypes(genericTypeCache);
    }
    return genericTypeCache;
}

function fillRuntimeTypes(table) {
    clearTable(table);
    Object.keys(TYPES).forEach((name) => {
        if (TYPES[name].runtime)
            table[name] = TYPES[name].runtime;
    });
}

function runtimeTypes() {
    if (!runtimeTypeCache) {
        runtimeTypeCache = {};
        fillRuntimeTypes(runtimeTypeCache);
    }
    return runtimeTypeCache;
}

function fillOverloadTypes(table) {
    clearTable(table);
    Object.keys(TYPES).forEach((name) => {
        if (TYPES[name].overload)
            table[name] = TYPES[name].overload;
    });
}

function overloadTypes() {
    if (!overloadTypeCache) {
        overloadTypeCache = {};
        fillOverloadTypes(overloadTypeCache);
    }
    return overloadTypeCache;
}

function refreshCaches() {
    if (cppTypeCache)
        fillCppTypes(cppTypeCache);
    if (mapScalarCache)
        fillMapScalarTypes(mapScalarCache);
    if (handleFieldCache)
        fillHandleFieldTypes(handleFieldCache);
    if (gateManagedCache)
        fillGateManagedHandleTypes(gateManagedCache);
    if (genericTypeCache)
        fillGenericTypes(genericTypeCache);
    if (runtimeTypeCache)
        fillRuntimeTypes(runtimeTypeCache);
    if (overloadTypeCache)
        fillOverloadTypes(overloadTypeCache);
}

/**
 * C++ value type of a built-in, or undefined when the name is not built in.
 * Kept for callers that need one value without materializing the full table.
 */
function cppType(name) {
    const type = TYPES[name];
    return type ? type.cpp : undefined;
}

/**
 * The declared loader mode of a scalar/opaque type: `lenient` selects the
 * bStrict=false conversion for an option-record field, anything else (including
 * undefined) keeps the ordinary strict conversion.
 */
function loadType(name) {
    const type = typeof name === 'string' ? TYPES[name] : null;
    return type ? type.load : undefined;
}

const TYPE_DECLARATION_FACETS = new Set(['cpp', 'ts', 'load']);

function declarationOf(def) {
    const declare = def && def.declare;
    if (!declare || (declare.type !== 'scalar' && declare.type !== 'opaque'))
        return null;
    if (typeof declare.name !== 'string' || !declare.name)
        throw new Error('[type-declaration] a scalar/opaque declaration needs a name');
    if (!Array.isArray(def.facets) || def.facets.length === 0)
        throw new Error(`[type-declaration] '${declare.name}' has no facets`);

    const facets = {};
    def.facets.forEach((facet) => {
        if (!facet || typeof facet.name !== 'string' || !facet.name)
            throw new Error(`[type-declaration] '${declare.name}' has a facet without a name`);
        if (!TYPE_DECLARATION_FACETS.has(facet.name))
            throw new Error(`[type-declaration] '${declare.name}' has an unsupported facet '${facet.name}'`);
        if (Object.prototype.hasOwnProperty.call(facets, facet.name))
            throw new Error(`[type-declaration] '${declare.name}' repeats the '${facet.name}' facet`);
        if (typeof facet.value !== 'string' || !facet.value)
            throw new Error(`[type-declaration] '${declare.name}.${facet.name}' needs a non-empty string`);
        facets[facet.name] = facet.value;
    });

    if (!facets.cpp)
        throw new Error(`[type-declaration] '${declare.name}' needs a cpp facet`);
    if (!facets.ts)
        throw new Error(`[type-declaration] '${declare.name}' needs a ts facet`);
    validateDtsSpec({ kind: 'raw', text: facets.ts }, `'${declare.name}.ts'`);

    return {
        name: declare.name,
        type: declare.type,
        base: declare.type === 'scalar' ? declare.extend : null,
        facets: facets,
    };
}

/**
 * Merge scalar/opaque declarations into the singleton registry. The
 * generators already hold references to the cache tables (gen_code captures
 * mapScalarTypes() at load), so refreshCaches mutates those objects in place
 * instead of replacing them.
 *
 * @returns {number} how many declarations were applied
 */
function registerTypeDeclarations(defs) {
    const list = Array.isArray(defs)
        ? defs
        : (defs && defs.declare ? [defs] : Object.keys(defs || {}).map((name) => defs[name]));
    const seen = new Set();
    const declarations = [];

    list.forEach((def) => {
        const declaration = declarationOf(def);
        if (!declaration)
            return;
        if (seen.has(declaration.name))
            throw new Error(`[type-declaration] '${declaration.name}' is declared twice`);
        seen.add(declaration.name);
        declarations.push(declaration);
    });

    declarations.forEach((declaration) => {
        const next = Object.assign({}, TYPES[declaration.name] || {});
        next.cpp = declaration.facets.cpp;
        next.inCppTypeMap = true;
        next.declaration = { type: declaration.type, base: declaration.base };
        if (declaration.facets.load !== undefined)
            next.load = declaration.facets.load;
        TYPES[declaration.name] = next;
        DTS[declaration.name] = { kind: 'raw', text: declaration.facets.ts };
    });

    if (declarations.length)
        refreshCaches();

    return declarations.length;
}

function isBuiltinType(name) {
    return Object.prototype.hasOwnProperty.call(TYPES, name)
        || Object.prototype.hasOwnProperty.call(DTS, name);
}

function dtsTypes() {
    return DTS;
}

function dtsType(name) {
    return DTS[name];
}

module.exports = {
    cppTypes,
    mapScalarTypes,
    handleFieldTypes,
    gateManagedHandleTypes,
    genericTypes,
    runtimeTypes,
    overloadTypes,
    registerTypeDeclarations,
    cppType,
    loadType,
    isBuiltinType,
    dtsTypes,
    dtsType,
};
