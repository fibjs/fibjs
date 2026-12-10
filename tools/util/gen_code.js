var fs = require("fs");
var util = require("util");
var path = require('path');
var { isUnion, splitUnion, isInlineMapType, mapValueType, isNullableType, nullableInner, isNullableOnly, isUnionArray, unionArrayInner } = require('./type-utils');
const type_model = require('./type-model');
const idl_model = require('./model');
const { classifyField } = require('./field-layout');

const MAP_SCALAR_TYPES = type_model.mapScalarTypes();

// Members whose async bridges come from AsyncCallTemplates.h instead of the
// ASYNC_* macros. The list is data rather than a generator special case, so a
// batch of P6 migrations is reviewed by editing this file; it empties as the
// shapes are covered.
const ASYNC_TEMPLATE_MEMBERS = new Set(
    JSON.parse(fs.readFileSync(path.join(__dirname, 'async_template_members.json'), 'utf8'))
);

// The C++ spelling of a scalar map value (`String` -> exlib::string), or
// undefined when the type is not a map scalar. One lookup point keeps the
// special-case table out of the generators.
function map_scalar_cpp(type) {
    return MAP_SCALAR_TYPES[type];
}

// Filled by analyze_map_recursion(): named maps that take part in a value-type
// cycle. They are generated into RecursiveMapTypes.h instead of MapTypes.h, so
// a cycle's shared_ptr edge can name an incomplete class.
const RECURSIVE_MAPS = new Set();

// The dependency edges between named maps: a map names the maps its value type
// references. Arrays and inline maps are walked, unions are split.
function map_dependency_graph(defs, mapSet) {
    const edges = {};
    mapSet.forEach(name => edges[name] = new Set());

    function walk(from, type) {
        if (typeof type !== 'string')
            return;
        if (isUnion(type)) {
            splitUnion(type).forEach(alt => walk(from, alt));
            return;
        }
        if (isInlineMapType(type)) {
            walk(from, mapValueType(type));
            return;
        }
        if (isUnionArray(type)) {
            walk(from, unionArrayInner(type));
            return;
        }
        if (type.slice(-2) === '[]') {
            walk(from, type.slice(0, -2));
            return;
        }

        const base = type.replace(/\s*<.*$/, '').trim();
        if (mapSet.has(base))
            edges[from].add(base);
    }

    mapSet.forEach(name => walk(name, defs[name].valueType));
    return edges;
}

// Tarjan's strongly connected components. Edges point from a map to the maps
// its value references, so an SCC is emitted only after every SCC it depends
// on: iteration order is a valid generation order.
function map_sccs(names, edges) {
    let index = 0;
    const indices = {};
    const low = {};
    const stack = [];
    const onStack = new Set();
    const out = [];

    function strongconnect(v) {
        indices[v] = low[v] = index++;
        stack.push(v);
        onStack.add(v);

        edges[v].forEach(w => {
            if (indices[w] === undefined) {
                strongconnect(w);
                low[v] = Math.min(low[v], low[w]);
            } else if (onStack.has(w))
                low[v] = Math.min(low[v], indices[w]);
        });

        if (low[v] !== indices[v])
            return;

        const scc = [];
        let w;
        do {
            w = stack.pop();
            onStack.delete(w);
            scc.push(w);
        } while (w !== v);
        out.push(scc);
    }

    names.forEach(name => {
        if (indices[name] === undefined)
            strongconnect(name);
    });

    return out;
}

// Identify the recursive maps and the canonical class of each structural
// group. IDL order is semantic, so only the map's own name is abstracted away
// when comparing shapes: HandlerMap and HttpRouteMap differ in the name alone
// and share one C++ class.
function analyze_map_recursion(defs) {
    const mapNames = Object.keys(defs)
        .filter(name => defs[name] && defs[name].declare
            && defs[name].declare.type === 'map')
        .sort();
    const mapSet = new Set(mapNames);
    const edges = map_dependency_graph(defs, mapSet);
    const sccs = map_sccs(mapNames, edges);
    const sccOf = {};
    const recursive = new Set();

    sccs.forEach((scc, i) => scc.forEach(name => sccOf[name] = i));
    sccs.forEach(scc => {
        if (scc.length > 1 || edges[scc[0]].has(scc[0]))
            scc.forEach(name => recursive.add(name));
    });

    const canonical = {};
    const canonicalByShape = {};
    mapNames.forEach(name => {
        if (!recursive.has(name))
            return;
        const shape = defs[name].valueType.replace(
            new RegExp('\\b' + name + '\\b', 'g'), '@self');
        if (!canonicalByShape[shape])
            canonicalByShape[shape] = name;
        canonical[name] = canonicalByShape[shape];
    });

    return { mapNames, mapSet, edges, sccs, sccOf, recursive, canonical };
}

/**
 * @description generate RecursiveMapTypes.h
 *
 * A recursive map's C++ value cannot contain the map by value, so every edge
 * inside an SCC is a std::shared_ptr<Map>. Structurally equal recursive maps
 * share one class (HttpRouteMap is an alias of HandlerMap). The header only
 * needs OrderedMap.h and obj_ptr.h: MapTypes.h includes it before object.h is
 * complete, so including object.h here would create an include cycle.
 */
function gen_recursive_map_types(defs, analysis, baseFolder) {
    const { mapNames, mapSet, sccs, recursive, canonical } = analysis;

    function isNamedStruct(type) {
        return typeof type === 'string' && !!defs[type]
            && !!defs[type].declare && defs[type].declare.type === 'struct';
    }

    const refs = new Set();

    function collectRefs(type) {
        if (typeof type !== 'string')
            return;
        if (isUnion(type)) {
            splitUnion(type).forEach(collectRefs);
            return;
        }
        if (isUnionArray(type)) {
            // The array alternative is kept as the JS array: the consumer
            // (Handler_base::load) turns it into a Chain, so its element types
            // need no C++ declaration here.
            return;
        }
        if (type.slice(-2) === '[]') {
            collectRefs(type.slice(0, -2));
            return;
        }
        if (isInlineMapType(type)) {
            collectRefs(mapValueType(type));
            return;
        }

        const base = type.replace(/\s*<.*$/, '').trim();
        if (mapSet.has(base) || base === 'Function')
            return;
        if (base === 'Buffer') {
            refs.add('Buffer_base');
            return;
        }
        if (base === 'Handler') {
            refs.add('Handler_base');
            return;
        }
        if (map_scalar_cpp(base))
            return;
        if (isNamedStruct(base)) {
            refs.add(base);
            return;
        }
        refs.add(base + '_base');
    }

    recursive.forEach(name => collectRefs(defs[name].valueType));

    function cppType(type, selfName) {
        if (isUnionArray(type))
            return 'v8::Local<v8::Array>';

        if (isInlineMapType(type))
            return `OrderedMap<${cppType(mapValueType(type), selfName)}>`;

        if (type.slice(-2) === '[]')
            return `std::vector<${cppType(type.slice(0, -2), selfName)}>`;

        const base = type.replace(/\s*<.*$/, '').trim();

        if (mapSet.has(base)) {
            if (!recursive.has(base))
                throw new Error(`[gen_code] the recursive map '${selfName}' names the non-recursive map '${base}' in its value type; RecursiveMapTypes.h is included before the MapTypes.h aliases exist`);

            const target = canonical[base];
            // A structural alias may be defined after this class and another
            // SCC's class may not be complete here; the shared_ptr is always a
            // valid representation of a map edge.
            return `std::shared_ptr<${target}>`;
        }

        if (base === 'Function')
            return 'v8::Local<v8::Function>';
        if (base === 'Handler')
            return 'obj_ptr<Handler_base>';
        if (base === 'Buffer')
            return 'obj_ptr<Buffer_base>';
        if (isNamedStruct(base))
            return `obj_ptr<${base}>`;
        return map_scalar_cpp(base) || `obj_ptr<${base}_base>`;
    }

    const lines = [
        '/*',
        ' * RecursiveMapTypes.h -- generated by tools/util/gen_code.js, do not edit.',
        ' *',
        ' * Maps whose value type refers back to the map itself, directly or through',
        ' * a union. The recursive edge is a std::shared_ptr; MapTypes.h includes',
        ' * this header before object.h is complete, so it must not include object.h.',
        ' */',
        '',
        '#pragma once',
        '',
        '#include "../OrderedMap.h"',
        '#include "../obj_ptr.h"',
        '#include <memory>',
        '#include <variant>',
        '#include <v8.h>',
        '',
        'namespace fibjs {',
        '',
    ];

    const classNames = [];
    recursive.forEach(name => {
        if (canonical[name] === name)
            classNames.push(name);
    });
    classNames.sort().forEach(name => lines.push(`class ${name};`));
    Array.from(refs).sort().forEach(ref => lines.push(`class ${ref};`));
    if (classNames.length || refs.size)
        lines.push('');

    // Tarjan emits an SCC after the SCCs it depends on, which is also the
    // order the class definitions need.
    sccs.forEach(scc => {
        scc.slice().sort().forEach(name => {
            if (!recursive.has(name) || canonical[name] !== name)
                return;

            const type = defs[name].valueType;
            if (isUnion(type)) {
                const alternatives = splitUnion(type)
                    .map(alt => cppType(alt, name)).join(', ');
                lines.push(`using ${name}Value = std::variant<${alternatives}>;`);
            } else
                lines.push(`using ${name}Value = ${cppType(type, name)};`);

            lines.push(`class ${name} : public RecursiveMap<${name}, ${name}Value> {`);
            lines.push('public:');
            lines.push(`    ${name}() = default;`);
            lines.push('};');
            lines.push('');
        });
    });

    mapNames.forEach(name => {
        if (!recursive.has(name) || canonical[name] === name)
            return;
        lines.push(`using ${name} = ${canonical[name]};`);
        lines.push('');
    });

    lines.push('}');

    fs.writeFileSync(path.join(baseFolder, 'RecursiveMapTypes.h'), lines.join('\n'));
}

/**
 * @description generate the shared C++ aliases for `map Name: T;`
 *
 * The aliases are the C++ public face of IDL maps. Values keep their IDL
 * meaning: a union becomes std::variant, an array std::vector, a function a
 * V8 function handle and a named class an obj_ptr. The container is
 * OrderedMap<T>, never std::map, because plain-object property order is part
 * of the IDL contract (header/event/routing order).
 *
 * @param {Record<string, import('./ir').IIDLDefinition>} defs
 * @param {string} baseFolder
 */
function gen_map_types(defs, baseFolder) {
    const analysis = analyze_map_recursion(defs);
    const mapNames = analysis.mapNames;

    if (!mapNames.length)
        return;

    // The recursive maps are generated into their own minimal header: utils.h
    // includes it before object.h is complete, so it must not include
    // object.h. MapTypes.h keeps only the plain OrderedMap aliases.
    RECURSIVE_MAPS.clear();
    analysis.recursive.forEach(name => RECURSIVE_MAPS.add(name));
    if (RECURSIVE_MAPS.size)
        gen_recursive_map_types(defs, analysis, baseFolder);

    const mapSet = new Set(mapNames);
    const refs = new Set();

    // A named struct has no `_base`: the record class itself is the value type
    // (`map NetworkInterfaces: NetworkInterfaceInfo[]`).
    function isNamedStruct(type) {
        return typeof type === 'string' && !!defs[type]
            && !!defs[type].declare && defs[type].declare.type === 'struct';
    }

    function collectRefs(type) {
        if (typeof type !== 'string')
            return;
        if (isUnion(type)) {
            splitUnion(type).forEach(collectRefs);
            return;
        }
        if (isInlineMapType(type)) {
            collectRefs(mapValueType(type));
            return;
        }
        if (isUnionArray(type)) {
            collectRefs(unionArrayInner(type));
            return;
        }
        if (type.slice(-2) === '[]') {
            collectRefs(type.slice(0, -2));
            return;
        }
        if (type === 'Function' || mapSet.has(type))
            return;
        if (type === 'Buffer') {
            refs.add('Buffer_base');
            return;
        }
        if (type === 'Handler') {
            refs.add('Handler_base');
            return;
        }
        if (map_scalar_cpp(type))
            return;
        if (isNamedStruct(type)) {
            refs.add(type);
            return;
        }
        refs.add(type + '_base');
    }

    function valueType(type) {
        if (isInlineMapType(type))
            return `OrderedMap<${valueType(mapValueType(type))}>`;

        if (type.slice(-2) === '[]')
            return `std::vector<${valueType(type.slice(0, -2))}>`;

        if (mapSet.has(type))
            return type;

        if (isNamedStruct(type))
            return `obj_ptr<${type}>`;

        return map_scalar_cpp(type) || `obj_ptr<${type}_base>`;
    }

    mapNames.forEach(name => {
        const def = defs[name];
        if (RECURSIVE_MAPS.has(name))
            return;
        collectRefs(def.valueType);
    });

    const lines = [
        '/*',
        ' * MapTypes.h -- generated by tools/util/gen_code.js, do not edit.',
        ' *',
        ' * The C++ face of the IDL `Map<T>` / `map Name: T` types. The container',
        ' * preserves property insertion order, which is part of the JS API.',
        ' */',
        '',
        '#pragma once',
        '',
        '#include "../OrderedMap.h"',
        '#include "../date.h"',
        '#include "../obj_ptr.h"',
        '#include <memory>',
        '#include <variant>',
        '#include <vector>',
        '#include <v8.h>',
        '',
    ];

    // HandlerMap/HttpRouteMap are recursive: their shared_ptr edges live in a
    // companion header so the plain aliases below stay dependency-free.
    if (RECURSIVE_MAPS.size)
        lines.push('#include "RecursiveMapTypes.h"', '');

    lines.push('namespace fibjs {', '');

    Array.from(refs).sort().forEach(ref => lines.push(`class ${ref};`));
    if (refs.size)
        lines.push('');

    mapNames.forEach(name => {
        const def = defs[name];

        // The recursive maps live in their own generated header; MapTypes.h
        // only declares the plain OrderedMap aliases.
        if (RECURSIVE_MAPS.has(name))
            return;

        const value = valueType(def.valueType);
        if (isUnion(def.valueType)) {
            const alternatives = splitUnion(def.valueType).map(valueType).join(', ');
            lines.push(`using ${name}Value = std::variant<${alternatives}>;`);
            lines.push(`using ${name} = OrderedMap<${name}Value>;`);
        } else {
            lines.push(`using ${name} = OrderedMap<${value}>;`);
        }
        lines.push('');
    });

    lines.push('}');

    fs.writeFileSync(path.join(baseFolder, 'MapTypes.h'), lines.join('\n'));
}

// The declared direction of a record. A legacy `struct` is the historical
// input record; the canonical `record` spelling stores its direction when it
// is parsed.
function record_direction(def) {
    return (def.declare && def.declare.recordDirection) || 'in';
}

/**
 * @description generate cpp code from idl definitions
 * 
 * @param {Record<string, import('./ir').IIDLDefinition>} defs 
 * @param {string} baseFolder 
 */
