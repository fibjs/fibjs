#!/usr/bin/env fibjs
/**
 * Architecture baseline for idlc special cases (P0 of
 * plans/idlc-hardcode-elimination-implementation-2026-12-10.md).
 *
 * The refactor removes hard-coded names/type switches from the generators in
 * small steps. This tool counts the known debt markers in the idlc sources and
 * compares them with a committed baseline:
 *
 *   fibjs tools/check_idl_architecture.js --write   # accept the current counts
 *   fibjs tools/check_idl_architecture.js --check   # default; CI gate
 *   fibjs tools/check_idl_architecture.js --list    # print the current counts
 *
 * Runs under fibjs (`bin/<dist>/fibjs tools/check_idl_architecture.js`).
 *
 * The baseline is a ratchet: a count may shrink, never grow. Any difference
 * (including a shrink) asks for `--write` so the change is visible in the diff
 * and cannot happen silently.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BASELINE_FILE = path.join(__dirname, 'util/idl_architecture_baseline.json');

const args = process.argv.slice(2);
const write = args.includes('--write');
const list = args.includes('--list');
const quiet = args.includes('--quiet');

// Files that own the generation/validation policy. Hand-written C++ and IDL
// are intentionally out of scope: this is a gate on the toolchain, not on the
// corpus.
const SCAN_FILES = [
    'tools/idlc.js',
    'tools/util/gen_code.js',
    'tools/util/gen_dts.js',
    'tools/util/type-model.js',
    'tools/util/dts-type-model.js',
    'tools/util/model.js',
    'tools/util/callback-types.js',
    'tools/util/field-layout.js',
    'tools/util/narrowed-overloads.js',
    'tools/util/gen_compat_types.js',
    'tools/gen_builtin_types.js',
    'tools/util/check_overloads.js',
    'tools/util/check_unions.js',
    'tools/util/check_generic_types.js',
    'tools/util/check_map_types.js',
    'tools/util/check_callback_shapes.js',
    'tools/util/check_struct_fields.js',
];

const PATTERNS = [
    { id: 'HAND_WRITTEN_MAPS', re: /\bHAND_WRITTEN_MAPS\b/g, desc: 'hand-written named map set' },
    { id: 'MODULE_RUNTIME_NAMES', re: /\bMODULE_RUNTIME_NAMES\b/g, desc: 'module runtime-name table' },
    { id: 'RUNTIME_NAME_TO_UNIT_EXTRA', re: /\bRUNTIME_NAME_TO_UNIT_EXTRA\b/g, desc: 'pure-JS module unit-name table' },
    { id: 'PROPERTY_TYPE_OVERRIDES', re: /\bPROPERTY_TYPE_OVERRIDES\b/g, desc: 'per-property d.ts override table' },
    { id: 'SERVER_INPUT_CONFIGS', re: /\bSERVER_INPUT_CONFIGS\b/g, desc: 'server input alias table' },
    { id: 'EVENT_LISTENER_METHOD_NAMES', re: /\bEVENT_LISTENER_METHOD_NAMES\b/g, desc: 'event listener method-name table' },
    { id: 'SELECTOR_NAMES', re: /\bSELECTOR_NAMES\b/g, desc: 'narrowed-overload selector-name table' },
    { id: 'HANDLE_FIELD_TYPES', re: /\bHANDLE_FIELD_TYPES\b/g, desc: 'async handle field type set' },
    { id: 'GATE_MANAGED_HANDLE_TYPES', re: /\bGATE_MANAGED_HANDLE_TYPES\b/g, desc: 'generic handle field type set' },
    { id: 'MAP_SCALAR_TYPES', re: /\bMAP_SCALAR_TYPES\b/g, desc: 'map value C++ type table' },
    { id: 'typeMap', re: /\btypeMap\b/g, desc: 'C++ type map' },
    { id: 'cpp_field_name', re: /\bcpp_field_name\b/g, desc: 'C macro field rename table' },
    { id: 'is_func_new', re: /\bis_func_new\b/g, desc: 'constructor by member-name inference' },
    { id: 'is_call_operator', re: /\bis_call_operator\b/g, desc: 'call operator by member-name inference' },
    { id: 'get_specname', re: /\bget_specname\b/g, desc: 'C++ identifier/keyword mapping' },
    { id: 'return_used_structs', re: /\breturn_used_structs\b/g, desc: 'return-side struct inference' },
    { id: 'inline_struct_host', re: /\binline_struct_host\b/g, desc: 'struct inline host heuristic' },
    { id: '__inlineInto', re: /\b__inlineInto\b/g, desc: 'struct inline host marker' },
    { id: 'serverAliasFixed', re: /\bserverAliasFixed\b/g, desc: 'hand-written module alias table' },
    { id: 'Union_alias_literals', re: /\bUnion_[A-Za-z0-9_]*/g, desc: 'generated union alias names' },
    { id: 'Options_alias_literals', re: /\bOptions_[A-Za-z0-9_]*/g, desc: 'generated options class names' },
    { id: 'Buffer_name_check', re: /\bunitName\s*===?\s*['"]Buffer['"]/g, desc: 'Buffer d.ts override by name' },
    { id: 'EventEmitter_name_check', re: /\.declare\.extend\s*===?\s*['"]EventEmitter['"]/g, desc: 'EventEmitter support by base name' },
    { id: 'operator_name_check', re: /\bname\s*===?\s*['"]operator['"]/g, desc: 'call operator by member name' },
];

/**
 * Remove comments while keeping line structure and string/template literals.
 * Counting commented-out names would make the baseline churn on documentation
 * edits; counting strings is intentional because generator names are spelled
 * as strings.
 */
function stripComments(source) {
    let out = '';
    let mode = 'code';
    let i = 0;

    while (i < source.length) {
        const c = source[i];
        const d = source[i + 1];

        if (mode === 'code') {
            if (c === '/' && d === '/') {
                mode = 'line';
                i += 2;
            } else if (c === '/' && d === '*') {
                mode = 'block';
                i += 2;
            } else if (c === "'" || c === '"' || c === '`') {
                mode = c;
                out += c;
                i++;
            } else {
                out += c;
                i++;
            }
            continue;
        }

        if (mode === 'line') {
            if (c === '\n') {
                out += c;
                mode = 'code';
            }
            i++;
            continue;
        }

        if (mode === 'block') {
            if (c === '*' && d === '/') {
                mode = 'code';
                i += 2;
            } else {
                if (c === '\n')
                    out += c;
                i++;
            }
            continue;
        }

        // single/double-quoted or template literal: copy it, honoring escapes.
        out += c;
        if (c === '\\' && i + 1 < source.length) {
            out += source[i + 1];
            i += 2;
            continue;
        }
        if (c === mode)
            mode = 'code';
        i++;
    }

    return out;
}

function countMatches(text, re) {
    const matches = text.match(re);
    return matches ? matches.length : 0;
}

function scanFile(relFile) {
    const full = path.join(ROOT, relFile);
    if (!fs.existsSync(full))
        throw new Error(`scanned file is missing: ${relFile}`);

    const text = stripComments(fs.readFileSync(full, 'utf8'));
    const counts = {};
    PATTERNS.forEach((pattern) => {
        const count = countMatches(text, pattern.re);
        if (count)
            counts[pattern.id] = count;
    });

    return counts;
}

function scan() {
    const counts = {};
    SCAN_FILES.forEach((file) => {
        const fileCounts = scanFile(file);
        if (Object.keys(fileCounts).length)
            counts[file] = fileCounts;
    });
    return counts;
}

function sortedCounts(counts) {
    const out = {};
    Object.keys(counts).sort().forEach((file) => {
        const entry = {};
        Object.keys(counts[file]).sort().forEach((pattern) => {
            entry[pattern] = counts[file][pattern];
        });
        out[file] = entry;
    });
    return out;
}

function loadBaseline() {
    if (!fs.existsSync(BASELINE_FILE))
        return null;
    try {
        return JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'));
    } catch (e) {
        throw new Error(`cannot parse ${BASELINE_FILE}: ${e.message}`);
    }
}

function printCounts(counts) {
    Object.keys(counts).sort().forEach((file) => {
        console.log(file);
        Object.keys(counts[file]).sort().forEach((pattern) => {
            console.log(`    ${pattern}: ${counts[file][pattern]}`);
        });
    });
}

function diffCounts(before, after) {
    const changes = [];
    const files = new Set([...Object.keys(before), ...Object.keys(after)]);
    Array.from(files).sort().forEach((file) => {
        const a = before[file] || {};
        const b = after[file] || {};
        const patterns = new Set([...Object.keys(a), ...Object.keys(b)]);
        Array.from(patterns).sort().forEach((pattern) => {
            const oldCount = a[pattern] || 0;
            const newCount = b[pattern] || 0;
            if (oldCount !== newCount)
                changes.push({ file, pattern, oldCount, newCount });
        });
    });
    return changes;
}

function main() {
    let counts;
    try {
        counts = sortedCounts(scan());
    } catch (e) {
        console.error(`❌ ${e.message}`);
        process.exit(1);
    }

    if (list)
        printCounts(counts);

    if (write) {
        const payload = {
            _comment: 'Generated by tools/check_idl_architecture.js --write; do not edit by hand. The counts are a ratchet: they may shrink, never grow.',
            version: 1,
            scannedFiles: SCAN_FILES,
            patterns: PATTERNS.map(p => ({ id: p.id, description: p.desc })),
            counts,
        };
        fs.writeFileSync(BASELINE_FILE, JSON.stringify(payload, null, 2) + '\n');
        console.log(`✅ wrote ${path.relative(ROOT, BASELINE_FILE)}`);
        return;
    }

    const baseline = loadBaseline();
    if (!baseline) {
        console.error(`❌ baseline not found: ${path.relative(ROOT, BASELINE_FILE)}`);
        console.error('   run `fibjs tools/check_idl_architecture.js --write` and commit the result');
        process.exit(1);
    }

    const changes = diffCounts(baseline.counts || {}, counts);
    if (!changes.length) {
        if (!quiet)
            console.log('✅ idlc architecture baseline matches');
        return;
    }

    console.error('❌ idlc architecture counts differ from the baseline:');
    changes.forEach((c) => {
        console.error(`   ${c.file} :: ${c.pattern}: ${c.oldCount} -> ${c.newCount}`);
    });
    console.error('');
    console.error('   The baseline is a ratchet. A removed special case is progress:');
    console.error('   run `fibjs tools/check_idl_architecture.js --write` and commit the');
    console.error('   baseline update together with the code that removed it.');
    process.exit(1);
}

main();
