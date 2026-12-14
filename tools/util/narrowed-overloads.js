/**
 * @description Type-only overloads: an overload whose parameters name the
 * values they accept instead of a runtime conversion.
 *
 * Two forms narrow a parameter:
 *
 *   - a literal parameter type:      `"buffer" encoding`
 *                                    `"" | "buffer" options`
 *   - a shape on a record parameter: `ReadFileOptions = { encoding: undefined | "" | "buffer" }`
 *
 * The shape is not a default value (a non-empty object was never a valid
 * default); it lists the option fields that select the overload. `undefined`
 * in a key list means the field may be absent, so the field becomes optional
 * in the d.ts. A narrowed overload may omit the parameter names: the runtime
 * overload names the position.
 *
 * An overload carrying either form is *type-only*: it never reaches the C++
 * generator. The runtime function is the overload the narrowing is covered by
 * (a later overload of the same member that accepts the same values), and its
 * return type is the union of every narrowing it covers. gen_dts emits the
 * type-only overloads as ordinary, more specific TypeScript overloads before
 * the covering one, so the runtime side is unchanged
 * (plans/idl-dependent-returns-plan-2026-12-04.md §2).
 *
 * The util provides:
 *
 *   - mark(defs): set `mem.typeOnly` on every narrowed overload;
 *   - check(defs, { structs }): validate the narrowing (returns problems);
 *   - runtimeDefs(defs): a copy without the type-only overloads, with each
 *     runtime return widened to the union of the narrowings it covers
 *     (consumed by gen_code and gen_docs);
 *   - noArgNarrow(def, mem): the narrowing the default of a runtime overload
 *     falls into, so gen_dts can emit the no-argument form.
 */

'use strict';

const { isUnion, splitUnion } = require('./type-utils');
const { canConvert, buildExtendOf } = require('./check_overloads');
const { collectStructs, isStructDef } = require('./struct-utils');

const KINDS = {
    str: 'String',
    num: 'Number',
    bool: 'Boolean',
};

// A parameter (or record field) that selects the return type of the members
// the structural rule below covers.
const SELECTOR_NAMES = ['encoding', 'outputEncoding', 'codec', 'format', 'withFileTypes'];

