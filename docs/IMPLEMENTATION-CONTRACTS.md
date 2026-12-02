# 实现契约补充

本页按主题保留累计实现约束，供修改代码时查阅。整体架构见 [DESIGN](../DESIGN.md)，功能用法见 [FEATURES](FEATURES.md)，当前状态见 [项目进展](PROJECT-STATUS.md)。段内历史验收数字只对应各自执行时点，不代表当前完整回归通过。

## 2026-10-26—27 增量

当前状态（2026-10-26）：用户已明确恢复开发。本轮为新 iframe 在发送初始化前增加父页面布局确认，修复已复现的阅读位置回零路径；安全消息认证、源码、资源与处理预算不变。验证范围及剩余边界见 [视口初始化验收](PREVIEW-VIEWPORT-ACCEPTANCE.md)。

2026-10-27 补充：书籍信息与目录 dialog 的原生 close 回调同时检查应用 open 状态及 DOM 是否实际关闭。父组件主动关闭无需重复通知，已重新打开的窗口忽略先前排队的 close；真实原生关闭与 Esc 保留。元数据、导航与书稿内容不改，见 [弹窗生命周期验收](BOOK-DIALOG-LIFECYCLE-ACCEPTANCE.md)。

2026-10-27 搜索补充：输入法起止事件同步维护即时 ref，防止同任务的搜索定位、Enter／Esc 在 React 状态提交前执行。源码模式按原始 LF 边界逐行读取，不预先分配整份行数组；CR 保留在线尾，偏移仍按原始 UTF-16，整份文件仍先计入扫描预算，不因提前达到 200 项而免除预算。见 [搜索输入与扫描验收](SEARCH-INPUT-ACCEPTANCE.md)。

2026-10-27 阅读文字补充：组合输入起止事件同步维护即时 ref；取消／提交／文字备份、手动保存／另存、项目替换及全局快捷键在执行前检查该标记，新项目和草稿激活时重置。不将 ref 写入草稿，不改变事务、版本与源文补丁契约。范围和剩余边界见 [阅读即时输入验收](READING-IMMEDIATE-COMPOSITION-ACCEPTANCE.md)。

2026-10-27 原生点击补充：父页面明确接受预览点击后立即确认高亮但不再次滚动；拒绝点击不改变子页面选中状态。后续相同选中回声幂等，源码主动选择与显式定位仍可滚动，认证／沙箱规则不变。已受控复现旧代码 850→0，修复后单 Chromium 诊断通过；六并发检查受本机持续启动超时影响，尚未通过标准三引擎验收，见 [点击确认记录](PREVIEW-CLICK-ACCEPTANCE.md)。

2026-10-27 后台保存补充：保留 render 暂停状态，并在实际 flush／每次写入边界额外读取阅读即时 ref 和当前源码编辑器 compositionStarted，保护组合开始与 hidden 事件同任务的空隙。不取消已有合法写入，不改快照、版本、延迟或数据库；真实 IME／后台生命周期仍需人工验收，见 [后台保存记录](COMPOSITION-BACKGROUND-SAVE-ACCEPTANCE.md)。

## 预览生命周期与定位

源码跳转即时输入（2026-10-27）：GoToSource 的组合起止事件同步维护 ref，表单提交、Enter 默认行为、取消按钮及 dialog cancel 额外核对即时状态。状态仍驱动界面，保留 1-based 行列、UTF-16／代理对与当前文件／编辑器身份校验；事件模拟和正常恢复结果见 [第八轮记录](SOURCE-JUMP-COMPOSITION-ACCEPTANCE.md)。

源码结构工具即时输入（2026-10-29）：App 的加粗／强调、移除格式、拆分／合并、上下移动和类型转换在生成补丁前读取当前 CodeMirror compositionStarted；拒绝整个命令，保留源码、选区与历史，不在 void patch 层静默吞掉修改，也不排队重放。React composing 继续驱动原界面；八动作事件级反证与恢复范围见 [第十五轮记录](SOURCE-STRUCTURE-COMPOSITION-ACCEPTANCE.md)。

开启阅读文字编辑（2026-11-06）在创建编辑状态前读取当前 CodeMirror `compositionStarted`。受阻时不打开文字框，也不触发其自动聚焦。界面仍按预览同步状态停用按钮，组合结束后需要显式点击。验证见 [第五十四轮记录](READING-EDIT-OPENING-COMPOSITION-ACCEPTANCE.md)。

源码组合期间的阅读提交（2026-10-29）：共享 commitEdit 在补丁校验及关闭编辑之前额外读取当前 CodeMirror compositionStarted，统一保护按钮和 Ctrl／Meta+Enter，有变化和无变化文字都保留。不改变过期基准、键盘识别或 patch 语义；组合结束后不自动重放，正常无变化提交仍不新增历史或清 redo。六场景及原用例筛选范围见 [第十六轮记录](READING-SOURCE-COMPOSITION-ACCEPTANCE.md)。

源码组合期间的阅读选中（2026-10-29）：locateHeading 在清除导航状态及切换视图前检查实时 compositionStarted；selectNode 在选中或定位前返回 false。拒绝的阅读点击沿用原接受确认规则，不确认高亮或自动重放；原窗口／频道认证保持不变。大纲、延迟阅读消息和窄屏验证见 [第十七轮记录](READING-SELECTION-COMPOSITION-ACCEPTANCE.md)。

阅读预览锚点（2026-11-08）从允许复制的 XHTML 元素取未命名空间的 `id`，缺少时取 XML 命名空间的 `id`，映射到预览的普通 HTML `id`。书内链接沿用现有桥接定位和源码映射，原始属性随源码保留。验证见 [第五十六轮记录](PREVIEW-XML-ID-ACCEPTANCE.md)。

跨章搜索定位（2026-11-08）为每次显式定位创建独立请求。源码范围只应用一次，预览就绪时按编辑器实例、CodeMirror 文档及单一选区核对阅读高亮。后续源码光标定位仍按原映射同步，切走目标文件会丢弃待处理请求。验证见 [第五十七轮记录](SEARCH-PREVIEW-CARET-ACCEPTANCE.md)。

搜索面板高度（2026-11-09）由查询是否包含非空白字符决定。活动查询的高度为 `min(35dvh, 面板上限)`，桌面上限 320 像素，窄屏 190 像素。报告与说明可在面板内更新和滚动，待更新条目仍立即移除。验证见 [第五十九轮记录](SEARCH-PANEL-LAYOUT-ACCEPTANCE.md)。

阅读文字组合期间的段落选中（2026-11-06）在 `selectNode` 入口同时检查已提交的组合状态和即时 ref。在源码定位、段落选择和提示前拒绝，包括正在编辑的同一段落。拒绝沿用原预览确认规则，组合结束后可重新点击。验证见 [第五十五轮记录](READING-RESELECT-COMPOSITION-ACCEPTANCE.md)。

书内切换与初始选区（2026-10-29）：switchFile 在替换编辑器前检查实时 compositionStarted；stepChapter／navigateContents 在清状态、切视图或关闭目录前也拒绝。初始选区仅由文档激活、缓存文件切换或草稿恢复设置，不从持续更新的实时选区初始化另一个文档；新文档用零位置，缓存 EditorState 与保存选区沿用原语义。相关失败、修复及范围见 [第十九轮记录](FILE-SWITCH-COMPOSITION-ACCEPTANCE.md)。

源码组合期间的搜索定位（2026-10-30）：locateSearchHit 在设置目标、切文件或切视图前检查实时 compositionStarted 并返回 false。搜索面板只在接受时更新活动结果；拒绝的动作不在组合结束后自动重放。搜索框自身组合输入保护与扫描规则不变，见 [第二十轮记录](SEARCH-SOURCE-COMPOSITION-ACCEPTANCE.md)。

