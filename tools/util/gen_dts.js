/**
 * @author richardo2016@gmail.com
 * @email richardo2016@gmail.com
 * @create date 2021-05-03 22:47:54
 * @modify date 2021-05-03 22:47:54
 *
 * @desc generate types from fibjs's idl
 */

const dom = require('dts-dom')
const { isUnion, splitUnion, isInlineMapType, mapValueType, isNullableType, nullableInner, isUnionArray, unionArrayInner } = require('./type-utils');
const { noArgNarrow } = require('./narrowed-overloads');
const type_model = require('./type-model');
const dts_type_model = require('./dts-type-model');
const idl_model = require('./model');
const dtsNodeShapes = require('./dts_node_shapes');

// dts-dom defaults to CRLF output (config.outputEol === '\r\n'), while the
// repository pins LF through .gitattributes (`* text eol=lf`). Git then stores
// LF blobs but leaves CRLF in the working tree, so every generated file showed
// up as modified in `git status` without any content change. Emit LF so the
// generated files match what is committed.
dom.config.outputEol = '\n';

const fs = require('fs');
const path = require('path');

// function isIDLRestToken(paramName) {
//     return paramName === '...';
// }

// `operator[]` members cannot be emitted by dts-dom (its class printer drops
// index-signature members), so they travel as sentinel properties and are
// rewritten into the real signature here.
const INDEX_SIGNATURE_PLACEHOLDER = '__fibjs_index_signature_';

// A writable property whose type carries `Null`/`Undefined` reads as the union
// but writes only the value: dts-dom has no accessor node, so the pair travels
// as a sentinel property and is rewritten into `get`/`set` here, the same way
// `operator[]` travels (see INDEX_SIGNATURE_PLACEHOLDER).
const ACCESSOR_PLACEHOLDER = '__fibjs_accessor_';
const accessorTextById = new Map();
let accessorSeq = 0;

function registerAccessorProperty(name, getType, setType) {
    const id = ACCESSOR_PLACEHOLDER + (++accessorSeq) + '__';
    accessorTextById.set(id, 'get ' + name + '(): ' + getType + ';\n'
        + '@@INDENT@@set ' + name + '(v: ' + setType + ');');
    return id;
}

function accessorPlaceholderFor(mem, mapType) {
    if (mem.readonly || !isUnion(mem.type))
        return null;
    const alternatives = splitUnion(mem.type);
    const valueAlternatives = alternatives.filter(t => t !== 'Null' && t !== 'Undefined');
    if (valueAlternatives.length !== alternatives.length && valueAlternatives.length === 1) {
        const getType = mapType(mem.type);
        const setType = mapType(valueAlternatives[0]);
        if (!getType || !setType)
            return null;
        return registerAccessorProperty(mem.name, dtsTypeText(getType), dtsTypeText(setType));
    }
    return null;
}

// The call operator: the IDL member `operator(...)` (idl-def.pegjs). A module
// carrying one is callable as the module object itself (`test(...)`,
// `assert(...)`); a class carrying one is callable as its instances
// (`util.debuglog(section)(msg)` - the runtime instance really is a function
// object). The shapes below follow @types/node's `node:test`: a function named
// after the module merged with a namespace and published with `export =`, and
// a call signature merged into the class through a sibling interface (a class
// declaration cannot carry one, TS1068).
const CALL_OPERATOR_NAME = 'operator';

function isCallOperatorMember(mem) {
    return mem.memType === 'method' && mem.name === CALL_OPERATOR_NAME;
}

// Modules whose runtime name differs from the IDL unit name state it in the
// declaration itself: `module assert_strict as "assert/strict"`. The IDL name
// stays the identity used by references and generated symbols; the alias is
// the JavaScript module specifier the runtime registers. The file keeps the
// unit name (the bridge and the triple-slash references point at it, and
// --man indexes by file name).
//
// The alias direction is filled from the parsed corpus at the start of a
// generation run, so the IDL remains the only place the mapping is written.
const MODULE_ALIASES = {};

function resetModuleAliases(defs) {
    Object.keys(MODULE_ALIASES).forEach(name => delete MODULE_ALIASES[name]);

    Object.keys(defs).forEach(name => {
        const declare = defs[name].declare;

        if (declare.module && declare.alien)
            MODULE_ALIASES[name] = declare.alien;
    });
}

function runtimeModuleName(unitName) {
    return MODULE_ALIASES[unitName] || unitName;
}

/**
 * Build a d.ts type from a small declarative shape used by dts_node_shapes.
 * Supported forms: primitive/named strings, { union: [...] }, { array: t },
 * and { fn: { params: [{ name, type, rest?, optional? }], returns } }.
 */
function buildShapeType(spec) {
    if (spec == null)
        return dom.type.any;
    if (typeof spec === 'string') {
        switch (spec) {
            case 'any': return dom.type.any;
            case 'string': return dom.type.string;
            case 'number': return dom.type.number;
            case 'boolean': return dom.type.boolean;
            case 'void': return dom.type.void;
            case 'undefined': return dom.type.undefined;
            case 'null': return dom.type.null;
            default: return dom.create.namedTypeReference(spec);
        }
    }
    if (Array.isArray(spec))
        return dom.create.union(spec.map(buildShapeType));
    if (spec.union)
        return dom.create.union(spec.union.map(buildShapeType));
    if (spec.array)
        return dom.create.array(buildShapeType(spec.array));
    if (spec.fn) {
        const params = (spec.fn.params || []).map((p, i) => {
            const flags = p.rest ? dom.ParameterFlags.Rest
                : (p.optional ? dom.ParameterFlags.Optional : dom.ParameterFlags.None);
            return dom.create.parameter(p.name || `arg${i}`, buildShapeType(p.type), flags);
        });
        return dom.create.functionType(params, buildShapeType(spec.fn.returns || 'void'));
    }
    throw new Error(`[gen_dts] unsupported shape type spec: ${JSON.stringify(spec)}`);
}

function buildShapeTypeParameters(typeParams) {
    return (typeParams || []).map(entry => {
        const tp = dom.create.typeParameter(
            entry.name,
            entry.constraint ? buildShapeType(entry.constraint) : undefined
        );
        const defaultSpec = entry.default !== undefined ? entry.default : entry.defaultType;
        if (defaultSpec !== undefined)
            tp.defaultType = buildShapeType(defaultSpec);
        return tp;
    });
}

function applyMethodShape(member, shape) {
    if (shape.typeParameters)
        member.typeParameters = buildShapeTypeParameters(shape.typeParameters);

    if (shape.params) {
        const existing = member.parameters || [];
        member.parameters = shape.params.map((spec, i) => {
            const base = existing[i];
            if (typeof spec === 'string')
                return dom.create.parameter(
                    base ? base.name : `arg${i}`,
                    buildShapeType(spec),
                    base ? (base.flags || dom.ParameterFlags.None) : dom.ParameterFlags.None
                );
            const flags = (spec.rest ? dom.ParameterFlags.Rest : dom.ParameterFlags.None)
                | (spec.optional ? dom.ParameterFlags.Optional : dom.ParameterFlags.None)
                | (base && !spec.rest ? ((base.flags || 0) & dom.ParameterFlags.Rest) : 0);
            return dom.create.parameter(
                spec.name || (base && base.name) || `arg${i}`,
                buildShapeType(spec.type),
                flags || (base ? (base.flags || dom.ParameterFlags.None) : dom.ParameterFlags.None)
            );
        });
    }

    if (shape.returns !== undefined)
        member.returnType = buildShapeType(shape.returns);
}

/**
 * Add a named class alternative to a parameter whose type is string or a
 * union that already contains string. Used by urlParamTargets to make the
 * d.ts accept UrlObject for request-target parameters while the IDL and C++
 * keep their String conversion.
 */
function addUrlParamAlternative(param, refName = 'Class_UrlObject') {
    const type = param && param.type;
    if (!type)
        return false;

    const ref = dom.create.namedTypeReference(refName);

    if (type === 'string') {
        param.type = dom.create.union([type, ref]);
        return true;
    }

    if (type.kind === 'union' && Array.isArray(type.members)) {
        if (type.members.some(member => member === 'string')) {
            const exists = type.members.some(member =>
                member && member.kind === 'name' && member.name === refName);
            if (!exists) {
                type.members.push(ref);
                return true;
            }
        }
    }

    return false;
}

function applyUrlParamWidening(unitName, dtsUnit, scope, tripleSlashDirectiveMap) {
    const targets = dtsNodeShapes.urlParamTargets;
    if (!targets)
        return;

    let changed = false;

    const widenParams = (member, names) => {
        if (!names || !names.length)
            return;
        (member.parameters || []).forEach(param => {
            if (param.name && names.includes(param.name))
                changed = addUrlParamAlternative(param) || changed;
        });
    };

    if (scope === 'module') {
        const paramNames = (targets.modules || {})[unitName];
        if (!paramNames)
            return;

        dtsUnit.members.forEach(member => {
            if (member.kind !== 'function')
                return;
            widenParams(member, paramNames);
        });
    } else if (scope === 'class') {
        const methodParamNames = (targets.classes || {})[unitName];
        const ctorParamNames = (targets.constructors || {})[unitName];

        if (!methodParamNames && !ctorParamNames)
            return;

        dtsUnit.members.forEach(member => {
            if (member.kind === 'constructor') {
                if (ctorParamNames)
                    widenParams(member, ctorParamNames);
                return;
            }
            if (!methodParamNames || member.kind !== 'method')
                return;
            if ((member.flags || 0) & dom.DeclarationFlags.Static)
                return;
            widenParams(member, methodParamNames);
        });
    }

    if (changed && tripleSlashDirectiveMap && unitName !== 'UrlObject') {
        tripleSlashDirectiveMap['UrlObject'] =
            dom.create.tripleSlashReferencePathDirective('../interface/UrlObject.d.ts');
    }
}

function applyModuleFunctionDtsShape(unitName, dtsUnit, tripleSlashDirectiveMap) {
    applyUrlParamWidening(unitName, dtsUnit, 'module', tripleSlashDirectiveMap);

    const shapes = dtsNodeShapes.moduleFunctions && dtsNodeShapes.moduleFunctions[unitName];
    if (!shapes)
        return;

    Object.keys(shapes).forEach(fnName => {
        const shape = shapes[fnName];
        if (!shape || !shape.prependOverloads)
            return;

        const firstIndex = dtsUnit.members.findIndex(
            member => member.kind === 'function' && member.name === fnName
        );
        if (firstIndex < 0)
            return;

        const overloads = shape.prependOverloads.map(spec => {
            const params = (spec.params || []).map((p, i) => {
                const flags = p.rest ? dom.ParameterFlags.Rest
                    : (p.optional ? dom.ParameterFlags.Optional : dom.ParameterFlags.None);
                return dom.create.parameter(
                    p.name || `arg${i}`,
                    buildShapeType(p.type),
                    flags
                );
            });
            return dom.create.function(
                spec.name || fnName,
                params,
                buildShapeType(spec.returns || 'void')
            );
        });
        dtsUnit.members.splice(firstIndex, 0, ...overloads);
    });

    dtsUnit.members.forEach(member => {
        if (member.kind !== 'function')
            return;
        const shape = shapes[member.name];
        if (shape)
            applyMethodShape(member, shape);
    });
}

/**
 * Apply the d.ts-only class shapes from dts_node_shapes.js: hide the 1-argument
 * extension overloads a Node subclass cannot override, respell selected return
 * types and make a selected trailing parameter optional (the runtime and the
 * manual are untouched).
 */
function applyClassDtsShape(unitName, dtsUnit, unitFlavor, tripleSlashDirectiveMap) {
    applyUrlParamWidening(unitName, dtsUnit, 'class', tripleSlashDirectiveMap);

    const shape = dtsNodeShapes.classes[unitName];

    if (!shape)
        return;

    if (shape.typeParameters)
        dtsUnit.typeParameters = buildShapeTypeParameters(shape.typeParameters);

    if (shape.members) {
        dtsUnit.members.forEach(member => {
            if (member.kind === 'constructor') {
                const ctorShape = shape.members.constructor;
                if (ctorShape && (member.parameters || []).length)
                    applyMethodShape(member, ctorShape);
                return;
            }
            if (member.kind !== 'method')
                return;
            if ((member.flags || 0) & dom.DeclarationFlags.Static)
                return;
            const memberShape = shape.members[member.name];
            if (memberShape)
                applyMethodShape(member, memberShape);
        });
    }

    if (shape.constructors) {
        shape.constructors.forEach(spec => {
            const params = (spec.params || []).map((p, i) => {
                const flags = p.rest ? dom.ParameterFlags.Rest
                    : (p.optional ? dom.ParameterFlags.Optional : dom.ParameterFlags.None);
                return dom.create.parameter(
                    p.name || `arg${i}`,
                    buildShapeType(p.type),
                    flags
                );
            });
            dtsUnit.members.push(dom.create.constructor(params));
        });
    }

    if (shape.omitOneArgOverloads) {
        const omitted = new Set(shape.omitOneArgOverloads);

        dtsUnit.members = dtsUnit.members.filter(member => {
            if (member.kind !== 'method')
                return true;
            if ((member.flags || 0) & dom.DeclarationFlags.Static)
                return true;
            if (!omitted.has(member.name))
                return true;

            return (member.parameters || []).length !== 1;
        });
    }

    // keep the 1-argument extension form reachable (see optionalLastParam in
    // dts_node_shapes.js) without a signature a Node subclass cannot override
    if (shape.optionalLastParam) {
        const optional = new Set(shape.optionalLastParam);

        dtsUnit.members.forEach(member => {
            if (member.kind !== 'method')
                return;
            if ((member.flags || 0) & dom.DeclarationFlags.Static)
                return;
            if (!optional.has(member.name) || (member.parameters || []).length !== 2)
                return;

            const last = member.parameters[member.parameters.length - 1];
            last.flags = (last.flags || 0) | dom.ParameterFlags.Optional;
        });
    }

    if (shape.returnOverrides) {
        dtsUnit.members.forEach(member => {
            if (member.kind !== 'method')
                return;
            if ((member.flags || 0) & dom.DeclarationFlags.Static)
                return;

            const override = shape.returnOverrides[member.name];

            if (override === 'void')
                member.returnType = dom.type.void;
        });
    }

    if (unitFlavor === 'promise' && shape.promiseReturnOverrides) {
        const overrides = shape.promiseReturnOverrides;
        dtsUnit.members.forEach(member => {
            if (member.kind !== 'method')
                return;
            if ((member.flags || 0) & dom.DeclarationFlags.Static)
                return;
            if ((member.parameters || []).length !== 0)
                return;

            const override = overrides[member.name];
            if (!override)
                return;

            member.returnType = promiseOf(dom.create.namedTypeReference(override));
        });
    }

    if (unitFlavor === 'promise' && shape.promiseStaticReturnOverrides) {
        const overrides = shape.promiseStaticReturnOverrides;
        dtsUnit.members.forEach(member => {
            if (member.kind !== 'method')
                return;
            if (!((member.flags || 0) & dom.DeclarationFlags.Static))
                return;

            const override = overrides[member.name];
            if (!override)
                return;

            if (typeof override === 'string')
                member.returnType = dom.create.namedTypeReference(override);
            else if (override && override.promise)
                member.returnType = promiseOf(dom.create.namedTypeReference(override.promise));
        });
    }
}

/**
 * Apply the type parameters of a module-level class alias (the type twin of
 * `static Server = HttpServer`), for the Node classes that are generic.
 */
function applyModuleAliasDtsShape(unitName, aliasName, alias) {
    const perModule = dtsNodeShapes.moduleAliases[unitName];
    const shape = perModule && perModule[aliasName];

    if (!shape || !shape.typeParameters)
        return;

    alias.typeParameters = shape.typeParameters.map(entry => {
        if (entry.kind === 'type') {
            const parameter = dom.create.typeParameter(
                entry.name,
                entry.constraint ? buildShapeType(entry.constraint) : undefined
            );
            if (entry.defaultType !== undefined)
                parameter.defaultType = buildShapeType(entry.defaultType);
            return parameter;
        }

        const constraint = entry.constraint
            ? dom.create.typeof(dom.create.namedTypeReference(entry.constraint))
            : undefined;
        const parameter = dom.create.typeParameter(entry.name, constraint);

        if (entry.defaultType)
            parameter.defaultType = dom.create.typeof(dom.create.namedTypeReference(entry.defaultType));

        return parameter;
    });

    if (shape.forwardTypeParameters && alias.type) {
        alias.type.typeArguments = shape.typeParameters.map(
            entry => dom.create.namedTypeReference(entry.name)
        );
    }
}

// A Buffer in an *input* position accepts every binary source the runtime's
// lenient converter takes: GetArgumentValue(..., obj_ptr<Buffer_base>&) in
// fibjs/src/global/Buffer.cpp wraps any ArrayBuffer view or buffer (plain
// arrays and Blobs too, which are not spelled here - they are not
// interchange types). Output positions keep the exact Class_Buffer.
//
// This is a typing decision, not a runtime one: the IDL type `Buffer` names
// the binary contract and the C++ signature does not change, so async unions
// (`Message.write`) keep the owned obj_ptr<Buffer_base> alternative instead of
// a v8 handle that would be empty in the callback phase.
function bufferInputType() {
    return dom.create.union([
        dom.create.namedTypeReference('Class_Buffer'),
        dom.create.namedTypeReference('ArrayBufferView'),
        dom.create.namedTypeReference('ArrayBufferLike'),
    ]);
}

// dts-dom's `reservedWords` list mixes in Java keywords, so a function named
// `throws` (assert.throws / assert_strict.throws) is emitted commented out and
// silently disappears from the corpus. Unwrap that comment when the name is a
// legal TypeScript function name (an identifier that is not an ECMAScript
// reserved word).
const ECMASCRIPT_RESERVED_WORDS = new Set([
    'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
    'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false',
    'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new',
    'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try',
    'typeof', 'var', 'void', 'while', 'with',
    // strict-mode / contextual future reserved words
    'implements', 'interface', 'let', 'package', 'private', 'protected',
    'public', 'static', 'yield', 'await'
]);

function isLegalTsFunctionName(name) {
    return /^[$A-Z_][0-9A-Z_$]*$/i.test(name) && !ECMASCRIPT_RESERVED_WORDS.has(name);
}

function postProcessDtsUnitString(str) {
    return str
        .split('\n')
        // strip trailing blanks before an optional CR, otherwise CRLF lines
        // keep their trailing whitespace (the `$` anchor would sit after the `\r`)
        .map(line => line.replace(/[ \t]+(?=\r?$)/g, ''))
        .join('\n')
        .replace(
            new RegExp('^(\\s*)"?' + INDEX_SIGNATURE_PLACEHOLDER + '(number|string)__"?:\\s*(.*);$', 'gm'),
            '$1[index: $2]: $3;'
        )
        .replace(
            new RegExp('^([ \\t]*)"?(' + ACCESSOR_PLACEHOLDER + '\\d+__)"?:[^;]+;$', 'gm'),
            (match, indent, id) => {
                const text = accessorTextById.get(id);
                return text ? indent + text.replace('@@INDENT@@', indent) : match;
            }
        )
        .replace(
            /^([ \t]*)\/\* Illegal function name '([^']+)' can't be used here\n([\s\S]*?)\n\1\*\/$/gm,
            (match, indent, name, body) => isLegalTsFunctionName(name) ? body : match
        )
    // .replace(new RegExp(QUOTE_START_PLACEHOLDER, 'g'), '')
    // .replace(new RegExp(QUOTE_END_PLACEHOLDER, 'g'), '')
}

/**
 * Write a generated file only when its content actually changed: running the
 * generator twice must leave the working tree (mtimes included) untouched.
 */
function writeDtsFile(file, content) {
    // dts-dom renders an empty JSDoc line as ` * `; generated files should not
    // carry trailing whitespace (CI runs `git diff --check`).
    content = content.replace(/[ \t]+$/gm, '');

    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content)
        return false;

    fs.writeFileSync(file, content);
    console.log(`      ✏️  ${path.basename(file)}`);
    return true;
}

// ---------------------------------------------------------------------------
// hand-written module declarations
//
// The IDL describes the C++ classes; the Node compatibility layer is plain JS
// (fibjs/scripts/*.js) and has no IDL, so a handful of modules the runtime
// really provides (`events`, `buffer`, `stream`, `https`, `readline`,
// `readline/promises`, `stream/promises`, `stream/web`, `timers/promises`,
// `diagnostics_channel`) would otherwise type nothing
// (`util/types`, `path/posix` and `path/win32` are covered by the IDL units
// and their `as` alias).
//
// One file per module, kept next to what it declares: a pure-JS module keeps
// its declaration beside its implementation under fibjs/scripts (`stream.d.ts`
// next to `stream.js`, `stream/web.d.ts` next to `stream/web.js`); everything
// else lives under idl/types. The file name does not decide the corpus slot -
// the manifest does.
//
// idl/types/manifest.json is the single source of truth: an `override`
// replaces the generated text of its unit, an `augmentation` is appended to it
// (a second `declare module '<name>' { ... }` block TypeScript merges, as with
// `net` adding `AddressInfo`), and an `authoritative` entry is the whole file
// for a unit the IDL does not describe. The corpus file name stays
// `<unit>.d.ts` under `dts/module/`, because tools/gen_builtin_types.js
// derives the `fibjs:` / `node:` aliases from that shape.
// tools/scan_dts_ownership.js keeps the manifest in sync with the files and
// validates the targets; the generator only consumes it.
const HANDWRITTEN_MANIFEST = path.resolve(__dirname, '../../idl/types/manifest.json');

