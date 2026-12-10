#!/bin/js

// Ownership of the hand-written .d.ts files.
//
// The generator cannot tell a hand-written declaration from a generated one by
// looking at the output tree: some files replace a generated declaration, some
// merge into a generated module, and some are the whole declaration of a module
// the IDL does not describe. The manifest is the single source of truth; this
// scanner keeps it in sync with the files and rejects an entry whose target or
// declarations no longer exist.
//
// Usage:
//   fibjs tools/scan_dts_ownership.js --check
//   fibjs tools/scan_dts_ownership.js --write

var fs = require('fs');
var path = require('path');

var ROOT = path.resolve(__dirname, '..');
var IDL_DIR = path.join(ROOT, 'idl');
var MANIFEST = path.join(IDL_DIR, 'types', 'manifest.json');

var SOURCES = [
    { dir: path.join(IDL_DIR, 'types', 'interface'), category: 'interface' },
    { dir: path.join(IDL_DIR, 'types', 'module'), category: 'module' },
    { dir: path.join(ROOT, 'fibjs', 'scripts'), category: 'scripts' }
];

var TODO_REASON = 'TODO: describe why this file owns the slot';

function posix(p) {
    return p.replace(/\\/g, '/');
}

function relative(p) {
    return posix(path.relative(ROOT, p));
}

function walk(dir) {
    var out = [];

    if (!fs.existsSync(dir))
        return out;

    fs.readdirSync(dir).sort().forEach(function (name) {
        var full = path.join(dir, name);

        if (fs.statSync(full).isDirectory())
            out = out.concat(walk(full));
        else if (name.endsWith('.d.ts'))
            out.push(full);
    });

    return out;
}

// Every top-level declaration a file contributes. A rename or an emptied file
// has to show up as a manifest diff, so the list is part of the entry.
function declarationsOf(text) {
    var found = [];
    var reModule = /^declare module\s+['"]([^'"]+)['"]/gm;
    var reClass = /^declare class\s+([A-Za-z_$][\w$]*)/gm;
    var reNamespace = /^declare namespace\s+([A-Za-z_$][\w$]*)/gm;
    var reGlobal = /^declare global\b/gm;
    var reOther = /^declare (?:const|function|interface|type|var|let)\s+([A-Za-z_$][\w$]*)/gm;
    var m;

    while ((m = reModule.exec(text)))
        found.push('module:' + m[1]);
    while ((m = reClass.exec(text)))
        found.push('class:' + m[1]);
    while ((m = reNamespace.exec(text)))
        found.push('namespace:' + m[1]);
    while (reGlobal.exec(text))
        found.push('global');
    while ((m = reOther.exec(text)))
        found.push('declaration:' + m[1]);

    return [...new Set(found)].sort();
}

// The runtime module a co-located script declaration names.
function scriptRuntimeName(text, rel) {
    var m = /^declare module\s+['"]([^'"]+)['"]/m.exec(text);

    if (!m)
        throw new Error(rel + ': a co-located .d.ts must start with ' +
            "declare module '<runtime name>' so its corpus slot can be resolved");

    return m[1];
}

