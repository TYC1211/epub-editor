# 阅读预览保留可选换行位置

2026-11-22，第一百零九轮。阅读预览保留 XHTML 的 `wbr`，让书内指定的可选换行位置参与浏览器排版。此前该元素被删除，作者关闭任意位置断行时，长单词或编号可能在预览中溢出。仅将元素加入既有允许列表，不插入空格、换行或软连字符。语义依据为 [HTML wbr 元素](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-wbr-element)。

基线为 [第一百零八轮提交](https://github.com/TYC1211/epub-editor/commit/c74de0401433daff3ba98e3337b78ad63b84ff5e)。新增 Chromium 用例在旧代码中失败：独立原生 HTML iframe 的窄段为两行，旧预览为一行溢出；宽段及无标记对照均为一行。保留此失败记录，不计入修复后的通过数。

| 验证范围 | 结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；EPUB、预览桥、正文批处理、帧渲染和 XHTML 共 5 个文件、70 项通过，约 0.24 秒 |
| 正式包浏览器专项 | Chromium、Firefox、WebKit 各 46 项，共 138 项通过；6 workers、零重试、零跳过，约 50.3 秒 |
| 独立原生排版对照 | 每引擎新增 1 项综合场景；8ch 窄段高度 48px、两片文字纵向相差 24px；16ch 宽段与无标记对照高度均为 24px、纵向差为零 |
| 内容与源码操作 | 三段文本始终为 `ABCDEFGHIJKL`；点击文字定位完整段落且仍需源码编辑；移除标记后窄段恢复单行，撤销恢复原布局及 CRLF 原文 |
| 导出与模式边界 | 导出仅改显式修改后的 XHTML，其余 ZIP 条目解压字节一致；原有自闭合拼写不由预览回写；独立 XHTML 保留标记和文字，继续忽略作者样式 |

排版用例明确设置等宽字体、24px 行高、`overflow-wrap:normal`、`word-break:normal`、`white-space:normal` 与关闭连字符。这样不会由编辑器默认的 `overflow-wrap:anywhere` 掩盖缺陷；只比较同一段内的文字相对纵坐标与段落高度，不比较不同 iframe 的全局位置。宽段保持一行，确认标记未被变成强制换行。

实现仅修改 [正文允许元素](../src/core/preview.ts)，复用 XHTML 命名空间、属性白名单、源码映射及安全样式处理。`wbr` 是空元素，符合 XML 的原始自闭合标签随源码、草稿和导出保留；派生 HTML 按浏览器空元素规则序列化。事件属性及伪造预览标记不获得许可，编辑判定、补丁、预算、CSP 与消息认证沿用。含标记的段落仍在源码侧编辑，不新增自动插入或调整断行的操作。

浏览器范围为 [预览显示](../tests/browser/previewRendering.spec.ts) 全 45 项及 `epub.spec.ts` 中既有远程样式／脚本拦截 1 项，每引擎 46 项。未重跑检查面板、CSS 共享预算及满额压力场景，也未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；产物位于忽略目录 `test-results-production/round109-baseline/` 与 `test-results-production/round109-production/`。

本轮覆盖有限的正常书写与排版对照，不代替完整 HTML 内容模型或全部字体、语言、双向文字和 CSS 换行组合的验证。真实阅读器、系统读屏、中文输入法、剪贴板权限、低配性能和长期存储等人工边界继续保留。
