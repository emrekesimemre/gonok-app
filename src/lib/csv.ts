export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function toCsv(rows: unknown[][]): string {
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
