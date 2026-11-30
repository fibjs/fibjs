// Static fixture-locality audit for the grouped test tree.
//
// A suite registered from test/<group>/index.js must only read files from
// test/<group>/. Fixture data belongs to the group that uses it, so moving a
// suite must not leave a `../fixtures` path behind. Shared code helpers
// (test/_helpers/ and test/test_util.js) are the only cross-group imports.
//
// The audit follows the same suite list as test_registry.js, then reports:
//
//   require('../...')                         escapes the suite directory
//   path.join(__dirname, '..', ...)           escapes the suite directory
//   __dirname + '/../...'                     escapes the suite directory
//   path.join(process.cwd(), 'test', ...)      depends on the process cwd
//
// Root suites (test/*_test.js) may use root fixtures, but they may not reach
// into a registered suite directory. Exceptions are documented in
// test/fixture_exceptions.json with a reason per file.
//
//   node tools/test_fixtures.js
//
// Exit code 1 when a violation is not excepted, or when an exception is stale.

const fs = require('fs');
const path = require('path');
const registry = require('./test_registry');

const TEST_ROOT = registry.TEST_ROOT;
const EXCEPTIONS_FILE = path.join(TEST_ROOT, 'fixture_exceptions.json');

const SHARED_DIRS = [
    path.join(TEST_ROOT, '_helpers')
];
const SHARED_FILES = [
    path.join(TEST_ROOT, 'test_util.js')
];

const PATTERNS = [
    {
        kind: 'require',
        re: /\brequire\s*\(\s*(['"])(\.{1,2}\/[^'"]*)\1\s*\)/g,
        target: (file, literal) => path.resolve(path.dirname(file), literal)
    },
    {
        kind: 'path.join(__dirname, ...)',
        re: /\bpath\s*\.\s*(?:join|resolve)\s*\(\s*__dirname\s*,([^)]*)\)/g,
        target: (file, args) => {
            const parts = [];
            const literals = /(['"])([^'"]*)\1/g;
            let literal;
            while ((literal = literals.exec(args)))
                parts.push(literal[2]);

            if (!parts.length)
                return null;
            return path.resolve(path.dirname(file), ...parts);
        }
    },
    {
        kind: '__dirname + ...',
        re: /\b__dirname\s*\+\s*(['"])(\/\.\.[^'"]*)\1/g,
        target: (file, literal) => path.resolve(path.dirname(file), literal)
    },
    {
        kind: 'process.cwd()',
        re: /\bpath\s*\.\s*(?:join|resolve)\s*\(\s*process\s*\.\s*cwd\s*\(\s*\)\s*,\s*(['"])test\b/g,
        target: () => TEST_ROOT
    }
];

function isInside(dir, target) {
    const rel = path.relative(dir, target);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function isShared(target) {
    if (SHARED_DIRS.some((dir) => isInside(dir, target)))
        return true;

    // node_modules is the test environment for package resolution; it is not
    // a group-owned fixture.
    if (target.split(path.sep).includes('node_modules'))
        return true;

    const normalized = target.replace(/\.js$/, '');
    return SHARED_FILES.some((file) => file.replace(/\.js$/, '') === normalized);
}

function lineOf(text, index) {
    return text.slice(0, index).split('\n').length;
}

function groupOf(file, groups) {
    for (const group of groups) {
        if (isInside(group, file))
            return group;
    }
    return null;
}

function isGroupTarget(target, groups) {
    return groups.some((group) => isInside(group, target));
}

function readExceptions() {
    if (!fs.existsSync(EXCEPTIONS_FILE))
        return { files: {} };

    const parsed = JSON.parse(fs.readFileSync(EXCEPTIONS_FILE, 'utf8'));
    return { files: parsed.files || {} };
}

function audit() {
    const registered = registry.collectRegistered();
    const groups = [...registered.indexes]
        .map((file) => path.dirname(file))
        .filter((dir) => dir !== TEST_ROOT);
    const exceptions = readExceptions();
    const violations = [];
    const excepted = [];
    const errors = [];

    for (const [key, reason] of Object.entries(exceptions.files)) {
        if (typeof reason !== 'string' || !reason.trim())
            errors.push(`test/fixture_exceptions.json: ${key} has no reason`);
        if (!fs.existsSync(path.join(TEST_ROOT, key)))
            errors.push(`test/fixture_exceptions.json: ${key} does not exist`);
    }

    for (const file of registered.suites) {
        const ownGroup = groupOf(file, groups);
        const text = registry.stripComments(fs.readFileSync(file, 'utf8'));
        const rel = registry.relative(file);

        for (const pattern of PATTERNS) {
            pattern.re.lastIndex = 0;
            let match;
            while ((match = pattern.re.exec(text))) {
                // `sbox.require('./fake')` is a sandbox module name, not a
                // filesystem require; it must not be validated as a path.
                if (pattern.kind === 'require' && match.index > 0 &&
                    text[match.index - 1] === '.')
                    continue;

                const target = pattern.target(file, match[2]);
                if (!target)
                    continue;

                const allowed = ownGroup
                    ? isInside(ownGroup, target) || isShared(target)
                    : !isGroupTarget(target, groups);
                if (allowed)
                    continue;

                const violation = {
                    file,
                    line: lineOf(text, match.index),
                    kind: pattern.kind,
                    target
                };

                const reason = exceptions.files[rel];
                if (reason)
                    excepted.push(violation);
                else
                    violations.push(violation);
            }
        }
    }

    return { groups, violations, excepted, exceptions: exceptions.files, errors };
}

function formatViolation(violation) {
    return registry.relative(violation.file) + ':' + violation.line +
        ' (' + violation.kind + ') -> ' + registry.relative(violation.target);
}

module.exports = {
    EXCEPTIONS_FILE,
    audit,
    formatViolation
};

if (require.main === module) {
    const result = audit();

    result.violations.forEach((violation) => console.log(formatViolation(violation)));
    result.errors.forEach((error) => console.log(error));

    console.log(`suite groups: ${result.groups.length}`);
    console.log(`violations: ${result.violations.length}`);
    console.log(`excepted: ${result.excepted.length}`);

    if (result.violations.length || result.errors.length)
        process.exitCode = 1;
}
