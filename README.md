# 页间 · EPUB 编辑器

本地优先的 EPUB 双视图编辑器。目前已实现双视图同步、EPUB 导入导出，以及 **阶段 C 的本地草稿保存与恢复**。仍需继续验证真实书籍和真实设备兼容性。

## 启动

需要 Node.js 22.12+（或兼容的新版本）及 npm。此环境已安装 Node.js 22.23.3 到 `~/.local/opt/node-v22.23.3-linux-x64`，并在 `~/.local/bin` 建立命令入口；无需系统级安装。当前终端如果找不到 `node`，先加入本地路径：

```bash
export PATH="$HOME/.local/bin:$PATH"
cd ~/epub-editor
npm install
npm run dev
```

打开 <http://127.0.0.1:5173>。首次安装后，后续启动只需 `npm run dev`。

## 原型功能

- React + TypeScript + Vite 界面，CodeMirror 6 XHTML 编辑器。
- 代码修改后延迟刷新隔离预览；源码错误时保留上一次有效预览并禁用反向编辑。
- 点击阅读段落定位源码，代码光标定位对应的阅读段落。
- 简单段落/标题通过“编辑文字”提交局部补丁，共用撤销/重做历史。
- 选择段落或标题后，可通过“段落或标题类型”转换为段落或 h1–h6。只修改起止标签名，保留属性、文字、实体与内联格式；一次撤销恢复整个转换。
- 重复段落按结构和位置区分，不按可见文字猜位置；拒绝过期版本的反向提交。
- 打开 UTF-8 XHTML，下载修改后的 XHTML；未修改范围及 CRLF 换行保持不变。
- 窄屏可切换代码和阅读视图。
- 导入无加密、可重排版式的 EPUB 3，从容器定位 OPF，按照 spine 顺序列出章节。
- 切换章节保留修改及各文件的撤销/重做历史；手机/平板通过文件选择器切换。
- 显示书内栅格图片与非混淆字体；加载 CSS 及无条件的书内 `@import`，编辑 CSS 可预览最近打开的章节。
- 查看导航文件；点击内部章节链接可切换文件并定位到目标 id。
- 导出前检查 manifest 资源、XHTML、内部链接/id 和 CSS 资源引用；错误阻止导出，警告需确认。
- 未修改文件的解压后内容原样保留，按原路径重新打包；`mimetype` 位于首条目且不压缩。不会写入预览用 blob URL 或节点标记。
- 停止操作约 600 毫秒后自动保存本机草稿；原始文件、各文件修改、当前文件、光标、阅读滚动位置及未提交的阅读侧文字一起保存。
- 打开页面时提示已有草稿，由用户选择恢复；重新导入同一原始文件时提供恢复入口。同名但内容不同的文件按 SHA-256 指纹区分。
- 草稿列表支持恢复、另存副本、明确确认后删除，显示容量估算，并可申请浏览器持久存储。
- 多页面同时编辑同一草稿时核对版本，冲突暂停保存而不覆盖；配额不足或数据库不可用时提示失败，并保留内存中的内容。
- 无效源码可使用“源码备份”下载；未提交文字可单独备份。

左栏提供“载入示例 EPUB”，也可直接导入自己的文件。示例文件为 `public/demo.epub`，可用 `npm run demo` 重新生成。

**限制：**

