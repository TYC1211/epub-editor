# EPUB CSS 候选图片的字符串路径

2026-11-20，第九十九轮。修复 `image-set("../Images/pixel.png" 1x)` 的字符串路径未转换、缺失图片被基础检查漏报的问题。`image-set()` 和 `-webkit-image-set()` 候选沿用书内资源路径解析、外部拦截及预算，`type()` 描述和普通字符串保留。字符串候选的含义见 [CSS Images Level 4 工作草案](https://www.w3.org/TR/css-images-4/#image-set-notation)，最终选择仍由浏览器决定。

基线为 [第九十八轮提交](https://github.com/TYC1211/epub-editor/commit/7e784c82c57211dad3f974ef0c5108cdc3f9158a)。旧代码的三项新核心测试均失败；两项 Chromium 新场景分别复现导入候选指向应用地址、缺失图片却显示“基础检查通过”。修复后以下检查通过。

| 验证范围 | 结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；6 个文件共 67 项通过，含新增的路径／类型描述／字节保真、缺失和外部引用、重复候选与导入二次核对预算三项 |
| 正式包浏览器定向回归 | Chromium、Firefox、WebKit 各 37 项，共 111 项通过，6 workers、零重试、零跳过，32.9 秒 |
| 新增显示场景 | 每引擎一项，验证链接、命名空间隔离导入、内嵌、行内及带前缀函数；检查背景计算样式、外部请求为空、完整 XHTML 与主／子 CSS 的 CRLF 备份及无源码修改。三份截图均核对为五个书内背景显示、外部候选空白 |
| 新增检查场景 | 每引擎一项，验证缺失候选提示、打开 CSS 修正、错误清除和撤销后错误恢复；核心测试另验证 CSS、内嵌与行内缺失引用均阻止导出 |

浏览器范围为 `previewRendering.spec.ts` 全 31 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及原有远程资源／脚本拦截 1 项，每引擎 37 项。未收集两个 CSS 满额压力场景；本轮不是完整套件、真实书籍流程或独立 EPUBCheck 重验。使用工作区现有依赖，未升级依赖。

实现见 [资源识别与清理](../src/core/resources.ts)；新增核心测试见 [候选图片引用](../tests/cssImageSet.test.ts)，浏览器测试见 [预览显示](../tests/browser/previewRendering.spec.ts) 与 [检查纠错](../tests/browser/checks.spec.ts)。本机截图保留在忽略目录 `test-results-production/round99-production/`，不提交书籍或运行产物。

本轮支持候选中的直接字符串和既有 `url()`，不求值将普通字符串变量注入候选的路径。所有显式候选都参与检查及资源预算，不因当前屏幕未选中而省略；导入展开后的自有 URL 核对继续保守计费。原资源上限和文件／草稿／导出规则沿用，原书字节不写入派生 data URL。桌面阅读器、真实输入法、低配性能和长期存储等人工验收仍待完成。
