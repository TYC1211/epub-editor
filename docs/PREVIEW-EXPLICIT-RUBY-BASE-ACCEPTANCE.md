# 阅读预览保留显式注音底文

2026-11-23，第一百一十三轮。EPUB 与独立 XHTML 的阅读预览保留 `ruby` 内的 `rb` 元素及其底文。旧版将 `rb` 和子节点一起移除，读者只能看到注音。修复复用现有 XHTML 元素、属性与样式的过滤规则，保留底文和注音的标记结构，由浏览器排版。参见 [W3C 注音标记扩展中的 rb](https://www.w3.org/TR/html-ruby-extensions/#the-rb-element)。

以 [第一百一十二轮提交](https://github.com/TYC1211/epub-editor/commit/6d9118557db48a87e8d7671c7c3b57d8466177bc) 为基线，Chromium 样本中的「例：漢かん字じ。」在旧预览仅剩「例：かんじ。」。修复后的用例核对两种预览的底文和注音、EPUB 作者样式、点选底文后定位到完整原始段落，以及独立 XHTML 备份中的原始标记与 CRLF。用例见 [阅读预览测试](../tests/browser/previewRendering.spec.ts)。

构建与 78 项相关单元通过，覆盖 XHTML、EPUB、目录、搜索和预览桥。Chromium、Firefox、WebKit 各通过 6 项正式包浏览器测试，共 18 项。专项包含显式底文、普通注音、移动端目录和代表性的显示与隔离场景，使用 6 个并行进程，零重试与跳过，约 11.9 秒。

本轮验收适用于样本中的单层注音和底文显示。`rb` 在 WHATWG HTML 中属于旧标记，这里提供预览兼容。真实阅读器和人工验收状态见 [项目进展](PROJECT-STATUS.md)。参见 [HTML 旧标记清单](https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features)。
