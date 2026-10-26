# 预览初始化视口与 Mac 定位回归

日期：2026-10-26。基于 `a3752dd`，用户已明确授权恢复开发；本轮版本仍为 `0.3.0`。以下为 Mac arm64 / Node.js 22.23.4 的本轮结果，不与 2026-10-06 的完整交付累计。

## 问题与局部修复

- 首轮原有草稿、阅读位置、预览桥三引擎共 105 次运行，103 通过、2 失败：Firefox 在前文增长后回到 0；Mac WebKit 在定位已成功、光标与 redo 正确后，失败于“鼠标点击的按钮应获得焦点”的平台假设。未观察到该轮 React 渲染期更新警告，但不能认定所有历史警告已解释。
- 临时六并发 Firefox 诊断中 4 次位置恢复失败、2 次通过。失败时已认证的旧位置快照为 2326，新文档 init 收到同一值，却首次报告 0 / 无锚点。父 iframe 布局确认后的六并发诊断全部通过；这些诊断只支持当前布局时序路径，不代替正式回归或证明历史所有归零同源。
- 产品修改仅在 `ReadingPreview.initialize()` 发送既有 init 前读取父 iframe 的 `getBoundingClientRect()`，先确定嵌入视口布局。没有增加重试、等待时限、子页 DOM 访问或消息权限，没有改变选区、源码、草稿或导出。
- 新受控回归模拟“新视口尚未形成时恢复位置被钳制为 0”。原产品实现下三个引擎均失败；加入布局确认后纳入正式回归。模拟代码只存在于测试，不进入消息桥或产品。
- 独立原生 WebKit 按钮检查确认鼠标点击后焦点可为 body。先补 `focus()` 再鼠标点击的测试候选仍失败，开发回归为 143 通过、1 失败，记录保留。最终保留重复鼠标点击，捕获 React 处理前的原生焦点并验证异步定位不改变它；另增加聚焦按钮后 Enter 激活并明确断言按钮仍聚焦。原光标、redo、文字与定位断言保留。

## 本轮验证

| 范围 | 实际结果 |
| --- | --- |
| 生产构建 | TypeScript 与 Vite 通过 |
| 完整单元测试 | 448 通过、3 跳过；缺少 EPUBCheck JAR 的 3 项集成未运行，不称 451 全通过 |
| 最终开发三引擎受影响回归 | 144 次通过，6 workers / fullyParallel / 零重试；非完整开发套件 |
| 最终生产三引擎受影响回归 | 177 次通过（1.1 分钟），6 workers / fullyParallel / 零重试；非完整生产套件 |

开发范围为 `drafts`、`readingPosition`、`previewBridge`、`previewFrameGeneration`、`previewParsingLifecycle`、`draftPanelLifecycle` 六个 spec。生产范围在此基础上增加 `previewBodyBatch`、`previewFrameNavigation`、`previewRendering`、`chapterLimits`，包含百万字符章节、完整正文、图片资源、认证快照、源文备份与导出范围核对。生产每次新构建，使用配置原 4173 独立服务、不复用开发包。

所有浏览器运行均保留 6 workers / fullyParallel / 零重试及原 5 秒、慢用例 90 秒、2px 等既有条件；仅修正原生焦点的测试前提，并新增键盘断言。144 与生产范围重叠，不能累计为不同用例或完整三引擎套件。

本机证据：

- `/private/tmp/epub-resume-baseline-20261026.log` 与 `test-results/resume-baseline/`：原 103 / 2 及 trace。
- `/private/tmp/epub-position-diagnostic-20261026.log`、`epub-position-diagnostic-parallel-20261026.log`、`epub-position-parent-layout-20261026.log`：单独、并发及布局候选时序；不累计为正式通过数。
- `/private/tmp/epub-viewport-before-20261026.log` 与 `test-results/resume-viewport-before/`：受控回归的三个修复前失败。
- `/private/tmp/epub-resume-development-final-20261026.log` 与 `test-results/resume-development-final/`：焦点候选 143 / 1，未覆盖原 103 / 2。
- `/private/tmp/epub-resume-unit-final-20261026.log`、`epub-resume-development-verified-20261026.log`、`epub-resume-production-final-20261026.log`：本轮最终检查。
- 最终浏览器输出分别在 `test-results/resume-development-verified/` 和 `test-results-production/resume-viewport/`，生成文件与 trace 继续忽略，不提交到 Git。

这些位置为本机临时证据，未独立复制到长期归档，也未推送 GitHub；不能称为原交付同等级的完整归档与 Private 交付。

## 未验收边界

- 本轮没有重新执行完整 861 次历史生产套件、Python 32 自测、独立 EPUBCheck 5.4.0 或历史 120 份 EPUB / 15 份 XHTML 字节工具；不借历史结果替代本轮结果。
- 未完成真实中文输入法、真实 Safari 人工操作、系统剪贴板权限、Calibre / Apple Books、真实存储配额与回收、低配内存及长期阅读验收。
- React 自然警告及其他 Firefox 初始化偏移仍需复现、区分原因；书内字体 / 图片异步重排仍可能改变位置，不承诺任意内容精确像素或固定响应时限。
- 安全预算、非同源 sandbox、nonce / 来源窗口 / 加载身份认证、有限 metadata 回退及“源码为保存依据”的契约保持。

人工步骤见 [EPUB](../tests/MANUAL-EPUB.md) 与 [XHTML](../tests/MANUAL-XHTML.md)，均未因自动回归通过而标为完成。
