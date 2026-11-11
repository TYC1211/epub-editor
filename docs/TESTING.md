# 测试与验证

## 按改动范围选择检查

默认小步开发并做定向验证，不要求每轮运行完整套件。文档改动检查内容和链接；局部修复先做相关反证与受影响场景；只有核心流程改动或阶段交付需要时才安排完整回归，并提前说明原因和预计耗时。已通过且未受新改动影响的检查不重复执行，也不重复运行直到通过。下列命令供按范围选择，不是一张每轮必须顺序执行的清单。

目标渲染警告可主动使用 `npm run dev:diagnostics -- --port 5175 --strictPort`，终端给出本机日志路径；工具自身的三引擎自检为 `npm run test:diagnostics`。它不代替应用回归，操作与观测缺口见 [第十三轮本机探针](RENDER-WARNING-LOCAL-PROBE-20261029.md)。

第十四轮的就绪缩放修改只运行 22 相关单元和 60 次正式包专项，见 [范围与结果](PREVIEW-ZOOM-READINESS-ACCEPTANCE.md)。对应生产筛选可用 `npm run test:e2e:production -- tests/browser/previewZoomReadiness.spec.ts tests/browser/zoom.spec.ts tests/browser/readingPosition.spec.ts`；再次运行须用新输出目录保留旧结果。

第十五轮的六个 App 入口保护只运行构建和 63 次正式包专项：sourceCommandComposition、inlineFormat、splitParagraph、moveParagraph、blocks 五个文件。八动作同任务反证与真实 IME 边界见 [本轮记录](SOURCE-STRUCTURE-COMPOSITION-ACCEPTANCE.md)；没有把旧单元或完整套件结果算成本轮重跑。

第十六轮只运行构建和 39 次正式包筛选专项：readingSourceComposition 六场景，以及 readingImmediateComposition／sourceHistory／editor 中七项原用例，每引擎 13 项；四文件并未全跑。精确范围、无变化提交和过期基准边界见 [第十六轮记录](READING-SOURCE-COMPOSITION-ACCEPTANCE.md)。

第十七轮只运行构建和 27 次正式包筛选专项：readingSelectionComposition 三场景，outline 全两项、editor 两项、readingPosition 两项，每引擎 9 项；不是四文件全跑。受控消息时序与窄屏边界见 [第十七轮记录](READING-SELECTION-COMPOSITION-ACCEPTANCE.md)。

第十八轮运行 31 项相关单元、构建和 36 次正式包筛选专项：fragmentPositionCapture 全一项、previewFrameGeneration 全六项、navigation 全两项、readingPosition 三项，每引擎 12 项。前两次后注册探针通过只作为准备记录，前置监听后才取得有效反证，范围与源码身份见 [第十八轮记录](FRAGMENT-POSITION-CAPTURE-ACCEPTANCE.md)。

第十九轮最终运行构建和 51 次正式包筛选专项：新八场景、chapterSteps 两项、navigation 两项、epub 四项、sourceHistory 一项，每引擎 17 项。早期 45 次中的隐藏控件超时与实际 RangeError、修正入口后的再次异常分别保留；最终初始化改动影响切换及恢复，因此另做相关验证，见 [阶段记录](FILE-SWITCH-COMPOSITION-ACCEPTANCE.md)。

第二十轮只运行构建和 39 次正式包搜索专项：searchSourceComposition 四项、searchNavigation 八项、searchResultVisibility 一项，每引擎 13 项，三个文件完整运行；不是完整应用回归。旧版 Chromium 桌面及窄屏点击两次反证失败保留，真实源码输入法仍待人工验收，见 [第二十轮记录](SEARCH-SOURCE-COMPOSITION-ACCEPTANCE.md)。

第二十一轮只运行构建和 27 次正式包恢复专项：restoreComposition 三项、restoreSource 六项，每引擎 9 项，两个文件完整运行；不是完整应用回归。旧版 Chromium 三条路径均复现，确认场景是 modal 打开后的迟发源码事件模拟，不能当作真实输入法验收，见 [第二十一轮记录](SOURCE-RESTORE-COMPOSITION-ACCEPTANCE.md)。

