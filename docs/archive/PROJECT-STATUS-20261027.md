> 历史快照：归档自 [7f21fb7 的原始进展文档](https://github.com/TYC1211/epub-editor/blob/7f21fb753083830acd9868db87b566406b98180b/docs/PROJECT-STATUS.md)。原始正文与所有成功、失败、暂停及未验收记录保留，仅调整相对链接。文内“当前／最新／下一步”均指当时，当前状态请看 [项目进展](../PROJECT-STATUS.md)。

# 项目进展与后续计划

更新日期：**2026-10-27**。包版本：`0.3.0`。

此前核心功能提交为 `706d8f2`，源码替换与冻结选区为 `c6b898e`，快捷键为 `3eb4350`，草稿面板关闭竞态修复为 `da8e48a`，重复选中保护为 `6a03f07`。完整功能与验收基线以当前仓库提交及下方最新记录为准。

## 当前状态：开发已恢复（2026-10-26）

2026-10-27 用户要求将新开发内容提交到 GitHub，六轮修复及回归已作为开发检查点 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4) 原生推送至私有 main，并核对远端完整 SHA／父提交／署名，版本仍 0.3.0。提交前构建和相关单元 26 项通过，完整回归仍有下述失败；汇总与边界见 [提交检查点](../DEVELOPMENT-CHECKPOINT-20261027.md)。

用户已明确授权继续原有方案并优化，并要求本会话持续开发至实际限额，逐批验证并保留接续点。当前在 Mac / ChatGPT 开发环境中优先处理阅读位置恢复、输入保护与 React 生命周期稳定性；未纳入会话迁移。Node.js 22.23.4 与锁定依赖已安装，最新构建通过；补齐 Java 21 / EPUBCheck 5.4.0 后完整单元 453 项通过、零跳过。早批跳过与历史失败保留，不借历史结果替代本轮结果。

### 当前接续：Mac 完整生产首轮（2026-10-27）

915 次完整生产三引擎首轮 **769 通过／146 失败（29.8 分钟）**，原 6 workers / fullyParallel / 零重试、独立 4173、不改断言。失败按引擎为 Chromium 10、Firefox 3、WebKit 133；后半段有大量 WebKit 启动／页面操作超时及同期系统高负载迹象，未将所有失败归为环境。原输出完整保留，正以受控回归排查阅读定位、窄屏选区与 CSS 恢复选区。Python 自测首轮 31 通过／1 路径别名预期失败亦保留。环境身份、日志和后续步骤见 [Mac 完整检查](../MAC-REGRESSION-20261027.md)。

### 第五轮：原生阅读点击确认（2026-10-27，本地待验收）

已受控复现旧代码延迟点击确认后 850→0，父页面现在只对接受的点击确认高亮且不重复滚动，拒绝点击仍保留原高亮／未提交文字。构建、桥接 18 项、单 Chromium 顺序诊断 24 项通过；逻辑行列替代窄屏视觉方向键定位，并保留原功能断言。标准六并发 72 次专项因持续导入前超时主动停止：24 失败／6 中断／42 未运行，不能以单 worker 诊断替代验收。新完整单元 454 项为 419 通过／5 失败／30 跳过，9 文件因资源构造 hook／测试／Java 超时等失败，完整未通过。Python 自测修正 Mac 真实路径预期后 32 通过；CSS 诊断加强保存前后数据库／恢复选区断言后独立 1 项通过，未稳定复现原失败，不据此改产品或称并发已验收。详见 [点击确认记录](../PREVIEW-CLICK-ACCEPTANCE.md)。

### 第六轮：同任务组合输入／后台保存（2026-10-27，本地待验收）

阅读及源码 compositionstart 与 hidden 可见性事件在同一任务时，旧 hook 会在 render 暂停状态更新前写入；两项受控数据库回归均复现 version 1→2。现在写入边界额外询问即时阅读／CodeMirror 输入状态，保留原快照、保存延迟、冲突和事务规则。构建及 Chromium 单 worker 12 项通过（39.1 秒）；另 24 项顺序诊断最终为 Firefox 12 通过、WebKit 1 通过／11 失败（10.5 分钟）。停止后段诊断的动作因自动审批服务使用额度到限未执行，检查随后自行结束，失败保留；标准并发和完整生产仍未通过。见 [后台保存记录](../COMPOSITION-BACKGROUND-SAVE-ACCEPTANCE.md)。

### 第四轮：阅读文字即时输入保护（2026-10-27）

组合输入开始与操作同任务发生时，旧 readingComposing 状态尚未提交，取消／提交／备份／手动保存／另存或重载仍可执行；新增 30 次三引擎反证全部失败，包含多余草稿副本。现由即时 ref 保护这些操作入口及全局快捷键，并在新项目／草稿激活时重置。修复后构建、450 单元通过／3 EPUBCheck 集成跳过、开发受影响三引擎 183 次通过。随后补齐 Java 21 与官方 SHA-256 验证的 EPUBCheck 5.4.0，完整单元 453 项通过；完整生产 769 通过／146 失败，具体后续结果见上方及 [Mac 检查](../MAC-REGRESSION-20261027.md)。见 [阅读即时输入验收](../READING-IMMEDIATE-COMPOSITION-ACCEPTANCE.md)。

### 第三轮：搜索即时输入保护与按行扫描（2026-10-27）


搜索输入法起始与 Enter／Esc／点击位于同一任务时，状态提交前仍可能导航或关闭搜索；修复前 9 次三引擎回归全部失败。现由事件即时 ref 保护导航与键盘，并暂停输入中的搜索任务。源码搜索不再预先 split 整份文件，仍按整份文件扣扫描预算，保留 200 项、CRLF、Unicode 范围和截断规则。最终 450 单元通过／3 EPUBCheck 集成跳过，开发与生产各 51 次受影响三引擎通过。单一百万字符尾部案例观测到额外堆增量约 8 MB → 40 KB，不是通用峰值内存或响应时限保证。详见 [搜索输入与扫描验收](../SEARCH-INPUT-ACCEPTANCE.md)。

### 第二轮：书籍弹窗迟发关闭保护（2026-10-27）

书籍信息和书籍目录沿用草稿面板的受控关闭判断：只在应用仍要求打开、且原生 dialog 已关闭时通知父组件。两个弹窗的修复前旧事件回归在三个引擎均失败，共 6 失败／6 正常关闭通过；最终开发与生产受影响范围各 69 次通过，6 workers / fullyParallel / 零重试及原时限不变。新增源码／光标／redo 与未修改 EPUB 导出核对；独立 Python ZIP 检查确认开发、生产各 6 组原输入／导出共 108 次条目 bytes 比较通过。不是新增真实书籍或 EPUBCheck 验收，不与首轮累计；详见 [书籍弹窗生命周期验收](../BOOK-DIALOG-LIFECYCLE-ACCEPTANCE.md)。

### 首轮：预览初始化视口（2026-10-26）

本轮为新 iframe 初始化增加父页面布局确认，修复已复现的阅读位置回零路径；新增受控布局时序回归，并区分 Mac WebKit 原生鼠标焦点与键盘激活。最终受影响范围开发三引擎 144 次、生产三引擎 177 次均通过，保持 6 workers / fullyParallel / 零重试及原断言；不是完整开发或生产套件，不重复累计。详细证据、回归范围与未验收项见 [视口初始化验收](../PREVIEW-VIEWPORT-ACCEPTANCE.md)。原始失败继续保留，不能据此认定历史全部 Firefox 恢复异常或 React 警告均已解释。以下为此前交付与暂停的历史记录。

## 2026-10-06：已交付并暂停（历史）

按用户要求，**当前“复制实际书内路径”已完成自动验收、完整归档及Private交付，开发已暂停，不开启下一功能**。执行基线5ec31a5的49文件/451完整单元、287完整开发、861完整生产、构建及32Python首轮全部通过；9类本轮新120完整EPUB（60导出+60完整原输入）独立bytes/显式实际5.4.0与15XHTML全bytes通过，115开发/463生产完整文件已双重复核归档。验收记录 **cb4fa05e8669aa263c54059194e04536c58cd8db**已实际原生快进推送，独立核对远端完整SHA、REST Private和author/committer指定署名全部成功；此后仅将真实交付及暂停事实同步入4份文档，不改执行文件。真实系统剪贴板/权限/IME/Mac、阅读器、长期存储/低配内存与自然异常未验收项及所有旧失败继续保留，未遇实际限额；须用户明确恢复开发才开展积压工作。

## 1. 当前结论

### 已交付并暂停（2026-10-06）：复制实际路径、PC路径提示与百万章预览

**已交付验收基线：** 执行 **5ec31a5273deab4fb4c75349e55faca5dd2ee3bf**、验收 **cb4fa05e8669aa263c54059194e04536c58cd8db**已原生Private推送，远端完整SHA/Private/author及committer实际独立核对成功。49文件/451完整单元、287完整开发、861完整生产、构建及32Python首轮全部通过，原6 workers/fullyParallel/零重试/全部条件不改；9类本轮新120完整EPUB/15XHTML工具全部通过，不借历史或专项输出。开发115文件625,779,840bytes、生产463文件1,878,194,545bytes已完整散列双重复核归档；实际响应留本机`book-path-copy-main-private-publish.log`/`book-path-copy-main-private-delivery.json`。本确认仅4份文档记录真实交付及**暂停**，执行blob不动；确认文档推送后仍须实际核对最新远端SHA/Private/署名，不开启下一功能。原823/2等失败及未验收限制保留，没有实际限额记录。以下各时点为历史，不把旧“待通知”当当前结果。

- 专项6新导出+6完整原输入独立全11条目bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一前缀名CSS补丁及实际显式5.4.0四类全零/新报告/绝对路径/filename/版本一致通过，30输出/报告/日志139,037bytes完整复制及逐文件SHA-256/bytes双重复核留`file-path-display-targeted-final`，passed状态保留。13文件组别fixture未另导出/Java，不算12导出/新增真实书籍。
- 已验收10文件精确tree与b10b54b之差生成独立署名`89eee43d49d59501740a2f10114cc7cde68f6e39`并安全快进main，原README/进展修改保留；本地31eb2b1/WIP和隔离合并历史未强推/带入main，探针/临时配置/依赖链接/证据未提交。只含3产品文件与回归/固定验证器/ [路径提示契约](../FILE-PATH-VISIBILITY-ACCEPTANCE.md)，版本0.3.0及依赖/数据库不改。
- 新main **47文件/442完整单元、构建与31Python首轮通过**（93.75秒/5.691秒），无skipped/失败，不借13专项计完整通过。完整开发Chromium实际**275项首轮通过**（5.8分钟），原6 workers/fullyParallel/零重试/全部条件不改；111输出/核心及开发日志625,767,060bytes完整复制、逐文件SHA-256/bytes前后与二次复核归档`file-path-display-main-development-final`，passed状态保留。完整生产首轮实际**823通过/2失败**（15.4分钟）：WebKit百万字符EPUB章接受单处编辑后原5秒内仍读旧文字，以及独立XHTML百万章初始原5秒内未找到目标；不称825通过/交付，原6 workers/fullyParallel/零重试/4173不复用/全部条件不改。329完整输出/2trace/日志1,887,811,032bytes复制及逐文件SHA-256/bytes双重复核归档`file-path-display-main-production-first-failure`，failed状态保留，不覆盖旧失败或直接重跑碰通过。八类本轮独立bytes/实际5.4.0已另启动、待通知，不能冲销浏览器失败；复制候选继续隔离，真实Private交付基线仍b10b54b/429/271/813，没有实际限额记录。
- 主线运行期间仅独立准备下一项“复制当前实际书内路径”，在`work/book-path-copy`基于89eee43明确保存本地未验收WIP **2a3dc89**，不改main/原并行与断言、不推送WIP。仅显式click写原路径，不trim/NFC/URI编码/复制显示转义，不读剪贴板或使用execCommand；挂起不当成功，旧回应在切章/项目/暂停后退休，不能取消浏览器底层已授权写入。组合输入同tick守卫不发render父回调，原选区/历史/草稿/导出不改。最新**22专项核心/构建与32Python通过**（1.12秒/8.201秒），其中9复制核心/SSR+13路径显示，不与main442/31或旧21累计；新增浏览器测试首版有6处测试窗口类型TS2352构建失败、后续未执行，失败日志保留，按周边typeof window类型修正后才通过。9浏览器/本轮新输出独立工具/集成/交付均尚未执行，受控API不称真实系统剪贴板/IME/Mac或权限已验收；main完整生产和大型Java全部结束且交付后才首次运行隔离5190/6 workers/fullyParallel/零重试专项。
- 本轮八类工具实际全部结束：路径12/正文12/ZIP名字12/BOM18/行选择12/选区12/折叠12/累计18共**108完整EPUB（54新导出+54完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新JSON/实际cwd解析后的绝对路径/filename/版本一致通过；另15XHTML全bytes，无效备份/下报ZIP不作Java输入，其他大ZIP与失败百万章不借这些小合成规范结果。不算108导出/新增真实书籍，专项12与完整108不累计。439完整输出/报告/2trace/日志/只读metadata 1,888,741,404bytes完整复制及逐文件SHA-256/bytes双重复核留`file-path-display-main-first-with-tools`，**failed**状态不改，仍823/2、未推送/交付。
- 只读解析原两trace的实际snapshot引用：合法编辑后源码footer为100万/v1，断言最后记录旧文字，after快照新frame在原失败回复后约329.233ms才含新目标；独立XHTML为100万/v0，after新frame约715.810ms后才含原目标。两after均2004个locatable节点、无data-preview-ready、父frame仍hidden/busy；这只能说明目标迟到，不能把节点计数当完整正文bytes、永久丢失/所有自然根因或应延长断言。trace未记录srcdoc属性，不是空srcdoc；本机只读metadata首版0表示缺属性的歧义保留，v2明确null/Recorded=false，原trace不改。已新建隔离`work/preview-webkit-limit-diagnostic`基于89eee43，准备默认关闭的数值阶段探针；main/原测试/所有时限/并行不改，复制专项继续不启动，尚无诊断通过或产品修复/实际限额。
- 八类大型Java全部结束且439完整failed证据归档后，隔离数值探针实际启动：先原4文件桥/正文/frame/认证位置单元与构建，再5194生产/WebKit/原6 workers/fullyParallel/零重试的6诊断（独立XHTML首次3+EPUB搜索/拒绝增长/保存pending/合法等长编辑3）。5秒与原慢90秒契约不改，首次关键断言前不追加evaluate/同步badge等待，失败原样抛；afterEach只收集阶段name/长度/绝对performance时间与原pageerror/update-listener异常，不记正文/路径、不改变调度/源码/CSP权限/资源/捕获认证或去抖。新head阶段与已有srcdoc setter/editor.measure仅透传测时，辅助消息不进入产品回调。结果待通知，不算重跑冲销823/2或完整主线通过；探针/临时配置/依赖链接/会话/证据不合入，复制浏览器仍未启动。
- 该隔离探针**29原核心/构建通过**（474ms），六并行诊断实际**5过1败**（21.0秒），失败是EPUB replica3的原首次5秒目标断言，不能称六通过/原823/2闭环。失败源parse171ms、preview-build86ms、document prepare40ms、head→body脚本79ms、完整正文接入3ms，而既有首完整`body.offsetWidth`布局**4440ms**；init11ms、editor最大measure25ms。所有大章首layout约2586–4440ms，仍同原完整body/原字体与CSS、不是纯CPU归因或把这次初始诊断当原合法编辑自然失败独立闭环。11诊断输出/trace/日志/数值summary 1,361,071bytes完整复制/逐文件SHA-256/bytes双重复核归档`preview-webkit-limit-phase-first-archive`，failed状态及main所有失败另留。接着仅隔离对照默认渲染提示；提示可能影响可选字距/连字，未证明保真/性能前不采用，不改书内CSS/资源或减少正文/布局以碰断言。
- 本地探针WIP **b51f318**明确保存、不推送或带入main。新隔离`work/preview-default-rendering-hint`只有默认预览body增加`text-rendering: optimizeSpeed`的对照，书内CSS后置覆盖/源码/资源/全量正文/原native layout与握手、原测试完全不改；同一6诊断重新构建/5195/6 workers/WebKit/零重试已启动，结果待通知。该提示可能改变默认可选字距/连字，不能称完全相同排版或已选产品修复；若无可靠改善不采用，不用一次6过冲销main823/2，复制候选仍隔离未运行。
- 默认渲染提示对照实际**29核心/构建和6诊断全部通过**（460ms/18.7秒），首完整大章layout **1804–3265ms**，与原2586–4440ms相比有改善但有重叠；9输出/日志/数值对照76,810bytes已复制并逐文件SHA-256/bytes双重复核留`preview-rendering-hint-phase-first-archive`。仍不称默认完全相同字距/连字、主线完整通过或所有自然根因闭环，main823/2不改写。下一步只在无探针的独立产品候选将提示放到最低作者级cascade layer的`:where(body)`，以便书内universal/普通规则、其他layer、inline与!important明确渲染设置覆盖；这种覆盖与三引擎/完整内容资源/原断言均待实际验证，未把直接body属性对照当可交付最终实现，源码/原ZIP/资源/预算不变。
- 无探针低优先级候选首次实际**442完整单元/构建及31Python通过**（54.43秒/2.951秒）；5196/原6 workers/fullyParallel/零重试/5秒与慢90秒171三引擎专项实际**162过9败**（3.7分钟），失败全在新3×3的CSSOM大小写精确断言（`optimizeSpeed`/`optimizeLegibility`期待，实际canonical小写）。覆盖inline等后半未执行不算通过；176完整输出/9trace/日志1,772,977,257bytes双重复核归档`preview-default-rendering-first-production-failure`，failed状态/精确1149249本地WIP保留。不改产品、书内输入bytes、5秒/90秒或既有断言，仅新期望改为精确canonical小写，不运行时fold或regex拓宽，重新构建/新输出的完整171待执行；不称产品修复已验收，不冲销main823/2，复制路径仍隔离。
- 修正canonical小写的body对照完整171已重新构建/5196启动，待实际通知。独立审查发现body的specified fallback虽在低优先layer仍可能盖过书内html继承值，不采用其为最终实现；新`work/preview-default-rendering-root`保留1149249本地历史，只将默认选择器放到低优先`:where(html)`自然继承，补html普通/layer向body及段落的computed精确断言，不新增原html inline属性/独立XHTML样式支持。根元素候选尚未执行、不会和body对照并跑，不能借其通过/改时限或删除完整正文资源；main仍不改/不推送，复制功能仍隔离。
- body对照canonical修正版实际**171三引擎专项与新构建全部通过**（3.6分钟），158完整输出/日志1,754,449,585bytes双重复核归档`preview-default-rendering-canonical-archive`，首版162/9与main823/2不改写；该body版不采用、不称完整main/Java或交付。低优先根元素版准备以完整单元/新构建/31Python及相同171三引擎专项首次运行（5197/不复用/原6 workers/fullyParallel/零重试/5秒与90秒），结果待通知，不与171对照重叠累计；复制候选仍未运行，不推送本地WIP/探针/临时配置/依赖链接或证据。
- 根元素候选精确本地WIP **d952430**（仅低优先html提示与继承回归/契约，没有probe）已依次完整核心/新构建/Python/171三引擎启动，实际结果待通知。body对照精确执行文件保留aa1a8ff及本机双hash记录，不把1149249首版测试当canonical版本；复制候选的31b274f仅补底层写入不可取消/不保证以后仍含路径的文档，源码测试不变、三引擎仍未运行。main目前仍只有事实文档变动，产品与原测试/配置未改，无新交付或实际限额。
- 精确d952430根元素版实际**47文件/442完整单元、构建及31Python首轮通过**（55.12秒/2.981秒），**171三引擎生产专项首轮全部通过**（3.5分钟），原5197不复用/6 workers/fullyParallel/零重试/5秒与90秒/2px/全文bytes/三表SHA-256/零异常条件不改。新增9次UI的universal/html/html-layer向body/段落继承、body-layer/inline important/完整资源及独立XHTML通过，不叫阅读器/真实字体或新增Java规范样本通过。四类本轮新输出独立bytes/实际显式5.4.0已另启动、54完整文件待通知（计划27导出+27完整原输入），后续归档/独立安全集成/完整main核心与开发/生产/全八类新工具/Private均未执行，不能与171对照/专项/442或旧交付累计；所有原失败继续保留，复制浏览器仍未启动。
- 根元素版四类本轮新**54完整EPUB（27导出+27完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁与显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致实际全部通过，不算54导出或新增真实书籍、不借小规范样本代替其他大ZIP/新UI。213完整输出/报告/日志1,754,871,598bytes完整复制及逐文件SHA-256/bytes双重复核归档`preview-root-rendering-targeted-final`，passed状态保留。接着只安全集成精确3文件产品/回归/契约，不带入本地WIP/probe或临时配置/依赖链接/证据，不覆盖main事实文档；完整主线核心/开发/生产/本轮全八类工具及Private仍需实际验证，不能借专项171/54当完整834/108，所有原失败及真实IME/Mac/字体/阅读器/低配性能待验收继续保留，复制功能仍未浏览器验收。
- 根候选7fd7464仅更新实际专项/54工具和归档契约，其产品/测试blob与精确d952430逐项一致。安全squash到干净main生成独立署名功能提交 **cd90720e1895386ccc5ce8ce1ec82c8c329dcf19**，只3文件（默认根提示/新3浏览器/契约），tree逐文件与候选核对、原main事实文档不覆盖，WIP/probe/临时配置/依赖链接/证据历史未带入或推送。新main完整核心/构建/31Python后完整开发Chromium实际已启动，独立新`preview-root-rendering-main-core.log`/`preview-root-rendering-main-development`，原6 workers/fullyParallel/零重试，全部结果待通知；通过后才正式新构建/4173不复用完整三引擎与全八类新工具/归档/Private交付，不借专项或预测数。只剩6份事实/设计/README/人工清单文档修改，无实际限额；复制候选继续隔离未运行。
- 新main cd90720实际**47文件/442完整单元、构建及31Python首轮通过**（54.49秒/2.972秒），**278完整开发Chromium首轮全部通过**（4.0分钟），无skipped/失败，原6 workers/fullyParallel/零重试/全部条件不改、不与专项累计。111完整输出/核心及开发日志625,767,071bytes完整复制与逐文件SHA-256/bytes双重复核归档`preview-root-rendering-main-development-final`，passed状态保留。正式完整生产已重新构建/4173独立不复用/原6 workers/fullyParallel/零重试实际启动，独立`preview-root-rendering-main-production`/日志，结果待通知；全八类本轮新工具/最终归档/署名文档及Private交付未执行，不借历史823或专项171称完整834，复制候选仍隔离无浏览器结果。
- 完整生产运行期间只读发布预检：首次`gh repo view`的GraphQL端点TLS握手超时/退出1，后续Git/署名核对/发布未执行，失败另存本机。未改凭据/proxy/TLS校验或推送；另对不同端点独立并行原生`git ls-remote`与REST读取实际成功，远端完整SHA仍**b10b54b863683969d6f7c67afde1f9a230fee9e3**、`TYC1211/epub-editor`仍Private。不能以REST成功改写GraphQL失败/称所有网络恢复或新交付，发布后还需实际再次核对远端HEAD/Private/author和committer；这不是限额或浏览器/书籍验收结果，原生产仍待通知。
- cd90720正式生产实际**834完整三引擎首轮全部通过**（11.3分钟），每次新构建/原4173独立不复用/6 workers/fullyParallel/零重试/5秒与90秒/2px/完整内容资源/历史/三表SHA-256和零异常条件不改，无skipped/失败。完整主线442/278/834与构建及31Python分别通过，不与171专项/对照或前批数重叠累计，原823/2/162/9/诊断5/1等失败输出/trace不改写。八类本轮新输出独立bytes/显式实际5.4.0与15XHTML已实际另启动、待通知；108完整EPUB计划54导出+54完整原输入、不借旧报告，最终完整归档/署名进展/原生Private推送及实际复核仍未执行，复制候选继续隔离。
- 八类本轮新**108完整EPUB（54导出+54完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁与显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致实际全部通过，另**15XHTML全bytes通过**；未借旧输出或报告，不算108导出/新增真实书籍，不借小合成规范结果代替其他大ZIP/新UI或阅读器验收。438完整生产输出/108报告/核心与生产工具日志/原GraphQL网络失败及独立预检记录共**1,878,064,905bytes**完整复制及逐文件SHA-256/bytes前后与二次复核归档`preview-root-rendering-main-final/manifest.json`，passed状态保留；开发111文件625,767,071bytes另归档。明确仅暂存6份设计/README/进展/两契约/人工清单文档，产品测试和预算/依赖/数据库/0.3.0不改；接着指定author/committer署名提交/原生推送，再独立核对真实远端完整SHA、Private和署名，之前不叫新交付，复制候选仍隔离未运行。
- 只6份文档署名验收提交 **7893335e4060f99b22e64d9600d52de8ea8980a0**已实际原生Git快进推送到`TYC1211/epub-editor`的main，发布前后REST确认Private、原生`ls-remote`确认完整远端SHA一致，并读取远端commit核对author/committer均`yingcheng tong <tyc1211@qq.com>`。本机`preview-root-rendering-main-private-publish.log`和`preview-root-rendering-main-private-delivery.json`保留实际响应，原GraphQL TLS失败不改写，未关TLS验证/改凭据/使用API写对象发布helper。原WIP/probe/复制候选/临时配置/依赖链接/书籍/导出/证据/会话未上传；只把上述真实发布确认5份文档入库、随后再原生推送并核对最新远端。复制专项尚未运行，接着基于实际交付安全同步、每次新构建/独立5190/6 workers/fullyParallel/零重试首次27专项，不把受控clipboard API算真实系统/权限或Mac验收，原失败/限制继续保留。
- 发布确认只5份文档署名 **0cdc32e8ab9d225b79088dde95abdbed999e9cc4**亦已实际原生快进推送，重新独立核对最新原生远端完整SHA/REST Private/远端author和committer指定署名全部成功，工作区与origin/main一致；响应留`preview-root-rendering-main-private-confirmation-publish.log`/`preview-root-rendering-main-private-confirmation.json`，源码/测试与执行基线cd90720完全不改。随后在`work/book-path-copy`保留31b274f/WIP，安全合并实际交付生成本地c1e54a6，全部复制产品/回归/验证器逐blob前后相同；仅更新本地契约d98fb81后，完整核心/新构建/32Python及9×3生产首次专项已实际启动，独立`book-path-copy-synced-first-production`/日志、原5190不复用/6 workers/fullyParallel/零重试/5秒与90秒/全部条件不改。结果待实际通知、没有第二套浏览器/大型Java并发，不计预计或原22专项当完整通过；受控API不叫系统剪贴板/权限/底层异步次序或IME/Mac验收。复制仍未集成/推送，main仅本续接事实文档变动，所有旧失败和未验收限制保留，无实际限额。
- 隔离复制d98fb81实际**49文件/451完整单元/构建与32Python首轮通过**（54.92秒/3.223秒），**27三引擎专项首轮全部通过**（23.4秒），原并行/零重试/全部source/history/三表/导出与零异常条件不改，不与原22或主线442累计。本轮6新导出+6完整原输入独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一CSS补丁和显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致全部通过，27完整输出/报告/日志129,296bytes双重复核归档`book-path-copy-synced-targeted-final`，不算12导出或新真实书籍。原侧栏/路径/历史/选区/行选择/渲染三引擎回归随后首次执行，结果待通知，完整main及复制Private交付未执行。用户现要求**当前复制路径功能完成验收与交付后暂停开发，不开启下一功能**；保留全部失败/未验收限制、不把计划/待通知当完成，无实际限额。
- 复制版本既有6文件（筛选/路径/历史/选区/行选择/渲染）另实际**102三引擎首轮全部通过**（1.4分钟），原新构建/5190不复用/6 workers/fullyParallel/零重试与全部条件不改；47完整输出/日志139,104bytes双重复核归档`book-path-copy-existing-regressions-final`，不与27专项或后续全套重叠累计、不算新Java规范样本。接着相对真实交付0cdc32e只安全squash精确11文件、保留全部WIP/合并历史而不带入main，原main事实文档不覆盖，执行blob与d98fb81一致；完整main/9类本轮新工具/归档与Private均待实际执行，完成当前功能后暂停，不开下一功能。
- 隔离契约保存为本地c2a7fff后，相对0cdc32e精确11文件安全squash并独立署名集成 **5ec31a5273deab4fb4c75349e55faca5dd2ee3bf**，唯一父提交为0cdc32e；全部10执行文件逐blob与d98fb81相同，11文件与候选tree相同，原main未提交进展SHA-256前后不变。本机`book-path-copy-safe-integration.log`保留完整命令/身份/差异核对，WIP/合并历史仅本地保留、不带入main；完整核心/新构建/32Python已实际启动、待通知，完整开发/生产与9类新工具/归档/Private仍待执行，不重复累计专项。
- 5ec31a5主线**49文件/451完整单元、构建及32Python首轮全部通过**（56.26秒/3.257秒），没有skipped/失败，不借候选/旧主线数当新结果；产品/自动测试/预算/依赖/数据库和0.3.0未在运行期间改变。完整开发Chromium实际已启动，原6 workers/fullyParallel/零重试/全部条件，独立新`book-path-copy-main-development-first`/日志，结果待实际通知；未启动第二套浏览器或大型Java，完整生产与新工具/归档/Private仍待执行，交付后暂停。
- 5ec31a5完整开发Chromium实际**287项首轮全部通过**（4.0分钟），无skipped/失败，原6 workers/fullyParallel/零重试/全部条件不改；115完整输出/核心及开发日志**625,779,840bytes**逐文件SHA-256/bytes前后与二次复核归档`book-path-copy-main-development-final`，不借历史输出或称开发产物新Java通过。本轮只读REST/原生Git预检确认仓库仍Private、远端0cdc32e，响应另留本机`book-path-copy-main-private-preflight`，尚未发布。正式完整生产已实际重新构建并启动，原4173独立不复用/6 workers/fullyParallel/零重试/5秒与90秒/2px和全部条件，独立新`book-path-copy-main-production-first`/日志，结果待通知；不启动第二套浏览器或大型Java，不借专项27/102或原834当通过。仅完成本轮新工具/归档/Private后暂停。
- 5ec31a5正式完整生产实际**861三引擎首轮全部通过**（11.4分钟），新构建/4173独立不复用/原6 workers/fullyParallel/零重试/5秒与90秒/2px和全部source/history/三表原ZIP SHA-256/完整资源导出及零异常条件不改，无skipped/失败。与49文件451完整单元/287完整开发/构建及32Python分别按完整范围通过，不与27/102专项或上轮834累计，不冲销原823/2等失败。全套浏览器结束后才启动path-copy与原八类本轮新输出独立全bytes/显式实际5.4.0及15XHTML检查，独立新`book-path-copy-main-tools-first.log`，结果待通知；计划120完整EPUB（60新导出+60完整原输入）不提前算通过，完整生产归档/署名Private交付仍未执行，完成后暂停。
- 本轮9类新**120完整EPUB（60导出+60完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致实际全部通过，另**15XHTML全bytes通过**，120报告又逐项复核；不借专项12/历史108、不是120导出或新增真实书籍。新path-copy复用完整11条目ZIP名字夹具，方向/非spine的13文件组别仍仅UI/基础检查，不叫额外Java规范通过；无效备份/下报ZIP不作Java输入，不借小规范样本替代其他大ZIP/阅读器。**463完整输出/120报告/核心生产工具与安全集成及只读预检记录1,878,194,545bytes**逐文件SHA-256/bytes前后与二次复核归档`book-path-copy-main-final/manifest.json`，passed状态保留；开发115文件625,779,840bytes另归档。当前仅5份文档修改，执行文件/预算/依赖/schema/0.3.0不变，原WIP/失败/会话/书籍/导出/凭据不上传；接着指定author/committer署名提交/原生快进推送并实际核对最新远端SHA、Private及署名，未执行前不叫新交付，结束后暂停。
- 只5份验收/README/设计/进展/人工清单文档指定署名提交 **cb4fa05e8669aa263c54059194e04536c58cd8db**，执行blob与5ec31a5不变，工作区干净；已实际原生Git快进推送0cdc32e→cb4fa05。发布前后REST确认`TYC1211/epub-editor` Private/visibility=private，原生`ls-remote`确认完整远端SHA=cb4fa05，远端author/committer均`yingcheng tong <tyc1211@qq.com>`，main与origin/main一致；实际响应留`book-path-copy-main-private-publish.log`/`book-path-copy-main-private-delivery.json`，未关TLS验证/改凭据/强推或使用Git对象API替代发布，原网络失败另留。WIP/探针/临时配置/依赖链接/原书/导出/证据/会话/凭据未上传。**本功能已交付，按用户要求暂停开发，不开启下一功能**；只将这一真实发布/暂停事实同步4份文档、署名推送后实际核对最新远端，不改产品/自动测试或借文档算新一轮验收，全部失败/未验收项保留，无实际限额。
- 基于已Private交付并核对的b10b54b，在原隔离路径树保持固定22 BMP字符可视转义、bdi basename和当前完整可视路径说明；原title/raw筛选/点击身份与顺序/编号保留。只从spine/manifest元数据派生，不读源/bytes，不写路径/正文/历史/草稿/导出，无重命名或新增权限；不是全Unicode/所有UI防方向伪装。
- 此前隔离合并d569bc7保留原WIP及双方body-batch/path-display验证器，没有覆盖改动或推送WIP。组合版本**13核心/构建首轮通过**（943ms），**31完整Python自测通过**（5.500秒），新构建生产6 workers/fullyParallel/零重试/独立5189不复用的**12三引擎专项首轮通过**（23.0秒），原5秒/完整bytes/三表真实原ZIP SHA-256/raw路径恢复/所有历史和零异常条件不改；专项工具完成后才集成上方89eee43。其他13文件组别夹具只基础检查/浏览器UI、不借作Java或新增真实书籍。
- 主线最新交付仍429/271/813、七类96完整文件独立/实际5.4.0及15XHTML全bytes、30Python，b10b54b与3abdbfc已核对Private/远端SHA/署名；新专项与旧13/28/主线不累计。工具完成/归档后才以独立署名提交功能、完整单元/构建/开发/生产及本轮新工具，所有旧失败保留，真实IME/Mac/阅读器/长期存储/自然异常继续待验收；没有实际限额记录。

