# 复制当前实际书内路径（已自动验收并Private交付，开发暂停）

## 当前完整结果（2026-10-06）

执行基线 **5ec31a5273deab4fb4c75349e55faca5dd2ee3bf**，版本0.3.0；未在验收期间改变产品/自动测试/依赖/schema或安全预算。

| 范围 | 实际首轮结果 |
| --- | --- |
| 完整单元/集成 | 49文件/451项通过（56.26秒），无skipped/失败 |
| 生产构建 | TypeScript与Vite通过，正式生产前另新构建 |
| 完整Python自测 | 32项通过（3.257秒），不以mock当真实Java |
| 完整开发Chromium | 287项通过（4.0分钟） |
| 完整生产三引擎 | 861项通过（11.4分钟），6 workers/fullyParallel/零重试/4173独立不复用，原全部断言保持 |
| 本轮新输出独立工具 | 9类120完整EPUB（60导出+60完整原输入）全bytes与显式实际5.4.0新报告/四类全零/身份一致通过，15XHTML全bytes另通过 |
| 完整归档 | 开发115文件625,779,840bytes；生产463文件1,878,194,545bytes，逐文件SHA-256/bytes前后与二次复核 |

验收记录 **cb4fa05e8669aa263c54059194e04536c58cd8db**已实际署名原生Git快进推送到Private仓库，发布后独立核对原生远端完整SHA、REST Private/visibility与远端author/committer均`yingcheng tong <tyc1211@qq.com>`全部成功。按用户要求**本功能已交付，开发已暂停，不启动下一功能**；此确认仅4份事实文档，不改已执行产品/自动测试，随后推送并实际核对最新远端。受控API不等于真实系统剪贴板/权限或IME/Mac验收，全部旧失败及未验收限制保留；没有实际限额记录。下方各时点记录为历史，不把旧“待通知”当当前结果，也不将专项27/102与完整全套重复累计。

## 候选边界与历史记录

日期：2026-10-06，隔离`work/book-path-copy`原基于89eee43，本地WIP2a3dc89及文档31b274f保留。已安全同步真实Private交付 **0cdc32e8ab9d225b79088dde95abdbed999e9cc4**（执行基线cd90720、验收7893335，完整442/278/834/构建与31Python、新108完整EPUB/15XHTML工具及归档通过），本地合并c1e54a6保持全部复制执行文件逐blob不变、main不动、不推送WIP。下方保留各旧时点结果/失败，不能借主线数当本复制版本通过。

PC侧栏增加明确“复制实际路径”按钮，仅书内当前已声明spine/manifest路径可用；普通与特殊路径均写入原字符，保留FEFF/方向字符/组合形式/空格，不复制可视转义、不trim/NFC/URI编码、不是书内链接或本机绝对文件路径。只从元数据取得实际键，不读源/原ZIP/剪贴板，不发源码事务/父回调，不改光标、历史、查询、草稿或导出。过滤隐藏当前文件时仍可复制；独立XHTML无BookFileList、不出现按钮，无新快捷键。

仅显式click调用一次navigator.clipboard.writeText，不自动复制、申请权限或使用execCommand/隐藏textarea改变选区。缺API/权限拒绝/同步异常明确失败，不把未回应当成功，不自动重试；同一次挂起请求拒绝重复click。浏览器底层写入不可取消，切章/项目/忙碌或模态/两侧与筛选组合输入变化只取消旧反馈、晚结果不发布到新上下文；不得声称能撤销已授权的底层剪贴板写入。待回复仅暂停复制按钮、其他编辑/切章不因复制暂停。

“已复制”仅确认该显式write API已履行，不读取/锁定系统剪贴板，不保证以后仍含当前路径：此前跨上下文未完成的底层写入或其他程序都可能再覆盖，旧反馈退休不等于底层操作取消。复制所得文本仍是不可信书内文件名，不当作可执行命令、操作系统路径或URI；粘回路径筛选仍遵守原trim语义（例如开头FEFF不会让查询变成精确身份匹配），不提供新的查询别名/自动打开。真实系统/权限与这一底层次序未由受控API浏览器测试验收。

本候选**21核心首轮通过**（8复制核心/SSR+13路径显示，1.33秒）及构建首轮通过；已有SSR暂停断言明确新增第6按钮保护，未减少原条件。新增9浏览器与固定`path-copy`验证器场景：raw FEFF/方向spine/非spine/完整source与history/过滤/选区、同步抛错/拒绝/缺API、挂起重复与ABA/同路径新项目晚结果、独立XHTML无动作、组合/模态/忙碌失败与三表原ZIP SHA-256/草稿恢复/导出完整bytes，尚未运行。新的验证器自测与包含9浏览器的最终构建尚未执行；主线生产仍运行中，不启动另一套浏览器或大型Java。

