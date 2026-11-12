# EPUB 阅读预览保留表尾

2026-11-12，第八十一轮。阅读预览保留 XHTML 的 `<tfoot>`，合计和说明随表格显示。表尾复用已有的行、单元格与跨列处理，由浏览器呈现原生表格结构。见 [HTML 表尾规范](https://html.spec.whatwg.org/multipage/tables.html#the-tfoot-element)。

旧版 Chromium 显示表题和明细时丢失了合计行。修复后，Chromium、Firefox 和 WebKit 均确认合计可见、行按表头到表尾的顺序排列、合计单元格跨两列，以及 CRLF 源码备份逐字一致。构建、47 项相关单元测试及 36 项正式包浏览器检查通过，浏览器检查约 17 秒。真实 EPUB 阅读器的复杂表格仍待人工验收。
