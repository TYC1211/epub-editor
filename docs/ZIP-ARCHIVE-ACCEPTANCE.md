# ZIP 压缩包实际字节边界验收

日期：2026-10-04，基于 `c124d36`，独立分支核心 `ab2ad52` 已集成main为 `27bdfa2`。仅增加测试与文档，**不改产品、依赖、数据库或64/24/128 MiB/3000安全上限**。验证真实64 MiB整包/下一字节、生成包的真实下一字节拒绝及完整原书草稿/保真导出；不是累计128 MiB、峰值内存或大图显示完整验收。

## 精确包大小与真实载荷

压缩包上限为 **64 × 1024 × 1024 = 67,108,864 bytes**，包括本地头、压缩载荷、中央目录和EOCD，不是解压总量、单条目、UTF-16或浏览器内存预算。`inspectZip`在解压前按实际输入数组长度拒绝下一字节；App的文件入口还在 `File.arrayBuffer` 之前核对真实 `File.size`，两层消息分别为 `EPUB 压缩包超过 64 MiB 限制。` / `EPUB 超过 64 MiB 的压缩包限制。`。

[zipArchiveLimits.ts](../tests/fixtures/zipArchiveLimits.ts)从9文件小书增加3个OPF声明但未链接的PNG，最终**12非目录文件/9 manifest/2 spine/3 XHTML**。前两个资源各22 MiB，最后约20 MiB：用内部零长度占位生成一次，准确测量固定头与原小文件实际压缩长度，随后以完整PNG载荷替换，返回值必须严格等于上限或下一字节。占位包不会作为输入，不能称空文件/注释/伪造声明验收。

三张图均是合法1×1 RGBA、IEND前有有效CRC的完整tEXt块（`Synthetic`关键词、重复ASCII `A`）；前两张使用相同完整资源字节、路径不同。大图采用STORE，压缩比为1，单项<24 MiB，解压累计<64 MiB、远低128 MiB，记录数12；不因高压缩比或其他预算误拒绝。原小XHTML/CSS使用DEFLATE 6，mimetype首条目/无压缩。无ZIP comment、尾部垃圾、畸形声明或巨型栅格。

本轮固定载荷观测值：

| 输入/输出 | ZIP bytes | 前两个PNG各bytes | 最后PNG bytes | 结果 |
| --- | ---: | ---: | ---: | --- |
| 正好上限原输入/未改输出 | 67,108,864 | 23,068,672 | 20,968,196 | 接受/安全输出 |
| 下一字节完整原输入 | 67,108,865 | 23,068,672 | 20,968,197 | 预拒绝 |
| 安全缩短修改输出 | 67,108,858 | 23,068,672 | 20,968,196 | 安全输出/再导入 |

固定头及小文件实际压缩合计3324 bytes；ZIP带生成时间，包散列不保证跨轮相同。前两个PNG完整SHA-256为 `80bf40a2f095990c187a3a3153cb88d0558af81e30cac90965f62b496b89553d`；最后原/下一字节分别为 `8c49b6400141f935f225cfbdfa08f35c5c876ac187e48022ca45845658b15fbd` / `7014d84230a4beffec372688d67b9ee9eacb7a04e94de865c40f81a9a932d86b`。

下一字节输入也有完整PNG/新CRC与正确本地/中央大小，改变最后PNG的真实载荷，不靠下报/上报声明。独立JSZip全量CRC/字节读取通过，产品仍按实际包大小拒绝，核心spy观察JSZip加载0次。

**大资源不在预览解码**，阅读仍仅原小图和小正文；完整输入/原ZIP草稿/导出包含它们。不把64 MiB包可读写称大图显示、像素/字体/峰值内存或低配PC合格。

## 生成后保护与源码长度区别

导出重新DEFLATE时这些重复ASCII资源会超过300，既有修复将它们一批改STORE后重查所有ZIP预算。未改输出正好67,108,864 bytes；本轮安全局部修改 `ZIP 压缩包边界原文。` → `ZIP 压缩包新文。` 后输出少6 bytes，其余文件和4处CRLF保持。生成后的合法输出仍需独立解压/CRC/逐条核对。

等长替换为 `ZIP 压缩包边界新文。` 的UTF-16/UTF-8源码长度都不变，但小章压缩表示增加1 byte，最终包真实为 **67,108,865 bytes**。产品正确拒绝，不能放宽ZIP上限或将等长编辑误认成包大小必然不变；源码/修改/草稿可以保留，修正后再明确导出。核心观察实际两次generate结果，不模拟大小或错误。

