import { MoreIcon } from '../../icons/MoreIcon';
import { IconButton } from '../IconButton/IconButton';
import { Menu, type MenuGroup, type MenuItem } from '../Menu/Menu';
import { ToolbarButton } from '../Toolbar/Toolbar';
import type { DataGridMenuItem, DataGridSnapshot } from './types';

export interface GridMoreMenuProps {
  /** The more button's name. */
  label: string;
  items: Array<MenuItem | MenuGroup>;
  onOpenChange?: (open: boolean) => void;
}

/** The toolbar's more button and the menu it opens. */
export function GridMoreMenu({ label, items, onOpenChange }: GridMoreMenuProps) {
  return (
    <Menu
      align="end"
      onOpenChange={(open) => onOpenChange?.(open)}
      trigger={
        <ToolbarButton
          data-grid-more-button=""
          render={
            <IconButton label={label} size="sm">
              <MoreIcon />
            </IconButton>
          }
        />
      }
      items={items}
    />
  );
}

/**
 * The ids of the app's items whose `disabled` function says so for this snapshot, asked once as the
 * menu opens. A function that throws disables its item, and its error is thrown again on its own.
 */
export function disabledAppItemIdsOf<Row>(
  appItems: readonly DataGridMenuItem<Row>[],
  snapshot: DataGridSnapshot<Row>,
): ReadonlySet<string> {
  const disabledIds = new Set<string>();
  for (const appItem of appItems) {
    const { disabled } = appItem;
    if (typeof disabled !== 'function') continue;
    try {
      if (disabled(snapshot)) disabledIds.add(appItem.id);
    } catch (error) {
      disabledIds.add(appItem.id);
      setTimeout(() => {
        throw error;
      });
    }
  }
  return disabledIds;
}

export interface MoreMenuEntriesOptions<Row> {
  /** The grid's own items, in the order they show. */
  gridItems: MenuItem[];
  appItems: readonly DataGridMenuItem<Row>[];
  /** The app items a `disabled` function disabled as the menu last opened. */
  disabledIds: ReadonlySet<string>;
  /** Takes a snapshot now, for the chosen item's `onSelect`. */
  takeSnapshot: () => DataGridSnapshot<Row>;
}

/**
 * The menu's entries: the grid's items, then the app's ungrouped items after a separator, then
 * each of the app's groups under its label, in first-seen order.
 */
export function moreMenuEntriesOf<Row>({
  gridItems,
  appItems,
  disabledIds,
  takeSnapshot,
}: MoreMenuEntriesOptions<Row>): Array<MenuItem | MenuGroup> {
  const toMenuItem = (appItem: DataGridMenuItem<Row>): MenuItem => {
    const { disabled } = appItem;
    return {
      // Prefixed, so an app's id never clashes with the grid's own.
      id: `app:${appItem.id}`,
      label: appItem.label,
      tone: appItem.tone,
      disabled: typeof disabled === 'function' ? disabledIds.has(appItem.id) : disabled,
      onSelect: () => appItem.onSelect(takeSnapshot()),
    };
  };
  const ungrouped: MenuItem[] = [];
  const groups = new Map<string, MenuGroup>();
  for (const appItem of appItems) {
    if (appItem.group === undefined) {
      ungrouped.push(toMenuItem(appItem));
      continue;
    }
    let group = groups.get(appItem.group);
    if (group === undefined) {
      group = { id: `group:${appItem.group}`, label: appItem.group, items: [] };
      groups.set(appItem.group, group);
    }
    group.items.push(toMenuItem(appItem));
  }
  const [firstUngrouped, ...otherUngrouped] = ungrouped;
  const separated =
    firstUngrouped && gridItems.length > 0
      ? [{ ...firstUngrouped, separatorBefore: true }, ...otherUngrouped]
      : ungrouped;
  return [...gridItems, ...separated, ...groups.values()];
}
