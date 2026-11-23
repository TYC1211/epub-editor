# 阅读预览显示 CDATA 正文

2026-11-23，第一百一十一轮。EPUB 与独立 XHTML 的阅读预览现在显示正文中的 CDATA。尖括号、与号和实体拼写按字面显示，段落仍通过源码编辑。预览从 XML 节点读取内容并创建普通文本节点。CDATA 含义见 [XML 1.0 §2.7](https://www.w3.org/TR/xml/#sec-cdata-sect)。

以 [第一百一十轮提交](https://github.com/TYC1211/epub-editor/commit/ce0dd2d9d52e9a61ba4711b1da29d88e9ab850b7) 为基线，Chromium 点击跨章链接后成功选中目标段落，但该段落无可见文字。修复后，新增用例核对跳转位置、纯 CDATA 与混合文本、注释过滤、字面标签以及完整源码选区。导出的目标 XHTML 与输入逐字节一致，独立 XHTML 的源码备份也保留原片段和 CRLF。用例见 [书内导航测试](../tests/browser/navigation.spec.ts)。

构建通过，XHTML、EPUB 和预览相关的 5 个单元测试文件共 70 项通过。正式包浏览器专项覆盖书内导航 10 项、预览帧切换 2 项、片段位置保存 1 项、代表性的 EPUB 与独立 XHTML 显示 2 项、资源隔离 1 项。Chromium、Firefox 和 WebKit 各 16 项，共 48 项，6 个并行进程，零重试与跳过，用时约 27 秒。

本轮证据限于上述专项。导出只做目标章节字节核对。真实书籍、桌面阅读器及其他人工验收状态见 [项目进展](PROJECT-STATUS.md)。
