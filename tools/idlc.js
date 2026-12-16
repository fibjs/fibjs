var fs = require('fs');
var path = require('path');
var parser = require('./util/parser');
var type_model = require('./util/type-model');
var gen_code = require('./util/gen_code');
var record_idljson = require('./util/record_idljson');
var gen_dts = require('./util/gen_dts');
var struct_utils = require('./util/struct-utils');
var narrowed = require('./util/narrowed-overloads');
var callback_types = require('./util/callback-types');
var gen_builtin_types = require('./gen_builtin_types');

var idlFolder = path.resolve(__dirname, '../idl');
var baseCodeFolder = path.resolve(__dirname, "../fibjs/include/ifs/");

console.log('🚀 Starting fibjs IDL compilation...');
console.log(`📁 IDL Folder: ${idlFolder}`);
console.log(`📁 Code Output: ${baseCodeFolder}`);

console.log('\n📖 Parsing IDL definitions...');
var defs = parser(idlFolder);
type_model.registerTypeDeclarations(defs);
var callbackDefs = callback_types.collectCallbacks(defs);
var callbackModules = callback_types.collectModuleExports(defs);
var mapModules = callback_types.collectMapModuleExports(defs);

// A defaulted parameter (`opts = {}`) bypasses `load()`: the generated glue
// hands `new T()` to the native code. Such a record may not declare a
// top-level required field, or the caller could omit it silently. Run before
// expandStructParams() so a named record can still be resolved by name.
console.log('\n🔎 Checking struct required fields...');
var structFieldProblems = require('./util/check_struct_fields')(defs);
if (structFieldProblems.length) {
    console.log(`   ❌ ${structFieldProblems.length} required field problem(s):`);
    structFieldProblems.forEach((p) => {
        console.log(`      ${p.def}.${p.member}${p.static ? ' [static]' : ''}: ${p.message}`);
    });
    process.exit(1);
} else
    console.log('✅ No required field problems');

// A narrowed overload (`"buffer" encoding`, `Options = { format: "der" }`) is
// type-only: the runtime overload after it accepts the values and keeps the
// union return. Mark it before the struct expansion, so the resolved copy the
// checks and gen_dts consume carries the flags and the filled parameter names.
narrowed.mark(defs);

// C++ generation keeps the named records; the checks, the recorded IR and the
// d.ts work on a copy where every named struct parameter is its field list.
var resolvedDefs = struct_utils.expandStructParams(defs);
console.log(`✅ Parsed ${Object.keys(defs).length} IDL definitions`);

// The call operator is spelled `operator(...)` (idl-def.pegjs). The historical
// `Function(...)` spelling would now register as a plain method - a silent
// runtime/type regression - so it is rejected loudly.
Object.values(defs).forEach((def) => {
    (def.members || []).forEach((mem) => {
        if (mem.memType === 'method' && mem.name === 'Function')
            throw new Error(`${def.declare.name}.Function: the call operator is written \`operator(...)\` (the historical \`Function(...)\` spelling was retired)`);
    });
});

console.log('\n🔎 Checking overload shadowing...');
var shadowed = require('./util/check_overloads')(resolvedDefs);
if (shadowed.length) {
    console.log(`   ❌ ${shadowed.length} overload shadowing problem(s):`);
    shadowed.forEach((p) => {
        console.log(`      ${p.def}.${p.member}${p.static ? ' [static]' : ''}: (${p.stringVariant}) is declared before (${p.shadowed}), argument ${p.slot} takes String where (${p.shadowed}) takes ${p.shadowedType}`);
    });
    console.log(`   ⚠️  A lenient String parameter (v->ToString()) swallows the values meant for the
   ⚠️  overload that follows it. Move the String variants to the end of the member.`);
} else
    console.log('✅ No overload shadowing');

console.log('\n🔎 Checking callback shapes...');
var callbackShapeProblems = require('./util/check_callback_shapes')(resolvedDefs);
if (callbackShapeProblems.length) {
    console.log(`   ⚠️  ${callbackShapeProblems.length} callback shape problem(s):`);
    callbackShapeProblems.forEach((p) => {
        console.log(`      ${p.def}.${p.member}${p.static ? ' [static]' : ''}: overload ${p.bareOverload} has a bare Function at slot ${p.slot}, which shadows the shaped callback of overload ${p.shapedOverload}; move the shaped overloads before the bare fallback (${p.bare} vs ${p.shaped})`);
    });
} else
    console.log('✅ No callback shape shadowing');

console.log('\n🔗 Checking union types...');
var unionProblems = require('./util/check_unions')(resolvedDefs, {
    structs: struct_utils.collectStructs(defs)
});
if (unionProblems.length) {
    console.log(`   ❌ ${unionProblems.length} union type problem(s):`);
    unionProblems.forEach((p) => {
        console.log(`      ${p.message}`);
    });
} else
    console.log('✅ No union type problems');

