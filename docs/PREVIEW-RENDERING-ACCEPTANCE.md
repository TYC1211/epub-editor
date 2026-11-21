# 默认预览的低优先级渲染提示（完整验收与Private交付通过）

日期：2026-10-06，`work/preview-default-rendering-root`保留本地1149249继承自main事实记录334c5e9，尚未验收；真实Private交付仍b10b54b/429单元/271开发/813生产。路径提示89eee43的442单元/275开发/构建、31Python与八类108完整EPUB实际5.4.0/15XHTML通过，但完整生产823过2败（WebKit百万章编辑/初始预览5秒），失败/trace/439完整输出归档，不称交付或重跑覆盖。

## 证据与边界

只读原trace显示目标在断言结束后约329.233ms/715.810ms才出现，源码计数100万/v1或v0，不将2004个节点计数当完整正文bytes。隔离默认关闭的数值探针基于89eee43，29核心/构建通过，5194/6 workers/WebKit/fullyParallel/零重试6诊断实际5过1败（21.0秒）：失败parse171ms/build86ms/document40ms/接入3ms，而原首完整layout4440ms，init11ms、editor.measure最大25ms。11输出/trace/日志1,361,071bytes已双重复核归档，失败不改写。

直接默认body的`text-rendering: optimizeSpeed`对照29核心/构建及6诊断通过（18.7秒），首完整大章layout1804–3265ms，相对原2586–4440ms有改善但重叠；9输出/日志/数字对照76,810bytes双重复核归档。不是纯CPU/所有自然根因或一次六通过即main完整通过，直接body对照未采用为最终实现。该提示可改变默认可选字距/连字，不承诺原默认像素排版完全相同、所有阅读器兼容或所有书/低配都在5秒内。

## 候选契约

只在已安全派生预览的内置CSS新增最低作者级cascade layer `epub-preview-rendering` 的`:where(html) { text-rendering: optimizeSpeed; }`，从根自然继承而不在body或后代强制指定。原字体/大小/颜色/换行/正文/表格/资源完整，仍一次正文接回原body、首完整native layout和原load/init。低优先级而不是直接body/inline/!important强制，使书内universal/普通规则、后续layer、inline/!important显式渲染设置可覆盖；包括html显式规则向body继承，未修改/过滤书内CSS或font/image数据。不改变源码/序列化/ZIP/路径/历史/草稿/依赖/数据库/版本或预算，不虚拟化、删减或延后省略内容/资源，也不移走原首布局以迁就断言。

新3浏览器覆盖fallback+完整样式body/混合文字/表格/PNG/安全桥与原source、书内universal/html/html-layer/body-layer/inline important的真实body与段落computed值和原CSS/source备份，以及独立XHTML原restricted styling/完整CRLF/选择/缩放/无历史。未另导出或做Java，不把这些UI夹具称规范通过；完整输出由原body-batch/各旧场景继续固定重建检查，不借旧输出。原源码/断言/5秒和慢90秒/2px/并行配置不变，临时配置/node_modules/探针/证据/会话不提交。

本候选无任何probe代码，新3浏览器/原桥安全/位置/frame/正文/重入/章和大ZIP边界三引擎专项、单元/构建、独立新输出/实际显式5.4.0/归档/集成和完整主线回归及Private交付尚待执行。复制路径仍本地WIP，未运行，不借预计数或专项与全套重叠累计；实际遇限额才记录续接点。

## 既有body对照与继承审查

无探针body低优先级首版47文件/442完整单元、构建及31Python通过（54.43秒/2.951秒）；171三引擎专项162通过/9失败（3.7分钟），均新CSSOM关键字大小写精确期待错误。176完整输出/9trace/日志1,772,977,257bytes双重复核归档`preview-default-rendering-first-production-failure`，failed状态及1149249精确本地WIP保留，不冲销main823/2。测试期望修正为精确canonical小写，不运行时fold或regex/增加时限；修正版body对照171尚待实际完成通知。