### 前批已交付（2026-10-05–06）：ZIP 文件名身份与完整正文预览

该交付批完整主线**429单元/271开发/813生产及构建首轮全部通过**，30Python另通过，七类96完整EPUB独立bytes/实际5.4.0与15XHTML全bytes通过，完整证据归档。验收记录`3abdbfc`及发布确认b10b54b已实际推送并复核Private、远端SHA及署名；旧失败不改写。该时点路径显示仍隔离、不计入这批通过，后续进展与823/2失败见上方，不以历史813冲销新失败。真实IME/Mac/阅读器、长期存储/自然异常及低配内存继续保留，尚未实际遇限额。

- 独立`050021e`基于BOM交付/推送Private `a49a941`安全快进main、未推送。只让中央/本地ZIP头的UTF-8名字解码使用`fatal:true, ignoreBOM:true`，名字开头U+FEFF按真实名字字符保留，不将不同路径合并；不改书内文本BOM表示/序列化、JSZip实际/unsafeOriginalName核对、路径规则/预算/导出回退。
- 原4个完整小STORE ZIP核心全部实际失败，日志仅本机`zip-name-first-core.log`；修复后18核心及构建通过，含真实前缀/普通名字、两方向头不符在JSZip前拒绝、NFC/组合/空格/大小写/内部FEFF不规范化，实际重复/目录冲突/不安全路径/fatal UTF-8仍拒绝、目录物理计费不作文件发布。原readZip最终名字保护仍在，不能泛称旧预检问题已经导致任意读取或保护全部绕过。
- 完整合成EPUB11条目/8manifest/2spine含`names.css`与`\uFEFFnames.css`两root CSS，内容均无BOM，OPF/章采用转义引用。独立5188/3 workers/零重试/不复用的9次三引擎首轮通过（20.1秒），实际CSS颜色/完整路径/缓存/草稿原ZIP指纹/恢复/唯一前缀CSS修改及两方向拒绝后的旧书/redo保留；原时限/字节/零异常不改，第二方向不借第一方向旧notice。
- 专项6新导出+6完整原输入独立全11文件/PNG/ZIP CRC/完整DEFLATE EOF/OPF/4处CRLF/唯一CSS补丁及实际5.4.0零fatal/error/warning/usage通过，本次新报告/绝对路径/filename/版本一致；28输出/报告136,284bytes本机`zip-name-first`及SHA-256/bytes清单，不上传。27Python自测另通过、mock不是Java，专项与全套不累计，小STORE负向ZIP不作规范工具输入/不是新增真实书籍。
- main**42文件/417完整单元、260完整开发Chromium及构建首轮通过**（95.61秒/5.5分钟），原fullyParallel/6 workers/零重试/时限/全部条件；完整生产首轮**779过/1败**（14.5分钟），WebKit百万字符章首次预览5秒内找不到目标，不能称780完整通过/交付。开发另一次CodeMirror测量循环告警无失败/可归因栈，不与React/update-listener混同；不借前批399/257/771或预计数量作通过，详见 [名字身份验收](../ZIP-NAME-IDENTITY-ACCEPTANCE.md)。
- 下一批仅独立`work/file-path-visibility`准备只读路径提示：固定22个BMP不可见/方向字符标作大写转义，真实路径/raw筛选/点击身份、正文/资源/历史/草稿格式不改。**13核心/最终构建与28Python自测通过**，SSR确认不读原字节或修改源码/不发父回调/markup普通文本转义/禁用状态；首次tsx未被原收集规则执行、未计通过，改成ts/createElement后两文件13实际通过。4浏览器已编写未执行；组别夹具13文件基础检查通过、未导出/Java，不改全局配置，不称全Unicode同形检测或统一所有UI，raw标题保留、未集成/计入417。
- 5173健康检查拒绝连接，完整开发结束后已重新启动独立持续main服务并实际HTTP200；不拿临时Playwright服务当持续可用保证，不复用生产4173。真实IME/Mac/阅读器、长期存储/自然异常仍保留，实际限额才记录续接点。
- 首轮生产298输出/报告（1,877,612,405bytes）逐文件SHA-256/bytes核对归档本机`zip-name-main-production-first`，未覆盖/抹去失败。只读trace显示目标预览在原断言失败回复后约477.5ms的DOM快照中已出现，源码仍完整100万/原v0，缺的是及时初始预览；不说明正文丢失/永久无预览或断言应放宽。当前准备阶段计时诊断，不降低并行/延长5秒/原总时限或直接重跑碰通过；最终交付阻塞，下一批路径提示仍隔离。
- 独立`work/preview-startup-diagnostic`基于`050021e`，临时默认关闭探针只透传/计phase与length/时间、不记正文或路径、不改调度/配置/异常。隔离构建及安静一次WebKit诊断通过；扩充measure/timer/桥document后6 workers/fullyParallel/零重试的六次诊断**5过1败**，原5秒仍失败即抛，非重跑冲销原失败。失败parse153ms/build85ms/editor最大measure17ms，提交至父initialize约4.5秒，准备iframe内部构造/布局细分；尚不称原根因闭环/修复。main无探针修改、不改普通断言或激活后加evaluate推迟起算。
- 再细分iframe script-start/restore/report，六次诊断**5过1败**，失败提交至script-start约4.3秒而restore6ms/report3ms；再加native srcdoc setter透传计时，六次**6过**但该空档仍约2.7–4.3秒、setter仅1–3ms。不是产品修复/根因闭环或把原779/1改作通过；四个诊断31文件/2,517,207bytes完整SHA-256/bytes清单，主线完整首轮失败日志另保留。
- 主线首轮新输出ZIP名字6+6/BOM9+9/行选择6+6/选区6+6/折叠6+6/累计9+9共**84完整EPUB独立全字节/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际5.4.0零fatal/error/warning/usage通过**；15XHTML输入/下载/备份全部bytes另通过，新报告/当前绝对路径/filename/版本一致，无浏览器重叠。首轮及新报告**382文件/1,878,203,952bytes**逐文件SHA-256/bytes复制核对归档本机`zip-name-main-first-with-tools`，仍保留`.last-run` failed，不能冲销779/1或叫84导出/新增真实样本。
- 独立`work/preview-document-url`比较完整安全HTML经UTF-8 Blob文档URL载入，20核心/构建通过；工具结束/归档后5191/6 workers/WebKit/零重试原百万初始对照实际**5过1败**，仍约4.2秒src发布/ready收到空档，未可靠改善，**不采用/合入、不扩大迁移其他测试**。2生命周期浏览器未执行，不计入417/260/完整通过；对照失败trace/日志保留，不称低配内存或原根因闭环，main加载方式不改。
- 后续head计时六次6过，属性发布后37–102ms head已执行，再2.67–3.97秒才到body末桥/DCL/load，主要空档在正文解析/构造区间、非iframe未启动；此阶段区间不是纯CPU或原所有自然异常独立归因。隔离`work/preview-frame-navigation`只避免准备时empty srcdoc中间导航（初始不建空frame/刷新保留旧完整但隐藏且认证无效），SSR原1实际失败保留，18核心/构建与6诊断通过、时限/数据/桥权限不改，空档仍与基线波动重叠，不能称修复。
- 空白导航2新测试+原桥安全/位置/重入/章边界三引擎生产专项首轮**74过1败**（47.8秒），WebKit新fixture读取contentDocument发出Sandbox access violation导致零pageerror断言失败，非root大章超时通过证明；输出/trace/日志保留。只改成frame内有效window.origin=null和原精确sandbox断言，原桥权限攻击/零异常/5秒/慢总时限不动；修正后新6次通过（6.0秒）、构建及完整75专项通过（47.8秒），不冲销74/1或计全套通过。
- 进一步独立`work/preview-body-batch`保留同一完整安全HTML/srcdoc与原body属性，先取节点/链接身份Set，再将所有正文子节点放入trusted inert template，只由原nonce桥一次接回原body/首layout后走原load/init握手；不截断/虚拟化/删资源/DOM回源或改CSP/同源权限/去抖/所有预算。原5新VM回归4败1过只证明无新deferred选项、并非旧bridge正常模式错误发布；候选23核心/构建/28Python自测通过。5193/6 workers/WebKit/零重试百万初始诊断6过（5.5秒），发布至ready约1.6–2.4秒有所改善，不等原混合全套/低配或自然异常根因闭环。
- 正文候选新增2保真/草稿浏览器首轮**3过3败**（11.5秒），3失败是新测试误将混合段落source-only入口当禁用“编辑文字”；App代码及真实快照均按原设计显示“在代码中编辑”。只改新测试核对编辑文字/textarea不存在、代码入口可用、准确原因/源码/history不变，原断言/时限/零异常不动；重新构建后新6+原75生产专项**81通过**（51.3秒）。6新导出+6完整原输入独立全9文件/PNG/CRC/DEFLATE EOF/OPF/4处CRLF/唯一text补丁及实际5.4.0全零/新报告通过，无浏览器重叠、不冲销779/1。
- 后续head/Blob/frame/body的85输出及日志23,505,538bytes已逐文件SHA-256/bytes复核清单`preview-startup-candidates-first-manifest.json`，3份failed状态未改。追加书内template安全夹具初轮三引擎**3败**：三trace明确原XML DOMParser模板inert子树不进入querySelectorAll、原源码mapping核对拒绝，不是新桥吞正文/执行脚本。只修新fixture保留这个已有拒绝/不允许frame或编辑导出/完整备份，再用无template的lookalike raw attrs核对可信正文/合法点击，产品/mapping/5秒/并行不改。81专项和12新报告+后3败共47文件9,346,874bytes另逐文件SHA-256/bytes复核清单`preview-body-batch-targeted-first-with-tools-manifest.json`。
- 修正后重新构建，完整新9+原75三引擎生产专项**84通过**（52.7秒），这次新6导出+6完整原输入也独立全字节/实际5.4.0全零/新报告复验，28Python另通过（2.826秒）、mock不是Java。39输出/报告/日志6,632,691bytes逐文件SHA-256/bytes复核清单`preview-body-batch-targeted-final-manifest.json`。独立署名提交`4ebfcbb`安全快进main（原5份未提交文档保留），只合入产品/固定回归/验证器与 [接入验收](../PREVIEW-BODY-BATCH-ACCEPTANCE.md)，不含探针/临时配置/node_modules/输出。
- 新main **44文件/423完整单元、构建首轮通过**（54.40秒），28Python另复验通过（2.853秒），无skipped/失败。完整开发Chromium **265项首轮通过**（3.7分钟），原6 workers/fullyParallel/零重试/全部条件，输出新本机目录`preview-body-main-development`、`.last-run` passed，不覆盖旧证据；日志另一次CodeMirror测量循环告警，未导致失败、无归因栈，不混同/声称已解释其他自然异常。
- 收到开发结果后完整生产按每次构建/原独立4173不复用流程实际**792过3败**（11.1分钟）：Firefox的64 MiB正向与24 MiB正向/负向均超过原90秒总时限。原百万章这次通过不冲销其他失败/旧779/1。三trace最后均停在iframe进入后`html[data-preview-ready=true]`原5000ms断言，未收到完成回复，前一父同步badge约301–361ms正常回复，不能直接归因压缩慢/正文丢失或自然Firefox异常全解释。311完整生产输出/日志1,869,817,230bytes、106开发输出/核心日志625,751,261bytes已逐文件SHA-256/bytes复核清单，生产`.last-run`仍failed、失败/trace不覆盖。独立`work/preview-firefox-navigation`基于4ebfcbb准备每完整文档的新frame身份比较，尚未更改产品/运行新浏览器，不降低并行/加重试/放宽原时限；完整交付仍阻塞、Private远端仍a49a941。
- 最终工具首轮body-batch的6导出+6原输入全bytes已核对，但实际5.4.0报告路径被写为`./.-local-evidence/...`，严格身份验证拒绝（不是规范通过），后续场景未执行。6新错误报告与日志共7文件41,295bytes复制/散列核对留`preview-body-main-first-tool-failure`，不删除/改报告。同一完整合成输入实际JAR三种调用对照证实：cwd在`epub-editor`且绝对sibling路径失败身份，cwd在共同祖先或书籍目录+basename时实际报告路径正确、全零。
- 独立工具修复`2a47415`仅改Java调用cwd/精确basename和报告按实际cwd严格解析，不改变Python全局cwd/版本/诊断/120秒/bytes条件。新3项收集原码1过1fail1error保留，修正后**30完整Python自测**（3.020秒）与本轮新body-batch12/zip-names12/BOM18/行选择12/选区12/折叠12/累计18共**96完整EPUB**全bytes/CRC/DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新JSON/绝对路径/filename/版本一致通过；另15XHTML全bytes通过、无效备份不作Java输入。48新导出+48完整原输入，不是96导出/新真实书籍，mock不算Java；大型工具全部结束后才运行下一轮浏览器。408完整失败生产输出/报告/日志1,870,492,841bytes复制及逐文件SHA-256/bytes复核留`preview-body-main-first-with-tools`，failed状态与3trace未改；独立署名提交工具安全快进main（原6未提交文档保留）、未推送，细节见 [调用验收](../EPUBCHECK-INVOCATION-ACCEPTANCE.md)。
- 新6frame身份契约在旧`4ebfcbb`实际**1过5败**（10.0秒）：三引擎复用同DOM frame；Firefox/WebKit录制旧native selection event由测试换为新nonce后也选择旧h1，Chromium该回放通过。原nonce未知给书内代码，不能称任意攻击或原channel校验失效；是新的防御身份契约，不直接证明三次自然超时根因。5trace/日志保留，候选只将已prepared完整nonce文档的frame key绑定channel，不改父scroll/anchor/选择/zoom/导航、CSP/权限/bridge/init或预算，无随机render key/空blank重载，单纯选择/缩放不重建；已启动新6+原安全/位置/重入/百万章及64 MiB/24 MiB/128 MiB ZIP专项，原6 workers/fullyParallel/零重试/5秒和90秒不改，结果待通知、候选尚未集成。
- 上述key候选23核心/构建通过，完整专项实际**110过1败**（2.6分钟），新6与三类21大ZIP通过不冲销原Firefox“前文增长保持段落位置”回归；原`<2px`/5秒收到2529.3999px偏差，afterEach实际scroll=0/viewport363/height4127/ready=true，完整失败trace保留。临时数字位置生命周期诊断六并行Firefox6过（6.8秒）未复现失败，不能冲销110/1。进一步只拦截旧普通position report，保留真实scroll/原源码/原2px与5秒，只-key候选三引擎**1过2败**（10.2秒），Firefox/WebKit偏差2529.3999/2528.375，证实替换frame不能仅依赖已到parent的旧rAF报告，不泛称所有自然根因。
- 继续隔离新增一次精确旧Window/origin/channel/request认证的只读位置快照；旧普通监听退休，快照不调用父回调/编辑/导航，不作为普通预览消息，回应或1秒有界fallback后撤销监听再prepare新完整文档，下一输入/组件退休立即取消，解析后仍核对active。没有额外书内权限、源序列化、自动重试或5秒/2px放宽，无响应只用最后metadata、不承诺精确像素。新6核心及保持延迟报告/取消旧输入/一次fallback晚回复的3新浏览器与原专项已启动，结果待通知、未集成/推送；所有临时探针不提交。21先诊断文件11,618,209bytes（实际JAR三目录比较、原执行器自测失败、只读三超时观察、frame原1/5）已逐文件SHA-256/bytes复核清单；不称完整验收或所有自然异常已解释。
- 带位置快照的候选实际**29核心/构建与120项三引擎专项通过**（187ms/2.7分钟），原5秒/2px及90秒/6 workers/fullyParallel/零重试不改，旧位置失败与受控延迟也得到本轮通过；不重叠累计120+110/旧23或冲销main792/3。第6浏览器（旧快照挂起后切章/回放晚事件不发布、不漏scroll且原修改章/历史保留）产品不变、重新构建后另**三引擎3项通过**（6.2秒），不叫一次完整123混合专项。
- 浏览器全结束后，本120新body-batch6+6/累计9+9共**30完整EPUB**独立全bytes/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新报告/绝对路径/filename/版本一致通过；其他ZIP只原浏览器bytes、不借旧独立规范结果。110/1/数字6过/受控1/2的123文件1,760,840,884bytes逐文件SHA-256/bytes清单保留failed/所有trace；120输出/新30报告/日志及额外3切章共140文件1,747,740,751bytes完整复制/两次散列复核归档。独立署名`c6987c5`安全快进main，只合入两个产品文件/6核心/6浏览器及 [frame身份验收](../PREVIEW-FRAME-GENERATION-ACCEPTANCE.md)，不含探针/配置/node_modules/证据。main完整单元/构建/Python已启动，结果待通知；开发/生产/最终工具/交付未执行，仍未推送/记录实际限额。
- 路径显示独立树此前ff被Git保护拒绝后，10原改动/新文件逐bytes/SHA-256复制保留，WIP署名`ebc0424`仅本地保存、未集成/推送/当验收。隔离`6da99aa`合并main2a47415两处验证器冲突，只保留双方path-display/body-batch profile与自测，所有原expected bytes静态核对相同，不覆盖原改动；新组合版本核心/构建/Python和4浏览器仍待执行，不计入本轮主线通过。
- 集成`c6987c5`后新main **45文件/429完整单元、构建与30Python首轮通过**（54.76秒/2.901秒），无skipped/失败，不借29专项计完整通过。完整开发Chromium按原6 workers/fullyParallel/零重试实际**271项首轮通过**（3.8分钟），独立新输出`preview-generation-main-development`的`.last-run` passed、日志保留。收到结果后才启动每次构建/独立4173不复用的完整生产，使用新输出`preview-generation-main-production`，结果待通知；新工具/最终归档/署名进展与Private推送仍待执行，旧792/3/779/1和全部其他失败继续保留。路径树只静态无冲突接入同一frame版本，未运行浏览器或改变main，不计入429/271或生产预计数量。
- 上述主线完整生产实际**813项首轮全部通过**（10.8分钟），无skipped/失败，原6 workers/fullyParallel/零重试/5秒与90秒/全部断言不改，独立4173不复用及新passed状态/日志保留。这是真实新完整通过，旧779/1/792/3及各专项失败结论仍为历史；不称所有自然异常根因或低配/内存/真实阅读器已验收。开发106输出/核心与开发日志625,751,196bytes完整复制/逐文件SHA-256及bytes双重复核归档`preview-generation-main-development-final`；这批开发输出不借生产或历史Java当规范结果。本轮生产新输出七类独立bytes与实际5.4.0已启动，结果待通知，未启动路径浏览器或先行推送。
- 私有仓库REST复核private=true/visibility=private、origin URL正确；远端ref首核对EOF，Git原HTTPS核对TLS握手失败，独立诊断github.com TLS EOF而api.github.com HTTP200、未发现代理配置，随后官方API实际ref仍a49a941。不是测试失败/真实限额或关闭TLS校验的理由；计划在最终工具/归档/署名文档后使用可用的官方Git对象API传输，并严格要求每个blob/tree/commit的SHA与本机Git一致、最后非force快进main，失败则不改remote ref/本地提交身份，不能提前当已推送。独立5173持久main进程PID1174669仍在正确cwd、本次HTTP200，不称长期可用性。
- 本轮最终工具全部实际结束：正文12/ZIP名字12/BOM18/行选择12/选区12/折叠12/累计18共**96完整EPUB（48新导出+48完整原输入）**全条目bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及显式实际5.4.0四类全零/新JSON/实际cwd解析后的绝对路径/filename/版本一致通过；另15XHTML全bytes，无效backup/下报ZIP不作Java输入，其他ZIP场景本轮仅浏览器原bytes检查。不借先前96或专项30累计/当新增真实书籍，mock不算Java。**408文件/1,877,924,700bytes**复制及逐文件SHA-256/bytes前后与二次复核留`preview-generation-main-final/manifest.json`，passed状态/日志保留，全部旧失败另留。署名进展提交/官方API准确发布正进行，路径浏览器尚未启动，迁移方法继续区分Git/OpenCode V2 JSON/IndexedDB本机草稿，不上传会话/秘密或真实书籍。
- 署名验收提交**`3abdbfc3ee5e74fdd727e4cb7c3fd202aab9ffbd`**已通过原生`git push origin main`实际成功（a49a941→3abdbfc），随后`git ls-remote`核对完整SHA、GitHub REST核对private=true/visibility=private以及author/committer均`yingcheng tong <tyc1211@qq.com>`，本机main与origin/main一致、无未提交改动。此前TLS错误保留，但连接恢复后不需要/没有执行Git对象API替代方案，不修改证书校验、提交SHA或强推历史。推送日志本机保留，Git/OpenCode V2 JSON/IndexedDB仍分别迁移。下一批继续隔离路径提示，未执行/预计数量不算通过，尚未实际遇限额。
- 开发结束后5173又实际拒绝连接，已用独立持久main开发进程重启并实际HTTP200，不把Playwright临时webServer当持续服务、不复用4173，非长期可用性验收。生产期间只在路径显示隔离树加强真实三表/原ZIP指纹与raw路径恢复断言，未执行浏览器/新构建、未更改本轮main产品；不干扰完整回归或计入423/265。

