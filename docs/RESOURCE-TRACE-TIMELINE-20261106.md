# 历史资源场景的轨迹写出时间轴

2026-11-06，第四十五轮。执行提交为 [c0172df](https://github.com/TYC1211/epub-editor/commit/c0172dfe0396782bace36cfeb5be93f450360b33)。本轮使用 [跨进程时间戳](TRACE-ZIP-TIMELINE-20261106.md) 对三个原资源场景做一次小范围开发诊断，并保留最终合并的临时输入。

## 范围与结果

按引擎各选择 [第三十三轮](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md) 的一个历史超时配对。Chromium 使用 [CSS 预算用例](https://github.com/TYC1211/epub-editor/blob/c0172dfe0396782bace36cfeb5be93f450360b33/tests/browser/resourceLimits.spec.ts#L180)，Firefox 和 WebKit 使用 [混合图片／CSS 用例](https://github.com/TYC1211/epub-editor/blob/c0172dfe0396782bace36cfeb5be93f450360b33/tests/browser/resourceLimits.spec.ts#L118)。测试、资源夹具及锁文件与第三十三轮执行基线逐字节一致，当前应用提交和探针实现不同。

三次均通过，命令 50.376 秒，实际 3 workers、零重试／跳过／flaky。使用 Node 22.23.4、Playwright 1.63.0、独立开发诊断服务 5176、trace:on、渲染探针、ZIP 观察器及显式输入留存，原 90 秒测试和独立 30 秒保存时限保留。本次未跑 Firefox／WebKit 的 CSS 场景、其他资源用例或全量。渲染日志有 5 条 ready、0 条目标自然警告，本次未取得自然警告调用栈。

## 实际重叠

由 Playwright 报告的附件路径对应每个最终 ZIP 的 targetPath，再按 pid／zipID 取事件。写出区间从 output-bind 到 writer-close；大条目区间从 1-trace.trace 的首次数据事件到输入流 end。以最早的写出绑定为零点，近似同机墙钟如下。

| 引擎 | 写出区间（秒） | 大条目输入区间（秒） | 从创建 ZIP 到关闭（秒） | 大条目解码字节 |
| --- | ---: | ---: | ---: | ---: |
| Chromium | 10.649–23.817 | 10.617–23.697 | 13.205 | 530,735,358 |
| Firefox | 3.479–16.632 | 3.423–16.371 | 13.213 | 499,974,467 |
| WebKit | 0.000–12.988 | −0.021–12.907 | 13.014 | 499,733,317 |

三个写出区间共同重叠 **2.339 秒**，三个大条目输入区间共同重叠 **2.290 秒**。写出两两重叠分别为 Chromium／Firefox 5.983 秒、Chromium／WebKit 2.339 秒、Firefox／WebKit 9.509 秒。最早与最晚写出启动相差 10.649 秒，本次并非同步启动。大条目输入区间含调度、解压和输出背压，不能单独当作压缩耗时。写出区间也不覆盖最终保存槽的全部准备和清理。

## 文件核对

| 引擎 | 最终成员 | 最终解码字节 | 最终 ZIP 字节 |
| --- | ---: | ---: | ---: |
| Chromium | 180 | 538,629,141 | 383,781,093 |
| Firefox | 269 | 516,087,187 | 369,252,911 |
| WebKit | 70 | 503,844,723 | 358,750,562 |

3 份最终 ZIP 和 9 份保留输入均完成流式 CRC 检查和整文件 SHA-256。最终成员数、输入总字节和输出大小与观察器一致。九份输入原临时路径在运行后均已删除，保留的硬链接共 1,111,814,104 字节，设备／inode 与日志一致。三组大条目各自对应的原 trace.trace 与最终 1-trace.trace 在解码字节和压缩数据段的 SHA-256 上分别匹配。比对只涉及这三个条目，硬链接也没有提供独立的不可变快照。

4 份用例导出的 EPUB 另核对成员 CRC、首条存储的 mimetype，以及与第三十三轮对应输出的 10 个解码成员散列，均通过。没有运行独立 EPUBCheck 或阅读器验收。

## 边界与证据

本次三项在有约 2.34 秒共同写出重叠时完成。旧全量运行有 6 workers、不同的测试调度，也没有可对齐的事件时间戳。本轮不能量出旧失败当时的重叠程度，也未确定其超时原因。历史结果和人工验收继续见 [项目进展](PROJECT-STATUS.md)。

两种 JSONL、报告、脚本与文件散列保存在忽略的 `local-evidence/resource-trace-timeline-round45-20261106/`。大文件留在本次输出目录 `test-results-diagnostics/round45-resource-timeline/` 和输入硬链接目录 `local-evidence/round45-resource-inputs-20261106/`，未重复复制。未修改执行代码或运行仓库构建。

小型证据归档含 24 个载荷文件，共 1,306,843 字节，逐文件读回复核通过。清单 SHA-256 为 `6ec70bded4f19b5e611fa16ef98e5b212178535b1b4bc338b90dbbce19fd262c`。
