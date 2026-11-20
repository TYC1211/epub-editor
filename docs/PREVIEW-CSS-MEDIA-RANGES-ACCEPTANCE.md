# EPUB 阅读预览保留 CSS 媒体范围

2026-11-14，第九十轮。书内 `@media` 和 `@import` 的媒体查询可以使用 `<`、`<=` 和链式区间。生成预览时会把升序比较转换为等价的降序比较，保留端点的开闭语义和现有的 HTML 转义。原始 CSS 保持原样。见 [媒体查询范围语法](https://www.w3.org/TR/mediaqueries-4/#mq-range-context)。

此改动覆盖媒体查询。第九十轮的容器查询和带 `layer`、`supports` 的导入沿用当时的预览范围。第九十一轮补齐了 [单条功能声明](PREVIEW-CSS-IMPORT-SUPPORTS-ACCEPTANCE.md)。

第九十六轮将等价比较转换用于 [容器尺寸查询](PREVIEW-CSS-CONTAINER-RANGES-ACCEPTANCE.md)。

旧版 Chromium 进入打印模式后，两条范围规则均未生效。修复后，Chromium、Firefox 和 WebKit 均通过屏幕到打印再回到屏幕的计算样式检查，CRLF CSS 备份逐字一致。单元测试核对递归导入中混合开闭端点的转换，并覆盖原有 CSS 转义。构建、56 项相关单元及 66 项正式包浏览器回归通过，浏览器检查约 23 秒。实体打印与独立 EPUB 阅读器仍待人工验收。
