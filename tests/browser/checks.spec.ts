import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';
import { createVisibilityGroupsFixture, visibilityPaths } from '../fixtures/filePathVisibility';
import { captureRenderWarnings } from './renderWarnings';

test('opens the chapter causing a missing reference and clears stale checks after correction', async ({ page }) => {
  await page.goto('/');
  const broken = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'broken.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: broken })) });
  await page.locator('.sidebar').getByRole('button').filter({ hasText: 'two.xhtml' }).click();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText('链接目标 id 不存在');
  await results.getByRole('button', { name: `打开检查文件 ${paths.one}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(page.locator('.cm-content')).toContainText('missing-anchor');
  await expect(results).toBeVisible();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(chapterOne);
  await expect(results).toHaveCount(0);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('基础检查通过');
});

test('mobile checks open CSS source', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const fixture = await createFixture({ [paths.css]: '.accent { background: url("../Images/absent.png"); }' });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'css-errors.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture) });
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await results.getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.css);
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('absent.png');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('missing binary resources are not opened as source and pending visual edits block navigation', async ({ page }) => {
  const zip = await JSZip.loadAsync(await createFixture());
  zip.remove(paths.image);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'missing-image.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await zip.generateAsync({ type: 'uint8array' })) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText(`${paths.image}（当前不可编辑）`);
  await expect(results.getByRole('button', { name: `打开检查文件 ${paths.image}`, exact: true })).toHaveCount(0);
  await page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await expect(results.getByRole('button', { name: `打开检查文件 ${paths.one}`, exact: true })).toBeDisabled();
});

test('missing image-set string candidates are reported and corrected through CSS source', async ({ page }) => {
  const css = '.accent { background-image: image-set("../Images/absent.png" 1x, "../Images/pixel.png" 2x type("image/png")); }';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'image-set-check.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.css]: css })) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText('CSS 引用的资源不存在：../Images/absent.png');
  await results.getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(css.replace('absent.png', 'pixel.png'));
  await expect(results).toHaveCount(0);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('基础检查通过');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('CSS 引用的资源不存在：../Images/absent.png');
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`book checks can show only errors without losing totals or pending edits (${layout})`, async ({ page }) => {
    const warnings = await captureRenderWarnings(page), errors: string[] = [];
    page.on('pageerror', error => errors.push(error.stack ?? error.message));
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const mixed = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor')
      .replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'mixed-checks.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: mixed })) });
    if (layout === 'narrow') await page.getByRole('button', { name: '阅读', exact: true }).click();
    const reading = page.frameLocator('iframe[title="阅读预览"]');
    await reading.getByText('第一章的原始文字。', { exact: true }).click();
    await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    const pending = page.getByLabel('编辑段落文字');
    await pending.fill('筛选检查时保留的待提交文字😀');
    const check = page.getByRole('button', { name: '检查书籍', exact: true });
    await check.click();
    const results = page.getByRole('region', { name: '检查结果' });
    const onlyErrors = results.getByRole('checkbox', { name: '仅看错误', exact: true });
    const totals = results.getByText('基础检查：1 个错误，1 个警告', { exact: true });
    await expect(totals).toBeVisible();
    await expect(results.locator('.issue-error')).toHaveCount(1);
    await expect(results.locator('.issue-warning')).toHaveCount(1);
    await expect(onlyErrors).toBeVisible();
    const before = {
      source: await page.locator('.cm-content').innerText(),
      selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
      cursor: await page.getByRole('button', { name: '源码光标位置', includeHidden: true }).textContent(),
      readingSelection: await reading.locator('[data-selected]').allTextContents(),
      view: await page.locator('.split-view').getAttribute('class'),
    };
    await onlyErrors.check();
    await expect(results.locator('.issue-error')).toHaveCount(1);
    await expect(results.locator('.issue-warning')).toHaveCount(0);
    await expect(totals).toBeVisible();
    await onlyErrors.uncheck();
    await expect(results.locator('.issue-warning')).toHaveCount(1);
    await expect(pending).toHaveValue('筛选检查时保留的待提交文字😀');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    expect({
      source: await page.locator('.cm-content').innerText(),
      selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
      cursor: await page.getByRole('button', { name: '源码光标位置', includeHidden: true }).textContent(),
      readingSelection: await reading.locator('[data-selected]').allTextContents(),
      view: await page.locator('.split-view').getAttribute('class'),
    }).toEqual(before);
    await expect(page.getByRole('button', { name: '撤销', exact: true, includeHidden: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true, includeHidden: true })).toBeDisabled();

    await page.getByRole('button', { name: '取消', exact: true }).click();
    await onlyErrors.check();
    await check.click();
    await expect(onlyErrors).not.toBeChecked();
    await expect(results.locator('.issue-warning')).toHaveCount(1);
    await onlyErrors.check();
    await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
    await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
    await expect(onlyErrors).not.toBeChecked();
    await expect(totals).toBeVisible();
    await expect(results.locator('.issue-warning')).toHaveCount(1);

    await onlyErrors.check();
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'new-checks.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: mixed.replace('第一章的原始文字。', '新项目的原始文字。') })) });
    await expect(results).toHaveCount(0);
    await expect(reading.getByText('新项目的原始文字。', { exact: true })).toBeVisible();
    await check.click();
    await expect(onlyErrors).not.toBeChecked();
    await expect(results.locator('.issue-error')).toHaveCount(1);
    await expect(results.locator('.issue-warning')).toHaveCount(1);
    if (layout === 'narrow') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('error-only checks explain an empty list and still require confirmation to export warnings', async ({ page }) => {
  const warnings = await captureRenderWarnings(page), errors: string[] = [];
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  const source = chapterOne.replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
  const fixture = await createFixture({ [paths.one]: source });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'warning-only.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  const onlyErrors = results.getByRole('checkbox', { name: '仅看错误', exact: true });
  await expect(results.getByText('基础检查：0 个错误，1 个警告', { exact: true })).toBeVisible();
  await expect(onlyErrors).toBeVisible();
  await onlyErrors.check();
  await expect(results.locator('.issue-error, .issue-warning')).toHaveCount(0);
  await expect(results.getByRole('status')).toHaveText('当前没有错误，取消“仅看错误”可查看警告。');
  const confirmations: string[] = [];
  page.on('dialog', async dialog => { confirmations.push(dialog.message()); await dialog.accept(); });
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const download = await downloading;
  expect(confirmations).toEqual(['书籍检查有警告。基础检查不代替 EPUBCheck，仍要导出吗？']);
  await expect(onlyErrors).not.toBeChecked();
  await expect(results.locator('.issue-warning')).toHaveCount(1);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files)).toEqual(Object.keys(original.files));
  for (const [path, entry] of Object.entries(original.files)) expect(await exported.file(path)!.async('uint8array')).toEqual(await entry.async('uint8array'));
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`long check reports keep totals and actions visible while scrolling (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const brokenLinks = Array.from({ length: 28 }, (_, index) => `<p><a href="two.xhtml#missing-${index + 1}">引用 ${index + 1}</a></p>`).join('');
    const source = chapterOne.replace('</body>', `${brokenLinks}</body>`);
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'long-check.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
    const check = page.getByRole('button', { name: '检查书籍', exact: true });
    await check.click();
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const totals = report.getByText('基础检查：28 个错误，0 个警告', { exact: true });
    const close = report.getByRole('button', { name: '关闭检查', exact: true });
    const filter = report.getByRole('checkbox', { name: '仅看错误', exact: true });
    const last = report.getByText('链接目标 id 不存在：two.xhtml#missing-28', { exact: false });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(totals).toBeInViewport({ ratio: 1 });
    await expect(filter).toBeInViewport({ ratio: 1 });
    await expect(close).toBeInViewport({ ratio: 1 });

    const list = report.getByRole('region', { name: '检查条目', exact: true });
    await expect.poll(() => list.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    await filter.check();
    await expect.poll(() => list.evaluate(node => node.scrollTop)).toBe(0);
    await list.focus();
    await page.keyboard.press('PageDown');
    await expect.poll(() => list.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    await check.click();
    await expect(filter).not.toBeChecked();
    await expect.poll(() => list.evaluate(node => node.scrollTop)).toBe(0);
    await close.click();
    await expect(report).toHaveCount(0);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  });
}

test('an unreadable check target reports the failed open inline and leaves other targets usable', async ({ page }) => {
  const fixture = await createFixture({
    [paths.two]: new Uint8Array([0xff]),
    [paths.css]: '.accent { background-image: url("../Images/absent.png"); }',
  });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'unreadable-check-target.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture) });
  await expect(page.frameLocator('iframe[title="阅读预览"]').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  const check = page.getByRole('button', { name: '检查书籍', exact: true });
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  const bad = report.getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true });
  const css = report.getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true });
  const filter = report.getByRole('checkbox', { name: '仅看错误', exact: true });
  const failure = `EPUB 文件 ${paths.two} 不是有效的 UTF-8。`;
  const footer = page.locator('.workspace-footer').getByRole('status');
  await check.click();
  await filter.check();
  await bad.press('Enter');
  await expect(report.getByRole('alert')).toHaveText(failure);
  await expect(bad).toBeFocused();
  await expect(filter).toBeChecked();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(footer).not.toContainText(failure);
  await expect(report.locator('.issue-error')).toHaveCount(2);

  await css.press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await expect(page.locator('.cm-content')).toContainText('absent.png');
  await expect(report.getByRole('alert')).toHaveCount(0);
  await expect(filter).toBeChecked();
  await bad.press('Enter');
  await expect(report.getByRole('alert')).toHaveText(failure);
  await check.click();
  await expect(report.getByRole('alert')).toHaveCount(0);
  await expect(filter).not.toBeChecked();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`keyboard opening a check finding focuses the source and restores its selection (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const broken = chapterTwo.replace('one.xhtml#start', 'one.xhtml#missing-from-two');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'check-keyboard-repair.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.two]: broken })) });
    const next = page.getByRole('button', { name: '下一章', exact: true });
    const previous = page.getByRole('button', { name: '上一章', exact: true });
    const filename = page.locator('.breadcrumbs strong');
    const code = page.locator('.cm-content');
    const readingTab = page.locator('.mobile-tabs').getByRole('button', { name: '阅读', exact: true });
    const selection = page.getByLabel('源码选区统计', { exact: true });
    const redo = page.getByRole('button', { name: '重做', exact: true });
    await next.click();
    await expect(filename).toHaveText(paths.two);
    if (layout === 'narrow') await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
    await code.focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.insertText(' ');
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(redo).toBeEnabled();
    await code.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    const priorSelection = await selection.textContent();
    expect(priorSelection).toContain('1 UTF-16');
    await previous.click();
    await expect(filename).toHaveText(paths.one);

    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const finding = report.getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true });
    await finding.press('Enter');
    await expect(filename).toHaveText(paths.two);
    await expect(code).toBeFocused({ timeout: 3000 });
    await expect(selection).toHaveText(priorSelection!);
    await expect(redo).toBeEnabled();

    if (layout === 'narrow') await readingTab.click();
    await finding.press('Space');
    await expect(code).toBeFocused();
    await expect(selection).toHaveText(priorSelection!);
    await expect(redo).toBeEnabled();

    const query = report.getByRole('textbox', { name: '筛选检查条目', exact: true });
    await finding.evaluate(button => {
      if (!(button instanceof HTMLButtonElement)) throw new Error('Expected a diagnostic button');
      button.focus(); button.click();
      button.closest('.check-panel')?.querySelector<HTMLInputElement>('.check-query input')?.focus();
    });
    await expect(query).toBeFocused();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(query).toBeFocused();
    await expect(selection).toHaveText(priorSelection!);
  });
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`check open failures clear when the report scope or active file changes (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const fixture = await createFixture({ [paths.two]: new Uint8Array([0xff]) });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'unreadable-with-scope.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(fixture) });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const alert = report.getByRole('alert');
    const bad = report.getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true });
    const onlyCurrent = report.getByRole('checkbox', { name: '仅看本文件', exact: true });
    const failure = `EPUB 文件 ${paths.two} 不是有效的 UTF-8。`;

    await bad.press('Enter');
    await expect(alert).toHaveText(failure);
    await onlyCurrent.check();
    await expect(report.getByRole('status')).toHaveText('当前文件没有符合筛选条件的检查条目。');
    await expect(alert).toHaveCount(0, { timeout: 3000 });
    await onlyCurrent.uncheck();
    await expect(bad).toBeVisible();
    await expect(alert).toHaveCount(0);

    await bad.press('Enter');
    await expect(alert).toHaveText(failure);
    await report.getByRole('checkbox', { name: '仅看错误', exact: true }).check();
    await expect(alert).toHaveCount(0);
    await expect(bad).toBeVisible();

    await bad.press('Enter');
    await expect(alert).toHaveText(failure);
    if (layout === 'narrow') await page.getByLabel('选择书内文件').selectOption(paths.css);
    else await page.locator(`.sidebar button[title="${paths.css}"]`).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
    await expect(alert).toHaveCount(0);
    await expect(bad).toBeVisible();
    await bad.press('Enter');
    await expect(alert).toHaveText(failure);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  });
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`downloads the complete check report without changing filtered checks or pending text (${layout})`, async ({ page }) => {
    const warnings = await captureRenderWarnings(page), errors: string[] = [];
    page.on('pageerror', error => errors.push(error.stack ?? error.message));
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const mixed = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor')
      .replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'mixed-报告.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: mixed })) });
    if (layout === 'narrow') await page.getByRole('button', { name: '阅读', exact: true }).click();
    const reading = page.frameLocator('iframe[title="阅读预览"]');
    await reading.getByText('第一章的原始文字。', { exact: true }).click();
    await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    const pending = page.getByLabel('编辑段落文字');
    await pending.fill('下载报告时保留的待提交文字😀');
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    const results = page.getByRole('region', { name: '检查结果', exact: true });
    const onlyErrors = results.getByRole('checkbox', { name: '仅看错误', exact: true });
    await onlyErrors.check();
    await expect(results.locator('.issue-error')).toHaveCount(1);
    await expect(results.locator('.issue-warning')).toHaveCount(0);
    const before = {
      source: await page.locator('.cm-content').innerText(),
      selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
      cursor: await page.getByRole('button', { name: '源码光标位置', includeHidden: true }).textContent(),
      readingSelection: await reading.locator('[data-selected]').allTextContents(),
      view: await page.locator('.split-view').getAttribute('class'),
      notice: await page.locator('.workspace-footer').getByRole('status').textContent(),
    };
    const network: string[] = [], dialogs: string[] = [];
    page.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
    const downloading = page.waitForEvent('download');
    await results.getByRole('button', { name: '下载检查报告', exact: true }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('mixed-报告-check-report.txt');
    const expected = [
      'EPUB 基础检查报告',
      '文件：mixed-报告.epub',
      '错误：1 个，警告：1 个',
      '基础检查不代替 EPUBCheck。',
      '',
      `1. [警告] ${paths.one}`,
      '原因：外部样式不会在预览中加载，导出保留原链接。',
      '',
      `2. [错误] ${paths.one}`,
      '原因：链接目标 id 不存在：two.xhtml#missing-anchor',
      '',
    ].join('\n');
    expect(await readFile((await download.path())!)).toEqual(Buffer.from(expected, 'utf8'));
    await expect(onlyErrors).toBeChecked();
    await expect(results.getByText('基础检查：1 个错误，1 个警告', { exact: true })).toBeVisible();
    await expect(results.locator('.issue-error')).toHaveCount(1);
    await expect(results.locator('.issue-warning')).toHaveCount(0);
    await expect(pending).toHaveValue('下载报告时保留的待提交文字😀');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    expect({
      source: await page.locator('.cm-content').innerText(),
      selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
      cursor: await page.getByRole('button', { name: '源码光标位置', includeHidden: true }).textContent(),
      readingSelection: await reading.locator('[data-selected]').allTextContents(),
      view: await page.locator('.split-view').getAttribute('class'),
      notice: await page.locator('.workspace-footer').getByRole('status').textContent(),
    }).toEqual(before);
    await expect(page.getByRole('button', { name: '撤销', exact: true, includeHidden: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true, includeHidden: true })).toBeDisabled();
    if (layout === 'narrow') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(network).toEqual([]);
    expect(dialogs).toEqual([]);
    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('downloads a completed zero-issue check report only after an explicit request', async ({ page }) => {
  const warnings = await captureRenderWarnings(page), errors: string[] = [];
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  const downloads: string[] = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await page.goto('/');
  await expect(page.getByRole('button', { name: '下载检查报告', exact: true })).toHaveCount(0);
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'clean.EPUB', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture()) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.getByRole('button', { name: '下载检查报告', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果', exact: true });
  await expect(results).toContainText('基础检查通过（不代替 EPUBCheck）');
  await expect(results.getByRole('checkbox', { name: '仅看错误', exact: true })).toHaveCount(0);
  const reportDownload = results.getByRole('button', { name: '下载检查报告', exact: true });
  await expect(reportDownload).toBeVisible();
  expect(downloads).toEqual([]);
  const notice = await page.locator('.workspace-footer').getByRole('status').textContent();
  const downloading = page.waitForEvent('download');
  await reportDownload.click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('clean-check-report.txt');
  expect(await readFile((await download.path())!)).toEqual(Buffer.from([
    'EPUB 基础检查报告',
    '文件：clean.EPUB',
    '错误：0 个，警告：0 个',
    '基础检查不代替 EPUBCheck。',
    '',
    '未发现错误或警告。',
    '',
  ].join('\n'), 'utf8'));
  await expect(results).toContainText('基础检查通过（不代替 EPUBCheck）');
  await expect(page.locator('.workspace-footer').getByRole('status')).toHaveText(notice ?? '');
  expect(downloads).toEqual(['clean-check-report.txt']);
  await results.getByRole('button', { name: '关闭检查', exact: true }).click();
  await expect(results).toHaveCount(0);
  await expect(reportDownload).toHaveCount(0);
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`closing book checks returns keyboard focus to the check button (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const source = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'checks-focus.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    if (layout === 'narrow') await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
    const editor = page.locator('.cm-content');
    await editor.focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
    const undo = page.getByRole('button', { name: '撤销', exact: true });
    const redo = page.getByRole('button', { name: '重做', exact: true });
    await undo.click();
    await expect(redo).toBeEnabled();
    const before = await editor.innerText();
    const existing = (await editor.elementHandle())!;
    const check = page.getByRole('button', { name: '检查书籍', exact: true });
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const filter = report.getByRole('checkbox', { name: '仅看错误', exact: true });

    await check.click();
    await filter.press('Shift+Escape');
    await expect(report).toBeVisible();
    await filter.dispatchEvent('keydown', { key: 'Escape', isComposing: true });
    await expect(report).toBeVisible();
    await filter.press('Escape');
    await expect(report).toHaveCount(0);
    await expect(check).toBeFocused();

    await page.keyboard.press('Enter');
    const close = report.getByRole('button', { name: '关闭检查', exact: true });
    await close.press('Enter');
    await expect(report).toHaveCount(0);
    await expect(check).toBeFocused();
    await expect(editor).toBeVisible();
    expect(await existing.evaluate(node => node.isConnected)).toBe(true);
    expect(await editor.innerText()).toBe(before);
    await expect(redo).toBeEnabled();
  });
}

test('reports later CSS references after malformed URIs and still blocks EPUB export', async ({ page }) => {
  const warnings = await captureRenderWarnings(page), errors: string[] = [], downloads: string[] = [];
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('download', download => downloads.push(download.suggestedFilename()));
  const css = '@import "bad%"; p { background-image: url("../Images/absent.png"), url("https://example.com/pixel.png"), url("bad%"), url("../../../outside.png"), url("../Images/pixel.png"); content: "ordinary%"; }';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'invalid-css-references.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.css]: css })) });
  await expect(page.frameLocator('iframe[title="阅读预览"]').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  const source = await page.locator('.cm-content').innerText();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果', exact: true });
  await expect(results.getByText('基础检查：3 个错误，1 个警告', { exact: true })).toBeVisible();
  const rows = results.locator('.issue-error, .issue-warning');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('无法解析 CSS 引用：bad%');
  await expect(rows.nth(1)).toContainText('CSS 引用的资源不存在：../Images/absent.png');
  await expect(rows.nth(2)).toContainText('预览不加载外部样式资源：https://example.com/pixel.png');
  await expect(rows.nth(3)).toContainText('无法解析 CSS 引用：../../../outside.png');
  for (let index = 0; index < 4; index++) await expect(rows.nth(index)).toContainText(paths.css);
  expect(await page.locator('.cm-content').innerText()).toBe(source);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
  await expect(results.getByText('基础检查：3 个错误，1 个警告', { exact: true })).toBeVisible();
  expect(downloads).toEqual([]);
  await rows.nth(1).getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await expect(page.locator('.cm-content')).toHaveText(css);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});

test('book checks report broken sibling references outside xml:base branches', async ({ page }) => {
  const chapter = chapterTwo.replace('</body>', `<div xml:base="elsewhere/"><a href="ignored.xhtml">不检查</a></div>
    <img src="../Images/missing-sibling.png" alt="缺图" /></body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'mixed-xml-base.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: chapter })) });
  await expect(page.frameLocator('iframe[title="阅读预览"]').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  const check = page.getByRole('button', { name: '检查书籍', exact: true });
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  await check.click();
  await expect(report.getByText('基础检查：1 个错误，1 个警告', { exact: true })).toBeVisible();
  await expect(report.locator('.issue-warning')).toContainText('已跳过受影响分支的引用');
  await expect(report.locator('.issue-error')).toContainText('引用的资源不存在：../Images/missing-sibling.png');
  await expect(report).not.toContainText('ignored.xhtml');

  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await report.locator('.issue-error').getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(page.locator('.cm-content')).toContainText('missing-sibling.png');
  await expect(page.getByText('当前章节使用 xml:base，暂只支持源码编辑，不提供可能错误的资源预览。', { exact: true })).toBeVisible();
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`check results can follow the current file while retaining the whole report (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const first = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-first')
      .replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
    const second = chapterTwo.replace('one.xhtml#start', 'one.xhtml#missing-second');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'check-scope.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: first, [paths.two]: second })) });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    const check = page.getByRole('button', { name: '检查书籍', exact: true });
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const onlyCurrent = report.getByRole('checkbox', { name: '仅看本文件', exact: true });
    const onlyErrors = report.getByRole('checkbox', { name: '仅看错误', exact: true });
    const totals = report.getByText('基础检查：2 个错误，1 个警告', { exact: true });
    await check.click();
    await expect(totals).toBeVisible();
    await expect(report.locator('.issue-error')).toHaveCount(2);
    await expect(onlyCurrent).toBeVisible();
    await onlyCurrent.check();
    await expect(report.locator('.issue-error')).toContainText('missing-first');
    await expect(report.locator('.issue-warning')).toHaveCount(1);
    await onlyErrors.check();
    await expect(report.locator('.issue-warning')).toHaveCount(0);

    await page.getByRole('button', { name: '下一章', exact: true }).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(onlyCurrent).toBeChecked();
    await expect(onlyErrors).toBeChecked();
    await expect(report.locator('.issue-error')).toContainText('missing-second');
    await expect(report).not.toContainText('missing-first');
    await expect(totals).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: '下载检查报告' }).click()]);
    const text = await readFile((await download.path())!, 'utf8');
    for (const expected of ['missing-first', 'missing-second', '外部样式不会在预览中加载']) expect(text).toContain(expected);

    if (layout === 'narrow') await page.getByLabel('选择书内文件').selectOption(paths.css);
    else await page.locator(`.sidebar button[title="${paths.css}"]`).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
    await expect(report.getByRole('status')).toHaveText('当前文件没有符合筛选条件的检查条目。');
    await expect(report.locator('.issue-error, .issue-warning')).toHaveCount(0);
    await onlyCurrent.uncheck();
    await expect(report.locator('.issue-error')).toHaveCount(2);
    await onlyCurrent.check();
    await check.click();
    await expect(onlyCurrent).not.toBeChecked();
    await expect(onlyErrors).not.toBeChecked();
    await expect(report.locator('.issue-error, .issue-warning')).toHaveCount(3);
    if (layout === 'narrow') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`marks invisible paths in check findings and opens the original files (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const zip = await JSZip.loadAsync(await createVisibilityGroupsFixture());
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
    const broken = chapterTwo.replace('</body>', '<img src="missing-check-image.png" alt="" /></body>');
    const plainText = '普通路径的章节源码。';
    zip.file(paths.two, broken.replace('第二章的原始文字。', plainText), { createFolders: false });
    zip.file(visibilityPaths.second, broken, { createFolders: false });
    zip.remove(visibilityPaths.image);
    const opf = await zip.file('OPS/book.opf')!.async('string');
    zip.file('OPS/book.opf', opf.replace('</manifest>',
      '<item id="check-plain-two" href="Text/two.xhtml" media-type="application/xhtml+xml"/></manifest>'), { createFolders: false });
    const buffer = Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'check-paths.epub', mimeType: 'application/epub+zip', buffer });
    const openFile = page.getByLabel('选择书内文件', { exact: true });
    await expect(openFile).toHaveValue(paths.one);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();

    const report = page.getByRole('region', { name: '检查结果' });
    const list = report.getByRole('region', { name: '检查条目' });
    const targets = list.locator('.issue-file');
    const markedSecond = 'OPS/Text/\\u200Ftwo.xhtml';
    const markedImage = 'Ghost/\\u200Bdir/pixel.png';
    const marked = list.getByRole('button', { name: `打开检查文件 ${markedSecond}`, exact: true });
    const plain = list.getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true });
    const query = report.getByRole('textbox', { name: '筛选检查条目' });
    await expect(report.getByRole('heading')).toHaveText('基础检查：3 个错误，0 个警告');
    await expect(targets).toHaveText([markedSecond, paths.two]);
    await expect(marked.locator('bdi')).toHaveAttribute('dir', 'ltr');
    await expect(list.locator('.issue-error strong')).toHaveText(`${markedImage}（当前不可编辑）`);
    await expect(list.getByRole('button', { name: `打开检查文件 ${markedImage}`, exact: true })).toHaveCount(0);

    for (const value of [visibilityPaths.second, markedSecond.toUpperCase()]) {
      await query.fill(value);
      await expect(targets).toHaveText([markedSecond]);
    }
    await marked.press('Enter');
    await expect(openFile).toHaveValue(visibilityPaths.second);
    const source = page.locator('.cm-content');
    await expect(source).toBeFocused();
    await expect(source).toContainText('第二章的原始文字。');

    await query.fill(paths.two);
    await expect(targets).toHaveText([paths.two]);
    await plain.click();
    await expect(openFile).toHaveValue(paths.two);
    await expect(source).toBeVisible();
    await expect(source).toContainText(plainText);
    await query.fill('missing-check-image.png');
    await expect(targets).toHaveText([markedSecond, paths.two]);
    await report.getByRole('checkbox', { name: '仅看本文件', exact: true }).check();
    await expect(targets).toHaveText([paths.two]);

    const [download] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: '下载检查报告' }).click()]);
    const text = await readFile((await download.path())!, 'utf8');
    for (const path of [visibilityPaths.second, paths.two, visibilityPaths.image]) expect(text).toContain(`[错误] ${path}\n`);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
    await expect(page.locator('.modified')).toHaveCount(0);
    if (layout === 'narrow') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`keyboard check moves focus into the report and Escape returns it (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const broken = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-check-focus');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'check-focus.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: broken })) });
    const check = page.getByRole('button', { name: '检查书籍', exact: true });
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const summary = report.getByText('基础检查：1 个错误，0 个警告', { exact: true });
    const code = page.locator('.cm-content');
    const selection = page.getByLabel('源码选区统计', { exact: true });
    const redo = page.getByRole('button', { name: '重做', exact: true });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
    if (layout === 'narrow') await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
    await code.focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.insertText(' ');
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(redo).toBeEnabled();
    await code.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    const before = await code.innerText(), beforeSelection = await selection.textContent();
    expect(beforeSelection).toContain('1 UTF-16');

    await check.focus();
    await page.keyboard.press('Enter');
    await expect(summary).toBeFocused({ timeout: 3000 });
    await expect(summary).toBeInViewport();
    await expect(check).toHaveAttribute('aria-expanded', 'true');
    await expect(check).toHaveAttribute('aria-controls', 'book-check');
    await expect(report).toHaveAttribute('id', 'book-check');
    await page.keyboard.press('Tab');
    expect(await report.evaluate(element => element.contains(document.activeElement) &&
      document.activeElement !== element.querySelector('h2'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(report).toHaveCount(0);
    await expect(check).toBeFocused();
    await expect(check).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Space');
    await expect(summary).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(check).toBeFocused();
    await check.click();
    await expect(summary).toBeVisible();
    await expect(summary).not.toBeFocused();
    await report.getByRole('button', { name: '关闭检查', exact: true }).click();
    await expect(code).toHaveText(before, { useInnerText: true });
    await expect(selection).toHaveText(beforeSelection!);
    await expect(redo).toBeEnabled();
    await redo.click();
    expect(await code.innerText()).toBe(`${before} `);
  });
}

test('check reports get keyboard focus for zero issues but not for blocked export', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('选择 EPUB 文件');
  await picker.setInputFiles({ name: 'check-focus-clean.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  const check = page.getByRole('button', { name: '检查书籍', exact: true });
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  await check.press('Space');
  await expect(report.getByText('基础检查通过（不代替 EPUBCheck）', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(check).toBeFocused();

  const broken = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-focus-export');
  await picker.setInputFiles({ name: 'check-focus-export.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: broken })) });
  const exportBook = page.getByRole('button', { name: '导出 EPUB', exact: true });
  await expect(page.locator('.cm-content')).toContainText('missing-focus-export');
  await expect(exportBook).toBeEnabled();
  await exportBook.press('Enter');
  const summary = report.getByText('基础检查：1 个错误，0 个警告', { exact: true });
  await expect(summary).toBeVisible();
  await expect(summary).not.toBeFocused();
  await expect(report).toContainText('missing-focus-export');
});

test('identical check issues share a row while downloads retain each occurrence', async ({ page }) => {
  const repeated = '<img src="missing-shared.png" alt="" />';
  const distinct = '<img src="missing-other.png" alt="" />';
  const first = chapterOne.replace('</body>', `${repeated}${distinct}${repeated}</body>`);
  const second = chapterTwo.replace('</body>', `${repeated}</body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'repeated-issues.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: first, [paths.two]: second })) });
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();

  const report = page.getByRole('region', { name: '检查结果', exact: true });
  const rows = report.locator('.issue-error');
  const totals = report.getByText('基础检查：4 个错误，0 个警告', { exact: true });
  await expect(totals).toBeVisible();
  await expect(rows).toHaveText([
    /missing-shared\.png$/, /missing-shared\.png.*出现 2 次/, /missing-other\.png$/,
  ], { timeout: 3000 });
  await rows.first().getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);

  await report.getByRole('checkbox', { name: '仅看本文件', exact: true }).check();
  await expect(rows).toHaveText([/missing-shared\.png$/]);
  await expect(totals).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: '下载检查报告' }).click()]);
  const contents = await readFile((await download.path())!, 'utf8');
  expect(contents.match(/原因：引用的资源不存在：[^\n]+/g)).toEqual([
    '原因：引用的资源不存在：missing-shared.png', '原因：引用的资源不存在：missing-shared.png',
    '原因：引用的资源不存在：missing-other.png', '原因：引用的资源不存在：missing-shared.png',
  ]);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`filters check results by path and diagnostic without filtering the download (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const first = chapterOne.replace('two.xhtml#second', 'two.xhtml#Missing-Target')
      .replace('href="../Styles/book.css"', 'href="https://example.test/style.css"');
    const second = chapterTwo.replace('one.xhtml#start', 'one.xhtml#Missing-Back');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'check-text-filter.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: first, [paths.two]: second })) });
    const check = page.getByRole('button', { name: '检查书籍', exact: true });
    await check.click();
    const report = page.getByRole('region', { name: '检查结果', exact: true });
    const input = report.getByRole('textbox', { name: '筛选检查条目', exact: true });
    const clear = report.getByRole('button', { name: '清空检查筛选', exact: true });
    const onlyCurrent = report.getByRole('checkbox', { name: '仅看本文件', exact: true });
    const onlyErrors = report.getByRole('checkbox', { name: '仅看错误', exact: true });
    const rows = report.locator('.issue-error, .issue-warning');
    await input.fill('  OPS/TEXT/ONE.XHTML  ', { timeout: 3000 });
    await expect(rows).toHaveCount(2);
    const list = report.getByRole('region', { name: '检查条目', exact: true });
    await expect(input).toBeInViewport();
    expect(await list.evaluate(element => element.clientHeight)).toBeGreaterThan(20);
    await onlyErrors.check();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('Missing-Target');

    await input.fill('missing-back');
    await expect(rows).toContainText('Missing-Back');
    await onlyCurrent.check();
    await expect(rows).toHaveCount(0);
    await expect(report.getByRole('status')).toHaveText('当前文件没有符合筛选条件的检查条目。');
    await onlyCurrent.uncheck();

    if (layout === 'desktop') {
      await input.evaluate((element: HTMLInputElement) => {
        element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, '不存在');
        element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', isComposing: true }));
        element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      });
      await expect(input).toHaveValue('不存在');
      await expect(rows).toContainText('Missing-Back');
      await input.dispatchEvent('compositionend');
      await expect(rows).toHaveCount(2);
    }

    await input.fill('no exact match');
    await expect(report.getByRole('status')).toHaveText('没有匹配的检查条目。');
    await expect(report.getByText('基础检查：2 个错误，1 个警告', { exact: true })).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: '下载检查报告' }).click()]);
    const text = await readFile((await download.path())!, 'utf8');
    for (const reason of ['Missing-Target', 'Missing-Back', '外部样式']) expect(text).toContain(reason);
    await clear.click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(rows).toHaveCount(2);
    await input.fill('missing-target');
    await check.click();
    await expect(input).toHaveValue('');
    await expect(rows).toHaveCount(3);
    if (layout === 'narrow') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
