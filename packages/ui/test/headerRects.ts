/**
 * jsdom does no layout, so dnd-kit's keyboard sensor would find every column at the same place.
 * Header cell `n` of its row sits at x = n * 100, 100 wide and 40 tall; dnd-kit's overlay, and the
 * copy that fills it, are where the overlay's inline style puts it.
 * Everything else keeps the element size stub's measurements.
 */
export function installHeaderRects(): () => void {
  const elementPrototype = HTMLElement.prototype;
  const measureOther = elementPrototype.getBoundingClientRect;
  elementPrototype.getBoundingClientRect = function getBoundingClientRect(this: HTMLElement) {
    const rectOf = (left: number, top: number, width: number, height: number) =>
      ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
      }) as DOMRect;
    const row = this.parentElement;
    if (this.tagName === 'TH' && row !== null && row.closest('thead') !== null) {
      return rectOf([...row.children].indexOf(this) * 100, 0, 100, 40);
    }
    // dnd-kit measures the overlay's only child, which fills it.
    const overlay = [this, this.parentElement].find(
      (element) => element?.style.position === 'fixed' && element.style.width !== '',
    );
    if (overlay) {
      return rectOf(
        parseFloat(overlay.style.left),
        parseFloat(overlay.style.top),
        parseFloat(overlay.style.width),
        parseFloat(overlay.style.height),
      );
    }
    return measureOther.call(this);
  };
  return () => {
    elementPrototype.getBoundingClientRect = measureOther;
  };
}
