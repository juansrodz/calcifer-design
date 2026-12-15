import { useLayoutEffect, useState, type RefObject } from 'react';
import styles from './DataGrid.module.css';
import { isRightToLeft } from './direction';
import { useLatest } from './useLatest';

export interface GridMetrics {
  viewportHeight: number;
  /** The sticky header band, which covers the top of the scroll area. */
  headerHeight: number;
  /**
   * The computed direction is right to left, whether a `dir` attribute or a stylesheet set it. Read
   * when the grid mounts and when it resizes, not on every render.
   */
  rightToLeft: boolean;
  /**
   * The app-pinned columns would take too much of the view to stick: with the checkbox, expand,
   * grip and row actions columns, more than half the scroll area's visible width. They then scroll
   * with the rest, in their pinned places. Never while the scroll area is unmeasured.
   */
  pinnedColumnsReleased: boolean;
}

/**
 * The scroll area's inner width, what the body shows of a table that can be wider. Set on the
 * scroll area itself once measured, and read by the state and error rows' content in the
 * stylesheet, so a width-only resize re-renders nothing, unless it releases the app-pinned columns
 * or pins them again.
 */
const viewInlineSizeProperty = '--data-grid-view-inline-size';

/** The header cells of the checkbox, expand, grip and row actions columns, which always stick. */
const builtInPinnedHeaderSelector = [
  styles.selectHeader,
  styles.expandHeader,
  styles.dragHeader,
  styles.actionsHeader,
]
  .map((className) => `.${className}`)
  .join(', ');

const initialMetrics: GridMetrics = {
  viewportHeight: 0,
  headerHeight: 0,
  rightToLeft: false,
  pinnedColumnsReleased: false,
};

/**
 * Whether app-pinned columns `pinnedColumnsWidth` wide, with the built-in pinned columns as the
 * header lays them out (their widths are the stylesheet's, on space tokens), would take more than
 * half of a view `viewportWidth` wide.
 */
function arePinnedColumnsReleased(
  viewportWidth: number,
  head: HTMLElement,
  pinnedColumnsWidth: number,
): boolean {
  if (pinnedColumnsWidth <= 0 || viewportWidth <= 0) return false;
  let builtInWidth = 0;
  for (const cell of head.querySelectorAll(builtInPinnedHeaderSelector)) {
    builtInWidth += cell.getBoundingClientRect().width;
  }
  return pinnedColumnsWidth + builtInWidth > viewportWidth / 2;
}

/**
 * The scroll area's height and the header band's height, kept current as either resizes, and the
 * scroll area's width, kept current in `viewInlineSizeProperty`. `pinnedColumnsWidth`, the sum of
 * the visible app-pinned columns' widths, gives `pinnedColumnsReleased`.
 */
export function useGridMetrics(
  scrollRef: RefObject<HTMLElement | null>,
  headRef: RefObject<HTMLElement | null>,
  pinnedColumnsWidth: number,
): GridMetrics {
  const [metrics, setMetrics] = useState<GridMetrics>(initialMetrics);
  const pinnedColumnsWidthRef = useLatest(pinnedColumnsWidth);
  useLayoutEffect(() => {
    const scrollElement = scrollRef.current;
    const head = headRef.current;
    if (scrollElement === null || head === null) return;
    const measure = () => {
      const viewportHeight = scrollElement.clientHeight;
      const viewportWidth = scrollElement.clientWidth;
      const headerHeight = head.offsetHeight;
      const rightToLeft = isRightToLeft(scrollElement);
      const pinnedColumnsReleased = arePinnedColumnsReleased(
        viewportWidth,
        head,
        pinnedColumnsWidthRef.current,
      );
      // Unmeasured (0), the property stays unset and the content has no maximum.
      if (viewportWidth > 0) {
        scrollElement.style.setProperty(viewInlineSizeProperty, `${viewportWidth}px`);
      } else {
        scrollElement.style.removeProperty(viewInlineSizeProperty);
      }
      setMetrics((current) =>
        current.viewportHeight === viewportHeight &&
        current.headerHeight === headerHeight &&
        current.rightToLeft === rightToLeft &&
        current.pinnedColumnsReleased === pinnedColumnsReleased
          ? current
          : { viewportHeight, headerHeight, rightToLeft, pinnedColumnsReleased },
      );
    };
    measure();
    // Without a ResizeObserver (a bare jsdom) the size is read once and never follows.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(scrollElement);
    observer.observe(head);
    return () => observer.disconnect();
  }, [scrollRef, headRef, pinnedColumnsWidthRef]);

  // A render can change the pinned columns' widths (a resize, a column shown or hidden) or the
  // built-in columns without resizing the scroll area or the band, so a grid with app-pinned
  // columns, or whose columns are released, checks again after each render. Nothing to check
  // otherwise.
  const { pinnedColumnsReleased: released } = metrics;
  // After every render on purpose: what changes the widths is not one value to depend on. It sets
  // state only when the answer changes, so it settles after one more render at most.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const scrollElement = scrollRef.current;
    const head = headRef.current;
    if (scrollElement === null || head === null) return;
    if (pinnedColumnsWidth <= 0 && !released) return;
    const pinnedColumnsReleased = arePinnedColumnsReleased(
      scrollElement.clientWidth,
      head,
      pinnedColumnsWidth,
    );
    // Reading the laid-out widths is this effect's purpose; it renders again only on a change.
    setMetrics((current) =>
      current.pinnedColumnsReleased === pinnedColumnsReleased
        ? current
        : { ...current, pinnedColumnsReleased },
    );
  });
  return metrics;
}
