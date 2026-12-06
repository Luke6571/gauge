# Round 6 ledger

Plan: `2026-12-06-round6-structure.md`. Tasks 1–6 complete (commits e5c9c5c..ec4c088), review fixes 0228765.

## Rulings
- Restore tests live in `moves.test.ts` beside `place` — cost if wrong: none.
- With no saved order, siblings sort by name (as the sidebar shows), and drops are placed in that order — cost if wrong: a drop lands one place off in a never-reordered list.
- `showNote(text)` shares the undo note for refusals and errors — cost if wrong: none.
- The sidebar re-reads the tree after a drop (no optimistic move) — cost if wrong: the row jumps ~0.3 s after the drop.
- The old reorder e2e drags instead of clicking the removed ↑ — cost if wrong: none.
- The "inside" drop indicator is a 1px ring — cost if wrong: cosmetic.
- "Add <kind>" opens the create box limited to that kind — cost if wrong: none.
- Deleting the particle you're on takes you to its parent, or home — cost if wrong: an unexpected landing page.
- The sidebar's list also loads symbols — cost if wrong: a slightly bigger request.
- The outline's e2e was written after the component (its data's unit tests were red first) — cost if wrong: a missed case.
- The outline's open state uses `useSyncExternalStore` (closed on the server) — cost if wrong: none.
- Review Minor 3 (⌘Z while a drop saves undoes the move before) re-graded Important and fixed.

## Final review (Opus): 0 Critical, 3 Important (all fixed, each RED→GREEN)
- Undo refuses when something now inside wouldn't fit the kind it returns to.
- Undo refuses when its old place is gone, writing nothing; it writes only placement columns.
- A drop refuses a target that has gone, or a kind other than the one shown ("That place has changed; try again.").
- ⌘Z says "Still saving…" while a move or drop is being saved.

## Tests
- Unit: 426 (src) + 27 (live DB) pass. Type check clean, lint 0 errors.
- E2E on a production build: 40/44; the 4 failures are setup (3 map tests use a dev-only hook; PDF upload CORS on port 3100). After the fixes, `e2e/structure.spec.ts` 5/5.

## Deferred minors
- The drop indicator can stay on a row edge after moving into a neutrino's middle (where a drop does nothing).
- ⋯ menu: re-focuses its first item when the sidebar re-renders; clicking ⋯ again doesn't close it; no arrow keys; focus doesn't return to ⋯ on Escape.
- Dropping on the bottom edge of an open parent puts it after the parent, while the line shows above its first child.
- The outline lists hadrons then leptons (quarks then neutrinos), not the sidebar's mixed order.
- `Sidebar.tsx` and `UndoHost.tsx` import each other.
- Restore checks then writes without a transaction (only two tabs within milliseconds could race).
