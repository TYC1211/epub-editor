import { expect, test, type Page } from '@playwright/test';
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

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const longSource = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>位置恢复</title></head><body>' +
  '<p id="first">第一段可编辑文字。</p>' + Array.from({ length: 80 }, (_, index) => `<p id="row-${index}">阅读位置段落 ${index}。</p>`).join('') + '</body></html>';
async function importLong(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'position.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(longSource) });
  await expect(reading(page).locator('p')).toHaveCount(81); await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
}
async function command(page: Page, command: object) {
  await page.locator('iframe').evaluate(async (element, command) => {
    const iframe = element as HTMLIFrameElement;
    const doc = new DOMParser().parseFromString(iframe.srcdoc, 'text/html');
    const channel = doc.querySelector('script[data-preview-bridge]')!.getAttribute('nonce')!;
    return new Promise<number>(resolve => {
      const receive = (event: MessageEvent) => {
        if (event.source !== iframe.contentWindow || event.origin !== 'null' || event.data?.channel !== channel || event.data.type !== 'position') return;
        window.removeEventListener('message', receive); resolve(event.data.scroll);
      };
      window.addEventListener('message', receive); iframe.contentWindow!.postMessage({ ...command, channel }, '*');
    });
  }, command);
  // A scroll report already in flight is not an acknowledgement of this command.
  // Read the actual frame position after queued command/scroll work has settled.
  return reading(page).locator('body').evaluate(() => new Promise<number>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(window.scrollY))));
  }));
}
async function scrollAndSave(page: Page) {
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  // Wait for the bridge report to reach the draft before explicitly flushing it.
  const savedPosition = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); });
    try {
      return await new Promise<number>(resolve => {
        const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result[0]?.snapshot.readingScroll);
      });
    } finally { db.close(); }
  });
  await expect.poll(savedPosition).toBe(850);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click(); await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await expect.poll(savedPosition).toBe(850);
}

test('duplicate selection cannot override a restored pending-text draft reading position', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('尚未提交的恢复文字');
  await scrollAndSave(page); await page.reload();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('尚未提交的恢复文字');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  const id = await reading(page).locator('#first').getAttribute('data-source-node');
  expect(await command(page, { type: 'select', id })).toBe(850);
  await expect(page.locator('.cm-content')).toContainText('第一段可编辑文字。');
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
});

test('changed source selection locates while repeating the current selection preserves manual reading scroll', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  const first = await reading(page).locator('#first').getAttribute('data-source-node'), last = await reading(page).locator('#row-79').getAttribute('data-source-node');
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  expect(await command(page, { type: 'select', id: first })).toBe(850);
  expect(await command(page, { type: 'select', id: last })).toBeGreaterThan(1000);
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  expect(await command(page, { type: 'select', id: last })).toBe(850);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('repeated initialization preserves reading scroll and explicit anchor navigation remains active', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  const selected = await reading(page).locator('#first').getAttribute('data-source-node');
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  // init does not report again once initialized; a following duplicate select provides the acknowledgement.
  await page.locator('iframe').evaluate((element, selected) => {
    const iframe = element as HTMLIFrameElement, doc = new DOMParser().parseFromString(iframe.srcdoc, 'text/html');
    const channel = doc.querySelector('script[data-preview-bridge]')!.getAttribute('nonce')!;
    iframe.contentWindow!.postMessage({ type: 'init', channel, settings: { selected, scroll: 0, anchor: null, zoom: 100, navigation: '0:', appliedNavigation: null } }, '*');
  }, selected);
  expect(await command(page, { type: 'select', id: selected })).toBe(850);
  expect(await command(page, { type: 'locate', fragment: 'first', navigation: 'test:first' })).toBeLessThan(850);
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});
