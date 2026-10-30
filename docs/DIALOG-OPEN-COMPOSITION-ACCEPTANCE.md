# 辅助对话框显式入口的即时输入保护

日期：2026-10-30，第二十六轮。执行前提交为 [d4ac49e](https://github.com/TYC1211/epub-editor/commit/d4ac49efd8d9641654ff6495340800d47aab7805)。本轮只修改 App 中辅助窗口的显式打开入口，版本 0.3.0、依赖、对话框内部行为、源码补丁、草稿结构、资源预算及测试时限不变。

## 问题与修复

书籍目录、书籍信息、本地草稿、原文对照的按钮此前直接修改 open 状态，没有统一检查三类即时输入。目录和提示条“查看本地草稿”仅检查 busy，其余按钮仅检查 React 源码／阅读组合状态；查询组合状态及 React 状态尚未提交时的实时标记仍可能漏过。

旧版仅运行 Chromium 的 query-info 一项有效反证：查询 compositionstart 与书籍信息 click 同任务到达后，打开窗口数由 0 变为 1；查询、源码、光标／选区及 redo 当时保持。没有逐项取得其余十一条矩阵路径或备用草稿按钮的旧版反证，不能将十二项都称为旧版失败。

五个显式按钮现共用 openDialog：先检查 busy、源码／阅读／查询的 React 组合状态和对应实时标记，再设置四种目标的 open。停用状态也同步三类组合输入。拒绝时不打开窗口或更新提示，输入结束后不自动重放；用户可重新点击。正常 edit=true 的未提交阅读文字不作为阻断，原来的只读查看和关闭行为保留。

五处为顶栏目录／信息／草稿、提示条备用草稿、源码栏原文对照。自动发现可恢复草稿的异步提示保留独立原路径，本轮不将它归入已完成的输入保护；保存、恢复、删除、导出和源码工具的核心处理未改动。

原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/d4ac49efd8d9641654ff6495340800d47aab7805/src/App.tsx)，修改见 [当前 App](../src/App.tsx)，新回归见 [对话框输入矩阵](../tests/browser/dialogComposition.spec.ts)。本次入口修复不作为历史自然 React 警告或其他恢复波动的根因解释。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版反证 | 仅 query-info Chromium 一项失败（命令 7.594 秒），观察到实际弹窗，原日志和轨迹保留 |
| 最终构建 | TypeScript／Vite 通过（命令 0.577 秒） |
| 最终正式包筛选专项 | 三引擎 72 次全部通过（命令 28.845 秒），每引擎 24；6 workers／fullyParallel／零重试／零跳过／零 flaky，原时限与 retain-on-failure |

正式包使用新构建、独立 4174 预览、不复用服务。范围为 dialogComposition 新十二项 36 次、bookInfo 两项 6 次、navigation 两项 6 次、comparison 两项 6 次、bookDialogLifecycle 四项 12 次，以及 draftPanelLifecycle 两项 6 次。前五文件完整运行，草稿生命周期仅筛迟发 close 和原生 close／Esc／busy 场景；未收集十二次恢复循环及八次刷新恢复的慢压力场景，不是六文件全跑或完整应用回归。

新矩阵为源码／阅读／查询三输入 × 目录／信息／草稿／原文对照四目标。每项先建立真实 redo 分支；源码域收起选区保留单光标，阅读域保留未提交文字，查询域保留当前章节唯一结果并等阅读高亮完成后再记录基准。随后同任务发出 compositionstart 与原按钮 click，核对 dialog[open] 数量、焦点、查询／活动结果、pending、源码、光标、选区、视图和历史不变；输入结束不重放，再实际打开／关闭窗口，取消 pending 后核对完整 CRLF 源码及真实 redo／undo。

备用“查看本地草稿”按钮静态接入同一函数和停用条件，没有额外制造存储错误来独立验收该入口。新增用例捕获目标渲染警告、页面异常和 CodeMirror listener 错误。原窗口正常用例仍检查只读对照、目录定位、迟发／原生关闭、忙碌取消与部分原书导出资源字节；这些字节断言不等于独立规范验收。

本轮没有运行单元套件、大资源、完整开发／生产或独立 EPUBCheck，也没有重跑慢恢复压力场景。事件级组合输入与 Playwright WebKit 不替代真实中文输入法、Mac／Safari 或移动设备；自动恢复提示的输入时机仍是独立边界。旧版一项失败及此前各轮结果保留，其他人工待办见 [项目进展](PROJECT-STATUS.md)，后续继续按 [测试方案](TESTING.md) 有界推进。

## 本机记录

原始输出为 `/private/tmp/epub-round26-{preflight,dialog-before,build,dialog-production}-20261030.*`，另留修复前 App／测试、配置及最终源码身份。新增测试在旧版与最终专项间字节一致；最终身份覆盖 App 和六个测试文件。

忽略的 `local-evidence/dialog-open-round26-20261030/` 保存 42 个载荷文件／2,756,267 字节，复制前后及副本逐文件核对；1 个失败轨迹 ZIP 的结构和成员校验通过。清单 SHA-256 为 `74d12255186bf773aaa67cafeb479939ac9d3df0b829605fa39a6b5a93285d13`，独立读回复核另存同级 `dialog-open-round26-20261030-verification.json`。书籍、导出、日志与轨迹不上传；同盘副本不是异地备份，复制完整不改变原始结果。
