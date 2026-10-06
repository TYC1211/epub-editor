# 预览文档与独立 frame 身份（完整验收通过）

日期：2026-10-05，基于`4ebfcbb`。main 423核心/265开发首轮通过；完整生产实际**792过3败**（11.1分钟），Firefox的64 MiB正向与24 MiB正向/负向各超过原90秒总时限。原百万章本轮通过不能冲销其他失败、完整验收仍阻塞。311完整输出/日志1,869,817,230bytes已逐文件SHA-256/bytes复核，`.last-run`仍failed、三trace不覆盖；开发106输出/核心日志625,751,261bytes另清单保留。

只读trace三个最后未完成API均为进入srcdoc frame的`html[data-preview-ready=true]`检查，原参数timeout=5000没有回复；前一父页面同步badge约301–361ms正常回复，其后一直等总时限。64 MiB例在undo后、24 MiB正向在首次阅读文字提交后、负向在拒绝包后的redo。不能据此归因为pako慢、所有压缩/Firefox自然异常已解释、正文丢失或永久不可用。

比较新完整派生文档是否应对应独立iframe与Window身份：旧prepare阶段仍隐藏且认证退休，不制造空srcdoc；发布新nonce文档时只换完整frame，保留父组件scroll/anchor/zoom/选择/导航状态和原桥load/init、CSP/opaque origin/全部安全预算，不增加权限或以DOM回源。只将iframe的React key绑定已准备文档channel，不依赖随机render key；单纯选择/缩放不重载。

两项新浏览器契约核对阅读编辑/undo/redo后旧frame确实退休但缩放/选择不重建、完整备份/历史/opaque origin不变；另保留原frame原生selection MessageEvent，换新nonce后回放原事件也不能跨frame身份选中。只回放原event、不构造已脱离WindowProxy，保持零pageerror/原5秒/6 workers/fullyParallel/零重试。

新6契约在旧产品`4ebfcbb`实际**1过5败**（10.0秒）：三引擎都仍复用同一DOM frame，Firefox/WebKit的旧原生事件改为新测试nonce后回放也选中旧h1；Chromium该身份回放1过。只有测试能在parent读取nonce并改录制event，不意味着书内代码有这个权限或原未改channel保护失效、任意编辑绕过/源码被重写。原日志/5trace保留`preview-frame-generation-first-contract`；新key候选将复验新6及原安全/位置/重入/百万章与三类大ZIP，共同保持原并行/时限/完整字节。实际结果待执行，不以新契约失败直接声明792/3自然超时根因已证实。

可选工具修复`2a47415`已安全快进main与本隔离树，只改变真实Java调用工作目录/严格报告身份，不改浏览器产品。30Python与本轮96完整文件实际5.4.0已通过、408文件/1,870,492,841bytes完整归档，工具仍不冲销浏览器失败。

新key候选23核心/构建通过，但完整三引擎专项实际**110过1败**（2.6分钟）：新6身份契约与三类原大ZIP流程通过，原Firefox段落位置保持`<2px`/5秒回归失败（2529.3999px偏差）。原afterEach实际诊断scroll=0/viewport363/height4127/ready=true，trace和原断言完整保留；不借110改称111通过/集成/超时根因全部解释。正在用临时child scroll/load/pagehide/init数字与parent现有消息计时观察最后位置迁移，未改调度/等待或断言，诊断probe绝不提交。候选尚未集成，修复与复验待执行。

数字位置诊断六并行Firefox**6过**（6.8秒），正常流在原frame发出2326/para-30锚点后新frame按锚点恢复为2529；未复现110/1、不拿诊断通过冲销失败。进一步受控只拦截旧frame的普通position report，真实frame保持2326后仍编辑完整源码；只-key候选三引擎实际**1过2败**（10.2秒），Firefox/WebKit分别偏差2529.3999/2528.375，精确重现丢位置条件。这证明换frame不能只依赖已到达parent的旧异步rAF报告，未宣称所有自然失败唯一根因。

候选新增一次显式认证位置快照：同一可信桥仅接受parent源/origin/旧nonce和≤128非空request，已初始化时即时capture当前真实scroll/anchor、未初始化明确返回null。parent先退休旧普通监听，只允许同组件/同输入这一次精确旧Window/origin/channel/request的只读metadata；不调用parent onScroll/选择/导航，不作为普通预览消息或源码编辑。响应/一次1秒上限后均撤销监听/定时器，再准备新完整文档；无响应只使用最后已认证metadata，不重试、不无限阻塞或承诺无响应仍精确保持像素。下一输入/组件退休立即取消请求，过期回复不能发布，DOMParser前监听仍退休，解析后再次核对active。

新6纯核心覆盖精确身份/请求/原scroll与anchor预算/普通消息拒绝、原桥未初始化null及即时真实capture；新增3浏览器分别保持被延迟报告的实际位置、取消被挂起旧输入回复、一次有界fallback及晚回复不能重发布。原`<2px`/5秒/全部历史和源码/6 workers/零重试不改；完整新15+原84+原21大ZIP三引擎专项已启动，核心/构建与实际结果待通知，不借先前23/110或预计数量作通过。

