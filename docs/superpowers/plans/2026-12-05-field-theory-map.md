# Field-theory map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Sigma map with Gauge's own canvas renderer that draws pages as fields, hadrons, quarks, leptons and neutrinos, links as Feynman-diagram interactions on a rippling nested grid, with a dark/light theme.

**Architecture:** Pure, unit-tested modules in `src/lib/map/` decide *what* is on the map (particle kinds, interaction kinds, hadron sizes, Feynman paths, grid levels, camera, hit testing). One canvas component (`FieldCanvas`) draws a `Scene` each frame and turns pointer input into camera moves, hover, select, open and drag. `MapView` keeps the existing state (zoom depth, filters, search, selection, pinned positions) and the overlay panels. The theme is a cookie read by the root layout and written by a toggle.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Canvas 2D, Supabase/Postgres, Vitest (+ PGlite for SQL), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-field-theory-map-design.md` (reference mockup with the exact maths: `docs/superpowers/specs/assets/2026-12-05-field-map-mockup.dc.html` — its `feyn()`, `warp()`, hadron/quark/neutrino placement and colours are what Tasks 5 and 7 port).

## Global Constraints

- Before writing Next.js code read the relevant guide in `node_modules/next/dist/docs/` (AGENTS.md: this Next.js has breaking changes; `cookies()` is async).
- No new runtime dependencies. Remove `sigma` and `graphology` (+ `graphology-types`) once nothing imports them.
- Fonts via `next/font/google`: STIX Two Text → `--font-serif`, IBM Plex Sans → `--font-sans`, IBM Plex Mono → `--font-mono`.
- Theme cookie `gauge-theme`, values `dark` | `light`, default `dark`, 1 year.
- Dark tokens: bg `#080B11`, ink `#E6E9EF`, muted `#8E96A8`. Light: bg `#F4F3EE`, ink `#15171D`, muted `#575D6B`.
- Field colours, no violet. Dark: `#4FC3E0 #F0A43A #5FCB8E #F27D66 #6FA8FF #E5C452 #4FD1B5 #EE8FB0`. Light: `#0B7895 #A8620A #1C7F4E #BF4430 #2F5FC4 #8A6D00 #0E7C68 #B0476F`.
- Scale names in the UI: Fields, Hadrons, Particles, Neutrinos. Interaction names: Strong, Electromagnetic, Weak, Higgs. The map panel says "Interactions", never "Links".
- Ripple constants (screen px): field a = 28·energy, λ = 22, decay = 105; hovered page a = 16, λ = 13, decay = 60; phase speed 3.7 rad/s. At most 12 ripple sources.
- Animation runs only while the tab is visible and `prefers-reduced-motion` is not `reduce`; otherwise draw once per change.
- Pages and Review are not restyled in this phase: `AppShell` keeps a light surface in both themes.
- Plain user-facing copy, same voice as today's map.

## Review Focus

1. Empty map, a field with no topics, a topic with no concepts → no crash; a hadron with 0–1 quarks still has a sensible radius (min 60 world units). Tests in Tasks 3 and 4.
2. A quark dragged (pinned) far from its topic → the hadron grows to enclose it (radius from actual positions, not the seed ring). Test in Task 4.
3. Links whose ends merge into the same visible page, or into a field at Hadrons scale and finer, or into a filtered-out field → no interaction drawn, no crash. Test in Task 3.
4. A big map (600 pages) → scene builds fast and the vacuum never uses more than 12 ripple sources. Test in Task 5 (`rippleSources` cap) and Task 3 (600-node build under 50 ms).
5. Reduced motion or hidden tab → nothing animates; the map still draws and responds. e2e in Task 8 (`data-animating="false"` under `reducedMotion: "reduce"`).

---

### Task 1: Leptons — a concept may sit directly under a field

**Files:**
- Create: `supabase/migrations/0005_leptons.sql`
- Modify: `src/lib/nodes.ts` (createNode), `src/app/actions.ts:22-27` (createNodeAction), `src/components/Sidebar.tsx` (add buttons)
- Test: `test/db/schema.test.ts`, `src/lib/nodes.test.ts`

**Interfaces:**
- Produces: `createNode(sb, { title: string; parentId?: string | null; level?: NodeLevel }): Promise<GraphNode>`; `createNodeAction(title: string, parentId: string | null, level?: NodeLevel)`; `allowedChildLevels(parent: NodeLevel): NodeLevel[]` in `src/lib/levels.ts` (`field → ["topic","concept"]`, `topic → ["concept"]`, `concept → ["detail"]`, `detail → []`).

