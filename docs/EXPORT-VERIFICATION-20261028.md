# 独立导出工具的引擎筛选与九类输出复验

日期：2026-10-28，第十轮。产品与浏览器输出基线为 [49aeec6](https://github.com/TYC1211/epub-editor/commit/49aeec6904d5ace2fe06f37acef7c9baceb27be9)，版本保持 0.3.0。本轮修复两个 Python 独立工具的单引擎筛选，并对第九轮生产输出中工具支持的九类固定合成场景完成独立复验。

## 工具问题与修复

旧工具允许传入 `--engine`，但仍搜集目录中全部引擎的输出，再用单引擎数量断言。对实际 `round9-full-first` 目录指定 Chromium 时，源码工具在文件数量处失败，累计 ZIP 工具报告预期 3 份汇总却找到 9 份；BOM 的独立 XHTML／备份也有相同缺口。

修复只在显式选择引擎时按测试目录末尾完整的 `-chromium`／`-firefox`／`-webkit` 后缀筛选，再执行原校验。省略参数时原三引擎匹配规则与断言不变。目标引擎缺失、重复或内容损坏仍拒绝，其他引擎不计入单引擎结论。BOM 的 EPUB 与源码文件使用一致的范围。

新增三项回归在修复前全部失败，修复后完整 Python 自测 **35 项通过（4.666 秒）**。回归同时检查非目标文件损坏不干扰所选范围、目标损坏／重复仍拒绝。累计 ZIP 的轻量回归模拟大资源重构与 Java，仅证明筛选、摘要和调用路由；下方实际检查另行运行，不能用 mock 替代。

## 九类实际独立结果

在三引擎混合输出目录上省略 `--engine`，逐类执行八个 `verify-source-display.py` 场景和 `verify-zip-total.py`，全部首轮通过。九个命令耗时合计 141.918 秒，每类内部最多 3 个 Java 进程；没有与完整单元或浏览器套件并行，没有自动重试。

| 场景 | 导出 EPUB | 对应完整原输入 | 新 EPUBCheck 报告 |
| --- | ---: | ---: | ---: |
| folds | 6 | 6 | 12 |
| selection | 6 | 6 | 12 |
| line-selection | 6 | 6 | 12 |
| bom | 9 | 9 | 18 |
| zip-names | 6 | 6 | 12 |
| path-display | 6 | 6 | 12 |
| path-copy | 6 | 6 | 12 |
| body-batch | 6 | 6 | 12 |
| zip-total | 9 | 9 | 18 |
| 合计 | **60** | **60** | **120** |

独立工具不读取产品模块或 Node 夹具，重构预期资源并核对完整字节、PNG／ZIP CRC、DEFLATE EOF、OPF、CRLF、原始路径与唯一预期补丁。BOM 的 **15 个独立 XHTML／源码备份／原输入**完整字节另通过，无效源码备份不作为 EPUBCheck 输入。累计 ZIP 中另有 3 份故意畸形的大小声明负例通过对应字节校验，明确排除 Java 通过数量。

实际 Java 为 OpenJDK Homebrew **21.0.13.0.3**，Python **3.9.6**，显式 JAR 为 EPUBCheck **5.4.0**。120 份报告均为本次新生成，重新逐份确认版本、filename、按实际调用目录解析后的输入路径，以及 fatal／error／warning／usage 四类计数全零，消息列表也没有相应诊断。不修改报告、不过滤 ARIA 诊断、不降版、不延长原 120 秒超时。

最后用同一混合目录实测单引擎字节检查：`folds --engine=chromium`、`bom --engine=firefox`、累计 ZIP `--engine=webkit` 均通过（分别 0.132／0.122／8.438 秒）。这些后置命令未传 JAR、未新增 Java 报告，与上表覆盖重叠，不累计通过文件数。

**范围边界：**生产目录共有 264 个 EPUB；上述 120 个完整 EPUB 路径去重后对应表中的 60 导出与 60 原输入。其余 144 个 EPUB 不属于这 120 份 EPUBCheck 通过范围，其中包含另做字节校验的 3 个畸形负例。不能写成“目录全部导出均独立通过”，也不是 120 本真实书籍。其他 ZIP／资源预算等组别继续以各自浏览器断言及历史独立记录为准，不借本表增加覆盖。

## 本机证据与可复验性

输出仍在 `test-results-production/round9-full-first/`。检查前 349 文件／1,887,710,287 bytes，结束后增加 120 份报告，为 469 文件／1,888,543,603 bytes。检查前后逐项核对原有 349 文件的大小与 SHA-256 完全不变，执行代码／测试／工具散列也不变；`.last-run.json` 保持 `passed`、空失败列表。

- `/private/tmp/epub-round10-engine-source-before-20261028.log`、`epub-round10-engine-total-before-20261028.log`：修复前真实混合目录误报。
- `/private/tmp/epub-round10-engine-selftests-before-20261028.log`：新增三项在旧工具上失败。
- `/private/tmp/epub-round10-python-selftests-fixed-20261028.log`：35 项完整工具自测通过；原 32 项基线结果另留 `epub-round10-python-selftests-20261028.log`。
- `/private/tmp/epub-round10-export-verification-20261028/`：九类实际执行日志、逐文件散列、命令、引擎、报告与输入身份清单，以及后置单引擎实测记录。

九类检查清单 `manifest.json` 的 SHA-256 为 `46c9994e1b47679fdd41d55180e5be39cda0222724d7162752f0a4a6cdadec6e`。JAR SHA-256 为 `2146665a124998dc6c908010ffe0d09dc4f4c8014f2c8fd6a1aa11f64c40ac93`。清单与散列留在本机，**尚未另外复制并验证长期归档**；书籍、报告、日志和临时执行器不入 Git。

产品、依赖、草稿结构、资源预算与浏览器用例未修改。本轮不重复第九轮 454 单元／966 次生产结果，也不把它们算成本轮新执行；完整开发回归仍待完成。真实书籍、独立桌面阅读器、中文输入法、Mac／Safari、系统剪贴板权限、自然 React 警告／Firefox 波动、大资源与长期存储等人工边界继续保留。

## 命令与来源

在仓库根目录执行下例，将 `folds` 依次换成表中其余七个源码场景；最后执行累计 ZIP 工具：

```bash
python3 -m unittest discover -s tests -p '*_test.py'
python3 scripts/verify-source-display.py test-results-production/round9-full-first --scenario=folds --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
python3 scripts/verify-zip-total.py test-results-production/round9-full-first --epubcheck-jar="$HOME/.local/opt/epubcheck-5.4.0/epubcheck.jar"
```

单引擎使用说明见 [测试与验证](TESTING.md)。旧工具来源：[源码工具](https://github.com/TYC1211/epub-editor/blob/49aeec6904d5ace2fe06f37acef7c9baceb27be9/scripts/verify-source-display.py)、[累计 ZIP 工具](https://github.com/TYC1211/epub-editor/blob/49aeec6904d5ace2fe06f37acef7c9baceb27be9/scripts/verify-zip-total.py)。当前修复见 [源码工具](../scripts/verify-source-display.py)、[累计 ZIP 工具](../scripts/verify-zip-total.py)、[源码工具回归](../tests/verify_source_display_test.py) 与 [累计 ZIP 回归](../tests/verify_zip_total_test.py)。输出生成阶段见 [第九轮记录](SOURCE-COPY-COMPOSITION-ACCEPTANCE.md)，当前优先事项见 [项目进展](PROJECT-STATUS.md)。

## 后续本机副本核对

2026-10-28 [第十一轮](DEVELOPMENT-ACCEPTANCE-20261028.md) 已将本页所述生产输出、120 份报告和完整工具执行目录另行复制，逐文件大小／SHA-256 与独立读回复核通过。此为后续完成的同盘本机留存，不改写本轮结束时尚未归档的事实，也不增加 EPUBCheck 覆盖范围。
