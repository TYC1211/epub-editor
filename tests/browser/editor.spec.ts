import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';

const paragraphText = '一本书的修改，可以从一个词开始。';
const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const source = (page: Page) => page.locator('.cm-content');

async function setSource(page: Page, text: string) {
  const content = source(page);
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
}

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('visual edit changes only its text and participates in shared undo/redo', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await expect(page.getByText('已选择 <p>')).toBeVisible();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('一本书的修改，可以从一句话开始。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('一本书的修改，可以从一句话开始。', { exact: true })).toBeVisible();
  await expect(source(page)).toContainText('<p>一本书的修改，可以从一句话开始。</p>');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(frame(page).getByText('一本书的修改，可以从一句话开始。', { exact: true })).toBeVisible();
});

test('invalid source keeps last preview and disables editing', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await setSource(page, sample.replace('</body>', ''));
  await expect(page.getByText('源码暂时无法解析')).toBeVisible();
  await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  await setSource(page, sample.replace('一个词', '一个字'));
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(frame(page).getByText('一本书的修改，可以从一个字开始。', { exact: true })).toBeVisible();
});

test('complex paragraphs only offer source editing', async ({ page }) => {
  await frame(page).locator('p').filter({ hasText: '这一段有' }).click();
  await expect(page.getByRole('button', { name: '在代码中编辑', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toHaveCount(0);
});

test('stale visual edits cannot overwrite newer code', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('不应覆盖源码');
  await setSource(page, sample.replace('一个词', '一个字'));
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(page.getByText(/源码已变化，无法提交到旧版本/)).toBeVisible();
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('不应覆盖源码');
  await expect(source(page)).toContainText('一个字');
});

test('untrusted scripts, styles, URLs and events do not reach the preview', async ({ page }) => {
  const external: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) external.push(request.url()); });
  const attack = sample.replace('<body>', `<body onload="parent.document.title='ATTACK'">
    <script>parent.document.title='ATTACK'</script>
    <style>@import url('https://example.com/secret');</style>
    <img src="https://example.com/pixel" />
    <iframe src="https://example.com/frame"></iframe>
    <p onclick="parent.document.title='ATTACK'">安全文字</p>`);
  await setSource(page, attack);
  await expect(frame(page).getByText('安全文字', { exact: true })).toBeVisible();
  await frame(page).getByText('安全文字', { exact: true }).click();
  await expect(page).toHaveTitle('页间 · EPUB 编辑器原型');
  await expect(frame(page).locator('script:not([data-preview-bridge]),img,iframe')).toHaveCount(0);
  await expect(frame(page).locator('script[data-preview-bridge]')).toHaveCount(1);
  expect(external).toEqual([]);
});

test('mobile can switch views and cancel an uncommitted edit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('取消的内容');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(source(page)).toBeVisible();
  await expect(source(page)).toContainText(paragraphText);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('duplicate paragraph maps to the second occurrence', async ({ page }) => {
  await frame(page).getByText('相同的段落。', { exact: true }).nth(1).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('第二个段落。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('相同的段落。', { exact: true })).toHaveCount(1);
  await expect(frame(page).getByText('第二个段落。', { exact: true })).toBeVisible();
});

test('imported CRLF source is preserved through a local edit and download', async ({ page }) => {
  const imported = sample.replaceAll('\n', '\r\n');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'imported.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(imported),
  });
  await expect(page.getByText('imported.xhtml', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('一本书的修改，可以从一个字开始。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML' }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe('imported.xhtml');
  expect(await readFile((await download.path())!, 'utf8')).toBe(imported.replace('一个词', '一个字'));
});

test('code cursor highlights the matching reading paragraph', async ({ page }) => {
  await page.locator('.cm-line').filter({ hasText: paragraphText }).click();
  await expect(frame(page).locator('[data-selected]')).toHaveText(paragraphText);
  await expect(page.getByText('已选择 <p>')).toBeVisible();
});

test('reading selection centers the source paragraph start and preserves source and history', async ({ page }) => {
  const paragraphs = Array.from({ length: 120 }, (_, index) => `<p id="center-${index}">居中定位段落 ${index}。</p>`);
  const text = '<html xmlns="http://www.w3.org/1999/xhtml">\n<head><title>居中</title></head>\n<body>\n' + paragraphs.join('\n') + '\n</body>\n</html>';
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'center.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  await expect(frame(page).locator('p')).toHaveCount(120);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  for (const index of [60, 30]) {
    await frame(page).locator(`#center-${index}`).click();
    await expect.poll(() => page.locator('.cm-scroller').evaluate((scroller, text) => {
      const line = [...scroller.querySelectorAll('.cm-line')].find(element => element.textContent === text);
      if (!line) return 10000;
      const target = line.getBoundingClientRect(), viewport = scroller.getBoundingClientRect();
      return Math.abs((target.top + target.bottom) / 2 - (viewport.top + viewport.bottom) / 2);
    }, paragraphs[index])).toBeLessThan(24);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  }
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML' }).click();
  expect(await readFile((await (await downloaded).path())!, 'utf8')).toBe(text);
});

test('composition pauses preview refresh and blocks premature commit', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字');
  await input.evaluate(element => element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })));
  await expect(page.getByRole('button', { name: '完成编辑' })).toBeDisabled();
  // Firefox fill() generates a native compositionend. Simulate the intermediate input explicitly instead.
  await input.evaluate((element: HTMLTextAreaElement, text) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, text);
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: text, isComposing: true }));
  }, '组合输入完成后的文字');
  await expect(input).toHaveValue('组合输入完成后的文字');
  await expect(page.getByRole('button', { name: '完成编辑' })).toBeDisabled();
  await expect(page.locator('.cm-content')).not.toContainText('组合输入完成后的文字');
  await input.evaluate(element => element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '组合输入完成后的文字' })));
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('组合输入完成后的文字', { exact: true })).toBeVisible();
});