- [ ] **Step 1: Write the failing tests.** In `test/db/schema.test.ts` replace "rejects a concept directly under a field" with `it("accepts a concept directly under a field (a lepton)")` → resolves; add `it("still rejects a detail directly under a field")` → rejects `/level/i`; add `it("still rejects a topic under a topic")` → rejects. In `src/lib/nodes.test.ts`: `allowedChildLevels("field")` equals `["topic","concept"]`; `createNode` with a field parent and `level: "concept"` inserts level `concept`; with a topic parent and `level: "topic"` throws `/cannot sit under/`; no `level` keeps today's behaviour (`childLevel`).
- [ ] **Step 2: Run** `npx vitest run test/db/schema.test.ts src/lib/nodes.test.ts` — Expected: the new cases FAIL.
- [ ] **Step 3: Implement.** `0005_leptons.sql`: `create or replace function check_node_level()` identical to 0001's except the level check also passes when `new.level = 'concept' and parent_level = 'field'` (keep the same error messages). `allowedChildLevels` in `levels.ts`; `createNode` uses `input.level ?? childLevel(parent)` and throws `Error("A ${level} cannot sit under a ${parent.level}")` when not in `allowedChildLevels`. `createNodeAction` passes `level` through. Sidebar: field rows get a second hover button, `aria-label="Add concept to {title}"`, label "+ concept", calling `add(item, "concept")`; the existing "+" keeps `Add topic to {title}`.
- [ ] **Step 4: Run** the same tests — Expected: PASS. Then `npm test` — all green.
- [ ] **Step 5: Commit** `feat(levels): allow a concept directly under a field (leptons)`. Tell the user the real database needs `npx supabase db push` (README) — do not run it without their OK.

### Task 2: Theme, fonts and header

**Files:**
- Create: `src/lib/theme.ts`, `src/lib/theme.test.ts`, `src/components/ThemeToggle.tsx`, `src/components/use-theme.ts`
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, `src/components/AppShell.tsx`, `src/components/ReviewCount.tsx` (badge look), `src/lib/map/layout.ts` (move palette out)