使用受控write API不当作真实系统剪贴板/权限或Mac验收；fixture复用zip-names/path-display的完整11条目合成书，计划6导出+6原输入不能算12导出/新增真实书籍。13文件组别fixture仍仅浏览器/UI与基础检查，不称Java/外部规范通过。复验用`npm run test:e2e:production -- tests/browser/bookPathCopy.spec.ts --reporter=dot --output=/path/to/new-output`，随后`python3 scripts/verify-source-display.py /path/to/new-output --scenario=path-copy --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"`，每次新构建/独立输出/原6 workers/fullyParallel/零重试，不借其他场景输出。完整验收/独立新输出/Java/集成/交付均待执行，不借main或预计数当通过，不上传证据/会话/秘密；实际遇限额才记续接点。

新增9浏览器后的首轮准备构建**失败**：测试`CopyWindow = Window & …`与实际`Window & typeof globalThis`不一致，6处TS2352；构建在TypeScript阶段退出、后续Python/浏览器未执行，不计通过。本机`book-path-copy-browser-preparation.log`保留；测试扩展类型改为周边既有的`typeof window & …`，不使用any、改产品或降低类型检查，修正版本待再次构建/自测。先前21核心/不含该浏览器文件的构建结果仅其当时范围，不冲销本失败。

类型修正后的构建与**32完整Python自测实际通过**（7.074秒），原失败另留，浏览器仍未运行。代码审查进一步沿用BookFileList的即时`composing` ref作为仅click时的`isPaused`守卫：组合输入起始与程序click在同一任务、disabled尚未提交时也不能写剪贴板；render不调用该守卫/父回调。新增SSR事件专用守卫断言与同tick浏览器条件，最新22核心/构建待执行，不能借上一版21通过。

最终含即时守卫/9浏览器的组合版本**22核心/完整构建与32Python实际通过**（1.12秒/8.201秒），原类型失败保留、不与前21重叠累计。浏览器尚未启动，须先结束main生产/本轮独立Java工具与Private交付；本机临时生产配置独立5190、不复用/6 workers/fullyParallel/零重试与原项目/全部时限，配置和依赖链接不提交。先在本地WIP明确保存未验收候选，之后同步main最终文档并首次运行9×3生产专项，不提前叫验收或推送。

随后main生产实际823/2失败；完整failed证据与工具全部保留，隔离布局探针和默认渲染提示对照另进行中。复制候选源码/浏览器未改变、专项仍未运行，不把22核心/32Python当三引擎或真实系统通过。只补上述底层剪贴板不可取消/不保证以后仍含路径的文档边界，不提前合入或发布；须先完成主线产品候选与完整验收。

## 同步实际交付后首次验收

主线完整浏览器和大型Java已全部结束、原生Private交付与最新远端/Private/author和committer已实际复核后，本复制候选将依次完整核心/新构建/32Python，再首次9×3生产专项，独立新`book-path-copy-synced-first-production`/日志，原5190不复用/6 workers/fullyParallel/零重试/5秒与慢90秒和全部source/history/三表/完整导出/零异常断言不改。全部结果待实际通知，未执行/skipped/失败不算通过、无自动重试，不借原22专项或预计数。受控API仍不称真实系统剪贴板/权限/底层异步先后或IME/Mac通过；本轮新输出独立工具/归档、独立安全集成与下一完整主线及Private交付均未执行，原类型失败和全部历史失败继续保留，未遇实际限额。

该同步版本d98fb81实际**49文件/451完整单元、构建和32Python首轮通过**（54.92秒/3.223秒），**27三引擎生产专项首轮全部通过**（23.4秒），原6 workers/fullyParallel/零重试与全部条件不改，未计skipped/失败或与原22/主线442累计。本轮6新导出+6完整原输入独立全11条目bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一CSS补丁及显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致全部通过；27完整输出/报告/日志129,296bytes完整复制及逐文件SHA-256/bytes双重复核归档`book-path-copy-synced-targeted-final`，不算12导出/新增真实书籍。受控API不称真实系统/权限或IME/Mac通过，原类型失败保留。

继续原fileFilter/filePathVisibility/sourceHistory/sourceSelection/sourceLineSelection/previewRendering既有三引擎回归、新构建/新输出/原5190不复用/6 workers/fullyParallel/零重试，结果待实际通知；随后才独立安全集成、完整主线核心/开发/生产/本轮新工具与Private交付，不能借本专项称完整通过。用户要求**当前“复制实际路径”完成验收和交付后暂停开发，不开启下一功能**；暂停意图记录于此，不提前把未完成步骤当完成，也不记尚未遇到的限额。

上述既有6文件回归实际**102三引擎首轮全部通过**（1.4分钟），原新构建/5190不复用/6 workers/fullyParallel/零重试/全部条件不改；47完整输出/日志139,104bytes逐文件SHA-256/bytes双重复核归档`book-path-copy-existing-regressions-final`。102与新27分别按各自范围，不算完整main/新增规范或与后续全套累计。将相对真实交付0cdc32e的精确11文件差异安全squash独立署名集成，不带WIP/合并历史/依赖链接/临时配置/证据；产品与回归执行blob保持d98fb81，完整main与本轮9类新工具/归档/Private仍待执行，结束后暂停，不开新功能。