恢复原文即时保护（2026-10-30）：openSourceRestore 与 restoreCurrentSource 在读取快照或替换源码前检查实时 compositionStarted；前者不打开窗口，后者沿用错误反馈并保持源码／历史。组合结束不重放，正常恢复仍核对快照版本且可一次撤销，见 [第二十一轮记录](SOURCE-RESTORE-COMPOSITION-ACCEPTANCE.md)。

行列跳转与预览就绪（2026-10-30）：openSourceJump／jumpToSource 在打开或定位前检查实时 compositionStarted；ReadingPreview 只把未就绪期间的新选中在当前频道就绪后定位一次，首次草稿选中保留恢复位置，正常就绪后的 select 与点击确认规则不变。受控初始化、早期失败及范围见 [第二十二轮记录](SOURCE-JUMP-READINESS-ACCEPTANCE.md)。

顶栏搜索与快捷键（2026-10-30）：toggleSearch 在显隐切换前检查实时源码与阅读组合状态；共享快捷键门禁补查源码 compositionStarted。组合结束不自动打开、关闭或重新聚焦搜索，普通切换与查询重新聚焦语义保留，范围见 [第二十三轮记录](SEARCH-VISIBILITY-COMPOSITION-ACCEPTANCE.md)。

搜索框自身输入（2026-10-30）：稳定回调将查询组合状态同步给 App，面板／顶栏关闭和应用快捷键先检查即时状态，结束后不重放；面板卸载释放门禁，明确项目替换仍沿用清空查询规则。首次专项与旧测试等待修正的结果分开保留，见 [第二十四轮记录](SEARCH-QUERY-COMPOSITION-ACCEPTANCE.md)。

搜索选项输入保护（2026-10-30）：文件范围、区分大小写、源码模式在查询组合期间停用，onChange 补查即时 composingNow；拒绝的选项不延后应用，结束后正常设置与活动结果重置规则不变，见 [第二十五轮记录](SEARCH-OPTIONS-COMPOSITION-ACCEPTANCE.md)。

辅助窗口显式入口（2026-10-30）：目录、信息、草稿和原文对照的五个按钮共用 openDialog，在 setter 前检查三域 React／实时组合状态；结束后不重放，普通未提交阅读文字仍可查看窗口。自动恢复提示保留独立原路径，范围见 [第二十六轮记录](DIALOG-OPEN-COMPOSITION-ACCEPTANCE.md)。

启动恢复提示（2026-10-30）：列表首次就绪时，空列表或已有修改／阅读编辑／书籍／草稿会话消费启动机会；忙碌、三域组合输入与其他窗口只暂缓。布局 effect 预约下一帧并在相关提交时同步取消；回调复查即时组合、一次性标记及编辑器文档与基线，保护原生 end 先于源码同步的空隙。手动草稿入口被接受时立即消费，读库前开关后也不重开，见 [第二十七轮记录](DRAFT-RECOVERY-TIMING-ACCEPTANCE.md)。

文件输出即时保护（2026-10-31）：顶栏 download 及源码备份按钮在任何输出副作用前补查 CodeMirror compositionStarted；不排队，输入结束后须重新点击。通用文字备份与阅读侧规则保留，查询组合不新增阻断；BOM／CRLF、完整 EPUB 条目及 redo／undo 的有限验证见 [第二十九轮记录](OUTPUT-COMPOSITION-ACCEPTANCE.md)。

默认预览渲染提示：仅在已安全派生内置CSS首个作者级layer `epub-preview-rendering`中声明`:where(html) { text-rendering: optimizeSpeed; }`，零特异性根提示自然继承到body/段落，不在body直接specified值盖过书内html继承。书内universal/普通html与body规则、后续layer、inline/!important明确设置可覆盖；原CSS/资源数据、安全清理与全部处理预算不改，EPUB根html内联样式现按[第一百零六轮](PREVIEW-ROOT-INLINE-STYLE-ACCEPTANCE.md)复用既有安全清理，不扩大独立XHTML样式权限。仍完整正文一次接入与原首完整native layout/load/init/认证快照，原5秒/90秒/2px/6 workers断言不变；提示可改变默认可选字距/连字，不承诺旧默认像素排版、所有自然异常或低配性能已解决。源/草稿/ZIP不写提示、依赖/数据库/版本不变，见 [渲染契约](PREVIEW-RENDERING-ACCEPTANCE.md)。

EPUB根内联样式（2026-11-21）：buildPreviewReport仅在context存在时读取根html的style，用sanitizeInlineStyle及同一context.path/resources处理后设置到派生根节点。复用Raw拒绝、资源类型/本地URL转换及累计资源预算，不复制事件属性或绕过CSP；原文/草稿/导出不写派生样式。阅读桥在init与用户缩放时接管根zoom（含原!important），其余属性遵循CSS层叠，正文指定值仍可覆盖继承。独立XHTML不增加根样式许可，见[根样式验收](PREVIEW-ROOT-INLINE-STYLE-ACCEPTANCE.md)。

数据标记预览（2026-11-22）：data加入XHTML允许列表，value与li共用hasAttribute/getAttribute/setAttribute原样复制分支，保留前导零、空白、转义解码后的字符串与空/缺失区别；不转数值、不补值、不交资源或导航处理。子节点/样式/命名空间/映射及编辑判定沿用，独立XHTML只扩正文与原值，不扩作者样式、data-*或脚本许可。机器值不自动随文字计算，也不新增格式或OPF提取校验，见[数据标记验收](PREVIEW-DATA-LABEL-ACCEPTANCE.md)。

可选换行预览（2026-11-22）：wbr仅加入XHTML正文允许列表，用原生空元素表达可选断行，不替换成br或文本字符。沿用通用属性、安全样式、命名空间与源码映射；含wbr的p仍按原嵌套结构判定仅源码编辑。原始XML自闭合拼写与CRLF不由派生HTML回写；独立XHTML保留标记但不扩大作者样式或图片权限。布局专项显式以normal覆盖默认overflow-wrap:anywhere，比较段内相对位置，见[可选换行验收](PREVIEW-OPTIONAL-WORD-BREAK-ACCEPTANCE.md)。

联系信息预览（2026-11-22）：address仅加入XHTML正文允许列表，复用copy对子节点、属性、样式、资源与源码映射的原有处理；不新增元素属性、编辑判定或外部导航。内含纯p按原规则编辑，复杂p继续源码编辑；书内a仍通过认证消息跳转，mailto等外部链接仍只显示文字。独立XHTML不增加作者样式或图片权限，不提取OPF作者元数据。见[联系信息验收](PREVIEW-CONTACT-ADDRESS-ACCEPTANCE.md)。

校订标记预览（2026-11-22）：允许XHTML的ins/del并递归复制原有子节点；datetime在time/ins/del中保留，cite仅在ins/del中按无命名空间原值复制，不交资源转换、不新增data-book-href。元数据不创建编辑器导航或自动加载，日期和cite目标不新增完整校验。两模式沿用原样式范围、源码映射与编辑许可，外层校订容器中的纯p仍可按原规则编辑，含内嵌标签的p继续源码编辑；脚本、事件、外来命名空间和伪造预览标记不获得许可。见[校订标记验收](PREVIEW-REVISION-MARKUP-ACCEPTANCE.md)。