console.log('\n🗺️  Checking map types...');
var mapProblems = require('./util/check_map_types')(resolvedDefs);
if (mapProblems.length) {
    console.log(`   ❌ ${mapProblems.length} map type problem(s):`);
    mapProblems.forEach((p) => {
        console.log(`      ${p.def}${p.member ? '.' + p.member : ''}${p.slot ? ', parameter ' + (p.slot + 1) : ''}: ${p.message}`);
    });
} else
    console.log('✅ No map type problems');

// Value, Variant, Array, Object, NArray and NObject render as any/any[]/
// FIBJS.GeneralObject, so a position declared with them gives up the
// strictness a narrower type (or a union) would give. Every such position is
// a reviewed decision: the whitelist carries the ones that keep the generic
// type, each with its reason (idl/README.md). The check runs on the original
// definitions because named struct fields are dropped by expandStructParams.
console.log('\n🔎 Checking generic types (Value/Variant/Array/Object/NArray/NObject)...');
var genericProblems = require('./util/check_generic_types')(defs);
if (genericProblems.length) {
    console.log(`   ❌ ${genericProblems.length} generic type problem(s):`);
    genericProblems.slice(0, 50).forEach((p) => {
        if (p.kind === 'unlisted')
            console.log(`      ${p.def}${p.member ? '.' + p.member : ''}${p.param ? '.' + p.param : ''}, ${p.position}: declared (${p.declaredType}) with ${p.alias ? 'the generic map ' + p.type : 'generic ' + p.type} and not in the whitelist`);
        else if (p.kind === 'stale')
            console.log(`      whitelist entry ${p.def}${p.member ? '.' + p.member : ''}${p.position ? ' [' + p.position + ']' : ''}${p.param ? '.' + p.param : ''} matches nothing (stale)`);
        else
            console.log(`      whitelist entry #${p.index}${p.def ? ' (' + p.def + ')' : ''}: ${p.message}`);
    });
    if (genericProblems.length > 50)
        console.log(`      ... and ${genericProblems.length - 50} more (see tools/util/check_generic_types.js)`);
} else
    console.log('✅ No unlisted generic types');

// The narrowed overloads are type-only: gen_code and gen_docs only see the
// runtime overloads, with each return widened to the union of the narrowings
// it covers. Validating them here keeps a literal or a shape from naming a
// value the covering overload does not accept.
console.log('\n🔎 Checking narrowed overloads...');
var narrowProblems = narrowed.check(defs, { structs: struct_utils.collectStructs(defs) });
if (narrowProblems.length) {
    console.log(`   ❌ ${narrowProblems.length} narrowed overload problem(s):`);
    narrowProblems.slice(0, 50).forEach((p) => {
        console.log(`      ${p.def}.${p.member}${p.static ? ' [static]' : ''}: ${p.message}`);
    });
    if (narrowProblems.length > 50)
        console.log(`      ... and ${narrowProblems.length - 50} more (see tools/util/narrowed-overloads.js)`);
    process.exit(1);
} else
    console.log('✅ No narrowed overload problems');

// The documentation checker runs before the generation: a definition that is
// being changed must be fully documented (X1-X13, idl/README.md section 2), so
// the generated manual never regresses.
console.log('\n🔎 Checking documentation (X1-X13)...');
var docProblems = require('./util/check_idl_docs')(resolvedDefs, {
    baseline: path.resolve(__dirname, 'util/idl_docs_baseline.json'),
    changed: true,
    report: path.resolve(__dirname, '../temp/idl_examples_report.json')
});
if (docProblems.length) {
    console.log(`   ❌ ${docProblems.length} documentation problem(s):`);
    docProblems.slice(0, 50).forEach((p) => {
        console.log(`      [${p.rule}] ${p.def}${p.member ? '.' + p.member : ''}: ${p.message}`);
    });
    if (docProblems.length > 50)
        console.log(`      ... and ${docProblems.length - 50} more (see tools/util/check_idl_docs.js)`);
    process.exit(1);
} else
    console.log('✅ No documentation problems');

console.log('\n💾 Recording IDL JSON...');
record_idljson(resolvedDefs);
console.log('✅ IDL JSON recorded');

console.log('\n⚡ Generating C++ code...');
gen_code(callback_types.expandForCode(narrowed.runtimeDefs(defs)), baseCodeFolder);
console.log('✅ C++ code generated');

console.log('\n📝 Generating TypeScript definitions...');
const DTS_DIST_DIR = path.resolve(__dirname, `../npm/types/dts/`);
require('fs').mkdirSync(DTS_DIST_DIR, { recursive: true });
var structDefs = struct_utils.collectStructs(defs);
gen_dts(resolvedDefs, { DTS_DIST_DIR, structDefs, callbackDefs, callbackModules, mapModules });

// The global layer and the `fibjs:`/`node:` aliases are part of the corpus,
// not a `--check`-only overlay: the published @fibjs/types and the embedded
// checker must see the same files.
console.log('\n🧩 Generating package-level globals and module aliases...');
var compat_stats = require('./util/gen_compat_types').generate(DTS_DIST_DIR);
console.log(`✅ package-level types generated (${compat_stats.globals} globals, ${compat_stats.aliases} aliases, ${compat_stats.nodeAliases} node type aliases)`);
console.log('✅ TypeScript definitions generated');

