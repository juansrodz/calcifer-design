# DataGrid Release 5 — Dragging Rows and Files Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `DataGrid` lets the user drop rows onto other rows (a file into a folder) by pointer and
by keyboard, and drop files from the desktop onto the card.

**Architecture:** A grip column (one more system column, after the checkbox and expand columns)
holds a grip button per row. A `GridRowDrag` component wraps the body rows in their own dnd-kit
`DndContext`, the way `GridColumnReorder` wraps the header cells: pointer and keyboard sensors on
the grip, every row a drop target, announcements through dnd-kit's live region in the theme
scope's portal host, and a small floating label. Pure helpers (who is dragged, which row the
keyboard moves to, which collision rule applies) live in their own module with unit tests. File
drops are plain HTML drag events on the card, filtered to drags that carry files, through a
`useFileDrop` hook and an overlay.

**Tech Stack:** React 19, TypeScript, `@tanstack/react-table` 9.2.4, `@tanstack/react-virtual`,
`@dnd-kit/core` ^6.3.1 (already a dependency since release 3), CSS Modules on tokens, vitest + jsdom

- vitest-axe, changesets. No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-04-data-grid-design.md` — "Dragging rows and dropping
files", "Keyboard and screen readers" (forced colours, roving focus, controls in cells), "Non-goals"
(no reordering rows between rows), "Releases" item 5, "Done for each release".

## Base

- Branch `kappa/data-grid-dragging`, worktree `calcifer-design-worktrees/kappa`, cut from library
  main `bc38b6f` (ui 0.19.0: release 4 merged as PR #29).
- The coordinator session ("WBW boss") has this release on its board, tentatively ui 0.20.0; ask it
  for the slot before any merge.
- Two lanes. Lane A (worktree `kappa`): Tasks 1 → 2 → 3. Lane B (worktree `kappa-b`, branch
  `kappa/data-grid-dragging-files` off the same base): Task 4. Lane B merges into `kappa` after
  Task 3's review settles; Task 5 runs on the merged branch.

## Calls made for the maintainer (each can be revisited)

- **Grip column placement.** The grip column comes after the checkbox and expand columns and before
  the app's columns, so the checkbox stays column 1 and the existing index rules hold. The
  alternative (grip first) is a wider refactor of every "checkbox is column 0" rule.
- **Pointer drags start from the grip only**, after 4px of movement, as column grips do. Dragging
  from anywhere on the row would fight row clicks, highlight, text selection and touch scrolling.
- **The overlay label** shows the grabbed row's label, plus a count badge with the total when more
  than one row is dragged.
- **Grips always show** (no hover reveal), for touch and keyboard users.

## Global Constraints

- No new runtime or dev dependency; `bun.lock` does not change. If `bun install` re-nests
  `@rsbuild/core` under `@calcifer-design/ui`, revert that hunk and confirm with
  `bun install --frozen-lockfile`.
- Peer range stays `react ^19.0.0`; `useEffectEvent` is not used (use `useLatest.ts`).
- No breaking change. New props are optional: `onRowDrop`, `canDropOnRow`, `onFilesDrop`.
  `DataGridLabels` gains keys (a type addition; say so in the changeset).
- A grid that sets none of the new props looks and behaves exactly as in 0.19.0: no grip column, the
  same `aria-colcount`, no drag handlers on the card, no new live region.
- `dragged` is always an array: the selected rows, in the order shown, when the dragged row is
  selected; otherwise that row alone. Dropping onto a dragged row does nothing.
  `canDropOnRow` is never called with a dragged row as its target, and defaults to true.
- Rows are dropped onto rows only, never between them (spec non-goal); nothing moves rows inside
  the grid. The app changes `rows` itself.
- Token-only CSS Modules. Custom properties a stylesheet reads must be declared in a stylesheet, or
  listed in `UI_INLINE_PROPERTIES` in `packages/ui/test/dist/ui-dist.test.ts`.
- Every portal (dnd-kit's live region, the floating label) goes into `usePortalContainer()`, with the
  containing-block offset fix `GridColumnReorder.tsx` already exports
  (`containingBlockOffsetOf`, `subtractContainingBlockOffset`).
- Forced colours: the grip, the drop-target outline, the faded dragged rows, the floating label and
  the file overlay stay visible (system colours under `@media (forced-colors: active)`).
- Every user-visible string is a `DataGridLabels` key with an English default; strings with values
  are functions.
- No single-letter identifiers, arrow-function parameters and loop variables included (dnd-kit's
  `x`/`y` take the existing `eslint-disable id-length` pattern from `GridColumnReorder.tsx`).
- Comments: 1–2 plain lines, no plan or task ids.
- Commit messages carry no trailer of any kind (no `Co-Authored-By`, no "generated by").
- The machine is shared: run your own test files with `--maxWorkers=2`; run any full suite
  (`bun run check`, a whole-package `vitest run`) under the shared unit lock:
  `/Users/calcifer/Code/whosbringingwhat/.superpowers/locked.sh unit <worktree> bun run check`.
  One Playwright browser at a time (repo-pinned Playwright, `PLAYWRIGHT_SKIP_BROWSER_GC=1`).
- One minor changeset for `@calcifer-design/ui` (Task 5); nothing is pushed, merged or published
  without the user's word.

## Review Focus

1. **Selected rows that are not rendered.** With 200 rows, rows 2 and 150 selected, dragging row 2's
   grip drags both rows (in shown order), though row 150 is virtualised away. Test in Task 3.
2. **The source row scrolls out of the rendered window mid-drag** (pointer auto-scroll, or many
   keyboard moves). The dragged row stays rendered until the drag ends, so the drag and the drop
   still work. Unit test of the pinned set in Task 3; real check in Task 5's browser pass.
3. **The app removes the dragged rows on drop** (files moved into a folder). No error, the drop is
   announced, and focus stays on a cell of the grid (not on `body`). Test in Task 3.
4. **Drags that carry no files** (text or a link dragged within the page) show no overlay and are not
   `preventDefault`ed; moving a file drag across the card's children does not flicker or strand the
   overlay; a drop or a drag leaving the card clears it. Tests in Task 4.
5. **Refused targets.** Over a row `canDropOnRow` refuses, or over a dragged row: no outline, the
   announcement says it cannot drop there, and a drop calls nothing. Test in Task 3.

---

### Task 1: The row-drag model and labels

**Files:**

- Create: `packages/ui/src/components/DataGrid/rowDrag.ts`
- Create: `packages/ui/src/components/DataGrid/rowDrag.test.ts`
- Modify: `packages/ui/src/components/DataGrid/labels.ts`

**Interfaces:**

- Produces:
  - `draggedRowIdsOf(rowId: string, selectedIds: ReadonlySet<string>, shownRowIds: readonly string[]): string[]`
    — the selected ids in shown order when `rowId` is selected, else `[rowId]`.
  - `rowKeyboardCoordinates: KeyboardCoordinateGetter` (dnd-kit) — ArrowDown/ArrowUp move the drag
    to the centre of the next/previous droppable row by its rect's top (rows not yet measured are
    skipped); at the first or last row it stays; every other key returns `undefined`.
  - `rowCollisionDetection: CollisionDetection` — `pointerWithin` when the event has pointer
    coordinates, else `closestCenter`.
  - Labels (keys and English defaults, verbatim):
    - `moveRowsColumn: 'Move'` (the grip column header's name, visually hidden like `expandColumn`)
    - `moveRow: (rowLabel) => \`Move ${rowLabel}\``
    - `moveRowInstructions: 'To drop rows onto another row, press Space to pick them up, use the up and down arrow keys to choose a row, then press Space to drop them or Escape to cancel.'`
    - `draggedRows: (rowLabel, count) => count === 1 ? rowLabel : \`${count} rows\``
    - `rowsPickedUp: (draggedRows) => \`Picked up ${draggedRows}.\``
    - `rowDropTarget: (targetLabel) => \`Over ${targetLabel}.\``
    - `rowNoDropTarget: (targetLabel) => \`Cannot drop on ${targetLabel}.\``
    - `rowsDropped: (draggedRows, targetLabel) => \`Dropped ${draggedRows} on ${targetLabel}.\``
    - `rowMoveCancelled: (draggedRows) => \`Cancelled moving ${draggedRows}.\``

