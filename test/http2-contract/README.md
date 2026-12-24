# HTTP/2 T1 契约固化用例集（FROZEN）

> 状态：**FROZEN**（2026-12-22）。本目录是 HTTP/2 事件时序 **Tier 1 核心契约的唯一权威**。
> 上游分析与契约分层：`plans/http2-event-timing-audit-and-refactor-2026-12-22.md` §3.6、§7 Phase 0。
> 执行计划：`plans/http2-contract-freeze-plan-2026-12-22.md`。

## 冻结政策

1. 只固化 **Tier 1**：与 Node.js 一致、合理、应长期保持的事件顺序/次数/生命周期语义。
   Tier 2（fibjs 扩展）与 Tier 3（实现副产品）不进入断言。
2. 实现重构期间**禁止**为了让实现通过而修改本目录的断言/期望/适配语义。
3. 变更流程：契约评审 → 同步更新分析报告 §3.6 的 T1 清单 → 在 Node 基线重跑全绿 →
   在 fibjs 重跑全绿 → 重新生成 `SHA256SUMS`。
4. 本目录不做任何文件写入（证书为只读静态 fixture），可安全接入 `test/main.js` 的 temp/residue 守卫。
5. 校验冻结文件：`cd test/http2-contract && shasum -a 256 -c SHA256SUMS`。

## 双平台基线与运行命令

- **Node 基线**：本机可执行 **Node v23.9.0**
  `/Users/lion/Tools/node/node-v23.9.0-darwin-arm64/bin/node`；
  语义对照：`temp/node-27.0.0-alpha.0.2.0` 源码（仅作参考，行为以可执行 Node v23.9.0 为准）。
- **fibjs 基线**：`bin/Darwin_arm64_release/fibjs`。

```bash
# Node（显式指定本目录，不要在仓库根直接跑 node --test）
/Users/lion/Tools/node/node-v23.9.0-darwin-arm64/bin/node --test \
  test/http2-contract/stream.contract.test.js \
  test/http2-contract/session.contract.test.js

# fibjs
bin/Darwin_arm64_release/fibjs test/http2-contract/index.js
```

验收基线：两平台各连续 3 次 **19/19** 全绿（13 条流级 + 6 条会话级），无 sleep 顺序断言、
无 wall-clock 阈值（超时仅作死锁守卫）。`test/main.js` 已注册本套件。

## 目录与文件

| 文件 | 说明 |
|---|---|
| `_helpers.js` | 双平台适配层（服务器/客户端/最终响应头/1xx/trailers）、`recordStream`/`recordSession` 事件记录器、因果屏障 `barrier()`、`waitUntil` 死锁守卫 |
| `fixtures/localhost-cert.pem`、`localhost-key.pem` | 静态自签 RSA2048 证书（CN=localhost，SAN=localhost/127.0.0.1/::1，36500 天），只读 fixture |
| `stream.contract.test.js` | 流级 T1 契约 `C-STR-01..13` |
| `session.contract.test.js` | 会话级 T1 契约 `C-SES-01..06` |
| `index.js` | fibjs 套件入口（`run(...)` 两个测试文件） |
| `SHA256SUMS` | 冻结文件校验清单（不含本清单自身） |

## 用例 ↔ T1 映射

T1 条款见分析报告 §3.6（A 流生命周期 / B 终止与错误 / C 会话生命周期）。

### 流级（`stream.contract.test.js`）

