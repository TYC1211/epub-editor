# 轨迹保存的跨进程时间轴

2026-11-06，第四十四轮。执行前提交为 [0ad3f20](https://github.com/TYC1211/epub-editor/commit/0ad3f20fe2f5c247afc3c7e2ad0021b16d831afb)。[第四十三轮](TRACE-MERGE-CONCURRENCY-20261106.md) 在离线条件下量出了并发重压缩开销。本轮为实际 worker 的轨迹日志补上可按同一主机时间对齐的字段。

## 记录与读取

显式 [ZIP 观察器](../scripts/trace-zip-progress.cjs) 每条 JSONL 新增数值 observedAtEpochMs，为 Unix 毫秒。同一次 performance.now() 采样分别加进程 timeOrigin 和减原局部起点，得到新时间戳和原 wallElapsedMs，均按 0.001ms 取整。时间取自日志序列化和追加之前。字段仅随显式观察器输出，普通运行、ZIP 数据和 250ms 采样间隔沿用原设置。

同一次运行用新日志，将 Playwright 报告中的 trace 附件路径与 output-bind 的 targetPath 对应，再按 pid／zipID 配对 writer-close。没有 ZIP 的进程事件按 pid 区分。跨进程比较用 observedAtEpochMs，同一 ZIP 持续时间仍看 wallElapsedMs。文件的物理追加顺序可能晚于采样顺序；缺行、残缺行或缺少 close 时只能分析已记录的范围。报告 workerIndex 与操作系统 PID 分别记录，测试 duration 也不包含独立的最终轨迹保存槽。

这是同一主机进程启动时对齐的近似墙钟。启动之间发生系统校时会改变进程间偏移，小差值不宜当作确定的先后顺序。记录小数位和同 ZIP 两种时间差的舍入一致性不能作为跨进程绝对精度。output-bind 至 writer-close 只覆盖这段观察到的写出窗口，之前的准备和之后的清理另计。

## 定向验证

| 阶段 | 结果 |
| --- | --- |
| 筛选准备 | 首次筛选未匹配用例，10 项跳过，无有效断言；保留原日志。 |
| 旧观察器反证 | 仅运行新增双进程用例，1 次失败（命令 0.527 秒）。两进程 72 条共享日志均无新字段，原输出 ZIP 与用例基线的 SHA-256 一致。 |
| 工具自检 | [traceZipProgress](../tests/traceZipProgress.test.ts) 单文件 10 项通过（命令 3.792 秒）。双进程通过受控文件关闭门控确认重叠，两份 455 字节 ZIP 与旧版基线 SHA-256 一致，成员 CRC 通过。 |
| 构建与真实 worker | 构建通过（0.634 秒），10 个正常发布文件的大小和 SHA-256 一致。正式包 CRLF 导入、编辑和下载用例在 Chromium 由两个 worker 各执行一次，两次通过（命令 2.241 秒，零重试、原 30 秒测试时限，显式 trace:on）。 |

真实 worker 的共享日志有 364 条记录。报告中的两份轨迹与不同 PID 的最终写出事件对应，分别有 38／37 个成员，成员 CRC 和 ZIP 输入／输出计数均通过。以较早的 output-bind 为起点，两段日志窗口为 0–21.329ms 与 0.381–23.906ms，按新字段估算重叠约 20.948ms。受控与真实记录分别按 pid／zipID 核对，两种时间差的最大差异均小于 0.002ms。

本轮使用小型用例核对同机对齐，没有运行资源用例、其他引擎或全量。历史日志没有新字段，不能回填或用本轮重叠解释历史超时。原 30 秒保存预算和自然 React 警告的待办见 [项目进展](PROJECT-STATUS.md)。

## 本机证据

准备日志、旧版反证、最终 JSON／JSONL、运行身份及小型输出保存在忽略的 `local-evidence/trace-zip-timeline-round44-20261106/`。使用方法沿用 [观察器说明](TRACE-ZIP-PROGRESS-20261031.md)。

归档含 103 个载荷文件，共 3,030,295 字节。逐文件读回复核及 50 份小型 ZIP 的成员 CRC 通过，清单 SHA-256 为 `875bc7befc80ccb61e0eab1e8daad27681578caaf6f8959911624d7066638fa5`。
