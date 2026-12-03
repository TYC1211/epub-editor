import { expect, it } from 'vitest';
import { formatBookCheckReport } from '../src/core/bookCheckReport';

it('formats every generated issue in original order with counts, paths and reasons', () => {
  const issues = Object.freeze([
    Object.freeze({ level: 'warning' as const, path: 'OPS/Text/一.xhtml', message: '外部样式保留原链接。' }),
    Object.freeze({ level: 'error' as const, path: 'OPS/Styles/book.css', message: '资源不存在：../Images/封面😀.png' }),
    Object.freeze({ level: 'error' as const, path: 'OPS/Text/二.xhtml', message: '目标 id 不存在：第二章' }),
  ]);
  expect(formatBookCheckReport('原书😀.EPUB', issues)).toBe([
    'EPUB 基础检查报告',
    '文件：原书😀.EPUB',
    '错误：2 个，警告：1 个',
    '基础检查不代替 EPUBCheck。',
    '',
    '1. [警告] OPS/Text/一.xhtml',
    '原因：外部样式保留原链接。',
    '',
    '2. [错误] OPS/Styles/book.css',
    '原因：资源不存在：../Images/封面😀.png',
    '',
    '3. [错误] OPS/Text/二.xhtml',
    '原因：目标 id 不存在：第二章',
    '',
  ].join('\n'));
});

it('formats a completed zero-issue report with both counts and a concise result', () => {
  expect(formatBookCheckReport('clean.epub', [])).toBe([
    'EPUB 基础检查报告',
    '文件：clean.epub',
    '错误：0 个，警告：0 个',
    '基础检查不代替 EPUBCheck。',
    '',
    '未发现错误或警告。',
    '',
  ].join('\n'));
});

it('preserves readable Unicode and multiline diagnostic details as plain text', () => {
  const report = formatBookCheckReport('甲 & 乙.epub', [
    { level: 'warning', path: 'OPS/Text/章 & 节.xhtml', message: '<tag> 第一行\n第二行😀' },
  ]);
  expect(report).toContain('文件：甲 & 乙.epub\n');
  expect(report).toContain('1. [警告] OPS/Text/章 & 节.xhtml\n原因：<tag> 第一行\n第二行😀\n');
  expect(new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(report))).toBe(report);
});
