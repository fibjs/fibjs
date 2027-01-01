#!/bin/sh
#
# Runs inside the distribution container (see os-test.sh).  Everything here
# must work with a POSIX shell and the minimal utilities of a base image.
#
# Arguments:
#   $1  directory holding fibjs and the N-API *.node addons
#   $2  repository checkout (mounted read-only)
#
# Optional environment:
#   FIBJS_OS_TEST_ARGS  arguments for fibjs instead of the default full run
#                       (local debugging only)

set -e

BIN_DIR="$1"
REPO="$2"

cat /etc/os-release 2>/dev/null || true
uname -a 2>/dev/null || true
ldd "$BIN_DIR/fibjs" 2>/dev/null || true

# Minimal images often lack tools the suite (or its fixtures) calls.  The
# runner mounts a statically linked busybox at /opt/fibjs-test/busybox; expose
# only the applets the image does not already provide.
SHIMS=/tmp/fibjs-shims
mkdir -p "$SHIMS"
if [ -x /opt/fibjs-test/busybox ]; then
    for c in more tar gzip grep tr sed; do
        if ! command -v "$c" >/dev/null 2>&1; then
            ln -sf /opt/fibjs-test/busybox "$SHIMS/$c"
        fi
    done
fi

# The suite uses `pgrep -f` to find leftover processes.  busybox has no pgrep
# applet, so provide a tiny /proc based replacement when procps is missing.
if ! command -v pgrep >/dev/null 2>&1; then
    cat > "$SHIMS/pgrep" <<'EOF'
#!/bin/sh
full=0
pattern=
for arg in "$@"; do
    case "$arg" in
        -f) full=1 ;;
        -*) ;;
        *) [ -z "$pattern" ] && pattern="$arg" ;;
    esac
done
[ -n "$pattern" ] || exit 2
found=1
for dir in /proc/[0-9]*; do
    [ -r "$dir/cmdline" ] || continue
    cmd=$(tr '\0' ' ' < "$dir/cmdline" 2>/dev/null) || continue
    [ -n "$cmd" ] || continue
    if [ "$full" = 1 ]; then
        printf '%s\n' "$cmd" | grep -q -- "$pattern" && { echo "${dir#/proc/}"; found=0; }
    else
        set -- $cmd
        printf '%s\n' "${1##*/}" | grep -q -- "$pattern" && { echo "${dir#/proc/}"; found=0; }
    fi
done
exit $found
EOF
    chmod +x "$SHIMS/pgrep"
fi
PATH="$SHIMS:$PATH"
export PATH

# amazonlinux:2023 minimal ships an nsswitch.conf whose hosts line includes
# systemd's "myhostname" service without installing libnss_myhostname.so.2;
# getaddrinfo() then fails with EAI_SYSTEM and fibjs reports the underlying
# errno (EBUSY) instead of ENOTFOUND.  A container has no systemd either, so
# drop the unavailable service.
has_myhostname=0
for p in /lib*/libnss_myhostname.so* /usr/lib*/libnss_myhostname.so* \
         /lib/*/libnss_myhostname.so* /usr/lib/*/libnss_myhostname.so*; do
    if [ -e "$p" ]; then
        has_myhostname=1
    fi
done
if [ "$has_myhostname" = 0 ] && [ -r /etc/nsswitch.conf ] && grep -q myhostname /etc/nsswitch.conf; then
    sed -i 's/ myhostname//g; s/myhostname //g; s/myhostname//g' /etc/nsswitch.conf
fi

mkdir -p /tmp/repo/fibjs
cp -a "$REPO/test" "$REPO/tools" "$REPO/idl" "$REPO/npm" /tmp/repo/
cp -a "$REPO/fibjs/scripts" /tmp/repo/fibjs/
cd /tmp/repo
if [ -n "${FIBJS_OS_TEST_ARGS:-}" ]; then
    # shellcheck disable=SC2086
    exec "$BIN_DIR/fibjs" $FIBJS_OS_TEST_ARGS
fi
exec "$BIN_DIR/fibjs" test
