# 部分不可见文件路径提示（完整验收与Private交付通过）

日期：2026-10-05–06，独立`work/file-path-visibility`原基于ZIP名字身份`050021e`，现安全接入完整交付main`b10b54b`。main429完整单元/271完整开发/813完整生产/构建及30Python、七类96完整EPUB实际5.4.0和15XHTML全bytes通过，验收提交3abdbfc与发布记录b10b54b已原生Git推送/核对Private及署名。此路径组合版本尚未验收，旧13/28不能代替新测试，所有旧失败仍留。

ZIP名字真实区分通过后，开头U+FEFF在原侧栏标签中仍不可见。候选只改BookFileList显示：固定22个BMP格式/方向字符可视化为大写`\uXXXX`，带字符的完整路径加“特殊”标记；文件basename可视化，当前特殊路径另显示完整可视路径说明，即使筛选隐藏也保留当前说明。保留原title与点击传入的真实路径、筛选的raw匹配/trim规则、各组顺序/编号/暂停保护。

固定集合为U+00AD、U+061C、U+200B–200F、U+202A–202E、U+2060–2064、U+2066–2069、U+FEFF；包括部分有语言意义的字符，标出并不表示无效。普通中文/阿拉伯文/emoji/NFC与组合形式不规范化、不把源码U+FEFF当路径字符删除；不是全Unicode不可见/同形检测，其他空白/组合/变体选择符仍按原义显示。原title仍是raw名字、其他UI未统一改变，不能称全面防方向伪装。

只读派生值按spine/manifest元数据缓存，不读书籍正文/二进制、不改源/资源/预览/历史/草稿字段/URI引用/ZIP预算，无重命名/迁移/规范化、没有新快捷键。筛选仍按原路径，不将显示出的`\uFEFF`当查询别名；React普通文本呈现、无innerHTML。

**11核心及构建通过**（826ms整套），固定22集合/重复计数/目录与basename/普通Unicode与边界不乱标/不解码URI或显示串/原metadata不变、raw筛选不借可视别名；另构造完整13条目/10manifest/2spine的组别夹具，方向字符spine章/非spine旁注/藏在目录中的字符资源引用真实存在，基础检查零问题。早期10核心与后来11不累计为21，测试数据不称新增真实书籍或人工可辨识性验收。

再补2项SSR显示回归：原bytes getter和修改源码Map.get禁止访问，普通及特殊标签/目录提示/React markup转义/原title与metadata/无父回调/disabled控件/换普通文件不留旧note实际核对。首次test.tsx不符合现有`tests/**/*.test.ts`规则，两项未执行不计通过；不改全局配置，改为test.ts/createElement后**两文件13核心及最终构建通过**（源码读取保护加强后977ms整套），不是浏览器DOM/真实事件验收，重叠11/早期13不累计。

原先独立开发3 workers的计划未执行，实际首轮改用下方生产6 workers方案、并非降低并行后重跑。标准复验不依赖本机临时配置：`npm run test:e2e:production -- tests/browser/filePathVisibility.spec.ts --reporter=dot --output=/path/to/new-output`；独立检查用`python3 scripts/verify-source-display.py /path/to/new-output --scenario=path-display --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"`。默认无JAR只字节检查、不称Java通过，必须同一新目录、不得借旧同名输出。临时配置/依赖链接仅本机，不提交。

4浏览器已编写未执行，独立5189/3 workers/零重试/不复用，等待ZIP名字主线完整生产/最终工具/交付后才运行：普通/FEFF名字与raw筛选和完整原书导出；真实CSS补丁/旧schema1位置字段/恢复/完整唯一资源补丁；spine编号/非spine/资源及目录级标记；组合输入/模态/受控挂起与失败替换禁用/旧书redo。模拟不替代真实IME或自然读取异常，不改原时限/全部bytes/零异常条件。

标准库`path-display`场景复用11文件zip-names固定bytes但绑定自己的新输出名/三引擎目录；26/27历史不借作28，**28项Python自测通过**（16显示+12累计，7.543秒），要求原真实路径不变、可视反斜杠串若误进ZIP会拒绝。mock不是Java，13文件组别夹具没有导出/工具通过声明。

浏览器/完整回归/独立字节/实际Java待执行，不借已交付或主线预计数量称通过；真实IME/Mac/阅读器、长期存储/自然异常和其他Unicode名字可辨识性仍待验收。原书/输出/trace/会话只留本机，不上传；实际限额才记续接点。

主线生产期间只加强隔离草稿回归：同一readonly事务读origins/drafts/heads，核对完整原ZIP实际SHA-256/bytes/id、raw前缀路径/唯一CSS修改、既有schema1字段与摘要id/版本一致；恢复后原bytes身份与raw路径仍相同、不要求合法autosave版本绝对不变。保留原全部源码/history/完整导出/零异常/时限条件，没有产品或主线代码变化；新增断言及相应最终测试构建尚未执行，不能借之前13核心/28Python把浏览器当通过。

