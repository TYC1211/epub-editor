# 书内空片段链接回到章首

2026-11-10，第六十六轮。执行前提交为 [8705b23](https://github.com/TYC1211/epub-editor/commit/8705b230f3dc27e4b963bc1f3dc4d1d480817eda)。

带空片段的 `#` 和 `two.xhtml#` 明确指向目标章节开头。普通文件切换及不带 `#` 的书内链接继续恢复该章上次阅读位置。此处采用 HTML 预览对空片段的章首语义。见 [HTML 标准的片段定位规则](https://html.spec.whatwg.org/multipage/browsing-the-web.html#selecting-the-indicated-part)。

[书内引用解析](../src/core/paths.ts)保留空片段和缺省片段的区别。[阅读预览](../src/components/ReadingPreview.tsx)给章首请求单独的导航编号，[预览桥](../src/core/previewBridge.ts)复用已有的章首滚动和完成确认。已完成的导航继续走已有的位置恢复流程。

## 定向验证

| 阶段 | 实际结果 |
| --- | --- |
| 旧版 Chromium | 真实点击 `#` 后停在 3341 像素，点击 `two.xhtml#` 后恢复到 850 像素。普通 `two.xhtml` 正常恢复 850 像素。前两项用例断言按预期失败。 |
| 相关单元 | 5 个文件共 57 项通过。覆盖片段解析、目录目标、章首导航去重和预览位置恢复。 |
| 修复后正式包 | 构建通过。Chromium、Firefox、WebKit 各 24 项，共 72 次通过（浏览器 25.530 秒），6 workers、零重试。 |

[浏览器回归](../tests/browser/navigation.spec.ts)先将第二章滚动到 850 像素，等待位置报告，再返回第一章。普通跨章链接仍恢复 850 像素，带空片段的同章和跨章链接均回到 0 像素。回归还核对了书籍未修改状态和应用地址。验证范围为合成 EPUB、应用预览及定向套件。真实书籍和独立桌面阅读器继续按[项目进展](PROJECT-STATUS.md)验收。

报告、日志和旧版失败轨迹保存在本机 `local-evidence/preview-empty-fragment-round66-20261110/`。归档回读核对了 37 个文件共 5,797,318 字节及一份轨迹 ZIP 的成员 CRC，清单 SHA-256 为 `eba86c6b6cb1188475feb8b23d7bbc0e40563a3e73b9a62a108542352cb24110`。首次类型检查发现浏览器夹具的回调参数有误，修正后才开始旧版浏览器对照，两次日志分别留存。