| ID | T1 条款 | 场景与核心断言 |
|---|---|---|
| C-STR-01 | A1 正常完成顺序（事件模式） | GET 响应 `hello!`；`final-headers` 在首个 `data` 前；`end`/`finish` 在 `close` 前；`close` 一次且最后；不锁定 `end` 与 `finish`、`finish` 与 `data` 的相对顺序 |
| C-STR-02 | A1 正常完成顺序（readable/pull） | `'readable'` + `read()` 非阻塞循环；同上顺序与内容 |
| C-STR-03 | A2 trailers 顺序 | 事件模式 `final-headers < data < trailers < end < close`；readable 模式 `final-headers < trailers < end < close`；trailers 内容正确、各事件一次 |
| C-STR-04 | A3 1xx 先于最终响应 | 103 `info-headers` 先于 200 `final-headers`，两者均先于 `data`/`end`/`close` |
| C-STR-05 | A4 无 body 响应自动 end | HEAD/204/205/304 无 body，`end`/`finish`/`close` 各一次且 `close` 最后；服务端 `write()` 抛出/派发 `ERR_STREAM_WRITE_AFTER_END` |
| C-STR-06 | B1 错误前数据交付 | `data('part') < error < close`；`error.code === 'ERR_HTTP2_STREAM_ERROR'`；无 `end`；`close` 一次最后 |
| C-STR-07 | B2 本地 destroy | `destroy()`：无 `end`/`finish`/error，`close` 一次最后；`destroy(err)`：无 `end`/`finish`，`error`（message=`boom`）在 `close` 前，`close` 一次最后 |
| C-STR-08 | A5 `end()` 半关闭 | 客户端 POST 写完 body 后 `end()`，服务端读完再响应；客户端 body 完整，`end`/`finish` 在 `close` 前，`close` 一次最后 |
| C-STR-09 | A6 被动消费门控 | 客户端不挂 data/readable、不 read；屏障后仅有 `final-headers`，无 `end`/`close`；随后 readable 消费得到 `data`，`final-headers < end < close`，`finish < close`，`close` 最后 |
| C-STR-10 | A7 服务端未读请求体 auto-drain | 服务端不读请求体直接 respond+end；服务端流 `end`/`finish`/`close` 各一次且均先于 `close`（close 最后）；客户端正常收到响应 |
| C-STR-11 | A1/A2 多流并发 | 24 并发流（每 4 个带 trailers），逐流校验 T1 顺序/内容/trailers；末尾屏障确保 session 可用 |
| C-STR-12 | A8 `read(n)` 精确读 | 跨 DATA 分块 `read(10)` 精确返回 10 字节，最后返回剩余 7 字节；`close` 最后 |
| C-STR-13 | A9 重复响应头 | `set-cookie` 重复值保留为数组 `['a=1','b=2']` |

### 会话级（`session.contract.test.js`）

| ID | T1 条款 | 场景与核心断言 |
|---|---|---|
| C-SES-01 | C1 会话 graceful close | 2 个在途流；`session.close()` 后 `closed === true`，两流完整收尾（T1 顺序）；所有流 `close` 先于 session `close`；session `close` 一次无 error |
| C-SES-02 | C2 `session.destroy()` 活跃流 | 被动流上 `session.destroy()`：`destroyed === true`；流 `close` 一次，无 `end`/`finish`/error；session `close` 一次无 error；流 `close` 先于 session `close` |
| C-SES-03 | C3 GOAWAY 非 0 错误传播 | 服务端 `goaway(2, first.id)`；客户端 `data < stream error < stream close`，流 error=`ERR_HTTP2_SESSION_ERROR` 且无 `end`；session `goaway`（code=2）→ `session error`（`ERR_HTTP2_SESSION_ERROR`）→ session `close`，session `close` 最后 |
| C-SES-04 | C4 GOAWAY(NO_ERROR)+超界流拒绝 | 第一流正常完成；第二流 error=`ERR_HTTP2_STREAM_ERROR` 且 message 含 `NGHTTP2_REFUSED_STREAM`，无 `end`，error 在 close 前，close 最后；`goaway` code=0、lastStreamID=第一流 id；session 进入 `closed`，无 session error |
| C-SES-05 | C5 服务端事件顺序 | 服务端 `stream` 事件先于流事件；请求 body 正确；服务端 `data`/`end`/`close` 各一次，`end`/`finish`（若存在）先于 `close`，`close` 最后；客户端正常收到响应 |
| C-SES-06 | C7 无流关闭 + 幂等 | 无活跃流时 `close()`：session `close` 一次、无 error；重复 `close()`/`destroy()` 不抛错、不重复 close |

