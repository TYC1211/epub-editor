# 轨迹写入端的待写状态采样

2026-11-06，第四十六轮。执行前提交为 [f31207b](https://github.com/TYC1211/epub-editor/commit/f31207ba41290e607c1cfec1872e2b6a22edc488)。[第四十五轮](RESOURCE-TRACE-TIMELINE-20261106.md) 已量出实际资源用例的写出重叠。本轮让后续取证能同时看到采样时写入端的待写状态。

## 字段与口径

显式 [ZIP 观察器](../scripts/trace-zip-progress.cjs) 的 250ms progress 行按需增加两项。writerNeedDrain 取自 Node Writable 的布尔状态，表示采样时流是否仍标记需要 drain。writerBufferedBytes 取自字节模式 Writable 的 writableLength，记录尚未完成的 ZIP 字节，包括正在写入和排队的部分。支持的 false 和 0 原样记录；对象模式不记录字节字段，因为其长度按对象计数。

这两个读数不改变写入、回调或流动顺序。瞬时状态可能发生在两个采样点之间，且 end 开始后，即便还有待写字节，writerNeedDrain 也可能为 false。它们不能单独判定慢盘、持久写入、输出停顿持续时间或历史超时根因。判读时可同时看 writerBytes、outputEnded 和 writerFinished，时间对齐沿用 [第四十四轮](TRACE-ZIP-TIMELINE-20261106.md)。

## 定向验证

| 阶段 | 结果 |
| --- | --- |
| 旧观察器反证 | 受控慢写入单项失败（0.851 秒）。已有 progress 行，缺少 writerNeedDrain 和 writerBufferedBytes。 |
| 修正后首次工具自检 | [traceZipProgress](../tests/traceZipProgress.test.ts) 9 通过／1 超时，完整单文件首次未通过。慢写入采样为 true／41 字节。延迟关闭场景原日志已在约 0.708 秒关闭，期间两条采样均为 false／0；Vitest 报该用例耗时约 314 秒、触发 5 秒时限，外层命令计时约 4.577 秒。计时差异原因未确定，原结果保留。 |
| 仅复验受影响项 | 代码和测试字节保持，原 5 秒时限下仅复验延迟关闭，1 项通过（1.676 秒）。两条样本为 false／0，原 455 字节 ZIP 与首次同用例整包 SHA-256 一致，CRC 通过。未重跑整组。 |
| 独立流对照 | 从第四十五轮一个已留存的 WebKit 小输入重放 test.trace（82,229 解码字节），普通文件、受控慢文件和对象出口生成的三个 8,233 字节 ZIP 的整包 SHA-256、成员 CRC 和解码字节一致（命令 1.643 秒）。慢文件采到两次 true／40 字节，对象出口采到两次 true 且省略字节字段。另以 Node 原生 Writable 确认 end 后 false 可与 4 个待写字节同时出现。 |
| 构建与 Chromium 集成 | 构建通过（0.839 秒），10 个正常发布文件逐字节一致。正式包 Chromium CRLF 小用例 1 次通过（2.385 秒，零重试）。最终 ZIP 含 36 个成员，CRC 与计数通过，创建到关闭约 29ms，未达到周期采样间隔。 |

慢写入读数来自受控场景。本轮未运行大资源浏览器用例或全量；历史并发超时与自然 React 警告仍见 [项目进展](PROJECT-STATUS.md)。

## 本机证据

旧版反证、首次 9／1、单项复验、独立对照、Chromium 报告、原始日志及小型产物保存在忽略的 `local-evidence/trace-writer-pressure-round46-20261106/`。显式启用方式见 [观察器说明](TRACE-ZIP-PROGRESS-20261031.md)。

归档含 109 个载荷文件，共 1,646,612 字节。逐文件读回复核及 52 份小型 ZIP 的成员 CRC 通过，清单 SHA-256 为 `628ad48fb9ca51ba6b4eb20dcc3d17650f01c1559a9753a737e45e0e7a860c54`。

## 第一百九十八轮 捕获采样间的写入等待

2026-12-12。本轮从第六十轮的 459 次采样均未读到 `writerNeedDrain=true` 出发，补测两次采样之间可能发生的写入等待。使用原有的显式 preload 启用观察器。[第六十轮结果](RESOURCE-TRACE-SIX-WORKERS-20261109.md#实测) · [启用方式](TRACE-ZIP-PROGRESS-20261031.md#启用与读取)

在 Playwright 使用的单目的地 `pipe` 中，当 ZIP 输出发出 `pause` 且目的流的 `writableNeedDrain` 为 `true` 时记下起点。目的流发出 `drain` 时累计一次完整等待。若输出 `end`、写入流 `finish`、解除绑定、任一流出错或关闭时仍未收到 `drain`，则单独记录截至该事件的等待时长。`resume` 可能在 `drain` 之前出现。

`progress` 及输出、写入流的结束事件沿用原日志行，按需附带 `writerDrainWait`。在同一 `pid` 和 `zipID` 内读取最后一条可用记录。若进程在写入期间停止，统计以最后一条记录的时刻为准。时长单位为毫秒，按事件在 Node 内被观察到的时刻计算，包含事件循环调度时间。磁盘持久化、ZIP 创建前的准备和写入关闭后的输入清理仍需单独取证。

| 字段 | 口径 |
| --- | --- |
| `completedCount`、`completedMs`、`longestCompletedMs` | 从 `pause` 等到 `drain` 的次数、累计时长及单次最长时长 |
| `activeMs` | 采样时尚未结束的等待已持续多久，无活跃等待时为 `null` |
| `interruptedMs` | 终止时未等到 `drain` 的区间已持续多久，无此类区间时为 `null` |

旧日志和无法读取 `writableNeedDrain` 状态的写入流省略 `writerDrainWait`。

### 验证结果

执行基线为 `fd6b7d8` 加本机工作区改动。Node 26.15.0、Playwright 1.63.0、Chromium 153.0.8010.12、macOS arm64。

- `npm test -- tests/traceZipProgress.test.ts` 通过 11 项自检。首版短时用例在旧观察器下因缺少等待统计而失败。最终用例的两次等待合计 32.085 毫秒，最长 16.081 毫秒，期间没有定时采样。启用与未启用观察器生成的 ZIP 大小和 SHA-256 一致，成员原文和 CRC 均通过。另核对了仍在等待、正常 `drain` 和原写入错误时的日志。[自检代码](../tests/traceZipProgress.test.ts)
- `npm run build` 通过。按上述方式启用观察器后，使用 `playwright test --config=playwright.production.config.ts tests/browser/resourceLimits.spec.ts:180 --project=chromium --workers=1 --trace=on` 运行正式包用例。1 项通过，零失败、跳过和重试，整条命令耗时 45.7 秒。最终 ZIP 从绑定到关闭为 13.187 秒。52 次定时采样中 `writerNeedDrain=true` 为 0。关闭日志记录到 17 次完整等待，合计 8.878 毫秒，最长 1.553 毫秒，无截记区间。[资源用例](../tests/browser/resourceLimits.spec.ts#L180)
- 最终 ZIP 为 382,401,488 字节，139 个成员的 CRC 全部通过。解码总量 536,648,132 字节，与观察器的输入计数相同。原始报告、日志和轨迹在忽略目录 `local-evidence/trace-drain-wait-round198-4g4UsF/`。

本轮浏览器检查覆盖一个原超时配对。历史并发超时的根因，以及自然 React 警告的栈和触发步骤，仍待定位。[P0 记录](PROJECT-STATUS.md#p0下一轮先解决)
