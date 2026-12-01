---
'@calcifer-design/ui': patch
---

A tap on a sheet that fits without scrolling now reaches its button on iOS. The sheet waits out
the few px a finger drifts during a tap before taking the move as a swipe, so a swipe starts 6 px
in, and a drag that starts sideways no longer moves the sheet. Needs `@base-ui/react` 1.9.0 or
later.
