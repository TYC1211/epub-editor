import JSZip from 'jszip';

export const paths = { one: 'OPS/Text/one.xhtml', two: 'OPS/Text/two.xhtml',
  nav: 'OPS/nav.xhtml', css: 'OPS/Styles/book.css', importedCss: 'OPS/Styles/parts/type.css', image: 'OPS/Images/pixel.png' };
const xhtml = (title: string, body: string, cssPath = '../Styles/book.css') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">
<head><title>${title}</title><link rel="stylesheet" href="${cssPath}" /></head>
<body>${body}</body></html>`;

export const chapterOne = xhtml('第一章', '<h1 id="start">第一章 · 书内资源</h1><p class="accent">第一章的原始文字。</p><p>这里的修改只影响这一个文件。</p><img src="../Images/pixel.png" alt="测试图片" /><p><a href="two.xhtml#second">前往第二章</a></p>');
export const chapterTwo = xhtml('第二章', '<h1 id="second">第二章 · 保留原文</h1><p>第二章的原始文字。</p><p><a href="one.xhtml#start">返回第一章</a></p>');
export const navigation = xhtml('目录', '<nav epub:type="toc" id="toc"><h1>目录</h1><ol><li><a href="Text/one.xhtml#start">第一章</a></li><li><a href="Text/two.xhtml#second">第二章</a></li></ol></nav>', 'Styles/book.css');

export async function createFixture(overrides: Record<string, string | Uint8Array | null> = {}) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  const entries: Record<string, string | Uint8Array> = {
    'META-INF/container.xml': '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml" /></rootfiles></container>',
    'OPS/book.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="zh-CN"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:8fdc3639-d7b8-4a98-83ad-1a1979db9fc0</dc:identifier><dc:title>页间示例</dc:title><dc:language>zh-CN</dc:language><meta property="dcterms:modified">2026-09-30T00:00:00Z</meta></metadata><manifest><item id="two" href="Text/two.xhtml" media-type="application/xhtml+xml"/><item id="one" href="Text/one.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="Styles/book.css" media-type="text/css"/><item id="type" href="Styles/parts/type.css" media-type="text/css"/><item id="img" href="Images/pixel.png" media-type="image/png"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>`,
    [paths.two]: chapterTwo,
    [paths.one]: chapterOne,
    [paths.nav]: navigation,
    [paths.css]: '@import "parts/type.css"; .accent { color: rgb(45, 110, 70); } body { background-image: url("../Images/pixel.png"); background-repeat: no-repeat; }',
    [paths.importedCss]: 'body { font-size: 18px; } h1 { letter-spacing: 1px; }',
    [paths.image]: new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPQzXP7DwADjgHhloKFrwAAAABJRU5ErkJggg==', 'base64')),
  };
  for (const [path, content] of Object.entries(overrides)) {
    if (content === null) delete entries[path];
    else entries[path] = content;
  }
  for (const [path, content] of Object.entries(entries)) zip.file(path, content, { createFolders: false });
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
