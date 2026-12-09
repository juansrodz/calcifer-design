import type { RowData } from '@tanstack/react-table';
import { textValueOf, type DataGridColumnDef } from './columns';
import { columnNameOf } from './query';

const byteOrderMark = '\uFEFF';
const lineEnd = '\r\n';
/** How long the file's URL lives after the click that starts its download. */
const revokeDelayMs = 1000;
// A spreadsheet reads a cell as a formula when one of these starts it, with or without spaces
// before it; a tab or a carriage return is guarded where it stands.
const formulaStart = /^(?:[\s\p{Zs}\uFEFF]*[=+\-@]|[\t\r])/u;
const needsQuotes = /[",\r\n]/;

/** A column with an accessor or a `textValue` has text; a display column without either has none. */
export function columnHasText<Row extends RowData>(
  column: DataGridColumnDef<Row, unknown>,
): boolean {
  if (column.textValue) return true;
  if ('accessorFn' in column && typeof column.accessorFn === 'function') return true;
  return 'accessorKey' in column && typeof column.accessorKey === 'string';
}

function csvCell(text: string): string {
  const safe = formulaStart.test(text) ? `'${text}` : text;
  return needsQuotes.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * The rows as CSV text: a header of the column names, then a line per row of each column's text
 * (empty for no text). Columns that have no text are left out. The file starts with a byte order
 * mark, lines end with CRLF, and a cell a spreadsheet would run as a formula gets a leading quote.
 */
export function dataGridCsv<Row extends RowData>(
  rows: readonly Row[],
  columns: readonly DataGridColumnDef<Row, unknown>[],
): string {
  const exportedColumns = columns.filter(columnHasText);
  if (exportedColumns.length === 0) return byteOrderMark;
  const header = exportedColumns.map((column) => csvCell(columnNameOf(column))).join(',');
  const lines = rows.map((row) =>
    exportedColumns.map((column) => csvCell(textValueOf(column, row) ?? '')).join(','),
  );
  return byteOrderMark + [header, ...lines].join(lineEnd) + lineEnd;
}

/** Saves the text as a file through a temporary link, as the browser's own download. */
export function downloadCsv(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers start the download after the click returns, and need the URL until then.
  setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
}