/**
 * @returns {{override: Map<string, {file: string, text: string}>,
 *            augmentation: Map<string, {file: string, text: string}>,
 *            authoritative: Map<string, {file: string, text: string}>}}
 */
function readHandwrittenManifest() {
    const manifest = JSON.parse(fs.readFileSync(HANDWRITTEN_MANIFEST, 'utf8'));
    const out = {
        override: new Map(),
        augmentation: new Map(),
        authoritative: new Map(),
    };

    (manifest.entries || []).forEach(entry => {
        const bucket = out[entry.kind];

        if (!bucket)
            throw new Error(`${entry.file}: unknown ownership kind '${entry.kind}'`);

        if (bucket.has(entry.target))
            throw new Error(`${entry.target}: two ${entry.kind} declarations`);

        bucket.set(entry.target, {
            file: entry.file,
            text: fs.readFileSync(path.resolve(__dirname, '../..', entry.file), 'utf8'),
        });
    });

    return out;
}


function convertIDLCommentToJSDocComment(comment = '') {
    return comment
        .replace('! @brief', '@description')
        .replace('@brief', '@description');
}

function normalizeClazzName(interfaceName) {
    return `Class_${interfaceName}`
}

/* ─────────────────────────── promise variant ─────────────────────────────
 *
 * The runtime builds a *promise variant* of every module and class that has an
 * async member (own or inherited): `ClassInfo::_init()` keeps two function
 * templates (`m_class` / `m_pclass`), the promise one inheriting
 * `base->m_pclass`, and `AsyncCallBack::post()` re-parents the prototype of
 * every object returned through a promise-mode call to the promise template
 * (`GetAsyncPrototype()`), while property getters stay shared with the fiber
 * prototype. The source-level evidence is below.
 *
 * The corpus mirrors it with a second declaration per such class:
 *
 *   - `Class_XPromise` - the instance type produced by promise-mode calls
 *     ("the promise-primary form / `*Async`"), inheriting the base's promise
 *     variant (or the fiber base when the base has no variant of its own);
 *   - async members keep `MSync` (fiber, same implementation) and `MAsync`
 *     (promise), and drop the callback overload the promise prototype does not
 *     have (a callback there is rejected with 20001);
 *   - `Class_X.promises` - the *static* members object `ClassInfo::Attach()`
 *     builds (async statics promise-primary), an object rather than a
 *     constructor.
 *
 * Parameters accept either flavor: both are the same ClassInfo at runtime, so
 * a fiber object and a promise object are interchangeable arguments.
 */

/** IDL class names that have a promise variant (own or inherited async member). */
const PROMISE_VARIANT_CLASSES = new Set();
const NAMED_MAP_NAMES = new Set();
const STRUCT_NAMES = new Set();
const CALLBACK_NAMES = new Set();
const CALLBACK_DEFS = new Map();
const CALLBACK_MODULES = new Map();
const NAMED_MAP_DEFS = new Map();
const MAP_MODULES = new Map();
// The mixed constructor input is one named alias in the public surface: a
// function array contextual-typed through the inline union loses its parameter
// types under `strict` (TS7006), while the alias keeps them. The HTTP route map
// is part of the alias itself: its values are typed route handlers, so a map
// literal assigned to `HttpServerInput` keeps `(req, ...captures)` context.
// TCP/TLS keep only the broad input: a route map cannot process a raw connection
// (see TcpServer.idl), so no typed-map overload is emitted for them.
const SERVER_INPUT_CONFIGS = [
    {
        idlType: 'Handler|HttpRouteMap|String|HttpServerHandler|(Handler|HttpRouteMap|String|HttpServerHandler)[]',
        input: 'HttpServerInput',
        value: 'HttpServerValue',
        callback: 'HttpServerHandler',
        typedMap: 'HttpRouteMap',
    },
    {
        idlType: 'Handler|HandlerMap|String|TcpServerListener|(Handler|HandlerMap|String|TcpServerListener)[]',
        input: 'TcpServerInput',
        value: 'TcpServerValue',
        callback: 'TcpServerListener',
    },
    {
        idlType: 'Handler|HandlerMap|String|TlsServerListener|(Handler|HandlerMap|String|TlsServerListener)[]',
        input: 'TlsServerInput',
        value: 'TlsServerValue',
        callback: 'TlsServerListener',
    },
];
const SERVER_INPUT_TYPE_ALIASES = new Map(SERVER_INPUT_CONFIGS.map(config => [config.idlType, config]));
// Type parameters of the callback/map currently being emitted. The IDL type
// mapper is global and recursive, so this is set around one declaration and
// lets a bare `TReq` render as the type parameter instead of an unknown class.
let ACTIVE_TYPE_PARAMS = new Set();
// The fields of every named struct: a struct in a return position is written
// out with required properties, while a parameter keeps the FIBJS.<Name>
// alias with optional ones.
const STRUCT_FIELDS = new Map();
// Opaque IDL types (HeadersInit) with a TS facet: emitted as named
// FIBJS.<Name> aliases in _import/_fibjs.d.ts and referenced by name at every
// use site instead of repeating the raw facet text.
const OPAQUE_TYPE_DEFS = new Map();
function promiseVariantName(interfaceName) {
    return `${normalizeClazzName(interfaceName)}Promise`;
}

/**
 * Whether the runtime builds a promise variant for this class: its own
 * members have an async one, or any ancestor does (`base_has_async()` in
 * tools/util/gen_code.js computes the same thing for `ClassData::has_async`).
 */
function classHasPromiseVariant(def, defs) {
    const seen = new Set();

    for (let cur = def; cur; ) {
        if (seen.has(cur.declare.name))
            break;
        seen.add(cur.declare.name);

        if (hasAsyncMembers(cur))
            return true;

        const baseName = cur.declare.extend;
        if (idl_model.isRootBaseName(baseName))
            return false;

        cur = defs && defs[baseName];
    }

    return false;
}

/**
 * The name of the instance type a class reference denotes in a given flavor:
 *
 *   - `'fiber'`   - `Class_X`;
 *   - `'promise'` - `Class_XPromise` (promise-mode results);
 *   - `'both'`    - `Class_X | Class_XPromise` (parameter positions, the
 *     runtime accepts either).
 */
function classInstanceTypeRef(interfaceName, flavor) {
    const fiberName = normalizeClazzName(interfaceName);

    if (!PROMISE_VARIANT_CLASSES.has(interfaceName))
        return dom.create.namedTypeReference(fiberName);

    if (flavor === 'promise')
        return dom.create.namedTypeReference(promiseVariantName(interfaceName));

    if (flavor === 'both') {
        return dom.create.union([
            dom.create.namedTypeReference(fiberName),
            dom.create.namedTypeReference(promiseVariantName(interfaceName)),
        ]);
    }

    return dom.create.namedTypeReference(fiberName);
}

function hasDeclaredCallbackParam(host) {
    return (host.params || []).some((param) => {
        if (!param || !param.type)
            return false;

        if (param.type === 'Function')
            return true;

        // A struct parameter is one record argument. A Function field inside
        // it is data of that record, not the member's trailing callback.
        return false;
    });
}

/**
 * True when the overload set spells its own callback forms: at least one
 * overload declares a `Function` parameter (`connect(port, host, listener)`).
 *
 * The trailing-callback twins synthesized for the other overloads repeat the
 * same calls with a void return. TypeScript resolves overloads in declaration
 * order, so the twins shadow the declared listener overloads (a listener call
 * then types as void) and `ReturnType<typeof fn>` picks the last signature,
 * which is a void twin when the listener overloads come first. The connect
 * family (`net.connect`, `net.createConnection`, `Socket.connect`,
 * `tls.connect`, `TLSSocket.connect`) declares every callback form, so the
 * twins add nothing and are skipped for the whole set.
 */
function overloadsDeclareCallback(mem) {
    return hasDeclaredCallbackParam(mem)
        || (mem.overs || []).some(over => hasDeclaredCallbackParam(over));
}

function isSymbolMember(memberInfo) {
    return !!memberInfo.symbol;
}

function getAddRefToTripleSlashDirectivesHost(
    tripleSlashDirectiveHost,
    {
        allInterfacesNames,
        allModuleNames,
        // the unit being emitted: a reference to its own file is at best
        // noise and TS1006 ("a file cannot have a reference to itself") at
        // worst - a union that carries the class itself (`Object|Array|Headers`,
        // `String|UrlObject`) must not reference the file it lives in
        selfName,
    }
) {
    return (sourceType, {
        refName, refType, refHostName
    }) => {
        if (refType === selfName) {
            return;
        }

        switch (sourceType) {
            case 'module': {
                if (allModuleNames.has(refType)) {
                    tripleSlashDirectiveHost[refType] = dom.create.tripleSlashReferencePathDirective(`../module/${refType}.d.ts`)
                    break;
                }
            }
            case 'interface': {
                if (allInterfacesNames.has(refType)) {
                    tripleSlashDirectiveHost[refType] = dom.create.tripleSlashReferencePathDirective(`../interface/${refType}.d.ts`)
                    break;
                }
            }
            default: {
                if (allModuleNames.has(refType)) {
                    tripleSlashDirectiveHost[refType] = dom.create.tripleSlashReferencePathDirective(`../module/${refType}.d.ts`)
                    break;
                } else if (allInterfacesNames.has(refType)) {
                    tripleSlashDirectiveHost[refType] = dom.create.tripleSlashReferencePathDirective(`../interface/${refType}.d.ts`)
                    break;
                }

                throw new Error(`[getAddRefToTripleSlashDirectivesHost] unsupported sourceType '${sourceType}' (with name '${refName}') on host '${refHostName}'`)
            }
        }
    }
}

// An array of `type`. dts-dom prints an array whose element is a function type
// as `(...args: any[]) => any[]`, which reads as a function returning an array
// (`Function[]` on EventEmitter#listeners); the generic spelling keeps the
// element shape: `Array<(...args: any[]) => any>`.
function arrayOf(type) {
    if (type && type.kind === 'function-type') {
        const arrayType = dom.create.namedTypeReference('Array');
        arrayType.typeArguments.push(type);
        return arrayType;
    }

    return dom.create.array(type);
}

// How many array levels a member return or property declares. One level is
// spelled `true` (the historical form), a nested form such as `String[][]`
// stores the depth, and a field may carry it as `arrayDepth`.
function memberArrayDepth(info) {
    if (!info)
        return 0;
    if (info.arrayDepth)
        return info.arrayDepth;
    if (typeof info.isarray === 'number')
        return info.isarray;
    return info.isarray ? 1 : 0;
}

/**
 * Split `Foo<A, B>` at its top-level angle brackets. Type arguments in the IDL
 * are named types, so a shallow split is enough; the depth guard still keeps a
 * future `Foo<Bar<Baz>>` from splitting at the inner comma.
 */
function parseNamedGenericType(dataType) {
    if (typeof dataType !== 'string')
        return null;

    const open = dataType.indexOf('<');
    if (open <= 0 || dataType[dataType.length - 1] !== '>')
        return null;

    const name = dataType.slice(0, open);
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name))
        return null;

    const inner = dataType.slice(open + 1, -1);
    const args = [];
    let depth = 0;
    let start = 0;

    for (let i = 0; i < inner.length; i++) {
        const c = inner[i];
        if (c === '<' || c === '(' || c === '[')
            depth++;
        else if (c === '>' || c === ')' || c === ']')
            depth--;
        else if (c === ',' && depth === 0) {
            args.push(inner.slice(start, i).trim());
            start = i + 1;
        }
    }
    args.push(inner.slice(start).trim());

    return { name: name, args: args.filter(Boolean) };
}

/** Build the d.ts type parameters of a generic callback/map declaration. */
function buildTypeParameters(typeParams) {
    const classRef = (name) => dom.create.namedTypeReference(
        name.indexOf('Class_') === 0 ? name : normalizeClazzName(name)
    );

    return (typeParams || []).map((param) => {
        const tp = dom.create.typeParameter(
            param.name,
            param.base ? classRef(param.base) : undefined,
        );
        if (param.default)
            tp.defaultType = classRef(param.default);
        return tp;
    });
}

function typeParameterNames(typeParams) {
    return new Set((typeParams || []).map((param) => param.name));
}

function generalTypeMap(dataType, {
    allInterfacesNames,
    allModuleNames,
    useRefInstance = false,
    instanceFlavor = 'fiber',
    // an input position: Buffer also accepts the runtime's binary sources
    // (see bufferInputType)
    bufferParam = false,
    // the rendered `Function` alternative of a parameter union declared with a
    // shape (`Handler|Function(Value req) => Value|String`); bare `Function`
    // alternatives keep the anonymous `(...args: any[]) => any` form
    functionAlternative = null,
    // the unit is a module namespace, which has no `this`: a `Self` return is
    // rendered as the plain object type instead
    selfAsObject = false,
    // a return position: a named struct is written out with its fields
    // required instead of referencing the all-optional parameter alias
    recordOutput = false,
}) {
    const info = {
        type: null,
        refType: null,
        isRestArgs: false,
    };

    if (ACTIVE_TYPE_PARAMS.has(dataType)) {
        info.type = dom.create.namedTypeReference(dataType);
        return info;
    }

    if (dataType === 'Error') {
        // The global Error type is used by callback shapes (child_process
        // ExecException); it has no IDL declaration or native ref.
        info.type = dom.create.namedTypeReference('Error');
        return info;
    }

    const serverInput = SERVER_INPUT_TYPE_ALIASES.get(dataType);
    if (serverInput) {
        info.type = dom.create.namedTypeReference('FIBJS.' + serverInput.input);
        return info;
    }

    const genericRef = parseNamedGenericType(dataType);
    if (genericRef && (CALLBACK_NAMES.has(genericRef.name) || NAMED_MAP_NAMES.has(genericRef.name))) {
        const ref = dom.create.namedTypeReference('FIBJS.' + genericRef.name);
        const auxRefs = [];
        genericRef.args.forEach((arg) => {
            const argInfo = generalTypeMap(arg, {
                allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, bufferParam, recordOutput,
            });
            ref.typeArguments.push(argInfo.type || dom.type.any);
            if (argInfo.refType)
                auxRefs.push({ refType: argInfo.refType, name: arg });
            (argInfo.auxRefs || []).forEach(aux => auxRefs.push(aux));
        });
        info.type = ref;
        if (CALLBACK_NAMES.has(genericRef.name))
            info.isCallback = true;
        if (auxRefs.length)
            info.auxRefs = auxRefs;
        return info;
    }

    if (CALLBACK_NAMES.has(dataType)) {
        // A named callback is a type alias emitted in the FIBJS namespace; all
        // references keep the name so diagnostics and docs point at one
        // declaration.
        info.type = dom.create.namedTypeReference('FIBJS.' + dataType);
        info.isCallback = true;
        return info;
    }

    // A standalone `Function` that carries a shape uses the shape directly.
    // The union branch below only reaches the shaped alternative when the
    // declared type is a union; a map value such as
    // `map EventMap: Function(...args) => void;` is a plain `Function`.
    if (dataType === 'Function' && functionAlternative)
        return { type: functionAlternative, refType: null, isRestArgs: false };

    // `Buffer|String`: a parameter-position union, rendered as a d.ts union;
    // each alternative is mapped recursively and its triple-slash refs travel
    // through auxRefs.
    if (isUnion(dataType)) {
        const types = [];
        const auxRefs = [];

        splitUnion(dataType).forEach((member) => {
            const memberInfo = (member === 'Function' && functionAlternative)
                ? { type: functionAlternative }
                : generalTypeMap(member, { allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, bufferParam, recordOutput, functionAlternative });
            types.push(memberInfo.type || dom.type.any);

            if (memberInfo.refType)
                auxRefs.push({ refType: memberInfo.refType, name: member });
            (memberInfo.auxRefs || []).forEach(aux => auxRefs.push(aux));
        });

        info.type = dom.create.union(types);
        if (auxRefs.length)
            info.auxRefs = auxRefs;
        return info;
    }

    // `Nullable<T>` is a field type that distinguishes an explicit `null` from
    // a missing key, so the declaration is the inner type plus `null`.
    if (isNullableType(dataType)) {
        const inner = generalTypeMap(nullableInner(dataType), {
            allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, bufferParam, recordOutput,
        });

        info.type = dom.create.union([inner.type || dom.type.any, dom.type.null]);
        if (inner.refType)
            info.auxRefs = [{ refType: inner.refType, name: nullableInner(dataType) }];
        (inner.auxRefs || []).forEach(aux => (info.auxRefs = info.auxRefs || []).push(aux));
        return info;
    }

    // `Map<T>` is a plain-object index signature. A named map is a reference
    // to the interface generated in `_fibjs.d.ts`.
    if (isInlineMapType(dataType)) {
        const valueInfo = generalTypeMap(mapValueType(dataType), {
            allInterfacesNames,
            allModuleNames,
            useRefInstance: true,
            instanceFlavor,
            bufferParam,
        });
        info.type = dom.create.objectType([
            dom.create.indexSignature('pattern', 'string', valueInfo.type || dom.type.any),
        ]);
        if (valueInfo.refType)
            info.auxRefs = [{ refType: valueInfo.refType, name: mapValueType(dataType) }];
        (valueInfo.auxRefs || []).forEach(aux => (info.auxRefs = info.auxRefs || []).push(aux));
        return info;
    }

    if (NAMED_MAP_NAMES.has(dataType)) {
        info.type = dom.create.namedTypeReference(`FIBJS.${dataType}`);
        return info;
    }

    if (STRUCT_NAMES.has(dataType)) {
        // A struct in a value position describes the record the runtime built.
        // Only a `required` field is always present: the generated to_value()
        // omits a field the C++ side left unset, so the others are optional
        // (`AsymmetricKeyDetails` fills a different subset per key type).
        if (recordOutput) {
            // Selected records stay named in return/callback positions so the
            // IDL signature and the module type export share one declaration.
            if (dtsNodeShapes.namedStructReturns
                && dtsNodeShapes.namedStructReturns.includes(dataType)) {
                info.type = dom.create.namedTypeReference(`FIBJS.${dataType}`);
                return info;
            }

            info.type = buildStructDtsType(STRUCT_FIELDS.get(dataType) || [], {
                memberInfo: { name: dataType },
                memberHostName: dataType,
                dtsUnitName: dataType,
                allInterfacesNames,
                allModuleNames,
                addRefToTripleSlashDirectivesHost: function () { },
                optionalProperties: true,
            });
            return info;
        }

        info.type = dom.create.namedTypeReference(`FIBJS.${dataType}`);
        return info;
    }

    // `(A|B)[]` (an mget's reply list, a fixed stdio table): an array whose
    // elements are the union. The element maps through the union branch, so
    // the declaration reads `(Buffer | null)[]`. This branch must run before
    // the plain array one: the parentheses keep the union out of a top-level
    // split, but the string still ends with `[]`.
    if (isUnionArray(dataType)) {
        const elementName = unionArrayInner(dataType);
        const elementInfo = generalTypeMap(elementName, { allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, bufferParam, recordOutput, functionAlternative });
        info.type = dom.create.array(elementInfo.type || dom.type.any);
        if (elementInfo.refType)
            info.auxRefs = [{ refType: elementInfo.refType, name: elementName }];
        (elementInfo.auxRefs || []).forEach(aux => (info.auxRefs = info.auxRefs || []).push(aux));
        return info;
    }

    // `Handler[]` inside a union: an array alternative. The element maps as its
    // named type does; the runtime converts each element on its own
    // (GetArgumentValue(std::vector<T>&) runs the per-element converter).
    if (typeof dataType === 'string' && dataType.length > 2 && dataType.slice(-2) === '[]') {
        const elementName = dataType.slice(0, -2);
        const elementInfo = generalTypeMap(elementName, { allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, bufferParam, recordOutput });
        const elementType = elementInfo.type || dom.type.any;

        // `Function[]` (EventEmitter#listeners) needs the element kept intact
        // in the array: see arrayOf.
        info.type = arrayOf(elementType);

        if (elementInfo.refType)
            info.auxRefs = [{ refType: elementInfo.refType, name: elementName }];
        (elementInfo.auxRefs || []).forEach(aux => (info.auxRefs = info.auxRefs || []).push(aux));
        return info;
    }

    // `Iterator<T>` (IDL: `Iterator<XmlNode>`) is a typing-only refinement: the
    // runtime returns the plain iterator, the d.ts carries the element type.
    const iteratorArg = typeof dataType === 'string' && /^Iterator<([A-Za-z_$][\w$]*)(\[\])?>$/.exec(dataType);
    if (iteratorArg) {
        const argInfo = generalTypeMap(iteratorArg[1], { allInterfacesNames, allModuleNames, useRefInstance: true });
        let elementType = argInfo.type || dom.type.any;
        if (iteratorArg[2])
            elementType = dom.create.array(elementType);

        const typeRef = dom.create.namedTypeReference('IterableIterator');
        typeRef.typeArguments.push(elementType);
        info.type = typeRef;
        if (argInfo.refType) {
            info.auxRefs = [{ refType: argInfo.refType, name: iteratorArg[1] }];
        }
        (argInfo.auxRefs || []).forEach(aux => (info.auxRefs = info.auxRefs || []).push(aux));
        return info;
    }

    if (typeof dataType === 'string' && OPAQUE_TYPE_DEFS.has(dataType)) {
        info.type = dom.create.namedTypeReference(`FIBJS.${dataType}`);
        return info;
    }

    // Built-in names are declared once in builtin-types.json (`dts` facets);
    // dts-type-model turns the descriptor into a node. An absent type (no IDL
    // return type) is `void`, exactly as the old switch had it.
    if (typeof dataType === 'string') {
        const dtsSpec = type_model.dtsType(dataType);
        if (dtsSpec) {
            const mapped = dts_type_model.resolve(dtsSpec, {
                selfAsObject,
                useRefInstance,
                bufferParam,
                mapType: (name) => generalTypeMap(name, {
                    allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, bufferParam,
                }),
            });
            info.type = mapped.type;
            if (mapped.isRestArgs)
                info.isRestArgs = true;
            if (mapped.auxRefs)
                info.auxRefs = mapped.auxRefs;
            if (mapped.refType) {
                info.refType = mapped.refType;
                info.isFibjsInterface = true;
            }
        }
    } else if (dataType === undefined || dataType === null) {
        info.type = dom.type.void;
    }

    if (allInterfacesNames.has(dataType)) {
        // instance references follow the requested flavor (see
        // classInstanceTypeRef); `typeof Class_X` stays the fiber
        // constructor - the promise variant is a prototype, not a value,
        // and module class constants are shared between both flavors.
        // An input position widens Buffer to the binary sources its lenient
        // converter accepts (see bufferInputType).
        info.type = (dataType === 'Buffer' && bufferParam)
            ? bufferInputType()
            : (useRefInstance ? classInstanceTypeRef(dataType, instanceFlavor) : dom.create.typeof(normalizeClazzName(dataType)));
        info.isFibjsInterface = true;
        info.refType = 'interface';
    } else if (allModuleNames.has(dataType)) {
        const moduleName = runtimeModuleName(dataType);
        info.type = dom.create.typeof(
            dom.create.namedTypeReference(`import ('${moduleName}')`)
        );
        info.isFibjsModule = true;
        info.refType = 'module';
    }

    return info;
}

