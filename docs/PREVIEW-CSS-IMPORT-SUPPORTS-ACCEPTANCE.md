# EPUB 阅读预览支持 CSS 导入的功能条件

2026-11-14，第九十一轮。书内顶层 `@import` 可用 `supports(display: grid)` 这样的单条声明检测浏览器功能，并可在后面加媒体查询。预览在原导入位置生成 `@supports`，有媒体条件时再嵌套 `@media`。浏览器在两个条件都成立时应用规则。导入继续计入现有 CSS 展开预算，源码保留原写法。见 [CSS 条件导入规则](https://www.w3.org/TR/css-cascade-5/#conditional-import)。

本轮覆盖单条声明。逻辑组合、`selector()` 和带 `layer` 的导入仍受现有预览限制。功能检测针对预览所用的浏览器。

第九十二轮补齐部分逻辑组合和 `selector()`。见 [后续验收](PREVIEW-CSS-IMPORT-LOGICAL-SUPPORTS-ACCEPTANCE.md)。

旧版 Chromium 在功能和打印条件都成立时仍漏掉导入样式。修复后，Chromium、Firefox 和 WebKit 均确认条件不成立时维持基础样式，两个条件都成立时应用导入样式，切回屏幕后恢复基础样式。CRLF 样式表备份逐字一致。构建、57 项相关单元及 69 项正式包浏览器回归通过，浏览器检查约 24 秒。实体打印和独立 EPUB 阅读器仍待人工验收。