审查发现body上的specified fallback即使layer优先级低仍可能盖过来自html的继承值，因此不采用body对照为最终实现。本根元素候选只在上述基础更改默认选择器到html，补html普通/layer规则向body/段落继承的精确断言，保留全部既有条件。不增加对原html inline属性的预览支持，独立XHTML既有restricted styling不变；不保证所有CSS排版或默认字距/连字完全相同。根元素版本尚未执行测试/构建/浏览器，不能借body对照任何通过。

body对照的canonical修正版随后实际**171三引擎专项及构建全部通过**（3.6分钟），158完整输出/日志1,754,449,585bytes双重复核归档`preview-default-rendering-canonical-archive`，首版162/9 failed证据不改写。根候选将依次完整单元/新构建/31Python及相同171三引擎专项（独立5197、不复用/原6 workers/fullyParallel/零重试/5秒与90秒）首次执行，结果待通知，不与body对照或预期数重叠累计；低优先根继承/产品修复/完整主线/实际Java及Private交付均未叫通过。

## 根元素版实际结果

精确d952430无探针根元素版**47文件/442完整单元、构建与31Python首轮通过**（55.12秒/2.981秒），**171三引擎生产专项首轮全部通过**（3.5分钟），原5197不复用/6 workers/fullyParallel/零重试/5秒与90秒/2px/全文bytes/三表SHA-256/零异常条件不改。新增9次UI覆盖包括html普通/后续layer经body向段落继承、universal/body-layer/inline important、原资源及源/历史与独立XHTML；未另导出，不叫新规范或真实字体/阅读器验收。既有162项与本171、body对照171、核心442均按各自范围，不重叠累计；main823/2/首版162/9和诊断5/1历史仍保留。

本轮四类新输出（body-batch/path-display/zip-names/累计）独立全bytes与显式实际EPUBCheck 5.4.0已启动，54完整文件（计划27导出+27完整原输入）待通知，不能计尚未执行/待回应通过或借前批报告。工具/完整归档后才安全集成独立功能tree、不带入WIP/probe/临时配置/依赖链接/证据；完整main核心/开发/三引擎生产和本轮全八类新工具/实际Private交付仍待执行。

四类本轮新**54完整EPUB（27导出+27完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一源码补丁及显式实际5.4.0四类全零/新JSON/绝对路径/filename/版本一致实际全部通过；不算54导出或新增真实书籍，其他大ZIP及新UI夹具不借此规范通过。213完整输出/报告/日志1,754,871,598bytes完整复制、逐文件SHA-256/bytes前后及二次复核归档`preview-root-rendering-targeted-final/manifest.json`，passed状态保留，全部原失败仍另留。

据该专项精确产品/测试tree只安全集成3文件（preview.ts默认根提示、新3浏览器与本契约），不带入本地1149249/d952430/WIP/probe历史、临时配置/依赖链接/证据，不覆盖main原事实记录。集成后仍需完整核心/开发/生产和八类本轮新输出工具及实际Private交付；目前版本0.3.0、依赖/数据库/安全预算不变，不将专项171当完整834或用54代替本轮完整108，也不称真实IME/Mac/字体/阅读器或固定性能合格。

实际只3文件独立署名集成提交 **cd90720e1895386ccc5ce8ce1ec82c8c329dcf19**，父链仅main既有历史而不带WIP/probe；各文件tree与候选7fd7464一致、原main进展文件逐blob保持。完整新main单元/构建/Python后开发Chromium已按原6 workers/fullyParallel/零重试启动，结果待实际通知，后续完整生产/全八类新工具/归档及Private未执行。仅更新6份设计/进展/验收/人工文档，不改正在验收的产品/脚本/测试/配置，尚无完整交付或实际限额。

