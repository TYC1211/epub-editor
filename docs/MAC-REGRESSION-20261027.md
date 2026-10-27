# Mac 环境与完整回归接续记录

日期：2026-10-27。用户授权本会话持续开发至实际限额，分批验证并保留接续点。执行记录采集时 HEAD 为 `a3752dd`；累计六轮修改随本次开发检查点提交，版本 `0.3.0`，见 [提交检查点](DEVELOPMENT-CHECKPOINT-20261027.md)。这份记录只陈述实际结果，未完成检查不计通过。

后续状态：2026-10-28 [第九轮](SOURCE-COPY-COMPOSITION-ACCEPTANCE.md) 的完整生产 966 次及完整单元 454 项全部通过。以下保留 2026-10-27 的原失败与诊断事实，不改写为当时通过；当前优先事项见 [项目进展](PROJECT-STATUS.md)。

## 校验环境已补齐

- Mac arm64，Node.js 22.23.4，Homebrew OpenJDK 21.0.13.0.2。
- EPUBCheck 来自 [W3C 官方 v5.4.0 发行](https://github.com/w3c/epubcheck/releases/tag/v5.4.0)；[发行 API](https://api.github.com/repos/w3c/epubcheck/releases/tags/v5.4.0) 的 ZIP SHA-256 为 `33350c61038e71dfb3d45a76aed04bf5481e6d5500cb780f6e98db8bbd15a28c`，下载后实际一致。
- ZIP 为 33,093,170 bytes，CRC 核对后安装到 `~/.local/opt/epubcheck-5.4.0/`；实际 `epubcheck.jar` SHA-256 为 `2146665a124998dc6c908010ffe0d09dc4f4c8014f2c8fd6a1aa11f64c40ac93`，`java -jar … --version` 实际输出 `EPUBCheck v5.4.0`。
- Java 通过 Homebrew 提供到 PATH；没有新增项目依赖或改锁文件。默认检查器版本与严格策略仍为 5.4.0，不过滤已知 ARIA 诊断或降版。

## 第四轮后完整单元通过的历史时点

`npm test`：49 文件、453 项全部通过（33.40 秒），零失败、零跳过。原先因缺 JAR 跳过的 3 项已实际运行。日志：`/private/tmp/epub-full-unit-with-epubcheck-20261027.log`。早批 450 / 3 等跳过记录保留，不改写为当时已通过。

## 完整生产首轮未通过

```bash
npm run test:e2e:production -- --workers=6 --retries=0 --reporter=dot --output=test-results-production/mac-full-first
```

实际启动 915 次，重新构建、独立 4173 不复用、原 fullyParallel / 6 workers / 零重试与所有时限不改。日志：`/private/tmp/epub-mac-full-production-first-20261027.log`，输出与失败 trace 在 `test-results-production/mac-full-first/`。代码和测试在本次运行期间保持不变。

实际结果：**769 通过、146 失败，耗时 29.8 分钟**。失败按引擎为 Chromium 10、Firefox 3、WebKit 133；零重试，无跳过。已观察阅读位置／源码光标、窄屏格式／拆并段落、CSS 恢复选区相关失败。后半段 WebKit 大量启动／页面操作超时，部分页面创建约 16 秒；只读环境诊断同时记录系统 load average 47.42 / 41.86 / 29.98、可用内存 46%、磁盘 337 GiB 可用、4173 服务 HTTP 200。这些是性能异常迹象，尚不能把每一项失败都归为环境原因，也不把已通过专项冲销它们。

Python 独立工具自测首轮：32 项中 31 通过、1 失败（50.455 秒）。失败为测试按未解析的 `/var/...` JAR 路径比较，实际工具使用 Mac 解析后的 `/private/var/...`；校验器已有真实路径处理。日志 `/private/tmp/epub-python-selftests-20261027.log` 保留，后续只修正测试预期，不改检查器严格策略。

第五轮点击确认已受控复现并修复，单 Chromium 顺序诊断 24 项、桥接 18 项、构建及修正后的 Python 32 项通过。六并发专项持续导入前超时后停止（24 失败／6 中断／42 未运行）；新完整单元 454 项首轮为 419 通过／5 测试失败／30 跳过，另含资源构造 hook 超时的失败文件，完整未通过。CSS 分段选区诊断在与完整单元并行时导入前超时，结束后独立执行 1 项通过（5.0 秒），实际核对保存的选区、恢复后的统计和查询种子，尚未稳定复现原完整首轮的 CSS 选区失败，不据此改产品或称并发问题已解决。全部失败保留，详见 [第五轮](PREVIEW-CLICK-ACCEPTANCE.md)。

## 后续接续步骤

1. 完整生产首轮结果已保留；逐项读取失败断言与 trace，修复后的输出另存新目录。
2. 第五轮已受控复现并修复原生点击确认拉回滚动，第六轮已修复同任务后台保存；接续验证这些修改在最终完整套件中的表现，不将顺序诊断当作标准验收。
3. 窄屏测试已改为公开逻辑行列定位；继续核对 CSS 草稿保存前、数据库及恢复后的选区，保留最终查询种子和原失败，未稳定复现前不宣称根因已解决。
4. 修复后使用新的输出目录验证，不覆盖 `mac-full-first`。完整浏览器结束后再运行新输出的独立 bytes / EPUBCheck 工具和 Python 自测，避免大型任务并行干扰。
5. 按 [当前优先事项](PROJECT-STATUS.md) 先处理 P0，再推进 PC 编辑、可靠导入导出与稳定性；真实 IME、Safari、阅读器、剪贴板、长期存储与低配内存不能由自动化结果替代。

第六轮 Chromium 顺序诊断 12 项通过；Firefox／WebKit 的 24 项最终为 Firefox 12 通过、WebKit 1 通过／11 失败（合计 13 通过／11 失败，10.5 分钟）。尝试停止后段诊断时，自动审批服务实际报告使用额度到限并拒绝执行停止动作；这不是动作不安全的判定，未绕过检查。进程随后自行完成，源码和日志保留。用户之后明确要求提交到 GitHub，本次按开发检查点提交；本机临时测试证据尚未独立复制到长期归档，不称完整验收交付。
