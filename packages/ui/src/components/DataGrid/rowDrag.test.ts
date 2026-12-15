import type {
  Active,
  ClientRect,
  DroppableContainer,
  DroppableContainers,
  SensorContext,
  UniqueIdentifier,
} from '@dnd-kit/core';
import { describe, expect, it } from 'vitest';
import { defaultDataGridLabels } from './labels';
import { draggedRowIdsOf, rowCollisionDetectionWithin, rowKeyboardCoordinates } from './rowDrag';

/* eslint-disable id-length -- dnd-kit's coordinates are named "x" and "y" */

describe('draggedRowIdsOf', () => {
  const shownRowIds = ['a', 'b', 'c', 'd'];

  it('is the selected rows in the order shown when the dragged row is selected', () => {
    expect(draggedRowIdsOf('b', new Set(['d', 'b']), shownRowIds)).toEqual(['b', 'd']);
  });

  it('is the dragged row alone when it is not selected', () => {
    expect(draggedRowIdsOf('c', new Set(['b']), shownRowIds)).toEqual(['c']);
    expect(draggedRowIdsOf('c', new Set(), shownRowIds)).toEqual(['c']);
  });

  it('leaves out a selected row that is not shown', () => {
    expect(draggedRowIdsOf('b', new Set(['b', 'gone', 'a']), shownRowIds)).toEqual(['a', 'b']);
  });
});

function rectOf(top: number, height: number, left = 0, width = 200): ClientRect {
  return { top, left, width, height, bottom: top + height, right: left + width };
}

function containerOf(id: UniqueIdentifier, disabled = false): DroppableContainer {
  return {
    id,
    key: id,
    data: { current: undefined },
    disabled,
    node: { current: null },
    rect: { current: null },
  };
}

// dnd-kit's own map class is not exported, so this has the three methods the getters call.
class FakeDroppableContainers extends Map<UniqueIdentifier, DroppableContainer> {
  toArray() {
    return [...this.values()];
  }
  getEnabled() {
    return this.toArray().filter((container) => !container.disabled);
  }
  getNodeFor() {
    return undefined;
  }
}

const activeRow: Active = {
  id: 'row-0',
  data: { current: undefined },
  rect: { current: { initial: null, translated: null } },
};

// Rows 40px high from the top: row-0 at 0, row-1 at 40, row-2 at 80, and so on.
function rowsOf(count: number, measured: number = count) {
  const droppableContainers = new FakeDroppableContainers();
  const droppableRects = new Map<UniqueIdentifier, ClientRect>();
  for (let index = 0; index < count; index += 1) {
    const container = containerOf(`row-${index}`);
    droppableContainers.set(container.id, container);
    if (index < measured) droppableRects.set(container.id, rectOf(index * 40, 40));
  }
  return { droppableContainers, droppableRects };
}

function contextOf(
  collisionRect: ClientRect | null,
  rows: ReturnType<typeof rowsOf>,
): SensorContext {
  return {
    activatorEvent: null,
    active: activeRow,
    activeNode: null,
    collisionRect,
    collisions: null,
    draggableNodes: new Map(),
    draggingNode: null,
    draggingNodeRect: null,
    droppableRects: rows.droppableRects,
    droppableContainers: rows.droppableContainers as DroppableContainers,
    over: null,
    scrollableAncestors: [],
    scrollAdjustedTranslate: null,
  };
}

function pressed(code: string) {
  return new KeyboardEvent('keydown', { code, cancelable: true });
}

function keyboardCoordinates(code: string, context: SensorContext) {
  const event = pressed(code);
  const coordinates = rowKeyboardCoordinates(event, {
    active: activeRow.id,
    currentCoordinates: {
      x: context.collisionRect?.left ?? 0,
      y: context.collisionRect?.top ?? 0,
    },
    context,
  });
  return { coordinates, event };
}

