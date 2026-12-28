#!/usr/bin/env fibjs
/*
 * man.js
 *
 * fibjs --man support: the manual of the runtime, read from the binary.
 *
 *   fibjs --man                          list the modules
 *   fibjs --man <module>                 the module page
 *   fibjs --man <module>.<member>        one member (an alias resolves to the
 *                                        object page it points at)
 *   fibjs --man <Name>                   the object page (a Class_* interface,
 *                                        e.g. `fibjs --man HttpRequest`) or the
 *                                        record page (`ReadFileOptions`)
 *   fibjs --man -k <word>                search names and descriptions
 *
 * The pages come from the very data `fibjs --check` checks against: the
 * built-in types assembled from @fibjs/types and embedded in the binary (see
 * tools/gen_builtin_types.js). They are read through fs as read-only virtual
 * files under `@fibjs/types/`, so nothing is read from the real disk or the
 * network. The IDL comments in that corpus are the manual, so the command
 * always describes the version of the runtime it runs on.
 *
 * Only the files a query needs are parsed (the checker's view of a module is
 * one .d.ts file); `--list` reads nothing but the manifest and `-k` scans
 * the corpus.
 *
 * Usage/exit code follow the CLI help convention (R2/R3): `--help` is
 * handled first and writes to stdout, argument errors write the reason plus
 * the same usage to stderr and exit 1, a name that does not resolve exits 1.
 */

'use strict';

const builtin = require('internal/types_corpus');

const VERSION = builtin.version;
const MODULE_PREFIX = 'dts/module/';
const INTERFACE_PREFIX = 'dts/interface/';
const RECORD_FILE = 'dts/_import/_fibjs.d.ts';
const GLOBALS_FILE = 'dts/module/global.d.ts';

const USAGE = [
    'Usage: fibjs --man [options] [name]',
    '',
    'Look up the manual of the runtime embedded in the binary: the modules,',
    'the objects and records they export and every member, read from the same',
    'built-in types `fibjs --check` uses.',
    '',
    'Options:',
    '  -k, --search <word>         search names and descriptions',
    '      --list                  list the modules (the default without a name)',
    '  -h, --help                  print this message',
    '',
    'Examples:',
    '  fibjs --man http            the http module',
    '  fibjs --man http.Server     the Server object (Class_HttpServer)',
    '  fibjs --man ReadFileOptions the fields of a shared options record',
    '  fibjs --man fs.readFile     all overloads and their parameters',
    '  fibjs --man -k cookie       everything that mentions cookie',
    '',
    'Names accept the node:/fibjs: prefixes: `fibjs --man node:fs`.',
    '',
    'Run `fibjs --help` for the global options.'
].join('\n');

// ---------------------------------------------------------------------------
// the corpus, parsed on demand: the index keeps `decl` + `doc` per member and
// the helpers below derive the name and the kind from the declaration line
// ---------------------------------------------------------------------------

function aliasTarget(decl) {
    const m = /^const\s+(\w+):\s*typeof\s+(Class_\w+);/.exec(decl);

    return m ? { name: m[1], target: m[2] } : null;
}

function entryName(decl) {
    const m = /^(?:(?:readonly|static|declare|abstract|const|var|let|function)\s+)*("[^"]+"|\[[^\]]*\]|\w+)/.exec(decl);

    return m ? m[1].replace(/^"/, '').replace(/"$/, '') : decl;
}

function entryKind(decl) {
    if (aliasTarget(decl))
        return 'alias';
    if (decl.startsWith('function '))
        return 'function';
    if (decl.startsWith('const '))
        return 'const';
    if (decl.startsWith('var '))
        return 'var';

    return 'member';
}

