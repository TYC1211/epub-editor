import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

const paragraphText = '一本书的修改，可以从一个词开始。';
const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const source = (page: Page) => page.locator('.cm-content');

async function setSource(page: Page, text: string) {
  const content = source(page);
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
}

const previewWarnings = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  previewWarnings.set(page, await captureRenderWarnings(page));
  await page.goto('/');
});
test.afterEach(async ({ page }, testInfo) => {
  const warnings = previewWarnings.get(page)!;
  if (warnings.length) await testInfo.attach('preview-render-warnings', { body: warnings.join('\n'), contentType: 'text/plain' });
  expect(warnings, 'Editor workflows must not cause render-phase state updates').toEqual([]);
});

test('reading submission rejects extra modifiers and AltGraph while plain Enter remains text input', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), text = '组合键不能提前提交😀';
  await input.fill(text);
  for (const modifier of [{ ctrlKey: true, altKey: true }, { metaKey: true, altKey: true },
    { ctrlKey: true, shiftKey: true }, { metaKey: true, shiftKey: true },
    { ctrlKey: true, altGraph: true }, { metaKey: true, altGraph: true }]) {
    await input.evaluate((element, modifier) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', ...modifier, bubbles: true, cancelable: true });
      if ('altGraph' in modifier) Object.defineProperty(event, 'getModifierState', { value: (key: string) => key === 'AltGraph' });
      element.dispatchEvent(event);
    }, modifier);
    await expect(input).toHaveValue(text); await expect(source(page)).not.toContainText(text);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
  await input.press('End'); await input.press('Enter');
  await expect(input).toHaveValue(`${text}\n`); await expect(source(page)).not.toContainText(text);
  await input.press('ControlOrMeta+Enter');
  await expect(page.getByRole('status').filter({ hasText: '当前仅支持非空的单行文字' })).toBeVisible();
  await expect(input).toHaveValue(`${text}\n`); await expect(source(page)).not.toContainText(text);
  await input.press('Backspace'); await expect(input).toHaveValue(text);
  await input.press('ControlOrMeta+Enter'); await expect(input).toHaveCount(0);
  await expect(source(page)).toContainText(`${text}</p>`);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
});

for (const kind of ['consumed', 'repeat'] as const) {
  test(`reading keyboard ignores ${kind} commands without losing pending text`, async ({ page }) => {
    await frame(page).getByText(paragraphText, { exact: true }).click();
    await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    const input = page.getByLabel('编辑段落文字'), text = '仍待确认的中文😀文字';
    await input.fill(text);
    for (const command of [{ key: 'Enter', ctrlKey: true }, { key: 'Enter', metaKey: true }, { key: 'Escape' }]) {
      await input.evaluate((element, { kind, command }) => {
        const event = new KeyboardEvent('keydown', { ...command, bubbles: true, cancelable: true, repeat: kind === 'repeat' });
        if (kind === 'consumed') event.preventDefault();
        element.dispatchEvent(event);
      }, { kind, command });
      await expect(input).toHaveValue(text);
      await expect(source(page)).not.toContainText(text);
      await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    }
    await input.press('ControlOrMeta+Enter');
    await expect(input).toHaveCount(0);
    await expect(frame(page).getByText(text, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    await input.fill('普通 Escape 仍可取消'); await input.press('Escape');
    await expect(input).toHaveCount(0); await expect(source(page)).not.toContainText('普通 Escape 仍可取消');
    await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  });
}

test('visual edit changes only its text and participates in shared undo/redo', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await expect(page.getByText('已选择 <p>')).toBeVisible();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('一本书的修改，可以从一句话开始。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('一本书的修改，可以从一句话开始。', { exact: true })).toBeVisible();
  await expect(source(page)).toContainText('<p>一本书的修改，可以从一句话开始。</p>');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(frame(page).getByText('一本书的修改，可以从一句话开始。', { exact: true })).toBeVisible();
});

test('invalid source keeps last preview and disables editing', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await setSource(page, sample.replace('</body>', ''));
  await expect(page.getByText('源码暂时无法解析')).toBeVisible();
  await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  await setSource(page, sample.replace('一个词', '一个字'));
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(frame(page).getByText('一本书的修改，可以从一个字开始。', { exact: true })).toBeVisible();
});

test('complex paragraphs only offer source editing', async ({ page }) => {
  await frame(page).locator('p').filter({ hasText: '这一段有' }).click();
  await expect(page.getByRole('button', { name: '在代码中编辑', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toHaveCount(0);
});

test('stale visual edits cannot overwrite newer code', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('不应覆盖源码');
  await setSource(page, sample.replace('一个词', '一个字'));
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(page.getByText(/源码已变化，无法提交到旧版本/)).toBeVisible();
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('不应覆盖源码');
  await expect(source(page)).toContainText('一个字');
});

test('untrusted scripts, styles, URLs and events do not reach the preview', async ({ page }) => {
  const external: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) external.push(request.url()); });
  const attack = sample.replace('<body>', `<body onload="parent.document.title='ATTACK'">
    <script>parent.document.title='ATTACK'</script>
    <style>@import url('https://example.com/secret');</style>
    <img src="https://example.com/pixel" />
    <iframe src="https://example.com/frame"></iframe>
    <p onclick="parent.document.title='ATTACK'">安全文字</p>`);
  await setSource(page, attack);
  await expect(frame(page).getByText('安全文字', { exact: true })).toBeVisible();
  await frame(page).getByText('安全文字', { exact: true }).click();
  await expect(page).toHaveTitle('页间 · EPUB 编辑器原型');
  await expect(frame(page).locator('script:not([data-preview-bridge]),img,iframe')).toHaveCount(0);
  await expect(frame(page).locator('script[data-preview-bridge]')).toHaveCount(1);
  expect(external).toEqual([]);
});