## 独立主线集成与收尾

本地契约保存c2a7fff后，精确11文件差异独立署名集成为 **5ec31a5273deab4fb4c75349e55faca5dd2ee3bf**，唯一父提交0cdc32e；全部10执行文件逐blob与d98fb81相同，完整11文件与隔离候选tree相同，原main未提交进展SHA-256前后不变。全部WIP/合并历史保留但不带入main，临时配置/依赖链接/证据不提交；本机`book-path-copy-safe-integration.log`保留实际核对。完整核心/新构建/32Python已实际启动、结果待通知，完整开发/生产/9类本轮新工具/归档及Private仍待执行，专项不代替完整通过。完成当前功能后暂停，不启动下一功能，真实系统剪贴板/权限/IME/Mac等仍待实际验收。

5ec31a5实际**49文件/451完整单元、构建与32Python首轮全部通过**（56.26秒/3.257秒），无skipped/失败，不借候选22/451或历史主线442累计。完整开发Chromium已实际启动，原6 workers/fullyParallel/零重试及全部条件，独立新`book-path-copy-main-development-first`/日志，结果待通知；运行期间仅5份事实/说明/人工清单文档变化，产品/自动回归/依赖/schema/预算/0.3.0不动。完整生产/9类本轮新工具/归档/Private仍待执行，受控API不代替真实系统/权限或IME/Mac验收。

主线完整开发Chromium实际**287项首轮全部通过**（4.0分钟），原6 workers/fullyParallel/零重试/全部条件不改、无skipped/失败；115完整输出/核心及开发日志**625,779,840bytes**逐文件SHA-256/bytes前后与二次复核归档`book-path-copy-main-development-final`，不与27/102专项重复累计或借历史Java当本开发输出通过。只读原生Git/REST本轮再次确认Private/远端0cdc32e，不是新发布。正式完整生产已实际新构建/4173独立不复用/原6 workers/fullyParallel/零重试/5秒与90秒/2px/全部source/history/三表/导出和零异常条件启动，独立新`book-path-copy-main-production-first`/日志，结果待通知；之后仅9类本轮新工具/完整归档/署名Private交付，完成后暂停，不启动下一功能。

正式完整生产实际**861三引擎首轮全部通过**（11.4分钟），原新构建/4173独立不复用/6 workers/fullyParallel/零重试/5秒与90秒/2px及全部source/history/三表/完整导出/零异常条件保持，无skipped/失败；主线451完整单元/287完整开发/861完整生产及构建、32Python分别完整通过，不与27/102专项或上轮834累计，原类型/生产/诊断失败继续保留。全套浏览器结束后已实际启动path-copy与原八类本轮新输出独立bytes/显式实际5.4.0及15XHTML检查，独立新`book-path-copy-main-tools-first.log`，结果待通知；计划120完整EPUB（60导出+60完整原输入）不计成已通过，完整生产归档/署名Private交付仍待完成，完成后暂停。

上述9类本轮新**120完整EPUB（60新导出+60完整原输入）**实际独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁与显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致全部通过，120报告再次逐项复核，另**15XHTML全bytes通过**；不借专项12/历史108或混同120导出/新增真实书籍，13文件方向/非spine组别仍仅UI与基础检查，不借小规范样本代替其他大ZIP/真实阅读器。**463完整输出/120报告/核心生产工具与安全集成及只读预检记录1,878,194,545bytes**完整复制及逐文件SHA-256/bytes前后与二次复核归档`book-path-copy-main-final/manifest.json`，passed状态保留；开发115文件另归档。只5份事实文档将指定署名提交/原生快进推送，再独立核对最新远端SHA、Private及author/committer；执行blob不动，WIP/探针/临时配置/依赖链接/证据/会话/秘密不上传，实际交付后暂停。

只5份文档署名验收 **cb4fa05e8669aa263c54059194e04536c58cd8db**已实际原生快进推送（0cdc32e→cb4fa05），发布前后REST Private/visibility、发布后原生远端完整SHA和远端author/committer指定署名独立核对成功，工作区干净且main/origin一致；实际响应本机留`book-path-copy-main-private-publish.log`/`book-path-copy-main-private-delivery.json`。执行blob与5ec31a5不变，WIP/探针/临时配置/依赖链接/书籍/导出/trace/会话/秘密未上传，不关TLS验证/改凭据/强推或用API写对象发布。**本功能已交付，开发暂停**；只同步这一真实交付/暂停事实4份文档，推送后仍实际核对最新远端，不开始新功能/工具批次，不把文档算新验收或受控API算真实系统/权限，全部旧失败与待人工项保留，无实际限额。
