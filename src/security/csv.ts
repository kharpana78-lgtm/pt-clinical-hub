/**
 * CSV export for the library (Anki/quiz export, reference tables).
 *
 * Spreadsheet formula injection: a cell starting with = + - @ (or tab/CR) is executed by
 * Excel/Sheets/LibreOffice on open. Prefixing with a single quote keeps the visible value
 * and stops evaluation. Every cell is also quoted and internal quotes doubled.
 */
const RISKY_PREFIX = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (RISKY_PREFIX.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: Array<Array<unknown>>): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
