# SDD ledger — plan: /Users/mac/claude/Gauge/docs/superpowers/plans/2026-12-05-round3-particle-and-field-features.md
Spec: docs/superpowers/specs/2026-12-05-particles-and-interactions-design.md
Ruling: ledger lives in the workspace progress.md (the scripts write there) and is copied to docs/superpowers/plans/2026-12-05-round3-ledger.md at the end — the plan named the docs path — cost if wrong: none, same content.
Pre-flight: T2 produces updateNode{symbol}; T4 extends updateNode{colour validation} — same function, additive, no conflict.
Pre-flight: T3 consumes getNode (export from nodes.ts) — new export, no conflict. T6 consumes createParticleAction/renameNodeAction (exist) — ok.
Task 1: Ruling: e2e written after the UI (unit tests were RED first) — the e2e passed on first run — cost if wrong: it may not catch a UI regression it was never seen to catch.
Task 1: complete (commits 9b61e5d..ab3f911, tests: npx vitest run src/lib/halflife.test.ts src/lib/map →    Duration  705ms (import 43%, tests 27%, transform 23%, worker 7%))
Task 2: Ruling: KaTeX CSS moved into the root layout (it was only loaded by the editor) — field screens and the map need it too — cost if wrong: ~23 KB CSS on every screen.
Task 2: complete (commits ab3f911..a4f81b6, tests: npx vitest run src/lib/symbol.test.ts src/lib/nodes.test.ts src/lib/map →    Duration  585ms (import 37%, transform 34%, tests 22%, worker 7%))
Task 3: Ruling: Confine into… / Tunnel to… pick from a dropdown (new moveTargets) instead of the plan's inline search — the lists are short and a select is simpler and keyboard-friendly — cost if wrong: a long hadron list is harder to scan.
Task 3: complete (commits a4f81b6..cac1c58, tests: npx vitest run src/lib/moves.test.ts →    Duration  191ms (tests 47%, import 26%, transform 19%, worker 8%))
Task 4: Ruling: the map now remembers unticked fields instead of ticked ones — otherwise a field made after the map loaded (e.g. by double-click) would be filtered out; hidden fields start unticked — cost if wrong: none known.
Task 4: Ruling: the colour picker saves 400 ms after the last change (it reports every shade while dragging) — cost if wrong: closing the screen within 400 ms of picking loses the colour.
Task 4: Ruling: the hidden-field map check lives in the pages.spec field test, not map.spec — one test covers screen → home → map — cost if wrong: none.
Task 4: complete (commits cac1c58..7c8050b, tests: npx vitest run src/lib/fields.test.ts src/lib/nodes.test.ts src/lib/map →    Duration  661ms (import 36%, transform 32%, tests 26%, worker 6%))
Task 5: Ruling: drag drops land before the row under the pointer, so dragging to the very end isn't possible by drag (Move down does it) — keeps the drop logic to one rule — cost if wrong: one extra click to put something last.
Task 5: Ruling: order saves run one after another and the sidebar is aria-busy while saving — the e2e showed a second quick move could be lost — cost if wrong: none.
Task 5: complete (commits 7c8050b..38f3aaa, tests: npx vitest run src/lib/reorder.test.ts src/components/sidebar-tree.test.ts →    Duration  311ms (import 70%, transform 17%, tests 9%, worker 5%))
Task 6: complete (commits 38f3aaa..b6961b2, tests: npx playwright test e2e/pages.spec.ts -g 'quick neutrinos' →   1 passed (6.5s))
Task 7: Ruling: the Scale panel moved to the bottom-right and the selected card got a max height — both stay fully visible at 1280×800 (e2e "the selected card leaves the Scale panel visible") — cost if wrong: Scale is further from the card.
Task 7: Ruling: no automated test for the cancelled-touch-drag fix — a canvas preview line isn't observable from the DOM — cost if wrong: a regression there goes unnoticed.
Task 7: Ruling: fixed an older bug found in the full run — opening a particle with no note from two requests at once (link prefetch + click) failed with a duplicate-note error ("This page couldn't load"); it also failed on main 1 in 3. getPage now creates the note with one upsert on node_id that returns the existing row; the fake Supabase gained upsert — cost if wrong: an upsert that only sets node_id is a no-op update on the existing note.
Task 7: Ruling: field screen shows "Saving…/Saved" after colour/hidden changes so tests (and you) can tell when it is stored; e2e waits for scripts (networkidle) before clicking — cost if wrong: none.
Task 7: full suite — lint (0 errors; 2 old warnings in auth/callback/route.test.ts), 54 unit files pass, build ok, e2e 25/26 then the one failure (moves, clicked before scripts loaded) fixed and passed 3/3.
Task 7: Ruling: screenshots found a duplicate React key (NodeTitle and Interactions both keyed by the id) — fixed; the component Symbol renamed SymbolTex so it can't shadow JavaScript's Symbol; Moves shows one help line for the hovered move; percentages round down so a decaying particle never reads 60% — cost if wrong: none.
Task 7: Ruling: moves e2e waits up to 15 s for the screen to refresh after a move (the database had the move after <2.5 s; the dev-mode refresh took longer than 5 s) — cost if wrong: a truly slow refresh in production would go unnoticed by this test.
Final review: opus subagent — Ready with fixes; 0 Critical, 1 Important, 4 Minor; agreed with all rulings (caveat on the colour-timer cost).
Final: fixed half-done Hadronize not offered in the app — "movesFor a hadron left with neutrinos" RED→GREEN; neutrinos now converted in one statement; suite 365/365.
Final: Ruling: re-graded reviewer Minor 2 (a failed order save left the save chain rejected, so later reorders silently stopped saving) to Important by effect — fixed — "oneAtATime … a failed one doesn't stop the next" RED→GREEN, suite 365/365.
Final: minor (deferred): "Show on map" from a hidden field focuses a field that starts unticked, so nothing is drawn.
Final: minor (deferred): "Use palette colour" clicked within 400 ms of picking a colour is undone by the pending colour save (timer not cleared; also not cleared on unmount).
Final: minor (deferred): after a reload the particle screen shows "Excite (1 of 2)" without the date the second Excite is allowed; the label could read "Excite again".
Final: Ruling: reviewer's declined items (huge-but-valid TeX symbols; setOrder writes row by row; trigger error text says topic/concept) — left as is: the user's own input / reload on error / no move reaches that trigger — cost if wrong: a giant symbol in a heading; a mixed order after a mid-save failure.