完整正文预览接入：在createPreviewDocument的已安全派生DOM上，先收集真实节点/书内链接身份Set，再把全部正文子节点移入唯一trusted inert template；同一nonce桥在正文末一次replaceWith(fragment)、保留原body及属性，并在loading期间首layout触发正常资源生命周期，之后仍原load/init/preview-ready/位置握手。不截断/虚拟化/延后省略内容或资源，不将预览DOM/传输壳回源；未知raw data/nonce属性仍不复制，书内template的inert子树若使原严格映射数不一致仍拒绝，不新增书内脚本/同源/CSP权限。ReadingPreview初始无prepared不建空iframe，刷新准备期间保留旧完整srcdoc但隐藏且旧普通认证无效，发布新prepared才加载新完整文档；原去抖/版本/源窗口/origin/channel校验不变，见 [接入契约](PREVIEW-BODY-BATCH-ACCEPTANCE.md)。

每份完整预览的frame身份：iframe key绑定prepared文档nonce，只有完整新文档换新的浏览上下文，单纯选择/zoom不重载。父组件scroll/anchor/选择/zoom/导航沿用，替换前同一nonce桥返回一次当前真实位置快照（未初始化返回null）；旧普通监听已退休，仅为同组件/输入的精确旧Window/origin/channel/request接受原scroll/anchor预算内只读metadata，不调用父回调/编辑/导航或当普通预览事件。回应或1秒有界fallback后撤销监听/定时器、再prepare新完整文档，后续输入/组件退休取消、解析后再核对active；fallback只用最后认证metadata、不重试/无限阻塞或承诺无响应仍精确像素。没有新书内权限/DOM回源/数据库字段，保持原load/init与5秒/2px等验收，临时诊断不合入；专项结果不等所有Firefox/自然异常根因闭环，见 [frame身份契约](PREVIEW-FRAME-GENERATION-ACCEPTANCE.md)。

SVG 外层限制说明：buildPreviewReport 在同一次受控复制中返回 html 和 unsupportedSvgCount，只计真正生成的占位提示，嵌套 SVG 不重复，head/被丢弃祖先下的 SVG、同名 XHTML 和源码文字不计。buildPreview 保留返回 HTML 字符串的接口，不额外解析一次。App 把报告和 Chapter 一起作为单一 Snapshot 发布，沿用旧任务代次保护，不在 render 解析 DOM、扫描当前源码或读取 iframe 回传来计算数量。数量大于零时在阅读 iframe 外显示 role=note 的静态说明，书内 CSS 无法隐藏/覆盖它；未同步时明确数量属于上次有效预览。切章/项目替换/草稿恢复清空旧 Snapshot；CSS 编辑显示最近打开章节的报告。说明不附源码映射/事件、不增加编辑权限，不写入草稿、源码、历史或导出；数量不是全章/全书 SVG 资源统计，也不是 CSS 可见数量或完整显示保证。

内嵌 SVG 预览边界：仅识别 SVG 命名空间 svg，复制阶段替换为 role=note 的固定中文提示，不复制 SVG 子树/属性，不附源码定位映射。全局样式收集也排除该子树内的 XHTML style/link，正常 XHTML 样式保持。桥接点击先拒绝 data-preview-notice，避免提示落在段落/链接内时选中或导航；原书属性不允许伪造该标记。提示仅属派生预览，不进入源码、历史或导出，不意味着支持 SVG 渲染。

阅读侧显式“定位源码”复用 CodeEditor.locate 的完整节点选区及起始偏移居中策略，并聚焦源码。处理器再次检查选中节点、当前同步版本、完整源码与预览源码一致性、编辑器实时文档、CSS/忙碌/未提交文字/组合输入/只读/弹窗状态；拒绝过期映射，不排队到后续版本。不产生源码修改事务或新增草稿字段，也不改变自动阅读选中消息去重。复杂段落“在代码中编辑”复用此处理器；只有显式按钮操作聚焦源码，普通阅读点击行为不变。

显式阅读定位快捷键：`Ctrl/⌘ + Alt + L` 识别字符 L 或物理 KeyL（macOS Option 布局），拒绝 AltGraph、Shift、repeat、isComposing 和已消费事件。复用按钮处理器，核对当前映射、单选区、编辑器源码、版本有效性、只读/输入法/未提交文字/忙碌/弹窗状态。仅请求真正接受时 preventDefault，不抢占普通 Ctrl/⌘ + L；保持源码焦点和历史。隔离 iframe 不转发快捷键，也不扩展消息权限。

延迟预览解析（2026-10-02）：每个 250ms 解析任务捕获所属预览代次，并持有 effect 清理的取消标志。执行入口、解析成功后及失败处理入口都核对代次/取消状态；只有当前任务能发布预览、解析错误和诊断。项目/草稿/文件切换前既有同步代次递增立即使旧任务失效，即使清理尚未运行或解析过程发生重入，也不能把旧项目的预览放进新会话。正常无效源码仍显示当前项目上一次有效预览；草稿格式/事务、源码补丁和撤销历史不变。

解析生命周期回归在新章节的解析计时器尚未执行时检查中间状态，避免仅断言最终同步成功而漏掉旧结果污染。覆盖旧任务开始前失效、解析过程中切章后成功返回/抛错，并确认各文件修改与历史仍保留；测试用 DOMParser 重入注入和可控时钟，不在产品中加入测试开关。

预览文档生命周期（2026-10-02）：`createPreviewDocument` / DOMParser 不在 render 或 useMemo 中调用。HTML 改变时，render 将旧 prepared 文档视为失效，提交阶段先清理旧消息监听，再在 layout effect 创建新频道/文档；新文档提交后注册对应监听器。等待期间 iframe 隐藏并标为忙碌，不发送命令到未准备好的文档。滚动锚点仍属于当前组件会话，普通源码编辑保留，项目/文件切换按既有代次创建新实例。该设计避免解析时事件重入导致 render-phase 父状态更新；不延迟任意消息来掩盖警告，不放宽 nonce、opaque-origin 或来源校验。

阅读缩放（2026-10-29）：存在当前 prepared document 时，缩放不等待父页收到首个位置确认。消息桥在 pending 阶段更新待初始化缩放，初始化后直接应用并保留可见位置；document 失效时仍由 send 拒绝发送，新帧 init 读取最新缩放。受控延迟确认的反证与验证范围见 [就绪前缩放修复](PREVIEW-ZOOM-READINESS-ACCEPTANCE.md)。

片段确认与位置捕获（2026-10-29）：退休帧的 solicited capture 同时返回 appliedNavigation，必须为 null 或不超过 8,192 字符的字符串；保留源窗口／opaque origin／频道／request／位置预算检查。组件只在其等于当前 navigationKey／fragment 时记入本地 ref，防止新预览重复已执行的跳转覆盖手动位置；不调用父回调或写入草稿。新请求身份仍可触发定位，缺失／无效回复沿用既有有界回退。反证与范围见 [第十八轮记录](FRAGMENT-POSITION-CAPTURE-ACCEPTANCE.md)。

阅读 → 源码定位保留对应节点的完整选区，以节点源码起始偏移居中滚动，而非仅将选区末端滚入视口；源码修改操作的滚动/历史规则不变。文件边界不强行补空白以实现居中。

增量（2026-10-02）：源码工具栏“定位阅读”使用绑定文件/编辑器实例/版本/完整源码/预览 HTML 的一次性请求，等当前预览就绪后发出父窗口专用 `locate-selection` 命令。同 id 可显式再次定位，自动 select 仍去重；仅改变阅读位置。过期、CSS、多选区、不可映射、组合输入、只读、忙碌或未提交阅读文字拒绝；源码或编辑状态变化取消等待请求。项目替换/草稿激活/实际文件切换前同步递增预览代次，旧位置回调不再写入新状态，新预览实例不继承旧锚点；正常源码编辑不递增此代次。IndexedDB 事务、草稿结构和安全源码补丁契约不变。

