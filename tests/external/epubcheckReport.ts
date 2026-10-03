export interface CheckReport {
  checker: { nFatal: number; nError: number; nWarning: number; checkerVersion: string };
  messages: Array<{ ID: string; severity: string; message: string; additionalLocations?: number;
    locations: Array<{ path: string; line: number; column: number }> }>;
}

export function diagnostics(report: CheckReport) {
  return report.messages.map(message => {
    if (message.additionalLocations) throw new Error('EPUBCheck 诊断位置被截断，不能声称完整诊断相同。');
    return { id: message.ID, severity: message.severity, message: message.message, additionalLocations: 0,
      locations: message.locations.map(({ path, line, column }) => ({ path, line, column })) };
  });
}
