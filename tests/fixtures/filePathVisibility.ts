import JSZip from 'jszip';
import { createZipNameBookFixture } from './zipNameIdentity';
import { paths } from './book';

export const visibilityPaths = { second: 'OPS/Text/\u200Ftwo.xhtml', note: 'Ghost/\uFEFFnote.xhtml', image: 'Ghost/\u200Bdir/pixel.png', dirCss: 'Ghost/\u200Bdir/dir.css' };
export const visibilityNote = '<?xml version="1.0" encoding="UTF-8"?>\r\n<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN"><head><title>旁注</title></head><body><p>仅测试路径显示。</p></body></html>';
export const visibilityDirCss = 'p {\r\n  color: rgb(55, 65, 75);\r\n}';

/** Display coverage. Export profiles continue to reuse the fixed 11-file book. */
export async function createVisibilityGroupsFixture() {
  const zip = await JSZip.loadAsync(await createZipNameBookFixture());
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  zip.file(visibilityPaths.second, await zip.file(paths.two)!.async('uint8array'), { createFolders: false }); zip.remove(paths.two);
  zip.file(paths.one, (await zip.file(paths.one)!.async('string')).replace('two.xhtml#second', '%E2%80%8Ftwo.xhtml#second'), { createFolders: false });
  zip.file('OPS/nav.xhtml', (await zip.file('OPS/nav.xhtml')!.async('string')).replace('Text/two.xhtml', 'Text/%E2%80%8Ftwo.xhtml'), { createFolders: false });
  zip.file(visibilityPaths.note, visibilityNote, { createFolders: false });
  zip.file(visibilityPaths.image, await zip.file(paths.image)!.async('uint8array'), { createFolders: false });
  zip.file(visibilityPaths.dirCss, visibilityDirCss, { createFolders: false });
  const opf = (await zip.file('OPS/book.opf')!.async('string')).replace('Text/two.xhtml', 'Text/%E2%80%8Ftwo.xhtml');
  zip.file('OPS/book.opf', opf.replace('</manifest>', '<item id="visibility-note" href="../Ghost/%EF%BB%BFnote.xhtml" media-type="application/xhtml+xml"/>' +
    '<item id="visibility-image" href="../Ghost/%E2%80%8Bdir/pixel.png" media-type="image/png"/>' +
    '<item id="visibility-dir-css" href="../Ghost/%E2%80%8Bdir/dir.css" media-type="text/css"/></manifest>'), { createFolders: false });
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
