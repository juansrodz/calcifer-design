/**
 * The columns glyph: a frame divided into three. Internal on purpose, like the library's other
 * icons: the barrel does not export it and the button around it carries the accessible name. It
 * declares no size; the control that holds it sizes it.
 */
export function ColumnsIcon() {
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
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="M6 3v10M10 3v10" />
    </svg>
  );
}
