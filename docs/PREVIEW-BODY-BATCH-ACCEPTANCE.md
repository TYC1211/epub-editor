# 完整预览正文批量接入（专项通过，完整回归待验收）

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

真实sandbox/CSP/字体资源/ID与URL导航/位置/跨章重入/草稿及全套待验收，临时phase探针不合入，不借前批通过数或诊断重叠累计。输出只留本机、不上传，真实IME/Mac/阅读器/低配内存与自然长期存储等持续待验收；只实际限额才记续接点。
