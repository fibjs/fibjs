// Compare the test tree before and after a split.
//
//   bin/Darwin_x64_release/fibjs --test test/crypto/index.js \
//       --test-reporter=json > /tmp/tree.json
//   node tools/test_titles.js snapshot /tmp/tree.json /tmp/tree.txt
//
//   # after the change
//   node tools/test_titles.js diff /tmp/tree-before.txt /tmp/tree-after.txt
//
// The snapshot is a multiset: duplicate titles are preserved. A group with no
// children is emitted as well, so a dynamically generated group that silently
// becomes empty is visible as an extra/missing line.

const fs = require('fs');

function flatten(node, prefix, out) {
    for (const test of node.tests || []) {
        const title = prefix ? prefix + ' / ' + test.title : test.title;
        if (test.tests && test.tests.length)
            flatten(test, title, out);
        else
            out.push(title);
    }
}

function readReport(file) {
    const report = JSON.parse(fs.readFileSync(file, 'utf8'));
    const out = [];
    flatten(report, '', out);
    return out;
}

function count(items) {
    const map = new Map();
    for (const item of items)
        map.set(item, (map.get(item) || 0) + 1);
    return map;
}

function snapshot(input, output) {
    const lines = readReport(input).sort();
    const text = lines.join('\n') + (lines.length ? '\n' : '');
    if (output) {
        fs.writeFileSync(output, text);
        console.log('titles: ' + lines.length + ' (written to ' + output + ')');
    } else {
        process.stdout.write(text);
        console.error('titles: ' + lines.length);
    }
}

function diff(beforeFile, afterFile) {
    const before = fs.readFileSync(beforeFile, 'utf8').split('\n').filter(Boolean);
    const after = fs.readFileSync(afterFile, 'utf8').split('\n').filter(Boolean);
    const a = count(before);
    const b = count(after);
    const missing = [];
    const extra = [];

    for (const [title, n] of a) {
        const m = b.get(title) || 0;
        for (let i = 0; i < n - m; i++)
            missing.push(title);
    }
    for (const [title, n] of b) {
        const m = a.get(title) || 0;
        for (let i = 0; i < n - m; i++)
            extra.push(title);
    }

    console.log('before: ' + before.length + ', after: ' + after.length);
    console.log('missing: ' + missing.length + (missing.length ? '\n  ' + missing.slice(0, 50).join('\n  ') : ''));
    console.log('extra: ' + extra.length + (extra.length ? '\n  ' + extra.slice(0, 50).join('\n  ') : ''));

    if (missing.length || extra.length)
        process.exitCode = 1;
}

function usage() {
    console.error('usage:');
    console.error('  node tools/test_titles.js snapshot <report.json> [titles.txt]');
    console.error('  node tools/test_titles.js diff <before.txt> <after.txt>');
}

const args = process.argv.slice(2);
if (args[0] === 'snapshot' && args[1])
    snapshot(args[1], args[2]);
else if (args[0] === 'diff' && args[1] && args[2])
    diff(args[1], args[2]);
else {
    usage();
    process.exitCode = 2;
}
