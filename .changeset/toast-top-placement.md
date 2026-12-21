---
'@calcifer-design/ui': minor
---

`ToastRegion` takes `placement?: 'bottom' | 'top'`, `'bottom'` by default. At `'top'` the stack hangs from the top edge (below the notch where there is one), peeks and fans out downward, slides in from above, and a toast swipes away up or right; the landmark carries `data-placement`. A toast's start edge also reads `--toast-edge-info`, `--toast-edge-success`, `--toast-edge-warning` and `--toast-edge-danger`, each falling back to the tone's colour token, so an app can recolour a tone from its own class. Left out, a region renders as in 0.21.0. New stories `Top` and `CustomEdges` show both.
