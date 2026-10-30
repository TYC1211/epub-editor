# 渲染警告诊断的浏览器上下文

日期：2026-10-30，第二十八轮。执行前提交为 [3dcb82e](https://github.com/TYC1211/epub-editor/commit/3dcb82e8063f41f5438bada7e346a57e6b9fa6c4)。本轮只修改显式诊断工具及其自检，应用源码、版本 0.3.0、依赖、预算与配置保持不变。自然 React 警告与旧 trace 合并超时根因仍未定位。

## 补齐的上下文

原探针只记录 pageID、页面路径和时间，多浏览器共用一个 JSONL 时，没有页面提供的浏览器标识可供对应。旧探针的 Chromium 单项反证确认真实 ready 记录中 userAgent 为 undefined；没有把它称为自然 React 警告复现。

现在 ready 与 warning 都带 userAgent，取自页面 navigator.userAgent，客户端和服务端均只保留前 512 个 UTF-16 代码单元。服务端拒收缺失或非字符串字段，空字符串原样保留；不根据字段推断引擎、版本或平台。UA 可以被浏览器配置或用户改写，实际引擎仍须以执行环境核对。

入口继续使用 `npm run dev:diagnostics`，用法见 [第十三轮说明](RENDER-WARNING-LOCAL-PROBE-20261029.md)。更新工具后刷新诊断页面，确认新 pageID 的 ready 已落盘且带有 userAgent；旧页面缺失字段的消息会被拒收，已有历史日志不会补写新字段。原控制台输出、堆栈、URL 去 query／hash 和额外正文对象不落入 JSONL 的规则保留。

实现与测试见 [探针](../scripts/render-warning-probe.ts)、[工具自检](../tests/diagnostics/renderWarnings.spec.ts)，执行前实现见 [原探针](https://github.com/TYC1211/epub-editor/blob/3dcb82e8063f41f5438bada7e346a57e6b9fa6c4/scripts/render-warning-probe.ts)。诊断仍仅通过本机开发连接记录，不加入普通开发或正式包。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 冻结旧探针反证 | 只运行 Chromium 一项，缺失 UA 的真实 ready 断言失败，命令 2.499 秒；日志和 trace 保留 |
| 最终工具自检 | Chromium／Firefox／WebKit 各一项，3 次全通过，命令 3.096 秒；配置上限 6 workers，实际使用 3 workers，fullyParallel／零重试／跳过／flaky，原时限与 retain-on-failure |
| 构建 | TypeScript／Vite 通过，命令 0.572 秒 |
| 普通开发隔离 | 新启动独立 5177 服务，页面 HTTP 200，HTML 与 main 模块不含探针标记；未复用服务，检查后只关闭本次进程 |
| 正式包隔离 | HTML／JS 不含探针标记；构建前后全部 10 个 dist 文件的大小与 SHA-256 相同 |

自检仍是原来的每引擎一项：核对 ready／warning 与页面 UA 一致、刷新后新 pageID 和相同 UA；原非法 URL、原控制台输出、调用者堆栈和内容隔离断言保留。另用独立受控 pageID 发送字段边界消息，验证缺失／对象被拒收，超长值仅留前 512、尾部及额外正文不落盘，空串保持。受控假警告与边界消息都是工具自检，不是自然问题或真实浏览器身份认证。

本轮没有重复自然场景调查，没有运行产品浏览器专项、单元、完整开发／生产、大资源、慢恢复压力或独立 EPUBCheck，也未扫描／修复旧大 ZIP。工具自检通过只说明这次字段链路与过滤符合断言；自然调用栈、实际触发步骤和旧合并耗时仍见 [P0](PROJECT-STATUS.md)，真实输入法、阅读器、Mac／Safari 与长期存储验收继续保留。

## 本机证据

原日志、JSON／JSONL、配置和身份记录以 /private/tmp/epub-round28-* 区分旧版与最终阶段；测试文件在有效反证与最终自检之间未再修改。最终身份核对工具／测试及八个未改动的应用、配置和依赖文件。

忽略的 local-evidence/render-warning-browser-round28-20261030/ 保存 39 个载荷文件／377,226 字节，复制前后逐文件核对及独立读回复核通过；1 份失败 trace ZIP 的结构和成员校验通过。清单 SHA-256 为 61ae65ffa47ae339c55542b281646d5b381b247ce4af4b96371bd29eaabad655，复核另存同级 render-warning-browser-round28-20261030-verification.json。证据不上传，同盘副本不是异地备份，原失败阶段保持不变。
