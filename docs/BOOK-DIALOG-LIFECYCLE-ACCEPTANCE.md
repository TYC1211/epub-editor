# 书籍弹窗迟发关闭保护

日期：2026-10-27。执行时 HEAD 为 `a3752dd`，本轮在 2026-10-26 的本地视口修复上继续开发，版本仍 `0.3.0`。代码现已包含于 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4) 并推送；本轮结果不与首轮或历史完整套件累计，临时测试证据仍仅留本机。

## 问题与修改

`BookInfo` 和 `ContentsDialog` 保持挂载，并用 open 状态控制原生 dialog。原先无条件处理 close，浏览器先前排队的 close 事件到达时会把已经重新打开的窗口再次关闭；父组件主动关闭也会产生多余通知。

本轮沿用现有 `DraftPanel` 的条件：只有应用 open 仍为 true 且 `event.currentTarget.open` 为 false 时通知父组件。已重新打开的窗口忽略旧事件，父组件主动关闭不再重复通知。Esc、关闭按钮及真正的原生关闭继续正常工作。

不改变元数据读取、导航目标、源码、选区、撤销历史、草稿字段、导出或安全预算，不引入通用弹窗重构。

## 验证与保留失败

| 范围 | 本轮实际结果 |
| --- | --- |
| 修复前新增回归 | 6 失败／6 通过（14.2 秒）；两个弹窗的旧 close 用例在三引擎均失败，正常关闭用例通过 |
| 生产构建 | TypeScript / Vite 通过 |
| 完整单元测试 | 448 通过、3 因缺少 EPUBCheck JAR 跳过（33.84 秒），不称 451 全通过 |
| 最终开发三引擎受影响回归 | 69 次通过（35.4 秒），6 workers / fullyParallel / 零重试 |
| 最终生产三引擎受影响回归 | 69 次通过（27.3 秒），新构建、独立 4173 不复用、6 workers / fullyParallel / 零重试 |
| 独立 Python ZIP 核对 | 开发与生产各 6 组完整原输入／未修改导出，路径清单、CRC 与全部 9 条目 bytes 一致；共 108 次条目比较 |

浏览器范围为 `bookDialogLifecycle`、`bookInfo`、`navigation`、`draftPanelLifecycle`、`bookPathCopy`、`previewParsingLifecycle` 六个 spec；不是完整开发或生产套件，开发／生产存在用例重叠，不能累计为不同用例。

新回归通过原生 `close()` 后同任务 `showModal()` 触发真实排队事件，等待两帧后仍要求弹窗可见。关闭后核对完整 XHTML 源码、光标及 redo 分支；导出未修改 EPUB，逐条核对所有资源，然后执行 redo 并检查目标文字。另检查真正的原生关闭、Esc、重复关闭按钮与再次打开，并捕获页面异常、React 渲染期更新及 CodeMirror listener 错误。

修复前失败发生在弹窗可见性断言，后续源码／redo 未执行；完整导出与资源断言在最终回归中新增并实际执行。不更改原断言时限或使用重试掩盖失败。

开发、生产各 6 组均来自同一合成夹具的重复生成，不是新增真实书籍，也没有运行 EPUBCheck。独立核对使用 Python zipfile，不借前批 120 EPUB 或原 32 项 Python 自测作为本轮结果。

## 本机证据与执行文件

- `/private/tmp/epub-book-dialog-before-20261026.log`、`test-results/book-dialog-before/`：跨日开始的首轮 6 失败／6 通过与 trace，原文件名保留。
- `/private/tmp/epub-book-dialog-unit-20261027.log`、`epub-book-dialog-development-20261027.log`、`epub-book-dialog-production-20261027.log`：最终检查记录。
- `test-results/book-dialog-development/`、`test-results-production/book-dialog/`：本轮输出，包含实际上传的 `dialog-input.epub` 和实际下载的 `dialog-unchanged.epub`。
- `/private/tmp/epub-book-dialog-bytes-20261027.json`：独立条目比较结果。

执行文件 Git blob 身份：

| 文件 | Blob SHA |
| --- | --- |
| `src/components/BookInfo.tsx` | `2e3b037e7e0a448519822bc6a975a6ae354fe32c` |
| `src/components/BookContents.tsx` | `8744934f74532060d95908f6763075fc4b706fa5` |
| `tests/browser/bookDialogLifecycle.spec.ts` | `492f9ef6ea50b90fe3d63bcbabba6ecb08662898` |

输出、下载和 trace 继续被 Git 忽略，证据尚未独立复制到长期归档，不称原交付同等级的完整归档或 Private 交付。

## 未验收边界

当前覆盖受控迟发 close 路径，不认定所有自然 React 警告、Firefox 恢复波动或其他弹窗问题都已解决。真实中文输入法、真实 Safari、系统剪贴板权限、Calibre / Apple Books、配额回收、低配及长期阅读仍需人工验收；[人工清单](../tests/MANUAL-EPUB.md) 不因自动化通过而标为完成。
