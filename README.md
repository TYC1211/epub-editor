# 页间 · EPUB 编辑器

[English](README.en.md) · [MITNC-1.0](LICENSE) · [问题反馈](https://github.com/TYC1211/epub-editor/issues)

页间（Page Between）是一款本地优先的 EPUB 编辑器。它将 **XHTML/CSS 源码**与**阅读预览**并排显示，方便在修改标记的同时核对排版，也能从预览定位到对应源码。书籍在浏览器内处理，草稿保存在当前浏览器，编辑结果可导出为独立文件。

**项目状态：** `0.3.0` · 开发中的 Web 原型 · 以桌面浏览器为主，提供窄屏布局及中英文界面。

## 功能概览

| 功能 | 支持范围 |
| --- | --- |
| 源码与预览 | CodeMirror 源码编辑、隔离阅读预览、双向定位、阅读缩放和可调分栏 |
| 局部编辑 | 可在预览中修改符合条件的简单文本与段落；复杂标记在源码中编辑。支持撤销。 |
| 书内导航与搜索 | 按阅读顺序、目录、大纲或文件路径导航；全书搜索 XHTML 文字或源码。替换限于当前文件。 |
| 本地草稿 | 自动保存、恢复和另存副本；提示跨页面版本冲突与保存失败。 |
| 检查与导出 | 检查基本结构和引用，导出 EPUB 或下载独立 XHTML；EPUB 导出保留未修改条目的解压字节。 |

## 快速开始

建议使用 Node.js 24 或 26 和 npm（Node.js 22 系列需 22.12 及以上）：

```bash
git clone https://github.com/TYC1211/epub-editor.git
cd epub-editor
npm ci
npm run dev
```

在浏览器中打开终端显示的地址（通常是 <http://localhost:5173>）。顶部的 **中文 / English** 菜单可切换界面语言，不改变书籍内容。

1. 从左栏载入“示例 EPUB”，或打开本机 EPUB 并按阅读顺序选择章节。编辑单个文件时使用“打开 XHTML”。
2. 修改源码，等待“预览已同步”；简单纯文本段落可在阅读侧选择后点击“编辑文字”，再点击“完成编辑”。
3. 关闭页面前确认“草稿已保存到本机”；需要可携带文件时明确执行“导出 EPUB”或“下载 XHTML”。

草稿绑定到当前浏览器和站点地址。更换协议、域名或端口会使用另一份存储；清理站点数据可能删除草稿。请通过导出保留独立备份。

## 兼容性与限制

- 支持 UTF-8、单一 rendition、可重排的 EPUB 3；不支持 EPUB 2、固定版式、DRM、字体混淆、ZIP64 或多卷 ZIP。
- 预览不会执行书内脚本或加载外部网络资源。SVG、音视频及部分 XHTML/CSS 内容可能不显示，原资源仍保留。源码无效时保留上一次有效预览，并暂停预览侧编辑。
- 导入的 ZIP 文件最大为 64 MiB，另有单条目、解压总量、条目数和编辑长度限制。具体阈值见[限制、预算与数据安全](docs/LIMITS.md)。
- 推荐使用 [EPUBCheck](https://www.w3.org/publishing/epubcheck/) 校验导出文件，并在目标阅读器中确认显示效果。内置检查仅覆盖项目实现的基础规则。

## 开发与测试

项目使用 TypeScript、React 和 Vite，源码编辑器基于 CodeMirror。测试使用 Vitest 和 Playwright。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动本地开发服务器 |
| `npm run build` | 检查 TypeScript 类型并生成生产构建 |
| `npm test` | 运行 Vitest 测试 |
| `npm run test:e2e` | 运行 Chromium 端到端测试；首次使用前执行 `npx playwright install chromium` |
| `npm run test:e2e:production` | 在生产构建上运行 Chromium、Firefox 和 WebKit 测试；需安装三个浏览器引擎 |

浏览器安装、分引擎测试和 EPUBCheck 集成见[测试与验证](docs/TESTING.md)。

### 仓库结构

```text
src/core/          源码映射、EPUB／ZIP、预览资源、草稿等核心逻辑
src/components/    源码／阅读视图、导航、弹窗和草稿界面
src/hooks/         草稿保存与状态订阅
src/App.tsx        双视图交互与文件操作
public/            示例与综合测试文件
tests/             核心、浏览器和独立工具测试及人工清单
scripts/           样本生成、EPUBCheck 与独立字节验证工具
docs/              使用说明、实现契约、进展与历次验证记录
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [功能与使用说明](docs/FEATURES.md) | 操作、快捷键与各类编辑的适用条件 |
| [架构设计](DESIGN.md) | 源码映射、预览隔离、草稿与导出设计 |
| [内置样本](docs/SAMPLES.md) | 示例 EPUB 和 XHTML 的来源与生成方式 |
| [文档索引](docs/README.md) | 实现契约、人工验收清单和开发记录 |

## 贡献

欢迎通过 [GitHub Issues](https://github.com/TYC1211/epub-editor/issues) 反馈问题，或提交 Pull Request。开发流程与提交要求见[贡献指南](CONTRIBUTING.md)。安全问题请按[安全报告政策](SECURITY.md)私下报告。

## 许可证

项目自有内容采用 [MIT + NO CLAUDE License（MITNC-1.0）](LICENSE)。这是源码可见许可，不是标准 MIT 许可证。第三方依赖和此前已按 MIT 分发的版本见[授权说明](docs/LICENSING.md)。