module.exports = function (defs, baseFolder) {
    function isJsUnit(def) {
        return !!def && !!def.declare
            && (def.declare.type === 'interface' || def.declare.type === 'module');
    }

    gen_map_types(defs, baseFolder);

    // Shared struct headers have no parent and no members; generate them first.
    const structClasses = Object.keys(defs).filter(cls => !defs[cls].__skip && defs[cls].declare.type === 'struct');
    structClasses.forEach(cls => gen_code(cls, defs[cls], baseFolder, defs));

    const totalClasses = Object.keys(defs).filter(cls => !defs[cls].__skip && isJsUnit(defs[cls])).length;

    console.log(`   📋 Generating C++ code for ${totalClasses} classes...`);

    // Multi-round processing to ensure parent classes are processed before children
    const processed = new Set();
    const allClasses = Object.keys(defs).filter(cls => !defs[cls].__skip && isJsUnit(defs[cls]));

    let round = 1;
    while (processed.size < allClasses.length) {
        const initialSize = processed.size;

        for (var cls of allClasses) {
            if (processed.has(cls)) continue;

            const def = defs[cls];
            const parentClass = def.declare.extend;

            // Process if no parent or parent already processed
            if (!parentClass || idl_model.isRootBaseName(parentClass) || processed.has(parentClass)) {
                // First do union_method for this class
                union_method_for_class(def, defs);

                // Then generate the code
                gen_code(cls, def, baseFolder, defs);
                processed.add(cls);
            }
        }

        // If no progress in this round, break to avoid infinite loop
        if (processed.size === initialSize) {
            console.warn(`⚠️  Warning: Some classes couldn't be processed due to circular dependencies or missing parents`);
            // Process remaining classes anyway
            for (var cls of allClasses) {
                if (!processed.has(cls)) {
                    const def = defs[cls];
                    union_method_for_class(def, defs);
                    gen_code(cls, def, baseFolder, defs);
                    processed.add(cls);
                }
            }
            break;
        }

        round++;
    }

    console.log(`   ✅ Completed processing in ${round - 1} rounds`);
}

/**
 * Process union_method for a single class definition
 * @param {import('./ir').IIDLDefinition} def 
 * @param {Record<string, import('./ir').IIDLDefinition>} allDefs 
 */
function union_method_for_class(def, allDefs) {
    var method_defs = {};
    var deflist = [];

    function check_type(t1, t2) {
        if (t1 == t2)
            return true;

        if (!Array.isArray(t1) || !Array.isArray(t2))
            return false;

        if (t1.length != t2.length)
            return false;

        for (var i = 0; i < t1.length; i++) {
            if (t1[i].type != t2[i].type)
                return false;
            if (t1[i].name != t2[i].name)
                return false;
        }

        return true;
    }

    // Don't add parent methods to def.members - they should not appear in virtual function definitions
    // We'll handle parent overloads separately in stub function generation

    def.members.forEach(fn => {
        var fname = fn.name;
        var fn1;

        if (idl_model.memberKindOf(fn, def.declare) === 'constructor')
            fname = "new " + fname;

        if (fn.memType == "event")
            fname = "event " + fname;

        if (fn.static)
            fname = "static " + fname;

        if (!method_defs.hasOwnProperty(fname)) {
            fn1 = JSON.parse(JSON.stringify(fn));
            fn1.overs = [fn];

            method_defs[fname] = fn1;
            deflist.push(fn1);
            return;
        } else if (fn.memType == "method")
            fn1 = method_defs[fname];
        else
            throw new Error("[union_method] only method can be override.");

        // Overloads of one member may declare different return types: the
        // virtual declarations are told apart by their parameter lists and the
        // stub converts the result of the branch that ran (see the variant
        // slot in stub_func). `fs.readdir(path)` is String[] while the
        // options form also admits Buffer[] and DirEntry[].
        //
        // The merged member keeps the first typed overload's type for the
        // places that speak about the member as a whole (the generated docs),
        // the d.ts emitter and the stub use the per-overload types.
        if (fn.memType != fn1.memType)
            throw new Error(`Override function '${fname}' with different return-type.`);

        if (!fn1.type && fn.type) {
            fn1.type = fn.type;
            fn1.isarray = fn.isarray;
        }

        fn1.overs.push(fn);
    });

    def.members = deflist;
}

function record_exist() {
    const records = {};
    return {
        record: (name) => records[`#${name}`] = true,
        isRecorded: (name) => records[`#${name}`] === true
    }
}

/**
 * 
 * @param {string} cls key of def, name of fibjs's module/interface
 * @param {import('./ir').IIDLDefinition} def 
 * @param {string} baseFolder 
 * @param {object} allDefs all definitions for cross-reference
 */