实际**29核心、构建及120项三引擎专项全部通过**（187ms/2.7分钟），原111的position失败条件与受控延迟报告也通过；不将29+旧23或120+旧110重叠累计，不冲销main792/3/所有自然根因。再补第6浏览器：旧快照被挂起时切章、回放原晚事件不得向下一章发布/泄漏scroll，改过章的唯一补丁/历史仍保留；重新构建后独立**三引擎3次通过**（6.2秒）。产品保持本120版本不变，这不是一次完整123混合专项或完整main通过。

浏览器全部结束后，这次body-batch6新导出+6原输入、累计9新导出+9完整原输入，共**30完整EPUB**独立全条目bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新报告/绝对路径/filename/版本一致通过。不是30导出/新真实书籍，累计下报负向不作Java输入，其他大ZIP输出仅有原浏览器内全bytes验收、不借旧规范结果。

110/1、数字位置6过、受控1/2的123文件/1,760,840,884bytes逐文件SHA-256/bytes复核清单`preview-frame-generation-position-first-manifest.json`，failed状态及全部trace保留；120通过/新30报告/日志与额外3切章输出共140文件/1,747,740,751bytes复制及两次全散列/bytes核对留本机`preview-frame-generation-accepted-with-tools/manifest.json`。临时probe/配置/node_modules/本机输出不提交，候选可进入main完整回归，尚未称交付或自然异常全解释。

复验用主线已提交配置，无需本机临时5194配置：

```bash
npm test -- tests/previewBridge.test.ts tests/previewBodyBatch.test.ts tests/previewFrameRendering.test.ts tests/previewPositionCapture.test.ts
npm run test:e2e:production -- tests/browser/previewFrameGeneration.spec.ts tests/browser/previewBodyBatch.spec.ts tests/browser/previewFrameNavigation.spec.ts tests/browser/previewParsingLifecycle.spec.ts tests/browser/readingPosition.spec.ts tests/browser/previewBridge.spec.ts tests/browser/chapterLimits.spec.ts tests/browser/zipArchiveLimits.spec.ts tests/browser/zipSizeLimits.spec.ts tests/browser/zipTotalLimits.spec.ts --reporter=dot
python3 scripts/verify-source-display.py test-results-production --scenario=body-batch --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
python3 scripts/verify-zip-total.py test-results-production --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
```

如果指定新的`--output`，独立工具必须指向同一新输出；没有JAR仅bytes检查，未运行方法不当通过。正式完整开发/生产/最终新输出工具尚未执行；真实IME/Mac/阅读器、长期存储/配额、低配/峰值内存与其他自然异常仍待验收，只有实际遇限额才记录。

署名独立提交`c6987c5`安全快进main，原未提交6份文档保留、临时probe/配置/依赖链接未合入；新main**45文件/429完整单元、构建与30Python首轮通过**（54.76秒/2.901秒），没有skipped/失败。完整开发Chromium原6 workers/fullyParallel/零重试实际**271项首轮通过**（3.8分钟），本机独立`preview-generation-main-development`的passed状态/日志保留；随后才启动每次构建/独立4173不复用的完整生产，输出`preview-generation-main-production`，结果待通知。最终新输出独立工具/归档/交付仍待执行，旧792/3/779/1与所有专项失败另留、不泛称全部根因已解释；Private远端仍a49a941。

该轮完整生产实际**813项首轮通过**（10.8分钟），无skipped/失败，仍原6 workers/fullyParallel/零重试/全部5秒与90秒条件、每次构建/4173不复用，不借专项重叠累计。开发106完整输出/核心和开发日志625,751,196bytes已复制/逐文件SHA-256与bytes双重复核保留，生产新输出的七类独立bytes/实际5.4.0正在执行、结果待通知。旧779/1/792/3与所有专项失败仍另留；工具/最终归档/Private推送尚未完成，真实IME/Mac/阅读器、长期存储与自然异常仍保留。

最终本轮七类**96完整EPUB（48新导出+48完整原输入）**独立全bytes/PNG/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际显式5.4.0四类全零/新报告/绝对路径/filename/版本一致全部通过；另15XHTML全bytes，无效备份/下报ZIP不作Java输入，其他ZIP仅浏览器bytes不借旧规范结果。完整生产408输出/报告/日志1,877,924,700bytes已复制及逐文件SHA-256/bytes双重复核留本机`preview-generation-main-final/manifest.json`，passed状态保留，所有旧失败另留。完整主线429/271/813及构建、30Python不与专项重叠累计；验收记录随本批提交，Private发布须另核对实际ref/隐私，版本仍0.3.0、未改依赖/数据库/安全预算，没有真实限额记录。

验收提交`3abdbfc3ee5e74fdd727e4cb7c3fd202aab9ffbd`已原生Git实际推送、随后独立核对远端main完整SHA、Private和author/committer署名。此前Git TLS错误仍保留，连接恢复后没有执行备用Git对象API传输/强推或更改SHA；此发布确认仅文档，不改变已验收产品。
