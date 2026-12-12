# 完整预览正文批量接入（完整验收通过，历史失败保留）

日期：2026-10-05，基于`050021e`。主线779过1败、全部失败输出/trace/382文件工具归档完整保留。一次简单iframe空白导航优化原安全/位置/重入/章边界专项74过1败，失败为新fixture的跨源DOM探针发出WebKit native Sandbox pageerror；改成frame有效origin=null、6新测试与完整75专项通过（47.8秒）。没有降低并行或过滤任何异常。Blob transport又5过1败不采用，不能据此称原大章问题已闭环。

head阶段探针已定位区间：大srcdoc属性发布后37–102ms head开始、再2.67–3.97秒到body末桥/DCL/load，parent DOMParser/严格源码解析几十/百余毫秒，原getter/report/initialize几毫秒。不能将区间当纯CPU或自动归因所有自然React/Firefox/CodeMirror异常；本候选专门比较iframe正文增量解析/布局，不直接重跑全套碰通过。

候选仍同一完整安全HTML/srcdoc、同一body原ID/class/lang/style属性：在parent已安全派生的DOM上，先收集实际source-node/book-href Set，再将全部正文子节点移动到唯一受控inert template（只作传输壳）；只由nonce bridge在正文末将整个fragment一次接入原body，再做一次正常首layout，仍原load/init握手后设置preview-ready/回报位置。无截断/虚拟化/延后省略资源/将DOM回写源码，不放宽任何源码/资源/ZIP预算；不加book脚本、第二nonce脚本/同源权限/CSP或新编辑消息。

模板标记由trusted生成，书内template不属于原安全白名单、且其inert子树会先触发原源码节点映射不一致拒绝，未知data属性不复制；来源身份先取再包装，不能从inert壳得到空Set令合法点击/导航丢失。循环移动节点而非spread避免合法50k元素边界变成函数实参数上限。初始化前一次layout旨在保持数据字体/图片正常load时序，原三引擎/字体/定位已专项验收，但没有峰值内存/所有原异常根因声明。

同样避免初始/刷新empty iframe导航，旧prepared仅隐藏且认证视图无效、解析前旧监听退休及所有父版本/源窗口/null-origin/channel核对不变。5新VM核心在原码**4败1过**（175ms整进程），仅证明未有这个显式deferred选项、不称旧正常桥错误发布partial正文；日志保留`preview-body-batch-first-core.log`。候选新增缺template/fragment接入/首layout失败均在ready前失败，不伪造ready；VM不是实际HTML/性能或浏览器验收。

候选**23核心（5批量+1SSR+17原桥）、构建、28 Python自测通过**，mock不算实际Java。独立5193/6 workers/WebKit/零重试百万章初始诊断**6过**（5.5秒整套），目标检查含后置evaluate约2.2–2.8秒、srcdoc发布到ready约1.6–2.4秒；与此前同型六并行区间约2.7–4.3秒比较表现改善，但不是原混合全套通过或低配性能保证。

新增2浏览器完整保真/草稿测试三引擎首轮**3过3败**（11.5秒）：通过的编辑/草稿/跨章流程未冲销另3失败。失败均为新fixture将混合段落现有source-only action误写为禁用“编辑文字”；源码App明确按`!selectedNode.editable`显示“在代码中编辑”，错误快照也精确显示该动作与混合内容原因。只修新测试以核对编辑文字/textarea均不存在、原代码入口可用、原因与selected节点/全源码/history仍正确；产品不变、原任何断言/5秒/并行/零pageerror不改。首失败trace/输出/log保留`preview-body-batch-first-new`。

修正后重新构建，独立5193/6 workers/fullyParallel/零重试新6+原75专项**81通过**（51.3秒）；真实原字体/图片、桥权限与CSP/原位置/跨章重入/完整百万章编辑与输出都执行。只对这轮新输出新增`body-batch`标准库验证器（不读产品/Node fixture）核对**6新导出+6原输入**全9文件/PNG/CRC/完整DEFLATE EOF/OPF/4处CRLF/唯一text补丁与原body属性/书内raw marker保留，显式实际5.4.0零fatal/error/warning/usage、绝对路径/filename/版本/新报告一致，无浏览器重叠。不是12导出/真实书籍，不冲销旧失败或借原75重复累计；本机`preview-body-batch-source-action-profile`/日志保留。

再补第3新浏览器首轮**三引擎3败**，首夹具误认为书内template经XML DOMParser后可进入原受控复制：原`buildPreviewReport`不包含模板content子树的`querySelectorAll`先与strict源码节点数不符，三份真实trace均明确“预览节点与源码映射不一致。”，并非新桥错误执行或吞正文。保留失败`preview-body-batch-template-spoof`，不为它放宽原结构mapping或复制规则。只改新测试为精确验证这一现有拒绝、frame/反向编辑/导出均不可用、完整源/历史/页面标题不变，再载入没有不支持template的原nonce/transport lookalike flags，要求raw属性剥离、trusted完整正文/合法native点击与源码未变。该场景只作安全/源码回归，不作EPUBCheck输入。

修正后重新构建，三引擎新9+原75完整专项**84通过**（52.7秒），不与81专项重叠累计。这次新6导出+6完整原输入也重新独立全字节/实际显式5.4.0全零与新报告核对，28Python自测（含固定source/patch/CSS散列）复验通过，mock不是实际Java。39完整输出/报告/日志6,632,691bytes逐文件SHA-256/bytes复核保留本机`preview-body-batch-targeted-final-manifest.json`；所有早期失败另留，不上传真实书籍/输出/trace/探针/临时配置或依赖链接。候选可进入main完整回归，尚未称完整验收/交付、原timeliness所有根因已解释或所有自然异常已修。

