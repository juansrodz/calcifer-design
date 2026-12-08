/**
 * The grip glyph: two columns of three dots, a handle to drag by. Internal on purpose, like the
 * library's other icons: the barrel does not export it and the button around it carries the
 * accessible name. It declares no size; the control that holds it sizes it.
 */
export function GripIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="6" cy="3.5" r="1.25" />
      <circle cx="10" cy="3.5" r="1.25" />
      <circle cx="6" cy="8" r="1.25" />
      <circle cx="10" cy="8" r="1.25" />
      <circle cx="6" cy="12.5" r="1.25" />
      <circle cx="10" cy="12.5" r="1.25" />
    </svg>
  );
}
