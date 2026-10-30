# 恢复原文的即时输入保护

日期：2026-10-30，第二十一轮。执行前提交为 [f2ecc69](https://github.com/TYC1211/epub-editor/commit/f2ecc6952be4c07140bbe561eba3cac56e20a6e1)。本轮只在 App 的恢复窗口入口与实际恢复入口检查实时源码组合状态；版本 0.3.0、依赖、恢复算法、草稿结构、资源预算与测试时限不变。

## 问题与修复

openSourceRestore 和 restoreCurrentSource 此前只检查 React composing。源码 compositionstart 已进入 CodeMirror、React 状态尚未提交时，同任务点击仍可打开恢复窗口；窗口已打开后若收到迟发的源码组合开始事件，同任务确认仍可写入原文。

旧版 Chromium 的桌面打开、390×844 窄屏打开、确认三项均有效复现。前两项从没有窗口变为出现恢复窗口，源码、光标与历史深度当时未变；确认项把修改源码换成导入原文、光标回到开头、undo 从 1 变为 2、redo 从 1 变为 0，并关闭窗口。它是提前执行了本可撤销的恢复，不据此宣称所有修改已不可找回。

两个入口现在都在读取恢复快照或执行 replaceSource 前检查实时 `editor.current.view.compositionStarted`。打开入口直接拒绝；确认入口沿用既有“请先完成文字编辑或输入法输入，源码未改变”错误及窗口反馈，不替换源码、不清除 redo。组合结束不自动重放，用户可重新打开／确认，原有快照版本核对和单次撤销语义保留。

原入口见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/f2ecc6952be4c07140bbe561eba3cac56e20a6e1/src/App.tsx)，修复见 [当前 App](../src/App.tsx)，新增回归见 [恢复输入保护](../tests/browser/restoreComposition.spec.ts)。没有改写 RestoreSource、CodeEditor 或其他命令入口，也不将本次修复归为历史自然 React 警告的根因。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版反证 | Chromium 三项失败（命令 7.723 秒），均在状态不变断言观察到上述实际变化，原始日志与轨迹保留 |
| 最终构建 | TypeScript／Vite 通过（命令 0.576 秒） |
| 最终正式包专项 | 三引擎 27 次全部通过（命令 14.030 秒），每引擎 9；6 workers／fullyParallel／零重试／零跳过／零 flaky，原时限与 retain-on-failure |

正式包使用新构建、独立 4174 预览、不复用服务。restoreComposition 新三场景共 9 次，restoreSource 原六场景共 18 次，两个文件完整运行；不是完整应用回归。原场景覆盖 CRLF／无效源码、CSS 恢复与其他资源字节、未提交文字、快照过期、草稿恢复及导入原文无效时的保真恢复。

新增场景先通过实际编辑、撤销／重做及分支编辑建立 dirty 源码、undo 1／redo 1，再发出同任务 compositionstart 与已启用按钮的 click。打开场景保持源码焦点且不创建窗口；确认场景保留窗口并反馈输入未完成。核对源码、光标、选区、视图、窗口数量和历史不变，组合结束与按钮恢复可用后再次核对，不重放。随后实际执行 redo／undo、正常恢复和恢复的 undo／redo，逐步核对精确源码，包含导入原始 CRLF。新增用例同时检查目标渲染警告及页面异常。

确认场景刻意模拟窗口打开后的迟发源码事件，不聚焦或向原生 modal 后的 inert 编辑器输入；不是证明真实系统输入法会在该时点产生同样事件。窄屏场景也不是手机／平板验收。真实中文输入法、Mac／Safari 与其他人工边界继续保留，见 [项目进展](PROJECT-STATUS.md)。

本轮没有运行单元套件、完整开发／生产或独立 EPUBCheck。原用例内导出资源字节检查不等于独立规范验收；自然警告与旧轨迹合并耗时原因仍未确定。后续按 [测试方案](TESTING.md) 有界推进。

## 本机记录

原始记录为 `/private/tmp/epub-round21-{preflight,restore-before,build,restore-production}-20261030.*`，另留修复前 App、测试、最终源码身份与执行配置。新增测试在旧版及最终专项间字节一致；旧版失败不改写为通过。

忽略的 `local-evidence/restore-composition-round21-20261030/` 留存 30 个载荷文件／4,542,749 字节，复制前后与副本逐文件核对；3 个失败轨迹 ZIP 的结构及成员校验通过。清单 SHA-256 为 `dcfd974b5beb718f290658e201d907515dd03826e42ce2ae4a6b7d34ec1d2aa7`，独立读回复核另存同级 `restore-composition-round21-20261030-verification.json`。不上传书籍、日志或轨迹；同盘副本不是异地备份，复制完整不改变原结果。
