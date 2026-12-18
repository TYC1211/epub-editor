import { expect, test } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

test('loads comprehensive fixture, local resources and encoded cross-chapter links', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const toc = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' });
  await toc.getByRole('button', { name: '资源测试章', exact: true }).click();
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('#resource-top')).toBeVisible();
  await expect.poll(() => frame.getByAltText('书内 PNG 资源测试图').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(320);
  await expect(frame.locator('#resource-editable')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect(frame.locator('body')).toHaveCSS('font-size', '18px');
  await expect(frame.locator('.background-sample')).toHaveCSS('background-image', /data:image\/png;base64,/);
  await frame.getByText('打开中文路径与中文锚点', { exact: true }).click();
  await expect(frame.locator('[data-selected]')).toHaveText('附录 A · 中文路径与嵌套目录');
  await toc.getByRole('button', { name: '滚动定位 · 段落二十', exact: true }).click();
  await expect(frame.locator('[data-selected]')).toContainText('滚动段落 20');
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('comprehensive search locates identical text in distinct chapters', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('跨章节共同标记-EPUB-TEST');
  const results = page.locator('.search-results button');
  await expect(results).toHaveCount(2);
  await results.filter({ hasText: 'EPUB/Text/resources.xhtml' }).click();
  await expect(page.frameLocator('iframe').locator('#resource-top')).toBeVisible();
  await results.filter({ hasText: 'EPUB/Text/附录 A.xhtml' }).click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('全书搜索标记：跨章节共同标记-EPUB-TEST。');
  await expect(page.locator('.cm-content')).toContainText('附录 A · 中文路径与嵌套目录');
});

test('failed fixture download preserves the current document', async ({ page }) => {
  await page.route('**/latest-test.epub', route => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const before = await page.locator('.cm-content').innerText();
  const load = page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true });
  await load.click();
  await expect(page.getByText('无法读取示例 EPUB：HTTP 503。', { exact: true })).toBeVisible();
  const status = page.locator('.workspace-footer').getByRole('status');
  await expect(status).toContainText('最新版本综合测试.epub');
  await expect(status).toContainText('当前项目已保留。');
  expect((await status.boundingBox())!.y).toBeLessThan((await page.locator('.document-bar').boundingBox())!.y);
  expect(await page.locator('.cm-content').innerText()).toBe(before);
  await expect(load).toBeEnabled();
  const dismiss = page.getByRole('button', { name: '关闭提示', exact: true });
  await dismiss.click();
  await expect(status).not.toContainText('最新版本综合测试.epub');
  await expect(load).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status).toContainText('最新版本综合测试.epub');
});

test('dismissing a demo failure after resizing returns focus to the visible EPUB opener', async ({ page }) => {
  await page.route('**/demo.epub', route => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/');
  const load = page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true });
  const dismiss = page.getByRole('button', { name: '关闭提示', exact: true });
  await load.click();
  await dismiss.click();
  await expect(load).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dismiss).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(load).toBeHidden();
  await dismiss.click();
  await expect(page.getByRole('button', { name: '打开 EPUB', exact: true })).toBeFocused();
});

for (const fixture of [
  { label: 'demo', path: '/demo.epub', button: '载入示例 EPUB ↗', filename: '页间示例.epub' },
  { label: 'comprehensive', path: '/latest-test.epub', button: '载入综合测试 EPUB ↗', filename: '最新版本综合测试.epub' },
]) {
  for (const failure of [
    { stage: 'network', reason: '无法读取示例 EPUB：网络请求失败，请检查连接后重试。' },
    { stage: 'body', reason: '无法读取示例 EPUB：响应正文读取失败，请重试。' },
    { stage: 'parse', reason: '不是有效的 ZIP/EPUB 文件。' },
  ] as const) {
    test(`${fixture.label} EPUB ${failure.stage} failure preserves redo and allows an explicit retry`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      if (failure.stage === 'body') {
        // The HTTP response succeeds; only its first body read is controlled.
        await page.addInitScript(path => {
          const read = Response.prototype.arrayBuffer;
          Response.prototype.arrayBuffer = async function () {
            if (new URL(this.url, window.location.href).pathname === path) {
              Response.prototype.arrayBuffer = read;
              throw new TypeError('Controlled response body failure');
            }
            return read.call(this);
          };
        }, fixture.path);
      }
      const bytes = Buffer.from(await createFixture());
      let requests = 0;
      await page.route(`**${fixture.path}`, route => {
        requests++;
        if (requests === 1 && failure.stage === 'network') return route.abort('failed');
        return route.fulfill({ status: 200, contentType: 'application/epub+zip',
          body: requests === 1 && failure.stage === 'parse' ? Buffer.from('not an EPUB') : bytes });
      });
      await page.goto('/');
      await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
      const source = page.locator('.cm-content');
      const editor = (await source.elementHandle())!;
      const undo = page.getByRole('button', { name: '撤销', exact: true });
      const redo = page.getByRole('button', { name: '重做', exact: true });
      await source.focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
      await expect(undo.locator('.history-count')).toHaveText('1');
      const changed = await source.innerText();
      await undo.click(); await expect(redo.locator('.history-count')).toHaveText('1');
      const before = await source.innerText();
      const cursor = await page.getByRole('button', { name: '源码光标位置', exact: true }).textContent();
      const selection = await page.getByLabel('源码选区统计', { exact: true }).textContent();
      const load = page.getByRole('button', { name: fixture.button, exact: true });
      await load.click();
      const status = page.locator('.workspace-footer').getByRole('status');
      await expect(page.getByText(failure.reason, { exact: true })).toBeVisible();
      await expect(status.locator('strong')).toHaveText(`EPUB 导入失败 ${fixture.filename}`);
      await expect(status).toContainText('当前项目已保留。');
      await expect(load).toBeEnabled();
      expect(requests).toBe(1);
      expect(await editor.evaluate(node => node.isConnected)).toBe(true);
      expect(await source.innerText()).toBe(before);
      expect(await page.getByRole('button', { name: '源码光标位置', exact: true }).textContent()).toBe(cursor);
      expect(await page.getByLabel('源码选区统计', { exact: true }).textContent()).toBe(selection);
      await expect(undo.locator('.history-count')).toHaveText('0');
      await expect(redo.locator('.history-count')).toHaveText('1');
      await redo.click(); await expect.poll(() => source.innerText()).toBe(changed);
      await undo.click(); await expect.poll(() => source.innerText()).toBe(before);

      await load.click();
      await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
      await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
      await expect(status).toContainText('已导入');
      await expect(status).not.toContainText('导入失败');
      expect(requests).toBe(2);
      expect(await editor.evaluate(node => node.isConnected)).toBe(false);
      expect(errors).toEqual([]);
    });
  }
}
