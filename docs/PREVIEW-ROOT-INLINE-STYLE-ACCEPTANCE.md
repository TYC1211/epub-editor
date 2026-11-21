# EPUB 根元素内联样式进入预览

2026-11-21，第一百零六轮。EPUB 章节根 `html` 的 `style` 现在复用现有内联样式安全清理，恢复根字号、CSS 变量和继承的渲染设置。此前只复制根元素的身份、语言、类及方向等属性，内联样式被遗漏。依据为 [CSS 样式属性](https://www.w3.org/TR/css-style-attr/#interpret)、[根字号相对单位](https://www.w3.org/TR/css-values-4/#rem) 和 [自定义属性](https://www.w3.org/TR/css-variables-1/#defining-variables)。

基线为 [第一百零五轮提交](https://github.com/TYC1211/epub-editor/commit/590884b92dfeba742cea9ec5b844e6a8337ceb23)。新增 Chromium 用例在旧代码中失败：独立原生 HTML iframe 使用根内联的 23px、颜色变量与 `geometricPrecision`，旧预览使用外链表的 11px、另一颜色与 `optimizeLegibility`。保留该失败记录，不计入修复后的通过数。

| 验证范围 | 结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；EPUB、预览桥、正文批处理、帧渲染和 CSS 图片候选共 5 个文件、50 项通过，约 0.28 秒 |
| 正式包浏览器专项 | Chromium、Firefox、WebKit 各 47 项，共 141 项通过；6 workers、零重试、零跳过，约 48.4 秒 |
| 根样式与操作 | 每引擎新增 2 项；独立原生对照、`!important`、`rem`、CSS 变量、渲染继承、修改字号与颜色、125% 阅读缩放、段落选择和撤销 |
| 安全与模式边界 | 根背景及变量中的书内图片转为受控 data URL，外部地址变为 `about:blank` 且无相应网络请求；事件属性不复制，预览保持 opaque origin；独立 XHTML 继续忽略根内联样式 |
| 内容保真 | 原始 CRLF 备份及撤销逐字一致；显式 LF 修改后的导出只改该 XHTML，其余 ZIP 条目解压字节逐项一致，预览数据 URL 不回写源码 |

实现仅在 [预览构建](../src/core/preview.ts) 的 EPUB 上下文中，对根 `style` 调用既有 `sanitizeInlineStyle`，使用同一书内路径和资源预算对象。解析拒绝、资源类型限制、远程资源拦截、累计 1600 万资源 URL 字符及 CSP 沿用；无法安全解析的根内联样式会进入原有预览失败路径，原文仍保留。未引入新 CSS 语法许可、原书脚本权限或数据格式。

阅读缩放在桥初始化及用户调节时接管根 `zoom`，包括原书声明为 `!important` 的情况；测试明确核对原书 `zoom:2!important` 在就绪后为 100%，用户调节后为 125%。正文已有指定样式仍按层叠规则覆盖继承值，不承诺每条根声明均改变正文外观。背景资源仅核对计算样式、地址转换和网络隔离，不称独立图片解码、像素排版或性能验收。

浏览器范围为 [预览显示](../tests/browser/previewRendering.spec.ts) 全 41 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及远程样式／脚本拦截 1 项，每引擎 47 项。未收集两项 CSS 满额压力场景，未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；产物位于忽略目录 `test-results-production/round106-baseline/` 与 `test-results-production/round106-production/`。

[默认渲染提示历史记录](PREVIEW-RENDERING-ACCEPTANCE.md) 中“不支持原 html inline”的范围属于当时交付，本轮开始扩展 EPUB 根样式。独立 XHTML 的样式与图片限制保留；真实阅读器、中文输入法、系统剪贴板权限、低配性能和长期存储等人工验收继续保留。
