# EPUB 与 XHTML 导入反馈与输入保护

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

## 第一百五十五轮 区分导航文件声明错误

2026-12-02。导入分别提示清单缺少导航声明、声明多个导航资源、类型错误和缺少导航文件。提示带 OPF 路径，已解析的资源会列出书内路径。声明正确且文件存在时，导航正文由目录组件独立解析。正文损坏或缺少目录时可导入书籍并打开导航源码修复。

四项核心基线复现原错误无法区分失败原因。生产构建、60 项相关单元通过。Chromium、Firefox、WebKit 各通过 9 项浏览器专项，共 27 项，用时 12.0 秒，验证声明或文件缺失时保留旧项目、导航源码修复后目录恢复，以及前两轮清单诊断。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百五十四轮提交](https://github.com/TYC1211/epub-editor/commit/f3a6386dee5067ac7b3c9059d4ea176391a58ba6)。

## 第一百五十六轮 定位容器指向的 OPF 错误

2026-12-02。容器的 `rootfile` 报错分别显示缺少类型或路径、类型不正确、路径编码无效、不规范路径及目标包文件缺失。路径解析器给出的具体原因随错误显示。

六项核心基线复现了原错误无法区分属性或缺少容器上下文。生产构建、66 项相关单元通过。Chromium、Firefox、WebKit 各通过 6 项浏览器专项，共 18 项，用时 9.4 秒，覆盖缺少 `full-path`、目标 OPF 缺失、保留旧编辑器及正常往返。见 [核心用例](../tests/epub.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[第一百五十五轮提交](https://github.com/TYC1211/epub-editor/commit/87da21e84c18aba40adf883651ccb9cab48d9e40)。

## 第一百五十七轮 校验 EPUB 后再询问切换

2026-12-02。打开 EPUB 和加载示例会先完成 ZIP、元数据和首章 UTF-8 校验，再按当前项目的最新状态处理草稿和切换确认。候选校验失败直接给出原因。有效候选取消切换时保留当前项目。首章 XML、后续章节与预览仍沿用开书后的处理时机。

两项 Chromium 基线均在坏候选报错前弹出切换确认。生产构建、66 项相关单元通过。Chromium、Firefox、WebKit 各通过 22 项浏览器专项，共 66 项，用时 30.1 秒，覆盖坏首章、坏示例容器、取消和接受有效候选、草稿和编辑状态保留，以及组字保护。见 [浏览器用例](../tests/browser/projectImportComposition.spec.ts)和[第一百五十六轮提交](https://github.com/TYC1211/epub-editor/commit/1763a5ae488d6879f460560a67e56d68870c943e)。

## 第一百五十八轮 在工作区顶部显示导入错误

2026-12-02。本地 EPUB 或内置示例导入失败时，工作区的状态区域显示在编辑区上方，包含文件名、具体原因和“当前项目已保留”。长文件名和原因可换行，超高提示可滚动。再次发起 EPUB 导入会清除旧失败提示，普通状态仍在页脚显示。

Chromium 基线的错误只有原因，缺少正在导入的文件名。初测时 390 像素宽视口中的长文件名挤出了部分错误说明，调整提示高度后复测通过。生产构建、66 项相关单元通过。Chromium、Firefox、WebKit 各通过 10 项浏览器专项，共 30 项，用时 14.5 秒，覆盖桌面和模拟窄屏、长文件名、提示只出现一次、成功重试、示例下载失败和草稿恢复提示。见 [浏览器用例](../tests/browser/epub.spec.ts)及[第一百五十七轮提交](https://github.com/TYC1211/epub-editor/commit/f5e7b55827ffb1402448485da33f133b323a47fd)。

## 第一百五十九轮 校验 XHTML 后再询问切换

2026-12-02。单独打开 XHTML 时，现有文件大小、UTF-8 解码、源码长度和 XML 编码声明校验全部通过后，才按当前项目的最新状态处理草稿与切换确认。UTF-8 字节无效时显示文件名。XML 解析和预览在项目启用后运行，编码有效但 XML 有误的文件仍可在源码视图修复。

旧版 Chromium 复现了无效 UTF-8 字节仍先触发切换确认，旧版的 XML 源码修复对照通过。生产构建、40 项相关单元通过。Chromium、Firefox、WebKit 各通过 16 项浏览器专项，共 48 项，用时 24.8 秒。覆盖四种校验失败、有效文件取消及确认切换、源码修复、导入期间组字、同一原文件草稿匹配和 CRLF 源码下载。见 [浏览器用例](../tests/browser/projectImportComposition.spec.ts)和[第一百五十八轮提交](https://github.com/TYC1211/epub-editor/commit/9ebf86bf971974c959ac3e1063de60610ec6b287)。

## 第一百六十轮 在工作区顶部显示 XHTML 导入错误

2026-12-02。独立 XHTML 与 EPUB 共用工作区顶部的失败提示，列出导入格式、文件名、原因和“当前项目已保留”。新文件或示例开始处理时清除上一次导入失败，跨格式重试也适用。普通通知继续显示在页脚。编码有效但 XML 有误的 XHTML 仍可打开修复，预览解析错误显示在原有位置。

旧版 Chromium 三项基线复现了 XHTML 缺少顶部提示，以及 EPUB 失败后开始读取 XHTML 时仍显示旧错误。生产构建通过。Chromium、Firefox、WebKit 各通过 16 项浏览器专项，共 48 项，用时 22.9 秒。覆盖四种 XHTML 校验错误、两种跨格式重试方向、等待候选读取时清除旧错误、取消切换保留编辑状态、源码修复，以及 EPUB 桌面和模拟窄屏提示、示例失败与草稿恢复。见 [浏览器用例](../tests/browser/projectImportComposition.spec.ts)和[第一百五十九轮提交](https://github.com/TYC1211/epub-editor/commit/bfff60768e192ae2585cfd4aa93a7c29e96672b4)。

## 第一百六十一轮 关闭导入失败提示

2026-12-02。EPUB、示例和独立 XHTML 的顶部失败提示提供“关闭提示”按钮。关闭后状态区回到页脚，当前源码、预览与撤销／重做记录可继续使用。提示出现时保留焦点，主动关闭后焦点回到对应的文件打开按钮。示例回到“打开 EPUB”。忙碌、弹窗或组字时跳过焦点切换。

旧版 Chromium 复现了失败提示缺少关闭操作。生产构建通过。三浏览器首轮专项 44 项通过、1 项失败，用时 23.8 秒。macOS WebKit 的键盘用例在普通 Tab 下跳过了原生按钮，改用 Option+Tab 后单项复测通过，用时 2.3 秒。复测沿用同一生产包。三浏览器共 45 项均有通过结果，覆盖按键关闭、重做后的源码备份字节、桌面和模拟窄屏鼠标关闭、示例重试、草稿恢复及分栏回归。见 [浏览器用例](../tests/browser/projectImportComposition.spec.ts)、[上一轮提交](https://github.com/TYC1211/epub-editor/commit/a43997ff137bcd261c844168bf833836acc5b2a1)和 [Apple 的 Safari 键盘快捷键说明](https://support.apple.com/guide/safari/keyboard-shortcuts-and-gestures-cpsh003/mac)。

## 第一百六十二轮 复制导入失败详情

2026-12-02。EPUB、示例和独立 XHTML 的失败提示增加“复制详情”。仅在用户激活按钮时请求写入类型、可见文件名和原因。键盘激活后，等待期间可保留按钮焦点，重复激活不发起新请求。浏览器确认完成后才显示已复制。缺少剪贴板接口或写入失败时，可选中原提示手动复制。关闭提示或开始新导入后，晚到的结果不会更新界面。浏览器已经接收的写入请求仍可能完成。

旧版 Chromium 的对照用例确认失败提示缺少复制入口。生产构建和 9 项相关单元测试通过。Chromium、Firefox、WebKit 各通过 13 项浏览器专项，共 39 项，用时 17.6 秒。覆盖复制的准确文本、无接口、拒绝和显式重试、等待及晚到结果、窄屏按钮和书内路径复制回归。剪贴板写入由测试控制，真实系统剪贴板和权限行为仍待人工验收。见 [导入用例](../tests/browser/projectImportComposition.spec.ts)、[书内路径回归](../tests/browser/bookPathCopy.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/55683846ff1e47dd968a12e1b3cbebaed9383fe0)。

## 第一百六十三轮 手动复制完整错误详情

2026-12-03。剪贴板接口缺失或写入被拒绝后，错误提示下方显示只读详情框，可一次选中全部内容再复制。详情文本与自动写入共用格式。复制结果单独更新，同一任务内先点复制再点关闭也能关掉提示。

旧版 Chromium 对照确认无剪贴板接口时缺少只读详情框。生产构建通过，Chromium、Firefox、WebKit 各通过 7 项专项，共 21 项，用时 13.1 秒。覆盖受控拒绝、全选、复制重试、关闭与迟到回执、跨格式和窄屏提示。真实系统剪贴板权限待人工验收。见 [浏览器用例](../tests/browser/projectImportComposition.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/23a3e1e07203890750afe09e1dd15c8a3b4c5a17)。

## 第一百六十四轮 区分示例加载失败原因

2026-12-03。加载普通示例和综合示例时，分别提示网络请求失败、HTTP 状态码和响应正文读取失败。下载完成后的 EPUB 解析问题继续显示具体的 EPUB 错误。失败后可保留原项目并显式重试。

旧版 Chromium 对照确认 HTTP 503 只显示通用的读取失败。生产构建通过，Chromium、Firefox、WebKit 各通过 13 项专项，共 39 项，用时 19.3 秒。覆盖受控网络和响应正文异常、HTTP 500／503、坏 EPUB、重试、保留编辑历史，以及恢复提示和组字保护。见 [示例用例](../tests/browser/comprehensive.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/f3e94557a6a2def167203cba43638231695c2353)。

## 第一百六十五轮 提示搜索中无法读取的章节

2026-12-03。全书搜索会在文字和源码两种模式列出扫描中无法读取的 XHTML 文件路径。文字模式遇到可读取但 XML 有误的文件时，仍会提示可切换到源码搜索。单文件范围只报告该文件，达到扫描或结果上限后的文件归入既有截断提示。

旧版 Chromium 对照复现源码模式静默跳过无效 UTF-8 的章节。生产构建和 19 项搜索相关单元通过，Chromium、Firefox、WebKit 各通过 10 项专项，共 30 项，用时 18.5 秒。覆盖模式切换、单文件范围、有效源码命中、查询选项组字及搜索导航。单元另核对可读的空文件、缓存匹配和已有扫描／结果上限。见 [单元用例](../tests/search.test.ts)、[浏览器用例](../tests/browser/searchScope.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/8cb32b9b68e903792114b671d0bd0cc6ee006e88)。

上述各轮按改动范围验证。真实书籍、独立阅读器和真实中文输入法仍待人工验收。