**Interfaces:**
- Produces: `type Theme = "dark" | "light"`; `THEME_COOKIE = "gauge-theme"`; `readTheme(v: string | undefined): Theme`; `FIELD_COLOURS: Record<Theme, string[]>`; `colourForField(index: number, theme: Theme): string`; `MAP_TOKENS: Record<Theme, { bg; ink; muted; border; chip; panel; lattice: string }>` (values from the mockup's `t`); `useTheme(): Theme` (client hook: `useSyncExternalStore` on `document.documentElement.dataset.theme` via `MutationObserver`); `<ThemeToggle />` (button, `aria-label` "Switch to light theme" / "Switch to dark theme", sets cookie + `data-theme`).

- [ ] **Step 1: Failing tests** in `theme.test.ts`: `readTheme(undefined) === "dark"`, `readTheme("light") === "light"`, `readTheme("x") === "dark"`; `colourForField(9, "dark") === FIELD_COLOURS.dark[1]`; no colour in either list has hue in 250°–300° (violet) — compute hue from hex in the test.
- [ ] **Step 2: Run** `npx vitest run src/lib/theme.test.ts` — FAIL.
- [ ] **Step 3: Implement** `theme.ts` with the Global Constraints values; delete `PALETTE`/`colourForField` from `layout.ts` and update importers. `layout.tsx`: fonts as above, `<html data-theme={readTheme((await cookies()).get(THEME_COOKIE)?.value)}>`, header per the mockup (vertex wordmark in serif, Map / Review / Storage, `ThemeToggle` at the right; search stays inside the map panel). `globals.css`: `[data-theme=dark]` / `[data-theme=light]` set `--bg --ink --muted --border --chip --panel`; body uses them; `--font-sans/serif/mono` wired into `@theme`. `AppShell` root gets `bg-white text-neutral-900` so pages stay light.
- [ ] **Step 4: Run** `npx vitest run src/lib/theme.test.ts` and `npm run lint` — PASS.
- [ ] **Step 5: Commit** `feat(theme): dark/light theme, physics-paper fonts, restyled header`.

### Task 3: The particle model (pure)

**Files:**
- Create: `src/lib/map/physics.ts`, `src/lib/map/physics.test.ts`

**Interfaces:**
- Consumes: `collapseGraph`, `fieldOf`, `depthOf`, `Depth`, `MapNode`, `MapLink` from `collapse.ts`; `descendantCounts` from `view.ts`.
- Produces:
  - `type Particle = "field" | "hadron" | "quark" | "lepton" | "neutrino"`
  - `type InteractionKind = "higgs" | "strong" | "weak" | "em"`
  - `particleOf(n: MapNode, byId: Map<string, MapNode>): Particle` (topic → hadron; concept → quark if parent is a topic, else lepton; detail → neutrino)
  - `interactionKind(a: SceneNode, b: SceneNode): InteractionKind` (rules in spec table, in order higgs, weak, strong, em)
  - `type SceneNode = MapNode & { particle: Particle; x: number; y: number; field: string; fieldIndex: number; energy: number /* 0..1 */; radius: number /* world units; hadrons and field regions, else 0 */ }`
  - `type SceneInteraction = { key: string; source: string; target: string; kind: InteractionKind; weight: number }`
  - `type Scene = { depth: Depth; regions: SceneNode[]; nodes: SceneNode[]; interactions: SceneInteraction[]; visibleCount: number }`
  - `buildScene(input: { nodes: MapNode[]; links: MapLink[]; positions: Map<string, { x: number; y: number }>; radii: Map<string, number>; depth: Depth; expanded: Set<string>; fields: Set<string> | null; kinds: Set<InteractionKind> | null }): Scene`

- [ ] **Step 1: Failing tests** (small fixture: 2 fields, topics, concepts incl. one lepton, details, links):
  - `particleOf` returns each of the five kinds.
  - depth 0: `nodes` are only fields, `regions` empty, a concept→concept link across fields becomes one `higgs` interaction with `weight` = number of merged links.
  - depth 1: fields move to `regions` (radius > 0), hadrons in `nodes`; a link from a quark to a lepton is dropped (lepton merges into a field); hadron↔hadron link is `em`.
  - depth 2: quark↔quark same topic `strong`; quark↔lepton `em`; quarks in different topics `em`.
  - depth 3: every visible detail has a `weak` interaction to its parent; a detail↔quark link is `weak`.
  - links merging to the same node, or to a field hidden by `fields`, produce nothing; `kinds = new Set(["strong"])` keeps only strong.
  - empty input → empty scene; 600 generated nodes build in < 50 ms.
  - `energy` is in [0,1], larger for a node with more descendants.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/physics.test.ts` — FAIL.
- [ ] **Step 3: Implement** on top of `collapseGraph(nodes, links, { depth, expanded, fields, types: null })`; at depth ≥ 1 drop edges touching a field and move fields to `regions` (radius = max distance from field to its visible descendants + 120, min 300); add the detail→parent weak pairs from `hierarchy`; merge duplicates by sorted key; `energy = log2(1 + descendants) / log2(1 + max descendants)`; `fieldIndex` = index of the field among fields sorted by title.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(map): particle and interaction model`.

### Task 4: Hadrons enclose their quarks; neutrinos point outward

**Files:**
- Modify: `src/lib/map/layout.ts`, `src/lib/map/layout.test.ts`

**Interfaces:**
- Produces: `hadronRadii(nodes: MapNode[], positions: Map<string, { x: number; y: number }>): Map<string, number>` (topic id → max distance to its concept children + 28, min 60).
- Changes `seedPositions`: details of a concept whose parent is a topic are placed on an arc centred on the direction topic→concept, ±0.6 rad, at `RADIUS[3]` + 6 from the concept.

- [ ] **Step 1: Failing tests:** radius of a topic with no concepts is 60; with seeded concepts every concept lies inside its radius; a pinned concept 500 units away gives radius ≥ 528; every unpinned detail of a quark is farther from the topic centre than its concept.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/layout.test.ts` — FAIL.
- [ ] **Step 3: Implement** as described (keep existing tests passing).
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(map): hadron radii and outward neutrinos`.

### Task 5: Drawing maths — Feynman lines and the vacuum

**Files:**
- Create: `src/lib/map/feynman.ts`, `src/lib/map/feynman.test.ts`, `src/lib/map/vacuum.ts`, `src/lib/map/vacuum.test.ts`

**Interfaces:**
- Produces:
  - `type Shape = "photon" | "gluon" | "zigzag" | "scalar"`; `SHAPE_OF: Record<InteractionKind, Shape>` = `{ em: "photon", strong: "gluon", weak: "zigzag", higgs: "scalar" }`
  - `feynPoints(shape: Shape, x1: number, y1: number, x2: number, y2: number, trim: number): [number, number][]` — screen-space points; port of the mockup's `feyn()` (photon amplitude 4.2 px, wavelength 11 px, eased ends; gluon loops b = 4.2 px, one loop per 9 px; zig-zag 5 px step, ±4 px; scalar straight — dashing is the renderer's job).
  - `gridLevels(pxPerUnit: number): { step: number; alpha: number }[]` — steps are `4^n` world units; a level's alpha rises from 0 at 10 px screen spacing to 1 at 160 px, and falls back to 0 between 640 px and 1280 px; return levels with alpha > 0.02, coarsest first.
  - `type RippleSource = { x: number; y: number; a: number; lam: number; dec: number }` (screen px)
  - `rippleSources(fields: { x: number; y: number; energy: number }[], hover: { x: number; y: number } | null, view: { w: number; h: number }): RippleSource[]` — fields within 300 px of the viewport, nearest the centre first, hover last, max 12.
  - `warp(x: number, y: number, sources: RippleSource[], phase: number): [number, number]` — port of the mockup's `warp()`.

