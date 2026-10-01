import { expect, test } from '@playwright/test';
import { sample } from '../../src/sample';

test('preview retains the visible paragraph when preceding content grows', async ({ page }) => {
  await page.goto('/');
  const source = page.locator('.cm-content');
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const paragraphs = Array.from({ length: 60 }, (_, index) => `<p id="para-${index}">位置测试段落 ${index}。</p>`).join('');
  const original = sample.replace('</body>', paragraphs + '</body>');
  async function replace(text: string, focus = true) {
    if (focus) await source.click();
    await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
  }
  await replace(original);
  await expect(frame.locator('#para-30')).toHaveCount(1);
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await frame.locator('#para-30').evaluate(element => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 8);
  });
  // Engines round fractional CSS scroll positions differently; compare the actual retained position.
  await expect.poll(() => frame.locator('#para-30').evaluate(element => Math.abs(element.getBoundingClientRect().top + 8))).toBeLessThan(2);
  const before = await frame.locator('#para-30').evaluate(element => element.getBoundingClientRect().top);
  await replace(original.replace('<h1>在文字之间</h1>', '<h1>在文字之间</h1>' + '<p>前文新增加的段落。</p>'.repeat(4)), false);
  await expect(frame.getByText('前文新增加的段落。', { exact: true })).toHaveCount(4);
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => frame.locator('#para-30').evaluate((element, previous) => Math.abs(element.getBoundingClientRect().top - previous), before)).toBeLessThan(2);
});
