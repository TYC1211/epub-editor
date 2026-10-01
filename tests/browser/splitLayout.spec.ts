import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const separator = (page: Page) => page.getByRole('separator', { name: '调整源码与阅读宽度' });
async function ratio(page: Page, value: number) {
  await expect(separator(page)).toHaveAttribute('aria-valuenow', String(value));
  await expect.poll(async () => {
    const code = await page.locator('.code-pane').boundingBox(), reading = await page.locator('.reading-pane').boundingBox();
    return Math.abs(code!.width / (code!.width + reading!.width) * 100 - value);
  }).toBeLessThan(0.1);
}
async function dragStart(page: Page) {
  await separator(page).evaluate(el => el.addEventListener('pointerdown', event => {
    el.setAttribute('data-test-pointer', String((event as PointerEvent).pointerId));
  }, { once: true }));
  const box = (await separator(page).boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(point.x, point.y); await page.mouse.down();
  return { ...point, pointerId: Number(await separator(page).getAttribute('data-test-pointer')) };
}

test('desktop separator supports keyboard bounds, increments and equal-width reset', async ({ page }) => {
  await page.goto('/'); await ratio(page, 50);
  await separator(page).focus(); await page.keyboard.press('ArrowRight'); await ratio(page, 52);
  await page.keyboard.press('Shift+ArrowRight'); await ratio(page, 62);
  await page.keyboard.press('End'); await ratio(page, 70);
  await page.keyboard.press('ArrowRight'); await ratio(page, 70);
  await page.keyboard.press('Home'); await ratio(page, 30);
  for (const pane of ['.code-pane', '.reading-pane']) {
    expect(await page.locator(pane).evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return [...el.querySelectorAll('.pane-header button, .pane-header select, .selection-bar button')].every(control => {
        const box = control.getBoundingClientRect(); return box.left >= bounds.left && box.right <= bounds.right;
      });
    })).toBe(true);
  }
  await page.keyboard.press('ArrowLeft'); await ratio(page, 30);
  await page.keyboard.press('Enter'); await ratio(page, 50);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.locator('.pane-footer')).toContainText('v0');
});

test('pointer capture resizes across iframe, clamps bounds and cancels on Escape or pointer cancellation', async ({ page }) => {
  await page.goto('/');
  let point = await dragStart(page);
  await page.mouse.move(point.x + 300, point.y, { steps: 5 }); await ratio(page, 70);
  await expect(page.locator('.split-drag-shield')).toBeVisible();
  await page.keyboard.press('Escape'); await ratio(page, 50);
  await expect(page.locator('.split-drag-shield')).toHaveCount(0); await page.mouse.up();
  point = await dragStart(page);
  await page.mouse.move(point.x - 300, point.y, { steps: 5 }); await ratio(page, 30);
  await page.mouse.up(); await ratio(page, 30);
  await expect(page.locator('.split-drag-shield')).toHaveCount(0);
  await separator(page).dblclick(); await ratio(page, 50);
  point = await dragStart(page); await page.mouse.move(point.x + 100, point.y);
  await separator(page).dispatchEvent('pointercancel', { pointerId: point.pointerId });
  await ratio(page, 50); await page.mouse.up();
  point = await dragStart(page); await page.mouse.move(point.x + 100, point.y);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await ratio(page, 50); await page.mouse.up();
  point = await dragStart(page); await page.mouse.move(point.x + 100, point.y);
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await ratio(page, 50); await expect(page.locator('.split-drag-shield')).toHaveCount(0);
  await page.mouse.up(); await page.locator('.cm-content').dispatchEvent('compositionend');
  point = await dragStart(page); await page.mouse.move(point.x + 100, point.y);
  await page.setViewportSize({ width: 1200, height: 720 }); await ratio(page, 50);
  await page.mouse.up(); await expect(page.locator('.split-drag-shield')).toHaveCount(0);
});

test('layout preference survives chapter switches without modifying source or shared history and resets on reload', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill('1:1');
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  const original = await readFile((await (await download).path())!, 'utf8');
  await page.locator('.cm-content').focus(); await page.keyboard.insertText('<!--布局测试-->');
  await separator(page).focus(); await page.keyboard.press('End'); await ratio(page, 70);
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await ratio(page, 70);
  await page.getByRole('button', { name: '上一章', exact: true }).click(); await ratio(page, 70);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  const restored = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect(await readFile((await (await restored).path())!, 'utf8')).toBe(original);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  const redone = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect(await readFile((await (await redone).path())!, 'utf8')).toBe(`<!--布局测试-->${original}`);
  await page.reload(); await ratio(page, 50);
});

test('composition disables resizing and narrow layout retains single-view switching', async ({ page }) => {
  await page.goto('/');
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'true');
  await separator(page).dispatchEvent('keydown', { key: 'End' }); await ratio(page, 50);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await separator(page).focus(); await page.keyboard.press('End'); await ratio(page, 70);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(separator(page)).toHaveCount(0);
  await page.getByRole('button', { name: '代码', exact: true }).click(); await expect(page.locator('.code-pane')).toBeVisible();
  await expect(page.locator('.reading-pane')).toBeHidden();
  await page.getByRole('button', { name: '阅读', exact: true }).click(); await expect(page.locator('.reading-pane')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 }); await ratio(page, 70);
});
