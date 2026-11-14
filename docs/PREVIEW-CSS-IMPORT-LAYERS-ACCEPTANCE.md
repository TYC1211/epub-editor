# EPUB 阅读预览保留 CSS 导入的层叠层

2026-11-15，第九十三轮。书内顶层 `@import` 支持匿名 `layer`、具名 `layer(name)` 和点号层名。预览在导入位置建立相应的 `@layer`，媒体查询和支持的 `supports()` 条件决定该层是否参与排序。目标无法加载时，预览保留空层的顺序，基础检查仍报告缺失引用。见 [CSS 分层导入](https://drafts.csswg.org/css-cascade-5/#at-import) 和 [层叠层顺序](https://drafts.csswg.org/css-cascade-5/#layer-order)。

此功能适用于 CSS 允许出现 `@import` 的样式表开头。匿名层用裸 `layer` 表示。原始样式表保留书内导入语句。

旧版 Chromium 漏掉了命名层导入。修复后，Chromium、Firefox 和 WebKit 均验证导入规则生效、预先排序的高优先级层和未分层的普通规则仍可覆盖它，CRLF CSS 备份逐字一致。单元测试验证空层、独立匿名层、条件嵌套、后置导入和共用预算。使用工作区已安装依赖，构建、59 项相关单元测试和 75 项正式包浏览器回归通过，浏览器检查约 25 秒。独立 EPUB 阅读器仍待人工验收。
