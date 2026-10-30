# 搜索框输入状态同步与关闭保护

日期：2026-10-30，第二十四轮。执行前提交为 [ac33414](https://github.com/TYC1211/epub-editor/commit/ac33414d5c0c3cb02f10b22c8e60c0e33bc4ff7d)。本轮修改 App／SearchPanel 的查询输入状态同步、关闭和快捷键门禁，另补一条旧测试的定位完成等待。版本 0.3.0、依赖、搜索扫描／定位算法、源码补丁、草稿结构、资源预算与测试时限不变。

## 修复与范围

搜索框自身已有即时组合状态，但此前未通知 App。组合输入期间，面板“关闭搜索”或顶栏按钮仍可卸载搜索，查询及活动结果随之消失；应用跳转快捷键也可打开行列窗口。旧版 Chromium 六项中五项有效反证失败：同任务面板／顶栏关闭、跳转快捷键，以及组合状态已提交后的两个关闭入口。四条关闭路径让“共同”查询与 2 / 2 活动结果消失；快捷键让跳转窗口出现。源码、源码光标／选区和 redo 当时保持，不能称为正文或历史丢失。

SearchPanel 现在通过稳定的 onComposition 回调同步开始／结束状态到 App：即时 ref 用于命令门禁，React 状态用于顶栏停用。面板关闭按钮也使用本地即时检查和停用状态。App 在识别到快捷键后、命令处理前拒绝查询组合中的动作；顶栏切换同样拒绝。组合结束不自动关闭或打开窗口，用户可重新操作。

回调由 useCallback 保持稳定，普通父级更新不会触发清理；SearchPanel 卸载时通知结束，释放旧面板的门禁。明确替换项目仍沿用原有清空搜索行为，本轮验证新项目不会被旧查询状态锁住，不承诺跨项目保存搜索输入。

原实现见 [执行前 App](https://github.com/TYC1211/epub-editor/blob/ac33414d5c0c3cb02f10b22c8e60c0e33bc4ff7d/src/App.tsx)、[执行前 SearchPanel](https://github.com/TYC1211/epub-editor/blob/ac33414d5c0c3cb02f10b22c8e60c0e33bc4ff7d/src/components/SearchPanel.tsx)；修改见 [当前 App](../src/App.tsx)、[当前 SearchPanel](../src/components/SearchPanel.tsx)，新增场景见 [查询输入回归](../tests/browser/searchQueryComposition.spec.ts)。本次修复不解释历史自然 React 警告。

## 实际结果分阶段保留

| 阶段 | 实际结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版六场景 | Chromium 1 通过／5 失败（命令 8.540 秒）；项目替换为原本已通过的对照，不能把六项都称为旧版失败 |
| 首次正式包专项 | 三引擎 66 次：65 通过／1 Chromium 旧测试失败（29.219 秒），6 workers；新增六场景共 18 次全部通过，属于该 66 次的子集 |
| 旧测试轨迹核对 | 正常“下一结果”已接受为 1 / 2，但测试在定位完成前记录第 1 行第 1 列；后续才显示该结果对应的第 2 行第 32 列。补定位完成等待，保留原失败 |
| 最终构建 | TypeScript／Vite 通过（命令 0.794 秒），含补等待后的测试；App／SearchPanel 字节与首次专项一致，正式包主文件仍为 index-Cm-MMaO7.js |
| 修正等待后的定向复验 | 仅旧测试单用例三引擎 3 次通过（命令 3.742 秒），实际 3 workers；未重跑整组 66 次，不将初次结果改写为 66 通过 |

所有执行零重试／零跳过／零 flaky，原时限与 retain-on-failure。正式包使用对应构建、独立 4174 预览、不复用服务。首次范围为 searchQueryComposition 六项 18 次、searchNavigation 八项 24 次、shortcuts 两项 6 次、searchVisibilityComposition 六项 18 次，四文件完整运行；不是完整搜索或应用回归。后续三次与首次范围重叠，不能累计成额外完整覆盖。

## 新回归与测试修正

新增五条输入保护场景覆盖同任务关闭／快捷键与状态提交后的关闭，保留查询、活动结果、焦点、源码／选区和真实 redo 分支；组合结束后检查不重放，再执行正常关闭或跳转，并下载核对精确 CRLF 原文和实际 redo／undo。第六条在查询组合期间明确替换项目，检查旧面板卸载、新项目搜索和快捷键恢复、初始历史为空。新增场景同时捕获目标渲染警告与页面异常。

[旧结果失效测试](../tests/browser/searchNavigation.spec.ts) 原先只等结果编号更新，就冻结时钟并记录光标。现在先等首条已接受结果的阅读高亮确认，再冻结时钟、捕获基准；查询／选项／范围／源码变化的失效断言和后续非法导航断言保持。该等待修正后只复验这一用例的三个浏览器版本；产品代码没有为通过该断言再改动。

本轮没有运行单元套件、完整开发／生产或独立 EPUBCheck，也没有重跑首次已通过的其他用例。事件级组合输入不替代真实中文输入法、Mac／Safari 或移动设备；项目替换场景不是查询持久化验收。原 1／5、65／1 和后续 3 通过按阶段保留，其他人工边界见 [项目进展](PROJECT-STATUS.md)，继续按 [测试方案](TESTING.md) 有界推进。

## 本机记录

原始记录为 `/private/tmp/epub-round24-{preflight,query-before,query-production,query-focused}-20261030.*`，另留两次构建、修复前产品／测试、旧测试轨迹核对、配置及初次／最终源码身份。最终身份覆盖两个产品文件与四个测试文件；初次与最终仅旧 searchNavigation 的一条等待断言不同。

忽略的 `local-evidence/search-query-round24-20261030/` 保存 51 个载荷文件／11,216,836 字节，复制前后与副本逐文件核对；6 个失败轨迹 ZIP 的结构和成员校验通过。清单 SHA-256 为 `21bc269a7fa1123685cf709180bcbcf77deb1755d91b31d0bbbdea4eaf3ac81a`，独立读回复核另存同级 `search-query-round24-20261030-verification.json`。书籍、日志和轨迹不上传；同盘副本不是异地备份，复制完整不改变原始结果。