新main实际**47文件/442完整单元、构建与31Python首轮通过**（54.49秒/2.972秒），**278完整开发Chromium首轮通过**（4.0分钟），无skipped/失败，原并行/零重试/全部条件不改。111输出/核心及开发日志625,767,071bytes完整复制及逐文件SHA-256/bytes双重复核归档`preview-root-rendering-main-development-final`，passed状态保留、不与专项442/171或body对照累计。完整正式生产已重新构建/独立4173不复用/原6 workers/fullyParallel/零重试启动，独立新`preview-root-rendering-main-production`，结果待通知；最终八类本轮新工具/归档及Private未执行，不称完整834/交付或借旧报告。

正式生产实际**834完整三引擎首轮全部通过**（11.3分钟），每次新构建/独立4173不复用/原6 workers/fullyParallel/零重试/5秒与90秒/2px及全部完整正文/资源/历史/三表SHA-256/零异常条件不改，无skipped/失败。新完整main442/278/834/构建与31Python按各自范围通过，不与171专项、body对照或旧交付重叠累计，main原823/2与CSSOM162/9/诊断5/1等失败全部保留。八类本轮新输出独立bytes/实际显式5.4.0和15XHTML已另启动、待通知，最终全部归档/署名文档/原生Private推送与实际核对未完成，不借旧报告或称所有自然异常/真实字体/阅读器/IME/Mac与低配性能合格。

八类本轮新**108完整EPUB（54导出+54完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新JSON/绝对路径/filename/版本一致实际全部通过，另15XHTML全bytes；不借旧输出、不算108导出/新增真实书籍。438完整生产输出/报告/核心及生产工具日志/原网络失败和只读预检记录**1,878,064,905bytes**完整复制及逐文件SHA-256/bytes双重复核归档`preview-root-rendering-main-final/manifest.json`，passed状态保留，111完整开发625,767,071bytes另归档。完整442/278/834/构建/31Python和工具实际通过后，仅6份进展/设计/README/契约/人工文档署名提交并原生Private推送，发布后还要真实核对远端完整SHA、Private和author/committer，当前尚未叫新交付；原失败与人工待验收限制不改写。

实际验收记录 **7893335e4060f99b22e64d9600d52de8ea8980a0已原生Git推送**；发布后原生远端完整SHA、REST的Private和远端commit author/committer均`yingcheng tong <tyc1211@qq.com>`独立复核成功，本机发布log/JSON留证。原GraphQL TLS失败不改写，未关闭TLS校验/改认证/用API写对象发布，也没有上传任何WIP/probe/复制候选/临时配置/依赖链接/书籍/导出/证据/会话。发布确认只更新文档后还需再次实际推送与复核最新远端；全部旧失败/专项不累计与真实字体/阅读器/IME/Mac、低配/长期存储待验收保持。

## 复验

集成后用正式配置重新构建/4173独立不复用/原6 workers与零重试；定向文件不能当完整套件：

```bash
npm test
npm run test:e2e:production -- tests/browser/previewRendering.spec.ts tests/browser/chapterLimits.spec.ts tests/browser/previewBodyBatch.spec.ts --reporter=dot --output=/path/to/new-output
python3 scripts/verify-source-display.py /path/to/new-output --scenario=body-batch --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
# 完整三引擎与完整八类新输出检查另外运行，不与上面的定向数重叠累计
npm run test:e2e:production -- --reporter=dot --output=/path/to/new-complete-output
```

独立脚本只验证固定合成场景/完整原输入，不把没有产生的导出或其他夹具算通过。每次使用全新输出与新JSON，明确指定实际5.4.0，不用`-O`/`PYTHONOPTIMIZE`关闭断言、编辑报告/过滤诊断/降版；大型Java不与浏览器重叠。全部trace/原书/导出/报告与会话只存本机，归档包括全部输出、每个文件SHA-256/bytes及复制前后/二次复核，不推送这些产物。


2026-11-21 后续：[第一百零六轮](PREVIEW-ROOT-INLINE-STYLE-ACCEPTANCE.md)开始支持经安全清理的 EPUB 根 html 内联样式，阅读缩放仍接管根 zoom。以上记录保留当时的交付范围；独立 XHTML 的样式限制继续保留。
