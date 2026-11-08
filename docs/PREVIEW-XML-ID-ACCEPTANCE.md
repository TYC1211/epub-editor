# 阅读预览的 `xml:id` 锚点

2026-11-08，第五十六轮。执行前提交为 [daa175e](https://github.com/TYC1211/epub-editor/commit/daa175ec30c4df9cf5acbf2bcb31b5ca942328e4)。

## 行为

书籍基础检查会识别 `xml:id`，阅读预览现在也能定位到已保留的 XHTML 元素上的这类锚点。预览复制正文元素时，优先使用普通 `id`，缺少时将 XML 命名空间中的 `id` 映射为预览的 HTML `id`。已有的链接处理据此滚动并选中目标。

## 定向验证

| 阶段 | 实际结果 |
| --- | --- |
| 旧版 Chromium | 新增用例复现（7.410 秒）。基础检查通过，书内链接打开第二章，预览滚动位置仍是 `0`，目标标题在首屏之外。 |
| 修复后构建 | `npm run build` 通过（0.623 秒）。 |
| 相关单元 | `epub.test.ts`、`previewBridge.test.ts` 和 `previewFrameRendering.test.ts` 共 39 项通过（0.658 秒）。 |
| 修复后浏览器 | 正式包 Chromium、Firefox、WebKit 各 16 项，共 48 次通过（23.050 秒），6 workers、0 重试。每个引擎运行 `navigation.spec.ts` 三项、`epub.spec.ts` 九项、`previewRendering.spec.ts` 三项和 `fragmentPositionCapture.spec.ts` 一项。 |

新增用例先通过书籍基础检查，再点击跨章链接。目标前有 40 段正文。用例核对滚动位置、标题完整进入视口及选中状态，并确认源码仍使用原 `xml:id`、书籍未标记修改、应用地址保持。既有用例覆盖普通 `id`、目录导航、滚动位置恢复、预览隔离和逐文件导出保真。

## 验收边界

本轮的 `xml:id` 映射限于隔离预览中按现有规则复制的正文元素。自动验证范围为上述单元和浏览器专项。真实阅读器、真实书籍和独立 EPUBCheck 仍按各自的验收记录评估，见 [项目进展](PROJECT-STATUS.md)。

报告、日志、源码身份和旧版失败轨迹保存在忽略的 `local-evidence/preview-xml-id-round56-20261108/`。归档回读核对了 42 个文件共 2,262,475 字节，以及旧版轨迹的 ZIP 成员 CRC。清单 SHA-256 为 `142c6a367897c4ce9531854b58244123106b951e20f65665cc1beae00474d2bf`。
