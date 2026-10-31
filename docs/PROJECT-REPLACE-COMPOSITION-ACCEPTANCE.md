# 项目替换准备阶段的即时输入保护

日期：2026-10-31，第三十二轮。执行前提交为 [65519e2](https://github.com/TYC1211/epub-editor/commit/65519e20ce2b0d7e77c728db93bdaede30f63bc8)。只在 prepareReplace 的开始与草稿 flush 返回后补查即时输入；版本 0.3.0、依赖、草稿事务、源码算法与预算不变。

## 问题与改进

旧准备入口只检查 React 源码组合状态和阅读即时标记。同任务触发源码 compositionstart 与重载示例时，旧状态仍可放行；等待草稿 flush 的过程中也可能收到晚到组合事件，旧代码随后仍转入确认或替换。

旧版仅运行 clean source reset Chromium 单项，有效复现原编辑器 DOM 已被替换；没有把其他五场景或 flush 迟发路径称为已取得旧版反证。现在开始时额外检查 CodeMirror compositionStarted，await flush 后再次读取源码及阅读即时标记；拒绝沿用“请先完成输入法输入，再切换项目”提示，不弹确认或继续替换，也不在输入结束后补发。

修复在共享准备入口覆盖重载、打开 XHTML／EPUB、载入示例及草稿恢复。它不撤销已经完成的草稿提交，也不宣称保护后续文件读取、导入、身份匹配等所有异步阶段。阅读晚到标记在代码中同样复查，但本轮迟发测试只独立验证源码事件。

见 [App](../src/App.tsx)、[新回归](../tests/browser/projectReplacementComposition.spec.ts)、[执行前入口](https://github.com/TYC1211/epub-editor/blob/65519e20ce2b0d7e77c728db93bdaede30f63bc8/src/App.tsx)。这不作为自然 React 警告或历史轨迹超时的根因解释。

## 验证按阶段保留

| 阶段 | 实际结果与边界 |
| --- | --- |
| 旧版反证 | clean reset Chromium 单项失败，原编辑器 isConnected 为 false，命令 1.720 秒 |
| 首次构建 | 测试确认记录器的可选 message 类型检查失败；该构建止于 TypeScript，未生成新正式包，日志保留 |
| 类型修正后构建 | 通过；只补测试的空参数归一化，随后运行正式包专项 |
| 首次正式包 | 33 次为 30 通过／3 失败（18.438 秒）；三个失败均是事务门控 held=0，未进入迟发输入断言，不能计为通过 |
| 门控修正后 | 仅该迟发用例三引擎 3 次通过（3.906 秒）；最终构建通过（0.589 秒），产品源码与首次 33 次时字节一致，未重跑整组 33 次 |

首次门控替换数据库 transaction 方法，但 Dexie 在打开数据库时已缓存绑定函数，所以没有拦到完成交付。最终改为包装 IDBTransaction.prototype.oncomplete 的原生 descriptor，仅目标库、readwrite、含 drafts 的第一次匹配处理器被门控；真实请求和事务提交仍照常发生，只延迟 Dexie 收到完成回调。原失败与两版测试快照保留。

初次范围每引擎 11 项：新六项、drafts 前三项正常恢复、readingImmediateComposition 的 reading reset 一项、epub 的加密导入保留旧书一项。新六项的前五项三引擎共 15 次及既有 15 次均在首次通过；迟发一项三引擎在门控修正后单独通过。配置上限 6 workers、fullyParallel、零重试／跳过／flaky、原时限及 retain-on-failure，使用独立 4174 新正式构建，不复用服务。

五条初始路径涵盖干净示例 reset、BOM／CRLF 草稿与 redo 下的 reset、实际 XHTML／EPUB input 事件、示例请求；验证不确认、不替换、原编辑器／源码／光标／选区／历史／焦点保持、无示例 fetch，结束不重放，明确再次操作后正常激活新项目。迟发路径在真实事务完成但 Dexie 回调暂缓时注入源码事件，验证准备过程停下并保留已有修改，之后明确重载成功。

确认窗口用调用记录器代替并返回 true，不能称为真实系统确认操作。迟发事件发生在 busy 只读期间，属于受控晚到事件模拟；组合事件及自动浏览器不代替真实 IME、Mac／Safari 或物理文件选择。未跑全量、大资源、独立 EPUBCheck 或单元套件，其他人工边界见 [项目进展](PROJECT-STATUS.md)。

## 本机留存

原日志与配置以 /private/tmp/epub-round32-* 区分旧版、构建失败、初次 30／3 和修正门控后三次；最终身份覆盖 App 和四个测试文件。

忽略的 local-evidence/project-replace-round32-20261031/ 保存 43 个载荷文件／7,653,982 字节，逐文件复制和独立读回复核通过；4 个失败 trace ZIP 结构／成员校验通过。清单 SHA-256 为 3461613dd35f6d9fb110dca1f53ed5c271b67f21631656264f15f2eea8e05bc9，复核另存同级 project-replace-round32-20261031-verification.json。不上传书籍、导出或轨迹；同盘副本不是异地备份，复制完整不改变失败阶段。

2026-10-31 第三十六轮后续：文件读取／导入后的身份附着、匹配返回和恢复结果启用前已补齐实时输入复查；本轮原始结果不重写，旧版新反证与专项范围见 [异步阶段接续](PROJECT-REPLACE-ASYNC-COMPOSITION-ACCEPTANCE.md)。该接续仍不是全过程取消或真实 IME 验收。
