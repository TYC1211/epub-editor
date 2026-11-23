# 目录和章节大纲保留标题中的断行分隔

2026-11-24，第一百一十五轮。目录和章节大纲生成单行标签时，将 XHTML `br` 转成可折叠的空格。相邻换行合并成一个分隔空格，首尾空格由既有规则去除。注音文本仍按底文规则处理，`wbr` 继续表示可选换行。参见 [HTML 的 br 元素](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-br-element)和 [EPUB 导航文档](https://www.w3.org/TR/epub-33/#sec-nav-def)。

旧版 Chromium 的目录按钮显示「Chapter TwoThe Arrival」，大纲单元测试也复现了同一问题。修复后目录按钮显示「Chapter Two The Arrival」，点击后打开目标章。阅读区仍按原始标记分两行，大纲按钮选择完整标题源码，备份保留原标题的 `<br />`。单元用例还核对了相邻与尾部换行、可选断点、注音内的换行及外命名空间。基线为 [第一百一十四轮提交](https://github.com/TYC1211/epub-editor/commit/63af97ebd80eb90e5a5d73bcab01e08d96c13837)。

构建与 84 项相关单元通过。正式包专项覆盖书内导航 11 项、章节大纲 3 项、搜索导航 9 项。Chromium、Firefox、WebKit 各 23 项，共 69 项，6 个并行进程，零重试与跳过，用时约 33.1 秒。用例见 [导航测试](../tests/browser/navigation.spec.ts)。

转换仅用于目录和大纲标签中的显式换行。正文搜索继续按 XML 文本匹配。真实阅读器及人工验收状态见 [项目进展](PROJECT-STATUS.md)。
