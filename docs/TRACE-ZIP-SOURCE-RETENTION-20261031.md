# 保留轨迹合并的临时输入 ZIP

日期：2026-10-31，第三十四轮。执行前提交为 [20a40ae](https://github.com/TYC1211/epub-editor/commit/20a40ae2a35ee8257a120f50a741b1b51e603756)。仅扩展 [ZIP 观察器](../scripts/trace-zip-progress.cjs) 和 [自检](../tests/traceZipProgress.test.ts)，补齐后续调查的输入留存能力；应用、依赖、框架、时限及默认配置不变。

## 已交付与使用

第三十三轮五次失败涉及的 15 份临时输入已被框架清理，见 [原记录](FULL-DEVELOPMENT-DIAGNOSTIC-20261031.md)。本功能只为之后显式启用的运行留存输入，不能恢复旧文件或解决已有超时。

沿用 [进度日志用法](TRACE-ZIP-PROGRESS-20261031.md)，在日志可写时额外设置绝对 EPUB_TRACE_ZIP_SOURCES 目录。示例只运行一个 Chromium 小用例：

```bash
npm run build
trace_session="$(mktemp -d "$PWD/local-evidence/trace-sources-XXXXXX")"
EPUB_TRACE_ZIP_LOG="$trace_session/progress.jsonl" \
EPUB_TRACE_ZIP_SOURCES="$trace_session/sources" \
NODE_OPTIONS='--require=./scripts/trace-zip-progress.cjs' \
npx playwright test --config=playwright.production.config.ts tests/browser/editor.spec.ts \
  --project=chromium --grep 'imported CRLF source' --trace=on
```

先确保 local-evidence 已存在，目录置于框架输出清理范围外。观察器在 yauzl.open 调用前为普通文件创建 PID／序号命名的硬链接，日志 source-preserved 对应 sourceID、原路径、保留路径、大小、设备和 inode；错误记 source-preserve-error，不中断原 ZIP 操作。单独设置 SOURCES 或日志不可用不会启用留存，也不加载私有 bundle。相对目录被拒绝；跨文件系统 EXDEV 不退回复制，既有目标不覆盖。目录新建模式为 0700，不修改已有目录权限或源文件模式。

硬链接共享原 inode，**不是内容快照**。设备／inode 核对只覆盖创建链接的窗口，不能保证之后原路径替换时 reader 仍读取同一 inode，也不能防止后续改写。本功能适用于当前框架已经完成且之后不再改写的输入 ZIP；不宣称通用原子取证。链接可在原目录删除后保留内容，也会延长磁盘占用，需在完成核对后由使用者清理。它包含完整轨迹内容和本机路径，只留在忽略的本机目录，不上传到仓库。

## 实际验证与边界

| 阶段 | 实际结果 |
| --- | --- |
| 旧观察器反证 | 新保留场景单项失败（0.870 秒），原目录删除后没有保留文件；其余 7 项被筛选跳过。属于能力反证，不是自然产品故障 |
| 新观察器自检 | 单文件 8 项全部通过（命令 2.439 秒）：原五项，加成功／受控 writer 失败后的源目录删除、相对／阻塞目录／受控 EXDEV，以及无可用日志时不启动 |
| 构建与隔离 | 构建通过（0.632 秒），10 个正常 dist 文件大小／SHA-256 与改动前相同 |
| 真实 worker | CRLF 导入编辑下载 Chromium 一项通过（命令 2.508 秒），trace:on、独立正式包 4174，配置上限 6 workers／实际 1，零重试／跳过／flaky，原时限 |

真实 worker 留存三份输入，大小分别为 8,550、1,168,369、6,580 字节。运行结束后原路径均不存在，保留文件设备／inode／大小与日志吻合，三份输入及最终 ZIP 的成员 CRC 检查通过。最终 36 条目，解压合计 1,458,965 字节／文件 1,172,083 字节，与 inputBytes／outputBytes 一致；writer-close 为 30.274ms。独立复核另留；没有 unsupported 或保留错误。

自检的 writer 失败是受控模拟，EEXIST 不覆盖由代码复核确认，没有独立碰撞测试；真实 worker 是小样本，不是 30 秒超时复现或完整并发验证。未重跑资源场景、全量、自然警告调查或 EPUBCheck；第三十三轮 1,231／5、第十二轮 959／7 和人工验收边界保持。后续调查需显式启用此功能，且不能把 source-preserved 日志单独当作长期不可变备份。

## 本机留存

原始日志、反证、最终源码身份、发布文件身份及独立汇总使用 /private/tmp/epub-round34-* 前缀；输入留在 local-evidence/trace-source-smoke-round34-20261031，归档副本和独立读回复核见下文。只提交工具、测试和文档，不提交轨迹、书籍或草稿。

忽略的 local-evidence/trace-zip-sources-round34-20261031/ 保存 77 载荷文件／2,740,882 字节；复制前后逐文件一致，另行独立读回通过，37 份小 ZIP 成员 CRC 通过。清单 SHA-256 为 93eabcf6927ce520722c037c7216b73b0eb51606842e000497ed1f8c3d361f9f，同级 -verification.json 留存复核结果。同盘留存不等于异地备份，也不改变旧失败。
