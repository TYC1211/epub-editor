# 阅读预览保留注音和注释

2026-11-11，第七十一轮。执行前提交为 [ad0d31a](https://github.com/TYC1211/epub-editor/commit/ad0d31a1be206c43b87912b5fbdf5c321cfff919)。

旧预览丢弃 `<ruby>` 时，会连同被注音的正文、`<rt>` 注音和 `<rp>` 回退标点一起移除。预览现在保留这三个元素，让浏览器排列正文和注音，并处理回退标点。见 [HTML 的 ruby 排版规则](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-ruby-element)。

| 验证 | 结果 |
| --- | --- |
| 旧版 Chromium | 导入含注音的 EPUB 后，「前文汉字（hàn zì）后文。」在预览中只剩「前文后文。」。 |
| 相关单元 | 4 个文件共 46 项通过。 |
| 修复后正式包 | 构建通过。Chromium、Firefox、WebKit 各 16 项，共 48 项通过（浏览器 22.912 秒）。 |

[新增用例](../tests/browser/previewRendering.spec.ts)核对 EPUB 样本中的正文和拼音，确认浏览器按注音布局渲染 `<ruby>` 和 `<rt>`，并隐藏 `<rp>` 中的备用括号。下载源码与导入内容逐字一致。本轮覆盖标准 `<ruby>`、`<rt>`、`<rp>` 标记，验证范围为应用预览及合成 EPUB 样本。真实书籍和独立桌面阅读器按[项目进展](PROJECT-STATUS.md)验收。

测试报告、日志和旧版失败轨迹保存在本机 `local-evidence/preview-ruby-round71-20261111/`。归档回读核对了 23 个文件共 599,120 字节及一份轨迹 ZIP 的成员 CRC，清单 SHA-256 为 `1d1b5faee94969b85f6a97599c9ec83c067ace29a63b73a047623977bfe31b70`。
