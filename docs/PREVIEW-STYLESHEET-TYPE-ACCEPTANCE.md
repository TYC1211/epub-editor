# EPUB 样式链接按类型参与预览

2026-11-21，第一百零五轮。修复声明为 `text/plain` 等非 CSS 类型的书内样式链接仍被加载的问题。这类链接还可能以标题抢占首选样式集，使后面的有效 CSS 被排除。现在先判断链接类型，再选择样式集及加载书内资源。依据为 [HTML 链接类型提示](https://html.spec.whatwg.org/multipage/semantics.html#processing-the-type-attribute) 和 [MIME 类型解析](https://mimesniff.spec.whatwg.org/#parse-a-mime-type)。

基线为 [第一百零四轮提交](https://github.com/TYC1211/epub-editor/commit/c6c434b8d782df78b5c45b7bed038fbce1a476b8)。新增 Chromium 用例在旧代码中失败：独立原生 iframe 使用后面的有效首选样式，编辑器却将非 CSS 链接应用到两个目标段落。保留此失败记录，不计入修复后的通过数。

| 验证范围 | 结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；EPUB、预览桥、正文批处理与帧渲染共 4 个文件、47 项通过，约 0.23 秒 |
| 正式包浏览器专项 | Chromium、Firefox、WebKit 各 45 项，共 135 项通过；6 workers、零重试、零跳过，约 47.2 秒 |
| 新增场景 | 每引擎 2 项：非 CSS 常驻／具名链接不生效、不抢占首选集；9 组类型值逐组核对独立原生 iframe 与预览结果 |
| 内容保真 | XHTML／两份 CSS 的 CRLF 原文保留；修改类型后，导出仅改该 XHTML，其余 ZIP 条目解压字节逐项一致；撤销恢复原始备份且无修改标记 |

类型处理范围：

- 省略类型时沿用 CSS 默认行为；`TEXT/CSS`、HTTP 空白及 `text/css; charset=utf-8` 等参数写法可用。只识别 MIME 主类型／子类型，不把参数文本当成新的类型。
- 非空值必须具有 `text/css` 的 MIME 主类型／子类型。`text/plain`、`image/svg+xml`、`text/cssx` 和不换行空格包围的类型不会进入预览。HTTP 空白限 TAB、LF、CR、SPACE，未采用会扩大范围的 Unicode 去空白。
- 显式空类型和仅含 HTTP 空白的类型保留现有 CSS 回退。原生 Chromium／Firefox 会应用，WebKit 会跳过；新增测试明确核对此差异，不宣称所有输入均与原生浏览器一致。

实现仅调整 [阅读预览](../src/core/preview.ts) 的外链样式筛选，不改内嵌 `style` 的类型处理。类型提示不代替实际资源检查：仍要求可解析的书内路径及 manifest 中的 `text/css`，并沿用禁用状态、样式集、媒体条件、安全清理和共享预算。基础检查的引用判断继续沿用原规则。独立 XHTML 不加载书内样式，CSP、原书脚本与远程资源隔离保持原约束。

浏览器范围为 [预览显示](../tests/browser/previewRendering.spec.ts) 全 39 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及远程样式／脚本拦截 1 项，每引擎 45 项。未收集两项 CSS 满额压力场景，未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；产物位于忽略目录 `test-results-production/round105-baseline/` 与 `test-results-production/round105-production/`。

本轮覆盖静态书内链接的预览适用性，不新增样式集切换界面、网络内容类型嗅探或完整 MIME 校验器。非法类型的浏览器容错仍可能不同；真实阅读器、中文输入法、系统剪贴板权限、低配性能和长期存储等人工验收继续保留。
