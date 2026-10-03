import { chapterOne, chapterTwo, createFixture, paths } from './book';

// Fixed contracts, not imports from the implementation under test.
export const cssLoadLimit = 64;
export const cssCharacterLimit = 4_000_000;
export const cssFileLimit = 1_000_000;
export const cssImportRule = '@import "parts/type.css";';
export const accentCss = '.accent { color: rgb(45, 110, 70); }';
export const cssText = '样式边界原文。';
export const extraStyle = '<style id="extra-load" type="text/css">.extra { color: rgb(20, 40, 180); }</style>';
export const cssPayloadPrefix = 'body { --synthetic-budget: "';
export const cssPayloadSuffix = '"; } ' + accentCss;
export type CssLimitKind = 'loads' | 'characters' | 'shared';

/** A real quoted custom-property value and a visible color rule, not comment padding. */
export function sizedCss(length: number): string {
  const size = length - cssPayloadPrefix.length - cssPayloadSuffix.length;
  if (!Number.isSafeInteger(size) || size < 1) throw new Error('合成 CSS 长度无效。');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', payload = new Uint8Array(size);
  let seed = 0x1211;
  for (let i = 0; i < size; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    payload[i] = alphabet.charCodeAt((seed >>> 16) % alphabet.length);
  }
  return cssPayloadPrefix + new TextDecoder().decode(payload) + cssPayloadSuffix;
}

export async function createCssLimitFixture(kind: CssLimitKind, overflow = false) {
  const chapter = chapterOne.replace('<p class="accent">第一章的原始文字。</p>', `<p id="css-edit" class="accent">${cssText}</p>`);
  const boundaryCss = kind === 'loads' ? cssImportRule.repeat(cssLoadLimit - 1) : kind === 'characters' ? cssImportRule.repeat(4) : accentCss;
  const importedCss = kind === 'characters' ? sizedCss((cssCharacterLimit - boundaryCss.length) / 4) : accentCss;
  const rootCss = boundaryCss + (overflow && kind !== 'shared' ? kind === 'loads' ? cssImportRule : ' ' : '');
  const link = '<link rel="stylesheet" href="../Styles/book.css" />';
  const embedded = Array.from({ length: 32 }, (_, i) => `<style type="text/css">.embedded-${i} { --fixture-index: ${i}; }</style>`).join('\n');
  const source = kind === 'shared' ? chapter.replace(link, link.repeat(32) + '\n' + embedded + (overflow ? extraStyle : '')) : chapter;
  // A deliberately unstyled second chapter remains usable even when the book CSS exceeds preview budgets.
  const safeChapter = chapterTwo.replace(link, '');
  const bytes = await createFixture({ [paths.one]: source, [paths.two]: safeChapter, [paths.css]: rootCss, [paths.importedCss]: importedCss });
  return { kind, bytes, source, rootCss, boundaryCss, importedCss, safeChapter };
}