- [ ] **Step 1: Write the failing tests** in `rowDrag.test.ts`:
  - `draggedRowIdsOf('b', new Set(['d', 'b']), ['a', 'b', 'c', 'd'])` → `['b', 'd']`;
    `draggedRowIdsOf('c', new Set(['b']), …)` → `['c']`; a selected id missing from `shownRowIds`
    is left out.
  - `rowKeyboardCoordinates` with three droppable rects at tops 0, 40, 80 (height 40) and the
    collision rect centred on the first: ArrowDown → centre of the second (y 60); ArrowUp from the
    first → `undefined` (nothing moves); ArrowRight → `undefined`.
  - `rowCollisionDetection` picks the row under `pointerCoordinates` when given, and the closest
    centre when `pointerCoordinates` is `null`.
- [ ] **Step 2: Run** `bunx vitest run packages/ui/src/components/DataGrid/rowDrag.test.ts --maxWorkers=2`
      — FAIL (module missing).
- [ ] **Step 3: Implement** `rowDrag.ts` and the label keys (type and defaults in `labels.ts`).
- [ ] **Step 4: Run** the test file again plus `labels`-reading tests in the folder — PASS; `bun run
typecheck` in `packages/ui` clean.
- [ ] **Step 5: Commit** `feat(ui): DataGrid row-drag model and labels`.

