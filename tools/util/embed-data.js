// Shared helpers for the per-file brotli data generators
// (tools/gen_scripts.js and tools/gen_builtin_types.js).
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Decoding is independent of the encoder quality; quality 9 is a good
// size/time balance for the embedded corpus.
const BROTLI_LEVEL = 9;

function ensureDir(dir) {
    if (!fs.exists(dir))
        fs.mkdirSync(dir, { recursive: true });
}

function hashName(name) {
    let h = 0x811c9dc5;

    for (let i = 0; i < name.length; i++) {
        h ^= name.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }

    return ('00000000' + h.toString(16)).slice(-8);
}

function symbolFor(prefix, rel, used) {
    const base = prefix + hashName(rel);
    let symbol = base;
    let n = 0;

    while (used[symbol])
        symbol = base + '_' + (++n);

    used[symbol] = true;
    return symbol;
}

function formatArray(buf) {
    const hex = buf.hex();
    const lines = ['{'];
    let line = '';
    let count = 0;

    for (let i = 0; i < hex.length; i += 2) {
        line += '0x' + hex.substr(i, 2) + ', ';
        count++;
        if (count === 20) {
            lines.push('    ' + line);
            line = '';
            count = 0;
        }
    }
    if (line)
        lines.push('    ' + line);
    lines.push('}');

    return lines.join('\n');
}

function makeSource(options) {
    return [
        '/*',
        ' * ' + options.mark + ' from ' + options.from + options.rel + '. Do not edit.',
        ' */',
        '// source: ' + options.rel,
        '#include "' + options.include + '"',
        '',
        'namespace fibjs {',
        '',
        'static const unsigned char dat[] = ' + formatArray(options.bin) + ';',
        '',
        'extern const ' + options.type + ' ' + options.symbol + ' = {',
        '    "' + options.rel + '",',
        '    (int32_t)sizeof(dat),',
        '    ' + options.rawSize + ',',
        '    ' + options.dataExpr,
        '};',
        '',
        '}',
        ''
    ].join('\n');
}

function makeTable(options) {
    const lines = [
        '/*',
        ' * ' + options.label + ' -- ' + options.mark + ', do not edit.',
        ' */',
        '#include "' + options.include + '"',
        '',
        'namespace fibjs {',
        ''
    ];

    options.order.forEach(rel => {
        lines.push('// source: ' + rel);
        lines.push('extern const ' + options.type + ' ' + options.symbols[rel] + ';');
    });

    lines.push('');
    lines.push('const ' + options.type + '* const ' + options.arrayName + '[] = {');
    options.order.forEach(rel => {
        lines.push('    &' + options.symbols[rel] + ',');
    });
    lines.push('    nullptr');
    lines.push('};');
    lines.push('');
    lines.push('}');
    lines.push('');

    return lines.join('\n');
}

function filePath(dir, rel) {
    return path.join(dir, ...rel.split('/'));
}

function previousOrder(outputRoot, tableName) {
    const table = filePath(outputRoot, tableName);
    const names = [];

    if (fs.exists(table)) {
        const text = fs.readTextFile(table);
        const re = /^\/\/ source: (.+)$/gm;
        let m;

        while ((m = re.exec(text)) !== null)
            names.push(m[1].trim());
    }

    return names;
}

function mergeOrder(previous, allowed, newOrder, sortNew) {
    const oldOrder = previous.filter(rel => allowed[rel]);
    const seen = {};
    oldOrder.forEach(rel => {
        seen[rel] = true;
    });
    const order = oldOrder.slice();
    const fresh = sortNew ? newOrder.slice().sort() : newOrder;

    fresh.forEach(rel => {
        if (!seen[rel]) {
            seen[rel] = true;
            order.push(rel);
        }
    });

    return order;
}

function sameContent(file, code) {
    if (!fs.exists(file))
        return false;

    try {
        const text = fs.readTextFile(file);
        const m = /static const unsigned char dat\[\] = \{([\s\S]*?)\};/.exec(text);

        if (!m)
            return false;

        const bytes = [];
        m[1].replace(/0x([0-9a-fA-F]{2})/g, (all, hex) => {
            bytes.push(parseInt(hex, 16));
            return all;
        });

        return zlib.brotliDecompress(Buffer.from(bytes)).hex() === code.hex();
    } catch (e) {
        return false;
    }
}

function listGenerated(dir, tableName) {
    const out = [];

    if (!fs.exists(dir))
        return out;

    function scan(prefix) {
        fs.readdir(prefix ? filePath(dir, prefix) : dir).sort().forEach(name => {
            const rel = prefix ? prefix + '/' + name : name;
            const full = filePath(dir, rel);
            const stat = fs.stat(full);

            if (stat.isDirectory()) {
                scan(rel);
                return;
            }
            if (stat.isFile() && name.endsWith('.cpp') && rel !== tableName)
                out.push(rel);
        });
    }

    scan('');
    return out;
}

module.exports = {
    BROTLI_LEVEL,
    ensureDir,
    symbolFor,
    makeSource,
    makeTable,
    previousOrder,
    mergeOrder,
    sameContent,
    listGenerated
};
