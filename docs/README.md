# 文档索引

首次使用从 [项目 README](../README.md) 开始。[第七十二轮](SEARCH-RUBY-ACCEPTANCE.md) 让文字搜索匹配带注音的连续正文。[第七十一轮](PREVIEW-RUBY-ACCEPTANCE.md) 保留阅读预览中的注音。[第七十轮](PREVIEW-BIDI-INLINE-ACCEPTANCE.md) 保留混排文字和行内方向标记。[第六十九轮](PREVIEW-TEXT-DIRECTION-ACCEPTANCE.md) 保留阅读预览中的文本方向。[第六十八轮](PREVIEW-ORDERED-LISTS-ACCEPTANCE.md) 保留预览中的有序列表编号。[第六十七轮](PREVIEW-FOOTNOTE-ACCEPTANCE.md) 补齐章内脚注显示和双向跳转。[第六十六轮](PREVIEW-EMPTY-FRAGMENT-ACCEPTANCE.md) 区分显式章首链接与普通位置恢复。[第六十五轮](PREVIEW-LINK-KEYBOARD-ACCEPTANCE.md) 补齐书内链接键盘操作。[第六十四轮](PREVIEW-CHAPTER-START-ACCEPTANCE.md) 修复书内链接回到章首及预览重建回跳的问题。[第六十三轮](PREVIEW-MAIN-ACCEPTANCE.md) 修复阅读预览丢失 `<main>` 正文的问题。[第六十二轮](RENDER-WARNING-REACT-TRIGGER-20261109.md) 验证 React 受控警告的堆栈和测试归属。[第六十一轮](RENDER-WARNING-TEST-CORRELATION-20261109.md) 补齐渲染警告的测试报告页面编号。[第六十轮](RESOURCE-TRACE-SIX-WORKERS-20261109.md) 取得同批六个浏览器 worker 的资源轨迹时间线。[第五十九轮](SEARCH-PANEL-LAYOUT-ACCEPTANCE.md) 稳定搜索刷新期间的源码工具栏。[第五十八轮](SOURCE-BACKUP-FIREFOX-DIAGNOSTICS.md) 调查 Firefox 源码备份点击与下载事件。[第五十七轮](SEARCH-PREVIEW-CARET-ACCEPTANCE.md) 保留跨章搜索后手动移动的源码光标。[第五十六轮](PREVIEW-XML-ID-ACCEPTANCE.md) 补齐阅读预览的 `xml:id` 锚点定位。[第五十五轮](READING-RESELECT-COMPOSITION-ACCEPTANCE.md) 补齐阅读组合期间的段落定位保护。[第五十四轮](READING-EDIT-OPENING-COMPOSITION-ACCEPTANCE.md) 补齐「编辑文字」入口的即时输入保护。[第五十三轮](SOURCE-HISTORY-COMPOSITION-ACCEPTANCE.md) 补齐源码撤销和重做的即时输入保护。[第五十二轮](SPLIT-LAYOUT-COMPOSITION-ACCEPTANCE.md) 补齐桌面分隔条的即时输入保护。[第五十一轮](FILE-PICKER-COMPOSITION-ACCEPTANCE.md) 补齐文件选择请求前的实时输入保护。[第五十轮](BOOK-ISSUE-COMPOSITION-ACCEPTANCE.md) 补齐检查结果和修改清单打开文件的输入保护。[第四十九轮](MOBILE-VIEW-COMPOSITION-ACCEPTANCE.md) 补齐窄屏切换的即时输入保护。[第四十八轮](TRACE-MERGE-REAL-INPUT-REPLAY-20261106.md) 用真实保留输入离线执行原合并。[第四十七轮](RESOURCE-TRACE-WRITER-PRESSURE-20261106.md) 记录真实 CSS 资源场景的待写状态。[第四十六轮](TRACE-ZIP-WRITER-PRESSURE-20261106.md) 补齐写入端待写状态采样。[第四十五轮](RESOURCE-TRACE-TIMELINE-20261106.md) 记录真实资源用例的写出重叠。[第四十四轮](TRACE-ZIP-TIMELINE-20261106.md) 补齐同机轨迹时间对齐。[第四十三轮](TRACE-MERGE-CONCURRENCY-20261106.md) 记录同一大轨迹的并发回放耗时。[第四十二轮](RENDER-WARNING-STACK-DEPTH-20261106.md) 补齐深层渲染警告取证。[第四十一轮](TRACE-ZIP-WRITER-CLOSE-20261106.md) 补齐轨迹文件关闭前的取证采样。[第四十轮轨迹回放](TRACE-MERGE-REPLAY-20261106.md) 测得单条目重压缩开销，历史超时仍待定位。[第三十九轮首次保存保护](SOURCE-FIRST-SAVE-COMPOSITION-ACCEPTANCE.md) 补齐首存请求的即时源码输入检查，构建与 39 次专项通过；[第三十七轮快照取证](TRACE-SNAPSHOT-CONTENT-20261031.md) 给出单样本体积贡献，超时成因仍未知。[第三十三轮完整诊断](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md) 仍为 1,231 通过／5 超时、完整未通过，当前边界见 [项目进展](PROJECT-STATUS.md)。