// The `--check` built-in types and the `--man` pages are two views of the
// corpus above: the map the runtime embeds is regenerated here and committed
// together with the corpus.
console.log('\n📚 Generating the built-in types for --check/--man...');
const builtin_types_file = path.resolve(__dirname, '../fibjs/scripts/internal/fibjs-types.js');
const builtin_types_before = fs.exists(builtin_types_file) ? fs.readTextFile(builtin_types_file) : null;
var builtin_stats = gen_builtin_types.generate(path.resolve(__dirname, '../npm/types'), builtin_types_file);
console.log(`✅ built-in types generated (${builtin_stats.files} files, ${builtin_stats.globals} globals)`);

// `internal/fibjs-types` is itself an embedded module: as soon as this run writes
// a new payload, `fibjs/src/base/opt_tools.cpp` keeps embedding the old one, and
// only tools/gen_scripts.js can rewrite it. The step was skipped by hand more than
// once, leaving the binary describing an older corpus than the headers committed
// with it. The generator always writes, so the detection is the content: an
// unchanged payload costs a compare and nothing else.
const builtin_types_after = fs.exists(builtin_types_file) ? fs.readTextFile(builtin_types_file) : null;

if (builtin_types_after !== builtin_types_before) {
    console.log('\n📦 Embedding the regenerated built-in types...');
    require('./gen_scripts');
}

// The check runs before the generation, so the corpus is compiled and the
// generated files stay consistent; failing afterwards keeps the failure loud
// without leaving stale headers behind.
if (shadowed.length)
    throw new Error(`${shadowed.length} overload shadowing problem(s), listed above. A String
parameter declared before a structured type swallows the values that overload
expects (the lenient string conversion v->ToString() accepts everything once the
strict pass fails). Move the String variants to the end of each member.`);

if (unionProblems.length)
    throw new Error(`${unionProblems.length} union type problem(s), listed above. A union is
the runtime conversion's preference order, and an alternative that converts a
value another one after it is meant to take makes that one unreachable. The
narrowest conversion goes first: Buffer < String < Integer/Long/Number < Date <
Boolean, with Value/Variant last.`);

if (mapProblems.length)
    throw new Error(`${mapProblems.length} map type problem(s), listed above.
An inline Map<T> only takes named types, named arrays or nested maps; unions and
callback shapes belong to a named map. A named map is a plain-object dictionary,
not a class, and must not share its name with an interface/module/struct.`);

if (genericProblems.length)
    throw new Error(`${genericProblems.length} generic type problem(s), listed above.
A position declared Value, Variant, Array, Object, NArray or NObject renders as
\`any\`, \`any[]\` or \`FIBJS.GeneralObject\` and loses the -check strictness.
Decide the site under the standard of idl/README.md: narrow it to a named type or
a union (with the call-form tests the runtime acceptance needs), or add a
whitelist entry carrying the reason (tools/util/generic_types_whitelist.json).
The gate covers parameters, return values, properties, events, callback shapes,
struct fields and named maps. A named map that reaches a generic type is
reported at each use site: narrow the map itself, or add an entry naming it; only
a recursive map may carry one declaration entry marked "recursive": true.`);

// The generated d.ts corpus is guarded by a golden snapshot in check_dts_snapshot.js.
// Running idlc does not rewrite the snapshot automatically, so warn here when an
// intentional shape change still needs the explicit --write + commit.
console.log('\n🔎 Checking d.ts snapshot...');
var dts_snapshot = require('./check_dts_snapshot').checkSnapshot();
if (dts_snapshot.missing) {
    console.log('   ⚠️  d.ts snapshot not found: tools/util/dts_snapshot.json');
    console.log('   ⚠️  run `bin/<dist>/fibjs tools/check_dts_snapshot.js --write` and commit the result');
} else if (!dts_snapshot.ok) {
    console.log(`   ⚠️  ${dts_snapshot.changed.length + dts_snapshot.added.length + dts_snapshot.removed.length} d.ts snapshot difference(s):`);
    dts_snapshot.changed.forEach((file) => {
        console.log(`      modified: ${file}`);
    });
    dts_snapshot.added.forEach((file) => {
        console.log(`      added:    ${file}`);
    });
    dts_snapshot.removed.forEach((file) => {
        console.log(`      removed:  ${file}`);
    });
    console.log('   ⚠️  If the change is intentional, review it and run:');
    console.log('       bin/<dist>/fibjs tools/check_dts_snapshot.js --write');
    console.log('   ⚠️  and commit tools/util/dts_snapshot.json together with the generated files.');
} else
    console.log(`✅ d.ts snapshot matches (${dts_snapshot.current.count} files)`);

console.log('\n🎉 IDL compilation completed successfully!');

module.exports = defs;
