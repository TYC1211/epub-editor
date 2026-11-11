# 阅读预览保留双向文字

2026-11-11，第七十轮。执行前提交为 [901476e](https://github.com/TYC1211/epub-editor/commit/901476e55b21faba1c5e902dd80c17585ca5a054)。

旧预览会移除 `<bdi>`、`<bdo>` 及其中的文字。现在 EPUB 和独立 XHTML 的阅读预览保留这两个元素，由浏览器处理方向隔离和显式方向覆盖。见 [HTML 的 `bdi` 元素](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-bdi-element)和 [`bdo` 元素](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-bdo-element)。

| 验证 | 结果 |
| --- | --- |
| 旧版 Chromium | 新增用例复现。混排句子中的阿拉伯文和 `ABC` 从预览消失。 |
| 相关单元 | 4 个文件共 46 项通过。 |
| 修复后正式包 | 构建通过。Chromium、Firefox、WebKit 各 15 项，共 45 项通过（浏览器 23.188 秒）。 |

[新增用例](../tests/browser/previewRendering.spec.ts)在两种输入中核对完整句子、`bdi` 的自动方向与隔离、`bdo` 的 `dir="rtl"` 和方向覆盖。下载的源码与导入内容逐字一致。此次验证覆盖应用预览和上述合成样本，真实书籍及独立桌面阅读器继续按[项目进展](PROJECT-STATUS.md)验收。

测试报告、日志和旧版失败轨迹保存在本机 `local-evidence/preview-bidi-inline-round70-20261111/`。归档回读核对了 23 个文件共 549,242 字节及一份轨迹 ZIP 的成员 CRC，清单 SHA-256 为 `f10ca0872814b430a067092eca4cad8358c02c7d09c939836a5b364a93e5a6e3`。