## 使用与开发

| 资料 | 内容 |
| --- | --- |
| [贡献指南](../CONTRIBUTING.md)／[安全政策](../SECURITY.md) | 开发、验证、提交与安全报告入口 |
| [样本来源](SAMPLES.md)／[授权说明](LICENSING.md) | 内置合成文件、生成方式与授权范围 |
| [公开仓库发布清单](PUBLIC-RELEASE.md) | 待提交文件、GitHub 协作入口和发布验证 |
| [开发日志](archive/DEVELOPMENT-LOG.md) | 从项目首页迁出的历次改动和验证记录 |
| [功能与使用说明](FEATURES.md) | 按界面、源码、阅读编辑、导航、搜索、草稿与导出查阅操作细节 |
| [限制、预算与数据安全](LIMITS.md) | 格式支持、ZIP／预览／搜索预算、保存与兼容性边界 |
| [测试与验证](TESTING.md) | 开发／生产／专项命令、EPUBCheck、独立工具及证据记录规则 |
| [架构设计](../DESIGN.md) | 数据模型、源码映射、局部修改、预览隔离、草稿与导出 |
| [实现契约补充](IMPLEMENTATION-CONTRACTS.md) | 按主题整理的具体实现约束，修改相关代码前查阅 |
| [EPUB 导入反馈与输入保护验收](EPUB-IMPORT-FEEDBACK-ACCEPTANCE.md) | 元数据诊断及导入相关专项 |
| [EPUB 人工清单](../tests/MANUAL-EPUB.md)／[XHTML 人工清单](../tests/MANUAL-XHTML.md) | 人工操作步骤与结果记录要求；不代表已经验收 |

## 当前检查点与接续

