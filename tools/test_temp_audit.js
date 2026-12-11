#!/usr/bin/env node

// Test-tree cleanup audit.
//
//   node tools/test_temp_audit.js --static     # writes anchored at __dirname
//   node tools/test_temp_audit.js --residue    # files left in the source tree
//   node tools/test_temp_audit.js --check      # both, exit 1 on a finding
//   node tools/test_temp_audit.js --clean      # remove the residue found
//
// The residue check is what CI runs after the suite: a test that writes back
// into test/ may pass, so the run has to be judged by what it left behind.
// `temp/test/r-*` run roots are listed but are not findings: only a killed or
// crashed process leaves one behind, and the in-process guard already fails a
// process that exits without removing it (see test/internal_test/).

const fs = require('fs');
const path = require('path');

const registry = require('./test_registry');
const residue = require('../test/_helpers/residue');

const REPO_ROOT = path.resolve(__dirname, '..');
const TMP_ROOT = path.join(REPO_ROOT, 'temp', 'test');

const MUTATING = /\b(?:writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream|mkdir|mkdirSync|mkdtemp|mkdtempSync|symlink|symlinkSync|rename|renameSync|copyFile|copyFileSync|cp|cpSync|chmod|chmodSync|truncate|saveSnapshot|openLevelDB|openSQLite)\s*\(/;
const OPEN_MUTATING = /\b(?:openFile|open|openSync)\s*\(/;

function stripComments(text) {
    return text
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function relative(file) {
    return path.relative(path.join(REPO_ROOT, 'test'), file).split(path.sep).join('/');
}

function mutates(line) {
    if (MUTATING.test(line))
        return true;

    // open/openFile only writes with a write (or append/exclusive) flag.
    return OPEN_MUTATING.test(line) && /['"](?:w|a|wx|ax|w\+|a\+|r\+)/.test(line);
}

function staticScan() {
    const files = Array.from(registry.collectRegistered().suites).sort();
    const findings = [];

    for (const file of files) {
        if (!fs.existsSync(file))
            continue;

        const rel = relative(file);
        const text = stripComments(fs.readFileSync(file, 'utf8'));

        // A suite that builds its working root from the helper is already
        // writing outside the tree; ROOT/TMP_DIR in it is not an anchor.
        const helperRoot = /(?:ROOT|TMP_DIR|FIXTURES?_DIR)\s*=\s*tmp\.(?:dir|copyDir)\s*\(/.test(text);

        text.split('\n').forEach((line, index) => {
            if (!mutates(line))
                return;

            const anchored = /\b__dirname\b/.test(line)
                || (!helperRoot && /\b(?:ROOT|TMP_DIR|FIXTURES?_DIR)\b/.test(line));

            if (!anchored)
                return;

            findings.push({
                file: rel,
                line: index + 1,
                text: line.trim(),
            });
        });
    }

    return findings;
}

function tempRunDirs() {
    try {
        return fs.readdirSync(TMP_ROOT)
            .filter((name) => name.indexOf('r-') === 0)
            .map((name) => path.join(TMP_ROOT, name));
    } catch (e) {
        return [];
    }
}

function main() {
    const args = process.argv.slice(2);
    const staticOnly = args.indexOf('--static') >= 0;
    const residueOnly = args.indexOf('--residue') >= 0;
    const check = args.indexOf('--check') >= 0 || staticOnly || residueOnly;
    const clean = args.indexOf('--clean') >= 0;

    let problems = 0;

    if (!residueOnly) {
        const findings = staticScan();

        console.log('static write sites anchored in the test tree: ' + findings.length);
        findings.forEach((f) => {
            console.log('  ' + f.file + ':' + f.line + '  ' + f.text);
        });

        problems += findings.length;
    }

    if (!staticOnly) {
        const files = residue.scan();
        const runs = tempRunDirs();

        console.log('source-tree residue: ' + files.length);
        files.forEach((file) => console.log('  ' + file));

        // These are informational, not findings.  test/main.js already runs
        // the in-process guard (internal_test/temp_guard_test.js) before the
        // process exits, so a run root that survives means the suite was
        // killed (the CI timeout sends SIGKILL, which cannot run the exit
        // hook) or crashed - not that a test forgot to clean up.  The next
        // run's sweep and --clean remove them.
        console.log('temp/test run directories: ' + runs.length);
        runs.forEach((dir) => {
            console.log('  ' + path.relative(REPO_ROOT, dir) +
                '  (left by a crashed or killed run)');
        });

        if (clean) {
            files.forEach((file) => {
                const target = path.join(REPO_ROOT, file);
                try { fs.rmSync(target, { recursive: true, force: true }); } catch (e) { }
            });
            runs.forEach((dir) => {
                try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { }
            });
        }

        problems += files.length;
    }

    if (check && problems) {
        console.error('test cleanup audit failed: ' + problems + ' finding(s)');
        process.exitCode = 1;
    }
}

main();
