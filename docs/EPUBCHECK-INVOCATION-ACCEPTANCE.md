# 实际 EPUBCheck 调用目录与报告身份（工具验收通过）

日期：2026-10-05，基于`4ebfcbb`，只修可选标准库验收执行器，不改产品/EPUB内容/ZIP压缩或预算/依赖/数据库。

本轮完整生产792过3败仍阻塞交付。后置独立工具首轮body-batch的6导出+6完整原输入全bytes已核对，实际5.4.0生成报告却把`/home/developer/epub-editor-local-evidence/...`写成`./.-local-evidence/...`；cwd是`/home/developer/epub-editor`。严格路径检查拒绝，后续场景未执行，不因Java exit=0/诊断全零/filename正确而算通过。6新错误报告+失败日志7文件41,295bytes另完整复制/散列核对保留，原报告不改写来伪造身份。

同一完整合成EPUB、同一显式JAR的3种实际调用对照：原cwd+绝对sibling路径再次生成错误路径（身份失败）；共同祖先cwd+绝对路径和书籍目录cwd+精确basename均生成能解析为同一真实输入的报告、5.4.0四类计数全零。只有后两次是身份一致的调用，3个报告/日志/观察仅本机`epubcheck-path-invocation-probe`；不是3新增书籍或一切Java环境故障根因。

修复：输入先resolve(strict=True)，仅在这个文件所在目录运行Java并传其精确basename；显式JAR与新临时JSON报告保持绝对路径。相对checker.path按实际子进程cwd严格resolve，absolute路径仍严格核对为同一真实输入，filename也必须相同；不修补错误JSON/过滤诊断/降版/加重试或延长120秒。不使用Python全局chdir，3个线程不同书籍目录仍各自独立，新报告产生条件及旧报告不能替代规则不变。

2新自测随`-k directory`在原码实际1fail+1error（另原目录ZIP回归1过），日志保留`epubcheck-directory-first-tests.log`。新增调用参数/cwd/固定120秒、中文和空格basename、正确相对路径及错误相对身份仍拒绝；mock仅测试执行器契约，不作实际Java验收。

修正后**30完整Python自测通过**（3.020秒），本轮生产新输出body-batch12/zip-names12/bom18/line-selection12/selection12/folds12/zip-total18共**96完整EPUB**独立全bytes/PNG/CRC/DEFLATE EOF/OPF/CRLF/唯一补丁与实际显式5.4.0四类全零通过，全部新JSON/正确调用目录解析后的绝对路径/filename/版本一致；另15XHTML全bytes通过，无效备份不作Java输入。是48导出+48完整原输入、不是96导出/新增真实书籍，同夹具复用不增加样本。所有工具结束后才启动下一轮隔离浏览器，无大型检查重叠。

**408文件/1,870,492,841bytes**（整个失败生产、本轮96正确新报告/日志）已完整复制、逐文件SHA-256/bytes前后及二次复核留本机`preview-body-main-first-with-tools/manifest.json`，`.last-run`仍failed、3trace保留；第一次6错误报告/失败日志另留7文件清单，不覆盖/编辑为正确报告。工具通过不能冲销792/3、原779/1或称产品完整交付，独立工具变更可提交集成，不降低浏览器验收条件。

复验方法（尚未执行的命令不算通过）：

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'verify*_test.py'
python3 scripts/verify-source-display.py /path/to/this-run --scenario=body-batch --epubcheck-jar=/absolute/path/to/epubcheck-5.4.0/epubcheck.jar
python3 scripts/verify-zip-total.py /path/to/this-run --epubcheck-jar=/absolute/path/to/epubcheck-5.4.0/epubcheck.jar
```

输出/trace/书籍/会话与凭据不提交。工具结果和完整浏览器分开记录，所有旧失败继续保留，不借历史结果或同夹具重复计算通过；真实IME/Mac/阅读器、长期存储/自然异常和低配峰值内存仍待验收，实际遇限额才记录。
