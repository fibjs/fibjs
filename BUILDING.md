# Building fibjs

fibjs is built as a single CMake tree. In one pass it configures and builds:

- the vendored libraries (`vender/`, a git submodule),
- the runtime library (`fibjs/`),
- the `fibjs` executable and the `libjs` shared library (`fibjs/program/`),
- the N-API test addons (`fibjs/addons/`),
- release packaging (`fibjs/installer/`, release builds only).

The vendored libraries come from one of two sources:

| Mode | How to select | Behaviour |
| --- | --- | --- |
| in-tree (default) | — | Compiles `vender/` from the submodule sources. Local changes under `vender/` are picked up. |
| prebuilt dist | `ci` or `VENDER_TAG=<tag>` | Downloads the matching `fibjs_vender` release archive and links it. Much faster; this is what CI uses. |

## Supported targets

| `BUILD_OS` | Architectures | CI coverage |
| --- | --- | --- |
| `Linux` | x64, ia32, arm, arm64, mips64, ppc64, riscv64, loong64, loong64ow | build + test |
| `Alpine` | x64, ia32, arm64 | build + test |
| `Android` | x64, arm64, ia32, arm | x64/arm64: build + test; ia32/arm: build only |
| `Windows` | x64, ia32, arm64 | x64/ia32: build + test; arm64: build only |
| `Darwin` (macOS) | x64, arm64 | x64/arm64 release: build + test; x64 debug: build only |
| `iPhone` | arm64 | build only |
| `iPhoneSimulator` | arm64, x64 | arm64: build + test; x64: build only |

The build scripts also accept `s390x` as an architecture, but it is not part of
the CI matrix.

## Prerequisites

- Git and CMake 3.10 or newer.
- A C++20 compiler and standard library (`<concepts>`, `<ranges>`, `<span>`,
  `<bit>` are checked at configure time).
- On Linux and Alpine, GTK 3 development headers are required (the `gui`
  module links `gtk+-3.0` via pkg-config).

### Linux (Ubuntu / Debian)

```sh
sudo apt install git cmake make ccache pkg-config clang-18 libgtk-3-dev
```

