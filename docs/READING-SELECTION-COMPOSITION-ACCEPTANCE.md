# 源码组合输入期间的阅读选中保护

日期：2026-10-29，第十七轮。执行前提交为 [359883c](https://github.com/TYC1211/epub-editor/commit/359883c47ccb6ef851e649a623983bf9c8398257)。本轮只在 App 的大纲定位入口与共享阅读选中入口补充源码实时组合状态检查，版本 0.3.0、依赖、草稿结构、核心算法、预算和测试时限不变。

## 已复现的问题与修复

源码收到 compositionstart 后，CodeMirror 已同步进入组合输入，界面状态尚未提交。同一任务点击原先可用的大纲标题，旧版本仍会选中该标题、重新定位源码并切换为阅读视图。Chromium 反证实际观察到光标、源码选区、阅读选中及视图类名改变；源码字节和 undo／redo 数量保持不变。

locateHeading 现在先检查实时 compositionStarted，拒绝整个命令，避免清除导航状态或切换视图。selectNode 同样在改动选中状态或调用 CodeMirror.locate 之前返回 false；阅读预览沿用已有的接受确认规则，拒绝后不确认高亮，也不在组合结束后自动重放。原窗口、opaque origin、频道认证与普通定位行为不改。

原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/359883c47ccb6ef851e649a623983bf9c8398257/src/App.tsx)，修复见 [当前 App](../src/App.tsx)，新增回归见 [选中专项](../tests/browser/readingSelectionComposition.spec.ts)。本轮没有修改消息桥或预览组件。

## 验证范围

| 阶段 | 实际结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium、Firefox、WebKit 实际启动／关闭通过 |
| 修复前反证 | 桌面 Chromium 大纲场景 1 次失败（命令 7.321 秒），保留最小测试源码、日志、JSON 和有效失败轨迹；没有逐项重跑其他旧版场景 |
| 构建 | TypeScript／Vite 通过（命令 0.583 秒） |
| 正式包筛选专项 | 三引擎 27 次全部通过（命令 14.561 秒），每引擎 9；6 workers／fullyParallel／零重试／跳过／flaky，原时限与 retain-on-failure |

新场景为桌面大纲、桌面延迟阅读选中、390×844 窄屏大纲，每引擎三项，共 9 次。原用例为 outline 两项、editor 的源码光标高亮与显式定位两项、readingPosition 的延迟接受点击与待编辑时拒绝点击两项，共 18 次。**四个文件按上述范围筛选，不是四文件全跑或完整生产回归。** 使用新构建、独立 4174 预览、不复用服务。

新回归先建立真实 redo 分支，聚焦源码单光标；同任务发出组合开始与定位动作。阅读消息场景暂扣真实当前帧点击产生的事件，再通过原生事件重派发，保留原 WindowProxy、opaque origin 和频道，不绕过生产认证。核对源码、光标、选区、阅读选中、视图、历史及焦点；结束后重新操作可正常定位，并实际 redo／undo 验证分支仍可执行。窄屏同时检查组合期间不切走代码视图。

最初单一大纲版与最终三场景版源码分别留存。这里是受控事件时序与窄屏布局检查，不等于系统中文输入法、真实移动设备或 Mac／Safari 验收。本轮没有重跑单元套件、完整开发／生产或独立 EPUBCheck；自然 React 警告与旧轨迹合并耗时原因仍未确定，原完整诊断失败继续保留。

## 证据与后续

原始记录为 `/private/tmp/epub-round17-selection-{before,production}-20261029.*`、浏览器准备／构建日志、最小反证源码和最终源码身份清单。本机副本与清单位于 `local-evidence/reading-selection-round17-20261029/`，27 份载荷文件／2,238,623 bytes，另有清单及散列文件。源文件复制前后、逐份副本与独立读回复核通过，清单 SHA-256 为 `b31c9e8d61144426f4507b0ccc42fea5a9ee85e879dcfa8b7726a072403d0c7f`；外层复核另留同目录旁的 verification.json。不上传书籍、日志或轨迹；同盘留存不是异地备份，复制完整不改变原测试结果。

后续继续按 [测试方案](TESTING.md) 有界推进，人工边界见 [项目进展](PROJECT-STATUS.md)，自然警告取证入口见 [本机诊断说明](RENDER-WARNING-LOCAL-PROBE-20261029.md)。