- [项目进展与优先事项](PROJECT-STATUS.md)：已提交能力、按阶段区分的验证结果、P0／P1／P2。
- [2026-10-27 开发检查点](DEVELOPMENT-CHECKPOINT-20261027.md)：六轮改动、实际代码提交及发布核对。
- [2026-10-27 Mac 历史回归](MAC-REGRESSION-20261027.md)：环境身份、旧完整首轮失败与后续诊断。
- [2026-10-28 完整生产通过](SOURCE-COPY-COMPOSITION-ACCEPTANCE.md)：第九轮源码另存修复、完整生产及单元结果。
- [2026-10-28 独立工具与导出复验](EXPORT-VERIFICATION-20261028.md)：第十轮单引擎筛选修复、九类输出新报告与范围边界。
- [2026-10-28 完整开发与证据副本](DEVELOPMENT-ACCEPTANCE-20261028.md)：第十一轮启动失败、预检、完整开发结果、自然警告与归档核对。
- [2026-10-29 渲染警告取证](RENDER-WARNING-DIAGNOSTICS-20261029.md)：第十二轮公共捕获、Firefox 堆栈修正、完整诊断失败与有限专项结果。
- [2026-10-29 本机诊断入口](RENDER-WARNING-LOCAL-PROBE-20261029.md)：第十三轮显式启动、按会话记录、受控自检与有限自然调查。
- [2026-10-29 就绪前缩放修复](PREVIEW-ZOOM-READINESS-ACCEPTANCE.md)：第十四轮真实反证、最小修复、快速专项及旧轨迹超时阶段分析。
- [2026-10-29 源码结构工具输入保护](SOURCE-STRUCTURE-COMPOSITION-ACCEPTANCE.md)：第十五轮同任务反证、八动作实时保护与正式包专项。
- [2026-10-29 阅读提交输入保护](READING-SOURCE-COMPOSITION-ACCEPTANCE.md)：第十六轮源码组合输入与三种阅读提交入口、有变化／无变化及历史保护。
- [2026-10-29 阅读选中输入保护](READING-SELECTION-COMPOSITION-ACCEPTANCE.md)：第十七轮大纲／阅读回调即时保护、窄屏和筛选专项。
- [2026-10-29 片段确认与位置保持](FRAGMENT-POSITION-CAPTURE-ACCEPTANCE.md)：第十八轮前置监听反证、捕获导航身份与旧帧生命周期专项。
- [2026-10-29 书内切换与初始选区](FILE-SWITCH-COMPOSITION-ACCEPTANCE.md)：第十九轮即时输入保护、链接选区越界、可见操作与最终筛选专项。
- [2026-10-30 源码输入与搜索定位](SEARCH-SOURCE-COMPOSITION-ACCEPTANCE.md)：第二十轮结果接受前的即时保护、同文件／跨章与搜索专项。
- [2026-10-30 恢复原文与即时输入](SOURCE-RESTORE-COMPOSITION-ACCEPTANCE.md)：第二十一轮打开／确认双入口保护、历史与原始换行保真。
- [2026-10-30 行列跳转与预览就绪](SOURCE-JUMP-READINESS-ACCEPTANCE.md)：第二十二轮即时输入保护、长文档定位时序与分阶段专项。
- [2026-10-30 顶栏搜索与快捷键](SEARCH-VISIBILITY-COMPOSITION-ACCEPTANCE.md)：第二十三轮搜索显隐／焦点保护、未提交文字和查询保留。
- [2026-10-30 搜索框自身输入](SEARCH-QUERY-COMPOSITION-ACCEPTANCE.md)：第二十四轮查询状态同步、关闭与卸载清理、旧测试等待修正及有限复验。
- [2026-10-30 搜索选项输入保护](SEARCH-OPTIONS-COMPOSITION-ACCEPTANCE.md)：第二十五轮范围／模式即时保护、四文件专项和旧轨迹只读候选线索。
- [2026-10-30 辅助窗口显式入口](DIALOG-OPEN-COMPOSITION-ACCEPTANCE.md)：第二十六轮五按钮统一检查、三域输入矩阵及筛选专项。
- [2026-10-30 启动恢复提示](DRAFT-RECOVERY-TIMING-ACCEPTANCE.md)：第二十七轮输入结束的原生交付空隙、预约取消与一次性提示。
- [2026-10-30 诊断浏览器上下文](RENDER-WARNING-BROWSER-CONTEXT-20261030.md)：第二十八轮有界原始 UA、字段过滤及普通开发／正式包隔离。
- [2026-10-31 文件输出保护](OUTPUT-COMPOSITION-ACCEPTANCE.md)：第二十九轮下载／导出与源码备份实时检查、BOM／CRLF 字节和历史验证。

- [2026-10-31 ZIP 进度观察器](TRACE-ZIP-PROGRESS-20261031.md)：第三十轮显式 preload、实际读写字节与阶段记录、API 自检及真实 worker 集成。

- [2026-10-31 原资源取证](RESOURCE-MERGE-OBSERVATION-20261031.md)：第三十一轮实际合并耗时、trace 条目规模、完整 ZIP 与非等价负载边界。

- [2026-10-31 项目替换准备保护](PROJECT-REPLACE-COMPOSITION-ACCEPTANCE.md)：第三十二轮初始／flush 后双入口、原生事务完成门控与分阶段结果。

- [2026-10-31 完整开发诊断](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md)：第三十三轮 1,231／5、五次活跃 trace 进度、产物结构及第 31 轮原始字节分布补充。

- [2026-10-31 轨迹输入留存](TRACE-ZIP-SOURCE-RETENTION-20261031.md)：第三十四轮显式硬链接选项、清理后留存与非快照／磁盘边界。

- [2026-10-31 旧轨迹顺序校验](TRACE-LOCAL-PREFIX-OBSERVATION-20261031.md)：第三十五轮两份候选的 CRC／描述符链、有限 console 解析与残缺边界。

