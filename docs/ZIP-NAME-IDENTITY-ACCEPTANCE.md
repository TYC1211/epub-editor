# ZIP UTF-8 文件名身份（独立验收，未交付）

日期：2026-10-05，独立`work/zip-name-identity`基于BOM源码修复`3517de9`，已快进到BOM完整交付`a49a941`，本分支不提前合入。

ZIP头文件名不是文本文件内容，没有编码前缀语义。当前中央/本地头用默认TextDecoder会吞文件名开头的U+FEFF，可能将两个真实不同名字合为重复、或掩盖两份头名字不符；readZip仍核对JSZip的实际/unsafeOriginalName，不能据此声称已经越过最终导入保护、任意文件读取或产品数据丢失。

初步四项小完整STORE ZIP回归**全部实际失败**（483ms整套）：JSZip独立CRC加载保留真实名字，inspectZip却吞前缀/将不同名字合为重复、两种方向头不符均未预拒绝；原日志仅本机`zip-name-first-core.log`。完整物理头/CRC/字节不是mock、缺条件或伪造计数，失败保留。

修复只在本地/中央文件名UTF-8解码明确ignoreBOM=true，不改书内源码TextDecoder、原文本BOM序列化/依赖/路径安全规则/ZIP限额/导出回退。修复后**16核心及构建通过**（211ms整套）：原4失败保留；NFC与组合形式/空格/大小写/内部FEFF不规范化，真实重复/目录冲突/不安全路径/原fatal UTF-8仍在JSZip前拒绝，实际目录记录分别计数但不作file发布，所有合法条目读取实际bytes/CRC。浏览器与最终工具未完成，不提前集成或借旧结论。

再补完整合成EPUB：原9文件+两个不同root CSS实际名字`names.css`与`\uFEFFnames.css`共11条目/8manifest/2spine，OPF/首章均明确编码`%EF%BB%BF`引用。两份CSS内容不同、实际均入资源/全书检查，完整未改/唯一前缀名CSS补丁导出/再导入的每个路径/全部bytes和原项目不变均验证；**18核心及构建通过**（1.03秒整套），16与新增2项不反复累计。文件名开头U+FEFF是名字字符，两个CSS内容本身都无BOM；不改源码序列化策略、没有Unicode同形/不可见字符显示检测功能。

新增3浏览器，独立5188/3 workers/零重试/不复用，**9次三引擎首轮全部通过**（20.1秒）：两种真实CSS名字和转义引用的实际预览/缓存/完整未改导出；前缀名CSS单点修改/原ZIP身份/草稿刷新/兄弟文件与完整唯一补丁导出；两个方向头名字不符预拒绝后的旧书/原ZIP草稿/redo分支保持。先等待真实新书激活，不接受旧示例就绪；每种拒绝前用纯定位替换旧notice，避免第二方向借第一方向消息通过。BOM生产/最终工具/归档/私有远端交付完成后才运行，原时限/全部bytes/历史/零pageerror和update-listener/render-phase断言，不抢大套件资源、合成故障不称自然异常。

固定标准库`zip-names`场景已编写，要求自己的新文件名/三引擎、全11条目/PNG/完整ZIP CRC/DEFLATE EOF/OPF8manifest2spine/4处CRLF及唯一root前缀名CSS变化；原有显示/BOM/优化保护不变。**27项Python自测与加入固定散列后的复验通过**（15显示+12累计，7.435秒），重复不累计、mock不是Java。首章/普通CSS/前缀CSS/补丁散列分别`7646bd18d74318b15a0d6e65f7bf3cec676599bef80b0271c33fdc34a5ab78a2`/`2ad1e71b6b8fd8b3f7589dec7d7d4538569bfc39241bca9efb66c083b935f4ec`/`46d3e5a3d7df2811d29101f38ccaf210031f8c8c35fc5acded3ea6a1b0009c56`/`423ada93005975bf92c71046c808c80ba89e6318f4ca1452550ba301f4f9afed`。

产品ZIP读取成功本身不等于规范工具通过。合成夹具不是新增真实书籍或低配性能验收；原书/输出/日志仅本机保留、不上传会话，真实IME/Mac/阅读器、长期存储/自然异常等未验收项继续保留。

专项最终**6新导出+6完整原输入**独立全11条目/PNG/ZIP CRC/完整DEFLATE EOF/OPF8manifest2spine/4处CRLF/唯一前缀名CSS补丁通过；**12完整EPUB实际5.4.0零fatal/error/warning/usage**，本次新报告/当前绝对路径/filename/版本一致，不过滤诊断/自动降版，两个root CSS内容都没有编码前缀。28个专项输出/报告共136,284bytes留本机`zip-name-first`并建立SHA-256/bytes清单；不是12导出/真实书籍，专项与后续完整重叠不累计。

准备安全集成后的完整回归；未借前批399/257/771或预计数量当通过，主线最终新输出/工具仍须另检。小STORE负向ZIP不是EPUB规范文件、不交给Java；不承诺不可见名字在人类界面一定容易区分或所有Unicode/阅读器路径兼容。
