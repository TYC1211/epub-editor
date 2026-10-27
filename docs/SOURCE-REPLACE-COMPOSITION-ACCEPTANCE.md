# 源码替换窗口的即时组合输入保护

日期：2026-10-27，第七轮。按用户要求仅完成这一轮修复、验证与记录，然后收尾。执行前基线为 [c9c3074](https://github.com/TYC1211/epub-editor/commit/c9c30742692d8e007e491a685a2110955dbe5d8e)，版本保持 0.3.0。

## 问题与修复

源码替换窗口原先只检查 React 的 composing 状态。组合输入开始与命令发生在同一个任务时，状态尚未提交，仍可能提前预览替换、切换匹配、定位、改变冻结范围或关闭窗口。

本轮只修改 `SourceReplace`：compositionstart／compositionend 同步维护即时 ref，命令执行、范围切换、取消与返回在执行前额外核对。界面仍由原状态控制禁用，输入框可继续接收组合文字；原有 disabled／stale、文档版本、冻结选区及补丁检查保持。

修复前六项 Chromium 受控回归全部失败，分别确认提前进入预览、跳到第二处、定位后关闭、切成选区范围、取消关闭和模拟 dialog cancel 未被阻止。首轮准备阶段曾在撤销后点击未同步预览，六项在选区前提失败；已补齐同步等待，该批不作为产品问题的复现证据，原输出保留。

## 验证结果

| 范围 | 实际结果 |
| --- | --- |
| 修复前，确认同步前提后 | Chromium 六项全部失败，6 workers／零重试 |
| 修复后开发专项 | 六项 × 三引擎，18 次通过（12.4 秒），6 workers／fullyParallel／零重试 |
| 正式构建 | TypeScript 与 Vite 通过 |
| 正式包源码替换回归 | 整个 sourceReplace 文件共 90 次通过（26.6 秒），三引擎／6 workers／零重试／独立 4173，不复用开发包 |
| 完整单元 | 49 文件、454 项全部通过（35.47 秒），零失败／零跳过，包含实际 EPUBCheck 集成 |

新场景覆盖查找与替换两个输入框，核对被拒绝操作后查询／替换文字、匹配序号、范围开关、源码光标与 redo 保持。compositionend 后正常预览、确认单处替换、导航、定位、切换范围和关闭均恢复；下载完整源码、CRLF、emoji／实体和撤销／重做结果与预期精确一致。新用例捕获 pageerror 与 React／编辑器更新异常，最终未捕获。

生产 90 次包含原有源码替换、冻结范围、过期确认、快捷键、XHTML／CSS 修改、资源字节核对及草稿恢复。新开发 18 次与生产有重叠，不累计为新增完整覆盖。CSS 恢复选区在本专项三引擎通过，历史完整套件中的失败仍保留，未据此宣称所有并发问题已解决。

## 本机证据

- `/private/tmp/epub-replace-composition-round7-before-20261027.log`：六项准备前提失败，不是产品反证。
- `/private/tmp/epub-replace-composition-round7-before-ready-20261027.log`：同步前提成立后六项实际反证。
- `/private/tmp/epub-replace-composition-round7-fixed-20261027.log`：开发 18 次通过。
- `/private/tmp/epub-replace-composition-round7-production-20261027.log`：构建及正式包 90 次通过。
- `/private/tmp/epub-replace-composition-round7-unit-20261027.log`：完整单元结果。
- 浏览器输出保留在 `test-results/replace-composition-round7-*` 与 `test-results-production/replace-composition-round7/`；未覆盖旧失败，不提交书籍、下载或 trace。

执行文件身份：`SourceReplace.tsx` blob 为 `1a6ef7a5be81b92ff6e3e53d280b69acde6fa10f`，回归 blob 为 `871bd4544e9b2c6c8d32df3fba784d0ab32a5cbc`。本页与执行代码一同提交，前者是文件身份，不是提交 SHA。

## 验证边界与接续

本轮是受控组合事件与模拟 dialog cancel 验证，真实中文候选窗口、物理 Esc、Mac／原生 Safari 仍待人工验收。没有扩展替换内容、搜索范围、输入／资源预算、依赖或草稿格式；其他输入窗口不纳入本轮。

没有重新执行整个项目的开发／生产套件，也没有为新导出运行独立 bytes／EPUBCheck 工具或长期归档。原完整生产失败、自然 React／Firefox 波动、剪贴板和长期存储边界继续保留，见 [项目进展](PROJECT-STATUS.md)。

历史来源：[执行前组件](https://github.com/TYC1211/epub-editor/blob/c9c30742692d8e007e491a685a2110955dbe5d8e/src/components/SourceReplace.tsx)、[执行前回归](https://github.com/TYC1211/epub-editor/blob/c9c30742692d8e007e491a685a2110955dbe5d8e/tests/browser/sourceReplace.spec.ts)。本轮代码见 [组件](../src/components/SourceReplace.tsx) 与 [回归](../tests/browser/sourceReplace.spec.ts)。