> 未纳入：原计划 C-SES-06「传输 EOF（无 END_STREAM）」暂缓。需要双平台等价的原始传输中止适配
> （Node `session.socket.destroy()` 与 fibjs `session.socket.abort()/close()` 的行为不完全等价），
> 先由旧 `test/http2/http2_session_lifecycle_test.js` 的 EOF 用例覆盖；待有稳定双平台等效手法后按契约评审补充。

## 适配层规范化说明（不修改契约语义）

- 最终响应头事件名：Node 为 `response`、1xx 为 `headers`；fibjs 全部为 `headers`。
  适配层按 `:status` 拆分为 `final-headers`（≥200）与 `info-headers`（100–199），测试不绑定事件名
  （「最终响应事件名 `response`」属本轮挂起项，不在断言内）。
- TLS 服务器/客户端选项、trailers 发送方式、`close` 参数差异均由 `_helpers.js` 屏蔽；
  读消费统一用 `'readable'` + `read()`；不使用 fibjs 阻塞读 API。
- 错误断言只覆盖 T1 明确语义（`ERR_HTTP2_STREAM_ERROR` / `ERR_HTTP2_SESSION_ERROR` 及
  `NGHTTP2_REFUSED_STREAM` 文案），不锁定 Tier 2 错误码细节。

## Node v23.9.0 与 Node 27（源码参考）差异及用例处理

Node 23 在若干生命周期细节上与 Node 27 快照不同；冻结用例均按可执行 Node v23.9.0 验证，
并通过「不锁定争议细节」使契约同时兼容两个版本：

1. **对端 RST（C-STR-06）**：Node 23 收到对端 `destroy(err)` 的 RST 时可能伴随 `finish`
   （其 `closeStream` 会结束可写侧）；Node 27 不发 `finish`。用例允许 `finish` 0 或 1 次，
   但严格要求无 `end`、`data < error < close`、`close` 一次最后。
2. **服务端流 `finish`（C-SES-05）**：Node 23 在 readable 处于流动消费模式时可能不派发服务端
   `finish`（Node 27 派发）。用例要求服务端 `data`/`end`/`close` 各一次且 `close` 最后；
   `finish` 至多一次，存在时必须在 `close` 前。
3. **GOAWAY(NO_ERROR) 后的 session `close` 事件（C-SES-04）**：Node 23 收到 GOAWAY(0) 后会在
   流结束后把 session 置为 `closed/destroyed`，但不派发 session `close` 事件；Node 27 会派发。
   用例等待 `session.closed === true`；先单调等待两条流的 `close` 监听均已触发（避免可选的
   session `close` 稍后到达使精确计数条件失效），若派发了 `close` 则校验其在所有流 `close` 之后且仅一次，
   未派发则只要求两条流均已关闭。session `close` 的顺序与唯一性由 C-SES-01/02/03 强制。

## fibjs 对齐记录（Step 4，仅最小 T1 行为对齐）

为使固化集在 fibjs 全绿，做了如下局部修正（内部结构重构留给后续 Phase 1/2）：

- `Http2Stream` 设为半关闭双工（`m_allowHalfOpen = true`），修复 `end()` 后响应体被丢弃；
- `data` 事件并入流的 EventScope FIFO（带 listener 完成回调），`readable`/`end` 入队前先刷出会话
  已接收的 headers/trailers，保证 `headers < data < trailers < end < close`；
- 被动（未消费）响应流不再提前 `close`，直到 readable 消费到 EOF 才关闭；
- 服务端未读请求体在流关闭时自动排空并补发一次 `end`（auto-drain）；
- 会话级 `goaway`/`error`/`close` 使用独立 FIFO EventScope 串行派发，避免多监听器 dispatch
  yield 时后续事件超车；`flushPendingEvents` 用可重入锁串行化跨线程刷新；
- 同步更新旧测试唯一冲突断言：`test/http2/http2_trailers_test.js` 的被动流用例改为
  「先收 trailers、未消费不 close、消费后 close 且顺序 `HTC`」。
