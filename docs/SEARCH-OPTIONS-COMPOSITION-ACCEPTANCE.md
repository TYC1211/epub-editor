# 搜索选项的即时输入保护

日期：2026-10-30，第二十五轮。执行前提交为 [f12d32d](https://github.com/TYC1211/epub-editor/commit/f12d32dc9c69c8344efc385147ca834af09dd903)。本轮只修改 SearchPanel 三个选项控件的组合输入保护，版本 0.3.0、依赖、搜索扫描／定位算法、200ms 延迟、1600 万扫描预算、200 条结果上限及测试时限不变。

## 问题与修复

搜索框已有组合输入状态，但文件范围、区分大小写和源码模式此前仍可操作，onChange 会立即修改设置并清掉 active。旧版 Chromium 的三个同任务场景和一个状态已提交后的大小写场景均有效复现：对应选项发生变化，活动结果从 2 / 2 变为 0 / 0，结果列表暂时清空。查询文字、源码、源码光标／选区和 redo 当时保持，不能称为正文或历史丢失。

三个控件现在在查询组合期间停用，并在 onChange 开头检查 composingNow，覆盖 React 停用状态尚未提交的空隙。结束后恢复普通操作，不自动应用被拒绝的选项；原 setter 和 setActive(null) 顺序保留，正常选项变化仍重新计算结果并重置活动编号。范围是搜索框自身的组合输入，不将它扩展为所有输入控件或模态入口的统一验收。

原实现见 [执行前 SearchPanel](https://github.com/TYC1211/epub-editor/blob/f12d32dc9c69c8344efc385147ca834af09dd903/src/components/SearchPanel.tsx)，修改见 [当前 SearchPanel](../src/components/SearchPanel.tsx)，新回归见 [搜索选项输入保护](../tests/browser/searchOptionComposition.spec.ts)。App、核心搜索和草稿实现未改动。

## 实际检查

| 阶段 | 结果与边界 |
| --- | --- |
| 浏览器准备 | Chromium／Firefox／WebKit 实际启动与关闭通过 |
| 旧版反证 | Chromium 四项失败（命令 8.112 秒），均观察到实际设置和活动结果变化，原始日志与轨迹保留 |
| 最终构建 | TypeScript／Vite 通过（命令 0.628 秒） |
| 最终正式包专项 | 三引擎 60 次全部通过（命令 28.242 秒），每引擎 20；6 workers／fullyParallel／零重试／零跳过／零 flaky，原时限与 retain-on-failure |

正式包使用新构建、独立 4174 预览、不复用服务。范围为 searchOptionComposition 新四项 12 次、searchNavigation 原八项 24 次、searchScope 原两项 6 次、searchQueryComposition 原六项 18 次，四文件完整运行；不是完整搜索或应用回归。没有运行 searchLimits 大资源用例、单元套件、完整开发／生产或独立 EPUBCheck，不借先前预算边界结论作为本轮重跑。

新场景先建立真实 redo 分支，查询“共同”两结果并定位到 2 / 2，等待阅读高亮完成后再记录基准。Checkbox 用原生 click，select 用原 value／change 路径，旧版反证也核实它们确实进入处理器。核对设置、查询、结果编号／列表、焦点、源码、光标、选区与历史不变；结束后检查不重放，再实际修改选项、重新定位、下载精确核对 CRLF 并执行 redo／undo。单 XHTML 夹具切到自身范围后仍有两结果，这是预期；多文件／窄屏正常行为由原 searchScope 场景覆盖。

新增场景捕获目标渲染警告与页面异常。事件级组合输入不替代真实中文输入法、Mac／Safari 或移动设备。四次旧版失败不因最终通过而改写；既往第二十四轮的 65／1 亦保留，其他人工边界见 [项目进展](PROJECT-STATUS.md)，后续继续按 [测试方案](TESTING.md) 有界推进。

## 同轮 P0 只读线索

本轮另只读核对第十二轮七个残缺 ZIP。原始 local-header 候选扫描中，最后匹配候选五份为 `1-trace.trace`、两份为 screencast JPEG；没有验证 CRC、解压流终点或 data descriptor，因此没有建立可靠条目链，不能把这些候选称为最后成功条目，候选后字节数也不是可靠条目压缩大小。扫描报告的原始 central／EOCD／ZIP64 EOCD 魔数匹配均为零；主线程独立核对七个候选头、EOCD 尾部及 size／mtime，元数据未变化。

现装 Playwright 的多临时 ZIP 合并路径会读取条目流并交给未指定选项的 addReadStream；所读实现对 method 8 默认解压、写出默认压缩级别 6，全部数据完成后才写 central／EOCD。相关代码位置、摘录和 SHA-256 随本机摘要保存；这不冒充历史执行时的逐文件代码身份，也不证明 CPU、磁盘或并发是超时根因。原七项失败和独立 30 秒保存阶段结论保持，合并为何未完成仍是 P0，未重跑或修复旧 ZIP。

2026-10-31 第三十五轮后续：只对其中两份 JPEG 尾候选补做顺序 raw-deflate EOF／CRC／描述符校验，确认其截断前 40／82 个完整条目；其余五份与本轮原始候选结论不重写，见 [后续校验范围](TRACE-LOCAL-PREFIX-OBSERVATION-20261031.md)。

## 本机记录

原始输出为 `/private/tmp/epub-round25-{preflight,options-before,build,options-production}-20261030.*`，另留修复前组件／测试、配置与最终源码身份。只读 P0 摘要为 `epub-round25-trace-observation-20261030.json`。新增测试在旧版与最终专项间字节一致；最终身份覆盖 App、SearchPanel 和四个测试文件。

忽略的 `local-evidence/search-options-round25-20261030/` 保存 36 个载荷文件／9,565,407 字节，复制前后及副本逐文件核对；本轮 4 个失败轨迹 ZIP 的结构和成员校验通过。清单 SHA-256 为 `b3b1527ba56f94f8c89c05792347084c519ba57fe024edc14beb8501503d3205`，独立读回复核另存同级 `search-options-round25-20261030-verification.json`。该副本只包含旧 ZIP 的只读摘要，没有重新复制旧大轨迹；书籍、日志和轨迹不上传，同盘副本不是异地备份，复制完整不改变原始结果。
