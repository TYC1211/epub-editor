# PC 当前源码折叠展开验收

日期：2026-10-04，基于`955fd59`，独立折叠核心`be3c48e`集成为`bf1d2ee`，独立大资源压缩策略`6a2d74c`已安全快进main。折叠只增加当前显示操作与数量，不改编辑补丁/解析映射、ZIP/预览预算、草稿或数据库；声明已锁定language 6.12.4为直接依赖、不升级依赖树/包版本。完整验收通过，早期失败及未解决的调度实验记录全部保留，最终恢复原fullyParallel/6 workers/时限/断言。

最终main完整**38文件/368项单元集成、239项完整开发、717次完整生产三引擎及构建通过**（新策略首轮，10.2分钟生产，原fullyParallel/6 workers/零重试/时限，无skipped）。本功能最终6份导出及各自6份原输入，独立全9文件/PNG/ZIP CRC/完整DEFLATE EOF/OPF/15处CRLF核对及实际默认5.4.0全部零fatal/error/warning/usage、路径/filename/版本一致。累计最终9导出+9完整原输入也另通过，3份下报副本只作负向不算规范合格；不把30完整文件叫30导出/真实书籍。256个整套输出/报告已逐文件SHA-256核对归档到本机磁盘`source-folds-export-final`，不上传Git或用旧同名输出代替；不归因所有搜索/预览或自然异常根因已修。

## 使用与保真契约

- “展开源码折叠”只展开**当前文件**已有的CodeMirror折叠；不自动折叠、不改正文、不格式化、不改XML/CSS或预览，不增加或消费源码撤销/重做，不改变光标或单/多选区，不强制聚焦源码。
- 可先使用源码行号旁的既有折叠箭头隐藏代码，然后一键展开全部已有范围。数量来自当前`EditorState`的`foldedRanges.size`，不是行数、源码字符数、XML节点数或屏幕上可见的箭头数；隐藏在外层折叠里的内层范围也计入并清除。
- 无折叠时按钮禁用，无意义点击不dispatch、不提示修改；XHTML、CSS、当前XML无效或预览过期均可展开既有元数据，不重新解析语法树或要求有效预览。
- 使用`unfoldEffect`的单次纯effects事务，无`changes`或`selection`，明确`Transaction.addToHistory=false`；原有文档对象/选区/历史仍保持，已提交正文不会随显示重写，CRLF/空白/emoji不规范化。
- 当前会话切换文件保留各文件的已有CodeMirror状态；展开一个文件不清除其他文件的折叠。布局/显示空白/字号设置重配置不替换折叠，源码纯显示不会写入书内字节或草稿。
- 新项目、刷新/恢复草稿重新建立编辑器，无折叠且不恢复源码历史；失败导入仍保留旧项目及旧折叠。草稿仍包含原ZIP/已提交修改/光标/阅读位置等已有字段，不包含折叠或数量。
- 忙碌、弹窗、未提交阅读文字、源码/阅读组合输入时暂停，事件处理再次核对这些条件以及真实CodeMirror composition/read-only，不接管键盘快捷键；模拟组合事件不等于真实中文输入法/Mac验收。
- 数量绑定editorKey；编辑器尚未挂载或激活已切换时不显示旧文件数量。更新来自已有onState监听，不在React render触发父回调，不增加源码修改版本或触发重新预览。

## 自动证据与历史诊断

6项核心与构建通过；最初5项首轮通过，补嵌套/实际源码修改后的范围映射后6项实际复验通过：

1. 两个已折叠范围的展开，文档对象/完整CRLF/emoji、多选区与main选区不变。
2. 真正文档修改→撤销的redo分支跨展开仍可重做原修改，展开不增加一步。
3. CSS/无效XML只读折叠字段，不依赖预览或新解析。
4. 只读/无折叠/没有字段时拒绝或no-op，无空事务。
5. 只作用于给定文件，另一缓存文件折叠仍保留。
6. 清除被外层隐藏的嵌套范围，正文实际增长后的mapped范围按当前状态展开，历史/文档/选区保留。