## 源码显示、文件路径与文字编码

PC部分不可见路径提示：`filePathDisplay`仅转义固定22个BMP格式/方向字符为大写`\uXXXX`，原Unicode spelling/真实路径键不规范化。`BookFileList`按spine/manifest元数据缓存派生完整路径、basename与标示数量，使用React普通文本/bdi与当前完整code说明；不读取源/bytes，不把显示串送给onOpenFile/筛选/草稿/ZIP。原title、raw查询trim/toLowerCase/includes、顺序/编号/暂停保护保留，隐藏当前文件仍有说明；不是全Unicode同形检测/所有UI防方向伪装或名字兼容保证，无重命名/迁移/新数据库字段或额外书内权限，见 [路径提示契约](FILE-PATH-VISIBILITY-ACCEPTANCE.md)。

PC显式复制实际书内路径：`BookFileList`仅从已声明spine/manifest元数据确认activePath，`BookPathCopy`仅click调用一次`copyBookPath`及带原receiver的`navigator.clipboard.writeText(rawPath)`；不trim/Unicode规范化/URI编码或复制显示转义，不读取源/bytes/剪贴板，不发源码事务/父回调或抢源码选区。挂起以即时ref拒绝重复调用，只禁用复制按钮；path/disabled变化及卸载在layout effect退休反馈generation，晚成功/拒绝不得覆盖新文件/ABA/同路径新项目或暂停后UI。沿用筛选composition即时ref，仅事件调用isPaused，render不调用守卫或父回调；原App项目key与两侧输入/模态/忙碌保护不变。反馈退休不能取消底层写入，“已复制”仅确认API履行，不保证未来系统剪贴板值；缺API/拒绝/异常不报成功、不自动重试或使用execCommand/隐藏textarea。独立XHTML无按钮，原草稿/导出/schema/依赖/安全预算不改；raw文件名仍是不可信文本，不是命令/本机路径/URI，粘回筛选沿用原trim语义。受控API不称真实系统/权限或IME/Mac验收，见 [复制契约](BOOK-PATH-COPY-ACCEPTANCE.md)。

ZIP文件名身份：inspectZip中央与本地头均使用fatal UTF-8/ignoreBOM=true，名字是完整payload而非文本编码前缀，保留开头U+FEFF；不trim/NFC/大小写转换。仅目录冲突规则沿用去一个尾斜杠作canonical，路径/非法UTF-8/本地名字不符/全部预算仍在JSZip前拒绝，后续实际与unsafeOriginalName一致性/逐条长度CRC不改。文本sourceEncoding的保留原前缀规则独立，不能把书内源码ignoreBOM设为true或加草稿字段；不新增同形/不可见字符显示保证，见 [名字契约](ZIP-NAME-IDENTITY-ACCEPTANCE.md)。

原UTF-8 BOM保真：默认TextDecoder隐藏原编码前缀，当前源码、schema1草稿/偏移、解析和显示统计不变。encodeSourceUtf8先按原source编码全部payload，再仅根据原bytes首3个是否EF/BB/BF恢复一次前缀；source实际U+FEFF不得吞/合并，不以payload首字符猜编码。原EPUB未改条目保留原bytes，修改条目最终编码含前缀后选等级/生成/inspectZip；App当前文件备份和单独XHTML下载从book路径原bytes或独立origin/candidate取得前缀，新项目不复用旧身份，无原前缀不补，未提交阅读文字不传原bytes。不改字段/修写旧选区/原预算或错误拒绝，见 [BOM契约](SOURCE-BOM-ACCEPTANCE.md)。

PC选中当前源码行：sourceLineSelectionRange仅在当前State非只读/单一anchor=head时以doc.lineAt(head)获取from和min(line.to+1,doc.length)，包含LF文档内保留的原CR与已有LF；空末行不派发no-op，不序列化/猜XML或软换行。Transaction仅selection/scrollIntoView/addToHistory=false，无changes/effects；Handle再核对compositionStarted/readOnly，App拒绝忙碌/未提交阅读文字/模态/两侧组合输入。显式滚动/源码focus，可用性绑定editorKey/同值不换对象；已有位置草稿照常保存，范围级统计继续半开/去重，既有折叠自动展开行为不改。没有新快捷键/语义编辑许可/数据库字段，见 [行选择契约](SOURCE-LINE-SELECTION-ACCEPTANCE.md)。

PC只读源码选区统计：当前EditorState的ranges以实际anchor/head取min/max后对非空范围累计UTF-16绝对差，用doc.lineAt(from)/lineAt(to-1)取得行区间、范围级排序/合并去重，不复制/扫描全文/解码实体或XML。真实redo整文件替换可能映射出逆序内部from/to，不能假定内部有序而抛错打断源码onChange；统计不修写实际选区/历史。空光标不计行，半开终点到下一行行首不计新行；多范围显示selectedRanges/ranges而不是都叫已选文字。App既有onState更新绑定editorKey的摘要、同值不换对象、不在render发父回调/事务/新解析/保存。草稿仍只有已有主选区位置，不扩展统计/多范围持久化；IME未进入EditorState的候选不猜。不是编辑许可/阅读字数/视觉行或字形；版本补丁/旧预览拒绝与undo-redo不改，见 [统计契约](SOURCE-SELECTION-ACCEPTANCE.md)。

PC文件路径筛选：`filterBookFiles`只读取spine/manifest的路径与类型，128个UTF-16单位内按trim/toLowerCase/includes匹配，不读二进制/正文，不作排序、正则/模糊/URI查询解码。保留spine原索引/重复项/非主线标记，其他XHTML/CSS/导航与资源按manifest顺序；非spine XHTML增加普通打开入口，spine导航不重复列出。可见数是列表行数，不是ZIP记录/去重资源。当前文件隐藏仍保持源码/预览/编辑器/历史，显式文件打开沿用switchFile；顶部选择器、目录/前后章/正文搜索不受筛选限制。BookFileList只在自身状态中维护输入/已提交查询，组合输入期间延迟筛选并拒绝清空/打开，blocked状态下结束的组合待重新启用后发布；App仅在真正替换项目/恢复时改变key，文件/源码修改不重置，失败导入不激活。没有渲染阶段父回调、查询持久化、批量/结构修改或新全局快捷键；完整契约见 [文件筛选验收](FILE-FILTER-ACCEPTANCE.md)。

## ZIP 与处理预算

ZIP累计解压验收：inspectZip声明之和≤128MiB，readBounded逐条核对实际chunk/长度/CRC，全部成功后才发布项目。6个完整1×1 PNG以LCG的ASCII A–D适度压缩，5×22MiB+末项+3207原小文件bytes构成精确134,217,728/+1；单项<24MiB/比例2–10/包<64MiB/15记录，不用其他预算或巨型源码触发错误。夹具原生完整DEFLATE只复用相同资源的构造压缩结果，产品仍实际读取每条；大小下报副本仅两份末条声明少1，真实读取仍拒绝/旧书保留。等UTF-8字节CRLF补丁可在边界导出，正文增长使最终生成累计+1仍拒绝，不清除修改、不作压缩比回退。预览只用小原图/小章，原ZIP草稿与导出包含全部资源，不称大图解码/峰值内存。独立标准库脚本从固定LCG/小文件/完整OPF重建并核对EOF无尾部/CRC/全字节；工具结果版本绑定，默认不跑工具即不宣称通过。完整状态见 [累计验收](ZIP-TOTAL-ACCEPTANCE.md)，不改产品/数据库/上限。