- 实体、嵌套内联标签、特殊空白、空段落等暂不开放阅读侧编辑；提交时新增的 XML 特殊字符会安全转义，但该段落之后也会因含实体而改为源码编辑。
- 仅支持 UTF-8 文本、单一 rendition、XHTML 阅读顺序；不支持 EPUB 2、固定版式、加密/DRM、字体混淆、ZIP64 或多卷 ZIP。
- 图片预览支持 PNG/JPEG/GIF/WebP/AVIF。SVG、音视频、条件 CSS `@import` 和部分特殊 XHTML/CSS 暂不参与预览，导出保留原资源。含 `xml:base` 的章节不提供预览；基础检查提示需另行验证。
- iframe 不执行书内脚本，不访问外部网络；外部图片/字体/样式不加载。CSS URL 通过语法树解析转换为受控书内 blob URL，导出仍使用原文。独立 XHTML 模式继续使用编辑器默认样式，不加载图片和书内 CSS。
- 压缩包上限 64 MiB、单条目解压上限 24 MiB、总解压上限 128 MiB、条目上限 3000，并限制异常压缩比例。单章/CSS 编辑上限 100 万字符；XML 结构检查有节点和深度限制，预览 CSS 导入展开也有数量与总大小限制。
- 关闭前确认“草稿已保存到本机”；未完成输入法输入、尚未保存或保存失败时仍可能丢失最新输入。恢复草稿不恢复撤销历史；当前会话内切换文件仍保留历史。
- 草稿只属于当前浏览器和源站点（协议、域名、端口），不跨设备同步。清理网站数据、隐私模式、浏览器存储回收都可能删除草稿；请定期导出独立备份。申请持久存储不保证获准。
- 应用加载完成后可以断网编辑、保存和恢复；尚未实现 PWA，不能承诺离线首次启动或离线刷新加载应用。
- 预览刷新主要保留滚动位置，精细的语义锚点恢复留待后续完善。
- 基础检查并非完整 EPUB 规范校验，预览也不等同于所有阅读器的实际排版。

## 检查与测试

```bash
npm run build
npm test
npx playwright install chromium
npm run test:e2e
npm run check:epub -- public/demo.epub
```

浏览器测试需要 Playwright 对应的浏览器和 Linux 运行库。浏览器缓存与安装用户有关；换用户首次运行时可能需再次执行安装命令。输入法测试目前是事件级自动化，真实中文输入法与触屏体验仍需实际设备验证。

此环境额外在 `~/.local/opt` 安装了 Temurin JRE 21 与 EPUBCheck 5.4.0，没有修改系统配置。`check:epub` 使用 PATH 中的 Java（本地入口在 `~/.local/bin/java`）与默认的 `~/.local/opt/epubcheck-5.4.0/epubcheck.jar`；其他环境可通过 `JAVA_HOME` / `EPUBCHECK_JAR` 指定安装路径。Vitest 在找到该 JAR 时还会检查未修改和修改后的导出样本；没有安装 EPUBCheck 时该集成测试跳过。

示例导出经过 EPUBCheck 验证；任意实际书籍仍需独立校验和阅读器检查。本地 CLI 校验不会上传书籍，网页内也没有新增后端服务。

源码位置方案：`saxes` 检查 XML/命名空间，`@lezer/xml` 提供 UTF-16 源码范围，并逐节点核对两种解析结果。具体规则见 [DESIGN.md](./DESIGN.md)。

## 目录

```text
src/core/xhtml.ts            XML 验证、源码映射、局部修改
src/core/preview.ts          安全的显示文档生成
src/core/project.ts          原文件与修改记录
src/core/epub.ts             容器/OPF/阅读顺序、基础检查与导出
src/core/zip.ts              ZIP 目录检查、限量解压与 CRC 校验
src/core/resources.ts        图片/字体 URL、CSS 解析与引用检查
src/core/drafts.ts           草稿身份、事务存储、恢复校验与版本冲突
src/hooks/useDraftPersistence.ts 自动保存队列与草稿列表订阅
src/components/DraftPanel.tsx 草稿管理、容量与持久存储提示
src/components/CodeEditor.tsx
src/components/ReadingPreview.tsx
src/App.tsx                 双视图交互与文件操作
tests/xhtml.test.ts         映射与补丁测试
tests/epub.test.ts           EPUB 往返保真、资源引用与 ZIP 边界测试
tests/epubcheck.test.ts      可选 EPUBCheck 导出集成测试
tests/drafts.test.ts         草稿事务、完整性、配额与冲突测试
tests/browser/editor.spec.ts 浏览器交互测试
tests/browser/epub.spec.ts   EPUB 章节、资源、样式与导出测试
tests/browser/drafts.spec.ts 自动保存、刷新恢复、多页面及失败场景
```

后续重点：真实书籍与设备兼容性验证、语义位置恢复，以及逐步扩展安全的可视化编辑操作。
