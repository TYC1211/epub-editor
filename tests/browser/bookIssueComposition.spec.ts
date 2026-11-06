import { expect, test } from '@playwright/test';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';

const entries = [
  { kind: 'check result', panel: '检查结果', toggle: '检查书籍', row: `打开检查文件 ${paths.one}` },
  { kind: 'modification list', panel: '修改清单', toggle: '修改清单', row: `打开修改文件 ${paths.one}` },
];

for (const entry of entries) {
  test(`${entry.kind} keeps the current file and Reading preference during same-task source composition`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'issue-composition.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
    const file = page.locator('.breadcrumbs strong');
    const code = page.locator('.cm-content');
    const split = page.locator('.split-view');
    const cursor = page.getByRole('button', { name: '源码光标位置', exact: true });
    const undo = page.getByRole('button', { name: '撤销', exact: true });
    const redo = page.getByRole('button', { name: '重做', exact: true });
    await expect(file).toHaveText(paths.one);
    await code.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor'));
    await expect(code).toContainText('missing-anchor');
    await page.getByRole('button', { name: '下一章', exact: true }).click();
    await expect(file).toHaveText(paths.two);
    await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
    await expect(split).toHaveClass(/\bshow-reading\b/);
    await expect(page.locator('.reading-pane')).toBeVisible();
    await expect(code).toBeVisible();

    await code.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(chapterTwo + ' ');
    await undo.click();
    await expect(redo.locator('.history-count')).toHaveText('1');
    await page.getByRole('button', { name: entry.toggle, exact: true }).click();
    const row = page.getByRole('region', { name: entry.panel, exact: true }).getByRole('button', { name: entry.row, exact: true });
    await expect(row).toBeEnabled();
    await code.focus();
    await page.keyboard.press('ControlOrMeta+End');
    const position = (await cursor.textContent())!;

    await row.evaluate(button => {
      const source = document.activeElement;
      if (!source?.matches('.cm-content')) throw new Error('Source editor was not focused');
      if (!(button instanceof HTMLButtonElement) || button.disabled) throw new Error('File row was not enabled');
      source.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      if (button.disabled) throw new Error('File row disabled before the same-task click could reach its handler');
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    async function expectCurrentFile() {
      await expect(file).toHaveText(paths.two);
      await expect(split).toHaveClass(/\bshow-reading\b/);
      await expect(code).toBeFocused();
      await expect(code.locator('.cm-line')).toHaveText(chapterTwo.split('\n'));
      await expect(cursor).toHaveText(position);
      await expect(undo.locator('.history-count')).toHaveText('0');
      await expect(redo.locator('.history-count')).toHaveText('1');
    }

    await expect(row).toBeDisabled();
    await expectCurrentFile();
    await code.dispatchEvent('compositionend');
    await expect(row).toBeEnabled();
    await expectCurrentFile();

    await row.click();
    await expect(file).toHaveText(paths.one);
    await expect(split).toHaveClass(/\bshow-code\b/);
    await expect(code).toContainText('missing-anchor');
  });
}