### 上一轮（2026-10-05）：原UTF-8 BOM序列化保真

- 独立BOM修复`3517de9`基于行选择交付/推送`621bf0d`安全快进main，完整验收与文档随本批提交。默认解码隐藏原UTF-8 BOM的既有源码/草稿表示不改；EPUB修改条目、独立XHTML下载和当前源码备份根据当前原始bytes保留一次`EF BB BF`。实际源码U+FEFF是payload、即使开头也不吞/合并，无标记原文件不凭空加前缀；未改条目原bytes、未提交阅读文字备份无原前缀。
- 不改TextDecoder/数据库/旧schema1草稿字段/UTF-16偏移、源码/版本/undo-redo/解析或许可。最终UTF-8bytes包含保留3bytes后进入原压缩等级和ZIP全预算生成后检查，可能改变包长度，越界仍拒绝而保留修改；新项目不借旧前缀，原身份计算失败时使用已有candidate。不称增加编码状态为新增真实样本，源码选区仅计当前decoded State，不计被隐藏编码前缀，实际payload U+FEFF仍1单位。
- 真实XHTML/CSS修改后丢3bytes两项都失败、首版合并payload前缀又8过1败，证据保留；最终**13核心/独立与main构建通过**，含旧decoded XHTML/EPUB草稿/实际选区位置/pending显式提交、原项目不变、完整条目和最终3bytes跨等级门槛/STORE再生成。新增大字节核心初轮12过1败超时，仅用原生全字节比较和长度核对替代递归matcher，产品/原5秒/全部条件不变、不自动重试；详见 [BOM验收](../SOURCE-BOM-ACCEPTANCE.md)。
- 独立5187/3 workers/零重试/不复用首轮**13过5败**（33.1秒）：整段native insertText跨平台规范化CRLF、全局digest注入命中Dexie SHA-512探针；只改末尾实际单点输入及精确原文件SHA-256失败注入，不过滤pageerror/未处理拒绝/console、不删完整bytes/历史/原时限。44证据/9,087,096bytes另留本机`source-bom-first`与SHA-256/bytes清单，第二阶段**18次三引擎全部通过**（33.8秒），原失败保留。
- 新BOM固定场景独立核对专项**9新导出+9完整原输入**全9文件/PNG/ZIP CRC/完整DEFLATE EOF/OPF/4处CRLF与唯一章或CSS补丁；另15份XHTML原输入/下载/备份的完整前缀及payload bytes通过，**本专项未跑Java**，无效源码备份不作规范输入/不是18导出或真实书籍。Python首轮24过1错为方法作用域NameError/既有重复检查未执行，恢复原作用域/所有条件后**25自测通过**（13显示+12累计），mock不是Java/与TypeScript分开。
- 最终main**41文件/399完整单元、257完整开发Chromium、771次完整生产三引擎及构建首轮全部通过**（54.55秒/3.6分钟/11.1分钟），原fullyParallel/6 workers/零重试/时限/全部断言，无skipped/失败；生产每次重新构建、4173不复用。25项Python另复验通过（5.117秒），mock不是Java/与TypeScript分开、专项与全套重叠不累计，不借旧输出/预计或前批386/251/753作通过；真实IME/Mac/阅读器、长期存储/配额/自然异常等保留，实际遇限额才记限额与续接点。
- 下一批仍独立`work/zip-name-identity`：文件名不是文本编码前缀，默认解码吞名字开头U+FEFF导致不同名字合并或两份头差异未预拒绝，4项小完整STORE ZIP实际失败/日志保留；不泛称最终导入所有保护已绕过。仅两个名字解码设置ignoreBOM=true，原fatal UTF-8/路径规则/限额/JSZip身份核对不改，**18核心/构建与27Python自测通过**，含完整11条目合成EPUB的两不同root CSS名字/转义引用/唯一补丁/全路径全bytes；3浏览器已编写、未执行/未集成，规范工具未跑。小ZIP不是EPUB规范文件、mock不是Java，实际名字支持不等于工具通过，不计入本批。
- 最终本轮新输出：BOM**9导出+9完整原输入**、行选择**6+6**、选区**6+6**、折叠**6+6**、累计**9+9**全部独立全字节/PNG/ZIP CRC/完整DEFLATE EOF/OPF/唯一CRLF章或CSS补丁核对；**72完整EPUB实际默认5.4.0零fatal/error/warning/usage**，本次新报告/当前绝对路径/filename/版本一致。另15份独立XHTML原输入/下载/备份全bytes通过，无效backup不是Java输入；不是72导出/真实书籍、夹具复用不增加样本，其他ZIP新输出未另独立/Java复验，不挪用历史。
- 355个完整生产输出/报告（1,877,665,920bytes）逐文件SHA-256/bytes核对归档本机`source-bom-main-final`，原失败另保留、不上传；5173持续main服务实际HTTP200，GitHub REST复核private=true/visibility=private，不称长期可用性验收。WebSocket中断不当真实限额/测试失败，仍0.3.0，最新完整基线399/257/771。

### 上一轮（2026-10-04–05）：PC选中当前源码行

- 已交付/推送Private `9f108ac`之后，独立行选择`e22144d`安全快进main，本轮完整验收与文档随main提交。工具栏“选中当前行”仅从单一空光标选择完整原始源码行及已有LF/CRLF，包含缩进/标签/实体/emoji；不按视觉换行、末行不补换行，内部空行可选、空文档/末尾空行禁用。已有非空选区/多个范围不覆盖。
- 纯selection/addToHistory=false、不发changes/effects/正文序列化或新解析，不改源码/版本/undo-redo/预览/资源/依赖/数据库。显式点击滚动并聚焦源码，既有自动展开触及选区的折叠行为不改，不承诺所有折叠不变；没有新快捷键。忙碌/源码与阅读组合输入/未提交文字/模态/真正只读均拒绝程序click，Handle另核对compositionStarted与实际单空光标。可用性绑定editorKey，主选区位置仍按已有草稿字段保存，未增加字段/多范围恢复。
- 独立9核心/构建、5186/3 workers/零重试/不复用的**18次三引擎首轮通过**（29.5秒）：真实源码焦点/DOM选中文字、DOCTYPE半开终点不多计行、CRLF/空行/末行/新空文档、真实redo跨显示/折叠、XHTML/CSS缓存/新项目、原ZIP草稿三表/现有位置字段与完整未改及唯一补丁导出、非空/真实多范围/合成composition/模态/阅读编辑/受控挂起与失败读取拒绝。无pageerror/update-listener/render-phase异常；模拟不是实际IME/Mac/自然异常验收，见 [行选择验收](../SOURCE-LINE-SELECTION-ACCEPTANCE.md)。
- 专项6导出+6完整原输入独立全9文件/PNG与ZIP CRC/DEFLATE EOF/OPF/4处CRLF/唯一补丁通过，该专项未跑Java，复用selection夹具不增加样本/不叫12导出。最终**40文件/386完整单元、251完整开发Chromium、753次完整生产三引擎及构建首轮全部通过**（54.03秒/3.6分钟/11.0分钟），原fullyParallel/6 workers/零重试/时限/全部断言，生产每次构建、4173不复用，无skipped/失败；21项Python自测另复验通过、mock不等于Java，专项与完整重叠不累计，不借旧377/245/735作通过。
- 下一批隔离调查原UTF-8 BOM：现有未改/恢复回归未覆盖修改后，XHTML/CSS两项实际全字节测试都证实丢3字节前缀；失败日志仅本机`source-bom-first-core.log`。独立`work/source-bom-preservation`只准备序列化保留原前缀，不更改解码表示/旧草稿位置/数据库；浏览器未跑，不改本批生产版本或先行集成。首版“已含U+FEFF不加”又在真实双前缀源中丢一个字节组，8过/1败留`source-bom-leading-character-core.log`；实际源码U+FEFF是payload，必须与被解码器隐藏的编码前缀分别保留。
- 只读复查本机现存折叠/基线47份旧trace，无破损/诊断大小跳过，在此限定范围未找到React render-phase/update-listener console；不能替代重启前已丢失的原始栈、说明自然异常全不存在或据此重写产品。诊断JSON仅留本机`source-folds-historical-console-review.json`、不上传，原失败全部保留。
- 最终本轮新输出：行选择**6导出+6完整原输入**、选区**6+6**、折叠**6+6**、累计**9+9**，全部独立全字节/PNG/ZIP CRC/完整DEFLATE EOF/OPF/唯一CRLF补丁核对；**54完整文件实际默认5.4.0零fatal/error/warning/usage**、本次新报告/当前绝对路径/filename/版本一致。累计3下报副本只作负向；不是54导出/真实书籍、同合成夹具复用不增加样本。其他ZIP新输出未另独立/Java复验，历史不替代当前。304个完整生产输出/报告（1,877,494,787bytes）逐文件SHA-256/bytes迁前/后核对归档本机`source-line-main-final`，原失败另保留、不上传。
- 5173复查拒绝连接，独立main开发服务重启并实际HTTP200；非长期可用性验收。GitHub GraphQL隐私复核TLS超时没有当通过，改用REST实际返回private=true/visibility=private；不是生产/浏览器自动重试。最新完整基线386/251/753，仍0.3.0，无真实限额记录。
- 下一批BOM隔离修复**13核心及构建通过**，包括真实payload U+FEFF、旧schema1 decoded XHTML/EPUB草稿/原偏移、pending显式提交、最终3bytes跨压缩等级门槛与原STORE再生成；新增大字节核心初轮12过/1败为5秒超时，改用原生全字节Buffer.compare及独立长度核对，不放宽时限/换部分或散列断言，原失败保留。6浏览器与固定BOM独立验证配置已编写、尚未执行，未集成/不计入386/251/753，等待本批交付；真实IME/Mac/阅读器、长期存储及其他自然异常继续保留。

### 上一轮（2026-10-04）：PC只读源码选区统计

- 基于`3868a5b`，独立选区`e594d3c`安全集成main、真实历史映射异常由`d8aa6f3`修复，完整验收与文档随本批提交。底栏只读原始UTF-16/去重实际覆盖源码行，非空范围才计数；正/反向半开终点到下一行行首不计新行，多范围分开显示选中/总范围数（含空光标）。不是阅读字数/码点/字形或编辑许可，不解码/规范化CRLF/复制全文或发事务，不改源码/选区/undo-redo/解析/安全预算。
- 数值绑定editorKey，经既有onState更新、相同字段保留显示对象；各文件缓存、无效XML/CSS、只读/折叠/显示设置/真实选区均读取当前状态。不加数据库/草稿统计字段，主选区位置仍可按既有流程保存，刷新恢复统计重新计算/历史归零；真实IME候选未进入状态时不猜文字、不夺焦点。
- 8项核心（含1000范围禁止全文/切片spy、实际文档映射、半开CRLF/emoji/部分行交叠/空光标/只读无效源码）及构建复验通过。独立5185/3 workers/零重试浏览器首轮**15过/3败**，跨行全选时模拟composition触发既有CodeMirror删除，快照正文0字符v1/历史1；只改为单行emoji模拟，保留全选无效源码、原字节/历史/禁用状态，第二阶段**三引擎18次通过**。所有失败保留，不称模拟为真实IME/Mac验收；详见 [选区统计验收](../SOURCE-SELECTION-ACCEPTANCE.md)。
- 独立专项6份新导出及各自6份完整原输入，全9文件/PNG/ZIP CRC/DEFLATE EOF/OPF/4处CRLF与唯一补丁由标准库核对通过，该轮未执行Java；不是12导出/真实书籍、不替代最终生产。原main39文件/376完整单元通过，首次完整开发**244过/1败**（3.4分钟、原6 workers），既有history第3次redo恢复失败：trace证实映射选区from136/to0导致新统计lineAt(-1)抛错，打断后续onChange，备份/预览保留旧h2。是产品统计缺陷，不用等待或重试掩盖；82输出/631,670,897bytes逐文件SHA-256/bytes核对归档本机`source-selection-main-dev-first`。
- 修复`d8aa6f3`按实际anchor/head的min/max计UTF-16，范围级行区间排序/合并，不修写选区/历史/正文或升级依赖。**39文件/377完整单元集成、245完整开发Chromium、735次完整生产三引擎及构建通过**（53.97秒/3.4/10.2分钟），原fullyParallel/6 workers/零重试/时限断言、生产4173不复用，无skipped/失败；新增最终v9/136单位7行/未修改/原预览与update-listener console保护执行。9核心/42专项与全套重叠不累计，20项Python自测另通过；开发一条无失败的测量循环告警、生产无该日志，不与统计栈/React混同或泛称全部自然异常已解释。
- 后一批“选中当前源码行”在独立`work/source-line-selection`（基于`d8aa6f3`）准备：9核心/构建与9显示验证器自测通过，6项浏览器已编写、尚未执行；独立5186/3 workers/零重试、不复用，等待本批生产/工具结束。只从单一空光标选择完整原行（含已有CRLF/LF）、纯selection/no history，已有非空/多范围不覆盖；实际选区位置仍正常保存，不加数据库字段，不提前集成或把自测当浏览器/Java。
- 开发全套结束后5173健康检查拒绝连接，已重新启动独立持续main开发服务并核对HTTP200；不把Playwright临时拥有的webServer当持续服务，不复用生产4173。服务状态仅HTTP检查，非长时间可用性/自然异常验收。
- 最终选区**6新导出+6完整原输入**、折叠**6+6**、累计**9+9**，全部独立全字节/PNG和ZIP CRC/DEFLATE EOF/OPF/唯一CRLF补丁核对；**42完整文件实际默认5.4.0零fatal/error/warning/usage**、当前路径/filename/本次新报告/版本一致。累计3个下报副本仅负向，不算规范合格；不是42导出/真实书籍/新增更多样本。其他ZIP新输出未另独立/Java复验，历史不替代当前。280个完整生产输出/报告（1,877,385,563bytes）迁前/后逐文件SHA-256/bytes核对归档本机`source-selection-main-final`，旧失败另保留、不上传；最新完整基线377/245/735，包仍0.3.0，实际限额才记续接点。

