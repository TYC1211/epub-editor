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
