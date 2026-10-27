# 2026-10-27 开发提交检查点

本页固定记录执行代码 `5156fc3` 的提交与验证事实。后续文档整理不改变这些结果；当前接续计划见 [项目进展](PROJECT-STATUS.md)，全体记录入口见 [文档索引](README.md)。

按用户要求，六轮新开发内容已通过原生 Git 推送到私有仓库 `main`，执行提交为 **[5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4)**，父提交为 `a3752dd199f6238406aca1bf47be99692657a020`。共 31 文件、889 行新增／60 行删除；包版本保持 0.3.0，保留完整回归失败与人工验收边界。

推送后 GitHub REST 已独立核对 main 完整 SHA、父提交、31 文件和 author／committer 均为 `yingcheng tong <tyc1211@qq.com>`；本地 HEAD 与 origin/main 一致且工作区干净。其后的发布说明只更新文档，执行代码保持上述提交。推送日志留本机 `/private/tmp/epub-development-push-20261027.log`。各轮旧 HEAD、未提交状态和 blob 为执行当时的记录；代码推送不改变临时测试证据尚未长期归档和完整验收未通过的事实。

## 本次改动

1. 阅读预览初始化前确认父页面 iframe 布局，保护新视口的阅读位置恢复，见 [第一轮](PREVIEW-VIEWPORT-ACCEPTANCE.md)。
2. 书籍信息／目录弹窗忽略已重新打开后迟到的旧 close 事件，见 [第二轮](BOOK-DIALOG-LIFECYCLE-ACCEPTANCE.md)。
3. 搜索命令即时检查组合输入；源码搜索改为按需逐行扫描，保留整份文件预算、CRLF、UTF-16 偏移和 200 项限制，见 [第三轮](SEARCH-INPUT-ACCEPTANCE.md)。
4. 阅读文字的提交、取消、备份、手动保存／另存、项目替换及快捷键补齐即时组合输入保护，见 [第四轮](READING-IMMEDIATE-COMPOSITION-ACCEPTANCE.md)。
5. 接受原生阅读点击后只确认高亮，防止晚到的选中回声把手动滚动拉回；窄屏测试按逻辑行列定位，Python 自测按 Mac 真实路径比较，见 [第五轮](PREVIEW-CLICK-ACCEPTANCE.md)。
6. 后台保存写入前补查即时输入状态，保护 compositionstart 与 hidden 事件同任务的空隙，见 [第六轮](COMPOSITION-BACKGROUND-SAVE-ACCEPTANCE.md)。

同时补齐 CSS 替换测试保存前后的数据库选区和恢复断言；独立诊断通过，未稳定复现原完整检查的 CSS 失败，未据此改产品。未引入新依赖、数据库字段、版本迁移或更宽输入／资源预算。

## 验证事实

| 范围 | 实际结果与边界 |
| --- | --- |
| 提交前构建 | `npm run build` 通过 |
| 提交前相关单元 | `previewBridge.test.ts`、`search.test.ts` 共 26 项通过；属于专项 |
| 早批完整单元 | 第四轮后、补齐 Java／EPUBCheck 5.4.0 时 453 项全部通过，零跳过；该时点先于第五／六轮 |
| 后续完整单元 | 第五轮 454 项中 419 通过／5 失败／30 跳过，含资源构造 hook、测试和 Java 超时；未通过 |
| 完整生产首轮 | 915 次：769 通过／146 失败，6 workers／fullyParallel／零重试（29.8 分钟）；未通过 |
| 第五轮六并发专项 | 计划 72 次，持续导入前超时后主动停止：24 失败／6 中断／42 未运行 |
| 第五轮顺序诊断 | 单 Chromium 阅读定位／格式／拆并段落 24 项通过，另 CSS 保存／恢复选区 1 项通过；不替代六并发验收 |
| 第六轮顺序诊断 | Chromium 12 通过；Firefox 12 通过；WebKit 1 通过／11 失败，仍有基础预览加载／操作超时 |
| Python 独立工具自测 | 修正 Mac 路径别名预期后 32 项通过；首轮 31／1 失败保留 |

这些检查有重叠，不累计为新增完整覆盖。首轮系统高负载与 WebKit 超时的关联已记录，但未把全部失败归为环境；各轮修复前失败、后续失败和日志路径均保留在对应文档。第六轮后尝试停止诊断时，自动审批服务曾因使用额度到限未执行停止动作；该检查后来自行结束，上表使用最终结果。

提交前日志在本机 `/private/tmp/epub-prepublish-build-20261027.log` 与 `/private/tmp/epub-prepublish-focused-unit-20261027.log`。书籍、导出、trace、依赖、构建结果、凭据及临时探针均不纳入本次提交。本机测试证据尚未独立长期归档；没有执行此检查点的新完整导出集合的独立 bytes／EPUBCheck 验收。

## 接续与人工边界

优先确认本机可稳定执行标准并发检查，逐项排查完整回归失败，再对最终新导出运行独立字节／EPUBCheck 检查。真实中文输入法、Mac／原生 Safari、系统剪贴板及权限、真实阅读器、自然 React 警告／Firefox 恢复波动、大资源规模／低配峰值内存、配额和长期存储仍待人工验收，不以自动化或合成样本替代。

GitHub 来源：[本次执行代码](https://github.com/TYC1211/epub-editor/commit/5156fc385ff2f9fc3b9cada30ea1bbc1be2344c4)、[发布说明](https://github.com/TYC1211/epub-editor/commit/7f21fb753083830acd9868db87b566406b98180b)、[执行前基线提交](https://github.com/TYC1211/epub-editor/commit/a3752dd199f6238406aca1bf47be99692657a020)、[原 README](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/README.md)、[原项目进展](https://github.com/TYC1211/epub-editor/blob/a3752dd199f6238406aca1bf47be99692657a020/docs/PROJECT-STATUS.md)。各轮旧 HEAD、blob 与本地状态均对应当时验证时点。
