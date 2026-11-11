# EPUB 预览显示 picture 的回退图片

2026-11-12，第七十九轮。阅读预览保留 `<picture>` 容器，使其中通过现有书内资源检查的 `<img src>` 可以显示。预览只使用回退图，候选 `source` 和 `srcset` 保留在原文及导出内容里。见 [HTML picture 结构](https://html.spec.whatwg.org/multipage/embedded-content.html#the-picture-element)。

旧版 Chromium 复现整张回退图消失。Chromium、Firefox 和 WebKit 均核对了浏览器实际解码的书内 PNG、候选过滤、完整 CRLF 源码备份和干净的撤销历史。构建、47 项相关单元测试及 60 项正式包浏览器检查通过，浏览器检查约 23 秒。真实阅读器的响应式候选选择留待人工验收。
