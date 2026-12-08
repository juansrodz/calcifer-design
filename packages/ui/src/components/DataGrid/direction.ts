/**
 * Whether the element's computed direction is right to left, whether a `dir` attribute or a
 * stylesheet set it.
 */
export function isRightToLeft(element: Element): boolean {
  return getComputedStyle(element).direction === 'rtl';
}