第二十二轮最终构建与 78 次正式包筛选专项通过：sourceJumpComposition 五项、sourceJumpReadiness 一项、sourcePosition 十一项完整运行，readingPosition 七项、previewFrameGeneration 两项筛选，每引擎 26 项。仅输入保护版先前为 47 通过／1 WebKit 视口失败，初始化探针释放问题与有效反证分开保留；预览发送时机修改后才做最终范围，见 [第二十二轮记录](SOURCE-JUMP-READINESS-ACCEPTANCE.md)。

第二十三轮只运行构建与 42 次正式包搜索专项：searchVisibilityComposition 六项、shortcuts 两项、search 两项、searchSourceComposition 四项，每引擎 14 项，四个文件完整运行；不是完整应用回归。旧版 Chromium 六项显隐／焦点反证失败保留，输入来源与真实 IME 边界见 [第二十三轮记录](SEARCH-VISIBILITY-COMPOSITION-ACCEPTANCE.md)。

第二十四轮首次正式包 66 次为 65 通过／1 旧测试等待失败，其中新 searchQueryComposition 六场景共 18 次全部通过；另三文件为 searchNavigation 八项、shortcuts 两项、searchVisibilityComposition 六项。核对首次正常定位的基准时序后补等待，仅单用例三引擎复验 3 次通过，构建通过；未重跑 66 次或抹掉初次失败，范围与证据见 [第二十四轮记录](SEARCH-QUERY-COMPOSITION-ACCEPTANCE.md)。

第二十五轮只运行构建与 60 次正式包专项：searchOptionComposition 四项、searchNavigation 八项、searchScope 两项、searchQueryComposition 六项，每引擎 20 项，四文件完整运行；未跑 searchLimits 大资源或全量。旧版 Chromium 四项有效失败和同轮旧残缺轨迹的只读候选线索分别保留，见 [第二十五轮记录](SEARCH-OPTIONS-COMPOSITION-ACCEPTANCE.md)。

第二十六轮构建及 72 次正式包筛选专项通过：dialogComposition 十二项、bookInfo 两项、navigation 两项、comparison 两项、bookDialogLifecycle 四项完整运行，draftPanelLifecycle 仅筛两个 close 相关场景，每引擎 24 项；未收集两个慢恢复压力用例，不是六文件全跑或全量。旧版仅 query-info Chromium 一项有效反证，其他入口和自动恢复提示边界见 [第二十六轮记录](DIALOG-OPEN-COMPOSITION-ACCEPTANCE.md)。

第二十七轮最终构建与 51 次正式包筛选专项通过：draftRecoveryTiming 全九项；drafts 仅前三项正常恢复，dialogComposition 仅三类输入的草稿入口，draftPanelLifecycle 仅两项 close 场景，每引擎 17 项。首次 47／1、单 Firefox 原生事件调查失败和中间 48 次通过保持独立；最终增加预约后打开对照场景，未跑慢恢复压力、单元或全量，见 [第二十七轮记录](DRAFT-RECOVERY-TIMING-ACCEPTANCE.md)。

第二十八轮只运行构建、三引擎诊断工具自检各一项（共 3 次，3.096 秒）及普通开发／正式包隔离；旧探针 Chromium 单项缺失 UA 反证保留。没有运行产品浏览器专项、自然场景调查或完整套件，普通产物 10 文件字节相同；字段过滤、刷新和受控消息边界见 [第二十八轮记录](RENDER-WARNING-BROWSER-CONTEXT-20261030.md)。

第二十九轮构建与正式包三引擎 30 次筛选专项通过（16.780 秒）：outputComposition 全七项、editor 仅 CRLF 导入编辑下载一项、epub 仅完整导出字节及无效旧章节阻断两项，每引擎 10 项；非三文件全跑或全量。旧版只跑 standalone-validated Chromium 单项反证，查询正向与字节／历史边界见 [第二十九轮记录](OUTPUT-COMPOSITION-ACCEPTANCE.md)。

第三十轮只跑 traceZipProgress 单文件五项自检、构建及显式 trace:on 的 CRLF Chromium 小集成一项。首次 2／3 与修正后 5 通过分开保留；未跑原资源、全量或自然 React 调查。工具启用、CPU／字节口径和原时限边界见 [第三十轮记录](TRACE-ZIP-PROGRESS-20261031.md)。

