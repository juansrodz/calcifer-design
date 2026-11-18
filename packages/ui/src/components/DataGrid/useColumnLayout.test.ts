import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDataGridColumnHelper, type DataGridColumnDef } from './columns';
import { columnIdOf } from './query';
import type { DataGridColumnLayout } from './types';
import { useColumnLayout } from './useColumnLayout';

interface PartRow {
  alpha: string;
  bravo: string;
  charlie: string;
  delta: string;
  locked: string;
  pinned: string;
}

const columnHelper = createDataGridColumnHelper<PartRow>();

const columns = columnHelper.columns([
  columnHelper.accessor('alpha', { header: 'Alpha' }),
  columnHelper.accessor('bravo', { header: 'Bravo' }),
  columnHelper.accessor('charlie', { header: 'Charlie' }),
  columnHelper.accessor('delta', { header: 'Delta', minSize: 80, maxSize: 200 }),
  columnHelper.accessor('locked', { header: 'Locked', enableHiding: false }),
  columnHelper.accessor('pinned', { header: 'Pinned', pin: 'start' }),
]);

interface HookProps {
  handler: (layout: DataGridColumnLayout) => void;
  currentColumns: DataGridColumnDef<PartRow>[];
}

function renderLayout(
  initialColumnLayout?: Partial<DataGridColumnLayout>,
  onColumnLayoutChange?: (layout: DataGridColumnLayout) => void,
) {
  return renderHook(() => useColumnLayout({ columns, initialColumnLayout, onColumnLayoutChange }));
}

describe('useColumnLayout', () => {
  it('starts from the normalised initial layout and reports nothing', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout(
      { order: ['delta', 'ghost', 'pinned'], hidden: ['bravo', 'locked'], widths: { alpha: 20 } },
      onColumnLayoutChange,
    );
    expect(result.current.layout).toEqual({
      order: ['delta', 'alpha', 'bravo', 'charlie', 'locked'],
      hidden: ['bravo'],
      widths: { alpha: 60 },
    });
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('feeds TanStack the order, visibility, pinning derived from the definitions and widths', () => {
    const { result } = renderLayout({ hidden: ['bravo'], widths: { alpha: 120 } });
    expect(result.current.tableState).toEqual({
      columnOrder: ['alpha', 'bravo', 'charlie', 'delta', 'locked'],
      columnVisibility: { bravo: false },
      columnPinning: { start: ['pinned'], end: [] },
      columnSizing: { alpha: 120 },
    });
  });

  it('keeps the table state the same objects while the layout holds', () => {
    const { result, rerender } = renderLayout({ hidden: ['bravo'] });
    const firstState = result.current.tableState;
    rerender();
    expect(result.current.tableState).toBe(firstState);
  });

  it('moves a column to the place of the one it is over, hidden ids keeping their slots', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout(
      { order: ['alpha', 'bravo', 'charlie', 'delta', 'locked'], hidden: ['charlie'] },
      onColumnLayoutChange,
    );
    act(() => result.current.moveColumn('bravo', 'delta'));
    expect(result.current.layout.order).toEqual(['alpha', 'charlie', 'delta', 'bravo', 'locked']);
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith({
      order: ['alpha', 'charlie', 'delta', 'bravo', 'locked'],
      hidden: ['charlie'],
      widths: {},
    });
  });

  it('ignores a move over the column itself or involving a pinned column', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout(undefined, onColumnLayoutChange);
    act(() => result.current.moveColumn('alpha', 'alpha'));
    act(() => result.current.moveColumn('alpha', 'pinned'));
    act(() => result.current.moveColumn('pinned', 'alpha'));
    expect(result.current.layout.order).toEqual(['alpha', 'bravo', 'charlie', 'delta', 'locked']);
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('hides and shows columns, skipping the unhideable, and reports each change', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout(undefined, onColumnLayoutChange);
    act(() => result.current.setHidden(['alpha', 'locked', 'delta'], true));
    expect(result.current.layout.hidden).toEqual(['alpha', 'delta']);
    expect(result.current.tableState.columnVisibility).toEqual({ alpha: false, delta: false });
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hidden: ['alpha', 'delta'] }),
    );
    act(() => result.current.setHidden(['alpha'], false));
    expect(result.current.layout.hidden).toEqual(['delta']);
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(2);
    // Showing a column that is shown changes nothing, so nothing is reported.
    act(() => result.current.setHidden(['alpha', 'bravo'], false));
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(2);
  });

  it("sets a width clamped to the column's bounds, and null removes it", () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout(undefined, onColumnLayoutChange);
    act(() => result.current.setWidth('delta', 500));
    expect(result.current.layout.widths).toEqual({ delta: 200 });
    expect(result.current.tableState.columnSizing).toEqual({ delta: 200 });
    act(() => result.current.setWidth('delta', 100));
    expect(result.current.layout.widths).toEqual({ delta: 100 });
    act(() => result.current.setWidth('delta', null));
    expect(result.current.layout.widths).toEqual({});
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(3);
  });

  it('holds a width set with report false, then reports the finished change once', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout({ widths: { alpha: 100 } }, onColumnLayoutChange);
    act(() => result.current.setWidth('alpha', 120, { report: false }));
    act(() => result.current.setWidth('alpha', 140, { report: false }));
    expect(result.current.layout.widths).toEqual({ alpha: 140 });
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    // The end of the drag: the layout already holds the width, and it has not been reported.
    act(() => result.current.setWidth('alpha', 140));
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { alpha: 140 } }),
    );
  });

  it('reports nothing for a drag that ends where it began', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout({ widths: { alpha: 100 } }, onColumnLayoutChange);
    act(() => result.current.setWidth('alpha', 130, { report: false }));
    act(() => result.current.setWidth('alpha', 100));
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('builds a second change in one event on the first', () => {
    const onColumnLayoutChange = vi.fn();
    const { result } = renderLayout(undefined, onColumnLayoutChange);
    act(() => {
      result.current.setHidden(['alpha'], true);
      result.current.setHidden(['bravo'], true);
      result.current.setWidth('delta', 120);
    });
    expect(result.current.layout).toEqual({
      order: ['alpha', 'bravo', 'charlie', 'delta', 'locked'],
      hidden: ['alpha', 'bravo'],
      widths: { delta: 120 },
    });
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(3);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(result.current.layout);
  });

  it('reports to the newest handler and holds to the newest columns from a setter bound once', () => {
    const firstHandler = vi.fn();
    const secondHandler = vi.fn();
    const narrowerColumns: DataGridColumnDef<PartRow>[] = columns.map((column) =>
      columnIdOf(column) === 'alpha' ? { ...column, maxSize: 90 } : column,
    );
    const initialProps: HookProps = { handler: firstHandler, currentColumns: columns };
    const { result, rerender } = renderHook(
      (props: HookProps) =>
        useColumnLayout({ columns: props.currentColumns, onColumnLayoutChange: props.handler }),
      { initialProps },
    );
    // A setter taken at the first render, as a drag handler bound once keeps it.
    const { setWidth } = result.current;
    rerender({ handler: secondHandler, currentColumns: narrowerColumns });

    act(() => setWidth('alpha', 500));
    expect(firstHandler).not.toHaveBeenCalled();
    expect(secondHandler).toHaveBeenCalledTimes(1);
    expect(secondHandler).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { alpha: 90 } }),
    );
    expect(result.current.layout.widths).toEqual({ alpha: 90 });
  });
});