test('mobile can switch views and cancel an uncommitted edit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('取消的内容');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(source(page)).toBeVisible();
  await expect(source(page)).toContainText(paragraphText);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('duplicate paragraph maps to the second occurrence', async ({ page }) => {
  await frame(page).getByText('相同的段落。', { exact: true }).nth(1).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('第二个段落。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('相同的段落。', { exact: true })).toHaveCount(1);
  await expect(frame(page).getByText('第二个段落。', { exact: true })).toBeVisible();
});

test('imported CRLF source is preserved through a local edit and download', async ({ page }) => {
  const imported = sample.replaceAll('\n', '\r\n');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'imported.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(imported),
  });
  await expect(page.getByText('imported.xhtml', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('一本书的修改，可以从一个字开始。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML' }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe('imported.xhtml');
  expect(await readFile((await download.path())!, 'utf8')).toBe(imported.replace('一个词', '一个字'));
});

test('code cursor highlights the matching reading paragraph', async ({ page }) => {
  await page.locator('.cm-line').filter({ hasText: paragraphText }).click();
  await expect(frame(page).locator('[data-selected]')).toHaveText(paragraphText);
  await expect(page.getByText('已选择 <p>')).toBeVisible();
});

test('reading selection and explicit source location center the paragraph start and preserve source and history', async ({ page }) => {
  const paragraphs = Array.from({ length: 120 }, (_, index) => `<p id="center-${index}">居中定位段落 ${index}。</p>`);
  const text = '<html xmlns="http://www.w3.org/1999/xhtml">\n<head><title>居中</title></head>\n<body>\n' + paragraphs.join('\n') + '\n</body>\n</html>';
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'center.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  await expect(frame(page).locator('p')).toHaveCount(120);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  for (const index of [60, 30]) {
    await frame(page).locator(`#center-${index}`).click();
    const centered = () => page.locator('.cm-scroller').evaluate((scroller, text) => {
      const line = [...scroller.querySelectorAll('.cm-line')].find(element => element.textContent === text);
      if (!line) return 10000;
      const target = line.getBoundingClientRect(), viewport = scroller.getBoundingClientRect();
      return Math.abs((target.top + target.bottom) / 2 - (viewport.top + viewport.bottom) / 2);
    }, paragraphs[index]);
    await expect.poll(centered).toBeLessThan(24);
    for (let repeat = 0; repeat < 2; repeat++) {
      await page.locator('.cm-scroller').evaluate(element => { element.scrollTop = 0; });
      await expect.poll(centered).toBeGreaterThan(100);
      await page.getByRole('button', { name: '定位源码', exact: true }).click();
      await expect.poll(centered).toBeLessThan(24);
      await expect(source(page)).toBeFocused();
      await expect(frame(page).locator(`#center-${index}`)).toHaveAttribute('data-selected', 'true');
    }
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  }
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML' }).click();
  expect(await readFile((await (await downloaded).path())!, 'utf8')).toBe(text);
});

test('explicit source location rejects unselected, composing, pending-text and stale preview states', async ({ page }) => {
  const locate = page.getByRole('button', { name: '定位源码', exact: true });
  await expect(locate).toBeDisabled();
  await frame(page).getByText(paragraphText, { exact: true }).click(); await expect(locate).toBeEnabled();
  await source(page).dispatchEvent('compositionstart'); await expect(locate).toBeDisabled(); await locate.dispatchEvent('click');
  await source(page).dispatchEvent('compositionend');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('定位不能提交的文字');
  await expect(locate).toBeDisabled(); await locate.dispatchEvent('click');
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('定位不能提交的文字');
  await expect(source(page)).not.toContainText('定位不能提交的文字');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await setSource(page, sample.replace('</body>', ''));
  await expect(locate).toBeDisabled(); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await locate.dispatchEvent('click'); await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(frame(page).getByText(paragraphText, { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await frame(page).getByText(paragraphText, { exact: true }).click(); await expect(locate).toBeEnabled();
  await locate.click(); await expect(source(page)).toBeFocused();
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click(); await expect(locate).toBeDisabled();
});

test('explicit source location rejects CSS, modal and busy states and maps the newly opened chapter', async ({ page }) => {
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'source-location.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  const locate = page.getByRole('button', { name: '定位源码', exact: true });
  await frame(page).getByText('第一章的原始文字。', { exact: true }).click(); await expect(locate).toBeEnabled();
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await expect(locate).toBeDisabled(); await locate.dispatchEvent('click');
  await expect(source(page)).toContainText('@import');
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await expect(locate).toBeDisabled();
  await frame(page).getByText('第二章的原始文字。', { exact: true }).click(); await expect(locate).toBeEnabled();
  await page.getByRole('button', { name: '跳转行', exact: true }).click(); await expect(locate).toBeDisabled(); await locate.dispatchEvent('click');
  await expect(page.getByRole('dialog', { name: '跳转到源码行' })).toBeVisible(); await page.keyboard.press('Escape');
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(locate).toBeDisabled(); await locate.dispatchEvent('click');
  } finally { release(); }
  await expect(locate).toBeEnabled(); await locate.click();
  await expect(source(page)).toBeFocused(); await expect(source(page)).toContainText('第二章的原始文字。');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('composition pauses preview refresh and blocks premature commit', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字');
  await input.evaluate(element => element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })));
  await expect(page.getByRole('button', { name: '完成编辑' })).toBeDisabled();
  // Firefox fill() generates a native compositionend. Simulate the intermediate input explicitly instead.
  await input.evaluate((element: HTMLTextAreaElement, text) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, text);
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: text, isComposing: true }));
  }, '组合输入完成后的文字');
  await expect(input).toHaveValue('组合输入完成后的文字');
  await expect(page.getByRole('button', { name: '完成编辑' })).toBeDisabled();
  await expect(page.locator('.cm-content')).not.toContainText('组合输入完成后的文字');
  await input.evaluate(element => element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '组合输入完成后的文字' })));
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('组合输入完成后的文字', { exact: true })).toBeVisible();
});

