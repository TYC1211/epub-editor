# 阅读预览保留隐藏标记

2026-11-11，第七十三轮。旧版 Chromium 复现了 `hidden="hidden"` 容器中的段落被显示。现在阅读预览保留 XHTML 的 `hidden` 属性，由浏览器决定显示状态。见 [HTML 隐藏规则](https://html.spec.whatwg.org/multipage/interaction.html#the-hidden-attribute)。

EPUB 回归验证隐藏容器及其子段落、直接隐藏的段落、可见相邻段落和逐字相同的源码备份。构建、46 项相关单元测试及 Chromium、Firefox、WebKit 共 51 项定向回归通过，浏览器专项约 22 秒。验证范围为普通 `hidden` 状态及应用阅读预览。
