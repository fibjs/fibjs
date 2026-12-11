#!/bin/bash

# Test-tree residue audit, run after the suite even when the suite failed.
#
# Linux cannot use the host: actions-env.sh prunes /opt/hostedtoolcache, which
# removes the runner's Node, and the non-x64/musl/bionic binaries do not run
# against the host loader. Run the audit in the same image that ran the tests,
# where the matching loader and emulator are present.
#
# macOS native and Windows can run the binary directly. A simulator binary
# cannot, so that one target falls back to the runner's Node, which the Linux
# toolcache cleanup does not touch.

set -ev

DIST_EXEC="bin/${BUILD_OS}_${BUILD_ARCH}_${BUILD_TYPE}/fibjs"

if [[ "${HOST_OS}" == "Linux" ]]; then
    CUR=$(pwd)
    DIST_EXEC="${CUR}/${DIST_EXEC}"

    if [[ "${BUILD_TARGET}" == "linux" && "${BUILD_ARCH}" == "x64" ]]; then
        # test.sh pins this job to the glibc 2.15 userspace.
        TEST_IMAGE=fibjs/ubuntu:12.04
    else
        TEST_IMAGE=fibjs/${BUILD_TARGET}-build-env:${BUILD_ARCH}
    fi

    docker run --rm -v "${CUR}:${CUR}" "${TEST_IMAGE}" \
        bash -c "cd '${CUR}'; '${DIST_EXEC}' tools/test_temp_audit.js --check"
elif [[ "${HOST_OS}" == "Darwin" && "${BUILD_OS}" == "iPhoneSimulator" ]]; then
    node tools/test_temp_audit.js --check
else
    if [[ "${HOST_OS}" == "Windows" ]]; then
        DIST_EXEC="${DIST_EXEC}.exe"
    fi
    "${DIST_EXEC}" tools/test_temp_audit.js --check
fi
