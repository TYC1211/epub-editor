import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { bookText, importEpub } from '../../src/core/epub';
import { parseChapter } from '../../src/core/xhtml';
import { sourceReplacementMatches, sourceReplacementPatch } from '../../src/core/sourceReplace';
import { diagnostics, type CheckReport } from './epubcheckReport';
import { expectSourceBackup, verifyDraftWorkflow, verifySearchWorkflow } from './bookWorkflow';

const input = process.env.EPUB_ACCEPTANCE_FILE;
if (!input) throw new Error('请指定 EPUB_ACCEPTANCE_FILE 为有权使用的本机 EPUB 3；此命令不会下载书籍。');
const file = resolve(input);
const query = process.env.EPUB_ACCEPTANCE_QUERY;
if (!query) throw new Error('请指定 EPUB_ACCEPTANCE_QUERY 为当前书籍中要验证的单行字面源码；只替换首次匹配的一处。');
const workflow = process.env.EPUB_ACCEPTANCE_WORKFLOW === '1';
if (process.env.EPUB_ACCEPTANCE_WORKFLOW !== undefined && !workflow) throw new Error('扩展验收只接受 EPUB_ACCEPTANCE_WORKFLOW=1；省略时不执行搜索/草稿流程。');
const jar = process.env.EPUBCHECK_JAR ?? join(homedir(), '.local/opt/epubcheck-5.4.0/epubcheck.jar');
if (!existsSync(jar)) throw new Error('外部书籍验收必须实际运行 EPUBCheck，请安装或指定 EPUBCHECK_JAR。');
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/java') : 'java';
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
async function check(path: string, reportPath: string) {
  const result = spawnSync(java, ['-jar', jar, path, '--json', reportPath], { encoding: 'utf8', timeout: 60_000 });
  expect(result.error, result.stdout + result.stderr).toBeUndefined();
  expect([0, 1], result.stdout + result.stderr).toContain(result.status);
  const report = JSON.parse(await readFile(reportPath, 'utf8')) as CheckReport;
  expect(report.checker.nFatal).toBe(0);
  expect(result.status).toBe(report.checker.nError ? 1 : 0);
  return report;
}

