/** A live region speaks only when its text changes; a no-break space makes a repeat a change. */
export function changedLiveMessage(current: string, message: string): string {
  return current === message ? `${message}\u00a0` : message;
}
