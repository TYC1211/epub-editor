# 片段跳转确认延迟时的阅读位置保持

日期：2026-10-29，第十八轮。执行前提交为 [4177e96](https://github.com/TYC1211/epub-editor/commit/4177e96c08efde9e42aad9e73b04bfd2c472142e)。本轮修复预览刷新时的一条重复跳转路径，版本 0.3.0、依赖、草稿结构、源码补丁算法、预算和测试时限不变。

## 问题与修复

片段跳转已在子预览执行，但父页尚未收到带导航身份的选中确认时，用户可能已经手动滚到其他段落。此后源码刷新会先捕获旧帧的当前位置；旧快照只有 scroll／anchor，没有“该跳转已经执行”的信息。新预览恢复位置后仍可能再次跳到同一锚点。前置拦截的 Chromium 反证实际观察到目标段落位置偏移约 1,926 像素。

捕获快照现在同时返回已执行的 appliedNavigation。接收方仍要求原窗口、opaque origin、频道和精确 request；导航身份必须是 null 或最多 8,192 字符的字符串，缺失或非法字段拒绝。父组件只在身份等于当前 navigationKey／fragment 时记录它，避免把较旧的跳转视为新请求已完成。新预览据此保留手动位置，明确的新跳转仍能执行。

该字段只存在于内部临时快照，不写入草稿或导出；未初始化 null 快照、原有 1 秒回退、过期请求取消及普通位置消息保持。没有有效新格式回复时仍走既有有界回退。旧帧消息不能借此更新 App 源码或调用父回调。

原实现见 [执行前预览组件](https://github.com/TYC1211/epub-editor/blob/4177e96c08efde9e42aad9e73b04bfd2c472142e/src/components/ReadingPreview.tsx)、[执行前消息桥](https://github.com/TYC1211/epub-editor/blob/4177e96c08efde9e42aad9e73b04bfd2c472142e/src/core/previewBridge.ts)；当前实现见 [ReadingPreview](../src/components/ReadingPreview.tsx) 和 [previewBridge](../src/core/previewBridge.ts)。

## 实际验证范围

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | 三引擎实际启动／关闭通过 |
| 前两次探针准备 | Chromium 各 1 次通过（命令 3.434／3.264 秒），但监听注册晚于应用，不能保证先于应用截住确认，不作为有效反证；两版源码与结果保留 |
| 前置监听旧版反证 | 同一场景 1 次失败（命令 7.488 秒），位置差 1,926 像素；监听在应用启动前安装，按当前帧认证信息暂扣导航选中确认，不阻断普通位置或 solicited capture |
| 相关单元 | 三文件 31 项通过（命令 0.485 秒），覆盖消息认证、导航字段预算、独立序列化执行及原位置算法；不是完整单元 |
| 构建 | TypeScript／Vite 通过（命令 0.558 秒） |
| 正式包筛选专项 | 三引擎 36 次通过（命令 14.795 秒），每引擎 12；6 workers／fullyParallel／零重试／跳过／flaky，原时限与 retain-on-failure |

正式包范围为新 fragmentPositionCapture 场景 3 次、previewFrameGeneration 六场景 18 次、navigation 两场景 6 次、readingPosition 中前文增长／解析重入／重复初始化与明确锚点导航三场景 9 次。四文件按上述范围筛选，使用新构建、独立 4174 预览、不复用服务，不代表完整开发或生产回归。

新回归保留精确源码备份与单步历史，验证手动可见位置保持、退休窗口的迟到确认无效、撤销后同一目录项的新跳转仍生效。旧的迟到快照注入补齐新字段，保持其 payload 有效，避免仅因新格式校验而让生命周期回归误过。监听版本、首次实际失败与最终执行身份分开记录，不累计成新增场景。

本轮没有重跑完整套件或独立 EPUBCheck。受控消息延迟与有限位置断言不能解释全部 Firefox 自然恢复波动，也不替代真实阅读器、输入法、Safari 或长期存储人工验收。自然 React 警告及旧轨迹合并耗时原因仍未确定，历史完整诊断失败保留。

## 证据与后续

原始记录为 `/private/tmp/epub-round18-fragment-{before,gated,early-gate,production}-20261029.*`、各版测试源码、浏览器准备／单元／构建日志和最终源码身份清单。本机副本与清单位于 `local-evidence/fragment-position-round18-20261029/`，46 份载荷文件／2,374,850 bytes，另有清单及散列文件。源文件复制前后、逐份副本与独立读回复核通过，清单 SHA-256 为 `43393d588aed9f57fccb9106e04498ce02d530cffcc91c288dfe3d35ca6739d3`；外层复核另留同目录旁的 verification.json。不上传书籍、日志或轨迹，同盘留存不是异地备份，复制完整不改变原测试结果。

后续按 [测试方案](TESTING.md) 继续有界验证，未完成人工项见 [项目进展](PROJECT-STATUS.md)。
