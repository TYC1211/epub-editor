# EPUB 阅读预览保留图片尺寸提示

2026-11-12，第八十四轮。预览保留可加载书内图片的 `width` 和 `height`。宽度提示可调整显示大小，两项配合时可提供浏览器的初始纵横比。默认预览以容器宽度为上限，并用自动高度保持已加载图片的自然比例。书内 CSS 可覆盖这些尺寸提示。仅有 `height` 时，默认预览仍使用自动高度。见 [HTML 图片尺寸属性](https://html.spec.whatwg.org/multipage/embedded-content-other.html#dimension-attributes) 和 [尺寸提示的渲染规则](https://html.spec.whatwg.org/multipage/rendering.html#attributes-for-embedded-content-and-images)。

旧版 Chromium 将两张设有宽高的样本图都显示为 1×1 像素。修复后，Chromium、Firefox 和 WebKit 均测得普通图片 72×72 像素、窄容器内的图片 96×96 像素、CSS 覆盖宽度的图片 36×36 像素。CRLF 源码备份逐字一致。构建、47 项相关单元及 45 项正式包浏览器回归通过，浏览器检查约 25 秒。真实 EPUB 阅读器和复杂图文版式仍待人工验收。
