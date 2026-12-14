import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../Button/Button';
import { Checkbox } from '../Checkbox/Checkbox';
import { Dialog, type DialogProps } from '../Dialog/Dialog';
import { Field } from '../Field/Field';
import { LiveRegion } from '../LiveRegion/LiveRegion';
import { TextInput } from '../TextInput/TextInput';
import styles from './DataGrid.module.css';
import type { DataGridLabels } from './labels';
import { changedLiveMessage } from './liveMessage';
import { maxFilterNameLength } from './settings';
import { useLatest } from './useLatest';

export type GridSaveFilterDialogLabels = Pick<
  DataGridLabels,
  | 'saveFilterHeading'
  | 'filterName'
  | 'filterNameRequired'
  | 'filterNameExists'
  | 'useAsDefault'
  | 'cancel'
  | 'save'
>;

export interface GridSaveFilterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The names saved so far, for the warning that a name replaces one of them. */
  savedNames: readonly string[];
  /** Saves the trimmed name; resolves whether it saved. The dialog closes once it has. */
  onSave: (name: string, useAsDefault: boolean) => Promise<boolean>;
  /** Said in the dialog's live region each time it changes, such as a failed save. */
  announcement?: string;
  labels: GridSaveFilterDialogLabels;
  /** Where focus goes as the dialog closes. */
  finalFocus?: DialogProps['finalFocus'];
}

/** The saved name that `name` would replace, ignoring case; `undefined` when it replaces none. */
function matchingSavedName(savedNames: readonly string[], name: string): string | undefined {
  const needle = name.trim().toLowerCase();
  if (needle === '') return undefined;
  return savedNames.find((savedName) => savedName.toLowerCase() === needle);
}

/**
 * The dialog that saves the current query and layout under a name: the name field, Use as my
 * default, then Cancel and Save. A failed save keeps it open with what was typed.
 */
export function GridSaveFilterDialog({
  open,
  onOpenChange,
  savedNames,
  onSave,
  announcement = '',
  labels,
  finalFocus,
}: GridSaveFilterDialogProps) {
  const [name, setName] = useState('');
  const [useAsDefault, setUseAsDefault] = useState(false);
  const [triedEmpty, setTriedEmpty] = useState(false);
  const [saving, setSaving] = useState(false);
  // The names saved before the save in flight, which already shows its own name among them.
  const [namesBeforeSave, setNamesBeforeSave] = useState<readonly string[] | null>(null);
  // Said by the dialog's live region: an error while focus is in the name field, or an announcement.
  const [spokenMessage, setSpokenMessage] = useState('');
  const [heardAnnouncement, setHeardAnnouncement] = useState(announcement);
  if (announcement !== heardAnnouncement) {
    setHeardAnnouncement(announcement);
    setSpokenMessage(announcement);
  }
  const bodyRef = useRef<HTMLDivElement>(null);
  // Each opening starts empty; a save answered after its opening closed leaves a later one be.
  const [shownOpen, setShownOpen] = useState(open);
  const [opening, setOpening] = useState(0);
  const openingRef = useLatest(opening);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open) {
      setOpening(opening + 1);
      setName('');
      setUseAsDefault(false);
      setTriedEmpty(false);
      setSaving(false);
      setNamesBeforeSave(null);
      setSpokenMessage('');
    }
  }
  const trimmedName = name.trim();
  const replacedName = matchingSavedName(namesBeforeSave ?? savedNames, name);
  const warning = replacedName === undefined ? undefined : labels.filterNameExists(replacedName);

  const save = async () => {
    if (saving) return;
    if (trimmedName === '') {
      const nameField = bodyRef.current?.querySelector<HTMLInputElement>('input[type="text"]');
      if (nameField && document.activeElement === nameField) {
        // Focus is already here, so the live region says it.
        setTriedEmpty(true);
        setSpokenMessage((current) => changedLiveMessage(current, labels.filterNameRequired));
        return;
      }
      // The error is in place before focus lands, so the field is read with it.
      flushSync(() => setTriedEmpty(true));
      nameField?.focus();
      return;
    }
    setSaving(true);
    setNamesBeforeSave(savedNames);
    const savedFrom = opening;
    const saved = await onSave(trimmedName, useAsDefault);
    if (openingRef.current !== savedFrom) return;
    setSaving(false);
    setNamesBeforeSave(null);
    if (saved) onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => onOpenChange(nextOpen)}
      heading={labels.saveFilterHeading}
      // Cancel is the way out, and the name field takes focus as it opens.
      closeHidden
      finalFocus={finalFocus}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {labels.cancel}
          </Button>
          <Button pending={saving} onClick={() => void save()}>
            {labels.save}
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={styles.saveFilterBody}>
        <Field
          label={labels.filterName}
          required
          error={triedEmpty && trimmedName === '' ? labels.filterNameRequired : undefined}
          description={warning}
        >
          <TextInput
            value={name}
            maxLength={maxFilterNameLength}
            autoComplete="off"
            onValueChange={(nextName) => {
              setName(nextName);
              setSpokenMessage('');
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void save();
            }}
          />
        </Field>
        <Checkbox
          label={labels.useAsDefault}
          checked={useAsDefault}
          onCheckedChange={setUseAsDefault}
        />
        {/* A description that appears while typing is not read, so the warning is said here. */}
        <LiveRegion message={spokenMessage || (warning ?? '')} politeness="polite" />
      </div>
    </Dialog>
  );
}
