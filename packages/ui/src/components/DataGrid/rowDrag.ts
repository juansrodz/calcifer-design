import {
  closestCenter,
  KeyboardCode,
  pointerWithin,
  type ClientRect,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';

/**
 * The rows a drag from `rowId` carries: the selected rows, in the order shown, when that row is
 * selected, and that row alone when it is not.
 */
export function draggedRowIdsOf(
  rowId: string,
  selectedIds: ReadonlySet<string>,
  shownRowIds: readonly string[],
): string[] {
  return selectedIds.has(rowId)
    ? shownRowIds.filter((shownRowId) => selectedIds.has(shownRowId))
    : [rowId];
}

function verticalCentreOf(rect: ClientRect): number {
  return rect.top + rect.height / 2;
}

/* eslint-disable id-length -- dnd-kit's coordinates are named "x" and "y" */
/**
 * Moves a keyboard drag to the next row down (ArrowDown) or up (ArrowUp), by the rows' tops, so
 * that its centre lands on that row's centre. Rows not measured yet are skipped, and at the first
 * or last row the drag stays. Returns the drag's new top left, which is what dnd-kit asks for.
 */
export const rowKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  if (event.code !== KeyboardCode.Down && event.code !== KeyboardCode.Up) return undefined;
  // The page does not scroll under the arrow keys, also where the drag stays.
  event.preventDefault();

  const { collisionRect, droppableRects, droppableContainers } = context;
  if (collisionRect === null) return undefined;

  const rowRects = droppableContainers
    .getEnabled()
    .flatMap((container) => {
      const rowRect = droppableRects.get(container.id);
      return rowRect === undefined ? [] : [rowRect];
    })
    .sort((firstRect, secondRect) => firstRect.top - secondRect.top);

  // The row the drag is on now is the one whose centre is closest to the drag's.
  const dragCentre = verticalCentreOf(collisionRect);
  let currentIndex = -1;
  let currentDistance = Infinity;
  rowRects.forEach((rowRect, index) => {
    const distance = Math.abs(verticalCentreOf(rowRect) - dragCentre);
    if (distance < currentDistance) {
      currentIndex = index;
      currentDistance = distance;
    }
  });
  if (currentIndex === -1) return undefined;

  const targetRect = rowRects[currentIndex + (event.code === KeyboardCode.Down ? 1 : -1)];
  if (targetRect === undefined) return undefined;
  return { x: collisionRect.left, y: verticalCentreOf(targetRect) - collisionRect.height / 2 };
};
/* eslint-enable id-length */

/**
 * The row under the pointer, and without one (a keyboard drag) the row closest to the drag's centre.
 * Rows hidden under the header band, the footer or past the card's edge never take a pointer drop.
 */
export function rowCollisionDetectionWithin(
  visibleBodyOf: () => ClientRect | null,
): CollisionDetection {
  return (collisionArguments) => {
    const pointer = collisionArguments.pointerCoordinates;
    if (pointer === null) return closestCenter(collisionArguments);
    const body = visibleBodyOf();
    const inBody =
      body !== null &&
      pointer.x >= body.left &&
      pointer.x <= body.right &&
      pointer.y >= body.top &&
      pointer.y <= body.bottom;
    return inBody ? pointerWithin(collisionArguments) : [];
  };
}
