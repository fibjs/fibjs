# fibjs test tree

`fibjs test` loads `test/main.js`. `main.js` runs the suite directories through
their `index.js`; a suite is never discovered by scanning a directory.

## Commands

```bash
# Full suite (CI entry)
bin/Darwin_x64_release/fibjs test

# One directory or one file
bin/Darwin_x64_release/fibjs --test test/http/index.js
bin/Darwin_x64_release/fibjs --test test/http/server_test.js

# One case
bin/Darwin_x64_release/fibjs --test test/http/server_test.js \
    --test-name-pattern="keep-alive"

# Structure audit (lines/tests/root group)
node tools/test_structure.js
node tools/test_structure.js --check

# Registry audit
node tools/test_registry.js
```

## Registration

- `test/main.js` registers root suites and `test/<target>/index.js`.
- An index registers its files with `run(__dirname + "/...")`.
- Do not `require()` another `*_test.js` to register it.
- `test/internal_test/registration_test.js` fails when a suite is not reachable
  from `main.js`, when a registered path is missing, or when a suite is
  registered twice.
- `tools/test_registry.js` holds the allowlist for fixtures and subprocess
  scripts (`test/process/`, `test/tty_test/`, `test/module/`, `manual/`,
  `perf/`, `*_files/`). Prefer renaming a fixture over extending the allowlist.

## File budgets

| Rule | Value |
|---|---|
| File size | ≤1,500 lines |
| Tests per file | ≤150 |
| Direct children per group | ≤12 |
| Leaf group | ≥3 tests, exceptions documented |
| Root `describe` | present and named after the object under test |

`node tools/test_structure.js` reports the current violations. A file may be
excepted in `test/structure_exceptions.json` with a reason; an exception is a
debt record, not a replacement for a split.

## Title parity while splitting

Capture the tree before moving code, then compare after:

```bash
bin/Darwin_x64_release/fibjs --test test/<target>/index.js \
    --test-reporter=json > /tmp/tree-before.json
node tools/test_titles.js snapshot /tmp/tree-before.json /tmp/tree-before.txt

# move/split the files

bin/Darwin_x64_release/fibjs --test test/<target>/index.js \
    --test-reporter=json > /tmp/tree-after.json
node tools/test_titles.js snapshot /tmp/tree-after.json /tmp/tree-after.txt
node tools/test_titles.js diff /tmp/tree-before.txt /tmp/tree-after.txt
```

The diff must report `missing: 0` and `extra: 0`. Exit code 0 alone is not
enough: a path-dependent `try/catch`, a `readdir` over the wrong fixture
directory, or a dynamically generated group can silently disappear.

## Splitting checklist

1. Snapshot the titles.
2. Move code only; do not rewrite assertions. Check with `git diff --color-moved`.
3. Audit `__dirname`, `__filename`, relative `require()`, fixture paths and
   dynamic `readdir`/`try/catch` blocks.
4. Add a `test/<target>/index.js` and register it from `main.js`.
5. Run the file, the index and the full suite.
6. Run the title diff; repeat crypto/http/net targets to catch concurrency
   effects (shared OpenSSL error queue, global servers, object counts).
7. Ensure `git status --porcelain test` is empty after the run and no
   `*.db-wal`/`*.db-shm` files are left behind.
8. Commit one target at a time.

## Fixtures and manual tests

- Prefer `test/<target>/fixtures/` (or the existing `<target>_files/`) over
  writing into `test/`.
- `test/process/`, `test/tty_test/` and `test/module/` contain subprocess
  scripts and fixtures, not suites.
- `accept_test.js`, `style_test.js` and `v8_seed_test.js` are manual scripts;
  they belong in `manual/` once that directory exists.
- Tests that need Redis, a GUI, a database server or a network service should
  be documented and registered in a separate layer, not mixed into the default
  suite.

## Current baseline

- 155 `*_test.js` files (102 at `test/` root, 53 in directories).
- 9,359 tests: 9,298 passed, 11 todo, 50 skipped.
- Full suite: exit code 0, about 811s.
- 0 unregistered suites; the only unregistered `*_test.js` files are the
  manual/subprocess fixtures covered by the allowlist.