function gen_code(cls, def, baseFolder, allDefs) {
    // The name-based predicates a field layout needs; the shape rules
    // themselves live in field-layout.js. The function declarations below are
    // hoisted, so this can be set before the first struct header is emitted.
    const FIELD_LAYOUT_HELPERS = {
        isMapType: is_map_type,
        isMapArray: is_map_array,
        isNamedStruct: is_named_struct,
    };

    // Infer const type from value
    function inferConstType(fn) {
        if (fn.type) return fn.type;
        var value = fn.default.value;
        if (value === 'true' || value === 'false') return 'Boolean';
        if (value.startsWith('"') && value.endsWith('"')) return 'String';
        // Detect integers outside int32 range
        var num = Number(value);
        if (!isNaN(num) && (num > 2147483647 || num < -2147483648)) return 'Long';
        return 'Integer';
    }

    // Built-in C++ mapping; see tools/util/builtin-types.json.
    var typeMap = type_model.cppTypes();

    var member_gens = {
        "method": {
            "declare": fn => {
                fn.overs.forEach(ov => {
                    // Only generate virtual function declarations for methods defined in current class
                    if (ov.sourceClass && ov.sourceClass !== def.declare.name) {
                        return; // Skip methods from parent classes
                    }

                    var fns = "    ";
                    var fname = idl_model.cppName(ov.name);
                    var fstatic = ov.static;
                    var is_new = false;

                    if (is_constructor(ov, def)) {
                        fstatic = true;
                        fname = "_new";
                        is_new = true;
                        hasNew = true;
                    } else if (idl_model.memberKindOf(ov, def.declare) === 'call') {
                        fname = "_function";
                        callAsFunc = true;
                        staticCallAsFunc = fstatic;
                    }

                    fns += fstatic ? "static " : "virtual ";
                    fns += "result_t ";
                    fns += get_name(fname, ov, def);
                    fns += "(";

                    var ps = [];

                    if (ov.params)
                        ov.params.forEach(p => {
                            if (p.name == "...")
                                ps.push("const v8::FunctionCallbackInfo<v8::Value>& args");
                            else ps.push(get_type(p, ov) + " " + p.name);
                        });

                    if (ov.type)
                        ps.push(get_rtype(ov.type, ov.isarray, ov.name) + "& retVal");

                    if (is_new) {
                        if (!ov.type) ps.push(get_rtype(cls) + "& retVal");
                        ps.push("v8::Local<v8::Object> This = v8::Local<v8::Object>()");
                    }

                    if (ov.async)
                        // Every IDL async parameter is delivered as AsyncHandle
                        // (plans/async-handle-protocol-minimal-2026-10-08.md 3.1.4);
                        // the batch-migration whitelist was retired once the last
                        // interface landed. The glue is unaffected: m(&ac)/m(this)
                        // rely on the implicit raw->handle (borrowed) conversion.
                        ps.push("AsyncHandle ac");

                    fns += ps.join(", ");

                    fns += fstatic ? ");" : ") = 0;";

                    txts.push(fns);
                });
            },
            "stub": fn => {
                var {
                    fncallee_ovs,
                    new_ovs,
                    static_ovs,
                    inst_mem_ovs
                } = vary_overs(fn, def);

                const recorder = record_exist();
                line = null
                fncallee_ovs.slice(0, 1).forEach(ov => {
                    line = `    static void ${get_stub_func_prefix(ov, def)}${get_name('_function', ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`;
                    if (!recorder.isRecorded(line)) txts.push(line);
                    recorder.record(line);
                });
                new_ovs.slice(0, 1).forEach(ov => {
                    line = `    static void ${get_stub_func_prefix(ov, def)}${get_name('_new', ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`;
                    if (!recorder.isRecorded(line)) txts.push(line);
                    recorder.record(line);
                });
                static_ovs.forEach(ov => {
                    line = `    static void ${get_stub_func_prefix(ov, def)}${get_name(ov.name, ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`;
                    if (!recorder.isRecorded(line)) txts.push(line);
                    recorder.record(line);
                });

                inst_mem_ovs.forEach(ov => {
                    line = `    static void ${get_stub_func_prefix(ov, def)}${get_name(ov.name, ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`;
                    if (!recorder.isRecorded(line)) txts.push(line);
                    recorder.record(line);
                });
            },
            "stub_func": fn => {
                var {
                    fncallee_ovs,
                    new_ovs,
                    static_ovs,
                    inst_mem_ovs
                } = vary_overs(fn, def);

                function make_ov_params(tp_overs, is_load = false, sink = txts, vrSlot = null) {
                    var _mixed = !is_load && tp_overs.some(o => !!o.type) && tp_overs.some(o => !o.type);
                    var _vrSeq = 0;
                    tp_overs.forEach(ov => {
                        var argc = 0;
                        var opts = 0;
                        var params = [];
                        var args = [];
                        var sync_args = [];
                        var args_call;
                        var ftype = ov.type;
                        var _ovPfx = (_mixed && !ov.type) ? "v" : (_mixed ? "p" : "");

                        if (is_constructor(ov, def)) ftype = def.declare.name;

                        if (ov.params) {
                            argc = opts = ov.params.length;
                            ov.params.forEach(p => {
                                const vt = get_vtype(p, ov, is_load);
                                const isOption = is_struct_param(p) || is_named_struct(p.type);
                                var call_arg = isOption ? 'v' + params.length
                                                   : (vt.startsWith('obj_ptr<') ? 'v' + params.length + '.get()' : 'v' + params.length);
                                args.push(call_arg);
                                // The native signature takes the record by raw pointer. Spelling
                                // the cast here (instead of relying on obj_ptr's implicit conversion)
                                // keeps an options-record overload distinct from a same-arity union
                                // overload: obj_ptr<Options> is otherwise convertible to every
                                // obj_ptr<T>, and the two candidates become ambiguous. An array of
                                // records is a vector already, so it needs no cast.
                                sync_args.push(isOption && !p.isarray
                                    ? `(${is_struct_param(p) ? option_type_name(ov, p) : p.type}*)v${params.length}`
                                    : call_arg);
                                if (p.name == '...') {
                                    opts--;
                                    argc = -1;
                                    args[args.length - 1] = 'args';
                                } else if (p.type == '...') {
                                    opts--;
                                    argc = -1;
                                    params.push('    ARG_LIST(' + params.length + ');');
                                } else if (p.default) {
                                    var defValue;
                                    opts--;
                                    if (is_map_type(p.type) || is_map_array(p.type))
                                        defValue = `${vt}()`;
                                    else if (p.isarray)
                                        defValue = `${vt}()`;
                                    else if (is_struct_param(p))
                                        defValue = `new ${option_type_name(ov, p)}()`;
                                    else if (is_named_struct(p.type))
                                        defValue = `new ${p.type}()`;
                                    else if (/^v8::Object::New\(/.test(p.default.value || '')
                                        && named_struct_alternative(p.type))
                                        // `SemVerOptions|Boolean options = {}`:
                                        // the empty record is the struct
                                        // alternative, not a JS object.
                                        defValue = `new ${named_struct_alternative(p.type)}()`;
                                    else if (vt === 'v8::Local<v8::Function>'
                                        && p.default && /undefined/i.test(p.default.value || ''))
                                        // an optional function has no JS
                                        // primitive to initialize it from; an
                                        // empty handle is the absent value.
                                        defValue = `${vt}()`;
                                    else if (p.default.value)
                                        // a string literal default must
                                        // construct the variant's string
                                        // alternative explicitly
                                        defValue = (isUnion(p.type) && /^".*"$/.test(p.default.value))
                                            ? `exlib::string(${p.default.value})`
                                            : p.default.value;
                                    else if (Array.isArray(p.default.const))
                                        defValue = p.default.const[0] + '_base::C_' + p.default.const[1];
                                    else
                                        defValue = 'C_' + p.default.const;

                                    // The argument name rides along so a
                                    // rejected value says which parameter it
                                    // was (P2 of
                                    // plans/error-type-detail-plan-2026-11-10.md).
                                    params.push(`    OPT_ARG_NAMED(${vt + ', ' + params.length}, ` + defValue + `, "${p.name}");`);
                                } else if (isUnion(p.type)) {
                                    // A union's conversion failure says nothing
                                    // definite: the value may be a perfectly
                                    // good member of a type the function then
                                    // rejects for its own reason (a URL that
                                    // is not a file URL, for instance). Those
                                    // functions report the precise problem, so
                                    // the glue leaves the code alone here.
                                    params.push(`    ARG(${vt + ', ' + params.length});`);
                                } else {
                                    params.push(`    ARG_NAMED(${vt + ', ' + params.length}, "${p.name}");`);
                                }
                            });
                        }

                        // For load function, only output constructor code with required parameters = 1
                        if (is_load) {
                            // a constructor that takes the class itself can
                            // never answer here: load() is only reached for a
                            // value that is not an instance of the class, so
                            // converting it again would call load() once more
                            // and recurse until the stack is gone. An array of
                            // the class is a different variant (each element is
                            // converted on its own) and is kept. A union that
                            // carries the class among its alternatives
                            // (`Headers(Object|Array|Headers)`) keeps its other
                            // alternatives: the load conversion drops the self
                            // one (see the `_load` alias), which is what the
                            // constructor argument type below resolves to.
                            if (ov.params && ov.params.some(p => p.type === def.declare.name && !p.isarray))
                                return;

                            if (argc == 0 || opts > 1) {
                                return;
                            }
                        }

                        // The last required parameter's IDL name, so an arity failure can say
                        // which argument is missing (P2). Empty when the
                        // overload requires nothing.
                        var _reqName = (opts > 0 && ov.params && ov.params[opts - 1])
                            ? ov.params[opts - 1].name : null;
                        sink.push(_reqName
                            ? `    METHOD_OVER_NAMED(${argc}, ${opts}, "${_reqName}");\n`
                            : `    METHOD_OVER(${argc}, ${opts});\n`);

                        // A member whose overloads declare different return
                        // types converts the result of the branch that ran:
                        // its own `vr` lives in the branch block and is moved
                        // into the variant the tail hands to GetReturnValue.
                        var _ovVr = 'vr';
                        if (vrSlot && ov.type) {
                            _ovVr = 'vr' + (_vrSeq++);
                            sink.push(`    ${get_rtype(ov.type, ov.isarray, ov.name)} ${_ovVr};\n`);
                        }

                        if (params.length)
                            sink.push(params.join('\n') + '\n');

                        args_call = sync_args.slice(0);
                        if (ftype)
                            args_call.push(_ovVr);

                        if (ov.deprecated)
                            sink.push('    DEPRECATED_SOON("' + cls + '.' + ov.name + '");\n');

                        if (ov.async) {
                            if (uses_async_template(fn) && !is_constructor(ov, def)) {
                                // The member pointer carries the overload
                                // selection, so mixed groups need neither the
                                // V nor the PICK bridge family.
                                var tpl_params = (ov.params || []).map(p => get_type(p, ov));
                                if (ftype)
                                    tpl_params.push(get_rtype(ov.type, ov.isarray, ov.name) + '&');
                                tpl_params.push('AsyncHandle');

                                var tpl_name = get_name(ov.name, ov, def);
                                var tpl_cast = ov.static
                                    ? `static_cast<result_t (*)(${tpl_params.join(', ')})>(&${cls}_base::${tpl_name})`
                                    : `static_cast<result_t (${cls}_base::*)(${tpl_params.join(', ')})>(&${cls}_base::${tpl_name})`;
                                var tpl_vals = args.length ? ', ' + args.join(', ') : '';
                                var tpl_ret = ftype ? ', ' + _ovVr : '';
                                var tpl_self = ov.static ? '' : 'pInst, ';
                                var tpl_cb = ftype
                                    ? `async_${ov.static ? 'static_' : ''}callback_value<${get_rtype(ov.type, ov.isarray, ov.name)}>`
                                    : `async_${ov.static ? 'static_' : ''}callback`;

                                sink.push(`    if (!cb.IsEmpty())\n        hr = ${tpl_cb}(cb, args, ${tpl_self}${tpl_cast}${tpl_vals});`);
                                sink.push(`    else`);
                                sink.push(`        hr = ${ftype ? (ov.static ? 'async_static_value' : 'async_member_value') : (ov.static ? 'async_static' : 'async_member')}(${ov.static ? '' : 'pInst, '}${tpl_cast}${tpl_ret}${tpl_vals});\n`);
                            } else {
                                var ac_args = args.slice(0);
                                if (ftype)
                                    ac_args.push(_ovVr);
                                args.push('cb');;
                                ([
                                    `    if (!cb.IsEmpty())\n        hr = ${(ov.static ? 'acb' : 'pInst->acb')}${_ovPfx}_${get_name(ov.name, ov, def)}(${args.join(', ')}, args);`,
                                    `    else`,
                                    `        hr = ${(ov.static ? 'ac' : 'pInst->ac')}${_ovPfx}_${get_name(ov.name, ov, def)}(${ac_args.join(', ')});\n`,
                                ]).forEach(line => sink.push(line))
                            }
                        } else {
                            if (is_constructor(ov, def))
                                args_call.push('args.This()');

                            if (ov.static || is_constructor(ov, def))
                                sink.push([
                                    `    hr = ${get_name(get_fname(ov, def), ov, def)}(${args_call.join(', ')});\n`,
                                ].join(''));
                            else
                                sink.push([
                                    `    hr = pInst->${get_name(get_fname(ov, def), ov, def)}(${args_call.join(', ')});\n`,
                                ].join(''));

                        }

                        if (vrSlot && ov.type)
                            sink.push(`    vr.set(std::move(${_ovVr}));\n`);

                        if (_mixed && !ov.type && !is_constructor(ov, def))
                            sink.push('    if (hr.ok())\n        hr = result_t::return_undefined();\n');
                    })
                }

                // Overloads that declare different return types share one
                // ReturnSlot over those types; a single type keeps the
                // historical layout. The type strings are deduplicated so an
                // overload pair that happens to agree stays on the old path.
                function retSlot(tp_overs) {
                    var seen = {}, list = [];

                    tp_overs.forEach(ov => {
                        if (!ov.type)
                            return;

                        var t = get_rtype(ov.type, ov.isarray, ov.name);
                        if (!seen[t]) {
                            seen[t] = true;
                            list.push(t);
                        }
                    });

                    return list.length > 1 ? `ReturnSlot<${list.join(', ')}>` : null;
                }

                var _fcCanon = fncallee_ovs.find(o => !!o.type);
                var _fcSlot = retSlot(fncallee_ovs);
                fncallee_ovs.slice(0, 1).forEach(ov => {
                    if (ov.static) {
                        txts.push(`inline void ${cls}_base::${get_stub_func_prefix(ov, def)}${get_name('_function', ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);
                        if (_fcSlot) txts.push(`    ${_fcSlot} vr;\n`);
                        else if (_fcCanon) txts.push(`    ${get_rtype(_fcCanon.type, _fcCanon.isarray, _fcCanon.name)} vr;\n`);
                    } else {
                        txts.push(`inline void ${cls}_base::${get_stub_func_prefix(ov, def)}${get_name(get_fname(ov, def), ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);

                        if (_fcSlot) txts.push(`    ${_fcSlot} vr;\n`);
                        else if (_fcCanon) txts.push(`    ${get_rtype(_fcCanon.type, _fcCanon.isarray, _fcCanon.name)} vr;\n`);

                        if (ov.async)
                            txts.push(`    ASYNC_METHOD_INSTANCE(${cls}_base);`);
                        else
                            txts.push(`    METHOD_INSTANCE(${cls}_base);`);
                    }

                    if (ov.async)
                        txts.push(`    ASYNC_METHOD_ENTER("${cls}");\n`);
                    else
                        txts.push(`    METHOD_ENTER();\n`);
                    make_ov_params(fncallee_ovs, false, txts, _fcSlot);

                    if (_fcCanon || _fcSlot) txts.push(ov.async ? '    ASYNC_METHOD_RETURN();\n}\n' : '    METHOD_RETURN();\n}\n');
                    else txts.push(ov.async ? '    ASYNC_METHOD_VOID();\n}\n' : '    METHOD_VOID();\n}\n');
                });

                new_ovs.slice(0, 1).forEach(ov => {
                    txts.push(`inline void ${cls}_base::${get_stub_func_prefix(ov, def)}${get_name('_new', ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);
                    txts.push('    CONSTRUCT_INIT();\n    __new(args);\n}\n');

                    txts.push(`inline void ${cls}_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);
                    txts.push(`    ${get_rtype(def.declare.name)} vr;\n`);
                    txts.push(`    CONSTRUCT_ENTER();\n`);
                    make_ov_params(new_ovs);
                    txts.push('    CONSTRUCT_RETURN();\n}\n');

                    var load_body = [];
                    make_ov_params(new_ovs, true, load_body);

                    txts.push(`inline result_t ${cls}_base::load(v8::Local<v8::Value> v, obj_ptr<${cls}_base>& retVal)\n{`);

                    if (load_body.length) {
                        txts.push(`    ${get_rtype(def.declare.name)} vr;\n`);
                        txts.push(`    LOAD_ENTER();\n`);
                        load_body.forEach(line => txts.push(line));
                        txts.push('    LOAD_RETURN();\n}\n');
                    } else {
                        // nothing is constructible from a value (every
                        // constructor takes the class itself, directly or
                        // among its union alternatives): a type mismatch, not
                        // a parameter-count error -- the caller decides what
                        // the value means
                        txts.push('    return result_t::type_mismatch();\n}\n');
                    }
                });

                // Check if any overload has Function as last parameter
                function hasLastParamFunction(ovs) {
                    return ovs.some(ov => {
                        if (ov.params && ov.params.length > 0) {
                            var lastParam = ov.params[ov.params.length - 1];
                            return lastParam.type === 'Function';
                        }
                        return false;
                    });
                }

                var _stCanon = static_ovs.find(o => !!o.type);
                var _stSlot = retSlot(static_ovs);
                const recorder_statics = record_exist();
                static_ovs.forEach(ov => {
                    if (recorder_statics.isRecorded(ov.name)) return;

                    txts.push(`inline void ${cls}_base::${get_stub_func_prefix(ov, def)}${get_name(get_fname(ov, def), ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);

                    if (_stSlot) txts.push(`    ${_stSlot} vr;\n`);
                    else if (_stCanon) txts.push(`    ${get_rtype(_stCanon.type, _stCanon.isarray, _stCanon.name)} vr;\n`);

                    if (ov.async) {
                        if (hasLastParamFunction(static_ovs))
                            txts.push(`    ASYNC_METHOD_ENTER_FUNC("${cls}.${ov.symbol}${ov.name}");\n`);
                        else
                            txts.push(`    ASYNC_METHOD_ENTER("${cls}.${ov.symbol}${ov.name}");\n`);
                    } else
                        txts.push(`    METHOD_ENTER();\n`);
                    make_ov_params(static_ovs, false, txts, _stSlot);

                    if (_stCanon || _stSlot) txts.push(ov.async ? '    ASYNC_METHOD_RETURN();\n}\n' : '    METHOD_RETURN();\n}\n');
                    else txts.push(ov.async ? '    ASYNC_METHOD_VOID();\n}\n' : '    METHOD_VOID();\n}\n');

                    recorder_statics.record(ov.name);
                });

                var _inCanon = inst_mem_ovs.find(o => !!o.type);
                var _inSlot = retSlot(inst_mem_ovs);
                const recorder_insts = record_exist();
                inst_mem_ovs.forEach(ov => {
                    if (recorder_insts.isRecorded(ov.name)) return;

                    txts.push(`inline void ${cls}_base::${get_stub_func_prefix(ov, def)}${get_name(get_fname(ov, def), ov, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);

                    if (_inSlot) txts.push(`    ${_inSlot} vr;\n`);
                    else if (_inCanon) txts.push(`    ${get_rtype(_inCanon.type, _inCanon.isarray, _inCanon.name)} vr;\n`);

                    if (ov.async) {
                        txts.push(`    ASYNC_METHOD_INSTANCE(${cls}_base);`);
                        if (hasLastParamFunction(inst_mem_ovs))
                            txts.push(`    ASYNC_METHOD_ENTER_FUNC("${cls}.${ov.symbol}${ov.name}");\n`);
                        else
                            txts.push(`    ASYNC_METHOD_ENTER("${cls}.${ov.symbol}${ov.name}");\n`);
                    } else {
                        txts.push(`    METHOD_INSTANCE(${cls}_base);`);
                        txts.push(`    METHOD_ENTER();\n`);
                    }
                    make_ov_params(inst_mem_ovs, false, txts, _inSlot);

                    if (_inCanon || _inSlot) txts.push(ov.async ? '    ASYNC_METHOD_RETURN();\n}\n' : '    METHOD_RETURN();\n}\n');
                    else txts.push(ov.async ? '    ASYNC_METHOD_VOID();\n}\n' : '    METHOD_VOID();\n}\n');

                    recorder_insts.record(ov.name);
                });
            }
        },
        "prop": {
            "declare": fn => {
                var fname = fn.name;
                var fstatic = fn.static;

                if (fname) {
                    var fns = "    ";

                    fns += fstatic ? "static " : "virtual ";
                    fns += "result_t get_";
                    fns += get_name(fname, fn, def);
                    fns += "(";

                    fns += prop_rtype(fn) + "& retVal";

                    fns += fstatic ? ");" : ") = 0;";

                    txts.push(fns);

                    if (!fn.readonly) {
                        fns = "    ";

                        fns += fstatic ? "static " : "virtual ";
                        fns += "result_t set_";
                        fns += get_name(fname, fn, def);
                        fns += "(";

                        fns += prop_setter_type(fn) + " newVal";

                        fns += fstatic ? ");" : ") = 0;";

                        txts.push(fns);

                    }
                }
            },
            "stub": fn => {
                var fname = fn.name;

                if (fname) {
                    txts.push(`    static void ${get_stub_func_prefix(fn, def)}get_${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`);
                    if (!fn.readonly)
                        txts.push(`    static void ${get_stub_func_prefix(fn, def)}set_${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`);
                }
            },
            "stub_func": fn => {
                var fname = fn.name;
                var fstatic = fn.static;

                txts.push(`inline void ${cls}_base::${get_stub_func_prefix(fn, def)}get_${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{\n    ${prop_rtype(fn)} vr;\n`);

                if (!fstatic)
                    txts.push(`    METHOD_INSTANCE(${cls}_base);`);
                txts.push(`    METHOD_ENTER();\n\n    METHOD_OVER(0, 0);\n`);

                if (fn.deprecated)
                    txts.push(`    DEPRECATED_SOON("${cls}.${fn.symbol}${fname}");\n`);

                if (fstatic)
                    txts.push(`    hr = get_${get_name(fname, fn, def)}(vr);\n`);
                else
                    txts.push(`    hr = pInst->get_${get_name(fname, fn, def)}(vr);\n`);
                txts.push(`    METHOD_RETURN();\n}\n`);

                if (!fn.readonly) {
                    txts.push(`inline void ${cls}_base::${get_stub_func_prefix(fn, def)}set_${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);
                    if (!fstatic)
                        txts.push(`    METHOD_INSTANCE(${cls}_base);`);
                    txts.push(`    METHOD_ENTER();\n\n    METHOD_OVER(1, 1);\n\n    ARG_NAMED(${prop_setter_vtype(fn)}, 0, "${fname}");\n`);

                    if (fn.deprecated)
                        txts.push(`    DEPRECATED_SOON("${cls}.${fn.symbol}${fname}");\n`);

                    if (fstatic)
                        txts.push(`    hr = set_${get_name(fname, fn, def)}(v0);\n`);
                    else
                        txts.push(`    hr = pInst->set_${get_name(fname, fn, def)}(v0);\n`);
                    txts.push(`    METHOD_VOID();\n}\n`);
                }

            }
        },
        "event": {
            "declare": () => { },
            "stub": fn => {
                var fname = fn.name;

                if (fname) {
                    txts.push(`    static void ${get_stub_func_prefix(fn, def)}get_on${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`);
                    if (!fn.readonly)
                        txts.push(`    static void ${get_stub_func_prefix(fn, def)}set_on${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args);`);
                }
            },
            "stub_func": fn => {
                var fname = fn.name;

                txts.push(`inline void ${cls}_base::${get_stub_func_prefix(fn, def)}get_on${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{\n    ${get_rtype("Function")} vr;\n`);

                txts.push(`    METHOD_INSTANCE(${cls}_base);`);
                txts.push(`    METHOD_ENTER();\n\n    METHOD_OVER(0, 0);\n`);

                if (fn.deprecated)
                    txts.push(`    DEPRECATED_SOON("${cls}.get_on${fname}");\n`);

                txts.push(`    hr = pInst->getListener("${fname}", vr);\n`);
                txts.push(`    METHOD_RETURN();\n}\n`);

                if (!fn.readonly) {
                    txts.push(`inline void ${cls}_base::${get_stub_func_prefix(fn, def)}set_on${get_name(fname, fn, def)}(const v8::FunctionCallbackInfo<v8::Value>& args)\n{`);
                    txts.push(`    METHOD_INSTANCE(${cls}_base);`);
                    txts.push(`    METHOD_ENTER();\n\n    METHOD_OVER(1, 1);\n\n    ARG_NAMED(${get_rtype("Function")}, 0, "on${fname}");\n`);

                    if (fn.deprecated)
                        txts.push(`    DEPRECATED_SOON("${cls}.set_on${fname}");\n`);

                    txts.push(`    hr = pInst->setListener("${fname}", v0);\n`);
                    txts.push(`    METHOD_VOID();\n}\n`);
                }

            }
        },
        "object": {
            "declare": () => { },
            "stub": () => { },
            "stub_func": () => { }
        },
        "const": {
            "declare": () => { },
            "stub": fn => { },
            "stub_func": fn => { }
        },
        "operator": {
            "declare": fn => {
                if (fn.index) {
                    fnNamed = fn;
                    txts.push(`    virtual result_t _named_getter(exlib::string property, ${prop_rtype(fn)}& retVal) = 0;`);
                    txts.push(`    virtual result_t _named_enumerator(v8::Local<v8::Array>& retVal) = 0;`);
                    if (!fn.readonly) {
                        txts.push(`    virtual result_t _named_setter(exlib::string property, ${prop_setter_type(fn)} newVal) = 0;`);
                        txts.push(`    virtual result_t _named_deleter(exlib::string property, v8::Local<v8::Boolean>& retVal) = 0;`);
                    }
                } else {
                    fnIndexed = fn;
                    txts.push(`    virtual result_t _indexed_getter(uint32_t index, ${prop_rtype(fn)}& retVal) = 0;`);
                    if (!fn.readonly) {
                        txts.push(`    virtual result_t _indexed_setter(uint32_t index, ${prop_setter_type(fn)} newVal) = 0;`);
                    }
                }
            },
            "stub": fn => {
                if (fn.index) {
                    txts.push("    static v8::Intercepted i_NamedGetter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Value>& args);");
                    txts.push("    static void i_NamedEnumerator(const v8::PropertyCallbackInfo<v8::Array>& args);");
                    if (!fn.readonly) {
                        txts.push("    static v8::Intercepted i_NamedSetter(v8::Local<v8::Name> property, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& args);");
                        txts.push("    static v8::Intercepted i_NamedDeleter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& args);");
                    }
                } else {
                    txts.push("    static v8::Intercepted i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args);");
                    if (!fn.readonly)
                        txts.push("    static v8::Intercepted i_IndexedSetter(uint32_t index, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<v8::Value>& args);");
                }
            },
            "stub_func": fn => {
                if (fn.index) {
                    txts.push(`inline v8::Intercepted ${cls}_base::i_NamedGetter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Value>& args)\n{\n    ${prop_rtype(fn)} vr;\n`);
                    txts.push(`    NAMED_METHOD_INSTANCE(${cls}_base);\n    PROPERTY_ENTER();\n`);
                    txts.push('    exlib::string k;\n    GetArgumentValue(isolate, property, k);\n    if (class_info().has(k.c_str()))\n        return v8::Intercepted::kNo;\n');
                    if (fn.deprecated)
                        txts.push(`    DEPRECATED_SOON("${cls}${fn.name}");\n`);
                    txts.push('    hr = pInst->_named_getter(k, vr);\n    if (hr.is_return_null())\n        return v8::Intercepted::kNo;\n');
                    txts.push('    NAMED_METHOD_RETURN();\n}\n');
                    txts.push(`inline void ${cls}_base::i_NamedEnumerator(const v8::PropertyCallbackInfo<v8::Array>& args)\n{\n    v8::Local<v8::Array> vr;\n`);
                    txts.push(`    METHOD_INSTANCE(${cls}_base);\n    PROPERTY_ENTER();\n`);
                    txts.push('    hr = pInst->_named_enumerator(vr);\n');
                    txts.push('    METHOD_RETURN1();\n}\n');

                    if (!fn.readonly) {
                        txts.push(`inline v8::Intercepted ${cls}_base::i_NamedSetter(v8::Local<v8::Name> property, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& args)\n{`);
                        txts.push(`    NAMED_METHOD_INSTANCE(${cls}_base);\n    PROPERTY_ENTER();\n`);
                        txts.push(`    PROPERTY_VAL(${prop_setter_type(fn)});\n    exlib::string k;\n    GetArgumentValue(isolate, property, k);\n    if (class_info().has(k.c_str()))\n        return v8::Intercepted::kNo;\n`);
                        if (fn.deprecated)
                            txts.push(`    DEPRECATED_SOON("${cls}${fn.name}");\n`);
                        txts.push('    hr = pInst->_named_setter(k, v0);\n    if (hr.is_return_null())\n        return v8::Intercepted::kNo;\n');
                        txts.push('    NAMED_METHOD_VOID();\n}\n');
                        txts.push(`inline v8::Intercepted ${cls}_base::i_NamedDeleter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& args)\n{\n    v8::Local<v8::Boolean> vr;\n`);
                        txts.push(`    NAMED_METHOD_INSTANCE(${cls}_base);\n    PROPERTY_ENTER();\n`);
                        txts.push('    exlib::string k;\n    GetArgumentValue(isolate, property, k);\n    if (class_info().has(k.c_str())) {\n        args.GetReturnValue().Set(v8::False(isolate->m_isolate));\n        return v8::Intercepted::kYes;\n    }\n');
                        txts.push('    hr = pInst->_named_deleter(k, vr);\n    METHOD_RETURN2();\n}\n');
                    }
                } else {
                    txts.push(`inline v8::Intercepted ${cls}_base::i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args)\n{`);
                    txts.push(`    ${prop_rtype(fn)} vr;\n`);
                    txts.push(`    NAMED_METHOD_INSTANCE(${cls}_base);\n    PROPERTY_ENTER();\n`);
                    if (fn.deprecated)
                        txts.push(`    DEPRECATED_SOON("${cls}${fn.name}");\n`);
                    txts.push('    hr = pInst->_indexed_getter(index, vr);\n    if (hr.is_return_null())\n        return v8::Intercepted::kNo;\n');
                    txts.push('    NAMED_METHOD_RETURN();\n}\n');

                    if (!fn.readonly) {
                        txts.push(`inline v8::Intercepted ${cls}_base::i_IndexedSetter(uint32_t index, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<v8::Value>& args)\n{`);
                        txts.push(`    NAMED_METHOD_INSTANCE(${cls}_base);\n    PROPERTY_ENTER();\n`);
                        if (fn.deprecated)
                            txts.push(`    DEPRECATED_SOON("${cls}${fn.name}");\n`);
                        txts.push(`    PROPERTY_VAL(${prop_setter_type(fn)});\n    hr = pInst->_indexed_setter(index, v0);\n`);
                        txts.push(`    NAMED_METHOD_VOID();\n}\n`);
                    }
                }
            }
        }
    };

    var txts = [];
    var refers = [];
    var headerSplitAt = -1;
    var usesNamedMap = false;
    var usesOrderedMap = false;
    var hasNew = false;
    var staticCallAsFunc = false;
    var callAsFunc = false;
    var fnIndexed = null;
    var fnNamed = null;

    // initialized before MAIN: the generation block calls collect_option_types
    var option_types_cache = null;
    // V8 handles that cannot cross the async phase; see builtin-types.json.
    var HANDLE_FIELD_TYPES = type_model.handleFieldTypes();

    // The generic handle types are also covered by check_generic_types: an
    // option record used by an async method may carry them because the gate
    // forces a whitelist entry (with a reason) for every one of their fields.
    // The other handles (Function/RegExp/Promise/TypedArray/ArrayBuffer) have
    // no field-level gate, so they stay rejected in async options.
    var GATE_MANAGED_HANDLE_TYPES = type_model.gateManagedHandleTypes();

    if (def.declare.type === 'struct') {
        gen_struct_header();
        return;
    }

    MAIN: {
        build_refer();

        gen_begin();

        gen_refer_cls();

        gen_cls();

        gen_declaration_tail();

        gen_option_types();

        gen_cls_info();

        gen_stub();

        gen_end();

        write_generated_header();
    }

    // `Iterator<T>` (`Iterator<XmlNode>` in the IDL) is a typing-only
    // refinement consumed by the d.ts; the C++ side always means the plain
    // `Iterator`, so generic arguments are stripped before any type lookup.
    function base_type(t) {
        return typeof t === 'string' ? t.replace(/<[^>]*>$/, '') : t;
    }

    function is_named_map(type) {
        return typeof type === 'string' && !!allDefs[type] && allDefs[type].declare.type === 'map';
    }

    function is_map_type(type) {
        return isInlineMapType(type) || is_named_map(type);
    }

    function is_map_array(type) {
        return typeof type === 'string' && type.slice(-2) === '[]' && is_map_type(type.slice(0, -2));
    }

    // The C++ value type of an inline map. It is the same mapping an array
    // element gets: a named map is its generated alias, a nested map recurses,
    // a named type is the class pointer and an array is std::vector<T>.
    function inline_map_value_cpp(type) {
        if (isInlineMapType(type))
            return map_cpp_type(type, false);

        if (typeof type === 'string' && type.slice(-2) === '[]')
            return `std::vector<${inline_map_value_cpp(type.slice(0, -2))}>`;

        if (is_named_map(type))
            return type;

        return typeMap[type] || `obj_ptr<${type}_base>`;
    }

    function map_cpp_type(type, isarray) {
        var base;
        if (isInlineMapType(type))
            base = `OrderedMap<${inline_map_value_cpp(mapValueType(type))}>`;
        else
            base = type;

        return isarray ? `std::vector<${base}>` : base;
    }

    // A parameter-position union (`Buffer|String`, see
    // plans/idl-union-types-2026-10-02.md) becomes a class-level alias over
    // `std::variant`: the ARG / OPT_ARG / ASYNC_* macros split their arguments
    // on commas, so the variant type is never written inline. The alias is
    // named after the parameter it belongs to — `Union_<member>_<param>`,
    // e.g. `Union_deflate_data` — so a hand-written implementation signature
    // reads as the function's own vocabulary. Identical unions are
    // deliberately NOT shared: every parameter gets its own alias, even when
    // the variant type is the same (user decision, plan §3.7).
    function union_alias(ov, p) {
        if (!ov)
            throw new Error(`[gen_code] the union parameter '${p.name}' has no member context to derive its alias from`);

        return 'Union_' + [ov.name, p.name]
            .map(n => String(n).replace(/[^A-Za-z0-9_]/g, '_'))
            .join('_');
    }

    // The alias of a return-position union. Every overload of one member
    // shares its return type (the generator enforces that), so the member name
    // identifies the alias.
    function return_union_alias(ownerName) {
        return 'Union_' + String(ownerName).replace(/[^A-Za-z0-9_]/g, '_') + '_ret';
    }

    // A property or an index operator may report a missing value
    // (`readonly XmlNode|Null firstChild;`): the getter carries the union, so
    // the alias is named after the getter the generator emits for it (the
    // setter, if any, takes a single value type instead).
    function prop_union_owner(fn) {
        if (fn.memType === 'operator')
            return 'get_' + (fn.index ? 'named' : 'indexed');
        return 'get_' + get_name(fn.name, fn, def);
    }

    // The C++ getter type of a property. A nullable-only property declares its
    // *typing* surface in the union (`String|Null` means "the getter may yield
    // null"); the C++ side keeps the single value type and signals the empty
    // answer with return_null()/return_undefined(), exactly as it did before
    // the union was declared. Only a union with several value alternatives
    // keeps a std::variant.
    function prop_rtype(fn) {
        if (fn.readonly || !isUnion(fn.type))
            return get_rtype(fn.type, fn.isarray, prop_union_owner(fn));

        var alts = splitUnion(fn.type).filter(alt => alt !== 'Null' && alt !== 'Undefined');
        if (alts.length !== 1)
            return get_rtype(fn.type, fn.isarray, prop_union_owner(fn));
        return get_type({ type: alts[0], isarray: fn.isarray });
    }

    // The value a property setter takes: `Null` / `Undefined` are read-only
    // alternatives (a member may report "nothing", but a setter cannot take
    // nothing), so they are dropped. One alternative must remain: a multi-type
    // setter has no converter of its own yet.
    function prop_setter_type(fn) {
        if (!isUnion(fn.type))
            return get_type(fn);

        var alts = splitUnion(fn.type).filter(alt => alt !== 'Null' && alt !== 'Undefined');
        if (alts.length !== 1)
            throw new Error(`[gen_code] the settable property '${fn.name}' cannot keep the union '${fn.type}': a setter takes one value type (drop the extra alternatives or make the property readonly)`);
        return get_type({ type: alts[0], isarray: fn.isarray });
    }

    // The value-conversion type of a property setter: the same single
    // alternative prop_setter_type() keeps, spelled as the conversion glue
    // declares its slot (`obj_ptr<T>` rather than the raw `T*` of the
    // hand-written signature).
    function prop_setter_vtype(fn) {
        if (!isUnion(fn.type))
            return get_vtype(fn);

        var alts = splitUnion(fn.type).filter(alt => alt !== 'Null' && alt !== 'Undefined');
        if (alts.length !== 1)
            throw new Error(`[gen_code] the settable property '${fn.name}' cannot keep the union '${fn.type}': a setter takes one value type (drop the extra alternatives or make the property readonly)`);
        return get_vtype({ type: alts[0], isarray: fn.isarray, name: fn.name });
    }

    /**
     * One union alternative as its C++ variant member. `Handler[]` is the
     * vector of the elements the value-array converter builds (the runtime
     * converts each element on its own, see GetArgumentValue(std::vector<T>&)).
     */
    function union_variant(alt, isReturn) {
        if (is_map_type(alt))
            return map_cpp_type(alt, false);

        if (is_map_array(alt))
            return map_cpp_type(alt.slice(0, -2), true);

        // `Null` / `Undefined` are return-union alternatives only: a member
        // that may report "nothing" spells it in the union, and the d.ts can
        // then say `| null` / `| undefined` instead of `any`.
        if (alt === 'Null') {
            if (!isReturn)
                throw new Error(`[gen_code] 'Null' is a return-union alternative only`);
            return 'std::nullptr_t';
        }

        if (alt === 'Undefined') {
            if (!isReturn)
                throw new Error(`[gen_code] 'Undefined' is a return-union alternative only`);
            return 'std::monostate';
        }

        if (is_named_struct(alt))
            // An options record is an object with a load() implementation, so
            // it can be one alternative of a variant (`SemVerOptions|Boolean`).
            // The generic obj_ptr converter dispatches to its load().
            return `obj_ptr<${alt}>`;

        // An array of a union (`(Buffer|Null)[]`) is a vector of an inline
        // variant. Return positions may include Null/Undefined alternatives;
        // parameters use the same element converter, so the vector is loadable.
        if (isUnionArray(alt)) {
            return `std::vector<std::variant<${union_variants(unionArrayInner(alt), isReturn).join(', ')}>>`;
        }

        if (typeof alt === 'string' && alt.length > 2 && alt.slice(-2) === '[]') {
            var inner = base_type(alt.slice(0, -2));
            // An array of a named record is a valid alternative: the element
            // converter loads each record, so the value is a vector of them
            // (`StringMap|SubjectAttribute[]` accepts the map form and the
            // ordered form of the same option).
            if (is_named_struct(inner))
                return `std::vector<obj_ptr<${inner}>>`;
            return `std::vector<${typeMap[inner] || (`obj_ptr<${inner}_base>`)}>`;
        }

        var t = base_type(alt);
        return typeMap[t] || (`obj_ptr<${t}_base>`);
    }

    function union_variants(type, isReturn) {
        return splitUnion(type).map(alt => union_variant(alt, isReturn));
    }

    // A nullable-only union has exactly one value alternative. The C++ side
    // does not need a std::variant or a Union_* alias for it: the method or
    // getter reports "nothing there" with result_t's return_null/undefined
    // signal, exactly like the writable-property path already does. The
    // signature names the bare value type instead.
    function nullable_only_bare_type(type, isReturn) {
        if (!isUnion(type) || !isNullableOnly(type))
            return null;

        var values = splitUnion(type).filter(alt => alt !== 'Null' && alt !== 'Undefined');
        return values.length === 1 ? union_variant(values[0], isReturn) : null;
    }

    // A field of a return record whose type carries a `Null` or `Undefined`
    // alternative starts as that alternative. The generated to_value() writes
    // every field, and a default-constructed std::variant holds its first
    // alternative instead - an empty string, or a null obj_ptr that the value
    // converter would dereference.
    function ret_field_init(item) {
        if (!isUnion(item.type))
            return '';

        var alts = splitUnion(item.type);
        if (alts.indexOf('Undefined') >= 0)
            return '{std::monostate{}}';
        if (alts.indexOf('Null') >= 0)
            return '{std::nullptr_t{}}';
        return '';
    }

    function collect_union_types() {
        var unions = {};

        def.members.forEach(fn => {
            // event parameters are typing-only (d.ts / docs): they never reach
            // the member codegen, so a union there needs no std::variant alias
            // (see plans/idl-event-types-2026-10-03.md)
            if (fn.memType === 'event')
                return;

            // A property or index operator may report a missing value: only
            // the getter carries the union, and it names the alias. An array of
            // a union (`(Stream|Null)[]`) declares the alias of its element
            // type: the getter's C++ type is then a vector of it.
            if (fn.memType === 'prop' || fn.memType === 'operator') {
                // A nullable-only property already takes the bare value type
                // and signals null/undefined through result_t (prop_rtype);
                // it declares no variant alias.
                if (isUnion(fn.type) && isNullableOnly(fn.type))
                    return;

                if (isUnionArray(fn.type) && isNullableOnly(unionArrayInner(fn.type)))
                    return;

                if (!isUnion(fn.type) && !isUnionArray(fn.type))
                    return;

                var propElem = isUnionArray(fn.type) ? unionArrayInner(fn.type) : fn.type;
                var propAlias = return_union_alias(prop_union_owner(fn));
                var propSeen = unions[propAlias];

                if (propSeen) {
                    if (propSeen.type !== propElem)
                        throw new Error(`[gen_code] property union alias '${propAlias}' maps two different unions ('${propSeen.type}' vs '${propElem}') on '${def.declare.name}'`);
                } else
                    unions[propAlias] = {
                        alias: propAlias,
                        type: propElem,
                        variants: union_variants(propElem, true),
                        loadVariants: null,
                    };
                return;
            }

            (fn.overs || []).forEach(ov => {
                (ov.params || []).forEach(p => {
                    // `(A|B)[]` is an array of a union: the alias names the
                    // element variant and the parameter type wraps it in a
                    // vector, so the C++ signature has no inline comma that
                    // the ARG macro would split on.
                    if (isUnionArray(p.type)) {
                        var inner = unionArrayInner(p.type);
                        var arrAlias = union_alias(ov, p);
                        var arrExisting = unions[arrAlias];

                        if (arrExisting) {
                            if (arrExisting.type !== inner)
                                throw new Error(`[gen_code] union alias '${arrAlias}' maps two different unions ('${arrExisting.type}' vs '${inner}') on '${def.declare.name}'; rename one of the parameters`);
                            return;
                        }

                        unions[arrAlias] = {
                            alias: arrAlias,
                            type: inner,
                            variants: union_variants(inner, false),
                            loadVariants: null,
                        };
                        return;
                    }

                    if (!isUnion(p.type))
                        return;

                    var alias = union_alias(ov, p);
                    var existing = unions[alias];

                    if (existing) {
                        // the same name with the same union is one alias; two
                        // different unions under one name must be fixed in the
                        // IDL (rename the parameter)
                        if (existing.type !== p.type)
                            throw new Error(`[gen_code] union alias '${alias}' maps two different unions ('${existing.type}' vs '${p.type}') on '${def.declare.name}'; rename one of the parameters`);
                        return;
                    }

                    var alts = splitUnion(p.type);

                    unions[alias] = {
                        alias: alias,
                        type: p.type,
                        variants: union_variants(p.type),
                        loadVariants: is_self_ctor_union(ov, p)
                            ? union_variants(alts.filter(a => a !== def.declare.name).join('|'))
                            : null,
                    };
                });

                // A return-position union is a variant the implementation fills
                // (`retVal = path` / `retVal = buffer`) and GetReturnValue hands
                // back as either form. An array of a union (`(Buffer|Null)[]`)
                // declares the alias of its element type instead: the return
                // type is a vector of it (get_rtype).
                if (isUnion(ov.type) || isUnionArray(ov.type)) {
                    var retElem = isUnionArray(ov.type) ? unionArrayInner(ov.type) : ov.type;

                    // A nullable-only return is a bare value plus result_t's
                    // return_null/undefined marker: no alias to declare.
                    if (isNullableOnly(retElem))
                        return;

                    var retAlias = return_union_alias(ov.name);
                    var seen = unions[retAlias];

                    if (seen) {
                        if (seen.type !== retElem)
                            throw new Error(`[gen_code] return union alias '${retAlias}' maps two different unions ('${seen.type}' vs '${retElem}') on '${def.declare.name}'`);
                    } else
                        unions[retAlias] = {
                            alias: retAlias,
                            type: retElem,
                            variants: union_variants(retElem, true),
                            loadVariants: null,
                        };
                }
            });
        });

        return unions;
    }

    // A struct-typed parameter is an options record (see the IDL `(...)`
    // form). It becomes one concrete class per (owner, member, parameter), so
    // a repeated shape is shared by the overloads of that member and two
    // different shapes cannot collide silently.
    function is_struct_param(p) {
        return Array.isArray(p.type);
    }

    // Record whether a signature/field type needs the map headers. The type
    // walk is the dependency data; no generated text is scanned.
    function scan_map_types(type) {
        if (Array.isArray(type)) {
            type.forEach(f => scan_map_types(f.type));
            return;
        }
        if (typeof type !== 'string')
            return;
        if (isUnion(type)) {
            splitUnion(type).forEach(scan_map_types);
            return;
        }
        if (isUnionArray(type)) {
            scan_map_types(unionArrayInner(type));
            return;
        }

        var base = type.replace(/\s*<.*$/, '').trim();
        if (isInlineMapType(type)) {
            usesOrderedMap = true;
            scan_map_types(mapValueType(type));
            return;
        }
        if (is_named_map(base)) {
            // Recursive maps are already visible through object.h -> utils.h
            // -> MapTypes.h; only the plain aliases need a local include.
            if (!RECURSIVE_MAPS.has(base))
                usesNamedMap = true;
            return;
        }
        if (is_map_array(base)) {
            usesOrderedMap = true;
            scan_map_types(base.slice(0, -2));
            return;
        }
        if (is_map_type(base)) {
            usesOrderedMap = true;
            return;
        }
        if (base.slice(-2) === '[]')
            scan_map_types(base.slice(0, -2));
    }

    function is_named_struct(type) {
        return typeof type === 'string' && !!allDefs[type] && allDefs[type].declare.type === 'struct';
    }

    // A union may carry an options record as one alternative
    // (`SemVerOptions|Boolean`). The record still owns the native default:
    // an absent argument means the empty options object, not a bare JS object.
    function named_struct_alternative(type) {
        if (!isUnion(type))
            return null;
        var alts = splitUnion(type);
        for (var i = 0; i < alts.length; i++) {
            var name = alts[i].slice(-2) === '[]' ? alts[i].slice(0, -2) : alts[i];
            if (is_named_struct(name))
                return name;
        }
        return null;
    }

    function option_owner(ov) {
        return ov.sourceClass || cls;
    }

    function option_name_part(n) {
        return String(n).replace(/[^A-Za-z0-9_]/g, '_');
    }

    function option_type_name(ov, p) {
        return 'Options_' + [option_owner(ov), ov.name, p.name]
            .map(option_name_part)
            .join('_');
    }

    // A named/inline map is only a V8-handle field when one of its value
    // alternatives is a handle. HeaderMap (string/array/number/boolean/date),
    // StringMap and KVMap (Buffer is owned) are safe in async options;
    // EventMap/HandlerMap/ValueMap are not.
    function map_type_has_handle(name, stack) {
        if (isInlineMapType(name))
            return map_value_has_handle(mapValueType(name), stack);

        var md = allDefs[name];
        if (!md || md.declare.type !== 'map')
            return true;
        if (stack.indexOf(name) >= 0)
            return false;

        return map_value_has_handle(md.valueType, stack.concat(name));
    }

    function map_value_has_handle(type, stack) {
        if (isInlineMapType(type))
            return map_value_has_handle(mapValueType(type), stack);

        if (typeof type === 'string' && type.slice(-2) === '[]')
            return map_value_has_handle(type.slice(0, -2), stack);

        if (isUnion(type))
            return splitUnion(type).some(t => map_value_has_handle(t, stack));

        if (is_map_type(type))
            return map_type_has_handle(type, stack);

        if (is_named_struct(type))
            return struct_has_handle(type, stack);

        return !!HANDLE_FIELD_TYPES[base_type(type)];
    }

    function is_handle_field_type(type, stack) {
        if (is_map_type(type))
            return map_type_has_handle(type, stack || []);

        if (typeof type === 'string' && type.slice(-2) === '[]' && is_map_type(type.slice(0, -2)))
            return map_type_has_handle(type.slice(0, -2), stack || []);

        var bt = base_type(type);
        if (bt.slice(-2) === '[]')
            bt = base_type(bt.slice(0, -2));
        return !!HANDLE_FIELD_TYPES[bt];
    }

    function struct_has_handle(name, stack) {
        if (stack.indexOf(name) >= 0)
            return false;

        var sd = allDefs[name];
        if (!sd || sd.declare.type !== 'struct')
            return false;

        return (sd.fields || []).some(item => field_has_handle(item, stack.concat(name)));
    }

    function map_value_type(name) {
        var md = allDefs[name];
        if (md && md.declare.type === 'map')
            return md.valueType;
        return mapValueType(name);
    }

    function is_blocked_handle_type(type, stack) {
        if (is_map_type(type))
            return map_value_has_blocked_handle(map_value_type(type), stack || []);

        if (typeof type === 'string' && type.slice(-2) === '[]')
            return is_blocked_handle_type(type.slice(0, -2), stack);

        if (isUnion(type))
            return splitUnion(type).some(t => is_blocked_handle_type(t, stack));

        if (is_named_struct(type))
            return struct_has_blocked_handle(type, stack || []);

        var bt = base_type(type);
        if (!HANDLE_FIELD_TYPES[bt])
            return false;

        return !GATE_MANAGED_HANDLE_TYPES[bt];
    }

    function field_has_blocked_handle(item, stack) {
        if (is_map_type(item.type))
            return map_value_has_blocked_handle(map_value_type(item.type), stack || []);

        if (Array.isArray(item.type))
            return item.type.some(f => field_has_blocked_handle(f, stack));

        return is_blocked_handle_type(item.type, stack);
    }

    function map_value_has_blocked_handle(type, stack) {
        if (isInlineMapType(type))
            return map_value_has_blocked_handle(mapValueType(type), stack);

        if (typeof type === 'string' && type.slice(-2) === '[]')
            return map_value_has_blocked_handle(type.slice(0, -2), stack);

        if (isUnion(type))
            return splitUnion(type).some(t => map_value_has_blocked_handle(t, stack));

        if (is_map_type(type))
            return map_value_has_blocked_handle(map_value_type(type), stack);

        if (is_named_struct(type))
            return struct_has_blocked_handle(type, stack);

        var bt = base_type(type);
        if (!HANDLE_FIELD_TYPES[bt])
            return false;

        return !GATE_MANAGED_HANDLE_TYPES[bt];
    }

    function struct_has_blocked_handle(name, stack) {
        if (stack.indexOf(name) >= 0)
            return false;

        var sd = allDefs[name];
        if (!sd || sd.declare.type !== 'struct')
            return false;

        return (sd.fields || []).some(item => field_has_blocked_handle(item, stack.concat(name)));
    }

    function field_has_handle(item, stack) {
        if (is_map_type(item.type))
            return map_type_has_handle(item.type, stack || []);

        if (Array.isArray(item.type))
            return item.type.some(f => field_has_handle(f, stack));

        if (isUnion(item.type))
            return splitUnion(item.type).some(t => is_handle_field_type(t, stack));

        if (is_named_struct(item.type))
            return struct_has_handle(item.type, stack || []);

        return is_handle_field_type(item.type, stack);
    }

    function nested_option_name(parentName, fieldName) {
        return parentName + '_' + option_name_part(fieldName);
    }

    function collect_struct(list, name, p, ov) {
        // D6 first: the same shape can be reached by a sync and an async
        // overload, and the async one must be rejected even if the sync one
        // already registered the class.
        if (ov.async) {
            var bad = p.type.find(item => field_has_blocked_handle(item, []));
            if (bad)
                throw new Error(`[gen_code] async option '${name}' field '${bad.name}' is a V8 handle without gate management; only Value/Variant/Object/Array are allowed in async records, because check_generic_types requires a whitelist entry for each of their fields`);
        }

        var shape = JSON.stringify(p.type);
        if (list[name]) {
            if (list[name].shape !== shape)
                throw new Error(`[gen_code] struct option '${name}' maps two different shapes on '${def.declare.name}'; rename one of the parameters`);
            return;
        }

        // Children first: the parent's field type names the child class, and a
        // definition ordered parent-first would leave the field type
        // incomplete at the point the parent class is laid out.
        p.type.forEach(item => {
            if (Array.isArray(item.type))
                collect_struct(list, nested_option_name(name, item.name), { type: item.type }, ov);
        });

        list[name] = { name: name, p: p, ov: ov, shape: shape };
    }

    function collect_option_types() {
        if (option_types_cache)
            return option_types_cache;

        var list = {};
        def.members.forEach(fn => {
            (fn.overs || [fn]).forEach(ov => {
                // parent overloads are generated in the parent header with
                // their own option class; the child header only refers to it
                if (option_owner(ov) !== cls)
                    return;

                (ov.params || []).forEach(p => {
                    if (is_named_struct(p.type)) {
                        if (ov.async && struct_has_blocked_handle(p.type, []))
                            throw new Error(`[gen_code] async option '${p.name}' refers to struct '${p.type}' with a V8 handle field without gate management; only Value/Variant/Object/Array are allowed in async records, because check_generic_types requires a whitelist entry for each of their fields`);
                        return;
                    }

                    if (is_struct_param(p))
                        collect_struct(list, option_type_name(ov, p), p, ov);
                });
            });
        });

        option_types_cache = list;
        return list;
    }

    function option_field_initializer(item, ownerCls) {
        if (!item.default)
            return '';

        if (item.default.const !== undefined) {
            var c = item.default.const;
            if (Array.isArray(c))
                return ' = ' + c[0] + '_base::C_' + c[1];
            if (!ownerCls)
                throw new Error(`[gen_code] struct field '${item.name}' uses the unqualified constant '${c}'; qualify it as module.CONST`);
            return ' = ' + ownerCls + '_base::C_' + c;
        }

        var v = item.default.value;
        if (v === undefined || v === null)
            return '';

        // values that need an isolate, or mean "not provided", cannot be
        // field initializers; the field stays disengaged and the native code
        // treats absence as the documented default
        if (v === 'NULL' || v.indexOf('v8::') === 0)
            return '';

        if (item.type === 'Long' && /^-?\d+$/.test(v))
            return ' = ' + v + 'LL';

        if ((item.type === 'Int64' || item.type === 'UInt64') && /^-?\d+$/.test(v))
            return ' = ' + item.type + '(' + v + (item.type === 'Int64' ? 'LL' : 'ULL') + ')';

        return ' = ' + v;
    }

    function option_param_type(ov, p, by_ref) {
        var name = option_type_name(ov, p);
        if (!p.isarray)
            return by_ref ? `${name}*` : `obj_ptr<${name}>`;
        return by_ref ? `std::vector<obj_ptr<${name}>>&` : `std::vector<obj_ptr<${name}>>`;
    }

    function get_type(p, ov) {
        if (base_type(p.type) === 'Self')
            throw new Error(`[gen_code] 'Self' is a member return type only, got the parameter '${p.name}'`);

        if (is_map_type(p.type))
            return map_cpp_type(p.type, !!p.isarray) + '&';
        if (is_map_array(p.type))
            return map_cpp_type(p.type.slice(0, -2), true) + '&';
        if (is_struct_param(p))
            return option_param_type(ov, p, true);
        if (is_named_struct(p.type))
            return p.isarray ? `std::vector<obj_ptr<${p.type}>>&` : `${p.type}*`;
        if (isUnion(p.type)) {
            var alias = union_alias(ov, p);
            return p.isarray ? `std::vector<${alias}>&` : alias;
        }

        if (isUnionArray(p.type))
            return `std::vector<${union_alias(ov, p)}>`;

        var t = base_type(p.type);
        if (p.isarray)
            return `std::vector<${typeMap[t] || (`obj_ptr<${t}_base>`)}>&`;
        return typeMap[t] || (t + "_base*");
    }

    // A constructor union that carries the class itself (`Object|Array|Headers`
    // on Headers) also gets a selfless alias, used by load(): the value is not
    // an instance of the class, so the self alternative can only call load()
    // again and recurse. Only when the union is the constructor's *sole*
    // parameter: the wrapper forwards the one converted value, so with a second
    // parameter (`UrlObject(String url, String|UrlObject base)`) there would be
    // no `_new` overload to call - `load()` reaches that constructor through
    // its plain parameters instead (the url string and the defaulted base).
    function is_self_ctor_union(ov, p) {
        return is_constructor(ov, def) && !p.isarray && (ov.params || []).length === 1 &&
            splitUnion(p.type).indexOf(def.declare.name) >= 0;
    }

    function get_vtype(p, ov, is_load = false) {
        if (base_type(p.type) === 'Self')
            throw new Error(`[gen_code] 'Self' is a member return type only, got '${p.name}'`);

        if (is_map_type(p.type))
            return map_cpp_type(p.type, !!p.isarray);
        if (is_map_array(p.type))
            return map_cpp_type(p.type.slice(0, -2), true);
        if (is_struct_param(p))
            return option_param_type(ov, p, false);
        if (is_named_struct(p.type))
            return p.isarray ? `std::vector<obj_ptr<${p.type}>>` : `obj_ptr<${p.type}>`;
        if (isUnion(p.type)) {
            var alias = union_alias(ov, p);
            // load()’s conversion drops the self alternative: the value is not
            // an instance of the class, so converting it into the class again
            // can only recurse (see the `_load` alias and its bridging _new).
            // The same predicate as the alias emission, or the load body would
            // name an alias that was never declared.
            if (is_load && is_self_ctor_union(ov, p))
                alias += '_load';
            return p.isarray ? `std::vector<${alias}>` : alias;
        }

        if (isUnionArray(p.type))
            return `std::vector<${union_alias(ov, p)}>`;

        var bt = base_type(p.type);
        var t = typeMap[bt] || (`obj_ptr<${bt}_base>`);
        if (p.isarray)
            t = `std::vector<${t}>`;
        return t;
    }

    // `isarray` is `true` for one array level and the depth for the nested
    // member/property form (`String[][]`); the field rules pass
    // `arrayDepth || isarray`, so both spellings reach the same wrap.
    function array_depth(isarray) {
        if (typeof isarray === 'number')
            return isarray;
        return isarray ? 1 : 0;
    }

    function wrap_array(base, depth) {
        while (depth-- > 0)
            base = `std::vector<${base}>`;
        return base;
    }

    function get_rtype(t, isarray, ownerName) {
        var depth = array_depth(isarray);

        if (is_map_type(t)) {
            if (depth > 1)
                throw new Error(`[gen_code] the map type '${t}' supports one array level, got ${depth}`);
            return map_cpp_type(t, depth > 0);
        }
        if (is_map_array(t))
            return map_cpp_type(t.slice(0, -2), true);

        if (Array.isArray(t))
            return wrap_array(`obj_ptr<${t.name}>`, depth);

        // A named struct in a return position also emits the output side of the
        // record (to_value/to_args, see gen_struct_header), so it can be
        // returned, stored in a vector or be one alternative of a union. A
        // struct used only as a parameter keeps its load()-only class.
        if (is_named_struct(t))
            return wrap_array(`obj_ptr<${t}>`, depth);

        // A nullable-only return (`String|Null`) is the bare value: the
        // implementation reports the missing value with
        // result_t::return_null()/return_undefined(), so no variant alias is
        // needed.
        if (isUnion(t)) {
            if (depth)
                throw new Error(`[gen_code] a union cannot be an array type ('${t}')`);

            var bare = nullable_only_bare_type(t, true);
            if (bare)
                return bare;

            // A return-position union with several value alternatives
            // (`String|Buffer`) becomes the class-level `std::variant` alias
            // its member declares, because the ASYNC_* macros and the virtual
            // declarations split their arguments on commas
            // (`Union_readlink_ret`). The alias itself is collected by
            // collect_union_types().
            if (!ownerName)
                throw new Error(`[gen_code] the union return type '${t}' needs its member name to name the std::variant alias`);
            return return_union_alias(ownerName);
        }

        // `(A|B)[]` (an mget's reply list, a fixed stdio table) is a plain
        // array whose elements are the union. A nullable-only element
        // (`(Buffer|Null)[]`) is the bare value type per element; otherwise
        // the element alias is the same one a bare `A|B` return would use
        // (`Union_mget_ret`), and the implementation pushes one alternative
        // per element.
        if (isUnionArray(t)) {
            if (depth)
                throw new Error(`[gen_code] '${t}' already declares its array: drop the member's own '[]'`);

            var elemBare = nullable_only_bare_type(unionArrayInner(t), true);
            if (elemBare)
                return `std::vector<${elemBare}>`;

            if (!ownerName)
                throw new Error(`[gen_code] the union-element array '${t}' needs its member name to name the std::variant alias`);
            return `std::vector<${return_union_alias(ownerName)}>`;
        }

        // `Self` is the receiver: the object the call was made on. JSTrigger
        // hands back the same V8 handle an `Object` return does, so the C++
        // side is the existing one and only the d.ts changes (it says `this`).
        if (t === 'Self') {
            if (depth)
                throw new Error(`[gen_code] 'Self' cannot be an array type`);
            return 'v8::Local<v8::Object>';
        }

        var bt = base_type(t);
        var baseType = typeMap[bt] || (`obj_ptr<${bt}_base>`);
        return wrap_array(baseType, depth);
    }

    // The call operator: the IDL member named `operator` (idl-def.pegjs) marks
    // an object that is callable - a module (`test(...)`) or the instances of a
    // class (`util.debuglog(section)(msg)`). The C++ entry point keeps the
    // historical name `_function`.
    function is_call(fn, def) {
        return idl_model.memberKindOf(fn, def.declare) === 'call';
    }

    function is_constructor(fn, def) {
        return idl_model.memberKindOf(fn, def.declare) === 'constructor';
    }

    function get_fname(fn, def) {
        if (is_constructor(fn, def)) return '_new'
        if (is_call(fn, def)) return '_function'

        return idl_model.cppName(fn.name)
    }

    function collect_parent_overloads(methodName, def) {
        var parentOverloads = [];

        // Check if this method exists in current class (indicating it's overridden)
        var isOverridden = def.members.some(m =>
            m.memType === "method" &&
            m.name === methodName &&
            !m.static &&
            idl_model.memberKindOf(m, def.declare) !== 'constructor'
        );

        if (!isOverridden || !def.declare.extend) {
            return parentOverloads;
        }

        // For 'object' class, we need to handle it specially since it might not be in allDefs
        if (idl_model.isRootBase(def)) {
            // object class has toString() method with no parameters
            if (methodName === 'toString') {
                var objectToStringOver = {
                    name: 'toString',
                    memType: 'method',
                    params: [],
                    type: 'String',
                    inherit: true,
                    sourceClass: 'object'
                };
                parentOverloads.push(objectToStringOver);
            }
            return parentOverloads;
        }

        if (!allDefs[def.declare.extend]) {
            return parentOverloads;
        }

        var parentDef = allDefs[def.declare.extend];
        var parentMethod = parentDef.members.find(m =>
            m.memType === "method" &&
            m.name === methodName &&
            !m.static &&
            idl_model.memberKindOf(m, parentDef.declare) !== 'constructor'
        );

        if (parentMethod && parentMethod.overs) {
            parentMethod.overs.forEach(parentOver => {
                // Only add parent overloads that don't exist in current class
                var existsInCurrent = def.members.some(m =>
                    m.memType === "method" &&
                    m.name === methodName &&
                    m.overs && m.overs.some(ov =>
                        ov.params && parentOver.params &&
                        ov.params.length === parentOver.params.length &&
                        ov.params.every((p, i) =>
                            parentOver.params[i] &&
                            p.type === parentOver.params[i].type
                        )
                    )
                );

                if (!existsInCurrent) {
                    var inheritedOver = JSON.parse(JSON.stringify(parentOver));
                    inheritedOver.inherit = true;
                    inheritedOver.sourceClass = parentDef.declare.name;
                    parentOverloads.push(inheritedOver);
                }
            });
        }

        return parentOverloads;
    }

    function vary_overs(fn, def) {
        var fncallee_ovs = fn.overs.filter(ov => is_call(ov, def));
        var new_ovs = fn.overs.filter(ov => is_constructor(ov, def));
        var static_ovs = fn.overs.filter(ov => !!ov.static && !is_constructor(ov, def) && !is_call(ov, def));
        var inst_mem_ovs = fn.overs.filter(ov => !ov.static && !is_constructor(ov, def) && !is_call(ov, def));

        // For instance methods, also include parent class overloads
        if (inst_mem_ovs.length > 0) {
            var parentOverloads = collect_parent_overloads(fn.name, def);
            inst_mem_ovs = inst_mem_ovs.concat(parentOverloads);
        }

        return {
            fncallee_ovs,
            new_ovs,
            static_ovs,
            inst_mem_ovs,
        }
    }

    function get_name(fname, fn, def) {
        var base = idl_model.cppName(fname)

        if (fn.static) return base
        if (is_call(fn, def)) return base
        if (is_constructor(fn, def)) return base
        if (fn.symbol)
            return `symbol_${base}`;

        return base
    }

    // A member already covered by AsyncCallTemplates.h generates no ASYNC_*
    // macro: the stub calls the template directly with the member pointer.
    function uses_async_template(fn) {
        return ASYNC_TEMPLATE_MEMBERS.has(`${def.declare.name}.${fn.name}`);
    }

    function get_stub_func_prefix(fn, def) {
        var base = 's_'

        if (is_call(fn, def)) return base
        if (is_constructor(fn, def)) return base
        if (fn.static) return `${base}static_`

        return base
    }

    function generated_header_comment() {
        return [
            '/***************************************************************************',
            ' *                                                                         *',
            ' *   This file was automatically generated using idlc.js                   *',
            ' *   PLEASE DO NOT EDIT!!!!                                                *',
            ' *                                                                         *',
            ' ***************************************************************************/',
            ''
        ].join('\n');
    }

    function gen_begin(extraIncludes) {
        txts.push(generated_header_comment());

        txts.push(`#pragma once\n`);

        txts.push("/**\n @author Leo Hoo <lion@9465.net>\n */\n");

        txts.push('#include "../object.h"');
        // Headers that only need the map aliases pull in their declaration;
        // the decision is the type walk in build_refer(), not a text scan.
        if (usesNamedMap || usesOrderedMap)
            txts.push('#include "../OrderedMap.h"');
        if (usesNamedMap)
            txts.push('#include "ifs/MapTypes.h"');
        if (def.declare.type === 'struct' || Object.keys(collect_option_types()).length
            || refers.some(c => allDefs[c] && allDefs[c].declare.host === cls))
            txts.push('#include <boost/preprocessor.hpp>');
        if (idl_model.hasBase(def))
            txts.push(`#include "ifs/${def.declare.extend}.h"`);
        (extraIncludes || []).forEach(c => txts.push(`#include "ifs/${c}.h"`));

        txts.push('\nnamespace fibjs {\n');
    }

    function gen_end() {
        txts.push("}\n");
    }

    function write_header_file(fname, txt) {
        if (!fs.existsSync(fname) || txt !== fs.readFileSync(fname, 'utf8')) {
            console.log(`      ✏️  ${path.basename(fname)}`);
            fs.writeFileSync(fname, txt);
        }
    }

    function write_generated_header() {
        var txt = txts.join("\n");
        txt = txt.replace(/};\n\n}/g, '};\n}');
        txt = txt.replace(/}\n\n}/g, '}\n}');

        if (headerSplitAt >= 0) {
            var decl = txts.slice(0, headerSplitAt).join("\n");
            decl = decl.replace(/};\n\n}/g, '};\n}');
            decl = decl.replace(/}\n\n}/g, '}\n}');
            decl += `\n#include "${cls}.inl.h"\n`;
            write_header_file(path.join(baseFolder, cls + ".h"), decl);

            var inl = generated_header_comment()
                + `\n#pragma once\n\n#include "${cls}.h"\n\n`
                + txts.slice(headerSplitAt).join("\n");
            write_header_file(path.join(baseFolder, cls + ".inl.h"), inl);
            return;
        }

        write_header_file(path.join(baseFolder, cls + ".h"), txt);
    }

    function gen_refer_cls() {
        var has_refer = false;

        if (idl_model.hasBase(def)) {
            txts.push('class ' + def.declare.extend + '_base;');
            has_refer = true;
        }

        refers.forEach(c => {
            txts.push('class ' + c + (is_named_struct(c) ? ';' : '_base;'));
            has_refer = true;
        });

        // The fields of an inlined option struct may use classes the class
        // body itself never mentions (HttpRequestOptions holds Headers and
        // AbortSignal). Declare them here so the struct definition stays
        // independent of the include order below it.
        refers.forEach(c => {
            if (!allDefs[c] || allDefs[c].declare.host !== cls)
                return;

            collect_struct_refers(allDefs[c].fields).forEach(r => {
                if (refers.indexOf(r) >= 0)
                    return;

                txts.push('class ' + r + (is_named_struct(r) ? ';' : '_base;'));
                has_refer = true;
            });
        });

        Object.values(collect_option_types()).forEach(o => {
            txts.push('class ' + o.name + ';');
            has_refer = true;
        });

        if (has_refer)
            txts.push("");
    }

    function gen_cls() {
        function gen_cls_declare() {
            if (def.declare.extend)
                txts.push(`class ${cls}_base : public ${def.declare.extend}_base {`);
            else
                txts.push(`class ${cls}_base {`);
            txts.push(`    DECLARE_CLASS(${cls}_base);`);

            if (idl_model.isEventEmitter(def)) {
                txts.push(`    EVENT_SUPPORT();`);
            }
        }

        function gen_cls_consts() {
            var int_consts = [];
            var long_consts = [];

            def.members.forEach(fn => {
                if (fn.memType !== "const") return;
                var ctype = inferConstType(fn);
                // Integer consts go into enum (int32_t)
                if (ctype === 'Integer')
                    int_consts.push(`        C_${fn.name} = ${fn.default.value}`);
                // Long consts go into a static int64_t declaration
                else if (ctype === 'Long')
                    long_consts.push(`    static const int64_t C_${fn.name} = ${fn.default.value}LL;`);
            });

            if (int_consts.length) {
                txts.push("\npublic:\n    enum {");
                txts.push(int_consts.join(",\n"));
                txts.push("    };");
            }
            if (long_consts.length) {
                txts.push("\npublic:");
                long_consts.forEach(l => txts.push(l));
            }
        }

        function gen_cls_retTypes() {
            var types = {};
            var bHasTypes = false;

            function ret_field_type(parentName, item) {
                var layout = classifyField(item, 'out', FIELD_LAYOUT_HELPERS);
                var type;

                if (layout.nested) {
                    var nested = nested_option_name(parentName, item.name);
                    type = `obj_ptr<${nested}>`;
                    var depth = layout.depth;
                    while (depth-- > 0)
                        type = `std::vector<${type}>`;
                } else if (layout.union) {
                    // A return record may report "nothing" per field, so the
                    // union here is a return-position union: `Null` /
                    // `Undefined` are alternatives (`Buffer|String|Null
                    // output[]` on spawnSync), exactly as in a member return.
                    var base = `std::variant<${union_variants(item.type, true).join(', ')}>`;
                    type = item.isarray ? `std::vector<${base}>` : base;
                } else if (item.type === 'Self')
                    throw new Error(`[gen_code] 'Self' is a member return type only, got the record field '${item.name}'`);
                else
                    type = get_rtype(item.type, item.arrayDepth || item.isarray);

                return layout.optional ? `std::optional<${type}>` : type;
            }

            function emit_ret_type(name, fields) {
                // A nested return record is emitted before its parent so the
                // parent's inline to_value() sees the complete type.
                fields.forEach(t => {
                    if (Array.isArray(t.type))
                        emit_ret_type(nested_option_name(name, t.name), t.type);
                });

                var ts = [];

                ts.push(`    class ${name} : public NType {`);

                ts.push('    public:');
                // An inline return record is the positional tuple form: its
                // fields spread over the callback arguments. The declaration
                // (not the output position) says so.
                ts.push('        virtual bool spread_args() const override');
                ts.push('        {');
                ts.push('            return true;');
                ts.push('        }');
                ts.push('');
                ts.push('        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)');
                ts.push('        {');
                ts.push('            v8::Local<v8::Context> context = isolate->context();');

                fields.forEach(t => {
                    if (t.default) {
                        ts.push(`            if (${t.name}.has_value())`);
                        ts.push(`                retVal->Set(context, isolate->NewStringLiteral("${t.name}"), GetReturnValue(isolate, *${t.name})).Check();`);
                    } else
                        ts.push(`            retVal->Set(context, isolate->NewStringLiteral("${t.name}"), GetReturnValue(isolate, ${t.name})).Check();`);
                });

                ts.push('        }\n');

                ts.push('        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)');
                ts.push('        {');

                fields.forEach(t => {
                    if (t.default)
                        ts.push(`            args.push_back(${t.name}.has_value() ? GetReturnValue(isolate, *${t.name}) : v8::Undefined(isolate->m_isolate));`);
                    else
                        ts.push(`            args.push_back(GetReturnValue(isolate, ${t.name}));`);
                });

                ts.push('        }\n');

                ts.push('    public:');
                fields.forEach(t => {
                    ts.push(`        ${ret_field_type(name, t)} ${t.name}${ret_field_init(t)};`);
                });

                ts.push('    };');

                types[name] = ts.join('\n');
            }

            def.members.forEach(fn => {
                if (Array.isArray(fn.type)) {
                    bHasTypes = true;

                    var name = fn.name;
                    name = name.substr(0, 1).toUpperCase() + name.substr(1) + "Type";
                    fn.type.name = name;
                    (fn.overs || []).forEach(ofun => {
                        ofun.type.name = name;
                    })

                    emit_ret_type(name, fn.type);
                }
            });

            if (bHasTypes) {
                txts.push("\npublic:");
                txts.push(Object.values(types).join("\n"));
            }
        }

        function gen_cls_members() {
            txts.push(`\npublic:\n    // ${cls}_base`);
            var l = txts.length;

            def.members.forEach(fn => member_gens[fn.memType].declare(fn));

            if (l == txts.length)
                txts.pop();
        }

        function gen_cls_new() {
            txts.push("");
            if (hasNew) {
                txts.push("public:\n    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);");
                txts.push(`    static result_t load(v8::Local<v8::Value> v, obj_ptr<${cls}_base>& retVal);\n`);
            }
            else if (staticCallAsFunc)
                txts.push([
                    "public:\n    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)\n    {\n",
                    "        s__function(args);\n    }\n"
                ].join(''));
            else {
                txts.push([
                    "public:\n    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)\n    {\n",
                    "        CONSTRUCT_INIT();\n\n",
                    "        ThrowTypeError(\"not a constructor\");\n    }\n"
                ].join(''));

                txts.push(`    static result_t load(v8::Local<v8::Value> v, obj_ptr<${cls}_base>& retVal)`);
                txts.push(`    { return result_t::type_mismatch(); }\n`);
            }
        }

        function gen_cls_member_stubs() {
            txts.push("public:");
            var l = txts.length;

            def.members.forEach(fn => member_gens[fn.memType].stub(fn));

            if (l == txts.length)
                txts.pop();
        }

        function gen_cls_async_stubs() {
            txts.push("\npublic:");
            var l = txts.length;

            def.members.forEach(fn => {
                if (fn.memType == "method") {
                    if (uses_async_template(fn))
                        return;

                    fn.overs.forEach(ov => {
                        if (ov.memType == "method" && ov.async) {
                            var fns = "    ASYNC_";
                            var pn = 0;
                            var ps = [cls + "_base", get_name(ov.name, ov, def)];

                            if (ov.params) {
                                pn = ov.params.length;
                                ov.params.forEach(p => ps.push(
                                    (is_struct_param(p) || is_named_struct(p.type))
                                        ? get_vtype(p, ov)
                                        : get_type(p, ov).replace(/&/g, "")));
                            }

                            fns += (ov.static ? "STATIC" : "MEMBER");

                            var _gHasType = fn.overs.some(o => !!o.type);
                            var _gMixed = _gHasType && fn.overs.some(o => !o.type);

                            if (ov.type) {
                                pn++;
                                ps.push(get_rtype(ov.type, ov.isarray, ov.name));
                                fns += "VALUE";
                            }

                            fns += `${pn}${(!ov.type && _gMixed) ? "V" : ((ov.type && _gMixed) ? "PICK" : "")}(${ps.join(", ")});`;
                            txts.push(fns);
                        }
                    });
                }
            });

            if (l == txts.length)
                txts.pop();
        }

        function gen_cls_using_declarations() {
            // Generate using declarations for overridden parent methods
            if (!def.declare.extend) return;

            var parentDef = allDefs[def.declare.extend];
            if (!parentDef) return;

            var overriddenMethods = new Set();
            var usingDeclarations = [];

            // Find methods that are overridden in current class
            def.members.forEach(fn => {
                if (fn.memType === "method"
                    && idl_model.memberKindOf(fn, def.declare) !== 'constructor'
                    && !fn.static) {
                    overriddenMethods.add(fn.name);
                }
            });

            // Check parent class for methods with same names
            parentDef.members.forEach(parentFn => {
                if (parentFn.memType === "method" &&
                    idl_model.memberKindOf(parentFn, parentDef.declare) !== 'constructor' &&
                    !parentFn.static &&
                    overriddenMethods.has(parentFn.name)) {

                    // Add using declaration for overridden method
                    usingDeclarations.push(`    using ${def.declare.extend}_base::${get_name(get_fname(parentFn, parentDef), parentFn, parentDef)};`);
                }
            });

            if (usingDeclarations.length > 0) {
                txts.push("");
                txts.push("public:");
                usingDeclarations.forEach(decl => txts.push(decl));
            }
        }

        function gen_cls_union_types() {
            var unions = collect_union_types();
            var keys = Object.keys(unions);

            if (!keys.length)
                return;

            txts.push("\npublic:");

            keys.forEach(k => {
                var u = unions[k];
                txts.push(`    using ${u.alias} = std::variant<${u.variants.join(', ')}>;`);

                if (u.loadVariants) {
                    // load()’s own conversion of the union: the self alternative
                    // is dropped and the trimmed variant is mapped back to the
                    // full one before the constructor runs
                    txts.push(`    using ${u.alias}_load = std::variant<${u.loadVariants.join(', ')}>;`);
                    txts.push(`    static result_t _new(${u.alias}_load init, obj_ptr<${cls}_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>())`);
                    txts.push(`    {`);
                    txts.push(`        return std::visit([&](auto&& v) -> result_t { return _new(${u.alias}(v), retVal, This); }, init);`);
                    txts.push(`    }`);
                }
            });
        }

        function gen_cls_declare_end() {
            txts.push("};");
        }

        gen_cls_declare();
        gen_cls_union_types();
        gen_cls_using_declarations();
        gen_cls_consts();
        gen_cls_retTypes();
        gen_cls_members();
        gen_cls_new();
        gen_cls_member_stubs();
        gen_cls_async_stubs();
        gen_cls_declare_end();
    }

    // The tail of the declaration header: the includes that must come after
    // the class declaration to break include cycles, plus the definitions of
    // records whose @host declaration puts them here. The split point is set
    // after this block, so the inline stubs go to the .inl.h file.
    function gen_declaration_tail() {
        txts.push('\n}');

        // A struct whose field points back at this class cannot be included
        // from its own header: the two headers would exclude each other and
        // whichever is parsed second would see an incomplete type. Such a
        // struct is emitted here, right after the class declaration, so the
        // class is complete for the struct and the struct is complete for the
        // inline member stubs that follow
        var inlineStructs = refers.filter(c => allDefs[c] && allDefs[c].declare.host === cls);

        inlineStructs.forEach(c => {
            collect_struct_refers(allDefs[c].fields).forEach(r => {
                if (r !== cls)
                    txts.push('#include "ifs/' + r + '.h"');
            });
        });

        // The rest of the includes may lead back here: HttpRequest.h includes
        // HttpRequestOptions.h which includes this header again, and its
        // constructor stubs allocate the record. Emit the record before them
        // so that every parse order sees a complete type.
        if (inlineStructs.length) {
            txts.push('\nnamespace fibjs {');
            inlineStructs.forEach(c => {
                var direction = record_direction(allDefs[c]);
                emit_struct_class(c, allDefs[c].fields,
                    direction === 'out' || direction === 'both',
                    direction === 'in' || direction === 'both',
                    !!allDefs[c].declare.tuple);
            });
            txts.push('}');
        }

        if (refers.length) {
            txts.push('');
            refers.forEach(c => {
                if (inlineStructs.indexOf(c) < 0)
                    txts.push('#include "ifs/' + c + '.h"');
            });
        }

        // Everything from here on is inline implementation. The declaration
        // header keeps the class (and its after-declaration includes); the
        // stubs are written to the .inl.h file.
        headerSplitAt = txts.length;

        txts.push('\nnamespace fibjs {');
    }

    function gen_cls_info() {
        var method_count = 0;
        var object_count = 0;
        var prop_count = 0;
        var const_count = 0;

        // Check if any ancestor class has async methods (so prototype chain is inherited)
        function base_has_async(extendName) {
            if (idl_model.isRootBaseName(extendName)) return false;
            var baseDef = allDefs[extendName];
            if (!baseDef) return false;
            var hasIt = baseDef.members.some(fn =>
                fn.memType === 'method' && fn.overs && fn.overs.some(ov => ov.async === 'async' || ov.async === 'promise')
            );
            return hasIt || base_has_async(baseDef.declare && baseDef.declare.extend);
        }

        var has_async = base_has_async(def.declare && def.declare.extend);

        function async_type(async_) {
            switch (async_) {
                case 'async':
                    return 'ClassData::ASYNC_ASYNC';
                case 'promise':
                    return 'ClassData::ASYNC_PROMISE';
            }
            return 'ClassData::ASYNC_SYNC';
        }

        function gen_method_info() {
            var deflist = [];

            def.members.forEach(fn => {
                var fname = fn.name;

                var {
                    inst_mem_ovs,
                    static_ovs
                } = vary_overs(fn, def);

                const recorder_insts = record_exist();
                inst_mem_ovs.forEach(ov => {
                    if (recorder_insts.isRecorded(ov.name)) return;

                    if (ov.memType == "method") {
                        deflist.push(`        { "${fn.symbol}${fname}", ${get_stub_func_prefix(ov, def)}${get_name(fname, ov, def)}, false, ${async_type(ov.async)} }`);
                        if (ov.async == 'async')
                            has_async = true;

                        recorder_insts.record(ov.name);
                    }
                });

                const recorder_statics = record_exist();
                static_ovs.forEach(ov => {
                    if (recorder_statics.isRecorded(ov.name)) return;

                    if (ov.memType == "method") {
                        deflist.push(`        { "${fn.symbol}${fname}", ${get_stub_func_prefix(ov, def)}${get_name(fname, ov, def)}, true, ${async_type(ov.async)} }`);
                        if (ov.async == 'async')
                            has_async = true;

                        recorder_statics.record(ov.name);
                    }
                });
            });

            if (deflist.length) {
                method_count = deflist.length;
                txts.push('    static ClassData::ClassMethod s_method[] = {');
                txts.push(deflist.join(",\n"));
                txts.push('    };\n');
            }
        }

        function gen_object_info() {
            var deflist = [];

            def.members.forEach(fn => {
                if (fn.memType == 'object')
                    deflist.push(`        { "${fn.name}", ${fn.type}_base::class_info }`);
            });

            if (deflist.length) {
                object_count = deflist.length;
                txts.push('    static ClassData::ClassObject s_object[] = {');
                txts.push(deflist.join(",\n"));
                txts.push('    };\n');
            }
        }

        function gen_prop_info() {
            var deflist = [];

            def.members.forEach(fn => {
                if (fn.memType == 'prop') {
                    var fname = fn.name;
                    deflist.push([
                        `        { "${fn.symbol}${fname}", ${get_stub_func_prefix(fn, def)}get_${get_name(fname, fn, def)}, `,
                        `${fn.readonly ? `block_set` : (`${get_stub_func_prefix(fn, def)}set_` + get_name(fname, fn, def))}, `,
                        `${fn.static ? `true` : `false`} }`
                    ].join(''));
                } else if (fn.memType == 'event') {
                    var fname = fn.name;
                    deflist.push([
                        `        { "on${fname}", ${get_stub_func_prefix(fn, def)}get_on${get_name(fname, fn, def)}, `,
                        `${fn.readonly ? `block_set` : (`${get_stub_func_prefix(fn, def)}set_on` + get_name(fname, fn, def))}, `,
                        `${fn.static ? `true` : `false`} }`
                    ].join(''));
                }
            });

            if (deflist.length) {
                prop_count = deflist.length;
                txts.push('    static ClassData::ClassProperty s_property[] = {');
                txts.push(deflist.join(",\n"));
                txts.push('    };\n');
            }
        }

        function gen_const_info() {
            var deflist = [];

            def.members.forEach(fn => {
                if (fn.memType == 'const') {
                    var fname = fn.name;
                    var constType = inferConstType(fn);
                    var valueExpr;

                    if (constType === 'Integer') {
                        valueExpr = `{ .intValue = C_${fname} }`;
                    } else if (constType === 'Long') {
                        valueExpr = `{ .longValue = C_${fname} }`;
                    } else if (constType === 'Boolean') {
                        valueExpr = `{ .boolValue = ${fn.default.value} }`;
                    } else if (constType === 'String') {
                        // Escape backslashes for C++ string literal
                        var strVal = fn.default.value;
                        if (strVal.startsWith('"') && strVal.endsWith('"')) {
                            var content = strVal.slice(1, -1);
                            content = content.replace(/\\/g, '\\\\');
                            strVal = '"' + content + '"';
                        }
                        valueExpr = `{ .stringValue = ${strVal} }`;
                    }

                    deflist.push(`        { "${fname}", ClassData::CONST_${constType}, ${valueExpr} }`);
                }
            });

            if (deflist.length) {
                const_count = deflist.length;
                txts.push('    static ClassData::ClassConst s_const[] = {');
                txts.push(deflist.join(",\n"));
                txts.push('    };\n');
            }
        }

        function gen_operator_info() {
            if (fnIndexed)
                txts.push('    static ClassData::ClassIndexed s_indexed = {\n        i_IndexedGetter, i_IndexedSetter\n    };\n');

            if (fnNamed)
                txts.push('    static ClassData::ClassNamed s_named = {\n        i_NamedGetter, i_NamedSetter, i_NamedDeleter, i_NamedEnumerator\n    };\n');
        }

        function gen_def_info() {
            txts.push('    static ClassData s_cd = {');
            txts.push(`        "${cls}", ${!!def.declare.module}, s__new, ${(callAsFunc ? `s__function` : `NULL`)},`);

            txts.push([
                '        ',
                method_count ? ('ARRAYSIZE(s_method), s_method, ') : '0, NULL, ',
                object_count ? ('ARRAYSIZE(s_object), s_object, ') : '0, NULL, ',
                prop_count ? ('ARRAYSIZE(s_property), s_property, ') : '0, NULL, ',
                const_count ? ('ARRAYSIZE(s_const), s_const, ') : '0, NULL, ',
                fnIndexed ? '&s_indexed, ' : 'NULL, ',
                fnNamed ? '&s_named,' : 'NULL,',
            ].join(''));

            if (def.declare.extend)
                txts.push(`        &${def.declare.extend}_base::class_info(),`);
            else
                txts.push('        NULL,');
            txts.push(`        ${has_async}`);
            txts.push('    };\n');
        }

        txts.push(`inline ClassInfo& ${cls}_base::class_info()\n{`);

        gen_method_info();
        gen_object_info();
        gen_prop_info();
        gen_const_info();
        gen_operator_info();

        gen_def_info();

        txts.push("    static ClassInfo s_ci(s_cd);\n    return s_ci;\n}\n");
    }

    // The options record of one struct parameter: optional fields are declared
    // as std::optional<T>, required fields as a plain T (value-initialized).
    // LOAD_OPTIONS expands the per-field GetConfigValue calls; the optional
    // carries the two documented meanings: an engaged value (`= default`)
    // covers absence, a disengaged one means the caller did not provide it.
    // A plain field is the presence marker: GetConfigValue reports the missing
    // key instead of silently leaving a default behind.
    // `isReturn` lets a struct that is only read (a value position) declare the
    // `Null`/`Undefined` alternatives the runtime may report, exactly like an
    // inline return record; a parameter record keeps rejecting them.
    function get_field_type(item, parentName, isReturn) {
        var layout = classifyField(item, isReturn ? 'out' : 'in', FIELD_LAYOUT_HELPERS);

        if (layout.map)
            return map_cpp_type(item.type, !!item.isarray);
        if (layout.mapArray)
            return map_cpp_type(item.type.slice(0, -2), true);

        // `Nullable<T>`: the member becomes std::optional<std::optional<T>>
        // (emit_option_class adds the outer optional), where the inner empty
        // state is an explicit `null` and the outer empty one a missing key.
        if (layout.nullable) {
            var inner = layout.inner;
            var innerType = isUnion(inner)
                ? `std::variant<${union_variants(inner).join(', ')}>`
                : get_rtype(inner, false);
            return `std::optional<${innerType}>`;
        }

        if (layout.nested) {
            var nested = nested_option_name(parentName, item.name);
            return item.isarray ? `std::vector<obj_ptr<${nested}>>` : `obj_ptr<${nested}>`;
        }

        if (layout.namedStruct)
            return item.isarray ? `std::vector<obj_ptr<${item.type}>>` : `obj_ptr<${item.type}>`;

        if (layout.union)
            return `std::variant<${union_variants(item.type, !!isReturn).join(', ')}>`;

        if (layout.unionArray)
            throw new Error(`[gen_code] '${item.type}' is a return type only, got the record field '${item.name}'`);

        return get_rtype(item.type, item.arrayDepth || item.isarray);
    }

    // C++ member names cannot reuse a field name that the C library defines as
    // a macro: macOS maps stdin/stdout/stderr to __stdinp/__stdoutp/__stderrp
    // and MSVC to an expression, so a member spelled `stdin` is either
    // silently renamed by the preprocessor (the JS key then becomes
    // "__stdinp") or does not compile at all. Rename only the C++ member and
    // keep the JS key intact. `mutable` is a C++ keyword (`gui.capabilities.menu`).
    function cpp_field_name(name) {
        return name === 'stdin' || name === 'stdout' || name === 'stderr'
                || name === 'mutable'
            ? name + '_'
            : name;
    }

    // A record with a `Null`/`Undefined` field cannot have an input side:
    // there is no converter for those sentinels, so a load() would not compile.
    function check_input_record(name, direction, fields) {
        if (direction === 'out')
            return;

        var bad = (fields || []).find(item => isUnion(item.type)
            && splitUnion(item.type).some(alt => alt === 'Null' || alt === 'Undefined'));
        if (bad)
            throw new Error(`[gen_code] the ${direction} record '${name}' has the nullable field '${bad.name}'; only an out record can declare Null/Undefined fields`);
    }

    // `output` emits the other side of the same record: a struct used in a
    // return position derives from NType and writes itself to a JS object
    // (to_value) and to an argument list (to_args), so it can be a member
    // return, a vector element or one alternative of a union. The load() side
    // stays, because the same name may also be a parameter record.
    function emit_option_class(name, fields, sink, ownerCls, output, loadable, spread) {
        var renamed = fields.some(item => cpp_field_name(item.name) !== item.name);
        var loose = fields.some(item => type_model.loadType(item.type) === 'lenient');

        sink.push(`class ${name} : public ${output ? 'NType' : 'obj_base'} {`);
        sink.push('public:');
        if (output) {
            // A named record comes back as one object; a tuple spreads its
            // fields over the callback arguments. The declaration says which
            // one this is - it is not inferred from the output position.
            sink.push('    virtual bool spread_args() const override');
            sink.push('    {');
            sink.push(`        return ${spread ? 'true' : 'false'};`);
            sink.push('    }');
            sink.push('');
            sink.push('    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)');
            sink.push('    {');
            sink.push('        v8::Local<v8::Context> context = isolate->context();');
            fields.forEach(item => {
                var member = cpp_field_name(item.name);
                if (item.required)
                    sink.push(`        retVal->Set(context, isolate->NewStringLiteral("${item.name}"), GetReturnValue(isolate, ${member})).Check();`);
                else {
                    sink.push(`        if (${member}.has_value())`);
                    sink.push(`            retVal->Set(context, isolate->NewStringLiteral("${item.name}"), GetReturnValue(isolate, *${member})).Check();`);
                }
            });
            sink.push('    }');
            sink.push('');
            sink.push('    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)');
            sink.push('    {');
            fields.forEach(item => {
                var member = cpp_field_name(item.name);
                if (item.required)
                    sink.push(`        args.push_back(GetReturnValue(isolate, ${member}));`);
                else
                    sink.push(`        args.push_back(${member}.has_value() ? GetReturnValue(isolate, *${member}) : v8::Undefined(isolate->m_isolate));`);
            });
            sink.push('    }');
            sink.push('');
            sink.push('public:');
        }
        if (!loadable) {
            // an out record: no loader is part of its public shape
        } else if (renamed || loose) {
            // LOAD_OPTIONS derives the key from the member name and always
            // converts strictly; a renamed field needs the JS name spelled out
            // and a lenient scalar field needs the lenient pass, so the loader
            // is written out here.
            sink.push('    enum { kFibjsOptions = 1 };');
            sink.push(`    static ${name}* getInstance(v8::Local<v8::Value> v) { return nullptr; }`);
            sink.push(`    static result_t load(v8::Local<v8::Value> v, obj_ptr<${name}>& retVal)`);
            sink.push('    {');
            sink.push('        if (!IsJSObject(v))');
            sink.push('            return result_t::type_mismatch();');
            sink.push('        v8::Local<v8::Object> opt = v.As<v8::Object>();');
            sink.push(`        obj_ptr<${name}> o = new ${name}();`);
            sink.push('        result_t hr;');
            fields.forEach(item => {
                var strict = type_model.loadType(item.type) === 'lenient' ? 'false' : 'true';
                sink.push(`        hr = GetConfigValue(opt, "${item.name}", o->${cpp_field_name(item.name)}, ${strict});`);
                sink.push('        if (hr.failed())');
                sink.push('            return errhelp::from_options_record(hr);');
            });
            sink.push('        retVal = o;');
            sink.push('        return result_t();');
            sink.push('    }');
        } else {
            var members = fields.map(item => item.name).join(')(');
            sink.push(`    LOAD_OPTIONS(${name}, (${members}));`);
        }
        sink.push('');
        sink.push('public:');
        fields.forEach(item => {
            var t = get_field_type(item, name, output);
            var member = cpp_field_name(item.name);
            if (item.required) {
                // A `Null`/`Undefined` field starts as that alternative, or the
                // value converter would read the first alternative instead.
                var init = output ? ret_field_init(item) : '';
                sink.push(`    ${t} ${member}${init || '{}'};`);
            } else
                sink.push(`    std::optional<${t}> ${member}${option_field_initializer(item, ownerCls)};`);
        });
        sink.push('};');
        sink.push('');
    }

    function gen_option_types() {
        var list = collect_option_types();
        Object.keys(list).forEach(name => {
            emit_option_class(name, list[name].p.type, txts, cls, false, true, false);
        });
    }

    // A named struct is emitted in its own header; inline nested fields become
    // child classes first, exactly like the inline option records above.
    function emit_struct_class(name, fields, output, loadable, spread) {
        fields.forEach(item => {
            if (Array.isArray(item.type))
                emit_struct_class(nested_option_name(name, item.name), item.type,
                    output, loadable, spread);
        });
        emit_option_class(name, fields, txts, null, output, loadable, spread);
    }

    function collect_struct_refers(fields) {
        var types = {};
        var seen = new Set();

        function add(type) {
            if (typeof type !== 'string')
                return;
            if (seen.has(type))
                return;
            seen.add(type);

            // A named map is an alias in MapTypes.h, so it is not a header.
            // Its value type may name a record (`map Jwk: ...|JwkOtherPrime[]`),
            // whose complete type the generated LOAD_OPTIONS instantiation
            // needs; include that record's header here.
            if (is_map_type(type)) {
                if (is_named_map(type)) {
                    var md = allDefs[type];
                    if (md && md.valueType)
                        add(md.valueType);
                }
                return;
            }

            if (is_map_array(type)) {
                add(type.slice(0, -2));
                return;
            }

            if (isNullableType(type)) {
                add(nullableInner(type));
                return;
            }

            if (isUnion(type)) {
                // `Null`/`Undefined` are union sentinels, not classes with a
                // header of their own.
                splitUnion(type).forEach(add);
                return;
            }

            var t = base_type(type);
            if (t === 'Null' || t === 'Undefined')
                return;
            if (t && t.slice(-2) === '[]')
                t = base_type(t.slice(0, -2));
            if (t && t !== 'object' && t !== cls && !typeMap[t])
                types[t] = true;
        }

        function walk(item) {
            if (Array.isArray(item.type))
                item.type.forEach(walk);
            else
                add(item.type);
        }

        (fields || []).forEach(walk);
        return Object.keys(types);
    }

    function gen_struct_header() {
        var fields = def.fields || [];
        var direction = record_direction(def);
        var output = direction === 'out' || direction === 'both';
        var loadable = direction === 'in' || direction === 'both';
        var spread = !!def.declare.tuple;
        var host = def.declare.host;

        usesNamedMap = false;
        usesOrderedMap = false;
        fields.forEach(f => scan_map_types(f.type));

        check_input_record(cls, direction, fields);

        if (host) {
            // The definition is emitted in the declared host header; this
            // header only forwards to it so direct includes keep working.
            txts.push([
                '/***************************************************************************',
                ' *                                                                         *',
                ' *   This file was automatically generated using idlc.js                   *',
                ' *   PLEASE DO NOT EDIT!!!!                                                *',
                ' *                                                                         *',
                ' ***************************************************************************/',
                '',
                '#pragma once',
                '',
                `#include "ifs/${host}.h"`,
                ''
            ].join('\n'));
            write_generated_header();
            return;
        }

        gen_begin(collect_struct_refers(fields));
        emit_struct_class(cls, fields, output, loadable, spread);
        gen_end();
        write_generated_header();
    }

    function gen_stub() {
        def.members.forEach(fn => member_gens[fn.memType].stub_func(fn));
    }

    function build_refer() {
        var types = {};

        // A named map in a signature makes the header's inline stubs build the
        // alias (`OrderedMap<std::vector<obj_ptr<Record>>>`), so the record
        // header has to come along: MapTypes.h only forward-declares it.
        function map_value_refs(name) {
            var out = [];

            function walk(t) {
                if (typeof t !== 'string')
                    return;
                if (isUnionArray(t))
                    return walk(unionArrayInner(t));
                if (isUnion(t))
                    return splitUnion(t).forEach(walk);
                if (t.slice(-2) === '[]')
                    return walk(t.slice(0, -2));
                if (is_map_type(t) || is_map_array(t) || is_named_map(t))
                    return;
                out.push(t);
            }

            if (allDefs[name])
                walk(allDefs[name].valueType);
            return out;
        }

        function add_type(type) {
            if (is_named_map(type)) {
                scan_map_types(type);
                map_value_refs(type).forEach(add_type);
                return;
            }

            if (is_map_type(type) || is_map_array(type)) {
                scan_map_types(type);
                return;
            }

            // `(A|B)[]`: every element alternative carries the forward
            // declaration / include, the vector needs no declaration of its own
            if (isUnionArray(type)) {
                splitUnion(unionArrayInner(type)).forEach(add_type);
                return;
            }

            // a union needs every alternative's forward declaration / include
            if (isUnion(type)) {
                splitUnion(type).forEach(add_type);
                return;
            }

            var t = base_type(type);

            // `Handler[]` inside a union: the element type carries the forward
            // declaration / include (the vector needs no declaration of its own)
            if (t && t.length > 2 && t.slice(-2) === '[]')
                t = base_type(t.slice(0, -2));

            if (t && (t !== cls) && (t !== 'object') &&
                (t !== def.declare.extend) &&
                (t !== 'Self') &&
                (t !== 'Null') && (t !== 'Undefined') &&
                (!typeMap[t]))
                types[t] = true;
        }

        function add_field_type(item) {
            if (Array.isArray(item.type))
                item.type.forEach(add_field_type);
            else
                add_type(item.type);
        }

        def.members.forEach(m => {
            // event parameters are typed for the d.ts only: they generate no
            // C++ member, so they pull in no forward declaration / include
            // (see plans/idl-event-types-2026-10-03.md)
            if (m.memType === 'event')
                return;

            if (Array.isArray(m.type))
                m.type.forEach(add_field_type);
            else
                add_type(m.type);

            if (!m.overs)
                return;
            m.overs.forEach(ov => {
                if (!ov.params)
                    return;
                ov.params.forEach(p => {
                    if (Array.isArray(p.type))
                        p.type.forEach(add_field_type);
                    else
                        add_type(p.type);
                    if (p.default && Array.isArray(p.default.const) && p.default.const.length > 1)
                        add_type(p.default.const[0]);
                });
            });
        });

        refers = Object.keys(types);

        // A hosted record definition is emitted in this header, so the map
        // types its fields use must be included here too.
        refers.forEach(c => {
            if (allDefs[c] && allDefs[c].declare.host === cls)
                (allDefs[c].fields || []).forEach(f => scan_map_types(f.type));
        });
    }
}