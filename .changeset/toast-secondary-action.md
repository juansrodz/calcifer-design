---
'@calcifer-design/ui': minor
---

A toast can carry a second action, such as Undo beside Add details. `ToastOptions` takes an
optional `secondaryAction` (`{ label, onClick }`), drawn after `action` in the same style; with
both, the two buttons share a row under the text, so the title keeps the full width. Pressing the
second one runs its handler and closes the toast; the first still leaves closing to its handler.
The manager's `add`, `close` and `update` are unchanged, and a toast with one action renders as
before.