第三十一轮只有 resourceLimits 的 exact shared image 一项 × 三引擎，3 次通过（46.318 秒）。显式双探针／trace:on，实际 3 workers、零重试、原时限；未运行另两个资源场景或全量，未复现旧超时，阶段实测与负载差异见 [第三十一轮记录](RESOURCE-MERGE-OBSERVATION-20261031.md)。

第三十二轮初次正式包 33 次为 30 通过／3 迟发场景门控准备失败：新六项、drafts 前三项、readingImmediateComposition 的 reset 一项、epub 加密导入一项，每引擎 11 项。修正测试的原生事务完成门控后只复验迟发一项 × 三引擎，3 次通过（3.906 秒）；产品未再改且最终构建通过，未重跑绿测或整组，见 [第三十二轮记录](PROJECT-REPLACE-COMPOSITION-ACCEPTANCE.md)。

第三十三轮是公共项目替换改动后的阶段性完整开发诊断，亦针对历史只在完整运行出现的警告取证。原 6 workers／零重试／时限，显式双探针与 trace:on：1,236 次为 1,231 通过／5 最终保存超时（864.170 秒），完整未通过。源码冻结且未重试覆盖；结构验证不等全体 CRC／JSON 语义验收，范围见 [第三十三轮记录](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md)。默认每轮仍按影响范围定向验证。

第三十四轮仅 traceZipProgress 八项自检、构建和 Chromium CRLF 小集成一项，均通过；旧版单项能力反证保留。三输入清理后留存并做 CRC，非原资源失败／全量；硬链接选项与错误分支边界见 [第三十四轮记录](TRACE-ZIP-SOURCE-RETENTION-20261031.md)。

第三十五轮为两份旧残缺轨迹的只读校验，没有运行仓库构建／浏览器／套件；临时分析器 48 项小自检通过，旧编码处理的合成失败保留。前缀 CRC／描述符通过不等于整 ZIP 完整，9 条已解析 console 无匹配不等于警告不存在，边界见 [第三十五轮记录](TRACE-LOCAL-PREFIX-OBSERVATION-20261031.md)。

第三十六轮首次正式包 63 次通过：projectImportComposition 八项、projectReplacementComposition 六项完整运行，drafts 筛六项、epub 仅加密导入，每引擎 21。随后仅补强已有匹配草稿的一项并复验三引擎 3 次，通过；产品未再改、最终构建通过，未重跑整组或全量。旧版单项真实替换反证与筛选准备错误分开保留，见 [第三十六轮记录](PROJECT-REPLACE-ASYNC-COMPOSITION-ACCEPTANCE.md)。

第三十七轮没有运行仓库构建／浏览器／套件；临时分析器六组合成校验与独立图片字段核对四组通过。只读取第 31 轮一个完整 ZIP 到同一个确定大快照，第二次读取专为逐值核对，原始／解码字节口径和未重验成员 CRC 的边界见 [第三十七轮记录](TRACE-SNAPSHOT-CONTENT-20261031.md)。

第三十八轮构建与正式包 54 次专项通过：sourceDisplayComposition 七项、sourceZoom 三项、sourceWrapping 四项、sourceWhitespace 三项完整运行，sourceSelection 仅选 emoji／redo／布局一项，每引擎 18。首次浏览器缺失的三次失败与补齐后旧版三项反证分别保留；没有重跑全量、大资源或真实输入法，范围见 [第三十八轮记录](SOURCE-DISPLAY-COMPOSITION-ACCEPTANCE.md)。

第三十九轮构建与正式包 39 次专项通过：sourceSaveComposition 新四项及 draftWriteFailure 三项完整运行，readingImmediateComposition 仅 save-button／save-shortcut 两项，drafts 仅四项保存／恢复／重试／存储不可用，每引擎 13。旧桌面单项真实延迟建档反证保留；受控时钟每阶段 800ms 与原生三表附件边界见 [第三十九轮记录](SOURCE-FIRST-SAVE-COMPOSITION-ACCEPTANCE.md)。未重跑全量、大资源或真实 IME。

