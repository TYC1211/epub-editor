# EPUB 预览保留表格列设置

2026-11-12，第八十三轮。阅读预览保留 XHTML 的 `<colgroup>`、`<col>` 及其 `span`。样式表和行内 CSS 可继续作用于这些元素，列宽由浏览器的原生表格布局计算。见 [HTML 列组与列](https://html.spec.whatwg.org/multipage/tables.html#the-colgroup-element) 和 [CSS 固定表格布局](https://www.w3.org/TR/CSS22/tables.html#fixed-table-layout)。

旧版 Chromium 将四列都显示为 60 像素。修复后，Chromium、Firefox 和 WebKit 均测得 80、80、40、40 像素，验证了两种元素的原生跨度、固定表格布局的 CSS 列宽，以及 CRLF 源码备份逐字一致。构建、47 项相关单元及 42 项正式包浏览器回归通过，浏览器检查约 20 秒。真实阅读器中的复杂表格留待人工验收。
