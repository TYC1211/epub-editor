# XHTML 阅读预览保留 XML 语言标记

2026-11-11，第七十八轮。阅读预览将根元素、正文和已支持的后代元素上的 `xml:lang` 转为 HTML `lang`。缺少 `xml:lang` 时读取普通 `lang`。空值表示语言未知，后代随之停止继承上一级语言。见 [HTML 语言判定规则](https://html.spec.whatwg.org/multipage/dom.html#the-lang-and-xml:lang-attributes) 和 [XML 语言标记](https://www.w3.org/TR/xml/#sec-lang-tag)。

旧版 Chromium 复现日语根元素、法语正文和英语局部标记丢失。修复后，Chromium、Firefox 和 WebKit 均通过 `:lang()` 验证语言继承、局部覆盖、显式清空和外部命名空间属性，以及完整 CRLF 源码备份。样本含一处互相冲突的标记，核对浏览器语言规则中的 XML 优先级。构建、47 项相关单元测试和 57 项正式包浏览器检查通过，浏览器检查约 24 秒。系统读屏发音和真实阅读器留待人工验收。
