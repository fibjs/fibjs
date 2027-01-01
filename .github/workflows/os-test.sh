#!/bin/bash
#
# Run the fibjs test suite of the current checkout inside a distribution
# container (see os-test.yml).
#
# The binary under test is the Linux release build produced by build.yml.  It
# is mounted from TEST_BIN_DIR together with the N-API addons it loads from
# next to process.execPath (addons and worker_threads suites).  The repository
# itself is mounted read-only and os-test-container.sh copies test/, tools/,
# idl/, npm/ and fibjs/scripts/ into /tmp/repo inside the container: the suite
# writes scratch files (http fixtures, temp/test) and needs tools/, idl/,
# npm/types and fibjs/scripts for the registration, IDL and declaration checks.
#
# A statically linked busybox (installed by os-test.yml) is mounted at
# /opt/fibjs-test/busybox so os-test-container.sh can supply tools missing
# from minimal base images (tar, gzip, pgrep, more, ...).
#
# Environment:
#   TEST_IMAGE      container image, e.g. openeuler/openeuler:22.03-lts
#   TEST_PLATFORM   docker platform: linux/amd64 or linux/arm64
#   TEST_BIN_DIR    directory holding fibjs and the *.node addons
#   TEST_TIMEOUT    wall-clock budget in seconds (default: 7200, the native
#                   budget of test.sh)

set -ev

: "${TEST_IMAGE:?TEST_IMAGE is not set}"
: "${TEST_BIN_DIR:?TEST_BIN_DIR is not set}"
TEST_PLATFORM=${TEST_PLATFORM:-linux/amd64}
TEST_TIMEOUT=${TEST_TIMEOUT:-7200}

TEST_BIN_DIR=$(cd "${TEST_BIN_DIR}" && pwd)
CUR=$(pwd)

if [[ ! -x "${TEST_BIN_DIR}/fibjs" ]]; then
    echo "::error::fibjs binary not found in ${TEST_BIN_DIR}"
    exit 1
fi

TEST_CONTAINER="fibjs-os-test-$(echo "${TEST_IMAGE}" | tr '/:' '--')"

BUSYBOX=$(command -v busybox || true)
docker_args=()
if [[ -n "${BUSYBOX}" ]]; then
    docker_args+=(-v "${BUSYBOX}:/opt/fibjs-test/busybox:ro")
else
    echo "notice: busybox not found on the host; images missing basic tools may fail"
fi

docker pull --platform "${TEST_PLATFORM}" "${TEST_IMAGE}"

TEST_EXIT=0
timeout --preserve-status -s KILL "${TEST_TIMEOUT}" docker run --rm \
    --name "${TEST_CONTAINER}" --privileged --platform "${TEST_PLATFORM}" \
    -v "${CUR}:${CUR}:ro" \
    -v "${TEST_BIN_DIR}:${TEST_BIN_DIR}:ro" \
    "${docker_args[@]}" \
    "${TEST_IMAGE}" sh "${CUR}/.github/workflows/os-test-container.sh" \
    "${TEST_BIN_DIR}" "${CUR}" || TEST_EXIT=$?

if [[ ${TEST_EXIT} == 137 ]]; then
    # timeout killed the client, not the container; drop the stuck container
    # so it cannot keep burning a core (same contract as test.sh)
    docker rm -f "${TEST_CONTAINER}" >/dev/null 2>&1 || true
    echo "::error::${TEST_IMAGE} did not finish within ${TEST_TIMEOUT}s and was killed"
    exit 1
fi

exit ${TEST_EXIT}