### 上一轮（2026-10-04）：PC源码折叠展开与大资源压缩权衡

- 基于`955fd59`，折叠独立`be3c48e`集成为`bf1d2ee`，压缩独立`6a2d74c`快进main，完整验收通过、文档/独立验证器随本批提交。折叠数量绑定editorKey；展开使用纯effects，不改源码/选区/版本/undo-redo/预览/草稿/导出。各文件缓存独立，新项目/草稿恢复重新建立折叠；忙碌/弹窗/未提交阅读文字/组合输入/真实只读拒绝。只声明已锁定language 6.12.4直接依赖，不升级依赖树、包版本或数据库。
- 6项核心及独立/集成构建通过，新增6项浏览器三引擎**18次通过**：真实gutter/嵌套、CRLF/emoji/选区/redo、XHTML/CSS缓存/显示设置、无效XML旧预览、受控暂停/读取失败、新项目、真实三表不变、草稿恢复/完整导出。最初18败源于placeholder假设，第二轮12过/6败源于夹具缺`#start`；仅修夹具/真实DOM断言，未放宽时限或删除字节/历史/引用条件。完整记录见 [展开验收](../SOURCE-FOLDS-ACCEPTANCE.md)。
- 原折叠阶段main **37文件/364项完整单元、239项完整开发及构建通过**，当时生产三轮**711过/6败、715过/2败、716过/1败**仍有Firefox累计download90秒等待；三文件诊断15过/9败，基线/main同配置对照各24通过。default逐例调度实验虽累计9/开发239通过，全套仍715过/2败，已撤销恢复原fullyParallel，不能作为解决方案。全部历史失败保留，当前新策略完整结果见下条，不以重跑碰通过改写历史。
- 旧版本完整对照695过/4败，有实际ENOSPC/空下载/截断trace及WebKit saveAs取消，不能用作有效回归对照或归因正文丢失。/tmp为7.7 GiB tmpfs；11个本轮生成目录的740文件已迁前/后核对SHA-256/bytes完全一致，移到本机磁盘`/home/tyc/epub-editor-local-evidence`，原入口兼容链接保留、不删证据/动工作树或未知缓存。迁后仍有累计超时，不能全部归因tmpfs；资源压力不等于OOM/降频/唯一原因或产品内存保证。
- 可选只读队列探针默认关闭，透传原postMessage、只记录配对等待，不改调度/压缩/时限/断言。Firefox独立诊断3例通过：两个实际128 MiB导出约46秒，各8218任务累计等待247–268毫秒，不支持主要由消息队列排队造成；其余时间不是纯pako CPU测量。
- 独立`6a2d74c`大资源压缩：**实际导出bytes >1 MiB用level4/其他level6**，mimetype首项STORE、至多一次违规项STORE再生成、最终inspectZip/全部预算不变，可能输出更大/越界仍拒绝。25项核心专项/27次生产专项通过；最终**38文件/368项完整单元集成、239项完整开发Chromium、717次完整生产三引擎及构建通过**，原fullyParallel/6 workers/零重试/原时限断言，当前策略首轮通过不抹去早期失败。累计导出+Node核对约14–27秒/包约41.1 MB，不称纯CPU加速比例/低配或所有自然异常已修；细节见 [压缩策略](../EXPORT-COMPRESSION-ACCEPTANCE.md)。
- 最终折叠**6新导出+6原输入**、累计**9新导出+9完整原输入**已全部独立重建全字节/PNG与ZIP CRC/完整DEFLATE EOF/OPF/唯一CRLF补丁核对；30完整文件实际默认5.4.0零fatal/error/warning/usage、路径/filename/本次新报告/版本一致，累计3下报副本仅负向不算规范合格。不叫30导出/真实书籍，早期同名通过不累计。其他ZIP新输出只浏览器内全字节核对、未另重跑独立Python/Java，不挪用旧结果。可选 [显示验证器](../../scripts/verify-source-display.py)与共享执行器持久化，**20项Python自测复验通过**（12累计+8显示，与TypeScript/浏览器分开）。256个完整生产输出/报告逐文件SHA-256/bytes核对后复制到本机磁盘`source-folds-export-final`，不上传；5173持续服务重启HTTP200核对。
- 下一批只读选区统计仍独立`work/source-selection-summary`，已快进到`6a2d74c`，8核心/构建通过。浏览器首轮**15过/3败**，模拟跨行composition触发既有CodeMirror删除/正文0字符v1；仅改单行emoji模拟、保留全选无效源码与bytes/历史/禁用条件，第二阶段**18次三引擎通过**。未集成main，独立字节/Java与完整回归待执行；只计原UTF-16/去重源码行，不称阅读字数/编辑许可或写草稿字段。
- 本批最新完整基线**368/239/717**，旧358/233/699保持历史。生产每次构建、默认6 workers/`retries:0`/4173不复用，开发/生产/外部大套件分开、专项与全套重叠不累计。真实输入法/Mac/低配/峰值内存/长期存储/完整阅读器与自然React/Firefox异常继续保留，实际限额才记续接点。

以下为上一轮及更早记录。

### 上一轮（2026-10-04）：ZIP累计128 MiB实际解压与两阶段失败保护

- 基于已推送`191ba2a`，独立核心`c38103d`已集成main为`798a4c9`，完整验收/文档随main提交。仅增测试/文档/独立验证脚本，产品/依赖/数据库/上限不改；完整128 MiB为134,217,728实际解压bytes，真实+1不是伪造声明。6个合法1×1 PNG的完整tEXt以固定LCG的ASCII A–D适度压缩，15文件/12manifest/2spine/3XHTML；前5项各22 MiB、末项18,871,161/+1，其他文件3207，总量正好边界。输入约38.5 MB、单项<24 MiB、比例2–10、数量15，其他预算不越界，大资源不用于预览。
- 7项核心覆盖实际全量读取/CRC/全部资源字节，未改与等字节CRLF单处修改导出/再导入（不需STORE），真正累计+1预拒绝/JSZip加载0次，两处长度声明下报后末条实际读取仍拒绝/不返回部分项目，以及正文增长使生成结果累计+1后的最终拒绝/完整修改保留。独立核心首轮setup hook90秒超时、5项skipped，不能当产品失败；仅优化夹具为原生完整DEFLATE/重复载荷夹具压缩复用，拆开两份导出用例且保留单阶段时限/全部断言，最初6项专项通过，增量第7项随main **36文件/358项完整单元集成通过**；生成后累计拒绝仅核心，不冒充浏览器生成包界面验收。
- 新增3项浏览器各三引擎：原书保真导出/再导入；安全等字节编辑/历史、真实原ZIP草稿/刷新恢复、恢复后导出再导入；累计预拒绝与末条实际读取失败后的旧书/redo/唯一origin草稿保留。首轮3过/6败，6正向全部在测试construct拒绝：test.step给夹具传入step-info对象，产品断言未执行；只改为零参数包装、未放宽字节/CRC/计数/时限。第二轮**三引擎9次通过**，新用例未捕获pageerror/render-phase警告。**最终生产9汇总/9导出/6接受及3完整拒绝原输入/3下报副本**实际Python独立重建核对通过，**18份完整文件默认5.4.0零fatal/error/warning、版本一致**，不叫18份导出/真实书籍，负向副本不计规范合格。开发专项同名输出另以Python/5.4.0核对通过，完整开发3汇总另核对字节但未重跑工具，分别记录不累计更多样本。其他ZIP场景随完整套件通过，但本轮新输出未另独立检查，上轮规范/独立结论仍为历史记录。方法见 [累计解压验收](../ZIP-TOTAL-ACCEPTANCE.md)。
- 最终 **36文件/358项完整单元集成、233项完整开发Chromium、699次完整生产三引擎（233 × 3）及构建全部通过**，完整开发/生产首轮通过，默认6 workers/`retries: 0`/4173不复用，开发/生产/外部大套件分开；专项9次与完整重叠不累计，dot reporter不更新历史HTML。开发日志一次CodeMirror测量循环告警、无栈/测试失败，生产未出现，不与React警告混同或归因。独立Python验证器自测10项通过（与358 TypeScript计数分开），第一次9项全因临时根目录权限在setup报错，改为尊重TMPDIR后断言执行，另补优化模式不能关闭验证，未放宽条件；Java结果处理mock不计真实工具验收。
- 环境重启清空了本机临时目录、旧独立工作树/书籍/JAR对照/原始验收输出；Git及已提交记录保留。重启前核心的2份完整原输入已有Python/默认5.4.0的历史核对结果，但原始证据不再可读、不替代当前新输出。可选标准库 [独立脚本](../../scripts/verify-zip-total.py) 持久化到Git，已对重建的本轮最终输出实际核对；默认只做数据检查，显式JAR才执行完整文件的5.4.0零错误路径。真实书籍复验本轮未运行；像素/字体/峰值内存、真实配额/回收/输入法/Mac/完整阅读器及自然异常仍保留，不上传书籍/导出/trace/会话。
- 本轮ZIP交付时下一批PC展开源码折叠还在独立分支，不计入358/233/699；后续集成与最新验证见上节，不用上轮基线代替新结果。

以下为上一轮及更早记录。

### 上一轮（2026-10-04）：ZIP压缩包实际字节与生成下一字节保护

- 基于已推送`c124d36`，独立分支核心`ab2ad52`已集成main为`27bdfa2`，完整验收/文档随main提交。只增测试/文档，产品/依赖/数据库/上限不改。三个完整STORE PNG与小文件/固定头组成精确64 MiB（67,108,864 bytes）及真正下一字节，12文件/9manifest/2spine/3XHTML；资源为22 MiB/22 MiB/20,968,196或+1bytes，合法1×1 PNG、完整tEXt/CRC，不是ZIP comment/尾部垃圾或伪造声明。
- 单项<24 MiB、累计<64 MiB/远低128、比例1、数量12；大PNG不用于预览，完整读取/原ZIP草稿/导出包含它们，不证明大图解码/像素/内存。File入口还在原生arrayBuffer前拒绝64 MiB+1，核心inspect/read/import同样预拒绝/JSZip加载0次，旧书/redo/唯一origin草稿保持。
- 未改输出正好64 MiB；等长源码修改使小章压缩表示增长1byte，最终包64 MiB+1正确拒绝且无download、正文/历史/草稿保留。初轮4项核心为3过/1失败，是误将等长修改当可导出正向，不是产品失守；另增精确负向并用缩短的单一范围作正向（输出少6byte），不改产品/上限或删保护。
- 新增5项核心、2项浏览器各三引擎。最终专项5核心、构建及开发三引擎6次首轮通过；真实64 MiB origin三表指纹/保存刷新恢复、2次单范围编辑/历史、完整原书与恢复后导出再导入通过。Python独立重建PNG/CRC/IDAT/ZIP CRC/全字节/OPF/spine/唯一CRLF补丁；最终生产6汇总/9导出/3接受及3完整拒绝原输入核对通过，15份文件实际默认5.4.0全零fatal/error/warning、版本一致，不叫15份导出/真实书籍；开发专项同名证据另检查、不累计更多样本或代替最终新输出。同一最终生产套件的压缩比6汇总/9导出/9完整原输入也重新以Python/默认5.4.0核对通过，不增加样本计数。新用例未捕获pageerror/render-phase警告。方法见 [压缩包验收](../ZIP-ARCHIVE-ACCEPTANCE.md)。
- 最终 **35文件/351项完整单元集成、230项完整开发Chromium、690次完整生产三引擎（230 × 3）及构建全部通过**；完整开发/生产首轮通过，正式生产每次构建、默认6 workers/retries:0/4173不复用，开发/生产/外部大套件单独运行，专项与全套重叠不累计，dot reporter不更新历史HTML。128 MiB累计实际解压、像素/字体/峰值内存、真实配额/回收/输入法/Mac/完整桌面阅读器及自然异常仍保留；本轮不复跑真实样本/独立EPUB.js，上轮结果仍为历史记录。
- 本轮交付时下一批累计128 MiB还在独立分支，不计入351/230/690；后续已集成main，当前续接见上节。环境重启前核心原输入的独立检查已有历史结果，但临时证据未保留，不拿它们替代后续浏览器/最终生产输出。

以下为上一轮及更早记录。

### 上一轮（2026-10-04）：ZIP压缩比与导出安全往返

- 基于`a967f01`，核心修复从独立分支集成main为`070849e`，本轮完整验收与文档随main提交。旧产品对真实PNG1,200,300/4001 bytes正好300输入能完整导入，但重新压缩后>300使自身导出再导入失败；独立Python与有效核心回归均复现。首版Node夹具因仅5字节空块无法凑目标长度而未执行断言，改成真实6/5字节块组合后有效失败，证据分开。
- 生成结果重新inspectZip；只有完整目录/大小/路径/冲突核对后才返回冻结的全部压缩比违规路径，仅这些条目用相同解压字节改STORE，至多再生成一次且重查全部ZIP上限。其他错误不能触发回退，最终不安全则拒绝下载；原书/源码/草稿不改、拒绝文字和>1 MiB/>300及64/24/128 MiB/3000预算不变。三个22 MiB完整资源STORE后66 MiB包被拒绝，原书不变；只是核心生成后保护，不是精确64/128 MiB边界验收。
- 新增9项核心、2项浏览器（各三引擎）。当前**34文件/346项完整单元集成与构建通过，开发三引擎专项6次首轮通过**：真正300输入/STORE原书导出、CRLF一处编辑/历史、真实原ZIP草稿刷新恢复和导出再导入；两个完整下一字节（1,200,301/4001、1,048,577高压缩比）预拒绝后旧书/redo/唯一草稿保留。替换前正常flush可推进旧草稿版本，不要求版本绝对不变。新用例未捕获pageerror/render-phase警告，不归因历史自然异常。
- 最终生产6份汇总/9份导出/3份接受原输入/6份完整拒绝原输入已由Python独立重建PNG/全压缩流EOF无尾部/ZIP CRC/OPF/spine/全部字节及唯一CRLF补丁核对通过；18份文件实际默认5.4.0全零fatal/error/warning、版本一致。不是18份导出或真实书籍；开发专项同名证据另检查、不累计更多样本或代替最终新输出。大PNG只声明不在预览解码，不证明大像素/内存/显示完成。方法见 [压缩比验收](../ZIP-RATIO-ACCEPTANCE.md)。
- 最终**34文件/346项完整单元集成、228项完整开发Chromium、684次完整生产三引擎（228 × 3）及构建全部通过**，完整开发/生产首轮通过。开发日志一次CodeMirror `Measure loop restarted more than 5 times` 告警，无自然复现栈，不和React渲染阶段警告混同或判定根因；生产未出现该告警，新用例未捕获pageerror/render-phase警告。开发/生产/外部大套件单独运行，正式生产每次构建、6 workers/retries:0/4173不复用，dot reporter不更新历史HTML，专项6次与完整重叠不累计；上一轮337/226/678保持历史基线。
- Standard Alice既有同散列发行样本首轮三引擎3次复验通过，显式5.3.0原/未改/编辑均零fatal/error/warning；118条目保真/唯一局部补丁、初始1图/无SVG、目标章3张PNG、再导入正确。Python另核对6份新导出及9份报告，未启用搜索/草稿扩展；本轮未复跑该样本5.4.0交叉、其他发行样本或独立EPUB.js，不增加书籍计数或代替默认工具结论。见 [外部验收](../EXTERNAL-EPUB-ACCEPTANCE.md)。
- 本轮交付时下一批64 MiB边界还在独立分支，未计入压缩比完整基线；当前已集成main、续接状态见上节，不拿旧专项结果代替下一批最终生产输出。

以下为上一轮及更早记录。

### 上一轮（2026-10-04）：PC书内文件路径筛选

- 基于 `8d9246c`，新增侧栏完整路径/文件名的大小写忽略字面筛选，查询最多128个UTF-16单位，超限保留原输入并明确拒绝、不截断。不是正文/书名搜索，不作正则/通配符/查询URI解码；清空或框内普通Esc恢复全部、Enter不自动打开。spine顺序/原编号/重复项/非主线标记保持，其他正文/样式/导航/资源按manifest排序，补齐非spine XHTML入口但不插入阅读顺序。
- 当前文件被隐藏仍保持打开，零项不说明正文无匹配；只改变左侧列表，不改源码/CRLF/光标选区/历史/完整资源导出。切章/改源码保留查询，真正新项目（含同名同原文件）、草稿恢复/刷新/独立XHTML重置；失败导入保留。查询不进入草稿/导出，依赖/数据库/安全上限不变。目录、前后章、顶部选择器与正文搜索独立于筛选；资源不是编辑按钮。
- 组合输入只更新文字、暂不筛选/清空/打开，源码/阅读组合输入、未提交阅读文字、忙碌或弹窗时暂停新控件/列表；组合在暂停期间结束，恢复后发布已提交查询。组件无渲染阶段父回调。新增8项核心、7项浏览器（各三引擎），覆盖字面/Unicode/同名路径/分组、128/129、冻结输入/禁止字节与正文读取、真实CRLF/选区/历史、独立导航/搜索/非spine正文、受控输入/加载失败、真实草稿/完整导出及重置。
- 核心8项首轮通过；开发首轮两文件三引擎93次为90通过/3失败：两次在全章键盘输入制造无效XML时先产生CRLF→LF转换，另一次Firefox中文模拟输入后历史分组与预期不同，此前筛选前后源码/1撤销1重做均已核对。改为仅删除末尾ASCII结束标签及普通ASCII逐键输入验证选区，不改编辑器/历史或放宽字节/计数/超时断言；失败证据保留。源码替换旧确认用例先验证新暂停按钮，再以受控隐藏选择器change触发跨文件激活，继续要求旧确认拒绝，未删版本保护。最终 **33文件/337项单元集成、226项完整开发Chromium、678次完整生产三引擎（226 × 3）及构建全部通过**，生产首轮默认6 workers、`retries: 0`、独立4173不复用，开发/生产/外部分开；专项93次另通过、重叠不累计。方法见 [文件筛选验收](../FILE-FILTER-ACCEPTANCE.md)。
- 最终生产三引擎6份新合成导出在默认5.4.0全部0fatal/error/warning、版本一致；Python独立重建每份导出的12个非OPF文件的完整字节、核对全部13条目/CRC、OPF manifest顺序/两项spine/非主线/首章4处CRLF，未改/已改之间仅显式首章变化。开发专项同名输出另检查、不累计更多样本；新用例未捕获pageerror/render-phase警告，不归因历史自然问题，dot reporter不更新历史HTML。
- 本轮当时发现的压缩比往返缺陷已独立复现，修复最初留在`work/zip-ratio-roundtrip`，不计入文件筛选交付；后续已集成main，当前验证状态见上节及 [压缩比验收](../ZIP-RATIO-ACCEPTANCE.md)。历史初版夹具未执行与有效产品负向证据仍分开保留。
- 真实发行书籍/检查器交叉/EPUB.js尚未复跑；真实中文输入法/Mac、完整桌面阅读器、ZIP压缩包/累计解压/压缩比全部边界、大像素/字体/峰值内存、低配/长期存储、真实配额/回收与历史自然异常仍未完成或未确认。

以下为上一轮及更早记录。

### 上一轮（2026-10-04）：ZIP单条目实际解压字节与失败保护

- 基于 `9de6279`，只增测试/文档，不改产品/依赖/数据库/上限。单条目24 MiB为25,165,824解压bytes，完整真实+1字节在JSZip加载前拒绝；仅下报本地/中央声明为上限的负向副本通过预检后仍因实际chunk超声明拒绝，不发布部分项目或新origin。声明预算/实际读取保护均不等于规范错误、文件读取或峰值内存预算。
- 合成10文件/7manifest/2spine/3XHTML，新增一个已声明未链接的合法1×1 PNG，完整tEXt固定种子ASCII填充/有效CRC。单资源25,165,824/25,165,825 bytes，DEFLATE18,925,801/18,925,802，原ZIP18,928,867/18,928,868 bytes，总解压25,168,685/25,168,686，压缩比约1.33；不触碰64/128 MiB、压缩比或记录数量边界。大PNG不在预览解码，正文只有原小图/样式/CRLF段落，不能称大图显示/大像素性能已通过。
- 新增6项核心：独立字节契约及全部PNG CRC/IDAT、真实DEFLATE上限读入、原书/单处编辑保真导出、完整下一字节预拒绝且加载0次、伪造声明后的实际读取拒绝、完整STORE上限读入（STORE只测核心）。新增2项浏览器各三引擎：正好上限完整原书/资源、原书导出、一处安全编辑/撤销/重做、真实约19 MB origin草稿/刷新恢复及编辑后导出再导入；旧9文件书保留1撤销1重做面对两阶段失败，原名/全文/历史/唯一旧草稿/摘要不变，保存恢复和旧书导出通过。替换前合法flush可推进旧版本，不要求版本绝对不变。
- 核心首轮6项、开发三引擎首轮专项6次通过，无失败后改断言/产品或全局超时、自动重试/固定sleep。预设多循环slow90秒、真实解压前激活与失败消息20秒，预览普通断言仍5秒；沿用局部工具栏/状态定位器及立即关联download/click的Promise.all。最终 **32文件/329项单元集成、219项完整开发Chromium、657次完整生产三引擎（219 × 3）及构建全部通过**，生产首轮默认6 workers、`retries: 0`、独立4173服务不复用；开发/生产/外部检查分开，dot reporter不更新历史HTML，专项与完整重叠不累计。新用例未捕获pageerror/render-phase警告，不归因历史自然问题。
- 最终生产9份新合成导出及3份完整但单条目超限原输入实际在默认5.4.0均0fatal/error/warning、版本一致，伪造声明不计合格；Python独立重建两个完整PNG/CRC/IDAT、核对全部条目/OPF/首章CRLF及仅两处声明字节变化/实际+1载荷，通过最终全部6份汇总/9份导出/3份超限/3份负向副本。生产srcdoc5,673 UTF-16单位（开发8,622），不是大资源解码/内存测量。开发专项同名输出另检查、不替代最终新输出或累计更多样本；不把12份检查叫12份导出/真实书籍。方法见 [ZIP大小验收](../ZIP-SIZE-ACCEPTANCE.md)。
- 真实发行样本、检查器交叉/EPUB.js未复跑；累计解压/压缩包字节/压缩比完整边界、大像素/字体、内存/低配/长期阅读、真实配额/回收、输入法/Mac、完整桌面阅读器及自然异常归因仍保留。

