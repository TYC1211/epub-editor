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

test('consumed keyboard events do not change the split or cancel a pointer resize', async ({ page }) => {
  await page.goto('/');
  const handle = separator(page);
  await handle.focus();
  await handle.evaluate(el => el.addEventListener('keydown', event => event.preventDefault()));
  await page.keyboard.press('End');
  await ratio(page, 50);
  const point = await dragStart(page);
  await page.mouse.move(point.x + 300, point.y);
  await ratio(page, 70);
  await page.keyboard.press('Escape');
  await expect(page.locator('.split-drag-shield')).toBeVisible();
  await ratio(page, 70);
  await page.mouse.up();
  await expect(page.locator('.split-drag-shield')).toHaveCount(0);
  await ratio(page, 70);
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

test('preview status stays beside the right-aligned chapter outline at different widths', async ({ page }) => {
  await page.setViewportSize({ width: 1424, height: 850 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');

  const bar = page.locator('.document-bar');
  const status = bar.getByRole('status');
  const outline = bar.getByRole('button', { name: '章节大纲', exact: true });
  const bookCheck = bar.getByRole('button', { name: '检查书籍', exact: true });
  async function checkAlignment() {
    await expect(status).toHaveText('预览已同步');
    await expect(status).toBeInViewport({ ratio: 0.95 });
    await expect(outline).toBeInViewport({ ratio: 0.95 });
    const badge = (await status.boundingBox())!;
    const button = (await outline.boundingBox())!;
    const gap = button.x - (badge.x + badge.width);
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThanOrEqual(16);
    expect(Math.abs(badge.y + badge.height / 2 - (button.y + button.height / 2))).toBeLessThan(1);
    const rightEdge = await bar.evaluate(element => element.getBoundingClientRect().right - parseFloat(getComputedStyle(element).paddingRight));
    expect(Math.abs(rightEdge - (button.x + button.width))).toBeLessThan(1);
  }

  await expect(bookCheck).toBeVisible();
  for (const width of [1424, 901, 900, 651, 650, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await checkAlignment();
    await expect(bookCheck).toBeInViewport({ ratio: 0.95 });
  }
  const narrowOutline = (await outline.boundingBox())!;
  expect((await bookCheck.boundingBox())!.y).toBeGreaterThan(narrowOutline.y + narrowOutline.height);

  const name = `${'很长的独立章节名称'.repeat(7)}.xhtml`;
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name, mimeType: 'application/xhtml+xml',
    buffer: Buffer.from('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>章</title></head><body><h1>章</h1></body></html>') });
  await expect(bar.locator('.breadcrumbs strong')).toHaveText(name);
  await checkAlignment();
});

test('same-task source composition blocks the separator keyboard command', async ({ page }) => {
  await page.goto('/'); await ratio(page, 50);
  const code = page.locator('.cm-content');
  await code.focus();
  const disabled = await code.evaluate(element => {
    const handle = document.querySelector('.pane-separator')!;
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const disabled = handle.getAttribute('aria-disabled');
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', isComposing: false, bubbles: true, cancelable: true }));
    return disabled;
  });
  expect(disabled).toBe('false');
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'true'); await ratio(page, 50);
  await code.dispatchEvent('compositionend');
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'false'); await ratio(page, 50);
  await separator(page).press('End'); await ratio(page, 70);
});

test('same-task reading composition blocks a double-click reset and retains pending text', async ({ page }) => {
  await page.goto('/');
  await separator(page).press('Shift+ArrowRight'); await ratio(page, 60);
  await page.frameLocator('iframe[title="阅读预览"]').getByText('一本书的修改，可以从一个词开始。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), pending = '尚未提交的中文😀文字';
  await input.fill(pending);
  const disabled = await input.evaluate(element => {
    const handle = document.querySelector('.pane-separator')!;
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const disabled = handle.getAttribute('aria-disabled');
    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }));
    return disabled;
  });
  expect(disabled).toBe('false');
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'true'); await ratio(page, 60);
  await expect(input).toBeFocused(); await expect(input).toHaveValue(pending);
  await input.dispatchEvent('compositionend');
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'false'); await ratio(page, 60);
  await separator(page).dblclick(); await ratio(page, 50);
  await expect(input).toHaveValue(pending);
});

test('same-task pointer release cancels an active drag when source composition starts', async ({ page }) => {
  await page.goto('/'); await ratio(page, 50);
  const point = await dragStart(page);
  await page.mouse.move(point.x + 300, point.y); await ratio(page, 70);
  await expect(page.locator('.split-drag-shield')).toBeVisible();
  const code = page.locator('.cm-content');
  await code.focus();
  const beforeRelease = await separator(page).evaluate((handle, pointerId) => {
    document.querySelector('.cm-content')!.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const state = { disabled: handle.getAttribute('aria-disabled'), captured: handle.hasPointerCapture(pointerId) };
    handle.dispatchEvent(new PointerEvent('pointerup', { pointerId, pointerType: 'mouse', isPrimary: true, bubbles: true }));
    return state;
  }, point.pointerId);
  await page.mouse.up();
  expect(beforeRelease).toEqual({ disabled: 'false', captured: true });
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'true'); await ratio(page, 50);
  await expect(page.locator('.split-drag-shield')).toHaveCount(0);
  await code.dispatchEvent('compositionend');
  await expect(separator(page)).toHaveAttribute('aria-disabled', 'false'); await ratio(page, 50);
  const retry = await dragStart(page);
  await page.mouse.move(retry.x + 300, retry.y); await page.mouse.up(); await ratio(page, 70);
});