ZIP压缩包字节验收：按完整ZIP实际数组长度核对64MiB，包括全部头/目录/载荷，不用声明/注释/尾部填充冒充实际包；File入口还在arrayBuffer前核对真实File.size。合成3个STORE完整1×1 PNG（22MiB/22MiB/余量）与小文件/固定头共同组成精确67,108,864/下一字节，其他预算不超限，大资源不用于预览。重新压缩后回退STORE的未改输出正好上限，等长文字修改也可能让小章压缩表示增一byte并触发最终拒绝，源码长度不等于包长度；保留修改/草稿后可显式缩短一个范围再安全导出。只增测试不改产品/数据库/上限；方法与续接状态见 [压缩包边界验收](ZIP-ARCHIVE-ACCEPTANCE.md)，不把64MiB原书草稿保真称累计128MiB或峰值内存/图片解码完成。

ZIP压缩比与导出：保持size>1MiB且size>max(1,compressedSize)×300才拒绝。inspectZip完整核对目录/大小/路径/冲突后才抛ZipCompressionRatioError，冻结全部违规路径，不把结构/其他预算错误或部分目录视为可回退。exportEpub每次生成都重新inspect，只捕获该错误并以相同解压字节将全部违规条目改STORE，至多再生成一次且重新核对全部ZIP预算；其他资源仍压缩，不改原书/源码/草稿。STORE包可能越64MiB，最终拒绝而不下载，输入不回退、不放宽上限。合成合法PNG用真正空DEFLATE块实现300/+1，独立解码EOF/无unused数据，真实草稿/往返保真；三个22MiB资源回退后的66MiB拒绝只测核心生成后保护，不是压缩包/累计解压完整边界。方法见 [压缩比验收](ZIP-RATIO-ACCEPTANCE.md)。

大资源导出压缩权衡：以当前条目实际导出bytes（原始二进制/修改后的UTF-8）为准，>1,048,576用DEFLATE level4，等于或更小仍level6；mimetype固定STORE。仅限制大条目的长匹配搜索，不改输入预算、输出inspectZip或最多一次STORE再生成；包可能变大甚至超限，仍拒绝而不删除载荷/丢失修改，也不自动换等级试到通过。不保证所有旧level6可导出输入在新压缩表示下仍可导出，不称固定耗时/纯CPU/峰值内存/低配PC保证；无队列polyfill改写、worker/缓存原压缩流或依赖升级。现有64 MiB+1与累计+1生成后拒绝仍需完整回归，方法见 [压缩策略验收](EXPORT-COMPRESSION-ACCEPTANCE.md)。

ZIP单条目大小验收：24 MiB限制按实际解压二进制字节，声明大小/累计量/压缩比由inspectZip预先核对；readBounded逐chunk累加并在超声明/条目预算时暂停拒绝，结束仍核对长度/CRC。最后资源真实+1字节先拒绝，单改本地/中央声明为24 MiB不改压缩载荷/CRC，预检后仍实际读取拒绝，不能发布部分BookProject/origin/激活。合成10文件/7manifest/2spine/3XHTML，单个合法1×1 PNG以完整tEXt填充至24 MiB、随机ASCII压缩比约1.33；大资源只声明不用于预览，完整导入、原ZIP草稿/刷新恢复和逐文件导出保真仍包含它。不能把限量流/约19 MB压缩原书当峰值内存、累计解压/64 MiB全部边界或浏览器大图显示证明，源码/URL预算仍独立，不改产品/数据库/上限。

ZIP条目与原子导入验收：inspectZip先核对物理中央目录记录，包括零字节目录，3000可接受/3001在JSZip加载前拒绝；只下报EOCD数量会因目录长度不一致拒绝。EPUB 先读取完整候选，readZip 每条尺寸和 CRC 均验证后才产生 BookProject。首章 UTF-8 读取通过后再检查是否可保存当前草稿和切换，随后绑定原始文件身份并启用新项目。独立 XHTML 在文件字节和源码长度限制、UTF-8 解码及编码声明均通过后，再走同一项目切换准备。XHTML 的 XML 解析仍在项目启用后进行，保留源码修复入口。末条错误会保留完整的当前项目；旧书源码/每文件历史/原始身份保持，保存版本可因正常flush推进。项目/导出只收非目录文件，原ZIP含目录记录仍留在草稿origin，不宣称压缩表示/显式目录记录保真。合成3000文件由9文件+2991个已声明未链接CSS组成，仍只2spine/3XHTML；末尾CRC负向副本载荷/尺寸不变，只改变两处声明值。验证真实数量预检、全量读写、源码局部补丁/恢复与失败旧项目闭环，不把约570KB输入当64/24/128MiB或内存规模验收，不改变产品/数据库/上限。

全书搜索扫描验收：searchFiles先按spine再补manifest的XHTML、去重路径，解码原文/提交修改并替换当前内存源码；searchText随后按当前范围逐份source.length累计，正好1600万可处理，下一份使累计越界则整份不处理/停止，不搜索剩余前缀、不当成无效XML。无效文件在解析前仍计费，200项结果限制独立；单文件范围过滤后新预算，与降低查询匹配数不同。搜索身份在跨章导航而内容未变时保持，修改即失效；范围只定位，不用搜索文字猜修改区间。累计预算不限制此前解码/数组重建、解压或峰值内存。22份XHTML/21spine/约12MB合法合成书籍总16m单位，首章尾多一空格使最后目录整份排除；20份800k以内正文填充章不在浏览器打开渲染。测试验证实际搜索/定位、独立历史、真实草稿/刷新重建与只删尾部一字节的导出，不改变产品/数据库/上限，也不完成低配或长期性能验收。

样式链接类型（2026-11-21）：buildPreviewReport 在确定首选样式集和展开 CSS 之前过滤 link.type；非空值须具有 text/css MIME essence，大小写不敏感、类型主体周围仅接受 HTTP 空白，参数不参与类型比较。缺省及仅含 HTTP 空白的空类型保留既有回退，与 WebKit 原生行为的差异明确记录；不复用内嵌 style 的类型判断。仍要求本地路径及 manifest=text/css，禁用状态、关系标记、媒体条件、共享预算与安全清理沿用。基础检查引用规则、源码和导出不由类型筛选改写。见 [第一百零五轮验收](PREVIEW-STYLESHEET-TYPE-ACCEPTANCE.md)。

CSS展开及导入二次解析：sanitizeCss累计处理次数/源码字符超64/400万时仅改抛既有PreviewResourceError，让App区别派生预览不可用与源码语法问题；检查和拒绝条件不变，单文件100万源码限制仍独立。子表安全清理结果重新parse用于插入父AST时，沿用parseCustomProperty=true和onParseError抛出，避免已允许的自定义属性降成Raw而误拒绝；Raw拒绝、URL归属/本地转换/外部阻止、危险HTML字符转义及递归/资源预算不绕过。主预览统一CssBudget覆盖所有link/style/import，重复分支计费，seen只拒绝循环和12表链外分支；每次预览新预算，失败计数器不复用。合成样本用999,975单位实际CSS字符串值重复4次，加100单位根正好400万，而不是巨型注释；真实CSSOM/颜色、完整备份/草稿/撤销恢复及导出字节验证，不把最终CSS/HTML长度或有限流程当内存/长期性能证明。

