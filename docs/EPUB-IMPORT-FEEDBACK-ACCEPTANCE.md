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

## 第一百六十六轮 保留章节打开失败时的视图

2026-12-03。“上一章／下一章”和检查结果中的文件入口在目标文件成功读取后才切换视图。目标文件读取失败时显示原因，并保留当前文件、代码／阅读视图与撤销重做记录。搜索导航也以文件成功打开为定位前提。

旧版 Chromium 两项对照复现了“下一章”和检查结果在打不开目标时仍切换窄屏视图。生产构建通过。Chromium、Firefox、WebKit 各通过 10 项专项，共 30 项，用时 14.7 秒。覆盖两个失败入口的视图、编辑器与重做保留，以及正常切章、检查、修改清单、搜索导航和组字保护。见 [浏览器用例](../tests/browser/epub.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/ed73fafe69a0829c39ba40d41954362efa75b7fc)。

## 第一百六十七轮 在目录弹窗内提示章节打开失败

2026-12-03。目录条目指向无法读取的章节时，弹窗保留当前筛选、焦点和项目，并显示出错路径和读取原因。成功打开条目后收起弹窗并切换到阅读视图。侧栏失败提示仍显示在工作区页脚。

旧版 Chromium 对照在按 Enter 打开损坏章节时关闭了弹窗。生产构建通过。Chromium、Firefox、WebKit 各通过 13 项专项，共 39 项，用时 17.4 秒。覆盖失败后焦点、查询和重做保留，成功同章锚点与弹窗重开，侧栏反馈、目录筛选、键盘与组字回归。见 [浏览器用例](../tests/browser/navigation.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/9d10c08da86a8d668fd64be270af68d5c4a63d5f)。

## 第一百六十八轮 检查结果仅看错误

2026-12-03。“仅看错误”可暂时隐藏警告，保留整份报告的总数以及当前编辑和阅读状态。报告仅有警告时会解释筛选列表为何为空。每次检查生成的新报告默认显示全部，导出仍按所有错误和警告决定是否阻止或询问。

旧版 Chromium 的混合报告和仅警告报告均缺少筛选入口。生产构建通过。Chromium、Firefox、WebKit 各通过 13 项专项，共 39 项，用时 17.2 秒。覆盖桌面与模拟窄屏、待提交文字和选区、恢复全部、新检查和换书、错误阻断、警告确认及未修改资源的导出字节。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/9a2ba6a27075d7bf26aa962a74acc77fe3381ecf)。

## 第一百六十九轮 长检查报告保留顶部操作

2026-12-03。检查条目独立滚动，顶部的错误／警告总数、“仅看错误”和“关闭检查”保留在可见区域。条目区可聚焦并用 PageDown 滚动。切换筛选或重新检查时，条目区返回顶部。

旧版 Chromium 的 28 条结果对照复现了滚动到底后总数移出视口。生产构建通过。Chromium、Firefox、WebKit 各通过 14 项专项，共 42 项，用时 16.4 秒。覆盖桌面、模拟窄屏、滚动与复位，并复查正常定位、组字保护和导出阻断。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/5232295da8dd326a9d42eed5d1ac9d56167fb478)。

## 第一百七十轮 在检查面板显示打开失败

2026-12-03。检查条目指向无法读取的 XHTML 或 CSS 时，打开失败的原因显示在条目列表上方，保留当前筛选、焦点与视图。成功打开其他条目、关闭报告或重新检查时清除这条反馈。修改清单的提示继续显示在工作区页脚。

旧版 Chromium 对照确认同一次打开失败在检查面板内没有提示。首轮专项有 37 项通过，Firefox 两项复查用例发现旧 PageDown 动画继续滚动新报告。改为新报告和筛选使用独立列表后，生产构建与 Chromium、Firefox、WebKit 各 13 项专项全部通过，共 39 项，用时 14.7 秒。覆盖失败原因及焦点、筛选、可读条目跳转、窄屏、复查和目录回归。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/a8d63da7943b828bab79e28080191e576d7cf67d)。