The build script selects `clang-18` when it is present and falls back to
`gcc`/`g++` otherwise. Setting `CC`/`CXX` in the environment overrides the
compiler choice. Cross toolchains are provided by the Docker build images (see
[Cross-compilation](#cross-compilation)).

### Alpine

```sh
apk add bash curl tar build-base cmake git ccache pkgconfig gtk+3.0-dev
```

### macOS

Install the Xcode command line tools, then:

```sh
brew install cmake ccache
```

The macOS deployment target is 10.13; iOS builds target 12.0.

### Windows

Install Visual Studio 2019 or newer with the **Desktop development with C++**
workload (including the Windows SDK). The default compiler is `clang-cl`
(install the **C++ Clang tools for Windows** component); pass `--use-msvc` to
use MSVC instead. Make sure `cmake` is on `PATH`; `build.cmd` runs directly in
a normal Command Prompt or PowerShell — Git Bash, `make` and a separate LLVM
installation are not needed.

## Getting the source

```sh
git clone https://github.com/fibjs/fibjs.git --recursive
cd fibjs
```

If the repository was cloned without `--recursive`, or after pulling new
submodule commits:

```sh
git submodule update --init --recursive
```

## Build

### Unix

```sh
bash build -j8                  # host platform, release, vender in-tree
bash build -j8 debug            # debug build
bash build -j8 clean            # remove out/ and bin/ first
bash build -j8 ci               # use the prebuilt fibjs_vender dist (CI mode)
bash build -j4 linux arm64      # Linux cross build in a Docker build image
bash build -j4 alpine x64 release
bash build -j4 android arm64 release
```

### Windows

```bat
build.cmd                       :: host platform, release
build.cmd x64 release
build.cmd x64 debug
build.cmd x64 --use-msvc
build.cmd clean
build.cmd x64 ci                :: prebuilt fibjs_vender dist
```

### Options

| Option | Meaning |
| --- | --- |
| `release`, `debug` | Build type; default is `release`. |
| `x64`, `ia32`, `arm`, `arm64`, `mips64`, `ppc64`, `riscv64`, `loong64`, `loong64ow` | Target architecture; default is the host/compiler target. |
| `linux`, `alpine`, `android` | Unix only: run the build inside the `fibjs/<os>-build-env:<arch>` Docker image (also used for cross-compilation). |
| `darwin`, `win32`, `iphone`, `iphone-simulator` | Target platform; default is the host platform. |
| `clean` | Remove `out/` and `bin/` before building. |
| `-jn`, `-j` | Parallel build jobs (`bash build` only; default is the CPU count). |
| `--use-msvc` | Windows only: use MSVC instead of `clang-cl`. |
| `ci` | Use the prebuilt `fibjs_vender` dist (equivalent to `VENDER_TAG=<tag>`). |
| `-h`, `--help` | Print usage. |

The old `dev` option has been removed: compiling `vender/` from source is the
default build. `ci` ignores local changes under `vender/`.

### Direct CMake

The top-level `CMakeLists.txt` is a normal CMake project and can be configured
without the `build` wrapper:

```sh
cmake -DBUILD_ARCH=x64 -DBUILD_TYPE=release -DBT_VENDER=in-tree \
      -S . -B out/Linux_x64_release
cmake --build out/Linux_x64_release -- -j8
```

Useful cache variables: `BUILD_OS`, `BUILD_ARCH`, `BUILD_TYPE`, `BUILD_JOBS`,
`BT_VENDER` (`in-tree` or `dist`), `BT_BIN_DIR`. Packaging alone can be rebuilt
with `cmake --build <build dir> --target package`.

Set `FIBJS_ASYNC_STATE_CHECK=1` (environment or `-D` at configure time) to
enable the AsyncState phase lock in `AsyncCall.h`; CI enables it for branch and
PR builds. It is a debugging aid for optimized high-concurrency builds.

### Cross-compilation

On Unix, passing `linux`, `alpine` or `android` to `build` runs the build
inside the matching Docker image (`fibjs/linux-build-env:<arch>`,
`fibjs/alpine-build-env:<arch>`, `fibjs/android-build-env:<arch>`), which carries
the cross toolchain and qemu for that architecture. Docker must be running.

iOS builds run natively on macOS with Xcode:

```sh
bash build -j4 iphone arm64 release
bash build -j4 iphone-simulator arm64 release
```

## Build outputs

Everything is written to one directory per target:

```
out/<OS>_<ARCH>_<TYPE>/    CMake build tree
bin/<OS>_<ARCH>_<TYPE>/    artifacts
```

Examples: `bin/Linux_x64_release`, `bin/Darwin_arm64_release`,
`bin/Windows_x64_release`, `bin/Android_arm64_release`,
`bin/Alpine_x64_release`.

The artifact directory contains:

- `fibjs` (`fibjs.exe` on Windows): the executable.
- `libfibjs.a` (`fibjs.lib` on Windows): the runtime library.
- `libjs.so` / `libjs.dylib` / `js.dll`: the shared library that embeds fibjs.
- `*.node`: N-API test addons built by default.
- Release builds only: `fibjs.tar.gz` + `installer.sh` on Unix, or
  `fibjs.cab` + `installer.exe` on Windows.

## Testing

Run the full suite with the built binary:

```sh
bin/<OS>_<ARCH>_<TYPE>/fibjs test
```

Run one directory, file or test case:

```sh
bin/Darwin_arm64_release/fibjs --test test/http/index.js
bin/Darwin_arm64_release/fibjs --test test/http/server_basic_test.js
bin/Darwin_arm64_release/fibjs --test test/http/server_basic_test.js \
    --test-name-pattern="gzip request"
```

Test layout, temp-file rules and auditing tools are documented in
[test/README.md](test/README.md). The default suite does not require external
services; database tests are driven by `.github/workflows/db-test.yml` and the
Docker Compose files under `docker/`.

To check that generated IDL artifacts are up to date:

```sh
bin/<OS>_<ARCH>_<TYPE>/fibjs --install --ignore-scripts --target tools
BIN=bin/<OS>_<ARCH>_<TYPE>/fibjs sh tools/check_idl_artifacts.sh
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the IDL workflow.

## Install

### Linux / macOS

```sh
sudo sh bin/Linux_x64_release/installer.sh
```

`installer.sh` installs `fibjs` into `/usr/local/bin`.

### Windows (run as administrator)

```bat
bin\Windows_x64_release\installer.exe
```

## Linux glibc baseline

Release Linux binaries are built against a minimum glibc baseline. The values
are defined in `vender/build_tools/cmake/glibc_baseline.cmake` and checked by
`vender/build_tools/scripts/check_glibc.sh` during packaging:

| Architecture | Minimum glibc |
| --- | ---: |
| x86_64, ia32 | 2.15 |
| arm | 2.16 (`getauxval`) |
| arm64, mips64, ppc64 | 2.17 |
| riscv64 | 2.27 |
| loong64, loong64ow | 2.38 |

Debug binaries are not covered by this check. On x86_64/ia32, compatibility
shims for APIs older than 2.15 are intentionally absent; only APIs newer than
the baseline (for example `clock_gettime`, `fcntl`, `getrandom`, `memfd_create`)
keep a fallback.

## Troubleshooting

- **`submodule vender is not existed`**: run
  `git submodule update --init --recursive`.
- **`vender` changes are ignored**: the default build compiles `vender/` in
  tree; `ci` / `VENDER_TAG` links a prebuilt dist instead.
- **Root-owned build artifacts**: a build run as root (for example inside a
  Docker image on Linux) leaves files the normal user cannot overwrite. The
  build script stops with the fix:
  `sudo chown -R $(id -un):$(id -gn) out bin`.
- **`Could NOT find GTK` (Linux/Alpine)**: install `libgtk-3-dev` or
  `gtk+3.0-dev` together with `pkg-config`/`pkgconfig`.
- **`linux`/`alpine`/`android` build fails immediately**: those targets run in
  Docker; make sure the Docker daemon is available, or omit the OS argument for
  a native build.
- **Debug links run out of memory**: linking `v8_test` and `jssdk_test` is
  memory-heavy; build with fewer parallel jobs (for example `-j2`).