import type { BookIssue } from './project';

export function formatBookCheckReport(filename: string, issues: readonly BookIssue[], locale: 'zh-CN' | 'en' = 'zh-CN',
  diagnostic: (message: string) => string = message => message): string {
  const errors = issues.filter(issue => issue.level === 'error').length;
  const warnings = issues.filter(issue => issue.level === 'warning').length;
  if (locale === 'en') {
    const heading = `EPUB basic check report\nFile: ${filename}\nErrors: ${errors}, warnings: ${warnings}\nThis basic check does not replace EPUBCheck.\n\n`;
    const details = issues.length ? issues.map((issue, index) =>
      `${index + 1}. [${issue.level === 'error' ? 'Error' : 'Warning'}] ${issue.path}\nReason: ${diagnostic(issue.message)}`,
    ).join('\n\n') : 'No errors or warnings found.';
    return `${heading}${details}\n`;
  }
  const heading = `EPUB 基础检查报告\n文件：${filename}\n错误：${errors} 个，警告：${warnings} 个\n基础检查不代替 EPUBCheck。\n\n`;
  const details = issues.length ? issues.map((issue, index) =>
    `${index + 1}. [${issue.level === 'error' ? '错误' : '警告'}] ${issue.path}\n原因：${issue.message}`
  ).join('\n\n') : '未发现错误或警告。';
  return `${heading}${details}\n`;
}