### Task 2: The grip column

**Files:**

- Modify: `DataGrid.tsx`, `GridRow.tsx`, `GridHeaderRow.tsx`, `GridFilterRow.tsx`,
  `DataGrid.module.css`, `types.ts`
- Test: `packages/ui/src/components/DataGrid/DataGrid.rowDrag.test.tsx` (new)

**Interfaces:**

- Consumes: Task 1's labels.
- Produces (props on `DataGridProps<Row>` in `types.ts`, with doc comments):
  - `onRowDrop?: (target: Row, dragged: Row[]) => void` — turns on the grip column.
  - `canDropOnRow?: (target: Row, dragged: Row[]) => boolean`
  - `GridRowProps.dragGrip?: ReactNode` — the grip cell's content, rendered by `GridRow` in a cell
    after the checkbox and expand cells (Task 3 fills it with the real grip).
  - The grip column index `dragColumn = (selecting ? 1 : 0) + (expanding ? 1 : 0)`; `columnOffset`
    grows by one when `onRowDrop` is set.

- [ ] **Step 1: Write the failing tests** in `DataGrid.rowDrag.test.tsx`:
  - Without `onRowDrop`: no grip column, `aria-colcount` as before (compare against a grid with the
    same columns), no button named `/^Move Document/`.
  - With `onRowDrop` and selection and expansion on: the column order is checkbox, expand, grip,
    the app's columns; `aria-colcount` grows by one; every grip cell has `aria-colindex` 3; the
    header cell's name is "Move"; each row's grip is a `button` named `Move <row label>`, with
    `tabindex="-1"` until its cell is entered.
  - Keyboard: arrow into the grip cell, Enter (and separately F2) moves focus to the grip; Escape
    returns to the cell.
  - A click on the grip cell (outside the button) is not a row click: `onRowClick` not called, no
    highlight.
  - The filter strip, empty, loading and all-hidden states still span every column (the colSpans
    and leading filter cells include the grip column).
- [ ] **Step 2: Run** the file — FAIL.
- [ ] **Step 3: Implement.** The grip column follows the expand column's pattern: a pinned leading
      cell (`styles.pinnedCell`, a new `styles.dragCell` / `styles.dragHeader`), marked
      `data-toggle-cell`, a `data-drag-column` attribute on the table, and a `--data-grid-drag-size`
      of 1.75rem. Replace the leading-size combination rules with one sum of per-column rooms
      (each `0px` unless its column's data attribute is set), and stick the grip cell at the checkbox
      and expand rooms' sum. Until Task 3, `dragGrip` is a plain grip button (`GripIcon`,
      `aria-label={labels.moveRow(rowLabel)}`, `tabIndex={-1}`).