- [2026-10-31 异步项目切换保护](PROJECT-REPLACE-ASYNC-COMPOSITION-ACCEPTANCE.md)：第三十六轮文件／身份／恢复返回后的准入保护、真实读取门控和分阶段专项。

- [2026-10-31 快照显式内容](TRACE-SNAPSHOT-CONTENT-20261031.md)：第三十七轮单样本大快照的字节分区、同节点图片字段核对及非根因边界。

- [2026-10-31 源码显示输入保护](SOURCE-DISPLAY-COMPOSITION-ACCEPTANCE.md)：第三十八轮字号／换行／空白的实时检查、三项旧版反证、查询正向及三引擎专项。

- [2026-10-31 首次手动保存保护](SOURCE-FIRST-SAVE-COMPOSITION-ACCEPTANCE.md)：第三十九轮无会话首存的实时拒绝、原生三表附件、查询正向与保存重试专项。

- [2026-11-06 大轨迹条目回放](TRACE-MERGE-REPLAY-20261106.md)：第四十轮压缩与写出的串行对照、输出成员校验和历史超时边界。

- [2026-11-06 轨迹文件关闭采样](TRACE-ZIP-WRITER-CLOSE-20261106.md)：第四十一轮 writer finish 至 close 的受控测试、文件校验和真实 worker 接入。

- [2026-11-06 深层警告调用栈](RENDER-WARNING-STACK-DEPTH-20261106.md)：第四十二轮帧数恢复、三引擎受控诊断和普通入口隔离。

- [2026-11-06 大轨迹并发回放](TRACE-MERGE-CONCURRENCY-20261106.md)：第四十三轮固定重压缩条件下的 1／3／6 进程对照、字节校验与历史时限边界。

- [2026-11-06 轨迹日志时间轴](TRACE-ZIP-TIMELINE-20261106.md)：第四十四轮共享时间戳、双进程门控与真实 worker 的输出对齐。

- [2026-11-06 真实资源轨迹时间轴](RESOURCE-TRACE-TIMELINE-20261106.md)：第四十五轮三个原用例、写出与大条目重叠、原输入留存和校验。

- [2026-11-06 轨迹写入待写状态](TRACE-ZIP-WRITER-PRESSURE-20261106.md)：第四十六轮 drain／待写字节、受控文件和对象出口及自检分阶段结果。

- [2026-11-06 真实 CSS 资源待写状态](RESOURCE-TRACE-WRITER-PRESSURE-20261106.md)：第四十七轮 Firefox／WebKit 写出重叠、待写采样与产物校验。

- [2026-11-06 真实输入离线合并](TRACE-MERGE-REAL-INPUT-REPLAY-20261106.md)：第四十八轮单进程与六进程回放、合并窗口及解码成员校验。

- [2026-11-06 窄屏切换输入保护](MOBILE-VIEW-COMPOSITION-ACCEPTANCE.md)：第四十九轮两个切换入口、受控组合输入和普通切换专项。

- [2026-11-06 检查结果与修改清单打开保护](BOOK-ISSUE-COMPOSITION-ACCEPTANCE.md)：第五十轮两个文件入口的即时输入保护和正常打开回归。

- [2026-11-06 文件选择入口输入保护](FILE-PICKER-COMPOSITION-ACCEPTANCE.md)：第五十一轮两个顶部文件入口、三个输入场景和正常浏览器选择事件。

- [2026-11-06 桌面分栏输入保护](SPLIT-LAYOUT-COMPOSITION-ACCEPTANCE.md) 记录第五十二轮键盘、双击与松手回退的定向验证。

- [2026-11-06 源码撤销和重做输入保护](SOURCE-HISTORY-COMPOSITION-ACCEPTANCE.md) 记录第五十三轮两个工具栏按钮和源码历史专项。

- [2026-11-06 开启阅读文字编辑](READING-EDIT-OPENING-COMPOSITION-ACCEPTANCE.md) 记录第五十四轮焦点保护和阅读选中、提交专项。

- [2026-11-06 阅读组合期间的段落定位](READING-RESELECT-COMPOSITION-ACCEPTANCE.md) 记录第五十五轮原始预览消息、源码选区和正常重选。