/**
 * 
 * @param {import('./ir').IIDLDefinition['members'][number]['params'][number]['type']} paramType 
 */
/**
 * Struct types become object literal types with named members: the runtime side
 * (NType::to_value) produces a plain object with named properties, so a
 * labeled tuple (read-only by index) would mismatch. Shared by struct returns
 * and struct properties.
 */
function buildStructDtsType(items, {
    memberInfo,
    memberHostName,
    dtsUnitName,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
    // parameter-position structs are options records: every field without a
    // `required` marker may be omitted and the C++ side fills the IDL default;
    // return-position structs keep their properties required
    optionalProperties = false,
    // a parameter record: its Buffer fields take the input sources
    bufferParam = false,
    // only the named `type X = {...}` alias keeps the field comments; in an
    // inline signature they would turn one overload into a comment wall
    fieldComments = false,
}) {
    const propertyMembers = items.map(item => {
        const flags = ((optionalProperties && !item.required) || item.default)
            ? dom.DeclarationFlags.Optional
            : dom.DeclarationFlags.None;
        let propertyType;

        if (Array.isArray(item.type)) {
            propertyType = buildStructDtsType(item.type, {
                memberInfo,
                memberHostName,
                dtsUnitName,
                allInterfacesNames,
                allModuleNames,
                addRefToTripleSlashDirectivesHost,
                optionalProperties,
                bufferParam,
                fieldComments,
            });
        } else if (item.callback) {
            // `Function(...)` field: the shape carries the typings, the runtime
            // still stores one Function (a callback a struct carries, as the
            // gui window option shortcuts do).
            propertyType = mapCallbackShapeToDtsType(item.callback, {
                memberInfo: { name: item.name },
                memberHostName,
                dtsUnitName,
                allInterfacesNames,
                allModuleNames,
                addRefToTripleSlashDirectivesHost,
                instanceFlavor: 'both',
            });
        } else {
            const gMap = generalTypeMap(item.type, {
                allInterfacesNames, allModuleNames, useRefInstance: true, bufferParam,
                // a return record's fields are return positions
                recordOutput: !optionalProperties,
            });

            if (gMap && gMap.type) {
                if (gMap.refType && dtsUnitName !== item.type) {
                    addRefToTripleSlashDirectivesHost(gMap.refType, {
                        refHostName: memberHostName,
                        refName: memberInfo.name,
                        refType: item.type,
                    })
                }
                propertyType = gMap.type;
            } else {
                propertyType = dom.type.any;
            }
        }

        var arrayDepth = item.arrayDepth || (item.isarray ? 1 : 0);
        while (arrayDepth-- > 0)
            propertyType = dom.create.array(propertyType);

        const prop = dom.create.property(item.name, propertyType, flags);

        if (fieldComments && (item.comments || item.default)) {
            let comment = convertIDLCommentToJSDocComment(item.comments || '');

            // The type alias cannot carry the IDL default value (`encoding?:
            // string` does not say it defaults to ""). The manual and the
            // editor tooltip read it back from @default.
            if (item.default) {
                comment = (comment.trim() ? comment.replace(/\s*$/, '') + '\n' : '') +
                    '@default ' + item.default.value;
            }
            prop.jsDocComment = comment;
        }

        return prop;
    });

    return dom.create.objectType(propertyMembers);
}

/**
 * Map the inline callback shape of a `Function(...)` parameter / return to a
 * d.ts function type. The runtime still sees one `Function` value; only the
 * typings split it into parameters and a return type. Inner parameters go
 * through mapParamTypeToDtsType() again, so nested shapes, native refs and the
 * triple-slash bookkeeping work at any depth.
 */
function mapCallbackShapeToDtsType(shape, {
    memberInfo,
    memberHostName,
    dtsUnitName,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
}) {
    const parameters = (shape.params || []).map((paramInfo) => {
        if (paramInfo.rest) {
            // Typed rest (`...captures String[]`): render the element type and
            // let TypeScript spread it as a rest parameter.
            const elementInfo = mapParamTypeToDtsType(paramInfo.type, {
                param: { ...paramInfo, isarray: false, rest: false },
                paramHostName: memberHostName,
                dtsUnitName,
                allInterfacesNames,
                allModuleNames,
                addRefToTripleSlashDirectivesHost,
                instanceFlavor: 'fiber',
                bufferParam: false,
                recordOutput: true,
            });
            return dom.create.parameter(
                paramInfo.name,
                arrayOf(elementInfo.type || dom.type.any),
                dom.ParameterFlags.Rest,
            );
        }

        if (paramInfo.type === '...' || !paramInfo.type) {
            const name = paramInfo.name && paramInfo.name !== '...' ? paramInfo.name : 'args';
            return dom.create.parameter(name, dom.create.array(dom.type.any), dom.ParameterFlags.Rest);
        }

        let paramDomInfo;

        if (dtsUnitName === 'child_process' && paramInfo.name === 'error'
            && paramInfo.type === 'Error|Null') {
            // exec/execFile callbacks receive the Node ExecException (an
            // Error with cmd/killed/signal/stdout/stderr); the interface is
            // declared by the child_process module augmentation.
            paramDomInfo = {
                type: dom.create.union([
                    dom.create.namedTypeReference('ExecException'),
                    dom.type.null,
                ]),
            };
        } else {
            paramDomInfo = mapParamTypeToDtsType(paramInfo.type, {
                param: paramInfo,
                paramHostName: memberHostName,
                dtsUnitName,
                allInterfacesNames,
                allModuleNames,
                addRefToTripleSlashDirectivesHost,
                // A callback argument is a value the runtime hands to JS: it is
                // always the concrete fiber object, never a Promise-flavored
                // instance. Keep the enclosing member's flavor out of this
                // position (P0.1); otherwise `http.Server` handlers expose a
                // fictitious `Class_HttpRequestPromise` parameter.
                instanceFlavor: 'fiber',
                // these are outputs: a Buffer parameter of a callback receives
                // an exact Buffer, not the input union of a method parameter
                bufferParam: false,
                // a struct argument is a record the runtime built
                recordOutput: true,
            });
        }

        let paramFlag = dom.ParameterFlags.None;
        if (paramDomInfo.isRestArgs)
            paramFlag |= dom.ParameterFlags.Rest;

        return dom.create.parameter(paramInfo.name, paramDomInfo.type, paramFlag);
    });

    // A callback that consumes no return value is `() => void`; the mapper
    // reuses the member-return path (structs, native refs) with a throw-away
    // memberInfo, so the enclosing member's own `isarray` never leaks in.
    // `void` spells the same thing explicitly and must not reach the IDL type
    // mapper (which knows no `void` type).
    const returnType = shape.ret == null || shape.ret === 'void'
        ? dom.type.void
        : mapMemMethodReturnTypeToDtsType(shape.ret, {
            memberInfo: { name: memberInfo && memberInfo.name },
            memberHostName,
            dtsUnitName,
            allInterfacesNames,
            allModuleNames,
            addRefToTripleSlashDirectivesHost,
            // the value goes back into the runtime, which takes either flavor
            instanceFlavor: 'both',
        });

    return dom.create.functionType(parameters, returnType);
}

function mapMemPropertyTypeToDtsType(propertyType, {
    memberInfo,
    memberHostName,
    dtsUnitName,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
    useRefInstance = true,
    instanceFlavor = 'fiber',
}) {
    const named = dtsNodeShapes.propertyTypes
        && dtsNodeShapes.propertyTypes[memberHostName]
        && dtsNodeShapes.propertyTypes[memberHostName][memberInfo && memberInfo.name];
    if (named && !(memberInfo && memberInfo.isarray)) {
        if (typeof named === 'string')
            return dom.create.namedTypeReference(`FIBJS.${named}`);
        if (named.typeofImport)
            return dom.create.typeof(
                dom.create.namedTypeReference(`import ('${named.typeofImport}')`)
            );
    }

    let propertyDtsType;

    if (Array.isArray(propertyType)) {
        propertyDtsType = buildStructDtsType(propertyType, {
            memberInfo, memberHostName, dtsUnitName, allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
        });
    } else {
        // property getters are shared between the two prototypes at runtime,
        // so properties keep the fiber flavor even on a promise variant class
        const result = generalTypeMap(propertyType, { allInterfacesNames, allModuleNames, useRefInstance, instanceFlavor, recordOutput: true });

        if (!result.type) {
            throw new Error(`[mapMemPropertyTypeToDtsType] unsupported propertyType '${propertyType}' of member '${memberInfo.name}' on host '${memberHostName}'`)
        }

        if (result.refType && dtsUnitName !== propertyType) {
            addRefToTripleSlashDirectivesHost(result.refType, {
                refHostName: memberHostName,
                refName: memberInfo.name,
                refType: propertyType,
            })
        }
        (result.auxRefs || []).forEach(aux => {
            addRefToTripleSlashDirectivesHost(aux.refType, {
                refHostName: memberHostName,
                refName: memberInfo.name,
                refType: aux.name,
            })
        });
        propertyDtsType = result.type;
    }

    if (memberInfo && memberInfo.isarray) {
        let depth = memberArrayDepth(memberInfo);
        while (depth-- > 0)
            propertyDtsType = arrayOf(propertyDtsType);
    }

    return propertyDtsType;
}

/**
 * 
 * @param {import('./ir').IIDLDefinition['members'][number]['params'][number]['type']} memReturnType 
 */
function mapMemMethodReturnTypeToDtsType(memReturnType, {
    memberInfo,
    memberHostName,
    dtsUnitName,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
    instanceFlavor = 'fiber',
}) {
    let returnType;
    let callbackReturnParams = null;

    // `process.exit` never returns - it terminates the runtime. The IDL
    // declares the two overloads with the void return the C++ side sees; the
    // d.ts says `never` so that the narrowing reads the truth
    // (`function f(): never { process.exit(1); }`).
    if (memReturnType == null && memberHostName === 'process'
        && memberInfo && memberInfo.name === 'exit')
        return dom.create.namedTypeReference('never');

    // `Function(...)` in the return position (`static Function(...) bind(...)`)
    if (memberInfo && memberInfo.callback) {
        return mapCallbackShapeToDtsType(memberInfo.callback, {
            memberInfo, memberHostName, dtsUnitName, allInterfacesNames, allModuleNames,
            addRefToTripleSlashDirectivesHost, instanceFlavor,
        });
    }

    if (Array.isArray(memReturnType)) {
        returnType = buildStructDtsType(memReturnType, {
            memberInfo, memberHostName, dtsUnitName, allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
        });

        // A multi-return IDL member hands the values to the callback as
        // positional arguments (fibjs convention: `(err, out1, out2, ...)`).
        // The synchronous shape is still the named record; attach the
        // positional callback parameters so generateDtsFunction/Method can use
        // them instead of wrapping the record in one `retVal` argument.
        if (!(memberInfo && memberInfo.isarray)) {
            callbackReturnParams = memReturnType.map((field, i) => {
                const fieldName = field.name || ('ret' + i);
                const fieldType = mapMemMethodReturnTypeToDtsType(field.type, {
                    memberInfo: {
                        name: fieldName,
                        isarray: field.isarray,
                    },
                    memberHostName,
                    dtsUnitName,
                    allInterfacesNames,
                    allModuleNames,
                    addRefToTripleSlashDirectivesHost,
                    instanceFlavor,
                });
                return dom.create.parameter(fieldName, fieldType);
            });
        }
    } else {
        const result = generalTypeMap(memReturnType, {
            allInterfacesNames, allModuleNames, useRefInstance: true, instanceFlavor,
            recordOutput: true,
            // `this` is only available in a class or interface; a module namespace
            // declares plain functions, so its Self stays the object type it had
            // before the chaining members were spelled out.
            selfAsObject: allModuleNames.has(dtsUnitName),
        });

        if (result.type) {
            if (result.refType && dtsUnitName !== memReturnType) {
                addRefToTripleSlashDirectivesHost(result.refType, {
                    refHostName: memberHostName,
                    refName: memberInfo.name,
                    refType: memReturnType,
                })
            }
            (result.auxRefs || []).forEach(aux => {
                addRefToTripleSlashDirectivesHost(aux.refType, {
                    refHostName: memberHostName,
                    refName: memberInfo.name,
                    refType: aux.name,
                })
            });
            returnType = result.type
        } else {
            switch (memReturnType) {
                default: {
                    throw new Error(`[mapMemMethodReturnTypeToDtsType] unsupported memReturnType '${memReturnType}' of member function '${memberInfo.name}' on host '${memberHostName}'`)
                }
            }
        }
    }

    if (memberInfo.isarray) {
        let depth = memberArrayDepth(memberInfo);
        while (depth-- > 0)
            returnType = arrayOf(returnType);
    }

    if (callbackReturnParams)
        returnType.callbackReturnParams = callbackReturnParams;

    return returnType;
}

/**
 * 
 * @param {import('./ir').IIDLDefinition['members'][number]['type']} paramType 
 */
function mapParamTypeToDtsType(paramType, {
    param: paramInfo,
    paramHostName,
    dtsUnitName,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
    // parameter positions accept either flavor (same ClassInfo at runtime);
    // shapes handed *to* the caller keep the enclosing context's flavor
    instanceFlavor = 'both',
    // method parameters are inputs: a Buffer there accepts any binary source
    // the runtime converts (see bufferInputType). Only mapCallbackShapeToDtsType
    // passes false, because the parameters of a callback shape are outputs.
    bufferParam = true,
    // the value flows from the runtime to the caller (a callback argument): a
    // struct argument is the record the runtime built, so its fields render
    // required like an event payload rather than as the optional alias.
    recordOutput = false,
}) {
    // A literal parameter type (`"buffer"`, `"" | "buffer"`): the overload
    // names the values it accepts; the runtime conversion belongs to the
    // covering overload (narrowed-overloads.js).
    if (paramInfo && paramInfo.literalType)
        return { type: narrowedType(paramInfo) };

    // `Function(...)` parameter: the shape carries the typings, the runtime
    // still handles the argument as one `Function`. A union that declares its
    // `Function` alternative with a shape (`Handler|Function(Value req) =>
    // Value|String`) renders the shape in that alternative's place; the rest
    // of the union goes through the normal mapping below.
    if (paramInfo && paramInfo.callback && paramType === 'Function') {
        let callbackType = mapCallbackShapeToDtsType(paramInfo.callback, {
            memberInfo: { name: paramInfo.name },
            memberHostName: paramHostName,
            dtsUnitName,
            allInterfacesNames,
            allModuleNames,
            addRefToTripleSlashDirectivesHost,
            instanceFlavor,
        });
        if (paramInfo.isarray)
            callbackType = dom.create.array(callbackType);
        return { type: callbackType };
    }

    // An IDL struct parameter is one object argument; its fields become
    // optional object-literal properties (the C++ side defaults them).
    if (Array.isArray(paramType)) {
        let structType = buildStructDtsType(paramType, {
            memberInfo: { name: paramInfo && paramInfo.name },
            memberHostName: paramHostName,
            dtsUnitName,
            allInterfacesNames,
            allModuleNames,
            addRefToTripleSlashDirectivesHost,
            optionalProperties: !recordOutput,
            bufferParam,
        });
        if (paramInfo && paramInfo.isarray)
            structType = dom.create.array(structType);
        if (paramInfo && paramInfo.shape)
            structType = narrowedType(paramInfo, structType);
        return { type: structType };
    }

    const mapOptions = { allInterfacesNames, allModuleNames, useRefInstance: true, instanceFlavor, bufferParam, recordOutput };

    if (paramInfo && paramInfo.callback)
        mapOptions.functionAlternative = mapCallbackShapeToDtsType(paramInfo.callback, {
            memberInfo: { name: paramInfo.name },
            memberHostName: paramHostName,
            dtsUnitName,
            allInterfacesNames,
            allModuleNames,
            addRefToTripleSlashDirectivesHost,
            instanceFlavor,
        });

    const result = generalTypeMap(paramType, mapOptions);

    if (result.type) {
        if (result.refType && result.refType !== 'callback' && dtsUnitName !== paramType) {
            addRefToTripleSlashDirectivesHost('methodParam', {
                refHostName: paramHostName,
                refName: paramInfo.name,
                refType: paramType,
            })
        }

        (result.auxRefs || []).forEach(aux => {
            addRefToTripleSlashDirectivesHost('methodParam', {
                refHostName: paramHostName,
                refName: paramInfo.name,
                refType: aux.name,
            })
        });

        // Handle array types if isarray is present
        if (paramInfo.isarray) {
            result.type = dom.create.array(result.type);
        }

        if (paramInfo.shape)
            result.type = narrowedType(paramInfo, result.type);

        return result
    }

    switch (paramType) {
        default: {
            throw new Error(`[mapParamTypeToDtsType] unsupported paramType '${paramType}' of param '${paramInfo.name}' on host '${paramHostName}'`)
        }
    }
}

function isVoidDomType(type) {
    return type === dom.type.undefined || type === dom.type.void
}

function serverInputConfigForDomType(type) {
    if (!type || type.kind !== 'name')
        return null;
    return SERVER_INPUT_CONFIGS.find(config => type.name === 'FIBJS.' + config.input) || null;
}

/**
 * The typed route-map overload that precedes a broad server-input alias. A
 * constructor or factory declaration whose last parameter is the broad input
 * gets a copy with that parameter narrowed to its typed map; an inline route
 * map then keeps `(req, ...captures)` (or `(socket)`) context while arrays
 * still use the broad alias.
 */
function serverMapOverloadParams(params) {
    if (!params || !params.length)
        return null;
    const config = serverInputConfigForDomType(params[params.length - 1].type);
    if (!config || !config.typedMap)
        return null;

    return params.map((param, i) => i === params.length - 1
        ? dom.create.parameter(param.name, dom.create.namedTypeReference('FIBJS.' + config.typedMap), param.flags || 0)
        : dom.create.parameter(param.name, param.type, param.flags || 0));
}

/**
 * @description A parameter is optional as soon as the IDL gives it a default:
 * a literal value (`= 1`, `= ""`, `= undefined`) or a constant reference
 * (`= net.AF_INET`, `= DEFAULT_COMPRESSION`); gen_code emits `OPT_ARG` for
 * both, so the d.ts must mark both optional.
 *
 * @param {import('./ir').IIDLParam} p
 */
function hasDefaultValue(p) {
    return !!p && !!p.default && (p.default.value !== undefined || p.default.const !== undefined);
}

/**
 * The callback overloads of one member.
 *
 * A declaration with a required parameter after an optional one is TS1016, and
 * TypeScript rejects the signature outright: an IDL member with an optional
 * argument (`zlib.deflate(data, level = ...) async`) would become
 * `deflate(data, level?, callback)` and none of the typings would compile.
 *
 * The callback is required, so it can only follow the required arguments. Every
 * optional argument the runtime would have accepted before it gets its own
 * overload with the full prefix (`deflate(data, level, callback)`), which is
 * the shape the runtime dispatches. Nothing is dropped: the primary signature
 * still declares the optional form, and the callback forms cover the prefixes.
 *
 * @param {Array<*>} normalParams the rendered parameters of the member
 * @param {*} callbackType the callback function type
 * @param {boolean} withOptionalParam true when the whole parameter list is optional
 * @returns {Array<Array<*>>} one parameter list per callback overload
 */
