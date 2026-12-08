import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { isRightToLeft } from './direction';

export interface GridCellPosition {
  /**
   * 0 is the header row and 1 the filter strip while it shows; body entry `n` is row
   * `n + headRowCount`.
   */
  rowIndex: number;
  /** Counts every rendered column. */
  columnIndex: number;
}

export type GridCellKeyHandler = (
  rowIndex: number,
  columnIndex: number,
  event: KeyboardEvent<HTMLElement>,
) => void;

export interface UseGridKeyboardOptions {
  /** The rows focus can reach, the head rows included. */
  rowCount: number;
  /**
   * The rows before the first body entry: 1 (the header), or 2 while the filter strip shows. Body
   * entry `n` is keyboard row `n + headRowCount`. When it changes, a held position in the body moves
   * with its row.
   */
  headRowCount: number;
  columnCount: number;
  /** How many rows Page Up and Page Down move; called from key handlers only. */
  getPageSize: () => number;
  /**
   * Enter or Space on a focused cell. Calling `event.preventDefault()` claims the key; an Enter left
   * unclaimed moves focus into the cell's controls, if it has any. Space is claimed afterwards
   * either way, so that it never scrolls the body.
   */
  onActivate: GridCellKeyHandler;
  /** The context menu key or Shift+F10 on a focused cell. */
  onContextMenu: GridCellKeyHandler;
  /** Scrolls a body entry (`rowIndex - headRowCount`) into view, so that it renders. */
  scrollToEntry: (entryIndex: number) => void;
}

export interface GridCellProps {
  tabIndex: number;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: (event: FocusEvent<HTMLElement>) => void;
  'data-focused': '' | undefined;
}

/** The props of the cell at a position; a cell spanning several columns gives its `columnSpan`. */
export type GetCellProps = (
  rowIndex: number,
  columnIndex: number,
  columnSpan?: number,
) => GridCellProps;

/**
 * The controls inside a cell that take focus. They are out of the tab order until the user enters
 * their cell.
 */
const focusableControlSelector = 'button, a[href], input, select, textarea, [tabindex]';

/**
 * What counts as a control inside a cell: a click on one is not a click on its row. An element
 * that is a button by its role alone, with no tabindex, takes no focus, and the grid gives it no
 * tab stop: a combobox's visually hidden dismiss button is for a screen reader's cursor only.
 */
export const cellControlSelector = `${focusableControlSelector}, [role="button"]`;

/** The cells focus moves between: the head rows' cells and the cells of rendered entries. */
const navigableCellSelector = 'thead th, thead td, tbody tr[data-index] > td';

/** A control hidden from assistive technology, such as a checkbox's mirror input, is no tab stop. */
function isHiddenControl(control: HTMLElement): boolean {
  return control.closest('[aria-hidden="true"]') !== null;
}

/**
 * Whether an element is one of this grid's navigable cells. A detail panel can hold a table or a
 * grid of its own, whose cells match the same selector but are not this grid's.
 */
function isNavigableCell(grid: HTMLElement, element: Element | null): element is HTMLElement {
  return element?.matches(navigableCellSelector) === true && element.closest('table') === grid;
}

/** The cell of this grid an element sits in, passing over the cells of any table nested in it. */
function ownCellOf(grid: HTMLElement, element: Element): HTMLElement | null {
  let cell = element.closest<HTMLElement>('td, th');
  while (cell !== null && cell.closest('table') !== grid) {
    cell = cell.parentElement?.closest<HTMLElement>('td, th') ?? null;
  }
  return cell;
}

/** A disabled, hidden or inert control takes no focus, so entering a cell passes over it. */
function isUnfocusableControl(control: HTMLElement): boolean {
  return (
    isHiddenControl(control) ||
    control.matches(':disabled') ||
    control.closest('[hidden], [inert]') !== null
  );
}

/**
 * The controls of a cell that entering it can land on. A grid nested in the cell manages its own,
 * so of those only its current tab stop counts, which is where entering the cell lands in it.
 */
function controlsOf(grid: HTMLElement, cell: HTMLElement): HTMLElement[] {
  return [...cell.querySelectorAll<HTMLElement>(focusableControlSelector)].filter((control) =>
    control.closest('[role="grid"]') === grid
      ? !isUnfocusableControl(control)
      : control.tabIndex === 0,
  );
}