第四十轮只运行 4 个合成组合和同一归档条目的 8 次离线回放，实际样本命令 55.311 秒（含校验）。四份临时 ZIP 的成员 CRC 和解码 SHA-256 通过；压缩和写出条件见 [第四十轮记录](TRACE-MERGE-REPLAY-20261106.md)。未运行构建、浏览器或完整套件。

第四十一轮只跑 traceZipProgress 单文件 9 项自检、构建及正式包 Chromium CRLF 小集成 1 项，均通过。旧版单项漏采反证、受控关闭延迟与真实 worker 的验证范围见 [第四十一轮记录](TRACE-ZIP-WRITER-CLOSE-20261106.md)。未跑资源场景或完整套件。

第四十二轮仅运行三引擎渲染警告工具自检各一项、独立 V8 9 个受控场景、构建及普通入口隔离。旧 Chromium 深层调用丢失反证与最终日志分别保留，详见 [第四十二轮记录](RENDER-WARNING-STACK-DEPTH-20261106.md)。未跑应用套件或自然场景调查。

第四十三轮仅运行同一归档条目的 20 次离线回放及合成启动验证。真实样本命令 77.464 秒（含校验和启动），固定压缩及丢弃出口；1／3／6 进程结果与历史时限边界见 [第四十三轮记录](TRACE-MERGE-CONCURRENCY-20261106.md)。未运行构建、浏览器或完整套件。

第四十四轮仅运行 10 项观察器自检、构建及正式包 Chromium 同一小用例的两次并发检查。首次筛选无匹配、旧版缺字段及最终结果分开保留，详见 [第四十四轮记录](TRACE-ZIP-TIMELINE-20261106.md)。未跑大资源或全量。

第四十五轮仅执行历史超时对应的 Chromium CSS、Firefox 混合资源及 WebKit 混合资源三项开发诊断。均通过（50.376 秒），原时限及断言保持，轨迹重叠和输入校验见 [第四十五轮记录](RESOURCE-TRACE-TIMELINE-20261106.md)。未跑其他资源、构建或完整套件。

第四十六轮仅跑观察器自检、独立流对照、构建及正式包 Chromium CRLF 小集成。自检首次 9 通过／1 超时，原时限仅复验该项通过，计时差异和采样边界见 [第四十六轮记录](TRACE-ZIP-WRITER-PRESSURE-20261106.md)。未跑大资源或全量。

第四十七轮仅执行 Firefox 和 WebKit 的同一 CSS 预算用例，各一次均通过（42.347 秒）。原断言和时限保持，待写字段、写出重叠和输入校验见 [第四十七轮记录](RESOURCE-TRACE-WRITER-PRESSURE-20261106.md)。未跑其他资源、构建或全量。

第四十八轮仅做三份保留输入的离线合并，单进程与同步六进程共 7 次完成，归档样本命令 32.049 秒（含准备）；结果和 7 份输出校验见 [第四十八轮记录](TRACE-MERGE-REAL-INPUT-REPLAY-20261106.md)。未跑构建、浏览器或测试套件。

第四十九轮构建与正式包 42 次专项通过。mobileViewComposition 三项、sourceDisplayComposition 七项全跑，editor、splitLayout、fileSwitchComposition、searchSourceComposition 各筛一项，每引擎 14 项。旧版 Chromium 两项反证见 [第四十九轮记录](MOBILE-VIEW-COMPOSITION-ACCEPTANCE.md)。未跑全量、大资源或真实 IME。

第五十轮构建与正式包 21 次专项通过。bookIssueComposition 新两项、checks 三项和 changes 两项完整运行，每引擎 7 项。旧 Chromium 两个文件入口的视图状态反证见 [第五十轮记录](BOOK-ISSUE-COMPOSITION-ACCEPTANCE.md)。未跑全量、大资源或真实 IME。

第五十一轮构建及正式包 36 次专项通过。每引擎 filePickerComposition 三项、dialogComposition 本地草稿三项、projectReplacementComposition 直接文件两项、projectImportComposition 迟发文件读取两项、editor 与 epub 各一项。旧 Chromium 三种输入的请求反证见 [第五十一轮记录](FILE-PICKER-COMPOSITION-ACCEPTANCE.md)。未跑全量、大资源或真实 IME。

