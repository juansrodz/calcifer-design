import { useState } from 'react';
import type { MenuItem } from '../Menu/Menu';
import { disabledAppItemIdsOf, moreMenuEntriesOf, type GridMoreMenuProps } from './GridMoreMenu';
import type { DataGridMenuItem, DataGridSnapshot } from './types';

export interface UseGridMoreMenuOptions<Row> {
  /** Off, there is no more menu. */
  enabled: boolean;
  /** The more button's name. */
  label: string;
  /** The grid's own items, in the order they show. */
  gridItems: MenuItem[];
  appItems: readonly DataGridMenuItem<Row>[];
  takeSnapshot: () => DataGridSnapshot<Row>;
}

/** The more menu's props, or `undefined` while it is off; app items' `disabled` runs as it opens. */
export function useGridMoreMenu<Row>({
  enabled,
  label,
  gridItems,
  appItems,
  takeSnapshot,
}: UseGridMoreMenuOptions<Row>): GridMoreMenuProps | undefined {
  const [disabledIds, setDisabledIds] = useState<ReadonlySet<string>>(() => new Set());
  if (!enabled) return undefined;
  return {
    label,
    items: moreMenuEntriesOf({ gridItems, appItems, disabledIds, takeSnapshot }),
    onOpenChange: (open) => {
      if (open) setDisabledIds(disabledAppItemIdsOf(appItems, takeSnapshot()));
    },
  };
}