CSS导入命名空间隔离（2026-11-20）：先按原顺序清理全部有效导入，当前表或后代涉及命名空间时，整张表的导入统一保留为浏览器原生import，避免前面的展开规则使后面的导入失效。子表先经同一parseBookCss安全解析、URL转换和Raw拒绝，再以UTF-8/base64 data URL隔离，原layer/supports/media前导保留；仅跳过本次生成的导入URL节点，原书data/远程导入不获得许可。派生CSS URL在共享CssBudget内另累计最多1600万字符，编码前核对，超限抛PreviewResourceError；64次/400万源码/12表链及原资源预算继续生效。普通无命名空间导入沿用展开，缺失分层导入保留空表以维持层顺序；源文件及导出不写入派生表。buildPreviewReport和createPreviewDocument均允许style-src data:，书内脚本、远程网络和同源权限不开放。见 [第九十八轮验收](PREVIEW-CSS-IMPORT-NAMESPACE-SCOPE-ACCEPTANCE.md)。

资源预算验收：固定1600万URL字符契约，使用带合法tEXt块的1×1 PNG构成恰好预算及多一次引用的样本；body img、内联样式和导入CSS共用buildPreviewReport的独立计数器，已重写自有URL的owns核对也计费，缓存不绕过重复展开、新预览不继承旧计数。单资源编码前使用前缀+ceil(bytes/3)*4核对，PNG最近可接受URL为15,999,998字符，再一字节预计超过1600万；只在核心验证近12MB单资源，不宣称浏览器/解码峰值通过。资源超限只影响派生预览，源码/原字节未越草稿预算时仍可保存恢复，修正引用或CSS后重新建立安全预览；原条目不删改，修改清单与源码历史照常。预算是保守处理次数累计，不是最终HTML/像素/峰值内存或规范校验；合法书籍从有效章节导出仍需全书基础检查。测试不覆写数据库/产品预算、不迁移草稿。

CSS候选图片引用（2026-11-20）：isResourceReference统一样式表、行内样式和基础检查的资源识别；除原Url节点外，只将最近Function上下文为image-set/-webkit-image-set的String节点按URL处理，type()字符串、普通content和字符串变量不作路径转换。候选沿用本地资源转换、owns二次核对计费、缺失引用错误和远程提示；所有候选处理，浏览器决定最终选择。命名空间URI与派生隔离导入例外继续保留，不新增CSP许可或改动预算；源码和导出保留原文。见 [第九十九轮验收](PREVIEW-CSS-IMAGE-SET-ACCEPTANCE.md)。

CSS转义名称（2026-11-20）：parseBookCss先tokenize输入，仅处理AtKeyword／Function名称；使用ident.decode再encode，结果仍含反斜杠时保留原名称，避免特殊分隔符变成语法或被后续HTML转义改变含义。字符串、注释不作名称替换，不做重复解码；普通标识符不在本轮规范化范围。样式表、导入二次解析、行内样式和基础检查共用入口，再执行原Raw拒绝、条件验证及URL处理。CSS数量／字符预算仍按原始source累计，不按规范化后长度计费；源码、草稿格式、导出和CSP不改。见 [第一百轮验收](PREVIEW-CSS-ESCAPED-NAMES-ACCEPTANCE.md)。

CSS小于号的HTML安全输出（2026-11-20）：sanitizeCss生成CSS后只匹配字面小于号，并检查紧邻的连续反斜杠数；奇数时复用最后一条转义，偶数时新增转义，统一使用3c加终止空格。每个小于号的斜杠前缀不重叠，避免对长斜杠串使用可重复回溯的正则；输出仍无字面小于号。选择器／函数名的简单转义、字符串中的真实反斜杠及重复导入解析均保留含义；行内style继续由DOM属性序列化，不套用此HTML文本输出步骤。源码／导出、资源处理、规范化范围和预算不改，见 [第一百零一轮验收](PREVIEW-CSS-LESS-THAN-ESCAPE-ACCEPTANCE.md)。

CSS层声明与导入位置（2026-11-20）：leadingCssImports按原始顶层规则顺序记录seenImport，只有首条import之前的非块layer声明可以继续作为前导；已见import后遇到layer声明即结束有效导入集合。状态不依赖资源是否可加载或条件是否成立，预览与基础检查复用集合；无效后续导入不展开、不占子表预算，整份根源码仍计费，缺失／外部引用继续检查。层声明本身不删改，普通后置／嵌套导入、转义名称与既有上限沿用，不新增namespace位置诊断。见 [第一百零二轮验收](PREVIEW-CSS-IMPORT-LAYER-POSITION-ACCEPTANCE.md)。

层规则阻断的命名空间（2026-11-20）：layerBlockedNamespaces在任何清理前按原顶层顺序记录import／namespace头规则，再收集后续layer阻断的完整namespace声明。import须有String／Url目标且无块；namespace须无块、末项String／Url且可有一个Identifier前缀。`@import;`、`@namespace;`、`@namespace prefix;`等不完整声明不进入头规则阶段，空字符串URI属于完整声明。layer须有前导或块，`@layer;`不触发。仅删除集合中的声明，基础检查共用集合给出位置警告，namespace URI仍按元数据处理。其他位置和畸形内容沿用既有解析／浏览器处理，Raw拒绝不绕过；递归子表各自计算，预算与导出规则不改。见 [第一百零三轮验收](PREVIEW-CSS-NAMESPACE-LAYER-POSITION-ACCEPTANCE.md)。

CSS空规则与导入阶段（2026-11-21）：leadingCssImports仍将头部空import加入位置集合，但仅无块且importHref不为null时设置seenImport，避免误报空规则的位置或误启动阶段。无prelude／无block的layer直接继续扫描；有名称的层声明和匿名层块沿用原阻断规则。完整空字符串／空url目标仍有导入语法结构，不按无目标的空语句处理。预览与基础检查共用集合，原始源码字符、有效子表处理次数照常计费，导出保留原文；未知规则和其他解析错误的处理不扩展。见 [第一百零四轮验收](PREVIEW-CSS-EMPTY-STATEMENTS-ACCEPTANCE.md)。

合成单章边界：测试固定契约100万UTF-16单位、5万XML元素、96层元素深度（均包括文档结构），不跟随产品常量静默放大夹具。字符边界以2000段可见、固定种子的非异常压缩文本加CRLF/中文/emoji组成，真实UI确认安全阅读增长拒绝、等长局部补丁及单步历史。直接源码越界仍保留内存输入和完整备份，但validateSnapshot在写事务前拒绝，旧三表/版本不变；修正后显式重试。EPUB原始字节可以包含超过编辑字符上限但仍在parseXml基础预算内的未改章节，从安全章节保存/恢复/导出不会截断原字节；一旦该章修改仍超限，checkBook的parseChapter检查阻止全书导出。只增测试/文档，不加编辑器输入截断、数据库迁移或预算回退；节点/深度极限只测核心解析，不宣称浏览器渲染/性能通过。

## 搜索与阅读编辑状态

源码替换即时输入（2026-10-27）：对话框组合起止事件同步维护 ref，统一命令入口及范围／关闭／返回处理器在执行前额外检查。React state 继续控制界面，输入框不因组合输入本身被禁用；保留 stale、父 disabled、冻结文档／选区与补丁复验规则。六个同任务场景及正常恢复见 [第七轮记录](SOURCE-REPLACE-COMPOSITION-ACCEPTANCE.md)。

搜索结果可视性：结果列表以 140px 最大高度独立滚动，外层面板上限 320px。接受显式定位后，layout effect 核对 active.report 与当前报告，读取受控列表的当前条目范围，只调整列表 scrollTop 使其可见；超高条目对齐顶部。不使用会联动父页面的 scrollIntoView，不转移焦点，不触发源码或预览滚动补偿。effect 只绑定活动请求和报告对象，无关显示设置或普通 render 不重新跟随，不改变预算、草稿或替换规则。

