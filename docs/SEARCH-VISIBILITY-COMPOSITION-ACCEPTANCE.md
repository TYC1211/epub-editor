# 顶栏搜索切换与快捷键的即时输入保护

日期：2026-10-30，第二十三轮。执行前提交为 [f2e3fc7](https://github.com/TYC1211/epub-editor/commit/f2e3fc7b9ec5b9c9e9d8706ac156a6c34ca8c091)。本轮只修改 App 的顶栏搜索按钮及共享快捷键输入门禁，版本 0.3.0、依赖、搜索扫描／定位算法、源码补丁、草稿结构、资源预算和测试时限不变。

## 问题与修复

顶栏“全书搜索”此前只在 busy 时停用，直接切换 searchOpen；源码 compositionstart 已进入 CodeMirror、React composing 尚未提交时，共享快捷键仍会打开或重新聚焦搜索。输入期间可能因此打开搜索、卸载已有查询或转移焦点。

旧版 Chromium 六项均有效复现：源码顶栏打开／关闭、源码快捷键打开／重新聚焦、阅读输入期间顶栏打开／关闭。五项在搜索可见性或查询状态断言观察到变化；重新聚焦项搜索状态未变，但源码确实失去焦点。两条关闭路径让原有“甲”查询消失，打开路径出现原先不存在的搜索框。源码、光标／选区、未提交阅读文字及 redo 深度当时保持，不能把这六项表述成正文或撤销历史丢失。

顶栏现在通过 toggleSearch 在切换前检查实时源码 compositionStarted 与 readingComposingNow，并在 React 组合状态提交后停用按钮；共享快捷键门禁也补查实时源码状态，避免提前增加搜索 focusKey。组合结束不自动重放。普通顶栏切换与快捷键打开／重新聚焦保持原语义，重新聚焦已有查询不会清空它；用户正常关闭仍沿用原有关闭行为。

覆盖的入口是顶栏和应用搜索快捷键。搜索框自身的输入规则、搜索面板内部关闭逻辑及其他工具入口沿用各自实现；共享门禁对其他已识别快捷键也先检查源码状态，但本轮直接新增的反证和场景集中在搜索。快捷键定义和 preventDefault 的原处理顺序不变。

原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/f2e3fc7b9ec5b9c9e9d8706ac156a6c34ca8c091/src/App.tsx)，修改见 [当前 App](../src/App.tsx)，新回归见 [搜索显隐与输入](../tests/browser/searchVisibilityComposition.spec.ts)。本次修复不作为历史自然 React 警告或所有恢复波动的根因解释。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版反证 | Chromium 六项失败（命令 9.127 秒），观察到上述搜索状态或焦点变化，原始日志与轨迹保留 |
| 最终构建 | TypeScript／Vite 通过（命令 0.619 秒） |
| 最终正式包专项 | 三引擎 42 次全部通过（命令 21.357 秒），每引擎 14；6 workers／fullyParallel／零重试／零跳过／零 flaky，原时限与 retain-on-failure |

正式包使用新构建、独立 4174 预览、不复用服务。范围为 searchVisibilityComposition 新六项 18 次、shortcuts 原两项 6 次、search 原两项 6 次、searchSourceComposition 原四项 12 次，四个文件完整运行；不是完整搜索或应用回归。原场景覆盖正常搜索／保存快捷键、查询重新聚焦、跨章搜索、实体匹配及源码输入期间搜索定位保护。

新增场景先建立真实 redo 分支，准备搜索关闭或保留已有查询的状态，并聚焦源码单光标或含未提交文字的阅读输入框；同任务发出 compositionstart 与已启用顶栏按钮／isComposing 为 false 的搜索快捷键。检查搜索显隐、查询／结果编号、输入焦点、源码、光标、选区、视图、未提交文字及历史不变，组合结束后再核对不重放。随后实际切换或重新聚焦，阅读文字仍保留；最后取消未提交编辑、下载精确核对 CRLF 原文，并执行 redo／undo 核对分支文本。新场景同时捕获目标渲染警告及页面异常。

本轮没有运行单元套件、完整开发／生产或独立 EPUBCheck。事件级组合输入不替代真实中文输入法、Mac／Safari 或移动设备；未新增窄屏专项。原始六次失败不因最终通过而改写，其他人工边界见 [项目进展](PROJECT-STATUS.md)，后续继续按 [测试方案](TESTING.md) 有界推进。

## 本机记录

原始记录为 `/private/tmp/epub-round23-{preflight,search-before,build,search-production}-20261030.*`，另留修复前 App／测试、配置、最终源码身份和执行记录。新增测试在旧版及最终专项之间字节一致，最终产品与四个测试文件对应同一身份清单。

忽略的 `local-evidence/search-visibility-round23-20261030/` 保存 38 个载荷文件／11,029,974 字节，复制前后及副本逐文件核对；6 个失败轨迹 ZIP 的结构与成员校验通过。清单 SHA-256 为 `6b15a141da5ed7124775b7ec59c81b3292bddbb999591ded2389c43d4a512310`，独立读回复核另存同级 `search-visibility-round23-20261030-verification.json`。书籍、日志、轨迹不上传；同盘副本不是异地备份，复制完整不改变原始结果。
