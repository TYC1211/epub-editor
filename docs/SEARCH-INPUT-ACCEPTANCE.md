# 搜索即时输入保护与源码按行扫描

日期：2026-10-27。执行时版本 `0.3.0`、HEAD 为 `a3752dd`，在此前两轮本地修改上继续。代码现已包含于 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4) 并推送；本轮检查不与历史或其他轮次累计。

## 修改与边界

- `SearchPanel` 通过组合事件即时更新 ref，在 React 状态和 disabled 提交前阻止搜索定位与 Enter／Esc；即使 KeyboardEvent 的 isComposing 为 false 仍保护输入。搜索定时任务在即时组合状态为 true 时不执行；结束后按原延迟恢复。不修改查询字符、源码、草稿字段或快捷键定义。
- `searchText` 的源码分支按原始 LF 边界逐行 slice，替代预先 split 整份源码的数组。保持 CRLF 的 CR、空行偏移、末行无换行、Unicode 大小写规则和 UTF-16 范围。仍先按整份文件扣 1600 万单位预算，最多 200 项，原截断语义不变；不是流式读取 ZIP 或扩大预算。
- 新增三个同任务事件回归（Enter、Esc、点击），检查搜索不关闭／导航、不拦截 IME 自身按键、光标与 redo 不变，输入结束后恢复正常操作；新增两个核心边界测试，覆盖 CRLF／空行／emoji／末行及百万字符尾部的 200 项上限。

## 实际结果

| 范围 | 结果 |
| --- | --- |
| 修复前即时输入回归 | 9 次三引擎全部失败：键盘事件被错误处理，点击将序号从 0 / 2 改为 1 / 2；原 trace 保留 |
| TypeScript / Vite 构建 | 通过 |
| 完整单元 | 450 通过、3 EPUBCheck 集成因缺 JAR 跳过（共 453 项，33.52 秒） |
| 开发受影响三引擎 | 51 次通过（40.1 秒） |
| 生产受影响三引擎 | 51 次通过（34.0 秒），每次新构建、独立 4173 不复用 |

浏览器范围：`search`、`searchNavigation`、`searchScope`、`searchLimits`、`searchResultVisibility`、`shortcuts`。保持 6 workers / fullyParallel / 零重试与原 5 秒／慢用例 90 秒等条件。包括 1600 万整份扫描、下一单位整文件截断、单文件范围、草稿恢复和原有导出资源范围核对；不是完整开发／生产套件，不重复累计开发和生产用例。

## 有限分配对照

Node.js 22.23.4 下，将当前核心函数与本轮修改前的源码分支移除类型及未调用的模块导入后，在独立 VM 中运行；输入为前 200 行匹配加空行尾部，共 100 万 UTF-16 单位。预热并显式 GC 后各 3 次调用，均核对 200 项、truncated、末项 [1194,1199)。

- 修改前：调用后 heapUsed 增量 8,039,640–8,041,392 bytes，耗时 3.91–4.08 ms。
- 修改后：调用后 heapUsed 增量 39,664–40,736 bytes，耗时 0.038–0.057 ms。

这是单函数、单一输入的辅助观测，不是浏览器完整流程、峰值内存、固定响应时限或低配机器保证。原始输入字符串仍在内存，读取／解压成本与预算不因该优化消失。

## 证据与执行身份

- `/private/tmp/epub-search-composition-before-20261027.log`、`test-results/search-composition-before/`：9 次原失败。
- `/private/tmp/epub-search-unit-20261027.log`、`epub-search-development-20261027.log`、`epub-search-production-20261027.log`：最终检查记录。
- `test-results/search-safety-development/` 与 `test-results-production/search-safety/`：本轮输出；被 Git 忽略。
- `/private/tmp/epub-search-before-20261027.ts`、`epub-search-allocation-20261027.mjs`、`epub-search-allocation-20261027.json`：原函数与分配对照，未带入产品或依赖。

Git blob：`SearchPanel.tsx` 为 `5fd85304233c826294765b35401e81670debf41e`，`search.ts` 为 `70c02b49c8a3085ac98b2e584815b39609186dfa`，`tests/search.test.ts` 为 `6e4ac364545586ee25c7e39c80b92508e75eed46`，`searchNavigation.spec.ts` 为 `8a4040db37c38b8b0df2ee1f41694ddbe6aead83`。

未做本轮独立 EPUBCheck／历史 Python 自测或真实阅读器验收，证据未复制到长期归档，不称完整 Private 交付。真实中文输入法、Safari、系统剪贴板、长期存储、复杂样式和自然异常边界继续保留；搜索面板即时保护不代表应用所有输入控件的同任务路径均已验证。
