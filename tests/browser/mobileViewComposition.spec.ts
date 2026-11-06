import { expect, test, type Locator, type Page } from '@playwright/test';
import { captureRenderWarnings } from './renderWarnings';

const original = '甲😀乙原文。';
const branch = '保留的重做分支。';
const pending = '保留未提交的中文😀文字';
const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>移动视图组合输入</title></head>',
  '<body>', `<p id="target">${original}</p>`, '</body>', '</html>'].join('\n');
const code = (page: Page) => page.locator('.cm-content');
const paragraph = (page: Page) => page.frameLocator('iframe[title="阅读预览"]').locator('#target');
const tab = (page: Page, name: '代码' | '阅读') => page.locator('.mobile-tabs').getByRole('button', { name, exact: true });
const history = (page: Page, name: '撤销' | '重做') => page.getByRole('button', { name, exact: true }).locator('.history-count');
const failures = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors = await captureRenderWarnings(page); failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'mobile-view.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(paragraph(page)).toHaveText(original);
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function startCompositionAndClick(target: Locator, name: '代码' | '阅读') {
  await target.evaluate((element, label) => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('.mobile-tabs button')].find(item => item.textContent === label);
    if (!button || button.disabled) throw new Error('Mobile view tab was not enabled before compositionstart');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (button.disabled) throw new Error('Mobile view tab disabled before the same-task click could reach its handler');
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, name);
}

async function expectView(page: Page, view: '代码' | '阅读') {
  await expect(tab(page, '代码')).toHaveAttribute('aria-pressed', String(view === '代码'));
  await expect(tab(page, '阅读')).toHaveAttribute('aria-pressed', String(view === '阅读'));
  if (view === '代码') {
    await expect(code(page)).toBeVisible();
    await expect(page.locator('.reading-pane')).toBeHidden();
  } else {
    await expect(page.locator('.reading-pane')).toBeVisible();
    await expect(code(page)).toBeHidden();
  }
}

test('same-task source composition keeps Code visible and preserves the caret and redo', async ({ page }) => {
  await tab(page, '代码').click();
  await code(page).focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(source.replace(original, branch));
  await expect(history(page, '撤销')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1');
  await code(page).focus(); await page.keyboard.press('ControlOrMeta+End');
  await expect(page.getByLabel('源码选区统计')).toHaveText('未选择源码');
  const cursor = page.getByRole('button', { name: '源码光标位置' });
  const before = await cursor.textContent();

  await startCompositionAndClick(code(page), '阅读');
  await expectView(page, '代码');
  await expect(code(page)).toBeFocused();
  for (const name of ['代码', '阅读'] as const) await expect(tab(page, name)).toBeDisabled();
  await code(page).dispatchEvent('compositionend');
  for (const name of ['代码', '阅读'] as const) await expect(tab(page, name)).toBeEnabled();
  await expectView(page, '代码');

  await tab(page, '阅读').click(); await expectView(page, '阅读');
  await expect(paragraph(page)).toHaveText(original);
  await tab(page, '代码').click(); await expectView(page, '代码');
  expect(await code(page).locator('.cm-line').allTextContents()).toEqual(source.split('\n'));
  await expect(cursor).toHaveText(before!);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(code(page)).toContainText(branch);
});

test('same-task reading composition silently holds the Reading view and pending text', async ({ page }) => {
  await paragraph(page).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), status = page.locator('.workspace-footer').getByRole('status');
  await input.fill(pending);
  const before = await status.textContent();

  await startCompositionAndClick(input, '代码');
  await expect(status).toHaveText(before!);
  await expectView(page, '阅读');
  await expect(input).toBeFocused(); await expect(input).toHaveValue(pending);
  for (const name of ['代码', '阅读'] as const) await expect(tab(page, name)).toBeDisabled();
  await input.dispatchEvent('compositionend');
  for (const name of ['代码', '阅读'] as const) await expect(tab(page, name)).toBeEnabled();
  await expectView(page, '阅读'); await expect(status).toHaveText(before!);
  await expect(input).toHaveValue(pending);

  await tab(page, '代码').click();
  await expect(status).toHaveText('请先完成或取消文字编辑。');
  await expectView(page, '阅读'); await expect(input).toHaveValue(pending);
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await tab(page, '代码').click(); await expectView(page, '代码');
  await expect(code(page)).toContainText(pending);
});

test('search query composition allows an explicit mobile view switch', async ({ page }) => {
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const query = page.getByLabel('搜索内容');
  await query.fill('甲');
  await expect(page.locator('.search-results button')).toHaveCount(1);

  await startCompositionAndClick(query, '代码');
  await expectView(page, '代码');
  await expect(query).toBeFocused(); await expect(query).toHaveValue('甲');
  await expect(page.getByRole('button', { name: '关闭搜索', exact: true })).toBeDisabled();
  for (const name of ['代码', '阅读'] as const) await expect(tab(page, name)).toBeEnabled();
  await query.dispatchEvent('compositionend');
  await expectView(page, '代码');
});