- [2026-11-08 阅读预览的 `xml:id` 锚点](PREVIEW-XML-ID-ACCEPTANCE.md) 记录第五十六轮章内目标定位、预览和 EPUB 专项。

- [2026-11-08 跨章搜索后的源码光标](SEARCH-PREVIEW-CARET-ACCEPTANCE.md) 记录第五十七轮预览延迟、光标保持和显式重选。

- [2026-11-09 Firefox 源码备份点击诊断](SOURCE-BACKUP-FIREFOX-DIAGNOSTICS.md) 记录第五十八轮的鼠标时序验证和可选诊断。

- [2026-11-09 搜索刷新时的工具栏位置](SEARCH-PANEL-LAYOUT-ACCEPTANCE.md) 记录第五十九轮真实鼠标备份和窄屏面板回归。

- [2026-11-09 六个浏览器 worker 的资源轨迹](RESOURCE-TRACE-SIX-WORKERS-20261109.md) 记录第六十轮的实际并发、写出时序和产物校验。

- [2026-11-09 渲染警告的测试归属](RENDER-WARNING-TEST-CORRELATION-20261109.md) 记录第六十一轮的 Firefox 复查和受控关联。

- [2026-11-09 React 渲染警告的受控触发](RENDER-WARNING-REACT-TRIGGER-20261109.md) 记录第六十二轮的三引擎自检与验收边界。

- [2026-11-09 阅读预览保留 XHTML 主内容容器](PREVIEW-MAIN-ACCEPTANCE.md) 记录第六十三轮的旧版复现、锚点和三引擎专项。

- [2026-11-09 书内链接定位到章节开头](PREVIEW-CHAPTER-START-ACCEPTANCE.md) 记录第六十四轮的章首锚点、手动位置保留和三引擎回归。

- [2026-11-10 阅读预览的书内链接键盘操作](PREVIEW-LINK-KEYBOARD-ACCEPTANCE.md) 记录第六十五轮的 Tab、Enter 和三引擎专项。

- [2026-11-10 书内空片段链接回到章首](PREVIEW-EMPTY-FRAGMENT-ACCEPTANCE.md) 记录第六十六轮的同章、跨章及普通位置恢复对照。

- [2026-11-10 阅读预览保留脚注正文](PREVIEW-FOOTNOTE-ACCEPTANCE.md) 记录第六十七轮的脚注跳转、源码备份和三引擎回归。

- [2026-11-11 阅读预览保留有序列表编号](PREVIEW-ORDERED-LISTS-ACCEPTANCE.md) 记录第六十八轮的起始序号、倒序、改号和三引擎截图。

- [2026-11-11 阅读预览保留文本方向](PREVIEW-TEXT-DIRECTION-ACCEPTANCE.md) 记录第六十九轮的显式方向、自动方向和复验结果。

- [2026-11-11 阅读预览保留双向文字](PREVIEW-BIDI-INLINE-ACCEPTANCE.md) 记录第七十轮的方向隔离、方向覆盖和三引擎回归。

- [2026-11-11 阅读预览保留注音和注释](PREVIEW-RUBY-ACCEPTANCE.md) 记录第七十一轮的注音排版和三引擎回归。

- [2026-11-11 注音正文搜索](SEARCH-RUBY-ACCEPTANCE.md) 记录第七十二轮的连续正文和注音匹配。

### 2026-10-26—27 六轮记录

| 轮次 | 记录 |
| --- | --- |
| 1 | [预览视口初始化](PREVIEW-VIEWPORT-ACCEPTANCE.md) |
| 2 | [书籍弹窗生命周期](BOOK-DIALOG-LIFECYCLE-ACCEPTANCE.md) |
| 3 | [搜索即时输入与逐行扫描](SEARCH-INPUT-ACCEPTANCE.md) |
| 4 | [阅读即时组合输入](READING-IMMEDIATE-COMPOSITION-ACCEPTANCE.md) |
| 5 | [阅读原生点击确认](PREVIEW-CLICK-ACCEPTANCE.md) |
| 6 | [组合输入与后台保存](COMPOSITION-BACKGROUND-SAVE-ACCEPTANCE.md) |

