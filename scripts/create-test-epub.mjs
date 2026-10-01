import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import JSZip from 'jszip';

const root = new URL('../public/', import.meta.url);
const namespace = 'http://www.w3.org/1999/xhtml';
const chapter = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="${namespace}" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">
  <head><title>${title}</title><link rel="stylesheet" href="../Styles/book.css" /></head>
  <body>${body}</body>
</html>
`;

// A deterministic PNG fixture: no downloaded assets or network dependencies.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, bytes) {
  const name = Buffer.from(type); const chunk = Buffer.alloc(bytes.length + 12);
  chunk.writeUInt32BE(bytes.length, 0); name.copy(chunk, 4); bytes.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([name, bytes])), bytes.length + 8);
  return chunk;
}
function illustration() {
  const width = 320, height = 120;
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const pixels = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = y * (width * 3 + 1) + 1 + x * 3;
    const stripe = Math.floor(x / 40) % 2;
    pixels[offset] = 70 + Math.floor(y / 4); pixels[offset + 1] = 120 + stripe * 35; pixels[offset + 2] = 90 + Math.floor(x / 8);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header), pngChunk('IDAT', deflateSync(pixels)), pngChunk('IEND', Buffer.alloc(0))]);
}

await mkdir(root, { recursive: true });
const standalone = await readFile(new URL('latest-test.xhtml', root), 'utf8');
const main = standalone
  .replace('    <meta name="description"', '    <link rel="stylesheet" href="../Styles/book.css" />\n    <meta name="description"')
  .replace('此文件测试单章 XHTML；目录树和跨章节跳转需要 EPUB 包。', '此文件已纳入 EPUB 包，可测试目录树、书内资源和跨章节跳转。')
  .replace('用例索引（仅作 XHTML 内容展示）', '主章内索引（支持章内跳转）')
  .replace('独立 XHTML 模式不执行书内链接跳转。', 'EPUB 模式应跳到主章的滚动目标。')
  .replace('    <h2 id="recovery">', '    <p id="to-resources"><a href="resources.xhtml#resource-top">跨章跳转：打开资源测试章</a></p>\n    <p><a href="%E9%99%84%E5%BD%95%20A.xhtml#%E9%99%84%E5%BD%95%E7%9B%AE%E6%A0%87">跨章跳转：打开中文路径附录</a></p>\n    <h2 id="recovery">');

const resources = chapter('第二章 · 资源与跨章测试', `
    <h1 id="resource-top">第二章 · 资源与跨章测试</h1>
    <p id="resource-editable" class="accent">资源章原始文字：修改本段后，其他章节、目录和图片应保持原样。</p>
    <p>CSS 验收：本章由 book.css 导入 parts/type.css，标题颜色、段落行距与背景应可见。</p>
    <figure id="image-test"><img src="../Images/test-banner.png" alt="书内 PNG 资源测试图" width="320" height="120" /><figcaption>生成的绿条纹 PNG，原文件 320 × 120 像素。预览用临时地址，导出仍保留书内相对路径。</figcaption></figure>
    <p id="inline-style" style="color: rgb(110, 70, 130)">内联样式测试：本段呈紫色，编辑文字不会删除 style 属性。</p>
    <div class="background-sample"><p id="css-image">CSS 背景图测试：这块区域使用相对图片 URL，编辑器不应向外网请求。</p></div>
    <h2 id="links">跨章节链接</h2>
    <p><a href="main.xhtml#editable-basic">返回主章基础编辑段落</a></p>
    <p><a href="main.xhtml#scroll-target">直接定位主章滚动段落二十</a></p>
    <p><a href="%E9%99%84%E5%BD%95%20A.xhtml#%E9%99%84%E5%BD%95%E7%9B%AE%E6%A0%87">打开中文路径与中文锚点</a></p>
    <p>全书搜索标记：跨章节共同标记-EPUB-TEST。</p>
    <p id="resource-duplicate">跨章节重复文字：原始版本。</p>
    <h2 id="resource-bottom">资源验收结束</h2>
    <p>切换到 CSS 文件后，预览应继续显示最近打开的章节；更改 .accent 的颜色后即时更新。</p>
`);

const appendix = chapter('附录 A · 中文路径与嵌套目录', `
    <h1 id="附录目标">附录 A · 中文路径与嵌套目录</h1>
    <p id="appendix-editable">中文路径测试：本文件名包含中文和空格，链接采用 URI 编码。</p>
    <p>全书搜索标记：跨章节共同标记-EPUB-TEST。</p>
    <p id="appendix-duplicate">跨章节重复文字：原始版本。</p>
    <h2 id="appendix-recovery">附录草稿恢复</h2>
    <p>本章在 spine 中标记为非主线条目；它仍可打开、修改、搜索和导出。</p>
    <p><a href="main.xhtml#duplicates">返回主章重复段落测试</a></p>
    <p><a href="resources.xhtml#resource-editable">返回资源章可编辑段落</a></p>
