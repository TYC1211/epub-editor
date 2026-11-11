# 阅读预览保留有序列表编号

2026-11-11，第六十八轮。执行前提交为 [accb7ff](https://github.com/TYC1211/epub-editor/commit/accb7ff1b0750460bb4fee2d9b6475c9da2555a9)。

预览现在保留 `<ol>` 的 `start`、`reversed`、`type` 和 `<li>` 的 `value`。它们分别影响列表起点、编号方向、标记形式和单项编号，具体解析由浏览器完成。见 [HTML 有序列表规则](https://html.spec.whatwg.org/multipage/grouping-content.html#the-ol-element)和[列表项规则](https://html.spec.whatwg.org/multipage/grouping-content.html#the-li-element)。

## 定向验证

| 阶段 | 实际结果 |
| --- | --- |
| 旧版 Chromium | 起始编号丢失后均变为 1，倒序标记和单项改号也丢失。新增回归按预期失败。 |
| 样本校验 | EPUBCheck 5.4.0 对同结构合成 EPUB 报告 0 错误、0 警告。 |
| 相关单元 | 4 个文件共 46 项通过。 |
| 修复后正式包 | 构建通过。Chromium、Firefox、WebKit 各 21 项，共 63 次通过（浏览器 26.871 秒），6 workers、零重试。 |

[新增回归](../tests/browser/previewRendering.spec.ts)覆盖 EPUB 与独立 XHTML，核对原始属性、浏览器反射值、字母列表的样式及正文顺序。两种模式下载的源码均与导入内容逐字一致，撤销和重做保持为空。三引擎截图另行目视确认四组标记分别为 G／L／M、0／−2／0、−3／−4 和 3／2／1。

浏览器的 `li.value` 仅反射显式属性，未设置时返回 0，实际显示编号由浏览器计算。截图用于核对显示效果。自动验收限于上述合成样本及预览、书内导航和导出专项，真实书籍与独立桌面阅读器继续按[项目进展](PROJECT-STATUS.md)评估。

报告、日志、三引擎截图、合成 EPUB 和旧版失败轨迹保存在本机 `local-evidence/preview-ordered-lists-round68-20261111/`。归档回读核对了 31 个文件共 661,511 字节及一份轨迹 ZIP 的成员 CRC，清单 SHA-256 为 `cf152998733eff36091509473166d620e42c85bf24f64fb53b801e3b7428bc2d`。
