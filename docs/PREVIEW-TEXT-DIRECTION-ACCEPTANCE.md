# 阅读预览保留文本方向

2026-11-11，第六十九轮。执行前提交为 [48cb1d0](https://github.com/TYC1211/epub-editor/commit/48cb1d05e093bd8bcab408b8433614379845f191)。

旧预览只在正文子元素上保留小写 `dir="rtl"`。在从右向左的章节里，明确标为 `ltr` 或 `auto` 的段落和行内文字因此会继承父级方向。[预览生成器](../src/core/preview.ts)现在保留 XHTML 元素的 `dir` 原值，由浏览器处理显式方向、自动判断和继承。见 [HTML 文本方向规则](https://html.spec.whatwg.org/multipage/dom.html#the-dir-attribute)。

| 验证 | 结果 |
| --- | --- |
| 旧版 Chromium | 新增用例复现。`ltr`、`LtR` 和 `auto` 属性丢失，三处原本应从左向右显示的文字变成从右向左。 |
| 相关单元 | 4 个文件共 46 项通过。 |
| 正式包首批 | 构建通过。Chromium、Firefox、WebKit 共执行 42 项，38 项通过、4 项超时。Mac 休眠记录覆盖 13:28:28 到 13:38:24，四份超时轨迹均保留。 |
| 超时复验 | 在机器保持唤醒时，只复跑首批超时的 Firefox 3 项和 WebKit 1 项，均通过（9.922 秒）。复验构建的应用产物与首批一致。 |

[新增用例](../tests/browser/previewRendering.spec.ts)在 EPUB 与独立 XHTML 中核对正文的继承方向、`ltr` 和 `LtR` 覆盖，以及首个强方向字符为拉丁字母或阿拉伯字母时的 `auto`。三种引擎均已通过此用例，两种模式的下载源码均与导入内容逐字一致。验证范围为应用预览及上述合成样本，真实书籍和独立桌面阅读器继续按[项目进展](PROJECT-STATUS.md)验收。

测试报告、睡眠记录和失败轨迹保存在本机 `local-evidence/preview-text-direction-round69-20261111/`。归档回读核对了 40 个文件共 5,002,647 字节及五份轨迹 ZIP 的成员 CRC，清单 SHA-256 为 `e4e8e8081f8e7a1be8b9ecea4388533c0bfbf229a88b1055f4b37520c14658d6`。
