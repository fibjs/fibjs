#!/bin/sh
# IDL artifact gate: run idlc and prove the generated corpus is committed,
# then run the generator guardrails (d.ts golden, architecture ratchet, type
# model).
#
# Usage:
#   sh tools/check_idl_artifacts.sh
#   BIN=bin/Darwin_arm64_release/fibjs sh tools/check_idl_artifacts.sh
#
# Requires the tools npm dependencies:
#   bin/<dist>/fibjs --install --ignore-scripts --target tools
#
# Run it on a clean working tree: the point is that idlc does not change the
# generated files, not that uncommitted edits are absent.

set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BIN=${BIN:-"$ROOT/bin/Linux_x64_release/fibjs"}

cd "$ROOT"

if [ ! -x "$BIN" ]; then
    echo "❌ fibjs binary not found: $BIN" >&2
    echo "   build first, or set BIN=/path/to/fibjs" >&2
    exit 1
fi

if [ ! -d "$ROOT/tools/node_modules/peggy" ]; then
    echo "❌ tools dependencies are not installed" >&2
    echo "   run: $BIN --install --ignore-scripts --target tools" >&2
    exit 1
fi

# The Linux CI build runs in Docker as root, which leaves out/ and bin/
# root-owned. idlc records its IR under out/idljson, so a later host-side run
# would otherwise die with a bare EACCES from mkdir.
if ! mkdir -p "$ROOT/out/idljson/module" "$ROOT/out/idljson/interface" 2>/dev/null; then
    echo "❌ cannot write out/idljson (out/ is probably root-owned)" >&2
    echo "   a Docker build runs as root; hand the build outputs back first:" >&2
    echo "   sudo chown -R $(id -u):$(id -g) $ROOT/out $ROOT/bin" >&2
    exit 1
fi

"$BIN" tools/idlc.js

git diff --exit-code -- \
    npm/types/dts \
    fibjs/include/ifs \
    fibjs/src/embedded/scripts \
    fibjs/src/embedded/types

# The embedded script/type data must be regenerated and committed.
"$BIN" tools/gen_scripts.js --check
"$BIN" tools/gen_builtin_types.js --check

# The checkers are JS and run on fibjs like idlc itself.
"$BIN" tools/check_dts_snapshot.js --check
"$BIN" tools/check_idl_architecture.js --check
"$BIN" tools/scan_dts_ownership.js --check
"$BIN" tools/test_idl_grammar.js
"$BIN" tools/check_dts.js --baseline

# P1: the C++/d.ts/runtime facets are pinned by characterization tests.
"$BIN" tools/test_type_model.js
"$BIN" tools/test_runtime_model.js
"$BIN" tools/test_type_declarations.js
"$BIN" tools/test_idl_model.js
"$BIN" tools/test_field_layout.js

# Documentation ratchet: summaries, params/returns, record fields and the
# Node.js-comparison lint. The full example run is opt-in (CHECK_IDL_EXAMPLES=1)
# because it spawns one process per runnable block; when the report exists,
# X8 consumes it and fails on any failed example.
if [ "${CHECK_IDL_EXAMPLES:-0}" = "1" ]; then
    "$BIN" tools/check_idl_examples.js --json
fi
"$BIN" tools/util/check_idl_docs.js

echo "✅ generated idl artifacts are committed and the generation gates pass"
