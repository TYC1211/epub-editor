import { expect, test, type Page } from '@playwright/test';
import { sample } from '../../src/sample';

const panel = (page: Page) => page.getByRole('dialog', { name: '本地草稿', exact: true });
let renderWarnings: string[];
test.beforeEach(async ({ page, context }) => {
  renderWarnings = [];
  const watch = (target: Page) => target.on('console', message => {
    if (/Cannot update a component|draft-panel-render-stack/.test(message.text())) renderWarnings.push(message.text());
  });
  watch(page); context.on('page', watch);
  await context.addInitScript(() => {
    const original = console.error;
    console.error = (...args: unknown[]) => {
      original(...args);
      if (args.some(arg => typeof arg === 'string' && arg.includes('Cannot update a component'))) {
        original(new Error('draft-panel-render-stack').stack);
      }
    };
  });
});
test.afterEach(() => { expect(renderWarnings, 'React must not update App while rendering DraftPanel').toEqual([]); });

test('repeated restore and capacity updates close the controlled panel without render-phase parent updates', async ({ page }) => {
  // This stress case performs twelve full restore cycles; retain normal per-action timeouts.
  test.slow();
  await page.goto('/'); await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(sample.replace('一个词', '生命周期测试'));
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  page.on('dialog', prompt => prompt.accept());
  for (let index = 0; index < 12; index++) {
    await page.getByRole('button', { name: '本地草稿', exact: true }).click();
    await panel(page).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
    await expect(panel(page)).not.toBeVisible();
    await expect(page.locator('.cm-content')).toContainText('生命周期测试');
  }
});

test('a queued native close from the previous opening cannot close a reopened panel', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await panel(page).evaluate(el => {
    const dialog = el as HTMLDialogElement;
    dialog.close(); dialog.showModal();
  });
  await expect(panel(page)).toBeVisible();
  // Two frames allow the browser's queued close event and React effects to run.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click(); await expect(panel(page)).not.toBeVisible();
});

test('refresh recovery and capacity updates do not trigger render-phase parent updates', async ({ page }) => {
  // Eight full reload/restore cycles need a larger total budget on shared CI hosts.
  test.slow();
  await page.goto('/'); await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(sample.replace('一个词', '刷新恢复测试'));
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  for (let index = 0; index < 8; index++) {
    await page.reload(); await expect(panel(page)).toBeVisible();
    await panel(page).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
    await expect(panel(page)).not.toBeVisible(); await expect(page.locator('.cm-content')).toContainText('刷新恢复测试');
  }
});

test('native close and Escape synchronize controlled state while busy cancellation and close buttons are blocked', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await panel(page).evaluate(el => (el as HTMLDialogElement).close()); await expect(panel(page)).not.toBeVisible();
  await page.getByRole('button', { name: '本地草稿', exact: true }).click(); await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape'); await expect(panel(page)).not.toBeVisible();
  await page.getByRole('button', { name: '本地草稿', exact: true }).click(); await expect(panel(page)).toBeVisible();
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).dispatchEvent('click'); await requested;
    const close = panel(page).getByRole('button', { name: '关闭草稿', exact: true }); await expect(close).toBeDisabled();
    await close.dispatchEvent('click'); await page.keyboard.press('Escape'); await expect(panel(page)).toBeVisible();
  } finally { release(); }
  await expect(panel(page).getByRole('button', { name: '关闭草稿', exact: true })).toBeEnabled();
  await page.keyboard.press('Escape'); await expect(panel(page)).not.toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('一本书的修改，可以从一个词开始。');
});
