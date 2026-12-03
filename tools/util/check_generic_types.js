/**
 * @description Static check for generic (untyped) IDL positions.
 *
 * `Value`, `Variant`, `Array`, `Object`, `NArray` and `NObject` are the
 * generic types of the IDL: the generated TypeScript definitions render them
 * as `any`, `any[]` or `FIBJS.GeneralObject`, so a position declared with one
 * of them gives up the strictness a narrower type (or a union) would give.
 * Every such position is a reviewed decision. The whitelist
 * (tools/util/generic_types_whitelist.json) carries the positions that keep
 * the generic type, each with its reason; this gate reports
 *
 *   unlisted  a generic occurrence that no whitelist entry matches
 *   stale     a whitelist entry that matches no occurrence (the corpus moved on)
 *   invalid   a malformed whitelist entry (missing reason, unknown type/kind)
 *
 * The gate covers every typed position of the IDL:
 *
 *   param            method parameters (unions and inline records included)
 *   return           method return values (inline records included)
 *   operator         indexed/accessor return values
 *   property         property/constant members
 *   event            event parameters
 *   callback-param   parameters of a `Function(...)` shape
 *   callback-return  return value of a `Function(...)` shape
 *   field            named struct fields
 *   map              the value type of a `map Name: ...;` declaration
 *
 * Fields of an inline parameter, return or property record keep the enclosing
 * `param`/`return`/`property` kind (the record is part of that value); named
 * struct fields use `field`. Nested field paths are dotted.
 *
 * A named struct used as a parameter is an options record: its fields are
 * checked once at the `struct` declaration, not again at every use site.
 * A named struct alternative inside a union is rendered as a plain object
 * (`Object`) by the d.ts generator, so it is reported as an `Object`
 * occurrence at the union's position.
 *
 * The review standard and the management rules live in idl/README.md.
 */

var fs = require('fs');
var path = require('path');

var TYPE_SET = new Set(['Value', 'Variant', 'Array', 'Object', 'NArray', 'NObject']);

var KINDS = {
    param: true,
    return: true,
    property: true,
    event: true,
    operator: true,
    'callback-param': true,
    'callback-return': true,
    field: true,
    map: true
};

function loadWhitelist(source) {
    if (Array.isArray(source))
        return source;

    var file = source || path.resolve(__dirname, 'generic_types_whitelist.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')).entries || [];
}

function isStructDef(def) {
    return !!def && !!def.declare && def.declare.type === 'struct';
}

function collectStructs(defs) {
    var out = {};
    Object.keys(defs || {}).forEach(function (name) {
        if (isStructDef(defs[name]))
            out[name] = defs[name];
    });
    return out;
}

// Split a type expression on its top-level `|`, ignoring the `|` inside
// `Map<...>` and `Iterator<...>`.
function splitTopLevel(type) {
    var out = [];
    var depth = 0;
    var start = 0;

    for (var i = 0; i < type.length; i++) {
        var c = type[i];
        if (c === '<')
            depth++;
        else if (c === '>')
            depth--;
        else if (c === '|' && depth === 0) {
            out.push(type.slice(start, i));
            start = i + 1;
        }
    }

    out.push(type.slice(start));
    return out;
}

function stripArray(type) {
    var s = type.trim();
    while (s.slice(-2) === '[]')
        s = s.slice(0, -2).trim();
    return s;
}

// The generic names directly present in a type expression. A named struct
// alternative is the plain-object shape the d.ts generator emits, so it
// counts as `Object`; the fields themselves are checked at the declaration.
function genericNames(type, structs) {
    var out = [];

    function walk(t) {
        if (typeof t !== 'string')
            return;

        var s = stripArray(t);
        var alternatives = splitTopLevel(s);

        alternatives.forEach(function (alt) {
            var a = stripArray(alt);
            if (TYPE_SET.has(a)) {
                out.push(a);
                return;
            }

            var m = /^(?:Map|Iterator)<([\s\S]*)>$/.exec(a);
            if (m) {
                walk(m[1]);
                return;
            }

            // A named struct alternative inside a union is emitted as the
            // plain object it is; a standalone named struct keeps its name
            // (its fields are checked once at the declaration).
            if (alternatives.length > 1 && structs[a])
                out.push('Object');
        });
    }

    walk(type);
    return Array.from(new Set(out));
}