以下为上一轮及更早记录。

### 上一轮（2026-10-03 至 2026-10-04）：ZIP条目数量与两阶段失败导入保护

- 基于 `80f1b16`，只增测试/文档，不改产品/依赖/草稿格式或上限。固定3000物理ZIP记录，包括显式空目录；真实3001条在JSZip加载前拒绝，另3000条末尾CRC错误在限量读取后拒绝，不发布部分BookProject。数量是产品预算，不是EPUB规范或输入读取/内存上限。
- 新增6项核心：实际3000完整载荷/CRC/manifest读取、3000文件保真导出、真实3001输入完整性及加载调用数0、空目录计费与导出省略既有行为、下报EOCD仍拒绝、最后CRC不符拒绝。新增2项浏览器（各三引擎）：2996个文件按钮/末尾CSS/原图片样式/安全一处编辑/真实草稿恢复/两份3000文件导出再导入；旧9文件书保留1撤销1重做，面对数量预拒绝与末条CRC读取失败，两次确认替换后仍保留原名/全文/预览/历史/唯一旧原书草稿，可重做、保存/刷新恢复和导出。
- 原输入3000/3001记录、2991/2992新增32字节CSS、2997/2998manifest、2spine/3XHTML。ZIP570,301/570,490 bytes，解压375,549/375,674，最大OPF277,983/278,076 bytes；不接近字节/压缩比/源码/XML结构或像素预算。文件指纹/CRLF及2999个未改文件实际核对。空目录版只测核心；原ZIP字节留在origin，导出仅保真非目录文件，不伪称目录记录/压缩包装保真。
- 核心首轮6项、开发首轮三引擎6次均通过。完整生产前两轮分别650通过/1失败：首轮Firefox初次导入后同步状态超5秒，超时后已同步但iframe仍初始化；曾将预览等待放宽至20秒，专项6次通过，但第二轮完整回归在恢复后第二次导出处触发90秒总时限，另有Node迟处理Promise拒绝警告（无创建栈，不与React/pageerror混同）。两轮证据保留，不判定第二次产品导出卡死或归因其他自然异常。
- 同页只读Firefox诊断证实全页定位器反复扫描2996按钮更昂贵；首次诊断因临时目录权限未执行断言，修正所有者后1项通过。最终仅限定工具栏/编辑区/状态定位器并立即关联download与click Promise，撤回20秒预览等待、恢复默认5秒；原active/CRC等待20秒、总90秒和全部内容/历史/草稿/资源校验不变。最终生产专项6次通过，trace中的同步/iframe ready/busy均5000ms；无产品/全局配置变更、自动重试或固定sleep，不宣称其他自然异常根因已确认。
- 最终 **31文件/323项单元集成、217项完整开发Chromium、651次完整生产三引擎（217 × 3）及构建全部通过**。完整6 workers、`retries: 0`、开发/生产/外部检查分开、dot reporter不更新历史HTML；专项与完整重叠不累计。最终完整生产9份导出及3份完整但数量超限的原输入实际在默认5.4.0均0fatal/error/warning，版本一致；CRC负向数据不算通过，不称12份导出/更多真实书籍。Python独立核对最终6份汇总/9份导出/3份拒绝输入/3份CRC负向数据全部通过；专项同名另核对，不替代新输出或累计更多样本。最终日志未出现前述Node告警，新用例未捕获pageerror/render-phase警告。方法见 [ZIP条目验收](../ZIP-ENTRY-ACCEPTANCE.md)。
- 失败导入前可合法flush旧草稿，验证原id/最新正文/唯一修改/摘要一致及版本不倒退，不错误要求版本绝对不变。真实发行样本/检查器交叉/独立EPUB.js未复跑；ZIP字节/累计解压/压缩比的完整边界、像素/字体/峰值内存/低配PC/长期阅读、真实配额/回收、输入法/Mac/完整桌面阅读器及自然异常归因仍保留。

以下为上一轮及更早记录。

### 上一轮（2026-10-03）：全书搜索扫描边界与范围/恢复

- 基于 `4eb42a4`，只增加测试/文档，不改产品/依赖/草稿格式或上限。固定搜索1600万UTF-16累计源码，spine优先/manifest补全/路径去重，不包括CSS/元数据；按整份文件预先计费，越界整份停止而非部分前缀，无效XML仍计费。200项限制独立，缩小文件范围重新建立预算；不把扫描上限称解压/读取/内存上限。
- 新增6项核心，覆盖正好上限/下一单位、两模式原范围、空/无匹配查询的截断含义、范围预算重置、无效XML计费、当前内存/已提交修改与导航身份。新增2项浏览器（各三引擎），正文/源码搜索末尾目录成功、跨章往返源码/空历史不变；超限后1项/明确提示，目录范围独立1项，合法未改整书可保真导出。只删首章末尾一空格恢复2项，撤销/重做、真实原书指纹/唯一修改/摘要保存刷新恢复及修正导出通过。
- 合成27条目/21spine/22XHTML，首章291、19×800,000、最后填充798,405、目录1,304正好1600万；多一合法空格为16,000,001。原ZIP12,000,348/12,000,349 bytes，XHTML UTF-8总量16,000,636/16,000,637，不用字节冒充UTF-16。20份填充章含200段实际确定性正文，不是注释；浏览器只渲染小首章/目录，不称大章/全书显示完成。
- 核心初轮6项通过，补充OPF相同查询断言后首次三引擎专项6次通过；后补超限未改导出，最终专项6次通过，无首轮失败/自动重试/固定sleep/断言放宽，不累计更多场景。最终 **30文件/317项单元集成、215项完整开发Chromium、645次完整生产三引擎（215 × 3）及构建全部通过**；开发/生产大套件分开、完整6 workers、无自动重试，dot reporter不更新历史HTML。生产各3份/共9份新合成导出实际在默认5.4.0下均0fatal/error/warning，专项同名9份另通过、不累计更多样本；Python独立重建全部XHTML字节/UTF-16总数/真实spine/两个正文匹配及尾部一字节差异，生产及专项均通过，不称9本真实书籍。新用例最终未捕获pageerror/render-phase警告，不归因历史自然问题。方法/散列/预算含义见 [搜索扫描验收](../SEARCH-SCAN-ACCEPTANCE.md)。
- 本轮不复跑真实发行样本/检查器交叉/独立EPUB.js，不把此前结论当新导出已验证。近ZIP、复杂布局/像素/字体、峰值内存/长期阅读/低配PC、真实配额/回收、中文输入法/Mac、完整桌面阅读器及自然警告/位置波动归因仍保留。

以下为上一轮及更早记录。

### 上一轮（2026-10-03）：CSS导入属性、预览错误分类与展开边界

- 基于 `349c094`，产品仅改resources.ts：累计CSS预算错误用既有PreviewResourceError分类为预览不可用，不再误称源码解析失败；导入子表安全清理后二次parse沿用主解析的parseCustomProperty/onParseError，合法属性不降成Raw。64次/400万/单文件100万/12表链及URL资源预算均未变，Raw/外部/危险HTML字符防护仍在，不改源码/草稿格式/导出检查。
- 新增7项核心：精确次数与累计字符、共用预算/重置、单文件界限、循环与12表链、合法预览超限的保真导出，及自定义属性的本地URL/外部about:blank/HTML字符转义/不支持令牌拒绝。新增3项浏览器（各三引擎）：根+63次导入正好64次处理、100+4×999,975=400万源码、32link+32style共享，超限完整备份/真实三表保存刷新恢复、修正/独立历史及全部原字节恢复；旧预览不可编辑/定位/导出。
- 首轮6项核心4过/2失败：第65次错误类型不符、400万正向路径的导入属性变Raw；受控Chromium共享场景预算消息存在但在正确预览错误标题处失败。修复后追加拒绝断言首轮误用EOF未闭合字符串，解析器按恢复规则接受，改成当前明确拒绝的???令牌，不改变产品语法规则。最终CSS/资源/EPUB三文件32项及三引擎专项 **9次通过**，不放宽断言/自动重试。负向证据留本机。
- 合成样本9条目/2spine/3XHTML。loads根1,575+63×36=3,843单位，64次正好接受；characters根100+4×999,975=400万，根多一空格拒绝，三引擎实际大属性值999,908单位、正文颜色正确，不用注释填充。压缩包2,766/754,753/3,019 bytes，离ZIP/栅格内存预算很远；开发大预览4,008,220单位含HTML/消息桥，不是4MiB或峰值内存。
- 最终 **29文件/311项单元集成、213项完整开发Chromium、639次完整生产三引擎（213 × 3）及构建全部通过**。开发/生产/外部大套件分开，完整6 workers、无自动重试，dot reporter不更新历史HTML。生产三引擎各5份、共15份新CSS合成导出在默认5.4.0下均0fatal/error/warning，专项同名15份另通过、不累计更多样本；Python独立重建大CSS全值、核对根CSS仅指定追加/删除字节及shared的32link/32style。生产大预览4,005,271单位、属性值仍999,908，不是源码预算或内存测量。方法/散列/错误修正范围见 [CSS展开验收](../CSS-EXPANSION-ACCEPTANCE.md)。
- 既有Standard Alice同散列原书（118条目/20spine/约18.4MB）显式5.3.0严格路径复验，三引擎3次通过、原/未改/编辑均0fatal/error/warning；初始1张图片/无SVG提示、目标章3张PNG实际加载，局部修改/全部未改资源字节/再导入文件名与全文及空历史核对通过。独立Python另核对6份导出及9份检查报告。本轮未启用该样本搜索/草稿扩展，不称更多书籍；详见 [外部验收末节](../EXTERNAL-EPUB-ACCEPTANCE.md)。
- 本轮不宣称全套CSS属性/复杂布局、深链完整渲染、长期重排/低配PC/峰值内存、真实配额/回收、中文输入法/Mac、完整桌面阅读器或自然警告/位置波动归因完成。其他真实样本、5.4.0版本交叉和独立EPUB.js结论保持历史记录，不替新导出宣称已复跑。

以下为上一轮及更早记录。

### 上一轮（2026-10-03）：合成预览资源共享预算与超限修正恢复

- 基于 `3aedddc`，只增测试/文档，不改产品/草稿格式/上限。固定1600万URL字符处理契约；两个真实1×1 PNG分别119,985/119,835 bytes、URL 160,002/159,802字符，IEND前有合法tEXt块和CRC，固定种子ASCII避免异常压缩比例。输入约184KB、10个非目录条目、2 spine/3 XHTML，原章节约7千UTF-16单位，接近的是URL展开而非ZIP/像素/源码上限。
- 新增6项核心：契约与PNG/ZIP验证、默认预算精确接受/下一引用拒绝/缓存跨预览重置、不支持/远程/伪造URL不归属计费、图片/内联/导入CSS共享预算、近单资源编码前保护及逐条保真导出。PNG最近可接受URL15,999,998字符/原字节11,999,982，再一字节拒绝且不调用btoa；此近12MB边界只测核心，不称浏览器/栅格内存通过。
- 新增3项浏览器场景：混合恰好1600万预算、实际PNG解码/背景URL、两次切章往返/原文和草稿一致/安全阅读编辑/导出再导入；图片多一引用完整展开需16,160,002时停止预览但完整源码仍保存恢复，界面确认仅删一个img标签并保留CRLF，撤销/重做、刷新恢复/资源保真；导入CSS新增规则完整展开需16,320,004时同样可保存恢复，从安全章导出CSS修改，修正CSS后原书解压条目完全恢复。超限在中途拒绝，计费构成来自夹具预期，不称已实际生成相同大小HTML。超限旧预览不可编辑/定位/导出，不猜语法位置。
- 与上一轮源码字符越界不同：此处源码在草稿大小预算内，真实IndexedDB三表核对原字节SHA-256、正文/单一修改/摘要一致。资源预算不是HTML长度/峰值内存或规范检查，CSS子表重写后父表owns核对会保守再次计费，缓存不豁免重复引用。
- 首轮核心6项通过；首轮浏览器9次7通过/2失败，Chromium/Firefox的整段keyboard.insertText路径把CRLF转成LF，全文断言失败。改为真实界面预览/确认一个字面范围删除，保留全文/字节断言，不按浏览器规范化期望、不改产品/加sleep/自动重试；最终专项 **9次通过**。此模拟路径不归因为自然输入法或剪贴板问题，首轮证据另留本机。
- 最终 **28文件/304项单元集成、210项完整开发Chromium、630次完整生产三引擎（210 × 3）及构建通过**；开发/生产大套件分开、完整6 workers、无自动重试，dot reporter不更新历史HTML。生产套件内15份合成导出实际在默认5.4.0下均0fatal/error/warning，并以Python独立核对每份PNG散列/全部块CRC/IDAT、仅指定字节删除及107个CRLF保留、仅指定CSS规则差异。专项同名15份也另检查通过，不累计更多样本，不称15本真实书籍。
- 新用例捕获页面异常/render-phase警告，最终未捕获此类错误，不归因历史自然异常。三引擎生产预览字符串均为混合15,852,245/纯图片正好预算16,012,231 UTF-16单位，包含HTML/消息桥；不是16MiB、资源计费观测/峰值内存或性能基准，仍不能据此给浏览器或低配机器排名。
- 本轮未复跑真实发行样本/独立EPUB.js。URL接近预算和有限恢复不完成像素/字体大资源/峰值内存/低配PC/长期阅读、ZIP/扫描/CSS展开全部边界、真实配额/回收、中文输入法/Mac、完整桌面阅读器或自然警告/位置波动归因。方法、散列、计费解释与备份提醒见 [预览资源预算验收](../PREVIEW-RESOURCE-ACCEPTANCE.md)。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：合成单章字符/结构边界与越界恢复

- 基于 `2564b14`，只增测试/文档，不改产品/数据库/上限。确定性合成章正好1,000,000 UTF-16单位、1,020,064 UTF-8 bytes、2000个填充段落/2009个XML元素、最大深度3，含CRLF/中文/emoji及首尾搜索标记；文本SHA-256 `6c273a2275115857e2d26d8b150a65cf1f767a7cefe8c94168df56c3ae83ba8f`。填充均为可见文字，不是巨型注释；压缩包723,667 bytes，离ZIP/资源预算很远，不称为真实书籍或所有极限合格。
- 新增4项核心边界：正好字符上限可解析、等长安全补丁精确保留未改范围，增长拒绝；5万元素/96层含文档结构接受，下一元素/层拒绝，不猜语法位置；未改原章节超过编辑字符预算仍保真，改动后仍超限则阻止全书导出。节点/深度只验证核心，不宣称浏览器渲染其极限。
- 新增2项草稿核心：首次越界保存不创建三表记录；上限内旧快照/摘要/版本在越界更新失败后完全保留，修正以相同expectedVersion重试只推进一版。实际源码超过100万时草稿也拒绝，不把内存输入或旧草稿说成最新已保存。
- 新增3项浏览器场景：上限内EPUB搜索首尾、安全阅读增长拒绝/待提交备份与保存、等长编辑/单步历史/逐条导出/再导入；直接越界输入的完整备份、真实IndexedDB旧三表不变、撤销修正/重试/拒绝超限再导入/刷新恢复；原书越界章仍留在原字节，从安全章保存/恢复/导出保真。源码不截断，不放宽同步或修改后的检查。
- 首轮核心两文件21项通过，首轮浏览器9次6通过/3失败：暂停时钟带入刷新，Dexie初始草稿列表调度也被冻结，恢复面板未出现。刷新前恢复正常时钟后最终专项 **9次通过**；仅修测试控制范围，未改产品、不加sleep/放宽断言/自动重试。失败证据另留本机，不与最终/全套重叠累计。
- 最终 **27文件/298项单元集成、207项完整开发Chromium、621次完整生产三引擎（207 × 3）及构建通过**；开发/生产大套件分开，完整套件6 workers、无自动重试，dot reporter不更新历史HTML报告。最终生产输出的三引擎9份合成EPUB（含3份各自生成原书）实际在默认5.4.0下均零fatal/error/warning，不称为9本真实书籍；专项输出也单独检查通过，不把复验次数累计成更多样本。
- 新用例捕获页面异常/render-phase警告，最终运行未捕获此类错误，不归因历史自然异常。生产6 workers全套内的单次导入/就绪阶段1,824–5,412ms、编辑/撤销/重做/三次备份阶段5,360–13,989ms，含测试往返、等待/下载及并发其他用例，不是稳定性能门槛、纯UI时间或浏览器排名。
- 本轮未复跑真实发行样本/独立EPUB.js；相关结果为上轮记录。更大资源/全书扫描/ZIP边界、峰值内存/低配PC/长期阅读、真实配额/存储回收、真实中文输入法/Mac、完整桌面阅读器及自然警告/位置波动仍未完成或未确认。方法、阶段耗时定义和用户越界备份提醒见 [单章处理边界验收](../CHAPTER-LIMIT-ACCEPTANCE.md)。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：书内 CSS 无法隐藏的 SVG 限制说明

- 基于 `bf50017`，确认此前 iframe 内的固定 SVG 提示仍可被书内 CSS 隐藏。新增阅读面板外层静态 role=note 说明，显示当前有效预览的占位数量；不尝试扩大 CSS 清理范围或强行覆盖书籍排版，SVG 图形仍不渲染，源码/草稿格式/历史/导出不变。
- buildPreviewReport 在同一次复制中产生 HTML 和数量，与 Chapter 一起作为单一 Snapshot 发布。只计实际生成的占位提示，嵌套不重复，head/被丢弃祖先下的 SVG、同名 XHTML、正文文字或伪造标记不算；不在 render 新增解析、不按当前源码猜数量、不信任 iframe 消息或 CSS 可见性。数量不是全书资源统计或完整显示保证。
- 源码尚未同步/解析失败时明确说明数量属于上次有效预览；切章、替换项目和恢复草稿随预览清空并重算，CSS 编辑说明最近阅读章节。内外提示点击都不改变选择/源码光标；正常文字编辑仍独立一次撤销，真实下载和逐条 EPUB 导出证明提示没有写入原文。
- 新增 **3 项浏览器场景**：书籍 CSS 隐藏内层提示但外层仍可见/CSS 编辑与跨章、生成计数边界、无效/尚未解析源码的旧预览说明；扩充既有独立 XHTML 草稿刷新恢复/项目激活及旧解析重入切章成功/失败保护。修复前单独 Chromium 隐藏场景已确认内层隐藏且普通正文可见，在缺失外层说明处失败；未放宽断言。修复后两个专项文件三引擎 **21 次通过**，不另累计到全套。
- 最终 **26 文件/292 项单元集成、204 项完整开发 Chromium、612 次完整生产三引擎（204 × 3）及构建通过**。默认 EPUBCheck 集成实际执行；开发/生产/外部大套件分开运行，完整套件6 workers、无自动重试，dot reporter 不更新历史 HTML 报告。
- 外部脚本增加初始外层说明/无占位时不显示的核对；两版 Alice 与 War and Peace 的既有散列样本各三引擎，**9 次真实样本复验通过**，原/未改/编辑在显式5.3.0严格路径均零 fatal/error/warning，局部补丁、资源字节及再导入均正确。Gutenberg/War and Peace 初始各1处提示且外层可见；Standard 初始无说明、封面1张img/目标章3张PNG正常加载。War and Peace 同时重跑搜索/草稿扩展流程，仍显示200项限制、跨章往返与真实刷新恢复通过；不累计为新样本。本轮未复跑 Frankenstein、5.4.0版本交叉或独立EPUB.js，相关结论为此前记录；详见 [外部验收](../EXTERNAL-EPUB-ACCEPTANCE.md)。
- 选看本机合成夹具1440×900 Chromium截图，确认隐藏内层占位时外层说明仍在阅读头部且正文可见；短程未观察到页面错误或render-phase警告。不把截图选看当成真实设备或完整阅读器人工验收，截图/书籍输出仅留临时目录。
- SVG 渲染、完整桌面阅读器、真实中文输入法/Mac、真实配额/长期存储、极限规模/低配 PC 及自然警告/位置波动仍未完成或未确认；新人工清单不表示人工验收已完成。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：多章节 War and Peace 与可选扩展流程

- 基于 `bff3700`，新增本机 Gutenberg #2600 *War and Peace* 英译 EPUB 3，来源注明美国公版。1,832,521 bytes、377 非目录条目、368 spine 项、369 XHTML，总 4,022,955 UTF-16 字符、最大单文件 50,534（toc.xhtml）；SHA-256 `0353122c5a554193a8a777d8156e7a02d9c2014cce90b26891e2057edd30556c`。四份发行样本涉及三部作品，不把 spine 项数当成人类章节数。书籍/完整输出仅留本机，产品代码不变。
- 外部命令新增显式 EPUB_ACCEPTANCE_WORKFLOW=1：全部 XHTML、区分大小写源码搜索，核对当前核心受限报告；从跨文件第7项上一到第6项再返回，路径/序号/实际下载源码一致且无历史。查询 Prince Andrew 显示200项、明确截断，不宣称所有匹配均已扫描或展示；单处替换仍仅首个匹配 [758,771)，不扩大范围。
- 替换后通过 UI 保存，真实 IndexedDB 原字节散列与输入一致、正文/单一修改/摘要一致；刷新后激活前再核对，通过 UI 恢复及源码下载确认，撤销/重做均空。导出实际来自恢复后的项目。再导入额外核对文件名 edited.epub，避免旧项目的同样源码/空历史导致假通过；普通流程也加强此核对。
- War and Peace 生产三引擎 **3 次扩展验收首轮通过**；原/未改/编辑均在显式 5.3.0 下零 fatal/error/warning，未改条目字节保真、局部补丁及再导入精确。5.4.0 原书及六份导出保留同样 RSC-005 导航 aria-label 诊断，0 fatal /1 ERROR/0 warning，与已知工具回归吻合。初始1个SVG提示，仍不渲染封面或宣称全书显示完整。
- 汇总新增规模/流程标志/阶段耗时，导入及预览 993–1541ms、保存/刷新/读库/恢复核对 1725–3823ms；均为本机3 workers并行的单次含测试开销观测，不是稳定性能门槛或纯UI耗时。未测峰值内存、长时间滚动、低配PC或近安全预算边界；详见 [外部验收方法及耗时表](../EXTERNAL-EPUB-ACCEPTANCE.md)。
- 新扩展用既有 demo.epub/原始文字、默认严格5.4.0 三引擎 **3 次通过**；省略扩展标记的默认流程 Chromium **1 次通过**。夹具不算真实长篇书籍，套件/复跑不累加，开发/外部大套件分开运行、外部3 workers、无重试。
- 本轮 **26 文件/292 单元集成、201 项完整开发 Chromium与构建通过**；不改产品或常规用例，完整生产603次为上一轮通过基线，未重复运行。War and Peace 尚未跑独立EPUB.js或完整桌面阅读器；真实配额、长期存储、真实输入法/Mac、极限规模及自然警告/位置波动仍未完成或未确认。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：草稿迟发写入失败与重试回归

