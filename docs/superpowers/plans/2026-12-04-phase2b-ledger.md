# SDD ledger — plan: /Users/mac/claude/Web of Knowledge/docs/superpowers/plans/2026-12-04-phase2b-map.md
Pre-flight: T1 MapNode/collapseGraph → T2 layout + T3 view OK; T2 layoutGraph/savePositionsAction → T3 OK.
Task 1: Ruling: task-done first run failed on a flaky 0003 DB test (two files with equal created_at → random order) — test now gives explicit timestamps; real uploads differ in time — cost if wrong: none.
Task 1: complete (commits 88259b9..7a4fd3c, tests: npm test →              at least ~1.74s faster with isolate: false — reuses workers across files instead of one per file)
Task 2: Ruling: positions saved via lib/map/positions.ts (zod, ≤500 rows, one update per row) instead of inline in actions.ts — testable with the fake DB — cost if wrong: N updates per save (fine for drags).
Task 2: complete (commits 12192b2..7a4fd3c, tests: npm test →              at least ~1.44s faster with isolate: false — reuses workers across files instead of one per file)
Task 2/3: Ruling: replaced ForceAtlas2 with a deterministic nested (radial) layout — FA2 squashed clusters so concepts sat among other topics' concepts, breaking semantic zoom (seen in screenshots); nested circles sized by children keep each subtree together — layout.test "nesting" RED→GREEN — cost if wrong: cross-links don't pull related nodes together (drag to adjust).
Task 3: Ruling: click selects (panel with "Open page" / "Show N inside"), double-click opens the page — click+double-click on the same node would otherwise navigate on the first click — cost if wrong: one extra click to open.
Task 3: Ruling: all nodes stay in the Sigma graph, hidden ones via reducer — Sigma rescales to the visible extent, so adding/removing nodes made the zoom jump — cost if wrong: none.
Task 3: Ruling: node sizes in screen pixels (itemSizesReference "screen") — Sigma 4 defaults to map units, nodes covered the screen — cost if wrong: none.
Task 3: Ruling: cleared auto-saved x/y (pinned=false) of 3 live nodes positioned by the discarded FA2 layout — keeps the new layout consistent; dragged/pinned nodes untouched — cost if wrong: none.
Task 3: complete (commits 7a4fd3c..a6e2cf8, tests: npm test →              at least ~2.20s faster with isolate: false — reuses workers across files instead of one per file)
Task 4: complete (commits 7a4fd3c..a6e2cf8, tests: npx playwright test e2e/map.spec.ts →   1 passed (7.7s))
User report: Dia showed Sigma's 'WebGL 2 is not supported' crash — MapView now checks webgl2 once and shows how to turn graphics acceleration on — map.spec 'without WebGL 2…' RED→GREEN.
Final review: opus reviewer — no Critical; 2 Important.
Final: fixed new nodes landing on saved siblings — layout keeps only pinned positions, no save-on-mount — layout.test "never lands on top of an existing sibling" RED→GREEN, suite 147/147
Final: fixed dragging a node leaving its branch behind — getDraggedNodes = dragGroup; only pinned nodes saved; failed saves alert — view.test "a node's whole branch moves with it" RED→GREEN, suite 147/147
Final: minor (deferred): trackpad jitter during a click can pin a node (no drag distance threshold)
Final: minor (deferred): hover re-adds all edges (split edge-swap and hover effects)
Final: minor (deferred): descendantCounts O(n²); child lists copied per push (O(k²))
Final: minor (deferred): search can jump to a node in an unticked subject
Final: minor (deferred): search box lacks full combobox keyboard support
Final: minor (deferred): map e2e doesn't assert the field↔field merge or edge drop on filter; click/hover/drag untested in browser
Final: minor (deferred): plan text still says FA2 and old radii (code/rulings are authoritative)
Final: Ruling: ghost nodes not loaded/drawn — gap detection is Phase 4; none exist yet — cost if wrong: none now.
Final: Ruling: "expand neighbours" implemented as "Show N inside" (children) — matches plan; cross-link neighbours highlight on hover — cost if wrong: add later.
Final: Ruling: A→B and B→A draw as two overlapping lines — rare, visual only — cost if wrong: slightly thicker line.