## 第一百七十一轮 下载完整检查报告

2026-12-03。检查面板可以下载当前完整报告为 UTF-8 文本。报告列出原文件名、错误和警告总数、每项级别、书内路径及原因，并带基础检查范围说明。筛选只影响界面，报告始终保留警告；零问题时也可下载。生成和下载均在当前浏览器中完成，可保留筛选、选区及待提交文字。

旧版 Chromium 对照确认检查完成后缺少报告下载入口。生产构建与 3 项格式化单元通过。Chromium、Firefox、WebKit 各通过 17 项专项，共 51 项，用时 18.5 秒。覆盖报告 UTF-8 字节、筛选隐藏的警告、零问题报告、窄屏、待提交文字和既有导出、源码备份回归。见 [单元用例](../tests/bookCheckReport.test.ts)、[浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/62c3674d51712269affa9336d841b6f819187c24)。

## 第一百七十二轮 键盘关闭检查面板并归还焦点

2026-12-03。焦点在检查面板内时可按 Esc 关闭，工作区可操作时焦点回到“检查书籍”。用关闭按钮也可返回焦点，原文件、视图和重做记录保留。组字、修饰键和按键重复期间保留各自的按键行为。

旧版 Chromium 对照确认在筛选框内按 Esc 后面板仍打开。生产构建通过。Chromium、Firefox、WebKit 各通过 16 项专项，共 48 项，用时 16.4 秒。覆盖桌面、模拟窄屏、Esc、关闭按钮、修饰键、模拟组字与重做，并复查报告下载、长列表和文件打开。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/4334ba670a365254bb53fbc6d6c70deeb9d29dd0)。

## 第一百七十三轮 减少锚点检查的重复扫描

2026-12-03。同一次书籍检查按目标文件记录锚点。同一目标被多个带片段的链接引用时复用已有集合。重新检查时重新读取当前修改，重复 ID、URI 编码及报错顺序沿用原规则。

本机同一份合成 EPUB 含 1,600 个指向同一锚点的链接，目标章另有 2,500 个带 ID 的段落。分别预热后串行检查 5 次，仅计 `checkBook`，中位数从 176.9 ms 降至 11.1 ms，两版结果均无问题。该数值对应本机与该合成书。生产构建和 72 项相关单元测试通过，新旧实现新加的 6 项语义用例均通过。Chromium、Firefox、WebKit 各通过 11 项专项，共 33 项，用时 12.9 秒。覆盖检查报告、跨章定位、锚点导航、导出阻断和正常导出。见 [单元用例](../tests/epubAnchors.test.ts)、[浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/d7235d4a4e842b8ff409eac08fd923fc9eb8686b)。

## 第一百七十四轮 逐条报告 CSS 引用问题

2026-12-03。CSS 引用无法解析时，报告列出原引用和原因，并继续检查后续的资源缺失、外部地址和其他错误。独立样式表、内嵌样式及行内样式共用该检查。同一引用沿用既有去重规则，错误仍阻止导出。

旧版 Chromium 对照复现第一条畸形 URI 后漏报后续条目。旧版新增 4 项单元对照均复现缺口。修复后生产构建和 72 项相关单元通过，Chromium、Firefox、WebKit 各通过 12 项专项，共 36 项，用时 13.4 秒。覆盖引用顺序、缺失资源、外部警告、CSS 定位、检查报告及正常或阻断的 EPUB 导出。见 [单元用例](../tests/cssReferenceDiagnostics.test.ts)、[浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/37d0e99a116094529749dddae1b4aa37aa58302d)。

## 第一百七十五轮 检查 xml:base 之外的引用

