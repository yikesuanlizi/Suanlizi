// 表格输出：按显示宽度对齐（CJK 占两列），供 bench 与 threads 共用。

/** 计算字符串显示宽度：CJK/全角字符按 2 列计。 */
export function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    width += isWide(code) ? 2 : 1;
  }
  return width;
}

function isWide(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
}

/** 计算每列宽度。 */
export function columnWidths(rows: string[][]): number[] {
  const width = rows[0]?.length ?? 0;
  return Array.from({ length: width }, (_, column) =>
    Math.max(...rows.map((row) => displayWidth(row[column] ?? ''))),
  );
}

/** 按给定列宽输出一行。 */
export function renderRow(cells: string[], widths: number[]): string {
  return cells.map((cell, column) => cell + ' '.repeat(Math.max(0, widths[column] - displayWidth(cell)))).join('  ').trimEnd();
}

/** 打印表头 + 数据行（不含分隔线）。 */
export function printTable(headers: string[], rows: string[][]): void {
  if (rows.length === 0) {
    console.log('（无内容）');
    return;
  }
  const widths = columnWidths([headers, ...rows]);
  console.log(renderRow(headers, widths));
  console.log(widths.map((width) => '-'.repeat(width)).join('  '));
  for (const row of rows) console.log(renderRow(row, widths));
}