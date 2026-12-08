---
'@calcifer-design/ui': minor
---

A toast can carry a second action, such as Undo beside Add details. `ToastOptions` takes an
optional `secondaryAction` (`{ label, onClick }`), drawn after `action` in the same style;
pressing it runs its handler and closes the toast. The manager's `add`, `close` and `update`
are unchanged, and a toast without it renders as before.
