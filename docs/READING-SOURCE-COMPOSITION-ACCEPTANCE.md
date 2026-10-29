# 源码组合输入期间的阅读提交保护

日期：2026-10-29，第十六轮。执行前提交为 [e3390cf](https://github.com/TYC1211/epub-editor/commit/e3390cf24a0bedf36bb3a61ac39b8b65ef806dc3)。本轮只在 App 的共享阅读提交入口增加一个实时状态检查，版本 0.3.0、依赖、核心补丁算法、草稿结构、预算和测试时限不变。

## 问题与最小修复

源码收到 compositionstart 后，CodeMirror 已同步进入组合输入，React composing 和禁用按钮尚未更新。同一任务触发阅读侧“完成编辑”，旧处理器仍可能修改源码、关闭待提交输入框并消耗重做分支。修复前 Chromium 的有变化文字／按钮反证实际出现这些结果，光标和选区也发生改变。

共享 commitEdit 入口现在额外检查当前源码编辑器的 compositionStarted，在解析补丁或关闭编辑之前拒绝提交。按钮、Ctrl+Enter 与 Meta+Enter 均经过这个入口；保留原阅读即时 ref、React 状态和过期基准校验，不改键盘识别或底层 patch 方法，也不排队重放旧命令。

保护同时适用于有变化的文字和与原文相同的文字：后一种原本可能不改源码，却提前关闭阅读编辑。组合输入结束后，合法的正常提交仍可执行；无变化提交仍不新增历史、不清掉重做分支。原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/e3390cf24a0bedf36bb3a61ac39b8b65ef806dc3/src/App.tsx)，修复见 [当前 App](../src/App.tsx)，新增回归见 [六场景专项](../tests/browser/readingSourceComposition.spec.ts)。

## 实际验证范围

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | 三引擎实际启动／关闭通过 |
| 修复前反证 | Chromium 1 次失败（命令 7.303 秒）：有变化文字经按钮提前提交，pending 关闭，undo 0→1、redo 1→0；保留最小测试源码与失败轨迹，不是六场景逐项旧版复现 |
| 构建 | TypeScript／Vite 通过（命令 0.619 秒） |
| 正式包筛选专项 | 三引擎 39 次全部通过（命令 24.260 秒），每引擎 13；6 workers／fullyParallel／零重试／跳过／flaky，原时限与 retain-on-failure |

每引擎覆盖新六场景，以及七项原有用例：readingImmediateComposition 的阅读输入 ControlEnter／MetaEnter／commit 三项；sourceHistory 的无变化提交历史、阅读提交／转换／恢复历史两项；editor 的组合键限制、过期阅读编辑拒绝两项。合计新场景 18 次、原场景 21 次；**只筛选四个文件中的上述用例，不是四文件全跑或完整回归**。使用新构建、独立 4174 预览、不复用服务，准确筛选表达式、执行配置及源码身份另留本机记录。

新回归覆盖有变化／无变化 × 按钮／ControlEnter／MetaEnter。源码先聚焦为单光标，避免 CodeMirror 自身对多行选区的组合开始处理干扰；同任务发出 compositionstart 与原 click／keydown，键盘明确 isComposing:false。核对待提交输入框、源码、光标、选区和历史均保留，组合结束后实际执行原 redo／undo 证明分支仍可用。

redo／undo 会递增版本，旧待提交编辑按既有契约保持过期；测试明确取消、重新选择并填入相同文字，再验证同一入口正常提交。有变化提交检查精确 XML 转义和单步撤销；无变化提交检查输入框可关闭、源码不变、历史不新增，且 redo 仍可实际执行。最初单场景版与最终六场景版源码分别留存，不混作同一执行身份。

这是事件级自动化，不代替操作系统中文输入法、候选窗口或真实 Mac／Safari 验收，也不代表其他命令入口均已完成即时输入验收。本轮没有重跑单元套件、完整开发／生产或独立 EPUBCheck；自然 React 警告和旧轨迹合并耗时原因仍未确定，旧失败保持原结果。

## 证据与后续

原始记录为 `/private/tmp/epub-round16-reading-source-{before,production}-20261029.*`、构建／浏览器准备日志、最小反证源码和最终源码身份清单。本机副本与清单保存在 `local-evidence/reading-source-round16-20261029/`，27 份载荷文件／1,726,507 bytes，另有清单及散列文件。源文件复制前后、逐份副本和独立读回复核通过，清单 SHA-256 为 `f1dbd4c2b5c9f7a6140cf55d2c1b953856921330739729ca1d5c40aba6c28531`；外层复核另留同目录旁的 verification.json。不上传书籍、日志或轨迹，同盘留存不是异地备份，复制完整不等于原测试通过。

下一轮仍按 [测试方案](TESTING.md) 做有界验证。真实输入法与其余人工边界见 [项目进展](PROJECT-STATUS.md)，自然警告取证入口见 [本机诊断说明](RENDER-WARNING-LOCAL-PROBE-20261029.md)。
