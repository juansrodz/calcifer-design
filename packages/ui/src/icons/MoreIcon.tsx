/**
 * The more glyph: three dots in a row. Internal on purpose, like the library's other icons: the
 * barrel does not export it and the button around it carries the accessible name. It declares no
 * size; the control that holds it sizes it.
 */
export function MoreIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="3.5" cy="8" r="1.25" />
      <circle cx="8" cy="8" r="1.25" />
      <circle cx="12.5" cy="8" r="1.25" />
    </svg>
  );
}
