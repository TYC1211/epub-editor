# 原资源场景的合并进度观察

日期：2026-10-31，第三十一轮。执行提交为 [ceb0e78](https://github.com/TYC1211/epub-editor/commit/ceb0e780476a960c56dc88c383ee111a06f3b1f5)。本轮没有修改产品、工具、依赖、原用例或时限，只用第三十轮观察器对一个历史失败场景取得当前进度数据。

## 范围与结果

运行 [resourceLimits 第 118 行](https://github.com/TYC1211/epub-editor/blob/ceb0e780476a960c56dc88c383ee111a06f3b1f5/tests/browser/resourceLimits.spec.ts#L118) 的 exact shared image 场景，Chromium／Firefox／WebKit 各一次。使用独立开发诊断服务 5176、trace:on、配置上限 6 workers／实际 3、fullyParallel、零重试／跳过／flaky；保留原 test.slow 的 90 秒测试时限及框架原轨迹保存时限。

三次全部通过，命令 46.318 秒。源码／fixture／工具身份保持，三份新 trace ZIP 的结构和所有成员 CRC 校验通过。页面诊断有 3 条 ready、0 条自然渲染警告。没有运行其他两个资源场景、完整套件、独立 EPUBCheck，亦未重新扫描旧残缺大 ZIP。

## 当前实际合并

下表 elapsed 从最终输出 ZIP 创建到 writer-close，包含该 ZIP 的读取、排队和写出过程，不是整条测试耗时。

| 引擎 | elapsed | 解压后输入字节 | 输出字节 | 排队／结束条目 |
| --- | ---: | ---: | ---: | ---: |
| Chromium | 12.069 秒 | 474,862,069 | 338,676,107 | 128／128 |
| Firefox | 13.341 秒 | 515,734,785 | 368,937,104 | 264／264 |
| WebKit | 13.164 秒 | 503,834,902 | 358,737,908 | 70／70 |

三份最终 active／queued 均为零；entry-end 字节总和等于 inputBytes，ZIP 中央目录成员解压大小总和相符，实际文件大小等于 outputBytes。进度样本分别为 48／53／52 条，wall／input／output 单调且首末字节推进；全观察日志没有 error／unsupported。每引擎一个零字节 0-trace.network 正常 end 而没有 data-start，不属于丢记录。

三引擎最大输入条目均为 1-trace.trace：Chromium 468,309,048 字节（98.62%）、Firefox 499,977,632（96.94%）、WebKit 499,736,948（99.19%）。这把本次合并的数据规模重点指向 trace 条目，而不是把资源名或原始 header 候选当作耗时归因。

同期记录的用户／系统 CPU 分别为 Chromium 15.121／1.330 秒、Firefox 16.711／1.515 秒、WebKit 15.023／1.485 秒；这是整个当前进程在观察区间内的累计 CPU，包含其他工作、并行线程和观察开销，不能等同单 ZIP CPU、磁盘等待或瓶颈证明。

## 结论边界

本次三个合并均在约 12–13 秒完成，没有复现原 30 秒保存超时；结果只属于当前单场景、实际三个并发 worker 和两种探针启用时的负载。历史完整诊断为六 workers、959 通过／7 超时，调度、运行源码和诊断条件不等价。本次通过不覆盖另两个资源场景，也不撤销旧失败、解释自然 React 根因或证明并发就是超时原因。

现在有了可按目标 ZIP 对应的真实阶段、字节与规模数据；后续调查可围绕 trace 条目的处理继续取得证据，不能凭 CPU、邻近时间或相似文件大小推断旧残缺 ZIP 完成百分比。工具口径见 [第三十轮](TRACE-ZIP-PROGRESS-20261031.md)，未解决事项见 [P0](PROJECT-STATUS.md)。

## 本机留存

原始命令、配置、源码身份、JSON／JSONL 和两份独立汇总以 /private/tmp/epub-round31-* 保存，新输出在 test-results-diagnostics/round31-resource-first/。忽略的 local-evidence/resource-merge-round31-20261031/ 保存 31 个载荷文件／1,068,082,887 字节，逐文件复制及独立读回复核，3 份 ZIP 结构／成员校验通过。清单 SHA-256 为 7856174d62e42f7d8884e1898e6d69b65aa5e354125ef6788ef972abf04e0966，复核另存同级 resource-merge-round31-20261031-verification.json。日志、原书／导出及轨迹不上传；同盘副本不是异地备份，复制完整不改变历史失败。
