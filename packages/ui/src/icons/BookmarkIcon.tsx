/**
 * The bookmark glyph: a ribbon with a notch. Internal on purpose, like the library's other icons:
 * the barrel does not export it and the button around it carries the accessible name. It declares
 * no size; the control that holds it sizes it.
 */
export function BookmarkIcon() {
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
      <path d="M4.5 2.5h7a.5.5 0 0 1 .5.5v10.5L8 10.5l-4 3V3a.5.5 0 0 1 .5-.5Z" />
    </svg>
  );
}
