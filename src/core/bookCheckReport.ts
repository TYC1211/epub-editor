import type { BookIssue } from './project';

export function formatBookCheckReport(filename: string, issues: readonly BookIssue[]): string {
  const errors = issues.filter(issue => issue.level === 'error').length;
  const warnings = issues.filter(issue => issue.level === 'warning').length;
  const heading = `EPUB 基础检查报告\n文件：${filename}\n错误：${errors} 个，警告：${warnings} 个\n基础检查不代替 EPUBCheck。\n\n`;
  const details = issues.length ? issues.map((issue, index) =>
    `${index + 1}. [${issue.level === 'error' ? '错误' : '警告'}] ${issue.path}\n原因：${issue.message}`
  ).join('\n\n') : '未发现错误或警告。';
  return `${heading}${details}\n`;
}
