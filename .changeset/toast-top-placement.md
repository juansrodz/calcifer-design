---
'@calcifer-design/ui': minor
---

Two optional additions. Left out, every component renders as in 0.21.0.

- `ToastRegion` takes `placement?: 'bottom' | 'top'`, `'bottom'` by default. At `'top'` the stack hangs from the top edge (below the notch where there is one), peeks and fans out downward, slides in from above, and a toast swipes away up or right; the landmark carries `data-placement`. A toast's start edge also reads `--toast-edge-info`, `--toast-edge-success`, `--toast-edge-warning` and `--toast-edge-danger`, each falling back to the tone's colour token, so an app can recolour a tone from its own class. New stories `Top` and `CustomEdges` show both.
- `Popover` takes `collisionAvoidance`, passed to Base UI's positioner as it is, such as `{ side: 'none', align: 'shift', fallbackAxisSide: 'none' }` to open below the button even when the window is short. Left out, it keeps Base UI's own default, which flips to the other side when the popup does not fit. A new story, `NoSideFlip`, shows it.