function memberKind(decl) {
    const base = decl.replace(/^static\s+/, '');
    const kind = base.startsWith('constructor(') ? 'constructor'
        : base.startsWith('[') || base.startsWith('"[') ? 'symbol'
            : /^on\(event:/.test(base) ? 'event'
                : base.includes('(') ? 'method'
                    : 'prop';

    return decl.startsWith('static ') && (kind === 'method' || kind === 'prop')
        ? 'static-' + kind
        : kind;
}

function jsdocText(lines) {
    if (!lines.length)
        return '';

    const body = [];

    for (const line of lines) {
        let t = line.trim();

        if (t === '/**' || t === '*/' || t === '*') {
            body.push('');
            continue;
        }
        if (t.startsWith('/**'))
            t = t.slice(3);
        if (t.endsWith('*/'))
            t = t.slice(0, -2);
        if (t.startsWith('*'))
            t = t.slice(1);
        if (t.startsWith(' '))
            t = t.slice(1);
        body.push(t);
    }

    if (body.length && body[0].trim() === '')
        body.shift();
    while (body.length && body[body.length - 1].trim() === '')
        body.pop();

    let text = body.join('\n');

    // the generator marks the summary with @description
    text = text.replace(/^\s*!?\s*@description\s?/, '');

    // dedent: drop the smallest common indent
    const indents = text.split('\n').filter(l => l.trim()).map(l => l.length - l.trimStart().length);

    if (indents.length) {
        const cut = Math.min.apply(null, indents);

        if (cut > 0)
            text = text.split('\n').map(l => l.slice(cut)).join('\n');
    }

    return text.trim();
}

// A declaration whose parameter or return type is an inline object spans
// several lines in the emitted .d.ts (`on(event: "open", listener: (ev: {`
// then the fields, then `})=>void): this;`). Counting the brackets tells where
// the declaration ends, so a member keeps one signature instead of being cut
// at the first line break.
function bracketDelta(text) {
    let delta = 0;

    for (const ch of text) {
        if (ch === '(' || ch === '{' || ch === '[')
            delta++;
        else if (ch === ')' || ch === '}' || ch === ']')
            delta--;
    }

    return delta;
}

// The JSDoc block directly above line `index`, or ''.
function docAbove(lines, index) {
    let start = index;

    while (start > 0 && !lines[start - 1].trim().startsWith('/**'))
        start--;

    if (start > 0)
        start--;

    const doc = [];

    for (let i = start; i < index; i++)
        if (lines[i].trim())
            doc.push(lines[i]);

    return doc.length && doc[0].trim().startsWith('/**') ? jsdocText(doc) : '';
}

// Read an inline object declaration starting at line `index`; inline fields
// stay one declaration instead of leaking their inner lines into the caller.
function readDeclaration(lines, index) {
    let decl = lines[index].trim();
    let last = index;

    for (let depth = bracketDelta(decl); depth > 0 || !decl.endsWith(';');) {
        if (last + 1 >= lines.length)
            break;

        last++;
        const next = lines[last].trim();
        decl += ' ' + next;
        depth += bracketDelta(next);
    }

    return { decl: decl, last: last };
}

// Read the JSDoc block starting at `index`; returns its last line.
function readJsdoc(lines, index) {
    const doc = [lines[index]];
    let last = index;

    while (last + 1 < lines.length && !lines[last].trim().endsWith('*/')) {
        last++;
        doc.push(lines[last]);
    }

    return { doc: doc, last: last };
}

// one .d.ts file of the map -> { kind, name, base, doc, file, exports|members }
const parsed = Object.create(null);

function parse(rel) {
    const text = builtin.read(rel);

    if (text === undefined)
        return null;

    const cached = parsed[rel];

    if (cached !== undefined)
        return cached;

    const lines = text.split('\n');
    const head = /^declare module '([^']+)' \{|^declare class (Class_\w+)(?:<[^>]*>)?(?: extends ([A-Za-z_$][\w.$]*)(?:<[^>]*>)?)? \{/;
    let declIdx = -1;
    let result = null;

    for (let i = 0; i < lines.length; i++) {
        const m = head.exec(lines[i]);

        if (m) {
            declIdx = i;
            result = m[1]
                ? { kind: 'module', name: m[1] }
                : { kind: 'class', name: m[2], base: m[3] || '' };
            break;
        }
    }

    if (declIdx < 0)
        return (parsed[rel] = null);

    // JSDoc above the declaration
    result.doc = docAbove(lines, declIdx);

    // members: optional JSDoc block + one-line declaration, 4-space indent
    const members = [];
    let doc = null;

    for (let i = declIdx + 1; i < lines.length; i++) {
        const line = lines[i];
        const t = line.trim();

        if (t === '}' && line[0] === '}')
            break;

        if (t.startsWith('/**')) {
            const block = readJsdoc(lines, i);
            doc = block.doc;
            i = block.last;
            continue;
        }

        if (!t)
            continue;

        if (t.startsWith('//'))
            continue;

        // the callable modules (`test`, `assert`, ...) wrap everything but the
        // call overloads in a namespace merged with a function named after the
        // module, published with `export =`: the namespace members are the
        // module's own, the wrapper is not
        if (/^namespace\s+[$A-Za-z_][\w$]*\s*\{$/.test(t))
            continue;

        if (t === '}')
            continue;

        if (/^export\s+=/.test(t))
            continue;

        // Re-emit the whole declaration: a line break inside a type literal is
        // a formatting detail of the .d.ts, not a signature boundary.
        const parsedDecl = readDeclaration(lines, i);
        i = parsedDecl.last;

        members.push({
            decl: parsedDecl.decl.replace(/^export\s+/, ''),
            doc: doc ? jsdocText(doc) : ''
        });
        doc = null;
    }

    // A class can add its base through a merged interface declaration
    // (`declare class Class_X { ... }` plus
    // `interface Class_X extends Base {}`): `declare class X extends
    // Uint8Array` cannot satisfy Uint8Array's static side while the separate
    // interface merge can. The manual still shows the base class, so read it
    // from the merge when the class head does not carry one.
    if (result.kind === 'class' && !result.base) {
        const merged = /^interface\s+(Class_\w+)(?:<[^>]*>)?\s+extends\s+([A-Za-z_$][\w.$]*)(?:<[^>]*>)?\s*\{/;

        for (const line of lines) {
            const m = merged.exec(line);

            if (m && m[1] === result.name) {
                result.base = m[2];
                break;
            }
        }
    }

    result.file = rel;
    if (result.kind === 'module')
        result.exports = members;
    else
        result.members = members;

    return (parsed[rel] = result);
}

let moduleNameList;

function moduleNames() {
    if (!moduleNameList)
        moduleNameList = builtin.list()
            .filter(rel => rel.startsWith(MODULE_PREFIX) && rel.endsWith('.d.ts'))
            .map(rel => rel.slice(MODULE_PREFIX.length, -'.d.ts'.length))
            .sort();

    return moduleNameList;
}

let interfaceNameList;

function interfaceNames() {
    if (!interfaceNameList)
        interfaceNameList = builtin.list()
            .filter(rel => rel.startsWith(INTERFACE_PREFIX) && rel.endsWith('.d.ts'))
            .map(rel => rel.slice(INTERFACE_PREFIX.length, -'.d.ts'.length))
            .sort();

    return interfaceNameList;
}

// ---------------------------------------------------------------------------
// records: `type ReadFileOptions = { ... }` in the import file. They are
// shared by every module and class, so they get their own page and are never
// inlined into the member that uses them.
// ---------------------------------------------------------------------------

let recordIndex;

function recordMap() {
    if (recordIndex)
        return recordIndex;

    recordIndex = Object.create(null);

    const text = builtin.read(RECORD_FILE);

    if (!text)
        return recordIndex;

    const lines = text.split('\n');

    for (let i = 0; i < lines.length; i++) {
        const m = /^\s*type\s+(\w+)\s*=\s*\{\s*$/.exec(lines[i]);

        if (!m)
            continue;

        const record = {
            name: m[1],
            file: RECORD_FILE,
            doc: docAbove(lines, i),
            fields: []
        };

        let fieldDoc = null;
        let depth = 1;
        let j = i + 1;

        for (; j < lines.length && depth > 0; j++) {
            const line = lines[j];
            const t = line.trim();

            if (t.startsWith('/**')) {
                const block = readJsdoc(lines, j);
                fieldDoc = block.doc;
                j = block.last;
                continue;
            }

            if (!t || t.startsWith('//'))
                continue;

            if (t === '}') {
                depth--;
                continue;
            }
            if (t === '};') {
                depth--;
                if (!depth)
                    break;
                continue;
            }

            // a field may carry an inline object type; keep the declaration
            // together and do not treat its inner lines as comments
            const fieldDecl = readDeclaration(lines, j);
            j = fieldDecl.last;

            record.fields.push({
                decl: fieldDecl.decl,
                doc: fieldDoc ? jsdocText(fieldDoc) : ''
            });
            fieldDoc = null;
        }

        recordIndex[record.name] = record;
        i = j;
    }

    return recordIndex;
}

function recordNames() {
    return Object.keys(recordMap()).sort();
}

function loadRecord(name) {
    return recordMap()[name] || null;
}

function findRecord(name) {
    const map = recordMap();

    if (map[name])
        return name;

    const lower = name.toLowerCase();

    return recordNames().find(n => n.toLowerCase() === lower) || null;
}

// The exact-name half of findModule. Module names are lower-case by
// convention, so the case-insensitive match has to come *after* the class and
// the global lookups in resolve() - otherwise the `buffer` module would shadow
// the `Buffer` class (and `--man Buffer` would render the buffer module page
// instead of the class page).
function hasModule(name) {
    return builtin.has(MODULE_PREFIX + name + '.d.ts');
}

function hasClass(name) {
    const short = name.replace(/^Class_/, '');

    return builtin.has(INTERFACE_PREFIX + short + '.d.ts');
}

function loadModule(name) {
    return parse(MODULE_PREFIX + name + '.d.ts');
}

function loadClass(name) {
    return parse(INTERFACE_PREFIX + name.replace(/^Class_/, '') + '.d.ts');
}

// ---------------------------------------------------------------------------
// lookup
// ---------------------------------------------------------------------------

function findModule(name) {
    if (hasModule(name))
        return name;

    const lower = name.toLowerCase();

    return moduleNames().find(n => n.toLowerCase() === lower) || null;
}

function findClass(name) {
    const short = name.replace(/^Class_/, '');

    if (hasClass(short))
        return 'Class_' + short;

    const lower = short.toLowerCase();

    for (const n of interfaceNames())
        if (n.toLowerCase() === lower)
            return 'Class_' + n;

    return null;
}

// `const Buffer: typeof Class_Buffer;` in the global module, or the
// `typeof import('global').Buffer` alias of the generated globals file
function findGlobal(name) {
    const globals = loadModule('global');

    if (globals)
        for (const e of globals.exports) {
            const a = aliasTarget(e.decl);

            if (a && a.name === name)
                return a.target;
        }

    const generated = builtin.read('dts/_builtin/globals.d.ts') || '';

    if (new RegExp('^declare const ' + name + ': typeof import\\(\'global\'\\).*;', 'm').test(generated))
        return findClass(name) || null;

    return null;
}

function classMembers(name) {
    const out = [];
    const seen = Object.create(null);
    let cur = loadClass(name);

    while (cur && !seen[cur.name]) {
        seen[cur.name] = true;
        out.push.apply(out, cur.members);
        cur = cur.base ? loadClass(cur.base) : null;
    }

    return out;
}

function findMembers(ownerKind, ownerName, member) {
    const list = ownerKind === 'module'
        ? loadModule(ownerName).exports
        : classMembers(ownerName);

    return list.filter(e => entryName(e.decl) === member);
}

function resolveDotted(q) {
    // A symbol member is spelled `[Symbol.iterator]`; its dot belongs to the
    // member, not to the owner/member separator. Split there before the usual
    // last-dot form so the listed symbol members are reachable.
    const symbolAt = q.indexOf('.[');
    const last = symbolAt > 0 ? symbolAt : q.lastIndexOf('.');

    if (last <= 0)
        return null;

    const ownerPart = q.slice(0, last);
    const member = q.slice(symbolAt > 0 ? symbolAt + 1 : last + 1);

    const owner = resolve(ownerPart);

    if (!owner || (owner.kind !== 'module' && owner.kind !== 'class'))
        return null;

    if (!findMembers(owner.kind, owner.name, member).length)
        return null;

    return owner.kind === 'module'
        ? { kind: 'member', module: owner.name, name: member, alias: q }
        : { kind: 'class-member', owner: owner.name, name: member, alias: q };
}

function resolve(query) {
    const q = String(query).replace(/^(node:|fibjs:)/, '');
    const dot = q.indexOf('.');

    if (dot < 0) {
        // An exact module name wins (that is how `fs`, `http`, ... resolve);
        // the class and the global come next, and the case-insensitive module
        // match is the fallback. `Buffer` is the reason for the order: there
        // is both a `Buffer` class and a `buffer` module, and the class page
        // is what a bare `--man Buffer` means.
        if (hasModule(q))
            return { kind: 'module', name: q };

        const cls = findClass(q);

        if (cls)
            return { kind: 'class', name: cls, alias: q === cls.replace(/^Class_/, '') ? undefined : q };

        const rec = findRecord(q);

        if (rec)
            return { kind: 'record', name: rec, alias: q === rec ? undefined : q };

        const global = findGlobal(q);

        if (global)
            return { kind: 'class', name: global, alias: q };

        const mod = findModule(q);

        if (mod)
            return { kind: 'module', name: mod };

        return null;
    }

    // An exact module name wins even when it contains a dot (`fs.promises`).
    // The dotted forms below are member lookups, not alternative spellings of
    // an existing module name.
    if (hasModule(q))
        return { kind: 'module', name: q };

    const modName = findModule(q.slice(0, dot));

    if (modName) {
        const member = q.slice(dot + 1);
        const query_name = modName + '.' + member;

        for (const e of loadModule(modName).exports) {
            if (entryName(e.decl) !== member)
                continue;

            const a = aliasTarget(e.decl);

            if (a)
                return { kind: 'class', name: a.target, alias: query_name };

            return entryKind(e.decl) === 'function'
                ? { kind: 'function', module: modName, name: member }
                : { kind: 'member', module: modName, name: member };
        }

        // `http.HttpRequest` reaches the object page as well.
        const cls = findClass(member);

        if (cls)
            return { kind: 'class', name: cls, alias: query_name };

        // Records are declared once and shared, but a module-qualified name
        // (`fs.ReadFileOptions`) still opens the canonical record page.
        const rec = findRecord(member);

        if (rec)
            return { kind: 'record', name: rec, alias: query_name };
    }

    // `<Class>.<member>` and `<module>.<Class>.<member>`.
    return resolveDotted(q);
}

function suggestions(q) {
    const word = q.toLowerCase().replace(/^(node:|fibjs:)/, '');
    const hits = [];

    for (const n of moduleNames())
        if (n.toLowerCase().includes(word))
            hits.push(n);

    for (const n of interfaceNames())
        if (n.toLowerCase().includes(word))
            hits.push(n);

    for (const n of recordNames())
        if (n.toLowerCase().includes(word))
            hits.push(n);

    return hits.slice(0, 3);
}

// ---------------------------------------------------------------------------
// rendering
// ---------------------------------------------------------------------------

// A member doc split into the pieces the renderer shows as sections. The raw
// text is kept in `entry.doc`; this structure only changes presentation.
function trimBlank(lines) {
    const out = lines.slice();

    while (out.length && !out[0].trim())
        out.shift();
    while (out.length && !out[out.length - 1].trim())
        out.pop();

    return out;
}

function parseDoc(text) {
    const doc = {
        summary: '',
        detail: [],
        params: [],
        returns: null,
        throws: [],
        see: [],
        deprecated: null,
        default: null
    };

    if (!text)
        return doc;

    let lines = String(text).replace(/^\s*!?\s*@description\s?/, '').split('\n').map(l => l.trimRight());

    lines = trimBlank(lines);

    let i = 0;
    const summary = [];

    while (i < lines.length && lines[i].trim() && !/^\s*@\w+/.test(lines[i])) {
        summary.push(lines[i].trim());
        i++;
    }
    doc.summary = summary.join(' ');

    const detail = [];

    for (; i < lines.length; i++) {
        if (/^\s*@\w+/.test(lines[i]))
            break;
        detail.push(lines[i]);
    }
    doc.detail = trimBlank(detail);

    while (i < lines.length) {
        const m = /^\s*@(\w+)\s*(.*)$/.exec(lines[i]);

        if (!m) {
            i++;
            continue;
        }

        const tag = m[1].toLowerCase();
        const rest = m[2] || '';
        const body = [];

        i++;
        while (i < lines.length && !/^\s*@\w+/.test(lines[i])) {
            body.push(lines[i]);
            i++;
        }

        if (tag === 'param') {
            const pm = /^(\S+)\s*(.*)$/.exec(rest);

            if (pm)
                doc.params.push({ name: pm[1], lines: trimBlank([pm[2]].concat(body)) });
        } else if (tag === 'return' || tag === 'returns') {
            doc.returns = { lines: trimBlank([rest].concat(body)) };
        } else if (tag === 'throws' || tag === 'throw') {
            doc.throws.push(trimBlank([rest].concat(body)));
        } else if (tag === 'see') {
            doc.see.push(trimBlank([rest].concat(body)).join(' '));
        } else if (tag === 'deprecated') {
            doc.deprecated = trimBlank([rest].concat(body)).join(' ');
        } else if (tag === 'default') {
            doc.default = trimBlank([rest].concat(body)).join(' ');
        } else {
            // An unknown tag stays visible instead of being dropped.
            doc.detail.push('@' + tag + (rest ? ' ' + rest : ''));
            body.forEach(l => doc.detail.push(l));
        }
    }

    return doc;
}

// Prefer the full documentation over the one-line comments that narrow
// type-only overloads carry in the .d.ts.
function docScore(entry) {
    const raw = String(entry.doc || '');
    const doc = entry.docData || (entry.docData = parseDoc(raw));
    let score = 0;

    if (doc.params.length || doc.returns)
        score += 4;
    if (doc.detail.length)
        score += 2;
    score += Math.min(3, Math.floor(raw.length / 100));

    const nonEmpty = raw.split('\n').filter(l => l.trim()).length;

    if (nonEmpty <= 1 && !doc.params.length && !doc.returns && raw.length < 80)
        score -= 6;

    return score;
}

function pickPrimary(entries) {
    let best = entries[0];
    let bestScore = docScore(best);

    for (let i = 1; i < entries.length; i++) {
        const score = docScore(entries[i]);

        if (score > bestScore) {
            best = entries[i];
            bestScore = score;
        }
    }

    return best;
}

// group the overloads of one name so all signatures are listed once, with the
// documentation of the first documented overload under them
function groupByName(list, nameOf) {
    const byName = Object.create(null);
    const order = [];

    for (const e of list) {
        const n = nameOf(e);

        if (!byName[n]) {
            byName[n] = [];
            order.push(n);
        }
        byName[n].push(e);
    }

    return order.map(n => ({ name: n, entries: byName[n] }));
}

const MODULE_GROUPS = [
    ['alias', 'Types'],
    ['function', 'Functions'],
    ['const', 'Constants'],
    ['var', 'Properties']
];

const CLASS_GROUPS = [
    ['constructor', 'Constructors'],
    ['prop', 'Properties'],
    ['method', 'Methods'],
    ['event', 'Events'],
    ['static-prop', 'Static properties'],
    ['static-method', 'Static methods'],
    ['symbol', 'Symbol members']
];

function hasDocContent(doc) {
    return !!(doc.summary || doc.deprecated || doc.params.length || doc.returns ||
        doc.throws.length || doc.detail.length || doc.see.length);
}

function renderDocSections(out, doc, indent) {
    const pad = ' '.repeat(indent || 0);

    function line(s) {
        out.push(pad + s);
    }
    function block(lines, extra) {
        const p = pad + ' '.repeat(extra || 0);

        lines.forEach(l => out.push(l ? p + l : ''));
    }

    if (doc.summary)
        line(doc.summary);

    if (doc.deprecated) {
        out.push('');
        line('Deprecated: ' + doc.deprecated);
    }

    if (doc.params.length) {
        out.push('');
        line('Parameters:');
        doc.params.forEach(p => {
            line('  ' + p.name + ':');
            block(p.lines, 4);
        });
    }

    if (doc.returns) {
        out.push('');
        line('Returns:');
        block(doc.returns.lines, 2);
    }

    if (doc.throws.length) {
        out.push('');
        line('Throws:');
        doc.throws.forEach(t => block(t, 2));
    }

    if (doc.detail.length) {
        out.push('');
        line('Details:');
        block(doc.detail, 2);
    }

    if (doc.see.length) {
        out.push('');
        line('See also:');
        doc.see.forEach(s => line('  ' + s));
    }
}

function primaryDecl(entry) {
    const a = aliasTarget(entry.decl);

    return a ? 'type ' + a.name + ' = ' + a.target : entry.decl.replace(/;$/, '');
}

// The index shows one runtime signature per member. Narrow type-only
// declarations stay in the overload count and appear on the member page.
function renderIndex(out, list, nameOf, pick) {
    for (const g of groupByName(list, nameOf)) {
        const primary = (pick || pickPrimary)(g.entries);
        const extra = g.entries.length - 1;

        out.push('  ' + primaryDecl(primary) + (extra > 0 ? '  (+' + extra + ' overloads)' : ''));
    }
}

function renderModule(name) {
    const m = loadModule(name);
    const out = ['# Module ' + name];

    if (m.doc)
        renderDocSections(out, parseDoc(m.doc));

    for (const [kind, title] of MODULE_GROUPS) {
        const list = m.exports.filter(e => entryKind(e.decl) === kind);

        if (!list.length)
            continue;

        out.push('');
        out.push('## ' + title);
        renderIndex(out, list, e => aliasTarget(e.decl) ? aliasTarget(e.decl).name : entryName(e.decl));
    }

    out.push('');
    out.push('(' + moduleNames().length + ' modules / ' +
        interfaceNames().length + ' objects; `fibjs --man ' + name +
        '.<member>` for a member page, `fibjs --man -k <word>` to search)');

    return out.join('\n');
}

function renderClass(name, alias) {
    const c = loadClass(name);
    const short = name.replace(/^Class_/, '');
    const title = alias && alias !== name && alias !== short
        ? alias + ' (' + name + ')'
        : short + (short !== name ? ' (' + name + ')' : '');
    const out = ['# Object ' + title +
        (c.base ? '  extends ' + c.base : '')];

    if (c.doc)
        renderDocSections(out, parseDoc(c.doc));

    for (const [kind, title] of CLASS_GROUPS) {
        const list = c.members.filter(m => memberKind(m.decl) === kind);

        if (!list.length)
            continue;

        out.push('');
        out.push('## ' + title);
        // Event declarations are one per event name: keep the first (the
        // most specific typed listener) visible instead of the best-documented
        // generic fallback.
        renderIndex(out, list, m => entryName(m.decl), kind === 'event' ? entries => entries[0] : undefined);
    }

    out.push('');
    out.push('(`fibjs --man <name>.<member>` for a member page)');

    return out.join('\n');
}

function renderRecord(name, alias) {
    const r = loadRecord(name);

    if (!r)
        return null;

    const out = ['# Record ' + (alias ? name + ' (' + alias + ')' : name)];

    if (r.doc)
        renderDocSections(out, parseDoc(r.doc));

    out.push('');
    out.push('Fields (' + r.fields.length + '):');

    if (!r.fields.length)
        out.push('  (none)');

    for (const f of r.fields) {
        const doc = f.docData || (f.docData = parseDoc(f.doc));
        let decl = f.decl.replace(/;$/, '');

        if (doc.default)
            decl += '  (default: ' + doc.default + ')';
        out.push('  ' + decl);

        // the field documentation is the same structure as a member's: the
        // summary, its continuation paragraphs and any example stay complete
        if (hasDocContent(doc))
            renderDocSections(out, doc, 4);
    }

    out.push('');
    out.push('(@fibjs/types ' + VERSION + '; `fibjs --man -k <word>` to search) ' +
        'record pages are shared by every module that uses the type');

    return out.join('\n');
}

function renderMember(ownerKind, ownerName, member, alias) {
    const list = findMembers(ownerKind, ownerName, member);

    if (!list.length)
        return null;

    const out = ['# ' + (alias || (ownerName + '.' + member))];

    out.push('');
    out.push('Signatures (' + list.length + '):');
    list.forEach(e => out.push('  ' + e.decl.replace(/;$/, '')));

    const primary = pickPrimary(list);
    const doc = primary.docData || parseDoc(primary.doc);

    if (!hasDocContent(doc))
        out.push('', 'No documentation.');
    else
        renderDocSections(out, doc);

    // A record type is documented once, on its own page: link the signatures
    // to it instead of repeating the field table under every member.
    const records = [];
    const seenRecord = Object.create(null);

    list.forEach(e => {
        const re = /FIBJS\.(\w+)/g;
        let m;

        while ((m = re.exec(e.decl)) !== null)
            if (!seenRecord[m[1]] && loadRecord(m[1])) {
                seenRecord[m[1]] = true;
                records.push(m[1]);
            }
    });

    if (records.length) {
        out.push('');
        out.push('Record types:');
        records.forEach(n => out.push('  ' + n + '  (`fibjs --man ' + n + '` for the fields)'));
    }

    const notes = [];
    const seen = Object.create(null);

    list.forEach(e => {
        if (e === primary || !String(e.doc || '').trim())
            return;

        const raw = String(e.doc);
        const d = e.docData || parseDoc(raw);

        if (!d.summary)
            return;
        // Keep the narrow type-only comments out of the notes: they repeat the
        // same one-line discriminator and the signatures above already show
        // the type refinement.
        if (raw.split('\n').filter(l => l.trim()).length <= 1 && !d.params.length && !d.returns)
            return;
        if (seen[raw])
            return;

        seen[raw] = true;
        notes.push({ decl: e.decl, doc: d });
    });

    if (notes.length) {
        out.push('');
        out.push('Overload notes:');
        notes.forEach(n => {
            out.push('  ' + n.decl.replace(/;$/, ''));
            renderDocSections(out, n.doc, 4);
        });
    }

    return out.join('\n');
}

function renderEntries(mod, name) {
    return renderMember('module', mod, name, mod + '.' + name);
}

function renderList() {
    const out = ['# Modules'];
    let line = '  ';

    for (const n of moduleNames()) {
        if ((line + n + '  ').length > 88) {
            out.push(line.trimEnd());
            line = '  ';
        }
        line += n + '  ';
    }
    out.push(line.trimEnd());
    out.push('');
    out.push('(@fibjs/types ' + VERSION + '; `fibjs --man <module>` for a module page)');

    return out.join('\n');
}

// ---------------------------------------------------------------------------
// search
// ---------------------------------------------------------------------------

function corpusFiles() {
    return builtin.list()
        .filter(rel => rel.endsWith('.d.ts') && rel !== GLOBALS_FILE && !rel.startsWith('dts/_import'));
}

function renderSearch(word) {
    const w = word.toLowerCase();
    const seen = Object.create(null);
    const items = [];

    for (const rel of corpusFiles()) {
        const parsedFile = parse(rel);

        if (!parsedFile)
            continue;

        // The page itself answers to its public name, so a description match
        // must return the module/class page instead of silently dropping the
        // definition from the search results.
        const title = parsedFile.kind === 'module'
            ? parsedFile.name
            : parsedFile.name.replace(/^Class_/, '');

        if (!seen[title] && (title.toLowerCase().includes(w) ||
            String(parsedFile.doc || '').toLowerCase().includes(w))) {
            seen[title] = true;
            items.push(title);
        }

        const members = parsedFile.kind === 'module' ? parsedFile.exports : parsedFile.members;
        const prefix = parsedFile.kind === 'module'
            ? parsedFile.name + '.'
            : parsedFile.name.replace(/^Class_/, '') + '.';

        for (const e of members) {
            if (!e.decl.toLowerCase().includes(w) && !e.doc.toLowerCase().includes(w))
                continue;

            const name = prefix + entryName(e.decl);

            if (seen[name])
                continue;

            seen[name] = true;
            items.push(name);
        }
    }

    // A record is one shared page, so a field match points at the record
    // name, not at a `Record.field` entry the command cannot resolve.
    for (const n of recordNames()) {
        const r = loadRecord(n);
        const hit = n.toLowerCase().includes(w) ||
            String(r.doc || '').toLowerCase().includes(w) ||
            r.fields.some(f => f.decl.toLowerCase().includes(w) ||
                String(f.doc || '').toLowerCase().includes(w));

        if (hit && !seen[n]) {
            seen[n] = true;
            items.push(n);
        }
    }

    if (!items.length)
        return null;

    items.sort();

    return ['# Search ' + word + '  ' + items.length + ' matches']
        .concat(items.map(name => '  ' + name)).join('\n');
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function fail(reason) {
    console.error('fibjs --man: ' + reason);
    console.error(USAGE);

    return 1;
}

function main() {
    const argv = process.argv.slice(2);
    const names = [];
    let list = false;
    let word = null;

    // help wins over the other arguments (R2)
    for (const a of argv)
        if (a === '-h' || a === '--help') {
            console.log(USAGE);
            return 0;
        }

    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];

        if (a === '--list')
            list = true;
        else if (a === '-k' || a === '--search') {
            if (i + 1 >= argv.length || argv[i + 1][0] === '-')
                return fail(a + ' requires a word');
            word = argv[++i];
        } else if (a[0] === '-')
            return fail('unknown option: ' + a);
        else
            names.push(a);
    }

    if (word !== null) {
        const out = renderSearch(word);

        if (out === null) {
            console.error('fibjs --man: no match for: ' + word);

            return 1;
        }

        console.log(out);

        return 0;
    }

    if (list || !names.length) {
        console.log(renderList());

        return 0;
    }

    let missing = 0;

    for (const q of names) {
        const r = resolve(q);

        if (!r) {
            missing++;
            console.error('fibjs --man: no entry: ' + q);

            const s = suggestions(q);

            if (s.length)
                console.error('  did you mean: ' + s.join(', '));
            console.error('  try `fibjs --man -k ' + q + '`');
            continue;
        }

        if (r.kind === 'module')
            console.log(renderModule(r.name));
        else if (r.kind === 'class')
            console.log(renderClass(r.name, r.alias));
        else if (r.kind === 'record')
            console.log(renderRecord(r.name, r.alias));
        else if (r.kind === 'class-member')
            console.log(renderMember('class', r.owner, r.name, r.alias));
        else
            console.log(renderEntries(r.module, r.name));

        console.log('');
    }

    return missing ? 1 : 0;
}

process.exit(main());
