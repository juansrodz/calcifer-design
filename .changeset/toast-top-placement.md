---
'@calcifer-design/ui': minor
---

`ToastRegion` takes `placement` (`'bottom'` by default, or `'top'`; the type is `ToastPlacement`) and reads `--toast-edge-info`, `--toast-edge-success`, `--toast-edge-warning` and `--toast-edge-danger` for each tone's start edge, falling back to today's colour tokens. `Popover` takes `collisionAvoidance`, passed to Base UI's positioner; left out, every component renders as in 0.21.0.