后续单轮记录：[第七轮：源码替换即时组合输入](SOURCE-REPLACE-COMPOSITION-ACCEPTANCE.md)、[第八轮：源码跳转即时组合输入](SOURCE-JUMP-COMPOSITION-ACCEPTANCE.md)。

2026-10-28：[第九轮：源码另存即时输入与完整生产回归](SOURCE-COPY-COMPOSITION-ACCEPTANCE.md)。

## 按主题查验收记录

以下文件固定记录各自日期、提交和检查范围。标题中的“通过”或文内的“最新”不能解释为当前完整套件通过；历史失败和待人工项仍保留。

### 源码与书内路径

- [源码折叠展开](SOURCE-FOLDS-ACCEPTANCE.md)
- [只读选区统计](SOURCE-SELECTION-ACCEPTANCE.md)
- [选中当前源码行](SOURCE-LINE-SELECTION-ACCEPTANCE.md)
- [原 UTF-8 BOM 保真](SOURCE-BOM-ACCEPTANCE.md)
- [文件路径筛选](FILE-FILTER-ACCEPTANCE.md)
- [不可见／方向字符提示](FILE-PATH-VISIBILITY-ACCEPTANCE.md)
- [复制实际书内路径](BOOK-PATH-COPY-ACCEPTANCE.md)

### 预览与处理预算

- [完整正文接入](PREVIEW-BODY-BATCH-ACCEPTANCE.md)
- [frame 身份与位置快照](PREVIEW-FRAME-GENERATION-ACCEPTANCE.md)
- [根元素渲染提示](PREVIEW-RENDERING-ACCEPTANCE.md)
- [预览资源预算](PREVIEW-RESOURCE-ACCEPTANCE.md)
- [单章字符与结构边界](CHAPTER-LIMIT-ACCEPTANCE.md)
- [CSS 展开与导入](CSS-EXPANSION-ACCEPTANCE.md)
- [CSS 导入命名空间隔离](PREVIEW-CSS-IMPORT-NAMESPACE-SCOPE-ACCEPTANCE.md)
- [CSS 候选图片引用](PREVIEW-CSS-IMAGE-SET-ACCEPTANCE.md)
- [CSS 转义名称与导入清理](PREVIEW-CSS-ESCAPED-NAMES-ACCEPTANCE.md)
- [CSS 小于号转义保真](PREVIEW-CSS-LESS-THAN-ESCAPE-ACCEPTANCE.md)
- [CSS 层声明与导入位置](PREVIEW-CSS-IMPORT-LAYER-POSITION-ACCEPTANCE.md)
- [CSS 命名空间的层规则位置保护](PREVIEW-CSS-NAMESPACE-LAYER-POSITION-ACCEPTANCE.md)
- [跨章位置恢复后的键盘焦点](PREVIEW-RESTORED-CHAPTER-FOCUS-ACCEPTANCE.md)
- [跨章链接跳转后的键盘焦点](PREVIEW-CROSS-CHAPTER-LINK-FOCUS-ACCEPTANCE.md)
- [章内链接跳转后的键盘焦点](PREVIEW-SAME-CHAPTER-LINK-FOCUS-ACCEPTANCE.md)
- [书籍目录结果的键盘浏览](BOOK-CONTENTS-RESULT-NAVIGATION-ACCEPTANCE.md)
- [书籍目录筛选后的键盘定位](BOOK-CONTENTS-KEYBOARD-ACCEPTANCE.md)
- [清空目录筛选并定位当前章节](BOOK-CONTENTS-CLEAR-FILTER-LOCATE-ACCEPTANCE.md)
- [书籍目录标题筛选](BOOK-CONTENTS-FILTER-ACCEPTANCE.md)
- [书籍目录定位当前章节](BOOK-CONTENTS-CURRENT-CHAPTER-ACCEPTANCE.md)
- [书籍目录分页](BOOK-CONTENTS-PAGINATION-ACCEPTANCE.md)
- [分页大纲跟随当前标题](OUTLINE-SELECTION-PAGE-ACCEPTANCE.md)
- [章节大纲分页](OUTLINE-PAGINATION-ACCEPTANCE.md)
- [章节大纲的整章筛选](OUTLINE-FULL-CHAPTER-FILTER-ACCEPTANCE.md)
- [章节大纲的标题筛选](OUTLINE-TITLE-FILTER-ACCEPTANCE.md)
- [章节大纲的键盘浏览](OUTLINE-KEYBOARD-BROWSING-ACCEPTANCE.md)
- [章节大纲自动显示当前标题](OUTLINE-CURRENT-HEADING-VISIBILITY-ACCEPTANCE.md)
- [章节大纲关闭后的键盘焦点](OUTLINE-KEYBOARD-DISMISSAL-ACCEPTANCE.md)
- [章节大纲重复定位](OUTLINE-REPEAT-LOCATION-ACCEPTANCE.md)
- [章节大纲的图片标题](OUTLINE-IMAGE-HEADINGS-ACCEPTANCE.md)
- [目录与章节大纲的多行标签](NAV-MULTILINE-LABELS-ACCEPTANCE.md)
- [注音组与底文匹配](PREVIEW-RUBY-ANNOTATION-GROUPS-ACCEPTANCE.md)
- [显式注音底文](PREVIEW-EXPLICIT-RUBY-BASE-ACCEPTANCE.md)
- [预格式化代码块开头空行](PREVIEW-PREFORMATTED-NEWLINE-ACCEPTANCE.md)
- [CDATA 正文显示与定位](PREVIEW-CDATA-TEXT-ACCEPTANCE.md)
- [数量与编号数据标记](PREVIEW-DATA-LABEL-ACCEPTANCE.md)
- [书内可选换行位置](PREVIEW-OPTIONAL-WORD-BREAK-ACCEPTANCE.md)
- [作者联系信息预览](PREVIEW-CONTACT-ADDRESS-ACCEPTANCE.md)
- [书内校订标记与正文](PREVIEW-REVISION-MARKUP-ACCEPTANCE.md)
- [EPUB 根元素内联样式](PREVIEW-ROOT-INLINE-STYLE-ACCEPTANCE.md)
- [样式链接类型筛选](PREVIEW-STYLESHEET-TYPE-ACCEPTANCE.md)
- [CSS 空规则与导入恢复](PREVIEW-CSS-EMPTY-STATEMENTS-ACCEPTANCE.md)
- [全书搜索面板的 Esc 退出](SEARCH-PANEL-ESCAPE-ACCEPTANCE.md)
- [全书搜索关闭后的焦点](SEARCH-DISMISSAL-FOCUS-ACCEPTANCE.md)
- [全书搜索扫描边界](SEARCH-SCAN-ACCEPTANCE.md)

