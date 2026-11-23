# 阅读预览保留注音组

2026-11-23，第一百一十四轮。EPUB 和独立 XHTML 的预览保留 `rtc` 注音组，包括直接书写的注音文本及嵌套的 `rt`。目录和大纲用底文生成标签。正文搜索优先匹配连续底文，也能单独搜索注音并定位到同一原始段落。各引擎自行排版注音层。本轮核对文字、结构、语言属性和 EPUB 作者样式。参见 [W3C 注音标记扩展中的 rtc](https://www.w3.org/TR/html-ruby-extensions/#the-rtc-element)。

基线 Chromium 的预览只剩「例：日本。」，目录把「第二章」显示为「第二章zhāngchapter」。旧版搜索无法命中拼接后的完整底文，大纲也混入了注音。修复后新增用例核对两种预览及独立 XHTML 的 CRLF 源码备份，并验证移动端目录按底文显示且能跳转。基线为 [第一百一十三轮提交](https://github.com/TYC1211/epub-editor/commit/3f91444d4a051239fe8fda62fd4195fe0cf84209)。

构建与 83 项相关单元通过。正式包浏览器专项覆盖普通注音、显式底文、注音组、移动端目录以及代表性的显示与隔离场景。Chromium、Firefox、WebKit 各 7 项，共 21 项，6 个并行进程，零重试与跳过，约 12.4 秒。用例见 [预览测试](../tests/browser/previewRendering.spec.ts)和[导航测试](../tests/browser/navigation.spec.ts)。

本轮范围为所测注音组的文字和结构、标题标签、搜索和源码备份。真实阅读器与人工验收状态见 [项目进展](PROJECT-STATUS.md)。