第五十二轮构建及正式包 30 次专项通过。三个引擎分别运行 `splitLayout.spec.ts` 七项与 `mobileViewComposition.spec.ts` 三项。首次启动失败和环境补齐后的旧版三项反证分别保留。用例采用受控组合事件，真实输入法待验收，见 [第五十二轮记录](SPLIT-LAYOUT-COMPOSITION-ACCEPTANCE.md)。

第五十三轮构建及正式包 30 次专项通过，三个引擎各运行 `sourceHistory.spec.ts` 十项。准备阶段断言失败、修正断言后的旧版复现与最终回归分开记录。真实系统输入法仍待验收，见 [第五十三轮记录](SOURCE-HISTORY-COMPOSITION-ACCEPTANCE.md)。

第五十四轮构建及正式包 30 次专项通过，三个引擎各运行 `readingSourceComposition.spec.ts` 七项和 `readingSelectionComposition.spec.ts` 三项。旧版提前开启文字框的反证和焦点快照已保留。真实系统输入法仍待验收，见 [第五十四轮记录](READING-EDIT-OPENING-COMPOSITION-ACCEPTANCE.md)。

第五十五轮构建及正式包 33 次专项通过，三个引擎各运行 `readingSelectionComposition.spec.ts` 四项和 `readingSourceComposition.spec.ts` 七项。旧版首次回放、原始消息复现及修复后检查分别保留。真实系统输入法仍待验收，见 [第五十五轮记录](READING-RESELECT-COMPOSITION-ACCEPTANCE.md)。

第五十六轮验证预览的 `xml:id` 锚点。构建、39 项相关单元及正式包三引擎 48 次专项通过，三个引擎各运行章节导航三项、EPUB 九项、预览渲染三项和锚点位置保留一项。旧版在打开目标章节后滚动仍为 `0`，见 [第五十六轮记录](PREVIEW-XML-ID-ACCEPTANCE.md)。

第五十七轮构建通过，三引擎搜索专项 44 通过、1 项 Firefox 下载超时。新增光标回归在三个引擎均通过。原专项与单独旧版和修复版的下载对照分开保留，见 [第五十七轮记录](SEARCH-PREVIEW-CARET-ACCEPTANCE.md)。

第五十八轮在源码组合输入的搜索回归中等待撤销后的搜索结果恢复，再点击源码备份。构建、三引擎默认 12 次和 Firefox 探针 4 次通过。探针开启命令、受控鼠标时序及历史超时边界见 [第五十八轮记录](SOURCE-BACKUP-FIREFOX-DIAGNOSTICS.md)。

第五十九轮构建及正式包三引擎 48 次专项通过。三个引擎各运行搜索列表和面板三项、源码组合时的搜索四项、搜索导航九项。旧 Firefox 两个阶段和受控鼠标下载验证见 [第五十九轮记录](SEARCH-PANEL-LAYOUT-ACCEPTANCE.md)。

第六十轮对两类资源用例进行一次同批三引擎开发诊断，实际 6 workers、零重试，6 例通过。最终轨迹和保留输入另做校验，历史完整诊断仍按原结果记录，见 [第六十轮记录](RESOURCE-TRACE-SIX-WORKERS-20261109.md)。

第六十一轮复查 14 个 Firefox 渲染警告历史候选，均通过且 15 个页面编号与诊断就绪记录一一匹配。三引擎受控归属、关闭选项与正式包构建分别通过，历史自然警告仍待定位，见 [第六十一轮记录](RENDER-WARNING-TEST-CORRELATION-20261109.md)。

第六十二轮用测试组件触发 React 开发版警告，三引擎均保留原控制台输出、触发堆栈和测试归属。默认诊断同批 6 项通过，构建也通过。复跑命令和自然警告的验收边界见 [第六十二轮记录](RENDER-WARNING-REACT-TRIGGER-20261109.md)。

第六十三轮验证 `<main>` 正文与跨章锚点。旧版 Chromium 在预览同步后找不到容器。构建、44 项相关单元及正式包三引擎 63 次定向检查通过，样本的 EPUBCheck 结果和人工边界见 [第六十三轮记录](PREVIEW-MAIN-ACCEPTANCE.md)。