阅读编辑过期反馈：render 以 edit.chapter.revision/source 对照当前 revision/source，任一不同即显示基准过期说明，不依赖 250ms 预览解析。即使 undo 恢复相同源码，版本已变仍过期；文本格式提示与过期说明独立，可同时显示并由 aria-describedby 关联。过期说明不修改编辑会话、源码、历史或按钮行为，applyTextEdit 仍是提交时的最终校验，不自动重绑定版本、猜测范围或合并文字。

阅读格式反馈：readingTextProblem 只检查现有阅读编辑的非空/单行/无制表符/无首尾空白/无连续普通空格规则，返回第一项原因；UI 与 applyTextEdit 共用该谓词，后者仍保留原有拒绝消息及版本、节点、XML 核对。反馈不解析文档、不产生补丁、不规范化文字，不扩展合法输入集合；内部单个普通空格及内部 NBSP 保持既有行为。文字框用 aria-describedby / aria-invalid 关联提示，组合输入期间不标记格式错误，结束后恢复；提示区域礼貌播报但不抢焦点。完成按钮仍允许尝试并由原提交校验拒绝，备份/取消/草稿恢复不因格式提示被禁用；没有提示不是 XML 或版本安全承诺，不新增草稿字段。

阅读提交组合键只接受 Ctrl/Meta+Enter 且无 Alt、Shift、AltGraph；被拒绝的键盘事件不消费、不提交。普通 Enter 保持 textarea 原生换行行为，applyTextEdit 仍拒绝多行或其他不合法文字，不隐式清理、拆分或扩展编辑范围。

阅读文字键盘保护：textarea 的命令处理器先拒绝 busy、readingComposing、native isComposing、defaultPrevented 或 repeat，再处理 Escape / Ctrl/Meta+Enter；拒绝时不 preventDefault，让输入法自身继续处理候选取消，也不重新执行已被其他处理器消费的命令。commitEdit 本身也核对 busy 与两侧组合输入状态，避免只依赖按钮 disabled。结束组合输入后才允许显式提交/取消；不丢弃中间文字、不改变草稿结构、局部补丁及单步历史规则。事件级测试与真实输入法验收分别记录。

搜索连续定位契约：报告绑定查询、大小写、模式、文件范围及有序 path/source 列表。render 同步核对这些输入；不匹配时隐藏旧结果并禁用导航，不等延迟 effect 才失效。解析 effect 取消过期任务，查询组合输入时暂停计算；文件切换仅重建数组而 path/source 不变时复用报告，维持跨章导航序号。活动序号绑定报告对象，重新搜索后从未定位状态开始；查询/选项操作主动清除序号。上一/下一只循环报告实际显示的最多 200 项，不推算完整数量。父组件再次验证 hit.source，接受定位后才标记活动结果；弹窗、忙碌、输入法、未提交文字拒绝。Enter / Shift+Enter 仅搜索输入框处理，拒绝 repeat、AltGraph、Ctrl/Meta/Alt、已消费及组合输入事件。搜索仍仅定位完整源码段落/行，不产生修改补丁、不新增草稿字段，原预算和过期预览规则不变。

## 草稿存储与恢复

源码组合输入的副本身份保护（2026-10-28）：saveDraftCopy 在 newDraftSession 与 manualSaveRequested 变更之前核对当前 CodeMirror 的 compositionStarted。写入 hook 的暂停只能阻止当时的事务，不能替代身份变更前的拒绝，否则请求会在输入结束后创建多余副本。原 ID／版本、明确另存后新副本及完整生产结果见 [第九轮记录](SOURCE-COPY-COMPOSITION-ACCEPTANCE.md)。

首次手动保存输入保护（2026-10-31）：saveDraftNow 在 retry／清身份错误／manualSaveRequested 之前检查当前源码 compositionStarted；无会话干净示例的拒绝请求不先建身份或在组合结束重放。查询按钮保存、真实编辑后的自动保存与已有合法写入不取消，hook／事务／600ms 延迟不改；原生三表反证与专项见 [第三十九轮记录](SOURCE-FIRST-SAVE-COMPOSITION-ACCEPTANCE.md)。

草稿迟发写入失败验收：浏览器测试仅在目标 heads.put 返回处注入，先实际写入摘要、在同一个原生事务读取 origins/drafts/heads 确认尝试值，再用重复 add 产生真实异步 ConstraintError，将该请求公开的 error 分类映射为 QuotaExceededError。IndexedDB 数据库、请求队列和 abort 均真实运行，不替换数据库或伪造回滚，也不宣称真实磁盘空间耗尽。覆盖首次保存无残留、更新失败保留旧快照/摘要/版本、失败后最新源码和 pending 的实际下载/重试/刷新恢复，以及其他页面获胜后重试拒绝覆盖和另存副本。核心补充 heads 更新失败单测；产品事务及 writer 的仅成功后推进版本规则保持不变。

草稿存储状态生命周期：每次面板 open 在 layout effect 建立独立 StorageSession，关闭/重开/卸载时同步失效并清除旧容量/许可/消息，不在 render 中更新状态。estimate 与 persisted 独立异步读取，各自校验当前会话与 effect 取消标志；容量只接受有限非负 usage/quota，失败时不沿用旧警告。用户 persist 申请同步标记请求中并递增 permissionVersion，旧 persisted 结果不能覆盖新申请；请求期间不启动额外许可读取，不阻止面板关闭。旧申请的成功/失败/finally 均不能写入重开的会话；关闭不取消浏览器底层请求。许可状态与容量分开保存，容量不可用时仍可报告实际许可，失败不伪装拒绝。只影响 UI，IndexedDB 数据格式/事务、源码、历史和备份规则均不变，许可不等于保存成功或独立备份。

草稿列表基准摘要：heads 增加可选 pendingStale boolean，仅在有 pending 时写入，与 origins/drafts/heads 在既有事务中一起保存。值来自 saved.pending baseRevision/baseSource 与 saved revision/source 比较，源码相同但版本不同仍为 true；无 pending 时不写字段。数据库版本和 DraftSnapshot/DraftRecord 正文结构不变，不迁移旧数据、不为列表读取大正文或运行 XML 解析。缺少字段视为未知，不补猜 false；非 boolean 可选值使 list 明确报错但不删除数据。列表只陈述上次保存的基准状态，不承诺可提交，恢复仍从真实 snapshot 重建旧基准并由提交校验核对。

过期 pending 草稿恢复契约回归：snapshot 保存当前 source/revision 和 pending baseSource/baseRevision/text，各自保持原义，恢复按旧基准解析 pendingChapter，不重绑定到当前 revision。源码不同和 undo 后源码相同但版本不同两种状态都保留过期提示/提交拒绝；备份旧文字和当前源码不改内容，刷新恢复的源码历史为空。此轮只验证既有实现，不新增迁移或草稿字段。

## 回归与外部验收

外部扩展流程：仅显式 EPUB_ACCEPTANCE_WORKFLOW=1 启用，不加入常规套件或默认流程。源码模式查询可独立指定，核对受限报告、跨文件上一/下一、完整下载源码与空历史；期望报告来自已有 search 核心，仍受 200 结果/1600 万扫描预算约束，不宣称独立搜索算法。替换后保存、同一只读事务读取真实 IndexedDB 三表并在浏览器核对原字节 SHA-256，刷新激活前复读，然后通过 UI 恢复/备份核对与空历史，再导出。再导入同时核对 book.filename=edited.epub，避免旧项目相同源码/空历史产生假通过。汇总只报告明确执行的阶段和含测试开销的单次耗时；安全预算、书籍和产品源码不变。

