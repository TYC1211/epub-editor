# 真实 EPUB 编辑与恢复验收

2026-11-19，第九十四轮。在执行基线 `49513915a7a0ae30a557e235db7cf6bf87de0f6a` 上，用正式构建检查 Standard Ebooks 的《Alice’s Adventures in Wonderland》。Chromium、Firefox、WebKit 各一项扩展流程全部通过，3 workers、零重试，浏览器套件耗时 21.9 秒。本轮交付真实书籍验收记录。

样本重新下载自 [Standard Ebooks 来源页](https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel)，使用页面对应的 [EPUB 下载地址](https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel/downloads/lewis-carroll_alices-adventures-in-wonderland_john-tenniel.epub?source=download)。本次文件为 18,148,981 字节、118 个非目录条目、20 个 spine 章节，SHA-256 为 `e8a352212579562c9b0ab6c2439c635886409d75812288547da15f3d18c2641d`。历史记录使用另一散列，本次按新发行文件记录。

| 流程 | 实测结果 |
| --- | --- |
| 导入与图片 | 首章 1 张、编辑目标章 3 张图片均解码成功 |
| 全书搜索 | 查询 `Alice`，扫描 21 个 XHTML、216,413 个源码字符；核对前 200 项受限结果的跨章上一项、下一项及源码备份 |
| 单处编辑 | 仅在 `epub/text/chapter-1.xhtml` 第一处 `Alice was beginning` 后追加 ` [EPUB editor acceptance]` |
| 保存与恢复 | 验证 IndexedDB 原书指纹、单文件修改和摘要版本，刷新后恢复出完整编辑源码，恢复后撤销和重做历史为空 |
| 导出与重导入 | 每引擎输出未修改版和编辑版，核对新项目文件名、完整源码及空历史，未发现外部 HTTP(S) 请求 |
| 独立字节核对 | Python `zipfile` 检查六份导出的 CRC、118 个路径及每个条目内容；未改导出全部字节一致，编辑导出仅有指定局部补丁，首条 `mimetype` 无压缩 |

使用官方 EPUBCheck 5.3.0 对每引擎的原书、未改导出和编辑导出执行检查，共九份报告均为零 fatal、error 和 warning。下载的官方发行 ZIP 校验为 `6c07e68584b2e2ce2f89fe06e1246dfead3eb36b46b340e7d93524f29dcff6c5`，与 GitHub 发行元数据相符。运行使用临时 JAR 的显式路径。见 [官方 5.3.0 发行](https://github.com/w3c/epubcheck/releases/tag/v5.3.0)。

默认 EPUBCheck 5.4.0 对原书和六份导出均报告同一条 `RSC-005` ERROR，两个位置分别为 `epub/toc.xhtml` 的 7:76 和 74:79，涉及导航的 `aria-labelledby`。完整消息和位置逐项一致，零 fatal、零 warning。该版本的文本输出把两个位置计为两处错误，JSON 合并为一条诊断。5.3.0 结果和诊断内容支持其与已知 5.4.0 回归相关的判断，5.4.0 的失败记录保留。见 [上游问题 #1726](https://github.com/w3c/epubcheck/issues/1726)。

验收使用工作区已安装依赖，执行时本地 `package-lock.json` SHA-256 为 `92469a099d1dfb2f3361a81af4fa750aebe0401936cdf2de9506e7432009d470`。构建通过，应用代码和外部测试脚本沿用执行基线。原有 README 排版和依赖锁文件的本地改动保留。

本机完整结果位于 `test-results-external/round94-standard-alice/`，包含原书、六份导出、EPUBCheck 报告、三个验收汇总、独立字节核对和 SHA-256 清单。这些书籍和完整证据仅在本机保存。

此样本全书有 45 个 XHTML `img`，没有表格、注音或脚注 `aside`；图片解码断言覆盖首章和编辑目标章。搜索结果达到现有 200 项上限。Apple Books、Calibre 等完整桌面阅读器、真实中文输入法、实体打印和长期存储仍待人工验收，P0 的历史 React 警告和轨迹保存超时仍待定位。此前样本和人工边界见 [外部 EPUB 验收](EXTERNAL-EPUB-ACCEPTANCE.md)。
