# 源码结构工具的即时组合输入保护

日期：2026-10-29，第十五轮。执行前提交为 [0d026ff](https://github.com/TYC1211/epub-editor/commit/0d026ff8533c078014207ee45d0f95a4cfa294d8)。本轮只为六个 App 命令入口补充实时输入检查，覆盖八个源码修改动作；版本 0.3.0、依赖、核心补丁算法、草稿结构、资源预算和测试时限不变。

## 已复现的问题与修复

源码编辑器收到 compositionstart 时，CodeMirror 已同步进入组合输入，但 React 的 composing 状态及禁用按钮尚未提交。同一任务继续触发已有结构工具，原处理器仍可能生成源码补丁。旧版本的 Chromium 拆分反证实际失败：原段落被拆开，光标和选区改变，undo 从 0 变为 1，已有 redo 从 1 变为 0。

本轮在原有条件中额外读取当前编辑器的 compositionStarted，在生成补丁和更新选中状态之前拒绝整个命令。保留原 React 状态检查；不在返回 void 的底层 patch 方法里静默丢弃修改，以免上层仍清理状态或报告成功。组合结束后不排队重放旧操作，用户可正常重新执行。

八个动作是加粗、强调、移除内联格式、拆分、合并、段落上移、段落下移和段落／标题类型转换。它们对应 changeBlockType、formatSelectedText、removeTextFormat、splitSelectedParagraph、mergeSelectedParagraph、moveSelectedParagraph 六个入口。原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/0d026ff8533c078014207ee45d0f95a4cfa294d8/src/App.tsx)，修复见 [当前 App](../src/App.tsx)，回归见 [八动作专项](../tests/browser/sourceCommandComposition.spec.ts)。

## 验证范围

| 阶段 | 实际结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium、Firefox、WebKit 实际启动／关闭通过 |
| 旧产品拆分反证 | Chromium 1 次失败（命令 7.268 秒），保留最小测试源码、日志、JSON 和有效失败轨迹；不是八个动作的逐项旧版复现 |
| 最终构建 | TypeScript／Vite 通过（命令 0.572 秒） |
| 正式包三引擎专项 | 63 次全部通过（命令 31.808 秒），每引擎 21，6 workers／fullyParallel／零重试／跳过／flaky，原时限与 retain-on-failure |

正式专项由新八动作 24 次、原 inlineFormat 9 次、splitParagraph 12 次、moveParagraph 15 次、blocks 3 次组成，使用新构建、独立 4174 预览、不复用服务。新回归各自先建立真实重做分支、确认命令可用，再在一次任务中发出 compositionstart 和原 click／change；核对源码、光标、选区摘要、DOM 选中文字及历史。结束后实际执行旧 redo／undo，再验证同一命令生成精确预期源码并可单步撤销。

初次反证使用最小拆分版；最终参数化版额外确保源码获得焦点并扩展八个动作，两版源码分别留存，不混作同一执行身份。这里只是事件级自动化，**不是操作系统中文输入法、候选窗口或真实 Mac／Safari 验收**；也不代表其他命令入口均已完成即时输入验收。

本轮没有重跑完整单元、完整开发／生产或独立 EPUBCheck。既有正常场景覆盖格式、拆并、移动、类型转换及部分草稿／下载行为，不等于任意真实 EPUB 已通过独立规范校验。自然 React 警告与轨迹合并耗时原因仍未定位，原完整诊断失败继续保留。

## 证据与后续

原始记录为 `/private/tmp/epub-round15-source-command-{before,production}-20261029.*`、构建日志、源码身份清单和最小反证源码。本轮副本与清单保存于 `local-evidence/source-structure-round15-20261029/`，29 份载荷文件／1,858,611 bytes，另有清单及散列文件。源文件复制前后、逐份副本及独立读回复核通过，清单 SHA-256 为 `70c22d64987f5810b7b503371db6aec1af59a683b93e848c17e33cd2c3cb151d`；外层复核另留同目录旁的 verification.json。日志、书籍和轨迹不上传 GitHub。同盘留存不是异地备份，复制完整不改变原测试结果。

后续按 [测试方案](TESTING.md) 继续有界验证。真实输入法及其他人工边界见 [项目进展](PROJECT-STATUS.md)，自然警告取证入口见 [本机诊断说明](RENDER-WARNING-LOCAL-PROBE-20261029.md)。