新增6项浏览器各三引擎，使用真实界面/折叠gutter，不直接改CodeMirror私有状态：

1. 两个真实折叠/非空源码选区/当前版本/真实redo分支，全文下载与显式重做仍精确。
2. XHTML/CSS/另一章节的缓存隔离、换行/空白/字号重配置，完整9文件EPUB导出逐字节保持。
3. 删末尾ASCII结束标签产生无效XML，已有范围可展开但仍明确旧预览、源码与历史不丢失。
4. 模拟源码/阅读组合输入、原生模态框和未提交文字暂停，合成click不能清除范围，正常结束后可展开。
5. 真正原ZIP/草稿/摘要保存后，展开及跨自动保存周期三表内容/版本不变；刷新恢复只恢复文本和已有位置，折叠/历史归零，恢复后显式编辑的完整导出逐字节核对。
6. 受控deferred File读取失败的忙碌保护/旧折叠保留，然后真正新独立XHTML清空折叠/历史。不将受控拒绝路径归因历史自然异常。

### 首轮事实

- 独立5184、3 workers、`retries:0`；不复用主线5173/生产4173，也不改全局测试配置或安全限额。第一轮18次全失败在“已折叠”断言：假定必须存在默认`cm-foldPlaceholder`元素。trace/错误快照显示工具栏2、两个关闭gutter标记、两段内部源码已隐藏，正文不是未折叠；改为核对真实关闭标记且排除隐藏spacer、增加内部正文隐藏/重新出现证明，不改产品/全文/历史/5秒断言或30秒总时限。
- 第二轮12通过/6失败，都在导出下载等待；快照显示基础检查已因`one.xhtml#start`目标缺失拒绝。原因是新合成章忘记保留原fixture的nav/第二章锚点，不是展开删了id或产品导出挂死。只给夹具body补`id="start"`，增加导出前明确基础检查通过的断言，让失效夹具立即失败；未放宽时限或删引用/检查/字节断言。第三轮**三引擎18次通过**（28.5秒单次含测试开销，不是性能保证），未捕获pageerror/render-phase警告；失败trace分别留`source-unfold-first`/`source-unfold-second`，复验另用`source-unfold-third`，不自动重试或覆盖。
- 独立开发专项6份导出（未改/恢复后编辑各三引擎）及各自6份完整原输入，以标准库Python重建所有9文件的完整字节（使用独立固定小书/PNG/OPF常量、新章/新CSS字面值），ZIP CRC/完整DEFLATE EOF无尾部、manifest6/spine2、唯一文字补丁及15处CRLF均核对通过。12份完整文件实际默认5.4.0全部0fatal/error/warning、版本一致；不是12份导出/12本真实书籍，只有一个合成fixture，不用开发结果替代尚未生成的最终生产输出。
- 首章原/编辑/新CSS SHA-256分别`c137c89b31b6951e0b73718e08733c7ee5bf5eea4fb1b1390acbebd197292bab` / `1cf325858dc6aa1af8e29f22a681849b2ee5225c9e5f5b22f60b1581401efe10` / `0e2acd80a660acf7bbf92f74f5bc85c4a1de1479bafb96fd98adb99cade7566e`。报告/书籍只留本机临时目录、不是永久备份；独立标准库 [verify-source-display.py](../scripts/verify-source-display.py)持久化到Git，显式选择folds合成场景、复用`verify-zip-total.py`的独立小书/PNG/OPF常量与5.4.0严格执行门槛，不读取产品解析器或Node夹具生成期望值。开发专项6份导出及完整开发2份导出数据核对通过，后者只查字节/未重跑工具；完整生产首轮本功能6份导出及各自6份完整原输入已另独立核对/实际默认5.4.0全部零fatal/error/warning，不能代替整套失败的其他场景。
- 验证器新增8项可选标准库自测通过，连同累计验证器10项共18项实际通过，与364 TypeScript/浏览器数量分开。核对固定散列、原/编辑完整DEFLATE、错误补丁/资源、CRLF转换/错场景、缺/多/目录记录、尾部/PNG块CRC、缺输出/优化模式以及引擎缺失/重复输出必须拒绝。selection场景此时仅定义固定数据和验证器自测，不冒充下一批产品浏览器已跑。
- 后续审查补强共享`check_epub`：每次运行用自己新建的临时JSON、输入绝对路径；本次未生成报告不得复用旧成功报告，checker.path/filename/5.4.0及fatal/error/warning/usage计数和messages严重度须一致。未产生新报告时不删除旧报告，有新原始报告时保留本次内容（包括格式损坏的负向诊断）。扩展后**完整20项可选Python自测通过**（12累计验证器+8显示验证器，2.394秒单次），含新增两个报告新鲜度/身份测试；三个mock专项此前另通过、不累计，新的实际Java路径仍待最终输出检查，不把mock当工具完成。
- main **37文件/364项完整单元集成、239项完整开发Chromium及构建通过**；完整开发首轮通过。完整生产首轮**711通过/6失败**（14.5分钟）：Chromium搜索修正后同步等待、WebKit单章草稿恢复后预览等待各1；Firefox/WebKit累计未改和编辑后导出共4次download等待90秒超时。快照累计基础检查通过、仍忙碌，不能把整阶段95–97秒（上轮含Node核对）与此次真正90秒download超时混同，也不能直接归因折叠功能或历史自然异常。本功能18次在完整生产内通过，但不称717通过；旧358/233/699仅上轮交付基线。
- 不改产品/断言/超时/worker/全局配置的生产三文件诊断专项**15通过/9失败**（4分钟）：Chromium/Firefox4次搜索最初查找5秒等待，Chromium2次/Firefox1次累计download90秒等待，WebKit2次初始大章预览5秒等待；阶段较完整首轮不同，保留两个独立目录而非自动重试覆盖。已交付`955fd59`与当前main同三文件/6 workers/超时/生产配置对照**分别24次通过**（各2.7分钟），仍不证明此前失败根因或所有条件无回归；累计fixture构造约8–11秒、各引擎导出+Node核对约45–73秒，当前main与基线量级相近，不支持稳定的折叠计数导致压缩变慢推断，不以专项代替全套。
- 完整首轮的累计构造整阶段Chromium/Firefox约9–19秒、WebKit约33–36秒；三文件诊断前期Chromium/Firefox约31–37秒、后期WebKit约9–25秒，同一重建fixture耗时也变化，不能仅凭download超时断定新折叠事务使压缩变慢。读trace实际5秒/90秒等待已执行，6份失败无pageerror/render-phase诊断；其中Firefox初次有一次srcdoc加载前forced-layout警告，和React更新或CodeMirror测量告警不同，未作根因归因。对照运行将另记录/proc资源采样，尚不作内存/CPU保证。
- 基线/当前main对照各80/82次本机2秒间隔/proc采样，可用内存最小4180.4/3540.5 MiB、SwapFree首末相同/增加约1 MiB、CPU some avg10最大5.59/5.78%；温度文件观察最大96000/96050毫摄氏度、不能据此确认降频或纯产品耗时。持续5173 Vite在两次采样期间CPU增量中位数/最大均0（其ps累计CPU44%是历史平均、不是此时争抢CPU证据）；不擅自结束服务或将它归因此次失败。采样不是产品峰值内存/稳定性能验收，没有首轮失败时同样资源数据，不能跨轮推断原因。
- 完整生产第二轮同产品/断言/超时/6 workers为**715通过/2失败**（11.3分钟），两次均Firefox累计未改/编辑导出download90秒等待；第一轮搜索/WebKit预览此轮通过，不删失败记录或称根因已修复。338次资源采样中MemAvailable最小2335.6 MiB、SwapFree下降约3411 MiB、CPU some avg10最高62.63%；按trace时钟对齐的两个download90秒窗口，各45样本，CPU some avg10最高41.2%、MemAvailable最小5649.3 MiB。内存/CPU压力为观测条件，不证明OOM、降频或唯一原因，更不作为产品峰值内存保证。第二轮累计构造约10–14秒、Chromium/WebKit导出整阶段约46–67秒，Firefox超时无完整summary。
- 第二轮失败及折叠/累计输出另保存在本机`source-unfold-production-second`、资源在`source-unfold-full-second-resource.jsonl`。已交付`955fd59`完整699同配置对照**695过/4败**（10.5分钟）：Firefox包边界下载备份读到空内容并伴ENOSPC/trace截断、Firefox条目/单项负向两次context.close ENOSPC，以及WebKit单项导出saveAs取消。明确有宿主临时盘写入故障，不能把空备份归因产品正文丢失/折叠，更不能把取消直接归因为同一原因。基线全套无效，不证明所有main失败为相同原因；这不是自然IndexedDB配额/回收验收。
- 实测`/tmp`为7.7 GiB tmpfs（不是普通磁盘）；11个本轮累计/折叠专项/完整对照证据目录约6.35GB实际文件，未改工作树或未知缓存。只将这11个明确由本轮生成的目录迁到工作区外本机`/home/developer/epub-editor-local-evidence`，逐一对全部740个文件迁前/迁后SHA-256及bytes完全核对，原临时路径留下兼容符号链接；详细manifest只留本机、不上传。已保留ENOSPC截断文件原状，不将截断trace修补为通过证据。迁后/tmp仅约59 MiB使用、约7.7 GiB可用；新完整输出继续位于Git忽略的磁盘目录`test-results-production`。
- 基线全套313次采样MemAvailable最小1224.7 MiB、SwapFree下降约601.5 MiB、CPU some avg10最大58.22%。先前将大型证据留在tmpfs的环境与全量临时写入可能增加压力，实际容量故障已确认；没有首轮同样时间线，不把所有5秒/90秒超时一概归因tmpfs或称产品性能修复。迁移后的同条件完整结果见下条，不把预计717或先前专项当通过，不通过减少worker/放宽超时/重复碰通过来掩盖问题。
- 迁移后全套实际**716过/1败**（11.2分钟），仍为Firefox累计恢复后导出download90秒超时；证明不能用tmpfs故障解释全部等待。333次资源采样MemAvailable最小3842.4 MiB、SwapFree下降约241.3 MiB、CPU some avg10最高61.32%；失败download窗口45次样本MemAvailable最小6430.0 MiB、CPU some avg10最高39.66%。剩余失败及本功能/累计证据逐文件复制核对后保存在本机磁盘`source-unfold-production-after-archive`，不反复同条件跑到偶然通过。

