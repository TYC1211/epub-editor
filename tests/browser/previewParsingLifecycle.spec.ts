import { expect, test } from '@playwright/test';
import { chapterOne, createFixture, paths } from '../fixtures/book';

for (const outcome of ['success', 'failure'] as const) {
  test(`a parser ${outcome} after a reentrant chapter switch cannot publish into the next chapter`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'parse-switch.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
    const reading = page.frameLocator('iframe[title="阅读预览"]');
    await expect(reading.getByText('第一章的原始文字。', { exact: true })).toBeVisible();
    await expect(reading.locator('html')).toHaveAttribute('data-preview-ready', 'true');
    await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.evaluate(({ outcome, nextPath }) => {
      const state = window as Window & { parseSwitched?: boolean };
      const parse = DOMParser.prototype.parseFromString;
      DOMParser.prototype.parseFromString = function(...args) {
        const document = parse.apply(this, args);
        if (!state.parseSwitched && args[1] === 'application/xhtml+xml' && String(args[0]).includes('解析期间切章')) {
          state.parseSwitched = true;
          const next = [...window.document.querySelectorAll<HTMLButtonElement>('.book-files button')].find(button => button.title === nextPath)!;
          next.click();
          if (outcome === 'failure') throw new Error('旧章节的测试解析错误');
        }
        return document;
      };
    }, { outcome, nextPath: paths.two });
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(chapterOne.replace('第一章的原始文字', '解析期间切章')
      .replace('</body>', '<svg xmlns="http://www.w3.org/2000/svg"><svg/></svg></body>'));
    await page.clock.runFor(300);
    expect(await page.evaluate(() => (window as Window & { parseSwitched?: boolean }).parseSwitched)).toBe(true);
    await expect(page.locator('.cm-content')).toContainText('第二章的原始文字。');
    // The new chapter's own 250ms task has not run yet. A stale publication must
    // not be hidden by the next valid parse or by waiting only for eventual sync.
    await expect(page.locator('iframe[title="阅读预览"]')).toHaveCount(0);
    await expect(page.getByRole('note', { name: '预览限制', exact: true })).toHaveCount(0);
    await expect(page.getByText('源码暂时无法解析', { exact: true })).toHaveCount(0);
    await expect(page.getByText('旧章节的测试解析错误', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '定位解析错误', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await page.clock.runFor(300);
    await expect(reading.getByText('第二章的原始文字。', { exact: true })).toBeVisible();
    await expect(reading.locator('html')).toHaveAttribute('data-preview-ready', 'true');
    await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
    await expect(page.getByRole('note', { name: '预览限制', exact: true })).toHaveCount(0);
    await page.locator(`.book-files button[title="${paths.one}"]`).click(); await page.clock.runFor(300);
    await expect(reading.getByText('解析期间切章。', { exact: true })).toBeVisible();
    await expect(page.getByRole('note', { name: '预览限制', exact: true })).toContainText('此预览有 1 处内嵌 SVG 暂不显示');
    await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
    await page.getByRole('button', { name: '撤销', exact: true }).click(); await page.clock.runFor(300);
    await expect(reading.getByText('第一章的原始文字。', { exact: true })).toBeVisible();
    await expect(page.getByRole('note', { name: '预览限制', exact: true })).toHaveCount(0);
  });
}