`);

const nav = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="${namespace}" xmlns:ops="http://www.idpf.org/2007/ops" lang="zh-CN">
  <head><title>测试目录</title><link rel="stylesheet" href="Styles/book.css" /></head>
  <body><nav ops:type="toc" id="toc"><h1>最新版本测试目录</h1><ol>
    <li><span>第一部 · 单章编辑</span><ol>
      <li><a href="Text/main.xhtml#test-start">主章 · 全量 XHTML 用例</a><ol>
        <li><a href="Text/main.xhtml#plain">基础文字与标题转换</a></li>
        <li><a href="Text/main.xhtml#mixed">内联格式与实体</a></li>
        <li><a href="Text/main.xhtml#whitespace">空白与特殊结构</a></li>
        <li><a href="Text/main.xhtml#duplicates">重复段落与搜索</a></li>
        <li><a href="Text/main.xhtml#scroll-target">滚动定位 · 段落二十</a></li>
        <li><a href="Text/main.xhtml#recovery">草稿与错误恢复</a></li>
      </ol></li>
    </ol></li>
    <li><span>第二部 · EPUB 资源</span><ol>
      <li><a href="Text/resources.xhtml#resource-top">资源测试章</a><ol>
        <li><a href="Text/resources.xhtml#image-test">图片与 CSS</a></li>
        <li><a href="Text/resources.xhtml#links">跨章节链接</a></li>
      </ol></li>
      <li><a href="Text/%E9%99%84%E5%BD%95%20A.xhtml#%E9%99%84%E5%BD%95%E7%9B%AE%E6%A0%87">附录 A · 中文路径</a></li>
    </ol></li>
  </ol></nav></body>
</html>
`;

const entries = {
  'META-INF/container.xml': '<?xml version="1.0" encoding="UTF-8"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml" /></rootfiles></container>',
  'EPUB/package.opf': `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="zh-CN">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:uuid:4883e8f0-b53e-4e4f-a734-16a067e07bce</dc:identifier>
    <dc:title>页间编辑器 · 最新版本综合测试</dc:title><dc:language>zh-CN</dc:language>
    <dc:creator>页间测试用例</dc:creator><meta property="dcterms:modified">2026-09-30T00:00:00Z</meta>
    <meta property="rendition:layout">reflowable</meta>
  </metadata>
  <manifest>
    <item id="resources" href="Text/resources.xhtml" media-type="application/xhtml+xml" />
    <item id="main" href="Text/main.xhtml" media-type="application/xhtml+xml" />
    <item id="appendix" href="Text/%E9%99%84%E5%BD%95%20A.xhtml" media-type="application/xhtml+xml" />
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />
    <item id="css" href="Styles/book.css" media-type="text/css" />
    <item id="type-css" href="Styles/parts/type.css" media-type="text/css" />
    <item id="image" href="Images/test-banner.png" media-type="image/png" />
  </manifest>
  <spine><itemref idref="main" /><itemref idref="resources" /><itemref idref="appendix" linear="no" /></spine>
</package>
`,
  'EPUB/Text/resources.xhtml': resources,
  'EPUB/Text/main.xhtml': main,
  'EPUB/Text/附录 A.xhtml': appendix,
  'EPUB/nav.xhtml': nav,
  'EPUB/Styles/book.css': `@import "parts/type.css";
.accent { color: rgb(45, 110, 70); }
.background-sample { background-image: url("../Images/test-banner.png"); background-size: cover; padding: 16px; border-radius: 8px; }
.background-sample p { color: white; }
figure { margin: 24px 0; } figcaption { font-size: 13px; color: #64765b; }
table { border-collapse: collapse; } th, td { border: 1px solid #b9c7ad; padding: 8px; }
`,
  'EPUB/Styles/parts/type.css': 'body { font-size: 18px; line-height: 2; background-color: #fcfbf7; } h1, h2, h3 { color: #365b42; }',
  'EPUB/Images/test-banner.png': illustration(),
};
const zip = new JSZip();
const date = new Date('2026-09-30T00:00:00Z');
zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false, date });
for (const [path, contents] of Object.entries(entries)) zip.file(path, contents, { createFolders: false, date });
await writeFile(new URL('latest-test.epub', root), await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } }));
console.log('已生成 public/latest-test.epub：主章、资源章、中文路径附录、嵌套目录、CSS 导入及 PNG 图片。');
