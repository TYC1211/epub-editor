# CSS 空规则不能误拦合法导入

2026-11-21，第一百零四轮。修复两类预览缺失：`@import; @layer book; @import "parts/type.css";` 中空导入被当成已进入导入阶段，以及两条导入之间的空 `@layer;` 被当成有效层声明。浏览器会忽略这些空规则，后续合法导入应继续参与样式计算；预览与基础检查现在使用相同的位置判断。见 [CSS 导入位置](https://www.w3.org/TR/css-cascade-5/#at-import) 与 [CSS 错误处理](https://www.w3.org/TR/css-syntax-3/#error-handling)。

基线为 [第一百零三轮提交](https://github.com/TYC1211/epub-editor/commit/b6df428d98004775af7c834345ef998d2c643585)。新增核心两项均在旧代码中失败；Chromium 独立原生样式表应用了后续导入，旧编辑器却保留默认颜色，已取得有效对照。

| 验证范围 | 结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；7 个文件共 80 项通过。新增两项覆盖空规则、大小写／注释／转义写法、空字符串／空 URL 目标、真正层声明和匿名层块、预算与导出字节 |
| 正式包浏览器专项 | Chromium、Firefox、WebKit 各 43 项，共 129 项通过，6 workers、零重试、零跳过，约 45.0 秒 |
| 新增浏览器场景 | 每引擎一项、两个分支，核对独立原生 iframe、有效导入颜色和字重、基础检查无位置误报；将空规则改为真正的阻断顺序后样式失效并提示位置，撤销后恢复 |
| 内容保真 | 原始 XHTML／CSS 的 CRLF 备份、显式 LF 修改值及撤销恢复逐字核对；核心导出只写显式修改后的 CSS，其余条目的原始解压字节保持一致 |

实现只调整 [导入前导扫描](../src/core/resources.ts)。空 import 仍保留在头部位置集合，只有具备 String／Url 目标且无块的导入才进入阶段；无前导和无块的 layer 不阻断。`@import "";`、`@import url();` 仍具有目标结构；`@layer book;` 和 `@layer {}` 的原有阻断行为继续生效。核心测试见 [CSS 预算与位置](../tests/cssLimits.test.ts)，浏览器测试见 [预览显示](../tests/browser/previewRendering.spec.ts)。

浏览器范围为 `previewRendering.spec.ts` 全 37 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及原有远程资源／脚本拦截 1 项，每引擎 43 项。未收集两个 CSS 满额压力场景，未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；产物保留在忽略目录 `test-results-production/round104-production/`。

本轮仅恢复这两种空规则之后的导入，不扩大到所有无效 CSS 的错误恢复。基础检查仍不代替完整 CSS／EPUB 规范校验，原始空规则随源码和导出保留。未知规则、命名空间保护、CSP、处理预算与草稿格式沿用；真实阅读器、输入法、低配性能和长期存储等人工边界继续保留。