function unquote(text) {
    return /^["']/.test(text) ? text.slice(1, -1) : text;
}

/**
 * @description The value class of a literal type, or null when `text` is not a
 * literal.
 * @param {string} text
 * @returns {'str'|'num'|'bool'|null}
 */
function literalKind(text) {
    text = String(text).trim();
    if (/^["'].*["']$/.test(text))
        return 'str';
    if (text === 'true' || text === 'false')
        return 'bool';
    if (/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(text))
        return 'num';
    return null;
}

function literalBase(type) {
    const kinds = splitUnion(type).map(literalKind);
    if (kinds.some((k) => k === null))
        return null;
    if (kinds.some((k) => k !== kinds[0]))
        return null;
    return KINDS[kinds[0]];
}

function annotated(param) {
    return !!(param && (param.shape || param.literalType));
}

/**
 * @description The conversion signature of one parameter, ignoring names and
 * defaults: two overloads with the same keys reach the same C++ function.
 */
function paramKey(param) {
    if (Array.isArray(param.type))
        return typeKey(param.type);
    if (param.literalType)
        return literalBase(param.type) || param.type;
    return param.type + (param.isarray ? '[]' : '');
}

function signatureKey(mem) {
    return (mem.params || []).map(paramKey).join(',');
}

/**
 * @description Mark every member that is type-only:
 *
 *   - it narrows a parameter (a literal type or a record shape), or
 *   - another overload of the member declares the same conversion signature
 *     and comes later, so this one is the `else` arm of that runtime function
 *     (`String readFile(fname, ReadFileOptions options)` before the declared
 *     union form).
 *
 * The last overload of a signature is the runtime one: only it reaches the
 * C++ declarations.
 * @param {Record<string, import('./ir').IIDLDefinition>} defs
 */
function mark(defs) {
    Object.keys(defs || {}).forEach((name) => {
        const def = defs[name];
        if (isStructDef(def))
            return;
        const members = def.members || [];
        members.forEach((mem) => {
            if (mem.memType !== 'method') {
                mem.typeOnly = false;
                return;
            }
            const at = members.indexOf(mem);
            const key = signatureKey(mem);
            const hasLater = members.some((m, i) => i > at
                && m.memType === 'method' && m.static === mem.static && m.name === mem.name
                && signatureKey(m) === key);
            mem.typeOnly = (mem.params || []).some(annotated) || hasLater;

            // A type-only overload may omit the parameter names: the runtime
            // overload names the position. Fill them here so every later step
            // (d.ts, docs, checks) sees a complete parameter list.
            if (mem.typeOnly) {
                (mem.params || []).forEach((param, i) => {
                    if (param.name)
                        return;
                    const donor = members.find((m, j) => j > at
                        && m.memType === 'method' && m.static === mem.static && m.name === mem.name
                        && (m.params || [])[i] && m.params[i].name);
                    if (donor)
                        param.name = donor.params[i].name;
                });
            }
        });
    });
}

function groupKey(mem) {
    return (mem.static ? 'static:' : 'instance:') + mem.name;
}

function defaultText(param) {
    const def = param && param.default;
    if (!def)
        return null;
    const text = String(def.value !== undefined ? def.value : def).trim();
    if (text === '{}' || text === '' || text.indexOf('Object::New') >= 0)
        return 'undefined';
    return unquote(text);
}

/**
 * @description Does `param` (of a type-only overload) accept the value a
 * runtime parameter defaults to? A shape accepts the empty record only when
 * every field is optional; a literal type accepts its own default.
 */
function acceptsDefault(param, defaultSpelling) {
    if (!param || defaultSpelling === null)
        return false;

    if (param.shape)
        return param.shape.every((field) => field.keys.indexOf('undefined') >= 0);

    if (param.literalType)
        return splitUnion(param.type).some((literal) => unquote(literal) === defaultSpelling);

    return false;
}

function typeKey(type) {
    if (Array.isArray(type))
        return 'options:(' + type.map((f) => typeKey(f.type) + ' ' + f.name + (f.isarray ? '[]' : '')).join(',') + ')';
    return String(type);
}

function structFieldsOf(type, structs) {
    if (Array.isArray(type))
        return [{ name: 'the inline record', fields: type }];

    if (typeof type !== 'string')
        return null;

    const alternatives = isUnion(type) ? splitUnion(type) : [type];
    const found = [];
    alternatives.forEach((alt) => {
        const name = alt.slice(-2) === '[]' ? alt.slice(0, -2) : alt;
        if (structs[name])
            found.push({ name: name, fields: structs[name].fields || [] });
    });
    return found;
}

/**
 * @description Does the type-only overload `narrow` fit into the runtime
 * overload `cover`? Every position the narrowing declares must be accepted by
 * the cover, and the cover must be callable with the narrowing's arity.
 */
function covers(narrow, cover, extendOf) {
    const np = narrow.params || [];
    const cp = cover.params || [];
    const parents = extendOf || {};

    if (np.length > cp.length)
        return false;

    for (let i = np.length; i < cp.length; i++) {
        const p = cp[i];
        if (!p || (!p.default && p.name !== '...' && p.type !== '...'))
            return false;
    }

    for (let i = 0; i < np.length; i++) {
        const n = np[i];
        const c = cp[i];
        if (!c)
            return false;

        if (n.literalType) {
            const base = literalBase(n.type);
            if (!base)
                return false;
            if (!canConvert(base, typeKey(c.type), parents))
                return false;
        } else if (!canConvert(typeKey(n.type), typeKey(c.type), parents))
            return false;
    }

    return true;
}

function normalizedReturn(mem) {
    const type = String(mem.type);

    // A declared union already spells each alternative (arrays included); the
    // member-level `isarray` only applies to a single type.
    if (isUnion(type))
        return splitUnion(type);

    let name = type;
    let depth = 0;
    while (name.slice(-2) === '[]') {
        name = name.slice(0, -2);
        depth++;
    }
    if (mem.isarray === true || typeof mem.isarray === 'string')
        depth++;
    else if (typeof mem.isarray === 'number')
        depth += mem.isarray;
    return [name + '[]'.repeat(depth)];
}

/**
 * @description The union of the returns of a runtime overload and the
 * type-only overloads it covers, in declaration order. Returns the runtime
 * type unchanged when it already is the union.
 */
function widenedReturn(members, index, extendOf) {
    const cover = members[index];
    const out = [];

    // A tuple (multi-return) is not representable as a scalar union here:
    // the C++ runtime overload keeps its tuple shape and the narrowed overloads
    // only refine the d.ts per overload.
    if (Array.isArray(cover.type))
        return cover.type;

    function push(type) {
        if (out.indexOf(type) < 0)
            out.push(type);
    }

    // The runtime overload's own declaration is the base of the union: its
    // alternative order is the one the generated d.ts and the C++ variant
    // already use. A narrowing only appends an alternative it adds.
    normalizedReturn(cover).forEach(push);

    members.forEach((m, i) => {
        if (i >= index)
            return;
        if (!m.typeOnly || !m.type)
            return;
        if (m.name !== cover.name || m.static !== cover.static || m.memType !== cover.memType)
            return;
        if (!covers(m, cover, extendOf))
            return;
        normalizedReturn(m).forEach(push);
    });

    return out.length > 1 ? out.join('|') : cover.type;
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

/**
 * @description A copy of `defs` without the type-only overloads. Each runtime
 * overload keeps its declared return widened to the union of the narrowings it
 * covers, so the C++ declarations and the manual are exactly what the runtime
 * implements (`Buffer` + `String` -> `Buffer|String`).
 * @param {Record<string, import('./ir').IIDLDefinition>} defs
 */
function runtimeDefs(defs) {
    const out = {};
    const extendOf = buildExtendOf(defs);

    Object.keys(defs || {}).forEach((name) => {
        const def = defs[name];
        if (isStructDef(def)) {
            out[name] = def;
            return;
        }

        const copy = clone(def);
        const members = copy.members || [];

        members.forEach((mem, index) => {
            if (mem.typeOnly)
                return;
            const type = widenedReturn(members, index, extendOf);
            if (type !== mem.type) {
                mem.type = type;
                mem.isarray = false;
            }
        });

        copy.members = members.filter((m) => !m.typeOnly);
        out[name] = copy;
    });

    return out;
}

/**
 * @description The type-only overload a runtime overload's default argument
 * falls into, or null. Used by gen_dts to emit the no-argument signature (the
 * call that omits a defaulted parameter is typed by the narrowing the default
 * value belongs to, not by the broad fallback).
 * @param {import('./ir').IIDLDefinition} def
 * @param {*} mem the runtime member
 * @returns {*} the type-only member, or null
 */
function noArgNarrow(def, mem, extendOf) {
    const params = mem.params || [];
    if (!params.length)
        return null;

    const last = params[params.length - 1];
    const spelling = defaultText(last);
    if (spelling === null)
        return null;

    const members = def.members || [];
    const at = members.indexOf(mem);
    if (at < 0)
        return null;

    const key = signatureKey(mem);
    let fallback = null;

    for (let i = 0; i < members.length; i++) {
        const m = members[i];
        if (!m.typeOnly || !m.type)
            continue;
        if (i > at)
            break;
        if (m.name !== mem.name || m.static !== mem.static || m.memType !== mem.memType)
            continue;
        if (!covers(m, mem, extendOf))
            continue;

        const np = (m.params || [])[params.length - 1];
        if (np && acceptsDefault(np, spelling)) {
            // An optional narrow already types the omitted argument; a second
            // no-argument signature would be unreachable.
            if (np.default)
                return null;
            return m;
        }

        // The unannotated duplicate of the runtime signature is the `else`
        // arm: the omitted argument follows it when no narrowed arm matches.
        if (signatureKey(m) === key)
            fallback = m;
    }

    return fallback;
}

/**
 * @description Validate the narrowing annotations.
 * @param {Record<string, import('./ir').IIDLDefinition>} defs
 * @param {{ structs?: Record<string, *> }} [options]
 * @returns {Array<{def: string, member: string, static: boolean, message: string}>}
 */
function check(defs, options) {
    const opts = options || {};
    const structs = opts.structs || collectStructs(defs);
    const extendOf = buildExtendOf(defs);
    const problems = [];

    function problem(def, mem, message) {
        problems.push({
            def: def.declare.name,
            member: (mem && mem.name) || null,
            static: !!(mem && mem.static),
            message: message,
        });
    }

    Object.keys(defs || {}).forEach((name) => {
        const def = defs[name];

        if (isStructDef(def)) {
            (def.fields || []).forEach((field) => {
                if (field.shape)
                    problem(def, field, `the struct field '${field.name}' cannot carry a shape; a shape narrows a method parameter`);
                if (field.literalType)
                    problem(def, field, `the struct field '${field.name}' cannot declare a literal type`);
            });
            return;
        }

        const members = def.members || [];

        members.forEach((mem) => {
            if (mem.memType !== 'method') {
                if (annotatedOverload(mem))
                    problem(def, mem, 'a narrowed overload is only valid on a method');
                return;
            }

            // only a narrowed overload may leave the names to the runtime
            if (!annotatedOverload(mem)) {
                (mem.params || []).forEach((param) => {
                    if (!param.name)
                        problem(def, mem, `the runtime parameter '${param.type}' has no name; only a narrowed overload may omit it`);
                });
                return;
            }

            (mem.params || []).forEach((param) => {
                if (!param.name)
                    problem(def, mem, 'the parameter has no name and no later overload names the position');
                if ((param.shape || param.literalType) && (param.name === '...' || param.type === '...'))
                    problem(def, mem, `the narrowed parameter '${param.name}' cannot be variadic`);
                if (param.isarray && (param.shape || param.literalType))
                    problem(def, mem, `the narrowed parameter '${param.name}' cannot be an array`);

                // A default may be repeated from the runtime overload, but only
                // one that falls inside the narrowing: `"buffer" encoding =
                // "buffer"` says the omitted argument is the buffer case.
                if (param.default && (param.shape || param.literalType)) {
                    const spelling = defaultText(param);
                    if (!acceptsDefault(param, spelling))
                        problem(def, mem, `the narrowed parameter '${param.name}' declares a default that does not fit the narrowing`);
                }

                if (param.shape) {
                    const structsOfParam = structFieldsOf(param.type, structs);
                    if (!structsOfParam.length) {
                        problem(def, mem, `the parameter '${param.name}' declares a shape, but its type '${param.type}' is not a named struct`);
                        return;
                    }

                    const seen = {};
                    param.shape.forEach((field) => {
                        if (seen[field.name])
                            problem(def, mem, `the parameter '${param.name}' declares the field '${field.name}' twice`);
                        seen[field.name] = true;

                        const owner = structsOfParam.find((s) => s.fields.some((f) => f.name === field.name));
                        if (!owner) {
                            problem(def, mem, `the parameter '${param.name}' narrows '${field.name}', which is not a field of '${param.type}'`);
                            return;
                        }

                        const declared = owner.fields.find((f) => f.name === field.name);
                        field.keys.forEach((key) => {
                            if (key === 'undefined' || key === 'null')
                                return;
                            const kind = literalKind(key);
                            if (!kind) {
                                problem(def, mem, `the shape value '${key}' of '${field.name}' is not a literal`);
                                return;
                            }
                            if (!canConvert(KINDS[kind], (declared || {}).type || 'Value', extendOf))
                                problem(def, mem, `the shape value '${key}' of '${field.name}' does not fit its declared type '${(declared || {}).type}'`);
                        });
                    });
                }

                if (param.literalType) {
                    const kinds = splitUnion(param.type).map(literalKind);
                    if (kinds.some((k) => k === null))
                        problem(def, mem, `the parameter '${param.name}' declares a non-literal alternative: '${param.type}'`);
                    else if (kinds.some((k) => k !== kinds[0]))
                        problem(def, mem, `the parameter '${param.name}' mixes literal kinds: '${param.type}'`);
                }
            });

            const at = members.indexOf(mem);
            const coverIndex = at < 0 ? -1 : members.findIndex((m, i) => i > at
                && !annotatedOverload(m) && m.memType === 'method'
                && m.static === mem.static && m.name === mem.name && covers(mem, m, extendOf));

            if (coverIndex < 0)
                problem(def, mem, 'no runtime overload of the same member covers this narrowing; declare the broad overload after it');
            else {
                const cover = members[coverIndex];
                if (cover.async !== mem.async)
                    problem(def, mem, `the narrowing must declare '${cover.async || 'no async'}' like the runtime overload it covers`);
                (mem.params || []).forEach((param, i) => {
                    const cp = (cover.params || [])[i];
                    if (param.default && (!cp || !cp.default))
                        problem(def, mem, `the narrowed parameter '${param.name}' repeats a default the runtime overload does not declare`);
                });
            }
        });

        // a group with a narrowed overload needs a runtime member
        const groups = {};
        members.forEach((m) => {
            if (m.memType === 'method')
                (groups[groupKey(m)] = groups[groupKey(m)] || []).push(m);
        });
        Object.keys(groups).forEach((key) => {
            if (groups[key].some(annotatedOverload) && !groups[key].some((m) => !annotatedOverload(m)))
                problem(def, groups[key][0], `the member '${groups[key][0].name}' has narrowed overloads but no runtime overload`);
        });

        // structural rule: a return that can be a Buffer or a String (or the
        // readdir triple) and an encoding-like parameter means the return is
        // selected by that parameter. The corpus carries the narrowing; a new
        // member must not ship without one.
        members.forEach((mem) => {
            if (mem.memType !== 'method' || mem.typeOnly || !mem.type)
                return;

            const alternatives = isUnion(String(mem.type)) ? splitUnion(String(mem.type)) : [String(mem.type)];
            const hasBuffer = alternatives.some((a) => a === 'Buffer' || a === 'Buffer[]');
            const hasString = alternatives.some((a) => a === 'String' || a === 'String[]');
            if (!hasBuffer || !hasString)
                return;

            const selects = (mem.params || []).some((param) => selectionNames(param, structs).some((n) => SELECTOR_NAMES.indexOf(n) >= 0));
            if (!selects)
                return;

            const key = groupKey(mem);
            if (!(groups[key] || []).some((m) => m.typeOnly))
                problem(def, mem, `the return of '${mem.name}' depends on an encoding-like parameter; declare the narrowed overloads before this one`);
        });
    });

    return problems;
}

function annotatedOverload(mem) {
    return !!mem && (mem.typeOnly || (mem.params || []).some(annotated));
}

/**
 * @description The names a parameter exposes to the structural rule: its own
 * name, plus the fields when it is a record (named or inline).
 */
function selectionNames(param, structs) {
    const names = param.name ? [param.name] : [];

    if (Array.isArray(param.type))
        param.type.forEach((f) => names.push(f.name));
    else if (typeof param.type === 'string' && structs[param.type])
        (structs[param.type].fields || []).forEach((f) => names.push(f.name));

    return names;
}

module.exports = {
    mark,
    check,
    runtimeDefs,
    noArgNarrow,
};