第六十四轮验证章首锚点及预览重建时的位置保留。旧版和省略跳转确认的 Chromium 对照分别复现跳转错误和重建回跳。构建、48 项相关单元及正式包三引擎 72 次定向检查通过，见 [第六十四轮记录](PREVIEW-CHAPTER-START-ACCEPTANCE.md)。

第六十五轮验证书内链接的 Tab、焦点描边和 Enter 跳转。旧版 Chromium 复现链接角色缺失，修复后构建、45 项相关单元及正式包三引擎 57 次定向检查通过，见 [第六十五轮记录](PREVIEW-LINK-KEYBOARD-ACCEPTANCE.md)。

第六十六轮分别验证 `#`、`two.xhtml#` 和普通 `two.xhtml` 链接。构建、57 项相关单元及正式包三引擎 72 次定向检查通过，旧版 Chromium 的偏移和对照见 [第六十六轮记录](PREVIEW-EMPTY-FRAGMENT-ACCEPTANCE.md)。

第六十七轮验证 XHTML 脚注的显示、点击进入、按 Enter 返回及源码备份。构建、46 项相关单元及正式包三引擎 66 次定向检查通过，旧版对照和 EPUBCheck 样本见 [第六十七轮记录](PREVIEW-FOOTNOTE-ACCEPTANCE.md)。

第六十八轮验证有序列表的起始编号、倒序、单项改号和字母标记。构建、46 项相关单元及正式包三引擎 63 次定向检查通过，三引擎截图和源码备份核对见 [第六十八轮记录](PREVIEW-ORDERED-LISTS-ACCEPTANCE.md)。

第六十九轮验证 EPUB 和独立 XHTML 的文字方向。构建、46 项相关单元通过，浏览器首批 38 项通过、4 项超时，保持唤醒后复验 4 项通过。见 [第六十九轮记录](PREVIEW-TEXT-DIRECTION-ACCEPTANCE.md)。

第七十轮验证 EPUB 和独立 XHTML 中的 `<bdi>`、`<bdo>`、完整混排文字及源码备份。构建、46 项相关单元及正式包三引擎 45 项定向检查通过。见 [第七十轮记录](PREVIEW-BIDI-INLINE-ACCEPTANCE.md)。

第七十一轮用 EPUB 样本验证注音正文、拼音显示、备用括号及源码备份。构建、46 项相关单元及正式包三引擎 48 项定向检查通过。见 [第七十一轮记录](PREVIEW-RUBY-ACCEPTANCE.md)。

第七十二轮验证带逐字注音的正文与注音查询、摘要及跨章定位。构建、36 项相关单元及正式包三引擎 42 项定向检查通过。见 [第七十二轮记录](SEARCH-RUBY-ACCEPTANCE.md)。

下列命令均在仓库根目录运行。先确认所验证的执行代码和范围。第十二轮监测与 120 次专项通过，但全量轨迹诊断 959 通过／7 超时、自然警告仍待定位，见 [第十二轮记录](RENDER-WARNING-DIAGNOSTICS-20261029.md)。第十一轮补齐浏览器后完整开发三引擎 966 次自动断言通过，日志仍有待定位的渲染警告，见 [第十一轮记录](DEVELOPMENT-ACCEPTANCE-20261028.md)。第九轮完整单元 454 项、完整生产三引擎 966 次通过；第十轮 35 项 Python 自测及九类固定输出的独立复验通过，范围见 [第十轮记录](EXPORT-VERIFICATION-20261028.md)，历史失败仍保留，结果见 [项目进展](PROJECT-STATUS.md)；执行命令本身不代表通过。完整、专项、开发、生产、顺序诊断和人工验收分别记录，不叠加为覆盖数量。

## 常用命令

```bash
npm run build
npm test
npx playwright install chromium
npm run test:e2e
npx playwright install firefox
npm run test:e2e:firefox
npx playwright install webkit
npm run test:e2e:webkit
# 同时运行已配置的 Chromium、Firefox 与 WebKit
npm run check:browsers
npm run test:e2e:all
# 先构建，再独立启动生产预览，完整运行三引擎（默认 6 workers，无自动重试）
npm run test:e2e:production
# 也可仅验证关键文件，或追加 --project=chromium
npm run test:e2e:production -- tests/browser/previewBridge.spec.ts tests/browser/readingPosition.spec.ts
# 查看最近一次未覆盖 reporter 的生产 HTML 报告
npx playwright show-report playwright-report-production
npm run check:epub -- public/demo.epub
```

