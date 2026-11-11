# EPUB 预览遵循样式表媒体条件

2026-11-11，第七十七轮。EPUB 阅读预览按源码顺序放置经过净化的书内链接样式与内嵌样式，并保留各自的 `media`。浏览器根据当前环境决定规则是否生效。见 [HTML 链接媒体条件](https://html.spec.whatwg.org/multipage/semantics.html#processing-the-media-attribute) 和 [HTML 样式媒体条件](https://html.spec.whatwg.org/multipage/semantics.html#attr-style-media)。

旧版 Chromium 中，打印规则覆盖了屏幕上的三段文字。修复后，Chromium、Firefox 和 WebKit 均验证屏幕到打印再回到屏幕时的计算样式、同优先级规则的源码顺序，以及完整 CRLF 章节备份。构建、47 项相关单元测试及 63 项正式包浏览器检查通过，浏览器检查约 35 秒，包括样式表的共同资源限制。打印由浏览器媒体模拟覆盖，实体打印与真实 EPUB 阅读器留待人工验收。
