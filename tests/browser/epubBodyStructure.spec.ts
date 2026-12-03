import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chapterTwo, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

for (const kind of ['missing', 'duplicate'] as const) {
  test(`an unedited ${kind} body is reported before export and can be repaired in source`, async ({ page }) => {
    const warnings = await captureRenderWarnings(page), errors: string[] = [], downloads: string[] = [];
    page.on('pageerror', error => errors.push(error.stack ?? error.message));
    page.on('download', download => downloads.push(download.suggestedFilename()));
    const source = kind === 'missing'
      ? chapterTwo.replace('<body>', '<section>').replace('</body>', '</section>')
      : chapterTwo.replace('</html>', '<body/></html>');
    const input = Buffer.from(await createFixture({ [paths.two]: source }));
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'body-structure.epub', mimeType: 'application/epub+zip', buffer: input });
    const reading = page.frameLocator('iframe[title="阅读预览"]');
    await expect(reading.getByText('第一章的原始文字。', { exact: true })).toBeVisible();
    await expect(page.locator('.modified')).toHaveCount(0);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    const panel = page.getByRole('region', { name: '检查结果', exact: true });
    const row = panel.locator('.issue-error');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('文档需要一个直接位于 html 下的 body。');
    const open = row.getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true });
    await expect(open).toBeEnabled();
    await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
    await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出。');
    expect(downloads).toEqual([]);

    await open.click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
    await expect(page.locator('.error-banner')).toContainText('文档需要一个直接位于 html 下的 body。');
    const editor = page.locator('.cm-content');
    await editor.focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(chapterTwo);
    await expect(reading.getByText('第二章的原始文字。', { exact: true })).toBeVisible();
    await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    await expect(panel).toContainText('基础检查通过（不代替 EPUBCheck）');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
    const output = await JSZip.loadAsync(await readFile((await download.path())!));
    const original = await JSZip.loadAsync(input);
    expect(await output.file(paths.two)!.async('string')).toBe(chapterTwo);
    for (const [path, entry] of Object.entries(original.files)) {
      if (path !== paths.two) expect(await output.file(path)!.async('uint8array')).toEqual(await entry.async('uint8array'));
    }
    expect(warnings).toEqual([]); expect(errors).toEqual([]);
  });
}
