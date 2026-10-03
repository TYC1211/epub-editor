# 本机外部 EPUB 验收

此命令为可选验收，不自动下载书籍，不加入常规浏览器套件。仅使用有权使用的无 DRM、可重排 EPUB 3，原文件不会被修改。它验证编辑器的生产包，不代替独立阅读器、真机输入法或大书验收。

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
- 原书与两份导出分别运行 EPUBCheck，比对错误/警告计数和完整诊断的 ID、严重性、消息、文件/行/列。原书有 fatal 一律失败；有 error 默认失败。
- 原书已有 error 时，只有明确设置 `EPUB_ACCEPTANCE_ALLOW_BASELINE_ERRORS=1` 才可做“原有诊断不变”验收。**这不代表原书或导出符合规范**，汇总 `conformant` 为 false，不自动修复原书。
- 页面加载期间若出现外部 HTTP(S) 请求则失败。初始预览中实际存在的 `img` 会检查加载；没有渲染图片时记录 0，不能据此宣称所有图片已显示。

## 输出和隐私

每个引擎在被 Git 忽略的 `test-results-external/` 中保存 `unchanged.epub`、`edited.epub`、三份 EPUBCheck JSON 及 `acceptance-summary.json`，失败时可能有 trace。**这些文件可能含完整书籍、正文、文件路径和页面内容，不要上传仓库或公开报告。** 只提交脱敏的来源、散列、结果和限制说明；会话 JSON、Git 和网页 IndexedDB 草稿仍是独立数据。

输出目录与常规开发/生产结果目录同级隔离，运行常规测试不清理外部结果。再次运行外部命令会覆盖该套件的输出；需要保留时自行备份到安全位置。不要把外部样本放入 `public/` 或提交实际书籍。

## 2026-10-03 公开样本记录

- 来源：[Project Gutenberg #11](https://www.gutenberg.org/ebooks/11)，[EPUB 3 下载地址](https://www.gutenberg.org/ebooks/11.epub3.images)。作品为 Lewis Carroll 的 *Alice's Adventures in Wonderland*；来源标注 **Public domain in the USA**，其他地区需自行核对使用权。
- 本轮下载文件 189,249 bytes、24 个非目录条目、15 个 spine 项；SHA-256：`4f81245d31380ac1d6eafb9a321e3691369bc70985736ae4bccf849a4f784036`。下载地址内容可能更新，应以散列区别样本，不视为固定测试夹具。
- 查询 `Alice was beginning`，目标 `OEBPS/4040227324556390537_11-h-1.htm.xhtml`；只替换该文件第一处字面匹配。
- EPUBCheck 5.4.0：原书及未修改/编辑导出均 **0 fatal / 1 error / 0 warning**，同一 `RSC-005` 位于 `OEBPS/toc.xhtml` 第 13 行第 72 列，原因是该位置的 `aria-label` 不被允许。没有新增诊断，但三份书籍都不能称为 EPUBCheck 合格。
- 最终三个引擎各 1 项全部通过：未修改导出所有条目字节一致；编辑导出仅指定 XHTML 局部文字改变；重新导入源码正确；正文加载不向外部源站请求资源。
- 限制：段落源码含换行，不满足安全阅读文字编辑条件，改用现有源码替换路径；封面是 SVG 包装，当前安全预览不显示该封面，初始渲染 `img` 数为 0。底层 JPG、SVG 包装 XHTML 和 CSS 等资源字节保留，不能把资源保真等同于显示完整。
- 失败记录：首轮三个引擎找不到满足条件的阅读编辑段落；第二轮误操作 PC 上隐藏的窄屏文件下拉框，三个引擎超时，改用可见文件列表。默认不允许已有错误时另跑 Chromium，按预期拒绝该样本；显式允许基线错误后最终三引擎导出/重新导入通过。未放宽产品安全规则或 EPUBCheck 诊断比较。
- 命令的严格零错误路径另用现有 `public/demo.epub` / 查询 `原始文字` 做 Chromium 冒烟，原/未改/编辑三份均 0 error / 0 warning，1 项通过；输出指定到本机临时目录，未覆盖公开样本结果。此夹具测试不算第二本真实书籍验收。
- 尚未完成：独立阅读器验收、规范合格的第二本真实样本、真实中文输入法/Mac、大书及长期浏览器存储验收。此轮没有修改产品代码。
