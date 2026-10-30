# 行列跳转的即时输入保护与预览就绪定位

日期：2026-10-30，第二十二轮。执行前提交为 [983f5d6](https://github.com/TYC1211/epub-editor/commit/983f5d64f81b69e1c220c9d160a12653d67503ef)。本轮修改 App 的跳转入口和 ReadingPreview 的选中发送时机；版本 0.3.0、依赖、源码定位／补丁算法、草稿结构、认证协议、资源预算与测试时限不变。

## 两项修复

openSourceJump 与 jumpToSource 此前只检查 React composing。源码 compositionstart 已进入 CodeMirror、React 状态尚未提交时，工具栏、光标位置按钮、快捷键及窄屏工具栏仍可打开窗口；窗口打开后若收到迟发的源码组合开始事件，表单仍可定位。旧版 Chromium 五项均复现：前四项提前弹窗；提交项从第 6 行第 8 列跳到第 4 行第 1 列、关闭窗口并切换视图状态。源码和 redo 当时没有改变，不能宣称这五项丢失了正文或历史。

两个入口现在先检查实时 `editor.current.view.compositionStarted`，打开入口拒绝弹窗，提交入口沿用原有错误反馈、不移动光标。组合结束不重放；正常跳转、文件身份检查、UTF-16／Unicode 边界规则和快捷键默认处理不变。原窗口输入框自身的组合输入保护与本轮源码输入保护是两个范围。

仅保护版正式包专项另有一次 WebKit 长文档失败：目标已高亮，但视口比为 0。只读轨迹显示跳转过程中预览换帧；受控检查进一步验证初始化前的新选中可能丢失，或在 init 中只有高亮、没有定位。此后才修改 ReadingPreview：仅把未就绪期间发生的选中变化记为待定位，在收到当前频道首个位置后用已有 locate-selection 执行一次；正常就绪后的选中仍走原 select 规则，首次草稿选中不作为新定位，避免覆盖恢复位置或后来手动滚动。

原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/983f5d64f81b69e1c220c9d160a12653d67503ef/src/App.tsx)、[执行前 ReadingPreview](https://github.com/TYC1211/epub-editor/blob/983f5d64f81b69e1c220c9d160a12653d67503ef/src/components/ReadingPreview.tsx)；修复见 [当前 App](../src/App.tsx)、[当前 ReadingPreview](../src/components/ReadingPreview.tsx)。本次受控路径不解释所有历史自然恢复波动或 React 警告。

## 各阶段结果分别保留

| 阶段 | 实际结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版输入保护反证 | Chromium 五项失败（命令 7.835 秒），均观察到上述实际变化 |
| 仅输入保护版正式包专项 | 48 次：47 通过／1 WebKit 长文档视口失败（21.456 秒）；新输入场景 15 次通过，不将整轮称为通过 |
| 首次初始化门控 | 三项失败（9.624 秒）：Chromium 停在就绪确认，Firefox／WebKit 就绪后未高亮；不能把三项都当作同一视口问题反证 |
| 补充当前初始化设置 | 三项失败（8.066 秒）：Chromium 仍停在就绪确认；Firefox／WebKit 已高亮但视口比 0，取得对应定位失效证据 |
| 原父窗口原生重发检查 | 仅 Chromium 一项失败（6.854 秒）：修正探针释放方式后，就绪且高亮，视口比仍为 0；不把早期释放失败归为产品定位反证 |
| 最终构建 | TypeScript／Vite 通过（命令 0.551 秒），与最终专项源码一致；前面的构建和探针版本另留 |
| 最终正式包筛选专项 | 三引擎 78 次全部通过（命令 25.325 秒），每引擎 26；6 workers／fullyParallel／零重试／零跳过／零 flaky，原时限与 retain-on-failure |

最终使用新构建、独立 4174 预览、不复用服务。范围为 sourceJumpComposition 全五项 15 次、sourceJumpReadiness 全一项 3 次、sourcePosition 全十一项 33 次；readingPosition 筛选七项 21 次，previewFrameGeneration 筛选两项 6 次。后两文件不是全跑，五文件按此范围筛选，不是完整应用回归。

七项阅读位置覆盖前文增长、未就绪请求取消／一次定位、迟发点击后手动滚动、待提交草稿恢复、重复选中保持手动位置及重复初始化／锚点；两项帧生命周期覆盖选中／缩放不换帧和旧帧认证拒绝。不能将各阶段重复范围累计为新增覆盖。

## 新回归与验证边界

[输入保护回归](../tests/browser/sourceJumpComposition.spec.ts) 建立真实 redo 分支，在同任务发出源码 compositionstart 与原按钮／快捷键／表单动作，核对源码、光标、选区、视图、窗口及历史不变。提交场景模拟 modal 打开后的迟发源码事件，不聚焦或输入 inert 编辑器。组合结束后不自动执行，再实际定位、下载核对完整 CRLF 原文并执行 redo／undo；新增场景捕获目标渲染警告及页面异常。

[就绪回归](../tests/browser/sourceJumpReadiness.spec.ts) 在子帧原生消息入口先核对父窗口、origin 和当前 nonce，再暂存 init；正常源码跳转后触发既有 load 初始化处理，取得包含最新选中的真实设置，由原父窗口重发原始数据。没有改写频道、窗口身份或初始化载荷。要求当前预览真正就绪、目标高亮且进入视口、源码焦点及完整 CRLF 保持，历史深度仍为零。这个受控 load／初始化顺序不是自然发生频率测量。

本轮没有运行单元套件、完整开发／生产或独立 EPUBCheck。事件模拟和窄屏布局不替代真实中文输入法、Mac／Safari 或移动设备。旧版五次失败、仅保护版 47／1 及探针释放问题不因最终通过而改写；历史自然警告与旧轨迹合并耗时仍待定位，人工待办见 [项目进展](PROJECT-STATUS.md)，后续继续按 [测试方案](TESTING.md) 有界推进。

## 本机记录

原始输出为 `/private/tmp/epub-round22-{jump-before,jump-production,readiness-before,readiness-refined-before,readiness-native-before,release}-20261030.*`，另留各版探针／App／ReadingPreview、构建、配置、阶段核对及最终源码身份。最终身份清单覆盖两个产品文件及五个测试文件。

忽略的 `local-evidence/source-jump-round22-20261030/` 保存 85 个载荷文件／17,113,024 字节，复制前后及副本逐文件核对；13 个失败轨迹 ZIP 的结构和成员校验通过。清单 SHA-256 为 `19e8ea39fc934ff59611200003e5a1ba827afee89a8cabbe502575a126a4a224`，独立读回复核另存同级 `source-jump-round22-20261030-verification.json`。不上传书籍、日志或轨迹；同盘副本不是异地备份，复制完整不改变原始结果。