function occurrenceKey(o) {
    return [o.def, o.member, o.kind, o.param, o.callbackParam, o.type].join('\u0000');
}

/**
 * @description Every generic occurrence in the corpus, deduplicated by
 * definition/member/position/parameter/callback parameter/type (overloads
 * repeat positions).
 * @param {Record<string, import('./ir').IIDLDefinition>} defs the parsed IDL
 *     (named struct declarations included)
 * @returns {Array<{def: string, member: string|null, kind: string,
 *     param: string|null, callbackParam: string|null, type: string,
 *     declaredType: string|null}>}
 */
function collect(defs) {
    var structs = collectStructs(defs);
    var out = [];
    var seen = new Set();

    function add(defName, member, kind, param, type, callbackParam) {
        genericNames(type, structs).forEach(function (name) {
            var occurrence = {
                def: defName,
                member: member || null,
                kind: kind,
                param: param || null,
                callbackParam: callbackParam || null,
                type: name,
                declaredType: typeof type === 'string' ? type : null
            };

            var key = occurrenceKey(occurrence);
            if (seen.has(key))
                return;
            seen.add(key);
            out.push(occurrence);
        });
    }

    function walkCallback(defName, member, kind, param, callback) {
        if (!callback)
            return;

        (callback.params || []).forEach(function (cp) {
            if (Array.isArray(cp.type))
                walkFields(defName, member, 'callback-param', (param ? param + '.' : '') + cp.name, cp.type, null);
            else {
                add(defName, member, 'callback-param', param, cp.type, cp.name);
                walkCallback(defName, member, 'callback-param', param, cp.callback);
            }
        });

        if (Array.isArray(callback.ret))
            walkFields(defName, member, 'callback-return', param, callback.ret, null);
        else
            add(defName, member, 'callback-return', param, callback.ret, null);
    }

    // Fields of an inline record (a parameter/return struct) or of a named
    // struct. `param` is the dotted path of the field, so an entry can select
    // a nested field precisely.
    function walkFields(defName, member, kind, prefix, fields, callbackParam) {
        (fields || []).forEach(function (field) {
            var p = prefix ? prefix + '.' + field.name : field.name;
            if (Array.isArray(field.type))
                walkFields(defName, member, kind, p, field.type, callbackParam);
            else {
                add(defName, member, kind, p, field.type, callbackParam);
                walkCallback(defName, member, kind, p, field.callback);
            }
        });
    }

    Object.keys(defs).forEach(function (defName) {
        var def = defs[defName];

        if (isStructDef(def)) {
            walkFields(defName, null, 'field', null, def.fields || []);
            return;
        }

        (def.members || []).forEach(function (mem) {
            var member = mem.name;

            if (mem.memType === 'method' || mem.memType === 'operator') {
                var returnKind = mem.memType === 'operator' ? 'operator' : 'return';

                if (Array.isArray(mem.type))
                    walkFields(defName, member, returnKind, null, mem.type);
                else
                    add(defName, member, returnKind, null, mem.type);
                walkCallback(defName, member, returnKind, null, mem.callback);

                (mem.params || []).forEach(function (p) {
                    if (Array.isArray(p.type))
                        walkFields(defName, member, 'param', p.name, p.type, null);
                    else
                        add(defName, member, 'param', p.name, p.type);
                    walkCallback(defName, member, 'param', p.name, p.callback);
                });
            } else if (mem.memType === 'prop') {
                if (Array.isArray(mem.type))
                    walkFields(defName, member, 'property', null, mem.type);
                else
                    add(defName, member, 'property', member, mem.type);
            } else if (mem.memType === 'event') {
                (mem.params || []).forEach(function (p) {
                    if (Array.isArray(p.type))
                        walkFields(defName, member, 'event', p.name, p.type, null);
                    else
                        add(defName, member, 'event', p.name, p.type);
                    walkCallback(defName, member, 'event', p.name, p.callback);
                });
            }
        });

        if (def.declare && def.declare.type === 'map') {
            add(defName, null, 'map', null, def.valueType);
            walkCallback(defName, null, 'map', null, def.valueCallback);
        }
    });

    return out;
}

