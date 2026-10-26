# 输入法开始与后台保存的同任务保护

日期：2026-10-27。第六轮开发检查点，随本次六轮开发内容提交，版本仍 0.3.0；发布核对见 [提交检查点](DEVELOPMENT-CHECKPOINT-20261027.md)。

## 问题与改动

`useDraftPersistence` 原来仅在 React render 时更新暂停标记。若 `compositionstart` 与页面 `visibilitychange` 在同一任务发生，后台保存处理器可能先于 render 执行，此时仍读到“未暂停”，写入待编辑快照。阅读 textarea 的即时标记虽已保护手动命令，原先未接入后台写入边界；源码侧亦存在相同空隙。

新增两项受控回归，先保存完整快照、冻结自动保存时钟、修改待编辑文字，再在同一任务开始阅读／源码组合输入并派发 hidden 可见性事件。修复前 **两项均失败**：直接读取 IndexedDB，版本从 1 变为 2，保存了新的待编辑文字；不是只根据界面状态推断写入。首个仅检查状态的失败与后续数据库比对失败分别留存。

现在保存 hook 保留原 render 暂停状态，并在首次 flush 及每次后续写入前额外询问即时输入状态：阅读侧读取已有同步 ref，源码侧读取当前 CodeMirror 的 `compositionStarted`。后台事件、手动 flush 与等待上一次写入后的循环共用这个门槛。不取消已经开始的合法事务、不丢弃快照，也不改变保存延迟、冲突版本、原始文件、schema、依赖或资源预算。输入结束后仍由既有保存机制继续处理。

## 实际验证

| 检查 | 结果 |
| --- | --- |
| 构建 | 通过 |
| 修复前阅读／源码 hidden 诊断 | Chromium 单 worker 两项失败，数据库版本与 pending 变化明确可见 |
| 修复后 Chromium 顺序诊断 | 完整 12 项通过（39.1 秒）；两项后台事件期间数据库完全不变，compositionend 后手动保存恰增加一次版本，source／pending 正确 |
| Firefox／WebKit 顺序诊断 | 24 项执行结束：Firefox 12 通过；WebKit 1 通过／11 失败，合计 13 通过／11 失败（10.5 分钟）。WebKit 多项在输入测试前的预览加载／基础操作超时，未称通过 |
| 标准并发／完整生产 | 尚未通过，沿用 [Mac 首轮及环境记录](MAC-REGRESSION-20261027.md)，不以顺序诊断替代 |

其余 10 项覆盖阅读 Escape、Ctrl／Meta+Enter、取消／提交、文字备份、重置、手动保存／快捷键／副本及正常恢复行为，保留源码、redo 与数据库断言。时钟冻结只隔离 600 ms 自动保存，未放宽测试时限或产品预算。

日志：`/private/tmp/epub-composition-hidden-before-20261027.log`、`epub-composition-hidden-database-before-20261027.log`、`epub-composition-hidden-build-20261027.log`、`epub-composition-hidden-fixed-serial-diagnostic-20261027.log`、`epub-composition-hidden-other-engines-serial-diagnostic-20261027.log`。浏览器输出在对应的 `test-results/composition-hidden-*`，旧失败不覆盖。本机临时证据未独立长期归档或上传。曾尝试停止后段 WebKit 诊断，但自动审批服务报告使用额度到限，停止动作未执行；检查随后自行结束，以上为实际最终结果。

执行 blob：hook `1283c5b5e9e2423c9f7823c257a69473eca567dc`、App `fa697caba4f0f348f08d10ff1edd799f958e15be`、回归 `e74e8e46ae0c73659dea02ccca3823b8c634e098`。这些是文件身份，已包含于实际推送的开发提交 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4)。

## 边界与来源

这是人工派发组合／可见性事件的受控回归，不是实际中文候选窗口或真实标签转后台的人工验收。真实 IME、Mac／原生 Safari、浏览器冻结或进程退出、配额拒绝、长期存储和自然恢复波动仍需人工检查；不承诺网页关闭时一定完成异步写入，也不把系统持久存储许可等同备份。

GitHub 历史基线：[保存 hook](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/src/hooks/useDraftPersistence.ts)、[App](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/src/App.tsx)、[草稿模型／校验](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/src/core/drafts.ts)。修复见本地 [hook](../src/hooks/useDraftPersistence.ts)、[App](../src/App.tsx)、[回归](../tests/browser/readingImmediateComposition.spec.ts)。未虚构远端修复来源。