2026-12-03。基础检查按 `xml:base` 在元素及后代中的继承范围跳过受影响的分支，继续检查祖先或兄弟元素上的引用。根节点含该属性时整篇引用检查仍跳过，空值也识别。重复 ID 和目标锚点按全树检查。含该属性的章节仍可在源码视图编辑，目录含该属性时仍提示使用阅读顺序。[W3C XML Base](https://www.w3.org/TR/xmlbase/)

旧版 Chromium 对照漏报了不受影响的兄弟分支。三项单元对照中，局部引用和根属性空值用例失败，非 XML 命名空间属性用例通过。修复后生产构建与 79 项相关单元通过。Chromium、Firefox、WebKit 各通过 11 项专项，共 33 项，用时 13.3 秒。覆盖新诊断阻断导出、打开源码、整章预览限制，以及检查报告、目录和锚点回归。见 [单元用例](../tests/epubXmlBase.test.ts)、[浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/c5ea914e790443b84ffe2c1861fa8e1bebcb3db3)。

## 第一百七十六轮 按当前文件筛选检查结果

2026-12-04。“仅看本文件”按当前书内路径筛选检查条目，可以叠加“仅看错误”。切换章节或 CSS 后，显示范围跟随当前文件。总数、报告下载和导出判断均使用完整报告。重新检查会恢复默认筛选。

旧版 Chromium 对照确认报告缺少按文件筛选入口。生产构建通过，Chromium、Firefox、WebKit 各通过 15 项专项，共 45 项，用时 19.0 秒。覆盖桌面、模拟窄屏、组合筛选、切章、切 CSS、重新检查和完整报告下载。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/012fef619740705b4006d12ce2d290ded0343121)。

## 第一百七十七轮 检查未编辑的 XHTML 正文结构

2026-12-04。基础检查也会验证未编辑 XHTML 文件是否只有一个直接位于 `html` 下的 XHTML `body`。其他命名空间或更深层级的 `body` 不计入。可以继续导入并在源码中修复，检查发现错误时阻止导出。

旧版新增 12 项单元对照有 6 项失败，Chromium 的缺失和重复正文两项浏览器对照均复现漏报。修复后生产构建和 103 项相关单元通过，Chromium、Firefox、WebKit 各通过 9 项专项，共 27 项，用时 14.8 秒。覆盖报告、阻断、打开源码、修复及其余导出资源保留原字节。见 [单元用例](../tests/epubBodyStructure.test.ts)、[浏览器用例](../tests/browser/epubBodyStructure.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/c54f15bedc7676a5e444d0b41faffcaf727b4260)。

## 第一百七十八轮 导出只执行一次完整书籍检查

2026-12-04。一次 EPUB 导出共用一份检查报告来显示结果、决定阻断和询问警告。用户取消确认时不组装 ZIP，已有错误仍阻止打包。程序直接调用原单参数导出接口时也会执行基础检查。

旧导出接口在新增的 7 项单元对照中有 6 项缺少审阅回调行为，原单参数阻断对照通过。修复后生产构建和 81 项相关单元通过。单元核对每个正文及 CSS 原资源只读取一次、取消时不创建 ZIP 条目、错误阻断和原字节保留。Chromium、Firefox、WebKit 各通过 11 项专项，共 33 项，用时 17.7 秒，覆盖警告取消、显式重试、错误阻断、修复后导出及报告、CRLF 等回归。见 [单元用例](../tests/epubExportReview.test.ts)、[浏览器用例](../tests/browser/epubExportReview.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/603bfd5ea6137c971ec414638b54ff2b7c248d41)。

## 第一百七十九轮 显示 XHTML 引用解析失败的原因

2026-12-04。基础检查对 XHTML 的 `href`、`src`、`poster` 和 `xlink:href` 继续保留原引用，并附上 URI 解码、越根或路径校验的具体原因。后续条目仍继续检查，已有的错误等级、导出阻断和顺序沿用原规则。文本报告使用同一份诊断。

旧版 Chromium 对照报告只显示原始引用，后续缺失项仍可见。生产构建、103 项相关单元通过。Chromium、Firefox、WebKit 各通过 11 项专项，共 33 项，用时 14.1 秒。核对了三种浏览器各自的 URI 编码错误措辞、越根、后续缺失条目、文本报告及导出阻断。见 [单元用例](../tests/epubReferenceDiagnostics.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/65e109513052af934eccd9c8af22883a37a64cae)。

