# EPUB 阅读预览应用默认样式集

2026-11-12，第八十八轮。阅读预览应用无标题的常驻样式，以及标题与首选样式集完全一致的样式，包括同名备用链接。章节 `head` 中最后一条非空 `default-style` 声明指定首选集。省略声明时，源码中第一个符合条件的具名内嵌样式或非备用书内样式链接决定首选集。见 [CSSOM 样式集规则](https://drafts.csswg.org/cssom/#css-style-sheet-sets) 和 [HTML 默认样式指令](https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-default-style)。

禁用链接和缺少标题的备用链接不会参与选择。只有选中的样式才展开 CSS 并计入预览预算，按源码顺序应用，媒体条件继续由浏览器判断。预览通过样式集名称读取 `default-style`，生成页面只包含已有的受控元数据和净化后的 CSS。

旧版 Chromium 将夜间样式叠加到了默认主题。修复后，Chromium、Firefox 和 WebKit 均确认默认日间集、同名备用样式、显式指定夜间集、空声明和标题大小写的计算样式符合预期。两次导入的 CRLF 章节备份逐字一致。构建、47 项相关单元及 60 项正式包浏览器回归通过，包含 64 次共用样式加载预算，浏览器检查约 22 秒。验收覆盖静态预览的首选集，独立 EPUB 阅读器仍待人工验收。
