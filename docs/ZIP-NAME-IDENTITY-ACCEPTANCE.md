# ZIP UTF-8 文件名身份（完整验收通过，历史失败保留）

日期：2026-10-05，独立`050021e`基于BOM交付`a49a941`，安全快进main、未推送。417完整单元/260完整开发/构建与9三引擎专项/27Python及专项完整字节/实际5.4.0通过；完整生产779过1败，初始大章预览5秒超时诊断中，不称交付。

ZIP头文件名不是文本文件内容，没有编码前缀语义。修复前中央/本地头用默认TextDecoder会吞文件名开头的U+FEFF，可能将两个真实不同名字合为重复、或掩盖两份头名字不符；readZip仍核对JSZip的实际/unsafeOriginalName，不能据此声称已经越过最终导入保护、任意文件读取或产品数据丢失。

初步四项小完整STORE ZIP回归**全部实际失败**（483ms整套）：JSZip独立CRC加载保留真实名字，inspectZip却吞前缀/将不同名字合为重复、两种方向头不符均未预拒绝；原日志仅本机`zip-name-first-core.log`。完整物理头/CRC/字节不是mock、缺条件或伪造计数，失败保留。

修复只在本地/中央文件名UTF-8解码明确ignoreBOM=true，不改书内源码TextDecoder、原文本BOM序列化/依赖/路径安全规则/ZIP限额/导出回退。修复后**16核心及构建通过**（211ms整套）：原4失败保留；NFC与组合形式/空格/大小写/内部FEFF不规范化，真实重复/目录冲突/不安全路径/原fatal UTF-8仍在JSZip前拒绝，实际目录记录分别计数但不作file发布，所有合法条目读取实际bytes/CRC。浏览器与最终工具未完成，不提前集成或借旧结论。

再补完整合成EPUB：原9文件+两个不同root CSS实际名字`names.css`与`\uFEFFnames.css`共11条目/8manifest/2spine，OPF/首章均明确编码`%EF%BB%BF`引用。两份CSS内容不同、实际均入资源/全书检查，完整未改/唯一前缀名CSS补丁导出/再导入的每个路径/全部bytes和原项目不变均验证；**18核心及构建通过**（1.03秒整套），16与新增2项不反复累计。文件名开头U+FEFF是名字字符，两个CSS内容本身都无BOM；不改源码序列化策略、没有Unicode同形/不可见字符显示检测功能。

新增3浏览器，独立5188/3 workers/零重试/不复用，**9次三引擎首轮全部通过**（20.1秒）：两种真实CSS名字和转义引用的实际预览/缓存/完整未改导出；前缀名CSS单点修改/原ZIP身份/草稿刷新/兄弟文件与完整唯一补丁导出；两个方向头名字不符预拒绝后的旧书/原ZIP草稿/redo分支保持。先等待真实新书激活，不接受旧示例就绪；每种拒绝前用纯定位替换旧notice，避免第二方向借第一方向消息通过。BOM生产/最终工具/归档/私有远端交付完成后才运行，原时限/全部bytes/历史/零pageerror和update-listener/render-phase断言，不抢大套件资源、合成故障不称自然异常。

固定标准库`zip-names`场景已编写，要求自己的新文件名/三引擎、全11条目/PNG/完整ZIP CRC/DEFLATE EOF/OPF8manifest2spine/4处CRLF及唯一root前缀名CSS变化；原有显示/BOM/优化保护不变。**27项Python自测与加入固定散列后的复验通过**（15显示+12累计，7.435秒），重复不累计、mock不是Java。首章/普通CSS/前缀CSS/补丁散列分别`7646bd18d74318b15a0d6e65f7bf3cec676599bef80b0271c33fdc34a5ab78a2`/`2ad1e71b6b8fd8b3f7589dec7d7d4538569bfc39241bca9efb66c083b935f4ec`/`46d3e5a3d7df2811d29101f38ccaf210031f8c8c35fc5acded3ea6a1b0009c56`/`423ada93005975bf92c71046c808c80ba89e6318f4ca1452550ba301f4f9afed`。

产品ZIP读取成功本身不等于规范工具通过。合成夹具不是新增真实书籍或低配性能验收；原书/输出/日志仅本机保留、不上传会话，真实IME/Mac/阅读器、长期存储/自然异常等未验收项继续保留。

专项最终**6新导出+6完整原输入**独立全11条目/PNG/ZIP CRC/完整DEFLATE EOF/OPF8manifest2spine/4处CRLF/唯一前缀名CSS补丁通过；**12完整EPUB实际5.4.0零fatal/error/warning/usage**，本次新报告/当前绝对路径/filename/版本一致，不过滤诊断/自动降版，两个root CSS内容都没有编码前缀。28个专项输出/报告共136,284bytes留本机`zip-name-first`并建立SHA-256/bytes清单；不是12导出/真实书籍，专项与后续完整重叠不累计。

安全集成后的main**42文件/417完整单元、260完整开发Chromium及构建首轮通过**（95.61秒/5.5分钟），原fullyParallel/6 workers/零重试/时限/全部条件；完整生产重新构建、独立4173不复用首轮**779过1败**（14.5分钟），不是780通过。WebKit `chapterLimits`第一次导入百万字符章，在激活后原5000ms内找不到`#limit-edit`。开发另一次CodeMirror测量循环告警，不与React/update-listener混同或泛称全部自然异常已解释。5173健康检查拒绝连接，开发后已重启独立main服务并实际HTTP200，非长期可用性保证。