为安全续接先把10份现存改动/新文件完整复制、逐bytes和SHA-256核对保留本机`file-path-before-main-update`，再用独立本地WIP署名提交`ebc0424`保存（未推送/集成/当验收）。隔离合并main2a47415发生上述验证器两处冲突，仅保留双方新增path-display/body-batch profile和自测，其他文件自动合并；没有覆盖原代码/撤销WIP、降版或放宽主线失败条件。新的原body、调用cwd及新路径组合版本核心/构建/Python/4浏览器尚未执行，待main frame候选完整闭环后继续。

隔离合并完成为`6da99aa`，所有原profile的expected entries逐bytes静态核对一致，不当浏览器或实际Java验收。随后main集成frame身份/认证位置快照`c6987c5`，45文件/429完整核心及构建/30Python首轮通过，完整开发运行中；本隔离树又无冲突接入同一frame产品/回归，不改变本轮main产品、不运行路径浏览器干扰主线。这个新组合版本13路径核心/构建/Python及4浏览器仍待执行；本地WIP/合并提交不当已交付功能。

该次无冲突隔离合并为`0f9ecdb`。首批4路径浏览器尚未执行，将从最初计划的开发3 workers提升为新构建的生产6 workers/fullyParallel/零重试/独立5189不复用，保留原所有断言/5秒/真实三表/原ZIP身份/完整导出；临时配置`playwright-file-paths-production.config.ts`仅本机，不是降低并行或让一次失败后重跑碰通过。必须等main完整回归/工具结束后再运行，不借旧13/28或新main429作为本组合版本验收。

主线生产期间只加强隔离未运行回归：原筛选查询trim仍保留（开头FEFF查询视作空白，不修改真实文件身份），实际完整含内嵌200F/FEFF路径查询必须定位原spine/旁注且保留编号，显示反斜杠转义不得被当成查询别名。没有候选产品变化，新增条件与本组合版本构建/浏览器仍未执行，不借历史13计通过。

主线全套/最终工具/归档与Private交付全部结束后，隔离无冲突接入main发布记录b10b54b，保留本路径13核心/4浏览器与全部新增raw筛选/三表条件。即将按顺序执行本组合13核心、完整构建/全部Python，再启动新构建生产6 workers/fullyParallel/零重试/独立5189不复用的4×3浏览器，结果尚未收到不作通过。不改main产品、没有浏览器与大型Java重叠或减少并行；WIP/合并提交仍仅本地，验收后另以独立署名功能提交集成，不将未验收WIP历史推送main。

本组合版本实际**13核心/构建首轮通过**（943ms核心），**31完整Python自测通过**（5.500秒）；生产首轮**12次三引擎全部通过**（23.0秒），6 workers/fullyParallel/零重试/独立5189不复用，原5秒/所有源码/完整资源/三表/历史/零pageerror及update-listener/render-phase异常条件不改。实际raw方向/spine/非spine/资源目录查询保留身份和编号，显示转义无查询别名，实际CSS一处变化/原ZIP SHA-256/旧schema1保存恢复与暂停/失败替换redo执行；不称真实IME/Mac/自然异常验收。新输出独立bytes/实际显式5.4.0已启动，结果待通知；尚未集成或完整main通过，不将13+旧13/12专项与未来全套重叠累计。

本轮专项**6新导出+6完整原输入**独立全11条目bytes/PNG/CRC/完整DEFLATE EOF/OPF8manifest2spine/4处CRLF/唯一前缀名CSS补丁及实际显式5.4.0四类全零/新报告/绝对路径/filename/版本一致通过；不是12导出/新增真实书籍，与zip-names同合成数据复用不增加样本。13文件组别书仍仅基础检查/浏览器界面、没有另导出/Java。**30输出/报告/日志139,037bytes**已完整复制、逐文件SHA-256/bytes前后与二次复核留本机`file-path-display-targeted-final/manifest.json`，passed状态保留。

可进入main完整回归；仅将本次已验收10文件的精确tree差异基于已交付b10b54b建独立署名功能提交，原WIP/隔离合并历史继续保留、不强推或带入main。临时配置/node_modules/证据/会话不提交，版本仍0.3.0、依赖/数据库不改；完整单元/构建/开发/生产及最终本轮新输出工具/归档/Private交付尚待验收，专项与全套不累计、实际遇限额才记录。

独立署名功能提交`89eee43`安全快进main，精确tree与已验收候选一致、原README/状态修改保留，不含WIP历史或本机文件。新main**47文件/442完整单元、构建及31Python首轮通过**（93.75秒/5.691秒），无skipped/失败；完整开发Chromium原6 workers/fullyParallel/零重试已启动，独立新输出`file-path-display-main-development`，结果待通知。完整生产/最终本轮新输出独立工具/归档与Private交付仍待验收，不借专项或前批429/271/813称通过，版本仍0.3.0。

随后实际**275项完整开发Chromium首轮通过**（5.8分钟），无skipped/失败，原6 workers/fullyParallel/零重试与全部条件不改；111输出/核心及开发日志625,767,060bytes完整复制及逐文件SHA-256/bytes双重复核留本机`file-path-display-main-development-final/manifest.json`，passed状态保留。完整生产重新构建后按原6 workers/fullyParallel/零重试/4173不复用启动，独立新输出`file-path-display-main-production`；生产结果/最终新工具/归档/Private交付待验收，不与专项/旧基线重叠累计、不改写所有历史失败。

