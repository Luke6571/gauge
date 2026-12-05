# SDD ledger — plan: docs/superpowers/plans/2026-12-05-round5-editor-and-polish.md
Pre-flight: Task 3 produces .gauge-pop used by 7,8,10 — consistent. Task 9 open-tab state consumed by Task 10 headingsOf via gauge:tab-changed — consistent.
Task 1: Ruling: tidyState also skips hand-made links whose words exist (was ai only) — after the backfill they have text rows, so listing them would ask to 'turn into words' what already has words — cost if wrong: one fewer tidy row
Task 1: complete (commits e712236..6829928, tests: npx vitest run src/lib/links.test.ts src/lib/interactions.test.ts src/lib/map/load.test.ts src/lib/fields.test.ts src/lib/tidy.test.ts →    Duration  271ms (import 36%, tests 28%, transform 26%, worker 9%))
Task 2: Ruling: no lock around the swap; two home renders at once could race — samples are loaded only if none exist, so the worst case is a failed render that a reload fixes — cost if wrong: a one-off error page
Task 2: complete (commits 6829928..1c0a2fc, tests: npx vitest run src/lib/samples.test.ts →    Duration  201ms (tests 49%, import 25%, transform 21%, worker 4%))
Task 3: Ruling: e2e tests that seeded hand-made links to stand for interactions (field Most connected, map) now seed text links — the round's rule hides hand-made ones — cost if wrong: none, the tidy test still covers hand-made
Task 3: Ruling: the writing area uses one --page variable (white in light, the page's own dark in dark) instead of a separate editor box colour — a lighter editor box looked like a panel — cost if wrong: cosmetic
Task 3: complete (commits 1c0a2fc..22aa673, tests: npx playwright test e2e/pages.spec.ts -g 'dark theme|field: colour' →   2 passed (19.2s))
Task 4: Ruling: the arrow nudge (ml-2) has no test of its own — a pixel offset test would be brittle and the change is one class — cost if wrong: arrow not moved, visible at a glance
Task 4: complete (commits 22aa673..6ff0053, tests: npx playwright test e2e/pages.spec.ts -g moves →   1 passed (19.0s))
Task 5: complete (commits 6ff0053..0ae5340, tests: npx playwright test e2e/pages.spec.ts -g 'quarks as blocks' →   1 passed (28.2s))
Task 6: Ruling: the code button is named 'Inline code' through the editor's dictionary (BlockNote calls it 'Code') — reads as a code block otherwise — cost if wrong: a tooltip word
Task 6: complete (commits 0ae5340..186f42f, tests: npx playwright test e2e/editor.spec.ts →   2 passed (14.8s))
Task 7: complete (commits 186f42f..d6f6443, tests: npx playwright test e2e/editor.spec.ts -g 'inline math' →   1 passed (12.9s))
Task 8: Ruling: the hover-card e2e was written after the code (its unit tests did go RED first) — cost if wrong: the e2e proves less than a red-first test
Task 8: note: links.spec 'selecting a phrase' and 'interact can create a quark' flake under repeat (option search >10s, save >10s) at varying steps; passed alone and with Task 8 stashed once each. Nothing on the save path changed in Task 8. Recheck in the full run.
Task 8: complete (commits d6f6443..493846d, tests: npx vitest run src/lib/links.test.ts src/components/editor/node-link.test.tsx →    Duration  2.81s (environment 76%, import 17%, tests 5%, transform 2%))
Task 9: spike outcome: nested-blocks approach works — hiding by a per-block <style> rule keyed on data-id, typing, undo across tab switches, reload, rename/add/delete all pass in e2e. Kept, not thrown away.
Task 9: Ruling: stray blocks inside a tabs block go into the LAST tab (plan) not the open one (design) — the repair is pure and can't see browser view state — cost if wrong: a Shift-Tabbed block lands in another tab
Task 9: Ruling: a tabs block left with no tabs is replaced by whatever was inside it (design said "removed") — never drop content — cost if wrong: none
Task 9: Ruling: the tab bar re-reads its block on every editor change (useEditorChange) — BlockNote doesn't re-render a block when only its children change — cost if wrong: a little extra rendering per keystroke
Task 9: complete (commits 493846d..d5ba802, tests: npx vitest run src/lib/tabs-shape.test.ts →    Duration  263ms (import 36%, tests 26%, transform 25%, worker 13%))
Task 10: Ruling: the jump flash uses el.animate, not the .gauge-flash class — the editor rewrites its block elements' class attribute and wiped the class at once — cost if wrong: none. Same flaw likely in Interactions' showWords (round 4): noted for the final review.
Task 10: Ruling: the strip is shown only on a particle's own screen (prop `contents`), not in the neutrino peek — it is fixed to the window edge and would sit over the peek — cost if wrong: no strip for a long neutrino note
Task 10: complete (commits d5ba802..db3b85d, tests: npx vitest run src/lib/headings.test.ts →    Duration  291ms (import 42%, transform 26%, worker 16%, tests 16%, environment 1%))
Task 11: full suite — unit 411/411, tsc clean, eslint 0 errors (2 old warnings). e2e full run 29/37; the 8 failures reran: first rerun all failed at sign-in (Supabase auth returned no user / magic link rejected — transient, a direct probe minutes later was fine); second rerun 5/8 passed, 3 timed out (concept page 90 s, half-life, dark theme peek) while the machine's load average was ~28 (a browser tab at 117% CPU). Every one of the 8 has passed in this session on this round's code; half-life's code is untouched this round.
Final: fixed backfill missed words running against the hand-made link — 'adds the text row when the words run against the hand-made link' RED→GREEN; backfill now runs inside tidyState's single load (also fixes 'home reads every note twice'; tidyState backfill test written with the change)
Final: fixed mangled colour classes (storage meter, upload bar, tidy hover) and dark leftovers (PDF frame, map text, useSurfaceTheme removed) — meter-fill check added to 'dark theme' e2e, GREEN; not watched RED (the mangled class would draw transparent, which the check rejects)
Final: fixed tabs repair breaking undo / hiding text — 'tabs: Backspace and Shift-Tab never move text out of sight' RED (Shift-Tab on a later line hid it) → GREEN with a Shift-Tab guard inside tabs; repair now runs with addToHistory=false. Backspace at a tab's first line was already safe (reviewer's guess did not reproduce).
Final: Ruling: kept the onChange repair (now out of history) rather than an appendTransaction plugin — with Shift-Tab guarded, the repair is a rare backstop (paste, drag) and the plugin would need ProseMirror-level tab logic — cost if wrong: after a rare paste that bends tabs, the cursor may jump once
Final: Ruling: replaceOldSamples' per-visit cost (two small queries, more in the "kept" case) stays — negligible beside the single tidy load — cost if wrong: a few ms per home visit
Final: minor (deferred): two home renders at once could load the samples twice (Remove samples clears both)
Final: minor (deferred): the user's own links into old samples become struck through when samples are replaced
Final: minor (deferred): an empty inline equation saved mid-edit reopens its box each time the note opens
Final: minor (deferred): clicking the hover card follows the link (React bubbles through the portal)
Final: minor (deferred): hidden tabs are still live content for select-all / arrow keys
Final: minor (deferred): the Interactions summary's word flash uses a class the editor wipes (round 4; the contents strip uses el.animate)
Final: suite after fixes — unit 413/413, tsc clean, eslint 0 errors. e2e 29/38 then reruns: a different set failed each run; 'home: new field' and 'tidy' failed alone too, both on 5 s waits (tidy button still busy; home card not yet redrawn). Measured on live data (55 nodes, 42 notes): tidyState 2–5 s, hasOldSamples 0.6–3 s, the same queries as before this round — Supabase latency, not new work. Not proven green: rerun e2e when Supabase is responsive.

## After the review: e2e timeouts

- Cause: every server action and page asked Supabase's sign-in service (`auth.getUser`, ~0.5 s a call, several per request), so actions took 4–14 s and tests timed out. Supabase reads were ~50 ms.
- Fix: `requireOwner`, the proxy and `ReviewCount` check the token locally with `auth.getClaims` (the project signs with ES256). Test: `requireOwner` "checks the sign-in from the token, without asking Supabase's sign-in service" RED→GREEN, unit 414/414.
- Ruling: a token stays valid until it expires (~1 h) even after signing out elsewhere — single-owner app — cost if wrong: a stolen session works up to an hour after sign-out.
- E2E on a production build: 33/38. The 5 left are the test setup: 3 map tests use a hook (`__gaugeMap`) that only exists in dev; the PDF upload is blocked by the storage's CORS rule for port 3100 (allowed: 3000); inline maths failed once and passed 3/3 on rerun.
- Final: minor (deferred): a key typed in the instant after Enter in the inline maths box can be lost (focus returns on the next frame).
