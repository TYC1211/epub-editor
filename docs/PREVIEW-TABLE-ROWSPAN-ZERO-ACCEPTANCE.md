# EPUB 预览保留跨到行组末尾的单元格

2026-11-12，第八十六轮。阅读预览保留表头和数据单元格的 `rowspan="0"`，由浏览器将单元格延伸到当前行组末尾。下一个行组独立布局。预览对正数跨行和跨列的支持范围为 1 至 999。见 [HTML 单元格跨度规则](https://html.spec.whatwg.org/multipage/tables.html#attributes-common-to-td-and-th-elements)。

旧版 Chromium 将第一组的第二条记录放在首列。修复后，Chromium、Firefox 和 WebKit 均实测两条记录在同一列，跨行单元格延伸到第一组底部，下一组从首列开始。CRLF 源码备份逐字一致。构建、47 项相关单元及 51 项正式包浏览器回归通过，浏览器检查约 20 秒。独立 EPUB 阅读器中的复杂表格仍待人工验收。
