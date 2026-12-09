/**
 * The star glyph: a five-pointed outline. Internal on purpose, like the library's other icons: the
 * barrel does not export it and the button around it carries the accessible name. It declares no
 * size; the control that holds it sizes it.
 */
export function StarIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3l-3.7 2 .8-4.1L2 6.3l4.2-.5Z" />
    </svg>
  );
}