test('external EPUB production round trip preserves bytes and introduces no EPUBCheck diagnostics', async ({ page }, info) => {
  test.setTimeout(180_000);
  const timings: Record<string, number> = {};
  async function timed<T>(name: string, action: () => Promise<T>): Promise<T> {
    const start = performance.now(); const result = await action(); timings[name] = Math.round(performance.now() - start); return result;
  }
  const bytes = await readFile(file), originalZip = await JSZip.loadAsync(bytes);
  const book = await importEpub(bytes, basename(file));
  const selected = book.spine.map(item => {
    const source = bookText(book, item.path);
    return { path: item.path, source, match: sourceReplacementMatches(source, query).matches[0] };
  }).find(item => item.match);
  expect(selected, 'spine XHTML 中需要至少一处与指定源码查询完全匹配的范围').toBeDefined();
  const target = selected!, replacement = `${query} [EPUB editor acceptance]`;
  const expectedSource = sourceReplacementPatch(target.source, target.source, { ...target.match!, query, replacement }).source;
  parseChapter(expectedSource, 0);
  const baseline = await check(file, info.outputPath('original-epubcheck.json'));
  if (baseline.checker.nError) {
    console.warn(`EPUBCheck ${baseline.checker.checkerVersion} 对原书报告 ${baseline.checker.nError} 条 ERROR 诊断；此检查结果不等于已确定书籍缺陷。`);
    expect(process.env.EPUB_ACCEPTANCE_ALLOW_BASELINE_ERRORS,
      '原书不符合 EPUBCheck；仅显式设置 EPUB_ACCEPTANCE_ALLOW_BASELINE_ERRORS=1 可核对既有诊断未增加，不视为规范通过').toBe('1');
  }
  const externalRequests: string[] = [];
  const origin = new URL(info.project.use.baseURL!).origin;
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) externalRequests.push(request.url()); });
  await page.goto('/');
  const importStarted = performance.now();
  await page.getByLabel('选择 EPUB 文件').setInputFiles(file);
  // setInputFiles only waits for the input event, not async import/activation.
  // Do not accept the still-ready demo preview as the imported cover.
  await expect(page.locator(`.book-files button.file-item.active[title=${JSON.stringify(book.spine[0].path)}]`)).toBeVisible();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const frame = page.frameLocator('iframe');
  async function previewImages() {
    await expect(page.locator('iframe[title="阅读预览"]')).toHaveAttribute('aria-busy', 'false');
    await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
    const images = await frame.locator('img').count();
    for (let index = 0; index < images; index++) {
      await expect.poll(() => frame.locator('img').nth(index).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
    return images;
  }
  const coverImages = await previewImages();
  timings.importAndPreviewMs = Math.round(performance.now() - importStarted);
  const notices = frame.locator('[data-preview-notice="unsupported-svg"]'), initialSvgNotices = await notices.count();
  for (let index = 0; index < initialSvgNotices; index++) {
    await expect(notices.nth(index)).toBeVisible();
    await expect(notices.nth(index)).toHaveText('SVG 内容暂不支持预览；原文件与导出内容仍保留。');
  }
  const limitations = page.getByRole('note', { name: '预览限制', exact: true });
  if (initialSvgNotices) {
    await expect(limitations).toBeVisible();
    await expect(limitations).toHaveText(`此预览有 ${initialSvgNotices} 处内嵌 SVG 暂不显示；原文件与导出内容仍保留。`);
  } else await expect(limitations).toHaveCount(0);
  async function exported(name: string) {
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
    const path = info.outputPath(`${name}.epub`); await (await event).saveAs(path);
    const output = await readFile(path), zip = await JSZip.loadAsync(output);
    const paths = (archive: JSZip) => Object.keys(archive.files).filter(path => !archive.files[path].dir).sort();
    expect(paths(zip)).toEqual(paths(originalZip));
    for (const entry of paths(originalZip)) {
      const content = await zip.files[entry].async('uint8array');
      if (name === 'edited' && entry === target.path) expect(Buffer.from(content).toString('utf8')).toBe(expectedSource);
      else expect(hash(content), `未修改条目：${entry}`).toBe(hash(await originalZip.files[entry].async('uint8array')));
    }
    expect(output.readUInt16LE(8), 'mimetype 必须为首个无压缩 ZIP 条目').toBe(0);
    expect(output.subarray(30, 38).toString()).toBe('mimetype');
    const report = await check(path, info.outputPath(`${name}-epubcheck.json`));
    expect(report.checker.checkerVersion).toBe(baseline.checker.checkerVersion);
    expect(diagnostics(report)).toEqual(diagnostics(baseline));
    expect(report.checker.nError).toBe(baseline.checker.nError);
    expect(report.checker.nWarning).toBe(baseline.checker.nWarning);
    return { sha256: hash(output), diagnosticsUnchanged: true };
  }
  const searchWorkflow = workflow ? await timed('searchAndNavigationMs', () => verifySearchWorkflow(page, book, process.env.EPUB_ACCEPTANCE_SEARCH_QUERY ?? query)) : undefined;
  const unchanged = await timed('unchangedExportAndValidationMs', () => exported('unchanged'));
  await page.locator(`.book-files button.file-item[title=${JSON.stringify(target.path)}]`).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const chapterImages = await previewImages();
  expect(chapterImages).toBe(parseChapter(target.source, 0).nodes.filter(node => node.namespace === 'http://www.w3.org/1999/xhtml' && node.name === 'img').length);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+Home');
  await page.getByRole('button', { name: '源码替换', exact: true }).click();
  await page.getByLabel('查找源码（区分大小写）').fill(query);
  await page.getByLabel('替换为（留空则删除）').fill(replacement);
  await page.getByRole('button', { name: '预览此处替换', exact: true }).click();
  await page.getByRole('button', { name: '确认替换此处', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  const draftWorkflow = workflow ? await timed('saveReloadRestoreMs', () => verifyDraftWorkflow(page, hash(bytes), bytes.length, target.path, expectedSource)) : undefined;
  const edited = await timed('editedExportAndValidationMs', () => exported('edited'));
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
  const reimportStarted = performance.now();
  await page.getByLabel('选择 EPUB 文件').setInputFiles(info.outputPath('edited.epub'));
  // The old project can already have the same edited text (and empty history
  // after draft restoration). Check the imported filename, not just its source.
  await page.getByRole('button', { name: '书籍信息', exact: true }).click();
  const information = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(information.locator('.book-info-list > div').first().locator('dd')).toHaveText('edited.epub');
  await information.getByRole('button', { name: '关闭信息', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.locator(`.book-files button.file-item[title=${JSON.stringify(target.path)}]`).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expectSourceBackup(page, expectedSource);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  timings.reimportAndSourceVerificationMs = Math.round(performance.now() - reimportStarted);
  expect(externalRequests).toEqual([]);
  await writeFile(info.outputPath('acceptance-summary.json'), JSON.stringify({ inputSha256: hash(bytes), inputBytes: bytes.length,
    spineItems: book.spine.length, entries: Object.values(originalZip.files).filter(item => !item.dir).length,
    initialPreviewImagesLoaded: coverImages, initialSvgNotices, editedChapterPreviewImagesLoaded: chapterImages, editedReimportVerified: true, editedPath: target.path, editedRange: target.match,
    checker: baseline.checker, baselineDiagnostics: diagnostics(baseline), checkerPassed: baseline.checker.nError === 0, unchanged, edited,
    workflowRequested: workflow, searchWorkflow, draftWorkflow, timingsMs: timings }, null, 2));
});