function buildCallbackParamLists(normalParams, callbackType, withOptionalParam) {
    const flagsOf = (p) => p.flags || 0;
    const isOptional = (p) => (flagsOf(p) & dom.ParameterFlags.Optional) !== 0;
    const isRest = (p) => (flagsOf(p) & dom.ParameterFlags.Rest) !== 0;

    // a `...rest` parameter must stay last, so the trailing callback cannot be
    // appended after it: that shape is emitted without a callback overload
    if (normalParams.some(isRest))
        return [];

    const requiredCount = normalParams.findIndex(isOptional);

    // Every parameter of a prefix must be required: the trailing callback is,
    // so an optional argument before it is TS1016. `(maxlen?: number, callback)`
    // is rejected, `(maxlen: number, callback)` is the form the runtime
    // dispatches, and the zero-argument form keeps the callback alone.
    const prefixOf = (length) => normalParams.slice(0, length).map((p) =>
        isOptional(p)
            ? dom.create.parameter(p.name, p.type, flagsOf(p) & ~dom.ParameterFlags.Optional)
            : p
    );

    const prefixLengths = [];
    for (let n = (requiredCount < 0 ? normalParams.length : requiredCount); n <= normalParams.length; n++)
        prefixLengths.push(n);

    return prefixLengths.map((n) => {
        const callback = dom.create.parameter(
            'callback', callbackType,
            (!n && withOptionalParam) ? dom.ParameterFlags.Optional : dom.ParameterFlags.None
        );

        return prefixOf(n).concat([callback]);
    });
}

/**
 * 
 * @param {import('./ir').IIDLDefinition['members'][number]['overs']} methodHost 
 * @returns 
 */
function generateDtsFunction(functionHost, normalParams, returnType, {
    funcFlags,
    withOptionalParam = false,
    withRestArgs = false,
    hasDeclaredMemberName = () => false,
    mapReturnType = null,
    suppressCallbackTwins = false,
    callbackReturnType = null,
} = {}) {
    let syncFunc;
    // the callback overloads (one per accepted argument prefix); empty when
    // the member takes none
    let asyncFuncs = [];
    let syncVariant;
    let asyncVariant;

    const params = Array.from(normalParams);
    const declaredWithCallback = hasDeclaredCallbackParam(functionHost);
    const isExplicitSyncName = functionHost.name.endsWith('Sync');
    // `ClassInfo::bind_async_method()` binds `MSync` (the fiber implementation)
    // and `MAsync` (the promise one) *per alias*: each is skipped only when the
    // module/class already declares a method of that name. The primary of an
    // explicit `...Sync` member stays synchronous-only in the typings even
    // though the runtime would strip a trailing callback.
    const wantsSyncAlias = !hasDeclaredMemberName(functionHost.name + 'Sync');
    const wantsAsyncAlias = !hasDeclaredMemberName(functionHost.name + 'Async');
    const wantsCallbackOverload = !declaredWithCallback && !isExplicitSyncName
        && !suppressCallbackTwins;

    // Every emitted shape gets the return type of the flavor it carries at
    // runtime: the primary/callback/`Sync` forms run the fiber (a returned
    // object keeps the fiber prototype), the `Async` alias resolves through the
    // resolver and the promise prototype re-parents its result.
    const retOf = (flavor) => (mapReturnType ? mapReturnType(flavor) : returnType);
    const promiseTypeOf = (flavor) => {
        const promiseType = dom.create.namedTypeReference('Promise');
        promiseType.typeArguments = [retOf(flavor)];
        return promiseType;
    };

    syncFunc = dom.create.function(
        functionHost.name,
        params,
        retOf('fiber'),
        funcFlags
    )

    // `MSync` runs the fiber, `MAsync` the resolver: same alias pair for every
    // async member, including the rest-args ones (child_process.sh) whose
    // callback overload the typings do not spell.
    const emitAliases = () => {
        if (wantsSyncAlias)
            syncVariant = dom.create.function(
                functionHost.name + 'Sync',
                Array.from(params),
                retOf('fiber'),
                funcFlags
            );

        if (wantsAsyncAlias)
            asyncVariant = dom.create.function(
                functionHost.name + 'Async',
                Array.from(params),
                promiseTypeOf('promise'),
                funcFlags
            );
    };

    // Handle different types of async functions
    if (withRestArgs && functionHost.async) {
        if (functionHost.async === 'promise')
            syncFunc.returnType = promiseTypeOf('promise');

        emitAliases();
    } else if (functionHost.async) {
        if (functionHost.async === 'promise') {
            // Promise-based function: return Promise<T>
            syncFunc.returnType = promiseTypeOf('promise');
            emitAliases();
        } else {
            emitAliases();

            if (!wantsCallbackOverload)
                return {
                    syncFunc,
                    asyncFuncs,
                    syncVariant,
                    asyncVariant
                };

            // Callback-based async function: generate callback version
            const errParamType = dom.create.union([
                dom.create.namedTypeReference('Error'),
                dom.type.undefined,
                dom.type.null
            ]);
            const errorParam = dom.create.parameter('err', errParamType);

            const fiberReturnType = retOf('fiber');
            const callbackReturnParams = fiberReturnType && fiberReturnType.callbackReturnParams;
            const callbackType = dom.create.functionType([
                errorParam,
                ...(callbackReturnParams || (!isVoidDomType(fiberReturnType)
                    ? [dom.create.parameter('retVal', fiberReturnType)]
                    : []))
            ], dom.type.any);

            asyncFuncs = buildCallbackParamLists(normalParams, callbackType, withOptionalParam)
                .map(callbackParams => dom.create.function(
                    functionHost.name,
                    callbackParams,
                    callbackReturnType || dom.type.void,
                    funcFlags
                ))
        }
    }

    return {
        syncFunc,
        asyncFuncs,
        syncVariant,
        asyncVariant
    }
}

/**
 * 
 * @param {import('./ir').IIDLDefinition['members'][number]['overs']} methodHost 
 * @returns 
 */
function generateDtsMethod(methodHost, normalParams, returnType, {
    memFlags,
    withOptionalParam = false,
    withRestArgs = false,
    hasDeclaredMemberName = () => false,
    mapReturnType = null,
    suppressCallbackTwins = false,
} = {}) {
    let syncMethod;
    // the callback overloads (one per accepted argument prefix); empty when
    // the member takes none
    let asyncMethods = [];
    let syncVariant;
    let asyncVariant;

    const params = Array.from(normalParams);
    const declaredWithCallback = hasDeclaredCallbackParam(methodHost);
    const isExplicitSyncName = methodHost.name.endsWith('Sync');
    // see generateDtsFunction(): aliases are a per-alias decision of
    // ClassInfo::bind_async_method()
    const wantsSyncAlias = !hasDeclaredMemberName(methodHost.name + 'Sync');
    const wantsAsyncAlias = !hasDeclaredMemberName(methodHost.name + 'Async');
    const wantsCallbackOverload = !declaredWithCallback && !isExplicitSyncName
        && !suppressCallbackTwins;

    // see generateDtsFunction(): each emitted shape carries the flavor it runs
    // in at runtime
    const retOf = (flavor) => (mapReturnType ? mapReturnType(flavor) : returnType);
    const promiseTypeOf = (flavor) => {
        const promiseType = dom.create.namedTypeReference('Promise');
        promiseType.typeArguments = [retOf(flavor)];
        return promiseType;
    };

    syncMethod = dom.create.method(
        methodHost.name,
        params,
        retOf('fiber'),
        memFlags
    )

    // see generateDtsFunction(): one alias pair per async member
    const emitAliases = () => {
        if (wantsSyncAlias)
            syncVariant = dom.create.method(
                methodHost.name + 'Sync',
                Array.from(params),
                retOf('fiber'),
                memFlags
            );

        if (wantsAsyncAlias)
            asyncVariant = dom.create.method(
                methodHost.name + 'Async',
                Array.from(params),
                promiseTypeOf('promise'),
                memFlags
            );
    };

    // Handle different types of async methods
    if (withRestArgs && methodHost.async) {
        if (methodHost.async === 'promise')
            syncMethod.returnType = promiseTypeOf('promise');

        emitAliases();
    } else if (methodHost.async) {
        if (methodHost.async === 'promise') {
            // Promise-based method: return Promise<T>
            syncMethod.returnType = promiseTypeOf('promise');
            emitAliases();
        } else {
            emitAliases();

            if (!wantsCallbackOverload)
                return {
                    syncMethod,
                    asyncMethods,
                    syncVariant,
                    asyncVariant
                };

            // Callback-based async method: generate callback version
            const errorParam = dom.create.parameter('err', dom.create.union([
                dom.create.namedTypeReference('Error'),
                dom.type.undefined,
                dom.type.null
            ]));

            const fiberReturnType = retOf('fiber');
            const callbackReturnParams = fiberReturnType && fiberReturnType.callbackReturnParams;
            const callbackType = dom.create.functionType([
                errorParam,
                ...(callbackReturnParams || (!isVoidDomType(fiberReturnType)
                    ? [dom.create.parameter('retVal', fiberReturnType)]
                    : []))
            ], dom.type.any);

            asyncMethods = buildCallbackParamLists(normalParams, callbackType, withOptionalParam)
                .map(callbackParams => dom.create.method(
                    methodHost.name,
                    callbackParams,
                    dom.type.void,
                    memFlags
                ));
        }
    }

    return {
        syncMethod,
        asyncMethods,
        syncVariant,
        asyncVariant
    }
}

/**
 * @description Print a dts-dom type. The narrowed parameters need the
 * declared type as text to build a parenthesized intersection (`dts-dom`
 * prints `A | B & C` without the parentheses that would make `(A | B) & C`),
 * and it has no public type printer of its own.
 */
function dtsTypeText(type) {
    if (type == null)
        return 'void';
    if (typeof type === 'string')
        return type;
    switch (type.kind) {
        case 'name':
            return type.name + (type.typeArguments && type.typeArguments.length
                ? '<' + type.typeArguments.map(dtsTypeText).join(', ') + '>'
                : '');
        case 'array': {
            const inner = dtsTypeText(type.type);
            return /[|&]/.test(inner) ? '(' + inner + ')[]' : inner + '[]';
        }
        case 'union':
            return type.members.map(function (member) {
                const text = dtsTypeText(member);
                return /[|&]/.test(text) ? '(' + text + ')' : text;
            }).join(' | ');
        case 'intersection':
            return type.members.map(function (member) {
                const text = dtsTypeText(member);
                return /[|&]/.test(text) ? '(' + text + ')' : text;
            }).join(' & ');
        case 'object':
            return '{ ' + (type.members || []).map(function (member) {
                // DeclarationFlags.Optional (1 << 3) marks an optional field
                const optional = (member.flags || 0) & 8 ? '?' : '';
                return member.name + optional + ': ' + dtsTypeText(member.type) + ';';
            }).join(' ') + ' }';
        case 'type-parameter':
            return type.name;
        default:
            return String(type.value !== undefined ? type.value
                : type.name !== undefined ? type.name : type);
    }
}

/**
 * @description Split a literal parameter type on `|` without touching a
 * separator inside a quoted literal (`"a|b"`). The IDL stores each literal
 * exactly as written, so the pieces are ready to print.
 */
function splitLiteralUnion(type) {
    const parts = [];
    let quote = null;
    let start = 0;

    for (let i = 0; i < type.length; i++) {
        const c = type[i];
        if (quote) {
            if (c === quote)
                quote = null;
        } else if (c === '"' || c === "'")
            quote = c;
        else if (c === '|') {
            parts.push(type.slice(start, i).trim());
            start = i + 1;
        }
    }
    parts.push(type.slice(start).trim());
    return parts.filter(Boolean);
}

/**
 * @description The d.ts type of a narrowed parameter: a literal union
 * (`"buffer"`), or the declared type intersected with the shape
 * (`(Options | string) & { format: "der" }`). A field whose key list carries
 * `undefined` may be absent: it becomes optional and `undefined` leaves the
 * printed union.
 */
function narrowedType(param, baseType) {
    if (param.literalType) {
        const keys = splitLiteralUnion(param.type);
        return keys.length === 1
            ? dom.create.namedTypeReference(keys[0])
            : dom.create.union(keys.map(k => dom.create.namedTypeReference(k)));
    }

    const fields = param.shape.map(function (field) {
        const optional = field.keys.indexOf('undefined') >= 0 ? '?' : '';
        const keys = field.keys.filter(k => k !== 'undefined');
        return field.name + optional + ': ' + (keys.length ? keys.join(' | ') : 'undefined');
    });

    // `dts-dom` prints an intersection without the parentheses a union member
    // needs, so build the whole `(A | B) & { f: k }` as one reference.
    return dom.create.namedTypeReference('(' + dtsTypeText(baseType) + ') & { ' + fields.join('; ') + ' }');
}

function promiseOf(type) {
    const promise = dom.create.namedTypeReference('Promise');
    promise.typeArguments = [type];
    return promise;
}

/**
 * @description The no-argument declaration of a runtime overload whose last
 * parameter defaults into a narrowing: `readFile(fname)` returns a Buffer
 * because the empty options belong to the `encoding: undefined | '' | 'buffer'`
 * arm. Narrowed overloads require their parameter, so the omitted form must be
 * spelled out; it is emitted before the broad fallback, which would otherwise
 * win with the else type.
 */
function createNoArgOverloads(def, mem, normalParams, { funcFlags = 0, mapType, hasDeclaredMemberName = () => true, memberKind = 'function' }) {
    const narrow = noArgNarrow(def, mem);
    if (!narrow || !normalParams.length)
        return [];

    const params = normalParams.slice(0, -1).map(p => Object.assign({}, p));
    const type = mapType(narrow.type, narrow.isarray);
    const ctor = memberKind === 'method' ? dom.create.method : dom.create.function;
    const out = [];

    function emit(name, promise) {
        const method = ctor(name, params.map(p => Object.assign({}, p)), promise ? promiseOf(type) : type, funcFlags);
        // The arm the default falls into explains the omitted-argument form;
        // the broad overload's documentation stays with the fallback.
        method.jsDocComment = convertIDLCommentToJSDocComment(narrow.comments || '');
        out.push(method);
    }

    emit(mem.name, mem.async === 'promise');
    if (mem.async) {
        if (!hasDeclaredMemberName(mem.name + 'Sync'))
            emit(mem.name + 'Sync', false);
        if (!hasDeclaredMemberName(mem.name + 'Async'))
            emit(mem.name + 'Async', true);
    }

    return out;
}

/**
 * A member declared as two overloads that differ only in one parameter
 * position - a Buffer in one, a String in the other - accepts either form at
 * runtime, but TypeScript cannot pass a `Buffer | string` value to the pair:
 * no single overload accepts the union. Returns the members for which an
 * additional merged union signature should be emitted, keyed by the longer
 * declaration.
 *
 * Only exactly two overloads with exactly one differing position qualify:
 * with more than one differing position a per-position union would be wider
 * than the union of the two overloads.
 */
function mergedBufferStringOverloads(members) {
    const groups = new Map();

    for (const mem of members) {
        if (mem.memType !== 'method' || !mem.params || !mem.params.length)
            continue;
        const key = (mem.static ? 'static:' : '') + mem.name;
        const group = groups.get(key) || [];
        group.push(mem);
        groups.set(key, group);
    }

    const merged = new Map();

    for (const group of groups.values()) {
        if (group.length !== 2)
            continue;

        const [a, b] = group;
        const short = a.params.length <= b.params.length ? a : b;
        const long = short === a ? b : a;

        let pos = -1;
        let ok = true;

        for (let i = 0; ok && i < short.params.length; i++) {
            const p = short.params[i];
            const q = long.params[i];

            if (p.name !== q.name || !!p.default !== !!q.default) {
                ok = false;
                break;
            }

            if (p.type === q.type)
                continue;

            if ([p.type, q.type].sort().join('|') !== 'Buffer|String' || pos !== -1) {
                ok = false;
                break;
            }

            pos = i;
        }

        // the extra parameters of the longer form must be optional
        if (!ok || pos === -1 || !long.params.slice(short.params.length).every(p => hasDefaultValue(p)))
            continue;

        merged.set(long, { short, long, pos });
    }

    return merged;
}

/**
 * Map the declared parameters of one member (or one of its overloads) to d.ts
 * parameters. A parameter becomes optional when it declares a default value or
 * follows an optional one; a rest parameter ends the list. `typeOverride(i,
 * memParam)` may substitute the mapped type of a single position (used by the
 * merged Buffer|String signature).
 *
 * `requiredThrough` is the last position a narrowed overload must keep
 * required: the parameters before the narrowed one, so a default there cannot
 * make the annotation optional and let the omitted call match the narrowing
 * (`convertKey(key, curve)` must stay the `hex` case). A narrowed parameter
 * that declares a default keeps it (`readFile(fname, options = "")` still
 * matches the omitted form).
 *
 * @returns {{ params: Array<*>, withRestArgs: boolean }}
 */
function buildDtsMethodParams(paramsHost, getMapParamOptions, { typeOverride, requiredThrough = -1 } = {}) {
    let currentWithOptionalParam = false;
    let withRestArgs = false;

    const params = (paramsHost.params || []).map((memParam, i) => {
        const overrideType = typeOverride ? typeOverride(i, memParam) : null;
        const paramDomInfo = overrideType
            ? { type: overrideType }
            : mapParamTypeToDtsType(memParam.type, getMapParamOptions(memParam));

        withRestArgs = !!paramDomInfo.isRestArgs;

        let paramFlag = withRestArgs ? dom.ParameterFlags.Rest : dom.ParameterFlags.None;

        // Check if this specific parameter has a default value
        const hasDefault = hasDefaultValue(memParam);
        if (!paramDomInfo.isRestArgs && i > requiredThrough && (currentWithOptionalParam || hasDefault)) {
            currentWithOptionalParam = true;
            paramFlag |= dom.ParameterFlags.Optional;
        }

        return dom.create.parameter(
            memParam.name,
            paramDomInfo.type,
            paramFlag
        );
    });

    return { params, withRestArgs };
}

/**
 * @description The last parameter position a narrowing has to keep required:
 * the annotated parameter (or the one before it when the annotation carries a
 * default, so the omitted argument still matches the narrowing). Returns -1
 * for a runtime overload.
 */
function narrowedThrough(mem) {
    if (!mem || !mem.typeOnly)
        return -1;
    const index = (mem.params || []).findIndex(p => p.shape || p.literalType);
    if (index < 0)
        return -1;
    return mem.params[index].default ? index - 1 : index;
}

/**
 * The parameters of a call signature (`declare interface Class_X { (...): r }`
 * and the callable modules' `function <module>(...)`).
 *
 * dts-dom 3.6.0 prints the parameters of a *call signature* with its own loop
 * that emits `name: type` and ignores ParameterFlags entirely, while its
 * `function` and `method` writers go through writeParameter and honour the
 * flags (verified against the bundled copy). Passing a Rest flag therefore
 * silently produced `(args: any[])` instead of `(...args: any[])`, and an
 * `Optional` flag would be dropped the same way, so the punctuation is folded
 * into the name here: the printer concatenates the name verbatim. The caller
 * still sees the same IR (flags intact) and the flags are cleared so nothing
 * downstream emits the marker twice.
 */
function callSignatureParameters(params) {
    return params.map(p => {
        const flags = p.flags || 0;
        const rest = (flags & dom.ParameterFlags.Rest) !== 0;
        const optional = !rest && (flags & dom.ParameterFlags.Optional) !== 0;

        return dom.create.parameter(
            (rest ? '...' : '') + p.name + (optional ? '?' : ''),
            p.type,
            flags & ~(dom.ParameterFlags.Rest | dom.ParameterFlags.Optional)
        );
    });
}

/**
 * Map the listener signature of a declared event: the declared params are the
 * listener arguments, the runtime never consumes a listener return value.
 *
 * @returns {*}
 */
function mapEventListenerType(mem, {
    unitName,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
}) {
    return mapCallbackShapeToDtsType({ params: mem.params || [], ret: null }, {
        memberInfo: mem, memberHostName: unitName, dtsUnitName: unitName,
        allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
    });
}

/**
 * Whether two IDL overloads of the same member name declare the same signature.
 *
 * Used by R1 to avoid re-emitting an inherited overload that the derived class
 * already declares verbatim (`object#toString` -> `DOMTokenList#toString`): the
 * parameters and the declared return type are what the emitter renders, and a
 * repeated signature is pure noise in the generated declaration.
 *
 * @param {*} a
 * @param {*} b
 * @returns {boolean}
 */
function isSameIRSignature(a, b) {
    // The parameters decide whether the runtime can tell the two forms apart:
    // an overload of the same name with the same parameters cannot be reached
    // on the derived class (its declaration shadows the base one at the JS
    // level too), so the return type is deliberately not compared - a derived
    // narrowing override (`Headers#get` returning String|Null over the
    // inherited Variant form) must not be followed by the broader signature.
    const pa = a.params || [];
    const pb = b.params || [];
    if (pa.length !== pb.length)
        return false;

    return pa.every((p, i) =>
        String(p.type) === String(pb[i].type)
        && !!hasDefaultValue(p) === !!hasDefaultValue(pb[i])
        && !!p.optional === !!pb[i].optional
    );
}

