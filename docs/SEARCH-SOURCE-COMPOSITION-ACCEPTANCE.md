# 源码组合输入期间的搜索定位保护

日期：2026-10-30，第二十轮。执行前提交为 [cdcabeb](https://github.com/TYC1211/epub-editor/commit/cdcabeb91f089ccc5ffd2738b47145a5660fbab4)。本轮只补齐 App 的搜索定位入口检查，版本 0.3.0、依赖、搜索扫描算法、结果上限、源码补丁、草稿结构与测试预算不变。

## 问题与修复

第十九轮的 switchFile 已拒绝实时源码组合输入期间的书内切换，但上层 locateSearchHit 仍只检查 React composing。compositionstart 与搜索按钮 click 同任务到达时，它仍可返回 true、更新结果编号与搜索目标；同文件的定位副作用会直接移动源码选区。共享文件保护不能代替这个上层检查。

旧版 Chromium 的桌面和 390×844 窄屏结果点击两项均有效复现：结果编号从 0 / 2 变为 1 / 2，光标从第 5 行第 190 列移到第 68 列，单光标变为 31 UTF-16 的选区；桌面还记录到视图状态从 show-reading 变为 show-code。文件、编辑器实例、源码和 redo 深度没有改变，不能据此宣称历史或正文已丢失。此轮没有逐项取得旧版下一／上一结果的反证。

locateSearchHit 现在先检查实时 `editor.current?.view.compositionStarted` 并返回 false，再进行过期检查、切文件或设置搜索目标。SearchPanel 沿用原有的接受返回值：拒绝时不更新活动结果，组合结束不自动重放。搜索框自身的组合输入保护、真实点击与 Enter 导航仍沿用原实现，未修改 SearchPanel 或搜索算法。

原入口见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/cdcabeb91f089ccc5ffd2738b47145a5660fbab4/src/App.tsx)，修复见 [当前 App](../src/App.tsx)，新回归见 [源码输入与搜索定位](../tests/browser/searchSourceComposition.spec.ts)。该问题不作为历史自然 React 警告或 Firefox 恢复波动的根因解释。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版反证 | Chromium 桌面及窄屏结果点击 2 次失败（命令 7.992 秒），原始日志与轨迹保留；是预期不变断言失败，不是测试启动失败 |
| 最终构建 | TypeScript／Vite 通过（命令 0.583 秒） |
| 最终正式包专项 | 三引擎 39 次全部通过（命令 22.247 秒），每引擎 13；6 workers／fullyParallel／零重试／零跳过／零 flaky，原时限与 retain-on-failure |

正式包使用新构建、独立 4174 预览，不复用已有服务。范围为 searchSourceComposition 新四场景 12 次、searchNavigation 原八场景 24 次、searchResultVisibility 原一场景 3 次，三个文件完整运行；不是整个搜索套件或完整应用回归。新场景为同文件结果点击、下一结果跨章、上一结果跨章及窄屏同文件点击。

新场景先建立真实 redo 分支，恢复原文并将源码聚焦为单光标，再在同一任务内发出 compositionstart 与已启用搜索按钮的 click。核对文件、编辑器实例、源码、光标、选区、阅读高亮、视图、查询、结果编号／活动结果及 undo／redo 不变；组合结束、按钮恢复可用后再次核对，不自动接受旧动作。随后实际点击正常定位，跨章后返回原文件，逐次备份核对原文／重做改文／撤销原文的精确文本。新增用例同时检查目标渲染警告与页面异常。

本轮没有运行单元套件、完整开发／生产回归或独立 EPUBCheck。事件级组合输入与窄屏布局检查不替代真实中文输入法、移动设备或 Mac／Safari；其他导航入口仍按各自范围验收。自然渲染警告与旧轨迹合并耗时原因仍待定位，人工待办见 [项目进展](PROJECT-STATUS.md)。

## 本机记录

原始输出为 `/private/tmp/epub-round20-{preflight,search-before,build,search-production}-20261030.*`，另留修复前 App／测试、最终源码身份和执行配置。旧版测试与最终测试仅多出组合结束后等待按钮可用的断言；旧版失败发生在它之前，失败结果不改写为通过。

副本位于忽略的 `local-evidence/search-source-round20-20261030/`：29 个载荷文件／4,076,304 字节，复制前后与副本逐文件核对；2 个失败轨迹 ZIP 的结构与成员校验通过。清单 SHA-256 为 `d379c0961239ebe2b681c103bcb26639ad4e9ee573bad4fbd8d765a11a2534d0`，独立读回复核另存同级 `search-source-round20-20261030-verification.json`。不上传书籍、日志或轨迹；同盘副本不是异地备份，复制完整不代表通过完整验收。

后续按 [测试方案](TESTING.md) 继续有界推进，保留此前失败与所有人工验证边界。
