# Gauge — field-theory map (design)

Date: 2026-12-05. Agreed in conversation with the user on the design canvas
(mockup saved as `assets/2026-12-05-field-map-mockup.dc.html` — open it for the exact
shapes, colours and maths; its `feyn()`, `warp()` and layer rules are the reference).

## Goal

The map stops looking like a default graph and becomes a quantum field: pages are
excitations, links are Feynman-diagram lines, zoom is the energy scale. Switchable
dark / light theme. Pages and Review are restyled later (not in this phase).

## Pages as particles (the four map scales)

| Scale (zoom) | Shows | App level |
|---|---|---|
| Fields | only fields: bright core, halo, serif label, page count | `field` |
| Hadrons | each topic as a larger tinted circle, label inside, "N quarks"; its concepts as small unlabeled dots orbiting inside. Fields become large soft regions with their label | `topic` |
| Particles | hadron edge blurs (soft glow + dotted ring), label moves outside upper-left; **quarks** (concepts inside a topic) named with symbol inside the circle; **leptons** (concepts directly under a field) free, dot + ring | `concept` |
| Neutrinos | details as small hollow points emitted outward from their quark (on the side away from the hadron centre) or around a lepton, italic labels | `detail` |

Hadron radius encloses all of its quarks. Brightness ∝ how much a page contains.

**Leptons are new:** a concept may now sit directly under a field (database rule and
"add" UI change). Everything else in the hierarchy rule stays.

## Interactions (renamed from "links" on the map)

The kind is decided by what the two ends are *at the current scale* (after merging
hidden pages into their visible ancestor):

| Kind | Between | Line |
|---|---|---|
| Higgs | field ↔ field | dashed straight |
| Strong | quark ↔ quark in the same hadron | curly gluon, in the field's colour |
| Weak | anything ↔ neutrino; every neutrino ↔ the particle it comes from | zig-zag |
| Electromagnetic | everything else (hadron/quark ↔ lepton, hadron ↔ hadron, quark ↔ quark in different hadrons) | wavy photon |

Merged interactions get thicker with a `×n` tag. The link's own type (mentions,
prerequisite_of, …) is no longer shown by the line; it stays in the database and in the
selected-page card.

## The vacuum

A square grid in map space at nested scales (each 4× the next). At any zoom three
neighbouring sizes draw; the finest fades in as you zoom in, the coarsest fades out, so
it is endlessly self-similar. Lines stay ~1 px on screen. Ripples travel outward from
each visible field (strong close, gone within ~100 px on screen) and a faster, tighter
ripple from the hovered page; plus expanding rings around the hovered page. Animation
stops when the tab is hidden; still under reduced motion.

## Look

- Fonts: STIX Two Text (headings, labels of fields/hadrons, maths symbols), IBM Plex Sans
  (UI and body), IBM Plex Mono (counts, small caps labels).
- Dark: ground `#080B11`, ink `#E6E9EF`, muted `#8E96A8`. Light: ground `#F4F3EE`, ink
  `#15171D`, muted `#575D6B`. Field colours (no violet) — dark: `#4FC3E0 #F0A43A #5FCB8E
  #F27D66`, light: `#0B7895 #A8620A #1C7F4E #BF4430`, extended to 8 per theme.
- Panels: Fields (filter), Interactions + Pages key, Scale (Fields/Hadrons/Particles/
  Neutrinos + zoom buttons), search, hover card ("Quark · concept", path, Open page).
- Header restyled (wordmark with vertex glyph, Map / Review / Storage, search, theme
  toggle). Theme is remembered.

## Out of scope

Page and Review restyle, Phase 4 gaps ("possible gap" glyph), putting the app online.
