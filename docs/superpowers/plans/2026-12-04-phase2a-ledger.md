# SDD ledger — plan: /Users/mac/claude/Web of Knowledge/docs/superpowers/plans/2026-12-04-phase2a-pages-links.md
Pre-flight: T2 searchLinkTargets/LinkTarget → T3 link menu OK; T2 saveNoteAction(noteId,nodeId,…) → T3 NoteEditor must pass nodeId (already a prop) OK; T2 getPage/listBacklinks → T4 OK.
Task 1: complete (commits eb0df71..fc7b341, tests: npm test →              at least ~765ms faster with isolate: false — reuses workers across files instead of one per file)
Task 2: Ruling: saveNote keeps its signature and looks up node_id itself (instead of trusting a client-sent nodeId) — cost if wrong: one extra query per save.
Task 2: Ruling: a hand-made link also promotes a 'rejected' AI row to approved — the user's explicit link wins — cost if wrong: none.
Task 2: complete (commits fc7b341..f5de638, tests: npm test →              at least ~894ms faster with isolate: false — reuses workers across files instead of one per file)
Task 3: Ruling: generic files use BlockNote's default file block (it already handles non-image/non-PDF drops); only pdf is custom — cost if wrong: none.
Task 3: complete (commits f5de638..d42799c, tests: npm test →              at least ~981ms faster with isolate: false — reuses workers across files instead of one per file)
Task 4: Ruling: children are added from the sidebar '+' (window.prompt for the name, then open the new page); no children list on the page — user asked for a single section — cost if wrong: small UX change in design pass.
Task 4: complete (commits d42799c..32d9f37, tests: npm test →              at least ~1.17s faster with isolate: false — reuses workers across files instead of one per file)
Task 5: Ruling: `[[` uses BlockNote's multi-character trigger ("[[") instead of "[" + query check — the single-"[" menu closed on empty results so "[[" never opened — cost if wrong: none (E2E proves it).
Task 5: fixed (found by E2E) newly inserted links rendered as "Page was deleted" — NoteEditor now adds targets picked from [[ to the known-existing set — links.spec RED→GREEN.
Task 5: Ruling: e2e runs with workers: 1 — parallel magic links for the same owner invalidate each other — cost if wrong: slower e2e.
Task 5: Ruling: /pdf menu item merged into BlockNote's "Media" group (groupItems) and viewport meta added — fixes console errors — cost if wrong: none.
Task 5: complete (commits 32d9f37..66049e1, tests: npm test →              at least ~1.17s faster with isolate: false — reuses workers across files instead of one per file)
Final review: opus reviewer — no Critical; 4 Important.
Final: fixed save failing forever after a linked page is deleted — links.test "skips links whose target page was deleted" RED→GREEN, suite 115/115
Final: fixed Phase 1 node-level files hidden after 2a — migration 0003 appends them to the page as pdf/image/file blocks — files-search.test RED→GREEN, suite 115/115
Final: fixed purge deleting files another page still shows (copied blocks) — note_referencing_file + releaseFiles re-attaches instead — notes.test "files shared between pages" RED→GREEN, suite 115/115
Final: fixed link search reading every page on each keystroke — SQL search_headings + 150 ms debounce — files-search.test + notes.test RED→GREEN, suite 115/115
User change: "[[" replaced by select text → "↗ Page" toolbar button → LinkPicker (prefilled with the selection) — link-picker.test + links.spec RED→GREEN.
Final: minor (deferred): schema comment says "first match" but BlockNote 0.57 is last-match-wins (works because */* never matches)
Final: minor (deferred): dropped PDF shows "Click to add a PDF" during upload; upload errors silent
Final: minor (deferred): pasted links to other pages render as "deleted" until reload
Final: minor (deferred): link sync writes every link on each save (N+5 queries)
Final: minor (deferred): getPage creates on render — two tabs on a brand-new page can collide
Final: minor (deferred): sidebar remounts/flickers on each navigation (AppShell per page, not a layout)
Final: minor (deferred): backlinks include all approved link types, not just mentions (matters in 2b/3)
Final: minor (deferred): migration 0002 ordering/array-type robustness; e2e cleanup gaps; multi-tab insert races