- 基于 `ef920ee`，只补充测试和文档，产品代码/数据库格式/保存队列不改。此前配额浏览器场景在 put/add 调用前同步抛错；本轮补上写入已发生后才异步失败的事务回滚证据。
- 新增 1 项核心单测：已有草稿的 heads 更新失败后，origins/drafts/heads 逐项与上次成功保存一致、恢复仍得到旧记录，使用相同 expectedVersion 重试只推进一版，pendingStale 摘要与实际旧基准一致。
- 新增 3 项浏览器回归，使用真实 IndexedDB 的事务/写入/读取/abort。先成功写 heads 并在事务内读取三个存储，确认原字节、尝试正文及摘要存在，再追加重复键 add 得到原生异步 ConstraintError；仅将请求 error 的公开分类映射成 QuotaExceededError，让 UI 走配额失败路径。**这是受控分类模拟，不是真实存储配额耗尽**，不替换数据库或人为清空数据来冒充回滚。
- 首次保存失败后三个存储均空、无孤立原文件；失败后修改源码仍未保存，实际源码备份逐字一致，重试保存最新文本且版本仍从 1 开始，刷新恢复正确且无源码历史。已有草稿更新失败时所有旧数据/版本不变；最新源码与未提交文字可分别备份，重试保留旧 pending 基准与过期摘要，刷新后仍过期、不自动提交。另一页面成功保存后，失败页面重试仍暂停不覆盖，另存副本保留两份正文并共享同一原字节。
- 首轮草稿核心 **15 项**与新增三引擎 **9 次**专项全部通过，未发现需修改产品规则的问题。最终 **26 文件/292 项单元集成、201 项完整开发 Chromium、603 次完整生产三引擎（201 × 3）及构建通过**。专项与完整套件重叠不累计；开发/生产大套件分别运行、完整套件 6 workers、无重试，默认 EPUBCheck 集成实际执行，dot reporter 未更新早期 HTML 报告。
- 本轮未复跑外部 EPUB 或独立渲染引擎，相关事实为前轮记录；真实配额耗尽/长期存储回收、真实中文输入法/Mac、完整桌面阅读器、大书与历史自然警告/位置波动仍未完成或未确认。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：草稿容量与持久存储状态竞态

- 基于 `88cdb84`，只修改 DraftPanel 的存储状态生命周期及相关提示，不改 IndexedDB 格式/事务、保存队列、源码或撤销历史。有限自动化验证不代表真实配额、浏览器长期回收或人工存储验收完成。
- 每次面板开关在 layout effect 建立/失效独立会话并清空旧状态。旧 persist 的成功、失败与 finally 都不能更新新开面板；每次打开期间同步拒绝重复申请，按钮显示忙碌，失败/拒绝后可重试。申请不阻止关闭，也不假称能取消浏览器底层请求。
- estimate 与 persisted 独立读取，容量仅接受有限非负数；读取中明确等待，无效/失败/不可用不显示旧配额或压力警告。许可不依附容量，读取许可失败也不丢弃有效容量。persist 递增许可版本，迟到的 persisted 不能覆盖新申请结果；许可从不替代实际数据库写入或备份。
- 新增 **7 项浏览器回归**：迟到许可读取、单次申请/重试、关闭重开后的旧成功/旧失败、旧配额警告清理、许可读取失败与容量独立、负数/无穷/缺失/不可用容量。覆盖原源码和空历史仍保留，受控运行无页面错误或 render-phase 更新警告；不把这条路径的修复归因为历史所有自然警告。
- 修复前 Chromium 三项受控验证先得到 2 失败/1 表面通过；表面通过是测试文字匹配到了包含成功提示的父容器，收紧为状态行后同一迟到读取场景确实失败。旧申请覆盖重开后的拒绝说明、容量失败仍显示旧压力警告也均复现；保留首轮事实，未放宽断言。修复后新增/面板生命周期两文件三引擎 **33 次通过**，与完整套件重叠不累计。
- 本轮 **26 文件/291 项单元集成、198 项完整开发 Chromium、594 次完整生产三引擎（198 × 3）与构建通过**；开发/生产分别运行，6 workers、无自动重试，默认 EPUBCheck 集成实际执行。首次生产命令在构建阶段因测试注入 Window 字段声明过严被 TypeScript 拒绝，尚未跑浏览器；改为可选测试字段后最终完整通过，产品行为未因此改变。dot reporter 未更新早期 HTML 报告。
- 本轮未复跑外部书籍/独立 EPUB.js 引擎，相关结果为前轮记录；真实中文输入法/Mac、完整桌面阅读器、大书/长期存储及自然警告/位置波动仍未完成或未确认。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：独立 EPUB.js 引擎自动验收

- 基于 `db8d9e0`，在本机临时目录验证 npm integrity 后解压 EPUB.js 0.3.93 浏览器包，用临时本机服务与现有 Playwright/JSZip 运行，不安装依赖、不改产品，不提交库/工具/书籍/截图/完整报告。
- 三份发行样本 × 原书/未改/编辑 × 三引擎 **27 次最终自动检查通过**。输入散列与前轮编辑器验收汇总一致；独立引擎打开书籍、读取目录/spine、导航目标章/下一章/返回/目录 href，核对编辑标记和实际图片解码/布局尺寸，无页面异常或外部请求。
- Gutenberg Alice 和 Frankenstein 的 SVG 包装封面各有 1 张图片正常显示；Standard Alice 普通封面和目标章 3 张 PNG 正常显示。选看的 Chromium 截图也确认 SVG 封面、插图和编辑标记可见。支持导出保留资源的判断，不等于编辑器已支持 SVG 或全书显示完整。
- 临时脚本首轮误用 Contents.section.href 抛 TypeError，改按 sectionIndex 查 spine；最终加上目录导航/图片布局/封面截图后重跑 27 次通过，复跑不累加。不是产品修复，也不推断之前的自然警告/位置异常根因。
- **独立渲染引擎自动检查已完成这一有限范围；Calibre/Apple Books 等完整桌面阅读器人工验收仍未完成。** 引擎与编辑器共享 JSZip/浏览器环境，不是完全独立的 ZIP 实现；目录导航使用 API，不宣称人工按钮/逐页翻页验收。详见 [独立引擎验收方法与限制](../INDEPENDENT-READER-ACCEPTANCE.md)。
- 本轮仅更新文档，未重跑常规测试或 EPUBCheck；常规通过基线仍为 26 文件/291 单元集成、191 开发 Chromium、573 生产三引擎，样本规范检查为前轮版本绑定记录。真实输入法/Mac、大书/长期存储和历史自然警告/位置波动仍保留。

以下为上一轮及更早记录，独立引擎自动验收与桌面阅读器人工验收请分开理解。

### 最新一轮（2026-10-03）：第二部作品与外部导入等待修正

- 基于 `8ee38d6`，新增 Gutenberg #84 *Frankenstein; or, the modern prometheus*，与既有两版 Alice 合计三份发行样本、两部作品。公开来源注明美国公版；下载文件/导出/完整报告仅留本机。产品代码未改变。
- 样本 474,733 bytes、41 非目录条目、32 spine 项，SHA-256 `b82b1ad5cdd15439ab99e864741a0343f107adc796ce4326e44235a3f6f558a7`。查询 `You will rejoice`，目标 `OEBPS/7573587683849186817_84-h-2.htm.xhtml`，UTF-16 范围 [786,802)。三引擎未改资源逐条字节保真、单处编辑精确、再导入源码一致。
- **验收脚本修正：** setInputFiles 不等待异步导入完成，首轮会接受仍就绪的旧示例预览。Frankenstein 首轮三引擎虽导出通过，初始 SVG 提示却记为 0/1/0，不能作为封面结论。现先等待新书首个 spine 文件的 active 按钮可见，再核对同步/iframe 就绪；不增加固定等待、不改产品解析时序。复验三引擎均 1 个可见提示。
- 用最终脚本重新跑三份样本各三引擎，**9 次外部验收通过**，每份原/未改/编辑均在显式 EPUBCheck 5.3.0 下零 fatal/error/warning。Gutenberg Alice 初始提示 1、img 0；Standard Alice 初始提示 0、img **1**，目标章 PNG 3。**更正此前 Standard 初始 img=0 的记录：旧脚本可能读到了示例，不再作为有效初始预览结论。** 不据一张封面图证明全部插图完整。
- Frankenstein 原书及最终三引擎六份导出再用默认 5.4.0 交叉，均 0 fatal / 1 ERROR / 0 warning，完整 RSC-005 消息/位置一致，toc.xhtml 第13行第72列 aria-label，与前述上游回归吻合。默认工具、严格拒绝策略和书籍均未修改。
- 本轮 **26 文件/291 项单元集成与构建通过**；不改产品代码/常规浏览器测试，完整开发 191 项/生产 573 次为上一轮通过基线，未重复运行、未宣称本轮新结果。外部大套件分别运行，3 workers、无重试；首轮结果独立保留，复跑不累加。
- 独立阅读器、真实中文输入法/Mac、大书/长期存储和自然警告/位置波动仍未完成或未确认。详细来源、散列、诊断及复验记录见 [外部验收](../EXTERNAL-EPUB-ACCEPTANCE.md)。

以下为上一轮及更早记录，初始预览数量以上述更正为准。

### 最新一轮（2026-10-03）：内嵌 SVG 预览提示与子树隔离

- 基于 `8011492`，对 SVG 命名空间的内嵌 svg 用不可编辑提示替代：`SVG 内容暂不支持预览；原文件与导出内容仍保留。` 不展开子树、不执行脚本、不加载 SVG 图片，不宣称 SVG 渲染支持。嵌套 SVG 不重复提示，源码/导出不插入提示文字。
- 提示不附源码映射，点击不导航、不改变原有选中或源码光标；书籍不能伪造 data-preview-notice 属性。正常 XHTML 编辑仍独立一次撤销。
- 排除整棵 SVG 子树中的 XHTML style/link，避免 foreignObject 的样式污染普通正文；普通 XHTML 样式仍生效。临时移除过滤的负向验证确实使正文变红、回归失败，随后恢复保护。
- 新增两个浏览器场景，覆盖恶意脚本/外部资源、嵌套 SVG、链接内提示、伪造属性、子树样式/样式链接、正常文字编辑和逐条导出字节保真。首轮三引擎导出场景因夹具漏掉目录/另一章引用的 start 锚点超时，产品正确阻止导出；补齐夹具并明确确认保留脚本警告后通过，不放宽基础检查。
- 验证：**26 文件/291 项单元集成、191 项完整开发 Chromium、573 次完整生产三引擎（191 × 3）及构建通过**；相关三个浏览器文件的三引擎 24 次通过不另计入全套。套件分开、6 workers、无重试，dot reporter 未更新旧 HTML 报告。
- 两版公开样本在 5.3.0 严格零错误路径各三引擎通过（共 6 次，不计入常规）：Gutenberg 初始预览各有 1 个可见 SVG 提示；Standard 初始为 0 个提示，目标章 3 张 PNG 正常加载。原书/未改/编辑均零 fatal/error/warning，资源字节和局部修改一致；外部报告新增 initialSvgNotices。书籍与含书籍的输出仅留本机。
- SVG 完整显示、独立阅读器、真实中文输入法/Mac、更多作品/大书/长期存储以及历史自然警告和位置波动仍未完成或未确认。本轮未安装阅读器，也未修改默认 EPUBCheck 版本。

以下为上一轮及更早记录。

### 最新一轮（2026-10-03）：检查器误报交叉核对与第二个发行样本