- [ ] **Step 4: Run** the new file and the folder's existing column, keyboard, selection, expand and
      filter test files (`--maxWorkers=2`) — PASS. Check pinned app columns still stick past the
      leading columns in the `PinnedColumns` story with `onRowDrop` added (a quick Playwright look at
      1280, light).
- [ ] **Step 5: Commit** `feat(ui): DataGrid grip column for row dragging`.

### Task 3: Dragging rows onto rows

**Files:**

- Create: `packages/ui/src/components/DataGrid/GridRowDrag.tsx`
- Modify: `DataGrid.tsx`, `GridRow.tsx`, `DataGrid.module.css`,
  `packages/ui/src/styles/token-reads.test.ts` (pin the forced-colours rules, as release 4 did)
- Test: `DataGrid.rowDrag.test.tsx`

**Interfaces:**

- Consumes: Task 1 (`draggedRowIdsOf`, `rowKeyboardCoordinates`, `rowCollisionDetection`, labels),
  Task 2 (props, `dragGrip`, the grip column).
- Produces:
  - `GridRowDrag` — wraps the body rows inside `<tbody>`; props: the shown rows (id, label,
    original), the selected ids, `canDropOnRow`, `onRowDrop`, `onDragRowChange(rowId | null)` (the
    grid pins that row's entry in the virtualiser, alongside the focused one), labels, children.
  - `useRowDragItem(rowId)` for `GridRow`: the droppable ref for the `<tr>`, the grip's activator
    ref, listeners and attributes, and the row's state: `dragged`, `dropTarget` (over and allowed).
    `GridRow` sets `data-dragged` and `data-drop-target` on the `<tr>`.

- [ ] **Step 1: Write the failing tests** (lay rows out in jsdom by stubbing
      `HTMLTableRowElement.prototype.getBoundingClientRect` from `data-index`, 40px per row, and record
      dnd-kit's live region as `DataGrid.reorder.test.tsx` does):
  - Keyboard (`makeFileRows`: every fourth row from the first is a folder): enter Document 4.pdf's
    grip, Space, ArrowDown, Space → `onRowDrop` called once with `(Folder 5, [Document 4.pdf])`;
    the announcements are, in order, `Picked up Document 4.pdf.`, `Over Folder 5.`,
    `Dropped Document 4.pdf on Folder 5.` (the row a drag starts over, its own, is not announced).
  - Selection (Review Focus 1): 200 rows, rows 2 and 150 selected; drag row 2 onto row 5 →
    `dragged` is `[row 2, row 150]`; the announcement says `Picked up 2 rows.`
  - Refused (Review Focus 5): `canDropOnRow` refuses files as targets; from Document 2.pdf, ArrowDown announces
    `Cannot drop on Document 3.pdf.`, the row gets no `data-drop-target`, and Space there calls
    nothing and announces `Cancelled moving Document 2.pdf.`; `canDropOnRow` is never called with a
    dragged row as the target (assert over every call).
  - Escape during a keyboard drag cancels, announces the cancel, and focus stays on the grip (the
    cell is not left).
  - While dragging, the dragged rows carry `data-dragged`; after the drop nothing does.
  - Removal (Review Focus 3): the app's `onRowDrop` removes the dragged row from `rows`; no error is
    thrown, the drop is announced, and `document.activeElement` is a cell of the grid.
  - The pinned set: while a row is dragged, its entry index is in the virtualiser's pinned indexes
    (unit-level, through whatever function builds the set).
  - `axe` passes on a grid with `onRowDrop` (rows, grips, header).
- [ ] **Step 2: Run** the file — FAIL.
- [ ] **Step 3: Implement** `GridRowDrag` on the `GridColumnReorder` model: `useId` for the context,
      `PointerSensor` with `{ distance: 4 }` and `KeyboardSensor` with `rowKeyboardCoordinates`,
      `rowCollisionDetection`, `measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}` (rows
      the virtualiser renders mid-drag become targets), the accessibility block with the instructions,
      announcements from Task 1's labels and `container` in the portal host. The draggable and the
      droppable of a row share the row id, and the row a drag starts over is not announced as a target. Rows are droppable, not
      sortable: use `useDraggable` on the grip and `useDroppable` on the `<tr>`, keeping dnd-kit's
      `role`, `tabIndex` and `aria-roledescription` off the grip (the R10 reason in
      `ReorderableHeaderCell`). The grip cell claims Escape while dragging, as `ReorderableHeaderCell`
      does. Detail panels and the error row are neither draggable nor droppable. The floating label is
      a `DragOverlay` in the portal host: `GripIcon`, the grabbed row's label, and a count badge when
      `dragged.length > 1`, `aria-hidden`. CSS: dragged rows at reduced opacity, a drop target with a
      2px accent outline inset (`outline-offset` negative so pinned cells do not clip it), the label in
      the column drag copy's style; forced colours use `Highlight` / `CanvasText`; honour
      `prefers-reduced-motion`.
- [ ] **Step 4: Run** the folder's test files (`--maxWorkers=2`) — PASS; typecheck and lint clean.
- [ ] **Step 5: Commit** `feat(ui): DataGrid drops rows onto rows, by pointer and keyboard`.

### Task 4: Dropping files from the desktop (lane B)

**Files:**

- Create: `packages/ui/src/components/DataGrid/useFileDrop.ts`
- Create: `packages/ui/src/components/DataGrid/DataGrid.fileDrop.test.tsx`
- Modify: `DataGrid.tsx`, `DataGrid.module.css`, `types.ts`, `labels.ts` (adds `dropFiles: 'Drop files'`;
  lane A adds the other keys, so the merge joins two label blocks)

**Interfaces:**

- Produces:
  - `onFilesDrop?: (files: File[]) => void` on `DataGridProps<Row>`.
  - `useFileDrop(onFilesDrop: ((files: File[]) => void) | undefined): { over: boolean; handlers: Pick<DOMAttributes<HTMLElement>, 'onDragEnter' | 'onDragOver' | 'onDragLeave' | 'onDrop'> | undefined }`
    — `handlers` is `undefined` without `onFilesDrop`.

- [ ] **Step 1: Write the failing tests** (`fireEvent.dragEnter(card, { dataTransfer: { types:
['Files'], files: [file] } })` works in jsdom):
  - Without `onFilesDrop`: a file drag over the card shows nothing and is not `preventDefault`ed.
  - With it: dragenter with files shows the overlay with the text "Drop files"; dragover is
    `preventDefault`ed with `dropEffect` `'copy'`; drop calls `onFilesDrop` once with the `File[]`
    and hides the overlay.
  - Review Focus 4: a drag whose `types` are `['text/plain']` shows no overlay and its dragover is
    not `preventDefault`ed; dragenter on the card then on a cell, then dragleave from the card, keeps
    the overlay; the matching dragleave from the cell hides it; a drop with an empty `files` list
    hides it and does not call `onFilesDrop`.
  - The overlay is `aria-hidden`, does not take pointer events, and covers the card in the empty
    and loading states too.
- [ ] **Step 2: Run** the file — FAIL.
- [ ] **Step 3: Implement** `useFileDrop` with an enter/leave depth counter (reset on drop and when
      it returns to 0) and the overlay inside the card `<section>` (which becomes `position: relative`):
      a dashed 2px accent border on the card's radius, a faint accent tint, and a centred badge with the
      label. Forced colours: border and badge in `Highlight`.
- [ ] **Step 4: Run** the file and `DataGrid.test.tsx` (`--maxWorkers=2`) — PASS.
- [ ] **Step 5: Commit** `feat(ui): DataGrid takes files dropped from the desktop`.

### Task 5: Stories, exports, docs and the browser pass (after the lane merge)

**Files:**

- Modify: `DataGrid.stories.tsx`, `DataGrid.stories.test.tsx`, `fixtures.ts`,
  `packages/ui/test/dist/ui-dist.test.ts`, `packages/ui/README.md`
- Create: `.changeset/data-grid-dragging.md` (ui minor)

- [ ] **Step 1: Stories** (file-list sample data, `makeFileRows`):
  - `DragRowsToFolders` — client mode, selection on, folders take files (`canDropOnRow`: the target
    is a folder), a drop moves the dragged files out of the list into the folder's count; a
    "Move to…" more-menu item opens a `Dialog` to pick a folder for the snapshot's rows (the
    keyboard and screen-reader alternative the spec names).
  - `DropFiles` — `onFilesDrop` adds the dropped files as rows; an "Upload" button in `actions`
    with a hidden file input is the keyboard path.
  - `ServerDragRows` — server mode with the mock server's delay and a failure switch: a failed move
    shows the app's own error text above the grid and leaves the rows as they were.
- [ ] **Step 2: Story tests** compose each story with axe; one keyboard drop in
      `DragRowsToFolders`; one file drop in `DropFiles`. The dist test checks the new props are typed in
      the built declarations and any new CSS custom property is declared.
- [ ] **Step 3: Docs.** README DataGrid row: rows onto rows, files from the desktop. The changeset
      lists the props, the grip column, the labels added (every key name), and the calls above.
- [ ] **Step 4: Check.** `bun run check` under the unit lock — exit 0, with totals in the report.
- [ ] **Step 5: Browser pass** (Chromium, repo Playwright, one browser): at 1280 and 390, light and
      dark — a pointer drag of two selected rows onto a folder (fade, outline, label with count); a long
      pointer drag with auto-scroll past the rendered rows (Review Focus 2); a keyboard drop; a file drop
      through a synthetic `DataTransfer` dispatched in the page; forced colours (emulated) for the grip,
      outline, label and overlay. Screenshots in the SDD workspace.
- [ ] **Step 6: Commit** `feat(ui): DataGrid dragging stories, docs and changeset`.

## Errata — what the build changed from the plan

1. `rowKeyboardCoordinates` returns the drag's new top-left (the target row's centre minus half the
   drag's height), as dnd-kit's `KeyboardSensor` reads it; the drag's centre lands on the row centre.
2. `draggedRows` formats its count with the grid's number format ("1,200 rows"), as the other count
   labels do; a new `draggedCount` key gives the floating label's badge the same format.
3. The `<tr>` is the draggable node and the grip its activator; `GridRowDrag` takes the rows and a
   `rowLabelOf` function instead of rows with precomputed labels. `GridRow` gets a row-level `drag`
   prop from a `DraggableGridRow` wrapper, so no hook is conditional.
4. While a drag is on, the grip cell claims ArrowUp and ArrowDown as well as Escape, so an arrow
   pressed before dnd-kit listens does not scroll the body; Tab cancels a keyboard drag.
5. A pointer drop counts only inside the visible body (below the header band, inside the scroll
   area); releasing over the header, the footer or outside the card drops nothing.
6. The floating label follows the drag from the grip (a modifier), so it stays at the pointer when the
   grid is scrolled sideways, in both directions.
7. A drop target's edges are drawn on its cells (inset shadows), not as an outline on the `<tr>`.
8. dnd-kit's default measuring is used; rows mounted mid-drag are still measured.
9. File drops ignore any drag that began in the page (a document `dragstart` mark, cleared by
   `dragend`, an outside `drop` or the next pointer event), whatever types the browser lists; a drop or
   dragover a nested or portalled zone already took is left to it.
10. `.card` stays as in 0.19.0; only a grid with `onFilesDrop` gets `position: relative` (and
    isolation) for the overlay.
11. The README is unchanged: its table lists exports, and this release adds none.

Open at the end of the build, for the maintainer:

- Classic (non-overlay) scrollbar gutters count as visible body for a pointer drop.
- The overlay still lights over a nested `Upload` in `actions`, though the files go to the `Upload`.
- The file badge sits at the card's middle, off-screen on a card taller than the viewport.
- Checked in Chromium only: the drop edges, the in-page drag mark and the label placement want one
  look in Safari (iPhone) before release.
