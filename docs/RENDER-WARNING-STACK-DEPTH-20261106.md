# 渲染警告诊断的调用栈深度

2026-11-06，第四十二轮。执行前提交为 [bea4c8e](https://github.com/TYC1211/epub-editor/commit/bea4c8eeb56db1d36ae87bd31c0e21a3a147bc83)。本轮补齐显式诊断入口中深层触发调用的取证。

## 捕获范围

[探针](../scripts/render-warning-probe.ts) 识别目标渲染警告后，只在构造 Error 并读取 stack 时临时放宽浏览器提供的帧数设置。仅当 Error.stackTraceLimit 是自身可写数据属性且值大于 0、小于 40 时，临时设为 40。转发到原控制台前恢复原值。更高或无限的设置、显式禁用、只读、访问器或缺失属性沿用浏览器原有行为。自定义堆栈格式化失败时继续转发原警告，并记录空堆栈。

客户端及服务端的 16,384 个 UTF-16 代码单元上限继续生效；较深调用仍可能被帧数或字符上限截断。只扩展显式诊断入口已经采集的调用栈，JSONL 字段、URL 清理和额外控制台对象的过滤规则沿用 [入口说明](RENDER-WARNING-LOCAL-PROBE-20261029.md)。

## 定向验证

| 阶段 | 结果 |
| --- | --- |
| 旧探针 Chromium 反证 | 新增深层受控场景失败 1 次（命令 1.603 秒）。帧数固定为 10，日志保留近端警告函数和 8 个递归帧，缺少外层 startControlledWarning。失败 trace 的 15 个成员 CRC 均通过。 |
| 最终三引擎自检 | [同一用例](../tests/diagnostics/renderWarnings.spec.ts) 在 Chromium、Firefox、WebKit 各通过 1 次（命令 3.821 秒，实际 3 workers，零重试、跳过或 flaky，原 30 秒时限）。Chromium 日志实录 21 帧，包含外层调用；原控制台收到受控警告时和调用返回时均为 10。三条受控警告均能与各自 ready 记录对应，额外控制台对象未进入诊断 JSONL。 |
| 独立边界检查 | Node 22.23.4 V8 隔离环境执行原样嵌入模块，替代浏览器和 Vite 消息环境，9 个受控场景通过。覆盖 10／80／无限／0、属性缺失／只读／访问器、格式化抛错和字符上限，并核对转发参数、接收者及属性状态。 |
| 构建与入口隔离 | 构建通过（0.595 秒）。独立普通开发服务的首页和主模块均为 HTTP 200，未载入探针。正式包 HTML／JS 无探针标记，构建前后 10 个 dist 文件的大小及 SHA-256 一致。 |

该用例使用递归调用模拟警告，保留的外层函数来自测试。ReadingPreview、BookInfo 的自然警告调用栈仍待分别获取。未运行应用浏览器套件、大资源或全量，历史轨迹超时仍见 [P0](PROJECT-STATUS.md)。

## 本机证据

旧版失败、最终 JSON／JSONL、独立边界检查、隔离检查和源码身份记录保存在忽略的 `local-evidence/render-warning-stack-round42-20261106/`。执行前探针可见 [原实现](https://github.com/TYC1211/epub-editor/blob/bea4c8eeb56db1d36ae87bd31c0e21a3a147bc83/scripts/render-warning-probe.ts)。

归档含 46 个载荷文件，共 293,207 字节。逐文件读回复核及旧版失败 trace 的成员 CRC 通过，清单 SHA-256 为 `bae8b3bffba09d1ad4c019035576306ed6869c24543b4655c9e30ba7d33480ca`。