/**
 * The instance-method names declared by the base chain of `def`, nearest base
 * first, without duplicates.
 *
 * Mirrors what gen_code.js does when it decides to emit `using
 * <Base>_base::<name>;`: only the members an ancestor declares itself count, so
 * a name that appears two levels up is reachable on an instance of `def` and a
 * `def` declaration of the same name is a narrowing override of it.
 *
 * @param {*} def
 * @param {Object<string, *>} defs
 * @returns {string[]}
 */
function declaredMethodNamesOfChain(def, defs) {
    const names = [];
    const seenName = new Set();
    const seenDef = new Set();

    for (let base = defs[def.declare.extend]; base; base = defs[base.declare.extend]) {
        if (seenDef.has(base))
            break;
        seenDef.add(base);

        (base.members || []).forEach(mem => {
            if (mem.memType !== 'method' || mem.static)
                return;
            if (idl_model.memberKindOf(mem, base.declare) === 'constructor')
                return;
            if (seenName.has(mem.name))
                return;

            seenName.add(mem.name);
            names.push(mem.name);
        });
    }

    return names;
}

/**
 * Find the declaration an event overload mirrors: the nearest ancestor
 * declaring `name` as an instance method whose second parameter is a function
 * (the listener). That declaration supplies the parameters following the
 * listener (`addEventListener(event, listener, options)`). Returns null when
 * the chain does not declare the method, in which case no overload is
 * synthesized — the class only gets the `on<name>` accessor its runtime
 * provides.
 */
function resolveListenerMethodDeclaration(def, defs, name) {
    const seen = new Set();

    for (let base = defs[def.declare.extend]; base; base = defs[base.declare.extend]) {
        if (seen.has(base))
            break;
        seen.add(base);

        const declaration = (base.members || []).find(mem =>
            mem.memType === 'method' && !mem.static && mem.name === name &&
            (mem.params || [])[1] && mem.params[1].type === 'Function');

        if (declaration)
            return declaration;
    }

    return null;
}

/**
 * Map the parameters a listener-pair method declares after the listener, e.g.
 * the `options` of `addEventListener(event, listener, options)`.
 */
function mapListenerMethodTailParams(declaration, listenerHostName, ctx) {
    const tail = (declaration.params || []).slice(2);
    if (!tail.length)
        return [];

    return buildDtsMethodParams({ params: tail }, (memParam) => ({
        param: memParam, dtsUnitName: ctx.unitName, paramHostName: listenerHostName,
        allInterfacesNames: ctx.allInterfacesNames, allModuleNames: ctx.allModuleNames,
        addRefToTripleSlashDirectivesHost: ctx.addRefToTripleSlashDirectivesHost,
    })).params;
}

/**
 * Build the typed overload one declared event contributes to a listener-pair
 * method, e.g. `on(event: "message", listener: (msg: Class_Buffer)=>void): this`
 * or `off(event: "message", listener: (msg: Class_Buffer)=>void): this`.
 */
function createEventRegistrationMember(registrationName, mem, ctx, declaration) {
    return dom.create.method(
        registrationName,
        [
            dom.create.parameter('event', dom.type.stringLiteral(mem.name)),
            dom.create.parameter('listener', mapEventListenerType(mem, ctx)),
            ...mapListenerMethodTailParams(declaration, mem.name, ctx),
        ],
        dom.create.namedTypeReference('this'),
        ctx.memFlags
    );
}

/**
 * Build the `on<name>` accessor property the runtime generates for every
 * declared event (`get_onX` / `set_onX`): reading returns the first bound
 * listener, or null when none is bound; writing takes a listener function.
 */
function createEventAccessorMember(mem, ctx) {
    const accessor = dom.create.property(
        'on' + mem.name,
        dom.create.union([mapEventListenerType(mem, ctx), dom.type.null]),
        ctx.memFlags
    );

    accessor.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');

    return accessor;
}

/**
 * Materialize the inherited overloads of one member name.
 *
 * TypeScript resolves a member through the nearest declaration: a class that
 * declares `on` hides every `on` overload of its bases, even though the
 * runtime keeps them callable (each class prototype only carries its own
 * members, the base prototype stays on the prototype chain). Every member the
 * d.ts layer *synthesizes* (events -> `on`/`once`, see the `event` case) must
 * therefore re-emit the inherited call surface of the same name after its
 * own, so the generated declaration keeps offering everything the runtime
 * offers.
 *
 * The surface of one ancestor is its own synthesized event overloads (for the
 * `on`/`once` names) plus its declared methods of that name; walking the chain
 * from the nearest base to the farthest therefore reproduces exactly what a
 * call on an instance of the derived class can reach. The materialized
 * members carry no jsDoc: the owning class is the documented host of the
 * signature.
 */
function materializeInheritedOverloads(def, name, {
    defs,
    dtsUnit,
    memFlags,
    declaredMethodNames,
    addRefToTripleSlashDirectivesHost,
    allInterfacesNames,
    allModuleNames,
    unitName,
    // the flavor of the class being generated: the promise variant walks the
    // promise-flavored copy of the base chain, so the inherited signatures it
    // re-emits are promise-shaped as well
    unitFlavor = 'fiber',
    // the overloads `def` declares itself under this name: an inherited
    // overload identical to one of them is already emitted, so it is skipped
    ownOverloads = [],
}) {
    const seen = new Set();

    for (let base = defs[def.declare.extend]; base; base = defs[base.declare.extend]) {
        if (seen.has(base))
            break;
        seen.add(base);

        // (a) the overloads the base synthesizes for its own events: a base
        //     that declares events exposes them through every listener-pair
        //     method, and so does every instance of this class
        if (idl_model.listenerMethodNames().indexOf(name) >= 0) {
            const declaration = resolveListenerMethodDeclaration(base, defs, name);

            if (declaration)
                (base.members || []).forEach(mem => {
                    if (mem.memType !== 'event')
                        return;

                    dtsUnit.members.push(createEventRegistrationMember(name, mem, {
                        memFlags, unitName, allInterfacesNames, allModuleNames,
                        addRefToTripleSlashDirectivesHost,
                    }, declaration));
                });
        }

        // (b) the methods the base declares itself
        (base.members || []).forEach(mem => {
            if (mem.memType !== 'method' || mem.name !== name || mem.static)
                return;

            const getMapParamOptions = (memParam) => ({
                param: memParam, dtsUnitName: unitName, paramHostName: mem.name,
                allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
            });
            const getMapMemberTypeOptions = (flavor = unitFlavor) => ({
                memberInfo: mem, dtsUnitName: unitName, memberHostName: unitName,
                allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
                instanceFlavor: flavor,
            });
            const mapMemberReturnType = (flavor, over) =>
                mapMemMethodReturnTypeToDtsType((over && over.type) || mem.type, getMapMemberTypeOptions(flavor));

            const overloads = (mem.overs && mem.overs.length > 1) ? mem.overs : [mem];

            overloads.forEach(over => {
                // a base overload that the derived class re-declares verbatim
                // (`object#toString` and `DOMTokenList#toString`) is already in
                // the class body: re-emitting it only duplicates the signature
                if (ownOverloads.some(own => isSameIRSignature(own, over)))
                    return;

                const { params, withRestArgs } = buildDtsMethodParams(over, getMapParamOptions, { requiredThrough: narrowedThrough(over) });
                const { syncMethod, asyncMethods, syncVariant, asyncVariant } = generateDtsMethod(
                    over,
                    params,
                    mapMemMethodReturnTypeToDtsType(over.type || mem.type, getMapMemberTypeOptions()),
                    {
                        memFlags,
                        withRestArgs,
                        hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                        mapReturnType: (flavor) => mapMemberReturnType(flavor, over),
                    }
                );

                dtsUnit.members.push(syncMethod);

                if (asyncMethods)
                    dtsUnit.members.push(...asyncMethods);

                if (syncVariant)
                    dtsUnit.members.push(syncVariant);

                if (asyncVariant)
                    dtsUnit.members.push(asyncVariant);
            });
        });
    }
}

/**
 * The runtime builds a *promise variant* of every module and class that has an
 * async member: `ClassInfo::Attach()` defines a `promises` property (the same
 * bindings with the async members' primary form returning a Promise instead of
 * running the fiber to completion), and `SandBox::installRootModules()`
 * registers a module's `promises` object as `<name>/promises` - plus the
 * `fibjs:` and `node:` aliases every module gets.
 *
 * The corpus mirrors that automation without any C++ involvement:
 *
 *   - a module with async members gets a `<name>.promises.d.ts` declaring the
 *     variant module - the *same* member set as the module itself, only with
 *     the async members' primary form promise-flavored (the `xxxSync` /
 *     `xxxAsync` aliases are part of that set, see §15.1) - and merges
 *     `const promises: typeof import("<name>/promises")` into the module;
 *   - a class with async members gets `Class_XPromise` (the instance type of
 *     every promise-mode result) and `Class_X.promises`, the static-members
 *     object `ClassInfo::Attach()` builds.
 */
function hasAsyncMembers(def) {
    // Any async flavor - `async` or `promise` - means the class has a promise
    // variant: the runtime keeps a promise prototype for every class whose
    // members can return a Promise, and `File`/`Message` prove it
    // (`Class_File.promises` and `Class_Message.promises` are real objects,
    // built from members declared `promise`).
    return (def.members || []).some(mem =>
        mem.async || (mem.overs || []).some(ov => !!ov.async)
    );
}

/**
 * Whether the *module* variant `<name>/promises` exists.
 *
 * Stricter than hasAsyncMembers: only `async` sets `ClassData::has_async`
 * (tools/util/gen_code.js `gen_cls_info()` switches on `ov.async == 'async'`),
 * and `has_async` is what makes `ClassInfo::Attach()` build the `promises`
 * object that SandBox::addBuiltinModules() installs as `<name>/promises`. A
 * `promise` member is promise-primary on the module object itself and adds
 * nothing to the variant, so counting it here would declare a module the
 * runtime never installs - `util/promises` was exactly that (declared, yet
 * MODULE_NOT_FOUND at runtime).
 */
function hasAsyncModuleMembers(def) {
    return (def.members || []).some(mem =>
        mem.async === 'async' || (mem.overs || []).some(ov => ov.async === 'async')
    );
}

/**
 * Only the runtime's *root modules* take part in the promise automation:
 * `SandBox::installRootModules()` iterates them and turns a module's `promises`
 * object into `<name>/promises` (plus the `fibjs:`/`node:` aliases). `global`
 * (the global object itself) and `subtle` (installed by crypto's module init)
 * are not root modules. The list is read from the runtime source (registered
 * with IMPORT_MODULE) instead of being duplicated here.
 */
function rootModuleNames() {
    const file = path.resolve(__dirname, '../../fibjs/src/base/modules.cpp');

    if (!fs.existsSync(file))
        return null;

    const names = new Set();
    const text = fs.readFileSync(file, 'utf8');
    text.replace(/IMPORT_MODULE\(([A-Za-z0-9_]+)\)/g, (match, name) => (names.add(name), match));

    return names;
}

const ROOT_MODULE_NAMES = rootModuleNames();

/**
 * A copy of `def` whose `async` members take the *promise flavor*: the primary
 * form returns a Promise and there is no callback overload, while `MSync` and
 * `MAsync` keep their implementations. That is exactly what the runtime binds
 * on its promise variant), and
 * exactly what `generateDtsFunction`/`generateDtsMethod` emit for an IDL
 * `promise` member - so the variant reuses the whole declaration pipeline
 * instead of re-implementing it.
 */
function asPromiseFlavorDef(def, { comments } = {}) {
    const clone = Object.assign({}, def, {
        declare: Object.assign({}, def.declare, comments === undefined ? {} : { comments }),
    });

    clone.members = (def.members || []).map((mem) => {
        const overs = mem.overs
            ? mem.overs.map(ov => (ov.async ? Object.assign({}, ov, { async: 'promise' }) : ov))
            : null;

        if (mem.async)
            return Object.assign({}, mem, { async: 'promise' }, overs ? { overs } : {});

        return overs ? Object.assign({}, mem, { overs }) : mem;
    });

    return clone;
}

function serverAliasFixed(unitName) {
    switch (unitName) {
    case 'http':
        return [
            '    type HttpRequest = Class_HttpRequest;',
            '    type HttpResponse = Class_HttpResponse;',
            '    type HttpHeaders = Class_Headers;',
            '    type HttpRouteValue<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteValue<TReq>;',
            '    type HttpServerValue = FIBJS.HttpServerValue;',
            '    type HttpServerInput = FIBJS.HttpServerInput;',
        ];
    case 'http/promises':
        return [
            '    type HttpRouteValue<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteValue<TReq>;',
            '    type HttpServerValue = FIBJS.HttpServerValue;',
            '    type HttpServerInput = FIBJS.HttpServerInput;',
        ];
    case 'http2':
    case 'http2/promises':
        return [
            '    type HttpRouteValue<TReq extends Class_HttpRequest = Class_HttpRequest> = FIBJS.HttpRouteValue<TReq>;',
        ];
    case 'net':
    case 'net/promises':
        return [
            '    type TcpServerValue = FIBJS.TcpServerValue;',
            '    type TcpServerInput = FIBJS.TcpServerInput;',
        ];
    case 'tls':
    case 'tls/promises':
        return [
            '    type TlsServerValue = FIBJS.TlsServerValue;',
            '    type TlsServerInput = FIBJS.TlsServerInput;',
        ];
    default:
        return [];
    }
}

/** Re-export the named callbacks/maps accepted by a module from its d.ts unit. */
function appendModuleAliasMembers(declared, unitName) {
    const exportedCallbacks = Array.from(CALLBACK_MODULES.entries())
        .filter(([, modules]) => (modules || []).indexOf(unitName) >= 0)
        .map(([name]) => name);
    const exportedMaps = Array.from(MAP_MODULES.entries())
        .filter(([, modules]) => (modules || []).indexOf(unitName) >= 0)
        .map(([name]) => name);
    const fixed = serverAliasFixed(unitName);
    const exported = exportedCallbacks.concat(exportedMaps);

    if (!exported.length && !fixed.length)
        return declared;

    const members = exported
        .map(name => {
            const def = CALLBACK_DEFS.get(name) || NAMED_MAP_DEFS.get(name);
            const typeParams = (def && def.declare && def.declare.typeParams) || [];
            if (!typeParams.length)
                return `    type ${name} = FIBJS.${name};`;

            const classRef = (ref) => ref.indexOf('Class_') === 0 ? ref : normalizeClazzName(ref);
            const params = typeParams
                .map(param => {
                    let out = param.name;
                    if (param.base)
                        out += ' extends ' + classRef(param.base);
                    if (param.default)
                        out += ' = ' + classRef(param.default);
                    return out;
                })
                .join(', ');
            const args = typeParams.map(param => param.name).join(', ');
            return `    type ${name}<${params}> = FIBJS.${name}<${args}>;`;
        })
        .concat(fixed)
        .join('\n');
    const close = declared.lastIndexOf('}');
    return declared.slice(0, close)
        + '\n' + members + '\n'
        + declared.slice(close);
}

function buildPromiseModuleDeclare(def, processOptions) {
    const unitName = def.declare.name;
    const promiseUnitName = `${unitName}/promises`;
    const promiseDef = asPromiseFlavorDef(def, {
        comments: `The promise variant of the ${unitName} module: async members return a Promise as their primary form.`,
    });

    const dtsUnit = dom.create.module(promiseUnitName);
    const tripleSlashDirectiveMap = {};
    tripleSlashDirectiveMap['_fibjs.d.ts'] = dom.create.tripleSlashReferencePathDirective(`../_import/_fibjs.d.ts`);

    let declared = postProcessDtsUnitString(processDeclareModule(promiseDef, {
        ...processOptions,
        unitName: promiseUnitName,
        unitFlavor: 'promise',
    }, { dtsUnit, tripleSlashDirectiveMap }));

    declared = appendModuleAliasMembers(declared, promiseUnitName);

    // the module object carries the variant (ClassInfo::Attach sets `promises`,
    // SandBox registers it as `<name>/promises`); merge the property in
    return declared + `\ndeclare module "${unitName}" {\n    const promises: typeof import("${unitName}/promises");\n}\n`;
}

/**
 * The promise variant of a class: the instance type every promise-mode call
 * produces (`AsyncCallBack::post()` re-parents the result to
 * `GetAsyncPrototype()`), plus `Class_X.promises` - the object
 * `ClassInfo::Attach()` fills with the *static* members' promise primaries.
 */
function buildPromiseClassDeclare(def, processOptions) {
    const unitName = def.declare.name;
    const promiseDef = asPromiseFlavorDef(def, {
        comments: `The promise variant of the ${unitName} class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).`,
    });

    const dtsUnit = dom.create.class(promiseVariantName(unitName));
    const tripleSlashDirectiveMap = {};
    tripleSlashDirectiveMap['_fibjs.d.ts'] = dom.create.tripleSlashReferencePathDirective(`../_import/_fibjs.d.ts`);

    // `m_pclass` inherits the base's promise template (or the fiber one when the
    // base has no async member of its own)
    const baseName = def.declare.extend;
    const baseTypeName = !idl_model.isRootBaseName(baseName) && PROMISE_VARIANT_CLASSES.has(baseName)
        ? promiseVariantName(baseName)
        : null;

    let declared = postProcessDtsUnitString(processDeclareInterface(promiseDef, {
        ...processOptions,
        // R1's walk must see the promise-flavored base members
        defs: processOptions.promiseDefs || processOptions.defs,
        unitFlavor: 'promise',
        baseTypeName,
    }, { dtsUnit, tripleSlashDirectiveMap }));

    return declared + buildPromisesStaticsDeclare(def, processOptions);
}

/**
 * `Class_X.promises` is the object `ClassInfo::Attach()` builds next to the
 * class object: it carries the *static* members with the async ones
 * promise-primary (an object, not a constructor - `new net.Socket.promises()`
 * throws, and a class without static members gets an empty object).
 */
function buildPromisesStaticsDeclare(def, {
    unitName,
    allInterfacesNames,
    allModuleNames,
}) {
    const statics = (def.members || []).filter(mem => mem.static);
    const className = normalizeClazzName(unitName);

    if (!statics.length)
        return `\ndeclare namespace ${className} {\n    const promises: FIBJS.GeneralObject;\n}\n`;

    const tripleSlashDirectiveMap = {};
    const addRefToTripleSlashDirectivesHost = getAddRefToTripleSlashDirectivesHost(
        tripleSlashDirectiveMap, { allInterfacesNames, allModuleNames, selfName: unitName }
    );
    const properties = [];
    // One property per name: the object cannot declare an overloaded property,
    // and the last declared overload is the runtime one (the narrowed
    // overloads only refine the call typing of the class member).
    const methodSlots = new Map();

    statics.forEach(mem => {
        const mapParamOptions = (memParam) => ({
            param: memParam, dtsUnitName: unitName, paramHostName: mem.name,
            allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
        });
        const mapMemberTypeOptions = (flavor) => ({
            memberInfo: mem, dtsUnitName: unitName, memberHostName: unitName,
            allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
            instanceFlavor: flavor,
        });

        if (mem.memType === 'method') {
            // the class object binds the statics of the *promise* prototype's
            // flavor, i.e. the async ones promise-primary
            const flavor = mem.async ? 'promise' : 'fiber';
            const overloads = (mem.overs && mem.overs.length > 1) ? mem.overs : [mem];

            overloads.forEach(over => {
                const { params } = buildDtsMethodParams(over, mapParamOptions);
                let retType = mapMemMethodReturnTypeToDtsType(over.type || mem.type, mapMemberTypeOptions(flavor));

                if (over.async) {
                    const promiseType = dom.create.namedTypeReference('Promise');
                    promiseType.typeArguments = [retType];
                    retType = promiseType;
                }

                const fnType = dom.create.functionType(params, retType);
                const prop = dom.create.property(over.name, fnType, dom.DeclarationFlags.ReadOnly);
                if (methodSlots.has(over.name))
                    properties[methodSlots.get(over.name)] = prop;
                else {
                    methodSlots.set(over.name, properties.length);
                    properties.push(prop);
                }
            });
            return;
        }

        if (mem.memType === 'prop' || mem.memType === 'const') {
            const type = mem.memType === 'const'
                ? mapMemConstType(mem, 'interface', unitName)
                : mapMemPropertyTypeToDtsType(mem.type, mapMemberTypeOptions('fiber'));
            properties.push(dom.create.property(mem.name, type, dom.DeclarationFlags.ReadOnly));
        }
    });

    const ns = dom.create.namespace(className);
    ns.members.push(dom.create.const('promises', dom.create.objectType(properties), dom.DeclarationFlags.ReadOnly));

    return '\n' + postProcessDtsUnitString(dom.emit(ns, {
        tripleSlashDirectives: Object.values(tripleSlashDirectiveMap),
    }));
}

/**
 * The literal type of an IDL const member (`const OPEN = 1;` -> `1`).
 */