- 基于 `2d5b705`，新增 Standard Ebooks 的 *Alice's Adventures in Wonderland* 发行版本（与 Gutenberg 同一作品，不是第二部作品），18,398,848 bytes、118 非目录条目、20 spine 项，散列 `8f957fd0c7fabc290f8a423ea2f9a2d2215291514f5f9959d23cbb91f4bc0c7f`。样本/报告/JAR 仅留本机，产品代码不变。
- **更正上一轮归因：** EPUBCheck 5.4.0 的导航 ARIA 报错与上游已确认 schema 回归 [#1726](https://github.com/w3c/epubcheck/issues/1726) 吻合，不能直接认定书籍缺陷。最新正式版仍 5.4.0，源码修复目标 5.4.1 不等于已发布。保留既有诊断/失败记录，不过滤错误、不自动修复书籍或切换默认工具。
- 核对官方 SHA-256 后在临时目录并排解压 5.3.0，以 EPUBCHECK_JAR 明确指定。两份 package version 3.0 样本原/未改/编辑均通过 5.3.0（EPUB 3.3 规则），**零 fatal/error/warning**；最终两版 × 三引擎 **6 次外部验收通过**。未修改资源字节保真、局部源码替换和再导入均正确；Standard 目标章三张 PNG 实际加载成功，初始 img 为 0，不宣称封面/全部插图完整。
- 5.4.0（EPUB 3.4 规则）对两个原书及各自三引擎六份导出仍保留相同导航诊断。Standard 文本报告两个错误位置，JSON 聚合为 1 条 ERROR / 2 locations；Gutenberg 是 1 条 / 1 location。新增三项诊断单测，保留全部位置、拒绝截断；外部报告改用 checkerPassed 而非不当的绝对 conformant 标签，并核对检查器版本一致。
- 首次 Standard 下载得到提示 HTML，误按 EPUB 检查报两个 ZIP fatal；按网页 meta refresh 下载真实文件。首轮 Standard 外部三引擎因目录和文件按钮同 title 严格冲突失败，限定 `.file-item` 后通过。交叉脚本首次误判 JSON 错误计数应等于位置数，修正分组理解后所有十二份导出诊断核对通过，未放宽产品或位置检查。详见 [外部验收记录](../EXTERNAL-EPUB-ACCEPTANCE.md)。
- 常规验证 **26 个文件/291 项单元集成、189 项完整开发 Chromium、567 次完整生产包三引擎（189 × 3，37 个浏览器文件）及构建通过**。外部基于最终脚本的 5.3.0 两样本各 3 次通过；5.4.0 Gutenberg 基线模式另有三引擎通过，复跑/套件不累加。默认 5.4.0 的 EPUBCheck 集成实际执行，各大套件分开，无重试；dot reporter 不更新更早 540 次的 HTML 报告。
- 本机未发现 Calibre/ebook-viewer/ebook-convert/Foliate/GNOME Books，不安装新阅读器、不宣称独立阅读器完成。SVG 预览、更多作品、真实中文输入法/Mac/大书/长期存储及历史未确认警告/位置异常仍保留。

以下为 `2d5b705` 及更早阶段历史记录。上一轮 5.4.0 的输出事实保留，但“报错即书籍不合规”的推断以上述更正为准。

### 最新一轮（2026-10-03）：公开 EPUB 外部验收

- 基于 `32e5c80`，新增可选 `npm run test:e2e:external`、独立配置/目录和一项配置单测；产品代码未改。测试只读取指定本机书籍，样本/导出/trace 不入仓库，不自动下载，不加入常规浏览器套件。
- 使用 Project Gutenberg #11 *Alice's Adventures in Wonderland* EPUB 3（来源标注美国公版），189,249 bytes、24 非目录条目、15 spine 项，散列 `4f81245d31380ac1d6eafb9a321e3691369bc70985736ae4bccf849a4f784036`。完整来源/命令/结果见 [外部 EPUB 验收](../EXTERNAL-EPUB-ACCEPTANCE.md)。
- 原书 EPUBCheck 5.4.0 有 **1 条 RSC-005 error、0 fatal、0 warning**，位于 toc.xhtml 的 aria-label。未修改与单处源码替换导出诊断完全相同，没有新增诊断，不宣称规范合格。默认已有错误时 Chromium 按预期拒绝；显式允许基线错误后最终 **外部三引擎各 1 项通过**，原/未改所有条目字节一致，编辑导出仅目标 XHTML 局部改变，再导入源码一致且空历史；没有外部资源请求。
- 真实样本暴露适用限制：段落源码有换行，不能走阅读纯文本编辑；SVG 包装封面安全预览不显示，初始 img 计数为 0，相关 JPG/XHTML/CSS 仍保真。首轮三个引擎因没有可阅读编辑段落失败；改用明确字面源码替换后，第二轮三个引擎误选 PC 隐藏的窄屏下拉框超时；改为可见文件列表，最终通过，未放宽产品或验证规则。
- 常规验证 **25 个文件/288 项单元集成、189 项完整开发 Chromium、567 次完整生产包三引擎（189 × 3，37 个浏览器文件）及构建通过**。外部套件是独立 1 文件 × 3 引擎，不并入常规项数；全部无自动重试，EPUBCheck 集成及外部原/未改/编辑检查实际执行。
- 外部输出是同级独立忽略目录，常规运行后仍可读取三引擎汇总。开发/生产/外部大套件分开运行；生产 dot reporter 不更新既有 HTML 报告（仍为更早 540 次结果）。独立阅读器、合格第二本真实样本、真实中文输入法/Mac/大书/长期存储及历史未确认问题仍待完成。
- 另外用既有 `public/demo.epub` / 查询 `原始文字` 验证外部命令默认严格零错误路径：Chromium 1 项通过，原/未改/编辑均 0 error / 0 warning，输出另放本机临时目录，未覆盖公开样本结果；该夹具不算第二本真实书籍，也不并入外部公开样本三引擎项数。

以下为 `32e5c80` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮（2026-10-03）：搜索当前结果可视性

- 基于 `cb2fb42`，搜索结果区独立滚动（最大 140px），外层面板上限从 240px 调整为 320px。显式定位被接受后自动将当前条目带入列表可视范围；超高条目对齐顶部，不抢搜索框焦点。
- layout effect 核对活动报告身份，仅调整受控列表 scrollTop，不调用会联动父页面的 scrollIntoView。无关显示设置不会重置手动滚动；重新查询仍清除活动序号。匹配、200 项预算、过期报告保护、源码历史和草稿均不变，保留既有窄屏回归，不投入窄屏专项设计。
- 新增一项 PC 浏览器回归：40 项列表首尾/反向定位，当前项完整在列表可视范围、焦点保留、页面和外层面板滚动值不变、阅读实际高亮及空撤销历史；手动滚动后改变源码字号仍不重置，查询变更后旧结果禁用/重新计算从零开始。
- 首轮搜索相关三引擎专项 **24 次全部通过**。最终 **24 个文件/287 项单元集成、189 项完整开发 Chromium、567 次完整生产包三引擎（189 × 3，37 个浏览器文件）及构建通过**；专项与完整套件重叠不累计，无自动重试，EPUBCheck 集成实际执行。
- 开发/生产大套件分开运行，生产 dot reporter 不更新既有 HTML 报告（仍为更早 540 次结果）。真实书籍/阅读器/中文输入法/Mac/存储人工验收及历史未确认问题继续保留。

以下为 `cb2fb42` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：草稿列表未提交文字基准状态

- 基于 `f8c309f`，草稿列表新增“基准已过期 / 与已存源码版本一致 / 状态未记录”说明，在恢复前即可了解未提交文字状态；版本一致不宣称可提交，仍需格式和 XML 校验。
- heads 摘要增加可选 pendingStale boolean，保存时按 pending baseRevision/baseSource 与当前保存 revision/source 比较，和原文/正文在同一事务写入。无 pending 不写字段；数据库版本和正文 snapshot/record 不变，无旧数据迁移，不为列表加载大正文或解析 XML。旧摘要没有字段则明确未知，非法字段 list 报错且保留数据，恢复仍核对实际 snapshot。
- 新增 2 项单测、1 项浏览器回归，并加强此前两项过期恢复的列表断言。覆盖当前基准、不同源码、撤销回相同源码但版本不同、取消后无 pending、旧摘要缺字段及非法摘要值；验证旧摘要恢复仍正常提交而非被摘要误判，摘要不更改提交流程。
- 首轮专项 **14 项草稿单测及 21 次阅读验证三引擎全部通过**。最终 **24 个文件/287 项单元集成、188 项完整开发 Chromium、564 次完整生产包三引擎（188 × 3，36 个浏览器文件）及构建通过**，专项与完整套件重叠不累计，无自动重试，EPUBCheck 集成实际执行。
- 开发/生产大套件分开运行，生产 dot reporter 不更新既有 HTML 报告（仍为更早 540 次结果）。真实书籍/阅读器/中文输入法/Mac/存储人工验收和历史未确认问题保留；列表摘要只对应成功保存的数据，不代替当前编辑或跨页面真实状态。

以下为 `f8c309f` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：过期阅读编辑草稿恢复回归

- 基于 `aa33fe9`，仅补测试/文档，未修改产品代码。新增两项浏览器回归：源码仍不同，以及已撤销回相同原文但 revision 不同；保存本机草稿并刷新恢复后，旧编辑不能被重新激活。
- 直接读取 IndexedDB 核对当前 source/revision 与 pending baseSource/baseRevision/text，基准版本仍小于当前版本；恢复后显示过期说明、文字原样保留，键盘提交仍拒绝。读取实际下载备份，分别核对未提交文字和当前源码完全一致；恢复后撤销/重做为空，取消不产生源码历史。
- 首轮新增专项三引擎重复 **18 次全部通过**，未发现需要修改的产品问题。最终 **24 个文件/285 项单元集成、187 项完整开发 Chromium、561 次完整生产包三引擎（187 × 3，36 个浏览器文件）及构建通过**；套件重叠不累计，无自动重试，EPUBCheck 集成实际执行。
- 开发/生产大套件分开运行，生产 dot reporter 不更新既有 HTML 报告（仍为更早 540 次结果）。此次自动化恢复验证不代表真实浏览器存储可靠性已完成人工验收；真实书籍/阅读器/中文输入法/Mac 与历史未确认问题继续保留。

以下为 `aa33fe9` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：阅读编辑基准过期即时提示

- 基于 `7f12875`，阅读编辑的 chapter revision/source 与当前源码不一致时立即显示过期说明，不等待预览解析，不等点击完成。撤销回相同源码但 revision 已变化时仍提示，不自动重新绑定旧编辑。
- 未提交文字原样保留，备份/取消仍可用，不改变按钮或提交流程、草稿格式和历史；版本核对仍由 applyTextEdit 拒绝。过期说明与格式提示独立，可同时显示，分别关联文字框的 aria-describedby；格式合法并不表示基准有效。
- 新增一项浏览器回归，使用暂停时钟检查 250ms 解析之前的即时状态、撤销恢复源码后仍过期、备份下载源码与 sample 原文完全一致、旧提交拒绝且保留重做分支，以及取消重新选段后可正常单步提交。首轮三引擎专项 **9 通过/3 失败**：测试将 innerText 带布局换行的值与 toHaveText 默认 textContent 混用；改为下载源码逐字核对，最终同范围 **12 次通过**，未放宽源码保真要求。随后补强两种提示并存断言，完整套件通过。
- 最终 **24 个文件/285 项单元集成、185 项完整开发 Chromium、555 次完整生产包三引擎（185 × 3，36 个浏览器文件）及构建通过**；专项与完整套件重叠不累计，无自动重试，EPUBCheck 集成实际执行。开发/生产大套件分开运行，生产 dot reporter 不更新既有 HTML 报告（仍为更早 540 次结果）。
- 真实书籍/阅读器/中文输入法/Mac/存储人工验收及历史未确认问题保留，不宣称全部解决。

以下为 `7f12875` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：阅读文字格式即时提示

- 基于 `e7b6c44`，文字框增加常驻限制说明和即时原因：空文字、多行、制表符、首尾空白、连续普通空格。保留输入原样，不自动裁剪、合并、拆分或产生源码修改；仍可备份、保存草稿或取消，完成按钮仍走原提交验证。
- UI 与 applyTextEdit 共用 readingTextProblem 格式谓词，保留原有合法输入集合及拒绝消息；首尾 Unicode 空白规则仍使用 trim，内部 NBSP 不额外禁止。此提示只检查格式，源码版本/段落可编辑性/非法 XML 的提交校验不能被替代，不新增草稿字段。
- 增加 aria-describedby / aria-invalid 和礼貌播报；输入法组合输入期间不标记格式错误，不干扰中间文字或焦点，结束后显示当前原因。
- 新增 1 项单测和 3 项浏览器回归，覆盖格式反馈/提交规则一致、原样 Unicode/空白、备份文件实际文字、普通提交单步历史、组合输入、无效未提交文字刷新恢复。首轮三引擎专项 **6 通过/3 失败**：草稿测试重复点击已被自动恢复弹窗遮挡的“本地草稿”按钮，修正为等待已有弹窗，最终同范围 **9 次通过**；未改变产品草稿流程。
- 最终 **24 个文件/285 项单元集成、184 项完整开发 Chromium、552 次完整生产包三引擎（184 × 3，36 个浏览器文件）及构建通过**。专项与完整套件重叠不累计，无自动重试；EPUBCheck 集成实际执行，开发/生产大套件分开运行。本轮生产使用 dot reporter，既有 HTML 报告仍为更早 540 次结果。
- 真实书籍/阅读器/中文输入法/Mac/存储人工验收及历史未确认问题保留，不宣称全部解决。

以下为 `e7b6c44` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：阅读提交修饰键保护

- 基于 `d30bd7e`，阅读 Ctrl/Meta+Enter 提交增加 Alt/Shift/AltGraph 拒绝条件，保持已有 busy/输入法/重复/已消费保护；普通 Enter 仍输入换行，不修改单行文字安全契约。
- 新增一项浏览器回归覆盖 Ctrl/Meta 与额外 Alt/Shift、独立 AltGraph 标记，源码/历史保持不变；换行仍保留在编辑框、提交被既有校验拒绝，删除换行后正常快捷键提交是一条可撤销修改。
- 首轮旧代码 Chromium 在 Ctrl+Alt+Enter 处失败，确认提前提交。修复后首轮三引擎重复专项 **9 次失败**：测试错误地要求带换行文字提交成功，而既有单行校验正确拒绝；按失败页面的实际提示修正测试，未放宽产品限制，最终同范围 **9 次通过**。属于事件级复现，不替代真实键盘/输入法验收。
- 最终 **24 个文件/284 项单元集成、181 项完整开发 Chromium、543 次完整生产包三引擎（181 × 3，35 个浏览器文件）及构建通过**。专项与完整套件重叠不累计，无自动重试；EPUBCheck 集成实际执行，开发/生产大套件分开运行。本轮生产使用 dot reporter，HTML 报告仍为上一轮 540 次结果。
- 真实书籍/阅读器/中文输入法/Mac/存储人工验收及历史未确认问题保留，不宣称全部解决。

以下为 `d30bd7e` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：阅读文字已消费/重复键盘命令保护

- 基于 `6db89ee`，补上 textarea 命令处理器的 defaultPrevented / repeat 检查，已消费或长按重复的 Escape、Ctrl/Meta+Enter 不再执行取消/提交，不改变普通操作、组合输入保护、草稿和补丁规则。
- 新增两项事件级回归。旧代码 Chromium 两项均在首个 Ctrl+Enter 处失败：已消费/重复的命令仍提交文字，编辑框消失。修复后核对 Ctrl/Meta+Enter 和 Escape 均保留未提交 Unicode 文字及空源码历史；普通提交仍单步可撤销，普通取消保留重做分支。没有据此声称真实输入法或自然环境已发生同样问题。
- 验证：**24 个文件/284 项单元集成、180 项完整开发 Chromium、540 次完整生产包三引擎（180 × 3，35 个浏览器文件）及构建通过**；新增专项三引擎重复 18 次通过，与完整套件重叠不累计。保留首轮两项失败，无自动重试；EPUBCheck 集成实际执行，正式生产默认命令更新 HTML 报告，开发/生产大套件分开运行。
- 真实书籍/阅读器/中文输入法/Mac 和存储人工验收仍待完成；历史未确认警告与阅读位置异常不宣称全部解决。

以下为 `6db89ee` 及更早阶段历史记录；最新基线以上述记录为准。

### 最新一轮：阅读文字键盘取消/提交保护

- 基于 `1401231`，确认阅读 textarea 原来只检查键盘事件 native isComposing。应用仍 readingComposing 时重放 `Escape/isComposing=false`，旧代码取消编辑、编辑框消失；加载期间向 disabled textarea 分发 Escape 也可取消。两项旧代码 Chromium 回归均失败；这是事件级复现，不宣称已在真实输入法或自然加载流程中观察到丢失。
- 键盘处理器现在同时核对 busy、应用 readingComposing 和事件 native isComposing，拒绝时不消费按键、不取消编辑，保留输入法候选处理；commitEdit 也增加 busy 核对。组合结束后正常提交仍是一条可撤销/重做的源码补丁，加载失败后文本仍在、普通 Escape 可取消，不改变草稿或消息桥。
- 新增两项浏览器回归，覆盖中间 Unicode 文字、应用/事件标记不同步、Ctrl/Meta+Enter、取消按钮锁定、忙碌 Escape/提交、正常操作恢复及历史。修复后 **18 次三引擎重复专项通过**；最终 **284 项单元/集成、178 项完整开发 Chromium、177 次相关三引擎、534 次完整生产包三引擎（178 × 3，35 个浏览器文件）及构建通过**，套件重叠不累计，无自动重试，EPUBCheck 集成实际执行。
- 生产使用正式默认命令，HTML 报告本轮已更新，仍在忽略目录；开发/生产大套件分开运行。真实中文输入法/Mac/阅读器仍待人工验收；历史 React 警告与阅读位置波动不归因于本次取消入口，也不宣称全部解决。

以下为 `1401231` 及更早阶段历史记录；最新基线和验证范围以上述记录为准。

### 最新一轮：全书搜索连续定位

- 基于 `2374eaf`，新增“上一结果 / 下一结果”、活动序号与结果高亮，搜索框内 Enter / Shift+Enter 循环定位。首次前进选首项、首次后退选末项；点击结果同步序号，跨章跳转复用内容相同的报告，不重置范围/查询/序号。
- 搜索报告绑定参数、范围和有序文件 path/source，输入不匹配时立即隐藏旧结果/停用导航；延迟计算清理取消旧任务，组合输入期间暂停计算。查询/选项变化重置序号，重新计算后从 `0 / N` 开始；即使查询快速改回旧字符串也清除活动序号。父组件复验源码并返回是否接受，拒绝时不假称已定位。
- 保留最多 200 显示项及 1600 万字符扫描预算；只有已显示项参与循环。文字模式仍映射整个段落，源码模式仍映射整行，支持无效 XML。拒绝 busy/组合输入/未提交文字/弹窗及重复/AltGraph/带 Ctrl/Meta/Alt/已消费 Enter；不新增全局快捷键、源码修改或替换，查询/序号不入草稿，定位不清除重做分支。
- 新增 1 项文件内容身份单测、5 项浏览器连续导航测试。验证跨章正反向环绕、点击/键盘/焦点、真实源码和阅读高亮、即时失效、大小写/范围/空查询、源码模式/无效 XML、200 项上限、组合输入/弹窗/忙碌/未提交文字及重做分支。
- 本轮通过：**24 个文件/284 项单元集成、176 项完整开发 Chromium、528 次完整生产包三引擎（176 × 3，35 个浏览器文件）及构建**；开发搜索相关三引擎另有 27 次通过。最后加强跨章源码/阅读高亮断言后，正式生产命令再跑新文件 15 次通过；与完整套件重叠不累计。无自动重试，EPUBCheck 集成实际执行。生产命令使用 `--reporter=dot`，本轮未更新 HTML 报告，既有 HTML 是上一轮结果。
- 真实书籍/阅读器/中文输入法/Mac 验收和历史未确认问题保留；最终自动化通过不等于所有自然警告与位置波动均已解决。

以下为 `2374eaf` 及更早阶段历史记录；最新功能和验证范围以上述记录为准。

### 最新一轮：正式生产包三引擎测试命令

- 基于 `01e7691`，新增 `playwright.production.config.ts` 和 `npm run test:e2e:production`。每次先构建，复用完整测试套件/三个项目，只启动 4173 生产预览，默认 6 workers、无自动重试、不复用已有服务；支持 Playwright 文件/项目筛选。tsconfig 纳入两份配置检查，不改产品代码。
- 结果与 HTML 报告独立使用 `test-results-production/` / `playwright-report-production/`，加入 Git 忽略。初期子目录方案会被开发 Playwright 清理根目录影响，已改为独立同级目录；最终运行开发快捷键测试后核对生产报告和结果元数据 SHA-256，字节完全不变。
- 新增 3 项配置单元回归，保证套件/项目继承、生产端口/输出/报告/无重试、先构建脚本。初轮配置单测发现 defineConfig 双配置合并会把开发 webServer 追加到生产服务列表，改为显式替换，保持单生产服务。另以占用 4173 的受控 HTTP 服务验证实际拒绝复用，得到预期失败并关闭测试服务。
- 首轮完整生产包 **510 次通过、3 次失败**，均为同一书内链接测试硬编码 5173。改为保存点击前实际应用 URL，并要求点击后完全一致；未放宽“不导航父页面”的安全断言。最终同级输出目录配置完整生产包 **513 次通过（171 项 × 3 引擎，34 个浏览器测试文件）**，默认命令/HTML 报告实际验证；重复完整运行不累计为不同测试。
- 最终另有 **24 个单元文件/283 项单元集成、171 项完整开发 Chromium、构建通过**；开发快捷键 2 项用于验证输出隔离，与完整开发套件重叠。EPUBCheck 集成实际执行。此次生产包是全套，不再只是受影响专项，仍不能代替真实 Safari、书籍/阅读器、中文输入法和 Mac 验收。
- 本轮只改测试基础设施/测试/文档，历史自然 React 警告和位置波动仍不宣称全部解决。首次失败及处理保留，未放宽断言或自动重试。

以下为 `01e7691` 及更早阶段历史记录；最新基线和验证范围以上述记录为准。

### 最新一轮：阅读侧显式定位源码

- 基于 `f9f2960`，阅读工具栏新增“定位源码”，可重复将已选中段落的源码起始位置居中、保留整段选区并聚焦编辑器。未选择、CSS、旧预览、忙碌、只读、组合输入、未提交文字及弹窗期间拒绝；处理器核对实时完整源码与预览映射。复杂段落“在代码中编辑”复用该保护；不新增快捷键、不改变自动阅读点击或安全编辑/草稿契约。
- 增强长文档定位测试，向前/向后两处目标各重复滚远并定位两次，确认居中、焦点、高亮和下载源码保真；新增两项拒绝条件及重做分支/切章保护测试。初轮一项测试在全文撤销后错误假设仍有选中段落而失败，修正为同步后明确重选目标，保留原历史/源码断言。
- 最终 **280 项单元/集成、171 项完整 Chromium、138 次相关三引擎、81 次生产包三引擎及构建通过**。相关回归覆盖编辑、阅读位置、历史、导航、快捷键、内联格式与可调布局；生产包为编辑 13 项和阅读位置 14 项 × 3 引擎。套件重叠不累计，无自动重试，EPUBCheck 集成实际执行。完整 Chromium 保留既有窄屏兼容验收，未投入新移动端专项。
- 真实书籍/中文输入法/Mac 验收与历史未确认问题仍保留，不把最终通过当成全部位置/警告问题已解决。

以下为 `f9f2960` 及更早阶段历史记录；最新功能与验证范围以上述记录为准。

### 最新一轮：定位阅读 PC 快捷键

- 基于 `4855c47`，新增 `Ctrl/⌘ + Alt + L`，支持 Option 字符 `¬` 配合物理 `KeyL`。按钮添加 aria-keyshortcuts 与说明；复用原定位请求，不移动源码光标、焦点或修改历史，不改变草稿/预览安全契约。
- 拒绝 AltGraph、Shift、重复键、组合输入及已消费事件；无映射/多选区、过期源码、CSS、只读、忙碌、未提交文字及弹窗内不执行。仅请求被接受时消费按键，原 Ctrl/⌘ + L 保留；隔离阅读 iframe 不转发父页面快捷键。
- 新增 1 项单元、4 项浏览器快捷键测试，并在多选区用例补充拒绝断言。覆盖重复定位、Option、焦点/光标/历史、无效/过期/忙碌/CSS、输入法、AltGraph、repeat/Shift、弹窗、未提交文字及 iframe。
- 最终 **280 项单元/集成、169 项完整 Chromium、165 次相关三引擎、48 次三引擎生产包专项及构建通过**；三引擎包含阅读位置、现有快捷键、替换、行定位、历史与解析生命周期；生产包为阅读位置 14 项和快捷键 2 项 × 3 引擎。套件重叠不累计，不使用自动重试，EPUBCheck 集成实际执行。
- 初轮 Chromium 两项测试失败：测量事件 defaultPrevented 时混入 CodeMirror 的 Ctrl+L 行选择行为，以及写错跳转窗口名称。改为 window 分发仅测应用全局消费、使用真实窗口名称后通过；不改变 CodeMirror 原行为，不降低阅读位置断言。真实 macOS/中文输入法验收仍待完成，历史未确认问题保留。

以下为 `4855c47` 及更早阶段的历史记录；最新基线以上述记录为准。

### 最新一轮：解析过程中切章的边界回归（仅测试/文档）

- 基于 `b9800bf`，新增 `tests/browser/previewParsingLifecycle.spec.ts` 两项确定性回归：在第一章的 DOMParser 调用期间通过真实按钮处理器切到第二章，分别让旧解析成功返回或抛错。用 Playwright 时钟停在新章解析任务执行前，断言旧预览、旧解析错误和错误定位入口都没有发布；随后新章正常同步，切回原章确认修改及一条撤销历史保留，撤销后恢复原文。
- 验证测试有效性：临时移除解析成功后/失败前的当前性核对，Chromium 两项均失败（旧 iframe 重新出现、旧错误污染新章）；随后恢复检查，产品代码与 `b9800bf` 完全一致。这是受控测试，不是新增自然发生的缺陷或新增产品修复。
- 本轮通过：**279 项单元/集成、165 项完整 Chromium、135 次相关三引擎、30 次新增边界重复专项、18 次三引擎生产包专项及构建**。相关回归覆盖解析生命周期、草稿、阅读位置、源码诊断和历史；生产包仅新增 2 项 × 3 引擎 × 3 轮。套件重叠不累计，不使用自动重试，EPUBCheck 集成实际执行。
- 不修改产品、草稿事务/格式、源码安全契约或历史行为。保留全部历史失败与未确认问题；本轮通过不代表所有阅读位置异常或自然 React 警告已解决。

以下为 `b9800bf` 及更早的历史记录；最新验证范围以上述记录为准。

### 最新一轮：延迟解析任务的项目代次保护

- 基于 `b486ab8`，排查 Firefox 恢复到 625：新增测试侧跨刷新消息时间线、激活前草稿读数及初始化参数。修复前 Firefox 同一专项 30 次中 **7 次失败、23 次通过**；失败记录的持久草稿仍为 850，但恢复中曾发布示例书旧预览，位置为 625，后续新文档初始化沿用了示例书 `note` 锚点。证据支持旧预览污染路径，不是文字丢失或持久草稿原本为 625。
- 确定性测试在草稿激活的同步边界执行先前捕获的真实 250ms 解析回调。旧代码 Firefox 失败，850 变为 509（该测试文档/布局不同）；这确认旧解析任务能跨激活边界发布预览，与旧 iframe 回调是不同防护点。
- 解析 effect 捕获预览代次与取消标志；执行前、解析完成后、失败处理前都验证当前性，清理同步取消任务。旧成功/失败不再更新新项目的预览/错误/诊断；正常编辑、过期有效预览、草稿事务、格式及源码历史不变。
- 修复后：受控解析回归 **9 次三引擎重复通过**，原 Firefox 恢复专项同参数 **30 次通过**。最终 **279 项单元/集成、163 项完整 Chromium、198 次受影响三引擎、93 次生产包三引擎及构建通过**；EPUBCheck 集成实际执行，套件重叠不累计，无自动重试。生产包还核对激活前持久草稿为 850。
- 测试诊断仅针对合成书籍，不加入产品/草稿/导出。修复前失败及上一轮 625 记录保留，不能用复验通过抹去失败；受控旧解析发布路径已修复，但自然异常的全部来源和历史 React 警告仍不宣称全部确定/解决。

以下为 `b486ab8` 及更早的历史记录，最新基线与验证范围以上述记录为准。

### 最新一轮：预览文档准备与重入保护

- 基于 `30c99cb`，将 `ReadingPreview` 内的 DOMParser/频道文档准备从 render/useMemo 移到 layout effect。HTML 改变时旧文档立即失效，提交阶段先清理旧监听，再解析和提交新文档；空档期间 iframe 隐藏且忙碌，未准备时不发送命令。普通源码编辑继续保留滚动锚点，项目/文件切换隔离和源码安全契约不变。
- 受控测试在解析带源码映射的预览 HTML 时重放此前真正收到的原生位置事件。修复前确定性出现 `Cannot update a component (App) while rendering a different component (ReadingPreview)`，栈为 `DOMParser → createPreviewDocument → receive → onScroll → App`；修复后三引擎各重复 3 次通过。证明这条重入路径已修复，但未证明自然出现的全部警告均同源，历史 DraftPanel 警告仍未确认根因。
- 阅读位置套件捕获 React 警告并附诊断栈，失败时附当前滚动、视口、文档高度及测试收集的初始化参数。所有诊断均为测试代码，不加入产品、草稿或导出。
- 最终验证：**279 项单元/集成、162 项完整 Chromium、171 次受影响三引擎、90 次生产包三引擎、构建通过**；受控重入另有 9 次重复专项，Firefox 恢复专项 10 次通过，范围重叠不累计。最终开发/生产套件分开运行，没有自动重试。EPUBCheck 集成实际执行。
- 保留失败：修复前的 135 次压力回归有 1 次 Firefox 在重复选择命令前恢复为 625；修复后的初轮 171 次回归也有 1 次同样异常（其余 170 通过），并未捕获 React 警告。随后加初始化诊断，Firefox 10 次、生产包 90 次和最终三引擎 171 次通过。**625 异常未解决，不用后续通过抹去失败，也不归因于负载或重入。**

以下为上一轮及更早验证记录；最新功能与验证范围以上述记录为准。

### 最新小改动：阅读 → 源码居中

- 在 `c5ce1fd` 基础上，将阅读侧选中段落时的源码定位改为 `EditorView.scrollIntoView(from, { y: 'center' })`，保留 `[from, to)` 整段选区；不改编辑补丁、源码或历史。开头/末尾受滚动边界限制。
- 新增长文档回归，分别从上/下方定位，检查源码目标行居中、撤销/重做未增加以及下载源码完全一致。修复前目标离中心约 157px、断言失败；修复后通过。
- 本次验证：**279 项单元/集成、161 项完整 Chromium、84 次受影响三引擎与构建通过**。三引擎覆盖编辑、阅读位置和源码历史；本次未重复生产包专项，下面生产包数字为上轮结果。
- 三引擎运行时开发服务日志出现一次 `Cannot update a component (App) while rendering a different component (ReadingPreview)`，没有导致居中回归失败，但根因和诊断栈尚待定位；与历史 DraftPanel 警告分别记录，不宣称修复。

下方“定位阅读”记录为上一轮基线，最新小改动与测试范围以上述记录为准。

### 最新一轮：定位阅读与预览激活隔离

- 在 `6a03f07` 基础上新增“定位阅读”：显式定位源码光标所在段落/标题，同段落也可重复定位，不改源码、光标或历史。CSS、多选区、不可映射位置、过期预览、组合输入、忙碌、只读和未提交阅读文字期间拒绝操作。
- 请求绑定文件、编辑器实例、版本、完整源码与预览 HTML；当前预览就绪后执行一次，源码/文件或编辑状态变化后取消。显式桥命令与自动选中去重分开，不放宽父窗口/源站/频道验证。
- 修复草稿激活时旧位置回调覆盖新位置：确定性重放旧原生事件，修复前 850 变为 0。切换前同步递增预览代次，旧位置回调立即失效；新项目/文件创建新预览实例，不继承旧滚动锚点。正常源码编辑仍保留位置；不改变草稿事务或格式。
- 最终验证：**23 个文件/279 项单元集成、160 项完整 Chromium、192 次受影响三引擎、87 次生产包三引擎、225 次草稿/阅读位置重复回归和构建通过**。套件重叠，不累计；无自动重试。EPUBCheck 集成实际执行。
- 初轮失败保留：Firefox/WebKit 延迟消息测试因旧 WindowProxy 无法构造事件失败，改为仅当前 iframe 原生回放，未放宽产品验证。完整回归曾在 Chromium 恢复为 0；代次保护后另见 628，增加新实例隔离后完成上述复验。一次偏移观测不证明所有历史波动同源。
- 原 React 警告仍待定位，不宣称所有历史 Firefox 恢复异常已解决。下方结论/验证表保留上一轮历史，最新功能与测试数字以本节为准。

项目已形成 **导入 → 源码/阅读双视图 → 安全编辑 → 本机草稿 → 检查 → 导出** 的 Web 原型闭环，并完成多批 PC 编辑效率与安全操作增强。

- **主要使用端：PC 桌面浏览器。** 保留已有窄屏布局与兼容性回归，不再投入手机/平板专项功能开发。
- 阶段 A/B 的核心能力，以及阶段 C 的本机草稿、恢复和失败提示均已实现；正在完善 PC 使用效率和实际验收。
- 当前文件单处源码替换、冻结选区及 `Ctrl/⌘ + Alt + H` 已完成；仍不提供全书、正则、多行查询/替换或替换全部。
- 本轮确认并修复一条阅读位置覆盖路径：初始化恢复位置后，同一选中段落的重复消息不再再次滚动；真正改变选中段落、清除后重选和显式锚点跳转仍正常定位。不改变源码、草稿格式或历史。
- 最终复验通过：**277 项单元/集成测试、154 项完整 Chromium、174 次受影响用例三引擎运行、69 次生产包专项、36 次阅读位置重复专项及生产构建**。套件有重叠，不累计为不同用例总数；失败记录与未确认的问题见第 4/5 节。本轮 EPUBCheck 集成已重跑，示例独立命令为历史结果。
- **仍不是完成发布验收的通用 EPUB 编辑器。** 真实书籍、独立阅读器、真实中文输入法与 Mac 真机开发环境尚未完成验收。
- 自动化复验未发现阻塞；下一项功能尚未选定，第 6 节是建议顺序，不代表已经开工或承诺发布日期。

## 2. 已完成能力

| 领域 | 当前实现 | 关键边界 |
| --- | --- | --- |
| 双视图与同步 | XHTML 源码和连续滚动阅读预览；双向定位、段落高亮；无效源码保留上一次有效预览。 | 旧预览不能用于阅读侧编辑；没有分页阅读模式。 |
| EPUB 导入导出 | 识别容器、OPF、manifest、spine；按阅读顺序切章；保留文件路径与未修改资源内容，检查后导出。 | 仅支持范围内的无 DRM、可重排 EPUB 3；重建 ZIP，不保证整个压缩包逐字节相同。 |
| 样式与资源 | 书内 CSS、无条件 CSS 导入、栅格图片、非混淆字体；CSS 可编辑并预览最近章节。 | 独立 XHTML 不加载书内资源；外部资源和部分特殊内容不预览。 |
| 安全文字编辑 | 阅读侧修改可可靠映射的纯文本段落/标题，使用局部补丁，不重写整页。 | 实体、复杂内联结构及特殊空白等转到源码侧处理。 |
| 安全格式操作 | 段落/标题转换；源码选区加粗、强调；移除安全的 `strong`/`em` 标签对。 | 转换保留属性和内部内容；移除格式仅支持无属性、无嵌套的纯文本节点。 |
| 段落结构操作 | 拆分、合并下一段、上移/下移；保留原文及应保留的排版空白；移动后光标和阅读高亮跟随。 | 仅处理满足严格结构条件的无属性纯文本 `p`；不跨父节点、注释或其他结构，不自动补文字分隔。 |
| 历史与原文恢复 | 阅读补丁和源码改动共用历史；切章保留各文件历史；显示实际撤销/重做步数；确认后恢复当前文件原文。 | 恢复原文是一次独立可撤销操作；刷新恢复草稿不恢复撤销历史；未提交文字不被按钮历史命令丢弃。 |
| PC 定位与显示 | `行号[:列号]` 跳转；可靠 XML 解析错误定位；自动换行、空白标记、源码字号；可拖动/键盘调节双视图比例。 | 行列以源码编辑器的 UTF-16 规则为准；不猜错误位置、不自动修复；显示设置不改源码或导出，刷新回默认。 |
| 当前文件源码替换 | 字面匹配、整个文件或冻结选区、上一/下一处、只定位、原/新片段及范围预览、默认返回查找的显式确认；每次只替换一处并独立撤销/重做，保存草稿。 | 只接受单一非空有效选区，不越界、不自动扩大范围；不跨文件、不解码/转义、不保证结果语法有效；不提供正则、跨行查询或替换全部；过期文件/版本/实例拒绝。 |
| 搜索与导航 | 全书文字/源码搜索，支持单文件范围和大小写选项；嵌套目录树、章节大纲、前后章及内部链接/锚点跳转。 | 搜索不替换，不搜索 CSS/二进制资源；目录与 spine 分开，导航不改书籍结构。 |
| PC文件路径筛选 | 按完整路径/文件名过滤侧栏，保留阅读编号与其他分组，隐藏当前文件仍保持打开；非spine XHTML可从列表打开。 | 只读字面/忽略大小写，128 UTF-16查询上限，不解码查询、不搜正文、不改导航范围或源码历史；不进入草稿/导出。 |
| 实际书内路径复制 | PC侧栏仅显式点击写入当前raw路径，不复制可视转义；缺API/拒绝/异常明确失败，旧反馈跨切章/项目/暂停退休。 | 不改源码/选区/历史/查询/草稿/导出；不能取消底层写入或保证未来剪贴板值；完整自动验收与产物检查通过，受控API不等于真实系统/权限验收。 |
| 查看与对照 | 只读书籍信息、修改清单、原文并排对照、精确逐行差异、改动区段导航与上下文折叠。 | 对照和差异只用于查看；不从差异推导恢复补丁，超过预算明确回退。 |
| 本机草稿 | 自动保存、刷新恢复、另存副本、确认删除；保存无效源码、未提交文字、光标和阅读位置。 | 按原始文件 SHA-256 指纹区分；事务核对版本；跨页面冲突不覆盖；仅属于当前浏览器源站。 |
| 失败与备份 | 配额、数据库不可用、草稿冲突和资源超限有明确提示；无效源码及未提交文字可单独备份。 | 自动保存不等于导出；失败时保留内存输入，仍需主动备份。 |

### 最近完成的 PC 与安全增强

1. **段落上移/下移**：只交换紧邻安全段落，保留段内 UTF-16 光标位置，支持独立撤销/重做、切章与草稿位置恢复；修复重做后的光标落点。
2. **行列跳转与源码显示**：增加 `Ctrl/⌘ + Alt + G`、越界/代理对校验，以及换行、空白、字号显示选项。
3. **可调双视图**：源码占比 30%–70%，支持拖动、键盘调整、等宽复位与取消；工具栏适应较窄面板。
4. **恢复当前文件原文**：默认聚焦取消，确认时核对文件、编辑器实例、版本和完整文档；原始字符串原样恢复，一次撤销即可回退。
5. **撤销/重做安全提示**：步数来自 CodeMirror 实际历史；组合输入、忙碌或只读时拒绝按钮命令，不接管阅读文字框的原生历史。
6. **定位解析错误**：使用解析器原始 UTF-16 偏移，绑定当前文件与编辑器实例；过期诊断禁用，切章/恢复草稿后重新生成，CSS 与资源错误不猜位置。
7. **当前文件源码替换与选区范围**：源码单一单行选区可预填，默认按当前光标向后匹配并回绕，也可显式从冻结选区起点查找；确认前显示片段/字符数/范围，不自动转义，空替换明确删除，切章或源码变化后旧确认失效。支持多行/反向/长选区，完整匹配才纳入范围，不回退全文件，匹配数量按范围计算；Unicode/长度有边界，查询与范围开关不写入草稿。
8. **稳定性修复**：预览初始化位置后才显示；源码变化后的定位等待新版映射；缺失 IndexedDB 提前报错；测试 PNG 增加 CRC/zlib 校验。
9. **源码替换快捷键**：`Ctrl/⌘ + Alt + H` 捕获当前源码选区并打开窗口，窗口内重复调用不重置或提交；覆盖 macOS Option 物理键识别、AltGraph、已消费事件、组合输入、未提交阅读文字、其他弹窗、iframe 与忙碌状态。
10. **草稿面板关闭竞态**：原生延迟 close 回调同时核对应用 open 状态和 DOM 当前是否关闭；避免过期事件误关、受控关闭重复通知，保留真实原生关闭和 Esc 行为。新增反复恢复、刷新恢复、旧事件与忙碌关闭专项，并捕获生命周期用例中的 React 跨组件渲染更新警告。
11. **重复选中消息的阅读位置保护**：桥维护当前选中 id，同 id 重放只高亮、不重复滚动，避免恢复到 850 后被拉回首段；init 前后顺序均覆盖，手动滚动也受保护。真正换段、null 清除后重选、锚点与缩放仍正常。

## 3. 已落实的安全契约

- **源码是保存依据。** `saxes` 校验 XML/命名空间，`@lezer/xml` 提供源码范围并逐节点核对；编辑补丁绑定版本和 UTF-16 范围，不序列化预览 DOM。
- 全书搜索、差异与阅读锚点匹配只参与显示/定位，不参与猜测源码修改位置。过期预览、未提交文字与组合输入期间按操作类型暂停不安全命令。
- 预览使用非同源 iframe 沙箱，仅运行每次加载 nonce 授权的自包含消息桥；书内脚本不执行。消息核对来源窗口、隔离源、加载标识、节点/链接及位置数据，不接收源码编辑命令。
- 图片/字体由受控 data URL 提供；单次资源展开预算为 1600 万字符，超限停止预览，不删改原始源码或资源。
- 草稿按原书指纹区分，并在事务中核对版本；不同页面冲突不静默覆盖。显示设置、预览标记、消息桥和 data URL 不写入书籍导出。
- 显式源码替换另行冻结完整文档和匹配范围，确认前再次验证；选区模式再次核对打开窗口时的原始范围和补丁包含关系，不钳制或退回全文件。其原始字符串操作与阅读侧安全文字补丁不同，允许用户产生暂时无效的源码，绝不据此开放旧预览编辑。
- 导出生成结果重查全部ZIP预算，只有完整目录核对后的压缩比错误可触发一次违规条目STORE回退，再检查失败仍拒绝；输入上限不放宽，原资源字节/源码/草稿不改。压缩表示/包大小可能改变，不承诺所有接受输入都能无条件导出。

详细契约见 [DESIGN.md](../../DESIGN.md)。

## 4. 测试与验收状态

### 本次重新验证（2026-10-02）

| 检查 | 结果 | 范围 |
| --- | --- | --- |
| 单元/集成 | **23 个测试文件、277 项通过** | 新增 4 项自包含桥运行时测试，覆盖重复选中、加载顺序、真实换段、锚点和缩放；EPUBCheck 集成实际执行。 |
| Chromium 浏览器 | **154 项完整测试通过** | 阅读位置新增 3 项专项；6 workers 验证全部现有 PC 和窄屏用例。 |
| 三引擎受影响回归 | **174 次运行通过** | 阅读位置、预览桥、草稿、缩放、导航、段落移动、源码历史、错误定位与编辑；6 workers 单独运行，不是全套三引擎回归。 |
| 三引擎生产包专项 | **69 次运行通过** | 阅读位置 4 项、预览桥 4 项、草稿 15 项 × 3 引擎；验证生产序列化桥与恢复/安全行为。临时配置，未新增长期测试脚本。 |
| 阅读位置重复专项 | **36 次运行通过** | 4 项 × 3 引擎 × 3 轮，最终代码/测试的重复回归；与上列重叠，不另计不同用例。 |
| 生产构建 | **通过** | TypeScript 检查和 Vite 生产构建。 |
| `public/demo.epub` | **历史 EPUBCheck 0 错误、0 警告** | 2026-10-02 源码替换阶段独立复验；本轮文件未改，未重复该命令。 |
| `public/latest-test.epub` | **历史 EPUBCheck 0 错误、1 警告** | 同日源码替换阶段独立复验；本轮未重复该命令，`PKG-010` 是刻意保留的文件名空格警告。 |

### 本轮复现与初轮失败记录

- 修复前，模拟初始化完成后重放同段落选中消息，3 项运行时单元测试及 3 项 Chromium 专项均失败；已恢复的 850 会被再次定位为 0 或其他段落位置。修复后重复消息只保持高亮，真实选中变化和锚点仍定位，最终上表回归全部通过。
- 初期三引擎重复专项仍有一次 Firefox 在重放消息前恢复为 0；临时诊断还观察到一次初始化参数/恢复位置为 625。尚未确认成因，不能归因于重复选中消息；临时诊断字段已移除。
- 恢复测试现会在手动保存后再次核对实际草稿记录为 850，而不只依赖中途自动保存读数；加强前提后的 Firefox 单独 10 次复跑、最终受影响/生产包回归和 36 次重复专项通过。测试最终通过不代表其他 Firefox 初始化波动均已修复。

### 上一轮草稿面板排查记录（`da8e48a`）

- 修复前，旧原生 close 事件误关重新打开的草稿面板，在三个引擎各重复 3 次均失败；修复后新增 4 项生命周期用例的三引擎重复专项通过。该竞态已确认，但不能证明它就是此前 React 警告的根因。
- 同时运行开发/生产两套 8-worker 回归时，多轮恢复/刷新压力用例超过 30 秒总时限；仅这两个多循环用例标记为 slow（总时限 90 秒），单步动作/断言时限未放宽。最终分开以 6 workers 验证，不使用自动重试掩盖失败。
- 初轮出现一次 Firefox 阅读位置恢复得到 0 而非保存位置的失败；单独 5 次复跑及最终受影响回归通过。未修改阅读定位逻辑，根因仍待复现，不能直接归因于机器负载。
- 另一次长文档错误定位测试在导入尚未完成时只等待“预览已同步”，可能读到导入前状态；已加强为先确认 350 个目标段落和桥初始化就绪，再制造错误并验证旧预览。保留原断言，最终回归通过。

### 历史记录（旧功能基线，本轮未完整重复）

- **150 次受影响用例三引擎运行**：Chromium、Firefox、WebKit，覆盖解析错误定位、行列定位、源码历史、编辑、草稿和预览桥。该数字是三个引擎的合计，不代表全套浏览器测试都在三引擎完整执行。
- **24 次三引擎生产包专项运行**：解析错误定位用例验证生产压缩构建。上次使用临时 Playwright 配置，仓库目前没有独立的长期生产包测试脚本。

历史结果只用于回顾，本轮增量的最新验证以上表为准。自动化通过不等于完成真实书籍、独立阅读器或真实输入法验收；Linux Playwright WebKit 也不等同于 Mac 上的真实 Safari。

### 复验命令

需要先安装依赖、相应 Playwright 浏览器；EPUBCheck 集成需 Java 与 EPUBCheck JAR，环境说明见 [README.md](../../README.md)。

```bash
npm test
npm run test:e2e
npm run build
npm run check:epub -- public/demo.epub
npm run check:epub -- public/latest-test.epub
```

其他引擎按影响范围补测：

```bash
npm run test:e2e:firefox
npm run test:e2e:webkit
# 需要全套三引擎回归时
npm run test:e2e:all
```

### 样例与人工验收资料

- [综合 EPUB](../../public/latest-test.epub) 与 [EPUB 验收清单](../../tests/MANUAL-EPUB.md)：中文/空格路径、嵌套目录、CSS 导入、PNG、跨章链接及安全编辑。
- [综合 XHTML](../../public/latest-test.xhtml) 与 [XHTML 验收清单](../../tests/MANUAL-XHTML.md)：重复段落、Unicode、实体、无效源码、格式/段落操作、草稿及历史。
- 内外 SVG 提示的可选人工步骤见上述两份清单；使用单独临时 XHTML 或有权使用的 EPUB 副本，现有综合样例不含 SVG，不修改实际原书。
- 样例与验收清单已具备，但不能据此宣称实际书籍和真实设备人工验收已完成。

## 5. 当前限制与未完成项

### 支持范围

- 仅 UTF-8、单一 rendition、无 DRM 的可重排 EPUB 3；不支持 EPUB 2、固定版式、加密/字体混淆、ZIP64、DTD 或自定义实体。
- SVG、音视频、条件 CSS 导入和部分特殊 XHTML/CSS 暂不预览，导出保留原资源；`xml:base` 章节仅提供源码编辑。
- 内嵌 SVG 的占位及外层说明不是 SVG 渲染支持；数量只计派生预览实际生成的占位，不统计全章/全书 SVG 或其他被过滤内容。书内 CSS 可隐藏内层占位，不能隐藏 iframe 外的说明；旧预览时明确提示尚未同步。
- 不是任意富文本所见即所得编辑器；复杂内联内容、跨段落编辑和批量替换尚未开放。
- 当前文件仅支持确认后替换一个单行字面匹配，可限定单一源码选区（选区本身可跨行）；全书、正则、多行查询/替换和“替换全部”仍未开放。原始源码替换可影响标签/属性/实体，用户需检查结果；查询最多 256、替换最多 4096 个 UTF-16 字符，当前范围最多显示前 1000 处匹配。
- 书籍信息只读；没有图形化元数据/目录编辑、文件重命名、章节新增/删除/排序、图片插入或完整分页阅读。
- 单章/CSS 上限 100 万字符，ZIP、XML/CSS、搜索和差异各有处理预算；完整限制见 [README.md](../../README.md)。
- 直接源码越界不强行截断，但新正文不会保存为草稿；须立即源码备份、修正并显式重试。旧保存记录不代表越界输入已保存。已完成有限合成单章边界，不宣称所有安全预算、低配机器或长时间使用合格。

### 数据与体验边界

- 历史出现过 `Cannot update a component (App) while rendering a different component (DraftPanel)` 及 ReadingPreview 相关警告。旧 close 竞态、受控 DOMParser 重入路径已分别修复，但不能由此断定所有自然警告均同源；如再现需记录调用栈和激活时间线，自动回归通过不等于全部确认根因。
- 重复同段落选中覆盖阅读位置、受控旧解析跨激活发布的路径已修复；历史 Firefox 偶发归零及其他初始化偏移尚未证实都由这些路径导致，仍待自然复现。回归通过不等于所有阅读恢复异常已解决。
- 草稿不跨设备同步；刷新恢复不恢复撤销历史；关闭前应确认保存状态，并定期导出 EPUB/XHTML 及备份未提交文字。
- 应用加载后可以断网编辑，但没有 PWA 离线启动，不能保证离线首次加载或刷新。
- 字体/图片异步加载仍可能使阅读位置后续发生偏移；大书性能、真实浏览器配额与存储回收行为需要补充实际验证。
- 网页内的检查是基础检查，不是完整 EPUB 规范校验；真实导出仍需要独立 EPUBCheck 和阅读器检查。
- 桌面/PWA 封装属于可选后续扩展，目前无桌面安装包，也没有新增后端或云同步服务。

## 6. 下一步建议（未完成部分）

开发已于 2026-10-26 按用户明确授权恢复。以下积压清单继续保留，本轮先处理阅读恢复与生命周期问题；其他真实设备、阅读器与存储验收仍需分别完成，历史已交付能力不回退为待开发。

| 优先级 | 工作 | 完成判断 |
| --- | --- | --- |
| 优先 | 完整桌面阅读器人工验收 | 已有四份真实发行样本的资源保真/版本绑定 EPUBCheck，以及其中三份的独立 EPUB.js 自动检查；仍需在 Calibre/Apple Books 等阅读器实际操作目录、翻页、图片与修改文字，不以引擎 API 检查替代。 |
| 优先 | PC 真实中文输入法与 Mac 环境验收 | Mac 本机工具、构建和单元检查已有本轮结果；真实中文组合输入、定位、撤销、草稿及真实 Safari 操作仍待人工验收，不以 Playwright 代替。 |
| 后续人工验收 | 真实系统剪贴板与浏览器权限 | 复制普通/特殊raw路径、权限拒绝与跨上下文异步写入；受控write API只验证应用行为，不证明真实系统内容/权限或未来剪贴板值，不取消底层写入。 |
| 已交付，后续回归 | PC复制实际书内路径 | 5ec31a5执行基线451完整单元/287完整开发/861完整生产/构建及32Python、本轮120完整EPUB/15XHTML工具与完整归档通过；cb4fa05原生Private交付及远端SHA/署名实际核对成功，受控API不称真实系统/权限或IME/Mac通过。 |
| 优先 | React 警告与剩余 Firefox 阅读恢复波动排查 | 草稿面板旧 close 竞态、重复选中覆盖位置已修复；原渲染更新警告及其他初始化/偶发位置异常仍需诊断，不改变草稿事务/恢复契约。 |
| 后续 | 更大资源规模与长期存储验收 | 已有长篇、单章/URL/CSS/全书扫描/ZIP数量/单条目大小/压缩比/64 MiB包/128 MiB累计解压的有限边界及受控写入失败；仍需复杂布局/样式长期重排、图片大像素/字体大资源、峰值内存/长期阅读/低配PC、真实配额和回收，不扩大安全上限掩盖问题。 |
| 已验收，后续回归 | PC 展开当前源码折叠/大资源导出压缩 | 独立折叠`bf1d2ee`/压缩`6a2d74c`集成，38文件/368完整单元、239完整开发、717完整生产及构建通过，最终30完整文件独立/实际5.4.0通过。原失败保留，原fullyParallel/6 workers/时限/断言，输入法/低配/自然异常仍待确认。 |
| 已验收，后续回归 | 只读源码选区统计 | `e594d3c`集成后开发244过/1败，真实统计异常由`d8aa6f3`修复。377完整单元/245完整开发/735完整生产及构建、最终42完整文件独立/实际5.4.0通过；不修写源码/选区/历史，失败保留。 |
| 已验收，后续回归 | 选中当前源码行 | `e22144d`安全集成，386完整单元/251完整开发/753完整生产及构建、54完整文件独立/实际5.4.0通过。纯选区/已有换行、空末行/非空/多范围拒绝，现有位置正常保存。 |
| 已验收，后续回归 | 原UTF-8 BOM保真 | `3517de9`安全集成，399完整单元/257完整开发/771完整生产及构建、72完整EPUB独立/实际5.4.0与15XHTML字节通过。只在序列化保留原前缀/payload，不改解码/旧草稿偏移/数据库/预算。 |
| 已交付，失败历史保留 | ZIP UTF-8 文件名身份/完整正文/frame/默认渲染 | 早期779过1败、792过3败及823过2败等仍保留；后续cd90720的442完整单元/278完整开发/834完整生产及本轮独立工具实际通过并已Private交付，不称所有自然异常已归因或真实设备验收。 |
| 可选扩展 | PWA、桌面封装、完整校验集成 | 单独评估技术和数据迁移方案，不与当前 Web 原型完成度混为一谈。 |

手机/平板仅维持现有兼容性基线，专项能力与真机扩展不作为当前优先投入。

## 7. 仓库与开发交接

- 项目已上传到 [TYC1211/epub-editor](https://github.com/TYC1211/epub-editor)，仓库保持 **Private**，开发分支为 `main`，已跟踪 `origin/main`。
- 提交署名约定为 `yingcheng tong <tyc1211@qq.com>`；不提交依赖、构建产物、测试输出、密钥或真实用户书籍。
- 新机器准备与 OpenCode 会话迁移见 [OPENCODE-SESSION-MIGRATION.md](../OPENCODE-SESSION-MIGRATION.md)。会话 JSON 与网页草稿不在 Git 中，须分别安全备份。
- 后续功能迭代应同步更新本文件的功能基线、已完成/未完成状态、测试范围及日期；未重跑的测试应明确标为历史结果。

文档分工：[README.md](../../README.md) 负责启动、功能用法与限制；[DESIGN.md](../../DESIGN.md) 负责技术和安全契约；本文件负责进展、验证状态与后续计划。
