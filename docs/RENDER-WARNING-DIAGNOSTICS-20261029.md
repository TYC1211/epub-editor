# 渲染警告取证与跨浏览器堆栈捕获

日期：2026-10-29，第十二轮。执行前提交为 [f4d4c93](https://github.com/TYC1211/epub-editor/commit/f4d4c933d0857a748d6c15da65c1e04ab946c218)。本轮只修改测试监测，应用源码、依赖、草稿结构、资源预算与版本 0.3.0 不变。**自然警告尚未取得调用栈，未作推测性产品修复。**

## 已交付的监测改进

此前 `editor.spec.ts` 与 `bookInfo.spec.ts` 没有针对渲染期更新的断言；本轮补齐，并将阅读位置、编辑、书籍信息三个流程共用 [捕获方法](../tests/browser/renderWarnings.ts)。监听与初始化脚本均在导航之前注册，发现警告时附加用例诊断并使测试失败；原有行为断言与超时保持。

原捕获器只打印 `Error.stack`，再按错误消息中的标记过滤。Firefox 实测堆栈文本不含该消息，导致堆栈漏收。本轮把标记作为独立参数输出。受控旧／新捕获探针均按预期失败 1 项，旧附件无标记、新附件保留标记与堆栈；最终公共方法在 Chromium、Firefox、WebKit 的三个受控探针也均拒绝警告并保存堆栈。这些是假警告注入的监测反证，**不是自然问题复现或三个产品失败**。

## 各阶段实际结果

| 阶段 | 范围与结果 |
| --- | --- |
| 初次 Firefox 专项 | editor 18 项通过（9.4 秒），未复现自然警告 |
| 限定重复诊断 | 同一文件 5 轮、90 次通过（40.4 秒），不是新增 90 个用例 |
| 全量轨迹开发诊断 | 966 次，959 通过／7 超时（命令 783.463 秒）；6 workers／fullyParallel／零重试，`trace: on`，完整未通过 |
| 最终有限三引擎专项 | 120 次全部通过（90.717 秒），每引擎 40、6 workers／零重试；使用原 `retain-on-failure` 与本机临时服务端探针 |
| 正式构建 | TypeScript 与 Vite 通过，含测试与公共捕获方法类型检查 |

全量轨迹阶段使用当时的编辑／阅读位置捕获候选版本；发现 BookInfo 线索后才提取公共方法并扩展书籍信息监测。最终 120 次专项与构建使用四文件共享方法版；专项分为 editor 54、readingPosition 51、bookInfo 6、resourceLimits 9 次，覆盖新增监测与原超时资源范围；不抵销前述完整轨迹诊断失败，也不替代完整普通开发／生产回归。各阶段覆盖有重叠，不能累计为新增完整覆盖。

## 完整诊断仍然失败且取证不完整

七个超时均在 `resourceLimits.spec.ts`：Chromium 与 Firefox 各为第 118／180 行，WebKit 为第 118／147／180 行。实际错误为 `Test timeout of 30000ms exceeded`。原慢测试规则未修改；没有延长时限、减小资源或放宽断言。有限专项中的同范围通过，不能据此把完整诊断失败全部归因于环境或轨迹开销。

JSON 报告只有 959 份 trace 附件映射，读取了其中 112,962 条真实 `type=console` 事件，没有匹配到目标 React／Dexie 消息；扫描器严格返回 `incomplete`。其余 7 个输出目录虽有 `trace.zip`，但均无法作为有效 ZIP 打开，大小约 227–335 MB，原样保留；不伪造映射或计为完整可用轨迹。

同次 **Vite 服务器日志实际有 1 条 App／BookInfo 渲染警告及 2 条 Dexie 重新打开数据库提示**。不能因可读轨迹未匹配就抹掉终端事实，也不能将其与上一轮 App／ReadingPreview 警告归为同一成因。Dexie 提示本身不证明保存失败或数据损坏。

## 临时服务端探针与验证边界

为核对日志链路，另用本机临时 Vite 插件，在原 App 入口前增加可信诊断模块，显式等待 Vite client 模块求值，保留原 `console.error`。模块生成文档 pageID，目标警告另经本机热更新连接记录原始堆栈、参数摘要及 URL。受控 Firefox 检查已确认 HTML 顺序、probe-ready、警告 pageID 与原始调用栈；它与自然日志使用不同文件。

最终 120 次专项使用此探针，没有记录新的自然渲染警告。探针改变了诊断配置，受控通过也不保证已覆盖所有晚到／关闭阶段消息；**本轮仍未获得自然警告的具体调用栈或最小复现**。插件和扫描器仅使用本机开发连接取证，未改产品，代码与配置保留在证据副本中。

## 本机证据副本

项目内 `local-evidence/render-warning-round12-20261029/` 保存本轮输出、失败／受控反证、JSON、轨迹、扫描报告、日志、临时配置／工具及最终测试源码，共 **1,410 文件／6,523,570,200 bytes**，另有清单和散列文件。完整诊断时期的两个测试源码另按执行清单散列核对保存，与后续公共方法版本区分。

源文件复制前后与副本的大小／SHA-256 一致，副本二次读回及另行独立核对通过；原 `failed`／`passed` 状态保留，归档 `verified` 只说明复制完整。清单 SHA-256 为 `d306635ee616a99cd34396a70741b6ee731e505ae4b5f2104f94b49e9449e208`。外层复制与独立复核记录另留 `local-evidence/render-warning-round12-20261029-verification.json`。

主要原始入口为 `/private/tmp/epub-round12-full-traced-20261029/`、`epub-round12-trace-scan-20261029.json`、`epub-round12-unmapped-trace-scan-20261029.json`、`epub-round12-probed-scope-20261029.json` 和两份 `epub-round12-server-probe*-20261029.jsonl`。所有执行器和精确来源清单同时保留在归档的 `execution-inputs/` 中；首次临时探针筛选无用例的准备错误也留日志，不作为产品反证。

这是同盘本机留存，不是异地备份或全部历史归档。书籍、日志、轨迹、临时探针与本机副本不上传 GitHub。本轮没有重跑完整单元、生产或独立导出 bytes／EPUBCheck；已有结果按各自时点保留，不借旧报告覆盖新输出。

## 下一步与来源

P0 继续取得自然警告的用例、引擎、真实调用栈和最小复现，并单独核对全量轨迹超时／残缺文件的原因。保留本轮候选线索与观测缺口，取得证据后再确定产品修复。真实阅读器、输入法、Safari、剪贴板权限、Firefox 自然恢复、大资源／低配性能及长期存储仍待人工验收。

当前改动见 [编辑流程](../tests/browser/editor.spec.ts)、[阅读位置](../tests/browser/readingPosition.spec.ts)、[书籍信息](../tests/browser/bookInfo.spec.ts) 和公共捕获方法。旧来源见 [执行前编辑测试](https://github.com/TYC1211/epub-editor/blob/f4d4c933d0857a748d6c15da65c1e04ab946c218/tests/browser/editor.spec.ts)、[执行前阅读位置测试](https://github.com/TYC1211/epub-editor/blob/f4d4c933d0857a748d6c15da65c1e04ab946c218/tests/browser/readingPosition.spec.ts)。上一轮的 966 次通过与警告事实见 [第十一轮](DEVELOPMENT-ACCEPTANCE-20261028.md)，最新优先事项见 [项目进展](PROJECT-STATUS.md)。
