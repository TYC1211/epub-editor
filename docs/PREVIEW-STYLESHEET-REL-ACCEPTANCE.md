# EPUB 预览识别样式表链接的大小写

2026-11-11，第七十六轮。EPUB 预览和基础检查按 HTML 的链接关系规则识别 `stylesheet`，包括 `StyleSheet` 等大小写写法。见 [HTML 链接类型规则](https://html.spec.whatwg.org/multipage/links.html#linkTypes)。

旧版 Chromium 复现书内样式表漏加载。修复后样本的本地样式、`@import` 字号和书内图片正常显示，混合大小写的外部样式表关系也会触发已有的检查提示。构建、41 项相关单元测试及三引擎 51 项定向回归通过，浏览器专项约 22 秒。
