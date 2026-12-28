# 如何写文档

* IDL 是文档的唯一数据源：`idl/*.idl`（模块与内置对象），**注释一律英文** —— `fibjs --man` 直接以它为手册；
* 改完运行 `bin/<dist>/fibjs tools/idlc.js` 重新生成 `fibjs/include/ifs/**`、`npm/types/dts/**`
  与 `fibjs/src/embedded/types/**`（与 IDL 同批提交）；
* 站点手册：将 fibjs_docs clone 到 work/docs/，运行 `bin/<dist>/fibjs tools/docs.js`；
  markdown 输出在 work/docs/docs/manual 下（module / object / record 三组），html 输出在
  work/docs/web/dist/docs/manual 下。

## IDL 文档注释规范
规范细节见 `idl/README.md` 第 2 节 “Doc comments”，要点如下。

**通用要求**

* 注释全英文（含示例代码里的注释）；摘要行不加句号、首字母大写、不重复类型；
* parser 只识别 `@param` / `@return`，不要写 `@throws` / `@example` 等自定义 tag（会原样进入正文）；围栏统一写 `JavaScript`，行宽 ≤ 100；
* struct 字段注释属于字段本身：`fibjs --man <Record>` 与 `manual/record/ifs/<Record>.md` 按字段渲染，不内联到调用方；字段说明缺失由 X11 棘轮约束；
* 不写 Node.js 兼容性/行为对比；`node:` 说明符、Node-API、`Symbol.for('nodejs.*')` 等名称是事实，保留；
* 技术概念（fiber、keep-alive、CORS、AEAD…）只在模块/类级用 `Concepts:` 一次讲清，成员注释最多一行 `see ...` 指针；
* 抽象基类（`Stream`、`HttpMessage`、`XmlNode`…）的成员示例必须用具体派生类
  （如 `new io.MemoryStream()`、`new http.Request()`）验证后写回，示例中禁止 `new <基类>`。

**模块模板**（示例集 ≥ 2 个；成员数 ≥ 30 的模块 ≥ 3 个；每个示例独立自包含、一句话说明场景）

````JavaScript
/*! @brief <one-line positioning: what the module provides and for whom>
 <2-5 lines expanding the capability groups and the programming model>
 Concepts:
 <the technical concepts of this module, explained once here>

 Import: use `require('fs')`; globals such as `Buffer` need no import.

 Example 1 — <scenario in one sentence>:
 ```JavaScript
 <self-contained runnable example>
 ```
 Example 2 — <scenario in one sentence>:
 ```JavaScript
 <second runnable scenario>
 ```
 */
````

**类模板**（无公开构造函数时必须用 `Obtained from:` 列出工厂/入口；普通类示例 ≥ 2 个，成员数 ≥ 20 的类 ≥ 3 个）

````JavaScript
/*! @brief <one-line positioning: when to use this class>
 <role, and the split of work with its base class>
 Concepts:
 <terms/protocols of this class>
 Obtained from:
 - `new <Class>(...)` — <constructor form>;
 - `<module>.<factory>()` — <entry returning this object>.

 Example 1 — <scenario in one sentence>:
 ```JavaScript
 <self-contained runnable example>
 ```
 */
````

**成员模板**（重载差异必须写进第一个重载：`--man` 只显示第一个带文档的重载）

````JavaScript
/*! @brief <what it does; side effects and return shape>
 <differences and boundaries: options items, error behavior, platform
 differences>
 options supports the following options:
 ```JavaScript
 { "timeout": 0, "signal": null }   // item defaults / effect conditions
 ```

 @param <name> <semantics, without the type>
 @return <return shape, without the type and without repeating "returns">
 */
````

**示例标记**（写在代码块第一行；无标记 = 可运行）

| 标记 | 含义 | 检查器行为 |
| --- | --- | --- |
| 无标记 | 完整可运行示例 | 在独立临时目录执行，退出码 0 才算通过 |
| `// fragment: <reason>` | 说明性片段（options 清单、伪代码） | 只做语法检查 |
| `// requires: <service>` | 需要环境：`redis` / `mysql` / `sqlite` / `network` / `windows` / `long-running` | 默认跳过，指定 `--requires` 时执行 |

**命令**

```sh
# 零容忍检查指定文件（改动 IDL 后必跑）
bin/<dist>/fibjs tools/util/check_idl_docs.js --files idl/fs.idl
# 只检查 git 改动涉及的定义（tools/idlc.js 生成前已自动调用）
bin/<dist>/fibjs tools/util/check_idl_docs.js --changed
# 全量比对 baseline（棘轮，只允许下降）
bin/<dist>/fibjs tools/util/check_idl_docs.js
# 仅在有意重设基线时使用
bin/<dist>/fibjs tools/util/check_idl_docs.js --update
# 运行某个定义的全部示例（--json 写 temp/idl_examples_report.json）
bin/<dist>/fibjs tools/check_idl_examples.js --filter fs --json
```

