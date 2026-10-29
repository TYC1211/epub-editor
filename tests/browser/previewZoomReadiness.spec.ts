import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { captureRenderWarnings } from './renderWarnings';

type Position = { type: 'position'; channel: string; scroll: number; anchor: unknown };
type ProbeWindow = Window & { holdPreviewPositions?: boolean; heldPreviewPosition?: Position };
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    if (window !== window.parent) return;
    const state = window as ProbeWindow; state.holdPreviewPositions = true;
    window.addEventListener('message', event => {
      if (!state.holdPreviewPositions || event.origin !== 'null' || event.data?.type !== 'position') return;
      const frame = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]');
      const channel = frame?.srcdoc.match(/nonce="([a-f0-9]{48})"/)?.[1];
      if (!frame || event.source !== frame.contentWindow || !channel || event.data.channel !== channel) return;
      state.heldPreviewPosition ??= event.data;
      // Keep the first report pending until explicit release, including any
      // position report produced by the intervening zoom command.
      event.stopImmediatePropagation();
    }, true);
  });
});

test.afterEach(async ({ page }, testInfo) => {
  const captured = warnings.get(page)!;
  if (captured.length) await testInfo.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured, 'Zoom readiness must not cause render-phase state updates').toEqual([]);
  expect(errors.get(page), 'Zoom readiness must not cause page errors').toEqual([]);
});

test('zoom chosen before the first position acknowledgement is retained when the preview becomes ready', async ({ page }) => {
  await page.goto('/');
  const iframe = page.locator('iframe[title="阅读预览"]'), html = reading(page).locator('html');
  // The child has completed init while the parent still awaits its authenticated report.
  await expect(html).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => page.evaluate(() => !!(window as ProbeWindow).heldPreviewPosition)).toBe(true);
  await expect(iframe).toHaveAttribute('aria-busy', 'true');
  await expect(html).toHaveCSS('zoom', '1');
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();

  const zoom = page.getByLabel('阅读缩放', { exact: true });
  await zoom.selectOption('125'); await expect(zoom).toHaveValue('125');
  await expect(iframe).toHaveAttribute('aria-busy', 'true');
  const position = await page.evaluate(() => {
    const state = window as ProbeWindow;
    const frame = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]')!;
    if (state.heldPreviewPosition?.channel !== frame.srcdoc.match(/nonce="([a-f0-9]{48})"/)?.[1]) throw new Error('Held position is not from the current preview');
    state.holdPreviewPositions = false;
    return state.heldPreviewPosition;
  });
  // Replay through the current frame's native transport so source/origin/channel
  // authentication remains intact across all three browser engines.
  await reading(page).locator('body').evaluate((_, position) => window.parent.postMessage(position, '*'), position);
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await expect(html).toHaveCSS('zoom', '1.25');
  await zoom.selectOption('150'); await expect(html).toHaveCSS('zoom', '1.5');
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(sample);
});
