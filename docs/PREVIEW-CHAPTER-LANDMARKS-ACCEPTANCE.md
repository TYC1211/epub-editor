# 阅读预览保留章首和章末结构

2026-11-12，第八十轮。阅读预览保留 XHTML 的 `<header>`、`<hgroup>` 和 `<footer>`，让章标题、副标题和章末说明完整显示。书内链接继续通过原有章节与锚点定位打开标题。见 [HTML 章节结构](https://html.spec.whatwg.org/multipage/sections.html#the-hgroup-element)。

旧版 Chromium 切到目标章后找不到章首标题。修复后，Chromium、Firefox 和 WebKit 均通过书内链接跳转，确认第二章标题被选中且进入视口、副标题与页脚可见、CRLF 源码备份逐字一致。构建、47 项相关单元及 60 项正式包浏览器检查通过，浏览器检查约 25 秒。真实 EPUB 阅读器和系统读屏仍待人工验收。