原/等长超包/安全缩短源码SHA-256分别为 `4eb9efd832e9725fc7571d070c9a9c9aebb18eab0582cba85a9a75c0a3c188dd` / `fd637665e0fc35f9b6b210629ef2f0edbbcada375ce31a6caf34bfdfd4b06bb8` / `8f09695ec4ffca7a315bca5c43d972b0dbec78d0f4292c0109428bf97f342acd`。

初轮核心4项为3过/1失败：最初将等长修改作为可导出正向，实际最终包+1触发正确保护。校准小章压缩字节后，保留它为显式负向，另用缩短的单一范围修改作正向，并增加精确输出长度断言；**未改产品或预算、未删拒绝场景/放宽字节断言**。最终5项核心专项通过。

## 回归范围与当前状态

核心 [zipArchiveLimits.test.ts](../tests/zipArchiveLimits.test.ts) 共5项：

1. 固定64 MiB实际包/完整PNG CRC及1×1扫描行，无comment/尾部，各预算区分。
2. 完整上限读入、12文件/9manifest/2spine、全部CRC/逐条字节与未修改身份。
3. 正好包/安全单处CRLF修改的全文件保真导出，分别精确上限/少6字节，所有大资源不丢。
4. 等长修改生成真实下一字节包时最终拒绝，两次生成次数/最终长度与保留修改、原资源核对。
5. 完整下一字节原输入独立CRC/真实资源核对，inspect/read/import预拒绝且JSZip加载0次，原书不变。

浏览器 [zipArchiveLimits.spec.ts](../tests/browser/zipArchiveLimits.spec.ts) 新增2项，开发三引擎专项6次首轮通过：

- 正好包实际导入/未改导出、等长修改生成超限拒绝且无download/保留正文和真实草稿；安全缩短修改/独立历史、64 MiB原ZIP三表指纹与刷新恢复、恢复后保真导出再导入。
- 完整下一字节文件在真实File入口拒绝，包装原生arrayBuffer计调用0次、不伪造大小；旧小书文件名/源码/1撤销1重做/唯一草稿与origin保持，重做/保存恢复和旧书导出。

预设多循环slow90秒，真实大包激活/草稿保存/恢复20秒，普通预览同步/ready/busy仍默认5秒；这些是测试流程预算，不是产品性能门槛。限定工具栏定位器及立即关联download/click，捕获pageerror/render-phase警告，无固定sleep/自动重试。

```bash
npm test -- tests/zipArchiveLimits.test.ts
npm run test:e2e:all -- tests/browser/zipArchiveLimits.spec.ts --workers=3 --reporter=dot
# 生产需每次构建、独立4173，不与开发/外部大套件重叠
npm run test:e2e:production -- tests/browser/zipArchiveLimits.spec.ts --reporter=dot
```

最终**35文件/351项完整单元集成、230项完整开发Chromium、690次完整生产三引擎（230 × 3）及构建全部通过**，完整开发/生产首轮通过。生产每次构建、默认6 workers/retries:0/4173不复用，开发/生产/外部大套件分开，专项6次与全套重叠不累计。新用例未捕获pageerror/render-phase警告，不归因历史自然异常；dot reporter不更新历史HTML。

最终生产6汇总/9导出/3接受原输入/3完整拒绝原输入，Python独立重建完整PNG/CRC/IDAT、ZIP CRC/12或9条目/OPF/spine、全部字节和唯一CRLF补丁通过；15份文件实际默认5.4.0零fatal/error/warning、版本一致。**9份导出和6份原输入，不是15份导出或真实书籍**。开发专项同名证据也另检查，不累计更多样本或替代本轮新输出。

本轮同一最终生产套件的压缩比场景6汇总/9导出/3接受及6完整拒绝原输入也由Python与默认5.4.0重新核对通过，沿用 [压缩比契约](ZIP-RATIO-ACCEPTANCE.md)，不增加样本计数或把它们叫压缩包边界场景。

原输入/导出/完整报告/trace不上传仓库。本机脚本 `verify-zip-archive.py` 已分别核对开发专项 `zip-archive-first` 和最终 `test-results-production/zipArchiveLimits-*/`；新输出下一次套件会覆盖，dot reporter不更新历史HTML。原ZIP草稿保真与导出非目录解压内容保真分开，不承诺ZIP时间/压缩表示/目录记录不变。

累计128 MiB实际解压完整边界尚未验证。压缩包字节通过也不完成大像素/字体/全书显示、峰值内存/长期阅读/低配PC、真实配额/存储回收、真实中文输入法/Mac或完整桌面阅读器；本轮未复跑真实发行样本或独立EPUB.js，历史自然警告/Firefox位置波动仍独立排查。
