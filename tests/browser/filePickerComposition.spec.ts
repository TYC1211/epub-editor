import { expect, test, type Page } from '@playwright/test';

const formats = ['EPUB', 'XHTML'] as const;
const openButton = (page: Page, format: typeof formats[number]) => page.getByRole('button', { name: `打开 ${format}`, exact: true });
const original = '一本书的修改，可以从一个词开始。';
const pending = '保留尚未提交的中文😀文字';
const search = '相同的段落';

for (const inputKind of ['source', 'reading', 'search'] as const) {
  test(`${inputKind} composition blocks both file pickers until a fresh click`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
    const path = page.locator('.breadcrumbs strong');
    const code = page.locator('.cm-content');
    const cursor = page.getByRole('button', { name: '源码光标位置', exact: true });
    const reading = page.getByLabel('编辑段落文字', { exact: true });
    const query = page.getByLabel('搜索内容', { exact: true });
    const target = inputKind === 'reading' ? reading : inputKind === 'search' ? query : code;
    if (inputKind === 'reading') {
      await page.frameLocator('iframe[title="阅读预览"]').getByText(original, { exact: true }).click();
      await page.getByRole('button', { name: '编辑文字', exact: true }).click();
      await reading.fill(pending);
    } else if (inputKind === 'search') {
      await page.getByRole('button', { name: '全书搜索', exact: true }).click();
      await query.fill(search);
      await expect(page.locator('.search-results button')).toHaveCount(2);
      await query.press('Shift+Enter');
      await expect(page.locator('.search-navigation span')).toHaveText('2 / 2');
    } else {
      await code.press('ControlOrMeta+End');
    }
    await target.focus();
    const sourceBefore = await code.innerText();
    const cursorBefore = (await cursor.textContent())!;

    async function expectProjectUnchanged() {
      await expect(path).toHaveText('chapter-01.xhtml');
      expect(await code.innerText()).toBe(sourceBefore);
      await expect(cursor).toHaveText(cursorBefore);
      if (inputKind === 'reading') await expect(reading).toHaveValue(pending);
      if (inputKind === 'search') {
        await expect(query).toHaveValue(search);
        await expect(page.locator('.search-navigation span')).toHaveText('2 / 2');
      }
    }

    let chooserCount = 0;
    page.on('filechooser', () => { chooserCount++; });
    const requests = await page.evaluateHandle(() => {
      const observed = { labels: [] as string[], allowDefault: false };
      document.addEventListener('click', event => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.matches('.header-actions input[type="file"][hidden]')) return;
        observed.labels.push(input.getAttribute('aria-label')!);
        // Record a regressed request without letting its default action open a picker.
        if (!observed.allowDefault) event.preventDefault();
      }, true);
      return observed;
    });
    await target.evaluate((element, formats) => {
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('.header-actions button')];
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      for (const format of formats) {
        const button = buttons.find(candidate => candidate.textContent === `打开 ${format}`);
        if (!button || button.disabled) throw new Error(`${format} button was unavailable for the same-task click`);
        button.click();
      }
    }, formats);
    expect(await requests.evaluate(observed => observed.labels)).toEqual([]);
    for (const format of formats) await expect(openButton(page, format)).toBeDisabled();
    await expect(target).toBeFocused();
    await expectProjectUnchanged();

    await target.dispatchEvent('compositionend');
    for (const format of formats) await expect(openButton(page, format)).toBeEnabled();
    await expect(target).toBeFocused();
    await expectProjectUnchanged();
    expect(await requests.evaluate(async observed => {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return observed.labels;
    })).toEqual([]);
    expect(chooserCount).toBe(0);

    await requests.evaluate(observed => { observed.allowDefault = true; });
    const retryFormats = inputKind === 'source' ? formats : [inputKind === 'reading' ? 'EPUB' : 'XHTML'] as const;
    for (const format of retryFormats) {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), openButton(page, format).click()]);
      expect(await chooser.element().getAttribute('aria-label')).toBe(`选择 ${format} 文件`);
      await chooser.setFiles([]);
    }
    expect(chooserCount).toBe(retryFormats.length);
    expect(await requests.evaluate(observed => observed.labels)).toEqual(retryFormats.map(format => `选择 ${format} 文件`));
    await expectProjectUnchanged();
  });
}
