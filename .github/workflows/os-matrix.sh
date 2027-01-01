#!/bin/bash
#
# Render the distribution matrices of the OS compatibility workflow
# (os-test.yml) from os-matrix.json for the event/scope of this run.
#
# Outputs (GITHUB_OUTPUT): matrix_x64, matrix_arm64, has_x64, has_arm64.
#
# Scope:
#   * push to dev, master, releases/** or a tag: the full matrix;
#   * push to other monitored branches: the quick subset;
#   * schedule: the full matrix;
#   * workflow_dispatch: the requested scope (default full).

set -ev

MATRIX_FILE="$(cd "$(dirname "$0")" && pwd)/os-matrix.json"

scope=""
case "${EVENT_NAME}" in
    push)
        if [[ "${REF_TYPE}" == "tag" ]]; then
            scope="full"
        elif [[ "${REF_NAME}" == "${DEFAULT_BRANCH}" || "${REF_NAME}" == "master" || "${REF_NAME}" == releases/* ]]; then
            scope="full"
        else
            scope="quick"
        fi
        ;;
    schedule)
        scope="full"
        ;;
    workflow_dispatch)
        scope="${INPUT_SCOPE:-full}"
        ;;
    *)
        echo "::error::unsupported event: ${EVENT_NAME}"
        exit 1
        ;;
esac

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

selected=$(jq -c "${filter}" "${MATRIX_FILE}")
x64=$(printf '%s' "${selected}" | jq -c 'map(select(.arch == "x64"))')
arm64=$(printf '%s' "${selected}" | jq -c 'map(select(.arch == "arm64"))')

echo "scope=${scope}" >> "${GITHUB_OUTPUT}"
echo "matrix_x64=${x64}" >> "${GITHUB_OUTPUT}"
echo "matrix_arm64=${arm64}" >> "${GITHUB_OUTPUT}"
if [[ "${x64}" != "[]" ]]; then
    echo "has_x64=true" >> "${GITHUB_OUTPUT}"
else
    echo "has_x64=false" >> "${GITHUB_OUTPUT}"
fi
if [[ "${arm64}" != "[]" ]]; then
    echo "has_arm64=true" >> "${GITHUB_OUTPUT}"
else
    echo "has_arm64=false" >> "${GITHUB_OUTPUT}"
fi
echo "scope ${scope}: x64=$(printf '%s' "${x64}" | jq 'length'), arm64=$(printf '%s' "${arm64}" | jq 'length')"
