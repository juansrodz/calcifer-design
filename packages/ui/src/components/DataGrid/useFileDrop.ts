import {
  useEffect,
  useRef,
  useState,
  type DOMAttributes,
  type DragEvent,
  type RefObject,
} from 'react';
import { useLatest } from './useLatest';

type FileDropHandlers = Pick<
  DOMAttributes<HTMLElement>,
  'onDragEnter' | 'onDragOver' | 'onDragLeave' | 'onDrop'
>;

/** Whether the drag lists files; a drag from the page can too, so this alone is not enough. */
function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types ?? []).includes('Files');
}

/** Whether the event comes from the element's own DOM, not a portal that React bubbles through. */
function fromWithin(event: DragEvent<HTMLElement>): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target);
}

const pointerTypes = ['pointerdown', 'pointermove', 'pointerup'] as const;

/**
 * Takes files dragged onto an element from outside the page. `over` is true from the first enter
 * to the last leave or the drop. Without `onFilesDrop` there are no handlers, so nothing about the
 * drag is prevented and the browser keeps what it does with a dropped file.
 */
export function useFileDrop(onFilesDrop: ((files: File[]) => void) | undefined): {
  over: boolean;
  handlers: FileDropHandlers | undefined;
  /** Goes on the element the handlers do, so the hook can find its document. */
  cardRef: RefObject<HTMLElement | null>;
} {
  const [over, setOver] = useState(false);
  // Enters minus leaves: the browser sends the enter of the element a drag moves onto before the
  // leave of the one it left, and the element's children send their own.
  const depth = useRef(0);
  const latestOnFilesDrop = useLatest(onFilesDrop);
  const enabled = onFilesDrop !== undefined;

  const cardRef = useRef<HTMLElement>(null);
  // A drag that began in this page, whatever its types say: a browser may list Files for an image.
  const startedInPage = useRef(false);

  // Marks a drag that starts in the page, and forgets it as that drag ends, however it ends.
  useEffect(() => {
    if (!enabled) return undefined;
    const ownerDocument = cardRef.current?.ownerDocument ?? document;
    const remember = () => {
      startedInPage.current = true;
    };
    const forget = () => {
      startedInPage.current = false;
    };
    // A drop on the card is the card's to read, and its handler forgets the mark.
    const forgetOutsideCard = (event: Event) => {
      const card = cardRef.current;
      if (!(event.target instanceof Node && card?.contains(event.target))) forget();
    };
    // A cancelled dragstart sends no dragend, but the browser sends no pointer events mid-drag.
    const pointerOptions = { capture: true, passive: true };
    ownerDocument.addEventListener('dragstart', remember, true);
    ownerDocument.addEventListener('dragend', forget, true);
    ownerDocument.addEventListener('drop', forgetOutsideCard, true);
    for (const pointerType of pointerTypes) {
      ownerDocument.addEventListener(pointerType, forget, pointerOptions);
    }
    return () => {
      ownerDocument.removeEventListener('dragstart', remember, true);
      ownerDocument.removeEventListener('dragend', forget, true);
      ownerDocument.removeEventListener('drop', forgetOutsideCard, true);
      for (const pointerType of pointerTypes) {
        ownerDocument.removeEventListener(pointerType, forget, pointerOptions);
      }
      startedInPage.current = false;
      depth.current = 0;
      setOver(false);
    };
  }, [enabled]);

  if (!enabled) return { over: false, handlers: undefined, cardRef };

  const bringsFiles = (event: DragEvent<HTMLElement>) =>
    fromWithin(event) && !startedInPage.current && carriesFiles(event);

  const reset = () => {
    depth.current = 0;
    setOver(false);
  };

  return {
    over,
    cardRef,
    handlers: {
      onDragEnter: (event) => {
        if (!bringsFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setOver(true);
      },
      onDragOver: (event) => {
        // A drop zone inside the card that took the drag keeps it.
        if (event.defaultPrevented || !bringsFiles(event)) return;
        // Cancelling is what makes the element a place to drop.
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      },
      onDragLeave: (event) => {
        if (depth.current === 0 || !fromWithin(event)) return;
        // Off the card: an element that went away mid-drag never sent its own leave.
        const next = event.relatedTarget;
        if (next instanceof Node && !event.currentTarget.contains(next)) {
          reset();
          return;
        }
        depth.current -= 1;
        if (depth.current === 0) setOver(false);
      },
      onDrop: (event) => {
        const takes = !event.defaultPrevented && bringsFiles(event);
        if (fromWithin(event)) startedInPage.current = false;
        if (!takes) {
          // The browser sends no leave after a drop, wherever it lands in the card.
          if (fromWithin(event)) reset();
          return;
        }
        event.preventDefault();
        reset();
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) latestOnFilesDrop.current?.(files);
      },
    },
  };
}
