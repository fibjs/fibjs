/**
 * Normalized declaration/member model (P2a of
 * plans/idlc-hardcode-elimination-implementation-2026-12-10.md).
 *
 * The parser keeps the syntax AST and the generators still read it directly;
 * this module is the shared classification layer they will switch to in P2c:
 *
 *   declaration kind  interface / module / record / map / callback / scalar
 *   member kind       constructor / call / method / static-method / property /
 *                     event / const / index-operator
 *   names             jsName (the runtime spelling) and cppName (the generated
 *                     C++ symbol, including the _new/_function call stubs)
 *   async model       callback/promise flags, data only for now
 *   listener model    the event name and parameters, data only for now
 *
 * Classification is name-driven because the IR is still name-driven: a member
 * whose name equals its declaring interface is a constructor, and `operator`
 * is the call operator. P2b adds the explicit syntax; P2c switches the
 * generators to this model.
 */

'use strict';

// The C++ keywords a member name may collide with. This is the same set
// gen_code's get_specname() uses; keeping it here lets P2c delete that copy.
const CPP_KEYWORDS = new Set([
    'union', 'and', 'or', 'xor', 'new', 'host', 'assert', 'export', 'delete',
    'return',
]);

const DECLARATION_KINDS = {
    interface: 'interface',
    module: 'module',
    struct: 'record',
    map: 'map',
    callback: 'callback',
    scalar: 'scalar',
    opaque: 'scalar',
};

const MEMBER_KINDS = new Set([
    'constructor', 'call', 'method', 'static-method', 'property', 'event',
    'const', 'index-operator',
]);

/**
 * The EventEmitter methods whose leading (event, listener) pair is exactly the
 * listener of a declared event (idl/EventEmitter.idl). Every declared event
 * synthesizes one overload per name the class chain provides. This is the
 * shared policy gen_dts used to spell inline; P2c will replace it with an
 * explicit `@listener` annotation.
 */
const LISTENER_METHOD_NAMES = Object.freeze([
    'on',
    'once',
    'off',
    'addListener',
    'removeListener',
    'addEventListener',
    'removeEventListener',
    'prependListener',
    'prependOnceListener',
]);

function listenerMethodNames() {
    return LISTENER_METHOD_NAMES;
}

// The runtime base that gives a class the listener-pair methods and the
// EVENT_SUPPORT() surface. The name is a declaration fact for now; an
// explicit annotation can replace the constant later.
const EVENT_EMITTER_BASE = 'EventEmitter';

function isEventEmitter(def) {
    return !!(def && def.declare && def.declare.extend === EVENT_EMITTER_BASE);
}

function baseNameOf(def) {
    return def && def.declare ? def.declare.extend : null;
}

// `object` is the IDL root: a declaration with no extend, or with extend
// `object`, has no generated C++/d.ts parent to chain from.
function isRootBaseName(name) {
    return !name || name === 'object';
}

function isRootBase(def) {
    return isRootBaseName(baseNameOf(def));
}

function hasBase(def) {
    return !isRootBase(def);
}

function declarationKindOf(def) {
    const type = def && def.declare && def.declare.type;
    const kind = DECLARATION_KINDS[type];
    if (!kind)
        throw new Error(`[idl-model] unknown declaration type '${type}'`);
    return kind;
}

/**
 * The C++ symbol for an IDL name: non-identifier characters become `_` (the
 * grammar allows DOM-style names such as `close-requested`, and the JavaScript
 * name keeps its spelling), and the C++ keywords above get a leading `_`.
 */
function cppName(name) {
    let out = String(name);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(out))
        out = out.replace(/[^A-Za-z0-9_]/g, '_');
    return CPP_KEYWORDS.has(out) ? '_' + out : out;
}

function isConstructor(mem, declare) {
    return mem.memType === 'method'
        && !mem.static
        && cppName(mem.name) === declare.name;
}

function memberKindOf(mem, declare) {
    if (mem.explicitConstructor)
        return 'constructor';
    if (mem.explicitCall)
        return 'call';

    let kind;
    switch (mem.memType) {
        case 'method':
            if (mem.name === 'operator')
                kind = 'call';
            else if (isConstructor(mem, declare))
                kind = 'constructor';
            else
                kind = mem.static ? 'static-method' : 'method';
            break;
        case 'prop':
        case 'object':
            kind = 'property';
            break;
        case 'event':
            kind = 'event';
            break;
        case 'const':
            kind = 'const';
            break;
        case 'operator':
            kind = 'index-operator';
            break;
        default:
            throw new Error(`[idl-model] unknown member type '${mem.memType}' on '${declare.name}.${mem.name}'`);
    }

    if (!MEMBER_KINDS.has(kind))
        throw new Error(`[idl-model] unclassified member '${declare.name}.${mem.name}'`);
    return kind;
}

function jsNameOf(mem, kind, declare) {
    if (kind === 'constructor')
        return declare.name;
    if (kind === 'call')
        return 'operator';
    return mem.name;
}

function cppNameOf(mem, kind) {
    switch (kind) {
        case 'constructor':
            return '_new';
        case 'call':
            return '_function';
        case 'index-operator':
            return mem.index ? '_named_getter' : '_indexed_getter';
        default:
            return cppName(mem.name);
    }
}

function asyncModelOf(mem, kind) {
    if (kind !== 'method' && kind !== 'static-method' && kind !== 'call'
        && kind !== 'constructor')
        return null;
    return {
        callback: mem.async === 'async',
        promise: mem.async === 'promise',
    };
}

function listenerModelOf(mem, kind) {
    if (kind !== 'event')
        return null;
    return {
        event: mem.name,
        params: mem.params || [],
    };
}

function memberOf(mem, declare) {
    const kind = memberKindOf(mem, declare);
    return {
        kind: kind,
        jsName: jsNameOf(mem, kind, declare),
        cppName: cppNameOf(mem, kind),
        static: mem.memType === 'const' || !!mem.static,
        readonly: !!mem.readonly,
        isarray: mem.isarray === undefined ? false : mem.isarray,
        type: mem.type === undefined ? null : mem.type,
        paramCount: (mem.params || []).length,
        overloadCount: mem.overs ? mem.overs.length + 1 : 1,
        async: asyncModelOf(mem, kind),
        listener: listenerModelOf(mem, kind),
    };
}

function declarationOf(def) {
    if (!def || !def.declare)
        throw new Error('[idl-model] a definition needs a declare block');
    const declare = def.declare;
    return {
        name: declare.name,
        kind: declarationKindOf(def),
        opaque: declare.type === 'opaque',
        module: !!declare.module,
        eventEmitter: isEventEmitter(def),
        base: declare.extend || null,
        typeParams: declare.typeParams || [],
        members: (def.members || []).map((mem) => memberOf(mem, declare)),
    };
}

/**
 * Classify every definition. The result is keyed by declaration name, like the
 * parser's own table.
 */
function declarations(defs) {
    const out = {};
    Object.keys(defs || {}).forEach((name) => {
        out[name] = declarationOf(defs[name]);
    });
    return out;
}

module.exports = {
    declarationKindOf,
    memberKindOf,
    cppName,
    declarationOf,
    declarations,
    listenerMethodNames,
    isEventEmitter,
    baseNameOf,
    isRootBaseName,
    isRootBase,
    hasBase,
};
