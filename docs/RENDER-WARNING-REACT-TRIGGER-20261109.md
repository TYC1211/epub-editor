# React 渲染警告的受控触发验证

2026-11-09，第六十二轮。执行前提交为 [7ae448c](https://github.com/TYC1211/epub-editor/commit/7ae448cf73feca66ee2a0122885078962d4e59dd)。

## 验证目标

[第四十二轮](RENDER-WARNING-STACK-DEPTH-20261106.md) 通过主动调用控制台验证深层堆栈捕获，[第六十一轮](RENDER-WARNING-TEST-CORRELATION-20261109.md) 验证诊断记录按页面编号归属。这轮使用 React 开发版自身的渲染路径触发警告，核对调用栈、原控制台输出及测试归属能同时保留。

新增[诊断用例](../tests/diagnostics/renderWarnings.spec.ts)在页面探针就绪后挂载独立的[测试组件](../tests/diagnostics/fixtures/renderPhaseUpdate.ts)。子组件在渲染期间调用 `requestProbeParentUpdate` 更新父组件，React 发出警告后，组件值从 0 变为 1。设置 `EPUB_RENDER_PROBE_PAGE_IDS=1` 可在 Playwright 报告中保留对应的页面编号。

```bash
EPUB_RENDER_PROBE_PAGE_IDS=1 npm run test:diagnostics -- --grep 'controlled React render-phase update'
```

## 结果

| 阶段 | 结果 |
| --- | --- |
| React 受控触发 | Chromium、Firefox 和 WebKit 各一项通过（共 3.115 秒）。终端转发三条原警告，JSONL 记录三条警告和三条就绪事件。每条警告按页面编号匹配到唯一测试和就绪事件。 |
| 原深层堆栈自检 | 三引擎各一项通过（共 2.882 秒）。本阶段关闭报告编号，保留原有深层栈、刷新、控制台转发和隐私边界检查。 |
| 默认诊断入口 | `npm run test:diagnostics` 同批运行两组用例，6 项通过（4.689 秒），实际 6 个 worker、零重试。报告无页面编号注释，JSONL 两类受控警告各 3 条。 |
| 正式包 | 构建通过（0.710 秒）。产物中未检出测试组件和探针标记。 |

两次分组运行各用 3 个 worker、零重试，日志和报告分开保存。开启编号的三条 React 堆栈均包含探针模块、React 更新路径 `scheduleUpdateOnFiber` 及测试组件的具名调用 `requestProbeParentUpdate`。Chromium、Firefox 和 WebKit 分别保存 18、28、16 行堆栈。

## 验收边界

警告由测试夹具刻意触发。本轮验证范围为构建及上述渲染诊断专项。历史 App／ReadingPreview 和 App／BookInfo 的自然警告仍待取得调用栈和确定触发步骤，见 [项目进展](PROJECT-STATUS.md)。

配置、报告、JSONL 和验证脚本保存在本机 `local-evidence/render-warning-react-round62-20261109/`。归档回读核对了 40 个文件共 241,621 字节，清单 SHA-256 为 `800af21fabc3ee83d5a827d2741ec1db2ff5e21942f78a18b31ae34a2ce89d8c`。
