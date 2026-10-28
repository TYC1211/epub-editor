# 源码组合输入期间的草稿副本保护

日期：2026-10-28，第九轮。执行前基线为 [0ad9bf8](https://github.com/TYC1211/epub-editor/commit/0ad9bf8aa0f7853b49f70f6f717672a17d6f4375)，版本保持 0.3.0。本轮处理一个副本保护缺口，完成一次完整生产回归及记录后收尾。

## 问题与修复

源码 compositionstart 与“另存草稿副本”在同一个任务内发生时，React 的 composing 状态尚未提交，旧处理器会先创建新的草稿身份并留下手动保存请求。保存 hook 虽然会暂停输入期间的实际写入，但输入结束后该请求仍会执行，延迟创建一份用户并未在输入结束后确认的副本。

修复前 Chromium 受控回归直接复现：输入期间数据库保持原记录，compositionend 后点击保存，记录却由预期的 1 条变成 2 条。没有把“输入期间尚未写入”误当作副本操作已被拒绝。

修复仅在 `saveDraftCopy` 切换草稿身份之前额外检查当前 CodeMirror 的 `compositionStarted`。保留阅读侧即时标记、界面状态及原保存 hook 的写入检查；不创建需要之后撤销的临时身份或排队副本请求。

## 验证结果

| 检查 | 实际结果 |
| --- | --- |
| 修复前数据库回归 | Chromium 1 项失败；输入结束后出现额外记录 |
| 修复后开发专项 | 整个 readingImmediateComposition 文件 39 次通过（23.0 秒），三引擎／6 workers／零重试 |
| 正式构建 | TypeScript 与 Vite 通过 |
| 完整生产三引擎 | 966 次全部通过（8.8 分钟），零失败／零跳过；独立 4173、6 workers／fullyParallel／零重试，代码与测试执行期间保持不变 |
| 完整单元 | 49 文件、454 项全部通过（35.80 秒），零失败／零跳过；完整生产结束后单独运行，包含实际 EPUBCheck 集成 |

新增场景直接读取 IndexedDB，核对输入期间记录完全不变、结束后仍保存到原 ID，原版本仅推进一次。随后明确点击另存，正常创建 version 1 的新 ID，源码和 pending 文字正确，原记录与另存前完全一致；阅读侧另存场景也增加相同的原记录／新副本断言。其余输入保护场景继续运行，不累计专项与完整生产的重叠覆盖。

时钟冻结用于隔离自动保存计时；组合事件是受控模拟，不是真实中文候选输入。测试使用现有 CodeMirror 状态，不增加生产测试开关、依赖、草稿字段或资源预算。

## 本机证据

- `/private/tmp/epub-source-copy-round9-before-20261027.log`：修复前数据库反证，文件名按最初命令保留。
- `/private/tmp/epub-source-copy-round9-fixed-20261028.log`：开发专项 39 次通过。
- `/private/tmp/epub-round9-full-production-first-20261028.log`：本轮完整生产首轮。
- `/private/tmp/epub-source-copy-round9-unit-20261028.log`：完整单元检查。
- 新输出分别在 `test-results/source-copy-round9-*` 和 `test-results-production/round9-full-first/`，不覆盖旧失败或上传原书／下载／trace。

执行文件身份：App blob 为 `d0a1c95c1175229f93caab939a47cc69f47506c8`，回归 blob 为 `3149a569425336fe79340d80d5b2f02cca76273b`；它们是文件身份，不是提交 SHA。本页与执行代码一同提交。

完整生产输出的 `.last-run.json` 实际为 `status: passed`、`failedTests: []`，结束后再次核对上述两个文件 blob 不变。966 次为当前配置的完整生产三引擎套件，322 项 × 3 引擎；不是 966 个不同测试，也不包含可选外部书籍验收。此前 769／146、顺序诊断失败等记录保留，未重写为当时通过或将全部原因归为环境。

## 边界与来源

真实源码中文输入法、Mac／原生 Safari、候选状态与物理点击仍待人工验收。本轮未执行完整开发套件，也未对这轮完整新导出集合运行独立 bytes／EPUBCheck 工具或长期证据归档；单元中的实际 EPUBCheck 样本不能代替该完整集合。生产浏览器通过不等于真实阅读器和长期存储验收完成，历史失败及自然恢复／React 警告边界继续保留。

历史来源：[执行前 App](https://github.com/TYC1211/epub-editor/blob/0ad9bf8aa0f7853b49f70f6f717672a17d6f4375/src/App.tsx)、[执行前回归](https://github.com/TYC1211/epub-editor/blob/0ad9bf8aa0f7853b49f70f6f717672a17d6f4375/tests/browser/readingImmediateComposition.spec.ts)。本轮代码见 [App](../src/App.tsx) 与 [回归](../tests/browser/readingImmediateComposition.spec.ts)，当前结论见 [项目进展](PROJECT-STATUS.md)。

## 后续独立复验

2026-10-28 [第十轮](EXPORT-VERIFICATION-20261028.md) 使用本轮新输出，完成工具支持的九类固定合成场景：120 完整 EPUB（60 导出＋60 原输入）字节与实际 EPUBCheck 5.4.0 新报告、15 XHTML 字节通过。此为后续独立执行，不改写上文第九轮结束时尚未执行的事实，也不扩大为目录全部导出通过。完整开发、长期归档及人工验收仍待完成。
