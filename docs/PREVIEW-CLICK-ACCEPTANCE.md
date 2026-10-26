# 阅读原生点击确认与 Mac 测试前提

日期：2026-10-27。第五轮修改已包含于 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4) 并推送。历史基线为 [a3752dd](https://github.com/TYC1211/epub-editor/commit/a3752dd199f6238406aca1bf47be99692657a020)。本轮不称完整验收通过。

## 可复现的问题与修复

原生预览点击发给父页面后，父页面更新选中状态，再把选中项发回预览。旧桥接将首次收到的新选中项再次滚入视口；如果点击确认晚于用户接下来的手动滚动，会把阅读位置拉回。

新增受控浏览器回归先通过公开“跳转行”选中后部段落，再截留前部段落的真实点击消息。确认旧高亮仍保持后，将阅读位置设为 850，再通过当前 frame 的原生 postMessage 通道释放同一认证载荷。等待父页面源码位置确认与后续选中命令／帧任务后，旧代码实际为 0，预期为 850。修复前单 Chromium 诊断 **1 失败／1 通过**（5.0 秒），另一项证明有未提交文字时拒绝其他段落点击，不能改变高亮或文字。

修复：`App.selectNode` 明确返回是否接受；`ReadingPreview` 只对接受的点击立即发送 `locate: false` 的高亮确认。桥接记录选中项但不滚动，后续相同状态回声仍幂等。拒绝时不发确认，不在子页面自行猜测接受结果。源码主动选择其他段落和显式“定位阅读”仍按原规则定位。认证仍检查当前 Window、opaque origin、channel、节点及导航标记；没有新增源码写权限或扩大沙箱。

## 同批测试前提修正

- 快捷键测试先等待原生点击完成源码映射，再记录光标；仍断言后续快捷键不改变光标／历史。
- 窄屏格式和拆并段落原用 ArrowDown 推算源码行，实际会按视觉换行移动。失败快照如首段本应第 4 行第 16 列选中文字，却为第 4 行第 11 列；拆并用例亦落在标签或前一行。现使用应用公开“跳转行”的逻辑行与 UTF-16 列，再保留原生 Unicode 方向键选取。等待实际导入标题，保留格式、限制、源码精确下载、撤销重做、草稿与无横向溢出的原断言，不关闭自动换行。
- Python 独立校验器自测的预期 JAR 路径改为 `.resolve()`，与工具一直采用的真实路径一致。首轮 31 通过／1 失败及修正后 **32 通过**（39.355 秒）分别保留；未改校验器策略。

## 当前验证

| 检查 | 实际结果 |
| --- | --- |
| 构建 | 通过 |
| 桥接单元 | 18 项通过（336 ms）；新增不滚动确认／后续幂等／显式定位仍生效的组合断言 |
| 修复后两个点击诊断 | Chromium 单 worker 2 项通过（4.5 秒）；仅诊断，不替代标准三引擎条件 |
| 六并发三引擎专项 | 计划 72 次，24 失败、6 中断、42 未运行；持续导入前超时后主动 SIGINT 停止，退出 130，无通过项，不称验收通过 |
| 单 Chromium 顺序诊断 | 24 项通过（43.8 秒），含完整阅读定位、格式与拆并段落三文件；仅诊断 |
| 新完整单元首轮 | 454 项中 419 通过／5 失败／30 跳过，49 文件中 40 通过／9 失败（109.99 秒）。失败包括资源构造 hook／测试超时及 Java ETIMEDOUT；未通过，日志保留。早批 453 全通过为此前时点，不能改写成此次通过 |

完整首轮的 769／146 及系统高负载线索另见 [Mac 完整检查](MAC-REGRESSION-20261027.md)。本轮六并发失败不会被单 worker 诊断抵销；完整生产尚未重新通过。

日志均为本机临时证据：`/private/tmp/epub-preview-click-before-native-replay-20261027.log`、`epub-preview-click-fixed-serial-diagnostic-20261027.log`、`epub-preview-click-build-20261027.log`、`epub-preview-click-unit-fixed-20261027.log`、`epub-preview-mobile-fixed-development-20261027.log`、`epub-preview-mobile-fixed-serial-diagnostic-20261027.log`、`epub-preview-click-full-unit-20261027.log`、`epub-python-selftests-20261027.log`、`epub-python-selftests-fixed-20261027.log`。各浏览器输出在对应 `test-results/preview-*` 目录，不覆盖完整首轮。

前期探针的监听器注册过晚或重新 dispatch 原 MessageEvent 未被应用接受，相关未充分延迟的通过／映射前提失败保留在 `preview-click-before*`；它们不作为竞态复现或修复通过证据。最终受控回归明确验证截留期间旧高亮未变，并使用同一当前 frame 的原生认证通道。

## 验证边界与来源

真实输入法、触摸与快速手动滚动、原生 Safari、系统剪贴板、阅读器、自然发生的 Firefox 恢复波动／React 警告、长期存储和更大资源规模仍待人工验收。单 Chromium 顺序诊断不证明三浏览器并发稳定，也不解释所有历史失败。本轮没有 schema、依赖、锁文件、版本或输入／资源预算变化。

基线来源：[App](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/src/App.tsx)、[ReadingPreview](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/src/components/ReadingPreview.tsx)、[预览桥接](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/src/core/previewBridge.ts)、[原定位回归](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/tests/browser/readingPosition.spec.ts)。修复代码已在 [5156fc3](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4)，工作区对应 [App](../src/App.tsx)、[组件](../src/components/ReadingPreview.tsx)、[桥接](../src/core/previewBridge.ts) 与测试。
