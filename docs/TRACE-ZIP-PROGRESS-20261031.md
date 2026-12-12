# 轨迹 ZIP 合并进度观察器

日期：2026-10-31，第三十轮。执行前提交为 [a830055](https://github.com/TYC1211/epub-editor/commit/a830055a0009b9912cb69aa5277092cdcf838f77)。本轮新增显式 Node preload 工具和五项自检；应用源码、依赖、测试预算和压缩选项不变。没有复现或解释历史七次轨迹保存超时。

## 启用与读取

仅为需要观察的命令设置绝对 EPUB_TRACE_ZIP_LOG 和 preload；普通命令不启用。先准备与被测代码对应的正式构建，下面使用一个小用例演示，不自动运行资源或完整套件：

```bash
npm run build
mkdir -p local-evidence/trace-zip-progress
trace_progress_log="$(mktemp "$PWD/local-evidence/trace-zip-progress/run-XXXXXX")"
EPUB_TRACE_ZIP_LOG="$trace_progress_log" \
NODE_OPTIONS='--require=./scripts/trace-zip-progress.cjs' \
npx playwright test --config=playwright.production.config.ts tests/browser/editor.spec.ts \
  --project=chromium --grep 'imported CRLF source' --trace=on
```

日志路径保存在 trace_progress_log。父目录须已存在，每次使用新文件；已有文件会追加。先确认对应进程的 observer-ready，再按 pid／zipID 对照 source、entry、output、writer 阶段。没有 ready、出现 unsupported 或写盘错误时，不能以缺少进度记录判断底层 ZIP 操作未发生。

[观察器](../scripts/trace-zip-progress.cjs) 接入当前 Playwright 共享的 yauzl／yazl API，用后续 CommonJS 加载代理处理只读导出，并在实例流的 emit／pipe 观察事件。不新增 data／error listener，不提前启动流，不修改框架文件、参数、压缩选项或数据。preload 前已取得的原引用不会追溯包装；不支持的接口停止观测。日志写入失败停写并提示，不把日志失败作为原 ZIP 错误。

记录口径：inputBytes 是 addReadStream 输入实际发出的字节，在当前合并链路中属于解压后的条目数据，不含 addBuffer；outputBytes 是 ZIP 输出流发出的字节，不等于持久化字节。CPU 是当前进程在相应观察区间内的全部 CPU，包含其他并发工作和观察器开销，不能归因给某个 ZIP 或条目。250ms 采样从输出绑定到结束／关闭／错误，定时器 unref；绑定前通过事件记录观察，不承诺周期心跳。

日志还含队列数、活跃条目总数及最多八条明细、声明大小、耗时、错误和本机路径；名称最多 512、路径最多 2,048 个 UTF-16 代码单元。它不记录条目正文，但路径／名称仍可能含本机信息，留在忽略的本机目录。计量有额外开销，不能与无探针运行直接视为相同负载或据此宣称根因已确定。

2026-10-31 第三十四轮扩展：可额外启用 EPUB_TRACE_ZIP_SOURCES 保留输入硬链接；原三十轮数据不重写，后续用法与非快照边界见 [输入留存记录](TRACE-ZIP-SOURCE-RETENTION-20261031.md)。

2026-11-06 第四十一轮补充：自动关闭的文件 writer 会持续采样至 close，进度行增加 outputEnded 和 writerFinished。早期停采、受控验证与实测边界见 [文件关闭采样](TRACE-ZIP-WRITER-CLOSE-20261106.md)。

2026-11-06 第四十四轮补充：新记录含 observedAtEpochMs，与 wallElapsedMs 复用同一次采样。按 pid／zipID 区分事件，Unix 毫秒用于同机对齐。时间口径、文件追加顺序与两个 worker 的验证见 [跨进程时间轴](TRACE-ZIP-TIMELINE-20261106.md)。

2026-11-06 第四十六轮补充：进度行按需记录 writerNeedDrain 和字节模式的 writerBufferedBytes。采样只反映当前流状态，字段口径及受控检查见 [写入待写状态](TRACE-ZIP-WRITER-PRESSURE-20261106.md)。

2026-12-12 第一百九十八轮补充。`writerDrainWait` 汇总 ZIP 输出暂停到写入端 `drain` 的次数与时长，在原采样和结束事件中输出。[字段口径与验证](TRACE-ZIP-WRITER-PRESSURE-20261106.md#第一百九十八轮-捕获采样间的写入等待)

## 实际验证

| 阶段 | 实际结果与边界 |
| --- | --- |
| 首次工具自检 | 5 项为 2 通过／3 失败（3.453 秒）；只读导出不能直接替换，观察器记 unsupported，原 ZIP 工作仍继续，原日志保留 |
| 接入修正后 | 同一五项全部通过（1.553 秒），未改测试；覆盖两小 ZIP、重复条目、固定时间下完整输出 SHA／长度／CRC 一致，受控慢 sink 的周期记录、原 writer 错误、未启用、日志失败和不支持 API |
| 构建与隔离 | TypeScript／Vite 通过（0.602 秒），全部 10 个正常 dist 文件与改动前大小／SHA-256 相同 |
| 真实 worker 集成 | 仅 Chromium 的 CRLF 导入编辑下载一项通过（命令 2.173 秒），显式 trace:on、独立正式包 4174、配置上限 6 workers／实际 1、零重试／跳过／flaky、原时限 |

五项自检验证当前 ZIP API 流链，不冒称调用了框架私有 merge。另一次真实 worker 检查才确认实际 merge 接入：观察到三份输入 ZIP 合并为 36 条目，最终 writer-close 为 29.824ms、inputBytes 1,510,738、outputBytes 1,223,267。条目解压总量和实际 ZIP 文件大小分别与两个计数相等，ZIP 结构／成员校验通过，没有 unsupported。该小样本未达到 250ms，周期记录来自受控慢 sink 自检，不冒称小样本出现自然停顿。

本机框架身份为当前 Playwright 1.63.0 的 workerProcessEntry.js／utilsBundle.js，大小与 SHA-256 另留，不冒充历史运行时逐文件身份。未扫描旧大 ZIP、运行原资源单项或完整套件，也没有放宽原 30 秒保存时限。下一步可用此工具为原资源场景采集真实阶段与字节推进；自然 React 调用栈和七次旧超时仍见 [P0](PROJECT-STATUS.md)。

## 本机留存

原始输出以 /private/tmp/epub-round30-* 分开保存首次失败、修正后自检、构建、真实 worker 日志和独立汇总；首次工具与测试快照另留。最终身份覆盖观察器／测试及五个未改动的应用、配置与依赖文件。

忽略的 local-evidence/trace-zip-progress-round30-final-20261031/ 保存 61 个载荷文件／1,534,042 字节，复制前后逐文件核对及独立读回复核通过；25 份小自检／集成 ZIP 的结构及成员校验通过。清单 SHA-256 为 300e885d700a5af7ebb63b612fbd8ce75eb73616e252f1d0f574d7d3519c9a07，复核另存同级 trace-zip-progress-round30-final-20261031-verification.json。同盘留存不是异地备份，复制完整不改变首次失败结果；不上传书籍、日志或轨迹。
