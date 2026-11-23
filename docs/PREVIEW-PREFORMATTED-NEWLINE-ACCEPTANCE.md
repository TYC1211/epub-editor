# 阅读预览保留代码块的开头空行

2026-11-23，第一百一十二轮。EPUB 和独立 XHTML 的阅读预览保留 `pre` 内的前导换行。浏览器解析 HTML 时会忽略紧跟 `pre` 开标签的首个换行。预览先构建 HTML 文档，再在阅读框中装载，两次解析都可能丢掉换行。现在派生的 `pre` 在正文前有一个空注释，使两次解析都保留字符。源码和备份仍使用原始 XHTML。参见 [HTML 正文解析规则](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody)。

以 [第一百一十一轮提交](https://github.com/TYC1211/epub-editor/commit/1faf2eea117db589e523cc7b7de18e548c728606) 为基线，Chromium 实测普通代码块丢了一个开头换行，含两个开头换行的 CDATA 代码块丢了两个，书内注释后以字符引用写入的开头换行也丢失。修复后的用例精确比较两种预览的文本，包含这些情况以及子元素先出现和无前导换行的对照。独立 XHTML 的备份保留原始 CRLF 和标记。新增用例见 [预览显示测试](../tests/browser/previewRendering.spec.ts)。

构建通过，5 个相关单元测试文件共 70 项通过。正式包浏览器专项检查预格式化文本、CDATA 导航、普通与独立 XHTML 显示、预览帧装载和资源隔离。Chromium、Firefox、WebKit 各 7 项，共 21 项，6 个并行进程，零重试与跳过，用时约 17.2 秒。

本轮核对范围为所测 `pre` 的开头换行及相关空白、独立 XHTML 备份和上述专项。真实阅读器与人工验收状态见 [项目进展](PROJECT-STATUS.md)。
