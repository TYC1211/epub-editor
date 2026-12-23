import { expect, test, type Download } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, createFixture } from '../fixtures/book';

test('PC search navigation reveals the active result inside its list without moving page or input focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>搜索可视范围</title></head><body>${Array.from({ length: 40 }, (_, index) => `<p id="p-${index}">共同文字😀 第 ${index} 段</p>`).join('\n')}</body></html>`;
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'visibility.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const query = page.getByLabel('搜索内容'), list = page.locator('.search-results');
  await query.fill('共同文字'); await expect(list.locator('button')).toHaveCount(40);
  const windowScroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const panelScroll = await page.locator('.search-panel').evaluate(element => element.scrollTop);
  for (const [key, index] of [['Shift+Enter', 39], ['Enter', 0], ['Shift+Enter', 39], ['Shift+Enter', 38]] as const) {
    await query.press(key);
    await expect(page.locator('.search-navigation span')).toHaveText(`${index + 1} / 40`);
    const active = list.locator('button[aria-current="true"]');
    await expect(active).toContainText(`第 ${index} 段`);
    await expect.poll(async () => active.evaluate(element => {
      const container = element.parentElement!, box = container.getBoundingClientRect(), item = element.getBoundingClientRect();
      return item.top >= box.top + container.clientTop - 1 && item.bottom <= box.top + container.clientTop + container.clientHeight + 1;
    })).toBe(true);
    await expect(query).toBeFocused(); await expect(query).toBeInViewport();
    expect(await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }))).toEqual(windowScroll);
    expect(await page.locator('.search-panel').evaluate(element => element.scrollTop)).toBe(panelScroll);
    await expect(page.frameLocator('iframe').locator(`#p-${index}`)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
  // Manual result scrolling is not reset by display settings or unrelated renders.
  await list.evaluate(element => { element.scrollTop = 0; });
  await page.getByLabel('源码字号').selectOption('130');
  expect(await list.evaluate(element => element.scrollTop)).toBe(0);
  await query.fill('没有匹配'); await expect(list.locator('button')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '下一结果', exact: true })).toBeDisabled();
  await query.fill('共同文字'); await expect(list.locator('button')).toHaveCount(40);
  expect(await list.evaluate(element => element.scrollTop)).toBe(0);
  await expect(page.locator('.search-navigation span')).toHaveText('0 / 40');
});

test('source backup stays under a pressed pointer while search results refresh', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'backup-reflow.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture()) });
  const reading = page.frameLocator('iframe[title="阅读预览"]');
  await expect(reading.getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('原始文字');
  const panel = page.locator('.search-panel');
  const hits = panel.locator('.search-results button');
  const panelHeight = () => panel.evaluate(element => element.getBoundingClientRect().height);
  await expect(hits).toHaveCount(2);
  await page.locator('.cm-content').press('ControlOrMeta+a');
  await page.keyboard.insertText(chapterOne.replace('第一章的原始文字', '第一章的改动文字'));
  await expect(hits).toHaveCount(1);
  await expect(reading.getByText('第一章的改动文字。', { exact: true })).toBeVisible();
  const populatedHeight = await panelHeight();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));

  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByText('正在查找…', { exact: true })).toBeVisible();
  await expect(hits).toHaveCount(0);
  await expect(page.getByRole('button', { name: '上一结果', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '下一结果', exact: true })).toBeDisabled();
  const pendingHeight = await panelHeight();
  const backup = page.getByRole('button', { name: '源码备份', exact: true });
  await expect(backup).toBeEnabled();
  const before = (await backup.boundingBox())!;
  const point = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  const overBackup = () => page.evaluate(({ x, y }) =>
    document.elementFromPoint(x, y)?.closest('button')?.textContent?.trim() === '源码备份', point);
  expect(await overBackup()).toBe(true);

  const downloads: Download[] = [];
  page.on('download', download => downloads.push(download));
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  let after = before;
  let refreshedHeight = pendingHeight;
  let overBackupAtRelease = false;
  try {
    await page.clock.runFor(220);
    await expect(hits).toHaveCount(2);
    after = (await backup.boundingBox())!;
    refreshedHeight = await panelHeight();
    overBackupAtRelease = await overBackup();
  } finally {
    await page.mouse.up();
  }
  expect({ overBackupAtRelease, verticalShift: Math.round(after.y - before.y) }).toEqual({ overBackupAtRelease: true, verticalShift: 0 });
  expect(after.x).toBeCloseTo(before.x, 0);
  expect(pendingHeight).toBeCloseTo(populatedHeight, 0);
  expect(refreshedHeight).toBeCloseTo(pendingHeight, 0);
  await expect.poll(() => downloads.length).toBe(1);
  expect(await readFile((await downloads[0].path())!)).toEqual(Buffer.from(chapterOne, 'utf8'));
});

test('narrow search keeps its active height and returns to a compact empty panel', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 600 });
  await page.goto('/');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const panel = page.locator('.search-panel'), query = page.getByLabel('搜索内容');
  const status = panel.getByRole('status'), height = () => panel.evaluate(element => element.getBoundingClientRect().height);
  await expect(status).toContainText('标题、段落、列表项和表格单元格');
  const emptyHeight = await height();
  await query.fill('没有匹配的关键词');
  await expect(status).toHaveText('0 个文字匹配结果');
  const activeHeight = await height();
  expect(activeHeight).toBeGreaterThan(emptyHeight);
  expect(activeHeight).toBeLessThanOrEqual(190);

  await query.fill('一个词');
  await expect(panel.locator('.search-results button')).toHaveCount(1);
  expect(await height()).toBeCloseTo(activeHeight, 0);
  await query.fill('   ');
  await expect(status).toContainText('标题、段落、列表项和表格单元格');
  expect(await height()).toBeCloseTo(emptyHeight, 0);
});
