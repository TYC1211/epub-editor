# EPUB 预览保留 CSS 命名空间 URI

2026-11-20，第九十七轮。预览保留 `@namespace book url("http://www.w3.org/1999/xhtml")` 中的命名空间标识，使 `book|p` 等选择器匹配 XHTML 元素。基础检查也按命名空间声明处理该值。图片、字体等实际资源 URL 继续执行书内路径转换与外部资源拦截。见 [CSS 命名空间声明](https://www.w3.org/TR/css-namespaces-3/#declaration)。

旧版单元测试确认命名空间被改成 `about:blank`，Chromium 实测对应段落没有应用书内颜色。回归同时核对 URL 与字符串两种声明下的计算样式、书内背景图转换、命名空间请求为空，以及完整 XHTML 和 CSS 的 CRLF 备份。核心测试另核对外部图片仍被拦截，检查结果保留实际外部资源提示。

本轮覆盖单张样式表的命名空间 URI 保真。跨导入样式表的作用域隔离在本轮时点仍待完善，后续已由 [第九十八轮](PREVIEW-CSS-IMPORT-NAMESPACE-SCOPE-ACCEPTANCE.md) 补齐。独立 EPUB 阅读器仍待人工验收。

使用工作区已安装依赖，构建、62 项相关单元及 Chromium、Firefox、WebKit 共 84 项正式包定向回归通过，浏览器检查约 27 秒，包含原有共用 CSS 加载预算检查。
