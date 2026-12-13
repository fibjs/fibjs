# fibjs test tree

`fibjs test` loads `test/main.js`. `main.js` runs the suite directories through
their `index.js`; a suite is never discovered by scanning a directory.

## Temp files

A suite must not create runtime files next to its fixtures. Write scratch under
the shared per-run root from `test/_helpers/tmp.js`:

```js
var tmp = require('../_helpers/tmp');
var dir = tmp.dir('suite-');          // registered, removed on exit
var file = tmp.file('suite-', data);  // unique file, optionally filled
```

The root is `temp/test/r-<pid>-<time>-<random>/` (override with
`FIBJS_TEST_TMP`), not `os.tmpdir()`: it lives on the repository filesystem so
symlink/cp/hardlink assertions behave the same on every platform, and Windows
has no `/tmp`. The helper removes the run root on process exit, retries
`EBUSY/EPERM/EACCES/ENOTEMPTY`, and does not follow symbolic links. A killed
process cannot run its exit hook, so the next run sweeps stale `r-*` roots.

Rules:

- Production fixtures are read-only. If a suite needs to chmod, symlink or
  write next to a fixture, copy the fixture tree with `tmp.copyDir()` first.
- Cleanup belongs in `after`/`afterEach`/`finally`, not at the end of a test
  body; `tmp.remove()` is recursive and reports a failure instead of swallowing
  it.
- `test/main.js` installs the run root and registers a final guard that fails
  when a suite leaves a run directory or a generated file in the source tree.
- `--test <file>` also gets the exit hook because `tmp.js` installs it on load.

After a run (or in CI) verify with:

```bash
node tools/test_temp_audit.js --check
```

This scans the registered suites for writes anchored at `__dirname` and scans
the tree (`test/` and `temp/test/`) for generated residue. `--clean` removes
what it finds; the default is report-only. Leftover `temp/test/r-*` run roots
are listed but do not fail the audit: they are only left by a killed or
crashed process (the exit hook cannot run under SIGKILL) and the in-process
`temp_guard_test` already rejects a process that exits without cleaning up.
The next run's sweep and `--clean` remove them.

## Commands

```bash
# Full suite (CI entry)
bin/Darwin_x64_release/fibjs test

# One directory or one file
bin/Darwin_x64_release/fibjs --test test/http/index.js
bin/Darwin_x64_release/fibjs --test test/http/server_basic_test.js

# One case
bin/Darwin_x64_release/fibjs --test test/http/server_basic_test.js \
    --test-name-pattern="keep-alive"

# Structure audit (lines/tests/root group)
node tools/test_structure.js
node tools/test_structure.js --check

# Registry audit
node tools/test_registry.js

# Fixture locality audit (a group may only read its own fixtures)
node tools/test_fixtures.js
```

## Registration

- `test/main.js` registers root suites and `test/<target>/index.js`.
- An index registers its files with `run(__dirname + "/...")`.
- The index owns the group's root `describe`: it wraps the `run()` calls in
  `describe('<target>', () => { ... })`, and the files it registers add the
  children of that group. A file must not open its own copy of the group's
  root — name the file's group after the part it covers (`parsing`, `dns`,
  `server basic`, ...), or drop the wrapper when the file holds the whole API.
- Do not `require()` another `*_test.js` to register it.
- `test/internal_test/registration_test.js` fails when a suite is not reachable
  from `main.js`, when a registered path is missing, or when a suite is
  registered twice.
- `tools/test_registry.js` holds the allowlist for fixtures and subprocess
  scripts (`test/process/`, `test/tty_test/`, `test/module/`, `manual/`,
  `perf/`, `*_files/`). Prefer renaming a fixture over extending the allowlist.
- `tools/test_fixtures.js` checks that suites under `test/<target>/` only read
  files under the same directory. `test/internal_test/fixtures_test.js` fails
  when a `../` fixture path or a `process.cwd()/test` path appears.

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
5. Keep the fixtures in `test/<target>/` and point the suites at `__dirname`;
   a suite must not read `../` (shared `_helpers`/`test_util` code excepted).
6. Run the file, the index and the full suite.
7. Run the title diff; repeat crypto/http/net targets to catch concurrency
   effects (shared OpenSSL error queue, global servers, object counts).
8. Ensure the run leaves nothing behind: `node tools/test_temp_audit.js --check`
   must pass (it covers `test/` and `temp/test/`, including `*.db-wal`/`*.db-shm`).
9. Commit one target at a time.

## Fixtures and manual tests

- Fixture data belongs to the suite group: `test/<target>/<target>_files/`,
  `test/<target>/fixtures/`, or another directory next to the suites. A suite
  reads it through `__dirname`, not `../`.
- Shared *code* helpers are the exception: `test/_helpers/` and
  `test/test_util.js`. They contain no fixture data; a group must not reach
  into another group's files.
- A root suite (`test/*_test.js`) may use root fixtures, but not a registered
  group directory (`test/<target>/...`).
- `test/process/`, `test/tty/fixtures/` and `test/module/fixtures/` hold
  subprocess scripts and fixtures, not suites. A group keeps the scripts it
  spawns, for example `test/worker_threads/exec_ipc_hold.js`; the process
  helper scripts shared by process/child_process live in
  `test/_helpers/process/`.
- `accept_test.js`, `style_test.js`, `v8_seed_test.js`, `fibmod.js`, `color.js`
  and `loop.js` are manual scripts under `test/manual/` and are not registered.
- Tests that need Redis, a GUI, a database server or a network service should
  be documented and registered in a separate layer, not mixed into the default
  suite.

## Current baseline

- 199 registered suites, 67 directory indexes, 0 unregistered suites.
- 9,271 tests: 9,226 passed, 11 todo, 34 skipped.
- Full suite: exit code 0, about 630s.
- Root keeps only `main.js`, `test_util.js`, `_helpers/`, `manual/` and the
  test environment files; every regular suite lives under `test/<target>/`.
- Fixture locality: `node tools/test_fixtures.js` reports 0 violations.
- Structure audit: 3 documented exceptions (net/opt_tools/gui); everything
  else is within the 1,500-line / 150-test budget.

## Disabled tests

`xit`, `it.skip`, `it.todo` and `{ skip: ... }` are reserved for platform or
capability differences, test-runner semantics, and documented known
limitations. A disabled test must say why it cannot run. Do not keep tests for
removed APIs or obsolete behavior: delete the test and any fixture used only by
it. Re-check a disabled test when the underlying behavior changes, and enable it
if it passes.