外部导入等待：setInputFiles 只保证输入事件已触发，不保证异步 EPUB 导入/激活完成。验收先等待新书 spine[0] 对应 `.book-files .file-item.active` 可见，再接受“预览已同步”和 iframe 就绪，避免读取仍就绪的旧示例封面；不采用固定 sleep，也不改变产品时序。

外部诊断交叉核对：JSON nError 可能计分组消息而非位置数量，比较必须保留每个 locations 的文件/行/列，并拒绝 additionalLocations 表示截断的报告。原/导出须使用相同 checkerVersion。验收汇总使用 checkerPassed（替代旧 conformant 标签），只陈述配置检查器的零错误结果，不把工具失败直接归因为书籍缺陷；版本交叉使用显式 EPUBCHECK_JAR，不改变默认检查器或过滤已知诊断。目标章额外核对源码/预览 img 数量及实际 naturalWidth，文件定位限定 `.file-item`，避免目录项同 title 导致测试歧义。

外部 EPUB 验收隔离：playwright.external.config.ts 继承正式生产服务/三个引擎，但 testDir 为 tests/external、3 workers、无重试、actionTimeout 15s，结果写独立同级忽略目录 test-results-external。仅显式环境变量传入有权使用的本机文件与单行字面查询，不自动下载、修改原文件或加入常规套件。原书/两份导出实际运行 EPUBCheck、比对诊断及解压条目字节，UI 单处源码替换后再导入核对。配置检查器报告 error 时默认拒绝，显式允许时只能报告诊断未增加且 checkerPassed=false；fatal 始终拒绝。输出可能含完整书籍，不上传；这不是独立阅读器、SVG 显示、真实输入法或长期存储验收。

生产回归契约：`npm run test:e2e:production` 每次构建后使用正式配置运行同一套三引擎用例，默认 6 workers、retries 0。生产配置明确替换开发 webServer，而不使用会追加服务列表的双配置合并；端口固定 4173、strictPort、reuseExistingServer false。结果/HTML 报告使用开发输出目录之外的独立忽略目录，避免开发 Playwright 清理根目录时删除生产证据。允许按文件/项目筛选，但文档区分完整/专项范围；产品和源码安全契约不变。

显式渲染诊断上下文（2026-10-30）：ready／warning 同时保留 pageID、去 query／hash 的 URL、时间及页面原始 userAgent；UA 客户端和服务端均截至 512 个 UTF-16 代码单元。缺失或非字符串拒收，空串保留，不将 UA 当作已验证的引擎／版本／平台；更新后刷新并确认新 ready，旧日志不补字段。普通开发和正式包不引入探针，原控制台与内容隔离规则保留，见 [第二十八轮记录](RENDER-WARNING-BROWSER-CONTEXT-20261030.md)。

显式 ZIP 观察（2026-10-31）：只有绝对 EPUB_TRACE_ZIP_LOG 配合 preload 才接入当前后续 CommonJS bundle 引用，普通命令不加载私有 API；用实例 emit／pipe 观察保持原数据和错误语义。输入为 addReadStream 发出的编码前字节，输出为流字节，CPU 属于整个进程并含观测开销；不是落盘保证或旧超时归因，口径与限制见 [第三十轮记录](TRACE-ZIP-PROGRESS-20261031.md)。

项目替换准备（2026-10-31）：prepareReplace 开始时检查源码实时组合，await persistence.flush 返回后再次读取源码与阅读即时状态；拒绝沿用提示，不确认／替换或自动重放，不回滚已提交草稿，也不扩大为后续导入所有异步阶段的保证。迟发验证是 busy 期间的受控源码事件，见 [第三十二轮记录](PROJECT-REPLACE-COMPOSITION-ACCEPTANCE.md)。

显式输入留存（2026-10-31）：仅可用 ZIP 日志和绝对 EPUB_TRACE_ZIP_SOURCES 同时启用，合并打开前为普通输入建硬链接并核对设备／inode；错误仅记录，不改变原 open／writer 错误，不覆盖既有目标或跨盘复制。硬链接非快照，原路径后续替换／同 inode 改写不保证；清理范围、磁盘与验证边界见 [第三十四轮记录](TRACE-ZIP-SOURCE-RETENTION-20261031.md)。

异步项目切换（2026-10-31）：projectReplacementAllowed 复用源码实时／阅读即时检查；attachOrigin 在入口及身份／匹配／恢复返回后判定，整个 null 中止调用者，origin:null 的身份失败回退仍允许内存编辑。最终激活及直接恢复前再次判定；拒绝不新增后续确认／身份错误、不重放，低层替换和删除完成后的清理不变，已保存草稿不回撤。它是各准入点的输入保护而非全过程取消令牌，验证范围见 [第三十六轮记录](PROJECT-REPLACE-ASYNC-COMPOSITION-ACCEPTANCE.md)。

源码工具栏历史（2026-11-06）在执行撤销／重做前检查忙碌、源码 `compositionStarted`、阅读组合 ref 和只读状态。拒绝发生在源码或历史变更之前，组合结束后不重放。普通未提交阅读文字仍保留，显式操作若改变源码，原有版本校验会提示过期。验证见 [第五十三轮记录](SOURCE-HISTORY-COMPOSITION-ACCEPTANCE.md)。

桌面分隔条（2026-11-06）复用源码显示入口的实时准入，检查忙碌、源码 `compositionStarted` 与阅读组合 ref。键盘和双击在写入比例前判断，受阻的主指针按下会阻止默认聚焦。当前指针移动、松手、失去捕获时若准入被拒绝，取消拖动并还原起始比例。`disabled` 继续负责可访问性状态和停用后的取消。验证见 [第五十二轮记录](SPLIT-LAYOUT-COMPOSITION-ACCEPTANCE.md)。

文件选择入口（2026-11-06）：顶部 EPUB／XHTML 按钮与应用对话框共用实时输入检查，处理忙碌和源码、阅读文字、查询组合。放行时同步点击原文件 input，拒绝后无需补发。选中后的 change 仍由原项目替换准入处理。验证见 [第五十一轮记录](FILE-PICKER-COMPOSITION-ACCEPTANCE.md)。

检查结果与修改清单（2026-11-06）：两类文件行共用 openIssue，调用 switchFile 及改变搜索定位或窄屏视图设置前复用实时源码和阅读输入检查。拒绝后无需清理或重放，原有普通导航和未提交编辑停用规则继续适用。验证见 [第五十轮记录](BOOK-ISSUE-COMPOSITION-ACCEPTANCE.md)。

窄屏视图按钮（2026-11-06）：两个显式切换共用源码显示入口的即时判断，在视图或提示变更之前检查 busy、源码 compositionStarted 与阅读组合 ref。状态提交后按钮停用，结束不重放。非组合时继续保留未提交阅读文字的提示，查询输入不加入门禁。验证见 [第四十九轮记录](MOBILE-VIEW-COMPOSITION-ACCEPTANCE.md)。

源码显示输入（2026-10-31）：字号、自动换行、空白标记在 setter 前统一检查 busy／原组合状态及当前源码 compositionStarted／阅读即时 ref；拒绝不写状态或延迟重放，查询输入不纳入这三个控件的门禁。CodeMirror compartment、默认值、文档／选区／历史不改；源码与阅读受控事件、查询正向和实际显示断言见 [第三十八轮记录](SOURCE-DISPLAY-COMPOSITION-ACCEPTANCE.md)。