### 有界巨型夹具调度实验（未解决，已撤销）

- 实验仅在`zipTotalLimits.spec.ts`使用`test.describe.configure({mode:'default'})`，覆盖这一文件原fullyParallel行为：**每引擎一次一例累计128 MiB**，三个引擎仍可并行，完整生产仍全局6 workers/`retries:0`/原5秒与90秒download/180秒正向时限、不复用4173、每次构建。其他文件并行与产品完全不改，不缩小真实载荷或放宽资源/字节/历史/保存/导出断言。
- 使用default而非serial：各例仍是独立新browser context/IndexedDB，前一例失败不会跳过后一例；全部9累计与整个717必须实际执行且无skipped才能称完整通过，不合并共用书籍/草稿或删测试。
- 这是**测试实例的资源调度边界**，不是产品压缩优化/自然异常根因修复。原同引擎两个128 MiB正向profile并行与其他大规模用例重叠不再作为这批PC单项目验收条件；不宣称六个同时128 MiB项目、极限负载/峰值内存或低配PC性能通过。诊断同配置三文件双方均通过而整套仍有压力，CPU/fixture阶段变化不能确认唯一原因，但足以不把无界大实例竞争当小显示功能的保证。
- 调度后的生产累计专项**三引擎9次首轮通过**（2.7分钟，实际3 workers执行三个引擎组，配置worker上限仍6），所有正向/负向实际执行且无skipped；采用同一文件调度的完整开发**239项首轮通过**（5.0分钟、6 workers）。完整生产结果见下条，最终输出独立字节/实际默认5.4.0仍待执行。不把预计717/旧专项或同名输出代替，不与下一分支浏览器或外部大检查重叠，不因专项通过倒推所有历史超时根因。
- 有界调度的完整生产实际**715过/2败**（12.2分钟），均Firefox累计两个正向download90秒等待；前一例失败后第二例也实际执行/失败而非skipped，确认default并非serial跳过。它不是解决方案，不能称整套717通过，不继续用相同全套重跑碰通过。失败与折叠/累计输出逐文件复制核对后保存在本机磁盘`source-unfold-production-bounded-full`。
- 只读队列探针`EPUB_EXPORT_SCHEDULE_PROBE=1`仅在诊断时启用，常规无探针。它包装原window.postMessage并透传同样this/全部参数，监听本页JSZip既有setImmediate随机前缀的发/收配对，记录perf.now等待/计数/有界histogram，不替换setImmediate、修改压缩器、截取书籍、改变deadline或降低断言；只有当前导出开始后观测。失败后也尝试保存聚合诊断，输出只留本机。Firefox三例单独诊断**3次通过**（2.6分钟、1 worker，仅诊断不称完整）：未改/编辑导出约46.81/45.86秒，各8218次任务配对、pending最高1、等待合计268/247毫秒、最大12/13毫秒，平均约0.033/0.030毫秒；不支持这轮主要耗时来自postMessage排队，不把其余时间直接称pako纯CPU。负向旧小书导出145毫秒/20次任务，未减载荷/放宽断言。
- 因调度实验未解决完整失败，已删除本轮自己增加的default配置，恢复原fullyParallel/完整6 workers条件，保留全部实验记录。独立大资源压缩策略`6a2d74c`已安全快进main，实际导出条目bytes >1 MiB用DEFLATE level4、其他level6（mimetype仍STORE），不加worker/换队列/改依赖/草稿/安全上限。4项新增核心与既有ZIP专项25项、四类ZIP生产三引擎27次及构建首轮通过；最终完整结果及新输出工具通过见开头。累计最终导出+Node核对約14–27秒、包约41.1 MB，见 [独立压缩权衡](EXPORT-COMPRESSION-ACCEPTANCE.md)，不宣称纯CPU加速比例/全部自然超时根因已修或已接受书籍无条件可导出。
- 正式生产每次构建、默认6 workers/`retries:0`/4173不复用，开发/生产/外部大套件分开，专项与完整不累计。六份失败trace及折叠/累计证据复制至本机`source-unfold-production-first`，诊断输出在`source-unfold-production-diagnostic`；书籍/导出/trace/screenshot不提交，临时node_modules链接不提交。

```bash
npm test -- tests/sourceFolds.test.ts
npm run build
npm run test:e2e:all -- tests/browser/sourceFolds.spec.ts --workers=3 --reporter=dot
# 集成main后再分开运行完整单元、开发和正式生产；实际结果为准
# 可选Python验证器自测，不是浏览器/TypeScript数量
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'verify*_test.py'
# 默认只查合成字节；显式JAR才实际执行全部完整文件检查
python3 scripts/verify-source-display.py test-results-production --scenario=folds \
  --epubcheck-jar='/absolute/path/to/epubcheck-5.4.0/epubcheck.jar'
```

## 仍未验收

这只是PC源码显示的小操作，不是结构管理、格式化、全书折叠/替换、完整语法检查或新的安全解析器。真实中文输入法/Mac、低配PC/极限折叠数/峰值内存/长期重排、实际配额/存储回收、完整桌面阅读器与自然React/Firefox异常仍保留；不把三引擎模拟事件、合成字节检查或局部截图称真实设备人工验收。
