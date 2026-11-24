# 章节大纲使用图像标题的替代文字

2026-11-24，第一百一十六轮。章节大纲优先使用标题正文。如果正文为空，大纲会按顺序拼接 XHTML 图片的非空 `alt`，并按既有规则折叠空白。没有可用文字的标题显示为「空标题」。目录共用图片标签提取规则，仍可回退到图片或目录项的 `title`。参见 [HTML 图像替代文字规则](https://html.spec.whatwg.org/multipage/images.html#alt)。

旧版 Chromium 将带替代文字的图片标题显示为「H2 空标题」。修复后的 EPUB 用例按「H2 图版 & 导读」定位，核对标题高亮、预览中的图片元素和完整源码选区。独立 XHTML 用例核对大纲文字、源码选区和原始 CRLF 备份。单元用例覆盖多张图片的顺序、实体解码、正文优先、空 `alt` 及外命名空间。基线为 [第一百一十五轮提交](https://github.com/TYC1211/epub-editor/commit/fe99de98e3cfbabf08cc89d69c50c08ad68f4365)。

构建与 85 项相关单元通过。Chromium、Firefox、WebKit 各通过 4 项大纲测试和 11 项导航测试，共 45 项，6 个并行进程，零重试与跳过，用时约 19.8 秒。用例见 [大纲测试](../tests/browser/outline.spec.ts)。

验收范围为大纲标签、定位和源码备份。真实阅读器与人工验收状态见 [项目进展](PROJECT-STATUS.md)。