### ZIP 与导出

- [压缩包大小](ZIP-ARCHIVE-ACCEPTANCE.md)
- [单条目实际解压大小](ZIP-SIZE-ACCEPTANCE.md)
- [累计实际解压大小](ZIP-TOTAL-ACCEPTANCE.md)
- [压缩比与 STORE 回退](ZIP-RATIO-ACCEPTANCE.md)
- [物理条目数量](ZIP-ENTRY-ACCEPTANCE.md)
- [UTF-8 文件名身份](ZIP-NAME-IDENTITY-ACCEPTANCE.md)
- [大资源导出压缩权衡](EXPORT-COMPRESSION-ACCEPTANCE.md)

### 外部书籍、阅读器与工具

- [真实 EPUB 外部验收](EXTERNAL-EPUB-ACCEPTANCE.md)
- [独立 EPUB.js 渲染引擎](INDEPENDENT-READER-ACCEPTANCE.md)
- [EPUBCheck 调用目录与报告身份](EPUBCHECK-INVOCATION-ACCEPTANCE.md)

## 历史资料与文档维护

- [原始项目进展归档](archive/PROJECT-STATUS-20261027.md)：重整前完整长记录，所有数字、失败、提交和暂停事实保留。
- [整理前 README](https://github.com/TYC1211/epub-editor/blob/7f21fb753083830acd9868db87b566406b98180b/README.md)：对应 GitHub 历史来源。
- [历史会话迁移资料](OPENCODE-SESSION-MIGRATION.md)：保留旧环境资料，不列入当前 ChatGPT 开发计划。

后续维护按以下分工更新：README 负责启动与概览；功能／限制文档负责稳定用法；项目进展只保留当前结论与优先事项；日期／主题记录保留执行过程和证据。检查结果需注明代码时点、完整或专项、并行度及跳过／失败，避免把历史通过当作当前完成。