浏览器测试需要 Playwright 对应的浏览器；Linux 还需相应系统运行库。浏览器缓存与安装用户有关；换用户首次运行时可能需再次执行安装命令。输入法测试目前是事件级自动化，真实中文输入法与触屏体验仍需实际设备验证。

运行三引擎套件前可执行 `npm run check:browsers`：它依次实际启动并关闭 Chromium、Firefox、WebKit，输出版本；任一启动或关闭失败时返回非零，并提示缺少运行文件时的安装命令。它不访问项目页面、不检查导出或保存，也不代替浏览器回归。该命令面向三引擎准备检查，单独运行 Chromium 套件不要求安装另外两个引擎。

默认 `test:e2e` 仍只运行 Chromium，Firefox 与 WebKit 各有独立命令，`test:e2e:all` 运行三个引擎。WebKit 回归有助于发现 Safari 相关差异，但 Playwright WebKit 不等同于真实 Safari；窄屏测试仅验证布局与交互，不代替真实 Android/iPhone/iPad 验证。

`test:e2e:production` 使用 [playwright.production.config.ts](../playwright.production.config.ts)，继承开发套件和三个浏览器项目，但只启动 `127.0.0.1:4173` 的生产预览；每次先重新构建，不复用已有服务，端口被占用会失败，请自行关闭占用服务，不要让测试误连开发包。生产结果写入 `test-results-production/`、HTML 报告写入 `playwright-report-production/`，均被 Git 忽略，开发测试不会清掉这些目录；下一次生产测试会更新它们。覆盖 `--reporter` 时以指定 reporter 为准，可能不生成 HTML。生产/开发大套件应分开运行，避免并发负载干扰；不同端口也属于不同草稿源站，草稿不会自动共享。生产验证尤其用于检查编译后自包含消息桥的 `toString()` 注入，不能只靠开发包通过。

示例 PNG 有独立的 PNG 块 CRC 和 zlib 解压校验，不能依赖某个浏览器容忍损坏图片。输入法自动化用显式的组合事件与中间输入验证提交锁定；不以 `fill()` 代替未结束的组合输入，因为不同引擎可能自动产生 `compositionend`。

EPUBCheck 集成需要 Java 与 EPUBCheck 5.4.0。`check:epub` 使用 PATH 中的 Java 与默认的 `~/.local/opt/epubcheck-5.4.0/epubcheck.jar`；也可通过 `JAVA_HOME` / `EPUBCHECK_JAR` 指定安装路径。Vitest 在找到该 JAR 时还会检查未修改和修改后的导出样本；没有安装时集成测试跳过。2026-10-27 本机已安装并实际核对 Java 21 / EPUBCheck 5.4.0，当时第四轮后的完整单元 453 项通过、零跳过；后续第五轮完整单元未通过，早批 3 项跳过的历史记录亦保留，见 [Mac 检查记录](MAC-REGRESSION-20261027.md)。

示例导出经过 EPUBCheck 验证；任意实际书籍仍需独立校验和阅读器检查。本地 CLI 校验不会上传书籍，网页内也没有新增后端服务。

源码位置方案：`saxes` 检查 XML/命名空间，`@lezer/xml` 提供 UTF-16 源码范围，并逐节点核对两种解析结果。具体规则见 [DESIGN.md](../DESIGN.md)。

## 外部 EPUB 与独立工具

- 可选外部书籍验收：指定本机文件及源码查询运行 `npm run test:e2e:external`，独立三引擎生产服务，比对原书/未修改导出/单处源码替换导出的资源字节和 EPUBCheck，并重新导入。默认拒绝原书已有错误；样本/导出/trace 不入仓库。用法、公开样本结果及限制见 [外部 EPUB 验收](EXTERNAL-EPUB-ACCEPTANCE.md)。

- 可选 `EPUB_ACCEPTANCE_WORKFLOW=1` 增加全书源码搜索跨文件往返、真实草稿保存/刷新恢复，再从恢复后的书籍导出；可用 `EPUB_ACCEPTANCE_SEARCH_QUERY` 单独指定至少匹配两个文件的查询。汇总记录阶段耗时，不扩大产品预算，不等于极限性能或长期存储合格。