## 第一百八十轮 合并检查面板中的重复诊断

2026-12-04。检查面板按等级、书内路径和完整原因合并相同诊断，显示出现次数并保留首次出现顺序。全书统计、导出判断及文本报告继续使用原始条目。该行打开的是相关文件源码，出现次数指检查记录数。

旧版 Chromium 对照确认四条诊断逐行显示，其中同一文件内有两条相同记录。生产构建通过，Chromium、Firefox、WebKit 各通过 22 项专项，共 66 项，用时 23.0 秒。核对了同文件合并、跨文件同原因、顺序、全书总数、文件打开及筛选、完整文本报告和检查面板既有行为。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/1f8cab46d25e9d6d74a74b264d8d20aae519e6c5)。

## 第一百八十一轮 按 XLink 命名空间检查引用

2026-12-04。基础检查按命名空间识别 XHTML 中的 XLink `href`，支持 `link:href` 等绑定到同一命名空间的别名。前缀绑定到其他命名空间时，按该绑定处理。检查覆盖 XHTML 内嵌 SVG 中的本地资源、文件和锚点引用。独立 SVG 和阅读器显示仍按原有人工验收范围处理。

旧版单元和 Chromium 对照均复现漏报真别名、误报其他绑定。生产构建、97 项相关单元通过。Chromium、Firefox、WebKit 各通过 3 项浏览器专项，共 9 项，用时 5.7 秒。核对了普通属性的诊断顺序、路径错误、`xml:base` 分支和导出阻断。见 [单元用例](../tests/epubXlink.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/44af68936c0e044514e6e9b5c56da180171b02db)。

## 第一百八十二轮 修复数字文件名影响 EPUB 导出顺序

2026-12-04。JSZip 遍历文件时会将 `7` 这类根目录文件排到普通名称前。导出时显式先写未压缩的 `mimetype`，再写其余文件。压缩比例触发回退重新打包时也按此顺序生成。

旧版单元和 Chromium 对照均读到 `7` 作为导出包的第一个本地文件名。生产构建、92 项相关单元通过。核对了 `mimetype` 在本地记录和中央目录中的位置、未压缩且无本地额外字段、重导入全量路径和原始字节、CRC 校验、3000 条目与压缩回退。Chromium、Firefox、WebKit 各通过 7 项浏览器专项，共 21 项，用时 14.6 秒。浏览器核对了实际下载、警告取消、源码修改与未修改资源保留。见 [单元用例](../tests/epubMimetypeOrder.test.ts)、[浏览器用例](../tests/browser/epubExportReview.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/df446130546efeb0f129ecfe956027815b02d929)。

## 第一百八十三轮 切换检查范围时清除旧的打开提示

2026-12-04。切换“仅看本文件”或“仅看错误”，或通过侧栏等入口成功切换书内文件后，检查面板清除上一次打开失败的提示。原诊断仍可查看或下载，重新尝试打开会显示本次失败原因。

旧版 Chromium 对照确认“仅看本文件”已隐藏失败条目，但旧提示仍出现在空结果上方。生产构建通过，Chromium、Firefox、WebKit 各通过 10 项专项，共 30 项，用时 11.3 秒。覆盖桌面和模拟窄屏、两种筛选、切到 CSS、再次打开失败、长报告以及检查条目组字防护。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/3cb4806a7b256ed283ca8b1806b2d4b2d7913186)。

## 第一百八十四轮 检查主目录目标的 manifest 登记

