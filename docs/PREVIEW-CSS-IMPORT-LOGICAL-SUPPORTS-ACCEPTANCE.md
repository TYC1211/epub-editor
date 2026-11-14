# EPUB 预览支持 CSS 导入的逻辑功能条件

2026-11-15，第九十二轮。顶层书内 `@import supports(...)` 可使用带括号的声明、`selector()`、单个 `not`，以及同一层使用统一 `and` 或 `or` 的组合。可与媒体查询同时使用。预览和项目检查使用同一套规则，只接纳已识别为顶层导入条件的结构化解析结果。浏览器判断条件是否成立，原始 CSS 保持原样。见 [CSS 条件导入](https://www.w3.org/TR/css-cascade-5/#conditional-import) 和 [CSS 选择器支持条件](https://www.w3.org/TR/css-conditional-4/#at-supports-ext)。

更复杂的嵌套分组、未知功能函数和带 `layer` 的导入仍有预览限制。非法的条件结构和无法解析的 CSS 继续报错。

第九十三轮补齐了 [分层导入](PREVIEW-CSS-IMPORT-LAYERS-ACCEPTANCE.md)。

旧版 Chromium 遇到有效的逻辑功能条件时无法生成该章预览。修复后，三个浏览器均确认 `and` 与 `selector()` 组合只在打印时生效，条件为假的 `not` 导入保持不生效，切回屏幕恢复原样。CRLF 样式表备份逐字一致。单元测试覆盖 `or`、非法运算符、无法解析的声明和非顶层导入。构建、58 项相关单元及 72 项正式包浏览器回归通过，浏览器检查约 26 秒。实体打印和独立 EPUB 阅读器仍待人工验收。
