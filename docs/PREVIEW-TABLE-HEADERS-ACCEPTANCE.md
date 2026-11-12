# EPUB 阅读预览保留表头关联

2026-11-12，第八十五轮。预览保留表头单元格的 `scope` 和 `abbr`，以及表头和数据单元格的 `headers`。浏览器可用这些原生属性识别表头范围、简写和显式关联，表头 ID 沿用已有的复制规则。见 [HTML 表头单元格](https://html.spec.whatwg.org/multipage/tables.html#the-th-element) 和 [单元格共同属性](https://html.spec.whatwg.org/multipage/tables.html#attributes-common-to-td-and-th-elements)。

旧版 Chromium 显示表头文字时丢失了 `scope`。修复后，Chromium、Firefox 和 WebKit 均确认表头范围和简写、同表表头 ID 引用、显式空关联及 CRLF 源码备份保真。构建、47 项相关单元及 48 项正式包浏览器回归通过，浏览器检查约 20 秒。系统读屏的实际报读和独立 EPUB 阅读器仍待人工验收。