2026-12-04。EPUB 主目录条目的书内目标存在于 ZIP、但未登记在 `manifest` 时，基础检查报错并保留原链接。可以从诊断打开导航文件源码修正，重新检查后再导出。检查范围是主目录列表条目的链接，`xml:base` 影响的分支继续按原有边界处理。见 [EPUB 3.3 主目录说明](https://www.w3.org/TR/epub-33/#sec-nav-toc)和[清单说明](https://www.w3.org/TR/epub-33/#sec-manifest-elem)。

旧版单元和 Chromium 对照确认目录链接不可用，基础检查却显示通过。生产构建与 94 项相关单元通过。Chromium、Firefox、WebKit 各通过 7 项浏览器专项，共 21 项，用时 9.5 秒。覆盖嵌套目录、含中文和 URI 编码的目标、导航源码打开、修复后重新检查、目录跳转和导出确认。见 [单元用例](../tests/navigation.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/7247ffad884eda7c0ba6bc72414aa59d8dfbddce)。

## 第一百八十五轮 定位缺少必需节点的 OPF 文件

2026-12-04。导入拒绝缺少 `metadata`、`manifest` 或 `spine` 的 OPF 时，错误同时列出实际书内包路径和缺失的节点。按 OPF 命名空间匹配直接子节点，依原有顺序报告首个失败处。修正时可按该路径定位原包文件。

旧版的新增单元对照有 10 例缺少包路径，1 例完整包文件导入通过。Chromium 对照确认来自 `OPS/书 包.opf` 的错误只显示节点名。生产构建与 88 项相关单元通过。Chromium、Firefox、WebKit 各通过 11 项浏览器专项，共 33 项，用时 12.9 秒。覆盖重命名包文件、导入失败后保留当前编辑器、其他包结构报错和目录修复回归。见 [单元用例](../tests/epubRequiredSections.test.ts)、[浏览器用例](../tests/browser/epub.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/f92fb65089207c30aa443419ca944faeb7ee1331)。

## 第一百八十六轮 按路径或原因筛选检查条目

2026-12-04。检查面板可按书内路径或原因筛选，忽略查询两端空白及大小写，可叠加等级与当前文件筛选。匹配后保留条目次数和原排序，筛选变化重置列表滚动。全书统计、报告下载与导出判断继续使用完整诊断。

旧版 Chromium 对照确认没有文字筛选入口。生产构建通过，Chromium、Firefox、WebKit 各通过 12 项浏览器专项，共 36 项，用时 12.8 秒。覆盖桌面、390 像素宽度、组合筛选、清空焦点、重新检查、完整报告下载和模拟中文组字。真实输入法仍待人工验证。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/abb7b1fc62dea44b02c653d71454e0dbaff91048)。

## 第一百八十七轮 检查主目录链接缺少 href

2026-12-04。主目录列表中用作链接入口的 XHTML `a` 缺少 `href` 时，基础检查报告导航文件并阻止导出。显式空 `href` 保留原行为，纯文字分组和正文占位沿用原规则，受 `xml:base` 影响的分支按原有边界跳过。

旧版新增单元对照中两项漏报，普通占位对照通过。旧版 Chromium 将该链接标为不可用，基础检查却没有错误。生产构建、90 项相关单元通过。Chromium、Firefox、WebKit 各通过 8 项浏览器专项，共 24 项，用时 11.0 秒。覆盖目录标记、打开导航源码、导出阻断、普通书内引用及其他目录交互。见 [单元用例](../tests/epubTocHref.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/1dcf2947b1a3bc465815dd8ddc44b1913d71d1d0)。

## 第一百八十八轮 草稿恢复失败后继续打开原文件

2026-12-04。重开已能读取的 EPUB 或 XHTML 时，若对应本机草稿无法恢复，界面显示草稿失败的原因，并让用户选择继续打开原文件并新建草稿，或取消后保留当前项目。继续后，若共享原文件已经存在，新草稿首次保存会先核对其实际字节。校验失败会提示保存未完成，当前内容仍可导出。

旧版 Chromium 将未找回草稿原件显示为 EPUB 导入失败。旧版单元对照确认新草稿可引用已损坏的同标识原始文件。修复后生产构建和 77 项相关单元通过。Chromium、Firefox、WebKit 合计 21 项新浏览器用例通过，用时 14.7 秒，另有 24 项既有专项通过，用时 16.2 秒。覆盖两种格式的继续和取消、未提交文字及重做保留、原始文件缺失与损坏、源码备份字节和模拟组字时序。实际存储回收、长期配额及真实输入法仍待人工验收。见 [浏览器用例](../tests/browser/matchingRecoveryFailure.spec.ts)、[草稿单元用例](../tests/drafts.test.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/da75b5ce19171e9dcf03e4a6847be2c9096154d6)。

