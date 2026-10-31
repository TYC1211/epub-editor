# 旧残缺轨迹的顺序条目校验

日期：2026-10-31，第三十五轮。执行前提交为 [d8d2432](https://github.com/TYC1211/epub-editor/commit/d8d2432effca3ccc88999db3a73a7c60bdffaf15)。本轮完成有界只读取证，仓库 216 个执行代码／配置文件大小与 SHA-256 保持；不修改产品、依赖、框架或测试时限，没有启动浏览器、构建或重跑套件。

## 取证范围与方法

[第二十五轮](SEARCH-OPTIONS-COMPOSITION-ACCEPTANCE.md) 只把第十二轮七份残缺 ZIP 的最后 local-header 候选分为五份 trace／两份 JPEG，尚未建立可靠条目链。本轮仅检查其中两份 JPEG 尾候选：Chromium exact shared image（resourceLimits:118）与 WebKit preview-only（resourceLimits:147）。其余五份未读取，不把两份的结论外推到七份或第三十三轮五份产物。

读取前后逐文件完整 SHA-256 均匹配 [第十二轮归档](RENDER-WARNING-DIAGNOSTICS-20261029.md) 的原清单；清单自身 SHA-256 同样核对，路径与已打开文件的设备／inode／大小／mtime／ctime 前后保持。原字节未修改，没有修复、重打包或恢复被清理的临时输入。

使用本机临时 Python 工具，从字节 0 沿已验证边界顺序读取。只接受窄范围的 version 20、method 8、UTF-8／descriptor flags 0x808、无 local extra、受限条目路径；每条先验证 raw-deflate EOF、逐块 CRC32、压缩与展开计数，再匹配 signed 32-bit data descriptor，全部吻合才进入 verified。遇到未知结构、ZIP64、截断或限额即停止，不搜索 PK 魔数跳过损坏区域。

输入／展开块最多 64KiB，单条目展开上限 2GiB、每文件输入上限 1GiB、256 条目、名称最多 1,024 字节；120 秒是块间检查的软时限，不会中断单次阻塞读取或解析。只对 .trace 中不超过 64KiB 的完整 UTF-8 JSON 行解析 type=console；匹配 Cannot update、Dexie、preview-render-stack 的候选原始行每文件最多保留 64KiB。长行和没有换行的尾行丢弃，其他事件不保留，不写出完整解压条目。未校验结束的条目统一标 partial-unverified，绝不冒充 CRC 通过。

## 实际结果

命令退出 0，耗时 2.204 秒（内部读取与散列核对 2.163 秒）。两份文件仍为 incomplete，archive_complete 均为 false。

| 文件／场景 | 原文件字节 | 顺序验证完整条目 | 1-trace.trace 压缩／展开字节 | 最后未验证头偏移 |
| --- | ---: | ---: | ---: | ---: |
| Chromium／118 | 334,557,867 | 40 | 332,972,376／468,311,682 | 334,557,770 |
| WebKit／147 | 277,892,632 | 82 | 273,576,462／385,166,124 | 277,892,535 |

两份最后一个完整条目的 data descriptor 结束位置，恰等于上表未验证头偏移；后续均为 97 字节 JPEG local header，数据起点等于实际文件末尾，因此没有该 JPEG 的压缩数据。此前候选现在已由顺序链衔接到，但末尾 JPEG 仍未通过验证。到不了中央目录／EOCD，前缀条目完整不等于整份 ZIP 完整，也不改变原测试超时。

两份 test.trace 和 1-trace.trace 的条目 CRC／描述符均通过。其中 1-trace.trace 分别解析到 3 和 6 条完整 console 行，三个关键词均未匹配；长行分别丢弃 21 和 13 条。两个 test.trace 各丢弃 74 字节无换行尾行，完整行没有 console；四个条目没有坏的完整短 JSON 行。**这是有界解析结果，不是全部 JSON 语义验收或自然警告不存在的证明。** 没有取得自然 React 调用栈；第十二轮终端已有的 App／BookInfo 警告及两条 Dexie 提示仍保留。

原文件 SHA-256 分别为 ea537bf2de303ee12ccbb11423eb32d951ca08f2763e432d4d13a0fb8829b9fa、7d4ed685b94cf25eca71cc992dbf90385c22eea84af07d8bf8550b1fd2b1a921。独立复核只汇总报告及核对小范围头／描述符边界，没有再次完整展开或重复 CRC 扫描。

## 工具验证与结论边界

旧临时原型把 JSON 的自动编码识别与之后的 UTF-8 解码分开，合成 UTF-16 含非 ASCII 字符时实际抛 UnicodeDecodeError、退出 1（0.043 秒）。修正为同一异常处理内先严格 UTF-8 解码，再解析 JSON。48 项小自检通过（命令 0.040 秒），保留原 45 项，增加 UTF-16、UTF-32、无效 UTF-8 的拒绝并继续处理后续有效行；包含当前 Yazl 生成的 667 字节／3 条目合成样本。合成错误不是自然产品复现，当前 writer 样本也不证明历史运行时逐文件身份。

本轮把两份旧文件的候选边界推进到经 CRC／描述符验证的条目链，并确认其截断位置；没有取得历史执行时的耗时或资源采样，不能因为最后是 JPEG 头就判断卡在图片压缩、磁盘或某一 CPU 操作。自然警告、完整诊断保存超时的成因仍是 [P0](PROJECT-STATUS.md)。第十二轮 959／7、第三十三轮 1,231／5、后续输入硬链接留存的非快照边界，以及真实 IME、阅读器、Safari、长期存储等人工待办均不改变。

## 本机留存与来源

临时工具、旧原型合成反证、自检、Yazl 小样本、两份只读报告、原清单身份、216 文件身份和独立汇总使用 /private/tmp/epub-round35-* 前缀。大 ZIP 留在原归档／输出目录，没有再复制；原始 JSONL 候选也只留本机。本轮只提交文档，不提交临时工具、轨迹、日志、书籍或草稿。

历史来源：[第十二轮执行前提交](https://github.com/TYC1211/epub-editor/commit/f4d4c933d0857a748d6c15da65c1e04ab946c218)、[第十二轮诊断](RENDER-WARNING-DIAGNOSTICS-20261029.md)、[第二十五轮候选范围](SEARCH-OPTIONS-COMPOSITION-ACCEPTANCE.md)、[第三十三轮独立实测](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md)、[后续输入留存](TRACE-ZIP-SOURCE-RETENTION-20261031.md)。这些时点的结论分别保留，不累计或互相覆盖。

忽略的 local-evidence/trace-local-prefix-round35-20261031/ 保存 237 个载荷文件／1,813,607 字节，复制前后大小／SHA-256 一致，另行独立读回复核通过；其中唯一 ZIP 是 667 字节合成样本，成员 CRC 通过，不是旧残缺轨迹。清单 SHA-256 为 72fc8c04493353cdd085f14eeadfe1f930ff4f31aa540971d57f2c4b50c9c318，同级 -verification.json 保存复核结果。同盘留存不是异地备份，复制完整不改变原失败。
