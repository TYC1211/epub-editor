# EPUB CSS 转义名称与导入清理

2026-11-20，第一百轮。修复 `@\69mport "data:text/css,..."` 因规则名未解码而绕过预览清理的问题。原生浏览器可识别转义名称，旧清理器却将其作为未知规则原样保留；第九十八轮允许受控 data 样式后，这类原书导入也可能生效。现在先识别 at-keyword／function 标记中的名称转义，再进入现有结构解析、引用检查和预算。见 [CSS Syntax 转义说明](https://www.w3.org/TR/css-syntax-3/#escaping) 和 [CSS-tree 标识符解码与编码](https://github.com/csstree/csstree/blob/master/docs/utils.md#ident)。

基线为 [第九十九轮提交](https://github.com/TYC1211/epub-editor/commit/5e5953c9dcce53765b2b47e4970b0626f7ffbb6f)。旧代码新增核心四项均失败；Chromium 防护场景中，未清理的 data 样式将正文改成红色。初版实现的 117 项浏览器回归通过；收尾加入特殊分隔符名称用例后出现一项核心失败，改为保留仍需转义的名称后完成最终复验。

| 验证范围 | 最终结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；7 个文件共 71 项通过，覆盖四种转义导入、原书 data／远程导入拦截、合法条件与命名空间、图片路径、64 次预算、后置导入、编码检查、字符串／注释／特殊分隔符及重复解析 |
| 正式包浏览器定向回归 | Chromium、Firefox、WebKit 各 39 项，共 117 项通过；6 workers、零重试、零跳过，约 34.5 秒 |
| 新增防护场景 | 每引擎一项，链接及内嵌样式中的转义 data 导入均不能覆盖正文颜色，合法后续规则仍生效，远程请求为空 |
| 新增合法样式场景 | 每引擎一项，转义书内导入与 layer／supports／selector、命名空间、image-set／url 共存；屏幕／打印切换正确，基础检查通过 |
| 内容保真 | 浏览器核对完整 XHTML、主／子 CSS 的 CRLF 备份和无源码修改；核心测试逐条核对未修改 EPUB 解压字节，导出保留原转义写法 |

浏览器范围为 `previewRendering.spec.ts` 全 33 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及原有远程资源／脚本拦截 1 项，每引擎 39 项。未收集两个 CSS 满额压力场景，未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；首轮与最终产物分别保留在忽略目录 `test-results-production/round100-production/` 和 `round100-final/`。

实现见 [共享 CSS 解析入口](../src/core/resources.ts)，核心测试见 [转义边界](../tests/cssEscapes.test.ts)，浏览器测试见 [显示与防护](../tests/browser/previewRendering.spec.ts)。名称经过标识符解码和重新编码，仅替换无需继续转义的结果，保留特殊分隔符、字符串及注释边界；不对整份 CSS 做全局文本替换。源码单位仍按原始输入计费，处理次数、递归和资源上限沿用，未开放新的预览权限。

本轮仅统一 at-rule 和函数名称的识别，不新增选择器、属性名、普通标识符或变量的规范化，也不扩展尚不支持的 CSS 条件语法。预览仍受原格式范围限制；桌面阅读器、真实输入法、长期存储和低配性能等人工验收仍待完成。

后续补充：本轮对特殊分隔符的保护位于名称规范化阶段。最终 HTML 安全输出仍会破坏简单 `\<` 转义，这一问题已由 [第一百零一轮](PREVIEW-CSS-LESS-THAN-ESCAPE-ACCEPTANCE.md) 复现并修复，历史通过范围保留。
