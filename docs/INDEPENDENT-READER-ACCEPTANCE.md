# 独立渲染引擎验收

## 范围与结论（2026-10-03）

使用与编辑器无关的 **EPUB.js 0.3.93** 打开真实 EPUB，未调用编辑器的 importEpub、buildPreview 或重新导入逻辑。三份发行样本（两部作品）× 原书/未改导出/编辑导出 × Chromium/Firefox/WebKit，**27 次最终检查通过**。

这是独立 EPUB 渲染引擎的自动检查，**不是 Calibre、Apple Books、Thorium 等完整桌面阅读器人工验收**，也不是 EPUB 规范合格、全书排版或长期阅读体验的证明。正式阅读器人工验收仍保留。

## 本机隔离与工具来源

- [EPUB.js 项目](https://github.com/futurepress/epub.js)，[npm 0.3.93 元数据](https://registry.npmjs.org/epubjs/0.3.93)，BSD-2-Clause。下载官方 npm tarball 后核对 registry 发布的 SHA-512 integrity：`sha512-c06pNSdBxcXv3dZSbXAVLE1/pmleRhOT6mXNZo6INKmvuKpYB65MwU/lO7830czCtjIiK9i+KR+3S+p0wtljrw==`，只在临时目录解压，无 npm 安装/生命周期脚本。
- 浏览器包 `dist/epub.min.js` SHA-256：`06eae15745107b4aa508c95538275251f69bfb9f1175621fc458d9f42ed082d4`。提供本项目已有的 JSZip 3.10.2 浏览器包和 Playwright 1.63.0 驱动；共享 ZIP 库和浏览器环境，**不是完全独立的 ZIP 解码实现**。
- 临时 HTTP 服务仅监听 127.0.0.1、随机端口，只提供阅读壳、上述两个脚本和当前书籍；所有三引擎依次运行，测试结束关闭服务/页面/浏览器。未接入编辑器的 IndexedDB 草稿或应用源。
- `allowScriptedContent:false`，核对阅读 iframe sandbox 不含 allow-scripts。页面 CSP 限制图片/字体为 blob/data，框架为 blob，网络为本机源，记录外部 HTTP(S) 请求并拒绝；本轮无页面脚本异常、无外部请求。不把第三方引擎宣称为编辑器同等级安全沙箱，也不使用它打开不可信私人书籍。
- 引擎库、脚本、书籍、截图与完整 JSON 只放 `/tmp/opencode/epub-editor-tyc-temp/independent-reader/`，不入仓库、不加入 npm 依赖或常规套件。输出可能含完整正文与封面，不上传。临时脚本 `check.mjs` 为一次性本机工具，不是仓库可移植命令；迁移到 Mac 后须重新准备和复验。

## 验证方法

1. 读取前轮编辑器验收产生的各引擎对应 `unchanged.epub` / `edited.epub`，原书单独读取；每个输入 SHA-256 核对与外部验收汇总一致，不把别的导出或重新打包文件当成验证对象。
2. 将完整字节作为 ArrayBuffer 传给 ePub，使用 blobUrl 资源替换；等待 book.ready，按 `scrolled-doc` 渲染，视口 1200×900、阅读区域 1100×800。
3. 核对 spine 项数与前轮记录一致，目录非空。打开首个阅读章节，核对普通 img 与 SVG image 的归档内 blob URL、图片可解码且 naturalWidth/Height > 0、元素布局宽高 > 0。
4. 定位前轮编辑目标：原书和未改导出存在原查询、没有验收编辑标记；编辑导出包含查询加 ` [EPUB editor acceptance]`。核对目标章图片同样可解码并有布局尺寸。
5. 通过引擎 display API 打开下一章节，再返回目标章；取一个可解析的目录 href 打开并核对章节索引，再返回。此为引擎导航 API 验证，不是桌面应用按钮、目录点击或逐页翻页的人工验收。
6. 保存每例目标章和封面截图、输入散列、spine/目录数、图片原始及布局尺寸、导航目标、sandbox 和错误/请求记录。选看 Chromium 的编辑后 Frankenstein 目标章、Standard Alice 目标章以及 Gutenberg Alice SVG 封面截图：正文编辑标记、兔子插图和 SVG 包装封面确实可见。未逐张人工评审全部截图，也未遍历全书每章/插图。

## 样本结果

来源、使用权、原书 SHA-256 和编辑目标见 [外部 EPUB 验收](EXTERNAL-EPUB-ACCEPTANCE.md)。本轮使用该文档已验收的相同散列样本与导出：

| 样本 | spine 项数 | 首章封面 | 编辑目标图片 | 本轮次数 |
| --- | --- | --- | --- | --- |
| Gutenberg Frankenstein #84 | 32 | 1 个 SVG 包装、1 张内嵌图片正常加载 | 0 | 9 |
| Gutenberg Alice #11 | 15 | 1 个 SVG 包装、1 张内嵌图片正常加载 | 0 | 9 |
| Standard Ebooks Alice | 20 | 1 张普通 img 正常加载 | 3 张 PNG 正常加载 | 9 |

原书、未改导出和编辑导出在三个引擎均能打开上述封面、目标章和导航目标。Gutenberg 的 SVG 封面在 EPUB.js 能显示，支持“编辑器限制只作用于派生预览，导出仍保留原有 SVG/图片资源”的判断；**不改变编辑器仍只显示 SVG 提示的产品限制**。

本轮未重新执行 EPUBCheck；上述输入的 5.3.0 严格零错误及 5.4.0 ARIA 交叉诊断为前轮记录，不能把独立引擎渲染成功替代规范检查。

## 失败与未完成事项

- 临时脚本首轮错误地从 Contents.section.href 读取章节，EPUB.js Contents 实际只带 sectionIndex；立即抛 TypeError，未计通过。改为通过 book.spine.get(sectionIndex) 核对 href 后通过，未放宽文字/导航/资源条件。
- 加入图片布局尺寸、目录目标导航和封面截图后最终重跑 27 次通过；不累计前一版脚本重复运行。
- 本轮只提交验收事实/方法文档，不改产品或常规测试；未重复运行常规单元、开发/生产全套。最新常规通过基线仍为 291 项单元/集成、191 项开发 Chromium、573 次生产三引擎。
- Calibre/Apple Books 等桌面阅读器人工操作、真实中文输入法/Mac、大书/长期存储、全书排版与无障碍体验仍未验收；历史自然 React 警告/位置波动未新增根因结论。
