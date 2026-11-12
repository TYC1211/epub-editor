# EPUB 预览遵守禁用样式表设置

2026-11-12，第八十七轮。阅读预览在处理书内样式表链接前检查布尔属性 `disabled`。禁用的链接不会加载样式或展开其 `@import`。从源码移除 `disabled` 后，下一次预览同步会按普通样式表规则加载。见 [HTML 样式表链接的 disabled 属性](https://html.spec.whatwg.org/multipage/semantics.html#attr-link-disabled)。

旧版 Chromium 误用禁用表里的颜色和字号。修复后，Chromium、Firefox 和 WebKit 均确认禁用时沿用基础样式，源码移除属性后新样式生效，编辑前后下载的源码各自逐字一致。构建、47 项相关单元及 57 项正式包浏览器回归通过，包含书内链接与内嵌样式共用的 64 次加载预算。浏览器检查约 21 秒。按标题选择备用样式集仍待实现，独立 EPUB 阅读器仍待人工验收。见 [CSSOM 样式集规则](https://drafts.csswg.org/cssom/#css-style-sheet-sets)。
