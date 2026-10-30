# 文件输出的即时源码输入保护

日期：2026-10-31，第二十九轮。执行前提交为 [5afa8f8](https://github.com/TYC1211/epub-editor/commit/5afa8f889e68e11535aa4127c1a71664293e7229)。版本、依赖、编码／ZIP 算法和预算保持不变。

## 改进与证据

源码 compositionstart 与输出按钮 click 同任务发生时，React 组合状态尚未提交，顶栏 download 的 synced 条件及源码备份的 disabled 状态仍可能允许输出。旧版只跑 standalone-validated Chromium 单项：实际调用了 output.xhtml 下载，保留的 trace 中该操作后还有一条真实 download 事件，区别于准备阶段的源码备份。未把其余五条拒绝路径都称为旧版失败。

顶栏下载／导出在原条件外补查 CodeMirror 的实时 compositionStarted；源码备份在自己的按钮处理器中做同样检查。拒绝发生在检查书籍、修改 busy／issues／notice 或生成文件前，不排队补发。通用文字备份 helper 与阅读文字备份规则保持；查询组合不改变源码，不新增查询阻断。

见 [当前 App](../src/App.tsx)、[新回归](../tests/browser/outputComposition.spec.ts) 和 [执行前 App](https://github.com/TYC1211/epub-editor/blob/5afa8f889e68e11535aa4127c1a71664293e7229/src/App.tsx)。这不作为自然 React 警告或旧轨迹超时的根因解释。

## 验证范围

| 阶段 | 实际结果 |
| --- | --- |
| 旧版反证 | Chromium 仅 standalone-validated 一项失败，命令 2.703 秒，原日志和 trace 保留 |
| 最终构建 | TypeScript／Vite 通过，命令 0.600 秒 |
| 正式包筛选专项 | 三引擎 30 次全部通过，命令 16.780 秒；6 workers／fullyParallel／零重试、跳过与 flaky，原时限及 retain-on-failure |

每引擎 10 项：outputComposition 全七项；editor 只筛 CRLF 导入编辑下载一项；epub 只筛编辑后完整导出保留其他字节、无效旧章节阻止导出两项。使用新构建、独立 4174 预览，不复用服务；不是三文件全跑、完整应用或独立 EPUBCheck 验收。

六条拒绝路径为独立 XHTML、EPUB XHTML、EPUB CSS × 顶栏输出／源码备份；fixture 均含 UTF-8 BOM 与 CRLF。先建立真实 redo 分支，在同任务启动组合并触发原按钮；同时观察带 download 的 anchor 调用与真实下载事件，并核对源码、路径、光标／选区、历史、视图、notice、检查面板、busy 和焦点。输入结束不重放，明确点击后比对完整源码字节或 EPUB 全条目集合及解压字节，再执行实际 redo／undo。第七项确认查询组合期间正常 XHTML 输出仍可执行，并保留查询与源码历史。

本轮未运行单元、大资源、全量开发／生产、慢恢复压力或独立规范检查。组合事件模拟与自动浏览器不替代真实中文候选窗口、物理点击、Mac／Safari 或阅读器验收；其他人工与 P0 边界见 [项目进展](PROJECT-STATUS.md)。

## 本机留存

原始执行以 /private/tmp/epub-round29-* 分开保存旧版与最终结果；最终源码身份覆盖 App 和三个测试文件，新测试在有效反证与最终专项之间字节一致。

忽略的 local-evidence/output-composition-round29-20261031/ 保存 132 个载荷文件／1,421,259 字节，逐文件复制核对及独立读回复核通过；1 个失败 trace ZIP 结构和成员校验通过。清单 SHA-256 为 6df194fe2e2a6ec3f0538c9a3f1e7340e959e47b53d851a0224ee12eab70014b，复核另存同级 output-composition-round29-20261031-verification.json。书籍、导出和轨迹不上传；同盘留存不是异地备份，复制完整不改变原失败结果。