## 第一百八十九轮 键盘从检查条目进入源码

2026-12-06。用键盘激活检查条目的文件路径，成功打开后把焦点交给实际显示的源码编辑器，沿用现有选区和撤销、重做记录。若读取失败，原因仍留在检查面板。焦点仍停在原条目时才交接。

旧版 Chromium 对照确认文件已经打开，源码编辑器仍未获得焦点。生产构建通过，Chromium、Firefox、WebKit 各通过 13 项浏览器专项，共 39 项，用时 14.3 秒。覆盖桌面和 390 像素窄屏、跨章与同章、Enter 和空格、原选区和重做、用户焦点变化、条目读取失败、Esc 和模拟组字。见 [浏览器用例](../tests/browser/checks.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/3b8ab5fca7acabab5fbe2405de15053d4136e6d5)。

## 第一百九十轮 在目录中说明目标未登记

2026-12-06。EPUB 目录条目的目标存在于 ZIP 但未在 `manifest` 登记时，侧栏和窄屏弹窗直接标明原因。完整书内路径放在悬停提示中，保留中文、空格和解码后的路径。其他不可用目标继续使用各自的既有提示。

旧版单元和 Chromium 对照确认未登记目标仅显示通用提示。生产构建与 76 项相关单元通过。Chromium、Firefox、WebKit 各通过 10 项浏览器专项，共 30 项，用时 13.0 秒。覆盖窄屏可见原因、真实解析路径、普通缺文件和已登记图片的提示、有效章节跳转、目录筛选与检查结果。见 [单元用例](../tests/navigationUnregistered.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/5d49ae1f0660f5d405da503766a253e955c90009)。

## 第一百九十一轮 从失败的草稿条目重试恢复

2026-12-06。从“本地草稿”恢复失败时，原因显示在对应条目旁，即使列表有同名草稿也能区分。该行提供“重试恢复”，仍按原流程核对当前项目和待提交输入。列表自身的失败可以用“重试读取”刷新。如果失败的草稿已从列表中消失，面板会保留带文件名的失败提示。

旧版 Chromium 对照确认恢复失败只在列表顶部提示，旁边的“重试读取”只刷新列表。生产构建和 18 项草稿单元通过。Chromium、Firefox、WebKit 共通过 3 项同名草稿专项，用时 2.9 秒，另有 18 项既有浏览器专项通过，用时 11.4 秒。新增用例在测试库暂设不支持的草稿格式版本，核对失败行标记、取消保留当前内容、修复后恢复目标及另一份草稿的源码。真实存储故障、长期配额与实际输入法仍待人工验收。见 [浏览器用例](../tests/browser/drafts.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/990a1089094fe29967b768a593ad3acfcfc1cfb0)。

## 第一百九十二轮 键盘从修改清单进入源码

2026-12-07。修改清单的路径按钮接受 Enter 和空格。从桌面或窄屏成功打开文件后，焦点交给对应的源码编辑器，沿用原有选区及撤销、重做记录。焦点仍停在原条目时才执行交接。

旧版 Chromium 对照确认从清单切到 CSS 后焦点仍停留在条目中。生产构建通过，Chromium、Firefox、WebKit 各通过 9 项专项，共 27 项，用时 12.4 秒。覆盖跨文件进入 CSS、同文件窄屏视图切换、重做、鼠标打开、清单撤销及模拟组字。见 [浏览器用例](../tests/browser/changes.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/fdf53888df6a1a18be889c3e87f73ae574bec1ca)。

## 第一百九十三轮 在目录中显示缺失目标路径

2026-12-07。书籍目录中的本地链接指向 ZIP 里不存在的文件时，条目显示“目标文件不存在”。条目的悬停提示给出解码和路径解析后的完整书内位置。基础检查仍按原规则报告资源和链接缺失。