function mapMemConstType(mem, unitCategory, unitName) {
    if (mem.default && mem.default.value) {
        const value = mem.default.value;

        if (value === 'true' || value === 'false')
            return dom.create.namedTypeReference(value);

        if (value.startsWith('"') && value.endsWith('"'))
            return dom.type.stringLiteral(value.replace(/^"|"$/g, ''));

        return dom.type.numberLiteral(value);
    }

    throw new Error(`unsupported const-memType member '${mem.name}' on ${unitCategory} '${unitName}'`);
}

/**
 * @param {import('./ir').IIDLDefinition} def
 * @param {*} configuration
 * @param {{
 *  dtsUnit: dom.ClassDeclaration
 *  tripleSlashDirectiveMap: Record<string, string>
 * }} retValue
 */
function processDeclareInterface(def, {
    unitName,
    unitCategory,
    ismodule,
    defs,
    allInterfacesNames,
    allModuleNames,
    // the flavor this unit's own members return (`'promise'` for the promise
    // variant declaration)
    unitFlavor = 'fiber',
    // the promise variant is derived from the fiber declaration; its inherited
    // overloads are re-materialized from the promise-flavored base chain (the
    // `defs` the caller passes for a promise variant is that copy)
    // override of the fiber base type name (the promise variant extends the
    // base's promise variant); the triple-slash reference stays the base file,
    // which declares both flavors
    baseTypeName = null,
}, {
    dtsUnit,
    tripleSlashDirectiveMap,
}) {
    // member names synthesized by this generator (not declared by the IDL);
    // their inherited overloads are materialized after the member loop (R1)
    const synthesizedMemberNames = [];
    // the call signatures of the `operator(...)` member (see
    // CALL_OPERATOR_NAME): emitted through a merged interface next to the
    // class, since a class declaration cannot carry them
    const callSignatures = [];
    const declaredMethodNames = new Set(
        def.members
            .filter(mem => mem.memType === 'method')
            .map(mem => mem.name)
    );
    // (R1) names whose inherited overloads must be re-emitted after the member
    // loop: the members this generator synthesizes, plus every instance method
    // that re-declares a name its base chain also declares. idlc emits
    // `using <Base>_base::<name>;` for exactly those (gen_code.js,
    // gen_cls_using_declarations), so the runtime still dispatches the
    // inherited overloads - and the derived `append` that only accepts a Blob
    // is a narrowing override of `HttpCollection#append(Object|Array|...)`
    // (TS2416) unless the inherited signatures are materialized.
    const shadowedMemberNames = def.declare.extend
        ? declaredMethodNamesOfChain(def, defs)
            .filter(name => declaredMethodNames.has(name))
        : [];

    // Names whose overload set declares its own callback form
    // (`connect(port, host, listener)`): the synthesized trailing-callback
    // twins of the other overloads would shadow it, see
    // overloadsDeclareCallback().
    const declaredCallbackNames = new Set(
        def.members
            .filter(mem => mem.memType === 'method' && overloadsDeclareCallback(mem))
            .map(mem => (mem.static ? 'static:' : '') + mem.name)
    );

    if (def.declare.extend) {
        const refType = def.declare.extend;
        dtsUnit.baseType = dom.create.namedTypeReference(baseTypeName || normalizeClazzName(refType))
        tripleSlashDirectiveMap[refType] = dom.create.tripleSlashReferencePathDirective(`../interface/${refType}.d.ts`)
    }

    const addRefToTripleSlashDirectivesHost = getAddRefToTripleSlashDirectivesHost(tripleSlashDirectiveMap, { allInterfacesNames, allModuleNames, selfName: unitName });

    const mergedOverloads = mergedBufferStringOverloads(def.members);

    def.members.forEach(mem => {
        if (!ismodule && isSymbolMember(mem)) {
            switch (String(mem.type).replace(/<.*>$/, '')) {
                case 'Iterator': {
                    const symbolInfo = generalTypeMap(mem.type, { allInterfacesNames, allModuleNames, useRefInstance: true });
                    (symbolInfo.auxRefs || []).forEach(aux => {
                        addRefToTripleSlashDirectivesHost(aux.refType, {
                            refHostName: unitName,
                            refName: mem.name,
                            refType: aux.name,
                        })
                    });
                    dtsUnit.members.push(
                        dom.create.method(
                            `[Symbol.${mem.name}]`,
                            [],
                            symbolInfo.type
                        )
                    )
                    return;
                }
                default: {
                    throw new Error(`unsupported symbom member '${mem.type}' (with name '${mem.name}') on ${unitCategory} '${unitName}'`)
                }
            }
        }

        if (isCallOperatorMember(mem)) {
            // the instances are callable; the signature travels through the
            // merged interface emitted next to the class (see the tail of this
            // function)
            if (mem.static)
                throw new Error(`the static call operator of '${unitName}' is only supported on modules (see processDeclareModule)`);

            const overloads = (mem.overs && mem.overs.length > 1) ? mem.overs : [mem];

            overloads.forEach(over => {
                const { params } = buildDtsMethodParams(over, getMapParamOptions);
                const signature = dom.create.callSignature(
                    callSignatureParameters(params),
                    mapMemMethodReturnTypeToDtsType(over.type || mem.type, getMapMemberTypeOptions())
                );

                signature.jsDocComment = convertIDLCommentToJSDocComment(over.comments || '');
                callSignatures.push(signature);
            });

            return;
        }

        const isInterfaceConstructor = mem.memType === 'method'
            && idl_model.memberKindOf(mem, def.declare) === 'constructor';
        let memFlags = 0;
        if (mem.static) {
            memFlags |= dom.DeclarationFlags.Static
        }

        if (mem.readonly) {
            memFlags |= dom.DeclarationFlags.ReadOnly
        }

        function getMapParamOptions(memParam) {
            return {
                param: memParam, dtsUnitName: unitName,
                paramHostName: mem.name, allInterfacesNames, allModuleNames,
                addRefToTripleSlashDirectivesHost: addRefToTripleSlashDirectivesHost,
            }
        }

        function getMapMemberTypeOptions(flavor = unitFlavor) {
            return {
                memberInfo: mem, dtsUnitName: unitName,
                memberHostName: unitName, allInterfacesNames, allModuleNames,
                addRefToTripleSlashDirectivesHost: addRefToTripleSlashDirectivesHost,
                instanceFlavor: flavor,
            }
        }

        // per-variant return type of this member: the primary/callback/`Sync`
        // forms return fiber instances, the `Async` alias promise instances
        let currentReturnMember = mem;
        function mapMemberReturnType(flavor) {
            return mapMemMethodReturnTypeToDtsType(currentReturnMember.type || mem.type, getMapMemberTypeOptions(flavor));
        }

        /**
         * @typedef {import('dts-dom').ClassDeclaration} IDTSUnit
         * @type {IDTSUnit['members'][number]}
         */
        let dtsUnitMember;
        let memberIsOver = false;
        const suppressCallbackTwins = declaredCallbackNames.has((mem.static ? 'static:' : '') + mem.name);

        switch (mem.memType) {
            case 'prop': {
                const propertyType = mapMemPropertyTypeToDtsType(mem.type, getMapMemberTypeOptions());
                // A writable nullable property reads as the union and writes
                // only the value: emit an accessor pair (dts-dom has no
                // accessor node, see registerAccessorProperty).
                const accessor = accessorPlaceholderFor(
                    mem, (type) => mapMemPropertyTypeToDtsType(type, getMapMemberTypeOptions()));
                dtsUnit.members.push(dtsUnitMember = dom.create.property(
                    accessor || mem.name,
                    accessor ? dom.type.any : propertyType,
                    memFlags
                ))
                break
            }
            case 'method': {
                const withOptionalParam = false;
                let withRestArgs = false;
                function getMethodParam(paramsHost) {
                    const built = buildDtsMethodParams(paramsHost, getMapParamOptions, { requiredThrough: narrowedThrough(paramsHost) });
                    withRestArgs = built.withRestArgs;
                    return built.params;
                }

                function getMergedMethodParams({ short, long, pos }) {
                    const built = buildDtsMethodParams(long, getMapParamOptions, {
                        typeOverride: (i, memParam) => {
                            if (i !== pos)
                                return null;

                            const shortInfo = mapParamTypeToDtsType(short.params[i].type, getMapParamOptions(short.params[i]));
                            const longInfo = mapParamTypeToDtsType(memParam.type, getMapParamOptions(memParam));
                            return dom.create.union([shortInfo.type, longInfo.type]);
                        },
                    });
                    withRestArgs = built.withRestArgs;
                    return built.params;
                }

                if (isInterfaceConstructor) {
                    const params = getMethodParam(mem);
                    const mapParams = serverMapOverloadParams(params);
                    if (mapParams)
                        dtsUnit.members.push(dom.create.constructor(mapParams, memFlags));
                    dtsUnit.members.push(dtsUnitMember = dom.create.constructor(params, memFlags))
                } else {
                    if (mem.overs && mem.overs.length > 1) {
                        memberIsOver = true;
                        mem.overs.forEach(over => {
                            currentReturnMember = over;
                            const overParams = getMethodParam(over);
                            const generated = generateDtsMethod(
                                over,
                                overParams,
                                mapMemMethodReturnTypeToDtsType(over.type, getMapMemberTypeOptions()),
                                {
                                    memFlags,
                                    withOptionalParam,
                                    withRestArgs,
                                    hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                                    mapReturnType: mapMemberReturnType,
                                    suppressCallbackTwins,
                                }
                            )
                            const { syncMethod, asyncMethods, syncVariant, asyncVariant } = generated;

                        const mapNarrowType = (type, isarray) => mapMemMethodReturnTypeToDtsType(type, Object.assign({}, getMapMemberTypeOptions(), {
                            memberInfo: Object.assign({}, over, { isarray: isarray, callback: undefined }),
                        }));
                        const noArgOverloads = createNoArgOverloads(def, over, overParams, {
                            funcFlags: memFlags,
                            mapType: mapNarrowType,
                            memberKind: 'method',
                            hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                        });
                        if (noArgOverloads.length) {
                            dtsUnit.members.push(...noArgOverloads);
                        }

                        syncMethod.jsDocComment = convertIDLCommentToJSDocComment(over.comments)
                            dtsUnit.members.push(syncMethod);

                            if (asyncMethods) {
                                dtsUnit.members.push(...asyncMethods);
                            }
                            
                            if (syncVariant) {
                                syncVariant.jsDocComment = convertIDLCommentToJSDocComment(over.comments);
                                dtsUnit.members.push(syncVariant);
                            }
                            
                            if (asyncVariant) {
                                asyncVariant.jsDocComment = convertIDLCommentToJSDocComment(over.comments);
                                dtsUnit.members.push(asyncVariant);
                            }
                        });
                    } else {
                        const memParams = getMethodParam(mem);
                        const generated = generateDtsMethod(
                            mem, memParams, mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                            {
                                memFlags,
                                withOptionalParam,
                                withRestArgs,
                                hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                                mapReturnType: mapMemberReturnType,
                                suppressCallbackTwins,
                            }
                        )
                        const { syncMethod, asyncMethods, syncVariant, asyncVariant } = generated;

                        const mapNarrowType = (type, isarray) => mapMemMethodReturnTypeToDtsType(type, Object.assign({}, getMapMemberTypeOptions(), {
                            memberInfo: Object.assign({}, mem, { isarray: isarray, callback: undefined }),
                        }));
                        const noArgOverloads = createNoArgOverloads(def, mem, memParams, {
                            funcFlags: memFlags,
                            mapType: mapNarrowType,
                            memberKind: 'method',
                            hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                        });
                        if (noArgOverloads.length) {
                            dtsUnit.members.push(...noArgOverloads);
                        }

                        dtsUnitMember = syncMethod;
                        dtsUnit.members.push(syncMethod);
                        dtsUnitMember.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '')

                        if (asyncMethods) {
                            dtsUnit.members.push(...asyncMethods)
                        }
                        
                        if (syncVariant) {
                            syncVariant.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
                            dtsUnit.members.push(syncVariant);
                        }
                        
                        if (asyncVariant) {
                            asyncVariant.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
                            dtsUnit.members.push(asyncVariant);
                        }

                        const merged = mergedOverloads.get(mem);
                        if (merged) {
                            // the Buffer/String pair accepts either form at runtime; add the union signature
                            const {
                                syncMethod: mergedMethod,
                                asyncMethods: mergedAsyncMethods,
                                syncVariant: mergedSyncVariant,
                                asyncVariant: mergedAsyncVariant
                            } = generateDtsMethod(
                                merged.long, getMergedMethodParams(merged), mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                                {
                                    memFlags,
                                    withOptionalParam,
                                    withRestArgs,
                                    hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                                    mapReturnType: mapMemberReturnType,
                                }
                            );

                            dtsUnit.members.push(mergedMethod);

                            if (mergedAsyncMethods) {
                                dtsUnit.members.push(...mergedAsyncMethods);
                            }

                            if (mergedSyncVariant) {
                                dtsUnit.members.push(mergedSyncVariant);
                            }

                            if (mergedAsyncVariant) {
                                dtsUnit.members.push(mergedAsyncVariant);
                            }
                        }
                    }
                }
                break
            }
            case 'object': {
                // a static class reference is the constructor of that class
                // (`WebSocket.Message`, `EventEmitter.EventEmitter`), not an
                // instance: `typeof Class_X` is what `new` and `instanceof`
                // accept, matching the module aliases
                dtsUnit.members.push(dtsUnitMember = dom.create.property(
                    mem.name,
                    mapMemPropertyTypeToDtsType(mem.type, Object.assign(getMapMemberTypeOptions(), { useRefInstance: false })),
                    dom.DeclarationFlags.Static | memFlags
                ))
                break
            }
            case 'operator': {
                // `Type operator[]` / `Type operator[String]` is the indexed
                // accessor (`list[0]`, `map['name']`). dts-dom's class printer
                // drops index-signature members, so emit a sentinel property
                // and let postProcessDtsUnitString() rewrite it.
                dtsUnit.members.push(dtsUnitMember = dom.create.property(
                    INDEX_SIGNATURE_PLACEHOLDER + (mem.index ? 'string' : 'number') + '__',
                    mapMemPropertyTypeToDtsType(mem.type, getMapMemberTypeOptions())
                ));
                break
            };
            case 'event': {
                // `event message(Buffer data)` maps to the event listener
                // signature: every listener-pair method the class chain
                // provides (on/once/off/addListener/...) gets an overload
                // narrowed by the event name, the declared params being the
                // listener arguments. The runtime accessor `on<name>` is
                // emitted as well. The inherited forms of these names are
                // materialized after the member loop (R1).
                let eventDocHost;

                idl_model.listenerMethodNames().forEach((name) => {
                    const declaration = resolveListenerMethodDeclaration(def, defs, name);
                    if (!declaration)
                        return;

                    const member = createEventRegistrationMember(name, mem, {
                        memFlags, unitName, allInterfacesNames, allModuleNames,
                        addRefToTripleSlashDirectivesHost,
                    }, declaration);

                    dtsUnit.members.push(member);
                    if (!eventDocHost)
                        eventDocHost = member;

                    if (!synthesizedMemberNames.includes(name))
                        synthesizedMemberNames.push(name);
                });

                const accessor = createEventAccessorMember(mem, {
                    memFlags, unitName, allInterfacesNames, allModuleNames,
                    addRefToTripleSlashDirectivesHost,
                });
                dtsUnit.members.push(accessor);

                // the event comment documents the accessor when the class chain
                // provides no listener-pair method to hang it on
                dtsUnitMember = eventDocHost || accessor;
                break
            };
            case 'const': {
                // a class constant is a static readonly member of the class
                // (`WebSocket.OPEN`, `Message.TEXT`, ...): dts-dom's const
                // declaration is a top-level binding, not a class member.
                dtsUnit.members.push(dtsUnitMember = dom.create.property(
                    mem.name,
                    mapMemConstType(mem, unitCategory, unitName),
                    memFlags | dom.DeclarationFlags.Static | dom.DeclarationFlags.ReadOnly
                ))
                break
            }
        }

        if (dtsUnitMember) {
            dtsUnitMember.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
        } else if (!memberIsOver) {
            throw new Error(`generating dtsUnitMember failed! unsupported member '${mem.name}' (with memType '${mem.memType}') on ${unitCategory} '${unitName}'`)
        }

    });

    // R1: the synthesized members above hide the inherited overloads of the
    // same name in TypeScript; re-emit them so the call surface of the runtime
    // (base prototypes stay on the prototype chain) is preserved. The promise
    // variant does the same walk over the promise-flavored base chain, so the
    // signatures it re-emits are promise-shaped.
    synthesizedMemberNames.concat(shadowedMemberNames).forEach(name => materializeInheritedOverloads(def, name, {
        defs,
        dtsUnit,
        memFlags: 0,
        declaredMethodNames,
        addRefToTripleSlashDirectivesHost,
        allInterfacesNames,
        allModuleNames,
        unitName,
        unitFlavor,
        ownOverloads: def.members
            .filter(mem => mem.memType === 'method' && !mem.static && mem.name === name)
            .reduce((all, mem) => all.concat((mem.overs && mem.overs.length > 1) ? mem.overs : [mem]), []),
    }));

    dtsUnit.jsDocComment = convertIDLCommentToJSDocComment(def.declare.comments || '');

    // d.ts-only shapes (Node-compatible base-class surface); see
    // dts_node_shapes.js. The runtime and the IDL keep their own members.
    applyClassDtsShape(unitName, dtsUnit, unitFlavor, tripleSlashDirectiveMap);

    // console.notice(`:--- try to emit dts for ${unitCategory}: ${unitName} ---->`)
    let declared = dom.emit(dtsUnit, {
        tripleSlashDirectives: Object.values(tripleSlashDirectiveMap),
    });

    if (callSignatures.length) {
        // the call signature merges into the instance type through a sibling
        // interface - a class declaration cannot hold one (TS1068). The name
        // tracks the emitted class, so the promise variant gets its own.
        const merged = dom.create.interface(dtsUnit.name);
        callSignatures.forEach(signature => merged.members.push(signature));
        declared += '\n' + dom.emit(merged);
    }

    return declared;
}

/**
 * @param {import('./ir').IIDLDefinition} def
 * @param {*} configuration
 * @param {*} retValue
 */
