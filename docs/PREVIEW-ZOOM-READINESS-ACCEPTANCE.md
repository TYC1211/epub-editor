# 预览就绪前的阅读缩放修复

日期：2026-10-29，第十四轮。执行前提交为 [23baa39](https://github.com/TYC1211/epub-editor/commit/23baa3932a4c01bedcdaa76ac8ddd096f9e722bb)。本轮修复一个缩放命令丢失路径，并只读分析旧轨迹保存失败；**没有定位自然 React 警告的根因，也没有将旧完整诊断改为通过。**

## 问题与最小修复

子预览已经完成初始化，但首个位置确认尚未到达父页时，父组件仍标记为 loading。此时用户选择 125%，原缩放 effect 会丢弃命令；位置确认随后只更新就绪状态，不重新执行这个 effect，导致下拉框显示 125%，正文仍为 100%。

本轮只移除父组件对缩放发送的 loading 限制。已有消息桥在初始化完成后会应用缩放并保留可见位置，初始化待完成时会更新 pending.zoom；没有有效 document 时 send 仍拒绝发送，新帧初始化则读取最新缩放。重复 init 的幂等逻辑和窗口／opaque origin／频道认证保持原有实现。应用版本、依赖、草稿结构和资源预算不变。

原实现见 [执行前 ReadingPreview](https://github.com/TYC1211/epub-editor/blob/23baa3932a4c01bedcdaa76ac8ddd096f9e722bb/src/components/ReadingPreview.tsx)，修复见 [当前组件](../src/components/ReadingPreview.tsx)。[新增回归](../tests/browser/previewZoomReadiness.spec.ts) 只延迟当前帧通过认证的 position 报告，不伪造来源；通过子帧原生 postMessage 释放，再检查实际缩放、后续 150%、源码备份和撤销／重做状态。

## 实际验证范围

| 阶段 | 结果与边界 |
| --- | --- |
| 修复前 Chromium 反证 | 新增场景 1 次失败（命令 6.981 秒）：父页已就绪后实际 zoom 仍为 1，期望 1.25；日志与有效失败轨迹保留 |
| 相关单元 | previewBridge、readingPosition 两文件 22 项通过（命令 0.487 秒）；不是完整单元回归 |
| 正式构建 | TypeScript／Vite 通过（命令 0.587 秒） |
| 正式包三引擎专项 | 60 次全部通过（命令 19.515 秒），每引擎 20；6 workers、fullyParallel、零重试／跳过／flaky，原时限与 retain-on-failure |

正式包专项分为新就绪缩放 3 次、原 zoom 6 次、readingPosition 51 次。覆盖就绪空隙、普通缩放、切章／导出资源字节、位置恢复、重复初始化、手动滚动和定位；使用新构建、独立 4174 预览、不复用服务。它不替代完整开发／生产回归，也不是完整 EPUBCheck 或真实设备验收。

新增场景是有控制的消息延迟反证，证明该空隙中的命令丢失；不能将其解释为已查明所有 Firefox 自然恢复波动。修复前诊断服务没有记录自然 React 警告；本轮未继续重复自然场景或运行全量轨迹。

## 第十二轮七次超时的后续只读定位

原完整诊断仍为 **959 通过／7 timedOut**。本轮不重跑，只检查原 JSON、七份末尾 summary、残缺 ZIP 头尾及本机 Playwright 1.63.0 的保存实现，证据将失败阶段收窄至**最终轨迹打包／合并的独立 30 秒时限**：

- 七例 JSON 均保留 test.slow 标记与 90 秒 test timeout，实际唯一错误是无 fixture／hook 名称的 30 秒超时；没有 trace 附件，七份用例末尾 summary 均存在。
- 框架给最终 tracing.stopIfNeeded 单独使用项目的 30 秒时限，不继承 slow 的 90 秒；普通 after-hooks 则取两者较大值。合并完成后才注册 trace 附件。
- 七份最终 ZIP 均有本地文件头，但缺少可识别的目录结束记录（EOCD），不能打开；ZIP 最后写入时刻减去用例开始时刻，再减去 JSON 报告时长，约为 30.0–30.6 秒，仅作辅助佐证。未解压、修复或恢复其中事件，也没有重新扫描其余 959 份轨迹。

这是由产物和框架路径共同支持的阶段定位，**不是恢复了当时运行调用栈，也没有证明合并为何变慢**。未将 CPU、磁盘、并发、浏览器或资源规模认定为原因。原执行清单保留 lockfile／源码身份；本轮才采集的已安装框架文件散列不能冒充当时逐文件身份。原资源测试及 fixture 与原清单散列一致；未改资源大小、断言、时限或轨迹配置。

## 证据与后续

本轮原始记录为 `/private/tmp/epub-round14-zoom-{before,unit,build,production}-20261029.*`、源码身份清单，以及 `epub-round14-trace-stage-analysis-20261029.json`／同名 Python 脚本。旧失败来源继续留在 [第十二轮记录](RENDER-WARNING-DIAGNOSTICS-20261029.md)，本轮分析不取代或修复那些残缺文件。

本机副本与清单位于 `local-evidence/preview-zoom-round14-20261029/`，43 份载荷文件／2,146,606 bytes，另有清单及散列文件。源文件复制前后、逐份副本及独立读回复核通过，清单 SHA-256 为 `3effbeedad8710237a5618cd3cf80b21a042830413fa814f2668abe9ad19e959`；外层复核另留同目录旁的 verification.json。旧的大型残缺轨迹沿用第十二轮副本，没有再次复制。不上传书籍、日志或轨迹；同盘留存不是异地备份，复制完整也不等于原检查通过。后续继续用 [本机诊断入口](RENDER-WARNING-LOCAL-PROBE-20261029.md) 收集自然警告的真实堆栈，并单独调查轨迹合并耗时。真实阅读器、IME、Safari、剪贴板、长期存储等边界见 [项目进展](PROJECT-STATUS.md)。