/**
 * React bubbles events along the component tree, so a popup a cell control portals elsewhere in
 * the page still reaches the cell's handlers. Only events from the cell's own DOM count.
 */
function isFromCell(event: { currentTarget: HTMLElement; target: EventTarget }): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target);
}

/**
 * `aria-rowindex` and `aria-colindex` count from 1; positions count from 0. A cell spanning
 * several columns, such as a detail panel's, is the cell at each of them. Only the grid's own rows
 * are searched, never those of a table nested in a panel.
 */
function cellAt(grid: HTMLTableElement, position: GridCellPosition): HTMLElement | null {
  const ariaRowIndex = String(position.rowIndex + 1);
  const row = [...grid.rows].find(
    (candidate) => candidate.getAttribute('aria-rowindex') === ariaRowIndex,
  );
  if (row === undefined) return null;
  const column = position.columnIndex + 1;
  for (const cell of row.cells) {
    const firstColumn = Number(cell.getAttribute('aria-colindex'));
    if (column >= firstColumn && column < firstColumn + cell.colSpan) return cell;
  }
  return null;
}

/** Whether a cell starting at `start` and `columnSpan` columns wide covers `target`. */
function covers(start: GridCellPosition, columnSpan: number, target: GridCellPosition): boolean {
  return (
    target.rowIndex === start.rowIndex &&
    target.columnIndex >= start.columnIndex &&
    target.columnIndex < start.columnIndex + columnSpan
  );
}

function isSamePosition(first: GridCellPosition, second: GridCellPosition): boolean {
  return first.rowIndex === second.rowIndex && first.columnIndex === second.columnIndex;
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(Math.max(value, lowest), Math.max(highest, lowest));
}

/**
 * Takes every control in the grid out of the tab order, except those of the cell the user has
 * entered, so that the grid keeps one tab stop.
 */
function syncControlTabIndexes(grid: HTMLElement, enteredCell: HTMLElement | null) {
  for (const control of grid.querySelectorAll<HTMLElement>(focusableControlSelector)) {
    // A grid nested in a panel keeps its own tab stops.
    if (control.closest('[role="grid"]') !== grid) continue;
    const cell = ownCellOf(grid, control);
    if (cell === null || cell === control || !isNavigableCell(grid, cell)) continue;
    if (isHiddenControl(control)) {
      control.tabIndex = -1;
      continue;
    }
    control.tabIndex = cell === enteredCell ? 0 : -1;
  }
}

/**
 * Roving focus for a grid, per the WAI-ARIA data grid pattern: one cell is the tab stop, the arrow
 * keys, Home, End and the page keys move it, and Enter or F2 moves into a cell's controls, from
 * which Escape returns. The focused position is clamped to the grid's bounds on every render, so
 * rows or columns going away leave focus at the same position.
 */
