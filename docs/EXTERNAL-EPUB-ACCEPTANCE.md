# 本机外部 EPUB 验收

2026-11-19，第九十四轮重新下载 Standard Ebooks Alice，在当前正式构建完成三引擎扩展验收和独立字节检查。新样本散列、EPUBCheck 5.3.0 与 5.4.0 差异见 [本轮记录](REAL-BOOK-WORKFLOW-20261119.md)。

此命令为可选验收，不自动下载书籍，不加入常规浏览器套件。仅使用有权使用的无 DRM、可重排 EPUB 3，原文件不会被修改。它验证编辑器的生产包，不代替完整桌面阅读器、真机输入法、极限规模或长期存储验收。

**2026-10-03 更正：** 下述历史 Gutenberg 样本的导航 ARIA 报错与 EPUBCheck 5.4.0 已确认回归 [#1726](https://github.com/w3c/epubcheck/issues/1726) 吻合，不能由此直接判定书籍缺陷。两个发行版本在 5.3.0 下原/未改/编辑均零错误、零警告；详见末节。默认检查器和严格拒绝策略未改变，不自动过滤诊断。

**后续初始预览更正：** 旧脚本未确认异步导入已激活，可能读取仍就绪的示例预览；此前 Standard 初始 img=0 不再作为有效结论。最终脚本等待新书首章 active 后，三引擎均为初始 img=1、目标章 img=3。三份既有样本的等待修正见后文，后续长篇样本扩展验收见末节；历史输出保留。

## 运行

安装项目依赖、Playwright 浏览器、Java 和 EPUBCheck。EPUBCheck 必须实际运行，缺少 JAR 不跳过；路径规则与 `npm run check:epub` 一致，可设置 `EPUBCHECK_JAR` / `JAVA_HOME`。

```bash
EPUB_ACCEPTANCE_FILE='/absolute/path/to/book.epub' \
EPUB_ACCEPTANCE_QUERY='书内已有的单行字面源码' \
npm run test:e2e:external
```

- 每次构建，三个桌面引擎、3 workers、无重试，独立 4173 生产服务，不复用已有服务；开发/生产/外部大套件分开运行。
- 查询为区分大小写、单行的原始源码，不解码实体。按 spine 顺序选择第一个含匹配的 XHTML，再取该文件第一处匹配，只将这处替换为原查询加 ` [EPUB editor acceptance]`。匹配不存在、超过源码替换预算或结果不能解析为 XHTML 时明确失败，不扩大范围或修复文字。
- 通过真实 UI 执行未修改导出、源码替换预览/确认、编辑后导出及重新导入。比较解压后的条目路径集合与 SHA-256；编辑文件须逐字等于预期局部补丁，其余文件字节不变。核对 mimetype 首条目无压缩、单步源码历史、重新导入源码一致及空历史。
- 原书与两份导出分别运行同一版本 EPUBCheck，比对错误/警告计数和完整诊断的 ID、严重性、消息、文件/行/列。JSON 可能将同一错误的多个位置合并为一条诊断，不能只比较 nError；测试保留全部位置，报告有 additionalLocations 截断时明确失败。原书有 fatal 一律失败；有 error 默认失败。
- 原书被配置的检查器报告 error 时，只有明确设置 `EPUB_ACCEPTANCE_ALLOW_BASELINE_ERRORS=1` 才可做“原有诊断不变”验收。**这不代表已证明符合规范或已确定书籍缺陷**，需记录检查器版本、诊断和可能的工具回归，不自动修复原书。汇总现使用 `checkerPassed` 而非旧 `conformant` 字段，只表示所配置检查器是否没有 error；旧报告字段也不能视为完整规范证明。
- 页面加载期间若出现外部 HTTP(S) 请求则失败。初始预览与目标章实际存在的 `img` 会检查加载，并核对目标章 img 数量与源码一致；没有渲染图片时记录 0，不能据此宣称所有图片已显示。
- 初始 SVG 占位数量同时核对 iframe 外的限制说明：有占位时外层说明可见、数量/文字一致，无占位时不显示。它不受书内 CSS 影响，数量来自同一份派生预览，不是全章/全书 SVG 资源统计；图形仍不渲染。现有外部流程仍逐项检查样本内占位可见，专门 CSS 隐藏场景由常规浏览器回归验证。

### 可选搜索与草稿扩展流程

```bash
EPUB_ACCEPTANCE_FILE='/absolute/path/to/book.epub' \
EPUB_ACCEPTANCE_QUERY='要替换的一处源码' \
EPUB_ACCEPTANCE_WORKFLOW=1 \
EPUB_ACCEPTANCE_SEARCH_QUERY='至少匹配两个文件的源码' \
npm run test:e2e:external -- --output='/safe/local/path/book-workflow'
```

- `EPUB_ACCEPTANCE_WORKFLOW` 只接受显式 `1`，省略时保持原导出流程，不执行搜索/草稿验证、不增加跳过用例。搜索查询默认沿用替换查询，也可单独指定；须在受限报告前 200 项中命中至少两个不同文件，否则扩展流程明确失败。
- 全部 XHTML 范围、区分大小写、源码模式；UI 报告与现有搜索核心的预期报告核对，不是另一套独立搜索算法。保留 200 结果/1600 万字符预算与限制说明，跨文件上一/下一核对活动序号、完整源码下载及空历史，不把显示的结果数当成全书总匹配数。
- 单处替换后明确保存草稿，真实 IndexedDB 同一只读事务读取 origins/drafts/heads，核对原书字节散列、单一修改、当前路径/源码、无 pending 及摘要版本一致。刷新后激活前再次核对数据，再通过 UI 恢复，实际源码下载须完全相同，撤销/重做均空；最后导出验证的是恢复后的书籍。
- 再导入时额外打开书籍信息核对文件名为 `edited.epub`，避免旧项目已含同样文字/空历史导致假通过；默认流程也执行此身份核对。
- 汇总新增 `workflowRequested`、可选 `searchWorkflow` / `draftWorkflow` 及 `timingsMs`。阶段耗时含 Playwright 往返、断言、等待、下载、数据核对；导出阶段还含 ZIP/SHA-256/EPUBCheck，不是纯 UI 延迟或稳定性能基准。未启用扩展时不报告其通过。

## 输出和隐私

每个引擎在被 Git 忽略的 `test-results-external/` 中保存 `unchanged.epub`、`edited.epub`、三份 EPUBCheck JSON 及 `acceptance-summary.json`，失败时可能有 trace。**这些文件可能含完整书籍、正文、文件路径和页面内容，不要上传仓库或公开报告。** 只提交脱敏的来源、散列、结果和限制说明；会话 JSON、Git 和网页 IndexedDB 草稿仍是独立数据。

输出目录与常规开发/生产结果目录同级隔离，运行常规测试不清理外部结果。再次运行外部命令会覆盖该套件的输出；需要保留时自行备份到安全位置。不要把外部样本放入 `public/` 或提交实际书籍。

## 2026-10-03 公开样本记录

- 来源：[Project Gutenberg #11](https://www.gutenberg.org/ebooks/11)，[EPUB 3 下载地址](https://www.gutenberg.org/ebooks/11.epub3.images)。作品为 Lewis Carroll 的 *Alice's Adventures in Wonderland*；来源标注 **Public domain in the USA**，其他地区需自行核对使用权。
- 本轮下载文件 189,249 bytes、24 个非目录条目、15 个 spine 项；SHA-256：`4f81245d31380ac1d6eafb9a321e3691369bc70985736ae4bccf849a4f784036`。下载地址内容可能更新，应以散列区别样本，不视为固定测试夹具。
- 查询 `Alice was beginning`，目标 `OEBPS/4040227324556390537_11-h-1.htm.xhtml`；只替换该文件第一处字面匹配。
- EPUBCheck 5.4.0：原书及未修改/编辑导出均 **0 fatal / 1 error / 0 warning**，同一 `RSC-005` 位于 `OEBPS/toc.xhtml` 第 13 行第 72 列，该版本报告 `aria-label` 不被允许。没有新增诊断，三份文件没有通过 **5.4.0**；后来与已确认工具回归交叉核对，不据此判定书籍不合规范。
- 最终三个引擎各 1 项全部通过：未修改导出所有条目字节一致；编辑导出仅指定 XHTML 局部文字改变；重新导入源码正确；正文加载不向外部源站请求资源。
- 限制：段落源码含换行，不满足安全阅读文字编辑条件，改用现有源码替换路径；封面是 SVG 包装，当前安全预览不显示该封面，初始渲染 `img` 数为 0。底层 JPG、SVG 包装 XHTML 和 CSS 等资源字节保留，不能把资源保真等同于显示完整。
- 失败记录：首轮三个引擎找不到满足条件的阅读编辑段落；第二轮误操作 PC 上隐藏的窄屏文件下拉框，三个引擎超时，改用可见文件列表。默认不允许已有错误时另跑 Chromium，按预期拒绝该样本；显式允许基线错误后最终三引擎导出/重新导入通过。未放宽产品安全规则或 EPUBCheck 诊断比较。
- 命令的严格零错误路径另用现有 `public/demo.epub` / 查询 `原始文字` 做 Chromium 冒烟，原/未改/编辑三份均 0 error / 0 warning，1 项通过；输出指定到本机临时目录，未覆盖公开样本结果。此夹具测试不算第二本真实书籍验收。
- 此历史轮次尚未完成独立阅读器验收、第二个真实样本及其他人工验收；下一节更新版本交叉核对和第二个发行样本结果。产品代码未修改。

## 2026-10-03 版本交叉核对与第二个发行样本

### 检查器问题与版本隔离

- 上游维护者确认 EPUBCheck 5.4.0 的导航文档 schema 集成回归，[#1726](https://github.com/w3c/epubcheck/issues/1726) 标为 false-positive / critical，已在源码关闭，目标为 5.4.1。本轮 GitHub 最新正式发行仍为 5.4.0；不把源码修复当成已经安装或发布。
- [官方 5.3.0 发行包](https://github.com/w3c/epubcheck/releases/tag/v5.3.0) 下载后核对官方发布的 SHA-256：`6c07e68584b2e2ce2f89fe06e1246dfead3eb36b46b340e7d93524f29dcff6c5`。只在本机临时目录并排解压，用 `EPUBCHECK_JAR` 显式指定，不覆盖默认 5.4.0、不修改书籍、不忽略错误。
- 5.3.0 按 EPUB 3.3 规则核对，5.4.0 按 EPUB 3.4 规则核对；两份样本实际 package version 均为 3.0。结论须绑定工具版本，不能推广为任意新特性的兼容证明。

### Standard Ebooks 版（同一作品的另一发行版本，不是另一部作品）

- [来源页](https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel)，[网页明确给出的实际下载地址](https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel/downloads/lewis-carroll_alices-adventures-in-wonderland_john-tenniel.epub?source=download)。来源说明美国公版、其制作内容 CC0；其他地区仍需核对使用权。
- 样本 18,398,848 bytes、118 非目录条目、20 spine 项，SHA-256：`8f957fd0c7fabc290f8a423ea2f9a2d2215291514f5f9959d23cbb91f4bc0c7f`。查询仍为 `Alice was beginning`，编辑目标 `epub/text/chapter-1.xhtml`。
- 三引擎导出/重新导入通过，原/未改/编辑均通过 **5.3.0，0 fatal / 0 error / 0 warning**。未改条目解压字节一致，编辑仅目标 XHTML 的指定一处变化；目标章 **3 张 PNG** 实际加载成功。初始预览 img 为 0，不宣称封面或全部插图已验收。
- 5.4.0 的文本输出报告 toc.xhtml 第 7 行第 76 列与第 74 行第 79 列两处 `aria-labelledby` 错误；JSON 将相同消息合并成 **1 条 ERROR 诊断、2 个 locations**。原书及三个引擎的六份导出均保留完全相同的诊断/位置，与上游回归吻合。

### Gutenberg 版复验

- 同一前述散列样本在 5.3.0 严格路径三引擎通过，原/未改/编辑均 **0 fatal / 0 error / 0 warning**，无需允许基线错误标记。
- 5.4.0 对其原书和六份导出仍报告相同 **1 条 ERROR、1 个位置**。SVG 包装封面不显示的产品限制仍存在，版本交叉核对不会解决预览显示问题。

### 复现与保留结果

```bash
EPUBCHECK_JAR='/absolute/path/to/epubcheck-5.3.0/epubcheck.jar' \
EPUB_ACCEPTANCE_FILE='/absolute/path/to/standard-alice.epub' \
EPUB_ACCEPTANCE_QUERY='Alice was beginning' \
npm run test:e2e:external -- --output='/safe/local/path/standard-alice-5.3'
```

一次只验证一种样本/版本，输出分目录以免覆盖旧结果。不要把临时 JAR、下载包、书籍或完整报告入仓库。默认严格 5.4.0 报错时仍失败；5.3.0 只是本轮交叉证据，不自动回退检查器。

失败保留：首次 Standard 下载链接返回捐赠提示 HTML，误以 EPUB 检查得两个 ZIP fatal；按网页明确的 meta refresh 下载后得到真实 EPUB。Standard 首轮外部三引擎因目录项和文件项同 title，测试选择器严格冲突失败；改为 `.file-item` 后通过，没有选取任意首项或更改产品。一次交叉脚本误以为 JSON 应与文本输出一样计两个错误，实际是一个消息含两个位置；已更正并补三项诊断分组/截断单测，未减少核对位置。

独立阅读器仍未完成：本机未发现 Calibre / ebook-viewer / Foliate / GNOME Books；没有安装新阅读器，也未把编辑器再导入当作独立阅读器。真实中文输入法/Mac、多部作品、大书/长时间阅读和长期存储验收仍保留。

## 2026-10-03 内嵌 SVG 提示复验

本轮产品把被过滤的内嵌 SVG 替换为明确的不可编辑提示，并排除子树中的 XHTML 样式/样式链接。**SVG 本身仍不显示**，不是封面渲染支持。外部脚本新增 `initialSvgNotices` 汇总，并逐项检查初始提示可见且文字准确。

- 同散列 Gutenberg 样本三引擎初始各有 **1 个可见提示**，img 仍为 0；封面不再无说明地空白。
- 同散列 Standard 样本三引擎初始 **0 个提示**，目标章 3 张 PNG 实际加载成功，不把没有提示当作全部资源显示完整。
- 两份样本各三引擎通过，共 6 次；使用显式 5.3.0 严格路径，原/未改/编辑均零 fatal/error/warning，未修改条目字节保真、目标局部修改和再导入一致。默认 5.4.0 不变；本轮没有重新进行 5.4.0 版本交叉，前节结果为上一轮记录。
- 本机隔离结果目录为 `/tmp/opencode/epub-editor-tyc-temp/external-svg-notice-gutenberg` 和 `external-svg-notice-standard`，不提交书籍或完整报告。独立阅读器及其他人工验收仍未完成。

## 2026-10-03 第二部作品与导入等待复验

后续进展：同散列原书与这些导出在独立 EPUB.js 0.3.93 渲染引擎完成 27 次三浏览器自动检查，含 SVG 包装封面/正文图片/编辑标记及章节导航；详见 [独立引擎验收](INDEPENDENT-READER-ACCEPTANCE.md)。不再把所有独立渲染验证都称为未完成，但完整桌面阅读器人工验收仍未完成。

### Frankenstein 样本

- [来源页](https://www.gutenberg.org/ebooks/84)，[EPUB 3 下载](https://www.gutenberg.org/ebooks/84.epub3.images)，作者 Mary Wollstonecraft Shelley，来源标注 Public domain in the USA，其他地区仍需核对使用权。
- 本机文件 `/tmp/opencode/epub-editor-tyc-temp/pg84.epub`，474,733 bytes、41 非目录条目、32 spine 项，SHA-256 `b82b1ad5cdd15439ab99e864741a0343f107adc796ce4326e44235a3f6f558a7`，package version 3.0。下载内容可能更新。
- 查询 `You will rejoice`，首处目标 `OEBPS/7573587683849186817_84-h-2.htm.xhtml`，UTF-16 [786,802)，替换仍为查询加 ` [EPUB editor acceptance]`。三引擎资源条目字节保真、局部修改精确、再导入一致。
- 显式 5.3.0 严格路径：原书/未改/编辑均零 fatal/error/warning，最终三引擎 3 次通过。初始各 1 个可见 SVG 提示、img 0，目标章 img 0；不能据此宣称 SVG 封面已显示。
- 5.4.0 对原书和六份最终导出均 0 fatal / 1 ERROR / 0 warning，完整消息/位置相同：RSC-005、`OEBPS/toc.xhtml` 第13行第72列 aria-label。与已确认导航 ARIA 回归吻合，无新增诊断，但未通过该版本检查器。

### 等待漏洞与旧样本复验

首轮 Frankenstein 导出套件三引擎通过，但初始 SVG 提示记为 Chromium 0 / Firefox 1 / WebKit 0。调查发现 setInputFiles 不等待异步导入，旧示例的“预览已同步”和 iframe ready 会先满足测试。该轮初始数量不作为书籍显示结论；不将测试等待漏洞推断为产品代次保护失败。

脚本现先确认导入书籍 spine[0] 的 active 文件按钮，再等待同步和 iframe ready。无固定延迟，产品代码不变。最终各三引擎复验：

| 样本 | 初始 SVG 提示 | 初始加载 img | 目标章加载 img | 5.3.0 严格验收 |
| --- | --- | --- | --- | --- |
| Gutenberg Frankenstein | 1 | 0 | 0 | 3 次通过 |
| Gutenberg Alice | 1 | 0 | 0 | 3 次通过 |
| Standard Alice | 0 | 1 | 3 | 3 次通过 |

Standard 初始 img=1 更正旧记录的 0，实际图片已加载；不宣称整个阅读体验完整。三份发行样本涉及两部作品，共 9 次最终外部验收，不累计首轮/中间复跑。原/未改/编辑的 5.3.0 结果均零 fatal/error/warning；本轮只有 Frankenstein 再做六份最终导出的 5.4.0 交叉，Alice 的 5.4.0 结论仍是前轮记录。

```bash
EPUBCHECK_JAR='/absolute/path/to/epubcheck-5.3.0/epubcheck.jar' \
EPUB_ACCEPTANCE_FILE='/absolute/path/to/pg84.epub' \
EPUB_ACCEPTANCE_QUERY='You will rejoice' \
npm run test:e2e:external -- --output='/safe/local/path/frankenstein-5.3'
```

本机首轮结果目录 `external-frankenstein-5.3`，最终 `external-frankenstein-5.3-final`；旧样本复验 `external-import-wait-gutenberg`、`external-import-wait-standard`，均在 `/tmp/opencode/epub-editor-tyc-temp/` 下，不上传书籍或完整报告。独立阅读器、真实输入法/Mac、大书和长期存储仍未完成；本轮不安装额外阅读器、不切换默认检查器。

## 2026-10-03 长篇、多章节 War and Peace 扩展验收

- [来源页](https://www.gutenberg.org/ebooks/2600)，[EPUB 3 下载](https://www.gutenberg.org/ebooks/2600.epub3.images)，Leo Tolstoy，Aylmer/Louise Maude 英译，来源标注 Public domain in the USA，其他地区仍须核对使用权。本机原书 `/tmp/opencode/epub-editor-tyc-temp/pg2600.epub`，不提交文件。
- 原书 1,832,521 bytes、377 非目录条目，解压总量 4,353,104 bytes；SHA-256 `0353122c5a554193a8a777d8156e7a02d9c2014cce90b26891e2057edd30556c`，package version 3.0。**368 个 spine 条目、369 个 XHTML，共 4,022,955 UTF-16 字符**；最大单文件 50,534 字符，是 toc.xhtml，不是接近 100 万字符边界的大单章。spine 项数不等同于作品的人类章节数。
- 查询/搜索均 `Prince Andrew`，首处编辑目标 `OEBPS/4223234749932403930_2600-h-4.htm.xhtml`，UTF-16 [758,771)，仍只附加验收标记。搜索显示 200 个源码行且明确截断；第 7 项在另一文件，上一回第 6 项/下一返回第 7 项的序号、路径及下载源码均正确。只验证受限报告和上述往返，不宣称扫描/展示了全书所有匹配。
- 最终三引擎 **3 次扩展验收通过**：原/未改/编辑在显式 EPUBCheck 5.3.0 下均零 fatal/error/warning；真实草稿原字节指纹正确、单处修改和摘要一致，刷新恢复源码完全相同、空撤销/重做历史；恢复后导出的未改条目字节保真，编辑仅目标补丁，再导入文件名/源码核对正确。初始 1 个 SVG 提示，封面仍不渲染，不宣称全书显示完整。
- 默认 5.4.0 交叉核对原书和六份导出：均 0 fatal / 1 ERROR / 0 warning，完整 RSC-005 消息/位置相同，`OEBPS/toc.xhtml` 第13行第72列 aria-label，与已知上游回归吻合。未修改检查器默认、过滤诊断或扩大安全上限。

```bash
EPUBCHECK_JAR='/absolute/path/to/epubcheck-5.3.0/epubcheck.jar' \
EPUB_ACCEPTANCE_FILE='/absolute/path/to/pg2600.epub' \
EPUB_ACCEPTANCE_QUERY='Prince Andrew' \
EPUB_ACCEPTANCE_WORKFLOW=1 \
npm run test:e2e:external -- --output='/safe/local/path/war-and-peace-workflow'
```

### 单次阶段耗时（毫秒，不是性能门槛）

同一台本机、3 workers 并行的单次观测，不计算平均/分位数，不测峰值内存，不把差异归因于浏览器性能：

| 阶段 | Chromium | Firefox | WebKit |
| --- | ---: | ---: | ---: |
| 导入及首章预览就绪 | 993 | 1541 | 1215 |
| 搜索及跨文件往返（含三次源码下载核对） | 3558 | 8761 | 5005 |
| 未改导出及字节/EPUBCheck 核对 | 9454 | 10526 | 10047 |
| 保存、刷新、读库、恢复及源码核对 | 1725 | 3823 | 2667 |
| 恢复后编辑导出及字节/EPUBCheck 核对 | 10674 | 7158 | 8944 |
| 再导入、文件名及源码核对 | 1619 | 2188 | 1800 |

工具/书籍资源/进程并行调度和测试断言都影响耗时；没有对整本长期翻阅、接近 ZIP/单章/扫描预算的文件或更弱 PC 作外推。

本机结果 `/tmp/opencode/epub-editor-tyc-temp/external-war-and-peace-workflow`。扩展功能另用 `public/demo.epub` / `原始文字`、默认严格 5.4.0 三引擎 **3 次通过**，输出 `external-workflow-fixture`；省略扩展标记的原流程 Chromium **1 次通过**，输出 `external-workflow-default`。两项夹具范围不算真实长篇样本，不累计为更多书籍。

本轮首轮均通过，产品代码未改；新增的可选流程、阶段观测和再导入身份核对只作用于测试。War and Peace 没有重跑独立 EPUB.js 或完整桌面阅读器；真实配额耗尽、长期存储、中文输入法/Mac、极限规模/低配 PC 和全书显示验收仍未完成。

## 2026-10-03 SVG 外层限制说明复验

此前 iframe 内的 SVG 提示可被书内 CSS 隐藏。产品现在在阅读面板外另显示此份预览的占位数量/限制，不受书内 CSS 影响；未同步时明确数量属于旧有效预览，切章/项目替换/草稿恢复重新生成。**仍不渲染 SVG**，数量不等于全章/全书 SVG 资源数或 CSS 可见数。常规浏览器回归专门验证内层提示隐藏、外层说明可见，以及嵌套/命名空间/丢弃子树和过期任务边界；不改变书籍源码、资源或安全预算。

本轮用上述既有散列原书（不重新下载）在显式 EPUBCheck 5.3.0 严格路径复验，外部脚本在 iframe 就绪后新增外层说明核对。有占位时说明可见且数字/文字准确，无占位时不显示，原先的内层可见性/字节/诊断断言保留：

| 发行样本 | 初始占位/外层说明 | 初始/目标章加载 img | 扩展流程 | 三引擎结果 |
| --- | --- | --- | --- | --- |
| Gutenberg Alice | 1 / 可见、数量1 | 0 / 0 | 未启用 | 3 次通过 |
| Standard Alice | 0 / 不显示 | 1 / 3 | 未启用 | 3 次通过 |
| Gutenberg War and Peace | 1 / 可见、数量1 | 0 / 0 | 搜索及草稿刷新恢复 | 3 次通过 |

- 三份发行样本涉及两部作品，共 **9 次本轮复验**，不是更多新书籍。原/未改/编辑均在5.3.0下零 fatal/error/warning；未改条目解压字节保真、只改目标一处，重新导入文件名/实际源码及空历史正确。War and Peace 仍显示200项受限结果、跨章上一/下一和真实 IndexedDB保存/刷新恢复通过。
- 本机结果在 `/tmp/opencode/epub-editor-tyc-temp/` 下的 `external-svg-outer-gutenberg`、`external-svg-outer-standard`、`external-svg-outer-war-and-peace`。命令沿用前文，前两者不设置扩展标记，后者设置 `EPUB_ACCEPTANCE_WORKFLOW=1`；每次构建、各3 workers、无重试，与开发/完整生产大套件分开。
- 本轮没有复跑 Frankenstein、5.4.0版本交叉或独立 EPUB.js；前轮5.4.0诊断结论仍是历史结果，不替新导出宣称已完成该版本检查。默认5.4.0和严格拒绝策略未改，没有过滤已知误报。
- 普通图片封面/目标PNG与SVG限制说明的有限检查不等于全书显示或完整桌面阅读器验收；真实输入法/Mac、配额耗尽/长期存储和极限规模仍未完成。

## 2026-10-03 CSS 修复后的代表样本复验

本轮修复导入CSS自定义属性二次解析选项和累计预览预算错误分类，安全上限不变；合成边界方法见 [CSS展开验收](CSS-EXPANSION-ACCEPTANCE.md)。另外复验一份既有真实样本，不重新下载或增加作品：

- Standard Alice仍为上文SHA-256 `8f957fd0c7fabc290f8a423ea2f9a2d2215291514f5f9959d23cbb91f4bc0c7f`，18,398,848 bytes、118非目录条目、20spine项。查询 `Alice was beginning`，首处目标 `epub/text/chapter-1.xhtml`、UTF-16 [718,737)，仍只附加 ` [EPUB editor acceptance]`。
- 每次构建、独立4173服务、3 workers、无重试，与完整开发/生产大套件分开。本轮首轮三引擎 **3次通过**；显式5.3.0严格路径，原/未改/编辑均0fatal/error/warning，初始img=1/无SVG占位，目标章3张PNG实际加载。未改条目字节保真、目标只改指定一处、再导入文件名/全文及空历史通过，无外部网络请求；未启用搜索/草稿扩展。
- Python另外对本轮6份导出逐个解压条目核对，编辑文件严格等于原字节只在首次查询后追加标记，其余117条目字节保持原样；9份原/未改/编辑检查报告均版本5.3.0、零fatal/error/warning。不是新增书籍、独立阅读器或全书显示验收。
- 本轮**未复跑该书5.4.0交叉、其他三份发行样本或独立EPUB.js**；前文5.4.0已知诊断与阅读器结果保持历史记录，不替新导出宣称已检查。默认5.4.0与严格拒绝策略不变，没有过滤错误或自动回退检查器。人工阅读器、真实输入法/Mac、配额/长期存储及更大资源/内存仍未完成。
- 本机结果：`/tmp/opencode/epub-editor-tyc-temp/external-css-standard`，不上传书籍/完整报告。

```bash
EPUBCHECK_JAR='/absolute/path/to/epubcheck-5.3.0/epubcheck.jar' \
EPUB_ACCEPTANCE_FILE='/absolute/path/to/standard-alice.epub' \
EPUB_ACCEPTANCE_QUERY='Alice was beginning' \
npm run test:e2e:external -- --reporter=dot --output='/safe/local/path/external-css-standard'
```

## 2026-10-04 ZIP 导出最终检查后的代表样本复验

本轮产品在每份生成ZIP后重查安全上限，只对完整目录核对后的压缩比违规条目一次STORE回退，再检查失败仍拒绝；不改输入预算或原资源字节。合成300/+1往返方法见 [压缩比验收](ZIP-RATIO-ACCEPTANCE.md)。

- 复用上述Standard Alice同SHA-256原书 `8f957fd0c7fabc290f8a423ea2f9a2d2215291514f5f9959d23cbb91f4bc0c7f`，18,398,848 bytes/118非目录条目/20spine，不重新下载或增加书籍数。查询、编辑目标与[上一轮](#2026-10-03-css-修复后的代表样本复验)一致，仅在首处附加验收标记。
- 首轮三引擎 **3次通过**，每次构建/独立4173/3 workers/无重试，与完整开发/生产大套件分开。显式EPUBCheck5.3.0严格路径，原/未改/编辑均0fatal/error/warning；未改118条目字节保真，编辑仅目标XHTML一处；初始1张图片/无SVG说明、目标章3张PNG实际加载、再导入新文件名/全文/空历史均正确，无外部HTTP(S)请求。未启用搜索/草稿扩展，不借此宣称全书显示或长期存储完成。
- Python另外对三引擎6份新导出逐条CRC/字节核对，编辑严格等于原资源首处追加标记、其余117条目不变；9份原/未改/编辑报告版本均5.3.0、全部零fatal/error/warning。不是新增样本、独立阅读器或额外常规浏览器用例。
- 本轮未复跑该样本5.4.0交叉、其他三份发行样本或独立EPUB.js，前文5.4.0已知诊断仍为历史记录；默认5.4.0与严格策略未改，不自动回退或过滤已知诊断。人工阅读器、真实输入法/Mac、真实配额/长期存储与更大资源/内存仍保留。
- 证据仅留本机 `/tmp/opencode/epub-editor-tyc-temp/external-zip-ratio-standard`，不提交原书/导出/完整报告/trace；命令沿用前节，将输出目录改为新的安全位置。
