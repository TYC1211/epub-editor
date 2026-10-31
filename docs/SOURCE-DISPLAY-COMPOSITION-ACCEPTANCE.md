# 源码显示设置的即时输入保护

日期：2026-10-31，第三十八轮。执行前提交为 [174543c](https://github.com/TYC1211/epub-editor/commit/174543c134ae49243218b419c8849391e4cc8b0d)。仅为源码字号、自动换行和显示空白三个入口补齐即时输入检查；版本 0.3.0、依赖、源码／草稿算法、显示默认值、CodeMirror 配置方式和时限不变。

## 问题与改进

原控件依赖 React 的 composing／readingComposing 设置 disabled。同一任务中先触发 compositionstart、再触发显示设置时，界面状态尚未提交，原 setter 仍可修改显示，随后 CodeEditor effect 会重配对应 compartment。已有测试在状态提交后检查按钮停用，没有覆盖这个空隙。

旧产品 Chromium 三条源码路径均取得有效反证：字号由 100% 变为 150%，自动换行由开变关，空白标记由关变开。反证只证明设置被接受，没有取得真实 IME 候选丢失、源码变化或历史损坏的证据；阅读侧三条路径没有另外运行旧版反证。

现在三个 handler 在 setState 前共用 sourceDisplayChangeAllowed，保留 busy、原组合状态判断，额外读取 CodeMirror compositionStarted 和阅读即时 ref。拒绝时不改设置、不排队重放，输入结束后需明确再次操作。查询输入不属于这三个控件原有的停用条件，仍可正常调整显示；已有未提交阅读文字在未组合输入时也沿用原行为。

[App](../src/App.tsx) 是唯一改变的原有执行文件，另新增 [七项回归](../tests/browser/sourceDisplayComposition.spec.ts)。不改低层 CodeEditor、文档、选区、撤销步骤、预览或草稿格式。旧代码见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/174543c134ae49243218b419c8849391e4cc8b0d/src/App.tsx)。

## 实际检查与失败保留

| 阶段 | 结果与边界 |
| --- | --- |
| 执行前构建 | TypeScript／Vite 通过（0.701 秒） |
| 首次旧版检查 | 3 次失败（1.100 秒），均为 Chromium 运行文件不存在，未执行产品断言；原报告与轨迹保留 |
| 浏览器准备 | 核对三种运行文件均缺失后，安装当前匹配版本（70.292 秒），三种实际启动／关闭通过（9.469 秒）；Chromium 153.0.8010.12、Firefox 155.0、WebKit 26.6 |
| 有效旧版反证 | 同一三条源码路径在独立新目录运行，3 次均因实际设置变化失败（7.798 秒），不是复写首次启动失败 |
| 修复后构建 | 通过（0.638 秒） |
| 正式包专项 | 三引擎 54 次全部通过（22.543 秒），每引擎 18，6 workers／fullyParallel／零重试／零跳过／零 flaky，原 30 秒时限 |

正式包使用新构建和独立 4174 服务、不复用旧服务，沿用 retain-on-failure；旧版反证显式 trace:on。新测试从有效反证到最终专项字节一致，最终专项前后十个源码身份文件保持一致；原有 217 执行文件中只改 App，CodeEditor、核心、依赖和配置保持。没有重跑完整单元、完整开发／生产、大资源或独立 EPUBCheck。

精确范围：sourceDisplayComposition 七项 × 三引擎为 21 次；sourceZoom 三项、sourceWrapping 四项、sourceWhitespace 三项完整运行，共 30 次；sourceSelection 只选 emoji 选区／redo／布局／折叠的一项，共 3 次。前四个文件完整运行，不是五个文件全跑，亦不累计成新的全量覆盖。

## 新增场景与验证边界

六个拒绝场景为三个控件 × 源码／阅读组合输入；第七项是查询组合期间仍可调整全部三个控件的正向验证。一次 evaluate 中先发组合开始事件，再通过真实 select value／change 或按钮 click 事件进入处理器，确认触发前控件可用。字号同时核对内容、滚动区和行号的实际字号；换行核对真实 class，空白显示核对空格／Tab 装饰，不只检查控件值。

场景建立真实 insert→undo 的 redo 分支，使用带 UTF-8 BOM／CRLF 的 XHTML；模拟源码组合前折叠为光标，避免 CodeMirror 自身对人工多行选区的替换影响。拒绝及输入结束后核对源码、光标／选区统计、版本、历史、预览正文及 srcdoc、未提交阅读文字保持；拒绝后核对原输入节点与 iframe 仍连接，结束后再次核对原输入节点连接。明确重试后显示配置实际生效。最后下载精确字节并执行 redo／undo，核对原 BOM／CRLF 分别保留。新项捕获目标渲染警告、页面异常及 update-listener 错误。

这些是受控事件和显示重配验证，没有逐项独立断言焦点保持，也没有输入真实系统候选文字。真实中文 IME、Mac／Safari、物理操作及后台生命周期仍待人工验收。阅读缩放、其他控件和查询本身的输入规则未扩大；没有新增格式修改或数据恢复承诺。此次局部保护不解释 [P0](PROJECT-STATUS.md) 的自然 React 警告或轨迹合并超时，也不改写原完整诊断失败。

## 本机留存

/private/tmp/epub-round38-* 分别保留运行文件缺失、安装／预检、有效反证、构建、最终专项、精确范围及独立汇总，另留旧 App、新测试快照和最终源码身份。临时目录的旧执行器已被清理，本轮从此前忽略归档中按散列恢复小型执行器／配置后使用新前缀，不依赖丢失的临时文件继续声称旧证据仍存在。

结果在 test-results-diagnostics/round38-display-{before,before-ready,production}。三份启动失败与三份有效反证 trace 均保留，独立核对六份 ZIP 的成员 CRC 通过；CRC 只说明证据文件完整，不改变源失败。书籍、下载、日志和轨迹不推送 GitHub；同盘归档不是异地备份。

忽略的 local-evidence/source-display-composition-round38-20261031/ 保存 60 个载荷文件／4,781,741 字节，复制前后逐文件大小／SHA-256 一致，另行独立读回复核通过；六份失败 ZIP 的成员 CRC 通过。清单 SHA-256 为 8e3bedcf1221a83385526e3f2272a39515bb844b90381cb717e10096fc55bd59，同级 -verification.json 保存复核。复制完整不改变启动失败或有效旧版失败的结果。