旧版单元和 Chromium 对照确认缺失项只显示通用提示。生产构建和 78 项相关单元通过。Chromium、Firefox、WebKit 各通过 13 项浏览器专项，共 39 项，用时 18.5 秒。覆盖已登记和未登记的缺失目标、含中文及空格的路径、同目录里仍可用的链接、筛选后的分页和键盘导航。独立阅读器仍待人工验证。见 [单元用例](../tests/navigationMissing.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/31809c91a9072de93a66291ee97e3104ff13fc76)。

## 第一百九十四轮 指出 CSS 模式下的预览报错来源

2026-12-07。打开或恢复到 CSS 文件后，若样式处理失败，报错显示当前样式路径并保留原始原因。若样式处理完成后章节预览失败，另行指出最近打开的章节路径。恢复草稿时遇到未闭合的 XHTML，可按提示打开该章源码，修复后继续预览。

旧版 Chromium 对照确认两种错误均缺少阶段和对应路径。生产构建及 77 项相关单元通过。Chromium、Firefox、WebKit 各通过 10 项浏览器专项，共 30 项，用时 17.0 秒。覆盖正常保存、刷新并恢复到 CSS、非法 XHTML、导入子 CSS 的解码失败、源码备份字节、修复后同步及既有源码定位和切章时序。见 [浏览器用例](../tests/browser/draftPreviewContext.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/dc0f7c59980a7f2e68c2b4983e45fea0345f3d47)。

## 第一百九十五轮 键盘关闭修改清单并归还焦点

2026-12-07。焦点在修改清单的条目或关闭按钮上时，按 Esc 可关闭清单。在工作区可操作时，Esc 或“关闭清单”会把焦点还给开关，Enter 可再次打开。源码编辑器中的 Esc 继续由编辑器处理。

旧版 Chromium 对照确认从清单按 Esc 后仍停留在清单。生产构建通过，Chromium、Firefox、WebKit 各通过 12 项浏览器专项，共 36 项，用时 13.7 秒。覆盖桌面、390 像素窄屏、修饰键、源码焦点、同任务模拟组字、关闭和重开，以及源码和撤销记录。见 [浏览器用例](../tests/browser/changes.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/de90e56368f2c6faef00eff7e5c4af2045ba2f28)。

## 第一百九十六轮 从 CSS 预览报错打开章节源码

2026-12-07。CSS 模式下的章节预览报错提供“打开预览章节源码”，带到诊断对应的 XHTML。用键盘激活时，源码编辑器接续焦点。正在重新解析的旧诊断暂停打开操作，组字结束后可重新操作。CSS 原文、修改和会话选择状态随文件保留。

旧版 Chromium 对照确认恢复到 CSS 草稿后只能看到报错章节路径。生产构建通过，Chromium、Firefox、WebKit 共 33 项浏览器专项通过，用时 17.6 秒。覆盖窄屏从阅读切到源码、输入焦点、XHTML 修复后恢复预览、切回 CSS 后的选区和重做、嵌套样式解码错误、过期诊断与模拟组字。见 [浏览器用例](../tests/browser/draftPreviewContext.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/ce0e3e48d23095df90787964f21e615700b5dd26)。

## 第一百九十七轮 在目录中说明无效链接原因

2026-12-07。目录直接区分缺少 `href` 与路径或编码无效。无效引用可在悬停提示里查看原始内容及具体原因。显式空 `href`、空片段和外链沿用原有处理，基础检查仍按既有规则报告问题。