改完必须执行 `bin/<dist>/fibjs tools/idlc.js` 重新生成 `npm/types/dts/**` 与
`fibjs/src/embedded/types/**`，并与 IDL 同批提交（纯注释改动不影响 `fibjs/include/ifs/**`）。
改动 `fibjs/scripts/**` 后执行 `bin/<dist>/fibjs tools/gen_scripts.js` 更新
`fibjs/src/embedded/scripts/**`；`--check` 会校验新增、修改与应删除的孤立生成文件。

## 生成前的内置校验（任一失败则 idlc 以非零退出）

| 校验器 | 作用 |
| --- | --- |
| `tools/util/check_overloads.js` | String 参数吞掉后续重载（shadowing） |
| `tools/util/check_callback_shapes.js` | 裸 `Function` 抢在 `Function(...)` 之前 |
| `tools/util/check_unions.js` | union 备选的顺序 / 重复 / 默认值可达性 |
| `tools/util/check_map_types.js` | `Map<T>` / 命名 map 的值类型、递归、union 备选与重名冲突 |
| `tools/util/check_generic_types.js` | `Value`/`Variant`/`Array`/`Object`/`NArray`/`NObject`（含 union 内嵌、参数、返回值、属性、事件、回调签名、struct 字段与命名 map）必须在 `tools/util/generic_types_whitelist.json` 中（每条附理由）；新增未登记、条目悬空（stale）或格式错误均失败；评审与豁免管理原则见 `idl/README.md` |
| `tools/util/check_idl_docs.js` | X1–X13 文档门禁（`--changed`：改动过的定义必须达标；X7 只约束 module/interface，record 由 X11 字段说明约束；X12 禁止 Node.js 兼容性对比，X13 禁止 `@return returns`） |

## 重构护栏

改动 `tools/util/**` 生成器或 IDL 语法后必须运行以下门禁：

```sh
# d.ts 语料逐字节 golden（LF 归一化）
bin/<dist>/fibjs tools/check_dts_snapshot.js --check

# idlc 硬编码基线（只允许下降；删除特例后同步 --write）
bin/<dist>/fibjs tools/check_idl_architecture.js --check

# 手写 d.ts 的归属清单（override / augmentation / authoritative）
bin/<dist>/fibjs tools/scan_dts_ownership.js --check

# d.ts 类型检查：已知 TS2416 基线，新增诊断失败
bin/<dist>/fibjs tools/check_dts.js --baseline

# IDL 语法 fixtures + 全量 idl/*.idl 解析 + generator round-trip
bin/<dist>/fibjs tools/test_idl_grammar.js

# 一键：idlc + 生成物已提交 + 上述 golden/基线
sh tools/check_idl_artifacts.sh
```

`idlc` 运行在 fibjs 上，但解析器/生成器依赖 `tools/package.json` 的 npm
包（`peggy`、`dts-dom`、`ejs` 等）。干净 checkout 先执行
`bin/<dist>/fibjs --install --ignore-scripts --target tools`；
`check_idl_artifacts.sh` 在依赖缺失时会直接给出这条命令并退出。

手写 d.ts 不再靠目录扫描识别：`idl/types/manifest.json` 逐条记录文件、目标
unit、kind（`override` 替换生成文本、`augmentation` 追加到生成文本、
`authoritative` 作为该 unit 的全部声明）、顶层声明清单与理由。
`tools/scan_dts_ownership.js --write` 只刷新声明清单并为新文件生成候选条目；
`target` 与 `reason` 由评审确认。`gen_dts` 只读 manifest，不再有
`unitName === 'Buffer'`、子路径名表或目录启发式。

异步 bridge 继续由 `object_async.inl` 的 `ASYNC_*` 宏生成：每个 async 成员都
保留 `ac_*`（fiber 同步）、`cc_*`（C++ 协程同步）和 `acb_*`（回调/Promise）
三个接口，不按当前调用点裁剪。

P1 的 `tools/test_type_model.js` 锁定 C++ 内置类型的 24/14/11/4 成员集合、6 个
generic 类型、31 个 d.ts 描述符与 20 组 runtime 接受集；`tools/test_runtime_model.js`
逐项锁定 `check_unions` / `check_overloads` 使用过的 strict/lenient/rank/
overload 值；`tools/test_type_declarations.js` 验证 `scalar` / `opaque` 声明能原地
刷新模型缓存；P2a 的 `tools/test_idl_model.js` 校验声明/成员分类
（constructor / call / method / static-method / property / event / const /
index-operator）。四者都已由 `check_idl_artifacts.sh` 一并执行。

只有在**有意**修改 d.ts 形状或减少架构基线时才运行
`bin/<dist>/fibjs tools/check_dts_snapshot.js --write` /
`bin/<dist>/fibjs tools/check_idl_architecture.js --write`，
并把结果与代码改动同批提交。

这些脚本都用 fibjs 运行；`check_idl_artifacts.sh` 的 `BIN` 可指定其它平台的
`bin/<dist>/fibjs`。
