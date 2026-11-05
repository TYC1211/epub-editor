# 轨迹文件关闭前的进度采样

2026-11-06，第四十一轮。执行前提交为 [4b492c5](https://github.com/TYC1211/epub-editor/commit/4b492c50ba4ce07a320e18b2a0b804c094548478)。本轮补齐显式轨迹观察器在写入完成到文件关闭之间的采样。

## 行为与边界

当前 Playwright 1.63.0 的多输入合并在文件 writer 发出 close 后才开始清理临时输入并完成。原观察器会在 ZIP 输出流正常关闭或 writer finish 时停止定期采样，文件描述符若仍在关闭，日志只有事件前后两个端点。

[观察器](../scripts/trace-zip-progress.cjs) 现在为启用了自动关闭且未禁用管道自动结束的 fs.WriteStream 保留 250ms 采样，直到 writer close 或出错。若流不发 close 事件，发现已关闭时也会停止。输出流提前关闭、错误及其他 writer 原有停止条件继续适用。进度行增加 outputEnded 和 writerFinished，可与已写字节一起区分仍在输出、等待 writer 完成及等待关闭。工具不接管文件关闭，也不测 close 之后清理临时输入的耗时或存储介质的耐久写入。

## 定向验证

| 阶段 | 结果 |
| --- | --- |
| 旧观察器反证 | 同一新增用例 1 次失败（1.800 秒）。真实文件 writer 的 close 经受控延迟后在 finish 约 702ms 后发生，中间 0 条 progress。最终 455 字节 ZIP 与同用例基线的整包 SHA-256 相等，全部成员 CRC 通过。 |
| 修正后工具自检 | [traceZipProgress 单文件](../tests/traceZipProgress.test.ts) 9 项通过（3.563 秒）。受控场景先出现 output-close 与 writer-finish，后在 ZIP 创建后 250.404／501.573ms 记录两条 progress，两个新增标记均为 true，writerBytes 为 455。writer-close 在 704.080ms 发生，此后没有 progress。最终 ZIP 的字节、SHA-256 与旧观察器相同，全部成员 CRC 通过。 |
| 构建与真实 worker | 构建通过（1.419 秒），正常发布目录的 10 个文件逐字节身份一致。正式包 Chromium 的 CRLF 导入、编辑和下载 1 次通过（命令 2.264 秒，实际 1 worker，零重试，原 30 秒用例时限）。启用 trace:on，最终 ZIP 含 38 个条目、解码 1,624,311 字节，文件为 1,328,823 字节，成员 CRC 与观察器计数核对通过。 |

真实 worker 的最终 ZIP 创建后 32.106ms 即记录 writer-close，短于一次采样间隔，受控文件关闭延迟由工具自检覆盖。源码与依赖身份、正式包字节及自检前后事件顺序另行核对。本轮未启动其他浏览器、资源用例或全量套件。第 12／33 轮的历史超时未被重新判定，未取得自然 React 警告调用栈，见 [P0](PROJECT-STATUS.md)。

## 来源与本机证据

[观察器原使用说明](TRACE-ZIP-PROGRESS-20261031.md)、[第 33 轮失败阶段](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md)、[第 40 轮离线回放](TRACE-MERGE-REPLAY-20261106.md)。原始失败、最终日志、运行身份和指定小型产物保存在忽略的 `local-evidence/trace-writer-close-round41-20261106/`。

归档含 84 个载荷文件，共 1,701,508 字节。逐文件读回复核及 40 份小型 ZIP 的成员 CRC 检查通过，清单 SHA-256 为 `1fecb1b94563bb3e73a15d3f71c9ba75c600847d09bfd09b03bc242f55569e50`。
