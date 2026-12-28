# FIBJS - JavaScript on Fiber

```
    _______ _________ ______  _________ _______
   (  ____ \__   __/(  ___ \ \__    _/(  ____ \
   | (    \/   ) (   | (   ) )   )  (  | (    \/
   | (__       | |   | (__/ /    |  |  | (_____
   |  __)      | |   |  __ (     |  |  (_____  )
   | (         | |   | (  \ \    |  |        ) |
   | (_     ___) (___| (___) )/\_)  )  /\____) |
   (__/     \_______/(______/ \____/   \_______)
```

fibjs is a JavaScript runtime built on Chrome's V8 JavaScript engine. It runs
JavaScript on fibers, so non-blocking I/O is written in a synchronous style:
network services, CLIs and desktop applications stay simple to write while
scaling across CPU cores.

[![Build/release](https://github.com/fibjs/fibjs/actions/workflows/build.yml/badge.svg)](https://github.com/fibjs/fibjs/actions/workflows/build.yml)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/fibjs/fibjs)

## Features

- **Fiber-based concurrency**: synchronous-looking code over non-blocking I/O,
  with no callback chains, and built-in multi-core support through
  `worker_threads`.
- **Modern JavaScript and TypeScript**: CommonJS and ES modules, direct
  execution of `.ts` / `.mts` / `.cts` files (type annotations are stripped),
  type checking with `fibjs --check`, and generated declarations in
  [`@fibjs/types`](npm/types).
- **Batteries-included standard library**: `fs`, `http`, `http2`, `https` /
  `tls`, `net`, `dgram`, `dns`, `crypto` / WebCrypto, WebSocket, SSE, WebRTC,
  `db` (SQLite, MySQL, PostgreSQL, MSSQL, ODBC, DM, KingbaseES, Redis,
  LevelDB), `zip`, `xml`, `mq`, `gui`, `process`, `child_process`, `wasm` and
  more.
- **Node.js compatibility**: `node:` module specifiers, an npm-compatible
  package installer (`fibjs --install`), and Node-API (N-API) native addons.
- **Built-in developer tools**: test runner (`--test`), package installer
  (`--install`), project init (`--init`), manual (`--man`), TypeScript checker
  (`--check`), code coverage (`--cov`) and profiler (`--prof`).

## Quick Start

Install on Linux or macOS:

```sh
curl -s https://fibjs.org/download/installer.sh | sh
# or, on macOS:
brew install fibjs
```

On Windows, download an installer from <https://fibjs.org/download/>.

Write a server, for example `hello.js`:

```js
const http = require('http');

const svr = new http.Server(8080, (req) => {
    req.response.write('hello, fibjs');
});

svr.start();
```

Run it and open <http://127.0.0.1:8080/>:

```sh
fibjs hello.js
```

The API manual is built into the binary:

```sh
fibjs --man http      # module page
fibjs --man http.Server
fibjs --help
```

## Platforms

Release and CI targets:

| Platform | Architectures |
| --- | --- |
| Linux | x64, ia32, arm, arm64, mips64, ppc64, riscv64, loong64, loong64ow |
| Alpine | x64, ia32, arm64 |
| Android | x64, arm64 (ia32 and arm are build-only) |
| Windows | x64, ia32 (arm64 is build-only) |
| macOS | x64, arm64 |
| iOS | arm64 device (build-only); arm64 simulator (x64 simulator build-only) |

See [BUILDING.md](BUILDING.md) for prerequisites, cross-compilation, glibc
baselines and the full CI matrix.

## Documentation

- [Guide](https://fibjs.org/docs/guide/readme.md.html): getting started,
  testing, ESM, TypeScript, web development, GUI and packaging
- [Module manual](https://fibjs.org/docs/manual/module/readme.md.html) and
  [Object manual](https://fibjs.org/docs/manual/object/readme.md.html)
- Built-in manual: `fibjs --man` reads the same IDL comments the runtime is
  generated from
- [Awesome fibjs](https://fibjs.org/docs/awesome/readme.md.html): community
  modules
- [fibjs.org](https://fibjs.org/) · [Download](https://fibjs.org/download/) ·
  [DeepWiki](https://deepwiki.com/fibjs/fibjs)

## Building and Contributing

- [BUILDING.md](BUILDING.md): build fibjs from source, run tests, install the
  result
- [CONTRIBUTING.md](CONTRIBUTING.md): repository layout, IDL workflow, tests
  and pull request conventions
- [RELEASE.md](RELEASE.md): release checklist
- [CHANGELOG.md](CHANGELOG.md): release history

## Community

Questions, bug reports and feature requests are welcome in the
[issue tracker](https://github.com/fibjs/fibjs/issues).

## License

fibjs is released under the [GPL-3.0 License](LICENSE.md).

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=fibjs/fibjs&type=Date)](https://star-history.com/#fibjs/fibjs&Date)