- [ ] **Step 1: Failing tests:** for each shape the first point is the trimmed start and the last the trimmed end (±0.5 px); photon offsets never exceed 4.3 px; gluon has at least one point that steps backwards along the line; zig-zag offsets alternate sign; a line shorter than `2·trim` returns 2 points. `gridLevels(k)` and `gridLevels(4k)` give the same alpha list (self-similar); never more than 4 levels; alphas in (0,1]. `rippleSources` caps at 12 and drops far-off fields; `warp` with no sources returns the input; displacement 400 px from a source is < 1 px.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/feynman.test.ts src/lib/map/vacuum.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(map): Feynman line shapes and nested rippling grid`.

### Task 6: Camera and hit testing

**Files:**
- Create: `src/lib/map/camera.ts`, `src/lib/map/camera.test.ts`

**Interfaces:**
- Produces:
  - `type Camera = { cx: number; cy: number; k: number }` (world centre, px per world unit)
  - `fitCamera(points: { x: number; y: number }[], w: number, h: number): Camera` (90 % of the smaller side; empty → `{0,0,1}`)
  - `toScreen(c: Camera, x: number, y: number, w: number, h: number): [number, number]`, `toWorld(c, sx, sy, w, h): [number, number]`
  - `zoomAt(c: Camera, sx: number, sy: number, factor: number, w: number, h: number, kMin: number, kMax: number): Camera` (the world point under the cursor stays put)
  - `ratioOf(c: Camera, fit: Camera): number` = `fit.k / c.k` (feeds the existing `depthForRatio`)
  - `wheelFactor(deltaY: number): number` = `Math.exp(-deltaY * 0.0015)`
  - `hitTest(scene: Scene, c: Camera, sx: number, sy: number, w: number, h: number): string | null` — priority neutrino, quark/lepton, field core (depth 0), hadron (inside its circle); point radii 10 px for particles, 22 px for field cores.

- [ ] **Step 1: Failing tests:** `toWorld(toScreen(p))` round-trips; `zoomAt` keeps the cursor's world point fixed and respects limits; three `wheelFactor(-300)` steps from the fit camera reach ratio < 0.3 (the e2e relies on this); `hitTest` picks a quark over the hadron containing it, a hadron when clicking empty space inside it, `null` outside everything.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/camera.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(map): camera and hit testing`.

### Task 7: The canvas renderer

**Files:**
- Create: `src/components/map/draw.ts`, `src/components/map/FieldCanvas.tsx`

**Interfaces:**
- Consumes: everything from Tasks 2–6.
- Produces:
  - `drawScene(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, view: { w: number; h: number; dpr: number }, look: { theme: Theme; tokens: typeof MAP_TOKENS.dark; fonts: { serif: string; sans: string; mono: string } }, state: { focus: string | null; neighbours: Set<string> | null; phase: number; time: number }): void`
  - `<FieldCanvas />` with props: `scene: Scene`, `onCamera(ratio: number)`, `onHover(id: string | null)`, `onSelect(id: string | null)`, `onOpen(id: string)`, `onDrag(id: string, dx: number, dy: number, done: boolean)` (world units), and a ref handle `{ animateTo(x: number, y: number, ratio: number): void; reset(): void }`. The canvas element has `data-animating`.

