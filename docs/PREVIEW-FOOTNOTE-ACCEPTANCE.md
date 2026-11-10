# 阅读预览保留脚注正文

2026-11-10，第六十七轮。执行前提交为 [5c87d1d](https://github.com/TYC1211/epub-editor/commit/5c87d1de63eff9587b6a28b8a969eb2e79d1ea07)。

EPUB 可以用 `<aside epub:type="footnote">` 标记单条脚注。此前阅读预览会跳过整个 `<aside>`，从正文点进脚注时找不到目标，脚注文字及返回链接也消失。见 [EPUB 结构语义词汇](https://www.w3.org/TR/epub-ssv/#footnote)。

[预览元素清单](../src/core/preview.ts)现在保留 XHTML `<aside>`，容器内的内容继续按既有预览规则处理。预览中的脚注显示为正文中的区块，脚注引用与返回链接走现有的书内锚点导航。

## 定向验证

| 阶段 | 实际结果 |
| --- | --- |
| 旧版 Chromium | 合成 EPUB 通过应用基础检查。点正文引用后，预览找不到 `aside#note-1` 和脚注文字，回归按预期失败。 |
| 样本校验 | EPUBCheck 5.4.0 对相同脚注结构的合成 EPUB 报告 0 错误、0 警告。 |
| 相关单元 | 4 个文件共 46 项通过。 |
| 修复后正式包 | 构建通过。Chromium、Firefox、WebKit 各 22 项，共 66 次通过（浏览器 24.658 秒），6 workers、零重试。 |

[新增回归](../tests/browser/navigation.spec.ts)实际点击正文引用，确认首屏外的脚注完整滚入视口并被选中。聚焦返回链接后按 Enter 回到正文原引用。测试核对应用地址、章节和书籍未修改状态，并将下载的 XHTML 源码逐字与导入样本比较。专项另外覆盖 EPUB 导入导出、普通锚点和 SVG 隔离。

本轮验证范围为应用内的章内脚注及上述合成样本。真实书籍、独立阅读器的脚注显示和弹窗行为继续按[项目进展](PROJECT-STATUS.md)人工验收。

报告、日志、合成 EPUB 和旧版失败轨迹保存在本机 `local-evidence/preview-footnote-round67-20261110/`。归档回读核对了 26 个文件共 1,492,433 字节及一份轨迹 ZIP 的成员 CRC，清单 SHA-256 为 `07d086d8e098a2e4f8a93f0f987ad562b55e75fcabe323ca3aee377d475c1fe7`。
