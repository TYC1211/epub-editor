# EPUB 阅读预览保留 CSS 导入的媒体条件

2026-11-12，第八十九轮。书内 CSS 的顶层 `@import` 带有 `print`、`screen` 或 `max-width` 等媒体查询时，预览在原导入位置生成 `@media`，交给浏览器判断是否应用。导入的书内图片仍按子样式表路径解析。链接、内嵌样式和导入共用原有预算。见 [CSS 条件导入规则](https://www.w3.org/TR/css-cascade-5/#conditional-import)。

带 `layer`、`supports` 或 `<` 比较运算符的导入条件仍会收到预览限制提示。原始导入语句保留在源码和导出中。

第九十轮补齐 `<` 和 `<=` 媒体范围。见 [媒体范围验收](PREVIEW-CSS-MEDIA-RANGES-ACCEPTANCE.md)。

旧版 Chromium 切换到打印模式后仍未应用导入样式。修复后，Chromium、Firefox 和 WebKit 均确认屏幕到打印再回到屏幕时的计算样式、后写同级规则的优先级，以及 CRLF 样式表备份保真。构建、55 项相关单元及 63 项正式包浏览器回归通过，浏览器检查约 25 秒。打印由浏览器媒体模拟覆盖，实体打印和独立 EPUB 阅读器仍待人工验收。
