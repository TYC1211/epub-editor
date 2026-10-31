# 首次手动保存的即时源码输入保护

日期：2026-10-31，第三十九轮。执行前提交为 [16f0c6f](https://github.com/TYC1211/epub-editor/commit/16f0c6f4ba94a71c9e0dac2ea71d0c203a4e3c0f)。仅在 saveDraftNow 入口补查源码实时 compositionStarted；版本 0.3.0、依赖、600ms 自动保存延迟、草稿身份／格式／事务、重试和导出规则不变。

## 问题与修复

干净的内置示例尚无 draftSession 时，同一任务中先发生源码 compositionstart、再点击“保存草稿”，旧入口只看到尚未提交的 React 状态，会设置 manualSaveRequested。身份 effect 随后建立会话；[写入层的即时暂停](COMPOSITION-BACKGROUND-SAVE-ACCEPTANCE.md) 虽可阻止当时写入，却不撤销已接受的手动请求或身份，组合结束后仍会执行首次保存。

旧版仅运行 Chromium 桌面按钮一项，有效复现：输入前 origins／drafts／heads 均为 0、状态 idle、副本按钮 0；输入中三表仍为 0，但状态 pending、副本按钮已为 1；输入结束后没有再点击，三表各出现一条记录，状态 saved、副本按钮 1。独立核对原始字节与样本相同、身份指纹正确、草稿 schema／version 为 1、摘要一致，页面源码、选区／历史与预览快照保持。问题是拒绝时机与建档意图，不是已观察到的源码损坏或真实 IME 候选丢失。

修复在原 guard 后增加 editor.current?.view.compositionStarted，先拒绝，再进入 retry 或 manualSaveRequested 分支。被拒绝的首次手动操作不排队；明确重新点击后正常建档。查询组合期间按钮保存仍允许，Ctrl+S 原有输入保护保留。自动保存、effect 与 hook 不改，不取消已经合法开始的写入；实际编辑引起的自动保存仍照原规则执行。

见 [App](../src/App.tsx)、[新增回归](../tests/browser/sourceSaveComposition.spec.ts) 和 [执行前 App](https://github.com/TYC1211/epub-editor/blob/16f0c6f4ba94a71c9e0dac2ea71d0c203a4e3c0f/src/App.tsx)。原有 218 个执行文件中只改 App 的这一条件，另新增测试。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 执行前构建 | 通过（0.725 秒）；新增测试类型检查另通过（0.615 秒） |
| 旧版反证 | Chromium 桌面按钮单项失败（1.780 秒），断言止于输入中 pending 状态；此前已收集输入结束后的真实数据库附件，因此后续建档事实可独立核对。未把之后未执行的显式保存／备份断言当作旧版结果 |
| 修复后构建 | TypeScript／Vite 通过（0.662 秒） |
| 正式包筛选专项 | 三引擎 39 次全部通过（16.966 秒），每引擎 13，6 workers／fullyParallel／零重试／零跳过／零 flaky，原 30 秒时限 |

新正式包使用独立 4174 服务、不复用旧服务，沿用 retain-on-failure；旧版单项显式 trace:on。测试从有效反证到最终专项字节一致，最终专项前后 11 个执行文件的大小／SHA-256 保持。没有重跑完整单元、完整开发／生产、大资源或独立 EPUBCheck。

精确范围：sourceSaveComposition 新四项共 12 次；draftWriteFailure 三项完整运行共 9 次；readingImmediateComposition 只选 save-button 与 save-shortcut 两项共 6 次；drafts 只选自动保存恢复、未提交阅读文字恢复、配额失败重试、存储不可用四项共 12 次。前两个文件全跑，另两个仅筛选，不能将 39 次称为四文件或全量完整回归。相关失败注入不等于真实磁盘耗尽验收。

## 新场景与观测边界

四项分别为干净示例的桌面按钮、360×800 窄屏按钮、源码组合期间 Ctrl+S、查询组合期间按钮正向保存。开始前不编辑文档，只移动到光标，确认三表为空、没有副本按钮；单次 evaluate 发组合开始和原按钮／键盘事件，不直接调用 App 函数。Ctrl+S 保留原默认事件消费行为，查询场景确认查询文字未进入草稿。

使用受控时钟，每个观测阶段推进 800ms（750ms 加等待真实 digest 后的 50ms），覆盖既有 600ms 自动保存延迟；日志只旁观并等待已经启动的原生 digest Promise，返回原 Promise，不替换身份结果。origins／drafts／heads 在同一真实只读事务内读取，没有伪造数据库或写入结果。先把输入前、输入中和结束后的观测附加，再做断言，避免旧版早期失败掩盖后续写入事实。

三种源码拒绝场景在三引擎共 9 份附件中，三个阶段均为三表空、idle、副本按钮 0，源码、光标、选区、版本／历史、视图和预览保持；之后明确点击能产生唯一第 1 版草稿、正确三表身份与原始 UTF-8 样本字节，再推进 800ms 仍不重复写入，源码备份精确一致。后三步由已通过的断言证明，不伪装为拒绝阶段附件中另有记录。查询正向共 3 份附件在输入中／结束后均是相同的一组三表第 1 版记录，指纹和原字节独立核对，查询文字没有持久化。

新场景核对源码节点及 iframe 在拒绝结束后仍连接，查询场景还核对查询焦点；没有把全部场景都称为焦点验收。时钟窗口与人工事件不是实际系统候选、长时间存储或后台生命周期验证。本轮只为无会话且未编辑的首存路径取得旧版反证，不将其他三个新场景或已有会话的重试称为已取得旧版失败。

[P0](PROJECT-STATUS.md) 的自然 React 警告与轨迹合并超时不据此解释或关闭。真实 IME、Mac／Safari、阅读器、权限、大资源／低配性能及长期草稿回收仍待人工验收。

## 本机留存

/private/tmp/epub-round39-* 区分旧版单项、构建、最终专项与独立汇总，另留旧 App、新测试快照、精确筛选范围及最终源码身份。新输出在 test-results-diagnostics/round39-save-{before,production}，旧失败与三阶段数据库附件原样保留；独立检查失败 trace 的 22 个成员 CRC 通过，只证明证据 ZIP 完整，不改变用例失败。书籍、日志、轨迹和本机草稿不上传 GitHub。

忽略的 local-evidence/source-first-save-round39-20261031/ 保存 44 个载荷文件／1,825,844 字节，复制前后逐文件大小／SHA-256 一致，另行独立读回复核通过，1 份旧版失败 ZIP 的全部成员 CRC 通过。清单 SHA-256 为 2bc969999b5b176f05690c9911e64d776ed5c97d5088e8f09096bf06c8f79d4c，同级 -verification.json 保存复核；同盘留存不是异地备份，也不把原失败改为通过。