署名独立提交`4ebfcbb`安全快进main，原未提交文档保留；新main**44文件/423完整单元、构建首轮通过**（54.40秒），28Python另复验通过（2.853秒），无skipped/失败。完整开发Chromium **265项首轮通过**（3.7分钟），原6 workers/fullyParallel/零重试/时限不改，`.last-run` passed与新本机输出保留。另一次CodeMirror测量循环告警未致失败、无归因栈，未混同其他自然异常或称全已修。

随后完整生产实际**792过3败**（11.1分钟），三Firefox大ZIP场景原90秒总时限失败，百万章这次通过不冲销其他失败/原779/1。三trace最后iframe-ready原5000ms请求无完成回复，之前父同步badge正常约301–361ms，正在隔离比较新文档对应独立frame身份、不直接归因压缩慢。311生产输出/日志1,869,817,230bytes逐文件SHA-256/bytes清单、failed状态及三trace保留；106开发输出/核心日志625,751,261bytes另留。

最终工具首轮严格拒绝实际5.4.0错误相对路径，6报告+日志41,295bytes另复制核对保留；实际cwd对照证实问题。工具修复`2a47415`安全集成：只改Java目录/精确basename及相对报告按实际cwd核对，仍严格版本/全零/filename/绝对身份/新报告，不放宽或编辑错误报告。30Python及本轮七类**96完整EPUB（48导出+48完整原输入）**独立全bytes与实际5.4.0通过，另15XHTML全部bytes，408完整输出/报告/日志1,870,492,841bytes复制/逐文件SHA-256/bytes复核、failed与3trace保留。旧产品上的frame新6契约1过5败另保留，只改frame key的候选安全/位置/大ZIP专项运行中；未集成/称完整交付或所有根因已解释，版本仍0.3.0、Private远端a49a941不变。

后续 [独立frame与位置快照](PREVIEW-FRAME-GENERATION-ACCEPTANCE.md)的`c6987c5`已安全快进main：只-key专项110过1败、受控延迟位置报告1过2败仍保留，认证位置快照后120三引擎专项与追加3切章/新30完整EPUB独立bytes及实际5.4.0通过。新main429完整单元/271完整开发及构建首轮通过，30Python另通过；随后完整生产重新构建/原6 workers/fullyParallel/零重试/独立4173不复用运行中，最终新工具/归档/交付待验收，不以专项或预计数冲销旧792/3/779/1。

随后实际**813项完整生产首轮通过**（10.8分钟），无skipped/失败，原5秒/90秒/并行/全部条件不改。这次七类**96完整EPUB（48新导出+48完整原输入）**独立全bytes与显式实际5.4.0四类全零/新报告/绝对路径/filename/版本一致通过；另15XHTML全bytes。408输出/报告/日志1,877,924,700bytes完整复制及逐文件SHA-256/bytes双重复核留本机`preview-generation-main-final`，passed状态保留。429/271/813/构建及30Python是本轮完整基线，不与专项累计；旧失败全部另留、不称所有自然根因闭环，Private发布须另核对。

## 第一百九十九轮 修正正文初始化的测试断言

2026-12-12，基于 `64f5840`。旧单测把 `window` 和 `document` 的监听器放进同一张表，要求事件名和注册顺序完全一致。书内键盘导航加入 `pointerdown`、`focusin` 和 `blur` 后，这条测试在更新依赖前后都失败。

测试现在逐个事件目标检查必需的监听器。它核对正文只接入一次、保留原 body 和属性、加载完成后才恢复滚动和缩放并标记预览就绪，以及重复初始化时不重发位置报告。 [预览正文单测](../tests/previewBodyBatch.test.ts#L29)

生产构建和全量单测 625 项通过。Chromium、WebKit 各通过 23 项正式包浏览器测试，覆盖正文接入、草稿恢复、导出、书内链接与键盘焦点。Firefox 启动检查报 `Could not find profile folder.`，默认临时目录和工作区内的临时目录均复现，尚未执行 Firefox 浏览器用例。 [正文浏览器用例](../tests/browser/previewBodyBatch.spec.ts) · [导航用例](../tests/browser/navigation.spec.ts)

## 复验方法

主线可用已提交的正常生产配置重验，临时5193配置只用于上述隔离比较，不依赖或提交它：

```bash
npm test -- tests/previewBodyBatch.test.ts tests/previewFrameRendering.test.ts tests/previewBridge.test.ts
npm run test:e2e:production -- tests/browser/previewBodyBatch.spec.ts tests/browser/previewFrameNavigation.spec.ts tests/browser/previewParsingLifecycle.spec.ts tests/browser/readingPosition.spec.ts tests/browser/previewBridge.spec.ts tests/browser/chapterLimits.spec.ts --reporter=dot
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'verify*_test.py'
python3 scripts/verify-source-display.py test-results-production --scenario=body-batch --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
```

如果浏览器用`--output`保留本轮独立输出，最后一条须改成同一新目录；不要用历史同名文件替代。工具默认未给JAR只核对bytes，不称规范通过；显式5.4.0必须新报告/绝对路径/filename/版本一致、零fatal/error/warning/usage。大型完整浏览器和外部工具分开运行，专项与完整重叠不累计；不存在导出或缺引擎时验证器拒绝，`-O/PYTHONOPTIMIZE`也拒绝，mock不计实际Java。这些命令是复验方法，不把未运行命令计作本轮通过。

真实sandbox/CSP/字体资源/ID与URL导航/位置/跨章重入/草稿及全套待验收，临时phase探针不合入，不借前批通过数或诊断重叠累计。输出只留本机、不上传，真实IME/Mac/阅读器/低配内存与自然长期存储等持续待验收；只实际限额才记续接点。
