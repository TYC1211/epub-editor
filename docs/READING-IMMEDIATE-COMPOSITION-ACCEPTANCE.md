# 阅读文字即时组合输入保护

日期：2026-10-27。本轮在前三轮本地修改上继续，版本 `0.3.0`，验证结果不与其他轮次重复累计。代码现已包含于 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4) 并推送，旧 blob 仍为当时验证身份。

## 复现与修复

原阅读编辑只检查 React readingComposing 状态与键盘事件 isComposing。组合事件与后续命令在同一任务内发生时，状态未提交、disabled 未更新，事件缺少 IME 标记仍可能执行取消、提交或保存等命令。

新增十类回归 × 三引擎，修复前 30 次均失败：Esc、Ctrl+Enter、Meta+Enter、取消、完成、文字备份、重载，以及手动保存、保存快捷键、另存副本。后者在输入结束后出现额外草稿副本；原失败输出和 trace 保留。

`App` 的阅读组合事件同步更新即时 ref，相关命令入口、项目替换准备和全局快捷键同时检查它。取消按钮与 Esc 共用保护；新项目／草稿激活重置 ref。输入结束后继续使用原提交、取消、备份与事务保存，不增加草稿字段或改变版本、过期基准和补丁规则。

## 本轮已完成验证

| 范围 | 实际结果 |
| --- | --- |
| TypeScript / Vite 构建 | 通过 |
| 原环境完整单元 | 450 通过、3 EPUBCheck 集成跳过（32.84 秒） |
| 修复后开发受影响三引擎 | 183 次通过（1.0 分钟），6 workers / fullyParallel / 零重试 |
| 补齐 EPUBCheck 后完整单元 | 453 项通过、零跳过（33.40 秒），实际执行原 3 项集成 |
| 完整生产三引擎 | 915 次首轮 769 通过／146 失败（29.8 分钟），含其他定位／选区失败与后半段 WebKit 大量超时；见 [Mac 检查](MAC-REGRESSION-20261027.md) |

开发范围为 `readingImmediateComposition`、`editor`、`readingValidation`、`drafts`、`draftWriteFailure`、`draftPanelLifecycle`、`shortcuts`。保留原时限与断言，不将 183 称完整开发套件。

新回归检查未提交文字、原源码、光标与 redo；不提前创建备份 URL。结束组合后正常提交／取消／备份和 undo/redo。保存用例冻结自动保存计时，核对输入期间数据库记录不变，结束后显式保存只推进一次版本，另存副本正常恢复且数量正确。没有用延时碰通过或放宽失败断言。

## 本机证据

- `/private/tmp/epub-reading-composition-before-20261027.log`、`test-results/reading-composition-before/`：30 次修复前失败。
- `/private/tmp/epub-reading-composition-unit-20261027.log`、`epub-reading-composition-development-20261027.log`：原环境最终检查。
- `test-results/reading-composition-development/`：本轮开发输出，继续忽略。
- `src/App.tsx` Git blob：`8abdac17d5ba84b7611e3a4bbd8d44051ba90cda`。
- `tests/browser/readingImmediateComposition.spec.ts` Git blob：`a8c3fac50c17554527ad723225c0fdfd661044bc`。

证据未复制到长期归档，未称 Private 交付。真实中文输入法、Safari、阅读器和自然异常边界保留；当前检查不等于所有输入控件、浏览器后台保存或物理 IME 时序均已验收。后续完整检查将单独记录，既有失败不覆盖。

2026-10-27 后续第六轮另补齐阅读／源码组合开始与 hidden 同任务时的后台写入保护，直接核对数据库版本；本文件的早批 10 项范围和 blob 是当时证据，不改写为已包含后续两项。后续状态及人工边界见 [后台保存记录](COMPOSITION-BACKGROUND-SAVE-ACCEPTANCE.md)。
