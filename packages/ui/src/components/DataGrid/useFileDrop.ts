import { useEffect, useRef, useState, type DOMAttributes, type DragEvent } from 'react';
import { useLatest } from './useLatest';

type FileDropHandlers = Pick<
  DOMAttributes<HTMLElement>,
  'onDragEnter' | 'onDragOver' | 'onDragLeave' | 'onDrop'
>;

/** Whether the drag brings files in; a drag of text, a link or an image from the page does not. */
function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types ?? []).includes('Files');
}

/**
 * Takes files dragged onto an element from outside the page. `over` is true from the first enter
 * to the last leave or the drop. Without `onFilesDrop` there are no handlers, so nothing about the
 * drag is prevented and the browser keeps what it does with a dropped file.
 */
export function useFileDrop(onFilesDrop: ((files: File[]) => void) | undefined): {
  over: boolean;
  handlers: FileDropHandlers | undefined;
} {
  const [over, setOver] = useState(false);
  // Enters minus leaves: the browser sends the enter of the element a drag moves onto before the
  // leave of the one it left, and the element's children send their own.
  const depth = useRef(0);
  const latestOnFilesDrop = useLatest(onFilesDrop);
  const enabled = onFilesDrop !== undefined;

  // A drag the handlers stopped hearing of must not leave the count or the overlay behind.
  useEffect(() => {
    if (!enabled) return undefined;
    return () => {
      depth.current = 0;
      setOver(false);
    };
  }, [enabled]);

  if (!enabled) return { over: false, handlers: undefined };

  return {
    over,
    handlers: {
      onDragEnter: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setOver(true);
      },
      onDragOver: (event) => {
        if (!carriesFiles(event)) return;
        // Cancelling is what makes the element a place to drop.
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      },
      onDragLeave: () => {
        if (depth.current === 0) return;
        depth.current -= 1;
        if (depth.current === 0) setOver(false);
      },
      onDrop: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        // The browser sends no leave after a drop.
        depth.current = 0;
        setOver(false);
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) latestOnFilesDrop.current?.(files);
      },
    },
  };
}
