import { useLayoutEffect, useRef, useState } from 'react';
import { BookmarkIcon } from '../../icons/BookmarkIcon';
import { CheckIcon } from '../../icons/CheckIcon';
import { CloseIcon } from '../../icons/CloseIcon';
import { StarIcon } from '../../icons/StarIcon';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';
import { Popover } from '../Popover/Popover';
import { Tag } from '../Tag/Tag';
import { ToolbarButton } from '../Toolbar/Toolbar';
import styles from './DataGrid.module.css';
import type { DataGridLabels } from './labels';

export interface GridSavedFilterEntry {
  id: string;
  name: string;
  isDefault: boolean;
  /** Applied, and the query not changed since. */
  applied: boolean;
}

export type GridSavedFiltersLabels = Pick<
  DataGridLabels,
  'savedFilters' | 'savedFiltersHeading' | 'defaultTag' | 'useAsDefaultFor' | 'deleteSavedFilter'
>;

export interface GridSavedFiltersProps {
  /** The saved filters, in saved order; at least one. */
  entries: GridSavedFilterEntry[];
  onApply: (id: string) => void;
  /** Makes the filter the default, or clears the default when it is. */
  onToggleDefault: (id: string) => void;
  onDelete: (id: string) => void;
  labels: GridSavedFiltersLabels;
}

interface GridSavedFiltersPopoverProps extends GridSavedFiltersProps {
  headingLevel: 3 | 4;
  /** The last filter was deleted: the button goes, and focus with it. */
  onEmptied: () => void;
}

/**
 * The toolbar's saved-filters button and its popover: each saved filter with its apply button,
 * the Default tag, the set-default toggle and the delete button.
 */
export function GridSavedFilters({
  entries,
  onApply,
  onToggleDefault,
  onDelete,
  labels,
  headingLevel,
  onEmptied,
}: GridSavedFiltersPopoverProps) {
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  // The entry whose delete button takes focus once a delete has removed the one before it.
  const pendingFocusIndexRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const index = pendingFocusIndexRef.current;
    if (index === null) return;
    pendingFocusIndexRef.current = null;
    const deleteButtons = listRef.current?.querySelectorAll<HTMLElement>(
      '[data-saved-filter-delete]',
    );
    deleteButtons?.[Math.min(index, deleteButtons.length - 1)]?.focus();
  });

  const deleteEntry = (id: string, index: number) => {
    if (entries.length === 1) {
      setOpen(false);
      onEmptied();
    } else {
      pendingFocusIndexRef.current = index;
    }
    onDelete(id);
  };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      heading={labels.savedFiltersHeading}
      headingLevel={headingLevel}
      align="end"
      trigger={
        <ToolbarButton
          render={
            <IconButton label={labels.savedFilters} size="sm" pressed={open}>
              <BookmarkIcon />
            </IconButton>
          }
        />
      }
    >
      <ul ref={listRef} className={styles.savedFilterList}>
        {entries.map((entry, index) => (
          <li key={entry.id} className={styles.savedFilter}>
            <Button
              variant="row"
              size="sm"
              className={styles.savedFilterApply}
              aria-current={entry.applied ? 'true' : undefined}
              startIcon={
                entry.applied ? <CheckIcon /> : <span className={styles.savedFilterNoMark} />
              }
              onClick={() => {
                setOpen(false);
                onApply(entry.id);
              }}
            >
              {entry.name}
            </Button>
            {entry.isDefault ? <Tag>{labels.defaultTag}</Tag> : null}
            <IconButton
              label={labels.useAsDefaultFor(entry.name)}
              size="sm"
              pressed={entry.isDefault}
              onClick={() => onToggleDefault(entry.id)}
            >
              <StarIcon filled={entry.isDefault} />
            </IconButton>
            <IconButton
              label={labels.deleteSavedFilter(entry.name)}
              size="sm"
              data-saved-filter-delete=""
              onClick={() => deleteEntry(entry.id, index)}
            >
              <CloseIcon />
            </IconButton>
          </li>
        ))}
      </ul>
    </Popover>
  );
}
