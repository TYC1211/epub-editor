# EPUB CSS 小于号转义保真

2026-11-20，第一百零一轮。修复 `.chapter\<wide` 在预览中变成 `.chapter\\3c wide`、不再匹配类名 `chapter<wide` 的问题。原先逐字替换小于号时又添加一条反斜杠，改变了 CSS 转义含义。现在复用已有转义，兼顾选择器／函数名、真实反斜杠和 HTML 文本边界。见 [CSS 转义说明](https://www.w3.org/TR/css-syntax-3/#escaping) 和 [HTML RAWTEXT 解析](https://html.spec.whatwg.org/multipage/parsing.html#rawtext-less-than-sign-state)。

基线为 [第一百轮提交](https://github.com/TYC1211/epub-editor/commit/124bbf8e2847f3dacc20888e5a68e4c9e208ee80)。旧核心用例确认 class／id／函数名解码后改变。首次浏览器样本的内嵌 CSS 没有按 XHTML 转义小于号，未进入有效预览；修正样本后，旧正式包 Chromium 确认正文颜色未应用，不能将前次准备失败当作样式反证。

| 验证范围 | 最终结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；7 个文件共 73 项通过，新增两项覆盖名称解码、幂等、原始导出字节、字符串斜杠奇偶、关闭 style／script 的文本及十万条反斜杠输入 |
| 正式包浏览器定向回归 | Chromium、Firefox、WebKit 各 40 项，共 120 项通过；6 workers、零重试、零跳过，37.2 秒 |
| 新增显示场景 | 每引擎一项，分别验证普通和命名空间隔离导入，核对主表 class／id、内嵌样式、子表及伪元素字符串的实际计算样式 |
| 内容与隔离 | 仅保留受信任消息桥脚本；完整 XHTML、主／子 CSS 的 CRLF 备份逐字一致，预览不增加源码修改；核心导出保留全部原始解压字节 |

实现只调整 [CSS 最终序列化](../src/core/resources.ts)。在每个字面小于号前数连续反斜杠，奇数时复用已有反斜杠，偶数时新增一条，再输出 `3c `；相邻前缀不重叠，避免长斜杠串引起重复回溯。输出仍不包含字面小于号，重复解析后选择器和函数名的解码值保持。核心测试见 [转义边界](../tests/cssEscapes.test.ts)，浏览器测试见 [预览显示](../tests/browser/previewRendering.spec.ts)。

浏览器范围为 `previewRendering.spec.ts` 全 34 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及原有远程资源／脚本拦截 1 项，每引擎 40 项。未收集两个 CSS 满额压力场景，未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；产物位于忽略目录 `test-results-production/round101-production/`。

本轮不新增 CSS 语法或选择器规范化，不改原书、草稿格式、CSP 和处理预算；行内样式继续使用原有 DOM 属性输出。有限长字符串用例不代表低配峰值内存或大书长期性能验收，真实阅读器和输入法等人工边界继续保留。