function processDeclareModule(def, {
    unitName,
    unitCategory,
    defs,
    allInterfacesNames,
    allModuleNames,
    // the flavor this unit's own members return (`'promise'` for the
    // `<name>/promises` variant module)
    unitFlavor = 'fiber',
}, {
    dtsUnit,
    tripleSlashDirectiveMap,
}) {
    const declaredMethodNames = new Set(
        def.members
            .filter(mem => mem.memType === 'method')
            .map(mem => mem.name)
    );

    const addRefToTripleSlashDirectivesHost = getAddRefToTripleSlashDirectivesHost(tripleSlashDirectiveMap, { allInterfacesNames, allModuleNames, selfName: unitName });

    const mergedOverloads = mergedBufferStringOverloads(def.members);

    // Names whose overload set declares its own callback form
    // (`connect(port, host, listener)`): the synthesized trailing-callback
    // twins of the other overloads would shadow it, see
    // overloadsDeclareCallback().
    const declaredCallbackNames = new Set(
        def.members
            .filter(mem => mem.memType === 'method' && overloadsDeclareCallback(mem))
            .map(mem => (mem.static ? 'static:' : '') + mem.name)
    );

    // `operator(...)`: the module object itself is callable. The overloads are
    // emitted as functions named after the module, everything else gathers
    // into a namespace and `export = <module>` publishes the merged entity
    // (the shape @types/node gives `node:test`). This is also what makes the
    // module aliases (`const it: typeof import('test')`) callable.
    const callFunctions = [];

    if (def.members.some(isCallOperatorMember) && !/^[A-Za-z_$][\w$]*$/.test(unitName))
        throw new Error(`the call operator of module '${unitName}' needs a valid identifier to merge the function with (rename the module or drop the operator(...) declaration)`);

    def.members.forEach(mem => {
        let memFlags = 0;
        if (mem.static) {
            memFlags |= dom.DeclarationFlags.Static
        }

        if (mem.readonly) {
            memFlags |= dom.DeclarationFlags.ReadOnly
        }

        function getMapParamOptions(memParam) {
            return {
                param: memParam, dtsUnitName: unitName,
                paramHostName: mem.name, allInterfacesNames, allModuleNames,
                addRefToTripleSlashDirectivesHost: addRefToTripleSlashDirectivesHost,
            }
        }

        function getMapMemberTypeOptions(useRefInstance = true, flavor = unitFlavor) {
            return {
                memberInfo: mem, dtsUnitName: unitName,
                memberHostName: unitName, allInterfacesNames, allModuleNames,
                addRefToTripleSlashDirectivesHost: addRefToTripleSlashDirectivesHost,
                useRefInstance,
                instanceFlavor: flavor,
            }
        }

        // per-variant return type of this member (see processDeclareInterface)
        function mapMemberReturnType(flavor) {
            return mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions(true, flavor));
        }

        /**
         * @typedef {import('dts-dom').ModuleDeclaration} IDTSUnit
         * @type {IDTSUnit['members'][number]}
         */
        let dtsUnitMember;
        let memberIsOver = false;
        const suppressCallbackTwins = declaredCallbackNames.has((mem.static ? 'static:' : '') + mem.name);

        if (isCallOperatorMember(mem)) {
            // the call overloads become functions named after the module (see
            // the callFunctions comment above)
            if (!mem.static)
                throw new Error(`the call operator of module '${unitName}' must be static`);

            const overloads = (mem.overs && mem.overs.length > 1) ? mem.overs : [mem];

            overloads.forEach(over => {
                const { params, withRestArgs } = buildDtsMethodParams(over, getMapParamOptions, { requiredThrough: narrowedThrough(over) });
                const { syncFunc, asyncFuncs, syncVariant, asyncVariant } = generateDtsFunction(
                    Object.assign({}, over, { name: unitName }),
                    params,
                    mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                    {
                        withRestArgs,
                        hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                        mapReturnType: mapMemberReturnType,
                    }
                );

                syncFunc.jsDocComment = convertIDLCommentToJSDocComment(over.comments || '');
                callFunctions.push(syncFunc);

                asyncFuncs.concat([syncVariant, asyncVariant])
                    .filter(Boolean)
                    .forEach(member => callFunctions.push(member));
            });

            return;
        }

        switch (mem.memType) {
            case 'prop': {
                let propType;
                if (unitName === 'global' && (mem.name === 'global' || mem.name === 'globalThis')) {
                    // The module scope declares its own `globalThis` const, so
                    // spelling `typeof globalThis` inside the namespace would
                    // resolve to that const and trip TS2502. The common
                    // declaration carries the global object type as
                    // FIBJS.GlobalObject instead; the global-scope aliases in
                    // globals.d.ts keep the direct `typeof globalThis` form.
                    propType = dom.create.namedTypeReference('FIBJS.GlobalObject');
                } else if (unitName === 'global' && mem.name === 'Response') {
                    propType = dom.create.typeof(dom.create.namedTypeReference(promiseVariantName(mem.type)));
                } else {
                    propType = mapMemPropertyTypeToDtsType(mem.type, getMapMemberTypeOptions());
                }
                dtsUnitMember = mem.readonly ? dom.create.const(
                    mem.name,
                    propType,
                    dom.DeclarationFlags.Static | memFlags
                ) : dom.create.variable(
                    mem.name,
                    propType,
                )

                dtsUnit.members.push(dtsUnitMember)
                break
            }
            case 'method': {
                let withOptionalParam = false;
                let withRestArgs = false;
                function getFunctionParams(paramsHost) {
                    let currentWithOptionalParam = false;
                    const requiredThrough = narrowedThrough(paramsHost);
                    return (paramsHost.params || []).map((param, i) => {
                        const paramDomInfo = mapParamTypeToDtsType(param.type, getMapParamOptions(param));
                        withRestArgs = !!paramDomInfo.isRestArgs;

                        let paramFlag = withRestArgs ? dom.ParameterFlags.Rest : dom.ParameterFlags.None;

                        // Check if this specific parameter has a default value
                        const hasDefault = hasDefaultValue(param);
                        if (!paramDomInfo.isRestArgs && i > requiredThrough && (currentWithOptionalParam || hasDefault)) {
                            currentWithOptionalParam = true;
                            paramFlag |= dom.ParameterFlags.Optional;
                        }

                        return dom.create.parameter(
                            param.name,
                            paramDomInfo.type,
                            paramFlag
                        )
                    });
                }

                function getMergedFunctionParams({ short, long, pos }) {
                    let currentWithOptionalParam = false;
                    return long.params.map((param, i) => {
                        let paramDomInfo;
                        if (i === pos) {
                            const shortInfo = mapParamTypeToDtsType(short.params[i].type, getMapParamOptions(short.params[i]));
                            const longInfo = mapParamTypeToDtsType(param.type, getMapParamOptions(param));
                            paramDomInfo = { type: dom.create.union([shortInfo.type, longInfo.type]) };
                        } else {
                            paramDomInfo = mapParamTypeToDtsType(param.type, getMapParamOptions(param));
                        }

                        withRestArgs = !!paramDomInfo.isRestArgs;

                        let paramFlag = withRestArgs ? dom.ParameterFlags.Rest : dom.ParameterFlags.None;

                        const hasDefault = hasDefaultValue(param);
                        if (!paramDomInfo.isRestArgs && (currentWithOptionalParam || hasDefault)) {
                            currentWithOptionalParam = true;
                            paramFlag |= dom.ParameterFlags.Optional;
                        }

                        return dom.create.parameter(
                            param.name,
                            paramDomInfo.type,
                            paramFlag
                        )
                    });
                }

                if (mem.overs && mem.overs.length > 1) {
                    memberIsOver = true;
                    mem.overs.forEach(over => {
                        const overParams = getFunctionParams(over);
                        const generated = generateDtsFunction(
                            over,
                            overParams,
                            mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                            {
                                funcFlags: memFlags,
                                withOptionalParam,
                                withRestArgs,
                                hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                                mapReturnType: mapMemberReturnType,
                                suppressCallbackTwins,
                                callbackReturnType: (unitName === 'child_process' && over.name === 'run')
                                    ? dom.create.namedTypeReference('Class_ChildProcess') : null,
                            }
                        )
                        const { syncFunc, asyncFuncs, syncVariant, asyncVariant } = generated;

                        const mapNarrowType = (type, isarray) => mapMemMethodReturnTypeToDtsType(type, Object.assign({}, getMapMemberTypeOptions(true), {
                            memberInfo: Object.assign({}, over, { isarray: isarray, callback: undefined }),
                        }));
                        const noArgOverloads = createNoArgOverloads(def, over, overParams, {
                            funcFlags: memFlags,
                            mapType: mapNarrowType,
                            hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                        });
                        if (noArgOverloads.length) {
                            dtsUnit.members.push(...noArgOverloads);
                        }

                        syncFunc.jsDocComment = convertIDLCommentToJSDocComment(over.comments)
                        const mapParams = serverMapOverloadParams(overParams);
                        if (mapParams) {
                            const mapFunc = dom.create.function(over.name, mapParams, syncFunc.returnType);
                            mapFunc.jsDocComment = convertIDLCommentToJSDocComment(over.comments);
                            dtsUnit.members.push(mapFunc);
                        }
                        dtsUnit.members.push(syncFunc);

                        if (asyncFuncs) {
                            dtsUnit.members.push(...asyncFuncs);
                        }
                        
                        if (syncVariant) {
                            syncVariant.jsDocComment = convertIDLCommentToJSDocComment(over.comments);
                            dtsUnit.members.push(syncVariant);
                        }
                        
                        if (asyncVariant) {
                            asyncVariant.jsDocComment = convertIDLCommentToJSDocComment(over.comments);
                            dtsUnit.members.push(asyncVariant);
                        }
                    });
                } else {
                    const memParams = getFunctionParams(mem);
                    const generated = generateDtsFunction(
                        mem,
                        memParams, mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                        {
                            withOptionalParam,
                            withRestArgs,
                            hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                            mapReturnType: mapMemberReturnType,
                            suppressCallbackTwins,
                            callbackReturnType: (unitName === 'child_process' && mem.name === 'run')
                                ? dom.create.namedTypeReference('Class_ChildProcess') : null,
                        }
                    );
                    const { asyncFuncs, syncFunc, syncVariant, asyncVariant } = generated;

                    const mapNarrowType = (type, isarray) => mapMemMethodReturnTypeToDtsType(type, Object.assign({}, getMapMemberTypeOptions(true), {
                        memberInfo: Object.assign({}, mem, { isarray: isarray, callback: undefined }),
                    }));
                    const noArgOverloads = createNoArgOverloads(def, mem, memParams, {
                        funcFlags: memFlags,
                        mapType: mapNarrowType,
                        hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                    });
                    if (noArgOverloads.length) {
                        dtsUnit.members.push(...noArgOverloads);
                    }

                    const mapParams = serverMapOverloadParams(memParams);
                    if (mapParams) {
                        const mapFunc = dom.create.function(mem.name, mapParams, syncFunc.returnType);
                        mapFunc.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
                        dtsUnit.members.push(mapFunc);
                    }

                    dtsUnit.members.push(dtsUnitMember = syncFunc);

                    if (asyncFuncs) {
                        dtsUnit.members.push(...asyncFuncs);
                    }
                    
                    if (syncVariant) {
                        syncVariant.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
                        dtsUnit.members.push(syncVariant);
                    }
                    
                    if (asyncVariant) {
                        asyncVariant.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
                        dtsUnit.members.push(asyncVariant);
                    }

                    const merged = mergedOverloads.get(mem);
                    if (merged) {
                        // the Buffer/String pair accepts either form at runtime; add the union signature
                        const {
                            syncFunc: mergedFunc,
                            asyncFuncs: mergedAsyncFuncs,
                            syncVariant: mergedSyncVariant,
                            asyncVariant: mergedAsyncVariant
                        } = generateDtsFunction(
                            merged.long, getMergedFunctionParams(merged), mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                            {
                                funcFlags: memFlags,
                                withOptionalParam,
                                withRestArgs,
                                hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                                mapReturnType: mapMemberReturnType,
                            }
                        );

                        dtsUnit.members.push(mergedFunc);

                        if (mergedAsyncFuncs) {
                            dtsUnit.members.push(...mergedAsyncFuncs);
                        }

                        if (mergedSyncVariant) {
                            dtsUnit.members.push(mergedSyncVariant);
                        }

                        if (mergedAsyncVariant) {
                            dtsUnit.members.push(mergedAsyncVariant);
                        }
                    }
                }

                break
            }
            case 'object': {
                const isGlobalUnit = unitName === 'global';
                const isGlobalObject = isGlobalUnit && (mem.name === 'global' || mem.name === 'globalThis');
                const isGlobalResponse = isGlobalUnit && mem.name === 'Response';
                let objectType;
                let aliasFlavor = unitFlavor;

                if (isGlobalObject) {
                    objectType = dom.create.typeof(dom.create.namedTypeReference('globalThis'));
                } else if (isGlobalResponse) {
                    objectType = dom.create.typeof(dom.create.namedTypeReference(promiseVariantName(mem.type)));
                    aliasFlavor = 'promise';
                } else {
                    objectType = mapMemPropertyTypeToDtsType(mem.type, getMapMemberTypeOptions(false));
                }

                dtsUnit.members.push(dtsUnitMember = dom.create.const(
                    mem.name,
                    objectType,
                    dom.DeclarationFlags.Static | memFlags
                ));

                // `static Server = HttpServer` is a value *and* a type in the
                // code it exists for: Node's `let s: http.Server` (and
                // `import type { AddressInfo }`) is how the Node-flavoured
                // aliases are consumed. A `const X: typeof Class_Y` is only a
                // value, so the module would answer TS2749 for the type
                // position. Emit the type
                // twin next to it; every alias in the corpus is checked to be
                // free of a same-named `type`/`interface` before landing here.
                if (mem.type && allInterfacesNames.has(mem.type)) {
                    const alias = dom.create.alias(
                        mem.name,
                        classInstanceTypeRef(mem.type, aliasFlavor)
                    );

                    applyModuleAliasDtsShape(unitName, mem.name, alias);
                    dtsUnit.members.push(alias);
                }
                break
            }
            case 'const': {
                dtsUnit.members.push(dtsUnitMember = dom.create.const(
                    mem.name,
                    (() => {
                        if (mem.default && mem.default.value) {
                            const value = mem.default.value;
                            // Infer type from value
                            if (value === 'true' || value === 'false') {
                                return dom.create.namedTypeReference(value);
                            } else if (value.startsWith('"') && value.endsWith('"')) {
                                const strValue = value.replace(/^"|"$/g, '');
                                return dom.type.stringLiteral(strValue);
                            } else {
                                return dom.type.numberLiteral(value);
                            }
                        }

                        throw new Error(`unsupported const-memType member '${mem.name}' on ${unitCategory} '${unitName}'`)
                    })(),
                    memFlags | dom.DeclarationFlags.Export
                ))
                break
            }
        }

        if (dtsUnitMember) {
            dtsUnitMember.jsDocComment = convertIDLCommentToJSDocComment(mem.comments || '');
        } else if (!memberIsOver) {
            throw new Error(`generating dtsUnitMember failed! unsupported member '${mem.name}' (with memType '${mem.memType}') on ${unitCategory} '${unitName}'`)
        }
    });

    materializeModuleBase(def, {
        defs, dtsUnit, unitName, unitFlavor, declaredMethodNames,
        allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
    });

    applyModuleFunctionDtsShape(unitName, dtsUnit, tripleSlashDirectiveMap);

    if (callFunctions.length) {
        // function + namespace + `export =`: what the call overloads merge
        // with. The namespace takes the rest of the module surface (the
        // materialized base members included).
        const ns = dom.create.namespace(unitName);
        ns.members = dtsUnit.members;
        dtsUnit.members = callFunctions.concat([ns, dom.create.exportEquals(unitName)]);
    }

    dtsUnit.jsDocComment = convertIDLCommentToJSDocComment(def.declare.comments || '');

    // console.notice(`:--- try to emit dts for ${unitCategory}: ${unitName} ---->`)
    return dom.emit(dtsUnit, {
        // rootFlags: dom.ContextFlags.Module,
        tripleSlashDirectives: Object.values(tripleSlashDirectiveMap),
    });
}

/**
 * A module can extend a class at runtime - `module process : EventEmitter` in
 * idl/process.idl, which is how the runtime object carries `on`/`once`/`off`/
 * `emit` and the rest of the event surface. A d.ts namespace cannot inherit, so
 * the inherited members are copied in as module-level declarations instead
 * (the checker has no way to spell `declare module "process" extends
 * Class_EventEmitter`).
 *
 * The walk goes from the nearest base outward, like the class path's R1
 * materialization, and the members a module declares itself always win (they
 * were emitted first and `hasDeclaredMemberName` keeps the aliases out).
 */
function materializeModuleBase(def, {
    defs,
    dtsUnit,
    unitName,
    unitFlavor,
    declaredMethodNames,
    allInterfacesNames,
    allModuleNames,
    addRefToTripleSlashDirectivesHost,
}) {
    // `object` is the parser's "no base" sentinel (gen_code reads it the same
    // way: `base_has_async()` stops on it), so only a real class extends here
    if (idl_model.isRootBase(def))
        return;

    const seen = new Set();

    for (let base = defs[def.declare.extend]; base; base = defs[base.declare.extend]) {
        if (seen.has(base.declare.name))
            break;
        seen.add(base.declare.name);

        (base.members || []).forEach(mem => {
            if (mem.memType !== 'method' && mem.memType !== 'prop' && mem.memType !== 'const')
                return;

            const getMapParamOptions = (memParam) => ({
                param: memParam, dtsUnitName: unitName, paramHostName: mem.name,
                allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
            });
            const getMapMemberTypeOptions = (useRefInstance = true, flavor = unitFlavor) => ({
                memberInfo: mem, dtsUnitName: unitName, memberHostName: unitName,
                allInterfacesNames, allModuleNames, addRefToTripleSlashDirectivesHost,
                useRefInstance, instanceFlavor: flavor,
            });
            const mapMemberReturnType = (flavor) =>
                mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions(true, flavor));

            if (mem.memType === 'method') {
                const overloads = (mem.overs && mem.overs.length > 1) ? mem.overs : [mem];

                overloads.forEach(over => {
                    const { params, withRestArgs } = buildDtsMethodParams(over, getMapParamOptions);
                    const built = generateDtsFunction(
                        over,
                        params,
                        mapMemMethodReturnTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                        {
                            withRestArgs,
                            hasDeclaredMemberName: (name) => declaredMethodNames.has(name),
                            mapReturnType: mapMemberReturnType,
                        }
                    );

                    [built.syncFunc].concat(built.asyncFuncs, [built.syncVariant, built.asyncVariant])
                        .filter(Boolean)
                        .forEach(member => dtsUnit.members.push(member));
                });

                return;
            }

            if (mem.memType === 'const') {
                dtsUnit.members.push(dom.create.const(
                    mem.name,
                    mapMemConstType(mem, 'module', unitName),
                    dom.DeclarationFlags.ReadOnly
                ));
                return;
            }

            dtsUnit.members.push(dom.create.const(
                mem.name,
                mapMemPropertyTypeToDtsType(mem.type, getMapMemberTypeOptions()),
                dom.DeclarationFlags.ReadOnly
            ));
        });
    }
}

// A shaped callback overload only types the user's arrow when TypeScript picks
// it as the first match. A function argument is also assignable to the
// value-ish parameter types (`Value` -> any, `Object` -> FIBJS.GeneralObject,
// `NMap`/`NObject`/`RegExp` -> the same, and a rest parameter), so an overload
// that takes one of them at the callback position swallows the call and the
// arrow silently loses its contextual type (`resp` becomes implicit `any`).
// Move every shaped overload before the earliest member of its own overload
// group that would swallow it; the rest keep the declared order.
const FUNCTION_SWALLOWING_TYPES = ['Value', 'Variant', 'Object', 'NMap', 'NObject', 'RegExp', '...'];

function swallowsFunction(p) {
    return !!p && !p.isarray && FUNCTION_SWALLOWING_TYPES.includes(p.type);
}

function shapedCallbackSlots(mem) {
    const slots = [];

    if (mem.memType === 'method') {
        (mem.params || []).forEach((p, i) => {
            if (p && p.callback)
                slots.push(i);
        });
    }

    return slots;
}

function reorderSwallowedCallbackMembers(members) {
    const out = [];

    members.forEach((mem) => {
        const slots = shapedCallbackSlots(mem);

        if (!slots.length) {
            out.push(mem);
            return;
        }

        let at = -1;
        for (let i = 0; i < out.length && at < 0; i++) {
            const other = out[i];

            if (other.memType !== 'method' || !!other.static !== !!mem.static || other.name !== mem.name)
                continue;

            if (slots.some(s => swallowsFunction((other.params || [])[s])))
                at = i;
        }

        if (at >= 0)
            out.splice(at, 0, mem);
        else
            out.push(mem);
    });

    return out;
}

/**
 * @description generate *.d.ts for definitions
 * 
 * @param {Record<string, import('./ir').IIDLDefinition>} defs 
 * 
 * @returns {{
 *  allInterfacesNames: Set<string>
 *  allModuleNames: Set<string>
 * }}
 */
