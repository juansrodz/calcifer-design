---
'@calcifer-design/ui': patch
---

A `Dialog` with `closeHidden` whose body scrolls now opens with focus on the first control inside
the body, not on the body. The scrolling body is a Tab stop, so it came first and took the opening
focus from a close button the dialog draws itself. A body that holds no control still takes the
focus, as before.
