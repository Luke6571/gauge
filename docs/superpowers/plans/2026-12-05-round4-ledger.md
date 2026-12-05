# SDD ledger — plan: /Users/mac/claude/Gauge/docs/superpowers/plans/2026-12-05-round4-text-first-interactions.md
Spec: docs/superpowers/specs/2026-12-05-text-first-interactions-design.md
Pre-flight: T2 writeNote/highlightLine/ensure* consumed by T3, T6, T7, T8 — same names, ok. T5 Here consumed by T6 (peek) — ok. T6 existingTargets replaces existingTargetIds — T5 must not depend on the old name.
Task 1: Ruling: double-clicking empty space inside a hadron on the map still offers only a quark (neutrinos come from words) — cost if wrong: one less way to make a neutrino.
Task 1: complete (commits 4a9e1ee..741f3c0, tests: npx vitest run src/lib test/db/neutrinos.test.ts →              at least ~964ms faster with isolate: false — reuses workers across files instead of one per file)
Task 2: Ruling: toPlainText stays in src/components/editor/plain-text.ts (it has no client code) and notes.ts imports it there, instead of moving it — cost if wrong: none.
Task 2: complete (commits 741f3c0..502eea4, tests: npx vitest run src/lib/notes.test.ts src/lib/note-blocks.test.ts →    Duration  180ms (import 39%, tests 27%, transform 23%, worker 11%))
Task 3: Ruling: turnIntoWords deletes the hand-made row before writing the words — the text sync adds no row for a pair a hand-made row already joins — cost if wrong: none.
Task 3: Ruling: /tidy also has per-row "Into words" / "Delete" buttons (besides all-at-once) — the e2e runs on the live database and must only touch its own row; useful to the user too — cost if wrong: none.
Task 3: Ruling: removing addInteraction/removeInteraction moves to Task 4 (the Interactions list and map still call them until then) — cost if wrong: none.
Task 3: Ruling: field-sourced hand-made rows are delete-only (fields have no note) — cost if wrong: none.
Task 3: Ruling: the tidy e2e was written after the screen (lib tests were RED first) and passed first time — cost if wrong: weaker proof for the screen.
Task 3: complete (commits 502eea4..9892d81, tests: npx vitest run src/lib/tidy.test.ts test/vocabulary.test.ts →    Duration  216ms (tests 60%, import 19%, transform 14%, worker 7%))
Task 4: Ruling: the block holding the words was already stored (links.evidence.blockId), so an out line jumps to and flashes that block — no new storage — cost if wrong: none.
Task 4: Ruling: summary colours are fixed per kind (strong orange, electromagnetic blue, weak violet), the same in both themes, with the map's line shapes — cost if wrong: colours may need tuning in project 2's dark pages.
Task 4: Ruling: fields show no Interactions summary (they have none of their own); "Most connected" stays — cost if wrong: none.
Task 4: Ruling: the moves e2e now checks Hadronize keeps the neutrino (in the database) and deconfines a second quark; screen-refresh waits raised to 15 s — cost if wrong: none.
Task 4: complete (commits 9892d81..6e795c8, tests: npx vitest run src/lib/interactions.test.ts src/lib/map src/components →              at least ~1.36s faster with isolate: false — reuses workers across files instead of one per file)
Task 5: Ruling: the picker takes searchHadrons/create callbacks (testable); the server action createForInteractAction makes the hadron and quark — cost if wrong: none.
Task 5: Ruling: the Interact e2e was written after the code (unit tests RED first) and passed first run — cost if wrong: weaker proof for the full flow.
Task 5: complete (commits 6e795c8..82ffe48, tests: npx vitest run src/components/editor src/lib/notes.test.ts test/vocabulary.test.ts →              at least ~638ms faster with isolate: false — reuses workers across files instead of one per file)
Task 6: Ruling: a missing neutrino line is added by the editor when the note opens (then saved like any edit), not written by the server on open — a server write raced unsaved typing after a refresh and caused a "changed elsewhere" conflict — cost if wrong: the line appears only once the note is opened in the editor (tidy still does it in bulk).
Task 6: Ruling: an accepted AI suggestion pointing at a neutrino shows as an ordinary link until the next load (its kind isn't known in the editor) — cost if wrong: minor, cosmetic.
Task 6: Ruling: Review Focus 4 for a neutrino under a hadron is not yet tested end-to-end — needs migration 0008 on the live database (awaiting the user's OK); the quark case is tested.
Task 6: Ruling: the peek takes its name from the clicked words before its data loads; e2e waits 15 s for the note (dev-mode server actions are slow) — cost if wrong: a stale name flashes if the words differ from the title
Task 6: complete (commits 82ffe48..a5fe16a, tests: npx playwright test e2e/pages.spec.ts -g 'neutrinos live' →   1 passed (29.1s))
Task 7: Ruling: quark blocks are repaired in the editor on open (with the neutrino lines, one replaceBlocks), not by a server write before render — same race as Task 6 — cost if wrong: a hadron never opened keeps a stale note until it is
Task 7: Ruling: the block's link is only as wide as its title, so the rest of the row can be clicked/selected without opening the quark — cost if wrong: a slightly smaller click target
Task 7: complete (commits a5fe16a..fbc17ad, tests: npx playwright test e2e/pages.spec.ts -g 'holds its quarks' →   1 passed (27.5s))
Task 8: Ruling: sample text stays a string with [[key]] / [[key|words]] marks (parsed into text + highlights) instead of a Seg[] literal — same result, far easier to read and edit — cost if wrong: none beyond the parser, which the tests cover
Task 8: Ruling: the old link meanings (uses, prerequisite_of…) are dropped; text highlights are all "mentions", as for user-written words — cost if wrong: the samples no longer show varied meanings, which nothing displays any more
Task 8: complete (commits fbc17ad..fb9795a, tests: npx vitest run src/lib/samples.test.ts →    Duration  227ms (tests 38%, transform 34%, import 22%, worker 6%))
Task 9: Ruling: the field-description e2e waited a fixed 800 ms before reloading — now polls the database for the saved text — cost if wrong: none, test-only.
Task 9: Ruling: screenshots showed quark blocks as blue browser links and a stray toolbar after the open-time repair — link inherits text colour, no underline; repair puts a plain cursor in the text (pinned in "a hadron holds its quarks as blocks") — cost if wrong: small visual.
Task 9: Ruling: e2e cleanup left families whose children lacked the stamp (parent delete is RESTRICT, errors were ignored) — cleanup now deletes each stamped row's whole subtree leaves-first and throws on error; three leftover test runs cleared from the live database — cost if wrong: a test row could linger.
Task 9: complete (commits fb9795a..dcf974c, tests: npm test →              at least ~3.37s faster with isolate: false — reuses workers across files instead of one per file)
Final review: opus subagent — 0 Critical, 3 Important, 7 Minor.
Final: Ruling: Important 1 (code needs migration 0008 live first) — not a code fix; push needs the user's OK before merge — cost if wrong: creating a neutrino from a hadron fails live.
Final: fixed neutrino made in a sibling's peek got a stray line in the parent — notHighlightedIn + neutrinosNeedingLines tests RED→GREEN, suite 388/388
Final: fixed hadron step hid "New hadron" on any same-name match and showed no field — link-picker "asks which hadron" test RED→GREEN, suite 388/388
Final: minor (deferred): Escape anywhere closes the peek (also when dismissing menus)
Final: minor (deferred): turnIntoWords deletes the hand-made row before writing words; field-target links become "See also: field"
Final: minor (deferred): tidy writes notes without a version check
Final: minor (deferred): field overview doesn't count neutrinos directly under hadrons
Final: minor (deferred): a quark block copied into a non-hadron note shows "Missing particle"
Final: minor (deferred): e2e cleanup error in finally can mask the real test failure
Final: minor (deferred): first Ctrl+Z after opening undoes the repair (comes back on next open)
Final: migration 0008 pushed to live (user approved); e2e 'a hadron can hold neutrinos of its own' passes live.