function gen_dts_for_declare(defs, { DTS_DIST_DIR }) {
    const allInterfacesNames = new Set();
    const allModuleNames = new Set();
    // the text emitted for each IDL unit this run: the hand-written module
    // declarations below are appended to it, and starting from the generated
    // text (rather than from the corpus file on disk) is what keeps the
    // generation idempotent.
    const unitDeclareByUnit = new Map();

    Object.values(defs)
        .forEach(def => {
            if (!def.declare.module) {
                allInterfacesNames.add(def.declare.name)
            } else {
                allModuleNames.add(def.declare.name)
            }
        });

    // classes the runtime gives a promise variant (own or inherited async
    // member, see classHasPromiseVariant): every class reference then resolves
    // through classInstanceTypeRef() to the flavor of the position it sits in
    PROMISE_VARIANT_CLASSES.clear();
    Object.values(defs)
        .filter(def => !def.declare.module)
        .forEach(def => {
            if (classHasPromiseVariant(def, defs))
                PROMISE_VARIANT_CLASSES.add(def.declare.name);
        });

    // the promise-flavored copy of every async-capable class: R1's inherited
    // overload materialization walks it when it generates a promise variant
    const promiseDefs = {};
    Object.values(defs).forEach(def => {
        if (!def.declare.module && PROMISE_VARIANT_CLASSES.has(def.declare.name))
            promiseDefs[def.declare.name] = asPromiseFlavorDef(def);
    });

    const handwritten = readHandwrittenManifest();

    // An `authoritative` entry replaces the generated file and an
    // `augmentation` is appended to it. Both are written in the manifest pass
    // below: writing the generated text here as well would touch the same
    // file twice on every run (first without, then with the handwritten
    // part), even when the final content did not change.
    const handwrittenModules = new Map();

    handwritten.authoritative.forEach((entry, unitName) =>
        handwrittenModules.set(unitName, { ...entry, kind: 'authoritative' }));
    handwritten.augmentation.forEach((entry, unitName) =>
        handwrittenModules.set(unitName, { ...entry, kind: 'augmentation' }));

    Object.values(defs)
        .forEach((def) => {
            // shaped callbacks must be emitted before same-group overloads that
            // would swallow a function argument (Value / Object / rest), see
            // reorderSwallowedCallbackMembers()
            def.members = reorderSwallowedCallbackMembers(def.members);

            const ismodule = def.declare.module;
            const unitCategory = ismodule ? 'module' : 'interface';

            const basedir = path.resolve(DTS_DIST_DIR, `./${unitCategory}`);
            if (!fs.existsSync(basedir)) {
                fs.mkdir(basedir);
            }

            const unitName = def.declare.name;
            const dtsUnit = !ismodule ? dom.create.class(normalizeClazzName(unitName))
                : dom.create.module(runtimeModuleName(unitName))
            const tripleSlashDirectiveMap = {};

            tripleSlashDirectiveMap['_fibjs.d.ts'] = dom.create.tripleSlashReferencePathDirective(`../_import/_fibjs.d.ts`)

            const processOptions = {
                unitName,
                unitCategory,
                ismodule,
                defs,
                promiseDefs,
                allInterfacesNames,
                allModuleNames,
            };
            const processRetValue = {
                dtsUnit,
                tripleSlashDirectiveMap,
            };
            let unitDeclare;
            if (!ismodule) {
                unitDeclare = processDeclareInterface(def, processOptions, processRetValue);
            } else {
                unitDeclare = processDeclareModule(def, processOptions, processRetValue);
            }

            unitDeclare = postProcessDtsUnitString(unitDeclare);

            if (ismodule) {
                unitDeclare = appendModuleAliasMembers(unitDeclare, unitName);
            }

            // mirror the runtime's `promises` automation: async-capable modules
            // get a variant module file, async-capable classes get a promise
            // variant declaration plus `Class_X.promises`. A class counts as
            // async-capable when its own members have an async one *or* an
            // ancestor does (`ClassData::has_async`), which is exactly the set
            // PROMISE_VARIANT_CLASSES holds.
            const hasPromiseVariant = ismodule
                ? hasAsyncModuleMembers(def) && (!ROOT_MODULE_NAMES || ROOT_MODULE_NAMES.has(unitName))
                : PROMISE_VARIANT_CLASSES.has(unitName);

            if (hasPromiseVariant && ismodule && def.members.some(isCallOperatorMember))
                throw new Error(`the callable module '${unitName}' cannot also have a promise variant yet: the promises member would have to live inside the merged namespace (see CALL_OPERATOR_NAME)`);

            if (hasPromiseVariant) {
                if (ismodule) {
                    writeDtsFile(path.join(basedir, `${unitName}.promises.d.ts`),
                        buildPromiseModuleDeclare(def, processOptions));
                } else {
                    unitDeclare += '\n' + buildPromiseClassDeclare(def, processOptions);
                }
            }

            // A hand-written declaration may replace the generated slot in
            // place (the manifest's `override` kind, e.g. Buffer, whose
            // `declare class Class_Buffer extends Uint8Array` the IDL cannot
            // express). The member list is checked by
            // test/buffer_types_test.js.
            if (!ismodule && handwritten.override.has(unitName))
                unitDeclare = handwritten.override.get(unitName).text;

            unitDeclareByUnit.set(unitName, unitDeclare);

            const handwrittenEntry = handwrittenModules.get(unitName);
            const deferredWrite = handwrittenEntry &&
                (handwrittenEntry.kind === 'authoritative' || handwrittenEntry.kind === 'augmentation');

            if (!deferredWrite)
                writeDtsFile(path.join(basedir, `${unitName}.d.ts`), unitDeclare);
            // console.notice(`---- generated dts for ${unitCategory}: ${unitName} ---<:`)
        });

    // The manifest's remaining two kinds, in unit-name order: an
    // `authoritative` entry is the whole file for a unit the IDL does not
    // describe; an `augmentation` is appended to the generated text, which is
    // a second `declare module '<name>' { ... }` block TypeScript merges with
    // the generated one. The ambient module name in the appended text decides
    // the merge, so a unit whose runtime name differs takes the runtime
    // spelling inside its own block.
    //
    // `unitDeclare` is the *generated* text for the unit, so the file is always
    // rewritten from its parts: regenerating twice must not stack a second copy
    // of the appended block.
    [...handwrittenModules]
        .sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
        .forEach(([unitName, entry]) => {
            const file = path.join(DTS_DIST_DIR, 'module', `${unitName}.d.ts`);

            if (entry.kind === 'authoritative') {
                allModuleNames.add(unitName);
                writeDtsFile(file, entry.text);
                return;
            }

            const generated = unitDeclareByUnit.get(unitName);

            // A synthetic corpus (the tooling tests generate a handful of
            // declarations) has no generated unit for the manifest's real
            // targets: the entry is then just its own text, which is what the
            // old directory scan produced.
            if (generated === undefined) {
                allModuleNames.add(unitName);
                writeDtsFile(file, entry.text);
                return;
            }

            writeDtsFile(file, generated.replace(/\s*$/, '\n\n') + entry.text);
        });

    return {
        allInterfacesNames,
        allModuleNames
    }
}

/**
 * 
 * @param {{
 *  allModuleNames: Set<string>
 * }} param0 
 */
function gen_fibjs_import_dts({
    DTS_DIST_DIR,
    mapDefs = {},
    structDefs = {},
    allInterfacesNames = new Set(),
    allModuleNames = new Set(),
    callbackDefs = {},
    opaqueDefs = {},
    defs = null,
}) {
    const basedir = path.resolve(DTS_DIST_DIR, './_import');
    if (!fs.existsSync(basedir)) {
        fs.mkdirSync(basedir);
    }

    const topDeclarition = dom.create.namespace('FIBJS');

    const typedArrayType = dom.create.union([
        dom.create.namedTypeReference('Int8Array'),
        dom.create.namedTypeReference('Uint8Array'),
        dom.create.namedTypeReference('Int16Array'),
        dom.create.namedTypeReference('Uint16Array'),
        dom.create.namedTypeReference('Int32Array'),
        dom.create.namedTypeReference('Uint32Array'),
        dom.create.namedTypeReference('Uint8ClampedArray'),
        dom.create.namedTypeReference('Float32Array'),
        dom.create.namedTypeReference('Float64Array'),
        dom.create.namedTypeReference('BigInt64Array'),
        dom.create.namedTypeReference('BigUint64Array'),
    ]);
    const typeAlias = dom.create.alias('TypedArray', typedArrayType);
    topDeclarition.members.push(typeAlias);

    const typeGeneralObject = dom.create.interface('GeneralObject');
    typeGeneralObject.members.push(
        dom.create.indexSignature('k', 'string', dom.type.any),
    );

    topDeclarition.members.push(typeGeneralObject)

    // Type of the global object, used by the global module's global and
    // globalThis exports. Naming it here avoids the self-reference TS2502 that
    // `const globalThis: typeof globalThis` inside the module would trigger.
    topDeclarition.members.push(
        dom.create.alias('GlobalObject', dom.create.typeof(dom.create.namedTypeReference('globalThis')))
    );

    // Named maps are plain-object dictionaries. Their values may refer to
    // native classes, so collect the interface triple-slash directives before
    // emitting the namespace; TypeScript resolves the circular reference back
    // to the class declarations.
    const mapRefs = new Set();
    function collectMapRefs(type) {
        if (typeof type !== 'string')
            return;
        if (isUnion(type)) {
            splitUnion(type).forEach(collectMapRefs);
            return;
        }
        if (isInlineMapType(type)) {
            collectMapRefs(mapValueType(type));
            return;
        }
        if (type.slice(-2) === '[]') {
            collectMapRefs(type.slice(0, -2));
            return;
        }
        if (allInterfacesNames.has(type))
            mapRefs.add(type);
    }

    // Named callback aliases are emitted once in the FIBJS namespace. Their
    // parameters are concrete fiber values (see mapCallbackShapeToDtsType);
    // module re-exports are appended by gen_dts_for_declare().
    Object.keys(callbackDefs).forEach(name => {
        const def = callbackDefs[name];
        const typeParams = (def.declare && def.declare.typeParams) || [];
        const previousTypeParams = ACTIVE_TYPE_PARAMS;
        ACTIVE_TYPE_PARAMS = typeParameterNames(typeParams);
        try {
            // The runtime ignores a callback's return value. Keep the alias
            // return as plain `void`: an async function is assignable to a
            // void-returning function type, while `void | Promise<void>`
            // would reject expression-bodied handlers that return a value
            // such as `(req) => res.write(...)`.
            const callbackType = mapCallbackShapeToDtsType(def.callback, {
                memberInfo: { name: name },
                memberHostName: name,
                dtsUnitName: name,
                allInterfacesNames,
                allModuleNames,
                addRefToTripleSlashDirectivesHost: function (sourceType, info) {
                    if (info && info.refType && info.refType !== 'callback')
                        mapRefs.add(info.refType);
                },
            });
            const alias = dom.create.alias(name, callbackType);
            alias.typeParameters = buildTypeParameters(typeParams);
            topDeclarition.members.push(alias);
        } finally {
            ACTIVE_TYPE_PARAMS = previousTypeParams;
        }
    });

    Object.keys(structDefs).forEach(name => {
        const def = structDefs[name];

        (def.fields || []).forEach(field => collectMapRefs(field.type));

        const structType = buildStructDtsType(def.fields || [], {
            memberInfo: { name: name },
            memberHostName: name,
            dtsUnitName: name,
            allInterfacesNames,
            allModuleNames,
            addRefToTripleSlashDirectivesHost: function (sourceType, info) {
                if (info && info.refType)
                    mapRefs.add(info.refType);
            },
            optionalProperties: true,
            bufferParam: true,
            fieldComments: true,
        });
        const alias = dom.create.alias(name, structType);

        if (def.declare && def.declare.comments)
            alias.jsDocComment = convertIDLCommentToJSDocComment(def.declare.comments);

        topDeclarition.members.push(alias);
    });

    Object.keys(mapDefs).forEach(name => {
        const def = mapDefs[name];
        collectMapRefs(def.valueType);

        const typeParams = (def.declare && def.declare.typeParams) || [];
        const previousTypeParams = ACTIVE_TYPE_PARAMS;
        ACTIVE_TYPE_PARAMS = typeParameterNames(typeParams);
        try {
            const valueOptions = {
                allInterfacesNames,
                allModuleNames,
                useRefInstance: true,
                // A named map is a value the runtime built: its callback
                // parameters are the concrete objects the runtime hands back, not
                // the input union of a method parameter. The union form also
                // disables contextual typing for an array literal passed to a
                // union that contains the map (TS7006), so the fiber flavor is the
                // useful one here.
                instanceFlavor: 'fiber',
                // a named map carries the values the runtime built, so a record
                // value renders with its required fields
                recordOutput: true,
            };

            if (def.valueCallback) {
                valueOptions.functionAlternative = mapCallbackShapeToDtsType(def.valueCallback, {
                    memberInfo: { name: 'value' },
                    memberHostName: name,
                    dtsUnitName: name,
                    allInterfacesNames,
                    allModuleNames,
                    addRefToTripleSlashDirectivesHost: function () { },
                    instanceFlavor: 'fiber',
                });
            }

            // `HttpRouteMap` is recursive. Its index signature references the
            // named `HttpRouteValue` alias instead of inlining the value union:
            // an inline recursive union loses the array alternative when a value
            // is assigned to the index signature, while the alias keeps it.
            const valueInfo = (name === 'HttpRouteMap' && typeParams.length && CALLBACK_NAMES.has('HttpRouteHandler'))
                ? (() => {
                    const ref = dom.create.namedTypeReference('FIBJS.HttpRouteValue');
                    ref.typeArguments.push(dom.create.namedTypeReference(typeParams[0].name));
                    return { type: ref };
                })()
                : generalTypeMap(def.valueType, valueOptions);
            const members = [dom.create.indexSignature('pattern', 'string', valueInfo.type || dom.type.any)];

            if (typeParams.length) {
                const alias = dom.create.alias(name, dom.create.objectType(members));
                alias.typeParameters = buildTypeParameters(typeParams);
                topDeclarition.members.push(alias);
            } else {
                const mapInterface = dom.create.interface(name);
                mapInterface.members.push(...members);
                topDeclarition.members.push(mapInterface);
            }
        } finally {
            ACTIVE_TYPE_PARAMS = previousTypeParams;
        }
    });

    // The route-map value union is spelled once, so application route types do
    // not copy the anonymous map value union. It references the map itself, so
    // the alias is recursive just like the map.
    if (NAMED_MAP_NAMES.has('HttpRouteMap') && CALLBACK_NAMES.has('HttpRouteHandler')) {
        const tref = dom.create.namedTypeReference('TReq');
        const mapRef = dom.create.namedTypeReference('FIBJS.HttpRouteMap');
        mapRef.typeArguments.push(tref);
        const handlerRef = dom.create.namedTypeReference('FIBJS.HttpRouteHandler');
        handlerRef.typeArguments.push(tref);
        const valueRef = dom.create.namedTypeReference('FIBJS.HttpRouteValue');
        valueRef.typeArguments.push(tref);
        const value = dom.create.union([
            dom.create.namedTypeReference('Class_Handler'),
            mapRef,
            dom.type.string,
            handlerRef,
            dom.create.array(valueRef),
        ]);
        const alias = dom.create.alias('HttpRouteValue', value);
        alias.typeParameters = buildTypeParameters([
            { name: 'TReq', base: 'HttpRequest', default: 'HttpRequest' },
        ]);
        topDeclarition.members.push(alias);
    }

    // All server constructors share one input shape: a handler/listener form or
    // an array of forms. A route map is not part of the TCP/TLS forms (a map
    // cannot process a raw connection), and HTTP route maps have their own
    // typed-map overload. Keeping the map out of this alias also avoids
    // disabling contextual typing for an array literal (TS7006).
    SERVER_INPUT_CONFIGS.forEach((config) => {
        if (!CALLBACK_NAMES.has(config.callback))
            return;

        const valueRef = dom.create.namedTypeReference(config.value);
        const value = dom.create.union([
            dom.create.namedTypeReference('Class_Handler'),
            dom.create.namedTypeReference('Class_HandlerPromise'),
            dom.type.string,
            dom.create.namedTypeReference('FIBJS.' + config.callback),
        ]);
        topDeclarition.members.push(dom.create.alias(config.value, value));
        topDeclarition.members.push(dom.create.alias(config.input, dom.create.union([
            valueRef,
            dom.create.array(valueRef),
        ])));
    });

    // Opaque IDL types with a TS facet (HeadersInit) are emitted once as a
    // named FIBJS alias; every signature references the name instead of
    // repeating the raw facet text.
    Object.keys(opaqueDefs).forEach(name => {
        const spec = type_model.dtsType(name);
        if (!spec || spec.kind !== 'raw' || !spec.text)
            return;
        const raw = spec.text;
        allInterfacesNames.forEach(iface => {
            if (new RegExp('\\b' + iface + '\\b').test(raw))
                mapRefs.add(iface);
        });
        topDeclarition.members.push(
            dom.create.alias(name, dom.create.namedTypeReference(raw))
        );
    });

    // Core named property types from dts_node_shapes.propertyTypes. The
    // ProcessVersions field list comes from the IDL process.versions tuple so
    // there is only one source for the shape; ProcessEnv is the indexed core
    // dictionary used by process.env.
    if (dtsNodeShapes.propertyTypes && dtsNodeShapes.propertyTypes.process) {
        const processProps = dtsNodeShapes.propertyTypes.process;
        Object.keys(processProps).forEach(memberName => {
            const typeName = processProps[memberName];

            if (typeName === 'ProcessEnv') {
                const iface = dom.create.interface('ProcessEnv');
                iface.members.push(dom.create.indexSignature(
                    'key',
                    'string',
                    dom.create.union([dom.type.string, dom.type.undefined])
                ));
                topDeclarition.members.push(iface);
                return;
            }

            if (typeName === 'Platform') {
                const alias = dom.create.alias('Platform', dom.create.union([
                    dom.type.stringLiteral('linux'),
                    dom.type.stringLiteral('win32'),
                    dom.type.stringLiteral('darwin'),
                    dom.type.stringLiteral('freebsd'),
                    dom.type.stringLiteral('android'),
                    dom.type.stringLiteral('ios'),
                ]));
                topDeclarition.members.push(alias);
                return;
            }

            if (typeName === 'ProcessVersions' && defs && defs.process) {
                const mem = (defs.process.members || []).find(m =>
                    m.name === memberName && m.memType === 'prop');
                if (!mem || !Array.isArray(mem.type))
                    return;

                mem.type.forEach(field => collectMapRefs(field.type));
                const structType = buildStructDtsType(mem.type, {
                    memberInfo: { name: memberName },
                    memberHostName: 'process',
                    dtsUnitName: 'process',
                    allInterfacesNames,
                    allModuleNames,
                    addRefToTripleSlashDirectivesHost: function (sourceType, info) {
                        if (info && info.refType)
                            mapRefs.add(info.refType);
                    },
                    optionalProperties: false,
                    bufferParam: true,
                    fieldComments: true,
                });
                const alias = dom.create.alias(typeName, structType);
                if (mem.comments)
                    alias.jsDocComment = convertIDLCommentToJSDocComment(mem.comments);
                topDeclarition.members.push(alias);
            }
        });
    }

    const tripleSlashDirectives = Array.from(mapRefs).map(name =>
        dom.create.tripleSlashReferencePathDirective(`../interface/${name}.d.ts`)
    );

    const commonDeclaration = dom.emit(topDeclarition, {
        rootFlags: dom.DeclarationFlags.None,
        tripleSlashDirectives,
    });
    writeDtsFile(path.join(basedir, `_fibjs.d.ts`), commonDeclaration);
}

/**
 * Reference every corpus file from the bridge.
 *
 * The file list is read from disk instead of a set collected during generation:
 * the `.promises` files are written directly by `buildPromiseModuleDeclare`,
 * and a hand-written or future file must not need a second registration point.
 * Referencing every interface also keeps classes that no module happens to
 * mention (the `PerformanceMark` family, for example) visible to the global
 * layer.
 *
 * @param {{
 *  DTS_DIST_DIR: string
 * }} param0
 */
function gen_bridge_dts({
    DTS_DIST_DIR
}) {
    const basedir = path.resolve(DTS_DIST_DIR, './_import');
    if (!fs.existsSync(basedir)) {
        fs.mkdirSync(basedir);
    }

    const tripleSlashDirectives = [];
    const topDeclarition = dom.create.module('@fibjs/types/bridge');

    ['interface', 'module'].forEach(category => {
        const dir = path.resolve(DTS_DIST_DIR, category);

        if (!fs.existsSync(dir))
            return;

        fs.readdirSync(dir)
            .filter(f => f.endsWith('.d.ts'))
            .sort()
            .forEach(f => {
                tripleSlashDirectives.push(
                    dom.create.tripleSlashReferencePathDirective(`../${category}/${f}`)
                );
            });
    });

    const bridgeDeclaration = dom.emit(topDeclarition, {
        rootFlags: dom.DeclarationFlags.None,
        tripleSlashDirectives
    });
    writeDtsFile(path.join(basedir, `bridge.d.ts`), bridgeDeclaration);
}

/**
 * @description generate *.d.ts for fibjs
 * 
 * @param {Record<string, import('./ir').IIDLDefinition>} defs 
 */
module.exports = function gen_dts(defs, { DTS_DIST_DIR, structDefs = {}, callbackDefs = {}, callbackModules = {}, mapModules = {} }) {
    const totalDefs = Object.keys(defs).length;
    resetModuleAliases(defs);
    console.log(`   🔷 Generating TypeScript definitions for ${totalDefs} declarations...`);

    const mapDefs = {};
    const classDefs = {};
    Object.keys(defs).forEach(name => {
        const type = defs[name].declare.type;
        if (type === 'map')
            mapDefs[name] = defs[name];
        else if (type !== 'callback' && type !== 'scalar' && type !== 'opaque')
            classDefs[name] = defs[name];
    });

    CALLBACK_NAMES.clear();
    CALLBACK_DEFS.clear();
    CALLBACK_MODULES.clear();
    Object.keys(callbackDefs).forEach(name => {
        CALLBACK_NAMES.add(name);
        CALLBACK_DEFS.set(name, callbackDefs[name]);
    });
    Object.keys(callbackModules).forEach(name => {
        CALLBACK_MODULES.set(name, callbackModules[name] || []);
    });

    NAMED_MAP_NAMES.clear();
    NAMED_MAP_DEFS.clear();
    MAP_MODULES.clear();
    Object.keys(mapDefs).forEach(name => {
        NAMED_MAP_NAMES.add(name);
        NAMED_MAP_DEFS.set(name, mapDefs[name]);
    });
    Object.keys(mapModules).forEach(name => {
        MAP_MODULES.set(name, mapModules[name] || []);
    });

    STRUCT_NAMES.clear();
    STRUCT_FIELDS.clear();
    Object.keys(structDefs).forEach(name => {
        STRUCT_NAMES.add(name);
        STRUCT_FIELDS.set(name, structDefs[name].fields || []);
    });

    OPAQUE_TYPE_DEFS.clear();
    const opaqueDefs = {};
    Object.keys(defs).forEach(name => {
        const declare = defs[name] && defs[name].declare;
        if (!declare || declare.type !== 'opaque')
            return;
        opaqueDefs[name] = defs[name];
        const spec = type_model.dtsType(name);
        if (spec)
            OPAQUE_TYPE_DEFS.set(name, spec);
    });

    const {
        allModuleNames,
        allInterfacesNames,
    } = gen_dts_for_declare(classDefs, { DTS_DIST_DIR });

    console.log(`   📦 Generating fibjs import definitions...`);
    gen_fibjs_import_dts({ DTS_DIST_DIR, mapDefs, structDefs, allInterfacesNames, allModuleNames, callbackDefs, opaqueDefs, defs });

    console.log(`   🌉 Generating bridge references for the whole corpus...`);
    gen_bridge_dts({ DTS_DIST_DIR });

    console.log(`   ✅ TypeScript definitions saved to ${path.basename(DTS_DIST_DIR)}/`);
}