- [ ] **Step 1: Implement `drawScene`** in this order, each a small function, following the mockup: vacuum (grid levels warped by ripples, colour `tokens.lattice`) → field regions / field cores → hadrons (tinted fill; at depth 1 crisp 1.6 px ring, name centred, "N quarks"; at depth ≥ 2 a blurred ring via `shadowBlur` (not `ctx.filter`, Safari) + dotted ring and the name outside upper-left) → interactions (`feynPoints`, ink colour at 0.55; strong in the field colour at 0.8; dashed Higgs; width +0.9 per extra merged link, max +2.7; `×n` tag) → focus ripple rings (3 rings, 3.6 s cycle, 1.2 s apart) → quark dots orbiting at depth 1 → neutrinos, leptons, quarks with labels and symbols → hadron labels → field cores' labels. Non-neighbours of the focus at 0.25 opacity, interactions not touching it at 0.12; touching ones in the focus's field colour. Skip anything more than 200 px off-screen. Canvas sized by `devicePixelRatio`.
- [ ] **Step 2: Implement `FieldCanvas`**: `ResizeObserver` → size; camera starts at `fitCamera` of scene positions; `requestAnimationFrame` loop capped at 30 fps only while animating (visible tab, no reduced motion, `matchMedia` listener), else redraw on change; pointer: down on a node → drag (pointer capture; `onDrag` with world deltas; a drag over 3 px suppresses the click), else pan; wheel → `zoomAt(wheelFactor)` at the cursor with `kMin = fit.k / 2`, `kMax = fit.k * 60`, `preventDefault` (non-passive listener); move → `hitTest` → `onHover`; click → `onSelect`; double-click → `onOpen`; fonts read from the CSS variables once `document.fonts.ready` resolves (then redraw).
- [ ] **Step 3: Run** `npx tsc --noEmit` and `npm run lint` — no errors.
- [ ] **Step 4: Commit** `feat(map): canvas renderer for the field`.

### Task 8: MapView on the new renderer; Sigma removed

**Files:**
- Modify: `src/components/map/MapView.tsx` (rewrite), `e2e/map.spec.ts`, `package.json` (remove `sigma`, `graphology`, `graphology-types`)

**Interfaces:**
- Consumes: `buildScene`, `layoutGraph`, `hadronRadii`, `FieldCanvas`, `useTheme`, `dragGroup`, `searchNodes`, `ancestorsOf`, `savePositionsAction`.
- Keeps for tests: container `data-testid="map"` with `data-depth`, `data-visible` (= `scene.visibleCount`), `data-edges` (= `scene.interactions.length`); add `data-particles` (comma list of particle kinds present, sorted) and `data-interactions` (sorted kinds present). Field filter checkboxes named by field title; searchbox "Search the map"; region "Selected" with "Open page".

- [ ] **Step 1: Update `e2e/map.spec.ts`:** delete the WebGL-2 test; in the main test add a lepton (`makeNode(..., "concept", phys)` — `makeNode` must accept it after Task 1) and after zooming to depth ≥ 2 expect `data-particles` to contain `lepton` and `quark`; at depth 0 expect `data-interactions` to equal `higgs`. New test: click "Switch to light theme" → `html` has `data-theme="light"`, survives reload. New test with `page.emulateMedia({ reducedMotion: "reduce" })` → the canvas has `data-animating="false"` and hovering a page still opens the hover card.
- [ ] **Step 2: Run** `npx playwright test e2e/map.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Rewrite `MapView`:** positions state = `layoutGraph(nodes)` (drag updates it with `dragGroup`, saves pinned rows on drag end exactly as today, same failure message); `radii = hadronRadii(...)`; `scene = buildScene(...)` memoised; panels styled with the CSS variables: top-left search + Fields (checkboxes with colour dots and page counts), bottom-left Interactions (four checkboxes with a small line drawn by `feynPoints` in an inline SVG) + Pages key (hadron, quark, lepton, neutrino), right-middle Scale (four buttons that `animateTo` the ratios 1, 0.45, 0.2, 0.08 and −/+ buttons), hover card (kind as "Hadron · topic" / "Quark · concept" / "Lepton · concept" / "Neutrino · detail" / "Field", path "in A › B", "Open page"), "Selected" region as today with its "Show N inside" button and the link types of its approved links. Empty-map message stays. Remove the `noWebgl` branch. `npm uninstall sigma graphology graphology-types`.
- [ ] **Step 4: Run** `npx playwright test e2e/map.spec.ts` and `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(map): field-theory map on Gauge's own renderer; drop Sigma`.

### Task 9: Whole-app check

- [ ] **Step 1:** `npm run lint && npm test && npm run build && npm run e2e` — all pass (report any failure with its output).
- [ ] **Step 2:** In the browser pane open `/map` (dev server via `.claude/launch.json`), step through all four scales in both themes, hover, drag a quark, search, open a page; check `/`, a page and `/review` still look as before (light). Fix what is wrong, then commit.
