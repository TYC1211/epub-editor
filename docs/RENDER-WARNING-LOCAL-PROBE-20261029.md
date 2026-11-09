# 本机渲染警告诊断入口

日期：2026-10-29，第十三轮。执行前提交为 [84f4f9a](https://github.com/TYC1211/epub-editor/commit/84f4f9ac467770a3c8923b7d82114f30f142b444)。本轮交付可重复使用的开发诊断入口，不修改应用源码、草稿结构、资源预算、依赖或版本 0.3.0。**自然 React 警告尚未定位，不能将监测自检通过解释为问题已修复。**

## 使用

```bash
# 与普通预览分开启动；不要与已占用的端口冲突
npm run dev:diagnostics -- --port 5175 --strictPort
# 仅运行诊断工具的三引擎自检，不运行完整应用套件
npm run test:diagnostics
```

打开诊断命令显示的本机地址，按原来的步骤编辑、查看书籍信息或切换章节。不同端口拥有不同草稿存储；已有 5173 草稿不会出现在 5175，不要据此判断草稿丢失。

终端打印本次 JSONL 路径，默认放在忽略的 `local-evidence/render-warnings/`，每次启动新建独立会话文件。需要固定输出位置时可设置 `EPUB_RENDER_DIAGNOSTICS_LOG`；指定已有文件会追加，判读时须按 session-start 与 pageID 区分。先确认有 `epub:probe-ready`，警告对应 `epub:render-warning`；刷新页面会生成新的 pageID。没有 ready 或日志写入失败，不能以“没有 warning”认定流程无警告。

2026-10-30 补充：第二十八轮为 ready／warning 增加最多 512 个 UTF-16 代码单元的原始 userAgent。更新工具后刷新页面并确认新 ready，旧页面缺失字段的消息会被拒收；历史日志不补写。字段可被模拟或改写，实际引擎仍需运行环境核对，新增自检与边界见 [第二十八轮记录](RENDER-WARNING-BROWSER-CONTEXT-20261030.md)。下方第十三轮结果保持原执行时点。

探针在原 App 入口之前加载固定地址的模块，显式依赖 Vite client，保留原控制台错误与 Vite 转发；只对目标渲染警告额外记录组件名、调用堆栈、页面 origin/path、浏览器时间和服务端接收时间。组件名有长度／字符限制，不序列化额外 console 对象、正文、草稿或剪贴板。页面地址字段去除 query/hash；堆栈最多保留 16,384 字符，超出会截断，保留的调用位置不改写，可能含本机源码路径或模块 URL，分享前仍应检查。原控制台与 Vite 既有转发不属于 JSONL 字段筛选范围。

[独立 Vite 配置](../vite.diagnostics.config.ts) 只用于主动诊断，[插件](../scripts/render-warning-probe.ts) 仅在 serve 模式生效；普通 `npm run dev` 与 `npm run build` 不引入它。诊断通过已有本机开发连接传递，不上传 GitHub，也不注入书内 iframe。连接中断、页面关闭或写盘失败可能漏收；它是取证工具，不是全部晚到消息的可靠交付保证。

2026-11-06 补充：第四十二轮扩展受支持浏览器的深层警告调用栈，转发前恢复帧数设置，16,384 字符上限继续生效。旧版反证与三引擎自检见 [深层调用记录](RENDER-WARNING-STACK-DEPTH-20261106.md)。

2026-11-09 补充：运行接入测试助手的浏览器专项时，可设置 `EPUB_RENDER_PROBE_PAGE_IDS=1`，在 JSON 报告的每次测试结果中保留页面编号。只按同会话唯一用例和唯一就绪记录关联警告，见 [测试归属和 Firefox 复查](RENDER-WARNING-TEST-CORRELATION-20261109.md)。

同日新增 React 开发版受控触发用例。三引擎均保留原警告、React 更新栈和测试组件触发位置，可用页面编号关联到报告。见 [执行命令和验证范围](RENDER-WARNING-REACT-TRIGGER-20261109.md)。

## 本轮验证范围

| 阶段 | 实际结果与边界 |
| --- | --- |
| 浏览器准备 | 三引擎实际启动／关闭通过 |
| 自然场景定向调查 | Firefox 的 editor、bookInfo、bookPathCopy 共 29 次通过，命令 14.926 秒；6 workers、零重试、原时限与 retain-on-failure；使用第十二轮临时探针的独立副本，0 条自然 warning，30 条 ready，不是最终新增入口的产品回归 |
| 新入口首次自检 | 三引擎 3 次失败，原堆栈位置断言不符；同时发现内联模块的栈会带页面 query/hash，保留失败日志与轨迹 |
| 固定模块修正 | 改为固定虚拟模块后，同一自检三引擎 3 次通过（命令 2.903 秒） |
| 最终加强自检 | 同一范围 3 次通过（命令 3.111 秒）；实际 3 workers、零重试，确认调用者帧、刷新后新 pageID、原错误输出、额外参数不落盘，以及同 pageID 的畸形／data URL 消息被拒收 |
| 构建与隔离 | 最终 TypeScript／Vite 通过；普通开发页面 HTTP 200 且不含探针，正式 HTML／JS 未匹配诊断标记 |

自检主动输出假警告，是诊断工具的正向测试，不是自然问题复现；三次执行是同一用例的修正过程，不能累计成新增覆盖。初次类型检查还发现独立配置需处理可选 plugins，已修正并由最终构建核对。自检独立于 `tests/browser` 的完整应用套件，结果见 [专项配置](../playwright.diagnostics.config.ts) 与 [自检](../tests/diagnostics/renderWarnings.spec.ts)。

遵照本轮前确认的测试安排，只运行上述定向调查、自检和构建，没有重跑完整单元、开发、生产或独立 EPUBCheck。第十二轮 7 个资源超时／残缺轨迹仍然未解决；本轮没有放宽时限、预算或原行为断言。真实阅读器、中文输入法、Safari、剪贴板权限、Firefox 自然恢复与长期存储边界继续保留，见 [项目进展](PROJECT-STATUS.md)。

## 证据与下一步

原始日志／JSON 为 `/private/tmp/epub-round13-natural-scope-20261029.*`、`epub-round13-diagnostics-{check,fixed,final}-20261029.*`、`epub-round13-build-final-20261029.log`，首次失败在 `test-results-diagnostics/`，后续输出分别在 `test-results/round13-diagnostics-fixed/` 与 `round13-diagnostics-final/`。本机证据副本与清单放在 `local-evidence/render-warning-round13-20261029/`，42 份载荷文件／486,274 bytes，另有清单与散列文件；源文件复制前后、逐份副本及独立读回复核通过。清单 SHA-256 为 `bb67b5fb75b86503ecdef1a3cabe81eca951e69a95f277dcca087830f57b9f8d`，外层复核另留同目录旁的 verification.json。同盘留存不是异地备份，复制完整不等于测试通过。

下一步用此入口取得自然警告的 pageID、操作步骤与真实堆栈，分别核对 ReadingPreview、BookInfo，不从相邻时间或静态可能性推断根因。先前失败与观测缺口见 [第十二轮](RENDER-WARNING-DIAGNOSTICS-20261029.md)，按改动范围选择后续验证见 [测试与验证](TESTING.md)。
