# 阅读预览保留书内校订标记

2026-11-22，第一百零七轮。阅读预览保留 XHTML 的 `ins`／`del` 及其中的文字、子元素和整段内容，显示浏览器原生新增／删除标记；同时保留 `datetime` 和 `cite` 的原始属性值。此前两元素不在允许列表中，连同校订文字一起被移除。语义依据为 [HTML 文档修订元素](https://html.spec.whatwg.org/multipage/edits.html#the-ins-element) 及其[日期与引用属性](https://html.spec.whatwg.org/multipage/edits.html#attributes-common-to-ins-and-del-elements)。

基线为 [第一百零六轮提交](https://github.com/TYC1211/epub-editor/commit/15c4a2f4d095a4f274d1abbe500ca2ae19842d4d)。新增 Chromium 用例在旧代码中失败：独立原生 HTML iframe 显示完整校订文字，旧预览只剩“新版，旧版。”。保留此失败记录，不计入修复后的通过数。

| 验证范围 | 结果与边界 |
| --- | --- |
| 构建及相关单元 | 构建通过；EPUB、预览桥、正文批处理、帧渲染和 XHTML 共 5 个文件、70 项通过，约 0.25 秒 |
| 正式包浏览器专项 | Chromium、Firefox、WebKit 各 49 项，共 147 项通过；6 workers、零重试、零跳过，约 50.5 秒 |
| 校订正文与元数据 | 每引擎新增 2 项；完整正文、嵌套重点文字、原生下划线／删除线对照、整段包装、日期及引用原值、外部引用无自动请求 |
| 定位与编辑 | 点击校订子元素选中所属段落，定位到完整源码；含内嵌校订标记的段落仍只支持源码编辑，校订容器内的纯文本段落沿用既有阅读编辑许可 |
| 内容保真与隔离 | CRLF 备份、修改与撤销逐字核对；导出仅改显式修改后的 XHTML，其余 ZIP 条目解压字节一致；事件属性、伪造预览标记、书内脚本和外来命名空间内容不获得许可 |

实现仅调整 [预览允许元素与属性](../src/core/preview.ts)：增加两个 XHTML 元素，复用现有子节点复制、源码映射及安全样式处理；`datetime` 的保留范围从 `time` 扩大至 `time/ins/del`，`cite` 仅用于 `ins/del`。不改变源码补丁、编辑判定、历史、草稿或资源预算。独立 XHTML 也保留校订正文与元数据，继续忽略书内样式和图片。

`cite` 是原值元数据，不按图片资源改写、不计入资源加载预算；编辑器不为它创建导航，也不自动加载。相对值未解析为可点击的实际书内路径，基础检查继续只检查既有引用属性，不新增引用目标或日期有效性的完整校验。HTML 规范允许浏览器自行提供引用跟随界面，本轮未验收这类浏览器界面。

浏览器范围为 [预览显示](../tests/browser/previewRendering.spec.ts) 全 43 项、`checks.spec.ts` 全 4 项、CSS 共享预算 1 项及远程样式／脚本拦截 1 项，每引擎 49 项。未收集两项 CSS 满额压力场景，未重跑完整套件、真实书籍流程或独立 EPUBCheck。使用工作区现有依赖，未升级依赖；产物位于忽略目录 `test-results-production/round107-baseline/` 与 `test-results-production/round107-production/`。

本轮补齐已有校订内容的预览，不新增接受／拒绝修订或自动生成修订标记的操作。真实阅读器、系统读屏、中文输入法、剪贴板权限、低配性能和长期存储等人工边界继续保留。