旧版单元和 Chromium 对照确认缺少属性和无效路径共用一条通用提示。生产构建、90 项相关单元通过。Chromium、Firefox、WebKit 各通过 10 项浏览器专项，共 30 项，用时 13.3 秒。覆盖窄屏原因显示、不同浏览器的 URI 错误措辞、书内根路径和缺属性诊断、既有目录分类、筛选及后续章节跳转。见 [单元用例](../tests/navigationInvalidHref.test.ts)、[浏览器用例](../tests/browser/epubInternalReference.spec.ts)和[上一轮提交](https://github.com/TYC1211/epub-editor/commit/2ae2700f8b7993a00fd92b64aed7ee8d7016062f)。

## 第二百轮 在窄屏文件选择器中区分同名文件

2026-12-12，基于 `bcfa045`。窄屏侧栏隐藏时，旧版文件下拉框将不同目录的 `OPS/Styles/shared.css` 和 `OPS/Styles/parts/shared.css` 都显示为 `shared.css`。同名的可编辑文件现在显示完整书内路径，其他选项仍显示短文件名。选择值、清单顺序与文件内容不变。

旧版 Chromium 对照在选项文字断言处复现。生产构建通过；Chromium、WebKit 各通过 26 项正式包专项，共 52 项，用时 20.5 秒。核对了按选项名称分别打开两个样式表、切回章节后精确备份原文，以及既有文件筛选、切章、组字保护和窄屏布局。Firefox 本轮未执行。见 [浏览器用例](../tests/browser/fileFilter.spec.ts#L97)。

## 第二百零一轮 从键盘检查直接进入报告

2026-12-12，基于 `f8873dd`。聚焦“检查书籍”后按 Enter 或空格，焦点进入本次检查的摘要，包括零问题的报告；再按 Tab 可进入报告操作，Esc 可关闭并回到检查按钮。鼠标检查和导出产生的报告不主动转移焦点。检查规则、下载全文、源码选区和撤销/重做历史不变。

旧版 Chromium 在桌面和窄屏都生成了报告，但未聚焦摘要。初次回归暴露了 Tab 顺序和导入就绪的测试假设：核对 Tab 留在报告内，不限定到单一控件；操作编辑器或导出前等待对应文件就绪。最终生产构建与 Chromium、WebKit 各 29 项正式包专项通过，共 58 项，用时 13.6 秒。Firefox 本轮未执行，未覆盖真实屏幕阅读器。见 [浏览器用例](../tests/browser/checks.spec.ts#L632)。

## 第二百零二轮 在窄屏文件选择器中标示不可见字符

2026-12-12，基于 `113a2e5`。窄屏下拉框沿用侧栏的显示规则：文件名或所在目录含受支持的不可见或方向字符时，显示带 `\uXXXX` 标记的完整书内路径。普通且不重名的选项仍显示短文件名；同名文件继续显示完整路径。选项值、文件切换和源码备份仍使用原始路径，书内文件不会被改名。

旧版 Chromium 对照在选项文字断言处复现。生产构建和 625 项全量单测通过；Chromium、WebKit 各通过 13 项正式包专项，共 26 项，用时 14.1 秒。覆盖按显示名称打开原文件、源码备份、撤销/重做历史，以及既有文件筛选、草稿恢复和 EPUB 导出。Firefox 本轮未执行。见 [浏览器用例](../tests/browser/filePathVisibility.spec.ts#L146)。

## 第二百零三轮 在顶部文档栏标示不可见字符

2026-12-12，基于 `8798a04`。顶部文档栏沿用侧栏和下拉框的路径显示规则。桌面和窄屏都会标出当前 EPUB 文件名或目录名中的受支持不可见或方向字符，并隔离路径的文字方向。桌面上可将鼠标停在文档路径处查看完整显示路径。单独打开的 XHTML 文件仍显示原文件名；切换、复制实际路径、保存草稿和导出仍使用原始路径。

旧版 Chromium 对照中，普通的 `names.css` 和以 U+FEFF 开头的文件在顶部看起来相同，新用例在该处失败。修复后，生产构建及 11 项路径显示单测通过；Chromium、WebKit 各通过 33 项正式包专项，共 66 项，用时 25.9 秒，无重试。覆盖桌面和窄屏的文件名与目录名标记、路径提示、精确源码备份、原始选项值、编辑历史，以及既有对应草稿、导出、复制、切章和布局。Firefox 本轮未执行。见[浏览器用例](../tests/browser/filePathVisibility.spec.ts#L179)。

上述各轮按改动范围验证。真实书籍、独立阅读器和真实中文输入法仍待人工验收。
