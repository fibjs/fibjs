#!/bin/bash
#
# Resolve which Build/release run supplies the binary for os-test.yml and
# render the distribution matrix (os-matrix.json) for the requested scope.
#
# Outputs (GITHUB_OUTPUT): matrix, run_id, sha.
#
# A pull_request build run is skipped: PR builds are covered by build.yml and
# the OS compatibility suite runs for pushed commits, tags, the weekly
# schedule and manual dispatches.

set -ev

MATRIX_FILE="$(cd "$(dirname "$0")" && pwd)/os-matrix.json"

scope=""
run_id=""
sha=""

emit() {
    echo "matrix=$1" >> "$GITHUB_OUTPUT"
    echo "run_id=${run_id}" >> "$GITHUB_OUTPUT"
    echo "sha=${sha}" >> "$GITHUB_OUTPUT"
}

if [[ "${EVENT_NAME}" == "workflow_run" ]]; then
    if [[ "${WR_EVENT}" == "pull_request" ]]; then
        echo "pull_request build: skipping the OS compatibility suite"
        emit "[]"
        exit 0
    fi
    if [[ "${WR_CONCLUSION}" == "cancelled" ]]; then
        echo "cancelled build run: skipping the OS compatibility suite"
        emit "[]"
        exit 0
    fi
    run_id="${WR_RUN_ID}"
    sha="${WR_HEAD_SHA}"
    case "${WR_BRANCH}" in
        "${DEFAULT_BRANCH}" | master | releases/* | v[0-9]* | "")
            scope="full"
            ;;
        *)
            scope="quick"
            ;;
    esac
    echo "Build/release run ${run_id} (${WR_EVENT} ${WR_BRANCH}): scope ${scope}"
else
    # schedule or workflow_dispatch: test the binary of the given run, or of
    # the most recent successful Build/release run on the default branch.
    if [[ -n "${INPUT_RUN_ID}" ]]; then
        run_id="${INPUT_RUN_ID}"
        if ! run=$(gh run view "${run_id}" --json headSha); then
            echo "::error::Build/release run ${run_id} not found"
            exit 1
        fi
        sha=$(echo "${run}" | jq -r '.headSha // empty')
    else
        run=$(gh run list --workflow build.yml --branch "${DEFAULT_BRANCH}" \
            --status success --limit 1 --json databaseId,headSha)
        run_id=$(echo "${run}" | jq -r '.[0].databaseId // empty')
        sha=$(echo "${run}" | jq -r '.[0].headSha // empty')
    fi
    if [[ -z "${run_id}" || -z "${sha}" ]]; then
        echo "::error::no successful Build/release run found on ${DEFAULT_BRANCH}"
        exit 1
    fi
    scope="${INPUT_SCOPE:-full}"
    echo "Build/release run ${run_id} (${sha}): scope ${scope}"
fi

case "${scope}" in
    full)
        filter='.'
        ;;
    quick)
        filter='map(select(.quick == true))'
        ;;
    mainstream)
        filter='map(select(.category == "mainstream"))'
        ;;
    domestic)
        filter='map(select(.category == "domestic"))'
        ;;
    *)
        echo "::error::unknown scope: ${scope}"
        exit 1
        ;;
esac

emit "$(jq -c "${filter}" "${MATRIX_FILE}")"