export function useGridKeyboard({
  rowCount,
  headRowCount,
  columnCount,
  getPageSize,
  onActivate,
  onContextMenu,
  scrollToEntry,
}: UseGridKeyboardOptions): {
  focusedCell: GridCellPosition;
  getCellProps: GetCellProps;
  /**
   * Holds the cell a focused element is in, entered when the element is one of its controls: for
   * focus whose cell moved to another position under it, such as a column's grip once the column
   * is dropped elsewhere. Moving a cell fires no focus event to say where the focus is now. For
   * the head rows only, whose `aria-rowindex` is their keyboard row plus one; an element in a body
   * row is ignored.
   */
  holdCellOf: (focused: HTMLElement) => void;
  gridRef: RefObject<HTMLTableElement | null>;
} {
  const gridRef = useRef<HTMLTableElement>(null);
  const [heldCell, setHeldCell] = useState<GridCellPosition>({ rowIndex: 0, columnIndex: 0 });
  // The head row count the held position is counted in. State, not a ref: it is read in render.
  const [heldHeadRowCount, setHeldHeadRowCount] = useState(headRowCount);
  // True while focus is on one of the focused cell's controls rather than on the cell.
  const [inside, setInside] = useState(false);
  // React fires no blur for an element it removes, so this still says focus was in the grid when
  // the focused row goes away, while `activeElement` says it no longer is.
  const hasFocusRef = useRef(false);
  const pendingFocusRef = useRef(false);

  const lastRow = rowCount - 1;
  const lastColumn = columnCount - 1;
  const clampToGrid = (position: GridCellPosition): GridCellPosition => ({
    rowIndex: clamp(position.rowIndex, 0, lastRow),
    columnIndex: clamp(position.columnIndex, 0, lastColumn),
  });
  let shiftedCell = heldCell;
  if (headRowCount !== heldHeadRowCount) {
    // The filter strip opened or closed, moving every body row: a held body row moves with its
    // row. A held strip cell, when the strip closes, stays at row 1, the first body row now.
    if (heldCell.rowIndex >= heldHeadRowCount) {
      shiftedCell = { ...heldCell, rowIndex: heldCell.rowIndex + headRowCount - heldHeadRowCount };
    }
    setHeldHeadRowCount(headRowCount);
  }
  const focusedCell = clampToGrid(shiftedCell);
  if (!isSamePosition(focusedCell, heldCell)) {
    // Kept clamped, not just shown clamped: rows that grow back must not pull focus to the
    // position they once shrank away from.
    setHeldCell(focusedCell);
  }
  const enteredCell = inside ? focusedCell : null;

  // Every commit: the cell to focus may render a commit after the move that asked for it, a
  // removed row takes focus with it, and a reordered row carries focus to another position.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (grid === null) return;
    const cell = cellAt(grid, focusedCell);
    const active = document.activeElement;
    const focusAstray =
      hasFocusRef.current &&
      active !== cell &&
      (!grid.contains(active) || isNavigableCell(grid, active));
    if (!pendingFocusRef.current && !focusAstray) return;
    if (cell !== null) {
      pendingFocusRef.current = false;
      cell.focus();
    }
  });

  const enteredRow = enteredCell?.rowIndex;
  const enteredColumn = enteredCell?.columnIndex;
  // Before paint, so the controls a cell renders are never briefly in the tab order.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (grid === null) return;
    const findEnteredCell = () =>
      enteredRow === undefined || enteredColumn === undefined
        ? null
        : cellAt(grid, { rowIndex: enteredRow, columnIndex: enteredColumn });
    syncControlTabIndexes(grid, findEnteredCell());
    // Cells render their own content, which can add controls without the grid rendering.
    const observer = new MutationObserver(() => syncControlTabIndexes(grid, findEnteredCell()));
    observer.observe(grid, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [enteredRow, enteredColumn]);

  const moveTo = (target: GridCellPosition) => {
    const next = clampToGrid(target);
    if (isSamePosition(next, focusedCell)) return;
    if (next.rowIndex >= headRowCount) {
      scrollToEntry(next.rowIndex - headRowCount);
    } else if (focusedCell.rowIndex >= headRowCount) {
      // The head rows stay in place while the body scrolls, so arriving at one from a body row
      // brings the first entry into view; a move within the head rows leaves the body where it is.
      scrollToEntry(0);
    }
    pendingFocusRef.current = true;
    setHeldCell(next);
  };

  /**
   * Focuses the first control that takes focus. The cell's focus handler then marks it entered,
   * and the sync step puts its controls in the tab order; one that refuses focus leaves the cell
   * as it was.
   */
  const enter = (controls: HTMLElement[]) => {
    for (const control of controls) {
      control.focus();
      if (document.activeElement === control) return;
    }
  };

  const handleKeyDown = (
    position: GridCellPosition,
    columnSpan: number,
    event: KeyboardEvent<HTMLElement>,
  ) => {
    const cell = event.currentTarget;
    if (!isFromCell(event)) return;
    if (event.target !== cell) {
      // Inside a cell every key belongs to its controls, except the one that leaves.
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setInside(false);
        cell.focus();
      }
      return;
    }

    const { key, ctrlKey, shiftKey, altKey, metaKey } = event;
    const { rowIndex } = position;

    if (key === 'ContextMenu' || (key === 'F10' && shiftKey)) {
      onContextMenu(rowIndex, position.columnIndex, event);
      return;
    }
    if (key === 'Enter' || key === ' ') {
      onActivate(rowIndex, position.columnIndex, event);
      if (key === ' ') {
        // A cell does nothing with an unclaimed Space either, but it must not scroll the body.
        event.preventDefault();
        return;
      }
      if (event.defaultPrevented) return;
    }
    if (key === 'Enter' || key === 'F2') {
      const grid = gridRef.current;
      const controls = grid === null ? [] : controlsOf(grid, cell);
      if (controls.length > 0) {
        event.preventDefault();
        enter(controls);
      }
      return;
    }

    // Modified keys are left to the page (Alt+Left goes back), except Ctrl+Home and Ctrl+End.
    if (altKey || metaKey || shiftKey || (ctrlKey && key !== 'Home' && key !== 'End')) return;
    const inRightToLeft = isRightToLeft(cell);
    // Up and down keep the column focus came in on, which a spanning cell covers but does not start.
    const columnIndex = covers(position, columnSpan, focusedCell)
      ? focusedCell.columnIndex
      : position.columnIndex;
    // Sideways moves leave a spanning cell from its edges, so they are measured from them.
    const columnBefore = { rowIndex, columnIndex: position.columnIndex - 1 };
    const columnAfter = { rowIndex, columnIndex: position.columnIndex + columnSpan };
    const targets: Record<string, () => GridCellPosition> = {
      ArrowUp: () => ({ rowIndex: rowIndex - 1, columnIndex }),
      ArrowDown: () => ({ rowIndex: rowIndex + 1, columnIndex }),
      ArrowLeft: () => (inRightToLeft ? columnAfter : columnBefore),
      ArrowRight: () => (inRightToLeft ? columnBefore : columnAfter),
      Home: () => (ctrlKey ? { rowIndex: 0, columnIndex: 0 } : { rowIndex, columnIndex: 0 }),
      End: () =>
        ctrlKey
          ? { rowIndex: lastRow, columnIndex: lastColumn }
          : { rowIndex, columnIndex: lastColumn },
      PageUp: () => ({ rowIndex: rowIndex - getPageSize(), columnIndex }),
      PageDown: () => ({ rowIndex: rowIndex + getPageSize(), columnIndex }),
    };
    const target = targets[key];
    if (!target) return;
    event.preventDefault();
    const next = target();
    const clampedNext = { ...next, columnIndex: clamp(next.columnIndex, 0, lastColumn) };
    // A move within the focused cell's own columns goes nowhere, and must not forget the column.
    if (!covers(position, columnSpan, clampedNext)) moveTo(next);
  };

  const getCellProps = (rowIndex: number, columnIndex: number, columnSpan = 1): GridCellProps => {
    const position = { rowIndex, columnIndex };
    const isFocused = covers(position, columnSpan, focusedCell);
    return {
      tabIndex: isFocused && !inside ? 0 : -1,
      'data-focused': isFocused ? '' : undefined,
      onKeyDown: (event) => handleKeyDown(position, columnSpan, event),
      onFocus: (event) => {
        if (!isFromCell(event)) return;
        hasFocusRef.current = true;
        if (!isFocused) setHeldCell(position);
        // A click on a control enters its cell as Enter would.
        setInside(event.target !== event.currentTarget);
      },
      onBlur: (event) => {
        if (!isFromCell(event)) return;
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        if (!(next instanceof Node && gridRef.current?.contains(next))) {
          hasFocusRef.current = false;
          // A move to a cell that has not rendered yet must not pull focus back later.
          pendingFocusRef.current = false;
          setInside(false);
        }
      },
    };
  };

  const holdCellOf = (focused: HTMLElement) => {
    const grid = gridRef.current;
    const cell = grid === null ? null : ownCellOf(grid, focused);
    if (grid === null || cell === null || !isNavigableCell(grid, cell)) return;
    const rowIndex = Number(cell.parentElement?.getAttribute('aria-rowindex')) - 1;
    if (!(rowIndex >= 0 && rowIndex < headRowCount)) return;
    hasFocusRef.current = true;
    setHeldCell({ rowIndex, columnIndex: Number(cell.getAttribute('aria-colindex')) - 1 });
    setInside(focused !== cell);
  };

  return { focusedCell, getCellProps, holdCellOf, gridRef };
}
