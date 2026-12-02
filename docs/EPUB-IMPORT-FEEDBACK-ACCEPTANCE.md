# EPUB 导入反馈与输入保护

## 第一百四十八轮 提示元数据出错路径

2026-12-02。解析 EPUB 必需元数据时，UTF-8 解码失败显示出错路径和编码要求，XML 解析失败显示出错路径和解析器原因。浏览器内错误保留当前工作区。

旧版分别用无效 UTF-8 和格式不完整的 XML 覆盖容器与 OPF，四项单元复现均缺少书内路径。生产构建、31 项相关单元通过。Chromium、Firefox、WebKit 各通过 4 项浏览器专项，共 12 项，用时 8.5 秒，包含失败后保留已打开书籍、正常导入导出及加密包拒绝。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百四十七轮提交](https://github.com/TYC1211/epub-editor/commit/9ed9a40e734f16bca07bf30955d59e1dac54c34b)。

## 第一百四十九轮 区分容器和包版本错误

2026-12-02。容器提示分别指出根节点、缺少或存在多个 `rootfile` 的问题。OPF 提示分别指出根节点、缺少版本、EPUB 2 和其他不支持的版本。本轮继续支持单一 rendition、可重排的 EPUB 3。

七项核心基线复现原消息无法给出所需区分。生产构建、37 项相关单元通过。Chromium、Firefox、WebKit 各通过 5 项浏览器专项，共 15 项，用时 9.7 秒。浏览器核对 EPUB 2 与缺少包入口的提示各自对应，失败时保留已有书籍，正常导入与导出继续通过。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百四十八轮提交](https://github.com/TYC1211/epub-editor/commit/0df608e28611d18d81ccd5ff3ea219bc7f89a812)。

## 第一百五十轮 保护导入期间的查询组字

2026-12-02。文件和示例加载在进入处理状态前检查搜索、大纲和书籍目录的实时组字。项目替换的既有检查点复查这些状态。导入完成时仍在组字，保留原项目和查询，组字结束后可明确再次载入。

Chromium 基线放行延迟的示例响应后，仍在搜索框组字的项目从 `keep-async.xhtml` 被换成 EPUB 首章。正式包在三种浏览器中核对了搜索和大纲的晚到响应、目录组字同任务拦截、候选文字和焦点、源码字节、撤销与重做计数，以及显式重试。生产构建、37 项相关单元通过。Chromium、Firefox、WebKit 各通过 20 项浏览器专项，共 60 项，用时 30.1 秒，包含项目替换和前两轮导入反馈回归。见 [异步导入用例](../tests/browser/projectImportComposition.spec.ts)和[第一百四十九轮提交](https://github.com/TYC1211/epub-editor/commit/3a91964dde7cc0f76c73a80268ea6eebb55e18d9)。

上述各轮按改动范围验证。真实书籍、独立阅读器和真实中文输入法仍待人工验收。