function matches(entry, occurrence) {
    if (entry.def !== occurrence.def && entry.def !== '*')
        return false;
    if (entry.member !== undefined && entry.member !== occurrence.member)
        return false;
    if (entry.members !== undefined && entry.members.indexOf(occurrence.member) < 0)
        return false;
    if (entry.kind !== undefined && entry.kind !== occurrence.kind)
        return false;
    if (entry.param !== undefined && entry.param !== occurrence.param)
        return false;
    if (entry.callbackParam !== undefined && entry.callbackParam !== occurrence.callbackParam)
        return false;
    if (entry.type !== undefined && entry.type !== occurrence.type)
        return false;
    return true;
}

function validateEntry(entry, index, problems) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
        problems.push({ kind: 'invalid', index: index, message: 'the entry must be an object' });
        return false;
    }

    if (typeof entry.def !== 'string' || entry.def === '') {
        problems.push({ kind: 'invalid', index: index, message: 'the entry needs a def (or "*")' });
        return false;
    }

    if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
        problems.push({ kind: 'invalid', index: index, def: entry.def, member: entry.member, message: 'the entry needs a non-empty reason' });
        return false;
    }

    if (entry.member !== undefined && entry.members !== undefined) {
        problems.push({ kind: 'invalid', index: index, def: entry.def, message: 'use either member or members, not both' });
        return false;
    }

    if (entry.members !== undefined && (!Array.isArray(entry.members) || entry.members.length === 0 || entry.members.some(function (m) { return typeof m !== 'string' || m === ''; }))) {
        problems.push({ kind: 'invalid', index: index, def: entry.def, message: 'members must be a non-empty array of member names' });
        return false;
    }

    if (entry.kind !== undefined && !KINDS[entry.kind]) {
        problems.push({ kind: 'invalid', index: index, def: entry.def, member: entry.member, message: `unknown kind "${entry.kind}"` });
        return false;
    }

    if (entry.type !== undefined && !TYPE_SET.has(entry.type)) {
        problems.push({ kind: 'invalid', index: index, def: entry.def, member: entry.member, message: `unknown generic type "${entry.type}"` });
        return false;
    }

    return true;
}

/**
 * @param {Record<string, import('./ir').IIDLDefinition>} defs the parsed IDL
 *     (named struct declarations included; do not pass the expanded copy)
 * @param {{whitelist?: string | Array}} [options] a whitelist path or the
 *     entries directly (tests feed the entries in)
 * @returns {Array<{kind: 'unlisted' | 'stale' | 'invalid', def?: string,
 *     member?: string|null, position?: string, param?: string|null,
 *     callbackParam?: string|null, type?: string, declaredType?: string|null,
 *     reason?: string, index?: number, message?: string}>}
 */
module.exports = function (defs, options) {
    var whitelist = loadWhitelist(options && options.whitelist);
    var used = whitelist.map(function () { return false; });
    var problems = [];

    whitelist.forEach(function (entry, i) {
        validateEntry(entry, i, problems);
    });

    var occurrences = collect(defs);

    occurrences.forEach(function (occurrence) {
        var hit = -1;
        for (var i = 0; i < whitelist.length; i++) {
            if (matches(whitelist[i], occurrence)) {
                hit = i;
                break;
            }
        }

        if (hit < 0) {
            problems.push({
                kind: 'unlisted',
                def: occurrence.def,
                member: occurrence.member,
                position: occurrence.kind,
                param: occurrence.param,
                callbackParam: occurrence.callbackParam,
                type: occurrence.type,
                declaredType: occurrence.declaredType
            });
            return;
        }

        used[hit] = true;
    });

    whitelist.forEach(function (entry, i) {
        if (!used[i]) {
            problems.push({
                kind: 'stale',
                def: entry.def,
                member: entry.member,
                position: entry.kind,
                param: entry.param,
                callbackParam: entry.callbackParam,
                type: entry.type,
                reason: entry.reason
            });
        }
    });

    return problems;
};