- EPUBCheck 结果须绑定检查器版本：5.4.0 存在已确认的导航 ARIA 误报回归，本机默认仍保持该版本和严格拒绝策略，不自动过滤错误或切换版本。可通过 `EPUBCHECK_JAR` 明确指定另一版本作交叉核对；工具通过不等于完整显示或独立阅读器验收完成。

Python 独立校验工具先运行自测，再对同一轮新导出执行字节与 EPUBCheck 检查：

```bash
python3 -m unittest discover -s tests -p '*_test.py'
python3 scripts/verify-source-display.py /path/to/this-run --scenario=path-copy --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
python3 scripts/verify-zip-total.py /path/to/this-run --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
```

上面两条验证命令分别要求目录中有对应场景的完整输出，不能直接对缺少场景的任意目录运行。`verify-source-display.py` 支持 `folds`、`selection`、`line-selection`、`bom`、`zip-names`、`path-display`、`path-copy`、`body-batch` 八类固定合成场景；加上累计 ZIP 工具共九类，不是通用的全目录 EPUB 校验器。逐类执行，不与大型浏览器／单元套件并行。

两个工具都可用 `--engine=chromium`、`--engine=firefox` 或 `--engine=webkit` 从混合目录中只检查所选引擎，按测试目录末尾的完整引擎名称匹配。BOM 的独立 XHTML／备份也使用相同筛选。所选引擎缺文件、重复或内容损坏仍拒绝；其余引擎不属于这次单引擎结论。省略参数时继续严格要求三个引擎，不能用单引擎通过代替完整范围。

未提供实际 JAR 时，字节检查不代表 EPUBCheck 通过；mock 自测也不代表 Java 实际执行通过。工具严格核对新报告、版本、输入文件身份与诊断，不用旧报告顶替。

## 输出与证据记录

- 开发、生产、外部验收输出分属 `test-results/`、`test-results-production/`、`test-results-external/`；重复检查使用新的 `--output` 子目录，保留旧失败与 trace。
- 记录执行提交、命令、引擎、并行度、重试数、通过／失败／跳过／中断数量，以及是否覆盖完整套件。顺序诊断不替代默认六并发生产验收。
- 原书、导出、trace、日志和本机草稿不入 Git。长期归档须另外复制并核对清单；GitHub 上有源码不等于测试证据已归档。
- 本机证据副本可放在已忽略的 `local-evidence/`，与会被测试清理的输出目录分开。归档需保留原通过／失败状态，核对源文件复制前后与副本的大小、SHA-256，再独立读回复核副本；清单自身散列另记。此为同盘本机留存，不等于异地备份或永久保存承诺。
- EPUB.js 独立引擎检查与完整桌面阅读器人工操作分别记录，见 [独立阅读器边界](INDEPENDENT-READER-ACCEPTANCE.md)。真实 IME、Safari、剪贴板权限、存储配额与长期使用按 [人工清单](../tests/MANUAL-EPUB.md) 验证。

## 渲染警告取证

编辑、阅读位置与书籍信息测试共用 `tests/browser/renderWarnings.ts`，导航前注册监听，警告附加用例诊断并使测试失败。Firefox 堆栈可能不含错误消息，标记必须单独输出。受控警告只验证监测，不是自然问题复现。

普通回归继续使用 `retain-on-failure`。全量 `trace: on` 的结果须标明诊断配置；第十二轮存在 7 次超时及残缺 ZIP，不能宣称轨迹完整。扫描只统计真实 console 事件，不从脚本文本匹配；缺少附件映射或文件损坏应明确 incomplete。终端日志与页面／轨迹记录的差异继续保留，不单凭秒级时间归因。

第十四轮只读分析将上述七次失败收窄到最终轨迹打包／合并的独立 30 秒时限；test.slow 的 90 秒用例时限仍生效，两者不可混写。合并为何未完成尚未确定，原完整诊断仍失败；证据与框架身份边界见 [阶段分析](PREVIEW-ZOOM-READINESS-ACCEPTANCE.md)。没有因此延长时限、缩小资源或更改默认轨迹配置。
