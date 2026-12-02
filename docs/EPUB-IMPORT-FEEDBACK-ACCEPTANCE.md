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

## 第一百五十一轮 提示正文和样式表的编码错误

2026-12-02。EPUB 元数据、章节和样式表共享带书内路径的严格 UTF-8 解码。首章在启用新项目之前读取。后续文件打开时按需读取。已有内存修改优先供读取，更新修改记录时仍与原始字节解码后的源码比较。

旧版三项核心用例和 Chromium 首章用例复现通用解码错误。生产构建与 53 项相关单元通过。Chromium、Firefox、WebKit 各通过 9 项浏览器专项，共 27 项，用时 16.6 秒，核对首章失败后原编辑器及重做、后续 XHTML 与 CSS 切换失败后保留原文件，以及合法 BOM 源码、草稿和导出字节。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百五十轮提交](https://github.com/TYC1211/epub-editor/commit/05b1376ee6ea9dce6a737d8b46dbb1eaa5859dec)。

## 第一百五十二轮 区分阅读顺序引用错误

2026-12-02。EPUB 导入会分别报告阅读顺序条目缺少 `idref`、清单没有对应资源、引用非 XHTML、章节文件缺失或引用固定版式章节。错误包含 OPF 路径和从 1 开始的阅读顺序条目序号。能确定资源时，提示还包含其书内路径。章节准入和检查顺序沿用原规则。

五项核心基线和 Chromium 浏览器用例复现了原提示缺少原因区分或位置。生产构建与 44 项相关单元通过。Chromium、Firefox、WebKit 各通过 7 项浏览器专项，共 21 项，用时 12.7 秒，核对导入失败后旧书仍可切章、正常导入导出、非主线章节及相关失败流程。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百五十一轮提交](https://github.com/TYC1211/epub-editor/commit/7511eb859d6f869f893850dd2c499b53bf287b1c)。

## 第一百五十三轮 定位无效资源清单条目

2026-12-02。资源清单报错包含 OPF 路径和从 1 开始的条目序号。先检查必填属性 `id`、`href`、`media-type`，再检查书外资源、路径或编码和非空片段。路径解析器的具体原因随诊断保留。

六项核心基线复现原错误缺少清单位置或原因。生产构建、50 项相关单元通过。Chromium、Firefox、WebKit 各通过 5 项浏览器专项，共 15 项，用时 9.2 秒，覆盖缺少属性、路径编码、保留旧书和正常导入导出。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百五十二轮提交](https://github.com/TYC1211/epub-editor/commit/28f80aeb8b7bff8a68398949fa8d3dd25e647ae4)。

## 第一百五十四轮 指出清单中冲突的两个条目

2026-12-02。清单的重复 ID 和重复书内路径分别报告 OPF、冲突值和两项序号。书内路径沿用现有 URI 解析和精确大小写比较。含多个问题的清单先报告无效条目，然后检查重复 ID，再检查重复路径。

三项核心基线复现原错误只能提示有重复，缺少冲突类型和位置。生产构建、55 项相关单元通过。Chromium、Firefox、WebKit 各通过 6 项浏览器专项，共 18 项，用时 9.5 秒，覆盖重复 ID、URI 别名、失败后保留旧编辑器，以及正常导入导出。核心另核对大小写不同的 ID 和文件可共存。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百五十三轮提交](https://github.com/TYC1211/epub-editor/commit/db981e95da048d20b5cd3dfe1847b63a639d18f0)。

上述各轮按改动范围验证。真实书籍、独立阅读器和真实中文输入法仍待人工验收。
