import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

type Gate = Window & { heldInit?: MessageEvent; holdInit?: boolean };
test('a source jump before preview initialization reaches the target once the preview is ready', async ({ page }, info) => {
  const warnings = await captureRenderWarnings(page), errors: string[] = [];
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    if (window === window.parent) return;
    const state = window as Gate; state.holdInit = true;
    window.addEventListener('message', event => {
      const channel = document.querySelector('script[data-preview-bridge]')?.getAttribute('nonce');
      if (event.source !== window.parent || event.origin !== new URL(document.baseURI).origin || !channel || event.data?.channel !== channel) return;
      if (state.holdInit && event.data.type === 'init') { state.heldInit = event; event.stopImmediatePropagation(); }
    }, true);
  });
  const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>初始化前跳转</title></head>', '<body>',
    ...Array.from({ length: 500 }, (_, index) => `<p id="row-${index + 1}">行列定位 ${index + 1}</p>`), '</body>', '</html>'].join('\r\n');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'jump-ready.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('jump-ready.xhtml');
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await expect(frame.locator('#row-400')).toHaveCount(1);
  await expect.poll(() => frame.locator('html').evaluate(() => !!(window as Gate).heldInit)).toBe(true);
  await expect.poll(() => frame.locator('html').evaluate(() => document.readyState)).toBe('complete');
  await expect(frame.locator('html')).not.toHaveAttribute('data-preview-ready', 'true');
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '跳转到源码行', exact: true });
  await dialog.getByLabel('行号或行号:列号').fill('403:1');
  await dialog.getByRole('button', { name: '跳转', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 403 行 · 第 1 列');
  await expect(page.getByText('已选择 <p>', { exact: true })).toBeVisible();
  // Exercise the existing load initialization with the latest real parent
  // settings, so initialization itself already highlights the chosen block.
  await page.locator('.reading-frame').dispatchEvent('load');
  await expect.poll(() => frame.locator('html').evaluate(() => !!(window as Gate).heldInit?.data.settings.selected)).toBe(true);
  const initialization = await frame.locator('html').evaluate(() => {
    const state = window as Gate; state.holdInit = false; return state.heldInit!.data;
  });
  // Repost the original payload from its original parent window. This produces
  // a fresh native MessageEvent with the browser's source/origin authentication.
  await page.locator('.reading-frame').evaluate((element, initialization) => {
    (element as HTMLIFrameElement).contentWindow!.postMessage(initialization, '*');
  }, initialization);
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(frame.locator('#row-400')).toHaveAttribute('data-selected', 'true');
  await expect(frame.locator('#row-400')).toBeInViewport();
  await expect(page.locator('.cm-content')).toBeFocused();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('0');
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('0');
  if (warnings.length) await info.attach('preview-render-warnings', { body: warnings.join('\n'), contentType: 'text/plain' });
  expect(warnings).toEqual([]); expect(errors).toEqual([]);
});