test('reading composition protects pending text from Escape even when the key lacks an IME flag', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), text = '组合中的中文😀，尚未提交。';
  await input.dispatchEvent('compositionstart');
  await input.evaluate((element: HTMLTextAreaElement, text) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, text);
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: text, isComposing: true }));
  }, text);
  await expect(page.getByRole('button', { name: '取消', exact: true })).toBeDisabled();
  for (const key of [{ key: 'Escape', isComposing: false }, { key: 'Escape', isComposing: true },
    { key: 'Enter', ctrlKey: true, isComposing: false }, { key: 'Enter', metaKey: true, isComposing: false }]) {
    await input.dispatchEvent('keydown', { bubbles: true, ...key });
    await expect(input).toHaveValue(text); await expect(source(page)).not.toContainText(text);
  }
  await input.dispatchEvent('compositionend', { data: text });
  await expect(page.getByRole('button', { name: '完成编辑', exact: true })).toBeEnabled();
  await input.dispatchEvent('keydown', { key: 'Escape', isComposing: true }); await expect(input).toHaveValue(text);
  await input.press('ControlOrMeta+Enter'); await expect(input).toHaveCount(0);
  await expect(frame(page).getByText(text, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(frame(page).getByText(paragraphText, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重做', exact: true }).click(); await expect(frame(page).getByText(text, { exact: true })).toBeVisible();
});

test('busy project loading blocks pending-reading Escape and submission, then normal Escape still cancels', async ({ page }) => {
  await frame(page).getByText(paragraphText, { exact: true }).click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), text = '加载期间需要保留的文字';
  await input.fill(text); page.on('dialog', prompt => prompt.accept());
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(input).toBeDisabled(); await expect(page.getByRole('button', { name: '取消', exact: true })).toBeDisabled();
    for (const key of [{ key: 'Enter', ctrlKey: true }, { key: 'Enter', metaKey: true }, { key: 'Escape' }]) {
      await input.dispatchEvent('keydown', { bubbles: true, ...key }); await expect(input).toHaveValue(text);
      await expect(source(page)).not.toContainText(text);
    }
  } finally { release(); }
  await expect(input).toBeEnabled(); await expect(page.getByRole('button', { name: '完成编辑', exact: true })).toBeEnabled();
  await input.press('Escape'); await expect(input).toHaveCount(0);
  await expect(source(page)).toContainText(paragraphText); await expect(source(page)).not.toContainText(text);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});