// The corpus slot of a sub-path module has always been the historical spelling
// (stream/web -> stream_web, timers/promises -> timers.promises). The manifest
// records the answer; this is only the proposal for a new file, which a review
// corrects before the entry lands.
function proposedScriptTarget(runtimeName) {
    return runtimeName === 'stream/web'
        ? 'stream_web'
        : runtimeName.replace(/\//g, '.');
}

function loadIdl() {
    var defs = require('./util/parser')(IDL_DIR, {});

    var modules = new Set();
    var interfaces = new Set();

    Object.keys(defs).forEach(function (name) {
        var declare = defs[name].declare;

        if (declare.module)
            modules.add(name);
        else if (declare.type === 'interface')
            interfaces.add(name);
    });

    return { modules: modules, interfaces: interfaces };
}

function collect(idl) {
    var files = [];
    var seen = new Map();

    SOURCES.forEach(function (source) {
        walk(source.dir).forEach(function (file) {
            var rel = relative(file);
            var text = fs.readFileSync(file, 'utf8');
            var entry = {
                file: rel,
                declarations: declarationsOf(text)
            };

            if (source.category === 'interface') {
                entry.target = path.basename(file, '.d.ts');
                entry.kind = 'override';
            } else if (source.category === 'module') {
                entry.target = path.basename(file, '.d.ts');
                entry.kind = idl.modules.has(entry.target) ? 'augmentation' : 'authoritative';
            } else {
                entry.target = proposedScriptTarget(scriptRuntimeName(text, rel));
                entry.kind = 'authoritative';
            }

            if (seen.has(entry.file))
                throw new Error('two ownership sources claim ' + entry.file);
            seen.set(entry.file, true);
            files.push(entry);
        });
    });

    return files.sort(function (a, b) {
        return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
    });
}

function readManifest() {
    if (!fs.existsSync(MANIFEST))
        return { version: 1, entries: [] };

    return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
}

function validate(entries) {
    var idl = loadIdl();
    var problems = [];
    var files = new Map();
    var targets = new Map();

    entries.forEach(function (entry) {
        if (!entry.file || !entry.target || !entry.kind)
            problems.push('entry is missing file/target/kind: ' + JSON.stringify(entry));
        if (!entry.reason || entry.reason === TODO_REASON)
            problems.push(entry.file + ': reason is required');

        if (files.has(entry.file))
            problems.push(entry.file + ': owned by two entries');
        files.set(entry.file, entry);

        if (targets.has(entry.target) && entry.kind !== 'augmentation')
            problems.push(entry.target + ': owned by ' + targets.get(entry.target) +
                ' and ' + entry.file);
        targets.set(entry.target, entry.file);

        if (!fs.existsSync(path.join(ROOT, entry.file))) {
            problems.push(entry.file + ': file does not exist');
            return;
        }

        var text = fs.readFileSync(path.join(ROOT, entry.file), 'utf8');
        var declared = declarationsOf(text);

        if (declared.join('\n') !== (entry.declarations || []).join('\n'))
            problems.push(entry.file + ': declarations changed; run --write');

        if (entry.kind === 'override') {
            if (!idl.interfaces.has(entry.target))
                problems.push(entry.file + ': override target ' + entry.target +
                    ' is not an IDL interface');
        } else if (entry.kind === 'augmentation') {
            if (!idl.modules.has(entry.target))
                problems.push(entry.file + ': augmentation target ' + entry.target +
                    ' is not an IDL module');
        } else if (entry.kind === 'authoritative') {
            if (idl.modules.has(entry.target) || idl.interfaces.has(entry.target))
                problems.push(entry.file + ': authoritative target ' + entry.target +
                    ' is described by the IDL');
        } else
            problems.push(entry.file + ': unknown kind ' + entry.kind);
    });

    return problems;
}

function main(argv) {
    var write = argv.indexOf('--write') >= 0;
    var check = argv.indexOf('--check') >= 0;

    if (!write && !check) {
        console.error('usage: fibjs tools/scan_dts_ownership.js --check|--write');
        return 2;
    }

    var idl = loadIdl();
    var entries = collect(idl);
    var old = readManifest();
    var oldByFile = new Map((old.entries || []).map(function (entry) {
        return [entry.file, entry];
    }));

    entries.forEach(function (entry) {
        var previous = oldByFile.get(entry.file);

        // A review decides the target and the reason; --write only refreshes
        // the declarations and proposes entries for new files.
        if (previous) {
            entry.target = previous.target;
            entry.kind = previous.kind;
            entry.reason = previous.reason;
            entry.declarations = declarationsOf(
                fs.readFileSync(path.join(ROOT, entry.file), 'utf8'));
        } else {
            entry.reason = TODO_REASON;
        }
    });

    if (write) {
        var data = { version: 1, entries: entries };
        fs.writeFileSync(MANIFEST, JSON.stringify(data, null, 2) + '\n');
        console.log('✅ wrote ' + relative(MANIFEST) + ' (' + entries.length + ' entries)');
        return 0;
    }

    var problems = validate(entries);
    var declaredFiles = new Set(entries.map(function (entry) { return entry.file; }));
    var listedFiles = new Set((old.entries || []).map(function (entry) { return entry.file; }));

    listedFiles.forEach(function (file) {
        if (!declaredFiles.has(file))
            problems.push(file + ': stale manifest entry');
    });

    if (problems.length) {
        problems.sort().forEach(function (problem) {
            console.error('❌ ' + problem);
        });
        return 1;
    }

    console.log('✅ ' + entries.length + ' hand-written declarations are owned by the manifest');
    return 0;
}

process.exitCode = main(process.argv.slice(2));
