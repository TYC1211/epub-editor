# UTF-8 原始 BOM 保真验收

日期：2026-10-04–05，独立BOM修复`3517de9`基于行选择交付`621bf0d`，安全快进main，完整验收与文档随本批提交。41文件/399完整单元、257完整开发、771完整生产三引擎及构建通过；本轮72完整EPUB独立字节与实际5.4.0、另15份XHTML完整字节通过，首轮13过5败保留。

现有默认TextDecoder将UTF-8 BOM作为编码前缀隐藏，bookText/独立XHTML/已有草稿位置都依赖此表示；原未改/恢复后的BOM字节已有回归，但修改后直接TextEncoder(source)丢原前缀。新增完整EPUB XHTML/CSS全字节两项**都实际失败**，差值正好`EF BB BF`，原项目/其余条目/ZIP路径不变；原日志留本机`source-bom-first-core.log`。不以同CRC/可再次导入代替全字节或改失败为通过。

修复保留现有编辑器/草稿表示及UTF-16偏移，不改TextDecoder/数据库、不给旧草稿猜加字符；仅序列化时根据原始bytes是否有完整`EF BB BF`前缀恢复一次。**实际源码中的U+FEFF是payload**，不因位于开头而吞掉/合并；带原前缀且payload也以U+FEFF开头时输出两个字节组是原保真，不是误双加。无标记原输入不凭空新增编码前缀，原源码含U+FEFF仍正常编码；未提交阅读文字备份没有原编码前缀。初版“源码已含就不加”导致真实双前缀章又丢一个字节组，**8过/1败**证实、日志留本机`source-bom-leading-character-core.log`；已去除此合并判断。

序列化接入EPUB修改后的条目、独立XHTML下载和当前源码备份；未改EPUB原bytes不改。原输入选择book当前path、独立XHTML原origin或身份创建失败时candidate，重置新项目不借旧前缀。源码内容/历史/版本/源预算不加隐藏前缀单位，最终UTF-8 bytes包括保留的3bytes再进入原压缩等级/ZIP生成后安全检查，不放宽预算；不把BOM解码规则应用到ZIP路径/mimetype/XML声明或原始草稿身份SHA。

原8核心及构建通过；新增真实双前缀/现有decoded草稿及pending/最终压缩等级后的13核心第一轮**12过/1败**，新>1MiB整体测试原5秒超时（5926ms），不是完整通过。仅将末段大Uint8Array递归matcher改为原生Buffer.compare逐字节比较/长度另核对，产品/原5秒/全部字节与压缩等级条件不改；修复后**13核心通过**（732ms整套）、构建通过，不用散列/部分字节或自动重试。阶段计时不当作纯CPU测量，第一次并行宿主负载不假定零影响。

## 浏览器与验证器阶段

新增6浏览器：单独XHTML的原前缀/真实阅读补丁/undo-redo/已有主选区与草稿恢复/两种下载；原EPUB完整未改章/CSS/其他资源；decoded pending旧格式恢复后显式提交及完整唯一补丁导出；CSS真实单点输入/历史/恢复/完整导出；无效源码原备份/原CRLF/新无标记项目；受控原文件身份失败的candidate下载/备份。

独立5187/3 workers/零重试/不复用，行选择全部完整验收/外部检查/归档并推送`621bf0d`后才开始。首轮**13过/5败**（33.1秒），44个输出/失败trace共9,087,096bytes留本机`source-bom-first`并建立逐文件SHA-256/bytes清单：

- Chromium/Firefox无效文全选后native insertText整段CRLF会在进入CodeMirror前变成LF，备份仍有原BOM但4个CR没有进入实际State；原始未改备份保持完整CRLF、WebKit此项通过。这不是序列化器删CR，夹具只改成真实末尾单点追加“尾😀”，保留初始无效全文/所有原CRLF/末尾补丁/undo/原bytes断言，不修改产品换行策略或把模拟当粘贴平台保证。
- 全部三引擎的“全局digest抛错”注入错误命中了Dexie启动的SHA-512单字节native Promise探针，产生未处理拒绝；candidate备份/下载断言已执行通过，但afterEach零异常正确失败。只收窄注入到原文件精确全部bytes的SHA-256，其他算法/bytes透传真实digest，不过滤pageerror/console、不吞异常或删除candidate场景。

