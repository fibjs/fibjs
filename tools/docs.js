var path = require('path');
var child_process = require('child_process');
var parser = require('./util/parser');
var struct_utils = require('./util/struct-utils');
var narrowed = require('./util/narrowed-overloads');
var gen_docs = require('./util/gen_docs');

var baseFolder = path.join(__dirname, "../idl");
var docsFolder = path.join(__dirname, "../docs/docs/manual/");

console.log('🚀 Starting fibjs documentation generation...');

console.log('📖 Parsing IDL definitions...');
var defs = parser(baseFolder);

// A narrowed overload is type-only (the runtime overload after it carries the
// union return); the manual documents the runtime signatures only. Mark before
// the expansion, so the resolved copy carries the flags and parameter names.
narrowed.mark(defs);

// Struct declarations are native input records, not JS-visible definitions.
// Expand every named record parameter into its field list (the d.ts does the
// same) so the manual shows the record shape, including `required` fields.
// The original structs still get their own pages: they are shared by every
// module and class, so inlining them would give the same record many homes.
var structs = struct_utils.collectStructs(defs);
var resolvedDefs = struct_utils.expandStructParams(defs);

console.log('📚 Generating documentation...');
gen_docs(narrowed.runtimeDefs(resolvedDefs), docsFolder, structs);

console.log('🏗️ Building documentation site...');
var docsDir = path.join(__dirname, '../docs');
process.chdir(docsDir);
child_process.execFileSync(process.execPath, [path.join(docsDir, 'web/build/build.mjs')], { stdio: 'inherit' });

console.log('🎉 Documentation generation completed successfully!');