完整生产首轮实际**823通过/2失败**（15.4分钟），两失败均WebKit：`chapterLimits.spec.ts:106`合法等长编辑后原5秒预览仍旧文字，`:138`独立XHTML百万章初始5秒未找到目标；不称825通过/交付、没有自动重试/降并行/延长时限/减少正文资源。329完整输出/2trace/日志1,887,811,032bytes完整复制并逐文件SHA-256/bytes双重复核归档`file-path-display-main-production-first-failure`，failed状态不改；本轮八类新输出独立bytes/实际显式5.4.0另运行中，即使通过也不能冲销这两浏览器失败。Private远端仍b10b54b/前批429/271/813，下一项复制路径WIP继续隔离；接着只读分析实际trace、必要时隔离探针定位，不直接重跑碰通过或声称路径显示/所有自然异常根因已解释。

本轮八类**108完整EPUB（54新导出+54完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新JSON/绝对路径/filename/版本一致全部通过；另15XHTML全bytes，不能借小合成规范通过代替两个失败百万章或其他大ZIP。439完整输出/报告/2trace/日志/只读metadata 1,888,741,404bytes完整复制及逐文件SHA-256/bytes双重复核留`file-path-display-main-first-with-tools/manifest.json`，**failed**状态保留，不算108导出/新增真实书籍、不与专项12累计，仍未Private交付。

原trace只读解引用显示after新frame分别在5秒失败回复后约329.233ms/715.810ms才含新/原目标，源码footer保持100万/v1或v0；两after均2004个locatable节点、未data-preview-ready且父frame hidden/busy。不将节点数当完整正文bytes、永久丢失或所有自然根因，trace未记录srcdoc属性也不能当空文档。main与原测试完全不改，在新隔离`work/preview-webkit-limit-diagnostic`准备默认关闭的数值阶段探针，分别观察源parse/build、位置快照/文档prepare、head/template接入/首layout/load/init；尚未运行/计诊断通过或修复，不缩减正文、资源、安全预算、5秒/90秒和6 workers。

随后探针/直接body和低优先body对照完整留证但不合入，最终 [低优先根元素提示](PREVIEW-RENDERING-ACCEPTANCE.md)的精确tree只3文件独立署名`cd90720`安全集成main，不带WIP/probe历史、不改本路径功能。根版442完整单元/171三引擎专项/构建及31Python和54完整EPUB独立bytes/实际显式5.4.0通过、213输出/报告/日志双重复核归档，但新main完整核心/开发刚启动，完整生产/八类本轮新工具/Private仍待实际执行。全部原失败不改写，不将171专项算完整834或54代替完整108，不称默认字距/连字或所有自然根因/真实IME、字体/阅读器、Mac和低配性能完全相同或合格。

接着新main cd90720实际**442完整单元/278完整开发/构建与31Python首轮通过**，111完整输出/核心和开发日志625,767,071bytes双重复核归档；完整生产重新构建/4173独立不复用/原6 workers/fullyParallel/零重试已实际启动、待通知。全八类本轮新工具/最终归档与Private仍未执行，原823/2 failed输出/trace不改写，专项数不累计为完整834，完整交付仍待验收。

随后正式生产实际**834完整三引擎首轮全部通过**（11.3分钟），原新构建/4173不复用/6 workers/fullyParallel/零重试/5秒与90秒/2px和全部bytes/历史/零异常条件不改，无skipped/失败；本轮完整442/278/834与构建和31Python通过，不与专项或前批累计。八类本轮新输出独立工具/显式实际5.4.0与15XHTML另已启动、待通知，最终归档和Private未完成；原823/2、CSSOM162/9、诊断5/1及更早失败证据保留，不称所有自然根因/真实IME、字体/阅读器、Mac和低配性能合格。

本轮全八类新**108完整EPUB（54导出+54完整原输入）**独立全bytes及显式实际5.4.0四类全零/新JSON/实际绝对路径/filename/版本一致全部通过，15XHTML全bytes另通过，不借旧报告或算新增真实书籍/108导出。438完整生产输出/报告/核心及生产工具日志/原网络失败及只读预检记录1,878,064,905bytes完整复制与逐文件SHA-256/bytes双重复核归档`preview-root-rendering-main-final`，111开发625,767,071bytes另归档。完整442/278/834/构建与31Python和工具通过，6份文档接着署名提交/原生Private推送、实际复核后才记交付成功；原失败、专项不重复累计及人工限制保持。

验收提交 **7893335e4060f99b22e64d9600d52de8ea8980a0已实际原生Git推送**，发布后原生远端完整SHA/REST Private/远端author和committer指定署名全部独立核对成功，响应留本机log/JSON。不上传任何WIP/probe/复制候选/临时配置/依赖链接/真实书籍/导出/trace/会话或凭据，原GraphQL TLS失败及全部旧验收失败保留；本发布事实只更新文档并再次推送/复核，不能借真实Private交付称所有Unicode/阅读器/字体/IME/Mac/低配或长期存储已验收。
