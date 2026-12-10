/**
 * d.ts builder for the built-in type descriptors in builtin-types.json.
 *
 * gen_dts used to spell every built-in in a switch. The descriptors now live
 * with the C++ facets, and this module turns one descriptor into a dts-dom
 * node. Context carries the only position-dependent facts:
 *
 *   useRefInstance  `Buffer` is Class_Buffer in an instance position and
 *                   `typeof Class_Buffer` in a value position
 *   selfAsObject    a module namespace has no `this`; a `Self` return becomes
 *                   the plain object type
 *   mapType         resolves a `mappedRef` through generalTypeMap, so a
 *                   descriptor can name a corpus type (Headers, HeaderMap)
 *                   without knowing how that type is declared
 *
 * The builder returns the same shape generalTypeMap's switch populated: the
 * type, optional auxRefs for triple-slash references, and isRestArgs for the
 * `...` pseudo-type.
 */

'use strict';

const dom = require('dts-dom');

const PRIMITIVES = {
    string: dom.type.string,
    number: dom.type.number,
    boolean: dom.type.boolean,
    any: dom.type.any,
    object: dom.type.object,
    null: dom.type.null,
    undefined: dom.type.undefined,
    void: dom.type.void,
};

function mergeRefs(target, source) {
    if (!source)
        return target;
    source.forEach((ref) => target.push(ref));
    return target;
}

function build(spec, ctx) {
    switch (spec.kind) {
        case 'primitive':
            return { type: PRIMITIVES[spec.type] };
        case 'named':
            return { type: dom.create.namedTypeReference(spec.name) };
        case 'raw':
            // A scalar/opaque declaration spells its ts facet as the exact
            // text to emit (the IDL has no TypeScript parser). dts-dom prints
            // a name as-is, so the text keeps its own spacing and unions.
            return { type: dom.create.namedTypeReference(spec.text) };
        case 'array': {
            const element = build(spec.element, ctx);
            return {
                type: dom.create.array(element.type || dom.type.any),
                auxRefs: element.auxRefs,
            };
        }
        case 'generic': {
            const ref = dom.create.namedTypeReference(spec.name);
            const auxRefs = [];
            spec.args.forEach((arg) => {
                const built = build(arg, ctx);
                ref.typeArguments.push(built.type || dom.type.any);
                mergeRefs(auxRefs, built.auxRefs);
            });
            return auxRefs.length ? { type: ref, auxRefs } : { type: ref };
        }
        case 'union': {
            const types = [];
            const auxRefs = [];
            spec.members.forEach((member) => {
                const built = build(member, ctx);
                types.push(built.type || dom.type.any);
                mergeRefs(auxRefs, built.auxRefs);
            });
            const type = dom.create.union(types);
            return auxRefs.length ? { type, auxRefs } : { type };
        }
        case 'function': {
            const fn = dom.create.functionType([], build(spec.returns, ctx).type || dom.type.any);
            spec.parameters.forEach((param) => {
                const type = build(param.type, ctx).type || dom.type.any;
                fn.parameters.push(param.rest
                    ? dom.create.parameter(param.name, type, dom.ParameterFlags.Rest)
                    : dom.create.parameter(param.name, type));
            });
            return { type: fn };
        }
        case 'mappedRef': {
            const info = ctx.mapType(spec.name) || {};
            const auxRefs = [];
            if (info.refType)
                auxRefs.push({ refType: info.refType, name: spec.name });
            mergeRefs(auxRefs, info.auxRefs);
            return {
                type: info.type || dom.type.any,
                auxRefs: auxRefs.length ? auxRefs : undefined,
            };
        }
        case 'self':
            return {
                type: dom.create.namedTypeReference(ctx.selfAsObject ? spec.object : 'this'),
            };
        case 'buffer':
            return {
                type: ctx.useRefInstance
                    ? dom.create.namedTypeReference('Class_Buffer')
                    : dom.create.typeof('Class_Buffer'),
                refType: 'interface',
                isFibjsInterface: true,
            };
        case 'restArgs':
            return { type: dom.type.array('any'), isRestArgs: true };
        default:
            throw new Error(`[dts-type-model] unknown descriptor kind '${spec.kind}'`);
    }
}

/**
 * Build one descriptor. `ctx.mapType(name)` must return the generalTypeMap
 * result for a corpus type.
 */
function resolve(spec, ctx) {
    return build(spec, ctx);
}

module.exports = { resolve };
