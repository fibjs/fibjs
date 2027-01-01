#!/bin/bash
#
# Run the fibjs test suite of the current checkout inside a distribution
# container (see os-test.yml).
#
# The binary under test is the Linux release build produced by build.yml.  It
# is mounted from TEST_BIN_DIR together with the N-API addons it loads from
# next to process.execPath (addons and worker_threads suites).  The repository
# itself is mounted read-only: test/, tools/, idl/, npm/ and fibjs/scripts/ are
# copied into the container, because the suite writes scratch files (http
# fixtures, temp/test) and needs tools/, idl/, npm/types and fibjs/scripts for
# the registration, IDL and declaration checks.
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

docker pull --platform "${TEST_PLATFORM}" "${TEST_IMAGE}"

TEST_EXIT=0
timeout --preserve-status -s KILL "${TEST_TIMEOUT}" docker run --rm \
    --name "${TEST_CONTAINER}" --privileged --platform "${TEST_PLATFORM}" \
    -v "${CUR}:${CUR}:ro" \
    -v "${TEST_BIN_DIR}:${TEST_BIN_DIR}:ro" \
    "${TEST_IMAGE}" sh -c "
        cat /etc/os-release 2>/dev/null || true
        uname -a 2>/dev/null || true
        ldd '${TEST_BIN_DIR}/fibjs' 2>/dev/null || true
        # The scripts-execution suite pipes through a pager; images without
        # more still have cat, which is all the suite needs from it.
        if ! command -v more >/dev/null 2>&1; then
            ln -sf \"\$(command -v cat)\" /usr/bin/more 2>/dev/null || ln -sf \"\$(command -v cat)\" /bin/more 2>/dev/null || true
        fi
        mkdir -p /tmp/repo/fibjs
        cp -a '${CUR}/test' '${CUR}/tools' '${CUR}/idl' '${CUR}/npm' /tmp/repo/
        cp -a '${CUR}/fibjs/scripts' /tmp/repo/fibjs/
        cd /tmp/repo
        '${TEST_BIN_DIR}/fibjs' test
    " || TEST_EXIT=$?

if [[ ${TEST_EXIT} == 137 ]]; then
    # timeout killed the client, not the container; drop the stuck container
    # so it cannot keep burning a core (same contract as test.sh)
    docker rm -f "${TEST_CONTAINER}" >/dev/null 2>&1 || true
    echo "::error::${TEST_IMAGE} did not finish within ${TEST_TIMEOUT}s and was killed"
    exit 1
fi

exit ${TEST_EXIT}