describe('rowKeyboardCoordinates', () => {
  const rows = rowsOf(3);
  // A drag copy as tall as a row, sitting on the first row: its centre is y 20.
  const onFirstRow = contextOf(rectOf(0, 40, 12), rows);

  it('ArrowDown puts the drag over the next row: its centre lands on the row centre, y 60', () => {
    const { coordinates } = keyboardCoordinates('ArrowDown', onFirstRow);
    // The getter returns the drag's new top left, and a 40px high drag centred on 60 starts at 40.
    expect(coordinates).toEqual({ x: 12, y: 40 });
  });

  it('centres a drag that is shorter than a row on the next row', () => {
    const gripSized = contextOf(rectOf(8, 24, 12, 24), rows);
    // The row centre is y 60 and the grip is 24px high, so its top is 48.
    expect(keyboardCoordinates('ArrowDown', gripSized).coordinates).toEqual({ x: 12, y: 48 });
  });

  it('ArrowUp goes back to the row above', () => {
    const onSecondRow = contextOf(rectOf(40, 40, 12), rows);
    expect(keyboardCoordinates('ArrowUp', onSecondRow).coordinates).toEqual({ x: 12, y: 0 });
  });

  it('stays at the first row on ArrowUp and at the last row on ArrowDown', () => {
    expect(keyboardCoordinates('ArrowUp', onFirstRow).coordinates).toBeUndefined();
    const onLastRow = contextOf(rectOf(80, 40, 12), rows);
    expect(keyboardCoordinates('ArrowDown', onLastRow).coordinates).toBeUndefined();
  });

  it('keeps the page from scrolling on an arrow key, even where the drag stays', () => {
    expect(keyboardCoordinates('ArrowUp', onFirstRow).event.defaultPrevented).toBe(true);
    expect(keyboardCoordinates('ArrowDown', onFirstRow).event.defaultPrevented).toBe(true);
  });

  it('answers nothing to every other key and leaves the key alone', () => {
    for (const code of ['ArrowRight', 'ArrowLeft', 'Tab', 'KeyA', 'Home']) {
      const { coordinates, event } = keyboardCoordinates(code, onFirstRow);
      expect(coordinates).toBeUndefined();
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it('counts a drag a few pixels off its row as on that row', () => {
    const nearFirstRow = contextOf(rectOf(3, 40, 12), rows);
    expect(keyboardCoordinates('ArrowDown', nearFirstRow).coordinates).toEqual({ x: 12, y: 40 });
    expect(keyboardCoordinates('ArrowUp', nearFirstRow).coordinates).toBeUndefined();
  });

  it('skips rows that are not measured yet', () => {
    // row-1 is registered but has no rect, so the next row below row-0 is row-2.
    const partlyMeasured = rowsOf(3, 3);
    partlyMeasured.droppableRects.delete('row-1');
    const context = contextOf(rectOf(0, 40, 12), partlyMeasured);
    expect(keyboardCoordinates('ArrowDown', context).coordinates).toEqual({ x: 12, y: 80 });
  });

  it('skips rows that are disabled', () => {
    const withDisabledRow = rowsOf(3);
    withDisabledRow.droppableContainers.set('row-1', containerOf('row-1', true));
    const context = contextOf(rectOf(0, 40, 12), withDisabledRow);
    expect(keyboardCoordinates('ArrowDown', context).coordinates).toEqual({ x: 12, y: 80 });
  });

  it('goes by where the rows are, not the order they registered in', () => {
    // A virtualiser mounts rows as they scroll in, so the registration order is not the row order.
    const scrambled = new FakeDroppableContainers();
    for (const id of ['row-1', 'row-2', 'row-0']) scrambled.set(id, containerOf(id));
    const context = contextOf(rectOf(0, 40, 12), { ...rows, droppableContainers: scrambled });
    expect(keyboardCoordinates('ArrowDown', context).coordinates).toEqual({ x: 12, y: 40 });
  });

  it('stays when the drag has no rect or no row is measured', () => {
    expect(keyboardCoordinates('ArrowDown', contextOf(null, rows)).coordinates).toBeUndefined();
    const nothingMeasured = rowsOf(3, 0);
    expect(
      keyboardCoordinates('ArrowDown', contextOf(rectOf(0, 40), nothingMeasured)).coordinates,
    ).toBeUndefined();
  });
});

describe('rowCollisionDetectionWithin', () => {
  const rows = rowsOf(3);
  const baseArguments = {
    active: activeRow,
    collisionRect: rectOf(0, 40),
    droppableRects: rows.droppableRects,
    droppableContainers: rows.droppableContainers.toArray(),
  };
  // The visible body: every row is in view.
  const rowCollisionDetection = rowCollisionDetectionWithin(() => rectOf(0, 120));

  it('picks the row under the pointer when there are pointer coordinates', () => {
    // The drag copy is centred on row-0, but the pointer is over row-2: the pointer wins.
    const collisions = rowCollisionDetection({
      ...baseArguments,
      pointerCoordinates: { x: 50, y: 100 },
    });
    expect(collisions.map((collision) => collision.id)).toEqual(['row-2']);
  });

  it('finds no row when the pointer is outside every row', () => {
    const collisions = rowCollisionDetection({
      ...baseArguments,
      pointerCoordinates: { x: 500, y: 100 },
    });
    expect(collisions).toEqual([]);
  });

  it('finds no row under the pointer outside the visible body, as under the header band', () => {
    // The body shows 30 to 90: row-0 runs under the header band above it, row-2 under the footer.
    const clipped = rowCollisionDetectionWithin(() => rectOf(30, 60));
    const over = (y: number) =>
      clipped({ ...baseArguments, pointerCoordinates: { x: 50, y } }).map(
        (collision) => collision.id,
      );
    expect(over(10)).toEqual([]);
    expect(over(100)).toEqual([]);
    expect(over(50)).toEqual(['row-1']);
    // Beside the body, where a row runs on past the scroll area's edge.
    expect(
      clipped({ ...baseArguments, pointerCoordinates: { x: 250, y: 50 } }).map(
        (collision) => collision.id,
      ),
    ).toEqual([]);
  });

  it('finds no row under the pointer while the body is not measured', () => {
    const unmeasured = rowCollisionDetectionWithin(() => null);
    expect(unmeasured({ ...baseArguments, pointerCoordinates: { x: 50, y: 50 } })).toEqual([]);
  });

  it('picks the closest centre when there are no pointer coordinates', () => {
    const collisions = rowCollisionDetection({
      ...baseArguments,
      collisionRect: rectOf(44, 40),
      pointerCoordinates: null,
    });
    expect(collisions[0]?.id).toBe('row-1');
  });
});

describe('row drag labels', () => {
  const labels = defaultDataGridLabels;

  it('names the grip column and each grip', () => {
    expect(labels.moveRowsColumn).toBe('Move');
    expect(labels.moveRow('Document 4.pdf')).toBe('Move Document 4.pdf');
  });

  it('describes the keyboard drag', () => {
    expect(labels.moveRowInstructions).toBe(
      'To drop rows onto another row, press Space to pick them up, use the up and down arrow keys to choose a row, then press Space to drop them or Escape to cancel.',
    );
  });

  it('names the dragged rows by their label alone, or by their count', () => {
    expect(labels.draggedRows('Document 4.pdf', 1)).toBe('Document 4.pdf');
    expect(labels.draggedRows('Document 4.pdf', 2)).toBe('2 rows');
    expect(labels.draggedRows('Document 4.pdf', 1200)).toBe('1,200 rows');
  });

  it("formats the label's count badge as the announcements format the count", () => {
    expect(labels.draggedCount(2)).toBe('2');
    expect(labels.draggedCount(1200)).toBe('1,200');
  });

  it('announces each step of a drag', () => {
    expect(labels.rowsPickedUp('2 rows')).toBe('Picked up 2 rows.');
    expect(labels.rowDropTarget('Folder 5')).toBe('Over Folder 5.');
    expect(labels.rowNoDropTarget('Document 3.pdf')).toBe('Cannot drop on Document 3.pdf.');
    expect(labels.rowsDropped('Document 4.pdf', 'Folder 5')).toBe(
      'Dropped Document 4.pdf on Folder 5.',
    );
    expect(labels.rowMoveCancelled('Document 4.pdf')).toBe('Cancelled moving Document 4.pdf.');
  });
});