298个首轮输出/失败trace共1,877,612,405bytes逐文件SHA-256/bytes复制核对归档本机`zip-name-main-production-first`。只读trace：断言开始485831.783ms、原5000ms失败回复490838.874ms，目标iframe DOM快照491316.386ms已经出现，较失败回复晚约477.5ms；主视图此前明确100万源码/v0/等待有效XHTML，无pageerror。它支持首次预览及时性失败而非证明正文丢失/永远无预览，不提供parse/CodeMirror/调度阶段独立归因。准备隔离阶段计时诊断，不改5秒/原总时限/并行或删除原断言、直接重跑碰通过；当前最终验收阻塞。

未借前批399/257/771或预计数量当通过。小STORE负向ZIP不是EPUB规范文件、不交给Java；不承诺不可见名字在人类界面一定容易区分或所有Unicode/阅读器路径兼容，下一批只读路径提示仍隔离准备、13核心/构建与28Python通过，4浏览器未执行，不计入417/260。

首轮生产全部新输出独立工具结束：ZIP名字6导出+6完整原输入、BOM9+9、行选择6+6、选区6+6、折叠6+6、累计9+9，共**84完整EPUB全条目字节/PNG/ZIP CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁与实际5.4.0零fatal/error/warning/usage通过**；BOM另15份XHTML原输入/下载/备份全bytes通过。明确本次新报告/当前绝对路径/filename/版本一致、不自动降版/过滤，大小伪造负向ZIP不当Java规范输入。42导出及各自完整原输入，不是84导出/新真实样本，专项与完整重叠不累计。

首轮及新报告382文件/1,878,203,952bytes逐文件SHA-256/bytes复制核对归档本机`zip-name-main-first-with-tools`，失败及第一份298原始归档都保留、`.last-run`仍failed。工具通过不令779过1败改称完整通过，仍未推送；在隔离树比较Blob文档URL初始加载，原5秒/并行/全部安全与字节条件不变，未提前合入/称原根因闭环。

后续比较与实际产品变更：Blob transport六并行又5过1败、不采用；head探针区间主要在正文解析/构造，跳过空blank导航仍有基线波动重叠。进一步完整正文批量接入`4ebfcbb`只改派生预览传输/接入、保留原body属性/完整资源和全部桥权限，84三引擎专项及这次12完整EPUB独立bytes/实际5.4.0通过后安全快进main，临时计时探针/配置不合入。main423完整单元/265开发/构建首轮通过，但完整生产实际**792过3败**（11.1分钟），三Firefox大ZIP例90秒超时，百万章本轮通过不冲销其他失败/原779/1。只读三trace均停在iframe-ready原5000ms请求无回复，正隔离比较完整文档的新frame身份，不直接归因压缩慢或称所有自然异常已解释。

这次生产新输出七类**96完整EPUB（48新导出+48完整原输入）**独立全bytes/CRC/完整DEFLATE EOF/OPF/CRLF/唯一补丁及实际5.4.0四类全零/新报告/绝对路径/filename/版本一致通过，另15XHTML全bytes。首工具调用严格拒绝5.4.0错误sibling相对路径，6错误报告+日志另保留；实际cwd对照后工具修复`2a47415`只改Java调用目录/精确basename/报告按实际cwd核对，无过滤/改JSON/降版/放宽时限，30Python自测另通过、mock不是Java。408完整输出/报告/日志1,870,492,841bytes复制/逐文件SHA-256/bytes复核留本机`preview-body-main-first-with-tools`，`.last-run`仍failed及三trace保留，不称完整验收/推送。细节见 [正文接入验收](PREVIEW-BODY-BATCH-ACCEPTANCE.md) / [工具调用验收](EPUBCHECK-INVOCATION-ACCEPTANCE.md)，名字与文本BOM契约不改。

后续frame身份与一次认证位置快照`c6987c5`安全集成，120三引擎专项与追加3切章/新30完整EPUB独立bytes和实际5.4.0通过，main429完整单元/271完整开发/构建首轮通过，30Python另通过。原所有失败仍保留；完整生产与最终新输出工具/归档尚待验收，不能提前叫新完整交付或所有自然异常根因已解释，见 [frame身份验收](PREVIEW-FRAME-GENERATION-ACCEPTANCE.md)。

后续完整生产实际**813项首轮通过**（10.8分钟），原6 workers/fullyParallel/零重试/5秒与90秒/全部条件不改，无skipped/失败。这次七类**96完整EPUB（48新导出+48完整原输入）**独立全bytes与实际显式5.4.0四类全零/新报告/绝对路径/filename/版本一致通过；另15XHTML全bytes。408输出/报告/日志1,877,924,700bytes完整复制及逐文件SHA-256/bytes双重复核归档`preview-generation-main-final`，passed状态及所有旧失败分开保留。429/271/813/构建及30Python是本轮真实完整基线、不与专项累计，验收记录随本批提交，Private发布须另核对；名字/BOM/原ZIP预算与保真边界不改，其他真实IME/Mac/阅读器/长期存储仍待验收。
