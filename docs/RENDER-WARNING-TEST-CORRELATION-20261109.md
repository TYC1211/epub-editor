# 渲染警告的测试归属与 Firefox 候选复查

2026-11-09，第六十一轮。执行前提交为 [9b66e66](https://github.com/TYC1211/epub-editor/commit/9b66e66b552e5b2162cd8f741a435aafb7194f96)。

## 页面编号

浏览器专项使用 [Vite 诊断入口](RENDER-WARNING-LOCAL-PROBE-20261029.md) 时，可设置 `EPUB_RENDER_PROBE_PAGE_IDS=1`。接入 [测试助手](../tests/browser/renderWarnings.ts) 的用例把完整的诊断 `console.info` 标记写入 Playwright 的单次执行注释。重复编号在该次执行中只记一次，刷新后的新编号会另记。报告只添加页面编号，测试名称、浏览器项目和重试序号由 Playwright 提供。普通运行默认关闭编号收集。

同一诊断会话中，警告只有同时匹配唯一用例和唯一 `probe-ready` 时才归属。Vite 终端转发的普通警告不带可核对的编号，单独计数。时间接近只用于筛选历史候选。

## 定向验证

| 阶段 | 结果 |
| --- | --- |
| 旧版 Firefox 对照 | 一项通过（5.082 秒）。同一用例刷新前后有两个就绪编号，报告注释为零。 |
| Firefox 候选复查 | 14 项通过（8.095 秒），实际 6 workers，零重试。15 个不同的编号和 15 条就绪记录一一匹配，含一项刷新前后各一个。诊断 JSONL 与 Vite 终端均未捕获目标自然 React 警告。 |
| 三引擎受控记录 | 3 项通过（2.937 秒）。6 个页面编号匹配 6 条就绪记录，3 条仅写入诊断 JSONL 的人工警告正确归属，3 条缺编号归属和就绪记录的人工警告保留为未归属。重复标记、非 info 级别和无效编号均未增加注释。 |
| 关闭选项 | Firefox 一项通过（2.289 秒）。诊断端仍有两条就绪记录，测试报告无编号注释。 |
| 构建与隔离 | `npm run build` 通过（0.592 秒），正式 HTML／JS 未匹配页面编号与探针标记。 |

Firefox 范围为第十一轮日志时间重叠的 9 个编辑用例，以及第十二轮时间重叠的 2 个书籍信息、3 个书内路径复制用例。均按当前标题精确筛选。第十二轮另有 3 个 Chromium 累计 ZIP 预算时间候选，未纳入此次 Firefox 复查。自然复查中的通过用例没有轨迹附件，编号仍在报告中。原历史警告见 [第十一轮](DEVELOPMENT-ACCEPTANCE-20261028.md) 和 [第十二轮](RENDER-WARNING-DIAGNOSTICS-20261029.md)。

## 边界

受控检查通过开发连接直接发送诊断记录，用于验证归属。历史的 App／ReadingPreview、App／BookInfo 两条自然警告仍缺调用栈与确定触发步骤。编号依赖浏览器控制台标记及同会话就绪记录，缺任何一端就保留为待核对。历史全量轨迹超时仍见 [项目进展](PROJECT-STATUS.md)。

配置、报告、JSONL、验证脚本和源码身份保存在忽略的 `local-evidence/render-warning-correlation-round61-20261109/`。归档回读核对了 48 个文件共 311,181 字节，清单 SHA-256 为 `4cb8cda1da69882dfae0a2bf1afad51bf080a1c740b2cfe2a28389fb92fd24ad`。
