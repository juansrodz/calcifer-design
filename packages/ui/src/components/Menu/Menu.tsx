import { Menu as BaseMenu } from '@base-ui/react/menu';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { CheckIcon } from '../../icons/CheckIcon';
import { hasContent } from '../../utils/hasContent';
import { usePortalContainer } from '../ThemeScope/PortalContainerContext';
import popupStyles from '../../styles/popup.module.css';
import type { PopupAlign, PopupSide } from '../Popover/Popover';
import styles from './Menu.module.css';

export interface MenuItem {
  /** Stable across renders; used as the React key. */
  id: string;
  /** The visible text, and what Base UI's typeahead matches against. */
  label: string;
  /**
   * Content before the label: an icon from your own set (an `<svg>` is sized to 1rem and coloured
   * by the text-muted role, as on `Select`'s `startIcon`) or a small avatar, such as an
   * `<Avatar size="xs" />` for the person the item names. Absent (or `null`, `false`, `''`), the
   * item is exactly what it is without the prop.
   *
   * It is decorative: the slot is `aria-hidden`, so nothing in it (an avatar's hidden name
   * included) is announced, and typeahead matches the `label`, not the slot's text. Keep it free of
   * anything focusable, and say what it means in the `label` when the label does not already.
   *
   * Under forced colours the item under the pointer is filled `Highlight`, and everything in the
   * slot takes its `HighlightText` ink, borders and backgrounds included. A literal `fill` or
   * `stroke` attribute, a shadow or an image (an avatar's photo) is drawn as authored there, so an
   * icon should paint with `currentColor`.
   */
  startIcon?: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  /** Draws a hairline above this item, separating the group below from the one above. */
  separatorBefore?: boolean;
  /**
   * `'danger'` marks an item that destroys something: its text is danger-coloured and its highlight
   * danger-tinted. Absent or `'neutral'`, the item is as it is without the prop.
   */
  tone?: 'neutral' | 'danger';
  /**
   * Makes the item a checkbox (`role="menuitemcheckbox"`), ticked while `true`. The menu keeps no
   * state: pass the current value and change it in `onSelect`; choosing the item closes the menu.
   * The tick takes the start slot, left empty at the same width while `false`, and `startIcon` is
   * not drawn on such an item. With any checked item in the menu, every item keeps the start slot,
   * so labels line up.
   */
  checked?: boolean;
}

/**
 * Items under a small label, as one labelled group. A group that follows other entries has a
 * hairline above it.
 */
export interface MenuGroup {
  /** Stable across renders; used as the React key. */
  id: string;
  /** The group's visible heading, and its accessible name. */
  label: string;
  items: MenuItem[];
}

export interface MenuProps {
  /**
   * The control that opens the menu, rendered as the trigger itself: it must be a single element
   * that produces a native `<button>`, and the popup takes its accessible name from it.
   */
  trigger: ReactElement;
  items: Array<MenuItem | MenuGroup>;
  side?: PopupSide;
  align?: PopupAlign;
  /** Gap between the trigger and the popup, in pixels. */
  sideOffset?: number;
  /**
   * Base UI defaults this to `true`, which locks page scroll and blocks pointer interaction
   * outside. A menu hanging off a toolbar button is not that, and `NavMenu` already ships
   * `modal={false}` for the same reason, so the default is inverted here.
   */
  modal?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  /** Base UI calls this as `(open, eventDetails)`; the second argument is passed through. */
  onOpenChange?: (open: boolean, eventDetails: unknown) => void;
}

function isGroup(entry: MenuItem | MenuGroup): entry is MenuGroup {
  return 'items' in entry;
}

function isCheckItem(item: MenuItem): item is MenuItem & { checked: boolean } {
  return item.checked !== undefined;
}

/** Any checkbox item, groups included: then every item keeps the start slot. */
function hasCheckItem(entries: Array<MenuItem | MenuGroup>): boolean {
  return entries.some((entry) =>
    isGroup(entry) ? entry.items.some(isCheckItem) : isCheckItem(entry),
  );
}

function MenuEntry({ item, keepsStartSlot }: { item: MenuItem; keepsStartSlot: boolean }) {
  const tone = item.tone === 'danger' ? 'danger' : undefined;
  const separator =
    item.separatorBefore === true ? <BaseMenu.Separator className={styles.separator} /> : null;
  if (isCheckItem(item)) {
    return (
      <>
        {separator}
        <BaseMenu.CheckboxItem
          className={styles.item}
          data-tone={tone}
          checked={item.checked}
          closeOnClick
          disabled={item.disabled}
          onClick={item.onSelect}
          label={item.label}
        >
          <span className={styles.checkSlot} aria-hidden="true">
            {item.checked ? <CheckIcon /> : null}
          </span>
          {item.label}
        </BaseMenu.CheckboxItem>
      </>
    );
  }
  let startSlot: ReactNode = null;
  if (hasContent(item.startIcon)) {
    startSlot = (
      <span className={styles.startIcon} aria-hidden="true">
        {item.startIcon}
      </span>
    );
  } else if (keepsStartSlot) {
    startSlot = <span className={styles.checkSlot} aria-hidden="true" />;
  }
  return (
    <>
      {separator}
      <BaseMenu.Item
        className={styles.item}
        data-tone={tone}
        disabled={item.disabled}
        onClick={item.onSelect}
        // Typeahead reads the item's text otherwise, and the slot's (an avatar's
        // initials) comes first.
        label={item.label}
      >
        {startSlot}
        {item.label}
      </BaseMenu.Item>
    </>
  );
}

export function Menu({
  trigger,
  items,
  side = 'bottom',
  align = 'end',
  sideOffset = 8,
  modal = false,
  open,
  defaultOpen,
  onOpenChange,
}: MenuProps) {
  const container = usePortalContainer();
  const keepsStartSlot = hasCheckItem(items);
  return (
    <BaseMenu.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange} modal={modal}>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal container={container}>
        <BaseMenu.Positioner
          className={popupStyles.layer}
          side={side}
          align={align}
          sideOffset={sideOffset}
        >
          <BaseMenu.Popup className={popupStyles.surface} data-popup="menu">
            {items.map((entry, index) =>
              isGroup(entry) ? (
                <Fragment key={entry.id}>
                  {index > 0 ? <BaseMenu.Separator className={styles.separator} /> : null}
                  <BaseMenu.Group>
                    <BaseMenu.GroupLabel
                      className={styles.groupLabel}
                      data-start-slot={keepsStartSlot ? '' : undefined}
                    >
                      {entry.label}
                    </BaseMenu.GroupLabel>
                    {entry.items.map((item) => (
                      <MenuEntry key={item.id} item={item} keepsStartSlot={keepsStartSlot} />
                    ))}
                  </BaseMenu.Group>
                </Fragment>
              ) : (
                <MenuEntry key={entry.id} item={entry} keepsStartSlot={keepsStartSlot} />
              ),
            )}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
