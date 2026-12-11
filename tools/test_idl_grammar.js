#!/usr/bin/env fibjs
/**
 * IDL grammar fixtures (P0 of
 * plans/idlc-hardcode-elimination-implementation-2026-12-10.md).
 *
 * Every syntax addition starts here: a positive fixture, at least one negative
 * fixture, and (for interface/module declarations) a parse -> normalize ->
 * parse round-trip through the corpus formatter. The real `idl/*.idl` corpus is
 * parsed as well, so a grammar change that breaks an existing declaration
 * fails before idlc runs.
 *
 * Usage:
 *   fibjs tools/test_idl_grammar.js
 *   fibjs tools/test_idl_grammar.js --no-corpus
 *   fibjs tools/test_idl_grammar.js --filter union
 *
 * Runs under fibjs (`bin/<dist>/fibjs tools/test_idl_grammar.js`).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const peg = require('pegjs');

const ROOT = path.resolve(__dirname, '..');
const GRAMMAR = path.resolve(__dirname, 'util/idl-def.pegjs');
const FIXTURES = path.resolve(__dirname, 'util/fixtures/idl');
const IDL_DIR = path.join(ROOT, 'idl');

const args = process.argv.slice(2);
const noCorpus = args.includes('--no-corpus');
const filterArg = args.indexOf('--filter');
const filter = filterArg >= 0 ? args[filterArg + 1] : null;

if (filterArg >= 0 && !filter) {
    console.error('❌ --filter needs a substring');
    process.exit(1);
}

const grammar = fs.readFileSync(GRAMMAR, 'utf8');
const parser = peg.generate(grammar);

const generator = require('./util/generator');
const idlParser = require('./util/parser');

function fixtureFiles(dir) {
    if (!fs.existsSync(dir))
        return [];

    return fs.readdirSync(dir)
        .filter(name => name.endsWith('.idl'))
        .filter(name => !filter || name.indexOf(filter) >= 0)
        .sort()
        .map(name => path.join(dir, name));
}

function parseText(text) {
    try {
        return { ok: true, value: parser.parse(text) };
    } catch (e) {
        return { ok: false, error: e };
    }
}

function normalizeForCompare(def) {
    // The parser attaches documentation nodes; the formatter keeps them, but
    // the exact comment text is not part of this syntax test. Compare the
    // declaration/member structure only.
    const copy = JSON.parse(JSON.stringify(def));
    delete copy.declare.doc;
    (copy.members || []).forEach((member) => {
        delete member.doc;
        // The explicit constructor/call spelling normalizes to the historical
        // method IR; the formatter emits the historical spelling, so the
        // flags are not part of the syntax round-trip.
        delete member.explicitConstructor;
        delete member.explicitCall;
    });
    return copy;
}

function roundTrip(def) {
    let text;
    if (def.declare.type === 'interface')
        text = generator.normalizeIDLTextFromInterfaceDef(def);
    else if (def.declare.type === 'module')
        text = generator.normalizeIDLTextFromModuleDef(def);
    else if (def.declare.type === 'struct')
        text = generator.normalizeIDLTextFromStructDef(def);
    else
        return null;

    const second = parser.parse(text);
    const a = normalizeForCompare(def);
    const b = normalizeForCompare(second);
    if (JSON.stringify(a) !== JSON.stringify(b)) {
        throw new Error('round-trip changed the IR\n--- normalized ---\n' + text +
            '\n--- before ---\n' + JSON.stringify(a, null, 2) +
            '\n--- after ---\n' + JSON.stringify(b, null, 2));
    }
}

function checkDeclarationShape(file, def) {
    const name = path.basename(file);
    const facets = new Map((def.facets || []).map((facet) => [facet.name, facet.value]));

    if (name === 'scalar.idl') {
        if (def.declare.type !== 'scalar' || def.declare.extend !== 'Boolean')
            throw new Error('scalar declaration base is not Boolean');
        if (facets.get('cpp') !== 'bool'
            || facets.get('ts') !== 'boolean | number | string'
            || facets.get('load') !== 'lenient')
            throw new Error('scalar facets changed');
    } else if (name === 'opaque.idl') {
        if (def.declare.type !== 'opaque')
            throw new Error('opaque declaration type changed');
        if (facets.get('cpp') !== 'v8::Local<v8::Value>'
            || facets.get('ts') !== 'Class_Headers | FIBJS.HeaderMap | (string[])[]'
            || facets.get('load') !== 'Headers::load')
            throw new Error('opaque facets changed');
    } else if (name === 'record_host.idl') {
        if (def.declare.type !== 'struct'
            || def.declare.recordDirection !== 'both'
            || def.declare.host !== 'RecordHost')
            throw new Error('record host/direction was not recorded');
        if (def.fields.length !== 2
            || !def.fields[0].required
            || def.fields[1].default === undefined)
            throw new Error('record fields changed');
    } else if (name === 'record_out.idl') {
        if (def.declare.recordDirection !== 'out')
            throw new Error('record direction was not recorded');
    } else if (name === 'tuple_basic.idl') {
        if (!def.declare.tuple || def.fields.length !== 2
            || def.fields[0].name !== 'name')
            throw new Error('tuple declaration was not recorded');
    } else if (name === 'nullable_positions.idl') {
        const prop = def.members.find((member) => member.name === 'optionalName');
        const method = def.members.find((member) => member.name === 'read');
        if (!prop || prop.type !== 'Nullable<String>')
            throw new Error('Nullable property type changed');
        if (!method || method.type !== 'Nullable<Buffer>')
            throw new Error('Nullable return type changed');
    } else if (name === 'explicit_constructor_call.idl') {
        const ctor = def.members.find((member) => member.explicitConstructor);
        const call = def.members.find((member) => member.explicitCall);
        if (!ctor || ctor.name !== 'ExplicitWidget' || ctor.memType !== 'method')
            throw new Error('explicit constructor was not normalized');
        if (!call || call.name !== 'operator' || call.memType !== 'method')
            throw new Error('explicit call operator was not normalized');
    }
}

function main() {
    const failures = [];
    let passes = 0;

    fixtureFiles(path.join(FIXTURES, 'positive')).forEach((file) => {
        const text = fs.readFileSync(file, 'utf8');
        const result = parseText(text);
        if (!result.ok) {
            failures.push(`${path.relative(ROOT, file)}: expected to parse, got: ${result.error.message}`);
            return;
        }

        try {
            idlParser.normalizeMembers(result.value);
            checkDeclarationShape(file, result.value);
            roundTrip(result.value);
        } catch (e) {
            failures.push(`${path.relative(ROOT, file)}: ${e.message}`);
            return;
        }

        passes++;
    });

    fixtureFiles(path.join(FIXTURES, 'negative')).forEach((file) => {
        const text = fs.readFileSync(file, 'utf8');
        const result = parseText(text);
        if (result.ok)
            failures.push(`${path.relative(ROOT, file)}: expected a parse error, but it parsed`);
        else
            passes++;
    });

    if (!noCorpus) {
        try {
            const defs = require('./util/parser')(IDL_DIR);
            const count = Object.keys(defs).length;
            if (!count)
                failures.push('idl/*.idl: parser returned no definitions');
            else
                console.log(`   corpus: ${count} definitions parsed`);
            passes++;
        } catch (e) {
            failures.push(`idl/*.idl: ${e.message}`);
        }
    }

    if (failures.length) {
        console.error(`❌ ${failures.length} grammar fixture(s) failed:`);
        failures.forEach((failure) => console.error(`   ${failure}`));
        process.exit(1);
    }

    console.log(`✅ IDL grammar fixtures passed (${passes} checks)`);
}

main();