修正后第二阶段另用`source-bom-second`，**18次三引擎全部通过**（33.8秒），仍原时限/所有完整bytes/无异常/历史断言，没有pageerror/update-listener/render-phase或未处理拒绝；不覆盖第一轮/自动重试，不将合成异常与真实输入法/自然故障验收混同。

标准库显示验证器增加固定BOM场景：三种完整输出（未改、章补丁、CSS补丁）、对应完整原输入、新sourceBom目录/文件名，另要求独立XHTML/源码备份的原始与最终全部bytes；无效backup不是Java输入。固定章/补丁/CSS/补丁散列分别为`a9ee5bc7f04d41c65e7904178987819f8c94e9ae8ec037264cc950091b8d47b8`/`0ae9d105c5055e7428f3ea83c5052ee515c504334fe22178fcf8b598878c26d3`/`1adba02f8c0e416ad66cd70edf08c4c5044925f02ea4f23cbbd67178f2cc3610`/`9582bc4db3c2c352fd491ba6610ff0b42c90721387e6a22dde7b1df22312698f`。负向缺前缀/重复前缀/替换编码/错补丁/缺CSS输出或源码副本即使ZIP CRC合法仍拒绝；缺引擎/重复输出/优化模式原保护不变。

Python首轮25项为24过/1个NameError，编辑时既有fold重复输出检查错入新方法作用域，原重复检查未执行，不能称完整覆盖；只还原到原方法、保留全部条件后**25项自测通过**（13显示+12累计，2.813秒），与TypeScript/浏览器计数分开、mock不等于实际Java。当时尚未跑Java，最终新生产字节与实际工具另见下文，不挪用mock或旧同名输出。

第二阶段**9份新导出+各自9份完整原输入**，标准库固定BOM场景独立全9文件/PNG/ZIP CRC/完整DEFLATE EOF/OPF6manifest2spine/4处CRLF/唯一章或CSS补丁全部核对通过；另核对三引擎共15个独立XHTML原输入/下载/源码备份文件（含无效backup），保持完整原前缀及payloadbytes。**此阶段未运行EPUBCheck**，不叫18导出/真实书籍或把无效源码备份算规范文件；复用固定selection合成书、增加编码状态不算新增真实样本。

## 完整主线进度

安全集成后**41文件/399完整单元、257完整开发Chromium、771次完整生产三引擎及构建首轮全部通过**（54.55秒/3.6分钟/11.1分钟），原fullyParallel/6 workers/零重试/时限/全部条件，无skipped/失败；生产每次构建、独立4173不复用，开发/生产/外部大检查分开。25Python另复验通过（5.117秒），mock不等于Java；专项与全套重叠不累计，旧386/251/753不替代本批。

最终新生产输出：BOM**9新导出+9完整原输入**、行选择**6+6**、选区**6+6**、折叠**6+6**、累计**9+9**全部独立全字节/PNG/ZIP CRC/完整DEFLATE EOF/OPF/唯一CRLF章或CSS补丁核对通过；**72完整EPUB实际默认5.4.0零fatal/error/warning/usage**，本次新报告/绝对路径/filename/版本一致。另15份独立XHTML原输入/下载/源码备份全部字节通过，无效backup不是Java输入。不是72导出/真实书籍，合成夹具复用不增加样本；其他ZIP新输出未另独立/Java复验，历史不替代本批。

355个完整生产输出/报告（1,877,665,920bytes）逐文件SHA-256/bytes核对复制到本机磁盘`source-bom-main-final`，第一轮失败另保留，不上传输出/trace/真实书籍/会话。5173持续main服务实际HTTP200，GitHub REST复核private=true/visibility=private；不是长期可用性验收。WebSocket中断没有记作限额或测试失败，不改变已收到的生产与工具结果。

下一批ZIP名字身份仍隔离，18核心/构建与27Python自测通过、3浏览器未执行，不计入本批399/257或提前集成；与原文本BOM序列化区分，ZIP名字前缀是原名字payload而非编码前缀，规范工具未跑。原书/输出/日志仅本机保留，不上传Git/会话；原限额、真实IME/Mac/阅读器、长期存储/自然异常待验收继续保留。
