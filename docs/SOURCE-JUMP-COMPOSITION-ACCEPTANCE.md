# 源码跳转窗口的即时组合输入保护

日期：2026-10-27，第八轮。按用户一次一轮的安排，完成本轮验证与记录后收尾。执行前基线为 [d6f2199](https://github.com/TYC1211/epub-editor/commit/d6f2199f0f0538a24120775eae30a2cf005ece6b)，版本保持 0.3.0。

## 问题与修复

“跳转行”窗口原来只依赖稍后提交的 React composing 状态。compositionstart 与命令在同一个任务发生时，可能提前提交行列、取消窗口，或对尚未结束的输入显示校验错误；缺少 isComposing 标记的 Enter 也没有被阻止。

修复前六项 Chromium 回归全部失败，确认程序提交、提交按钮、Enter、取消按钮、模拟 dialog cancel 和非法目标提前校验这六条路径。各用例先确认实际导入文件与撤销后的同步状态，再制造组合事件，不依赖导入前的“已同步”提示。

本轮只修改 `GoToSource`：组合起止事件同步更新即时 ref，表单提交、Enter 默认行为、取消按钮和 dialog cancel 在执行前额外检查。界面继续使用原状态控制按钮，输入框仍可继续输入；行列、UTF-16／代理对、文件与编辑器身份校验保持。

## 验证结果

| 范围 | 实际结果 |
| --- | --- |
| 修复前受控回归 | Chromium 六项全部失败，6 workers／零重试 |
| 修复后开发专项 | 六项 × 三引擎，18 次通过（13.1 秒），6 workers／fullyParallel／零重试 |
| 正式构建 | TypeScript 与 Vite 通过 |
| 正式包相关回归 | sourcePosition 与 shortcuts 两文件共 39 次通过（15.5 秒），三引擎／6 workers／零重试／独立 4173，不复用开发包 |
| 完整单元 | 49 文件、454 项全部通过（36.76 秒），零失败／零跳过，包含实际 EPUBCheck 集成 |

新场景核对暂停期间目标输入、源码光标、选区统计及 undo／redo 不变，且不提前弹出错误。结束输入后正常跳转和取消恢复；非法列仍被 Unicode 字符内部校验拒绝，修正后可跳转。随后执行原有重做／撤销，并下载完整源码精确核对原 CRLF、emoji 和正文，确认定位没有破坏历史。新场景捕获 pageerror 与 React／编辑器更新异常，最终未捕获。

原有生产回归还覆盖无效 XML、超范围与代理对目标拒绝、长文档居中、CSS 光标草稿恢复、焦点以及搜索／保存快捷键。开发 18 次与生产范围重叠，不累计为新增完整覆盖。

## 本机证据

- `/private/tmp/epub-jump-composition-round8-before-20261027.log`：六项修复前失败。
- `/private/tmp/epub-jump-composition-round8-fixed-20261027.log`：开发 18 次通过。
- `/private/tmp/epub-jump-composition-round8-production-20261027.log`：构建及正式包 39 次通过。
- `/private/tmp/epub-jump-composition-round8-unit-20261027.log`：完整单元结果。
- 输出在 `test-results/jump-composition-round8-*` 和 `test-results-production/jump-composition-round8/`，旧失败不覆盖；下载、trace 与原书不提交。

执行文件身份：`GoToSource.tsx` blob `bb3d899157eb49750362feccfcd6a0041e0c8aa4`，回归 blob `b0078eebebd99289b79862024ed6d19785cd7d80`。文件身份不等于提交 SHA；本页与本轮代码一同提交。

## 验证边界

组合事件、缺少 IME 标记的键盘事件、requestSubmit 与 dialog cancel 均为受控模拟，不能替代真实中文候选窗口、物理 Enter／Esc 或原生 Safari 人工验收。输入结束后的正常按键与按钮操作另有浏览器验证。

本轮没有运行整个项目开发／生产套件，未重做完整导出集合的独立 bytes／EPUBCheck 检查或长期证据归档。原完整生产失败、自然 React／Firefox 波动、系统剪贴板及长期存储边界继续保留，见 [项目进展](PROJECT-STATUS.md)。

历史来源：[执行前组件](https://github.com/TYC1211/epub-editor/blob/d6f2199f0f0538a24120775eae30a2cf005ece6b/src/components/GoToSource.tsx)、[执行前回归](https://github.com/TYC1211/epub-editor/blob/d6f2199f0f0538a24120775eae30a2cf005ece6b/tests/browser/sourcePosition.spec.ts)。本轮代码见 [组件](../src/components/GoToSource.tsx) 与 [回归](../tests/browser/sourcePosition.spec.ts)。
