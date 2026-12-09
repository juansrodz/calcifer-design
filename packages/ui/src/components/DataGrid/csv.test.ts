import { describe, expect, it } from 'vitest';
import { createDataGridColumnHelper } from './columns';
import { dataGridCsv } from './csv';

interface CellRow {
  comma: string;
  quote: string;
  lines: string;
  formula: string;
  plus: string;
  minus: string;
  at: string;
  tab: string;
  empty: string;
}

const columnHelper = createDataGridColumnHelper<CellRow>();

const cellColumns = columnHelper.columns([
  columnHelper.accessor('comma', { header: 'Comma' }),
  columnHelper.accessor('quote', { header: 'Quote' }),
  columnHelper.accessor('lines', { header: 'Lines' }),
  columnHelper.accessor('formula', { header: 'Formula' }),
  columnHelper.accessor('plus', { header: 'Plus' }),
  columnHelper.accessor('minus', { header: 'Minus' }),
  columnHelper.accessor('at', { header: 'At' }),
  columnHelper.accessor('tab', { header: 'Tab' }),
  columnHelper.accessor('empty', { header: 'Empty' }),
]);

const awkwardRow: CellRow = {
  comma: 'a,b',
  quote: 'say "hi"',
  lines: 'two\nlines',
  formula: '=SUM(A1)',
  plus: '+1',
  minus: '-1',
  at: '@x',
  tab: '\tx',
  empty: '',
};

const byteOrderMark = '\uFEFF';
const cellHeader = 'Comma,Quote,Lines,Formula,Plus,Minus,At,Tab,Empty';

describe('dataGridCsv', () => {
  it('quotes what needs it, defuses formulas and leaves an empty value empty', () => {
    expect(dataGridCsv([awkwardRow], cellColumns)).toBe(
      byteOrderMark +
        cellHeader +
        '\r\n' +
        '"a,b","say ""hi""","two\nlines",\'=SUM(A1),\'+1,\'-1,\'@x,\'\tx,' +
        '\r\n',
    );
  });

  it('defuses a leading carriage return and then quotes the cell', () => {
    const text = dataGridCsv([{ ...awkwardRow, comma: '\rx', quote: 'plain' }], cellColumns);
    expect(text).toContain('\r\n"\'\rx",plain,');
  });

  it('defuses a formula that has spaces before it, whatever kind of space', () => {
    const columns = columnHelper.columns([columnHelper.accessor('comma', { header: 'Cell' })]);
    const cellOf = (value: string) => dataGridCsv([{ ...awkwardRow, comma: value }], columns);
    const line = (value: string) => byteOrderMark + 'Cell\r\n' + value + '\r\n';
    expect(cellOf('  =1+1')).toBe(line("'  =1+1"));
    expect(cellOf(' =1')).toBe(line("' =1"));
    expect(cellOf('\u00A0-1')).toBe(line("'\u00A0-1"));
    expect(cellOf('\u3000@x')).toBe(line("'\u3000@x"));
    expect(cellOf('\uFEFF+1')).toBe(line("'\uFEFF+1"));
    expect(cellOf(' plain')).toBe(line(' plain'));
    expect(cellOf('a =1')).toBe(line('a =1'));
  });

  it('writes numbers and booleans as text and a value with no text as an empty field', () => {
    interface MixedRow {
      count: number;
      active: boolean;
      owner: string | null;
      tags: string[];
    }
    const mixedHelper = createDataGridColumnHelper<MixedRow>();
    const columns = mixedHelper.columns([
      mixedHelper.accessor('count', { header: 'Count' }),
      mixedHelper.accessor('active', { header: 'Active' }),
      mixedHelper.accessor('owner', { header: 'Owner' }),
      mixedHelper.accessor('tags', { header: 'Tags' }),
    ]);
    const text = dataGridCsv([{ count: 0, active: false, owner: null, tags: ['a'] }], columns);
    expect(text).toBe(byteOrderMark + 'Count,Active,Owner,Tags\r\n0,false,,\r\n');
  });

  it('uses the column text value over the accessor, and a column name for the header', () => {
    interface CostRow {
      cost: number;
    }
    const costHelper = createDataGridColumnHelper<CostRow>();
    const columns = costHelper.columns([
      costHelper.accessor('cost', {
        id: 'unitCost',
        header: () => 'Unit cost',
        textValue: (row) => row.cost.toFixed(2),
      }),
    ]);
    expect(dataGridCsv([{ cost: 4.5 }, { cost: 12 }], columns)).toBe(
      byteOrderMark + 'unitCost\r\n4.50\r\n12.00\r\n',
    );
  });

  it('quotes a header that needs it, and defuses one that starts like a formula', () => {
    const columns = columnHelper.columns([
      columnHelper.accessor('comma', { header: 'Name, first' }),
      columnHelper.accessor('quote', { header: '=Total' }),
    ]);
    expect(dataGridCsv([], columns)).toBe(byteOrderMark + '"Name, first",\'=Total\r\n');
  });

  it('leaves out a display column that has no text, and keeps one that has', () => {
    const columns = columnHelper.columns([
      columnHelper.accessor('comma', { header: 'Comma' }),
      columnHelper.display({ id: 'actions', header: 'Actions', cell: () => 'Open' }),
      columnHelper.display({
        id: 'summary',
        header: 'Summary',
        textValue: (row) => `${row.comma}!`,
      }),
    ]);
    expect(dataGridCsv([awkwardRow], columns)).toBe(
      byteOrderMark + 'Comma,Summary\r\n"a,b","a,b!"\r\n',
    );
  });

  it('writes one line per row, in the order given', () => {
    const rows = [
      { ...awkwardRow, comma: 'first' },
      { ...awkwardRow, comma: 'second' },
    ];
    const columns = columnHelper.columns([columnHelper.accessor('comma', { header: 'Comma' })]);
    expect(dataGridCsv(rows, columns)).toBe(byteOrderMark + 'Comma\r\nfirst\r\nsecond\r\n');
  });

  it('is just the byte order mark with no column that has text', () => {
    const columns = columnHelper.columns([
      columnHelper.display({ id: 'actions', header: 'Actions', cell: () => 'Open' }),
    ]);
    expect(dataGridCsv([awkwardRow], columns)).toBe(byteOrderMark);
  });
});
